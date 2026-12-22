/**
 * Sistemi di staffaggio antisismici OBO con il metodo dei calcoli statici OBO (riferimento: i sette sistemi più usati).
 * Azioni: G + Sx + 0,3 Sy + 0,3 Sz e le due combinazioni scambiate (x = lungo la tratta, y = trasversale, z = verticale),
 * con Fh = ah·G e Fv = av·G. Profilati: N/NRk + My/MRk,y + Mz/MRk,z ≤ 1 in condizione sismica con i valori caratteristici,
 * in esercizio con i valori divisi per 1,7 (EN 61537). Le misure e i carichi si adattano al caso del cliente.
 * Confrontato con i risultati dei calcoli OBO (sistemi.test.ts). Unità: mm, m, kg, kN, Nm. Logica pura.
 */
export const G = 9.81;
export const GAMMA_61537 = 1.7;

/** `sez`: A cm², fy N/mm², W cm³ (piano delle mensole / lungo la tratta), raggi d'inerzia cm; `stima` = raggi ricavati da W e ingombro */
export interface ProfiloObo { nome: string; mezzo: number; piastraSp: number; b: number; pesoM: number; NRk: number; MyRk: number; MzRk: number; piastra: { lx: number; ly: number; passo: number }; dsk: string; sez: { A: number; fy: number; Wy: number; Wz: number; iy: number; iz: number; stima?: boolean } }
const MS = { mezzo: 20.5, piastraSp: 0, b: 41, piastra: { lx: 140, ly: 75, passo: 100 }, dsk: "" };
/** Valori caratteristici dei profilati (kN, Nm) usati nei calcoli statici OBO; dove i calcoli ne riportano due vale il più basso. */
export const PROFILI: Record<"MS4121" | "MSL4141" | "MS4141" | "US3K" | "US5K" | "US7K" | "IS8K", ProfiloObo> = {
  MS4121: { ...MS, nome: "MS4121", pesoM: 1.29, NRk: 31.2, MyRk: 163, MzRk: 414, sez: { A: 1.64, fy: 190, Wy: 0.86, Wz: 2.18, iy: 0.76, iz: 1.65 } },
  MSL4141: { ...MS, nome: "MSL4141", pesoM: 1.92, NRk: 46.6, MyRk: 608, MzRk: 798, sez: { A: 2.45, fy: 190, Wy: 3.2, Wz: 4.2, iy: 1.43, iz: 1.74 } },
  MS4141: { ...MS, nome: "MS4141", pesoM: 2.33, NRk: 56.4, MyRk: 553, MzRk: 836, sez: { A: 2.97, fy: 190, Wy: 2.91, Wz: 4.4, iy: 1.43, iz: 1.74 } },
  US3K: { nome: "US3K", mezzo: 25, piastraSp: 5, b: 50, pesoM: 1.11, NRk: 26.98, MyRk: 513, MzRk: 109, piastra: { lx: 130, ly: 40, passo: 100 }, dsk: "DSK", sez: { A: 1.42, fy: 190, Wy: 2.7, Wz: 0.57, iy: 2.18, iz: 0.6, stima: true } },
  US5K: { nome: "US5K", mezzo: 25, piastraSp: 6, b: 50, pesoM: 2.65, NRk: 52.1, MyRk: 950, MzRk: 665, piastra: { lx: 140, ly: 75, passo: 100 }, dsk: "DSK 45", sez: { A: 2.74, fy: 190, Wy: 5, Wz: 3.5, iy: 2.14, iz: 1.74 } },
  US7K: { nome: "US7K", mezzo: 35, piastraSp: 8, b: 70, pesoM: 3.91, NRk: 107.9, MyRk: 2468, MzRk: 1504, piastra: { lx: 200, ly: 100, passo: 140 }, dsk: "DSK 61", sez: { A: 5.68, fy: 190, Wy: 13, Wz: 7.9, iy: 2.83, iz: 1.87, stima: true } },
  IS8K: { nome: "IS8K", mezzo: 40, piastraSp: 5, b: 80, pesoM: 5.94, NRk: 178, MyRk: 5335, MzRk: 1175, piastra: { lx: 200, ly: 100, passo: 140 }, dsk: "", sez: { A: 7.57, fy: 235, Wy: 22.7, Wz: 5, iy: 3.46, iz: 1.18, stima: true } },
};
export type NomeProfilo = keyof typeof PROFILI;

