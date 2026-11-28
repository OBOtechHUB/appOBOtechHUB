import { describe, expect, it } from "vitest";
import { pulisciTestoOcr } from "./ocr";

describe("testo letto dalle immagini", () => {
  it("toglie righe vuote, spazi doppi e righe di soli segni", () => {
    expect(pulisciTestoOcr("  QUADRO   Q1 \n\n|| -- ..\nIn = 63 A\n ~ \n")).toBe("QUADRO Q1\nIn = 63 A");
  });
  it("tiene lettere accentate e numeri", () => {
    expect(pulisciTestoOcr("Città di Rivoli\n400 V")).toBe("Città di Rivoli\n400 V");
  });
  it("testo vuoto resta vuoto", () => { expect(pulisciTestoOcr("\n \n")).toBe(""); });
});

import { sembraScansione } from "./testoDocumenti";
describe("PDF scansionati", () => {
  it("pagine senza testo (o con pochi segni) vanno lette con l'OCR", () => {
    expect(sembraScansione("", 3)).toBe(true);
    expect(sembraScansione(" \n 1 \n 2 \n", 2)).toBe(true);
  });
  it("un PDF con testo vero non passa dall'OCR", () => {
    expect(sembraScansione("Relazione tecnica dell'impianto di protezione contro i fulmini ".repeat(3), 2)).toBe(false);
    expect(sembraScansione("qualcosa", 0)).toBe(false);
  });
});
