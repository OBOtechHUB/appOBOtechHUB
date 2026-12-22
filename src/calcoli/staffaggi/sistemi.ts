/**
 * Sistemi di staffaggio antisismici OBO con il metodo dei calcoli statici OBO (riferimento: i sette sistemi più usati).
 * Azioni: G + Sx + 0,3 Sy + 0,3 Sz e le due combinazioni scambiate (x = lungo la tratta, y = trasversale, z = verticale),
 * con Fh = ah·G e Fv = av·G. Profilati: N/NRk + My/MRk,y + Mz/MRk,z ≤ 1 in condizione sismica con i valori caratteristici,
 * in esercizio con i valori divisi per 1,7 (EN 61537). Le misure e i carichi si adattano al caso del cliente.
 * Confrontato con i risultati dei calcoli OBO (sistemi.test.ts). Unità: mm, m, kg, kN, Nm. Logica pura.
 */
export const G = 9.81;
export const GAMMA_61537 = 1.7;

export interface ProfiloObo { nome: string; mezzo: number; piastraSp: number; b: number; pesoM: number; NRk: number; MyRk: number; MzRk: number; piastra: { lx: number; ly: number; passo: number }; dsk: string }
/** Valori caratteristici dei profilati (kN, Nm) usati nei calcoli statici OBO; dove i calcoli ne riportano due vale il più basso. */
export const PROFILI: Record<"US3K" | "US5K" | "US7K" | "IS8K", ProfiloObo> = {
  US3K: { nome: "US3K", mezzo: 25, piastraSp: 5, b: 50, pesoM: 0, NRk: 26.98, MyRk: 513, MzRk: 109, piastra: { lx: 130, ly: 40, passo: 100 }, dsk: "DSK" },
  US5K: { nome: "US5K", mezzo: 25, piastraSp: 6, b: 50, pesoM: 2.65, NRk: 52.1, MyRk: 950, MzRk: 665, piastra: { lx: 140, ly: 75, passo: 100 }, dsk: "DSK 45" },
  US7K: { nome: "US7K", mezzo: 35, piastraSp: 8, b: 70, pesoM: 3.91, NRk: 107.9, MyRk: 2468, MzRk: 1504, piastra: { lx: 200, ly: 100, passo: 140 }, dsk: "DSK 61" },
  IS8K: { nome: "IS8K", mezzo: 40, piastraSp: 5, b: 80, pesoM: 0, NRk: 178, MyRk: 5335, MzRk: 1175, piastra: { lx: 200, ly: 100, passo: 140 }, dsk: "" },
};
export type NomeProfilo = keyof typeof PROFILI;

/** Mensole: carico ammesso (kN, dal numero del tipo), altezza d'ingombro (mm) e pesi noti (kg) per lunghezza. */
export const MENSOLE_OBO: Record<string, { Famm: number; h: number; pesi: Record<number, number> }> = {
  "AW 15": { Famm: 1.5, h: 70, pesi: { 410: 0.54, 510: 0.673 } },
  "AW 30": { Famm: 3, h: 80, pesi: { 410: 0.885, 710: 2.07 } },
  "AW 55": { Famm: 5.5, h: 165, pesi: {} },
  "AS 30": { Famm: 3, h: 90, pesi: { 210: 0.44, 310: 0.73 } },
};
export const LUNGHEZZE = [110, 160, 210, 260, 310, 360, 410, 460, 510, 560, 610, 710, 810];

export interface PianoSistema {
  /** passerella: nome libero, larghezza e altezza (mm), peso (kg/m), cavi (kg/m) */
  passerella: string; larghezza: number; altezza: number; pesoPasserella: number; cavi: number;
  /** mensola: serie, lunghezza (mm) e peso (kg) */
  mensola: string; lunghezza: number; pesoMensola: number;
  /** quota del carico sotto il soffitto (mm); a parete non serve */
  z: number;
  lato: "destra" | "sinistra";
}
export type TipoSistema = "parete" | "binario" | "soffitto" | "barra" | "telaio";
export interface DatiSistema {
  tipo: TipoSistema; ah: number; av: number; interasse: number; lunghezzaTratta: number;
  profilo: NomeProfilo; lunghezzaProfilo: number;
  piani: PianoSistema[];
  /** bracci interni della piastra della mensola a parete (mm): verticale e orizzontale */
  braccioV: number; braccioO: number;
  /** telaio e barre: luce tra i montanti (mm) e peso del traverso (kg); diametro della barra filettata */
  luce: number; pesoTraverso: number; barra: number;
  /** spazio disponibile dal cliente (mm, 0 = libero): in altezza sotto il soffitto e in larghezza */
  spazioH: number; spazioL: number; /** luce libera minima tra i piani per posare i cavi (mm) */ luceMin: number;
}

