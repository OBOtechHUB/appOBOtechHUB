/**
 * Proposta automatica della captazione e delle calate – CEI EN IEC 62305-3:2026-10
 *
 * Per ogni corpo di fabbrica:
 *  - tetto piano:  conduttore perimetrale + maglia orientata secondo il lato lungo, con passo
 *                  uguale ≤ lato massimo (anche su impronte non rettangolari o ruotate);
 *  - tetto a falde: conduttore di gronda, di colmo e trasversali gronda–colmo–gronda;
 *  - calate:       prima sugli spigoli, poi intermedie, a distanza ≤ distanza massima del livello;
 *                  niente calate sui lati in comune con un altro corpo.
 * Poi verifica il risultato (sfera rotolante + maglia) e, dove resta qualcosa di esposto
 * (sporgenze, corpi più alti, camini), aggiunge aste con il suggeritore.
 * Infine posiziona supporti e morsetti (incroci, giunzioni, attacchi delle calate).
 *
 * I codici articolo e il passo dei supporti arrivano dal catalogo (default: particolare tipico
 * OBO-TBS-250-T1.05, captazione a maglia con conduttore tondo su tetto piano).
 */

import { SUPPORTO_ASTA } from "./posaAste";
import {
  calcolaSferaRotolante, suggerisciAste, suggerisciAsteCatalogo, puntoInPoligono,
  type Corpo, type Punto2, type Punto3, type Asta, type InputSfera, type RisultatoSfera, type Superficie,
} from "./sferaRotolante";
import { verificaMaglia, verificaCombinata, rettangoloMinimo, type RisultatoCombinato } from "./verificaMaglia";
import { ruoloCorpo } from "../edificio/tipi";
import { trattiEsterni } from "../calate/perimetroEdificio";
import { allarga, tagliaLinee, unisci } from "../geometria/poligoni";
import type { ConduttoreCAD, ComponenteCAD, AstaCAD } from "../cad/esportaCAD";
import { allinea, type ParticolareLib } from "../particolari/allinea";
import dati from "@/dati/tabella/prodotti-lps.json"; // tabella condivisa «Progettazione LPS – Dati dei prodotti»

export interface CatalogoCaptazione {
  conduttore: { codice: string; descrizione: string; materiale: string; diametroMm: number };
  supporto: { codice: string; descrizione: string; passoMax: number } | null; // passo massimo (m); null = conduttore annegato
  connettore: { codice: string; descrizione: string };
  compensatore?: { codice: string; descrizione: string; ogni: number | null } | undefined; // ogni quanti m (null = non posato)
  asta?: { codice: string; descrizione: string } | undefined;
  riferimento: string;
  /** materiale scelto dall'utente diverso da quello del particolare: conduttore, connettore e compensatore non si riallineano alla libreria */
  materialeScelto?: boolean | undefined;
}

/** Valori del particolare OBO-TBS-250-T1.05 (tetto piano, conduttore tondo). */
export const CATALOGO_T1_05: CatalogoCaptazione = dati.captazione.T1_05 as unknown as CatalogoCaptazione;

/** OBO-TBS-250-T1.06: maglia con conduttore piatto in acciaio zincato. */
export const CATALOGO_T1_06: CatalogoCaptazione = dati.captazione.T1_06 as unknown as CatalogoCaptazione;

/** Come T1.05 ma con conduttore tondo in acciaio zincato Ø 8 (RD 8-FT) e connettori FT. */
export const CATALOGO_T1_05_FT: CatalogoCaptazione = dati.captazione.T1_05_FT as unknown as CatalogoCaptazione;

/** OBO-TBS-250-T1.07: tetto con ghiaia (passo dei supporti non indicato nel PDF: 1,0 m da verificare). */
export const CATALOGO_T1_07: CatalogoCaptazione = dati.captazione.T1_07 as unknown as CatalogoCaptazione;

/** OBO-TBS-250-T1.22: copertura carrabile, conduttore inox annegato nell'impermeabilizzazione. */
export const CATALOGO_T1_22: CatalogoCaptazione = dati.captazione.T1_22 as unknown as CatalogoCaptazione;

export type CoperturaPiana = "guaina" | "ghiaia" | "carrabile";

/** Supporto con passo e accessori per supporto (tasselli, viti…), dal particolare OBO indicato. */
export interface SupportoCat {
  codice: string;
  descrizione: string;
  passoMax: number | null;            // null = conduttore senza supporti a passo (in traccia, sulle staffe…)
  accessori?: { codice: string; descrizione: string; quantita: number }[] | undefined;
  riferimento: string;
}

/** Tetti a falde (serie T3): supporto sulla falda e sul colmo per tipo di manto. */
export const SUPPORTI_FALDA = dati.supportiFalda as unknown as Record<string, { falda: SupportoCat; colmo: SupportoCat }>;

/** Calate (serie T4): supporti, accessori e conduttore per tipo di parete. */
export const SUPPORTI_CALATA = dati.supportiCalata as unknown as Record<string, SupportoCat & { conduttore?: { codice: string; descrizione: string } | undefined }>;

export interface VoceDistinta { codice: string; descrizione: string; quantita: number; unita: "m" | "pz"; riferimento?: string | undefined }

/** Catalogo della copertura con i codici presi dal particolare nella libreria attiva (se il particolare cambia, cambiano). */
export function allineaCatalogo(cat: CatalogoCaptazione, lib: readonly ParticolareLib[] | null | undefined): CatalogoCaptazione {
  if (!lib?.length) return cat;
  const r = cat.riferimento, al = <V extends { codice: string; descrizione: string }>(v: V, ruolo: Parameters<typeof allinea>[4]): V => { const x = allinea(v, r, lib, 0, ruolo); return { ...v, codice: x.codice, descrizione: x.descrizione }; };
  return {
    ...cat,
    conduttore: cat.materialeScelto ? cat.conduttore : al(cat.conduttore, "conduttore"),
    supporto: cat.supporto ? al(cat.supporto, "supporto") : null,
    connettore: cat.materialeScelto ? cat.connettore : al(cat.connettore, "connettore"),
    compensatore: cat.materialeScelto || !cat.compensatore ? cat.compensatore : al(cat.compensatore, "compensatore"),
    asta: cat.asta ? al(cat.asta, "asta") : cat.asta,
  };
}

/** Supporto (falda, colmo o calata) con accessori e conduttore presi dal suo particolare nella libreria attiva. */
export function allineaSupporto<S extends SupportoCat & { conduttore?: { codice: string; descrizione: string } | undefined }>(s: S, lib: readonly ParticolareLib[] | null | undefined): S {
  if (!lib?.length) return s;
  const sup = s.codice ? allinea(s, s.riferimento, lib, 0, "supporto") : null;
  const acc = s.accessori?.map((a, i) => { const x = allinea(a, s.riferimento, lib, i, "accessorio"); return { ...a, codice: x.codice, descrizione: x.descrizione }; });
  const cond = s.conduttore ? allinea(s.conduttore, s.riferimento, lib, 0, "conduttore") : null;
  return { ...s, ...(sup ? { codice: sup.codice, descrizione: sup.descrizione } : {}), ...(acc ? { accessori: acc } : {}), ...(cond ? { conduttore: { codice: cond.codice, descrizione: cond.descrizione } } : {}) };
}

