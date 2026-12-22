/**
 * Codici OBO dei materiali: canali dalla lettura dedicata (public/dati/obo-canali.json: peso e carichi ammessi), il resto dal
 * catalogo dei sistemi portacavi (public/dati/obo-staffaggi.json). Se l'articolo non è certo il codice resta vuoto. Logica pura.
 */
import type { VoceDistinta } from "./sistemi";

export type Finitura = "FS" | "FT" | "A2" | "A4";
export const FINITURE: Record<Finitura, string> = { FS: "Zincato sendzimir (FS)", FT: "Zincato a caldo (FT)", A2: "Acciaio inox A2", A4: "Acciaio inox A4" };
/** Serie di canali indicate da Marco (22/12/2026). */
export const SERIE_CANALI = ["RKSM", "MKSM", "MKSMU", "MKS", "MKSU", "SKSM", "SKSMU", "SKS", "SKSU"] as const;
export const BARRA_PROFILATO = 3000; // mm, barra commerciale dei profilati MS

/** Articolo del catalogo appiattito: prodotto o variante, con il testo per la ricerca. */
export interface ArticoloCatalogo { codice: string; nome: string; testo: string; dati: Record<string, string>; url?: string | undefined }
/** Canale OBO con peso (kg/m) e carichi ammessi { interasse m: kN/m } dalla scheda tecnica (public/dati/obo-canali.json). */
export interface Canale { codice: string; serie: string; tipo: string | null; nome: string; altezza: number | null; larghezza: number | null; lunghezza: number | null; finitura: string; variante: string | null; peso: number | null; carichi: Record<string, number>; url: string; scheda: string | null; foto: string | null; disegno: string | null; stp: string | null; rfa: string | null }
export interface CatalogoStaffaggi { articoli: ArticoloCatalogo[]; aggiornato: string | null; canali?: Canale[] | undefined; supporti?: Supporto[] | undefined; mensole?: MensolaCatalogo[] | undefined }
/** Supporto US o IS con piastra di testa e mensola: solo le misure presenti a catalogo (public/dati/obo-supporti.json). */
export interface Supporto { codice: string; serie: "US3K" | "US5K" | "US7K" | "IS8K"; lunghezza: number; finitura: string; tipo: string }
export interface MensolaCatalogo { codice: string; serie: string; lunghezza: number; finitura: string; tipo: string; peso: number | null }

