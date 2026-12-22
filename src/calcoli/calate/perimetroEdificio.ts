/**
 * Perimetro esterno dell'edificio in pianta, per il numero di calate: solo i corpi dell'edificio (impianti sul tetto, lucernari e
 * parapetti non contano) e solo i tratti di facciata verso l'esterno. I piani arretrati, che stanno dentro la pianta di quello
 * sotto, e i lati in comune tra due corpi non si sommano. Logica pura.
 */
import { ruoloCorpo, type RuoloCorpo } from "@/calcoli/edificio/tipi";
import { puntoInPoligono } from "@/calcoli/captazione/sferaRotolante";

type P2 = [number, number];
type CorpoPianta = { impronta: P2[]; nome?: string | undefined; ruolo?: RuoloCorpo | undefined };
/** `corpo` e `lato`: indice nell'elenco dei corpi e lato dell'impronta da cui viene il tratto. */
export interface TrattoEsterno { a: P2; b: P2; corpo: number; lato: number }
/** scostamento (m) entro cui due facciate si considerano a contatto */
const TOLL = 0.1;

/** Tratti di facciata esterni, ognuno contato una volta sola. */
export function trattiEsterni(corpi: CorpoPianta[]): TrattoEsterno[] {
  const indici = corpi.map((_, i) => i), edifici = indici.filter((i) => ruoloCorpo(corpi[i]!) === "edificio"), scelti = edifici.length ? edifici : indici, usati = scelti.map((i) => corpi[i]!.impronta), out: TrattoEsterno[] = [];
  usati.forEach((poli, ci) => {
    for (let i = 0; i < poli.length; i++) {
      const a = poli[i]!, b = poli[(i + 1) % poli.length]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
      const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], tagli = [0, L];
      const lungo = (p: P2) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], lato = (p: P2) => (p[1] - a[1]) * u[0] - (p[0] - a[0]) * u[1];
      usati.forEach((q, qi) => { if (qi !== ci) for (let j = 0; j < q.length; j++) {
        const c = q[j]!, d = q[(j + 1) % q.length]!, dc = lato(c), dd = lato(d);
        if (Math.abs(dc) <= TOLL) tagli.push(lungo(c));
        if (dc * dd < 0) tagli.push(lungo(c) + ((lungo(d) - lungo(c)) * dc) / (dc - dd));
      } });
      const t = tagli.filter((x) => x >= 0 && x <= L).sort((x, y) => x - y);
      for (let k = 1; k < t.length; k++) {
        const da = t[k - 1]!, al = t[k]!; if (al - da < 1e-6) continue;
        const m = (da + al) / 2, p: P2 = [a[0] + u[0] * m, a[1] + u[1] * m], n: P2 = [u[1] * TOLL, -u[0] * TOLL], f1: P2 = [p[0] + n[0], p[1] + n[1]], fuori: P2 = puntoInPoligono(f1[0], f1[1], poli) ? [p[0] - n[0], p[1] - n[1]] : f1;
        if (usati.some((q, qi) => qi !== ci && puntoInPoligono(fuori[0], fuori[1], q))) continue;
        if (out.some((t2) => distanza(p, t2.a, t2.b) < TOLL)) continue; // stessa facciata di un corpo già contato (piani sovrapposti)
        out.push({ a: [a[0] + u[0] * da, a[1] + u[1] * da], b: [a[0] + u[0] * al, a[1] + u[1] * al], corpo: scelti[ci]!, lato: i });
      }
    }
  });
  return out;
}
function distanza(p: P2, a: P2, b: P2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export const perimetroEdificio = (corpi: CorpoPianta[]): number => trattiEsterni(corpi).reduce((t, { a, b }) => t + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
/** Altezza dell'edificio (m): la gronda più alta dei corpi dell'edificio, senza gli impianti sul tetto. */
export function altezzaEdificio(corpi: (Omit<CorpoPianta, "impronta"> & { altezzaGronda: number; quotaBase?: number | undefined })[]): number {
  const e = corpi.filter((c) => ruoloCorpo(c) === "edificio");
  return (e.length ? e : corpi).reduce((m, c) => Math.max(m, (c.quotaBase ?? 0) + c.altezzaGronda), 0);
}

/** Il tratto di facciata più lungo senza calate, seguendo il contorno (m), con le due calate alle estremità; null se il contorno non si chiude o ha meno di due calate. */
export function vuotoMassimo(corpi: CorpoPianta[], calate: P2[]): { distanza: number; da: P2; a: P2 } | null {
  const resto = trattiEsterni(corpi); let peggio: { distanza: number; da: P2; a: P2 } | null = null;
  const vicini = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3;
  while (resto.length) {
    const giro = [resto.shift()!]; let fine = giro[0]!.b;
    for (;;) {
      const i = resto.findIndex((t) => vicini(t.a, fine) || vicini(t.b, fine)); if (i < 0) break;
      const t = resto.splice(i, 1)[0]!, v = vicini(t.a, fine) ? t : { ...t, a: t.b, b: t.a }; giro.push(v); fine = v.b;
    }
    if (giro.length < 3 || !vicini(fine, giro[0]!.a)) continue;
    const pos: { s: number; p: P2 }[] = []; let s = 0;
    for (const { a, b } of giro) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 1e-6) for (const p of calate) if (distanza(p, a, b) < 1) pos.push({ s: s + Math.max(0, Math.min(L, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L)), p });
      s += L;
    }
    if (new Set(pos.map((x) => x.p)).size < 2) continue;
    pos.sort((x, y) => x.s - y.s);
    pos.forEach((x, i) => { const y = pos[i + 1] ?? { ...pos[0]!, s: pos[0]!.s + s }; if (!peggio || y.s - x.s > peggio.distanza) peggio = { distanza: y.s - x.s, da: x.p, a: y.p }; });
  }
  return peggio;
}
