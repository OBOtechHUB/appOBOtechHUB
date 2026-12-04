/** Lettura comune di DXF e DWG: polilinee chiuse, layer, unità dichiarata e testi. Logica senza dipendenze dal browser. */
import { massimo, minimo } from "@/lib/estremi";
import { corpoSchema, type Corpo } from "@/calcoli/edificio/tipi";
import { UNITA, type Unita } from "@/calcoli/importazione/scala";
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


/**
 * Più disegni in file separati (planimetria + prospetti, Marco 04/12/2026) → una lettura sola, come se fossero
 * affiancati nello stesso file: il primo resta dov'è, gli altri si mettono a destra, staccati, nella stessa unità
 * del primo. Così valgono la scelta della pianta e le altezze dai prospetti già fatte per i file con più disegni.
 */
/**
 * I disegni veri di un file, senza le briciole lontane: si guarda dove sta il 98 % dei vertici (più un margine),
 * e lì dentro si cercano le viste. Se un oggetto è rimasto a chilometri dal disegno non conta.
 */
function vistePulite(tratti: PoliCad[]): Vista[] {
  let cur = tratti;
  // se un oggetto lontanissimo rende ogni disegno «una briciola», si tolgono via via gli estremi (2 % dei vertici per lato) e si riprova
  for (let giro = 0; giro < 8 && cur.length; giro++) {
    const v = visteDelDisegno(cur);
    if (v.length) return v;
    const xs: number[] = [], ys: number[] = [];
    for (const p of cur) for (const q of p.punti) { xs.push(q[0]); ys.push(q[1]); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (w: number[], f: number) => w[Math.min(w.length - 1, Math.max(0, Math.round((w.length - 1) * f)))]!;
    const z = { x0: q(xs, 0.02), x1: q(xs, 0.98), y0: q(ys, 0.02), y1: q(ys, 0.98) };
    const meno = cur.filter((p) => p.punti.every((c) => c[0] >= z.x0 && c[0] <= z.x1 && c[1] >= z.y0 && c[1] <= z.y1));
    if (!meno.length || meno.length === cur.length) break;
    cur = meno;
  }
  const ax = cur.flatMap((p) => p.punti.map((c) => c[0])), ay = cur.flatMap((p) => p.punti.map((c) => c[1]));
  return [{ x0: minimo(ax), x1: massimo(ax), y0: minimo(ay), y1: massimo(ay), tratti: cur.length }];
}

export function unisciLetture(letture: LetturaCad[], prefisso = "DXF", nomi: string[] = []): LetturaCad {
  if (letture.length === 1) return letture[0]!;
  const metri = (u: Unita | null) => UNITA.find((x) => x.id === u)?.metri ?? null;
  const base = letture[0]!, mBase = metri(base.unita);
  const poli: PoliCad[] = [], testi: TestoCad[] = [], viste: Vista[] = [];
  let xLibero: number | null = null;
  for (const [n, l] of letture.entries()) {
    const m = metri(l.unita), k = mBase && m ? m / mBase : 1;
    if (!l.tratti.length) continue;
    // i disegni veri di questo file (senza le briciole lontane: simboli, scritte isolate, oggetti dimenticati a chilometri),
    // così i file si affiancano vicini e ognuno resta un disegno riconoscibile (Marco 04/12/2026: con le briciole i disegni
    // finivano a chilometri l'uno dall'altro e la pianta non si poteva più scegliere)
    // un disegno per file (Marco 04/12/2026: «con i 5 file separati sembrava meglio»): quello con più linee, che contiene
    // le altre parti che lo toccano; i pezzetti staccati (particolari, simboli, scritte) restano fuori
    const tutte = vistePulite(l.tratti), prima = tutte[0]!;
    const vicino = (v: Vista) => v.x0 <= prima.x1 + (prima.x1 - prima.x0) * 0.05 && v.x1 >= prima.x0 - (prima.x1 - prima.x0) * 0.05 && v.y0 <= prima.y1 + (prima.y1 - prima.y0) * 0.05 && v.y1 >= prima.y0 - (prima.y1 - prima.y0) * 0.05;
    const unite = tutte.filter(vicino);
    const sue: Vista[] = [{ x0: Math.min(...unite.map((v) => v.x0)), x1: Math.max(...unite.map((v) => v.x1)), y0: Math.min(...unite.map((v) => v.y0)), y1: Math.max(...unite.map((v) => v.y1)), tratti: unite.reduce((s, v) => s + v.tratti, 0), ...(nomi[n] ? { nome: nomi[n] } : {}) }];
    // ogni disegno si mette accanto al precedente (anche i disegni dello stesso file): niente vuoti di chilometri
    for (const v of sue) {
      const dentro = (x: number, y: number) => x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1;
      // la y resta quella del file: nelle sezioni lo zero del disegno è di solito la quota del terreno (serve per le altezze)
      // la pianta invece (primo file) parte da y = 0: le sue coordinate possono essere quelle della mappa, a chilometri
      const dx: number = xLibero === null ? -v.x0 * k : xLibero - v.x0 * k, dy = l === base ? -v.y0 * k : 0;
      for (const p of l.tratti) if (dentro(p.punti[0]![0], p.punti[0]![1])) poli.push({ ...p, punti: p.punti.map((q) => [q[0] * k + dx, q[1] * k + dy] as [number, number]) });
      for (const t of l.testi) if (dentro(t.x, t.y)) testi.push({ ...t, x: t.x * k + dx, y: t.y * k + dy });
      viste.push({ ...v, x0: v.x0 * k + dx, x1: v.x1 * k + dx, y0: v.y0 * k + dy, y1: v.y1 * k + dy });
      xLibero = v.x1 * k + dx + Math.max(v.x1 - v.x0, v.y1 - v.y0) * k * 0.15;
    }
  }
  // le viste sono quelle dei singoli file (la pianta per prima), non si ricalcolano sull'insieme
  return { ...letturaDaPolilinee(poli, base.unita, prefisso, testi), viste };
}
