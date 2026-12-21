import { describe, expect, it } from "vitest";
import { DATI_ELEMENTO, DATI_SISMICI, calcolaAntisismico, calcolaSa, coeffSuolo, disposizione } from "./calcolo";

describe("antisismico", () => {
  it("Ss secondo la tabella NTC, con i limiti", () => {
    expect(coeffSuolo("A", 2.5, 0.2)).toBe(1);
    expect(coeffSuolo("B", 2.5, 0.3)).toBeCloseTo(1.1, 6);
    expect(coeffSuolo("B", 2.5, 0.02)).toBe(1.2);
    expect(coeffSuolo("C", 2.5, 0.5)).toBe(1);
    expect(coeffSuolo("D", 2.5, 0.3)).toBeCloseTo(2.4 - 1.5 * 2.5 * 0.3, 6);
  });
  it("Sa: a quota 0 vale come ag·S, in copertura con risonanza vale 5,5·ag·S", () => {
    const base = { ...DATI_SISMICI, suolo: "A" as const, agSuG: 0.2 };
    const terra = calcolaSa({ ...base, quotaZ: 0, TaSuT1: 1 });
    expect(terra.fattoreAmplificazione).toBeCloseTo(2.5, 9);
    const tetto = calcolaSa({ ...base, quotaZ: 10, altezzaH: 10, TaSuT1: 1 });
    expect(tetto.fattoreAmplificazione).toBeCloseTo(5.5, 9);
    expect(tetto.SaSuG).toBeCloseTo(1.1, 9);
    // lontano dalla risonanza l'amplificazione scende ma non sotto ag·S
    const lontano = calcolaSa({ ...base, quotaZ: 0, TaSuT1: 3 });
    expect(lontano.SaSuG).toBeGreaterThanOrEqual(lontano.SaMin - 1e-12);
  });
  it("Fa e controvento a 45° (esempio: Sa = 1,8 g, qa = 2, w = 10 kg/m, i = 2 m)", () => {
    const e = { ...DATI_ELEMENTO, pesoMetro: 10, passoTrasv: 2, passoLong: 2, lunghezza: 20, gammaA: 1, qa: 2, angolo: 45 };
    // Sa/g = 1,8 si ottiene con ag·S·amp: si forza con dati che lo producono
    const s = { ...DATI_SISMICI, suolo: "A" as const, agSuG: 0.1636363636, quotaZ: 10, altezzaH: 10, TaSuT1: 1 };
    const r = calcolaAntisismico(s, e);
    expect(r.sa.SaSuG).toBeCloseTo(0.1636363636 * 5.5, 6);
    const Fa = (0.1636363636 * 5.5 * 10 * 9.81 * 2) / 1000 / 2;
    expect(r.trasv.Fa).toBeCloseTo(Fa, 9);
    expect(r.trasv.N).toBeCloseTo(Fa / Math.cos(Math.PI / 4), 9);
    expect(r.trasv.Vv).toBeCloseTo(Fa, 9); // a 45° la componente verticale è uguale a quella orizzontale
  });
  it("disposizione: controventi entro 2 m e 12 m dalle estremità, passi massimi rispettati", () => {
    const d = disposizione(30, 6, 12);
    expect(d.posizioniTrasv[0]).toBeCloseTo(2, 9);
    expect(d.posizioniTrasv[d.nTrasv - 1]).toBeCloseTo(28, 9);
    expect(d.passoTrasvReale).toBeLessThanOrEqual(6 + 1e-9);
    expect(d.posizioniLong[0]).toBeCloseTo(12, 9);
    expect(disposizione(3, 6, 12).nTrasv).toBeGreaterThanOrEqual(1);
  });
  it("avvisi: angolo fuori campo e asta troppo snella", () => {
    const r = calcolaAntisismico(DATI_SISMICI, { ...DATI_ELEMENTO, angolo: 20, asta: 8, altezzaAttacco: 3 });
    expect(r.avvisi.join(" ")).toMatch(/30° e 60°/);
    expect(r.avvisi.join(" ")).toMatch(/troppo snello/);
  });
});