/** Particolare OBO da usare per il tipo di copertura e il materiale del conduttore. */
export type MaterialeConduttore = "alluminio" | "acciaio-tondo" | "acciaio";
export function catalogoPerCopertura(copertura: CoperturaPiana | string | undefined, materiale: MaterialeConduttore = "alluminio"): CatalogoCaptazione {
  if (copertura === "ghiaia") return materiale === "alluminio" ? CATALOGO_T1_07 : { ...CATALOGO_T1_07, conduttore: CATALOGO_T1_05_FT.conduttore, connettore: CATALOGO_T1_05_FT.connettore, compensatore: CATALOGO_T1_05_FT.compensatore, materialeScelto: true };
  if (copertura === "carrabile") return CATALOGO_T1_22;
  return materiale === "acciaio" ? CATALOGO_T1_06 : materiale === "acciaio-tondo" ? CATALOGO_T1_05_FT : CATALOGO_T1_05;
}

export interface ParametriProposta {
  raggio: number;               // sfera rotolante dell'LPL (m)
  latoMaglia: number;           // lato massimo della maglia (m)
  distanzaCalate: number;       // distanza massima tra le calate (m)
  pendenzaMassimaMaglia?: number | null | undefined;
  strategia?: "maglia" | "aste" | "mista" | "bordi" | undefined; // default "mista": maglia + aste dove serve; "bordi": tondo solo sui bordi delle coperture + aste
  altezzaAsta?: number | undefined;         // default 1,5 m
  altezzaConduttore?: number | undefined;   // quota del conduttore sopra la copertura (default 0)
  catalogo?: CatalogoCaptazione | undefined;
  manto?: string | undefined;               // tetti a falde: chiave di SUPPORTI_FALDA (default "tegole")
  parete?: string | undefined;              // calate: chiave di SUPPORTI_CALATA (default "muratura")
  /** libreria dei particolari attiva: i codici di conduttori, supporti, connettori e accessori vengono da qui */
  particolari?: readonly ParticolareLib[] | undefined;
  /** contorno reale dell'edificio (modelli 3D con più coperture): le calate vanno solo lungo questo perimetro */
  perimetroCalate?: Punto2[] | undefined;
  /** direzione della maglia sui tetti piani, in gradi rispetto all'asse X (campate o travi); assente = lato lungo di ogni tetto */
  orientamentoMaglia?: number | null | undefined;
  /**
   * Modelli 3D importati (IFC, glTF…): la maglia si disegna sulle coperture piane riconosciute, ma la verifica e le aste
   * si fanno sul modello vero (corpi disegnati + superfici 3D), lo stesso di «Calcola sfera». Così l'esito della proposta
   * è quello che si ritrova dopo averla accettata (Marco 10/12/2026: proposta «adeguata» ma tabella «Non adeguata»).
   */
  verificaSu?: { corpi: Corpo[]; superfici: Superficie[] } | undefined;
  /** aste a catalogo ammesse: le aste proposte hanno altezza e codice di un prodotto reale e vanno solo dove né sfera né maglia proteggono */
  asteCatalogo?: { posa: string; altezza: number; diametro: number; codice: string; descrizione: string }[] | undefined;
  /** aste a parete: tratto (m) usato per il fissaggio alla struttura, che non protegge (default 0,5 m) */
  fissaggioAste?: number | undefined;
  /** zone esposte più piccole di così (m²) e più basse della sommità non ricevono aste (cornicioni, piccole sporgenze) */
  areaMinimaZona?: number | undefined;
}

/** Particolare costruttivo delle aste secondo la posa. */
export const PARTICOLARE_ASTA: Record<string, string> = { parete: "HUB-T2.51", treppiede: "HUB-T2.52" };

export interface PropostaCaptazione {
  conduttori: ConduttoreCAD[];
  aste: AstaCAD[];
  supporti: ComponenteCAD[];
  morsetti: ComponenteCAD[];
  compensatori: ComponenteCAD[];
  sfera: RisultatoSfera;
  combinata: RisultatoCombinato;
  distinta: VoceDistinta[];
  riepilogo: { metriCaptazione: number; metriCalate: number; numeroCalate: number; aste: number; supporti: number; morsetti: number; compensatori: number; particolare: string };
  avvisi: string[];
}

/* ------------------------------------------------------------------ */
/* Geometria in pianta                                                 */
/* ------------------------------------------------------------------ */

/** Tratti interni al poligono della retta v = c nel sistema ruotato (u lungo l'asse principale). */
function trattiInterni(poli: Punto2[], th: number, c: number): [Punto2, Punto2][] {
  const co = Math.cos(th), si = Math.sin(th);
  const uv = poli.map(([x, y]) => [x * co + y * si, -x * si + y * co] as Punto2);
  const us: number[] = [];
  for (let i = 0; i < uv.length; i++) {
    const [u1, v1] = uv[i]!;
    const [u2, v2] = uv[(i + 1) % uv.length]!;
    if ((v1 > c) !== (v2 > c)) us.push(u1 + ((c - v1) * (u2 - u1)) / (v2 - v1));
  }
  us.sort((a, b) => a - b);
  const out: [Punto2, Punto2][] = [];
  for (let k = 0; k + 1 < us.length; k += 2) {
    if (us[k + 1]! - us[k]! < 1e-6) continue;
    const xy = (u: number): Punto2 => [u * co - c * si, u * si + c * co];
    out.push([xy(us[k]!), xy(us[k + 1]!)]);
  }
  return out;
}

function lunghezza(p: Punto3[]): number {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1], p[i]![2] - p[i - 1]![2]);
  return l;
}

