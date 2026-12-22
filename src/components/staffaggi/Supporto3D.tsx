/**
 * Supporto disegnato in 3D (assonometria, solo SVG, senza animazioni): solaio, parete o pavimento, piastre, ancoranti,
 * profili, mensole o traversi, passerelle con i cavi. Unico disegno per le tipologie di staffaggio e per i modelli
 * dei sistemi antisismici. Misure in mm: x = larghezza, y = lungo la passerella, z = altezza.
 */
import type { ReactNode } from "react";
import { MENSOLE_OBO, PROFILI, type DatiSistema } from "@/calcoli/staffaggi/sistemi";
import type { Tipologia } from "@/calcoli/staffaggi/tipi";

export interface Piano3D { z: number; larghezza: number; altezza: number; lunghezza: number; hMensola: number; lato: 1 | -1 }
export interface Dati3D {
  attacco: "soffitto" | "parete" | "pavimento"; montanti: 0 | 1 | 2;
  /** profilo o barra filettata dei montanti (mm) e, a parete, binario tra muro e mensola */
  profilo: number; barra?: boolean; binario?: boolean;
  luce: number; altezza: number; passo: number; piani: Piano3D[];
}
export const COLORI_3D = { muratura: "#b9c1c6", profilo: "#F39900", mensola: "#7694A4", passerella: "#5a9e2f", ancorante: "#b3261e", cavo: "#3a3f44" } as const;

type P2 = [number, number];
interface Solido { p: P2[]; y0: number; y1: number; c: string; o?: number; tondo?: boolean }
const A = Math.PI / 5.6, E = Math.PI / 8.5, cA = Math.cos(A), sA = Math.sin(A), cE = Math.cos(E), sE = Math.sin(E);
const pr = (x: number, y: number, z: number): P2 => [x * cA + y * sA, -z * cE - (y * cA - x * sA) * sE];
const box = (x: number, y: number, z: number, dx: number, dy: number, dz: number, c: string, o?: number): Solido => ({ p: [[x, z], [x + dx, z], [x + dx, z + dz], [x, z + dz]], y0: y, y1: y + dy, c, ...(o != null ? { o } : {}) });
const tinta = (c: string, k: number) => "#" + [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16); return Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k).toString(16).padStart(2, "0"); }).join("");
const lim = (s: Solido) => ({ x0: Math.min(...s.p.map((q) => q[0])), x1: Math.max(...s.p.map((q) => q[0])), z0: Math.min(...s.p.map((q) => q[1])), z1: Math.max(...s.p.map((q) => q[1])), y0: s.y0, y1: s.y1 });

/** Ordine di disegno, dal più lontano al più vicino a chi guarda (davanti, a destra, dall'alto). */
function ordina(s: Solido[]): Solido[] {
  const b = s.map(lim), e = 0.01, prima = (i: number, j: number) => { const p = b[i]!, q = b[j]!; return p.x1 <= q.x0 + e || p.y0 >= q.y1 - e || p.z1 <= q.z0 + e; };
  const fatto = new Array<0 | 1 | 2>(s.length).fill(0), out: Solido[] = [];
  const visita = (i: number) => { if (fatto[i]) return; fatto[i] = 1; for (let j = 0; j < s.length; j++) if (j !== i && prima(j, i) && !prima(i, j)) visita(j); fatto[i] = 2; out.push(s[i]!); };
  s.map((_, i) => i).sort((i, j) => b[j]!.y0 - b[i]!.y0).forEach(visita);
  return out;
}