/** Mensole: carico ammesso (kN, dal numero del tipo), altezza d'ingombro (mm) e pesi noti (kg) per lunghezza. */
export const MENSOLE_OBO: Record<string, { Famm: number; h: number; pesi: Record<number, number> }> = {
  "AW 15": { Famm: 1.5, h: 70, pesi: { 310: 0.33, 410: 0.54, 510: 0.673, 610: 0.85 } },
  "AW 30": { Famm: 3, h: 80, pesi: { 410: 0.885, 510: 1.29, 610: 1.57, 710: 2.07 } },
  "AW 55": { Famm: 5.5, h: 165, pesi: {} },
  "AW 80": { Famm: 8, h: 200, pesi: {} },
  "AS 15": { Famm: 1.5, h: 70, pesi: {} },
  "AS 55": { Famm: 5.5, h: 165, pesi: {} },
  "AS 30": { Famm: 3, h: 90, pesi: { 210: 0.44, 310: 0.73 } },
};
/** Peso della mensola (kg): dai calcoli OBO, altrimenti stima prudente dalla lunghezza. */
export const pesoMensola = (tipo: string, L: number): number => MENSOLE_OBO[tipo]?.pesi[L] ?? Math.round((tipo.endsWith(" 15") ? 0.0014 : tipo === "AW 30" ? 0.0029 : tipo === "AS 30" ? 0.0024 : 0.0048) * L * 1000) / 1000;
/** Bracci interni della piastra di testa della mensola a parete (mm), come nei calcoli OBO: verticale e orizzontale. */
export function bracciMensola(tipo: string, L: number): { v: number; o: number } {
  if (tipo === "AW 15") return { v: Math.min(58, Math.max(33, 43 + (L - 310) * 0.05)), o: 20 };
  return { v: Math.min(75, Math.max(45, 55 + (L - 410) * 0.1)), o: 25 };
}
export const LUNGHEZZE = [110, 160, 210, 260, 310, 360, 410, 460, 510, 560, 610, 710, 810];

export interface PianoSistema {
  /** passerella: nome libero, larghezza e altezza (mm), peso (kg/m), cavi (kg/m) */
  passerella: string; larghezza: number; altezza: number; pesoPasserella: number; cavi: number;
  /** mensola: serie, lunghezza (mm) e peso (kg) */
  mensola: string; lunghezza: number; pesoMensola: number;
  /** quota del carico sotto il soffitto (mm); a parete non serve */
  z: number;
  lato: "destra" | "sinistra";
  /** canale scelto dal catalogo OBO: serie, codice e carichi ammessi della scheda { interasse m: kN/m } */
  serie?: string | undefined; codice?: string | undefined; carichi?: Record<string, number> | undefined;
}
export type TipoSistema = "parete" | "binario" | "soffitto" | "barra" | "telaio" | "pavimento" | "portale";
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
  /** finitura dei materiali (FS, FT, A2, A4) e, per l'asta filettata, puntoni a 45° (sempre, salvo i confronti con i calcoli OBO) */
  finitura?: string | undefined; controventi?: boolean | undefined;
}

export interface Sforzi { N: number; My: number; Mz: number; Fx: number; Fy: number }
/** `relazione`: passaggio che si legge solo in relazione (nella pagina compare se non è verificato) */
export interface VerificaSistema { nome: string; uso: number; dettagli: string; relazione?: boolean | undefined }
/** Asta filettata: forze nelle aste e nei puntoni MS4121 a 45° (uno per supporto, più due ogni 3 m al massimo lungo la tratta). */
export interface RisAste {
  passoLong: number; Flong: number; puntone: { L0: number; N: number; Nlong: number; chi: number; lambda: number; Namm: number };
  asta: { trazione: number; NRd: number; compressione: number; Ncr: number };
}
export interface RisInstabilita { L0: number; y: ReturnType<typeof instabilita>; z: ReturnType<typeof instabilita>; uso: number }
export interface RisSistema {
  /** carico per piano (kN) e totale su un supporto */
  Gi: number[]; Gtot: number; Fh: number; Fv: number; ex: number; ez: number;
  casi: { nome: string; s: Sforzi }[]; combinazioni: { nome: string; s: Sforzi }[]; massimi: Sforzi;
  verifiche: VerificaSistema[]; usoMax: number; adatto: boolean;
  /** azioni sull'ancorante singolo a parete: trazione e taglio (kN) */
  ancParete: { N: number; V: number } | null;
  aste: RisAste | null; montante: RisInstabilita | null;
  ingombro: { altezza: number; larghezza: number; luceLibera: number | null };
  avvisi: string[];
}

