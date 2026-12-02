/**
 * Area di raccolta di una struttura di forma qualsiasi (CEI EN IEC 62305-2, metodo grafico):
 * superficie delimitata dalla linea che sta a distanza r dal perimetro della pianta
 * (r = 3·H per AD, r = rM per AM). Vale anche per piante concave (a L, a U, trapezi, corti interne)
 * e per più corpi: le parti che si sovrappongono si contano una volta sola.
 *
 * Calcolo: per ogni riga orizzontale si trovano esattamente i tratti dentro la zona
 * (interno dei poligoni + "capsule" di raggio r attorno a ogni lato), poi si integra sulle righe.
 * Errore < 0,1 % con le righe usate.
 */
export type P2 = readonly [number, number];

type Intervallo = [number, number];

function intervalliPoligono(p: readonly P2[], y: number, out: Intervallo[]) {
  const xs: number[] = [];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i]!, [xj, yj] = p[j]!;
    if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
  }
  xs.sort((a, b) => a - b);
  for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k]!, xs[k + 1]!]);
}

/** tratto della riga y a distanza ≤ r dal segmento AB (insieme convesso: un solo intervallo) */
function intervalloCapsula(a: P2, b: P2, r: number, y: number): Intervallo | null {
  let lo = Infinity, hi = -Infinity;
  for (const [px, py] of [a, b]) {
    const dy = y - py;
    if (Math.abs(dy) <= r) { const s = Math.sqrt(r * r - dy * dy); lo = Math.min(lo, px - s); hi = Math.max(hi, px + s); }
  }
  const dx = b[0] - a[0], dyS = b[1] - a[1], len = Math.hypot(dx, dyS);
  if (len > 0) {
    const nx = (-dyS / len) * r, ny = (dx / len) * r;
    const q: P2[] = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
    for (let i = 0, j = 3; i < 4; j = i++) {
      const [xi, yi] = q[i]!, [xj, yj] = q[j]!;
      if ((yi > y) !== (yj > y) || yi === y) {
        const x = yi === yj ? xi : xi + ((y - yi) * (xj - xi)) / (yj - yi);
        lo = Math.min(lo, x); hi = Math.max(hi, x);
        if (yi === yj) { lo = Math.min(lo, xj); hi = Math.max(hi, xj); }
      }
    }
  }
  return lo <= hi ? [lo, hi] : null;
}

function lunghezzaUnione(iv: Intervallo[]): number {
  if (!iv.length) return 0;
  iv.sort((a, b) => a[0] - b[0]);
  let tot = 0, [s, e] = iv[0]!;
  for (let k = 1; k < iv.length; k++) {
    const [a, b] = iv[k]!;
    if (a > e) { tot += e - s; s = a; e = b; } else if (b > e) e = b;
  }
  return tot + (e - s);
}

/**
 * Area (m²) dei punti dentro la pianta o a distanza ≤ r dal suo perimetro.
 * r può essere un numero (uguale per tutti i corpi) o un valore per ogni corpo (corpi di altezza diversa:
 * ogni corpo ha la sua zona a 3·h, il risultato è l'unione).
 */
export function areaZona(poligoni: readonly (readonly P2[])[], r: number | readonly number[], righe?: number): number {
  const pp: (readonly P2[])[] = [], rr: number[] = [];
  poligoni.forEach((p, i) => {
    if (p.length < 3) return;
    const v = typeof r === "number" ? r : (r[i] ?? 0);
    if (!Number.isFinite(v) || v < 0) throw new Error("Distanza non valida");
    pp.push(p); rr.push(v);
  });
  if (!pp.length) return 0;
  let y0 = Infinity, y1 = -Infinity, lati = 0;
  pp.forEach((p, i) => { lati += p.length; for (const [, y] of p) { y0 = Math.min(y0, y - rr[i]!); y1 = Math.max(y1, y + rr[i]!); } });
  // piante con moltissimi vertici: meno righe, il tempo resta sotto il mezzo secondo (errore comunque < 0,5 %)
  const n = righe ?? Math.max(400, Math.min(2000, Math.round(3e6 / lati)));
  const h = (y1 - y0) / n;
  if (!(h > 0)) return 0;
  let area = 0;
  const iv: Intervallo[] = [];
  for (let k = 0; k < n; k++) {
    const y = y0 + (k + 0.5) * h;
    iv.length = 0;
    for (let q = 0; q < pp.length; q++) {
      const p = pp[q]!, rq = rr[q]!;
      intervalliPoligono(p, y, iv);
      if (rq > 0) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const a = p[j]!, b = p[i]!;
        if (y < Math.min(a[1], b[1]) - rq || y > Math.max(a[1], b[1]) + rq) continue;
        const t = intervalloCapsula(a, b, rq, y); if (t) iv.push(t);
      }
    }
    area += lunghezzaUnione(iv) * h;
  }
  return area;
}

/**
 * AD di una pianta qualsiasi: zona a distanza 3·H dal perimetro.
 * H può essere un'altezza sola o una per corpo (struttura con parti di altezza diversa).
 */
export function areaRaccoltaPianta(poligoni: readonly (readonly P2[])[], H: number | readonly number[]): number {
  const hh = typeof H === "number" ? [H] : H;
  if (!hh.every((v) => Number.isFinite(v) && v >= 0)) throw new Error("Altezza non valida");
  return areaZona(poligoni, typeof H === "number" ? 3 * H : H.map((v) => 3 * v));
}

/** Area e perimetro della pianta (unione dei corpi, per la scheda dei dati). */
export function misurePianta(poligoni: readonly (readonly P2[])[]): { area: number; perimetro: number; L: number; W: number } {
  const pp = poligoni.filter((p) => p.length >= 3);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, per = 0;
  for (const p of pp) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [x, y] = p[i]!; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    per += Math.hypot(x - p[j]![0], y - p[j]![1]);
  }
  const dx = pp.length ? x1 - x0 : 0, dy = pp.length ? y1 - y0 : 0;
  return { area: areaZona(pp, 0), perimetro: per, L: Math.max(dx, dy), W: Math.min(dx, dy) };
}

function involucro(punti: P2[]): P2[] {
  const p = [...punti].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const x = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: P2[] = [], up: P2[] = [];
  for (const q of p) { while (lo.length >= 2 && x(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && x(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/**
 * AM di una pianta qualsiasi (zona a distanza rM = 350/Uw): con rM di centinaia di metri conta il contorno esterno,
 * quindi si usa l'involucro convesso dei corpi: P·rM + π·rM², come la formula A.8 per il rettangolo 2·rM·(L+W) + π·rM²
 * (stesso valore per i rettangoli, appena per eccesso per le piante concave).
 */
export function areaVicinanzePianta(poligoni: readonly (readonly P2[])[], Uw = 2.5): number {
  const h = involucro(poligoni.flatMap((p) => [...p]));
  if (h.length < 3) return 0;
  const rM = 350 / Uw;
  let P = 0;
  for (let i = 0, j = h.length - 1; i < h.length; j = i++) P += Math.hypot(h[i]![0] - h[j]![0], h[i]![1] - h[j]![1]);
  return P * rM + Math.PI * rM * rM;
}
