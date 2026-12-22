/**
 * Sezione quotata di un sistema di staffaggio (vista frontale, millimetri, y verso l'alto). La stessa geometria serve per la
 * vista nell'app e in relazione (SVG), per il DXF e per il PDF. Logica pura.
 */
import { MENSOLE_OBO, PROFILI, aParete, aPavimento, conTraverso, type DatiSistema } from "./sistemi";

export type Pt = [number, number];
export type Ruolo = "struttura" | "profilato" | "mensola" | "passerella" | "cavi" | "quote" | "testi" | "asse";
export interface Elemento {
  t: "poli" | "rett" | "testo" | "quota" | "tratteggio";
  ruolo: Ruolo;
  p?: Pt[]; chiusa?: boolean;
  a?: Pt; b?: Pt; // rettangolo (angoli opposti) o quota (estremi)
  testo?: string; h?: number; allinea?: "sinistra" | "centro" | "destra"; offset?: number;
}
export interface Sezione { elementi: Elemento[]; min: Pt; max: Pt }

const R = 41;

/** `puntoni` = anche il controvento a 45° dell'asta filettata (tavole e relazione, non nella pagina). */
export function sezioneSistema(d: DatiSistema, puntoni = false): Sezione {
  const el: Elemento[] = [], pr = PROFILI[d.profilo], par = aParete(d.tipo), pav = aPavimento(d.tipo), tr = conTraverso(d.tipo), asta = d.tipo === "barra", piani = par ? d.piani.slice(0, 1) : d.piani;
  const rett = (ruolo: Ruolo, a: Pt, b: Pt) => el.push({ t: "rett", ruolo, a, b }), linea = (ruolo: Ruolo, ...p: Pt[]) => el.push({ t: "poli", ruolo, p });
  const quota = (a: Pt, b: Pt, offset = 0) => el.push({ t: "quota", ruolo: "quote", a, b, offset, testo: String(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))) });
  const testo = (a: Pt, s: string, allinea: "sinistra" | "centro" | "destra" = "centro") => el.push({ t: "testo", ruolo: "testi", a, testo: s, h: 30, allinea });
  const v = (z: number) => (pav ? z : -z), Lmax = (l: "destra" | "sinistra") => Math.max(0, ...piani.filter((p) => p.lato === l).map((p) => p.lunghezza));
  const canale = (x0: number, x1: number, y: number, i: number) => {
    const p = piani[i]!; linea("passerella", [x0, y + p.altezza], [x0, y], [x1, y], [x1, y + p.altezza]);
    if (p.cavi > 0) el.push({ t: "tratteggio", ruolo: "cavi", a: [x0 + 6, y + 4], b: [x1 - 6, y + 4 + Math.min(p.altezza * 0.85, 8 + p.cavi * 0.6)] });
    testo([(x0 + x1) / 2, y + p.altezza + 26], `${p.passerella} · ${p.cavi.toLocaleString("it-IT", { maximumFractionDigits: 1 })} kg/m`);
  };
  const mensola = (xa: number, y: number, i: number, segno: 1 | -1) => {
    const p = piani[i]!, h = MENSOLE_OBO[p.mensola]?.h ?? 70, xb = xa + segno * p.lunghezza;
    el.push({ t: "poli", ruolo: "mensola", p: [[xa, y], [xb, y], [xb, y - 22], [xa, y - h], [xa, y]], chiusa: true });
    const a = segno > 0 ? xb - 10 - p.larghezza : xb + 10; canale(a, a + p.larghezza, y, i);
  };
  if (par) {
    const b = d.tipo === "binario" ? R : 0, L = piani[0]!.lunghezza;
    el.push({ t: "tratteggio", ruolo: "struttura", a: [-90, -220], b: [0, 220] }); linea("struttura", [0, 220], [0, -220]);
    if (b) rett("profilato", [0, -190], [b, 190]);
    mensola(b, 0, 0, 1); linea("asse", [-70, -30], [b + 16, -30]); quota([0, -140], [b + L, -140]); testo([b + L / 2, -195], `${piani[0]!.mensola} L ${L}`);
  } else {
    const H = asta ? Math.max(...piani.map((p) => p.z)) + 60 : d.lunghezzaProfilo, sx = tr ? d.luce / 2 + 60 : Math.max(pr.b / 2, Lmax("sinistra") + pr.b / 2), dx = tr ? d.luce / 2 + 60 : pr.b / 2 + Lmax("destra");
    const zMax = Math.max(...piani.map((p) => p.z)), est = asta && puntoni ? zMax + 120 : 0, x0 = -sx - 90, x1 = dx + 90 + est;
    linea("struttura", [x0, 0], [x1, 0]); el.push({ t: "tratteggio", ruolo: "struttura", a: [x0, 0], b: [x1, pav ? -60 : 60] });
    for (const x of tr ? [-d.luce / 2, d.luce / 2] : [0]) {
      const m = asta ? d.barra / 2 : pr.b / 2; rett(asta ? "struttura" : "profilato", [x - m, 0], [x + m, v(H)]);
      if (!asta) { rett("profilato", [x - pr.piastra.lx / 2, 0], [x + pr.piastra.lx / 2, v(8)]); for (const s of [-1, 1]) linea("asse", [x + (s * pr.piastra.passo) / 2, v(-50)], [x + (s * pr.piastra.passo) / 2, v(18)]); }
    }
    if (asta) { rett("profilato", [-d.luce / 2 - 50, -R], [d.luce / 2 + 50, 0]); for (const s of [-1, 1]) linea("asse", [s * (d.luce / 2 - 60), 50], [s * (d.luce / 2 - 60), -R - 8]); }
    piani.forEach((p, i) => {
      if (tr) { const o = asta ? 50 : pr.b / 2; rett("mensola", [-d.luce / 2 - (asta ? o : -o), v(p.z) - R], [d.luce / 2 + (asta ? o : -o), v(p.z)]); canale(-p.larghezza / 2, p.larghezza / 2, v(p.z), i); }
      else mensola(((p.lato === "destra" ? 1 : -1) * pr.b) / 2, v(p.z), i, p.lato === "destra" ? 1 : -1);
    });
    if (asta && puntoni) { const yb = -zMax - R, xb = d.luce / 2 + 62; el.push({ t: "poli", ruolo: "profilato", p: [[xb, yb], [xb - yb, 0], [xb - yb + 58, 0], [xb + 58, yb], [xb, yb]], chiusa: true }); testo([xb - yb / 2 + 90, yb / 2 - 40], "Puntone MS4121", "sinistra"); }
    [...new Set(piani.map((p) => p.z))].sort((a, b) => a - b).forEach((z, k) => quota([-sx - 60 - k * 70, 0], [-sx - 60 - k * 70, v(z)]));
    const yq = pav ? -110 : v(Math.max(H, ...piani.map((p) => p.z + 60))) - 70;
    if (tr) quota([-d.luce / 2, yq], [d.luce / 2, yq]); else quota([-(Lmax("sinistra") ? sx : pr.b / 2), yq], [dx, yq]);
    testo([0, yq - 45], asta ? `Aste M${d.barra} L ${H} mm, traverso ${d.profilo}` : `${pr.nome} L ${d.lunghezzaProfilo} mm${tr ? "" : ` · ${[...new Set(piani.map((p) => `${p.mensola} L ${p.lunghezza}`))].join(", ")}`}`);
  }
  const pts: Pt[] = el.flatMap((e) => [...(e.p ?? []), ...(e.a ? [e.a] : []), ...(e.b ? [e.b] : [])]), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const c = (Math.min(...xs) + Math.max(...xs)) / 2, w = Math.max(Math.max(...xs) - Math.min(...xs) + 160, 620);
  return { elementi: el, min: [Math.min(c - w / 2, Math.min(...xs) - 90), Math.min(...ys) - 40], max: [Math.max(c + w / 2, Math.max(...xs) + 50), Math.max(...ys) + 50] };
}