const piano = (p: Partial<PianoSistema>): PianoSistema => ({ passerella: "RKSM 640", larghezza: 400, altezza: 60, pesoPasserella: 4.5, cavi: 80, mensola: "AW 15", lunghezza: 410, pesoMensola: 0.54, z: 452, lato: "destra", ...p });
const base: DatiSistema = { tipo: "soffitto", ah: 0.25, av: 0.175, interasse: 1.5, lunghezzaTratta: 30, profilo: "US5K", lunghezzaProfilo: 500, piani: [piano({})], braccioV: 48, braccioO: 22, luce: 500, pesoTraverso: 3.18, barra: 12, spazioH: 0, spazioL: 0, luceMin: 0 };
/** I sistemi più usati, come punto di partenza da adattare (nomi e ordine di Marco, 22/12/2026). */
export const MODELLI: { id: string; nome: string; testo: string; dati: DatiSistema }[] = [
  { id: "7", nome: "A soffitto (culla a U)", testo: "Due US5K con traverso US5", dati: { ...base, tipo: "telaio", piani: [piano({ z: 500 })] } },
  { id: "6", nome: "A soffitto (asta filettata)", testo: "Binario a soffitto, due aste e traverso MS", dati: { ...base, tipo: "barra", av: 0.11, profilo: "MS4141", barra: 10, piani: [piano({ z: 500 })] } },
  { id: "2", nome: "A soffitto (sospensione)", testo: "US5K con una mensola", dati: base },
  { id: "3a", nome: "A soffitto (sospensione, due livelli)", testo: "US5K con due mensole", dati: { ...base, piani: [piano({ cavi: 40, z: 327 }), piano({ cavi: 40, z: 452 })] } },
  { id: "4", nome: "A soffitto (sospensione, due lati)", testo: "US7K con mensole a destra e a sinistra", dati: { ...base, profilo: "US7K", piani: [piano({ mensola: "AW 30", pesoMensola: 0.885, z: 445 }), piano({ mensola: "AW 30", pesoMensola: 0.885, z: 445, lato: "sinistra" })] } },
  { id: "1", nome: "A parete (mensole)", testo: "AW direttamente su calcestruzzo", dati: { ...base, tipo: "parete" } },
  { id: "5", nome: "A parete (mensole su binario)", testo: "Binario MS4141 con mensola AW", dati: { ...base, tipo: "binario", braccioV: 95, braccioO: 11 } },
  { id: "8", nome: "A pavimento (piantone)", testo: "US5K con una mensola", dati: { ...base, tipo: "pavimento", piani: [piano({ z: 400 })] } },
  { id: "9", nome: "A pavimento (a U)", testo: "Due US5K con traverso US5", dati: { ...base, tipo: "portale", piani: [piano({ z: 400 })] } },
];
/** Nomi di modelli cambiati (Marco 22/12/2026): i tipologici già salvati con il nome di prima si leggono con quello nuovo; i loro dati non cambiano. */
export const nomeAttuale = (nome: string): string => nome.replace(/^A soffitto \(sospensione, due piani(?: pesanti)?\)/, "A soffitto (sospensione, due livelli)");
/** Aste filettate classe 4.6: diametro del nocciolo (mm) e area resistente (mm²). */
export const ASTE_FILETTATE: Record<number, { d3: number; As: number }> = { 8: { d3: 6.466, As: 36.6 }, 10: { d3: 8.16, As: 58 }, 12: { d3: 9.853, As: 84.3 }, 16: { d3: 13.546, As: 157 }, 20: { d3: 16.933, As: 245 } };
/** Passo dei puntoni lungo la tratta (m): al massimo 3 m, sempre su un supporto. */
export const passoLongitudinale = (interasse: number) => Math.max(1, Math.floor(3 / interasse + 1e-9)) * interasse;
export const aPavimento = (t: TipoSistema) => t === "pavimento" || t === "portale";
export const aParete = (t: TipoSistema) => t === "parete" || t === "binario";
export const conTraverso = (t: TipoSistema) => t === "telaio" || t === "barra" || t === "portale";
/** Carico ammesso del canale (kN/m) all'interasse, tra i valori della scheda; null oltre l'ultimo. */
export function caricoCanale(c: Record<string, number>, interasse: number): number | null {
  const e = Object.entries(c).map(([m, q]) => [Number(m), q] as const).sort((a, b) => a[0] - b[0]); if (!e.length) return null;
  for (let i = 1; i < e.length; i++) e[i] = [e[i]![0], Math.min(e[i]![1], e[i - 1]![1])]; // a interasse maggiore il carico non può crescere (refuso nella scheda di GRM 35 200 FT)
  if (interasse <= e[0]![0]) return e[0]![1];
  for (let i = 1; i < e.length; i++) { const [a, qa] = e[i - 1]!, [b, qb] = e[i]!; if (interasse <= b + 1e-9) return qa + ((qb - qa) * (interasse - a)) / (b - a); }
  return null;
}

