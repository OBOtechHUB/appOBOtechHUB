import { describe, it, expect } from "vitest";
import {
  resistenzaPicchetto, resistenzaOrizzontale, resistenzaMaglia, resistivitaWenner, resistenzaParallelo,
  diametroEquivalentePiatto, pratiche, stimaImpianto,
} from "./resistenzaTerra";

describe("resistenza di terra", () => {
  it("picchetto 3 m, Ø 20 mm, ρ = 100 Ω·m ≈ 32 Ω (formula pratica ρ/L ≈ 33 Ω)", () => {
    const r = resistenzaPicchetto(100, 3, 0.02);
    expect(r).toBeCloseTo((100 / (2 * Math.PI * 3)) * (Math.log(1200) - 1), 9);
    expect(r).toBeGreaterThan(30);
    expect(r).toBeLessThan(35);
    expect(Math.abs(r - pratiche.picchetto(100, 3)) / r).toBeLessThan(0.1);
  });

  it("anello Ø 20 m (perimetro 62,8 m) a 0,7 m ≈ 2ρ/(3D)", () => {
    const L = Math.PI * 20;
    const r = resistenzaOrizzontale(100, L, diametroEquivalentePiatto(0.03), 0.7);
    expect(Math.abs(r - pratiche.anello(100, 20)) / r).toBeLessThan(0.1);
  });

  // Controllo indipendente con un esempio pubblicato: IEEE Std 80, Allegato B, esempio 1
  // (maglia quadrata 70 × 70 m, passo 7 m → 1540 m di conduttore, interrata a 0,5 m, ρ = 400 Ω·m): Rg = 2,78 Ω con la formula di Sverak.
  it("maglia 70×70 m dell'esempio IEEE 80 (B.1): 2,78 Ω entro il 2 %", () => {
    const rho = 400, A = 70 * 70, Lt = 2 * 11 * 70, h = 0.5;
    expect(Lt).toBe(1540);
    const sverak = rho * (1 / Lt + (1 / Math.sqrt(20 * A)) * (1 + 1 / (1 + h * Math.sqrt(20 / A))));
    expect(sverak).toBeCloseTo(2.78, 2);
    const nostra = resistenzaMaglia(rho, A, Lt);
    expect(Math.abs(nostra - 2.78) / 2.78).toBeLessThan(0.02);
    expect(Math.abs(nostra - sverak) / sverak).toBeLessThan(0.02);
  });
  // La nostra formula (Laurent-Niemann) non tiene conto della profondità di posa: rispetto a Sverak dà una resistenza
  // uguale o un po' più alta (stima prudente). Scarto misurato: da −0,4 % a +7,3 % su maglie da 20 a 200 m, posa 0,5–1 m.
  it("maglia: rispetto a Sverak mai più bassa dell'1 % e mai più alta dell'8 %", () => {
    for (const lato of [20, 50, 100, 200]) for (const passo of [5, 10]) for (const h of [0.5, 1]) {
      const A = lato * lato, n = Math.round(lato / passo) + 1, Lt = 2 * n * lato;
      const sverak = 100 * (1 / Lt + (1 / Math.sqrt(20 * A)) * (1 + 1 / (1 + h * Math.sqrt(20 / A))));
      const scarto = (resistenzaMaglia(100, A, Lt) - sverak) / sverak;
      expect(scarto).toBeGreaterThan(-0.01);
      expect(scarto).toBeLessThan(0.08);
    }
  });

  it("maglia 20×20 m con 120 m di conduttore", () => {
    expect(resistenzaMaglia(100, 400, 120)).toBeCloseTo(25 * Math.sqrt(Math.PI / 400) + 100 / 120, 9);
  });

  it("Wenner: a = 2 m, R = 8 Ω → ρ ≈ 100,5 Ω·m", () => {
    expect(resistivitaWenner(2, 8)).toBeCloseTo(4 * Math.PI * 8, 9);
  });

  it("parallelo ideale e con coefficiente di utilizzo", () => {
    expect(resistenzaParallelo([10, 10])).toBeCloseTo(5, 9);
    expect(resistenzaParallelo([10, 10], 0.8)).toBeCloseTo(6.25, 9);
    expect(Number.isNaN(resistenzaParallelo([]))).toBe(true);
    expect(() => resistenzaParallelo([10], 0)).toThrow();
  });

  it("valori non validi → errore", () => {
    expect(() => resistenzaPicchetto(0, 3)).toThrow();
    expect(() => resistenzaOrizzontale(100, -1)).toThrow();
  });

  it("stima impianto anello + 4 picchetti", () => {
    const s = stimaImpianto(100, { metriOrizzontali: 60, larghezzaPiatto: 0.03, diametroTondo: 0.01, profondita: 0.7, picchetti: Array.from({ length: 4 }, () => ({ lunghezza: 3 })) });
    expect(s.rOrizzontale).not.toBeNull();
    expect(s.rPicchetti).not.toBeNull();
    expect(s.rTotale).toBeLessThan(s.rOrizzontale!);
    expect(s.conforme).toBe(s.rTotale <= 10);
    expect(s.dettaglio.length).toBe(3);
  });
});

