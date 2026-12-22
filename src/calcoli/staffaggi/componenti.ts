/**
 * Codici OBO dei materiali: canali dalla lettura dedicata (public/dati/obo-canali.json: peso e carichi ammessi), il resto dal
 * catalogo dei sistemi portacavi (public/dati/obo-staffaggi.json). Se l'articolo non è certo il codice resta vuoto. Logica pura.
 */
import type { VoceDistinta } from "./sistemi";

export type Finitura = "FS" | "FT" | "A2" | "A4";
export const FINITURE: Record<Finitura, string> = { FS: "Zincato (FS), supporti FT", FT: "Zincato a caldo (FT)", A2: "Acciaio inox A2", A4: "Acciaio inox A4" };
/** Serie di canali indicate da Marco (22/12/2026). GRM è la passerella a filo: la zincatura elettrolitica «G» sta sotto la finitura FS. */
export const SERIE_CANALI = ["RKSM", "MKSM", "MKSMU", "MKS", "MKSU", "SKSM", "SKSMU", "SKS", "SKSU", "GRM"] as const;
/** Profilati, mensole e distanziali non esistono sendzimir: con le passerelle FS si usano zincati a caldo. */
export const finituraSupporti = (f: string | undefined): string => (!f || f === "FS" ? "FT" : f);

/** Articolo del catalogo appiattito: codice e tipo OBO («TR M10 1M G»). */
export interface ArticoloCatalogo { codice: string; tipo: string; nome: string }
/** Canale OBO con peso (kg/m) e carichi ammessi { interasse m: kN/m } dalla scheda tecnica (public/dati/obo-canali.json). */
export interface Canale { codice: string; serie: string; tipo: string | null; nome: string; altezza: number | null; larghezza: number | null; lunghezza: number | null; finitura: string; variante: string | null; peso: number | null; carichi: Record<string, number>; url: string; scheda: string | null; foto: string | null; disegno: string | null; stp: string | null; rfa: string | null }
export interface CatalogoStaffaggi { articoli: ArticoloCatalogo[]; aggiornato: string | null; canali?: Canale[] | undefined; supporti?: Supporto[] | undefined; mensole?: MensolaCatalogo[] | undefined; /** US senza piastra, per i traversi */ profili?: ProfiloCatalogo[] | undefined; tasselli?: TasselloObo[] | undefined }
/** Ancorante a espansione FAZ II Plus venduto da OBO (public/dati/obo-tasselli.json). `spessore`: massimo da fissare (mm); `corto`: versione K. */
export interface TasselloObo { codice: string; tipo: string; finitura: string; d: number; lunghezza: number; spessore: number; corto: boolean; url: string }
/** Tassello che serve nel punto: misura scelta dal calcolo (null = il calcestruzzo non basta) e nome del prodotto scritto da chi progetta. */
export interface TasselloServe { d: number | null; nome: string }
/** Il più corto con posa piena che fissa una piastra da 10 mm: zincato con i materiali zincati, inox A4 con quelli inox. M8 non è qualificato C2. */
export function trovaTassello(d: number, finitura: string, tasselli: TasselloObo[] | undefined): TasselloObo | null {
  const f = /^A[24]$/.test(finitura) ? "A4" : "G";
  return d < 10 ? null : (tasselli ?? []).filter((t) => t.d === d && t.finitura === f && !t.corto && t.spessore >= 10).sort((a, b) => a.lunghezza - b.lunghezza)[0] ?? null;
}
/** Supporto US o IS con piastra di testa e mensola: solo le misure presenti a catalogo (public/dati/obo-supporti.json). */
export interface Supporto { codice: string; serie: "US3K" | "US5K" | "US7K" | "IS8K"; lunghezza: number; finitura: string; tipo: string }
export interface ProfiloCatalogo { codice: string; serie: string; lunghezza: number; finitura: string; tipo: string }
export interface MensolaCatalogo { codice: string; serie: string; lunghezza: number; finitura: string; tipo: string; peso: number | null }

