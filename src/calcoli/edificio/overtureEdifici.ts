/**
 * Edifici di Overture Maps dai riquadri vettoriali (strati «building» e «building_part»).
 * Servono a tre cose, in ordine: completare le altezze che mancano agli edifici di OpenStreetMap (stesso
 * identificativo OSM), aggiungere gli edifici che su OpenStreetMap non ci sono (impronte ricavate dalle immagini),
 * e fare da riserva quando il servizio di OpenStreetMap non risponde.
 * Le altezze Overture che non vengono da OpenStreetMap sono stime da immagini: vanno sempre controllate.
 * Logica pura: nessun accesso a rete.
 */
import { areaAnello, poligoni, type StratoMvt, type ValoreMvt } from "@/calcoli/mappa/mvt";
import { puntoDaRiquadro } from "@/calcoli/mappa/pmtiles";
import { puntoDentro, type EdificioOSM } from "./osmEdifici";

type LL = [number, number];

export interface EdificioOverture {
  /** identificativo Overture (GERS) */
  id: string;
  /** identificativo OpenStreetMap corrispondente ("way/123", "relation/45") se il contorno viene da lì */
  osm: string | null;
  parte: boolean;
  /** per le parti: identificativo Overture dell'edificio */
  idEdificio: string | null;
  nome: string;
  punti: LL[];
  /** area del contorno in unità del riquadro (serve a scegliere tra più copie) */
  area: number;
  /** il contorno tocca il bordo del riquadro: in questo riquadro l'edificio è tagliato */
  tagliato: boolean;
  /** contorno in più pezzi separati in questo riquadro (si tiene il più grande) */
  pezzi: number;
  altezza: number | null;
  /** altezza calcolata dai piani (3 m per piano) */
  daPiani: boolean;
  /** insieme di dati da cui viene l'altezza ("OpenStreetMap", "Microsoft ML Buildings"…) */
  fonteAltezza: string | null;
  fonteContorno: string;
  quotaBase: number;
  tetto: "piano" | "falde";
  altezzaTetto: number;
  sotterraneo: boolean;
}

interface Fonte { dataset?: string; record_id?: string; property?: string }

const numero = (v: ValoreMvt | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Fonti di un elemento (campo «sources», testo JSON). Se non si legge: elenco vuoto. */
export function fontiDi(v: ValoreMvt | undefined): Fonte[] {
  if (typeof v !== "string" || !v) return [];
  try { const j: unknown = JSON.parse(v); return Array.isArray(j) ? (j as Fonte[]).filter((f) => f && typeof f === "object") : []; } catch { return []; }
}

/** "w360134030@5" → "way/360134030"; "r2459543@1" → "relation/2459543" */
export function idOsmDa(recordId: string | undefined): string | null {
  const m = /^([wr])(\d+)(@\d+)?$/.exec(recordId ?? "");
  return m ? `${m[1] === "w" ? "way" : "relation"}/${m[2]}` : null;
}

/** Margine dei riquadri (64 unità su 4096): un contorno che arriva lì è stato tagliato. */
const margine = (estensione: number) => (64 * estensione) / 4096;

export function edificiDaRiquadro(strati: StratoMvt[], z: number, x: number, y: number): EdificioOverture[] {
  const out: EdificioOverture[] = [];
  for (const s of strati) {
    if (s.nome !== "building" && s.nome !== "building_part") continue;
    const parte = s.nome === "building_part", m = margine(s.estensione), minimo = -m, massimo = s.estensione + m;
    for (const e of s.elementi) {
      const p = e.proprieta, id = typeof p["id"] === "string" ? p["id"] : "";
      if (e.tipo !== 3 || !id) continue;
      const pol = poligoni(e.anelli);
      if (!pol.length) continue;
      const grande = pol.reduce((a, b) => (Math.abs(areaAnello(b.esterno)) > Math.abs(areaAnello(a.esterno)) ? b : a));
      const tagliato = e.anelli.some((r) => r.some((q) => q[0] <= minimo || q[0] >= massimo || q[1] <= minimo || q[1] >= massimo));
      const fonti = fontiDi(p["sources"]);
      const contorno = fonti.find((f) => !f.property) ?? fonti[0];
      const fonteContorno = contorno?.dataset || (typeof p["@geometry_source"] === "string" ? p["@geometry_source"] : "") || "Overture";
      const piani = numero(p["num_floors"]), hTetto = numero(p["roof_height"]) ?? 0;
      let altezza = numero(p["height"]), daPiani = false, fonteAltezza: string | null = null;
      if (altezza != null && altezza > 0) fonteAltezza = fonti.find((f) => f.property === "/properties/height")?.dataset || fonteContorno;
      else if (piani != null && piani > 0) { altezza = piani * 3 + hTetto; daPiani = true; fonteAltezza = fonti.find((f) => f.property === "/properties/num_floors")?.dataset || fonteContorno; }
      else altezza = null;
      const forma = typeof p["roof_shape"] === "string" ? p["roof_shape"].toLowerCase() : "";
      out.push({
        id, osm: /openstreetmap/i.test(fonteContorno) ? idOsmDa(contorno?.record_id) : null, parte, idEdificio: parte && typeof p["building_id"] === "string" ? p["building_id"] : null,
        nome: typeof p["@name"] === "string" && p["@name"] ? p["@name"] : "",
        punti: grande.esterno.map((q) => puntoDaRiquadro(z, x, y, q[0], q[1], s.estensione)), area: Math.abs(areaAnello(grande.esterno)), tagliato, pezzi: pol.length,
        altezza: altezza == null ? null : Math.round(altezza * 10) / 10, daPiani, fonteAltezza, fonteContorno,
        quotaBase: numero(p["min_height"]) ?? (numero(p["min_floor"]) ?? 0) * 3,
        tetto: /gabled|hipped|pitched|mansard/.test(forma) && hTetto > 0 ? "falde" : "piano", altezzaTetto: hTetto, sotterraneo: p["is_underground"] === true,
      });
    }
  }
  return out;
}

/** Un edificio a cavallo di due riquadri compare in tutti e due: si tiene la copia intera, altrimenti la più grande. */
export function unisciRiquadri(liste: EdificioOverture[][]): EdificioOverture[] {
  const per = new Map<string, EdificioOverture>();
  for (const e of liste.flat()) {
    const chiave = `${e.parte ? "p" : "e"}:${e.id}`, gia = per.get(chiave);
    if (!gia || (gia.tagliato && !e.tagliato) || (gia.tagliato === e.tagliato && e.area > gia.area)) per.set(chiave, e);
  }
  return [...per.values()];
}

/** Riquadri (allo zoom z) che coprono un rettangolo geografico. */
export function riquadriDi(sud: number, ovest: number, nord: number, est: number, z: number, riquadroDi: (lat: number, lon: number, z: number) => { x: number; y: number }): { x: number; y: number }[] {
  const a = riquadroDi(nord, ovest, z), b = riquadroDi(sud, est, z), out: { x: number; y: number }[] = [];
  for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) out.push({ x, y });
  return out;
}

