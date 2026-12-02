import { describe, expect, test } from "vitest";
import { areaRaccolta } from "./areaRaccolta";
import { areaRaccoltaPianta, areaVicinanzePianta, areaZona, misurePianta, type P2 } from "./areaRaccoltaPianta";
import { areaVicinanze } from "./rischioR1";

const rett = (L: number, W: number, x = 0, y = 0): P2[] => [[x, y], [x + L, y], [x + L, y + W], [x, y + W]];
const vicino = (a: number, b: number, tol = 1e-3) => expect(Math.abs(a - b) / b).toBeLessThan(tol);

describe("area di raccolta di una pianta qualsiasi", () => {
  test("rettangolo: uguale alla formula L·W + 6H(L+W) + 9πH²", () => {
    vicino(areaRaccoltaPianta([rett(60, 40)], 8), areaRaccolta(60, 40, 8));
    vicino(areaRaccoltaPianta([rett(10, 10)], 42), areaRaccolta(10, 10, 42));
  });
  test("rettangolo ruotato: stesso risultato", () => {
    const a = Math.PI / 7, R = (p: P2): P2 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    vicino(areaRaccoltaPianta([rett(60, 40).map(R)], 8), areaRaccolta(60, 40, 8));
  });
  test("trapezio (convesso): A + P·3H + π(3H)²", () => {
    const t: P2[] = [[0, 0], [100, 0], [80, 60], [0, 60]];
    const m = misurePianta([t]), r = 3 * 42;
    vicino(m.area, 100 * 60 - 0.5 * 20 * 60);
    vicino(areaRaccoltaPianta([t], 42), m.area + m.perimetro * r + Math.PI * r * r);
  });
  test("pianta a L (concava): meno della formula con il rettangolo d'ingombro", () => {
    const l: P2[] = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]];
    const ad = areaRaccoltaPianta([l], 10);
    expect(ad).toBeLessThan(areaRaccolta(60, 50, 10));
    expect(ad).toBeGreaterThan(misurePianta([l]).area);
  });
  test("due corpi sovrapposti: la parte comune si conta una volta", () => {
    vicino(areaZona([rett(10, 10), rett(10, 10)], 0), 100);
    vicino(areaZona([rett(10, 10), rett(10, 10, 5, 0)], 0), 150);
  });
  test("AM: rettangolo uguale alla formula, pianta a L come il suo involucro", () => {
    vicino(areaVicinanzePianta([rett(60, 40)], 2.5), areaVicinanze(60, 40, 2.5));
    expect(areaVicinanzePianta([[[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]]], 2.5)).toBeLessThanOrEqual(areaVicinanze(60, 50, 2.5));
  });
  test("corpi di altezza diversa: ogni corpo con la sua zona a 3·h (torre su un corpo basso)", () => {
    const basso = rett(100, 60), torre = rett(20, 20, 40, 20);
    const ad = areaRaccoltaPianta([basso, torre], [10, 40]);
    // la torre da sola copre già tutto il corpo basso con il suo raggio di 120 m? no: 100 m di corpo, quindi vale l'unione
    expect(ad).toBeGreaterThan(areaRaccolta(20, 20, 40));
    expect(ad).toBeGreaterThan(areaRaccolta(100, 60, 10));
    expect(ad).toBeLessThan(areaRaccolta(100, 60, 40));
    vicino(areaRaccoltaPianta([basso, torre], [10, 10]), areaRaccolta(100, 60, 10));
  });
  test("senza pianta: zero", () => expect(areaRaccoltaPianta([], 10)).toBe(0));
});
