import { describe, expect, it } from "vitest";
import { allarga, apertura, tagliaLinee } from "./poligoni";

const area = (p: [number, number][]) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]!; return s + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);

describe("poligoni con Clipper2", () => {
  it("allarga un quadrato 10 × 10 di 0,5 m con spigoli vivi: 11 × 11", () => {
    const [p] = allarga([[[0, 0], [10, 0], [10, 10], [0, 10]]], 0.5);
    expect(area(p!)).toBeCloseTo(121, 3);
  });
  it("l'apertura toglie un muro sottile che sporge e lascia il rettangolo esatto", () => {
    const [p] = apertura([[0, 0], [70, 0], [70, -16], [70.3, -16], [70.3, 0], [100, 0], [100, 50], [0, 50]], 1);
    expect(area(p!)).toBeCloseTo(5000, 2);
    expect(Math.min(...p!.map((q) => q[1]))).toBeCloseTo(0, 3);
  });
  it("taglia una linea: tiene i tratti fuori dal quadrato con la stessa quota", () => {
    const fuori = tagliaLinee([[[-5, 5, 8], [15, 5, 8]]], [[[0, 0], [10, 0], [10, 10], [0, 10]]], false);
    expect(fuori.length).toBe(2);
    expect(fuori.flat().every((q) => q[2] === 8)).toBe(true);
    expect(fuori.map((l) => Math.abs(l[1]![0] - l[0]![0])).sort()).toEqual([5, 5]);
  });
});
