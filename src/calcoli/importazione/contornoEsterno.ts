/**
 * Contorno esterno di un disegno fatto di sole linee (muri a doppia linea, blocchi esplosi, niente polilinee chiuse):
 * le linee si disegnano su una griglia fine, si «chiudono» le aperture piccole (porte, giunti), si riempie da fuori
 * e quello che resta è l'impronta. Il bordo dell'impronta diventa un poligono semplificato.
 * È una proposta da controllare: i cortili chiusi restano dentro l'impronta. Logica pura, nell'unità del file.
 */
import type { P2, PoliCad } from "./analisiPianta";

import { apertura } from "@/calcoli/geometria/poligoni";

export type OpzioniContorno = { /** invece del contorno esterno, le zone chiuse dalle linee dentro l'edificio */ regioni?: boolean; /** parti più sottili di 2 × questa frazione del lato si tolgono (0 = tutte restano) */ sottile?: number; /** lato massimo della griglia in celle */ griglia?: number; /** aperture chiuse: frazione del lato maggiore del disegno */ chiusura?: number; /** area minima di un contorno, frazione dell'ingombro */ areaMinima?: number };

export function areaConSegno(p: P2[]): number { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]!; a += p[i]![0] * q[1] - q[0] * p[i]![1]; } return a / 2; }

/** Douglas–Peucker su un anello chiuso. */
export function semplificaAnello(anello: P2[], tol: number): P2[] {
  if (anello.length < 5) return anello;
  // si parte dai due punti più lontani, così l'anello si divide in due catene aperte
  let ia = 0, ib = 0, dm = -1;
  const p0 = anello[0]!;
  for (let i = 1; i < anello.length; i++) { const d = Math.hypot(anello[i]![0] - p0[0], anello[i]![1] - p0[1]); if (d > dm) { dm = d; ib = i; } }
  const catena = (da: number, a: number): P2[] => { const out: P2[] = []; for (let i = da; ; i = (i + 1) % anello.length) { out.push(anello[i]!); if (i === a) break; } return out; };
  const dp = (pts: P2[]): P2[] => {
    const tieni = new Uint8Array(pts.length); tieni[0] = 1; tieni[pts.length - 1] = 1;
    const pila: [number, number][] = [[0, pts.length - 1]];
    while (pila.length) {
      const [s, e] = pila.pop()!; if (e - s < 2) continue;
      const a = pts[s]!, b = pts[e]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      let im = -1, max = tol;
      for (let i = s + 1; i < e; i++) { const d = Math.abs((pts[i]![0] - a[0]) * dy - (pts[i]![1] - a[1]) * dx) / l; if (d > max) { max = d; im = i; } }
      if (im >= 0) { tieni[im] = 1; pila.push([s, im], [im, e]); }
    }
    return pts.filter((_, i) => tieni[i]);
  };
  const uno = dp(catena(ia, ib)), due = dp(catena(ib, ia));
  return [...uno.slice(0, -1), ...due.slice(0, -1)];
}

/**
 * Bordi di una maschera a celle (1 = dentro): anelli chiusi con il dentro a sinistra, quindi area positiva per i
 * contorni esterni e negativa per i buchi. Coordinate reali: origine (ox, oy), lato della cella `cella`.
 */
export function anelliDaMaschera(dentro: Uint8Array, nx: number, ny: number, ox: number, oy: number, cella: number): P2[][] {
  const W = nx + 1, prossimo = new Map<number, number[]>();
  const lato2 = (ax: number, ay: number, bx: number, by: number) => { const k = ay * W + ax; const l = prossimo.get(k); if (l) l.push(by * W + bx); else prossimo.set(k, [by * W + bx]); };
  const d = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && dentro[j * nx + i] === 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!dentro[j * nx + i]) continue;
    if (!d(i, j - 1)) lato2(i, j, i + 1, j);
    if (!d(i + 1, j)) lato2(i + 1, j, i + 1, j + 1);
    if (!d(i, j + 1)) lato2(i + 1, j + 1, i, j + 1);
    if (!d(i - 1, j)) lato2(i, j + 1, i, j);
  }
  const anelli: P2[][] = [];
  for (const [inizio, lista] of prossimo) {
    while (lista.length) {
      const anello: P2[] = []; let v = inizio, sicurezza = 0;
      for (;;) {
        const l = prossimo.get(v); if (!l || !l.length || sicurezza++ > 8e6) break;
        anello.push([ox + (v % W) * cella, oy + Math.floor(v / W) * cella]);
        v = l.pop()!;
        if (v === inizio) break;
      }
      if (anello.length >= 4) anelli.push(anello);
    }
  }
  return anelli;
}

