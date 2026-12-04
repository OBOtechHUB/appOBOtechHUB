/**
 * Analisi di una pianta CAD importata (DXF o DWG): dalle polilinee chiuse dei layer scelti riconosce
 *  - i corpi dell'edificio (contorni esterni o grandi parti interne, es. un corpo più alto),
 *  - gli impianti sul tetto (UTA, torrini, camini: contorni piccoli dentro un corpo),
 *  - i lucernari (contorni piccoli dentro un corpo su layer o con testo "lucernario", "skylight", "cupolino"),
 * e propone l'altezza di ognuno dai testi del disegno che stanno dentro il contorno ("+12,50", "H=9", "h 2.5").
 * Logica pura, coordinate nell'unità del file: il fattore converte in metri.
 */
export type P2 = [number, number];
export interface PoliCad { layer: string; punti: P2[]; chiusa: boolean }
export interface TestoCad { layer: string; x: number; y: number; testo: string }
export type Ruolo = "corpo" | "impianto" | "lucernario" | "ignora";
export interface ElementoPianta {
  id: number; layer: string; punti: P2[]; area: number; genitore: number | null; ruolo: Ruolo;
  /** altezza letta dai testi (m): gronda per i corpi, altezza sopra il tetto per impianti e lucernari */
  altezza: number | null; testo: string;
  /** perché non si importa anche se potrebbe essere un impianto: «dettagli» = layer con troppi contorni piccoli, «troppi» = oltre MAX_IMPIANTI */
  motivo?: "dettagli" | "troppi";
}

const uguali = (a: P2, b: P2) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/** Solo le polilinee chiuse (flag o ultimo vertice uguale al primo), senza vertici doppi. */
export function polilineeChiuse(poli: PoliCad[]): PoliCad[] {
  return poli.map((p) => {
    let pts = p.punti.filter((q, i, a) => i === 0 || !uguali(q, a[i - 1]!));
    const chiusa = p.chiusa || (pts.length > 3 && uguali(pts[0]!, pts[pts.length - 1]!));
    if (pts.length > 3 && uguali(pts[0]!, pts[pts.length - 1]!)) pts = pts.slice(0, -1);
    return { ...p, punti: pts, chiusa };
  }).filter((p) => p.chiusa && p.punti.length >= 3);
}

export function areaPoligono(p: P2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i]!, r = p[(i + 1) % p.length]!; a += q[0] * r[1] - r[0] * q[1]; }
  return Math.abs(a) / 2;
}
export function dentroPoligono(p: P2, poli: P2[]): boolean {
  let ok = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[i]!, b = poli[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) ok = !ok;
  }
  return ok;
}
const baricentro = (p: P2[]): P2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