const comb = (casi: Record<"G" | "x" | "y" | "z", Sforzi>) => {
  const som = (a: number, b: number, c: number): Sforzi => { const f = (k: keyof Sforzi) => casi.G[k] + a * casi.x[k] + b * casi.y[k] + c * casi.z[k]; return { N: f("N"), My: f("My"), Mz: f("Mz"), Fx: f("Fx"), Fy: f("Fy") }; };
  return [{ nome: "G + Sx + 0,3 Sy + 0,3 Sz", s: som(1, 0.3, 0.3) }, { nome: "G + 0,3 Sx + Sy + 0,3 Sz", s: som(0.3, 1, 0.3) }, { nome: "G + 0,3 Sx + 0,3 Sy + Sz", s: som(0.3, 0.3, 1) }];
};
const massimi = (c: { s: Sforzi }[]): Sforzi => { const m = (k: keyof Sforzi) => Math.max(...c.map((x) => Math.abs(x.s[k]))); return { N: m("N"), My: m("My"), Mz: m("Mz"), Fx: m("Fx"), Fy: m("Fy") }; };
const n2 = (v: number, c = 2) => v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c });

export function calcolaSistema(d: DatiSistema): RisSistema {
  const a = d.interasse * 1000, prof = PROFILI[d.profilo], traverso = conTraverso(d.tipo), pav = aPavimento(d.tipo);
  const Gi = d.piani.map((p) => (((p.cavi + p.pesoPasserella) * d.interasse + (traverso ? d.pesoTraverso : p.pesoMensola)) * G) / 1000);
  const Gtot = Gi.reduce((s, g) => s + g, 0), Fh = d.ah * Gtot, Fv = d.av * Gtot, avvisi: string[] = [];
  const O: Sforzi = { N: 0, My: 0, Mz: 0, Fx: 0, Fy: 0 };
  let ex = 0, ez = 0, casi: Record<"G" | "x" | "y" | "z", Sforzi> = { G: O, x: O, y: O, z: O };
  const verifiche: VerificaSistema[] = []; let ancParete: RisSistema["ancParete"] = null, aste: RisAste | null = null, montante: RisInstabilita | null = null;

  // canali: carico dei cavi sotto quello ammesso dalla scheda OBO all'interasse scelto
  d.piani.forEach((p, i) => {
    if (!p.carichi || !Object.keys(p.carichi).length || (aParete(d.tipo) && i > 0)) return;
    const q = (p.cavi * G) / 1000, amm = caricoCanale(p.carichi, d.interasse);
    verifiche.push({ nome: `Passerella ${i + 1} (${p.passerella})`, uso: amm ? q / amm : 2, dettagli: amm ? `${n2(q)} kN/m di cavi su ${n2(amm)} kN/m ammessi con supporti ogni ${n2(d.interasse)} m` : `interasse oltre il massimo della scheda (${n2(Math.max(...Object.keys(p.carichi).map(Number)))} m)` });
  });

  // mensole: carico verticale con il sisma non oltre il carico ammesso
  if (!traverso) d.piani.forEach((p, i) => {
    const m = MENSOLE_OBO[p.mensola]; if (!m) return;
    const F = Gi[i]! * (1 + d.av);
    verifiche.push({ nome: `Mensola ${i + 1} (${p.mensola} L ${p.lunghezza})`, uso: F / m.Famm, dettagli: `${n2(F)} kN su ${n2(m.Famm)} kN ammessi` });
    if (p.lunghezza < p.larghezza + 10) avvisi.push(`Livello ${i + 1}: la mensola da ${p.lunghezza} mm è corta per la passerella da ${p.larghezza} mm.`);
  });

  if (d.tipo === "soffitto" || d.tipo === "pavimento") {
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
  } else if (d.tipo === "barra" && d.controventi === false) {
    // barre a sbalzo senza controventi (confronto con il calcolo OBO, non adatto al sisma): 60 % del carico su una barra
    ez = d.piani[0]!.z; const q = 0.6;
    casi = { G: { ...O, N: q * Gtot }, x: { ...O, Mz: q * Fh * ez, Fx: q * Fh }, y: { ...O, My: q * Fh * ez, Fy: q * Fh }, z: { ...O, N: q * Fv } };
  } else if (d.tipo === "barra") {
    // con i puntoni a 45° le aste lavorano solo a sforzo normale: la forza orizzontale va nel puntone e, uguale, nell'asta vicina
    ez = Math.max(...d.piani.map((p) => p.z)); const pl = passoLongitudinale(d.interasse), v = (Fh * pl) / d.interasse / 2;
    casi = { G: { ...O, N: Gtot / 2 }, x: { ...O, N: v }, y: { ...O, N: Fh }, z: { ...O, N: Fv / 2 } };
    const b = PROFILI.MS4121, L0 = ez * Math.SQRT2 + 30, c = instabilita(L0, b.sez.iy), Namm = (c.chi * b.NRk) / GAMMA_61537, a = ASTE_FILETTATE[d.barra] ?? ASTE_FILETTATE[10]!;
    const trazione = Math.max(...comb(casi).map((k) => k.s.N)), compressione = Math.max(0, trazione - Gtot);
    aste = { passoLong: pl, Flong: 2 * v, puntone: { L0, N: Fh * Math.SQRT2, Nlong: v * Math.SQRT2, chi: c.chi, lambda: c.lambda, Namm }, asta: { trazione, NRd: (a.As * 240) / 1000 / GAMMA_61537, compressione, Ncr: (Math.PI ** 2 * 210000 * ((Math.PI * a.d3 ** 4) / 64)) / ez ** 2 / 1000 } };
    verifiche.push({ nome: `Asta filettata M${d.barra}`, uso: trazione / aste.asta.NRd, dettagli: `${n2(trazione)} kN su ${n2(aste.asta.NRd)} kN ammessi (classe 4.6, sicurezza 1,7)` });
    if (compressione > 0) verifiche.push({ nome: `Asta filettata M${d.barra} a compressione`, uso: (2 * compressione) / aste.asta.Ncr, dettagli: `${n2(compressione)} kN, carico critico ${n2(aste.asta.Ncr)} kN, sicurezza 2`, relazione: true });
    verifiche.push({ nome: "Puntone MS4121 a 45°, trasversale", uso: aste.puntone.N / Namm, dettagli: `${n2(aste.puntone.N)} kN su ${n2(Namm)} kN ammessi, lunghezza ${n2(L0, 0)} mm`, relazione: true },
      { nome: "Puntoni MS4121 a 45°, longitudinali", uso: aste.puntone.Nlong / Namm, dettagli: `${n2(aste.puntone.Nlong)} kN su ${n2(Namm)} kN ammessi, due ogni ${n2(pl)} m`, relazione: true });
    if (compressione > 0 && 2 * compressione > aste.asta.Ncr) avvisi.push("Con il sisma l'asta può andare in compressione e piegarsi: usare un'asta più grossa, accorciarla o avvicinare i supporti.");
  } else {
    // telaio o portale: montanti a sbalzo dal soffitto o dal pavimento (metà forza ciascuno), traverso appoggiato con carico in mezzeria
    ez = Math.max(...d.piani.map((p) => p.z)); const MF = Gi.reduce((s, g, i) => s + d.ah * g * d.piani[i]!.z, 0) / 2;
    casi = { G: { ...O, N: Gtot / 2 }, x: { ...O, Mz: MF, Fx: Fh / 2 }, y: { ...O, My: MF, Fy: Fh / 2 }, z: { ...O, N: Fv / 2 } };
  }
  const combinazioni = comb(casi), mx = massimi(combinazioni);

  if (d.tipo !== "barra" && !aParete(d.tipo)) {
    const u = mx.N / prof.NRk + mx.My / prof.MyRk + mx.Mz / prof.MzRk;
    verifiche.push({ nome: `Profilato ${prof.nome} in condizione sismica`, uso: u, dettagli: `N ${n2(mx.N)}/${n2(prof.NRk, 1)} kN · My ${n2(mx.My, 0)}/${n2(prof.MyRk, 0)} Nm · Mz ${n2(mx.Mz, 0)}/${n2(prof.MzRk, 0)} Nm` });
    const s = casi.G, ue = GAMMA_61537 * (s.N / prof.NRk + s.My / prof.MyRk);
    verifiche.push({ nome: `Profilato ${prof.nome} in esercizio (sicurezza 1,7)`, uso: ue, dettagli: `N ${n2(s.N)} kN · My ${n2(s.My, 0)} Nm` });
  }
  if (pav) {
    const L0 = 2 * d.lunghezzaProfilo, y = instabilita(L0, prof.sez.iy), z = instabilita(L0, prof.sez.iz), uso = (GAMMA_61537 * mx.N) / (Math.min(y.chi, z.chi) * prof.NRk) + mx.My / prof.MyRk + mx.Mz / prof.MzRk;
    montante = { L0, y, z, uso }; verifiche.push({ nome: `Montante ${prof.nome}, instabilità`, uso, dettagli: `lunghezza libera ${n2(L0, 0)} mm, riduzione ${n2(Math.min(y.chi, z.chi), 3)}` });
  }
  if (traverso && (d.tipo !== "barra" || d.controventi !== false)) {
    const gMax = Math.max(...Gi), L = d.luce, My = (gMax * (1 + d.av) * L) / 4, Mz = (d.ah * gMax * L) / 4;
    const u = GAMMA_61537 * (My / prof.MyRk + (0.3 * Mz) / prof.MzRk);
    verifiche.push({ nome: `Traverso ${prof.nome.replace(/K$/, "")} (sicurezza 1,7)`, uso: u, dettagli: `My ${n2(My, 0)} Nm su luce ${L} mm` });
  }
  let adatto = true;
  if (d.tipo === "barra" && d.controventi === false) {
    // barra filettata classe 4.6: fy 240 N/mm², diametro del nocciolo efficace e modulo plastico d³/6
    const A = (ASTE_FILETTATE[d.barra] ?? ASTE_FILETTATE[12]!).As, de = Math.sqrt((4 * A) / Math.PI);
    const Mr = (240 * de ** 3) / 6000, Nr = (240 * A) / 1000, M = Math.max(...combinazioni.map((c) => Math.hypot(c.s.My, c.s.Mz)));
    verifiche.push({ nome: `Barra filettata M${d.barra}`, uso: mx.N / Nr + M / Mr, dettagli: `N ${n2(mx.N)}/${n2(Nr, 1)} kN · M ${n2(M, 0)}/${n2(Mr, 0)} Nm` });
    adatto = false; avvisi.push("Le barre filettate senza controventi non sono adatte alle zone sismiche.");
  }

  // ingombri e spazio del cliente
  const hSotto = (p: PianoSistema) => p.z + (traverso ? 50 : MENSOLE_OBO[p.mensola]?.h ?? 70) / (traverso ? 1 : 2);
  const altezza = aParete(d.tipo) ? 0 : pav ? Math.max(d.lunghezzaProfilo, ...d.piani.map((p) => p.z + p.altezza)) : Math.max(d.tipo === "barra" ? 0 : d.lunghezzaProfilo, ...d.piani.map(hSotto));
  const latoL = (l: "destra" | "sinistra") => Math.max(0, ...d.piani.filter((p) => p.lato === l).map((p) => prof.mezzo + prof.piastraSp + p.lunghezza));
  const larghezza = traverso ? d.luce + 2 * prof.mezzo : d.tipo === "soffitto" || d.tipo === "pavimento" ? Math.max(prof.mezzo, latoL("destra")) + Math.max(prof.mezzo, latoL("sinistra")) : 6 + (d.tipo === "binario" ? 41 : 0) + d.piani[0]!.lunghezza;
  const luci: number[] = [];
  for (const l of ["destra", "sinistra"] as const) { const q = d.piani.filter((p) => traverso || p.lato === l).sort((x, y) => x.z - y.z); for (let i = 1; i < q.length; i++) luci.push(q[i]!.z - q[i - 1]!.z - q[i]!.altezza - (MENSOLE_OBO[q[i - 1]!.mensola]?.h ?? 70)); if (traverso) break; }
  const luceLibera = luci.length && !aParete(d.tipo) ? Math.min(...luci) : null;
  if (d.spazioH > 0 && altezza > d.spazioH) avvisi.push(`Ingombro in altezza ${n2(altezza, 0)} mm: supera i ${n2(d.spazioH, 0)} mm disponibili.`);
  if (d.spazioL > 0 && larghezza > d.spazioL) avvisi.push(`Ingombro in larghezza ${n2(larghezza, 0)} mm: supera i ${n2(d.spazioL, 0)} mm disponibili.`);
  if (luceLibera != null && luceLibera < Math.max(0, d.luceMin)) avvisi.push(luceLibera < 0 ? "I livelli si toccano: aumentare la distanza tra i livelli." : `Luce libera tra i livelli ${n2(luceLibera, 0)} mm: meno dei ${n2(d.luceMin, 0)} mm richiesti.`);
  if (d.tipo !== "barra" && !aParete(d.tipo) && d.piani.some((p) => p.z > d.lunghezzaProfilo)) avvisi.push(pav ? "Un livello è più in alto del montante: allungare il montante o abbassare il livello." : "Un livello è più in basso della fine del profilato: allungare il profilato o alzare il livello.");
  if (traverso && d.piani.some((p) => p.larghezza > d.luce)) avvisi.push("La passerella è più larga della luce tra i profilati.");
  const usoMax = Math.max(...verifiche.map((v) => v.uso));
  return { Gi, Gtot, Fh, Fv, ex, ez, casi: [{ nome: "Peso proprio e cavi (G)", s: casi.G }, { nome: "Sisma lungo la tratta (Sx)", s: casi.x }, { nome: "Sisma trasversale (Sy)", s: casi.y }, { nome: "Sisma verticale (Sz)", s: casi.z }], combinazioni, massimi: mx, verifiche, usoMax, adatto, ancParete, aste, montante, ingombro: { altezza, larghezza, luceLibera }, avvisi };
}

