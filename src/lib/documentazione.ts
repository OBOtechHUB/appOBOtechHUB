/**
 * Documentazione del progetto nello storage privato "documentazione-progetti" (supabase/documentazione-progetti.sql):
 * <utente>/<progetto>/<data>_<nome>. Solo aggiunta: nulla si sovrascrive o si cancella sul server.
 */
import { categoriaDocumento } from "@/calcoli/progetto/documentazione";
import type { DocumentoProgetto } from "@/lib/statoProgetto";

const BUCKET = "documentazione-progetti";
/** File fino a 500 MB: oltre 45 MB si caricano a pezzi (il limite di Supabase per un singolo file è 50 MB) e si ricompongono all'apertura. */
export const LIMITE_DOCUMENTO = 500 * 1024 * 1024;
export const PARTE_DOCUMENTO = 45 * 1024 * 1024;
const nomeParte = (percorso: string, i: number) => `${percorso}.parte-${String(i + 1).padStart(3, "0")}`;
async function client() { return (await import("@/integrations/supabase/client")).supabase; }

export async function caricaDocumento(progetto: string, file: File, avanzamento?: (fatto: number, totale: number) => void): Promise<DocumentoProgetto> {
  if (file.size > LIMITE_DOCUMENTO) throw new Error(`${file.name}: supera 500 MB.`);
  const sb = await client();
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error("Accesso scaduto: rientra in OBO Hub.");
  const ora = new Date().toISOString();
  const pulito = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(-150);
  const percorso = `${data.user.id}/${progetto}/${ora.replace(/[:.]/g, "-").slice(0, 19)}_${Math.random().toString(36).slice(2, 6)}_${pulito}`;
  const tipo = file.type || "application/octet-stream";
  const errore = (m: string) => new Error(/not found|bucket/i.test(m) ? "Archivio documenti non ancora attivo: eseguire supabase/documentazione-progetti.sql (SQL 16) in Supabase." : /exceeded|too large|size/i.test(m) ? `${file.name}: il server non accetta pezzi così grandi (${m}).` : `${file.name}: ${m}`);
  let parti: number | undefined;
  if (file.size <= PARTE_DOCUMENTO) {
    avanzamento?.(0, 1);
    const { error } = await sb.storage.from(BUCKET).upload(percorso, file, { upsert: false, contentType: tipo });
    if (error) throw errore(error.message);
    avanzamento?.(1, 1);
  } else {
    parti = Math.ceil(file.size / PARTE_DOCUMENTO);
    for (let i = 0; i < parti; i++) {
      avanzamento?.(i, parti);
      const pezzo = file.slice(i * PARTE_DOCUMENTO, Math.min(file.size, (i + 1) * PARTE_DOCUMENTO), "application/octet-stream");
      const { error } = await sb.storage.from(BUCKET).upload(nomeParte(percorso, i), pezzo, { upsert: false, contentType: "application/octet-stream" });
      if (error) throw errore(error.message);
    }
    avanzamento?.(parti, parti);
  }
  return { id: `doc-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, nome: file.name.slice(0, 260), percorso, categoria: categoriaDocumento(file.name, file.type), dimensione: file.size, data: ora, autore: data.user.email ?? "", nota: "", nascosto: false, ...(parti ? { parti } : {}) };
}

/** Link per aprire il documento: firmato per 10 minuti; per i file a pezzi, il file ricomposto nel browser. */
export async function linkDocumentoProgetto(percorso: string, d?: DocumentoProgetto): Promise<string | null> {
  if (d?.parti) { const f = await fileDocumento(d); return f ? URL.createObjectURL(f) : null; }
  const { data, error } = await (await client()).storage.from(BUCKET).createSignedUrl(percorso, 600);
  return error ? null : data.signedUrl;
}

export async function fileDocumento(d: DocumentoProgetto): Promise<File | null> {
  const st = (await client()).storage.from(BUCKET);
  if (d.parti) {
    const pezzi: Blob[] = [];
    for (let i = 0; i < d.parti; i++) { const { data, error } = await st.download(nomeParte(d.percorso, i)); if (error || !data) return null; pezzi.push(data); }
    return new File(pezzi, d.nome, { type: "application/octet-stream" });
  }
  const { data, error } = await st.download(d.percorso);
  return error || !data ? null : new File([data], d.nome, { type: data.type });
}
