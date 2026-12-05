/**
 * Parapetto o pannelli che sporgono sopra la copertura lungo il bordo (Marco 05/12/2026): l'altezza viene dalle sezioni
 * (bordo della facciata sopra la copertura), dove stanno e quanto sono spessi lo dice la pianta: si guarda lungo ogni lato
 * del contorno dove ci sono muri o pannelli disegnati vicino al bordo. Ogni tratto diventa una parte sottile appoggiata
 * sulla copertura (ruolo impianto: la maglia gli passa accanto e, se sporge, la proposta mette le aste).
 * Logica pura, in metri.
 */
import type { P2, PoliCad } from "./analisiPianta";
import { rettangoloMinimo } from "../captazione/verificaMaglia";

const DI_BORDO = /wall|mur[oi]|paret|curtain|panel|pannell|parapet|attic|facciat|cladd|rivest/i;
const NON_BORDO = /electr|elettr|\beq\b|apparecch|equip|impiant|railing|ringhier|door|port[ae]\b|win(dow)?\b|finestr|stair|scal[ae]|furn|arred|anno|text|testo|dim|quot|grid/i;

export interface TrattoParapetto { nome: string; impronta: P2[]; quotaBase: number; altezzaGronda: number; tipoTetto: "piano"; altezzaColmo: number; ruolo: "impianto" }
export interface EsitoParapetto { tratti: TrattoParapetto[]; /** metri di bordo con il parapetto */ lunghezza: number; /** perimetro del contorno */ perimetro: number; spessore: number; /** true se nella pianta non c'era niente vicino al bordo e si è messo su tutto il perimetro */ tuttoIlBordo: boolean }

