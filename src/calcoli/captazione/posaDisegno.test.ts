import { describe, expect, it } from "vitest";
import { astaAParete, astaDaProposta, versoParete } from "./posaAste";
import { CODICI_PARETE } from "./asteCatalogo";

const q = (x: number, y: number, b: number): [number, number][] => [[x, y], [x + b, y], [x + b, y + b], [x, y + b]];
describe("posa delle aste nel disegno e nel progetto", () => {
  it("a parete secondo la proposta o il codice; il set con base no", () => {
    expect(astaAParete({ origine: "proposta a parete" }, CODICI_PARETE)).toBe(true);
    expect(astaAParete({ origine: "proposta", codiceOBO: "5401879" }, CODICI_PARETE)).toBe(true);
    expect(astaAParete({ origine: "proposta", codiceOBO: "5403356" }, CODICI_PARETE)).toBe(false);
  });
  it("la proposta nuova sostituisce solo le aste di una proposta", () => {
    expect([{ origine: "proposta" }, { origine: "proposta a parete" }, { origine: "manuale" }, { origine: "ifc" }, {}].map(astaDaProposta)).toEqual([true, true, false, false, false]);
  });
  it("i supporti guardano la struttura", () => {
    const corpi = [{ impronta: q(0, 0, 40), altezzaGronda: 10 }, { impronta: q(10, 10, 4), quotaBase: 10, altezzaGronda: 2 }];
    const v = versoParete(corpi, { x: 9.9, y: 12, z: 11.5 })!;
    expect(v.dx).toBeCloseTo(1); expect(v.dy).toBeCloseTo(0); expect(v.distanza).toBeCloseTo(0.1);
    expect(versoParete(corpi, { x: 30, y: 30, z: 10 })).toBeNull();
  });
});