export interface Sforzi { N: number; My: number; Mz: number; Fx: number; Fy: number }
export interface VerificaSistema { nome: string; uso: number; dettagli: string }
export interface RisSistema {
  /** carico per piano (kN) e totale su un supporto */
  Gi: number[]; Gtot: number; Fh: number; Fv: number; ex: number; ez: number;
  casi: { nome: string; s: Sforzi }[]; combinazioni: { nome: string; s: Sforzi }[]; massimi: Sforzi;
  verifiche: VerificaSistema[]; usoMax: number; adatto: boolean;
  /** azioni sull'ancorante singolo a parete: trazione e taglio (kN) */
  ancParete: { N: number; V: number } | null;
  ingombro: { altezza: number; larghezza: number; luceLibera: number | null };
  avvisi: string[];
}

const piano = (p: Partial<PianoSistema>): PianoSistema => ({ passerella: "RKSM 640", larghezza: 400, altezza: 60, pesoPasserella: 4.5, cavi: 80, mensola: "AW 15", lunghezza: 410, pesoMensola: 0.54, z: 452, lato: "destra", ...p });
const base: DatiSistema = { tipo: "soffitto", ah: 0.25, av: 0.175, interasse: 1.5, lunghezzaTratta: 30, profilo: "US5K", lunghezzaProfilo: 500, piani: [piano({})], braccioV: 48, braccioO: 22, luce: 500, pesoTraverso: 3.18, barra: 12, spazioH: 0, spazioL: 0, luceMin: 0 };
/** I sistemi più usati, come punto di partenza da adattare. */
export const MODELLI: { id: string; nome: string; testo: string; dati: DatiSistema }[] = [
  { id: "1", nome: "Mensola a parete", testo: "AW direttamente su calcestruzzo", dati: { ...base, tipo: "parete" } },
  { id: "2", nome: "A soffitto, un piano", testo: "US5K con una mensola", dati: base },
  { id: "3a", nome: "A soffitto, due piani leggeri", testo: "US5K con due mensole", dati: { ...base, piani: [piano({ cavi: 40, z: 327 }), piano({ cavi: 40, z: 452 })] } },
  { id: "3b", nome: "A soffitto, due piani pesanti", testo: "US7K con due mensole AW 30", dati: { ...base, interasse: 1.2, profilo: "US7K", piani: [piano({ mensola: "AW 30", pesoMensola: 0.885, z: 320 }), piano({ mensola: "AW 30", pesoMensola: 0.885, z: 445 })] } },
  { id: "4", nome: "A soffitto, due lati", testo: "US7K con mensole a destra e a sinistra", dati: { ...base, profilo: "US7K", piani: [piano({ mensola: "AW 30", pesoMensola: 0.885, z: 445 }), piano({ mensola: "AW 30", pesoMensola: 0.885, z: 445, lato: "sinistra" })] } },
  { id: "5", nome: "Mensola su binario a parete", testo: "Binario MS4141 con mensola AW", dati: { ...base, tipo: "binario", braccioV: 95, braccioO: 11 } },
  { id: "6", nome: "Barre filettate con traverso", testo: "Solo per zone non sismiche", dati: { ...base, tipo: "barra", av: 0.11, piani: [piano({ z: 500 })] } },
  { id: "7", nome: "Telaio a soffitto", testo: "Due US5K con traverso US5", dati: { ...base, tipo: "telaio", piani: [piano({ z: 500 })] } },
];

