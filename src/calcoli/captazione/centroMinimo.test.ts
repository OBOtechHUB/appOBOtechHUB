import { describe, it, expect } from "vitest";
import { centroMinimo } from "./sferaRotolante";

/** Riferimento: la vecchia ricerca per sezione aurea sul massimo lungo il segmento. */
function riferimento(r: number, S: number[], x: number, y: number) {
  const r2 = r * r; let v = r;
  for (let k = 0; k < S.length; k += 6) {
    const [ax, ay, az, bx, by, bz] = [S[k]!, S[k + 1]!, S[k + 2]!, S[k + 3]!, S[k + 4]!, S[k + 5]!];
    const vx = bx - ax, vy = by - ay, wx = ax - x, wy = ay - y;
    const A = vx * vx + vy * vy, B = 2 * (wx * vx + wy * vy), Cq = wx * wx + wy * wy - r2;
    let t0 = 0, t1 = 1;
    if (A < 1e-12) { if (Cq >= 0) continue; } else {
      const disc = B * B - 4 * A * Cq; if (disc <= 0) continue;
      const sq = Math.sqrt(disc); t0 = Math.max(0, (-B - sq) / (2 * A)); t1 = Math.min(1, (-B + sq) / (2 * A)); if (t0 >= t1) continue;
    }
    const phi = (t: number) => az + t * (bz - az) + Math.sqrt(Math.max(0, r2 - ((wx + t * vx) ** 2 + (wy + t * vy) ** 2)));
    let lo = t0, hi = t1; const gr = 0.6180339887; let c1 = hi - gr * (hi - lo), c2 = lo + gr * (hi - lo); let f1 = phi(c1), f2 = phi(c2);
    for (let i = 0; i < 40 && hi - lo > 1e-6; i++) {
      if (f1 < f2) { lo = c1; c1 = c2; f1 = f2; c2 = lo + gr * (hi - lo); f2 = phi(c2); } else { hi = c2; c2 = c1; f2 = f1; c1 = hi - gr * (hi - lo); f1 = phi(c1); }
    }
    v = Math.max(v, f1, f2, phi(t0), phi(t1));
  }
  return v;
}

describe("centroMinimo: quota della sfera sopra i conduttori", () => {
  it("la forma chiusa coincide con la ricerca numerica (conduttori obliqui, orizzontali e verticali)", () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let maxd = 0;
    for (let q = 0; q < 3000; q++) {
      const S: number[] = [];
      for (let k = 0; k < 3; k++) S.push(rnd() * 60, rnd() * 60, rnd() * 50, rnd() * 60, rnd() * 60, rnd() * 50);
      if (q % 5 === 0) S.push(10, 10, 5, 10, 10, 20);
      const m: any = { r: 30, g: { x0: 0, y0: 0, passo: 1, nx: 0, ny: 0 }, srcCella: new Int32Array(0), srcQuota: new Float32Array(0), punte: new Float64Array(0), segmenti: Float64Array.from(S) };
      const x = rnd() * 70 - 5, y = rnd() * 70 - 5;
      maxd = Math.max(maxd, Math.abs(centroMinimo(m, x, y) - riferimento(30, S, x, y)));
    }
    expect(maxd).toBeLessThan(1e-6);
  });
});
