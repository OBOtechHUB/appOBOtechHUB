import { describe, expect, it } from "vitest";
import { completaAltezze, edificiDaRiquadro, fontiDi, idOsmDa, riquadriDi, soloOverture, tuttiDaOverture, unisciRiquadri } from "./overtureEdifici";
import { riquadroDi } from "@/calcoli/mappa/pmtiles";
import type { StratoMvt, ValoreMvt } from "@/calcoli/mappa/mvt";
import type { EdificioOSM } from "./osmEdifici";

// campo «sources» come nei riquadri veri (2026-11-18.0)
const fonteOsm = (id: string) => ({ resource: "planet", license: "ODbL-1.0", record_id: id, provider: "osm", property: "", dataset: "OpenStreetMap" });
const fonteMl = (proprieta = "") => ({ resource: "ml_buildings", confidence: 0.97, license: "ODbL-1.0", provider: "microsoft", property: proprieta, dataset: "Microsoft ML Buildings" });
// quadrato in senso «esterno» (area positiva con y verso il basso)
const quadrato = (x: number, y: number, l: number): [number, number][] => [[x, y], [x + l, y], [x + l, y + l], [x, y + l]];
const el = (id: string, anelli: [number, number][][], p: Record<string, ValoreMvt>, fonti: unknown[]) => ({ id: null, tipo: 3, anelli, proprieta: { id, is_underground: false, sources: JSON.stringify(fonti), ...p } });
const strato = (nome: string, elementi: ReturnType<typeof el>[]): StratoMvt => ({ nome, estensione: 4096, elementi });

