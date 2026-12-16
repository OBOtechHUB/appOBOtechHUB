import { describe, expect, it } from "vitest";
import { triangoliDaGeometria, unisciTriangoli } from "./superfici3D";

const vicini = (a: ArrayLike<number>, b: number[]) => { expect(a.length).toBe(b.length); b.forEach((v, i) => expect(a[i]).toBeCloseTo(v, 5)); };

describe("triangoli per la sfera rotolante", () => {
  it("modello con Y verso l'alto: Y diventa la quota, Z diventa -Y", () => {
    const t = triangoliDaGeometria([1, 2, 3, 0, 0, 0, 1, 0, 0]);
    vicini(t, [1, -3, 2, 0, 0, 0, 1, 0, 0]);
  });
  it("con Z verso l'alto le coordinate restano", () => {
    vicini(triangoliDaGeometria([1, 2, 3, 0, 0, 0, 1, 0, 0], { yVersoAlto: false }), [1, 2, 3, 0, 0, 0, 1, 0, 0]);
  });
  it("scala e traslazione: da millimetri a metri nel sistema del progetto", () => {
    vicini(triangoliDaGeometria([1000, 2000, 3000, 0, 0, 0, 0, 0, 0], { yVersoAlto: false, scala: 0.001, traslazione: [10, 20, 30] }), [11, 22, 33, 10, 20, 30, 10, 20, 30]);
  });
  it("geometria con indici: i vertici si riusano", () => {
    const pos = [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0];
    const t = triangoliDaGeometria(pos, { indici: [0, 1, 2, 1, 3, 2], yVersoAlto: false });
    expect(t.length).toBe(18);
    vicini(t.slice(9, 12), [1, 0, 0]);
  });
  it("unisce più blocchi nell'ordine dato", () => {
    vicini(unisciTriangoli([[1, 2, 3], [4, 5]]), [1, 2, 3, 4, 5]);
    expect(unisciTriangoli([]).length).toBe(0);
  });
});
