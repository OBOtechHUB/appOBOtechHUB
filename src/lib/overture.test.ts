import { afterEach, describe, expect, it } from "vitest";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Gunzip } from "./overture";
import { ArchivioPmtiles, versioniDaElenco } from "./overture";
import { numeroRiquadro } from "@/calcoli/mappa/pmtiles";
import { leggiRiquadro } from "@/calcoli/mappa/mvt";

const vi = (v: number): number[] => { const o: number[] = []; while (v >= 128) { o.push((v % 128) | 128); v = Math.floor(v / 128); } o.push(v); return o; };
const cb = (n: number, b: number[]) => [...vi(n * 8 + 2), ...vi(b.length), ...b], cn = (n: number, v: number) => [...vi(n * 8), ...vi(v)];
const st = (s: string) => [...new TextEncoder().encode(s)];
/** nelle prove manca lo strumento gzip del browser: si usa quello di Node (il fetch resta quello predefinito) */
const gunzip: Gunzip = async (b) => new Uint8Array(gunzipSync(b));

/** Archivio PMTiles piccolo ma vero: intestazione, elenco radice → elenco foglia → un riquadro, tutto compresso gzip. */
function archivio(z: number, x: number, y: number): Uint8Array {
  const strato = [...cn(15, 2), ...cb(1, st("building")), ...cb(2, [...cn(3, 3), ...cb(4, [9, 0, 0, 26, 20, 0, 0, 20, 19, 0, 15].flatMap(vi))]), ...cn(5, 4096)];
  const riquadro = gzipSync(new Uint8Array(cb(3, strato)));
  const n = numeroRiquadro(z, x, y);
  const foglia = gzipSync(new Uint8Array([...vi(1), ...vi(n), ...vi(1), ...vi(riquadro.length), ...vi(1)]));
  const radice = gzipSync(new Uint8Array([...vi(1), ...vi(0), ...vi(0), ...vi(foglia.length), ...vi(1)])); // una voce: da 0 in poi → foglia
  const testa = new Uint8Array(16384), v = new DataView(testa.buffer);
  testa.set(st("PMTiles")); testa[7] = 3;
  const u64 = (p: number, val: number) => { v.setUint32(p, val, true); v.setUint32(p + 4, 0, true); };
  u64(8, 127); u64(16, radice.length); u64(40, 16384); u64(48, foglia.length); u64(56, 16384 + foglia.length); u64(64, riquadro.length);
  testa[97] = 2; testa[98] = 2; testa[99] = 1; testa[101] = 14; testa.set(radice, 127);
  const tutto = new Uint8Array(16384 + foglia.length + riquadro.length);
  tutto.set(testa); tutto.set(foglia, 16384); tutto.set(riquadro, 16384 + foglia.length);
  return tutto;
}

describe("dati Overture: lettura a pezzi", () => {
  const vero = globalThis.fetch;
  afterEach(() => { globalThis.fetch = vero; });

  it("elenco delle versioni: la più recente per prima, il resto si ignora", () => {
    const xml = "<ListBucketResult><CommonPrefixes><Prefix>tiles/2026-10-21.0/</Prefix></CommonPrefixes><CommonPrefixes><Prefix>tiles/2026-11-18.0/</Prefix></CommonPrefixes><CommonPrefixes><Prefix>tiles/prova/</Prefix></CommonPrefixes></ListBucketResult>";
    expect(versioniDaElenco(xml)).toEqual(["2026-11-18.0", "2026-10-21.0"]);
    expect(versioniDaElenco("<Error/>")).toEqual([]);
  });

  it("legge intestazione, elenchi e riquadro con richieste parziali, usando fetch come nel browser", async () => {
    const file = archivio(14, 8541, 5889), richieste: string[] = [];
    // come nel browser: fetch chiamato come metodo di un altro oggetto dà «Illegal invocation»
    globalThis.fetch = function (this: unknown, _u: RequestInfo | URL, o?: RequestInit) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      const m = /^bytes=(\d+)-(\d+)$/.exec(new Headers(o?.headers).get("range") ?? "");
      if (!m) return Promise.resolve(new Response(file as BodyInit, { status: 200 }));
      richieste.push(m[0]);
      const a = Number(m[1]), b = Math.min(Number(m[2]), file.length - 1);
      return Promise.resolve(new Response(file.slice(a, b + 1) as BodyInit, { status: 206 }));
    } as typeof fetch;
    const a = new ArchivioPmtiles("https://esempio.invalid/buildings.pmtiles", undefined, gunzip);
    const h = await a.apri();
    expect(h.zoomMax).toBe(14);
    const b = await a.riquadro(14, 8541, 5889);
    expect(b).not.toBeNull();
    const strati = leggiRiquadro(b!);
    expect(strati[0]!.nome).toBe("building");
    expect(strati[0]!.elementi[0]!.anelli).toEqual([[[0, 0], [10, 0], [10, 10], [0, 10]]]);
    // un altro riquadro: non c'è, e l'elenco foglia non si riscarica
    const prima = richieste.length;
    expect(await a.riquadro(14, 8542, 5889)).toBeNull();
    expect(richieste.length).toBe(prima);
    expect(richieste[0]).toBe("bytes=0-16383");
  });

  it("un server che ignora le richieste parziali e manda tutto il file viene rifiutato", async () => {
    const file = archivio(14, 1, 1);
    globalThis.fetch = (() => Promise.resolve(new Response(new Uint8Array(file.length + 50_000) as BodyInit, { status: 200 }))) as typeof fetch;
    await expect(new ArchivioPmtiles("https://esempio.invalid/x.pmtiles").apri()).rejects.toThrow(/richieste parziali/);
  });
});
