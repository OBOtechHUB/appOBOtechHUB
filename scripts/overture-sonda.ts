/** Sonda (solo per capire i dati veri): intestazione, strati e proprietà dei riquadri degli edifici Overture in Italia. */
import { ArchivioPmtiles, BASE_OVERTURE, ultimaVersioneOverture, versioniOverture } from "../src/lib/overture";
import { riquadroDi } from "../src/calcoli/mappa/pmtiles";
import { leggiRiquadro } from "../src/calcoli/mappa/mvt";
import { gunzipSync } from "node:zlib";

console.log("versioni:", await versioniOverture().catch((e) => String(e)));
const v = await ultimaVersioneOverture();
const a = new ArchivioPmtiles(`${BASE_OVERTURE}/tiles/${v}/buildings.pmtiles`, fetch, async (b) => new Uint8Array(gunzipSync(b)));
const h = await a.apri();
console.log("versione", v, JSON.stringify(h));
const m = (await a.metadati()) as { vector_layers?: { id: string; minzoom?: number; maxzoom?: number; fields?: Record<string, string> }[] } & Record<string, unknown>;
console.log("metadati (chiavi):", Object.keys(m ?? {}));
for (const l of m?.vector_layers ?? []) console.log("strato", l.id, l.minzoom, l.maxzoom, JSON.stringify(l.fields));
const luoghi: [string, number, number][] = [["Torino centro", 45.0703, 7.6869], ["Milano Porta Nuova", 45.4847, 9.1905], ["Zona industriale Bergamo sud", 45.6405, 9.6905], ["Paese piccolo (Bobbio PC)", 44.7716, 9.3866], ["Zona industriale Pomezia", 41.6567, 12.4993], ["Catania zona industriale", 37.4458, 15.0574]];
for (const [nome, lat, lon] of luoghi) {
  for (const z of [h.zoomMax, h.zoomMax - 1]) {
    const { x, y } = riquadroDi(lat, lon, z), b = await a.riquadro(z, x, y);
    if (!b) { console.log(nome, `z${z}: nessun riquadro`); continue; }
    for (const s of leggiRiquadro(b)) {
      const n = s.elementi.length, con = (k: string) => s.elementi.filter((e) => e.proprieta[k] !== undefined && e.proprieta[k] !== "").length;
      const chiavi = new Map<string, number>(); for (const e of s.elementi) for (const k of Object.keys(e.proprieta)) chiavi.set(k, (chiavi.get(k) ?? 0) + 1);
      const fonti = new Map<string, number>(); for (const e of s.elementi) { const f = String(e.proprieta["@sources"] ?? e.proprieta["sources"] ?? e.proprieta["dataset"] ?? "?").slice(0, 160); fonti.set(f, (fonti.get(f) ?? 0) + 1); }
      let minimo = Infinity, massimo = -Infinity; for (const e of s.elementi) for (const r of e.anelli) for (const p of r) { minimo = Math.min(minimo, p[0], p[1]); massimo = Math.max(massimo, p[0], p[1]); }
      console.log(`${nome} z${z} ${x}/${y} · strato ${s.nome}: ${n} elementi, estensione ${s.estensione}, coordinate ${minimo}…${massimo}, ${b.length} byte, con height ${con("height")}, num_floors ${con("num_floors")}, roof_shape ${con("roof_shape")}`);
      console.log("   proprietà:", JSON.stringify([...chiavi]));
      console.log("   fonti:", JSON.stringify([...fonti].sort((p, q) => q[1] - p[1]).slice(0, 6)));
      if (z === h.zoomMax) console.log("   esempio:", JSON.stringify(s.elementi.find((e) => e.proprieta["height"] !== undefined)?.proprieta ?? s.elementi[0]?.proprieta));
    }
  }
}
