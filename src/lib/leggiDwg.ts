/**
 * Lettura dei DWG nel browser con LibreDWG (@mlightcad/libredwg-web, WebAssembly, licenza GPL-3.0):
 * la libreria si carica solo quando si apre un DWG. Dal disegno si prendono le polilinee chiuse
 * (impronte dei corpi), i layer e l'unità dichiarata ($INSUNITS), come per il DXF.
 */
import { risorsa } from "@/lib/base";
import { unitaDaInsunits, type Unita } from "@/calcoli/importazione/scala";

import type { PoliCad, TestoCad } from "@/calcoli/importazione/analisiPianta";
export type { PoliCad, TestoCad } from "@/calcoli/importazione/analisiPianta";

import { letturaDaPolilinee, type LetturaCad } from "@/lib/letturaCad";
import { spostaEntita, trattiDaEntita, type EntitaCad } from "@/calcoli/importazione/contorni";
export { letturaDaPolilinee, type LetturaCad } from "@/lib/letturaCad";

type Vertice = { x?: unknown; y?: unknown; point?: { x?: unknown; y?: unknown } };
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Polilinee (LWPOLYLINE e POLYLINE2D) dello spazio modello di un DWG convertito da LibreDWG. */
export function polilineeDaDatabase(db: { entities?: unknown[] }): PoliCad[] {
  const out: PoliCad[] = [];
  for (const raw of db.entities ?? []) {
    const e = raw as { type?: string; layer?: string; flag?: number; isInPaperSpace?: boolean; vertices?: Vertice[] };
    if (e.isInPaperSpace || (e.type !== "LWPOLYLINE" && e.type !== "POLYLINE2D") || !Array.isArray(e.vertices)) continue;
    const punti: [number, number][] = [];
    for (const v of e.vertices) {
      const x = numero(v.x) ?? numero(v.point?.x), y = numero(v.y) ?? numero(v.point?.y);
      if (x !== null && y !== null) punti.push([x, y]);
    }
    if (punti.length >= 2) out.push({ layer: e.layer || "0", punti, chiusa: ((e.flag ?? 0) & 1) === 1 });
  }
  return out;
}

/** Testi (TEXT e MTEXT) dello spazio modello di un DWG convertito da LibreDWG. */
export function testiDaDatabase(db: { entities?: unknown[] }): TestoCad[] {
  const out: TestoCad[] = [];
  for (const raw of db.entities ?? []) {
    const e = raw as { type?: string; layer?: string; isInPaperSpace?: boolean; text?: unknown; startPoint?: Vertice["point"]; insertionPoint?: Vertice["point"]; position?: Vertice["point"] };
    if (e.isInPaperSpace || (e.type !== "TEXT" && e.type !== "MTEXT") || typeof e.text !== "string") continue;
    const p = e.insertionPoint ?? e.startPoint ?? e.position, x = numero(p?.x), y = numero(p?.y);
    if (x !== null && y !== null) out.push({ layer: e.layer || "0", x, y, testo: e.text });
  }
  return out;
}

type DbDwg = { entities?: unknown[]; header?: { INSUNITS?: number }; tables?: Record<string, { entries?: unknown[] }>; blocks?: unknown };
type Libreria = { dwg_read_data: (c: ArrayBuffer, t: number) => number | undefined; convert: (p: number) => DbDwg; dwg_free: (p: number) => void };
/** Definizioni dei blocchi (per esplodere gli INSERT), comunque LibreDWG le restituisca. */
export function blocchiDaDatabase(db: DbDwg): Record<string, EntitaCad[]> {
  const out: Record<string, EntitaCad[]> = {};
  const voci = [...(db.tables?.["BLOCK_RECORD"]?.entries ?? []), ...(Array.isArray(db.blocks) ? db.blocks : Object.values((db.blocks ?? {}) as Record<string, unknown>))];
  for (const v of voci as { name?: string; entities?: EntitaCad[]; basePoint?: { x?: number; y?: number }; origin?: { x?: number; y?: number } }[]) {
    if (!v?.name || !Array.isArray(v.entities) || /^\*(model|paper)_space/i.test(v.name)) continue;
    const b = v.basePoint ?? v.origin, dx = -(b?.x ?? 0), dy = -(b?.y ?? 0);
    out[v.name] = dx || dy ? v.entities.map((e) => spostaEntita(e, dx, dy)) : v.entities;
  }
  return out;
}

let libreria: Promise<{ lib: Libreria; tipoDwg: number }> | null = null;