/** Interasse più grande (passo 5 cm, fino a 3 m) con mensole e profilati verificati; null se non basta nemmeno 0,5 m. Gli ancoranti si verificano a parte. */
export function interasseMassimo(d: DatiSistema): number | null {
  for (let c = 300; c >= 50; c -= 5) { const r = calcolaSistema({ ...d, interasse: c / 100 }); if (r.usoMax <= 1) return c / 100; }
  return null;
}

/** `ruolo`, `tipo` e `lunghezza` servono a cercare il codice OBO; `codice` se il canale è stato scelto dal catalogo. */
export interface VoceDistinta { descrizione: string; perSupporto: number; totale: number; unita: string; ruolo: string; tipo?: string | undefined; lunghezza?: number | undefined; codice?: string | undefined }
export const numeroSupporti = (d: DatiSistema) => Math.floor(d.lunghezzaTratta / d.interasse + 1e-9) + 1;
/** Tasselli di un supporto (esclusi quelli dei puntoni longitudinali dell'asta filettata). */
export const tasselliSupporto = (d: DatiSistema) => (d.tipo === "telaio" || d.tipo === "portale" ? 4 : d.tipo === "parete" ? 1 : d.tipo === "barra" ? 3 : 2);
/** Materiali del sistema per la tratta indicata, puntoni compresi. */
export function distintaSistema(d: DatiSistema): VoceDistinta[] {
  const n = numeroSupporti(d), prof = PROFILI[d.profilo], v: VoceDistinta[] = [], ms = d.profilo.startsWith("MS");
  const agg = (ruolo: string, descrizione: string, q: number, x: { tipo?: string; lunghezza?: number; extra?: number } = {}) => { const y = v.find((z) => z.descrizione === descrizione), extra = x.extra ?? 0; if (y) { y.perSupporto += q; y.totale += q * n + extra; } else v.push({ descrizione, perSupporto: q, totale: q * n + extra, unita: "pz", ruolo, tipo: x.tipo, lunghezza: x.lunghezza }); };
  const montanti = d.tipo === "telaio" || d.tipo === "portale" ? 2 : 1, piastra = aPavimento(d.tipo) ? "piastra di base" : "piastra di testa", traverso = prof.nome.replace(/K$/, "");
  if (d.tipo === "barra") {
    agg("profilato", `Binario a soffitto MS4141 L ${d.luce + 100} mm`, 1, { tipo: "MS4141", lunghezza: d.luce + 100 });
    const L = Math.max(...d.piani.map((p) => p.z)) + 60; agg("asta", `Asta filettata M${d.barra} L ${L} mm`, 2, { tipo: `M${d.barra}`, lunghezza: L });
    agg("profilato", `Traverso ${traverso} L ${d.luce + 100} mm`, d.piani.length, { tipo: d.profilo, lunghezza: d.luce + 100 });
    agg("dado", `Dado M${d.barra} con rondella`, 2 * (2 * d.piani.length + 1), { tipo: `M${d.barra}` });
    if (d.controventi !== false) {
      const sez = Math.floor(d.lunghezzaTratta / passoLongitudinale(d.interasse) + 1e-9) + 1, Lp = Math.ceil((Math.max(...d.piani.map((p) => p.z)) * Math.SQRT2 + 30) / 10) * 10;
      agg("profilato", `Puntone MS4121 a 45° L ${Lp} mm`, 1, { tipo: "MS4121", lunghezza: Lp, extra: 2 * sez }); agg("angolare", "Angolare 45° GMS 4 VW 45", 2, { tipo: "GMS 4 VW 45", extra: 4 * sez }); agg("dado-vite", "Dado scorrevole con vite M10", 2, { extra: 4 * sez });
      agg("tassello", "Tassello per calcestruzzo, categoria sismica C2", 3, { extra: 2 * sez });
    } else agg("tassello", "Tassello per calcestruzzo, categoria sismica C2", 2);
  } else {
    if (d.tipo === "binario") agg("profilato", "Binario MS4141 a parete", 1, { tipo: "MS4141" });
    else if (d.tipo !== "parete") { agg(ms ? "profilato" : "supporto", `${ms ? "Profilato" : "Supporto"} ${prof.nome} L ${d.lunghezzaProfilo} mm con ${piastra}`, montanti, { tipo: d.profilo, lunghezza: d.lunghezzaProfilo }); }
    if (conTraverso(d.tipo)) { agg("profilato", `Traverso ${traverso} L ${d.luce + 50} mm`, d.piani.length, { tipo: traverso, lunghezza: d.luce + 50 }); }
    else for (const p of aParete(d.tipo) ? d.piani.slice(0, 1) : d.piani) { agg("mensola", `Mensola ${p.mensola} L ${p.lunghezza} mm`, 1, { tipo: p.mensola, lunghezza: p.lunghezza }); if (!aParete(d.tipo) && prof.dsk) agg("distanziale", `Distanziale ${prof.dsk}`, 1, { tipo: prof.dsk }); }
    agg("tassello", "Tassello per calcestruzzo, categoria sismica C2", tasselliSupporto(d));
  }
  for (const p of aParete(d.tipo) ? d.piani.slice(0, 1) : d.piani) { const x = v.find((y) => y.descrizione === `Passerella ${p.passerella}`); if (x) x.totale += d.lunghezzaTratta; else v.push({ descrizione: `Passerella ${p.passerella}`, perSupporto: 0, totale: d.lunghezzaTratta, unita: "m", ruolo: "passerella", codice: p.codice }); }
  return v;
}