function bbox(poli: Punto2[]) {
  const xs = poli.map((p) => p[0]), ys = poli.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/* ------------------------------------------------------------------ */
/* Captazione per corpo                                                */
/* ------------------------------------------------------------------ */

type Ruolo = "piano" | "falda" | "colmo";
interface Linea { punti: Punto3[]; ruolo: Ruolo }

/** `orientamento`: direzione della maglia in gradi rispetto all'asse X (campate o travi della struttura); assente = lato lungo del tetto. */
export function magliaTettoPiano(c: Corpo, lato: number, dz: number, orientamento?: number | null): Punto3[][] {
  const z = (c.quotaBase ?? 0) + c.altezzaGronda + dz;
  const out: Punto3[][] = [];
  // perimetro chiuso
  out.push([...c.impronta, c.impronta[0]!].map(([x, y]) => [x, y, z] as Punto3));
  // orientamento: rettangolo minimo dell'impronta
  const th = ((typeof orientamento === "number" && Number.isFinite(orientamento) ? orientamento : rettangoloMinimo(c.impronta).angolo) * Math.PI) / 180;
  for (const ang of [th, th + Math.PI / 2]) {
    const co = Math.cos(ang), si = Math.sin(ang);
    const vs = c.impronta.map(([x, y]) => -x * si + y * co);
    const v0 = Math.min(...vs), v1 = Math.max(...vs);
    const n = Math.ceil((v1 - v0) / lato - 1e-9);
    for (let k = 1; k < n; k++) {
      const cc = v0 + ((v1 - v0) * k) / n;
      for (const [a, b] of trattiInterni(c.impronta, ang, cc)) out.push([[a[0], a[1], z], [b[0], b[1], z]]);
    }
  }
  return out;
}

export function captazioneFalde(c: Corpo, lato: number, dz: number): Punto3[][] {
  const base = c.quotaBase ?? 0;
  const g = base + c.altezzaGronda + dz;
  const k = base + (c.altezzaColmo ?? c.altezzaGronda) + dz;
  const b = bbox(c.impronta);
  const lungoX = b.maxX - b.minX >= b.maxY - b.minY;
  const out: Punto3[][] = [];
  out.push([...c.impronta, c.impronta[0]!].map(([x, y]) => [x, y, g] as Punto3)); // gronda
  if (lungoX) {
    const ym = (b.minY + b.maxY) / 2;
    out.push([[b.minX, ym, k], [b.maxX, ym, k]]); // colmo
    const n = Math.max(1, Math.ceil((b.maxX - b.minX) / lato - 1e-9));
    for (let i = 0; i <= n; i++) {
      const x = b.minX + ((b.maxX - b.minX) * i) / n;
      out.push([[x, b.minY, g], [x, ym, k], [x, b.maxY, g]]);
    }
  } else {
    const xm = (b.minX + b.maxX) / 2;
    out.push([[xm, b.minY, k], [xm, b.maxY, k]]);
    const n = Math.max(1, Math.ceil((b.maxY - b.minY) / lato - 1e-9));
    for (let i = 0; i <= n; i++) {
      const y = b.minY + ((b.maxY - b.minY) * i) / n;
      out.push([[b.minX, y, g], [xm, y, k], [b.maxX, y, g]]);
    }
  }
  return out;
}

/** Calate: spigoli + intermedie, distanza ≤ dMax lungo il perimetro, esclusi i lati in comune. */
/** Lato di facciata vetrata: lì non si scende con una calata (regola dell'ufficio tecnico, questionario del 12/2026). */
const vetrata = (c: Corpo, lato: number) => /vetr|glass|curtain/i.test((c as Corpo & { pareti?: Record<string, { tipo?: string }> }).pareti?.[String(lato)]?.tipo ?? "");

export function proponiCalate(corpi: Corpo[], dMax: number, avvisi?: string[]): { punto: Punto2; zTesta: number }[] {
  const parziali = new Set<string>();
  const out: { punto: Punto2; zTesta: number }[] = [];
  const presente = (p: Punto2) => out.some((q) => Math.hypot(q.punto[0] - p[0], q.punto[1] - p[1]) < 0.5);
  corpi.forEach((c, ci) => {
    const z = (c.quotaBase ?? 0) + c.altezzaGronda;
    const n = c.impronta.length;
    for (let i = 0; i < n; i++) {
      const a = c.impronta[i]!, b = c.impronta[(i + 1) % n]!;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-6) continue;
      // lato in comune con un altro corpo: il punto appena fuori dal lato cade in un altro corpo
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
      const fuori1: Punto2 = [mx + nx * 0.1, my + ny * 0.1], fuori2: Punto2 = [mx - nx * 0.1, my - ny * 0.1];
      const esterno = puntoInPoligono(fuori1[0], fuori1[1], c.impronta) ? fuori2 : fuori1;
      if (corpi.some((o, oi) => oi !== ci && puntoInPoligono(esterno[0], esterno[1], o.impronta))) { parziali.add(`${ci}|${i}`); continue; }
      const m = Math.ceil(L / dMax - 1e-9);
      // facciata vetrata: niente calate lungo il lato; resta quella di spigolo, se l'altro lato dello spigolo non è vetrato
      const vetro = vetrata(c, i), vetroPrima = vetrata(c, (i - 1 + n) % n);
      if (vetro && m > 1) avvisi?.push(`${c.nome}: lato vetrato di ${L.toFixed(1)} m senza calate intermedie (non si scende davanti alle vetrate): tra le calate ai due spigoli la distanza supera i ${dMax} m del livello. Valutare una calata su un montante o all'interno.`);
      for (let k = 0; k < m; k++) {
        if (vetro && (k > 0 || vetroPrima)) continue;
        const p: Punto2 = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m];
        if (!presente(p)) out.push({ punto: p, zTesta: z });
      }
    }
  });
  // lato coperto solo in parte da un altro corpo: le calate vanno sul tratto rimasto verso l'esterno
  if (parziali.size) for (const t of trattiEsterni(corpi)) {
    const c = corpi[t.corpo]!, L = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]); if (!parziali.has(`${t.corpo}|${t.lato}`) || L < 0.5 || vetrata(c, t.lato)) continue;
    const m = Math.ceil(L / dMax - 1e-9);
    for (let k = 0; k <= m; k++) { const p: Punto2 = [t.a[0] + ((t.b[0] - t.a[0]) * k) / m, t.a[1] + ((t.b[1] - t.a[1]) * k) / m]; if (!presente(p)) out.push({ punto: p, zTesta: (c.quotaBase ?? 0) + c.altezzaGronda }); }
  }
  return out;
}

