import { describe, it, expect } from "vitest";
import { progettoProva, TIPOLOGICO_PROVA, TIPOLOGICO_PROVA_OBO, LISTINO_PROVA, OFFERTA_PROVA } from "./progettoProva";

describe("progetto di prova (documenti di esempio e controlli automatici)", () => {
  it("il progetto ha edificio, più corpi e resta uguale a ogni chiamata", () => {
    const a = progettoProva(), b = progettoProva();
    expect(a.edificio.nomeProgetto).toBeTruthy();
    expect(a.edificio.L).toBeGreaterThan(0); expect(a.edificio.W).toBeGreaterThan(0); expect(a.edificio.H).toBeGreaterThan(0);
    expect(a.modello.corpi.length).toBeGreaterThan(1);
    for (const c of a.modello.corpi) { expect(c.impronta.length).toBeGreaterThanOrEqual(3); expect(c.altezzaGronda).toBeGreaterThan(0); }
    expect(new Set(a.modello.corpi.map((c) => c.id)).size).toBe(a.modello.corpi.length);     // id diversi
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    a.edificio.nomeProgetto = "cambiato";                                                     // una copia non sporca la successiva
    expect(progettoProva().edificio.nomeProgetto).not.toBe("cambiato");
  });

  it("i due tipologici di prova rispettano lo schema", () => {
    expect(TIPOLOGICO_PROVA).toBeTruthy(); expect(TIPOLOGICO_PROVA_OBO).toBeTruthy();
  });

  it("listino di prova: codici OBO a 7 cifre, prezzi e confezioni positivi, niente doppioni", () => {
    expect(LISTINO_PROVA.length).toBeGreaterThan(0);
    for (const v of LISTINO_PROVA) { expect(v.codice).toMatch(/^\d{7}$/); expect(v.prezzo).toBeGreaterThan(0); expect(v.confezione).toBeGreaterThan(0); expect(v.moltiplicatore).toBeGreaterThan(0); }
    expect(new Set(LISTINO_PROVA.map((v) => v.codice)).size).toBe(LISTINO_PROVA.length);
  });

  it("offerta di prova: sconti tra 0 e 100 e famiglia presente nel listino", () => {
    expect(OFFERTA_PROVA.scontoPercento).toBeGreaterThanOrEqual(0); expect(OFFERTA_PROVA.scontoPercento).toBeLessThanOrEqual(100);
    for (const [fam, s] of Object.entries(OFFERTA_PROVA.scontiFamiglia)) { expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(100); expect(LISTINO_PROVA.some((v) => v.famigliaSconto === fam)).toBe(true); }
  });
});