/** Il canale scelto: stessa serie e misure; finitura richiesta, poi la più comune; mai le varianti colorate. */
export function trovaCanale(p: { serie: string; larghezza: number; altezza: number }, finitura: string, canali: Canale[] | undefined): Canale | null {
  const c = (canali ?? []).filter((x) => x.serie === p.serie && x.larghezza === p.larghezza && x.altezza === p.altezza && !x.variante);
  return c.find((x) => x.finitura === finitura) ?? null;
}

const norm = (t: string) => t.toUpperCase().replace(/[\s.]+/g, "");
const LUNGHE = [200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 6000];
/** Tipi OBO possibili per il componente, dal più adatto, con la lunghezza di vendita: ricerca per tipo esatto, mai per somiglianza. */
function candidati(c: { ruolo: string; tipo?: string | undefined; lunghezza?: number | undefined }, fin: string): { tipo: string; barra?: number }[] {
  const t = c.tipo ?? "", f = finituraSupporti(fin), L = c.lunghezza ?? 0;
  if (c.ruolo === "asta") return [1000, 2000, 3000].filter((b) => b >= L).map((b) => ({ tipo: `TR ${t} ${b / 1000}M ${f === "FT" ? "G" : f}`, barra: b }));
  if (c.ruolo === "distanziale" || c.ruolo === "angolare") return [{ tipo: `${t} ${f}` }];
  if (c.ruolo === "profilato" && /^MSL?\d{4}$/.test(t)) {
    // il pezzo della misura giusta se c'è, altrimenti la barra da tagliare
    const barre = L ? [...LUNGHE.filter((b) => b === L), ...[3000, 6000].filter((b) => b > L)] : [3000];
    return barre.flatMap((b) => [t, ...(t === "MS4141" ? ["MSL4141"] : [])].map((x) => ({ tipo: `${x}P${String(b).padStart(4, "0")}${fin || "FS"}`, barra: b })));
  }
  return [];
}
/** Articolo OBO del componente (o null: resta «da assegnare»). `barra` = lunghezza di vendita (mm), se il pezzo si taglia. */
export function trovaArticolo(c: { ruolo: string; tipo?: string | undefined; lunghezza?: number | undefined }, finitura: string, cat: CatalogoStaffaggi): { codice: string; nome: string; barra?: number | undefined } | null {
  for (const k of candidati(c, finitura)) { const n = norm(k.tipo), a = cat.articoli.find((x) => norm(x.tipo) === n); if (a) return { codice: a.codice, nome: a.tipo, barra: k.barra }; }
  const us = c.ruolo === "profilato" ? /^US([357])$/.exec(c.tipo ?? "") : null;
  if (us && c.lunghezza) { const p = (cat.profili ?? []).filter((x) => x.serie === c.tipo && x.finitura === finituraSupporti(finitura) && x.lunghezza >= c.lunghezza!).sort((a, b) => a.lunghezza - b.lunghezza)[0]; if (p) return { codice: p.codice, nome: p.tipo, barra: p.lunghezza }; }
  return null;
}

