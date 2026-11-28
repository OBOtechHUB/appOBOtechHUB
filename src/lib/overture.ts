/**
 * Edifici di Overture Maps (dati aperti: OpenStreetMap più impronte e altezze di altre fonti), letti dai riquadri
 * vettoriali pubblici in formato PMTiles. Si scaricano solo i pezzi del file che servono (richieste parziali).
 * Niente chiavi e niente dati del progetto inviati: la richiesta contiene solo la posizione dei riquadri.
 */
import { cercaInElenco, leggiElenco, leggiIntestazione, LUNGHEZZA_INTESTAZIONE, numeroRiquadro, riquadroDi, type IntestazionePmtiles, type VoceElenco } from "@/calcoli/mappa/pmtiles";
import { leggiRiquadro } from "@/calcoli/mappa/mvt";
import { edificiDaRiquadro, riquadriDi, unisciRiquadri, type EdificioOverture } from "@/calcoli/edificio/overtureEdifici";

export const BASE_OVERTURE = "https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com";
const CATALOGO = "https://stac.overturemaps.org/catalog.json";
/** fetch del browser: chiamato sempre così, perché usato come metodo di un oggetto darebbe «Illegal invocation» */
const rete: typeof fetch = (indirizzo, opzioni) => fetch(indirizzo, opzioni);

/** Versioni pubblicate dei riquadri, dalla più recente (elenco pubblico del deposito). */
export async function versioniOverture(prendi: typeof fetch = rete): Promise<string[]> {
  const r = await prendi(`${BASE_OVERTURE}/?list-type=2&prefix=tiles/&delimiter=/`);
  if (!r.ok) throw new Error(`Elenco delle versioni non disponibile (${r.status}).`);
  return versioniDaElenco(await r.text());
}
export function versioniDaElenco(xml: string): string[] {
  return [...xml.matchAll(/<Prefix>tiles\/(\d{4}-\d{2}-\d{2}\.\d+)\/<\/Prefix>/g)].map((m) => m[1]!).sort().reverse();
}
/** Versione più recente: dall'elenco del deposito, altrimenti dal catalogo ufficiale. */
export async function ultimaVersioneOverture(prendi: typeof fetch = rete): Promise<string> {
  try { const v = await versioniOverture(prendi); if (v[0]) return v[0]; } catch { /* si prova il catalogo */ }
  const r = await prendi(CATALOGO);
  if (!r.ok) throw new Error("Versione dei dati Overture non trovata.");
  const j = (await r.json()) as { latest?: string };
  if (!j.latest || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(j.latest)) throw new Error("Versione dei dati Overture non trovata.");
  return j.latest;
}

export type Gunzip = (b: Uint8Array) => Promise<Uint8Array>;
/** gzip con lo strumento del browser */
const gunzipBrowser: Gunzip = async (b) => {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
};

/** Archivio PMTiles letto a pezzi da un indirizzo. */
export class ArchivioPmtiles {
  private intestazione: IntestazionePmtiles | null = null;
  private radice: VoceElenco[] | null = null;
  private foglie = new Map<string, Promise<VoceElenco[]>>();
  /** `gunzip` si indica solo fuori dal browser (prove), dove manca DecompressionStream. */
  constructor(readonly url: string, private prendi: typeof fetch = rete, private gunzip: Gunzip = gunzipBrowser) {}

  private async decomprimi(b: Uint8Array, tipo: number): Promise<Uint8Array> {
    if (tipo === 1) return b;
    if (tipo !== 2) throw new Error("Compressione dei riquadri non prevista (serve gzip).");
    return this.gunzip(b);
  }

  private async pezzo(inizio: number, lunghezza: number): Promise<Uint8Array> {
    const r = await this.prendi(this.url, { headers: { Range: `bytes=${inizio}-${inizio + lunghezza - 1}` } });
    if (r.status !== 206 && r.status !== 200) throw new Error(`Dati non disponibili (${r.status}).`);
    const b = new Uint8Array(await r.arrayBuffer());
    // un server che ignora la richiesta parziale manda tutto il file: non si accetta
    if (r.status === 200 && b.length > lunghezza) throw new Error("Il server non accetta richieste parziali.");
    return b;
  }

