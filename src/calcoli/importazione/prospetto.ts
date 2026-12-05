/**
 * Lettura di un PROSPETTO o di una SEZIONE in CAD (DWG / DXF): livelli con il loro nome e la quota, e profilo
 * dell'edificio (la quota più alta lungo la larghezza del disegno), per ricavare le altezze dei corpi senza misurare a mano.
 *
 * Come si trovano le quote:
 *  - livelli = linee orizzontali lunghe (di solito sul layer dei livelli, es. A-FLOR-LEVL) con un testo vicino;
 *  - i numeri scritti accanto alle linee (es. «45200», «+45,20») dicono dov'è lo zero e in che unità sono scritti;
 *    se non ci sono numeri lo zero è la y = 0 del disegno (così esportano Revit e simili) e lo si segnala.
 * Logica pura, senza dipendenze dal browser.
 */
import type { P2, PoliCad, TestoCad } from "@/calcoli/importazione/analisiPianta";

export interface LivelloProspetto { nome: string; quota: number }
export interface TrattoProfilo { x1: number; x2: number; quota: number }
export interface AnalisiProspetto {
  /** livelli dal più basso al più alto, quota in metri rispetto allo zero */
  livelli: LivelloProspetto[];
  /** profilo a gradini: da x1 a x2 (m, da sinistra) la quota più alta (m) */
  profilo: TrattoProfilo[];
  /** linea del profilo punto per punto [x m, quota m], per il disegno */
  linea: P2[];
  larghezza: number;
  sommita: number;
  /** quota più bassa disegnata (interrati, fondazioni) */
  fondo: number;
  /** da dove viene lo zero: dai numeri scritti, dal livello chiamato 0, oppure dalla y = 0 del disegno */
  zero: "numeri" | "livello" | "disegno";
  avvisi: string[];
  /** x del disegno (unità del file) a cui corrisponde lo 0 del profilo */
  xSinistra: number;
  /** copertura, parapetto o pannelli sul bordo e volumi più alti, dalle linee orizzontali della facciata (null se non si trovano) */
  copertura: CoperturaProspetto | null;
}

/**
 * Livelli della copertura letti in una sezione (Marco 05/12/2026): la sommità del disegno è spesso la cima di camini e
 * impianti, non il tetto. Il bordo superiore della facciata è la linea orizzontale più lunga di muri e pannelli; se poco
 * sotto (0,25 – 1,6 m) c'è un'altra linea lunga, quella è la copertura e la differenza è l'altezza del parapetto o dei
 * pannelli che sporgono sopra il tetto. Le linee lunghe più in alto sono volumi più alti.
 */
export interface CoperturaProspetto {
  /** quota della copertura (m) */
  quota: number;
  /** quota del bordo superiore di parapetto o pannelli (m), null se non sporgono */
  bordo: number | null;
  /** quote dei volumi più alti (m), dal più basso */
  superiori: number[];
}

/** layer di sole annotazioni: non fanno parte della sagoma dell'edificio */
const ANNOTAZIONI = /LEVL|LIVEL|GRID|GRIGL|ASSI|DETL|ANNO|TEXT|TEST|DIM|QUOT|SYMB|IDEN|TITL|CART|DEFPOINTS/i;
const LIVELLI = /LEVL|LIVEL|LEVEL|QUOTE?\b/i;
const PASSO = 0.25; // m: larghezza delle colonne del profilo
/** layer della facciata e della copertura (non impianti, ringhiere, serramenti, scale, arredi) */
const FACCIATA = /wall|mur[oi]|paret|curtain|facciat|panel|pannell|roof|copert|tetto|struct|strutt|parapet|attic|cladd|rivest/i;
const NON_FACCIATA = /electr|elettr|\beq\b|apparecch|equip|impiant|mech|hvac|plumb|idraul|railing|ringhier|door|port[ae]\b|win(dow)?\b|finestr|stair|scal[ae]|entour|furn|arred|site|terren|topo/i;

