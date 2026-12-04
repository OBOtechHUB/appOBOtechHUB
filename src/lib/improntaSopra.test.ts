import { describe, it, expect } from "vitest";
import { improntaSopra, quotaMinimaCopertura } from "./importEdificio";
import type { Corpo } from "@/calcoli/edificio/tipi";

/** due triangoli orizzontali che fanno un rettangolo alla quota z */
const lastra = (x0: number, y0: number, x1: number, y1: number, z: number) => [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z];

describe("parti basse di un modello 3D", () => {
  const corpo = { id: "m", nome: "modello", impronta: [[0, 0], [60, 0], [60, 20], [0, 20]], quotaBase: 0, altezzaGronda: 20, altezzaColmo: 20, tipoTetto: "piano", mesh: { posizioni: [...lastra(0, 0, 20, 20, 20), ...lastra(20, 0, 60, 20, 0.8)] } } as unknown as Corpo;
  it("sotto 3 m (o un quarto dell'altezza) non è una copertura", () => {
    expect(quotaMinimaCopertura(corpo)).toBe(3);
    expect(quotaMinimaCopertura({ ...corpo, altezzaGronda: 6, altezzaColmo: 6 } as Corpo)).toBe(1.5);
  });
  it("il perimetro delle calate segue l'edificio alto, non il piazzale", () => {
    const xs = improntaSopra(corpo, 3).map((p) => p[0]);
    expect(Math.max(...xs)).toBeLessThan(25);
    expect(Math.min(...xs)).toBeLessThan(2);
  });
});