/** Modello da cui viene un sistema: stesso tipo, stessi piani e lati, meglio se stesso profilato. */
export function modelloDi(d: DatiSistema): string | null {
  const due = (x: DatiSistema) => x.piani.some((p) => p.lato === "sinistra") && x.piani.some((p) => p.lato === "destra");
  const simili = MODELLI.filter((m) => m.dati.tipo === d.tipo && (d.tipo !== "soffitto" || (due(m.dati) === due(d) && (due(d) || Math.min(m.dati.piani.length, 2) === Math.min(d.piani.length, 2)))));
  return (simili.find((m) => m.dati.profilo === d.profilo) ?? simili[0])?.id ?? null;
}
/** Dati di un modello con le misure comuni già scritte per il tipologico (interasse, tratta, spazi, finitura). */
export const cambiaModello = (nuovo: DatiSistema, d: DatiSistema): DatiSistema => ({ ...nuovo, interasse: d.interasse, lunghezzaTratta: d.lunghezzaTratta, spazioH: d.spazioH, spazioL: d.spazioL, luceMin: d.luceMin, ah: d.ah, av: d.av, ...(d.finitura ? { finitura: d.finitura } : {}) });

/** Riduzione per instabilità (EN 1993-1-1, curva c, λ1 = 93,9 come nei calcoli OBO). L0 mm, i cm. */
export function instabilita(L0: number, i: number): { lambda: number; rel: number; phi: number; chi: number } {
  const lambda = L0 / 10 / i, rel = lambda / 93.9, phi = 0.5 * (1 + 0.49 * (rel - 0.2) + rel ** 2), chi = Math.min(1, 1 / (phi + Math.sqrt(Math.max(0, phi ** 2 - rel ** 2))));
  return { lambda, rel, phi, chi };
}
