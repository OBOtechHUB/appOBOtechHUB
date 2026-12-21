/**
 * Verifica dell'ancoraggio su calcestruzzo secondo EN 1992-4 (ancoranti post-installati), statica e sismica (Allegato C).
 * Gruppo rettangolare nx × ny senza eccentricità, vicino al più a due bordi (c1 nella direzione del taglio, c2 di lato).
 * Le resistenze caratteristiche dell'acciaio e dello sfilamento vengono dall'ETA dell'ancorante scelto (statiche o
 * sismiche C1/C2): si inseriscono, non sono inventate. Unità: mm, N/mm², kN. Logica pura.
 * Non compresi: fessurazione per spacco (splitting), piastra di base, leva sul taglio, armatura supplementare.
 */
export interface DatiAncoraggio {
  /** numero di ancoranti nelle due direzioni (1×1, 1×2, 2×2…) e interassi (mm) */
  nx: number; ny: number; sx: number; sy: number;
  /** profondità efficace hef, diametro nominale dnom e lunghezza efficace a taglio lf (mm) */
  hef: number; dnom: number;
  /** calcestruzzo: fck cilindrica (N/mm²), fessurato sì/no, spessore dell'elemento h (mm) */
  fck: number; fessurato: boolean; h: number;
  /** distanze dal bordo (mm): c1 nella direzione del taglio, c2 laterale; 0 = bordo lontano */
  c1: number; c2: number;
  /** dall'ETA, per un ancorante (kN): acciaio a trazione, sfilamento (0 = non determinante), acciaio a taglio */
  NRks: number; NRkp: number; VRks: number;
  /** dall'ETA: coefficienti parziali e fattore k8 del pry-out */
  gammaMsN: number; gammaMsV: number; gammaInst: number; k8: number;
  /** verifica sismica (Allegato C): le resistenze sopra sono allora quelle sismiche dell'ETA (C1 o C2) */
  sismica: boolean;
  /** gioco tra ancorante e piastra riempito (αgap = 1) oppure no (αgap = 0,5 sul taglio) */
  giocoRiempito: boolean;
}

export const DATI_ANCORAGGIO: DatiAncoraggio = {
  nx: 1, ny: 1, sx: 100, sy: 100, hef: 60, dnom: 10, fck: 25, fessurato: true, h: 200, c1: 0, c2: 0,
  NRks: 0, NRkp: 0, VRks: 0, gammaMsN: 1.5, gammaMsV: 1.25, gammaInst: 1.0, k8: 2, sismica: true, giocoRiempito: false,
};

export interface Verifica { nome: string; /** resistenza di progetto (kN) */ Rd: number; /** azione (kN) */ Ed: number; uso: number; nota?: string; }
export interface RisAncoraggio {
  n: number; trazione: Verifica[]; taglio: Verifica[];
  /** utilizzi massimi e interazione trazione-taglio */
  betaN: number; betaV: number; interazione: number; formulaInterazione: string;
  esito: "verificato" | "non verificato" | "dati mancanti"; avvisi: string[];
  /** valori intermedi utili alla relazione */
  N0Rkc: number; rapportoAreaN: number; psiSN: number; NRkc: number; V0Rkc: number; rapportoAreaV: number; VRkc: number;
}

/** Fattori sismici αeq (EN 1992-4 Tab. C.3): [ancorante singolo, gruppo]. */
const AEQ = { acciaioN: [1, 1], sfilamento: [1, 0.85], cono: [0.85, 0.75], acciaioV: [1, 0.85], bordo: [1, 0.85], pryout: [0.85, 0.75] } as const;