  async apri(): Promise<IntestazionePmtiles> {
    if (this.intestazione) return this.intestazione;
    // intestazione ed elenco radice stanno nei primi 16 kB
    const inizio = await this.pezzo(0, 16384), h = leggiIntestazione(inizio.subarray(0, LUNGHEZZA_INTESTAZIONE));
    if (h.tipoRiquadri !== 1) throw new Error("L'archivio non contiene riquadri vettoriali.");
    const fine = h.elencoRadice.inizio + h.elencoRadice.lunghezza;
    const grezzo = fine <= inizio.length ? inizio.subarray(h.elencoRadice.inizio, fine) : await this.pezzo(h.elencoRadice.inizio, h.elencoRadice.lunghezza);
    this.radice = leggiElenco(await this.decomprimi(grezzo, h.compressioneInterna));
    this.intestazione = h;
    return h;
  }

  async metadati(): Promise<unknown> {
    const h = await this.apri();
    if (!h.metadati.lunghezza) return null;
    return JSON.parse(new TextDecoder().decode(await this.decomprimi(await this.pezzo(h.metadati.inizio, h.metadati.lunghezza), h.compressioneInterna)));
  }

  /** Riquadro z/x/y decompresso, oppure null se in quel punto non c'è niente. */
  async riquadro(z: number, x: number, y: number): Promise<Uint8Array | null> {
    const h = await this.apri(), numero = numeroRiquadro(z, x, y);
    let voci = this.radice!;
    for (let livello = 0; livello < 4; livello++) {
      const t = cercaInElenco(voci, numero);
      if (!t) return null;
      if (t.tipo === "riquadro") return this.decomprimi(await this.pezzo(h.dati.inizio + t.inizio, t.lunghezza), h.compressioneRiquadri);
      const chiave = `${t.inizio}/${t.lunghezza}`;
      let foglia = this.foglie.get(chiave);
      if (!foglia) { foglia = this.pezzo(h.elenchiFoglia.inizio + t.inizio, t.lunghezza).then((b) => this.decomprimi(b, h.compressioneInterna)).then(leggiElenco); this.foglie.set(chiave, foglia); foglia.catch(() => this.foglie.delete(chiave)); }
      voci = await foglia;
    }
    throw new Error("Archivio PMTiles: elenchi troppo annidati.");
  }
}

/* ------------------------------------------------------------------ */
/* Edifici di una zona                                                  */
/* ------------------------------------------------------------------ */

/** Più di così la zona è troppo grande: si chiede di avvicinare la mappa. */
export const MASSIMO_RIQUADRI = 6;
let archivio: Promise<{ a: ArchivioPmtiles; versione: string }> | null = null;

/** Archivio degli edifici dell'ultima versione pubblicata (trovata una volta per sessione). */
function archivioEdifici(prendi: typeof fetch, gunzip?: Gunzip): Promise<{ a: ArchivioPmtiles; versione: string }> {
  if (!archivio) {
    archivio = (async () => {
      const versione = await ultimaVersioneOverture(prendi), a = new ArchivioPmtiles(`${BASE_OVERTURE}/tiles/${versione}/buildings.pmtiles`, prendi, gunzip);
      await a.apri();
      return { a, versione };
    })();
    archivio.catch(() => { archivio = null; });
  }
  return archivio;
}

/** Edifici Overture del rettangolo indicato (gradi). Errore se la zona è troppo grande o i dati non rispondono. */
export async function edificiOverture(sud: number, ovest: number, nord: number, est: number, opz: { prendi?: typeof fetch; gunzip?: Gunzip } = {}): Promise<{ edifici: EdificioOverture[]; versione: string; riquadri: number }> {
  const { a, versione } = await archivioEdifici(opz.prendi ?? rete, opz.gunzip);
  const z = (await a.apri()).zoomMax, riquadri = riquadriDi(sud, ovest, nord, est, z, riquadroDi);
  if (riquadri.length > MASSIMO_RIQUADRI) throw new Error("Zona troppo grande per i dati Overture: avvicina la mappa.");
  const liste = await Promise.all(riquadri.map(async ({ x, y }) => { const b = await a.riquadro(z, x, y); return b ? edificiDaRiquadro(leggiRiquadro(b), z, x, y) : []; }));
  // solo quello che cade nella zona guardata (con un piccolo margine)
  const my = (nord - sud) * 0.05, mx = (est - ovest) * 0.05;
  const dentro = (e: EdificioOverture) => e.punti.some(([lat, lon]) => lat >= sud - my && lat <= nord + my && lon >= ovest - mx && lon <= est + mx);
  return { edifici: unisciRiquadri(liste).filter(dentro), versione, riquadri: riquadri.length };
}