/** Calate lungo il contorno reale dell'edificio, a distanza ≤ dMax, con la testa alla quota della copertura più alta lì vicino. */
function calateSuPerimetro(corpi: Corpo[], per: Punto2[], dMax: number): { punto: Punto2; zTesta: number }[] {
  const out: { punto: Punto2; zTesta: number }[] = [];
  const cx = per.reduce((t, p) => t + p[0], 0) / per.length, cy = per.reduce((t, p) => t + p[1], 0) / per.length;
  const quota = (p: Punto2) => {
    let z = -Infinity;
    for (const d of [0.8, 2, 4]) { const L = Math.hypot(cx - p[0], cy - p[1]) || 1, q: Punto2 = [p[0] + ((cx - p[0]) / L) * d, p[1] + ((cy - p[1]) / L) * d];
      for (const c of corpi) if (puntoInPoligono(q[0], q[1], c.impronta)) z = Math.max(z, (c.quotaBase ?? 0) + c.altezzaGronda);
      if (z > -Infinity) return z; }
    return Math.max(...corpi.map((c) => (c.quotaBase ?? 0) + c.altezzaGronda));
  };
  const lunghezze = per.map((a, i) => { const b = per[(i + 1) % per.length]!; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const tot = lunghezze.reduce((t, l) => t + l, 0), m = Math.max(2, Math.ceil(tot / dMax - 1e-9)), passo = tot / m;
  // spigoli principali (cambio di direzione > 30°) sempre con una calata, poi intermedie
  for (let i = 0; i < per.length; i++) {
    const a = per[(i + per.length - 1) % per.length]!, v = per[i]!, b = per[(i + 1) % per.length]!;
    const u1 = Math.atan2(v[1] - a[1], v[0] - a[0]), u2 = Math.atan2(b[1] - v[1], b[0] - v[0]); let da = Math.abs(u2 - u1); if (da > Math.PI) da = 2 * Math.PI - da;
    if (da > Math.PI / 6 && !out.some((q) => Math.hypot(q.punto[0] - v[0], q.punto[1] - v[1]) < dMax / 2)) out.push({ punto: [v[0], v[1]], zTesta: quota(v) });
  }
  for (let k = 0; k < m; k++) {
    let s2 = k * passo, i = 0; while (i < per.length - 1 && s2 > lunghezze[i]!) { s2 -= lunghezze[i]!; i++; }
    const a = per[i]!, b = per[(i + 1) % per.length]!, t = lunghezze[i]! ? s2 / lunghezze[i]! : 0, p: Punto2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (!out.some((q) => Math.hypot(q.punto[0] - p[0], q.punto[1] - p[1]) < dMax * 0.6)) out.push({ punto: p, zTesta: quota(p) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Componenti: morsetti agli incroci, supporti lungo i conduttori       */
/* ------------------------------------------------------------------ */

function incrociPianta(segs: [Punto3, Punto3][]): Punto3[] {
  const out: Punto3[] = [];
  const agg = (p: Punto3) => { if (!out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05 && Math.abs(q[2] - p[2]) < 0.3)) out.push(p); };
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const [a, b] = segs[i]!, [c, d] = segs[j]!;
    const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue; // paralleli
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
    const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
    if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) continue;
    // estremo contro estremo dello stesso conduttore (vertice di una polilinea): non è un incrocio
    const estremoT = t < 1e-6 || t > 1 - 1e-6, estremoU = u < 1e-6 || u > 1 - 1e-6;
    if (estremoT && estremoU && Math.hypot(rx, ry) > 0 && ((t < 1e-6 && u > 1 - 1e-6) || (t > 1 - 1e-6 && u < 1e-6))) continue;
    const z1 = a[2] + (b[2] - a[2]) * t, z2 = c[2] + (d[2] - c[2]) * u;
    if (Math.abs(z1 - z2) > 0.3) continue;
    agg([a[0] + rx * t, a[1] + ry * t, z1]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Impianti sul tetto (UTA, macchine) e lucernari                       */
/* ------------------------------------------------------------------ */

/** Distanza minima del conduttore della maglia dagli impianti sul tetto (m). */
export const DISTANZA_DA_IMPIANTI = 0.5;

/** Spezza una polilinea tenendo solo i tratti dove `tieni(x, y)` è vero (passo di prova `passo` m). */
export function spezzaPolilinea(punti: Punto3[], tieni: (x: number, y: number) => boolean, passo = 0.2): Punto3[][] {
  const out: Punto3[][] = [];
  let run: Punto3[] = [];
  const allineati = (p: Punto3, q: Punto3, r: Punto3) => Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) < 1e-6 && Math.abs(q[2] - p[2] - (r[2] - p[2]) * (Math.hypot(q[0] - p[0], q[1] - p[1]) / (Math.hypot(r[0] - p[0], r[1] - p[1]) || 1))) < 1e-6;
  const chiudi = () => {
    if (run.length >= 2) {
      const s: Punto3[] = [run[0]!];
      for (let i = 1; i < run.length - 1; i++) if (!allineati(s[s.length - 1]!, run[i]!, run[i + 1]!)) s.push(run[i]!);
      s.push(run[run.length - 1]!);
      if (Math.hypot(s[s.length - 1]![0] - s[0]![0], s[s.length - 1]![1] - s[0]![1]) > 0.05 || s.length > 2) out.push(s);
    }
    run = [];
  };
  for (let i = 1; i < punti.length; i++) {
    const a = punti[i - 1]!, b = punti[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n, p: Punto3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      if (tieni(p[0], p[1])) run.push(p); else chiudi();
    }
  }
  chiudi();
  return out;
}

/** Rettangolo attorno all'impianto, allargato di `margine` m: angoli in ordine, chiuso. */
export function rettangoloAttorno(c: Corpo, margine: number): Punto2[] {
  const r = rettangoloMinimo(c.impronta);
  const th = (r.angolo * Math.PI) / 180, co = Math.cos(th), si = Math.sin(th);
  const ha = r.a / 2 + margine, hb = r.b / 2 + margine;
  return ([[-ha, -hb], [ha, -hb], [ha, hb], [-ha, hb]] as Punto2[]).map(([u, v]) => [r.centro[0] + u * co - v * si, r.centro[1] + u * si + v * co] as Punto2);
}

/**
 * Maglia del tetto con gli impianti: i conduttori non passano sopra né a meno di DISTANZA_DA_IMPIANTI dagli impianti
 * (vengono interrotti) e attorno a ogni impianto si aggiunge un anello sul tetto che richiude le maglie.
 * Gli impianti restano nella verifica con la sfera: se sporgono, la proposta aggiunge le aste.
 */
/** Conduttore sopra un parapetto (corpo sottile): la linea di mezzo del lato lungo, alla sua sommità. */
export function sommitaParapetto(c: Corpo, dz: number): Punto3[] {
  const r = rettangoloMinimo(c.impronta), th = (r.angolo * Math.PI) / 180, co = Math.cos(th), si = Math.sin(th);
  const lungo = r.a >= r.b, h = (lungo ? r.a : r.b) / 2, z = (c.quotaBase ?? 0) + c.altezzaGronda + dz;
  const ux = lungo ? co : -si, uy = lungo ? si : co;
  return [[r.centro[0] - ux * h, r.centro[1] - uy * h, z], [r.centro[0] + ux * h, r.centro[1] + uy * h, z]];
}

/**
 * La maglia di una copertura non passa dentro un corpo più alto che ci sta sopra (es. il volume alto trovato dalle sezioni,
 * Marco 05/12/2026): i tratti dentro la sua impronta si tolgono, quelli fuori restano e si chiudono sul suo bordo.
 */
export function togliDentroCorpiAlti(linee: Linea[], edifici: Corpo[]): Linea[] {
  const out: Linea[] = [];
  for (const l of linee) {
    if (l.ruolo !== "piano") { out.push(l); continue; }
    const z = l.punti[0]![2];
    const alti = edifici.filter((e) => (e.quotaBase ?? 0) + e.altezzaGronda > z + 0.5 && (e.quotaBase ?? 0) < z).map((e) => e.impronta);
    if (!alti.length) { out.push(l); continue; }
    tagliaLinee([l.punti], alti, false).forEach((punti) => out.push({ punti, ruolo: l.ruolo }));
  }
  return out;
}

/**
 * Toglie il tondo dalle coperture più basse dove la sfera rotolante non arriva perché le riparano le parti più alte
 * dell'edificio che hanno già la loro captazione (Marco 10/12/2026: «considera anche nelle zone interne il tondo anche
 * se sono protette»). Si procede dall'alto verso il basso: la copertura più alta tiene tutta la maglia; per ogni livello
 * sotto si fa rotolare la sfera con la captazione già tenuta e si tolgono i tratti che cadono su zone protette.
 * Restano sempre i tratti sul bordo esterno dell'edificio (lì si attaccano le calate). Vale per i tetti piani.
 * Soluzione aste + tondo (Marco 10/12/2026): una copertura bassa che resta esposta solo per una piccola parte
 * (meno di SOGLIA_ASTE) perde tutta la maglia interna, e quel poco lo coprono le aste del passo successivo.
 */
/** Sotto questa quota di copertura esposta (dopo la captazione delle parti più alte) la proposta mista usa le aste al posto della maglia. */
export const SOGLIA_ASTE = 0.35;
export function togliDoveGiaProtetto(linee: Linea[], edifici: Corpo[], raggio: number, dz: number): { linee: Linea[]; tolti: number } {
  const quota = (l: Linea) => Math.round((l.punti[0]![2] - dz) * 10) / 10;
  const livelli = [...new Set(linee.filter((l) => l.ruolo === "piano").map(quota))].sort((a, b) => b - a);
  if (livelli.length < 2 || edifici.length < 2) return { linee, tolti: 0 };
  // al massimo 5 passate di sfera: i livelli più alti uno per volta, tutti i restanti insieme (a favore di sicurezza)
  const gruppi: number[][] = livelli.length <= 6 ? livelli.map((z) => [z]) : [...livelli.slice(0, 5).map((z) => [z]), livelli.slice(5)];
  const riq = edifici.map((e) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of e.impronta) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { e, x0, y0, x1, y1 };
  });
  const dentroEdificio = (x: number, y: number) => riq.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && puntoInPoligono(x, y, r.e.impronta));
  const D = 0.4;
  const sonde: Punto2[] = [[D, 0], [-D, 0], [0, D], [0, -D], [D, D], [D, -D], [-D, D], [-D, -D]];
  const sulBordoEsterno = (x: number, y: number) => sonde.some(([dx, dy]) => !dentroEdificio(x + dx, y + dy));
  const lung = (p: Punto3[]) => { let t = 0; for (let i = 1; i < p.length; i++) t += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]); return t; };
  let tenute: Linea[] = linee.filter((l) => l.ruolo !== "piano" || gruppi[0]!.includes(quota(l)));
  let tolti = 0;
  for (const gruppo of gruppi.slice(1)) {
    const sfera = calcolaSferaRotolante({ corpi: edifici, raggio, conduttori: tenute.map((l) => ({ punti: l.punti })) });
    const g = sfera.griglia;
    const nuove: Linea[] = [];
    // quota di copertura esposta di ogni corpo: se è poca (meno di SOGLIA_ASTE) conviene coprirla con le aste, non con la maglia
    const celle = new Map<number, [number, number]>();
    for (let k = 0; k < sfera.esposta.length; k++) {
      const e = sfera.esposta[k]!, c = sfera.corpoCella[k]!;
      if (!e || c < 0) continue;
      const v = celle.get(c) ?? [0, 0];
      v[0]++; if (e === 1) v[1]++;
      celle.set(c, v);
    }
    const pocoEsposto = (x: number, y: number, zTetto: number) => {
      const c = riq.findIndex((r) => Math.abs((r.e.quotaBase ?? 0) + r.e.altezzaGronda - zTetto) < 0.3 && x >= r.x0 - 0.05 && x <= r.x1 + 0.05 && y >= r.y0 - 0.05 && y <= r.y1 + 0.05
        && [[0, 0], [0.1, 0.1], [-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]].some(([dx, dy]) => puntoInPoligono(x + dx!, y + dy!, r.e.impronta)));
      const v = c >= 0 ? celle.get(c) : undefined;
      return !!v && v[0] > 0 && v[1] / v[0] < SOGLIA_ASTE;
    };
    for (const l of linee) {
      if (l.ruolo !== "piano" || !gruppo.includes(quota(l))) continue;
      const zTetto = l.punti[0]![2] - dz;
      // punto di mezzo del tratto più lungo: dice su quale corpo sta la linea
      let im = 1, dm = -1;
      for (let i = 1; i < l.punti.length; i++) { const d = Math.hypot(l.punti[i]![0] - l.punti[i - 1]![0], l.punti[i]![1] - l.punti[i - 1]![1]); if (d > dm) { dm = d; im = i; } }
      const soloBordo = pocoEsposto((l.punti[im]![0] + l.punti[im - 1]![0]) / 2, (l.punti[im]![1] + l.punti[im - 1]![1]) / 2, zTetto);
      const tieni = (x: number, y: number) => {
        if (sulBordoEsterno(x, y)) return true;
        if (soloBordo) return false; // il poco che resta esposto lo coprono le aste
        const i = Math.round((x - g.x0) / g.passo), j = Math.round((y - g.y0) / g.passo);
        let celle = 0;
        for (let jj = j - 1; jj <= j + 1; jj++) for (let ii = i - 1; ii <= i + 1; ii++) {
          if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) continue;
          const k = jj * g.nx + ii;
          if (sfera.esposta[k]! === 0 || Math.abs(sfera.altezze[k]! - zTetto) > 0.3) continue;
          if (sfera.esposta[k]! === 1) return true; // la sfera tocca questa copertura: il tondo serve
          celle++;
        }
        return celle === 0; // nessuna cella di questa copertura qui attorno: nel dubbio si tiene
      };
      const intera = lung(l.punti);
      const pezzi = spezzaPolilinea(l.punti, tieni).filter((p) => lung(p) >= Math.min(1, intera));
      pezzi.forEach((punti) => nuove.push({ punti, ruolo: l.ruolo }));
      tolti += Math.max(0, intera - pezzi.reduce((t, p) => t + lung(p), 0));
    }
    tenute = [...tenute, ...nuove];
  }
  return { linee: tenute, tolti };
}

