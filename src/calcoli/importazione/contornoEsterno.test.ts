import { describe, expect, it } from "vitest";
import { anelliDaMaschera, areaConSegno, semplificaAnello } from "./contornoEsterno";

type P2 = [number, number];

describe("contorno esterno dell'edificio", () => {
  it("area con segno: antiorario positiva", () => {
    expect(areaConSegno([[0, 0], [4, 0], [4, 3], [0, 3]])).toBe(12);
    expect(areaConSegno([[0, 0], [0, 3], [4, 3], [4, 0]])).toBe(-12);
  });
  it("la semplificazione toglie i punti allineati e non cambia l'area", () => {
    const quadrato: P2[] = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
    const s = semplificaAnello(quadrato, 0.01);
    expect(s.length).toBe(4);
    expect(Math.abs(areaConSegno(s))).toBeCloseTo(4, 9);
  });
  it("un anello con meno di 5 punti resta com'è", () => {
    const tri: P2[] = [[0, 0], [1, 0], [0, 1]];
    expect(semplificaAnello(tri, 1)).toBe(tri);
  });
  it("la maschera 3×3 tutta piena dà un solo anello di area 9", () => {
    const anelli = anelliDaMaschera(new Uint8Array(9).fill(1), 3, 3, 0, 0, 1);
    expect(anelli).toHaveLength(1);
    expect(Math.abs(areaConSegno(anelli[0]!))).toBeCloseTo(9, 9);
  });
  it("la maschera con un buco al centro dà due anelli: contorno e buco", () => {
    const m = new Uint8Array(9).fill(1); m[4] = 0;
    const anelli = anelliDaMaschera(m, 3, 3, 0, 0, 1);
    expect(anelli).toHaveLength(2);
    const aree = anelli.map((a) => Math.abs(areaConSegno(a))).sort((a, b) => a - b);
    expect(aree[0]).toBeCloseTo(1, 9);
    expect(aree[1]).toBeCloseTo(9, 9);
  });
  it("origine e cella spostano e scalano l'anello", () => {
    const anelli = anelliDaMaschera(new Uint8Array([1]), 1, 1, 10, 20, 2);
    const xs = anelli[0]!.map((p) => p[0]), ys = anelli[0]!.map((p) => p[1]);
    expect(Math.min(...xs)).toBe(10); expect(Math.max(...xs)).toBe(12);
    expect(Math.min(...ys)).toBe(20); expect(Math.max(...ys)).toBe(22);
  });
});
