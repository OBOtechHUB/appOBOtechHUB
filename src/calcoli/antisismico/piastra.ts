/**
 * Ancoraggio di una piastra su calcestruzzo con N, V e momenti (EN 1992-4, statica e sismica Allegato C).
 * 1) ripartizione delle forze: piastra rigida, calcestruzzo elastico solo compresso, ancoranti elastici solo tesi;
 * 2) verifiche a trazione (acciaio, cono, sfilamento o rottura combinata per i chimici), a taglio (acciaio, pry-out,
 *    bordo) e interazione separata per acciaio e calcestruzzo.
 * Confrontato con un report di calcolo reale (piastra.test.ts). Le resistenze del prodotto vengono dalla sua ETA.
 * Unità: mm, N/mm², kN, kNm. Assi: x e y nel piano della piastra, z uscente (N > 0 = trazione), momenti con la regola
 * della mano destra. Logica pura.
 * Non compresi: spacco (splitting), taglio con braccio di leva, resistenza della piastra, riduzione per spostamenti (SLD).
 */
export interface DatiPiastra {
  lx: number; ly: number; nx: number; ny: number; sx: number; sy: number;
  N: number; Vx: number; Vy: number; Mx: number; My: number; Mz: number;
  tipo: "chimico" | "meccanico"; hef: number; d: number; As: number;
  fck: number; fessurato: boolean; h: number;
  /** distanza dal bordo dell'ancorante più esterno verso −x, +x, −y, +y (mm); 0 = bordo lontano */
  cxm: number; cxp: number; cym: number; cyp: number;
  /** armatura superficiale fitta (interasse < 150 mm): riduce il cono se hef < 100 mm */
  armaturaFitta: boolean;
  NRks: number; VRks: number; gammaMsN: number; gammaMsV: number; gammaInst: number; k8: number;
  /** meccanico: sfilamento per ancorante (kN) */
  NRkp: number;
  /** chimico: aderenza di verifica (fessurato o sismica) e aderenza in calcestruzzo non fessurato C20/25 (N/mm²) */
  tauRk: number; tauUcr: number;
  sismica: boolean; giocoRiempito: boolean;
}

export const DATI_PIASTRA: DatiPiastra = {
  lx: 200, ly: 160, nx: 2, ny: 2, sx: 100, sy: 90, N: 0, Vx: 0, Vy: 0, Mx: 0, My: 0, Mz: 0,
  tipo: "chimico", hef: 90, d: 12, As: 84.3, fck: 25, fessurato: true, h: 250, cxm: 0, cxp: 0, cym: 0, cyp: 0, armaturaFitta: false,
  NRks: 0, VRks: 0, gammaMsN: 1.5, gammaMsV: 1.25, gammaInst: 1, k8: 2, NRkp: 0, tauRk: 0, tauUcr: 0, sismica: true, giocoRiempito: false,
};

export interface ForzaAncorante { n: number; x: number; y: number; N: number; Vx: number; Vy: number; V: number }
export interface Ripartizione {
  ancoranti: ForzaAncorante[];
  /** risultante di trazione e di compressione (kN) con il punto di applicazione (mm) */
  T: number; xT: number; yT: number; C: number; xC: number; yC: number;
  /** tensione massima sul calcestruzzo (N/mm²) e braccio tra le risultanti (mm) */
  sigmaMax: number; z: number;
  /** piano delle deformazioni ε = e0 + kx·x + ky·y (positivo = trazione), per disegnare la zona compressa */
  piano: [number, number, number];
  /** false se non si trova l'equilibrio (per esempio un solo ancorante teso con momento e piastra staccata) */
  equilibrio: boolean;
}

const ES = 200000;
/** modulo del calcestruzzo Ecm (EN 1992-1-1) */
export const moduloCls = (fck: number) => 22000 * ((fck + 8) / 10) ** 0.3;

