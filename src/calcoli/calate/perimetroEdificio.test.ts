import { describe, expect, it } from "vitest";
import { altezzaEdificio, perimetroEdificio, vuotoMassimo } from "./perimetroEdificio";
import { proponiCalate } from "@/calcoli/captazione/proponiCaptazione";

type P2 = [number, number];
const r = (x: number, y: number, b: number, h: number): P2[] => [[x, y], [x + b, y], [x + b, y + h], [x, y + h]];
const corpo = (nome: string, impronta: P2[], z = 10) => ({ id: nome, nome, impronta, quotaBase: 0, altezzaGronda: z });

describe("perimetro dell'edificio per le calate", () => {
  it("non somma impianti sul tetto e piani arretrati", () => {
    const c = [corpo("Base", r(0, 0, 60, 40)), corpo("Piano arretrato", r(10, 10, 30, 20), 14), corpo("Impianto sul tetto 1", r(5, 5, 4, 3), 16)];
    expect(perimetroEdificio(c)).toBeCloseTo(200, 6); expect(altezzaEdificio(c)).toBe(14);
  });
  it("conta una volta la facciata comune a due piani e toglie il lato in comune tra corpi affiancati", () => {
    expect(perimetroEdificio([corpo("A", r(0, 0, 60, 40)), corpo("B", r(0, 0, 30, 40), 14)])).toBeCloseTo(200, 6);
    expect(perimetroEdificio([corpo("A", r(0, 0, 60, 40)), corpo("B", r(60, 10, 20, 20))])).toBeCloseTo(240, 6);
  });
  it("il vuoto più lungo si misura lungo il contorno", () => {
    const v = vuotoMassimo([corpo("A", r(0, 0, 60, 40))], [[0, 0], [60, 0], [60, 40]])!;
    expect(v.distanza).toBeCloseTo(100, 6); expect(vuotoMassimo([corpo("A", r(0, 0, 60, 40))], [[0, 0]])).toBeNull();
  });
  it("la proposta non lascia scoperto un lato coperto solo in parte da un altro corpo", () => {
    const c = [corpo("A", r(0, 0, 100, 40)), corpo("B", r(30, 40, 40, 20), 14)], v = vuotoMassimo(c, proponiCalate(c, 20).map((k) => k.punto))!;
    expect(v.distanza).toBeLessThanOrEqual(20 + 1e-6);
  });
});
