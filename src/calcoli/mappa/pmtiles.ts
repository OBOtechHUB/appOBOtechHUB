/**
 * Lettura di un archivio PMTiles (versione 3): intestazione, elenchi dei riquadri e numero del riquadro.
 * Un archivio PMTiles è un solo file con dentro tutti i riquadri di una mappa; si leggono solo i pezzi che
 * servono (richieste parziali). Qui c'è solo la logica pura: nessun accesso alla rete.
 * Formato: https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
 */

export interface IntestazionePmtiles {
  versione: number;
  elencoRadice: { inizio: number; lunghezza: number };
  metadati: { inizio: number; lunghezza: number };
  elenchiFoglia: { inizio: number; lunghezza: number };
  dati: { inizio: number; lunghezza: number };
  /** 1 nessuna, 2 gzip, 3 brotli, 4 zstd */
  compressioneInterna: number;
  compressioneRiquadri: number;
  /** 1 = riquadri vettoriali (MVT) */
  tipoRiquadri: number;
  zoomMin: number; zoomMax: number;
  limiti: { ovest: number; sud: number; est: number; nord: number };
}

export const LUNGHEZZA_INTESTAZIONE = 127;

const u64 = (v: DataView, p: number) => v.getUint32(p, true) + v.getUint32(p + 4, true) * 4294967296;

export function leggiIntestazione(b: Uint8Array): IntestazionePmtiles {
  if (b.length < LUNGHEZZA_INTESTAZIONE) throw new Error("Archivio PMTiles: intestazione incompleta.");
  if (String.fromCharCode(...b.subarray(0, 7)) !== "PMTiles") throw new Error("Il file non è un archivio PMTiles.");
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[7] !== 3) throw new Error(`Archivio PMTiles versione ${b[7]}: è prevista la 3.`);
  const coppia = (p: number) => ({ inizio: u64(v, p), lunghezza: u64(v, p + 8) });
  return {
    versione: 3, elencoRadice: coppia(8), metadati: coppia(24), elenchiFoglia: coppia(40), dati: coppia(56),
    compressioneInterna: b[97]!, compressioneRiquadri: b[98]!, tipoRiquadri: b[99]!, zoomMin: b[100]!, zoomMax: b[101]!,
    limiti: { ovest: v.getInt32(102, true) / 1e7, sud: v.getInt32(106, true) / 1e7, est: v.getInt32(110, true) / 1e7, nord: v.getInt32(114, true) / 1e7 },
  };
}

/** Numero del riquadro z/x/y nell'archivio: riquadri degli zoom precedenti + posizione lungo la curva di Hilbert. */
export function numeroRiquadro(z: number, x: number, y: number): number {
  if (!Number.isInteger(z) || z < 0 || z > 26) throw new Error("Zoom non valido.");
  const lato = 2 ** z;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= lato || y >= lato) throw new Error("Riquadro fuori dalla mappa.");
  let prima = 0;
  for (let i = 0; i < z; i++) prima += 4 ** i;
  let d = 0, px = x, py = y;
  for (let s = lato / 2; s >= 1; s /= 2) {
    const rx = px >= s ? 1 : 0, ry = py >= s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    // si passa al quadrante: coordinate dentro il quadrante, poi rotazione
    px -= rx * s; py -= ry * s;
    if (ry === 0) {
      if (rx === 1) { px = s - 1 - px; py = s - 1 - py; }
      const t = px; px = py; py = t;
    }
  }
  return prima + d;
}

export interface VoceElenco { numero: number; inizio: number; lunghezza: number; ripetizioni: number }

/** Numero intero a lunghezza variabile (7 bit per byte, il più basso per primo). */
export function varint(b: Uint8Array, p: { i: number }): number {
  let v = 0, f = 1;
  for (let k = 0; k < 10; k++) {
    if (p.i >= b.length) throw new Error("Dati interrotti a metà di un numero.");
    const x = b[p.i++]!;
    v += (x & 0x7f) * f;
    if (x < 0x80) return v;
    f *= 128;
  }
  throw new Error("Numero troppo lungo.");
}

/** Elenco dei riquadri (già decompresso): numeri in differenza, ripetizioni, lunghezze, posizioni. */
export function leggiElenco(b: Uint8Array): VoceElenco[] {
  const p = { i: 0 }, n = varint(b, p);
  if (n > 5_000_000) throw new Error("Elenco dei riquadri non valido.");
  const voci: VoceElenco[] = [];
  let numero = 0;
  for (let i = 0; i < n; i++) { numero += varint(b, p); voci.push({ numero, inizio: 0, lunghezza: 0, ripetizioni: 0 }); }
  for (let i = 0; i < n; i++) voci[i]!.ripetizioni = varint(b, p);
  for (let i = 0; i < n; i++) voci[i]!.lunghezza = varint(b, p);
  for (let i = 0; i < n; i++) {
    const v = varint(b, p);
    voci[i]!.inizio = v === 0 && i > 0 ? voci[i - 1]!.inizio + voci[i - 1]!.lunghezza : v - 1;
  }
  return voci;
}

/**
 * Cerca un riquadro in un elenco. Risultato: il riquadro (dati), un elenco foglia da leggere, oppure niente.
 * Le posizioni sono relative alla zona dei dati (riquadro) o degli elenchi foglia.
 */
export function cercaInElenco(voci: VoceElenco[], numero: number): { tipo: "riquadro" | "foglia"; inizio: number; lunghezza: number } | null {
  let a = 0, b = voci.length - 1, trovato = -1;
  while (a <= b) { const m = (a + b) >> 1; if (voci[m]!.numero <= numero) { trovato = m; a = m + 1; } else b = m - 1; }
  if (trovato < 0) return null;
  const v = voci[trovato]!;
  if (v.ripetizioni === 0) return { tipo: "foglia", inizio: v.inizio, lunghezza: v.lunghezza };
  return numero < v.numero + v.ripetizioni ? { tipo: "riquadro", inizio: v.inizio, lunghezza: v.lunghezza } : null;
}

/** Riquadro (x, y) che contiene un punto, allo zoom z. */
export function riquadroDi(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = 2 ** z, f = (lat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n), y = Math.floor(((1 - Math.log(Math.tan(f) + 1 / Math.cos(f)) / Math.PI) / 2) * n);
  return { x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
}

/** Punto (lat, lon) di una posizione dentro un riquadro: px, py in unità del riquadro (0…estensione). */
export function puntoDaRiquadro(z: number, x: number, y: number, px: number, py: number, estensione: number): [number, number] {
  const n = 2 ** z, lon = ((x + px / estensione) / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / estensione)) / n))) * 180) / Math.PI;
  return [lat, lon];
}
