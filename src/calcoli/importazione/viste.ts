/**
 * Un file CAD può contenere più disegni affiancati (pianta delle coperture, altre piante, i quattro prospetti,
 * i particolari): qui si riconoscono i «disegni» separati da spazio vuoto, così chi importa sceglie quale usare
 * e l'analisi dei contorni lavora solo su quello. Logica pura, nell'unità del file.
 */
import type { PoliCad, TestoCad } from "./analisiPianta";

export type Zona = { x0: number; y0: number; x1: number; y1: number };
/** `nome`: il file da cui viene il disegno, quando si caricano più file insieme */
export type Vista = Zona & { tratti: number; nome?: string };

const LATO_GRIGLIA = 420;

/** Estremi «robusti» dei punti: si ignorano i pochi tratti lontanissimi che allargherebbero la griglia. */
function estremi(poli: PoliCad[]): Zona | null {
  const passo = Math.max(1, Math.floor(poli.length / 200000));
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < poli.length; i += passo) { const p = poli[i]!.punti[0]; if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) { xs.push(p[0]); ys.push(p[1]); } }
  if (xs.length < 2) return null;
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (v: number[], f: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(f * (v.length - 1))))]!;
  const x0 = q(xs, 0.002), x1 = q(xs, 0.998), y0 = q(ys, 0.002), y1 = q(ys, 0.998);
  const mx = (x1 - x0) * 0.03 + 1e-9, my = (y1 - y0) * 0.03 + 1e-9;
  return { x0: x0 - mx, y0: y0 - my, x1: x1 + mx, y1: y1 + my };
}

/**
 * I disegni separati del file, dal più ricco di linee. Un solo elemento (o nessuno) = il file è un disegno solo.
 * Due gruppi di linee sono lo stesso disegno se distano meno di circa 1/140 del lato maggiore del file.
 */
export function visteDelDisegno(poli: PoliCad[]): Vista[] {
  const e = estremi(poli); if (!e) return [];
  const lato = Math.max(e.x1 - e.x0, e.y1 - e.y0); if (!(lato > 0)) return [];
  const cella = lato / LATO_GRIGLIA;
  const nx = Math.max(1, Math.ceil((e.x1 - e.x0) / cella)), ny = Math.max(1, Math.ceil((e.y1 - e.y0) / cella));
  const conta = new Uint32Array(nx * ny);
  const segna = (x: number, y: number) => { const i = Math.floor((x - e.x0) / cella), j = Math.floor((y - e.y0) / cella); if (i >= 0 && j >= 0 && i < nx && j < ny) conta[j * nx + i]!++; };
  for (const p of poli) {
    const pts = p.punti;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k]!; segna(a[0], a[1]);
      const b = pts[k + 1] ?? (p.chiusa && k > 0 ? pts[0] : undefined); if (!b) continue;
      // i tratti lunghi segnano anche le celle che attraversano (al massimo 60 passi)
      const n = Math.min(60, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / cella));
      for (let s = 1; s < n; s++) segna(a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n);
    }
  }
  // celle piene allargate di una cella: due gruppi separati da meno di tre celle vuote diventano uno
  const piena = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (conta[j * nx + i]) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < nx && b < ny) piena[b * nx + a] = 1; }
  const gruppo = new Int32Array(nx * ny).fill(-1);
  const viste: (Vista & { celle: number })[] = [];
  const pila: number[] = [];
  for (let c0 = 0; c0 < piena.length; c0++) {
    if (!piena[c0] || gruppo[c0] !== -1) continue;
    const g = viste.length; let i0 = nx, i1 = -1, j0 = ny, j1 = -1, tratti = 0, celle = 0;
    pila.push(c0); gruppo[c0] = g;
    while (pila.length) {
      const c = pila.pop()!, i = c % nx, j = (c - i) / nx;
      if (conta[c]) { tratti += conta[c]!; celle++; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
      if (i > 0 && piena[c - 1] && gruppo[c - 1] === -1) { gruppo[c - 1] = g; pila.push(c - 1); }
      if (i < nx - 1 && piena[c + 1] && gruppo[c + 1] === -1) { gruppo[c + 1] = g; pila.push(c + 1); }
      if (j > 0 && piena[c - nx] && gruppo[c - nx] === -1) { gruppo[c - nx] = g; pila.push(c - nx); }
      if (j < ny - 1 && piena[c + nx] && gruppo[c + nx] === -1) { gruppo[c + nx] = g; pila.push(c + nx); }
    }
    viste.push({ x0: e.x0 + i0 * cella, y0: e.y0 + j0 * cella, x1: e.x0 + (i1 + 1) * cella, y1: e.y0 + (j1 + 1) * cella, tratti, celle });
  }
  // via le briciole: scritte isolate, simboli, pezzi più piccoli del 4 % del file o con pochissime linee
  const totale = viste.reduce((s, v) => s + v.tratti, 0);
  return viste
    .filter((v) => Math.max(v.x1 - v.x0, v.y1 - v.y0) >= lato * 0.04 && v.tratti >= Math.max(20, totale * 0.0005))
    .sort((a, b) => b.tratti - a.tratti)
    .map(({ celle: _celle, ...v }) => v);
}

const dentro = (z: Zona, x: number, y: number) => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;

/** I tratti che stanno nella zona (tutti i punti dentro) e i testi della zona. */
export function nellaZona(poli: PoliCad[], testi: TestoCad[], z: Zona): { poli: PoliCad[]; testi: TestoCad[] } {
  return { poli: poli.filter((p) => p.punti.length > 0 && p.punti.every((q) => dentro(z, q[0], q[1]))), testi: testi.filter((t) => dentro(z, t.x, t.y)) };
}

/** Tratti scelti a campione per l'anteprima (al massimo `max`), come segmenti [x1, y1, x2, y2]. */
export function campioneTratti(poli: PoliCad[], max = 120000): number[][] {
  let n = 0; for (const p of poli) n += Math.max(1, p.punti.length - 1);
  const passo = Math.max(1, Math.ceil(n / max)), out: number[][] = [];
  let k = 0;
  for (const p of poli) for (let i = 0; i + 1 < p.punti.length; i++) if (k++ % passo === 0) out.push([p.punti[i]![0], p.punti[i]![1], p.punti[i + 1]![0], p.punti[i + 1]![1]]);
  return out;
}