/** Il canale scelto: stessa serie e misure; finitura richiesta, poi la più comune; mai le varianti colorate. */
export function trovaCanale(p: { serie: string; larghezza: number; altezza: number }, finitura: string, canali: Canale[] | undefined): Canale | null {
  const c = (canali ?? []).filter((x) => x.serie === p.serie && x.larghezza === p.larghezza && x.altezza === p.altezza && !x.variante);
  return c.find((x) => x.finitura === finitura) ?? null;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
/** La finitura compare nel testo dell'articolo? (FS, FT, A2/VA4301, A4/VA4571) */
export function finituraArticolo(a: ArticoloCatalogo): Finitura | null {
  const t = ` ${norm(a.testo)} `;
  if (/\b(a4|va ?4571|1\.4571|1\.4404)\b/.test(t)) return "A4";
  if (/\b(a2|va ?4301|1\.4301)\b/.test(t)) return "A2";
  if (/\bft\b|hot-dip|hot dip|tauchfeuer/.test(t)) return "FT";
  if (/\bfs\b|strip galvani|pre-galvani|bandverzinkt|\bdd\b/.test(t)) return "FS";
  return null;
}
/** Numeri presenti nel testo (per larghezze, altezze e lunghezze). */
const numeri = (s: string) => new Set((s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", "."))));

/** Regole di ricerca nel catalogo per ruolo del componente. */
function regola(r: { ruolo: string; tipo?: string | undefined; lunghezza?: number | undefined }): { parole: RegExp[]; numeri: number[] } | null {
  const prof = (r.tipo ?? "").replace("MSL", "MSL ").replace("MS", "MS ").replace("  ", " ").trim(); // "MS 4141"
  const p = r.tipo?.split("|") ?? [];
  switch (r.ruolo) {
    case "profilato": return { parole: [/profile rail|profilschiene|rail/i, new RegExp(prof.replace(" ", " ?"), "i")], numeri: [] };
    case "supporto": return { parole: [/support|stiel|bracket/i, new RegExp((r.tipo ?? "").replace(/^(US|IS)(\d)K$/, "$1 ?$2 ?K"), "i")], numeri: r.lunghezza ? [r.lunghezza] : [] };
    case "asta": return { parole: [/threaded rod|gewindestange/i, new RegExp(`\\b${r.tipo}\\b`, "i")], numeri: [] };
    case "distanziale": return { parole: [new RegExp((r.tipo ?? "DSK").replace(" ", " ?"), "i")], numeri: [] };
    case "mensola": return { parole: [/bracket|ausleger|console/i, new RegExp((r.tipo ?? "").replace(" ", " ?"), "i")], numeri: r.lunghezza ? [r.lunghezza] : [] };
    case "attacco-soffitto": return { parole: [/ceiling|deckenbefestig|ceiling plate|ceiling bracket/i], numeri: [] };
    case "piastra-base": return { parole: [/base plate|foot plate|fußplatte|floor plate/i], numeri: [] };
    case "angolare": return { parole: [/angle|winkel|connector|gms/i, new RegExp((r.tipo ?? "GMS").replace(/ /g, " ?"), "i")], numeri: [] };
    case "dado-vite": return { parole: [/slot nut|sliding nut|gleitmutter|rail nut/i], numeri: [10] };
    case "tappo": return { parole: [/end cap|cover cap|endkappe/i], numeri: [] };
    case "passerella": return { parole: [/cable tray|mesh cable tray|cable ladder|gitterrinne|kabelrinne|kabelleiter/i, new RegExp(p[0] === "GR-Magic" ? "gr|magic|mesh" : p[0] === "SL" ? "\\bsl|ladder" : `\\b${p[0]}`, "i")], numeri: [Number(p[1]), Number(p[2])].filter(Boolean) };
    case "giunto": return { parole: [/connector|coupler|verbinder|joint/i, new RegExp(`\\b${p[0] === "GR-Magic" ? "gr" : p[0]}`, "i")], numeri: [Number(p[2])].filter(Boolean) };
    case "coperchio": return { parole: [/cover|deckel/i], numeri: [Number(p[1])].filter(Boolean) };
    default: return null;
  }
}

/** Codice OBO dell'articolo che corrisponde al componente (o null se il catalogo non lo trova con certezza). */
export function trovaArticolo(c: { ruolo: string; tipo?: string | undefined; lunghezza?: number | undefined }, finitura: Finitura, cat: CatalogoStaffaggi): ArticoloCatalogo | null {
  const r = regola(c);
  if (!r || !cat.articoli.length) return null;
  let migliore: ArticoloCatalogo | null = null, punti = -1;
  for (const a of cat.articoli) {
    if (!r.parole.every((re) => re.test(`${a.nome} ${a.testo}`))) continue;
    const nn = numeri(a.testo);
    if (!r.numeri.every((n) => nn.has(n))) continue;
    const f = finituraArticolo(a);
    if (f && f !== finitura) continue;
    const p = (f === finitura ? 2 : 0) + (c.ruolo === "profilato" && nn.has(BARRA_PROFILATO) ? 1 : 0);
    if (p > punti) { punti = p; migliore = a; }
  }
  return migliore;
}

export interface RigaDistinta extends VoceDistinta { codiceObo: string | null; nomeCatalogo?: string | undefined }
/** Legge public/dati/obo-supporti.json: tipo «US 5 K 50 FT», lunghezza dall'indirizzo dell'articolo; mensola «AW 30 41 FT» = 410 mm. */
export function supportiDaJson(j: unknown): { supporti: Supporto[]; mensole: MensolaCatalogo[] } {
  const a = (j as { articoli?: { codice: string; tipo?: string; url?: string; peso?: number }[] } | null)?.articoli ?? [], supporti: Supporto[] = [], mensole: MensolaCatalogo[] = [];
  for (const x of a) {
    const t = (x.tipo ?? "").trim().replace(/\s+/g, " "), fin = /\b(FS|FT|A2|A4)\b/.exec(t)?.[1];
    if (!fin || /SOMY|FTK|RAL|\bSW\b/i.test(t)) continue;
    const s = /^(US|IS) ?([3578]) ?K ?(\d+)/.exec(t), m = /^(AW|AS|MWA) ?(\d{2}) ?(\d{2,3}) (?:FS|FT|A2|A4)$/.exec(t);
    if (s) { const L = Number(/-support-(?:(?:ft|fs|a2|a4)-)?(\d{3,4})(?=-)/.exec(x.url ?? "")?.[1] ?? 0) || Number(s[3]) * 10; supporti.push({ codice: x.codice, serie: `${s[1]}${s[2]}K` as Supporto["serie"], lunghezza: L, finitura: fin, tipo: t }); }
    else if (m) mensole.push({ codice: x.codice, serie: `${m[1]} ${m[2]}`, lunghezza: Number(m[3]) * 10, finitura: fin, tipo: t, peso: x.peso ?? null });
  }
  return { supporti, mensole };
}

/** Aggiunge i codici OBO alle voci; il tassello lo sceglie chi progetta. */
export function conCodici(voci: VoceDistinta[], finitura: string, cat: CatalogoStaffaggi): RigaDistinta[] {
  return voci.map((v) => {
    if (v.codice) return { ...v, codiceObo: v.codice, nomeCatalogo: cat.canali?.find((c) => c.codice === v.codice)?.nome };
    if (v.ruolo === "tassello" || v.ruolo === "passerella") return { ...v, codiceObo: null };
    const p = v.ruolo === "supporto" ? cat.supporti?.find((s) => s.serie === v.tipo && s.lunghezza === v.lunghezza && s.finitura === finitura) : v.ruolo === "mensola" ? cat.mensole?.find((m) => m.serie === v.tipo && m.lunghezza === v.lunghezza && m.finitura === finitura) : undefined;
    if (p) return { ...v, codiceObo: p.codice, nomeCatalogo: p.tipo };
    const a = trovaArticolo({ ruolo: v.ruolo, tipo: v.tipo, lunghezza: v.lunghezza }, (finitura || "FS") as Finitura, cat);
    return { ...v, codiceObo: a?.codice ?? null, nomeCatalogo: a?.nome };
  });
}

/** Catalogo appiattito dal JSON del lettore (prodotti con varianti). */
export function catalogoDaJson(j: unknown): CatalogoStaffaggi {
  const d = j as { aggiornato?: string; catalogo?: { codice: string; nome: string; url?: string; datiTecnici?: Record<string, string>; varianti?: { codice: string; tipo: string; valori: string[] }[] }[] } | null;
  const articoli: ArticoloCatalogo[] = [];
  for (const p of d?.catalogo ?? []) {
    const dati = p.datiTecnici ?? {};
    const base = `${p.nome} ${Object.entries(dati).map(([k, v]) => `${k} ${v}`).join(" ")}`;
    if (p.varianti?.length) for (const v of p.varianti) articoli.push({ codice: v.codice, nome: p.nome, testo: `${p.nome} ${v.tipo} ${v.valori.join(" ")}`, dati: v.codice === p.codice ? dati : {}, url: p.url });
    if (!p.varianti?.some((v) => v.codice === p.codice)) articoli.push({ codice: p.codice, nome: p.nome, testo: base, dati, url: p.url });
  }
  return { articoli, aggiornato: d?.aggiornato ?? null };
}
