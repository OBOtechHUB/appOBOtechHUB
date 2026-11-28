/**
 * Prova con i dati veri di Overture Maps (serve la rete): versione pubblicata, archivio degli edifici, lettura dei
 * riquadri, altezze, e confronto della posizione con lo stesso edificio su OpenStreetMap.
 * Uso: bun scripts/overture-prova.ts   (esce con errore se qualcosa non torna)
 */
import { gunzipSync } from "node:zlib";
import { ArchivioPmtiles, BASE_OVERTURE, edificiOverture, ultimaVersioneOverture, versioniOverture, type Gunzip } from "../src/lib/overture";
import { riquadroDi } from "../src/calcoli/mappa/pmtiles";
import { leggiRiquadro } from "../src/calcoli/mappa/mvt";
import { completaAltezze, edificiDaRiquadro, soloOverture, tuttiDaOverture } from "../src/calcoli/edificio/overtureEdifici";
import { edificiDaOverpass, queryOverpass } from "../src/calcoli/edificio/osmEdifici";

const gunzip: Gunzip = async (b) => new Uint8Array(gunzipSync(b));
const errori: string[] = [];
const verifica = (ok: boolean, testo: string) => { console.log(`${ok ? "ok " : "NO "} ${testo}`); if (!ok) errori.push(testo); };
const metri = (a: [number, number], b: [number, number]) => Math.hypot((b[0] - a[0]) * 111_320, (b[1] - a[1]) * 111_320 * Math.cos((a[0] * Math.PI) / 180));
/** centro dell'ingombro (non la media dei vertici: i riquadri tolgono i vertici allineati, la media si sposterebbe) */
const centro = (p: [number, number][]): [number, number] => { const la = p.map((q) => q[0]), lo = p.map((q) => q[1]); return [(Math.min(...la) + Math.max(...la)) / 2, (Math.min(...lo) + Math.max(...lo)) / 2]; };
const ingombro = (p: [number, number][]) => { const la = p.map((q) => q[0]), lo = p.map((q) => q[1]); return [metri([Math.min(...la), Math.min(...lo)], [Math.max(...la), Math.min(...lo)]), metri([Math.min(...la), Math.min(...lo)], [Math.min(...la), Math.max(...lo)])] as const; };

const versioni = await versioniOverture();
verifica(versioni.length > 0 && /^\d{4}-\d{2}-\d{2}\.\d+$/.test(versioni[0]!), `versioni pubblicate: ${versioni.join(", ")}`);
const v = await ultimaVersioneOverture();
const a = new ArchivioPmtiles(`${BASE_OVERTURE}/tiles/${v}/buildings.pmtiles`, fetch, gunzip), h = await a.apri();
verifica(h.zoomMax === 14 && h.tipoRiquadri === 1 && h.compressioneRiquadri === 2, `archivio ${v}: zoom massimo ${h.zoomMax}, riquadri vettoriali compressi gzip`);
const meta = (await a.metadati()) as { vector_layers?: { id: string; fields?: Record<string, string> }[] };
const campi = meta.vector_layers?.find((l) => l.id === "building")?.fields ?? {};
verifica(["height", "num_floors", "sources", "id", "min_height", "roof_shape", "roof_height", "is_underground"].every((k) => k in campi), "lo strato «building» ha i campi usati dall'app");
verifica(!!meta.vector_layers?.some((l) => l.id === "building_part"), "c'è lo strato «building_part»");
verifica((await a.riquadro(14, 8000, 6600)) === null, "riquadro in mezzo al mare (Mediterraneo): nessun dato e nessun errore");

// Torino centro: riquadro con molti edifici di OpenStreetMap
const { x, y } = riquadroDi(45.0703, 7.6869, 14), b = await a.riquadro(14, x, y);
verifica(!!b && b.length > 10_000, `riquadro di Torino 14/${x}/${y}: ${b?.length ?? 0} byte`);
const ed = edificiDaRiquadro(leggiRiquadro(b!), 14, x, y);
const daOsm = ed.filter((e) => e.osm), conH = ed.filter((e) => e.altezza != null), stime = ed.filter((e) => e.fonteAltezza && !/openstreetmap/i.test(e.fonteAltezza));
console.log(`   ${ed.length} edifici, ${daOsm.length} con identificativo OSM, ${conH.length} con altezza (${stime.length} stimate, fonti: ${[...new Set(stime.map((e) => e.fonteAltezza))].join(", ")}), ${ed.filter((e) => e.tagliato).length} tagliati dal bordo`);
verifica(ed.length > 500 && daOsm.length > 300, "edifici letti con il loro identificativo OpenStreetMap");
verifica(conH.every((e) => e.altezza! > 0 && e.altezza! < 400), "altezze plausibili (tra 0 e 400 m)");
const dentroRiquadro = ed.filter((e) => !e.tagliato).every((e) => e.punti.every(([la, lo]) => Math.abs(la - 45.07) < 0.03 && Math.abs(lo - 7.687) < 0.04));
verifica(dentroRiquadro, "tutti i punti cadono nella zona del riquadro");