const comb = (casi: Record<"G" | "x" | "y" | "z", Sforzi>) => {
  const som = (a: number, b: number, c: number): Sforzi => { const f = (k: keyof Sforzi) => casi.G[k] + a * casi.x[k] + b * casi.y[k] + c * casi.z[k]; return { N: f("N"), My: f("My"), Mz: f("Mz"), Fx: f("Fx"), Fy: f("Fy") }; };
  return [{ nome: "G + Sx + 0,3 Sy + 0,3 Sz", s: som(1, 0.3, 0.3) }, { nome: "G + 0,3 Sx + Sy + 0,3 Sz", s: som(0.3, 1, 0.3) }, { nome: "G + 0,3 Sx + 0,3 Sy + Sz", s: som(0.3, 0.3, 1) }];
};
const massimi = (c: { s: Sforzi }[]): Sforzi => { const m = (k: keyof Sforzi) => Math.max(...c.map((x) => Math.abs(x.s[k]))); return { N: m("N"), My: m("My"), Mz: m("Mz"), Fx: m("Fx"), Fy: m("Fy") }; };
const n2 = (v: number, c = 2) => v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c });

export function calcolaSistema(d: DatiSistema): RisSistema {
  const a = d.interasse * 1000, prof = PROFILI[d.profilo], traverso = d.tipo === "telaio" || d.tipo === "barra";
  const Gi = d.piani.map((p) => (((p.cavi + p.pesoPasserella) * d.interasse + (traverso ? d.pesoTraverso : p.pesoMensola)) * G) / 1000);
  const Gtot = Gi.reduce((s, g) => s + g, 0), Fh = d.ah * Gtot, Fv = d.av * Gtot, avvisi: string[] = [];
  const O: Sforzi = { N: 0, My: 0, Mz: 0, Fx: 0, Fy: 0 };
  let ex = 0, ez = 0, casi: Record<"G" | "x" | "y" | "z", Sforzi> = { G: O, x: O, y: O, z: O };
  const verifiche: VerificaSistema[] = []; let ancParete: RisSistema["ancParete"] = null;

  // mensole: carico verticale con il sisma non oltre il carico ammesso
  if (!traverso) d.piani.forEach((p, i) => {
    const m = MENSOLE_OBO[p.mensola]; if (!m) return;
    const F = Gi[i]! * (1 + d.av);
    verifiche.push({ nome: `Mensola ${i + 1} (${p.mensola} L ${p.lunghezza})`, uso: F / m.Famm, dettagli: `${n2(F)} kN su ${n2(m.Famm)} kN ammessi` });
    if (p.lunghezza < p.larghezza + 10) avvisi.push(`Piano ${i + 1}: la mensola da ${p.lunghezza} mm è corta per la passerella da ${p.larghezza} mm.`);
  });

  if (d.tipo === "soffitto") {
    // con piani sui due lati si considera il riempimento sfavorevole: cavi al terzo esterno da un lato e interno dall'altro
    const due = new Set(d.piani.map((p) => p.lato)).size > 1;
    const xDi = (p: PianoSistema, quota: number) => prof.mezzo + prof.piastraSp + p.lunghezza - p.larghezza * quota;
    const calcEx = (esterno: "destra" | "sinistra" | null) => d.piani.reduce((s, p, i) => s + Gi[i]! * (p.lato === "destra" ? 1 : -1) * xDi(p, esterno == null ? 0.5 : p.lato === esterno ? 1 / 3 : 2 / 3), 0) / Gtot;
    ex = Math.abs(due ? [calcEx("destra"), calcEx("sinistra")].reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m)) : calcEx(null));
    ez = d.piani.reduce((s, p, i) => s + Gi[i]! * p.z, 0) / Gtot;
    casi = {
      G: { N: Gtot, My: Gtot * ex, Mz: 0, Fx: 0, Fy: 0 },
      // la spinta lungo la tratta è eccentrica: la torsione si bilancia sull'interasse dei supporti
      x: { N: 0, My: (Fh * ex * ez) / a, Mz: Fh * ez, Fx: Fh, Fy: (Fh * ex) / Math.max(ez, 1) },
      y: { N: 0, My: Fh * ez, Mz: 0, Fx: 0, Fy: Fh },
      z: { N: Fv, My: Fv * ex, Mz: 0, Fx: 0, Fy: 0 },
    };
  } else if (d.tipo === "parete" || d.tipo === "binario") {
    const p = d.piani[0]!, bin = d.tipo === "binario" ? 41 : 0;
    ex = 6 + bin + p.lunghezza - p.larghezza / 2; ez = 0;
    const bordo = 6 + bin + p.lunghezza - (p.lunghezza - 15 + (bin ? -10 : 0)); // distanza parete–bordo della passerella (21 mm, con il binario 72 mm)
    casi = {
      G: { N: Gtot, My: Gtot * ex, Mz: 0, Fx: 0, Fy: 0 }, x: { N: 0, My: 0, Mz: Fh * bordo, Fx: Fh, Fy: (Fh * (ex - bordo)) / a },
      y: { N: 0, My: 0, Mz: 0, Fx: 0, Fy: Fh }, z: { N: Fv, My: Fv * ex, Mz: 0, Fx: 0, Fy: 0 },
    };
    // trazione sull'ancorante: momento verticale e orizzontale sui bracci interni della piastra
    const tG = (Gtot * ex) / d.braccioV, tz = (Fv * ex) / d.braccioV, tx = (Fh * bordo) / d.braccioO + (Fh * (ex - bordo)) / a;
    const N = Math.max(tG + tx + 0.3 * Fh + 0.3 * tz, tG + 0.3 * tx + Fh + 0.3 * tz, tG + 0.3 * tx + 0.3 * Fh + tz);
    ancParete = { N, V: Math.hypot(Gtot + Fv, Fh) };
    if (d.piani.length > 1) avvisi.push("A parete ogni mensola ha i suoi ancoranti: si calcola il primo piano, ripetere per gli altri.");
    if (d.tipo === "binario") {
      const M = (Gtot + Fv) * (6 + p.lunghezza - p.larghezza / 2), nEstr = ((Gtot + Fv) * (6 + p.lunghezza - p.larghezza / 2)) / 48 + 0.3 * Fh + 0.3 * ((Fh * 21) / 22 + (Fh * (ex - 41 - 21)) / a);
      const eM = M / 608, eL = nEstr / 11;
      verifiche.push({ nome: "Binario MS4141 sp. 2,5", uso: Math.hypot(eM, eL), dettagli: `flessione ${n2(M, 0)} su 608 Nm · estrazione ${n2(nEstr)} su 11 kN` });
    }
  } else if (d.tipo === "barra") {
    // 60 % del carico su una barra; la barra lavora a sbalzo dal soffitto
    ez = d.piani[0]!.z; const q = 0.6;
    casi = { G: { ...O, N: q * Gtot }, x: { ...O, Mz: q * Fh * ez, Fx: q * Fh }, y: { ...O, My: q * Fh * ez, Fy: q * Fh }, z: { ...O, N: q * Fv } };
  } else {
    // telaio: montanti a sbalzo dal soffitto (metà forza ciascuno), traverso appoggiato con carico in mezzeria
    ez = d.piani[d.piani.length - 1]!.z; const MF = Gi.reduce((s, g, i) => s + d.ah * g * d.piani[i]!.z, 0) / 2;
    casi = { G: { ...O, N: Gtot / 2 }, x: { ...O, Mz: MF, Fx: Fh / 2 }, y: { ...O, My: MF, Fy: Fh / 2 }, z: { ...O, N: Fv / 2 } };
  }
  const combinazioni = comb(casi), mx = massimi(combinazioni);

  if (d.tipo === "soffitto" || d.tipo === "telaio") {
    const u = mx.N / prof.NRk + mx.My / prof.MyRk + mx.Mz / prof.MzRk;
    verifiche.push({ nome: `Profilato ${prof.nome} in condizione sismica`, uso: u, dettagli: `N ${n2(mx.N)}/${n2(prof.NRk, 1)} kN · My ${n2(mx.My, 0)}/${n2(prof.MyRk, 0)} Nm · Mz ${n2(mx.Mz, 0)}/${n2(prof.MzRk, 0)} Nm` });
    const s = casi.G, ue = GAMMA_61537 * (s.N / prof.NRk + s.My / prof.MyRk);
    verifiche.push({ nome: `Profilato ${prof.nome} in esercizio (sicurezza 1,7)`, uso: ue, dettagli: `N ${n2(s.N)} kN · My ${n2(s.My, 0)} Nm` });
  }
  if (d.tipo === "telaio") {
    const gMax = Math.max(...Gi), L = d.luce, My = (gMax * (1 + d.av) * L) / 4, Mz = (d.ah * gMax * L) / 4;
    const u = GAMMA_61537 * (My / PROFILI.US5K.MyRk + (0.3 * Mz) / PROFILI.US5K.MzRk);
    verifiche.push({ nome: "Traverso US5 (sicurezza 1,7)", uso: u, dettagli: `My ${n2(My, 0)} Nm su luce ${L} mm` });
  }
  let adatto = true;
  if (d.tipo === "barra") {
    // barra filettata classe 4.6: fy 240 N/mm², diametro del nocciolo efficace e modulo plastico d³/6
    const As: Record<number, number> = { 8: 36.6, 10: 58, 12: 84.3, 16: 157, 20: 245 }, A = As[d.barra] ?? 84.3, de = Math.sqrt((4 * A) / Math.PI);
    const Mr = (240 * de ** 3) / 6000, Nr = (240 * A) / 1000, M = Math.max(...combinazioni.map((c) => Math.hypot(c.s.My, c.s.Mz)));
    verifiche.push({ nome: `Barra filettata M${d.barra}`, uso: mx.N / Nr + M / Mr, dettagli: `N ${n2(mx.N)}/${n2(Nr, 1)} kN · M ${n2(M, 0)}/${n2(Mr, 0)} Nm` });
    adatto = false; avvisi.push("Le barre filettate senza controventi non sono adatte alle zone sismiche: usare il telaio a soffitto.");
  }

  // ingombri e spazio del cliente
  const hSotto = (p: PianoSistema) => p.z + (traverso ? 50 : MENSOLE_OBO[p.mensola]?.h ?? 70) / (traverso ? 1 : 2);
  const altezza = d.tipo === "parete" || d.tipo === "binario" ? 0 : Math.max(d.tipo === "soffitto" ? d.lunghezzaProfilo : 0, ...d.piani.map(hSotto));
  const latoL = (l: "destra" | "sinistra") => Math.max(0, ...d.piani.filter((p) => p.lato === l).map((p) => prof.mezzo + prof.piastraSp + p.lunghezza));
  const larghezza = traverso ? d.luce + 2 * prof.mezzo : d.tipo === "soffitto" ? Math.max(prof.mezzo, latoL("destra")) + Math.max(prof.mezzo, latoL("sinistra")) : 6 + (d.tipo === "binario" ? 41 : 0) + d.piani[0]!.lunghezza;
  const luci: number[] = [];
  for (const l of ["destra", "sinistra"] as const) { const q = d.piani.filter((p) => traverso || p.lato === l).sort((x, y) => x.z - y.z); for (let i = 1; i < q.length; i++) luci.push(q[i]!.z - q[i - 1]!.z - q[i]!.altezza - (MENSOLE_OBO[q[i - 1]!.mensola]?.h ?? 70)); if (traverso) break; }
  const luceLibera = luci.length && (d.tipo === "soffitto" || traverso) ? Math.min(...luci) : null;
  if (d.spazioH > 0 && altezza > d.spazioH) avvisi.push(`Ingombro in altezza ${n2(altezza, 0)} mm: supera i ${n2(d.spazioH, 0)} mm disponibili.`);
  if (d.spazioL > 0 && larghezza > d.spazioL) avvisi.push(`Ingombro in larghezza ${n2(larghezza, 0)} mm: supera i ${n2(d.spazioL, 0)} mm disponibili.`);
  if (luceLibera != null && luceLibera < Math.max(0, d.luceMin)) avvisi.push(luceLibera < 0 ? "I piani si toccano: aumentare la distanza tra le quote." : `Luce libera tra i piani ${n2(luceLibera, 0)} mm: meno dei ${n2(d.luceMin, 0)} mm richiesti.`);
  if (d.tipo === "soffitto" && d.piani.some((p) => p.z > d.lunghezzaProfilo)) avvisi.push("Una mensola è più in basso della fine del profilato: allungare il profilato o alzare la quota.");
  if (traverso && d.piani.some((p) => p.larghezza > d.luce)) avvisi.push("La passerella è più larga della luce tra i montanti.");
  const usoMax = Math.max(...verifiche.map((v) => v.uso));
  return { Gi, Gtot, Fh, Fv, ex, ez, casi: [{ nome: "Peso proprio e cavi (G)", s: casi.G }, { nome: "Sisma lungo la tratta (Sx)", s: casi.x }, { nome: "Sisma trasversale (Sy)", s: casi.y }, { nome: "Sisma verticale (Sz)", s: casi.z }], combinazioni, massimi: mx, verifiche, usoMax, adatto, ancParete, ingombro: { altezza, larghezza, luceLibera }, avvisi };
}

