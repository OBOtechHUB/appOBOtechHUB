import { describe, expect, it } from "vitest";
import { areaAnello, geometria, poligoni } from "./mvt";

describe("riquadri vettoriali della mappa", () => {
  it("la geometria si legge a comandi: MoveTo, LineTo, ClosePath", () => {
    // MoveTo(1) a (3,4); LineTo(2): +1,0 e 0,+1; ClosePath
    const comandi = [9, 6, 8, 18, 2, 0, 0, 2, 15];
    expect(geometria(comandi)).toEqual([[[3, 4], [4, 4], [4, 5]]]);
  });
  it("comando sconosciuto o geometria interrotta: errore chiaro", () => {
    expect(() => geometria([11, 0, 0])).toThrow(/non valida/);
    expect(() => geometria([17, 2])).toThrow(/interrotta/);
  });
  it("area con segno: positiva per il contorno esterno", () => {
    expect(areaAnello([[0, 0], [2, 0], [2, 2], [0, 2]])).toBe(4);
    expect(areaAnello([[0, 0], [0, 2], [2, 2], [2, 0]])).toBe(-4);
  });
  it("un contorno esterno con il suo buco è un solo poligono", () => {
    const esterno: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2]];
    const buco: [number, number][] = [[0.5, 0.5], [0.5, 1], [1, 1], [1, 0.5]];
    const p = poligoni([esterno, buco]);
    expect(p).toHaveLength(1);
    expect(p[0]!.buchi).toHaveLength(1);
  });
  it("anelli con meno di 3 punti si scartano; due esterni = due poligoni", () => {
    const a: [number, number][] = [[0, 0], [1, 0], [1, 1]];
    const b: [number, number][] = [[5, 5], [6, 5], [6, 6]];
    expect(poligoni([[[0, 0], [1, 1]], a, b])).toHaveLength(2);
  });
});