/** testo pulito dai codici di formato di MTEXT (\A1; \fArial|b0; {…} \P) */
export function testoPulito(t: string): string {
  return t.replace(/\\[PpNn]/g, " ").replace(/\\[A-Za-z][^;\\]*;/g, "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}
/** numero scritto come quota: «45200», «+45,20», «-3.57», «+ 12.50 m»; null se è un nome */
export function numeroQuota(t: string): number | null {
  const m = /^[+±]?\s*(-?\d{1,6}(?:[.,]\d{1,3})?)\s*(m|mm|cm)?$/i.exec(t.trim());
  if (!m) return null;
  const v = Number(m[1]!.replace(",", "."));
  return Number.isFinite(v) ? v : null;
}
const mediana = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : 0; };

/**
 * @param tratti  tutte le linee del disegno (trattiDaEntita), nelle unità del disegno
 * @param testi   testi del disegno
 * @param fattore metri per unità del disegno (mm → 0,001)
 */
export function analizzaProspetto(tratti: PoliCad[], testi: TestoCad[], fattore: number, opz: { /** altri layer da non contare nella sagoma (es. captazione già disegnata, appunti) */ escludi?: RegExp; /** il prospetto sta in un punto qualsiasi del foglio (file con più disegni): lo zero non è vicino alla y = 0 e i numeri dei livelli sono nell'unità del file */ zeroLibero?: boolean } = {}): AnalisiProspetto {
  const avvisi: string[] = [];
  const f = fattore > 0 ? fattore : 1;
  // ---- sagoma: quota più alta e più bassa per colonna ----
  const su = new Map<number, number>(), giu = new Map<number, number>();
  const passo = PASSO / f;
  const segna = (i: number, y: number) => { const a = su.get(i); if (a === undefined || y > a) su.set(i, y); const b = giu.get(i); if (b === undefined || y < b) giu.set(i, y); };
  for (const t of tratti) {
    if (ANNOTAZIONI.test(t.layer) || opz.escludi?.test(t.layer)) continue;
    const p = t.punti, n = t.chiusa ? p.length : p.length - 1;
    for (let k = 0; k < n; k++) {
      const [x1, y1] = p[k]!, [x2, y2] = p[(k + 1) % p.length]!;
      if (!Number.isFinite(x1 + y1 + x2 + y2)) continue;
      const xa = Math.min(x1, x2), xb = Math.max(x1, x2), i1 = Math.floor(xa / passo), i2 = Math.floor(xb / passo);
      if (i2 - i1 > 200000) continue;
      if (x1 === x2) { segna(i1, y1); segna(i1, y2); continue; }
      for (let i = i1; i <= i2; i++) {
        const u = Math.max(xa, i * passo), v = Math.min(xb, (i + 1) * passo);
        segna(i, y1 + ((y2 - y1) * (u - x1)) / (x2 - x1)); segna(i, y1 + ((y2 - y1) * (v - x1)) / (x2 - x1));
      }
    }
  }
  const colonne = [...su.keys()].sort((a, b) => a - b);
  if (!colonne.length) return { livelli: [], profilo: [], linea: [], larghezza: 0, sommita: 0, fondo: 0, zero: "disegno", avvisi: ["Nel disegno non ci sono linee dell'edificio."], xSinistra: 0, copertura: null };
  const xMin = colonne[0]! * passo, xMax = (colonne[colonne.length - 1]! + 1) * passo, largo = xMax - xMin;

  // ---- livelli: linee orizzontali lunghe ----
  const righe = new Map<number, { y: number; lung: number; layer: boolean; x1: number; x2: number }>();
  const tolY = 0.02 / f;
  for (const t of tratti) {
    if (t.punti.length !== 2) continue;
    const [a, b] = t.punti as [P2, P2];
    if (Math.abs(a[1] - b[1]) > tolY) continue;
    const lung = Math.abs(a[0] - b[0]), sulLayer = LIVELLI.test(t.layer);
    if (!sulLayer && lung < largo * 0.6) continue;
    if (sulLayer && lung < 1 / f) continue;
    const k = Math.round(a[1] / tolY), r = righe.get(k);
    if (!r) righe.set(k, { y: a[1], lung, layer: sulLayer, x1: Math.min(a[0], b[0]), x2: Math.max(a[0], b[0]) });
    else { r.lung = Math.max(r.lung, lung); r.layer = r.layer || sulLayer; r.x1 = Math.min(r.x1, a[0], b[0]); r.x2 = Math.max(r.x2, a[0], b[0]); }
  }
  // se c'è un layer dei livelli valgono solo quelle linee (le altre lunghe sono solai, cornicioni, terreno)
  let linee = [...righe.values()];
  if (linee.some((r) => r.layer)) linee = linee.filter((r) => r.layer);
  const scritte = testi.map((t) => ({ ...t, testo: testoPulito(t.testo) })).filter((t) => t.testo && !/GRID|GRIGL|IDEN/i.test(t.layer));
  const vicina = (y: number, max: number) => { let m: (typeof linee)[number] | null = null, d = max; for (const r of linee) { const e = Math.abs(r.y - y); if (e < d) { d = e; m = r; } } return m; };

  // ---- zero e unità dei numeri scritti accanto alle linee ----
  const coppie: { y: number; v: number }[] = [];
  for (const t of scritte) { const v = numeroQuota(t.testo); if (v === null) continue; const r = vicina(t.y, 1.2 / f); if (r) coppie.push({ y: r.y * f, v }); }
  let zeroY = 0, zero: AnalisiProspetto["zero"] = "disegno";
  if (coppie.length >= 2) {
    // tra le unità che tornano con i numeri (metri, millimetri, centimetri) vale quella con lo zero più vicino alla quota 0 del disegno:
    // serve quando i numeri letti sono tutti dello stesso livello e quindi tornerebbero con qualsiasi unità
    let migliore: { c: number; err: number } | null = null;
    for (const s of opz.zeroLibero ? [f, 1, 0.001, 0.01] : [1, 0.001, 0.01]) {
      const c = mediana(coppie.map((q) => q.y - q.v * s)), err = mediana(coppie.map((q) => Math.abs(q.y - q.v * s - c)));
      if (err >= 0.05) continue;
      if (opz.zeroLibero) { migliore = { c, err }; break; } // la prima unità che torna: per prima quella del file
      if (!migliore || Math.abs(c) < Math.abs(migliore.c) - 1e-6) migliore = { c, err };
    }
    if (migliore) { zeroY = migliore.c; zero = "numeri"; }
  }
  // i nomi stanno tutti alla stessa distanza dalla loro linea (sopra o sotto): la si ricava come distanza più frequente,
  // così due livelli vicini (es. 0,00 e +0,13) non si scambiano il nome
  const nomiTesti = scritte.filter((t) => numeroQuota(t.testo) === null && t.testo.length <= 60);
  const conta = new Map<number, number>();
  for (const t of nomiTesti) for (const r of linee) { const d = t.y - r.y; if (Math.abs(d) <= 1.2 / f) { const k = Math.round((d * f) / 0.02); conta.set(k, (conta.get(k) ?? 0) + 1); } }
  const scarto = conta.size ? [...conta.entries()].sort((p, s) => s[1] - p[1] || Math.abs(p[0]) - Math.abs(s[0]))[0]![0] * 0.02 : 0;
  const nomi = new Map<number, string>();
  for (const t of nomiTesti) {
    let r: (typeof linee)[number] | null = null, d = 0.15;
    for (const l of linee) { const e = Math.abs((t.y - l.y) * f - scarto); if (e < d) { d = e; r = l; } }
    if (!r) continue;
    const k = Math.round(r.y / tolY);
    if (!nomi.has(k)) nomi.set(k, t.testo);
  }
  if (zero === "disegno") {
    // un livello che si chiama «0», «±0,00», «Livello 0», «Piano terra» fissa lo zero
    for (const [k, nome] of nomi) if (/^(±\s*)?0([.,]0+)?$|livello\s*0+\b|level\s*0+\b|piano\s*terra|ground/i.test(nome)) { zeroY = k * tolY * f; zero = "livello"; break; }
  }
  if (zero === "disegno") avvisi.push("Non ho trovato quote scritte accanto ai livelli: lo zero è la quota 0 del disegno. Controlla una quota che conosci.");
  const q = (y: number) => Math.round((y * f - zeroY) * 100) / 100;
  const livelli: LivelloProspetto[] = [];
  for (const r of linee) { const nome = nomi.get(Math.round(r.y / tolY)); if (nome || coppie.length) livelli.push({ nome: nome ?? "Livello", quota: q(r.y) }); }
  livelli.sort((a, b) => a.quota - b.quota);
  // livelli doppi (stessa quota e stesso nome su più linee)
  const unici = livelli.filter((l, i) => !livelli.slice(0, i).some((m) => m.nome === l.nome && Math.abs(m.quota - l.quota) < 0.011));
  if (!unici.length) avvisi.push("Nel disegno non ci sono linee di livello con il nome: usa il profilo qui sotto.");

  // ---- profilo a gradini ----
  const linea: P2[] = [], gradini: (TrattoProfilo & { i2: number })[] = [];
  let fondo = Infinity, sommita = -Infinity;
  for (const i of colonne) {
    const y = q(su.get(i)!), x = Math.round((i * passo - xMin) * f * 100) / 100;
    linea.push([x, y]); sommita = Math.max(sommita, y); fondo = Math.min(fondo, q(giu.get(i)!));
    const u = gradini[gradini.length - 1];
    if (u && i === u.i2 + 1 && Math.abs(y - u.quota) <= 0.5) { u.i2 = i; u.x2 = x + PASSO; u.quota = Math.max(u.quota, y); }
    else gradini.push({ x1: x, x2: x + PASSO, quota: y, i2: i });
  }
  // gradini stretti (antenne, parapetti, comignoli sotto 1 m) uniti al vicino più alto: restano nella linea
  const profilo = gradini.filter((g) => g.x2 - g.x1 >= 1).map(({ x1, x2, quota }) => ({ x1: Math.round(x1 * 100) / 100, x2: Math.round(x2 * 100) / 100, quota }));
  return { livelli: unici, profilo, linea, larghezza: Math.round(largo * f * 100) / 100, sommita, fondo, zero, avvisi, xSinistra: xMin, copertura: coperturaDaLinee(tratti, q, f) };
}

/** Livelli della copertura dalle linee orizzontali di facciata (vedi CoperturaProspetto). */
function coperturaDaLinee(tratti: PoliCad[], q: (y: number) => number, f: number): CoperturaProspetto | null {
  // quota più alta della facciata (muri, pannelli, copertura, struttura) colonna per colonna: senza camini, impianti, ringhiere
  const passo = PASSO / f, su = new Map<number, number>();
  for (const t of tratti) {
    if (!FACCIATA.test(t.layer) || NON_FACCIATA.test(t.layer) || ANNOTAZIONI.test(t.layer)) continue;
    const p = t.punti, n = t.chiusa ? p.length : p.length - 1;
    for (let k = 0; k < n; k++) {
      const [x1, y1] = p[k]!, [x2, y2] = p[(k + 1) % p.length]!;
      if (!Number.isFinite(x1 + y1 + x2 + y2)) continue;
      const i1 = Math.floor(Math.min(x1, x2) / passo), i2 = Math.floor(Math.max(x1, x2) / passo);
      if (i2 - i1 > 200000) continue;
      const y = Math.max(y1, y2);
      for (let i = i1; i <= i2; i++) { const v = su.get(i); if (v === undefined || y > v) su.set(i, y); }
    }
  }
  // larghezza per quota (a passi di 10 cm), poi quote vicine (entro 30 cm) unite
  const per = new Map<number, number>();
  for (const y of su.values()) { const qq = q(y); if (qq < 3) continue; const k = Math.round(qq / 0.1); per.set(k, (per.get(k) ?? 0) + PASSO); }
  const gruppi: { quota: number; largo: number; max: number }[] = [];
  for (const [k, l] of [...per.entries()].sort((a, b) => a[0] - b[0])) {
    const u = gruppi[gruppi.length - 1], qq = k * 0.1;
    if (u && qq - u.quota <= 0.3 + 1e-9) { if (l > u.max) { u.quota = qq; u.max = l; } u.largo += l; } else gruppi.push({ quota: qq, largo: l, max: l });
  }
  const totale = gruppi.reduce((t, g) => t + g.largo, 0);
  const livelli = gruppi.filter((g) => g.largo >= Math.max(8, totale * 0.12));
  if (!livelli.length) return null;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  // la copertura principale è il livello più basso tra quelli che coprono molta larghezza; un livello tra 0,3 e 1,6 m più su
  // è il bordo di parapetti o pannelli che sporgono; quelli ancora più alti sono volumi più alti
  const tetto = livelli[0]!;
  const bordo = gruppi.filter((g) => g.quota >= tetto.quota + 0.3 - 1e-9 && g.quota <= tetto.quota + 1.6 + 1e-9 && g.largo >= 5).reduce<{ quota: number; largo: number } | null>((m, g) => (!m || g.largo > m.largo ? g : m), null);
  const superiori = livelli.slice(1).filter((g) => g.quota > tetto.quota + 1.6).map((g) => r2(g.quota));
  return { quota: r2(tetto.quota), bordo: bordo ? r2(bordo.quota) : null, superiori };
}

/** La quota del profilo sopra un tratto [x1, x2] (m da sinistra): la più alta e quella che copre più larghezza. */
export function quotaSulTratto(a: AnalisiProspetto, x1: number, x2: number): { massima: number; prevalente: number } | null {
  const pezzi = a.linea.filter(([x]) => x + PASSO > x1 && x < x2);
  if (!pezzi.length) return null;
  const conta = new Map<number, number>();
  for (const [, y] of pezzi) { const k = Math.round(y * 2) / 2; conta.set(k, (conta.get(k) ?? 0) + 1); }
  const prevalente = [...conta.entries()].sort((p, s) => s[1] - p[1] || s[0] - p[0])[0]![0];
  return { massima: Math.max(...pezzi.map((p) => p[1])), prevalente };
}
