import { describe, expect, it } from "vitest";
import { dentroPoligono, limitiModello, locale, rettangolo } from "./geometria";
import type { ModelloEdificio, Punto2 } from "./tipi";

const modello = (...corpi: ReturnType<typeof rettangolo>[]) => ({ corpi }) as unknown as ModelloEdificio;

describe("geometria dell'edificio", () => {
  it("rettangolo: impronta, altezze e dimensioni non valide", () => {
    const c = rettangolo(20, 10, 8, "a", 5, 3);
    expect(c.impronta).toEqual([[5, 3], [25, 3], [25, 13], [5, 13]]);
    expect(c.altezzaGronda).toBe(8); expect(c.altezzaColmo).toBe(8); expect(c.tipoTetto).toBe("piano");
    expect(() => rettangolo(0, 10, 8, "a")).toThrow();
    expect(() => rettangolo(20, -1, 8, "a")).toThrow();
    expect(() => rettangolo(20, 10, Number.NaN, "a")).toThrow();
  });
  it("limiti di un solo rettangolo: esatti", () => {
    expect(limitiModello(modello(rettangolo(20, 10, 8, "a")))).toMatchObject({ L: 20, W: 10, H: 8, approssimato: false });
  });
  it("limiti di più corpi: ingombro totale, altezza massima, segnalato come approssimato", () => {
    const l = limitiModello(modello(rettangolo(20, 10, 8, "a"), rettangolo(5, 5, 12, "b", 20, 0)));
    expect(l).toMatchObject({ minX: 0, maxX: 25, L: 25, W: 10, H: 12, approssimato: true });
  });
  it("modello vuoto: tutto zero", () => {
    expect(limitiModello(modello())).toMatchObject({ L: 0, W: 0, H: 0, approssimato: false });
  });
  it("punto dentro o fuori da un poligono (anche a L)", () => {
    const elle: Punto2[] = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
    expect(dentroPoligono(2, 2, elle)).toBe(true);
    expect(dentroPoligono(2, 8, elle)).toBe(true);
    expect(dentroPoligono(8, 8, elle)).toBe(false);
    expect(dentroPoligono(-1, 2, elle)).toBe(false);
  });
  it("coordinate locali in metri dall'origine", () => {
    const o = { lat: 45, lon: 9 };
    expect(locale(45, 9, o)).toEqual([0, 0]);
    const [x, y] = locale(45.001, 9.001, o);
    expect(y).toBeCloseTo(111.32, 1);   // un millesimo di grado di latitudine ≈ 111 m
    expect(x).toBeCloseTo(78.71, 1);    // di longitudine a 45° ≈ 79 m
  });
});