export function posizioni(d: DatiPiastra): { x: number; y: number }[] {
  const nx = Math.max(1, Math.round(d.nx)), ny = Math.max(1, Math.round(d.ny)), r: { x: number; y: number }[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) r.push({ x: (i - (nx - 1) / 2) * d.sx, y: (j - (ny - 1) / 2) * d.sy });
  return r;
}

function risolvi3(A: number[][], b: number[]): number[] | null {
  const M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    if (Math.abs(M[p]![c]!) < 1e-14) return null;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r]![c]! / M[c]![c]!; for (let k = c; k < 4; k++) M[r]![k]! -= f * M[c]![k]!; }
  }
  return M.map((r, i) => r[3]! / r[i]!);
}

/** Piastra rigida: piano delle deformazioni in equilibrio con N, Mx, My (Mx = ΣF·y, My = −ΣF·x). */
export function ripartisci(d: DatiPiastra): Ripartizione {
  const pos = posizioni(d), Ec = moduloCls(d.fck), L = Math.max(d.lx, d.ly) / 2;
  const NX = 80, NY = 80, dA = (d.lx / NX) * (d.ly / NY);
  // fibre: coordinate adimensionali (divise per L) e rigidezza in kN per unità di deformazione
  const fibre: { u: number; v: number; k: number; cls: boolean }[] = pos.map((p) => ({ u: p.x / L, v: p.y / L, k: (ES * d.As) / 1000, cls: false }));
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) fibre.push({ u: ((i + 0.5) / NX - 0.5) * d.lx / L, v: ((j + 0.5) / NY - 0.5) * d.ly / L, k: (Ec * dA) / 1000, cls: true });
  const b = [d.N, (-d.My * 1000) / L, (d.Mx * 1000) / L];
  const attiva = (f: (typeof fibre)[number], e: number) => (f.cls ? e < 0 : e > 0);
  const residuo = (q: number[]) => {
    const R = [-b[0]!, -b[1]!, -b[2]!], K = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let energia = -(b[0]! * q[0]! + b[1]! * q[1]! + b[2]! * q[2]!);
    for (const f of fibre) {
      const e = q[0]! + q[1]! * f.u + q[2]! * f.v;
      if (!attiva(f, e)) continue;
      const g = [1, f.u, f.v], F = f.k * e;
      energia += 0.5 * F * e;
      for (let r = 0; r < 3; r++) { R[r]! += F * g[r]!; for (let c = 0; c < 3; c++) K[r]![c]! += f.k * g[r]! * g[c]!; }
    }
    return { R, K, energia };
  };
  const scala = Math.max(1e-9, Math.abs(b[0]!), Math.abs(b[1]!), Math.abs(b[2]!));
  const kReg = (1e-7 * Ec * d.lx * d.ly) / 1000;
  // partenza: tutte le fibre attive; poi Newton sull'energia (convessa) con dimezzamento del passo
  const K0 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const f of fibre) { const g = [1, f.u, f.v]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) K0[r]![c]! += f.k * g[r]! * g[c]!; }
  let q = risolvi3(K0, b) ?? [0, 0, 0], st = residuo(q), ok = false;
  for (let it = 0; it < 200; it++) {
    if (Math.max(...st.R.map(Math.abs)) < 1e-6 * scala) { ok = true; break; }
    const dq = risolvi3(st.K.map((r, i) => r.map((v, c) => v + (i === c ? kReg : 0))), st.R.map((v) => -v));
    if (!dq) break;
    let s = 1, nuovo = st, qn = q;
    for (let k = 0; k < 40; k++) { qn = q.map((v, i) => v + s * dq[i]!); nuovo = residuo(qn); if (nuovo.energia < st.energia) break; s /= 2; }
    q = qn; st = nuovo;
  }
  const def = (x: number, y: number) => q[0]! + (q[1]! * x + q[2]! * y) / L;
  const n = pos.length, J = pos.reduce((s, p) => s + p.x * p.x + p.y * p.y, 0);
  const ancoranti = pos.map((p, i) => {
    const Vx = d.Vx / n - (J > 0 ? (d.Mz * 1000 * p.y) / J : 0), Vy = d.Vy / n + (J > 0 ? (d.Mz * 1000 * p.x) / J : 0);
    const N = Math.max(0, (ES * d.As * def(p.x, p.y)) / 1000);
    return { n: i + 1, x: p.x, y: p.y, N: N < 1e-5 * scala ? 0 : N, Vx, Vy, V: Math.hypot(Vx, Vy) };
  });
  const T = ancoranti.reduce((s, a) => s + a.N, 0);
  let C = 0, sx = 0, sy = 0;
  for (const f of fibre) if (f.cls) { const e = q[0]! + q[1]! * f.u + q[2]! * f.v; if (e < 0) { const F = -f.k * e; C += F; sx += F * f.u * L; sy += F * f.v * L; } }
  if (C < 1e-5 * scala) C = 0;
  const xT = T > 0 ? ancoranti.reduce((s, a) => s + a.N * a.x, 0) / T : 0, yT = T > 0 ? ancoranti.reduce((s, a) => s + a.N * a.y, 0) / T : 0;
  const xC = C > 0 ? sx / C : 0, yC = C > 0 ? sy / C : 0;
  const angoli = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => def((i! * d.lx) / 2, (j! * d.ly) / 2));
  return { ancoranti, T, xT, yT, C, xC, yC, sigmaMax: C > 0 ? Math.max(0, -Math.min(...angoli)) * Ec : 0, z: T > 0 && C > 0 ? Math.hypot(xT - xC, yT - yC) : 0, piano: [q[0]!, q[1]! / L, q[2]! / L], equilibrio: ok && !(n === 1 && Math.abs(d.Mz) > 0) };
}

