/**
 * Modelli 3D OBO (dai file SketchUp di Marco). Sul sito stanno solo file cifrati AES-256-GCM con nomi casuali; la chiave è nel
 * database (supabase/modelli-obo.sql, SQL 33) e la riceve solo chi è abilitato a «Staffaggi e antisismico». Qui la chiave resta
 * in memoria, mai salvata. Ogni consegna della chiave è annotata nel registro modelli_obo_accessi.
 */
import { risorsa } from "@/lib/base";
import { db } from "@/lib/accesso";

export interface ModelloObo { id: string; nome: string; famiglia: string; kb: number; tri: number }
let chiave: Promise<CryptoKey> | null = null;

async function prendiChiave(): Promise<CryptoKey> {
  const { data, error } = await db().rpc("chiave_modelli_obo");
  if (error) throw new Error(/PGRST202|could not find|schema cache/i.test(`${error.code} ${error.message}`) ? "Modelli 3D non ancora attivi: l'amministratore deve eseguire il file SQL 33." : "Modelli 3D non disponibili per questo utente.");
  if (typeof data !== "string" || !data) throw new Error("Modelli 3D non disponibili per questo utente.");
  return crypto.subtle.importKey("raw", Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), "AES-GCM", false, ["decrypt"]);
}
async function apri(file: string): Promise<ArrayBuffer> {
  chiave ??= prendiChiave().catch((e) => { chiave = null; throw e; });
  const k = await chiave, r = await fetch(risorsa(`modelli-obo/${file}.bin`)); if (!r.ok) throw new Error("Modello non trovato.");
  const b = await r.arrayBuffer(), chiaro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, k, b.slice(12));
  return new Response(new Blob([chiaro]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
export const elencoModelli = async (): Promise<ModelloObo[]> => (JSON.parse(new TextDecoder().decode(await apri("indice"))) as ModelloObo[]).sort((a, b) => a.famiglia.localeCompare(b.famiglia) || a.nome.localeCompare(b.nome, "it", { numeric: true }));
export const apriModello = (id: string) => apri(id);
