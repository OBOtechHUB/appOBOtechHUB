/**
 * Antisismico degli impianti (staffaggi di tubazioni, canali, passerelle): azione sismica sugli elementi non strutturali
 * con il metodo statico equivalente (NTC 2018 §7.2.3 / EN 1998-1 §4.3.5), forze nei controventi, distanze tra i
 * controventi e carichi da trasmettere agli ancoranti. Logica pura, unità: m, kg, kN, N/mm².
 *
 * Riferimenti (solo valori e formule, niente testo copiato): NTC 2018 §3.2.3 (suolo, topografia) e §7.2.3 [7.2.1] Fa = Sa·Wa/qa;
 * per Sa la NTC rimanda a documenti di comprovata validità: si usa EN 1998-1 §4.3.5, da cui viene anche γa (elementi non
 * strutturali); metodo di verifica descritto nel manuale antisismico Hilti (edizione italiana 2021) per le disposizioni
 * dei controventi. Il calcolo dà le azioni da confrontare con i carichi ammessi dei prodotti scelti (binari, aste,
 * ancoranti con ETA): non sostituisce la verifica del prodotto né il progettista.
 */
export const G = 9.81; // m/s²

export type Suolo = "A" | "B" | "C" | "D" | "E";
export type Topografia = "T1" | "T2" | "T3" | "T4";
export const ST: Record<Topografia, number> = { T1: 1, T2: 1.2, T3: 1.2, T4: 1.4 };

export const NOMI_SUOLO: Record<Suolo, string> = {
  A: "A – roccia o terreni molto rigidi", B: "B – sabbie o argille molto addensate", C: "C – sabbie o argille mediamente addensate",
  D: "D – terreni scarsamente addensati", E: "E – strati superficiali alluvionali su substrato rigido",
};
export const NOMI_TOPOGRAFIA: Record<Topografia, string> = {
  T1: "T1 – superficie pianeggiante, pendii fino a 15°", T2: "T2 – pendii con inclinazione > 15°", T3: "T3 – rilievi con larghezza in cresta minore che alla base, 15° ≤ i ≤ 30°", T4: "T4 – rilievi come T3 con i > 30°",
};

/** Coefficiente di amplificazione stratigrafica Ss (NTC 2018 Tab. 3.2.IV) in funzione di F0 e ag/g. */
export function coeffSuolo(suolo: Suolo, F0: number, agSuG: number): number {
  const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  switch (suolo) {
    case "A": return 1;
    case "B": return lim(1.4 - 0.4 * F0 * agSuG, 1, 1.2);
    case "C": return lim(1.7 - 0.6 * F0 * agSuG, 1, 1.5);
    case "D": return lim(2.4 - 1.5 * F0 * agSuG, 0.9, 1.8);
    case "E": return lim(2.0 - 1.1 * F0 * agSuG, 1, 1.6);
  }
}

export interface DatiSismici {
  /** accelerazione orizzontale massima al sito su suolo A, in unità di g (ag/g), allo stato limite scelto (di solito SLV) */
  agSuG: number;
  /** valore massimo del fattore di amplificazione dello spettro F0 (adimensionale, tipico 2,2–2,7) */
  F0: number;
  suolo: Suolo;
  topografia: Topografia;
  /** quota del punto di fissaggio dell'elemento rispetto alla base, Z, e altezza dell'edificio H (m) */
  quotaZ: number;
  altezzaH: number;
  /** rapporto Ta/T1 tra periodo dell'elemento e periodo dell'edificio (1 = ipotesi prudente di risonanza) */
  TaSuT1: number;
}

export const DATI_SISMICI: DatiSismici = { agSuG: 0.1, F0: 2.5, suolo: "B", topografia: "T1", quotaZ: 10, altezzaH: 10, TaSuT1: 1 };

export interface RisSa { Ss: number; St: number; S: number; fattoreAmplificazione: number; SaSuG: number; SaMin: number; }

/** Sa/g dell'elemento: α·S·[3(1+Z/H)/(1+(1−Ta/T1)²) − 0,5], non minore di α·S (EN 1998-1 §4.3.5.2, metodo ammesso da NTC 2018 §7.2.3). */
export function calcolaSa(d: DatiSismici): RisSa {
  const Ss = coeffSuolo(d.suolo, d.F0, d.agSuG), St = ST[d.topografia], S = Ss * St;
  const zh = d.altezzaH > 0 ? Math.min(1, Math.max(0, d.quotaZ / d.altezzaH)) : 0;
  const amp = (3 * (1 + zh)) / (1 + (1 - d.TaSuT1) ** 2) - 0.5;
  const SaMin = d.agSuG * S;
  return { Ss, St, S, fattoreAmplificazione: amp, SaSuG: Math.max(SaMin, d.agSuG * S * amp), SaMin };
}