const areaSegno = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function distSeg(px: number, py: number, a: P2, b: P2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

/**
 * @param contorno  contorno esterno del corpo (m)
 * @param elementi  linee e contorni della pianta (m), tutti i layer
 * @param quotaTetto quota della copertura (m)
 * @param altezza   quanto sporge sopra la copertura (m)
 */
export function parapettoDaPianta(contorno: P2[], elementi: PoliCad[], quotaTetto: number, altezza: number, opz: { vicino?: number; passo?: number } = {}): EsitoParapetto {
  const vicino = opz.vicino ?? 0.6, passo = opz.passo ?? 0.25;
  const anello = areaSegno(contorno) < 0 ? [...contorno].reverse() : contorno; // senso antiorario: l'interno è a sinistra
  const n = anello.length;
  const perimetro = anello.reduce((s, a, i) => s + Math.hypot(anello[(i + 1) % n]![0] - a[0], anello[(i + 1) % n]![1] - a[1]), 0);
  // segmenti dei layer di muri e pannelli, in una griglia di 2 m per cercarli in fretta
  const G = 2, griglia = new Map<string, [P2, P2][]>();
  const spessori: number[] = [];
  for (const e of elementi) {
    if (!DI_BORDO.test(e.layer) || NON_BORDO.test(e.layer)) continue;
    const p = e.punti, m = e.chiusa ? p.length : p.length - 1;
    if (e.chiusa && p.length >= 4) { const r = rettangoloMinimo(p); const b = Math.min(r.a, r.b); if (b > 0.01 && b <= 0.6 && Math.max(r.a, r.b) >= 0.5) spessori.push(b); }
    for (let k = 0; k < m; k++) {
      const a = p[k]!, b = p[(k + 1) % p.length]!;
      const i0 = Math.floor(Math.min(a[0], b[0]) / G), i1 = Math.floor(Math.max(a[0], b[0]) / G), j0 = Math.floor(Math.min(a[1], b[1]) / G), j1 = Math.floor(Math.max(a[1], b[1]) / G);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = `${i},${j}`; const l = griglia.get(c); if (l) l.push([a, b]); else griglia.set(c, [[a, b]]); }
    }
  }
  const coperto = (x: number, y: number) => {
    const i = Math.floor(x / G), j = Math.floor(y / G);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const [a, b] of griglia.get(`${i + di},${j + dj}`) ?? []) if (distSeg(x, y, a, b) <= vicino) return true;
    return false;
  };
  spessori.sort((a, b) => a - b);
  const spessore = spessori.length ? Math.max(0.05, spessori[Math.floor(spessori.length / 2)]!) : 0.2;
  // tratti coperti lungo ogni lato (buchi sotto 1,5 m chiusi, pezzi sotto 1 m tolti)
  const lati: { k: number; da: number; a: number }[] = [];
  for (let k = 0; k < n; k++) {
    const A = anello[k]!, B = anello[(k + 1) % n]!, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (L < 0.5) continue;
    const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, nx = -uy, ny = ux; // nx, ny verso l'interno
    const passi = Math.max(1, Math.ceil(L / passo));
    let inizio: number | null = null, ultimo = 0;
    const chiudi = (fine: number) => { if (inizio !== null && fine - inizio >= 1) { const u = lati[lati.length - 1]; if (u && u.k === k && inizio - u.a < 1.5) u.a = fine; else lati.push({ k, da: inizio, a: fine }); } inizio = null; };
    for (let s = 0; s <= passi; s++) {
      const t = Math.min(L, s * passo), x = A[0] + ux * t + nx * 0.1, y = A[1] + uy * t + ny * 0.1;
      if (coperto(x, y)) { if (inizio === null) inizio = t; ultimo = t; } else if (inizio !== null && t - ultimo > 1.5) chiudi(ultimo);
    }
    chiudi(inizio !== null ? Math.min(L, ultimo + passo) : ultimo);
  }
  let tuttoIlBordo = false;
  if (!lati.length) { tuttoIlBordo = true; for (let k = 0; k < n; k++) { const A = anello[k]!, B = anello[(k + 1) % n]!; const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L >= 0.5) lati.push({ k, da: 0, a: L }); } }
  const tratti: TrattoParapetto[] = [];
  let lunghezza = 0;
  for (const [i, l] of lati.entries()) {
    const A = anello[l.k]!, B = anello[(l.k + 1) % n]!, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, nx = -uy, ny = ux;
    const p1: P2 = [A[0] + ux * l.da, A[1] + uy * l.da], p2: P2 = [A[0] + ux * l.a, A[1] + uy * l.a];
    const impronta: P2[] = [p1, p2, [p2[0] + nx * spessore, p2[1] + ny * spessore], [p1[0] + nx * spessore, p1[1] + ny * spessore]];
    lunghezza += l.a - l.da;
    tratti.push({ nome: `Parapetto / pannelli sul bordo ${i + 1}`, impronta, quotaBase: quotaTetto, altezzaGronda: altezza, tipoTetto: "piano", altezzaColmo: altezza, ruolo: "impianto" });
  }
  return { tratti, lunghezza: Math.round(lunghezza * 10) / 10, perimetro: Math.round(perimetro * 10) / 10, spessore: Math.round(spessore * 1000) / 1000, tuttoIlBordo };
}

/** Riassunto delle coperture lette nelle sezioni: la quota che torna più spesso, il bordo, i volumi più alti visti in almeno due sezioni. */
export function riassumiCoperture(c: { quota: number; bordo: number | null; superiori: number[] }[]): { tetto: number; bordo: number | null; superiori: number[] } | null {
  if (!c.length) return null;
  const moda = (v: number[]) => { const m = new Map<number, number>(); for (const x of v) { const k = Math.round(x * 10); m.set(k, (m.get(k) ?? 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0] / 10; };
  const conBordo = c.filter((x) => x.bordo !== null);
  const tetto = moda((conBordo.length ? conBordo : c).map((x) => x.quota));
  const bordo = conBordo.length ? moda(conBordo.map((x) => x.bordo!)) : null;
  const conta = new Map<number, number>();
  for (const x of c) for (const s of new Set(x.superiori.map((v) => Math.round(v * 10)))) conta.set(s, (conta.get(s) ?? 0) + 1);
  const superiori = [...conta.entries()].filter(([, k]) => k >= Math.min(2, c.length)).map(([v]) => v / 10).filter((v) => v > (bordo ?? tetto) + 1).sort((a, b) => a - b);
  return { tetto, bordo: bordo !== null && bordo > tetto ? bordo : null, superiori };
}
