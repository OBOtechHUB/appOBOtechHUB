import { describe, expect, it } from "vitest";
import { DATI_PIASTRA, areaUnione, ripartisci, verificaPiastra, type DatiPiastra } from "./piastra";

/** Caso di confronto: report di un programma commerciale del 08/08/2025 (piastra 200×160, 4 barre chimiche M20, sismica C2). */
const CASO: DatiPiastra = {
  ...DATI_PIASTRA, lx: 200, ly: 160, nx: 2, ny: 2, sx: 100, sy: 90, N: 1.53, Vx: -0.42, Vy: 1.36, Mx: -2.3, My: -0.85, Mz: 0,
  tipo: "chimico", hef: 90, d: 20, As: 245, fck: 25, fessurato: true, h: 10000,
  NRks: 171.5, VRks: 62, gammaMsN: 1.87, gammaMsV: 1.56, gammaInst: 1, k8: 2, tauRk: 5.8, tauUcr: 16, sismica: true, giocoRiempito: false,
};
const vicino = (v: number, atteso: number, perc: number) => expect(Math.abs(v / atteso - 1)).toBeLessThan(perc / 100);
const trova = (v: { nome: string; Rd: number; uso: number }[], n: string) => v.find((x) => x.nome.startsWith(n))!;

describe("piastra con momenti: confronto con il report", () => {
  const r = verificaPiastra(CASO);
  it("forze sugli ancoranti e risultanti", () => {
    vicino(r.rip.ancoranti[0]!.N, 9.435, 2); vicino(r.rip.ancoranti[1]!.N, 13.05, 2);
    expect(r.rip.ancoranti[2]!.N).toBeLessThan(0.3); expect(r.rip.ancoranti[3]!.N).toBeLessThan(0.3); // quasi scarichi
    vicino(r.rip.T, 22.484, 2); vicino(r.rip.C, 20.954, 2); vicino(r.rip.z, 113.7, 2);
    vicino(r.rip.ancoranti[0]!.V, 0.356, 0.5);
  });
  it("resistenze di progetto", () => {
    vicino(trova(r.trazione, "Acciaio").Rd, 91.711, 0.1);
    vicino(trova(r.trazione, "Cono").Rd, 24.606, 1);
    vicino(trova(r.trazione, "Rottura combinata").Rd, 24.051, 1);
    vicino(trova(r.taglio, "Acciaio").Rd, 16.891, 0.1);
    vicino(trova(r.taglio, "Rottura dal lato").Rd, 30.031, 0.5);
  });
  it("utilizzo ed esito", () => {
    vicino(r.interazioni[1]!.valore, 0.982, 2);
    expect(r.esito).toBe("verificato");
  });
});

describe("piastra: casi limite", () => {
  it("equilibrio di forze e momenti", () => {
    const p = ripartisci({ ...CASO, N: -5, Mx: 3, My: 1.5 });
    expect(p.equilibrio).toBe(true);
    expect(p.T - p.C).toBeCloseTo(-5, 3);
    expect((p.T * p.yT - p.C * p.yC) / 1000).toBeCloseTo(3, 3);
    expect((-(p.T * p.xT - p.C * p.xC)) / 1000).toBeCloseTo(1.5, 3);
  });
  it("trazione centrata: parti uguali; compressione: nessun ancorante teso", () => {
    const t = ripartisci({ ...CASO, N: 20, Mx: 0, My: 0 });
    for (const a of t.ancoranti) expect(a.N).toBeCloseTo(5, 2);
    const c = verificaPiastra({ ...CASO, N: -20, Mx: 0, My: 0 });
    expect(c.trazione.length).toBe(0); expect(c.rip.T).toBe(0);
  });
  it("ancorante singolo in trazione centrata", () => {
    const a = ripartisci({ ...CASO, nx: 1, ny: 1, N: 4, Mx: 0, My: 0 });
    expect(a.equilibrio).toBe(true); expect(a.T).toBeCloseTo(4, 3);
  });
  it("torsione: il taglio cresce sugli ancoranti esterni", () => {
    const a = ripartisci({ ...CASO, Vx: 0, Vy: 0, Mz: 1 });
    vicino(a.ancoranti[0]!.V, 1000 / (4 * Math.hypot(50, 45)), 0.1);
  });
  it("bordo vicino riduce il cono e aggiunge la verifica del bordo", () => {
    const b = verificaPiastra({ ...CASO, cyp: 80 });
    expect(b.taglio.some((v) => v.nome.includes("+y"))).toBe(true);
    const lib = verificaPiastra(CASO), m = verificaPiastra({ ...CASO, cym: 80 });
    expect(trova(m.trazione, "Cono").Rd).toBeLessThan(trova(lib.trazione, "Cono").Rd);
  });
  it("senza dati ETA l'esito è «dati mancanti»", () => {
    const r = verificaPiastra({ ...CASO, NRks: 0, tauRk: 0 });
    expect(r.esito).toBe("dati mancanti"); expect(r.mancano.length).toBe(2);
  });
  it("area dell'unione", () => { expect(areaUnione([[0, 2, 0, 2], [1, 3, 0, 2]])).toBeCloseTo(6, 9); });
});