export type TipoElemento = "tubazione" | "canale" | "passerella" | "altro";
export const NOMI_ELEMENTO: Record<TipoElemento, string> = { tubazione: "Tubazione (acqua, gas, antincendio)", canale: "Canale di ventilazione", passerella: "Passerella o canalina portacavi", altro: "Altro impianto sospeso" };

/** Fattore di comportamento qa consigliato: 2 per supporti degli impianti e tubazioni di fluidi comuni, 1 per materiali pericolosi. */
export const QA_STANDARD = 2;

export interface DatiElemento {
  tipo: TipoElemento;
  /** peso per metro dell'impianto in esercizio, compresi fluido, isolante e cavi (kg/m) */
  pesoMetro: number;
  /** lunghezza del tratto di impianto da controventare (m) */
  lunghezza: number;
  /** distanza tra i controventi trasversali (m) e tra quelli longitudinali (m) */
  passoTrasv: number;
  passoLong: number;
  /** interasse tra i sostegni verticali (pendini) (m) */
  passoSostegni: number;
  /** distanza dal piano di fissaggio (intradosso) al baricentro dell'impianto (m) */
  quotaBaricentro: number;
  /** altezza del punto di attacco del controvento rispetto al soffitto (m) e inclinazione del controvento sul soffitto (°) */
  altezzaAttacco: number;
  angolo: number;
  /** coefficiente d'importanza dell'elemento (1 normale; ≥ 1,5 per impianti di sicurezza e contenitori di sostanze pericolose) e fattore qa */
  gammaA: number;
  qa: number;
  /** diametro dell'asta filettata del controvento (mm) e classe (5.8 o 8.8) */
  asta: number;
  classe: "5.8" | "8.8";
}

export const DATI_ELEMENTO: DatiElemento = {
  tipo: "tubazione", pesoMetro: 10, lunghezza: 30, passoTrasv: 6, passoLong: 12, passoSostegni: 2, quotaBaricentro: 0.25,
  altezzaAttacco: 0.6, angolo: 45, gammaA: 1, qa: QA_STANDARD, asta: 10, classe: "8.8",
};

/** Diametro minimo e area resistente delle aste filettate metriche (mm, mm²). */
export const ASTE: Record<number, { d3: number; As: number }> = {
  8: { d3: 6.466, As: 36.6 }, 10: { d3: 8.160, As: 58.0 }, 12: { d3: 9.853, As: 84.3 }, 16: { d3: 13.546, As: 157 }, 20: { d3: 16.933, As: 245 },
};
const FUB: Record<"5.8" | "8.8", number> = { "5.8": 500, "8.8": 800 };

export interface RisDirezione {
  /** lunghezza dell'impianto portata da ciascun controvento (m) */
  tributaria: number;
  /** peso tributario Wa (kN) e forza sismica orizzontale Fa (kN) */
  Wa: number; Fa: number;
  /** sforzo assiale nel controvento (kN), componente verticale sull'attacco (kN), taglio all'attacco (kN) */
  N: number; Vv: number; Vo: number;
  /** lunghezza del controvento (m), snellezza, carico critico di Eulero (kN), resistenza a trazione dell'asta (kN) */
  Lc: number; lambda: number; Ncr: number; Nt: number;
  /** utilizzo a trazione, rapporto N/Ncr a compressione (consigliato ≤ 0,5 con sicurezza 2) */
  usoTrazione: number; usoCompressione: number;
  /** servono irrigidimenti (snellezza > 200) */
  daIrrigidire: boolean;
}

function direzione(tributaria: number, d: DatiElemento, SaSuG: number): RisDirezione {
  const Wa = (d.pesoMetro * G * tributaria) / 1000;
  const Fa = (SaSuG * Wa * d.gammaA) / d.qa;
  const a = (d.angolo * Math.PI) / 180;
  const N = Fa / Math.cos(a), Vv = Fa * Math.tan(a);
  const Lc = d.altezzaAttacco / Math.sin(a);
  const A = ASTE[d.asta] ?? ASTE[10]!;
  const i = A.d3 / 4, lambda = (Lc * 1000) / i;
  const I = (Math.PI * A.d3 ** 4) / 64, E = 210000;
  const Ncr = (Math.PI ** 2 * E * I) / (Lc * 1000) ** 2 / 1000;
  const Nt = (0.9 * FUB[d.classe] * A.As) / 1.25 / 1000;
  return { tributaria, Wa, Fa, N, Vv, Vo: Fa, Lc, lambda, Ncr, Nt, usoTrazione: N / Nt, usoCompressione: N / Ncr, daIrrigidire: lambda > 200 };
}

