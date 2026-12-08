/**
 * Documentazione del progetto nello storage privato "documentazione-progetti" (supabase/documentazione-progetti.sql):
 * <utente>/<progetto>/<data>_<nome>. Solo aggiunta: nulla si sovrascrive o si cancella sul server.
 * IFC, DWG, DXF e gli altri formati che si comprimono bene si salvano compressi (gzip, senza perdita di dati: Marco 08/12/2026)
 * e si decomprimono all'apertura: lo spazio occupato e i dati scaricati calano (un IFC di 45 MB diventa circa 10 MB).
 */
import { categoriaDocumento } from "@/calcoli/progetto/documentazione";
import type { DocumentoProgetto } from "@/lib/statoProgetto";

const BUCKET = "documentazione-progetti";
/** File fino a 500 MB: oltre 45 MB si caricano a pezzi (il limite di Supabase per un singolo file è 50 MB) e si ricompongono all'apertura. */
export const LIMITE_DOCUMENTO = 500 * 1024 * 1024;
export const PARTE_DOCUMENTO = 45 * 1024 * 1024;
const nomeParte = (percorso: string, i: number) => `${percorso}.parte-${String(i + 1).padStart(3, "0")}`;
/** Formati che si salvano compressi (gli altri, come PDF, immagini e zip, sono già compressi). */
export const COMPRIMIBILE = /\.(ifc|ifcxml|dwg|dxf|dwf|step|stp|igs|iges|obj|stl|ply|las|xyz|pts|e57|xml|gml|csv|txt|json|geojson|svg|bmp|tif|tiff)$/i;
/** Comprime con gzip; null se il browser non lo sa fare. */
export async function comprimi(b: Blob): Promise<Blob | null> {
  if (typeof CompressionStream === "undefined") return null;
  return new Response(b.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}
/** Decomprime un gzip (riconosciuto dai primi due byte); un file non compresso torna com'è. */
export async function decomprimi(b: Blob): Promise<Blob> {
  const testa = new Uint8Array(await b.slice(0, 2).arrayBuffer());
  if (testa[0] !== 0x1f || testa[1] !== 0x8b) return b;
  return new Response(b.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
}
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
  // compressione senza perdita: si tiene solo se fa risparmiare almeno il 10 %
  let dati: Blob = file, compresso = false;
  if (COMPRIMIBILE.test(file.name)) {
    try { const gz = await comprimi(file); if (gz && gz.size < file.size * 0.9) { dati = gz; compresso = true; } } catch { /* si carica com'è */ }
  }
  const tipoSalvato = compresso ? "application/gzip" : tipo;
  let parti: number | undefined;
  if (dati.size <= PARTE_DOCUMENTO) {
    avanzamento?.(0, 1);
    const { error } = await sb.storage.from(BUCKET).upload(percorso, dati, { upsert: false, contentType: tipoSalvato });
    if (error) throw errore(error.message);
    avanzamento?.(1, 1);
  } else {
    parti = Math.ceil(dati.size / PARTE_DOCUMENTO);
    for (let i = 0; i < parti; i++) {
      avanzamento?.(i, parti);
      const pezzo = dati.slice(i * PARTE_DOCUMENTO, Math.min(dati.size, (i + 1) * PARTE_DOCUMENTO), "application/octet-stream");
      const { error } = await sb.storage.from(BUCKET).upload(nomeParte(percorso, i), pezzo, { upsert: false, contentType: "application/octet-stream" });
      if (error) throw errore(error.message);
    }
    avanzamento?.(parti, parti);
  }
  return { id: `doc-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, nome: file.name.slice(0, 260), percorso, categoria: categoriaDocumento(file.name, file.type), dimensione: file.size, data: ora, autore: data.user.email ?? "", nota: "", nascosto: false, ...(parti ? { parti } : {}), ...(compresso ? { compresso: "gzip" as const, salvato: dati.size } : {}) };
}

/** Link per aprire il documento: firmato per 10 minuti; per i file a pezzi o compressi, il file ricomposto nel browser. */
export async function linkDocumentoProgetto(percorso: string, d?: DocumentoProgetto): Promise<string | null> {
  if (d?.parti || d?.compresso) { const f = await fileDocumento(d); return f ? URL.createObjectURL(f) : null; }
  const { data, error } = await (await client()).storage.from(BUCKET).createSignedUrl(percorso, 600);
  return error ? null : data.signedUrl;
}

export async function fileDocumento(d: DocumentoProgetto): Promise<File | null> {
  const st = (await client()).storage.from(BUCKET);
  let dati: Blob;
  if (d.parti) {
    const pezzi: Blob[] = [];
    for (let i = 0; i < d.parti; i++) { const { data, error } = await st.download(nomeParte(d.percorso, i)); if (error || !data) return null; pezzi.push(data); }
    dati = new Blob(pezzi);
  } else {
    const { data, error } = await st.download(d.percorso);
    if (error || !data) return null;
    dati = data;
  }
  if (d.compresso) dati = await decomprimi(dati);
  return new File([dati], d.nome, { type: d.parti || d.compresso ? "application/octet-stream" : dati.type });
}
