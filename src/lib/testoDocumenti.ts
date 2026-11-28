/**
 * Testo dei documenti del progetto per il lettore automatico: PDF (pdf.js, fino a 25 pagine),
 * Word .docx (ZIP letto nel browser con DecompressionStream), testo semplice. Nessun servizio esterno.
 * PDF scansionati e immagini (PNG, JPG): il testo si legge con l'OCR dell'app (src/lib/ocr.ts), fino a 6 pagine.
 */
export interface OpzioniTesto { avanzamento?: (messaggio: string) => void }
/** Un PDF «scansionato» ha pagine senza testo (o quasi): meno di 30 caratteri utili per pagina letta. */
export const sembraScansione = (testo: string, pagine: number): boolean => pagine > 0 && testo.replace(/\s+/g, "").length < 30 * pagine;
const PAGINE_OCR = 6;

export async function testoPdf(file: Blob, maxPagine = 25, opzioni: OpzioniTesto = {}): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const parti: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPagine); n++) {
      const c = await (await doc.getPage(n)).getTextContent();
      parti.push(c.items.map((i) => ("str" in i ? i.str + ((i as { hasEOL?: boolean }).hasEOL ? "\n" : " ") : "")).join(""));
    }
    const testo = parti.join("\n"), lette = parti.length;
    if (!sembraScansione(testo, lette) || typeof document === "undefined") return testo;
    // pagine scansionate: si disegna ogni pagina (circa 200 punti per pollice, lato lungo al massimo 2400 punti) e si legge con l'OCR
    const { leggiTestoImmagine } = await import("@/lib/ocr");
    const ocr: string[] = [], quante = Math.min(doc.numPages, PAGINE_OCR);
    for (let n = 1; n <= quante; n++) {
      const pagina = await doc.getPage(n), base = pagina.getViewport({ scale: 1 });
      const scala = Math.min(200 / 72, 2400 / Math.max(base.width, base.height));
      const v = pagina.getViewport({ scale: scala }), tela = document.createElement("canvas");
      tela.width = Math.round(v.width); tela.height = Math.round(v.height);
      const ctx = tela.getContext("2d"); if (!ctx) break;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, tela.width, tela.height);
      await pagina.render({ canvasContext: ctx, viewport: v }).promise;
      opzioni.avanzamento?.(`pagina scansionata ${n} di ${quante}: leggo il testo`);
      const r = await leggiTestoImmagine(tela, (q) => opzioni.avanzamento?.(`pagina scansionata ${n} di ${quante}: ${Math.round(q * 100)} %`));
      if (r.testo) ocr.push(r.testo);
      tela.width = 0; tela.height = 0;
    }
    return ocr.length ? ocr.join("\n") : testo;
  } finally { void doc.destroy(); }
}

/** Testo di una foto o di una scansione (PNG, JPG, WEBP) con l'OCR dell'app. */
export async function testoImmagine(file: Blob, opzioni: OpzioniTesto = {}): Promise<string> {
  const { leggiTestoImmagine } = await import("@/lib/ocr");
  opzioni.avanzamento?.("immagine: leggo il testo");
  return (await leggiTestoImmagine(file, (q) => opzioni.avanzamento?.(`immagine: ${Math.round(q * 100)} %`))).testo;
}

/** un file di un archivio ZIP (metodo 0 o 8) */
async function fileZip(buf: ArrayBuffer, nome: string): Promise<Uint8Array | null> {
  const v = new DataView(buf), b = new Uint8Array(buf);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  let p = v.getUint32(e + 16, true);
  const n = v.getUint16(e + 10, true), dec = new TextDecoder();
  for (let k = 0; k < n && p + 46 <= b.length; k++) {
    const metodo = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const nomeF = dec.decode(b.subarray(p + 46, p + 46 + ln));
    if (nomeF === nome) {
      const inizio = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), dati = b.slice(inizio, inizio + comp);
      if (metodo === 0) return dati;
      const s = new Blob([dati]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(s).arrayBuffer());
    }
    p += 46 + ln + le + lc;
  }
  return null;
}

export async function testoDocx(file: Blob): Promise<string> {
  const x = await fileZip(await file.arrayBuffer(), "word/document.xml");
  if (!x) return "";
  return new TextDecoder().decode(x).replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, " ").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

export async function testoDocumento(file: Blob, nome: string, opzioni: OpzioniTesto = {}): Promise<string> {
  if (/\.pdf$/i.test(nome)) return testoPdf(file, 25, opzioni);
  if (/\.(png|jpe?g|webp)$/i.test(nome)) return testoImmagine(file, opzioni);
  if (/\.docx$/i.test(nome)) return testoDocx(file);
  if (/\.(txt|csv|md)$/i.test(nome)) return (await file.text()).slice(0, 2_000_000);
  return "";
}