export interface RisDisposizione { posizioniTrasv: number[]; posizioniLong: number[]; nTrasv: number; nLong: number; passoTrasvReale: number; passoLongReale: number; }

/** Posizioni dei controventi lungo il tratto: primi controventi entro 2 m (trasversali) e 12 m (longitudinali) dalle estremità, passi massimi indicati. */
export function disposizione(L: number, passoTrasvMax: number, passoLongMax: number): RisDisposizione {
  const stendi = (ent: number, passo: number) => {
    const e = Math.min(ent, L / 2), n = Math.max(1, Math.ceil(Math.max(0, L - 2 * e) / passo) + 1);
    if (n === 1) return [L / 2];
    return Array.from({ length: n }, (_, k) => e + ((L - 2 * e) * k) / (n - 1));
  };
  const t = stendi(2, passoTrasvMax), l = stendi(12, passoLongMax);
  const pass = (a: number[]) => (a.length > 1 ? (a[1]! - a[0]!) : L);
  return { posizioniTrasv: t, posizioniLong: l, nTrasv: t.length, nLong: l.length, passoTrasvReale: pass(t), passoLongReale: pass(l) };
}

export interface RisAnc { /** carico permanente per pendino (kN) */ pesoPendino: number; /** trazione e taglio sull'ancorante del controvento (kN) */ trazione: number; taglio: number; }

export interface RisAntisismico {
  sa: RisSa; trasv: RisDirezione; long: RisDirezione; disp: RisDisposizione; anc: RisAnc; avvisi: string[];
}

/** `ahNota`: accelerazione di progetto già data dallo strutturista (ah/g, con importanza e qa compresi): Fa = ahNota·Wa. */
export function calcolaAntisismico(s: DatiSismici, e: DatiElemento, ahNota?: number): RisAntisismico {
  const sa = calcolaSa(s), SaSuG = ahNota != null ? (ahNota * e.qa) / e.gammaA : sa.SaSuG;
  // il passo effettivo non supera la lunghezza del tratto e, se possibile, è un multiplo dell'interasse dei sostegni
  const disp = disposizione(e.lunghezza, e.passoTrasv, e.passoLong);
  const trasv = direzione(Math.min(e.passoTrasv, e.lunghezza), e, SaSuG);
  const long = direzione(Math.min(e.passoLong, e.lunghezza), e, SaSuG);
  const pesoPendino = (e.pesoMetro * G * e.passoSostegni) / 1000;
  const peggiore = trasv.Fa >= long.Fa ? trasv : long;
  const anc: RisAnc = { pesoPendino, trazione: peggiore.Vv, taglio: peggiore.Vo };
  const avvisi: string[] = [];
  if (e.angolo < 30 || e.angolo > 60) avvisi.push("L'inclinazione dei controventi dovrebbe stare tra 30° e 60° (valore consigliato 45°).");
  if (e.passoTrasv > 12) avvisi.push("Passo dei controventi trasversali oltre 12 m: oltre il limite usato come riferimento per le tubazioni.");
  if (e.passoLong > 24) avvisi.push("Passo dei controventi longitudinali oltre 24 m: oltre il limite usato come riferimento per le tubazioni.");
  if (trasv.daIrrigidire || long.daIrrigidire) avvisi.push("Il controvento in asta filettata è troppo snello (λ > 200): serve un irrigidimento o un profilo a C.");
  if (Math.max(trasv.usoCompressione, long.usoCompressione) > 0.5) avvisi.push("Il controvento compresso supera metà del carico critico: usare un profilo più rigido o un'asta più grossa.");
  if (Math.max(trasv.usoTrazione, long.usoTrazione) > 1) avvisi.push("L'asta non regge a trazione: aumentare il diametro o la classe, oppure ridurre il passo dei controventi.");
  if (e.altezzaAttacco < e.quotaBaricentro) avvisi.push("L'attacco del controvento è più basso del baricentro dell'impianto: il controvento deve agganciare l'impianto o il suo sostegno.");
  return { sa, trasv, long, disp, anc, avvisi };
}
