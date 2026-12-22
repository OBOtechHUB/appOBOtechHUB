import { describe, expect, it } from "vitest";
import { elementoSulTetto } from "./elementoSulTetto";
import { proponiCaptazione } from "../captazione/proponiCaptazione";
import type { Corpo } from "./tipi";

const tetto: Corpo = { id: "C", nome: "Corpo", impronta: [[0, 0], [60, 0], [60, 40], [0, 40]], quotaBase: 0, altezzaGronda: 8, tipoTetto: "piano", altezzaColmo: 8 };

describe("elemento aggiunto a mano sulla copertura", () => {
  it("pannelli fonoassorbenti: 10 × 0,3 × 3 m appoggiati sul tetto, paralleli al lato lungo", () => {
    const e = elementoSulTetto([30, 20, 8], "barriera", { L: 10, W: 0.3, H: 3 }, tetto, "B");
    expect(e.quotaBase).toBe(8);
    expect(e.ruolo).toBe("impianto");
    const xs = e.impronta.map((p) => p[0]), ys = e.impronta.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10, 6);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.3, 6);
  });
  it("clic a terra dentro il corpo: si appoggia comunque sul tetto", () => {
    expect(elementoSulTetto([10, 10, 0], "impianto", { L: 3, W: 2, H: 1.5 }, tetto, "I").quotaBase).toBe(8);
  });
  it("con l'angolo scelto ruota", () => {
    const e = elementoSulTetto([30, 20, 8], "impianto", { L: 4, W: 2, H: 1, angolo: 90 }, tetto, "I");
    const xs = e.impronta.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2, 6);
  });
  it("la proposta non mette maglia sopra i pannelli e li protegge", () => {
    const e = elementoSulTetto([30, 20, 8], "barriera", { L: 10, W: 0.3, H: 3 }, tetto, "B");
    const p = proponiCaptazione([tetto, e], { raggio: 30, latoMaglia: 10, distanzaCalate: 10 });
    expect(p.conduttori.filter((c) => c.tipo === "captazione" && !p.aste.some((a) => a.x === c.punti[0]![0] && a.y === c.punti[0]![1])).every((c) => c.punti.every((q) => q[2] < 9))).toBe(true);
    expect(p.combinata.esito).toBe("adeguata");
  }, 120000);
});