// stessa posizione di OpenStreetMap: tre edifici interi, non troppo piccoli, confrontati per identificativo
const campioni = daOsm.filter((e) => !e.tagliato && e.pezzi === 1 && e.osm!.startsWith("way/") && e.punti.length >= 4 && e.punti.length <= 12).slice(0, 12);
const ids = campioni.map((e) => e.osm!.slice(4)).join(",");
let osm: { elements?: { id: number; geometry?: { lat: number; lon: number }[] }[] } | null = null;
for (const s of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
  try { const r = await fetch(s, { method: "POST", body: new URLSearchParams({ data: `[out:json][timeout:25];way(id:${ids});out geom;` }) }); if (r.ok) { osm = await r.json(); break; } } catch { /* altro server */ }
}
if (!osm?.elements?.length) console.log("   (OpenStreetMap non raggiungibile: confronto delle posizioni saltato)");
else {
  let peggio = 0, confrontati = 0, peggioLato = 0;
  for (const e of campioni) {
    const w = osm.elements.find((o) => `way/${o.id}` === e.osm); if (!w?.geometry) continue;
    const p = w.geometry.slice(0, -1).map((q) => [q.lat, q.lon] as [number, number]);
    const d = metri(centro(p), centro(e.punti)), ia = ingombro(p), ib = ingombro(e.punti);
    console.log(`      ${e.osm}: centro ${d.toFixed(2)} m, ingombro OSM ${ia[0].toFixed(1)}×${ia[1].toFixed(1)} m, Overture ${ib[0].toFixed(1)}×${ib[1].toFixed(1)} m, vertici ${p.length}/${e.punti.length}`);
    peggio = Math.max(peggio, d); peggioLato = Math.max(peggioLato, Math.abs(ia[0] - ib[0]), Math.abs(ia[1] - ib[1])); confrontati++;
  }
  console.log(`   ${confrontati} edifici confrontati con OpenStreetMap: scarto massimo del centro ${peggio.toFixed(2)} m, dei lati dell'ingombro ${peggioLato.toFixed(2)} m`);
  verifica(confrontati >= 3 && peggio < 1.5 && peggioLato < 1.5, "posizione e dimensioni uguali a OpenStreetMap entro 1,5 m");
}

// zona industriale (Bergamo sud): la funzione usata dall'app, con OpenStreetMap accanto
const zona = [45.6370, 9.6850, 45.6440, 9.6960] as const;
const ov = await edificiOverture(...zona, { gunzip });
verifica(ov.edifici.length > 20 && ov.riquadri <= 4, `zona industriale: ${ov.edifici.length} edifici Overture in ${ov.riquadri} riquadri (versione ${ov.versione})`);
let lista = null as ReturnType<typeof edificiDaOverpass> | null;
for (const s of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
  try { const r = await fetch(s, { method: "POST", body: new URLSearchParams({ data: queryOverpass(...zona) }) }); if (r.ok) { lista = edificiDaOverpass(await r.json()); break; } } catch { /* altro server */ }
}
if (!lista) console.log("   (OpenStreetMap non raggiungibile: completamento delle altezze non provato)");
else {
  const prima = lista.filter((e) => e.altezza != null).length, c = completaAltezze(lista, ov.edifici), n = soloOverture(ov.edifici, lista);
  console.log(`   OpenStreetMap: ${lista.length} edifici, ${prima} con altezza → dopo Overture ${c.edifici.filter((e) => e.altezza != null).length} con altezza (${c.completati} completati), ${n.edifici.length} edifici in più da Overture, ${n.tagliati} tagliati non aggiunti`);
  verifica(c.completati > 0, "Overture completa altezze che OpenStreetMap non ha");
  verifica(c.edifici.length === lista.length, "nessun edificio di OpenStreetMap perso o doppio");
}
// dal browser: il deposito deve permettere le richieste dal sito dell'app (CORS), anche quelle parziali
const SITO = "https://obotechhub.github.io";
const rElenco = await fetch(`${BASE_OVERTURE}/?list-type=2&prefix=tiles/&delimiter=/`, { headers: { Origin: SITO } });
const permesso = (r: Response) => { const o = r.headers.get("access-control-allow-origin"); return o === "*" || o === SITO; };
verifica(rElenco.ok && permesso(rElenco), `elenco delle versioni leggibile dal sito dell'app (CORS: ${rElenco.headers.get("access-control-allow-origin") ?? "assente"})`);
const rPezzo = await fetch(`${BASE_OVERTURE}/tiles/${v}/buildings.pmtiles`, { headers: { Origin: SITO, Range: "bytes=0-16383" } });
const lungo = (await rPezzo.arrayBuffer()).byteLength;
verifica(rPezzo.status === 206 && lungo === 16384 && permesso(rPezzo), `richiesta parziale dal sito dell'app: stato ${rPezzo.status}, ${lungo} byte (CORS: ${rPezzo.headers.get("access-control-allow-origin") ?? "assente"})`);
const rPrima = await fetch(`${BASE_OVERTURE}/tiles/${v}/buildings.pmtiles`, { method: "OPTIONS", headers: { Origin: SITO, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "range" } });
const intest = (rPrima.headers.get("access-control-allow-headers") ?? "").toLowerCase();
verifica(rPrima.ok && permesso(rPrima) && (intest.includes("range") || intest === "*"), `richiesta preliminare del browser per «Range»: stato ${rPrima.status}, intestazioni ammesse «${intest}»`);

const riserva = tuttiDaOverture(ov.edifici);
verifica(riserva.edifici.length > 20, `riserva senza OpenStreetMap: ${riserva.edifici.length} edifici, ${riserva.tagliati} tagliati`);

if (errori.length) { console.error(`\n${errori.length} controlli non superati`); process.exit(1); }
console.log("\nDati Overture letti correttamente.");