/** `ordine`: pezzi da ordinare quando si tagliano da barre (null = non si sa); se manca vale il totale. */
export interface RigaDistinta extends VoceDistinta { codiceObo: string | null; nomeCatalogo?: string | undefined; ordine?: number | null | undefined }
export const daOrdinare = (r: RigaDistinta): number | null => (r.ordine === undefined ? Math.ceil(r.totale) : r.ordine);
/** Legge public/dati/obo-supporti.json: tipo «US 5 K 50 FT» con la lunghezza in mm accanto; mensola «AW 30 41 FT» = 410 mm. */
export function supportiDaJson(j: unknown): { supporti: Supporto[]; mensole: MensolaCatalogo[]; profili: ProfiloCatalogo[] } {
  const a = (j as { articoli?: { codice: string; tipo?: string; valori?: string[]; peso?: number }[] } | null)?.articoli ?? [], supporti: Supporto[] = [], mensole: MensolaCatalogo[] = [], profili: ProfiloCatalogo[] = [];
  for (const x of a) {
    const t = (x.tipo ?? "").trim().replace(/\s+/g, " "), fin = /\b(FS|FT|A2|A4)\b/.exec(t)?.[1];
    if (!fin || /\bSO|FTK|RAL|\bSW\b/i.test(t)) continue;
    const u = /^US ?([357]) (\d+) (?:FS|FT|A2|A4)$/.exec(t), s = /^(US|IS) ?([3578]) ?K ?(\d+)/.exec(t), m = /^(AW|AS|MWA) ?(\d{2}) ?(\d{2,3}) (?:FS|FT|A2|A4)$/.exec(t);
    if (s) { const L = Number(x.valori?.[1]) || Number(s[3]) * 10; supporti.push({ codice: x.codice, serie: `${s[1]}${s[2]}K` as Supporto["serie"], lunghezza: L, finitura: fin, tipo: t }); }
    else if (u) profili.push({ codice: x.codice, serie: `US${u[1]}`, lunghezza: Number(x.valori?.[1]) || Number(u[2]) * 10, finitura: fin, tipo: t });
    else if (m) mensole.push({ codice: x.codice, serie: `${m[1]} ${m[2]}`, lunghezza: Number(m[3]) * 10, finitura: fin, tipo: t, peso: x.peso ?? null });
  }
  return { supporti, mensole, profili };
}

/** Aggiunge i codici OBO alle voci. `tassello`: misura dal calcolo; se chi progetta ha scritto un altro prodotto il codice OBO non si mette. */
export function conCodici(voci: VoceDistinta[], finitura: string, cat: CatalogoStaffaggi, tassello?: TasselloServe): RigaDistinta[] {
  const f = finituraSupporti(finitura);
  return voci.map((v) => {
    if (v.ruolo === "tassello") {
      const altro = !!tassello?.nome && !/\bFAZ\b/i.test(tassello.nome), t = tassello?.d && !altro ? trovaTassello(tassello.d, finitura, cat.tasselli) : null;
      if (t) return { ...v, descrizione: `Tassello ${t.tipo} M${t.d} L ${t.lunghezza} mm, categoria sismica C2`, codiceObo: t.codice };
      return { ...v, descrizione: altro ? `Tassello ${tassello.nome}${tassello.d ? ` M${tassello.d}` : ""}` : tassello?.d ? `Tassello M${tassello.d} per calcestruzzo, categoria sismica C2` : v.descrizione, codiceObo: null };
    }
    if (v.codice) return { ...v, codiceObo: v.codice, nomeCatalogo: cat.canali?.find((c) => c.codice === v.codice)?.nome };
    const p = v.ruolo === "supporto" ? cat.supporti?.find((s) => s.serie === v.tipo && s.lunghezza === v.lunghezza && s.finitura === f) : v.ruolo === "mensola" ? cat.mensole?.find((m) => m.serie === v.tipo && m.lunghezza === v.lunghezza && m.finitura === f) : undefined;
    if (p) return { ...v, codiceObo: p.codice, nomeCatalogo: p.tipo };
    const a = trovaArticolo(v, finitura || "FS", cat);
    if (!a) return { ...v, codiceObo: null };
    const ordine = a.barra ? (v.lunghezza ? Math.ceil(Math.ceil(v.totale) / Math.floor(a.barra / v.lunghezza)) : null) : undefined;
    return { ...v, codiceObo: a.codice, nomeCatalogo: a.nome, ordine };
  });
}

/** Catalogo appiattito dal JSON del lettore (prodotti con varianti). */
export function catalogoDaJson(j: unknown): CatalogoStaffaggi {
  const d = j as { aggiornato?: string; catalogo?: { codice: string; nome: string; varianti?: { codice: string; tipo: string }[] }[] } | null, visti = new Map<string, ArticoloCatalogo>();
  for (const p of d?.catalogo ?? []) for (const v of p.varianti ?? []) if (v.tipo && !visti.has(v.codice)) visti.set(v.codice, { codice: v.codice, tipo: v.tipo, nome: p.nome });
  return { articoli: [...visti.values()], aggiornato: d?.aggiornato ?? null };
}