/** Area dell'unione di rettangoli [x0, x1, y0, y1]. */
export function areaUnione(r: [number, number, number, number][]): number {
  const xs = [...new Set(r.flatMap((a) => [a[0], a[1]]))].sort((a, b) => a - b), ys = [...new Set(r.flatMap((a) => [a[2], a[3]]))].sort((a, b) => a - b);
  let A = 0;
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const x = (xs[i]! + xs[i + 1]!) / 2, y = (ys[j]! + ys[j + 1]!) / 2;
    if (r.some((a) => x > a[0] && x < a[1] && y > a[2] && y < a[3])) A += (xs[i + 1]! - xs[i]!) * (ys[j + 1]! - ys[j]!);
  }
  return A;
}

export interface VerificaPiastra { gruppo: "acciaio" | "calcestruzzo"; nome: string; Ed: number; Rk: number; Rd: number; uso: number; dettagli: string }
export interface RisPiastra {
  rip: Ripartizione; trazione: VerificaPiastra[]; taglio: VerificaPiastra[];
  interazioni: { nome: string; betaN: number; betaV: number; valore: number; formula: string }[];
  usoMax: number; esito: "verificato" | "non verificato" | "dati mancanti"; mancano: string[]; avvisi: string[];
}

export function verificaPiastra(d: DatiPiastra): RisPiastra {
  const rip = ripartisci(d), tutti = rip.ancoranti, Npiu = Math.max(...tutti.map((a) => a.N));
  // un ancorante quasi scarico (meno del 5 % del più caricato) non si conta nel gruppo: allargherebbe il cono a sfavore di sicurezza
  const tesi = tutti.filter((a) => a.N > 0.05 * Npiu);
  const X = (d.nx - 1) * d.sx / 2, Y = (d.ny - 1) * d.sy / 2;
  const lim = { xm: d.cxm > 0 ? -X - d.cxm : -Infinity, xp: d.cxp > 0 ? X + d.cxp : Infinity, ym: d.cym > 0 ? -Y - d.cym : -Infinity, yp: d.cyp > 0 ? Y + d.cyp : Infinity };
  const cMin = Math.min(...[d.cxm, d.cxp, d.cym, d.cyp].filter((c) => c > 0), Infinity);
  const area = (a: ForzaAncorante[], r: number) => areaUnione(a.map((p) => [Math.max(p.x - r, lim.xm), Math.min(p.x + r, lim.xp), Math.max(p.y - r, lim.ym), Math.min(p.y + r, lim.yp)]));
  const eq = (singolo: number, gruppo: number, n: number) => (d.sismica ? (n > 1 ? gruppo : singolo) : 1);
  const agap = d.sismica && !d.giocoRiempito ? 0.5 : 1, gMc = 1.5 * d.gammaInst;
  const f = (v: number, c = 2) => v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c });
  const psiEc = (e: number, scr: number) => Math.min(1, 1 / (1 + (2 * e) / scr));
  const media = (a: ForzaAncorante[]) => ({ x: a.reduce((s, p) => s + p.x, 0) / a.length, y: a.reduce((s, p) => s + p.y, 0) / a.length });
  const psiRe = d.armaturaFitta && d.hef < 100 ? Math.min(1, 0.5 + d.hef / 200) : 1;
  const trazione: VerificaPiastra[] = [], taglio: VerificaPiastra[] = [], mancano: string[] = [], avvisi: string[] = [];
  const agg = (dove: VerificaPiastra[], gruppo: VerificaPiastra["gruppo"], nome: string, Ed: number, Rk: number, g: number, dettagli: string) => dove.push({ gruppo, nome, Ed, Rk, Rd: Rk / g, uso: Rk > 0 ? Ed / (Rk / g) : Infinity, dettagli });

  // resistenze di base del calcestruzzo (EN 1992-4 §7.2.1.4)
  const N0c = ((d.fessurato ? 7.7 : 11) * Math.sqrt(d.fck) * d.hef ** 1.5) / 1000, scrN = 3 * d.hef;
  const psiS = (scr: number) => Math.min(1, 0.7 + (0.3 * cMin) / (scr / 2));
  const cono = (a: ForzaAncorante[], ex: number, ey: number, psiM: number) => {
    const rA = area(a, scrN / 2) / (scrN * scrN), pe = psiEc(ex, scrN) * psiEc(ey, scrN);
    return { rA, pe, Rk: N0c * rA * psiS(scrN) * psiRe * pe * psiM };
  };
  // aderenza (§7.2.1.6), solo chimici
  const conBond = d.tipo === "chimico" && d.tauRk > 0 && d.tauUcr > 0;
  const aderenza = (a: ForzaAncorante[], ex: number, ey: number) => {
    const n = a.length, scr = Math.min(7.3 * d.d * Math.sqrt(d.tauUcr), scrN), N0 = (d.tauRk * Math.PI * d.d * d.hef) / 1000;
    const tauC = ((d.fessurato ? 7.7 : 11) / (Math.PI * d.d)) * Math.sqrt(d.hef * d.fck);
    const g0 = Math.max(1, Math.sqrt(n) - (Math.sqrt(n) - 1) * (d.tauRk / tauC) ** 1.5);
    const passi = [...(new Set(a.map((p) => p.x)).size > 1 ? [d.sx] : []), ...(new Set(a.map((p) => p.y)).size > 1 ? [d.sy] : [])];
    const s = passi.length ? passi.reduce((x, y) => x + y, 0) / passi.length : 0;
    const g = n > 1 ? Math.max(1, g0 - Math.sqrt(Math.min(1, s / scr)) * (g0 - 1)) : 1;
    const rA = area(a, scr / 2) / (scr * scr), pe = psiEc(ex, scr) * psiEc(ey, scr);
    return { scr, N0, g, rA, pe, Rk: N0 * rA * g * psiS(scr) * psiRe * pe };
  };

  if (tesi.length) {
    const n = tesi.length, m = media(tesi), ex = Math.abs(rip.xT - m.x), ey = Math.abs(rip.yT - m.y), Nmax = Math.max(...tesi.map((a) => a.N));
    if (d.NRks > 0) agg(trazione, "acciaio", "Acciaio (ancorante più caricato)", Nmax, d.NRks, d.gammaMsN, `γMs = ${f(d.gammaMsN)}`);
    else mancano.push("NRk,s (acciaio a trazione)");
    // effetto favorevole della compressione vicina (ψM,N), solo lontano dai bordi e con compressione adeguata
    const psiM = cMin >= 1.5 * d.hef && rip.C / rip.T >= 0.8 && rip.z < 1.5 * d.hef ? Math.max(1, 2 - rip.z / (1.5 * d.hef)) : 1;
    const c = cono(tesi, ex, ey, psiM), ac = eq(0.85, 0.75, n);
    agg(trazione, "calcestruzzo", "Cono di calcestruzzo", rip.T, ac * c.Rk, gMc, `N⁰ = ${f(N0c)} kN · Ac/Ac⁰ = ${f(c.rA, 3)} · ψs = ${f(psiS(scrN), 3)} · ψec = ${f(c.pe, 3)} · ψM = ${f(psiM, 3)} · αeq = ${f(ac)}`);
    if (d.tipo === "chimico") {
      if (conBond) { const b = aderenza(tesi, ex, ey), ab = eq(1, 0.85, n); agg(trazione, "calcestruzzo", "Rottura combinata sfilamento e cono", rip.T, ab * b.Rk, gMc, `N⁰ = ${f(b.N0)} kN · Ap/Ap⁰ = ${f(b.rA, 3)} · ψg = ${f(b.g, 3)} · ψec = ${f(b.pe, 3)} · αeq = ${f(ab)}`); }
      else mancano.push("τRk di verifica e τRk non fessurato (aderenza)");
    } else if (d.NRkp > 0) agg(trazione, "calcestruzzo", "Sfilamento (ancorante più caricato)", Nmax, eq(1, 0.85, n) * d.NRkp, gMc, `αeq = ${f(eq(1, 0.85, n))}`);
    else mancano.push("NRk,p (sfilamento)");
  }

  const V = Math.hypot(d.Vx, d.Vy), Vmax = Math.max(...tutti.map((a) => a.V)), nT = tutti.length;
  if (Vmax > 1e-9) {
    const av = agap * eq(1, 0.85, nT);
    if (d.VRks > 0) agg(taglio, "acciaio", "Acciaio (ancorante più caricato)", Vmax, av * d.VRks, d.gammaMsV, `αgap = ${f(agap)} · αeq = ${f(eq(1, 0.85, nT))} · γMs = ${f(d.gammaMsV)}`);
    else mancano.push("VRk,s (acciaio a taglio)");
    // con la torsione Mz il pry-out si verifica sull'ancorante più caricato, a favore di sicurezza moltiplicato per il gruppo
    const VEd = Math.max(V, Vmax * nT), ap = agap * eq(0.85, 0.75, nT);
    const base = Math.min(cono(tutti, 0, 0, 1).Rk, conBond ? aderenza(tutti, 0, 0).Rk : Infinity);
    agg(taglio, "calcestruzzo", "Rottura dal lato opposto (pry-out)", VEd, ap * d.k8 * base, gMc, `k8 = ${f(d.k8)} · NRk = ${f(base)} kN · αgap = ${f(agap)} · αeq = ${f(eq(0.85, 0.75, nT))}`);
    // bordo (§7.2.2.5): per ogni bordo vicino verso cui spinge il taglio
    const lf = Math.min(d.hef, 12 * d.d), eV = V > 0 ? (Math.abs(d.Mz) * 1000) / V : 0;
    const bordi = [
      { nome: "−x", c1: d.cxm, comp: -d.Vx, lati: [d.cym, d.cyp], n: d.ny, s: d.sy }, { nome: "+x", c1: d.cxp, comp: d.Vx, lati: [d.cym, d.cyp], n: d.ny, s: d.sy },
      { nome: "−y", c1: d.cym, comp: -d.Vy, lati: [d.cxm, d.cxp], n: d.nx, s: d.sx }, { nome: "+y", c1: d.cyp, comp: d.Vy, lati: [d.cxm, d.cxp], n: d.nx, s: d.sx },
    ];
    for (const b of bordi) {
      if (!(b.c1 > 0) || b.c1 >= Math.max(10 * d.hef, 60 * d.d) || (b.comp < -1e-9 && Math.abs(d.Mz) < 1e-9)) continue;
      const c1 = b.c1, a = 0.1 * Math.sqrt(lf / c1), be = 0.1 * (d.d / c1) ** 0.2;
      const V0 = ((d.fessurato ? 1.7 : 2.4) * d.d ** a * lf ** be * Math.sqrt(d.fck) * c1 ** 1.5) / 1000;
      const lato = (c: number) => (c > 0 ? Math.min(c, 1.5 * c1) : 1.5 * c1);
      const rA = ((lato(b.lati[0]!) + (b.n - 1) * Math.min(b.s, 3 * c1) + lato(b.lati[1]!)) * Math.min(d.h, 1.5 * c1)) / (4.5 * c1 * c1);
      const c2 = Math.min(...b.lati.filter((c) => c > 0), Infinity), ps = Math.min(1, 0.7 + (0.3 * c2) / (1.5 * c1)), ph = Math.max(1, Math.sqrt((1.5 * c1) / d.h));
      const cosA = V > 0 ? Math.max(0, b.comp / V) : 1, pa = Math.max(1, Math.sqrt(1 / (cosA ** 2 + (0.5 ** 2) * (1 - cosA ** 2)))), pe = 1 / (1 + (2 * eV) / (3 * c1));
      const ab = agap * eq(1, 0.85, b.n);
      agg(taglio, "calcestruzzo", `Bordo del calcestruzzo ${b.nome}`, V, ab * V0 * rA * ps * ph * pa * pe, gMc, `V⁰ = ${f(V0)} kN · Ac/Ac⁰ = ${f(rA, 3)} · ψs = ${f(ps, 3)} · ψh = ${f(ph, 3)} · ψα = ${f(pa, 3)} · αgap·αeq = ${f(ab, 3)}`);
    }
  }

  const interazioni = (["acciaio", "calcestruzzo"] as const).map((g) => {
    const mx = (v: VerificaPiastra[]) => Math.max(0, ...v.filter((x) => x.gruppo === g).map((x) => x.uso));
    const betaN = mx(trazione), betaV = mx(taglio), k = d.sismica ? 1 : g === "acciaio" ? 2 : 1.5;
    return { nome: g === "acciaio" ? "Rottura dell'acciaio" : "Rottura del calcestruzzo", betaN, betaV, valore: betaN ** k + betaV ** k, formula: k === 1 ? "βN + βV ≤ 1" : `βN^${k.toLocaleString("it-IT")} + βV^${k.toLocaleString("it-IT")} ≤ 1` };
  });
  const usoMax = Math.max(0, ...trazione.map((v) => v.uso), ...taglio.map((v) => v.uso), ...interazioni.map((i) => i.valore));
  if (!rip.equilibrio) avvisi.push("La piastra non trova equilibrio con questi carichi e questa disposizione: aumentare gli ancoranti o la piastra.");
  if (2 * X + d.d > d.lx || 2 * Y + d.d > d.ly) avvisi.push("Gli ancoranti escono dalla piastra: controllare interassi e misure.");
  if (d.sismica && !d.fessurato) avvisi.push("In zona sismica il calcestruzzo si considera fessurato.");
  if (d.sismica) avvisi.push("Le resistenze inserite devono essere quelle sismiche dell'ETA di categoria C2 (NTC 2018 §11.4.1). La riduzione per gli spostamenti allo stato limite di danno non è compresa.");
  if (cMin < 1.5 * d.hef) avvisi.push("Bordo vicino: controllare nell'ETA la distanza minima e la rottura per spacco (splitting), qui non verificata.");
  avvisi.push("Si assume una piastra rigida: spessore e irrigidimenti della piastra vanno verificati a parte.");
  const ok = rip.equilibrio && usoMax <= 1;
  return { rip, trazione, taglio, interazioni, usoMax, esito: !ok ? "non verificato" : mancano.length ? "dati mancanti" : "verificato", mancano, avvisi };
}