export function aggiraImpianti(linee: Linea[], edifici: Corpo[], impianti: Corpo[], dz: number): Linea[] {
  if (!impianti.length) return linee;
  // fascia attorno all'impianto: la sua impronta vera allargata di DISTANZA_DA_IMPIANTI (Clipper2, spigoli vivi)
  const zone = impianti.map((c) => {
    const fascia = unisci(allarga([c.impronta], DISTANZA_DA_IMPIANTI - 0.01));
    const cx = c.impronta.reduce((s, p) => s + p[0], 0) / c.impronta.length, cy = c.impronta.reduce((s, p) => s + p[1], 0) / c.impronta.length;
    const sotto = edifici.filter((e) => puntoInPoligono(cx, cy, e.impronta));
    const zTetto = (c.quotaBase ?? 0) > 0 ? c.quotaBase! : sotto.length ? Math.max(...sotto.map((e) => (e.quotaBase ?? 0) + e.altezzaGronda)) : 0;
    return { c, fascia, sotto, zTetto, zCima: (c.quotaBase ?? 0) + c.altezzaGronda };
  });
  const out: Linea[] = [];
  for (const l of linee) {
    if (l.ruolo !== "piano") { out.push(l); continue; }
    const z = l.punti[0]![2];
    const vicine = zone.filter((q) => z <= q.zCima + 0.05).flatMap((q) => q.fascia);
    if (!vicine.length) { out.push(l); continue; }
    tagliaLinee([l.punti], vicine, false).forEach((punti) => out.push({ punti, ruolo: l.ruolo }));
  }
  for (const q of zone) {
    const z = q.zTetto + dz;
    // l'anello resta sul tetto: fuori dal bordo o dentro la fascia di un altro impianto non si posa
    const anelli = q.fascia.map((f) => [...f, f[0]!].map(([x, y]) => [x, y, z] as Punto3));
    const sulTetto = q.sotto.length ? tagliaLinee(anelli, q.sotto.map((e) => e.impronta), true) : anelli;
    const altre = zone.filter((o) => o !== q).flatMap((o) => o.fascia);
    tagliaLinee(sulTetto, altre, false).forEach((punti) => out.push({ punti, ruolo: "piano" }));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Proposta                                                             */
/* ------------------------------------------------------------------ */

export function proponiCaptazione(corpi: Corpo[], par: ParametriProposta): PropostaCaptazione {
  const cat = allineaCatalogo(par.catalogo ?? CATALOGO_T1_05, par.particolari);
  const strategia = par.strategia ?? "mista";
  const dz = par.altezzaConduttore ?? 0;
  const avvisi: string[] = [];
  // i corpi «esclusi dalla proposta» non entrano; impianti e lucernari non hanno maglia propria
  const tutti = corpi;
  corpi = tutti.filter((c) => !c.escluso);
  // parapetti e pannelli sul bordo: il conduttore corre sopra di loro (fanno parte della maglia), non sono ostacoli per la sfera
  const parapetti = corpi.filter((c) => ruoloCorpo(c) === "parapetto");
  corpi = corpi.filter((c) => ruoloCorpo(c) !== "parapetto");
  const edifici = corpi.filter((c) => ruoloCorpo(c) === "edificio");
  const impianti = corpi.filter((c) => ruoloCorpo(c) !== "edificio");
  const nEsclusi = tutti.filter((c) => c.escluso).length;
  if (nEsclusi) avvisi.push(`${nEsclusi} ${nEsclusi === 1 ? "parte esclusa" : "parti escluse"} dalla proposta (scelta in Edificio 3D)`);

  // 1. captazione a maglia
  let linee: Linea[] = [];
  let falde = false;
  if (strategia !== "aste") {
    for (const c of edifici.length ? edifici : corpi) {
      if (c.tipoTetto === "falde" && c.altezzaColmo != null && c.altezzaColmo > c.altezzaGronda) {
        falde = true;
        // in captazioneFalde la seconda linea è il colmo
        captazioneFalde(c, par.latoMaglia, dz).forEach((punti, i) => linee.push({ punti, ruolo: i === 1 ? "colmo" : "falda" }));
      } else magliaTettoPiano(c, par.latoMaglia, dz, par.orientamentoMaglia).slice(0, strategia === "bordi" ? 1 : undefined).forEach((punti) => linee.push({ punti, ruolo: "piano" }));
    }
    if (edifici.length > 1) linee = togliDentroCorpiAlti(linee, edifici);
    if (strategia === "mista" && edifici.length > 1) {
      // maglia solo dove serve: niente tondo sulle coperture basse già riparate dalle parti più alte con captazione
      const t = togliDoveGiaProtetto(linee, edifici, par.raggio, dz);
      linee = t.linee;
      if (t.tolti >= 1) avvisi.push(`Tolti ${t.tolti.toFixed(0)} m di tondo dalle coperture più basse già protette dalle parti più alte (sfera rotolante): con la strategia «Solo maglia» la maglia resta dappertutto`);
    }
    if (edifici.length && strategia !== "bordi") linee = aggiraImpianti(linee, edifici, impianti, dz);
    for (const c of parapetti) linee.push({ punti: sommitaParapetto(c, dz), ruolo: "piano" });
  }
  const supFalda0 = SUPPORTI_FALDA[par.manto ?? "tegole"] ?? SUPPORTI_FALDA["tegole"]!;
  const supFalda = { falda: allineaSupporto(supFalda0.falda, par.particolari), colmo: allineaSupporto(supFalda0.colmo, par.particolari) };
  const supCalata = allineaSupporto(SUPPORTI_CALATA[par.parete ?? "muratura"] ?? SUPPORTI_CALATA["muratura"]!, par.particolari);
  const conduttori: ConduttoreCAD[] = linee.map((l) => ({
    tipo: "captazione", punti: l.punti, materiale: cat.conduttore.materiale, sezione: cat.conduttore.diametroMm, codiceOBO: cat.conduttore.codice,
  }));
  const ruoli: Ruolo[] = linee.map((l) => l.ruolo);

  // 2. verifica e aste dove resta esposto
  const vero = par.verificaSu && par.verificaSu.superfici.length ? par.verificaSu : null;
  const input: InputSfera = vero
    ? { corpi: vero.corpi.filter((c) => !c.escluso), superfici: vero.superfici, raggio: par.raggio, conduttori: conduttori.map((c) => ({ punti: c.punti })) }
    : { corpi, raggio: par.raggio, conduttori: conduttori.map((c) => ({ punti: c.punti })) };
  let aste: Asta[] = [];
  let sfera = calcolaSferaRotolante(input);
  const parMaglia = { latoMaglia: par.latoMaglia, pendenzaMassima: par.pendenzaMassimaMaglia ?? null, sogliaGradino: 0.5 };
  let combinata = verificaCombinata(sfera, conduttori.length ? verificaMaglia(sfera, input.conduttori!, parMaglia) : null);
  if (combinata.areaEsposta > 0 && par.asteCatalogo?.length) {
    // aste a catalogo solo dove né la sfera né la maglia proteggono: le celle già protette dalla maglia non si inseguono
    // (prima il suggeritore copriva di aste anche i tetti con la maglia: Marco 10/12/2026, 80 aste e ancora «Non adeguata»)
    const giaMaglia = new Uint8Array(combinata.stato.length);
    for (let k = 0; k < giaMaglia.length; k++) if (combinata.stato[k]! === 2) giaMaglia[k] = 1;
    const s = suggerisciAsteCatalogo(input, par.asteCatalogo, { areaMinimaZona: par.areaMinimaZona ?? 0, ignora: giaMaglia, fissaggio: par.fissaggioAste });
    aste = s.asteAggiunte;
    avvisi.push(...s.avvisi.filter((a) => /a fianco delle strutture/.test(a)));
    if (aste.length) {
      sfera = calcolaSferaRotolante({ ...input, aste });
      combinata = verificaCombinata(sfera, conduttori.length ? verificaMaglia(sfera, input.conduttori!, parMaglia) : null);
    }
    if (combinata.areaEsposta > 0) {
      const dove = vero ? " sul modello 3D vero" : "";
      avvisi.push(s.ignorate.zone > 0
        ? `Restano ${combinata.areaEsposta.toFixed(1)} m² esposti${dove}: ${s.ignorate.zone} piccole sporgenze più basse della sommità (cornicioni, balconi, in tutto ${s.ignorate.area.toFixed(1)} m², ognuna sotto ${(par.areaMinimaZona ?? 0).toFixed(0)} m²) non hanno ricevuto un'asta. Per coprirle scrivi 0 in «Niente aste per sporgenze esposte sotto» e chiedi di nuovo la proposta, oppure valuta se sono trascurabili`
        : `Restano ${combinata.areaEsposta.toFixed(1)} m² esposti${dove}: le aste ammesse (fino a ${Math.max(...par.asteCatalogo.map((a) => a.altezza))} m) non bastano. Ammetti aste più alte in «Aste proposte: altezza massima a catalogo» oppure completa a mano le zone rosse`);
    }
  } else if (combinata.areaEsposta > 0) {
    // le aste servono solo dove la maglia non protegge: si passano al suggeritore solo quelle zone
    const h = par.altezzaAsta ?? 1.5;
    const s = suggerisciAste(input, h, { asteMax: 60 });
    // tiene solo le aste che coprono zone non protette dalla maglia
    aste = s.asteAggiunte.filter((a) => {
      const g = sfera.griglia;
      const i = Math.round((a.x - g.x0) / g.passo), j = Math.round((a.y - g.y0) / g.passo);
      const r = Math.ceil(Math.sqrt(h * (2 * par.raggio - h)) / g.passo);
      for (let jj = j - r; jj <= j + r; jj++) for (let ii = i - r; ii <= i + r; ii++) {
        if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) continue;
        if (combinata.stato[jj * g.nx + ii]! === 3) return true;
      }
      return false;
    });
    if (aste.length) {
      sfera = calcolaSferaRotolante({ ...input, aste });
      combinata = verificaCombinata(sfera, conduttori.length ? verificaMaglia(sfera, input.conduttori!, parMaglia) : null);
    }
    if (combinata.areaEsposta > 0) {
      // ultimo tentativo: tutte le aste del suggeritore
      aste = s.asteAggiunte;
      sfera = calcolaSferaRotolante({ ...input, aste });
      combinata = verificaCombinata(sfera, conduttori.length ? verificaMaglia(sfera, input.conduttori!, parMaglia) : null);
    }
    if (combinata.areaEsposta > 0) avvisi.push(`Restano ${combinata.areaEsposta.toFixed(1)} m² esposti: completare a mano`);
  }
  if (combinata.areaPareteEsposta > 0) {
    avvisi.push(`Pareti esposte (${combinata.areaPareteEsposta.toFixed(0)} m²): edificio più alto del raggio della sfera, prevedere captazione in facciata`);
  }

  // 2b. ogni asta si collega al conduttore di captazione più vicino (senza collegamento la corrente non ha un percorso)
  const rete = conduttori.map((c) => c.punti); let nonCollegate = 0;
  for (const a of aste) {
    const base: Punto3 = [a.x, a.y, a.zBase ?? 0]; let q: Punto3 | null = null, dm = Infinity;
    for (const l of rete) for (let i = 1; i < l.length; i++) {
      const u = l[i - 1]!, v = l[i]!, dx = v[0] - u[0], dy = v[1] - u[1], L2 = dx * dx + dy * dy, t = L2 > 0 ? Math.max(0, Math.min(1, ((a.x - u[0]) * dx + (a.y - u[1]) * dy) / L2)) : 0;
      const w: Punto3 = [u[0] + dx * t, u[1] + dy * t, u[2] + (v[2] - u[2]) * t], d = Math.hypot(w[0] - a.x, w[1] - a.y) + Math.abs(w[2] - base[2]);
      if (d < dm) { dm = d; q = w; }
    }
    if (!q) { nonCollegate++; continue; }
    if (dm < 0.05) continue;
    const punti = [base, ...(Math.abs(q[2] - base[2]) > 0.02 && Math.hypot(q[0] - a.x, q[1] - a.y) > 0.02 ? [[a.x, a.y, q[2]] as Punto3] : []), q];
    conduttori.push({ tipo: "captazione", punti, materiale: cat.conduttore.materiale, sezione: cat.conduttore.diametroMm, codiceOBO: cat.conduttore.codice });
    ruoli.push("piano");
  }
  if (nonCollegate) avvisi.push(`${nonCollegate} aste senza un conduttore di captazione vicino: collegarle a mano alle calate`);

  // 3. calate
  const avvisiCalate: string[] = [];
  const calate = par.perimetroCalate && par.perimetroCalate.length >= 3 ? calateSuPerimetro(edifici.length ? edifici : corpi, par.perimetroCalate, par.distanzaCalate) : proponiCalate(edifici.length ? edifici : corpi, par.distanzaCalate, avvisiCalate);
  avvisi.push(...avvisiCalate);
  for (const c of calate) {
    conduttori.push({
      tipo: "calata", materiale: cat.conduttore.materiale, sezione: cat.conduttore.diametroMm,
      codiceOBO: supCalata.conduttore?.codice ?? cat.conduttore.codice,
      punti: [[c.punto[0], c.punto[1], c.zTesta + dz], [c.punto[0], c.punto[1], 0]],
    });
  }

  // 4. morsetti: incroci e giunzioni tra conduttori di captazione + attacco delle calate
  const segCapt: [Punto3, Punto3][] = [];
  const ruoloSeg: Ruolo[] = [];
  conduttori.forEach((c, ci) => {
    if (c.tipo !== "captazione") return;
    for (let i = 1; i < c.punti.length; i++) { segCapt.push([c.punti[i - 1]!, c.punti[i]!]); ruoloSeg.push(ruoli[ci]!); }
  });
  const nodi = incrociPianta(segCapt);
  for (const c of calate) {
    const p: Punto3 = [c.punto[0], c.punto[1], c.zTesta + dz];
    if (!nodi.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05)) nodi.push(p);
  }
  const morsetti: ComponenteCAD[] = nodi.map(([x, y, z]) => ({ tipo: "connettore", x, y, z, codiceOBO: cat.connettore.codice }));
  for (const a of aste) {
    morsetti.push({ tipo: "connettore asta", x: a.x, y: a.y, z: a.zBase ?? 0, codiceOBO: cat.connettore.codice });
  }

  // 5. supporti lungo i conduttori di captazione (passo ≤ passoMax, non sui morsetti)
  const supporti: ComponenteCAD[] = [];
  const supportoDi = (r: Ruolo): { codice: string; passoMax: number | null } | null =>
    r === "colmo" ? supFalda.colmo : r === "falda" ? supFalda.falda : cat.supporto;
  const occupato = (x: number, y: number, z: number) =>
    morsetti.some((m) => Math.hypot(m.x - x, m.y - y) < 0.15 && Math.abs(m.z - z) < 0.3) ||
    supporti.some((s) => Math.hypot(s.x - x, s.y - y) < 0.15 && Math.abs(s.z - z) < 0.3);
  segCapt.forEach(([a, b], si) => {
    const sup = supportoDi(ruoloSeg[si]!);
    if (!sup || !sup.passoMax) return;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.ceil(L / sup.passoMax - 1e-9));
    const rot = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f;
      if (!occupato(x, y, z)) supporti.push({ tipo: ruoloSeg[si]! === "piano" ? "supporto" : `supporto ${ruoloSeg[si]!}`, x, y, z, rotazione: rot, codiceOBO: sup.codice });
    }
  });

  // 5b. supporti delle calate (T4): dal primo metro sotto la gronda fino a terra, passo ≤ passoMax
  if (supCalata.passoMax) {
    for (const c of conduttori) {
      if (c.tipo !== "calata") continue;
      const top = c.punti[0]!, bot = c.punti[c.punti.length - 1]!;
      const L = top[2] - bot[2];
      const n = Math.max(1, Math.ceil(L / supCalata.passoMax - 1e-9));
      for (let k = 1; k <= n; k++) {
        supporti.push({ tipo: "supporto calata", x: top[0], y: top[1], z: top[2] - (L * k) / n, codiceOBO: supCalata.codice });
      }
    }
  }

  // 6. compensatori di dilatazione (T1.04): su ogni conduttore di captazione, a intervalli
  //    uguali non superiori al passo del materiale
  const compensatori: ComponenteCAD[] = [];
  const ogni = cat.compensatore?.ogni ?? null;
  if (cat.compensatore && ogni) {
    for (const c of conduttori) {
      if (c.tipo !== "captazione") continue;
      const L = lunghezza(c.punti);
      const n = Math.ceil(L / ogni - 1e-9);
      for (let k = 1; k < n; k++) {
        const target = (L * k) / n;
        let acc = 0;
        for (let i = 1; i < c.punti.length; i++) {
          const a = c.punti[i - 1]!, b = c.punti[i]!;
          const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          if (acc + l >= target - 1e-9) {
            const f = l > 0 ? (target - acc) / l : 0;
            compensatori.push({
              tipo: "compensatore", x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f,
              rotazione: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, codiceOBO: cat.compensatore.codice,
            });
            break;
          }
          acc += l;
        }
      }
    }
  } else if (cat.compensatore) {
    avvisi.push(`Compensatori di dilatazione (${cat.compensatore.codice}) non posati: indicare ogni quanti metri`);
  }

  // 7. distinta per codice
  const descr = new Map<string, { d: string; rif?: string }>();
  descr.set(cat.conduttore.codice, { d: cat.conduttore.descrizione, rif: cat.riferimento });
  if (cat.supporto) descr.set(cat.supporto.codice, { d: cat.supporto.descrizione, rif: cat.riferimento });
  descr.set(cat.connettore.codice, { d: cat.connettore.descrizione, rif: cat.riferimento });
  if (cat.compensatore) descr.set(cat.compensatore.codice, { d: cat.compensatore.descrizione, rif: "OBO-TBS-250-T1.04" });
  if (falde) for (const s of [supFalda.falda, supFalda.colmo]) descr.set(s.codice, { d: s.descrizione, rif: s.riferimento });
  if (supCalata.codice) descr.set(supCalata.codice, { d: supCalata.descrizione, rif: supCalata.riferimento });
  if (supCalata.conduttore) descr.set(supCalata.conduttore.codice, { d: supCalata.conduttore.descrizione, rif: supCalata.riferimento });
  const tab = new Map<string, VoceDistinta>();
  const somma = (codice: string | undefined, q: number, unita: "m" | "pz", d?: string, rif?: string) => {
    if (!codice) return;
    const v = tab.get(codice);
    if (v) v.quantita += q;
    else tab.set(codice, { codice, descrizione: d ?? descr.get(codice)?.d ?? "", quantita: q, unita, riferimento: rif ?? descr.get(codice)?.rif });
  };
  for (const c of conduttori) somma(c.codiceOBO, lunghezza(c.punti), "m");
  for (const s of supporti) somma(s.codiceOBO, 1, "pz");
  for (const m of morsetti) somma(m.codiceOBO, 1, "pz");
  for (const k of compensatori) somma(k.codiceOBO, 1, "pz");
  // aste di captazione proposte: prima non entravano in distinta (Deerns 15/12/2026: 10 aste nel riepilogo e nessuna riga).
  // Un'asta della tabella senza codice (parete 1,0 / 2,0 / 2,5 m) entra comunque, con la descrizione e un avviso.
  const senzaCodice = new Set<string>(), aFianco = aste.filter((a) => a.posa === "parete").length;
  if (aFianco) somma(SUPPORTO_ASTA.codice, SUPPORTO_ASTA.perAsta * aFianco, "pz", SUPPORTO_ASTA.descrizione, PARTICOLARE_ASTA["parete"]);
  for (const as of aste) {
    const rifAsta = (as.posa && PARTICOLARE_ASTA[as.posa]) ?? cat.riferimento;
    const cod = as.codiceOBO ?? cat.asta?.codice;
    const d = as.descrizione ?? cat.asta?.descrizione ?? `Asta di captazione ${String(as.altezza).replace(".", ",")} m`;
    if (cod) { somma(cod, 1, "pz", d, rifAsta); continue; }
    senzaCodice.add(d);
    const chiave = `senza-codice|${d}`, v = tab.get(chiave);
    if (v) v.quantita += 1; else tab.set(chiave, { codice: "", descrizione: `${d} (codice da verificare)`, quantita: 1, unita: "pz", riferimento: rifAsta });
  }
  if (senzaCodice.size) avvisi.push(`Aste senza codice nella tabella dei prodotti (${[...senzaCodice].join("; ")}): sono in distinta senza codice, da completare`);
  const nSupCalate = supporti.filter((s) => s.tipo === "supporto calata").length;
  for (const a of supCalata.accessori ?? []) somma(a.codice, a.quantita * nSupCalate, "pz", a.descrizione, supCalata.riferimento);
  const distinta = [...tab.values()].map((v) => ({ ...v, quantita: v.unita === "m" ? Math.round(v.quantita * 100) / 100 : v.quantita }))
    .sort((a, b) => a.codice.localeCompare(b.codice));

  const astecad: AstaCAD[] = aste.map((a, k) => ({
    id: a.id ?? `A${k + 1}`, x: a.x, y: a.y, z: a.zBase, altezza: a.altezza, codiceOBO: a.codiceOBO ?? cat.asta?.codice, origine: a.posa === "parete" ? "proposta a parete" : "proposta",
  }));
  const metri = (t: string) => conduttori.filter((c) => c.tipo === t).reduce((s, c) => s + lunghezza(c.punti), 0);
  return {
    conduttori, aste: astecad, supporti, morsetti, compensatori, sfera, combinata, distinta,
    riepilogo: {
      metriCaptazione: metri("captazione"), metriCalate: metri("calata"), numeroCalate: calate.length,
      aste: astecad.length, supporti: supporti.length, morsetti: morsetti.length,
      compensatori: compensatori.length, particolare: cat.riferimento,
    },
    avvisi,
  };
}
