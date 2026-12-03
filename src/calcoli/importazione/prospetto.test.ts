import { describe, expect, test } from "vitest";
import type { PoliCad, TestoCad } from "./analisiPianta";
import { analizzaProspetto, numeroQuota, quotaSulTratto, testoPulito } from "./prospetto";

const linea = (layer: string, x1: number, y1: number, x2: number, y2: number): PoliCad => ({ layer, punti: [[x1, y1], [x2, y2]], chiusa: false });
const rett = (layer: string, x1: number, y1: number, x2: number, y2: number): PoliCad => ({ layer, punti: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], chiusa: true });
const testo = (t: string, x: number, y: number, layer = "A-FLOR-LEVL"): TestoCad => ({ layer, x, y, testo: t });

/** prospetto in millimetri come lo esporta Revit: corpo basso 30 × 6 m, torre 10 × 20 m, interrato fino a −3 m */
function disegno(spostaY = 0) {
  const tratti: PoliCad[] = [
    rett("A-WALL", 0, -3000 + spostaY, 30000, 6000 + spostaY), rett("A-WALL", 10000, 6000 + spostaY, 20000, 20000 + spostaY),
    linea("A-ROOF", 12000, 20000 + spostaY, 12000, 20800 + spostaY), // antenna: larga meno di 1 m, non fa gradino
    ...[0, 130, 6000, 20000].map((q) => linea("A-FLOR-LEVL", -5000, q + spostaY, 35000, q + spostaY)),
    linea("S-GRID", 5000, -5000 + spostaY, 5000, 30000 + spostaY), // asse della griglia: non è edificio
  ];
  const testi: TestoCad[] = [];
  for (const [nome, q] of [["Livello 0", 0], ["LEVEL 00_HPS", 130], ["LEVEL 01", 6000], ["ROOF LEVEL", 20000]] as const) {
    testi.push(testo(`\\A1;${nome}`, -4000, q + 484 + spostaY), testo(String(q), -3000, q - 207 + spostaY));
  }
  testi.push(testo("07", 5000, 31000 + spostaY, "S-GRID-IDEN"));
  return { tratti, testi };
}

describe("prospetto in CAD", () => {
  test("testi e numeri", () => {
    expect(testoPulito("{\\fArial|b0;ROOF\\PLEVEL}")).toBe("ROOF LEVEL");
    expect(numeroQuota("45200")).toBe(45200); expect(numeroQuota("+12,50")).toBe(12.5); expect(numeroQuota("-3.57 m")).toBe(-3.57);
    expect(numeroQuota("LEVEL 02")).toBeNull();
  });
  test("livelli con nome e quota, anche se due livelli sono a 13 cm", () => {
    const { tratti, testi } = disegno();
    const a = analizzaProspetto(tratti, testi, 0.001);
    expect(a.zero).toBe("numeri");
    expect(a.livelli).toEqual([{ nome: "Livello 0", quota: 0 }, { nome: "LEVEL 00_HPS", quota: 0.13 }, { nome: "LEVEL 01", quota: 6 }, { nome: "ROOF LEVEL", quota: 20 }]);
  });
  test("profilo: corpo basso, torre, corpo basso; l'asse della griglia e l'antenna non fanno gradini", () => {
    const { tratti, testi } = disegno();
    const a = analizzaProspetto(tratti, testi, 0.001);
    expect(a.larghezza).toBeCloseTo(30, 0); expect(a.sommita).toBeCloseTo(20.8, 1); expect(a.fondo).toBeCloseTo(-3, 1);
    const q = a.profilo.map((g) => Math.round(g.quota));
    expect(q[0]).toBe(6); expect(q).toContain(20); expect(q[q.length - 1]).toBe(6);
    expect(quotaSulTratto(a, 12, 18)?.prevalente).toBe(20);
    expect(quotaSulTratto(a, 22, 29)?.massima).toBeCloseTo(6, 1);
  });
  test("disegno spostato in alto: lo zero si ricava dai numeri scritti", () => {
    const { tratti, testi } = disegno(250000);
    const a = analizzaProspetto(tratti, testi, 0.001);
    expect(a.zero).toBe("numeri");
    expect(a.livelli.find((l) => l.nome === "ROOF LEVEL")?.quota).toBe(20);
    expect(a.sommita).toBeCloseTo(20.8, 1);
  });
  test("senza numeri: zero del disegno e avviso; senza livelli resta il profilo", () => {
    const { tratti } = disegno();
    const a = analizzaProspetto(tratti.filter((t) => t.layer !== "A-FLOR-LEVL"), [], 0.001);
    expect(a.livelli).toEqual([]); expect(a.avvisi.length).toBeGreaterThan(0); expect(a.sommita).toBeCloseTo(20.8, 1);
  });
});