function solidi(d: Dati3D): { muro: Solido[]; pezzi: Solido[] } {
  const C = COLORI_3D, pezzi: Solido[] = [], muro: Solido[] = [], su = d.attacco === "soffitto", parete = d.attacco === "parete", H = d.altezza, L = d.passo, b = d.barra ? 16 : d.profilo;
  const ysup = [b * 0.8 + 6, L * 0.78], zq = (z: number) => (su ? H - z : z); // quota dal soffitto o dal pavimento
  const xm = d.montanti === 2 ? [-d.luce / 2, d.luce / 2] : [0], sp = 90, g = 26;
  const ing = Math.max(...d.piani.map((p) => p.lunghezza)), due = d.piani.some((p) => p.lato < 0);
  const xs0 = parete ? -sp : d.montanti === 2 ? -d.luce / 2 - 120 : due ? -ing - 60 : -160, xs1 = parete ? 0 : d.montanti === 2 ? d.luce / 2 + 120 : ing + 60;
  muro.push(parete ? box(-sp, 0, 0, sp, L, H, C.muratura, 0.6) : box(xs0, 0, su ? H : -sp, xs1 - xs0, L, sp, C.muratura, su ? 0.45 : 0.75));
  for (const y of ysup) {
    if (!parete) for (const x of xm) {
      pezzi.push(box(x - b / 2, y - b / 2, 12, b, b, H - (su ? 24 : 12), d.barra ? C.ancorante : C.profilo));
      const zp = su ? H - 12 : 0, lx = b * 2.6;
      if (!d.barra) pezzi.push(box(x - lx / 2, y - b * 0.8, zp, lx, b * 1.6, 12, C.profilo));
      if (!d.barra) for (const s of [-1, 1]) pezzi.push(box(x + s * b * 0.98 - 7, y - 7, su ? H : 12, 14, 14, su ? 62 : 22, C.ancorante), ...(su ? [box(x + s * b * 0.98 - 7, y - 7, H - 34, 14, 14, 22, C.ancorante)] : []));
      else pezzi.push(box(x - 8, y - 8, H - 12, 16, 16, 74, C.ancorante));
    }
    const x0 = d.binario ? 41 : 0;
    if (parete && d.binario) pezzi.push(box(0, y - 20, 40, 41, 41, H - 80, C.profilo));
    d.piani.forEach((p) => {
      const z = zq(p.z), m = p.hMensola;
      if (d.montanti === 2) { pezzi.push(box(-d.luce / 2 + b / 2, y - 20, z - 41, d.luce - b, 41, 41, C.mensola)); if (d.barra) for (const x of xm) pezzi.push(box(x - 24, y - 20, z - 41, 24 * 2, 41, 41, C.mensola)); return; }
      const xa = parete ? x0 : (p.lato * b) / 2, xb = xa + p.lato * p.lunghezza, q: P2[] = p.lato > 0 ? [[xa, z - m], [xb, z - 24], [xb, z], [xa, z]] : [[xb, z - 24], [xa, z - m], [xa, z], [xb, z]];
      pezzi.push({ p: q, y0: y - g / 2, y1: y + g / 2, c: C.mensola }, box(p.lato > 0 ? xa : xa - 8, y - 32, z - m - 4, 8, 64, m + 4, C.mensola));
      if (parete) for (const zz of [z - m + 16, z - 24]) pezzi.push(box(xa + 8, y - 26, zz - 7, 16, 13, 13, C.ancorante));
    });
  }
  d.piani.forEach((p) => {
    const z = zq(p.z), x0 = d.montanti === 2 ? -p.larghezza / 2 : parete ? (d.binario ? 41 : 0) + p.lunghezza - 12 - p.larghezza : p.lato > 0 ? b / 2 + p.lunghezza - 12 - p.larghezza : -b / 2 - p.lunghezza + 12, w = p.larghezza;
    const y0 = 2, y1 = L - 8;
    pezzi.push(box(x0, y0, z, w, y1, 5, C.passerella), box(x0, y0, z + 5, 5, y1, p.altezza, C.passerella), box(x0 + w - 5, y0, z + 5, 5, y1, p.altezza, C.passerella));
    // pochi cavi da un lato: si vedono anche il fondo e i bordi della passerella
    const n = Math.max(2, Math.min(4, Math.round(w / 100))), dc = Math.min(p.altezza * 0.62, (w * 0.6) / n);
    for (let i = 0; i < n; i++) pezzi.push({ ...box(x0 + 14 + i * (dc + 4), y0 - 14, z + 5, dc, y1 + 14, dc, C.cavo), tondo: true });
  });
  return { muro, pezzi };
}