/** Altezza scritta in un testo: "+12,50", "H=9", "h 2.5 m", "quota +6.40", "Hgr 10"; null se non c'è. */
export function altezzaDaTesto(t: string): number | null {
  const s = t.replace(/\\[A-Za-z][^;]*;/g, " ").replace(/[{}]/g, " "); // codici di formattazione MTEXT
  const m = s.match(/(?:^|[\s(:=])(?:h(?:gr|gronda|max)?|quota|alt(?:ezza)?)\s*[=:]?\s*\+?\s*(\d{1,3}(?:[.,]\d{1,3})?)/i) ?? s.match(/(?:^|\s)\+\s?(\d{1,3}(?:[.,]\d{1,3})?)\b/);
  if (!m) return null;
  const v = Number(m[1]!.replace(",", "."));
  return Number.isFinite(v) && v > 0 && v < 400 ? v : null;
}
const parolaLucernario = /lucern|skylight|cupol|evacuatore|exutor|lanternino/i;

/** Un contorno isolato più piccolo di così (m²) o più stretto di così (m) non viene proposto come corpo dell'edificio (si può cambiare a mano). */
export const AREA_MINIMA_CORPO = 4, LATO_MINIMO_CORPO = 0.5;

/**
 * Il disegno sembra un prospetto o una sezione e non una pianta? Lo dice il nome del file (prospetto, elevation,
 * sezione, section, facciata) oppure il contenuto: nessun contorno che possa essere un corpo, o corpi che coprono
 * meno del 2 % dell'ingombro del disegno. Restituisce il testo dell'avviso, oppure null.
 */
export function sembraProspetto(nomeFile: string, elementi: { ruolo: Ruolo; area: number }[], ingombro: number[]): string | null {
  const daNome = /prospett|elevation|elevazion|sezion|section|facciat|fronte|ansicht|schnitt/i.test(nomeFile);
  const corpi = elementi.filter((e) => e.ruolo === "corpo"), areaCorpi = corpi.reduce((t, e) => t + e.area, 0);
  const areaDisegno = (ingombro[0] ?? 0) * (ingombro[1] ?? 0);
  const vuoto = elementi.length > 0 && (!corpi.length || (areaDisegno > 0 && areaCorpi < 0.02 * areaDisegno));
  if (!daNome && !vuoto) return null;
  return `${daNome ? "Dal nome, questo file sembra un prospetto o una sezione" : "Questo disegno non sembra una pianta"}: ${!corpi.length ? "nei layer scelti non c'è nessun contorno chiuso grande come un edificio" : `i contorni trovati coprono solo ${areaCorpi.toLocaleString("it-IT", { maximumFractionDigits: 1 })} m²`}. Da qui si importa la pianta delle coperture (contorni chiusi visti dall'alto). Un prospetto serve per le altezze: importa prima la pianta, poi in Edificio 3D usa «Altezze da un prospetto o da una sezione»: lì il prospetto si carica anche in DWG o DXF e le quote si leggono da sole.`;
}

/** Riconosce il ruolo di ogni contorno e ne propone l'altezza. `fattore` = metri per unità del file. */
/** layer di parti dell'edificio (non impianti): muri, facciate continue, strutture, scale, serramenti, ringhiere, pavimenti */
const PARTE_EDIFICIO = /wall|mur[oi]|paret|curtain|facciat|struct|strutt|pilastr|column|colonn|stair|scal[ae]|win(dow)?\b|finestr|door|port[ae]\b|railing|ringhier|parapett|floor|pavim|solai/i;
/** layer o testi che dicono «impianto» anche dentro un layer di muri */
const PAROLA_IMPIANTO = /impiant|uta\b|hvac|eqpm|equip|apparecch|mech|clima|condiz|ventil|fan\b|chiller|pompa|pump|fotovolt|pv\b|solar|antenn|camin|torrin/i;
/** layer che non disegnano l'involucro (sezioni, scale, ringhiere, serramenti, pannelli, apparecchiature, quote, testi) */
const NON_INVOLUCRO = /section|sezion|stair|scal[ae]|railing|ringhier|door|port[ae]\b|win(dow)?\b|finestr|panel|pannell|electr|elettr|\beq\b|furn|arred|anno|text|testo|dim|quot|grid|griglia|hatch|retin|symbol|simbol|tag\b/i;
/** Layer da usare per il contorno esterno dell'edificio: senza quelli di dettaglio (che allargano il contorno fuori dall'edificio). */
export function layerPerContorno(layers: string[]): string[] {
  const f = layers.filter((l) => !NON_INVOLUCRO.test(l) && !PAROLA_IMPIANTO.test(l));
  return f.length ? f : layers;
}
export function analizzaPianta(poli: PoliCad[], testi: TestoCad[], fattore: number): ElementoPianta[] {
  const chiuse = polilineeChiuse(poli).map((p) => ({ ...p, area: areaPoligono(p.punti) * fattore * fattore, c: baricentro(p.punti) }));
  // i più grandi prima: il genitore di un contorno è il più piccolo tra quelli più grandi che lo contengono
  const ord = chiuse.map((p, i) => ({ ...p, i })).sort((a, b) => b.area - a.area);
  const el: ElementoPianta[] = [];
  const doppio = (a: (typeof ord)[number], b: (typeof ord)[number]) => Math.abs(a.area - b.area) <= Math.max(0.05, a.area * 0.01) && Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) * fattore < 0.2;
  // Con migliaia di contorni (piante esplose dai blocchi) i confronti a tappeto costano decine di secondi: l'ingombro di
  // ogni contorno scarta subito quasi tutte le coppie, e «è una copia di uno più grande» si calcola una volta sola.
  const ing = ord.map((p) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of p.punti) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } return { x0, y0, x1, y1 }; });
  const nellIngombro = (i: number, x: number, y: number) => { const b = ing[i]!; return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; };
  // i contorni sono in ordine di area: una copia può stare solo tra i vicini con area quasi uguale
  const copie = ord.map((p, k) => { for (let j = k - 1; j >= 0; j--) { const g = ord[j]!; if (g.area - p.area > Math.max(0.05, g.area * 0.01)) break; if (doppio(g, p)) return true; } return false; });
  ord.forEach((p, k) => {
    let genitore: number | null = null;
    for (let j = k - 1; j >= 0; j--) {
      const g = ord[j]!;
      if (!nellIngombro(j, p.c[0], p.c[1])) continue; // fuori dall'ingombro: non può contenerlo
      if (doppio(g, p) || copie[j]) continue; // i doppioni non fanno da genitore
      if (el[j]?.ruolo === "ignora") continue; // nemmeno i contorni scartati (cornici, sezioni, pezzi di muro)
      if (!dentroPoligono(p.c, g.punti)) continue;
      const dentro = p.punti.filter((q) => dentroPoligono(q, g.punti)).length / p.punti.length;
      if (dentro >= 0.9) { genitore = j; break; }
    }
    const copia = copie[k]!;
    // testi dentro il contorno ma non dentro un contorno figlio (più piccolo che lo contiene)
    const testiMiei = testi.filter((t) => nellIngombro(k, t.x, t.y) && dentroPoligono([t.x, t.y], p.punti));
    const figli = testiMiei.length ? ord.slice(k + 1).filter((f) => !doppio(p, f) && f.area >= 0.2 && nellIngombro(k, f.c[0], f.c[1]) && dentroPoligono(f.c, p.punti)) : [];
    const miei = testiMiei.filter((t) => !figli.some((f) => dentroPoligono([t.x, t.y], f.punti)));
    const conAltezza = miei.map((t) => ({ t, h: altezzaDaTesto(t.testo) })).find((x) => x.h !== null);
    const testo = miei.map((t) => t.testo.replace(/\\[A-Za-z][^;]*;|[{}]/g, "").trim()).filter(Boolean).join(" · ").slice(0, 80);
    let ruolo: Ruolo = "corpo";
    // contorni minuscoli o sottilissimi senza un corpo intorno: tratti di un prospetto, retini, simboli. Non sono edifici.
    const xs = p.punti.map((q) => q[0]), ys = p.punti.map((q) => q[1]);
    const latoMin = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * fattore;
    const parteEdificio = PARTE_EDIFICIO.test(p.layer) && !PAROLA_IMPIANTO.test(p.layer) && !PAROLA_IMPIANTO.test(testo);
    const ruoloGenitore = genitore !== null ? el[genitore]?.ruolo : undefined;
    if (copia || p.area < 0.2) ruolo = "ignora";
    else if (genitore === null && (p.area < AREA_MINIMA_CORPO || latoMin < LATO_MINIMO_CORPO)) ruolo = "ignora";
    // apparecchiature fuori dall'edificio (a terra): non sono corpi dell'edificio né impianti sul tetto
    else if (genitore === null && PAROLA_IMPIANTO.test(p.layer)) ruolo = "ignora";
    // pilastri, strutture, quadri elettrici isolati fuori dall'edificio: non sono corpi alti come l'edificio
    else if (genitore === null && p.area < 50 && (parteEdificio || /electr|elettr|\beq\b|arred|furn|quadr/i.test(p.layer))) ruolo = "ignora";
    // pezzi dentro un impianto o un lucernario (pannelli, griglie, ventole della stessa macchina): fanno parte di quello
    // (Marco 04/12/2026: 2001 «impianti» dai dettagli delle apparecchiature con «Seleziona tutti» i layer)
    else if (ruoloGenitore === "impianto" || ruoloGenitore === "lucernario") ruolo = "ignora";
    // muri, solai, strutture, serramenti dentro un corpo: parti dell'edificio stesso, non corpi né impianti
    else if (genitore !== null && parteEdificio) ruolo = "ignora";
    else if (genitore !== null) {
      const g = ord[genitore]!;
      // dentro un corpo: lucernario, impianto sul tetto, oppure un pezzo dell'edificio stesso (muri, facciate continue,
      // pilastri, scale, porte e finestre dei modelli BIM) che non va sul tetto (Marco 04/12/2026: 222 «impianti» inventati
      // dai pezzi di muro e di facciata del layer 15-wall / 15-curtain wall)
      if (p.area / g.area < 0.4) ruolo = parolaLucernario.test(p.layer) || parolaLucernario.test(testo) ? "lucernario" : "impianto";
    }
    el.push({ id: k, layer: p.layer, punti: p.punti, area: p.area, genitore, ruolo, altezza: conAltezza?.h ?? null, testo });
  });
  limitaImpianti(el);
  return el;
}

