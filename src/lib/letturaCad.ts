/** Lettura comune di DXF e DWG: polilinee chiuse, layer, unità dichiarata e testi. Logica senza dipendenze dal browser. */
import { massimo, minimo } from "@/lib/estremi";
import { corpoSchema, type Corpo } from "@/calcoli/edificio/tipi";
import type { Unita } from "@/calcoli/importazione/scala";
import { type PoliCad, type TestoCad } from "@/calcoli/importazione/analisiPianta";
import { contorniDaTratti } from "@/calcoli/importazione/contorni";
import { nellaZona, visteDelDisegno, type Vista, type Zona } from "@/calcoli/importazione/viste";
import { contornoEsterno } from "@/calcoli/importazione/contornoEsterno";

/** Nome del layer finto che porta il contorno esterno ricavato dalle linee. */
export const LAYER_CONTORNO = "Contorno esterno delle linee";

/** Struttura comune alla lettura di DXF e DWG: unità, ingombro, layer e corpi da un layer. */
export interface LetturaCad {
  unita: Unita | null;
  dimensioni: number[];
  ingombro: (layer?: string) => number[];
  layers: string[];
  corpi: (layer: string) => Corpo[];
  /** polilinee chiuse di tutti i layer (per l'analisi della pianta) */
  poligoni: PoliCad[];
  /** testi del disegno (per leggere altezze e nomi) */
  testi: TestoCad[];
  /** nessun contorno chiuso nel disegno: i poligoni sono i contorni esterni dei layer, da controllare */
  approssimato?: boolean;
  /** tutte le linee del disegno (per l'anteprima e per il contorno esterno) */
  tratti: PoliCad[];
  /** i disegni separati trovati nel file (pianta, prospetti, particolari…): più di uno = scegliere quale usare */
  viste: Vista[];
  /** la stessa lettura, ma solo per la zona scelta */
  zona: (z: Zona) => LetturaCad;
  /** contorno esterno delle linee dei layer dati (muri a doppia linea, niente polilinee chiuse): da controllare */
  contorno: (layers: string[]) => PoliCad[];
}

/**
 * Tratti del disegno → lettura comune: polilinee chiuse, tratti (linee, archi, polilinee aperte) uniti in contorni chiusi;
 * se non si chiude niente, il contorno esterno di ogni layer (approssimato).
 */
export function letturaDaPolilinee(poli: PoliCad[], unita: Unita | null, prefisso = "DXF", testi: TestoCad[] = []): LetturaCad {
  const { chiusi, approssimati } = contorniDaTratti(poli);
  const approssimato = !chiusi.length && approssimati.length > 0;
  const chiuse = approssimato ? approssimati : chiusi;
  const ingombro = (layer?: string) => {
    const sel = chiuse.filter((p) => !layer || p.layer === layer);
    const xs = sel.flatMap((p) => p.punti.map((q) => q[0])), ys = sel.flatMap((p) => p.punti.map((q) => q[1]));
    return xs.length ? [massimo(xs) - minimo(xs), massimo(ys) - minimo(ys)] : [0, 0];
  };
  // prima i layer con polilinee chiuse (dove di solito c'è l'impronta), poi gli altri
  const conChiuse = [...new Set(chiuse.map((p) => p.layer))];
  const layers = [...conChiuse, ...[...new Set(poli.map((p) => p.layer))].filter((l) => !conChiuse.includes(l))];
  return {
    unita, dimensioni: ingombro(), ingombro, layers, poligoni: chiuse, testi, approssimato,
    tratti: poli, viste: visteDelDisegno(poli),
    zona: (z: Zona) => { const d = nellaZona(poli, testi, z); return letturaDaPolilinee(d.poli, unita, prefisso, d.testi); },
    contorno: (ls: string[]) => contornoEsterno(poli.filter((p) => ls.includes(p.layer))).map((punti) => ({ layer: LAYER_CONTORNO, punti, chiusa: true })),
    corpi: (layer: string) => chiuse.filter((p) => p.layer === layer).map((p, i) => corpoSchema.parse({ id: crypto.randomUUID(), nome: `${prefisso} ${i + 1}`, impronta: p.punti, quotaBase: 0, altezzaGronda: 0, tipoTetto: "piano", altezzaColmo: 0 })),
  };
}

