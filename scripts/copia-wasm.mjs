// Copia in public/wasm i file WebAssembly delle librerie che li caricano per URL (lettore DWG LibreDWG).
// Si esegue prima della build: i file non stanno nel repository.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
const sorgente = "node_modules/@mlightcad/libredwg-web/wasm";
const dest = "public/wasm";
mkdirSync(dest, { recursive: true });
if (!existsSync(sorgente)) console.warn("copia-wasm: libredwg-web non installato, salto");
else for (const f of readdirSync(sorgente)) if (f.endsWith(".wasm")) { copyFileSync(join(sorgente, f), join(dest, f)); console.log("copia-wasm:", f); }

// web-ifc: il .wasm deve essere della stessa versione della libreria installata (importazione IFC)
const ifc = "node_modules/web-ifc/web-ifc.wasm";
if (existsSync(ifc)) { copyFileSync(ifc, join(dest, "web-ifc.wasm")); console.log("copia-wasm: web-ifc.wasm"); }

// OCR (Tesseract.js): programma di lettura, motore WebAssembly e dati dell'italiano in public/ocr,
// così la lettura del testo dalle immagini funziona senza servizi esterni (anche senza rete, dopo il primo uso).
const ocr = "public/ocr";
const fileOcr = [
  ["node_modules/tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz", "ita.traineddata.gz"],
];
if (!existsSync(fileOcr[0][0])) console.warn("copia-wasm: tesseract.js non installato, salto l'OCR");
else {
  mkdirSync(ocr, { recursive: true });
  for (const [da, a] of fileOcr) {
    if (!existsSync(da)) throw new Error(`copia-wasm: manca ${da} (versione di tesseract.js cambiata?)`);
    copyFileSync(da, join(ocr, a)); console.log("copia-wasm: ocr/" + a);
  }
}