/** Il modello tiene al massimo 200 parti: gli impianti proposti sono al massimo questi (i più grandi). */
export const MAX_IMPIANTI = 150;
/** Un layer che non dice «impianto» e dà più di tanti contorni piccoli (mediana sotto 2 m²) contiene dettagli (quadri, arredi, simboli), non macchine sul tetto. */
export const DETTAGLI_PER_LAYER = 100;

/**
 * Con «Seleziona tutti» i layer una pianta BIM dà migliaia di contorni piccoli (Marco 04/12/2026: 2001 impianti, import rifiutato).
 * Si tolgono i layer di soli dettagli e, se restano troppi impianti, si tengono i più grandi. Gli scartati restano nella tabella
 * su «Non importare» con il motivo: si possono riprendere a mano.
 */
export function limitaImpianti(el: ElementoPianta[]): void {
  const perLayer = new Map<string, ElementoPianta[]>();
  for (const e of el) if (e.ruolo === "impianto") { const l = perLayer.get(e.layer) ?? []; l.push(e); perLayer.set(e.layer, l); }
  for (const [layer, lista] of perLayer) {
    if (lista.length <= DETTAGLI_PER_LAYER || PAROLA_IMPIANTO.test(layer)) continue;
    const aree = lista.map((e) => e.area).sort((a, b) => a - b);
    if (aree[Math.floor(aree.length / 2)]! >= 2) continue;
    for (const e of lista) { e.ruolo = "ignora"; e.motivo = "dettagli"; }
  }
  const sopra = el.filter((e) => e.ruolo === "impianto" || e.ruolo === "lucernario").sort((a, b) => b.area - a.area);
  for (const e of sopra.slice(MAX_IMPIANTI)) { e.ruolo = "ignora"; e.motivo = "troppi"; }
}