export function Supporto3D({ d, className = "h-auto w-full", nome }: { d: Dati3D; className?: string; nome?: string }) {
  const { muro, pezzi } = solidi(d), pt: P2[] = [];
  const poli = (p: P2[]) => { pt.push(...p); return p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" "); };
  const disegna = (s: Solido, k: string): ReactNode => {
    const st = tinta(s.c, 0.55), o = s.o ?? 1;
    if (s.tondo) {
      const l = lim(s), r = (l.x1 - l.x0) / 2, a = pr(l.x0 + r, s.y0, l.z0 + r), z = pr(l.x0 + r, s.y1, l.z0 + r);
      return <g key={k}><line x1={a[0]} y1={a[1]} x2={z[0]} y2={z[1]} stroke={s.c} strokeWidth={r * 1.9} /><line x1={a[0]} y1={a[1] - r * 0.4} x2={z[0]} y2={z[1] - r * 0.4} stroke={tinta(s.c, 1.3)} strokeWidth={r * 0.4} /><circle cx={a[0]} cy={a[1]} r={r * 0.95} fill="#c77b30" stroke={s.c} strokeWidth={r * 0.5} /></g>;
    }
    const f: ReactNode[] = [], n = s.p.length;
    for (let i = 0; i < n; i++) {
      const p = s.p[i]!, q = s.p[(i + 1) % n]!, nx = q[1] - p[1], nz = p[0] - q[0], m = Math.hypot(nx, nz) || 1; // normale verso l'esterno (giro antiorario)
      if ((nx / m) * sA * cE + (nz / m) * sE <= 0.001) continue;
      f.push(<polygon key={i} points={poli([pr(p[0], s.y0, p[1]), pr(q[0], s.y0, q[1]), pr(q[0], s.y1, q[1]), pr(p[0], s.y1, p[1])])} fill={tinta(s.c, nz / m > 0.5 ? 1.35 : 0.78)} />);
    }
    f.push(<polygon key="f" points={poli(s.p.map((q) => pr(q[0], s.y0, q[1])))} fill={s.c} />);
    return <g key={k} fillOpacity={o} stroke={st} strokeOpacity={Math.max(0.6, o)} strokeWidth={2} strokeLinejoin="round">{f}</g>;
  };
  // il solaio, trasparente per far vedere gli ancoranti, copre i pezzi che stanno sotto; parete e pavimento stanno dietro
  const m = muro.map((s, i) => disegna(s, `m${i}`)), z = ordina(pezzi).map((s, i) => disegna(s, `p${i}`));
  const x = pt.map((p) => p[0]), y = pt.map((p) => p[1]), x0 = Math.min(...x) - 14, y0 = Math.min(...y) - 14;
  return <svg viewBox={`${x0} ${y0} ${Math.max(...x) + 14 - x0} ${Math.max(...y) + 14 - y0}`} className={className} role="img" aria-label={nome ?? "Supporto in 3D"}>{d.attacco === "soffitto" ? <>{z}{m}</> : <>{m}{z}</>}</svg>;
}

const piano = (z: number, lato: 1 | -1 = 1): Piano3D => ({ z, larghezza: 300, altezza: 60, lunghezza: 330, hMensola: 90, lato });
/** Le cinque tipologie di staffaggio, con misure d'esempio. */
export const TIPOLOGIE_3D: Record<Tipologia, Dati3D> = {
  "soffitto-trapezio": { attacco: "soffitto", montanti: 2, profilo: 41, luce: 400, altezza: 560, passo: 700, piani: [piano(260), piano(500)] },
  "soffitto-mensola": { attacco: "soffitto", montanti: 1, profilo: 41, luce: 0, altezza: 560, passo: 700, piani: [piano(250), piano(480)] },
  "parete-mensola": { attacco: "parete", montanti: 0, profilo: 41, luce: 0, altezza: 560, passo: 700, piani: [piano(420), piano(180)] },
  pavimento: { attacco: "pavimento", montanti: 1, profilo: 41, luce: 0, altezza: 560, passo: 700, piani: [piano(430), piano(200)] },
  portale: { attacco: "pavimento", montanti: 2, profilo: 41, luce: 400, altezza: 560, passo: 700, piani: [piano(430), piano(190)] },
};

/** Un sistema antisismico OBO con le sue misure. */
export function sistema3D(d: DatiSistema): Dati3D {
  const par = d.tipo === "parete" || d.tipo === "binario", due = d.tipo === "telaio" || d.tipo === "barra", p = par ? d.piani.slice(0, 1) : d.piani;
  const piani = p.map((q): Piano3D => ({ z: par ? 200 : q.z, larghezza: Math.max(50, q.larghezza), altezza: Math.max(20, q.altezza), lunghezza: Math.max(q.lunghezza, q.larghezza + 12), hMensola: MENSOLE_OBO[q.mensola]?.h ?? 70, lato: q.lato === "destra" ? 1 : -1 }));
  return { attacco: par ? "parete" : "soffitto", montanti: par ? 0 : due ? 2 : 1, profilo: PROFILI[d.profilo].b, barra: d.tipo === "barra", binario: d.tipo === "binario", luce: due ? d.luce : 0, altezza: par ? 380 : Math.max(d.tipo === "soffitto" ? d.lunghezzaProfilo : 0, ...piani.map((q) => q.z + 60)), passo: 700, piani };
}