import { correnteIonizzazione, resistenzaImpulso, stimaImpulsoPicchetto, GRADIENTE_IONIZZAZIONE } from "./resistenzaTerra";

describe("resistenza a impulso (ionizzazione del terreno)", () => {
  it("esempio calcolato a mano: R 50 Ω, ρ 1000 Ω·m, E0 400 kV/m → Ig 25,46 kA; con 50 kA → 29,04 Ω", () => {
    expect(GRADIENTE_IONIZZAZIONE).toBe(400_000);
    const ig = correnteIonizzazione(1000, 50);
    expect(ig).toBeCloseTo(4e8 / (2 * Math.PI * 2500), 6);
    expect(ig / 1000).toBeCloseTo(25.46, 2);
    expect(resistenzaImpulso(1000, 50, 50_000)).toBeCloseTo(29.04, 2);
  });
  it("senza corrente coincide con la resistenza a bassa frequenza; con I = Ig vale R/√2", () => {
    expect(resistenzaImpulso(100, 30, 0)).toBe(30);
    expect(resistenzaImpulso(100, 30, correnteIonizzazione(100, 30))).toBeCloseTo(30 / Math.SQRT2, 9);
  });
  it("non supera mai la resistenza a bassa frequenza e cala al crescere della corrente", () => {
    let prima = Infinity;
    for (const i of [0, 1e3, 1e4, 5e4, 1e5, 2e5]) {
      const r = resistenzaImpulso(500, 80, i);
      expect(r).toBeLessThanOrEqual(80);
      expect(r).toBeLessThanOrEqual(prima);
      prima = r;
    }
  });
  it("picchetto del progetto: la corrente si divide tra i picchetti e per la quota a terra", () => {
    const s = stimaImpulsoPicchetto(100, 3, 0.02, 100_000, 4, 0.5);
    expect(s.corrente).toBe(12_500);
    expect(s.ri).toBeCloseTo(s.r / Math.sqrt(1 + s.corrente / s.ig), 9);
    expect(s.riduzione).toBeGreaterThan(0);
    expect(s.riduzione).toBeLessThan(1);
    // con più picchetti passa meno corrente in ognuno: la riduzione è minore
    expect(stimaImpulsoPicchetto(100, 3, 0.02, 100_000, 8, 0.5).riduzione).toBeLessThan(s.riduzione);
  });
  it("dati non validi → errore", () => {
    expect(() => resistenzaImpulso(100, 30, -1)).toThrow();
    expect(() => stimaImpulsoPicchetto(100, 3, 0.02, 100_000, 0)).toThrow();
    expect(() => stimaImpulsoPicchetto(100, 3, 0.02, 100_000, 2, 1.5)).toThrow();
  });
});