async function caricaLibreria(cartellaWasm?: string) {
  if (!libreria) {
    libreria = (async () => {
      const m = await import("@mlightcad/libredwg-web");
      // cartella senza barra finale: la libreria aggiunge "/libredwg-web.wasm"
      const cartella = (cartellaWasm ?? (typeof window !== "undefined" ? new URL(risorsa("wasm"), window.location.origin).href : "./node_modules/@mlightcad/libredwg-web/wasm")).replace(/\/+$/, "");
      const lib = (await m.LibreDwg.create(cartella)) as unknown as Libreria;
      return { lib, tipoDwg: Number(m.Dwg_File_Type.DWG) };
    })();
    libreria.catch(() => { libreria = null; });
  }
  return libreria;
}

/**
 * Il lettore DWG del browser si è fermato (memoria finita: «Aborted()», «out of memory»…). Il file va convertito
 * fuori dal browser (conversione esterna, `dwgLeggeroAutomatico`): chi importa lo fa da solo (Marco 04/12/2026,
 * pianta da meno di 40 MB che dava «Aborted(). Build with -sASSERTIONS for more info.»).
 */
export class DwgTroppoPesante extends Error {
  constructor(file: File) {
    super(`Questo DWG è troppo pesante per essere letto nel browser (${Math.round(file.size / 1048576)} MB). Caricalo in Dati edificio → «Documentazione del progetto» e premi «Converti»: quando è pronto, «Usa per l'edificio» apre la versione leggera. In alternativa, nel CAD salva solo la pianta che serve in un file nuovo con il comando MBLOCCO (WBLOCK).`);
    this.name = "DwgTroppoPesante";
  }
}
/** errore del lettore WebAssembly che vuol dire «non ce la faccio» (memoria finita o arresto del modulo) */
const fermoDelLettore = (e: unknown) => (typeof WebAssembly !== "undefined" && e instanceof WebAssembly.RuntimeError) || /memory|memoria|alloc|abort/i.test(String((e as Error)?.message ?? e));
/** un arresto del lettore su un file piccolo vuol dire file danneggiato o versione non supportata, non memoria finita */
const DWG_GRANDE = 8 * 1024 * 1024;
const troppoPesante = (e: unknown, file: File) => /memory|memoria|alloc/i.test(String((e as Error)?.message ?? e)) || (fermoDelLettore(e) && file.size > DWG_GRANDE);

/** Tutte le linee e i testi dello spazio modello di un DWG, con l'unità dichiarata (per la pianta e per i prospetti). */
export async function trattiDWG(file: File, cartellaWasm?: string): Promise<{ tratti: PoliCad[]; testi: TestoCad[]; unita: Unita | null }> {
  if (file.size > 500 * 1024 * 1024) throw new Error("DWG oltre 500 MB.");
  let lettore: { lib: Libreria; tipoDwg: number };
  try { lettore = await caricaLibreria(cartellaWasm); } catch { throw new Error("Lettore DWG non disponibile in questo momento: riprova, oppure salva il disegno come DXF."); }
  let ptr: number | undefined;
  try { ptr = lettore.lib.dwg_read_data(await file.arrayBuffer(), lettore.tipoDwg); }
  catch (e) {
    // il lettore DWG del browser non ha memoria per i disegni molto pesanti (provato con una pianta da 93 MB; anche sotto 40 MB può fermarsi con «Aborted()»)
    if (fermoDelLettore(e)) libreria = null;
    if (troppoPesante(e, file)) throw new DwgTroppoPesante(file);
    throw new Error("DWG non leggibile (versione non supportata o file danneggiato): salvalo come DXF dal CAD.");
  }
  if (ptr === undefined || ptr === 0) throw new Error("DWG non leggibile (versione non supportata o file danneggiato): salvalo come DXF dal CAD.");
  try {
    let db: DbDwg;
    try { db = lettore.lib.convert(ptr); } catch (e) { if (fermoDelLettore(e)) libreria = null; if (troppoPesante(e, file)) throw new DwgTroppoPesante(file); throw e; }
    // tutte le linee del disegno: polilinee, linee, archi, cerchi, spline, blocchi (non solo polilinee chiuse)
    const tratti = trattiDaEntita((db.entities ?? []) as EntitaCad[], blocchiDaDatabase(db));
    if (!tratti.length) throw new Error("Nel DWG non ci sono linee nello spazio modello: forse il disegno è solo nello spazio carta. Prova a salvarlo di nuovo dal CAD, oppure importa il PDF della pianta.");
    return { tratti, testi: testiDaDatabase(db), unita: unitaDaInsunits(db.header?.INSUNITS) };
  } finally {
    try { lettore.lib.dwg_free(ptr); } catch { /* memoria già liberata */ }
  }
}

/** Legge un DWG (AutoCAD R14–2018 e successivi supportati da LibreDWG). */
export async function leggiDWG(file: File, cartellaWasm?: string): Promise<LetturaCad> {
  const { tratti, testi, unita } = await trattiDWG(file, cartellaWasm);
  return letturaDaPolilinee(tratti, unita, "DWG", testi);
}
