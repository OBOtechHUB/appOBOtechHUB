/**
 * Lettura del testo dalle immagini (OCR) nel browser con Tesseract.js: foto del sopralluogo (targhe, etichette,
 * cartelli) e pagine scansionate dei documenti. Tutto resta sul dispositivo: programma, motore e dati dell'italiano
 * sono file dell'app (public/ocr, copiati da scripts/copia-wasm.mjs), nessun servizio esterno.
 * Il motore si carica solo al primo uso (circa 6 MB) e resta pronto per le letture successive.
 */
import { risorsa } from "@/lib/base";

type Lavoratore = { recognize: (img: Blob | HTMLCanvasElement) => Promise<{ data: { text: string; confidence: number } }>; terminate: () => Promise<unknown> };
let lavoratore: Promise<Lavoratore> | null = null;
let ascolta: ((quota: number) => void) | null = null;

function avvia(): Promise<Lavoratore> {
  lavoratore ??= (async () => {
    const { createWorker } = await import("tesseract.js");
    const base = new URL(risorsa("ocr/"), window.location.origin).href;
    // 1 = solo rete LSTM (il motore copiato in public/ocr è quello LSTM)
    const w = await createWorker("ita", 1, {
      workerPath: `${base}worker.min.js`, corePath: base.replace(/\/$/, ""), langPath: base.replace(/\/$/, ""), gzip: true,
      logger: (m) => { if (m.status === "recognizing text") ascolta?.(m.progress); },
    });
    return w as unknown as Lavoratore;
  })();
  lavoratore.catch(() => { lavoratore = null; });
  return lavoratore;
}

export interface TestoLetto { testo: string; fiducia: number }

/** Ripulisce il testo letto: toglie righe vuote, spazi doppi e righe fatte solo di segni. */
export function pulisciTestoOcr(t: string): string {
  return t.split(/\r?\n/).map((r) => r.replace(/\s+/g, " ").trim()).filter((r) => /[\p{L}\p{N}]{2,}/u.test(r)).join("\n");
}

/** Legge il testo di un'immagine. `avanzamento` riceve una quota tra 0 e 1. Lancia un errore con un messaggio chiaro se la lettura non parte. */
export async function leggiTestoImmagine(img: Blob | HTMLCanvasElement, avanzamento?: (quota: number) => void): Promise<TestoLetto> {
  if (typeof window === "undefined" || typeof Worker === "undefined") throw new Error("La lettura del testo funziona solo nel browser.");
  let w: Lavoratore;
  try { w = await avvia(); } catch { throw new Error("Lettura del testo non disponibile: il motore non si è caricato (controlla la connessione e riprova)."); }
  ascolta = avanzamento ?? null;
  try {
    const { data } = await w.recognize(img);
    return { testo: pulisciTestoOcr(data.text ?? ""), fiducia: Math.round(data.confidence ?? 0) };
  } finally { ascolta = null; }
}

/** Libera la memoria del motore (lo si ricarica al prossimo uso). */
export async function chiudiOcr(): Promise<void> {
  const l = lavoratore; lavoratore = null;
  if (l) await l.then((w) => w.terminate()).catch(() => undefined);
}
