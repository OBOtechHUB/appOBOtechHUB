/**
 * Lettura di un riquadro vettoriale (Mapbox Vector Tile, protobuf): strati, proprietà e geometrie.
 * Logica pura, nessuna dipendenza. Specifica: https://github.com/mapbox/vector-tile-spec (versione 2).
 */
import { varint } from "./pmtiles";

export type ValoreMvt = string | number | boolean;
export interface ElementoMvt {
  id: number | null;
  /** 1 punto, 2 linea, 3 poligono */
  tipo: number;
  proprieta: Record<string, ValoreMvt>;
  /** anelli (o linee) in unità del riquadro; nei poligoni il primo punto non è ripetuto in fondo */
  anelli: [number, number][][];
}
export interface StratoMvt { nome: string; estensione: number; elementi: ElementoMvt[] }

interface Campo { n: number; tipo: number; v: number; b: Uint8Array | null }

/** Scorre i campi di un messaggio protobuf. */
function campi(b: Uint8Array): Campo[] {
  const out: Campo[] = [], p = { i: 0 };
  const vista = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (p.i < b.length) {
    const chiave = varint(b, p), n = Math.floor(chiave / 8), tipo = chiave % 8;
    if (tipo === 0) out.push({ n, tipo, v: varint(b, p), b: null });
    else if (tipo === 2) { const l = varint(b, p); if (p.i + l > b.length) throw new Error("Riquadro vettoriale interrotto."); out.push({ n, tipo, v: 0, b: b.subarray(p.i, p.i + l) }); p.i += l; }
    else if (tipo === 5) { if (p.i + 4 > b.length) throw new Error("Riquadro vettoriale interrotto."); out.push({ n, tipo, v: vista.getFloat32(p.i, true), b: null }); p.i += 4; }
    else if (tipo === 1) { if (p.i + 8 > b.length) throw new Error("Riquadro vettoriale interrotto."); out.push({ n, tipo, v: vista.getFloat64(p.i, true), b: null }); p.i += 8; }
    else throw new Error(`Riquadro vettoriale: tipo di campo ${tipo} non previsto.`);
  }
  return out;
}

const testo = (b: Uint8Array) => new TextDecoder().decode(b);
/** numeri "a zig-zag": 0, -1, 1, -2… */
const zigzag = (v: number) => (v % 2 === 0 ? v / 2 : -(v + 1) / 2);
function impacchettati(c: Campo): number[] {
  if (c.b === null) return [c.v];
  const out: number[] = [], p = { i: 0 };
  while (p.i < c.b.length) out.push(varint(c.b, p));
  return out;
}

function valore(b: Uint8Array): ValoreMvt {
  for (const c of campi(b)) {
    if (c.n === 1 && c.b) return testo(c.b);
    if (c.n === 2 || c.n === 3) return c.v;
    if (c.n === 4 || c.n === 5) return c.v;
    if (c.n === 6) return zigzag(c.v);
    if (c.n === 7) return c.v !== 0;
  }
  return "";
}

/** Comandi della geometria → anelli. MoveTo = 1, LineTo = 2, ClosePath = 7; coordinate in differenza. */
export function geometria(comandi: number[]): [number, number][][] {
  const anelli: [number, number][][] = [];
  let x = 0, y = 0, corrente: [number, number][] | null = null;
  for (let i = 0; i < comandi.length;) {
    const c = comandi[i++]!, cmd = c & 7, quanti = Math.floor(c / 8);
    if (cmd === 7) continue; // chiusura: il primo punto non si ripete
    if (cmd !== 1 && cmd !== 2) throw new Error("Geometria del riquadro non valida.");
    for (let k = 0; k < quanti; k++) {
      if (i + 1 >= comandi.length) throw new Error("Geometria del riquadro interrotta.");
      x += zigzag(comandi[i++]!); y += zigzag(comandi[i++]!);
      if (cmd === 1) { corrente = [[x, y]]; anelli.push(corrente); }
      else if (corrente) corrente.push([x, y]);
    }
  }
  return anelli;
}

/** Area con segno di un anello (coordinate del riquadro, y verso il basso): positiva = contorno esterno. */
export function areaAnello(a: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const p = a[i]!, q = a[(i + 1) % a.length]!; s += p[0] * q[1] - q[0] * p[1]; }
  return s / 2;
}

/** Divide gli anelli di un poligono in poligoni: ogni contorno esterno con i suoi buchi. */
export function poligoni(anelli: [number, number][][]): { esterno: [number, number][]; buchi: [number, number][][] }[] {
  const out: { esterno: [number, number][]; buchi: [number, number][][] }[] = [];
  for (const a of anelli) {
    if (a.length < 3) continue;
    if (areaAnello(a) > 0 || !out.length) out.push({ esterno: a, buchi: [] });
    else out[out.length - 1]!.buchi.push(a);
  }
  return out;
}

export function leggiRiquadro(b: Uint8Array): StratoMvt[] {
  const strati: StratoMvt[] = [];
  for (const s of campi(b)) {
    if (s.n !== 3 || !s.b) continue;
    let nome = "", estensione = 4096;
    const chiavi: string[] = [], valori: ValoreMvt[] = [], grezzi: Uint8Array[] = [];
    for (const c of campi(s.b)) {
      if (c.n === 1 && c.b) nome = testo(c.b);
      else if (c.n === 2 && c.b) grezzi.push(c.b);
      else if (c.n === 3 && c.b) chiavi.push(testo(c.b));
      else if (c.n === 4 && c.b) valori.push(valore(c.b));
      else if (c.n === 5) estensione = c.v;
    }
    const elementi: ElementoMvt[] = grezzi.map((g) => {
      let id: number | null = null, tipo = 0, etichette: number[] = [], comandi: number[] = [];
      for (const c of campi(g)) {
        if (c.n === 1) id = c.v;
        else if (c.n === 2) etichette = etichette.concat(impacchettati(c));
        else if (c.n === 3) tipo = c.v;
        else if (c.n === 4) comandi = comandi.concat(impacchettati(c));
      }
      const proprieta: Record<string, ValoreMvt> = {};
      for (let i = 0; i + 1 < etichette.length; i += 2) { const k = chiavi[etichette[i]!], v = valori[etichette[i + 1]!]; if (k !== undefined && v !== undefined) proprieta[k] = v; }
      return { id, tipo, proprieta, anelli: geometria(comandi) };
    });
    strati.push({ nome, estensione, elementi });
  }
  return strati;
}
