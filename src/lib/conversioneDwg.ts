/**
 * Conversione esterna dei DWG troppo pesanti per il browser (supabase/conversioni-dwg.sql, SQL 23, e
 * .github/workflows/converti-dwg.yml): la richiesta va nella tabella conversioni_dwg, un computer di GitHub
 * legge il DWG e salva accanto all'originale un DXF leggero compresso, che qui si scarica e si riapre.
 */
import { aggiornaEsteso, leggiAttivo, leggiEsteso, type DocumentoProgetto } from "@/lib/statoProgetto";
import { caricaDocumento } from "@/lib/documentazione";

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
  if (c.stato === "in_attesa") return "Conversione chiesta: parte entro una decina di minuti.";
  if (c.stato === "in_corso") return "Conversione in corso: di solito servono pochi minuti.";
  if (c.stato === "fatto") return `Disegno convertito e pronto. ${c.messaggio ?? ""}`.trim();
  return `Conversione non riuscita: ${c.messaggio ?? "motivo non indicato"}`;
}

/**
 * Tutto il giro da solo, per un DWG troppo pesante trascinato nell'importazione: lo salva nella documentazione del
 * progetto (se non c'è già), chiede la conversione, aspetta che sia pronta e restituisce il DXF leggero.
 * `stato` riceve i messaggi da mostrare mentre si aspetta.
 */
export async function dwgLeggeroAutomatico(file: File, stato: (testo: string) => void, opz: { attesaMs?: number; massimoMs?: number } = {}): Promise<File> {
  const attivo = leggiAttivo();
  if (!attivo) throw new Error(`${file.name} è troppo pesante per il browser (${Math.round(file.size / 1048576)} MB) e va convertito, ma la conversione lavora sui documenti di un progetto: apri o crea prima un progetto (Progetti), poi trascina di nuovo il file.`);
  // lo stesso file già caricato nella documentazione (stesso nome e stessa dimensione) non si carica due volte
  let doc = (leggiEsteso().documentazione ?? []).find((d) => !d.eliminato && d.nome === file.name.slice(0, 260) && d.dimensione === file.size);
  if (!doc) {
    stato(`${file.name} è troppo pesante per il browser: lo salvo nella documentazione del progetto…`);
    doc = await caricaDocumento(attivo.id, file, (fatto, tot) => { if (tot > 1) stato(`Salvo ${file.name} nella documentazione del progetto: pezzo ${Math.min(fatto + 1, tot)} di ${tot}…`); });
    aggiornaEsteso({ documentazione: [...(leggiEsteso().documentazione ?? []), doc] });
  }
  stato(`${file.name}: chiedo la conversione in una versione leggera…`);
  let c: ConversioneDwg | undefined = await chiediConversione(attivo.id, doc);
  const inizio = Date.now(), attesa = opz.attesaMs ?? 15000, massimo = opz.massimoMs ?? 90 * 60000;
  while (c && (c.stato === "in_attesa" || c.stato === "in_corso")) {
    const minuti = Math.floor((Date.now() - inizio) / 60000);
    stato(`${file.name}: ${c.stato === "in_corso" ? "conversione in corso" : "conversione chiesta, aspetto che parta"}${minuti ? ` (da ${minuti} min)` : ""}. Lascia aperta questa pagina: appena è pronta l'importazione continua da sola.`);
    if (Date.now() - inizio > massimo) throw new Error(`${file.name}: la conversione non è ancora partita. Riprova più tardi da Dati edificio → Documentazione del progetto → «Usa per l'edificio».`);
    await new Promise((ok) => setTimeout(ok, attesa));
    const tutte = await conversioniProgetto(attivo.id).catch(() => undefined);
    if (tutte === null) throw new Error(MANCA_SQL_23);
    if (tutte) c = tutte[doc.percorso] ?? c;
  }
  if (!c || c.stato !== "fatto") throw new Error(`${file.name}: ${testoStato(c) || "conversione non riuscita."}`);
  stato(`${file.name}: scarico la versione leggera…`);
  return fileLeggero(c, file.name);
}
