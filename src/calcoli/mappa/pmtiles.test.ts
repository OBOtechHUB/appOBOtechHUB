import { describe, expect, it } from "vitest";
import { cercaInElenco, leggiElenco, leggiIntestazione, numeroRiquadro, puntoDaRiquadro, riquadroDi, varint } from "./pmtiles";
import { areaAnello, geometria, leggiRiquadro, poligoni } from "./mvt";

/** scrive un numero a lunghezza variabile */
export function scriviVarint(v: number): number[] { const o: number[] = []; while (v >= 128) { o.push((v % 128) | 128); v = Math.floor(v / 128); } o.push(v); return o; }
const zz = (v: number) => (v < 0 ? -2 * v - 1 : 2 * v);
const campoBytes = (n: number, b: number[]) => [...scriviVarint(n * 8 + 2), ...scriviVarint(b.length), ...b];
const campoNum = (n: number, v: number) => [...scriviVarint(n * 8), ...scriviVarint(v)];
const str = (s: string) => [...new TextEncoder().encode(s)];

describe("PMTiles", () => {
  it("numero del riquadro: valori della specifica", () => {
    expect(numeroRiquadro(0, 0, 0)).toBe(0);
    expect(numeroRiquadro(1, 0, 0)).toBe(1);
    expect(numeroRiquadro(1, 0, 1)).toBe(2);
    expect(numeroRiquadro(1, 1, 1)).toBe(3);
    expect(numeroRiquadro(1, 1, 0)).toBe(4);
    expect(numeroRiquadro(2, 0, 0)).toBe(5);
  });
  it("numero del riquadro: a ogni zoom tutti i numeri sono diversi, consecutivi e i riquadri vicini lungo la curva si toccano", () => {
    for (const z of [1, 2, 3, 4, 5]) {
      const n = 2 ** z, inizio = (4 ** z - 1) / 3, visti = new Map<number, [number, number]>();
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) visti.set(numeroRiquadro(z, x, y), [x, y]);
      expect(visti.size).toBe(n * n);
      for (let k = 0; k < n * n; k++) {
        expect(visti.has(inizio + k)).toBe(true);
        if (k) { const a = visti.get(inizio + k - 1)!, b = visti.get(inizio + k)!; expect(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])).toBe(1); }
      }
    }
    expect(() => numeroRiquadro(2, 4, 0)).toThrow();
  });
  it("numeri a lunghezza variabile", () => {
    for (const v of [0, 1, 127, 128, 300, 16384, 2 ** 32 + 5, 2 ** 45 + 123]) expect(varint(new Uint8Array(scriviVarint(v)), { i: 0 })).toBe(v);
    expect(() => varint(new Uint8Array([0x80]), { i: 0 })).toThrow();
  });
  it("elenco dei riquadri: differenze, posizioni consecutive, ricerca, foglie", () => {
    // 4 voci: numeri 5, 6 (×3 ripetizioni), 20 (foglia), 100; posizioni 0, 10 (consecutiva), 500, 30
    const b = new Uint8Array([...scriviVarint(4), ...[5, 1, 14, 80].flatMap(scriviVarint), ...[1, 3, 0, 1].flatMap(scriviVarint), ...[10, 20, 64, 7].flatMap(scriviVarint), ...[1, 0, 501, 31].flatMap(scriviVarint)]);
    const voci = leggiElenco(b);
    expect(voci).toEqual([{ numero: 5, inizio: 0, lunghezza: 10, ripetizioni: 1 }, { numero: 6, inizio: 10, lunghezza: 20, ripetizioni: 3 }, { numero: 20, inizio: 500, lunghezza: 64, ripetizioni: 0 }, { numero: 100, inizio: 30, lunghezza: 7, ripetizioni: 1 }]);
    expect(cercaInElenco(voci, 4)).toBeNull();
    expect(cercaInElenco(voci, 5)).toEqual({ tipo: "riquadro", inizio: 0, lunghezza: 10 });
    expect(cercaInElenco(voci, 8)).toEqual({ tipo: "riquadro", inizio: 10, lunghezza: 20 });
    expect(cercaInElenco(voci, 9)).toBeNull();
    expect(cercaInElenco(voci, 50)).toEqual({ tipo: "foglia", inizio: 500, lunghezza: 64 });
    expect(cercaInElenco(voci, 101)).toBeNull();
  });
  it("intestazione", () => {
    const b = new Uint8Array(127), v = new DataView(b.buffer);
    b.set(str("PMTiles")); b[7] = 3;
    [127, 1000, 1127, 300, 1427, 5000, 6427, 2 ** 33].forEach((x, i) => { v.setUint32(8 + i * 8, x % 4294967296, true); v.setUint32(12 + i * 8, Math.floor(x / 4294967296), true); });
    b[97] = 2; b[98] = 2; b[99] = 1; b[100] = 0; b[101] = 14;
    v.setInt32(102, -1800000000, true); v.setInt32(106, -850000000, true); v.setInt32(110, 1800000000, true); v.setInt32(114, 850000000, true);
    const h = leggiIntestazione(b);
    expect(h.elencoRadice).toEqual({ inizio: 127, lunghezza: 1000 });
    expect(h.dati).toEqual({ inizio: 6427, lunghezza: 2 ** 33 });
    expect([h.compressioneInterna, h.tipoRiquadri, h.zoomMax]).toEqual([2, 1, 14]);
    expect(h.limiti).toEqual({ ovest: -180, sud: -85, est: 180, nord: 85 });
    expect(() => leggiIntestazione(new Uint8Array(127))).toThrow();
  });
  it("riquadro di un punto e ritorno (Torino, zoom 14)", () => {
    const r = riquadroDi(45.0703, 7.6869, 14);
    expect(r).toEqual({ x: 8541, y: 5889 }); // a mano: x = (7,6869+180)/360·16384 = 8541,8; y = (1 − asinh(tan 45,0703°)/π)/2·16384 = 5889,2
    const [latA, lonA] = puntoDaRiquadro(14, r.x, r.y, 0, 0, 4096), [latB, lonB] = puntoDaRiquadro(14, r.x, r.y, 4096, 4096, 4096);
    expect(latA).toBeGreaterThan(45.0703); expect(latB).toBeLessThan(45.0703);
    expect(lonA).toBeLessThan(7.6869); expect(lonB).toBeGreaterThan(7.6869);
    expect(lonB - lonA).toBeCloseTo(360 / 2 ** 14, 9);
  });
});