export function verificaAncoraggio(d: DatiAncoraggio, NEd: number, VEd: number): RisAncoraggio {
  const n = Math.max(1, Math.round(d.nx)) * Math.max(1, Math.round(d.ny)), gruppo = n > 1 ? 1 : 0;
  const nx = Math.max(1, Math.round(d.nx)), ny = Math.max(1, Math.round(d.ny));
  const avvisi: string[] = [];
  const aeq = (k: keyof typeof AEQ) => (d.sismica ? AEQ[k][gruppo]! : 1);
  const agapV = d.sismica && !d.giocoRiempito ? 0.5 : 1;
  const gMc = 1.5 * d.gammaInst;

  // ── trazione: cono di calcestruzzo
  const k1 = d.fessurato ? 7.7 : 11.0;
  const N0Rkc = (k1 * Math.sqrt(d.fck) * d.hef ** 1.5) / 1000;
  const scr = 3 * d.hef, ccr = 1.5 * d.hef;
  const lato = (c: number) => (c > 0 ? Math.min(c, ccr) : ccr);
  const AcN = (lato(d.c1) + (nx - 1) * Math.min(d.sx, scr) + ccr) * (lato(d.c2) + (ny - 1) * Math.min(d.sy, scr) + ccr);
  const rapportoAreaN = AcN / (scr * scr);
  const cMin = Math.min(d.c1 > 0 ? d.c1 : Infinity, d.c2 > 0 ? d.c2 : Infinity);
  const psiSN = Math.min(1, 0.7 + (0.3 * cMin) / ccr);
  const NRkc = N0Rkc * rapportoAreaN * psiSN;
  const ver = (nome: string, Rd: number, Ed: number, nota?: string): Verifica => ({ nome, Rd, Ed, uso: Rd > 0 ? Ed / Rd : Infinity, ...(nota ? { nota } : {}) });
  const trazione: Verifica[] = [];
  if (d.NRks > 0) trazione.push(ver("Acciaio (per ancorante)", (aeq("acciaioN") * d.NRks) / d.gammaMsN, NEd / n));
  if (d.NRkp > 0) trazione.push(ver("Sfilamento (per ancorante)", (aeq("sfilamento") * d.NRkp) / gMc, NEd / n));
  trazione.push(ver(n > 1 ? "Cono di calcestruzzo (gruppo)" : "Cono di calcestruzzo", (aeq("cono") * NRkc) / gMc, NEd));

  // ── taglio
  const taglio: Verifica[] = [];
  if (d.VRks > 0) taglio.push(ver("Acciaio (per ancorante)", (agapV * aeq("acciaioV") * d.VRks) / d.gammaMsV, VEd / n));
  taglio.push(ver("Rottura dal lato opposto al carico (pry-out)", (agapV * aeq("pryout") * d.k8 * NRkc) / gMc, VEd));
  let V0Rkc = 0, rapportoAreaV = 0, VRkc = 0;
  const lf = Math.min(d.hef, 12 * d.dnom);
  if (d.c1 > 0 && d.c1 < Math.max(10 * d.hef, 60 * d.dnom)) {
    const k9 = d.fessurato ? 1.7 : 2.4, c1 = d.c1;
    const a = 0.1 * Math.sqrt(lf / c1), b = 0.1 * (d.dnom / c1) ** 0.2;
    V0Rkc = (k9 * d.dnom ** a * lf ** b * Math.sqrt(d.fck) * c1 ** 1.5) / 1000;
    const larg = (d.c2 > 0 ? Math.min(d.c2, 1.5 * c1) : 1.5 * c1) + (ny - 1) * Math.min(d.sy, 3 * c1) + 1.5 * c1;
    rapportoAreaV = (larg * Math.min(d.h, 1.5 * c1)) / (4.5 * c1 * c1);
    const psiSV = d.c2 > 0 ? Math.min(1, 0.7 + (0.3 * d.c2) / (1.5 * c1)) : 1;
    const psiHV = Math.max(1, Math.sqrt((1.5 * c1) / d.h));
    VRkc = V0Rkc * rapportoAreaV * psiSV * psiHV;
    taglio.push(ver("Bordo del calcestruzzo", (agapV * aeq("bordo") * VRkc) / gMc, VEd, "taglio verso il bordo c1"));
  }

  const betaN = Math.max(...trazione.map((v) => v.uso)), betaV = Math.max(...taglio.map((v) => v.uso));
  // sismica: interazione lineare (Allegato C); statica: esponente 1,5 (lato sicuro anche per l'acciaio)
  const interazione = d.sismica ? betaN + betaV : betaN ** 1.5 + betaV ** 1.5;
  const formulaInterazione = d.sismica ? "βN + βV ≤ 1" : "βN^1,5 + βV^1,5 ≤ 1";
  if (!(d.NRks > 0) || !(d.VRks > 0)) avvisi.push("Mancano le resistenze dell'acciaio dall'ETA dell'ancorante (NRk,s e VRk,s): la verifica non è completa.");
  if (!(d.NRkp > 0)) avvisi.push("Sfilamento non verificato: inserire NRk,p dall'ETA se è indicato (per molti ancoranti in calcestruzzo fessurato è determinante).");
  if (d.sismica) avvisi.push("Verifica sismica: le resistenze inserite devono essere quelle sismiche dell'ETA (categoria C1 o C2 secondo la zona e la classe d'uso).");
  if (d.sismica && !d.fessurato) avvisi.push("In zona sismica il calcestruzzo si considera fessurato.");
  if (d.h < 2 * d.hef) avvisi.push("Spessore dell'elemento minore di 2·hef: controllare lo spessore minimo indicato nell'ETA.");
  if ((nx > 1 && d.sx < 3 * d.dnom) || (ny > 1 && d.sy < 3 * d.dnom)) avvisi.push("Interasse molto piccolo: controllare l'interasse minimo dell'ETA.");
  avvisi.push("Non compresi: rottura per spacco (splitting), piastra di base, taglio con braccio di leva.");
  const completa = d.NRks > 0 && d.VRks > 0;
  const ok = betaN <= 1 && betaV <= 1 && interazione <= 1;
  return { n, trazione, taglio, betaN, betaV, interazione, formulaInterazione, esito: !ok ? "non verificato" : completa ? "verificato" : "dati mancanti", avvisi, N0Rkc, rapportoAreaN, psiSN, NRkc, V0Rkc, rapportoAreaV, VRkc };
}