describe("edifici Overture", () => {
  it("identificativo OSM e fonti", () => {
    expect(idOsmDa("w360134030@5")).toBe("way/360134030");
    expect(idOsmDa("r2459543@1")).toBe("relation/2459543");
    expect(idOsmDa("n12@1")).toBeNull();
    expect(idOsmDa(undefined)).toBeNull();
    expect(fontiDi("non json")).toEqual([]);
    expect(fontiDi(JSON.stringify([fonteOsm("w1@1")]))[0]!.dataset).toBe("OpenStreetMap");
  });

  const riquadro = [strato("building", [
    el("a", [quadrato(100, 100, 50)], { height: 16.80854606628418, num_floors: 5 }, [fonteOsm("w10@2"), fonteMl("/properties/height")]),
    el("b", [quadrato(300, 100, 60)], { height: 12, roof_shape: "gabled", roof_height: 3, min_height: 2, "@name": "Municipio" }, [fonteOsm("r20@1")]),
    el("c", [quadrato(600, 100, 40)], { num_floors: 2 }, [fonteOsm("w30@1")]),
    el("d", [quadrato(900, 100, 80)], { height: 7.26 }, [fonteMl()]),
    el("e", [quadrato(-64, 500, 100)], { height: 5 }, [fonteMl()]),
    el("f", [quadrato(1200, 100, 30)], {}, [fonteMl()]),
    el("g", [quadrato(1500, 100, 30)], { height: 4, is_underground: true }, [fonteMl()]),
  ]), strato("building_part", [el("a1", [quadrato(110, 110, 10)], { building_id: "a", height: 30, min_height: 16 }, [fonteOsm("w11@1")])]), strato("altro", [el("z", [quadrato(0, 0, 10)], {}, [])])];
  const ed = edificiDaRiquadro(riquadro, 14, 8541, 5889);

  it("legge altezze, fonti, tetto e taglio", () => {
    expect(ed).toHaveLength(8);
    const per = Object.fromEntries(ed.map((e) => [e.id, e]));
    expect(per["a"]).toMatchObject({ osm: "way/10", altezza: 16.8, daPiani: false, fonteAltezza: "Microsoft ML Buildings", fonteContorno: "OpenStreetMap", tagliato: false, parte: false });
    expect(per["b"]).toMatchObject({ osm: "relation/20", altezza: 12, fonteAltezza: "OpenStreetMap", tetto: "falde", altezzaTetto: 3, quotaBase: 2, nome: "Municipio" });
    expect(per["c"]).toMatchObject({ altezza: 6, daPiani: true });
    expect(per["d"]).toMatchObject({ osm: null, altezza: 7.3, fonteContorno: "Microsoft ML Buildings" });
    expect(per["e"]!.tagliato).toBe(true);
    expect(per["f"]!.altezza).toBeNull();
    expect(per["g"]!.sotterraneo).toBe(true);
    expect(per["a1"]).toMatchObject({ parte: true, idEdificio: "a", altezza: 30, quotaBase: 16 });
    // posizione: dentro il riquadro di Torino, ordine dei punti conservato
    const [lat, lon] = per["a"]!.punti[0]!;
    expect(lat).toBeGreaterThan(45.06); expect(lat).toBeLessThan(45.09); expect(lon).toBeGreaterThan(7.66); expect(lon).toBeLessThan(7.70);
    expect(per["a"]!.punti).toHaveLength(4);
  });

  it("dimensioni: 50 unità di riquadro a zoom 14 a Torino sono circa 21 m", () => {
    const p = ed.find((e) => e.id === "a")!.punti, m = (a: [number, number], b: [number, number]) => Math.hypot((b[0] - a[0]) * 111_320, (b[1] - a[1]) * 111_320 * Math.cos((45.07 * Math.PI) / 180));
    // lato del riquadro = 40 075 km · cos(45,07°) / 2^14 = 1727 m → 50/4096 = 21,1 m
    expect(m(p[0]!, p[1]!)).toBeGreaterThan(20.5); expect(m(p[0]!, p[1]!)).toBeLessThan(21.6);
    expect(m(p[1]!, p[2]!)).toBeGreaterThan(20.5); expect(m(p[1]!, p[2]!)).toBeLessThan(21.6);
  });

  it("stesso edificio in due riquadri: vince la copia intera", () => {
    const intero = { ...ed.find((e) => e.id === "e")!, tagliato: false, area: 50 }, uniti = unisciRiquadri([ed, [intero]]);
    expect(uniti).toHaveLength(8);
    expect(uniti.find((e) => e.id === "e")!.tagliato).toBe(false);
    const piuGrande = { ...ed.find((e) => e.id === "e")!, area: 1e9 };
    expect(unisciRiquadri([ed, [piuGrande]]).find((e) => e.id === "e")!.area).toBe(1e9);
  });

  const osm = (id: string, altezza: number | null, parti: EdificioOSM[] = []): EdificioOSM => ({ id, nome: "Edificio OSM", punti: ed.find((e) => e.osm === id)?.punti ?? [[0, 0], [0, 1], [1, 1]], parte: false, altezza, quotaBase: 0, tetto: "piano", altezzaTetto: 0, stimata: false, parti });

  it("completa solo le altezze che mancano, anche nelle parti, senza toccare l'elenco di partenza", () => {
    const partenza = [osm("way/10", null, [osm("way/11", null)]), osm("relation/20", 15), osm("way/30", null), osm("way/999", null)];
    const copia = JSON.stringify(partenza), r = completaAltezze(partenza, ed);
    expect(JSON.stringify(partenza)).toBe(copia);
    expect(r.completati).toBe(3);
    expect(r.edifici[0]).toMatchObject({ altezza: 16.8, stimata: true, fonteAltezza: "Overture · Microsoft ML Buildings" });
    expect(r.edifici[0]!.parti[0]).toMatchObject({ altezza: 30, fonteAltezza: "Overture" });
    expect(r.edifici[1]).toMatchObject({ altezza: 15, stimata: false }); // OSM aveva già l'altezza
    expect(r.edifici[1]!.fonteAltezza).toBeUndefined();
    expect(r.edifici[2]).toMatchObject({ altezza: 6, stimata: true });
    expect(r.edifici[3]!.altezza).toBeNull();
  });

  it("aggiunge solo gli edifici che OpenStreetMap non ha, interi e non sovrapposti", () => {
    const r = soloOverture(ed, [osm("way/10", null)]);
    expect(r.edifici.map((e) => e.id)).toEqual(["overture/d", "overture/f"]);
    expect(r.tagliati).toBe(1);
    expect(r.edifici[0]).toMatchObject({ altezza: 7.3, stimata: true, approssimato: true, fonteAltezza: "Overture · Microsoft ML Buildings" });
    expect(r.edifici[1]!.altezza).toBeNull();
    // un edificio OSM nello stesso punto: quello Overture non si aggiunge
    const sopra: EdificioOSM = { ...osm("way/777", null), punti: ed.find((e) => e.id === "d")!.punti };
    expect(soloOverture(ed, [sopra]).edifici.map((e) => e.id)).toEqual(["overture/f"]);
  });

  it("riserva senza OpenStreetMap: edifici interi con le parti, sotterranei esclusi", () => {
    const r = tuttiDaOverture(ed);
    expect(r.edifici.map((e) => e.id)).toEqual(["overture/a", "overture/b", "overture/c", "overture/d", "overture/f"]);
    expect(r.tagliati).toBe(1);
    expect(r.edifici[0]!.parti).toHaveLength(1);
    expect(r.edifici[1]).toMatchObject({ nome: "Municipio", stimata: false, tetto: "falde", approssimato: true });
    expect(r.edifici[2]!.stimata).toBe(true); // dai piani
  });

  it("riquadri che coprono la vista della mappa", () => {
    const uno = riquadriDi(45.070, 7.686, 45.071, 7.687, 14, riquadroDi);
    expect(uno).toEqual([{ x: 8541, y: 5889 }]);
    const piu = riquadriDi(45.065, 7.680, 45.077, 7.700, 14, riquadroDi);
    expect(piu.length).toBeGreaterThanOrEqual(2); expect(piu.length).toBeLessThanOrEqual(6);
    expect(piu).toContainEqual({ x: 8541, y: 5889 });
  });
});
