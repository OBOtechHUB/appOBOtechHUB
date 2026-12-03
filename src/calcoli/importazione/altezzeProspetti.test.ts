import { describe, expect, it } from "vitest";
import type { P2, PoliCad, TestoCad } from "./analisiPianta";
import { areaPoligono } from "./analisiPianta";
import { altezzeDaProspetti, trovaProspetti } from "./altezzeProspetti";
import type { Vista } from "./viste";

// tutto in millimetri, come un disegno esportato da Revit
const linea = (a: P2, b: P2, layer = "A-WALL"): PoliCad => ({ layer, punti: [a, b], chiusa: false });
const scatola = (x: number, y: number, w: number, h: number, layer = "A-WALL"): PoliCad[] => [linea([x, y], [x + w, y], layer), linea([x + w, y], [x + w, y + h], layer), linea([x + w, y + h], [x, y + h], layer), linea([x, y + h], [x, y], layer)];
/** prospetto disegnato con origine (ox, oy): pezzi [da, a, altezza] in metri, finestre fitte per non lasciare colonne vuote */
function prospetto(ox: number, oy: number, pezzi: [number, number, number][], livelli = true): { poli: PoliCad[]; testi: TestoCad[] } {
  const poli: PoliCad[] = [], testi: TestoCad[] = [];
  for (const [da, a, h] of pezzi) for (let x = da; x < a; x += 1) poli.push(...scatola(ox + x * 1000, oy, 1000, h * 1000));
  if (livelli) {
    const fine = ox + pezzi[pezzi.length - 1]![1] * 1000;
    for (const [nome, q] of [["Piano terra", 0], ["Copertura bassa", 10000]] as const) {
      poli.push(linea([ox - 2000, oy + q], [fine + 3000, oy + q], "A-FLOR-LEVL"));
      testi.push({ layer: "A-FLOR-LEVL", x: fine + 1500, y: oy + q + 300, testo: nome }, { layer: "A-FLOR-LEVL", x: fine + 1500, y: oy + q - 400, testo: String(q) });
    }
  }
  return { poli, testi };
}

describe("altezze dai prospetti dello stesso file", () => {
  // pianta 40 × 20 m: metà ovest alta 10 m, metà est alta 20 m
  const impronta: P2[] = [[0, 0], [40000, 0], [40000, 20000], [0, 20000]];
  const sud = prospetto(100000, 0, [[0, 20, 10], [20, 40, 20]]);          // visto da sud: a destra c'è l'est
  const est = prospetto(200000, 0, [[0, 20, 20]], false);                 // visto da est: tutto alto 20 m (la parte alta copre), senza livelli
  const nord = prospetto(300000, 0, [[0, 20, 20], [20, 40, 10]]);         // visto da nord: specchiato, la parte alta è a sinistra
  const tratti = [...scatola(0, 0, 40000, 20000), ...sud.poli, ...est.poli, ...nord.poli, linea([100000, 21000], [112000, 33000], "OBO LPS")]; // un'asta già disegnata non conta
  const testi: TestoCad[] = [
    ...sud.testi, ...est.testi, ...nord.testi,
    { layer: "0", x: 15000, y: -3000, testo: "Via Roma" }, { layer: "0", x: 43000, y: 12000, testo: "Via Po" }, { layer: "0", x: 20000, y: 23000, testo: "Via Dante" },
    { layer: "0", x: 110000, y: -4000, testo: "Via Roma" }, { layer: "0", x: 205000, y: -4000, testo: "Via Po" }, { layer: "0", x: 310000, y: -4000, testo: "Via Dante" },
  ];
  const viste: Vista[] = [
    { x0: 0, y0: 0, x1: 40000, y1: 20000, tratti: 4 }, { x0: 98000, y0: 0, x1: 143000, y1: 33000, tratti: 100 },
    { x0: 200000, y0: 0, x1: 220000, y1: 20000, tratti: 100 }, { x0: 298000, y0: 0, x1: 343000, y1: 20000, tratti: 100 },
  ];
  const prospetti = trovaProspetti(tratti, testi, viste, 0, 0.001);

  it("riconosce i prospetti e la scritta in comune con la pianta", () => {
    expect(prospetti.map((p) => [p.vista, p.etichetta])).toEqual([[1, "Via Roma"], [2, "Via Po"], [3, "Via Dante"]]);
    expect(prospetti[0]!.analisi.sommita).toBeCloseTo(20, 1);       // l'asta OBO sopra il tetto non alza la sommità
    expect(prospetti[1]!.zeroRicavato).toBe(true);                   // senza livelli: zero dagli altri
    expect(prospetti[1]!.analisi.sommita - prospetti[1]!.correzione).toBeCloseTo(20, 1);
  });

  it("abbina ogni prospetto al suo lato e divide l'impronta per quota, dal verso giusto", () => {
    const r = altezzeDaProspetti(impronta, prospetti, 0.001);
    expect(r.abbinamenti.map((a) => [a.lato, a.usato])).toEqual([["sud", true], ["est", true], ["nord", true]]);
    expect(r.abbinamenti[0]!.larghezzaProspetto).toBeCloseTo(40, 0);
    expect(r.corpi.map((c) => c.altezza)).toEqual([10, 20]);
    expect(Math.abs(areaPoligono(r.corpi[0]!.impronta)) / 1e6).toBeCloseTo(800, 0);
    const alto = r.corpi[1]!;
    expect(alto.area).toBeGreaterThan(380); expect(alto.area).toBeLessThan(420);
    const xs = alto.impronta.map((p) => p[0] / 1000);
    expect(Math.min(...xs)).toBeGreaterThan(19); expect(Math.max(...xs)).toBeLessThan(41); // la parte alta è a EST
    expect(r.quotaIn(5000, 10000)).toBe(10); expect(r.quotaIn(35000, 10000)).toBe(20); expect(r.quotaIn(-5000, 0)).toBeNull();
  });

  it("senza una scritta in comune non indovina il lato; con il lato dato a mano sì", () => {
    const soli = trovaProspetti(tratti, testi.filter((t) => !/^Via/.test(t.testo)), viste, 0, 0.001);
    expect(soli.map((p) => p.vista)).toEqual([1, 3]); // restano quelli con i livelli
    const r = altezzeDaProspetti(impronta, soli, 0.001);
    expect(r.corpi).toHaveLength(0); expect(r.abbinamenti.every((a) => !a.usato)).toBe(true);
    const mano = altezzeDaProspetti(impronta, soli, 0.001, { 1: [0, -1] });
    expect(mano.corpi.map((c) => c.altezza)).toEqual([10, 20]);
  });
});