const etichettaFonte = (f: string | null) => (f && !/openstreetmap/i.test(f) ? `Overture · ${f}` : "Overture");

/**
 * Completa le altezze mancanti degli edifici di OpenStreetMap con quelle di Overture (stesso identificativo OSM).
 * Le altezze già presenti su OpenStreetMap non si toccano. Restituisce copie: l'elenco di partenza non cambia.
 */
export function completaAltezze(osm: EdificioOSM[], ov: EdificioOverture[]): { edifici: EdificioOSM[]; completati: number } {
  const per = new Map<string, EdificioOverture>();
  for (const e of ov) if (e.osm && e.altezza != null && e.altezza > 0 && !e.sotterraneo) { const gia = per.get(e.osm); if (!gia || (gia.daPiani && !e.daPiani)) per.set(e.osm, e); }
  let completati = 0;
  const completa = (e: EdificioOSM): EdificioOSM => {
    const parti = e.parti.map(completa), o = e.altezza == null ? per.get(e.id) : undefined;
    if (!o) return { ...e, parti };
    completati++;
    return { ...e, parti, altezza: o.altezza, stimata: true, fonteAltezza: etichettaFonte(o.fonteAltezza) };
  };
  return { edifici: osm.map(completa), completati };
}

const centro = (pts: LL[]): LL => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

function comeOsm(e: EdificioOverture, parti: EdificioOSM[] = []): EdificioOSM {
  const fonte = /openstreetmap/i.test(e.fonteContorno) ? "OpenStreetMap" : `impronta da immagini, ${e.fonteContorno}`;
  return {
    id: `overture/${e.id}`, nome: e.nome || (e.parte ? "Parte di edificio" : `Edificio (${fonte})`), punti: e.punti, parte: e.parte,
    altezza: e.altezza, quotaBase: e.quotaBase, tetto: e.tetto, altezzaTetto: e.altezzaTetto, stimata: e.altezza != null && (e.daPiani || !/openstreetmap/i.test(e.fonteAltezza ?? "")),
    parti, approssimato: true, ...(e.altezza != null ? { fonteAltezza: etichettaFonte(e.fonteAltezza) } : {}),
  };
}

/**
 * Edifici di Overture da aggiungere a quelli di OpenStreetMap: solo quelli che su OpenStreetMap non ci sono
 * (contorno da altre fonti), interi (non tagliati dal bordo del riquadro) e non sovrapposti a un edificio già trovato.
 */
export function soloOverture(ov: EdificioOverture[], osm: EdificioOSM[]): { edifici: EdificioOSM[]; tagliati: number } {
  let tagliati = 0;
  const out: EdificioOSM[] = [];
  for (const e of ov) {
    if (e.parte || e.sotterraneo || e.osm || /openstreetmap/i.test(e.fonteContorno) || e.punti.length < 3) continue;
    if (e.tagliato) { tagliati++; continue; }
    const c = centro(e.punti);
    if (osm.some((o) => puntoDentro(c, o.punti) || puntoDentro(centro(o.punti), e.punti))) continue;
    out.push(comeOsm(e));
  }
  return { edifici: out, tagliati };
}

/** Riserva quando OpenStreetMap non risponde: tutti gli edifici interi di Overture, con le loro parti. */
export function tuttiDaOverture(ov: EdificioOverture[]): { edifici: EdificioOSM[]; tagliati: number } {
  let tagliati = 0;
  const partiPer = new Map<string, EdificioOSM[]>();
  for (const p of ov) if (p.parte && p.idEdificio && !p.tagliato && !p.sotterraneo && p.punti.length >= 3) partiPer.set(p.idEdificio, [...(partiPer.get(p.idEdificio) ?? []), comeOsm(p)]);
  const out: EdificioOSM[] = [];
  for (const e of ov) {
    if (e.parte || e.sotterraneo || e.punti.length < 3) continue;
    if (e.tagliato) { tagliati++; continue; }
    out.push(comeOsm(e, partiPer.get(e.id) ?? []));
  }
  return { edifici: out, tagliati };
}