/**
 * I contorni esterni delle linee date, dal più grande. Di solito uno solo (l'edificio); più di uno se nel disegno
 * ci sono corpi staccati.
 */
export function contornoEsterno(poli: PoliCad[], opz: OpzioniContorno = {}): P2[][] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of poli) for (const q of p.punti) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  const lato = Math.max(x1 - x0, y1 - y0);
  if (!Number.isFinite(lato) || !(lato > 0)) return [];
  const r = Math.max(2, Math.round((opz.chiusura ?? 0.012) * (opz.griglia ?? 1100)));
  const rChiusura = r;
  const cella = lato / (opz.griglia ?? 1100), bordo = r + 2;
  const nx = Math.ceil((x1 - x0) / cella) + 2 * bordo + 1, ny = Math.ceil((y1 - y0) / cella) + 2 * bordo + 1;
  const ox = x0 - bordo * cella, oy = y0 - bordo * cella;
  const linee = new Uint8Array(nx * ny);
  for (const p of poli) {
    const pts = p.punti, n = pts.length + (p.chiusa ? 1 : 0);
    for (let k = 0; k + 1 < n; k++) {
      const a = pts[k]!, b = pts[(k + 1) % pts.length]!;
      const passi = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cella * 0.5)));
      for (let s = 0; s <= passi; s++) { const x = a[0] + ((b[0] - a[0]) * s) / passi, y = a[1] + ((b[1] - a[1]) * s) / passi; linee[Math.floor((y - oy) / cella) * nx + Math.floor((x - ox) / cella)] = 1; }
    }
  }
  // allarga (o restringe) una maschera di r celle, a quadrato: due passate, righe e colonne
  const allarga = (m: Uint8Array, valore: 0 | 1, r = rChiusura): Uint8Array => {
    const t = new Uint8Array(m.length), out = new Uint8Array(m.length);
    for (let j = 0; j < ny; j++) { let ultimo = -1e9; for (let i = 0; i < nx; i++) { if (m[j * nx + i] === valore) ultimo = i; t[j * nx + i] = i - ultimo <= r ? 1 : 0; } ultimo = 1e9; for (let i = nx - 1; i >= 0; i--) { if (m[j * nx + i] === valore) ultimo = i; if (ultimo - i <= r) t[j * nx + i] = 1; } }
    for (let i = 0; i < nx; i++) { let ultimo = -1e9; for (let j = 0; j < ny; j++) { if (t[j * nx + i]) ultimo = j; out[j * nx + i] = j - ultimo <= r ? 1 : 0; } ultimo = 1e9; for (let j = ny - 1; j >= 0; j--) { if (t[j * nx + i]) ultimo = j; if (ultimo - j <= r) out[j * nx + i] = 1; } }
    return valore === 1 ? out : out.map((v) => (v ? 0 : 1)) as Uint8Array;
  };
  const grosse = allarga(linee, 1);
  // riempimento da fuori: tutto quello che il «fuori» non raggiunge è edificio
  const fuori = new Uint8Array(nx * ny), pila: number[] = [0]; fuori[0] = 1;
  while (pila.length) {
    const c = pila.pop()!, i = c % nx, j = (c - i) / nx;
    if (i > 0 && !grosse[c - 1] && !fuori[c - 1]) { fuori[c - 1] = 1; pila.push(c - 1); }
    if (i < nx - 1 && !grosse[c + 1] && !fuori[c + 1]) { fuori[c + 1] = 1; pila.push(c + 1); }
    if (j > 0 && !grosse[c - nx] && !fuori[c - nx]) { fuori[c - nx] = 1; pila.push(c - nx); }
    if (j < ny - 1 && !grosse[c + nx] && !fuori[c + nx]) { fuori[c + nx] = 1; pila.push(c + nx); }
  }
  // l'impronta torna alla sua misura: si toglie l'allargamento (il fuori si allarga di r celle)
  let dentro = allarga(fuori, 1).map((v) => (v ? 0 : 1)) as Uint8Array;
  // via le parti sottili che sporgono (un muro o una linea che esce dall'edificio, Marco 05/12/2026): si restringe e si
  // riallarga l'impronta, così resta solo quello che è più largo di 2 × rs celle (≈ 1/90 del lato del disegno)
  const rs = Math.max(1, Math.round((opz.sottile ?? 0.0055) * (opz.griglia ?? 1100)));
  if (rs > 0 && (opz.sottile ?? 0.0055) > 0) dentro = allarga(allarga(dentro, 0, rs), 1, rs);
  if (opz.regioni) {
    // zone chiuse dalle linee dentro l'edificio (es. il contorno di un volume più alto disegnato con le sue linee)
    const zona = new Int32Array(nx * ny); let nz = 0; const out: P2[][] = [];
    const ingombroR = (x1 - x0) * (y1 - y0), minimaR = (opz.areaMinima ?? 0.01) * ingombroR;
    for (let c0 = 0; c0 < nx * ny; c0++) {
      if (grosse[c0] || fuori[c0] || zona[c0]) continue;
      nz++; const celle: number[] = [c0]; zona[c0] = nz; const coda = [c0];
      while (coda.length) { const c = coda.pop()!, i = c % nx; for (const v of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) if (v >= 0 && v < nx * ny && !grosse[v] && !fuori[v] && !zona[v]) { zona[v] = nz; celle.push(v); coda.push(v); } }
      if (celle.length * cella * cella < minimaR / 4) continue;
      const m = new Uint8Array(nx * ny); for (const c of celle) m[c] = 1;
      const anelliZ = anelliDaMaschera(allarga(m, 1), nx, ny, ox, oy, cella).map((a) => ({ a, area: areaConSegno(a) })).filter((x) => x.area > minimaR).sort((a, b) => b.area - a.area);
      if (anelliZ[0]) out.push(semplificaAnello(anelliZ[0].a, cella * 1.6));
    }
    return out.filter((a) => a.length >= 3).sort((a, b) => areaConSegno(b) - areaConSegno(a));
  }
  const anelli = anelliDaMaschera(dentro, nx, ny, ox, oy, cella);
  const ingombro = (x1 - x0) * (y1 - y0), minima = (opz.areaMinima ?? 0.01) * ingombro;
  return anelli
    .map((a) => ({ a, area: areaConSegno(a) }))
    .filter((x) => x.area > minima) // solo i contorni esterni (verso positivo), non i buchi
    .sort((p, q) => q.area - p.area)
    .map((x) => semplificaAnello(x.a, cella * 1.6))
    .filter((a) => a.length >= 3);
}

