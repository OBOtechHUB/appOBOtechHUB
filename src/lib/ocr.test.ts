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
