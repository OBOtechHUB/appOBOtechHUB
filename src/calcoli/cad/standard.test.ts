import { describe, expect, it } from "vitest";
import { nomeBlocco, tipoSimbolo, scegliTavola, FORMATI } from "./standard";
import { testoDxf } from "./dxf12";

describe("standard CAD LPS", () => {
  it("nome del blocco: codice OBO pulito, oppure nome generico", () => {
    expect(nomeBlocco("asta", "5403 352-A")).toBe("OBO_5403352A");
    expect(nomeBlocco("asta")).toBe("LPS_ASTA");
    expect(nomeBlocco("picchetto", null)).toBe("LPS_PICCHETTO");
    expect(nomeBlocco("asta", "x".repeat(60)).length).toBe(4 + 40);
  });
  it("tipo di simbolo per gruppo di componenti", () => {
    expect(tipoSimbolo("aste")).toBe("asta");
    expect(tipoSimbolo("supporti")).toBe("supporto");
    expect(tipoSimbolo("morsetti")).toBe("morsetto");
    expect(tipoSimbolo("compensatori")).toBe("compensatore");
    expect(tipoSimbolo("picchetti")).toBe("picchetto");
  });
  it("tavola: piccola pianta su foglio piccolo, grande su foglio più grande", () => {
    const piccola = scegliTavola(10, 8);
    expect(piccola.formato.nome).toBe("A3");
    expect(piccola.scala).toBe(100);
    const media = scegliTavola(30, 20);
    expect(media.formato.nome).toBe("A2");
    expect(media.scala).toBe(100);
    expect(scegliTavola(500, 300)).toMatchObject({ scala: 1000, formato: { nome: "A1" } });
  });
  it("pianta enorme: A0 e scala 1:2000", () => {
    const t = scegliTavola(5000, 5000);
    expect(t.formato).toBe(FORMATI[3]);
    expect(t.scala).toBe(2000);
  });
});

describe("testo per il DXF", () => {
  it("accenti, gradi e simboli diventano ASCII sicuro", () => {
    expect(testoDxf("Città à 90°")).toBe("Citta' a' 90%%d");
    expect(testoDxf("2 × Ø16")).toBe("2 x %%c16");
    expect(testoDxf("riga1\nriga2")).toBe("riga1 riga2");
    expect(testoDxf(null)).toBe("");
    expect(testoDxf("5 €")).toBe("5 ?");
  });
});