/**
 * Impronta di un corpo senza le parti sottili che sporgono (muri o linee usciti dal disegno), in metri:
 * resta solo quello che è più largo di 2 × `spessore` m. Null se non cambia niente.
 */
export function senzaSporgenze(impronta: P2[], spessore = 1): P2[] | null {
  if (impronta.length < 4) return null;
  // restringe e riallarga di `spessore` m con Clipper2: resta la parte principale, con gli spigoli esatti
  const parti = apertura(impronta, spessore).map((p) => ({ p, a: Math.abs(areaConSegno(p)) })).sort((x, y) => y.a - x.a);
  const nuova = parti[0]?.p;
  if (!nuova || nuova.length < 3) return null;
  const xs = impronta.map((p) => p[0]), ys = impronta.map((p) => p[1]);
  const a0 = Math.abs(areaConSegno(impronta)), a1 = parti[0]!.a;
  const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
  const x1s = nuova.map((p) => p[0]), y1s = nuova.map((p) => p[1]);
  const dx1 = Math.max(...x1s) - Math.min(...x1s), dy1 = Math.max(...y1s) - Math.min(...y1s);
  // cambia qualcosa solo se si accorcia l'ingombro o l'area cala di più dello 0,5 %
  return dx - dx1 > 0.3 || dy - dy1 > 0.3 || a0 - a1 > a0 * 0.005 ? semplificaAnello(nuova, 0.01) : null;
}