/** Interasse più grande (passo 5 cm, fino a 3 m) con mensole e profilati verificati; null se non basta nemmeno 0,5 m. Gli ancoranti si verificano a parte. */
export function interasseMassimo(d: DatiSistema): number | null {
  for (let c = 300; c >= 50; c -= 5) { const r = calcolaSistema({ ...d, interasse: c / 100 }); if (r.usoMax <= 1) return c / 100; }
  return null;
}

export interface VoceDistinta { descrizione: string; perSupporto: number; totale: number; unita: string }
/** Materiali del sistema per la tratta indicata (nomi OBO; i codici si assegnano dal catalogo). */
export function distintaSistema(d: DatiSistema): VoceDistinta[] {
  const n = Math.floor(d.lunghezzaTratta / d.interasse + 1e-9) + 1, prof = PROFILI[d.profilo], v: VoceDistinta[] = [];
  const agg = (descrizione: string, q: number, unita = "pz") => { const x = v.find((y) => y.descrizione === descrizione); if (x) { x.perSupporto += q; x.totale += q * n; } else v.push({ descrizione, perSupporto: q, totale: q * n, unita }); };
  if (d.tipo === "soffitto") agg(`Profilato ${prof.nome} L ${d.lunghezzaProfilo} mm con piastra di testa`, 1);
  if (d.tipo === "telaio") { agg(`Profilato ${prof.nome} L ${d.lunghezzaProfilo} mm con piastra di testa`, 2); agg(`Traverso US5 L ${d.luce + 50} mm`, d.piani.length); }
  if (d.tipo === "binario") agg("Binario MS4141 sp. 2,5 mm", 1);
  if (d.tipo === "barra") { agg(`Barra filettata M${d.barra}`, 2); agg(`Traverso MS4141 L ${d.luce + 50} mm`, d.piani.length); }
  if (d.tipo === "soffitto" || d.tipo === "parete" || d.tipo === "binario") for (const p of d.tipo === "soffitto" ? d.piani : d.piani.slice(0, 1)) { agg(`Mensola ${p.mensola} L ${p.lunghezza} mm`, 1); if (d.tipo === "soffitto" && prof.dsk) agg(`Distanziale ${prof.dsk}`, 1); }
  agg("Ancorante categoria C2", d.tipo === "telaio" ? 4 : d.tipo === "parete" ? 1 : 2);
  for (const p of d.tipo === "parete" || d.tipo === "binario" ? d.piani.slice(0, 1) : d.piani) { const x = v.find((y) => y.descrizione === `Passerella ${p.passerella}`); if (x) x.totale += d.lunghezzaTratta; else v.push({ descrizione: `Passerella ${p.passerella}`, perSupporto: 0, totale: d.lunghezzaTratta, unita: "m" }); }
  return v;
}

