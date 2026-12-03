/**
 * Conversione esterna dei DWG troppo pesanti per il browser (supabase/conversioni-dwg.sql, SQL 23, e
 * .github/workflows/converti-dwg.yml): la richiesta va nella tabella conversioni_dwg, un computer di GitHub
 * legge il DWG e salva accanto all'originale un DXF leggero compresso, che qui si scarica e si riapre.
 */
import type { DocumentoProgetto } from "@/lib/statoProgetto";

const BUCKET = "documentazione-progetti";
/** Sopra questa dimensione il lettore DWG del browser rischia di restare senza memoria: si propone la conversione. */
export const SOGLIA_DWG_PESANTE = 40 * 1024 * 1024;
export const dwgPesante = (d: Pick<DocumentoProgetto, "nome" | "dimensione">) => /\.dwg$/i.test(d.nome) && d.dimensione > SOGLIA_DWG_PESANTE;

export type ConversioneDwg = { id: string; percorso: string; stato: "in_attesa" | "in_corso" | "fatto" | "errore"; messaggio: string | null; risultato: string | null; dimensione: number | null; creato_il: string };

type Risposta<T> = Promise<{ data: T | null; error: { message: string; code?: string } | null }>;
type Db = {
  from: (t: string) => { select: (c: string) => { eq: (c: string, v: string) => { order: (c: string, o: { ascending: boolean }) => Risposta<ConversioneDwg[]> } } };
  rpc: (f: string, a: { p: Record<string, unknown> }) => Risposta<ConversioneDwg & { avviata?: boolean }>;
};
async function client() { return (await import("@/integrations/supabase/client")).supabase; }
const manca = (e: { message: string; code?: string }) => e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || /does not exist|could not find|schema cache/i.test(e.message);
export const MANCA_SQL_23 = "Conversione non ancora attiva: eseguire supabase/conversioni-dwg.sql (SQL 23) in Supabase.";

/** Le conversioni chieste per il progetto, la più recente per ogni documento. null = SQL 23 non ancora eseguito. */
export async function conversioniProgetto(progetto: string): Promise<Record<string, ConversioneDwg> | null> {
  const db = (await client()) as unknown as Db;
  const { data, error } = await db.from("conversioni_dwg").select("id,percorso,stato,messaggio,risultato,dimensione,creato_il").eq("progetto", progetto).order("creato_il", { ascending: true });
  if (error) { if (manca(error)) return null; throw new Error(error.message); }
  const per: Record<string, ConversioneDwg> = {};
  for (const c of data ?? []) per[c.percorso] = c; // in ordine di data: resta l'ultima
  return per;
}

export async function chiediConversione(progetto: string, d: DocumentoProgetto): Promise<ConversioneDwg & { avviata?: boolean }> {
  const db = (await client()) as unknown as Db;
  const { data, error } = await db.rpc("chiedi_conversione_dwg", { p: { progetto, percorso: d.percorso, parti: d.parti ?? null } });
  if (error || !data) throw new Error(!error ? "Richiesta non riuscita." : manca(error) ? MANCA_SQL_23 : error.message);
  return { ...data, percorso: d.percorso };
}

/** Il DXF leggero pronto per l'importazione (si scarica compresso e si apre nel browser). */
export async function fileLeggero(c: ConversioneDwg, nomeOriginale: string): Promise<File> {
  if (c.stato !== "fatto" || !c.risultato) throw new Error("La conversione non è ancora pronta.");
  const { data, error } = await (await client()).storage.from(BUCKET).download(c.risultato);
  if (error || !data) throw new Error("Il disegno convertito non si scarica: riprova.");
  if (typeof DecompressionStream === "undefined") throw new Error("Questo browser non apre i file compressi: aggiorna il browser.");
  const dxf = await new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  return new File([dxf], nomeOriginale.replace(/\.dwg$/i, "") + " (leggero).dxf", { type: "application/dxf" });
}

export function testoStato(c: ConversioneDwg | undefined): string {
  if (!c) return "";
  if (c.stato === "in_attesa") return "Conversione chiesta: parte entro pochi minuti (al più tardi entro un'ora).";
  if (c.stato === "in_corso") return "Conversione in corso: di solito servono pochi minuti.";
  if (c.stato === "fatto") return `Disegno convertito e pronto. ${c.messaggio ?? ""}`.trim();
  return `Conversione non riuscita: ${c.messaggio ?? "motivo non indicato"}`;
}