export interface CorpoDaPianta { nome: string; impronta: P2[]; quotaBase: number; altezzaGronda: number; tipoTetto: "piano"; altezzaColmo: number; ruolo: "edificio" | "impianto" | "lucernario" }

/**
 * Corpi del modello dagli elementi scelti: i corpi partono da terra con la loro altezza (o quella predefinita),
 * impianti e lucernari stanno sopra il tetto del corpo che li contiene, con la loro altezza sopra il tetto.
 */
/** Oltre questa altezza un numero scritto accanto a un impianto o a un lucernario è una quota, non la sua altezza. */
export const ALTEZZA_MAX_SUL_TETTO = 8;

export function corpiDaPianta(el: ElementoPianta[], fattore: number, predefinite: { corpo: number; impianto: number; lucernario: number }): CorpoDaPianta[] {
  const scelti = el.filter((e) => e.ruolo !== "ignora");
  const quota = new Map<number, number>(); // quota del tetto per id
  const conta = { corpo: 0, impianto: 0, lucernario: 0 };
  const out: CorpoDaPianta[] = [];
  // prima i corpi (dal più grande), poi quello che sta sopra
  const ordine = [...scelti].sort((a, b) => (a.ruolo === "corpo" ? 0 : 1) - (b.ruolo === "corpo" ? 0 : 1) || b.area - a.area);
  for (const e of ordine) {
    const r = e.ruolo as Exclude<Ruolo, "ignora">;
    let h = e.altezza ?? predefinite[r];
    // il tetto su cui appoggia: il genitore più vicino già calcolato che è un corpo
    let base = 0;
    if (r !== "corpo") {
      let g = e.genitore; while (g !== null && !quota.has(g)) g = el.find((x) => x.id === g)?.genitore ?? null; base = g !== null ? quota.get(g)! : 0;
      // accanto a un impianto il disegno riporta di solito la quota a cui arriva («+47,00»), non la sua altezza:
      // oltre 8 m si legge come quota; se non torna con il tetto sotto vale l'altezza predefinita
      if (e.altezza !== null && e.altezza > ALTEZZA_MAX_SUL_TETTO) { const sopra = e.altezza - base; h = base > 0 && sopra > 0 && sopra <= ALTEZZA_MAX_SUL_TETTO ? sopra : predefinite[r]; }
    }
    quota.set(e.id, base + h);
    conta[r]++;
    const nome = r === "corpo" ? (e.testo && !altezzaDaTesto(e.testo) ? e.testo.slice(0, 40) : `Corpo ${conta.corpo}`) : r === "lucernario" ? `Lucernario ${conta.lucernario}` : `Impianto sul tetto ${conta.impianto}`;
    out.push({ nome, impronta: e.punti.map((p) => [p[0] * fattore, p[1] * fattore] as P2), quotaBase: base, altezzaGronda: h, tipoTetto: "piano", altezzaColmo: h, ruolo: r === "corpo" ? "edificio" : r });
  }
  return out;
}