describe("riquadro vettoriale", () => {
  it("geometria: quadrato con buco, senso degli anelli", () => {
    // esterno (0,0)→(10,0)→(10,10)→(0,10) in coordinate con y in basso: area positiva; buco in senso contrario
    const est = [9, zz(0), zz(0), 26, zz(10), zz(0), zz(0), zz(10), zz(-10), zz(0), 15];
    const buco = [9, zz(2), zz(-8), 26, zz(0), zz(6), zz(6), zz(0), zz(0), zz(-6), 15];
    const a = geometria([...est, ...buco]);
    expect(a).toEqual([[[0, 0], [10, 0], [10, 10], [0, 10]], [[2, 2], [2, 8], [8, 8], [8, 2]]]);
    expect(areaAnello(a[0]!)).toBe(100);
    expect(areaAnello(a[1]!)).toBe(-36);
    const p = poligoni(a);
    expect(p).toHaveLength(1);
    expect(p[0]!.buchi).toHaveLength(1);
  });
  it("strato con proprietà di tutti i tipi", () => {
    const valori = [campoBytes(1, str("edificio è")), [...scriviVarint(3 * 8 + 1), ...new Uint8Array(new Float64Array([12.5]).buffer)], campoNum(4, 7), campoNum(6, zz(-3)), campoNum(7, 1), [...scriviVarint(2 * 8 + 5), ...new Uint8Array(new Float32Array([2.5]).buffer)]];
    const elemento = [...campoNum(1, 42), ...campoBytes(2, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]), ...campoNum(3, 3), ...campoBytes(4, [9, zz(0), zz(0), 26, zz(10), zz(0), zz(0), zz(10), zz(-10), zz(0), 15].flatMap(scriviVarint))];
    const strato = [...campoNum(15, 2), ...campoBytes(1, str("building")), ...campoBytes(2, elemento), ...["nome", "height", "num_floors", "level", "has_parts", "roof_height"].flatMap((k) => campoBytes(3, str(k))), ...valori.flatMap((v) => campoBytes(4, v)), ...campoNum(5, 4096)];
    const r = leggiRiquadro(new Uint8Array(campoBytes(3, strato)));
    expect(r).toHaveLength(1);
    expect(r[0]!.nome).toBe("building");
    expect(r[0]!.estensione).toBe(4096);
    expect(r[0]!.elementi[0]).toEqual({ id: 42, tipo: 3, proprieta: { nome: "edificio è", height: 12.5, num_floors: 7, level: -3, has_parts: true, roof_height: 2.5 }, anelli: [[[0, 0], [10, 0], [10, 10], [0, 10]]] });
  });
  it("dati interrotti → errore, non risultati sbagliati", () => {
    expect(() => leggiRiquadro(new Uint8Array([0x1a, 0x10, 1, 2]))).toThrow();
    expect(() => geometria([9, 2])).toThrow();
  });
});