/** Modello da cui viene (o a cui somiglia) un sistema: stesso tipo, stessi piani e lati, meglio se stesso profilato. */
export function modelloDi(d: DatiSistema): string | null {
  const due = (x: DatiSistema) => x.piani.some((p) => p.lato === "sinistra") && x.piani.some((p) => p.lato === "destra"), parete = d.tipo === "parete" || d.tipo === "binario";
  const simili = MODELLI.filter((m) => m.dati.tipo === d.tipo && (parete || d.tipo !== "soffitto" || (due(m.dati) === due(d) && (due(d) || Math.min(m.dati.piani.length, 2) === Math.min(d.piani.length, 2)))));
  return (simili.find((m) => m.dati.profilo === d.profilo) ?? simili[0])?.id ?? null;
}
/** Dati di un modello con le misure comuni già scritte per il tipologico (interasse, tratta, spazi). */
export const cambiaModello = (nuovo: DatiSistema, d: DatiSistema): DatiSistema => ({ ...nuovo, interasse: d.interasse, lunghezzaTratta: d.lunghezzaTratta, spazioH: d.spazioH, spazioL: d.spazioL, luceMin: d.luceMin, ah: d.ah, av: d.av });
/** Il sistema è ancora quello del modello, senza misure cambiate a mano (a parte quelle comuni). */
export const ugualeAlModello = (d: DatiSistema): boolean => MODELLI.some((m) => JSON.stringify(ordinato(cambiaModello(m.dati, d))) === JSON.stringify(ordinato(d)));
const ordinato = (d: DatiSistema) => ({ ...Object.fromEntries(Object.entries(d).sort(([a], [b]) => a.localeCompare(b))), piani: d.piani.map((p) => Object.fromEntries(Object.entries(p).sort(([a], [b]) => a.localeCompare(b)))) });
