import { describe, it, expect } from "vitest";
import { letturaDaPolilinee, unisciLetture } from "./letturaCad";
import type { PoliCad } from "@/calcoli/importazione/analisiPianta";

const rett = (w: number, h: number, layer = "A"): PoliCad => ({ layer, chiusa: true, punti: [[0, 0], [w, 0], [w, h], [0, h]] });

describe("planimetria e prospetti in file separati", () => {
  it("i disegni si affiancano senza sovrapporsi, nell'unità del primo", () => {
    // disegni veri: tante linee (una vista con pochissimi tratti non conta come disegno)
    const righe = (w: number, h: number, layer: string): PoliCad[] => Array.from({ length: 60 }, (_, i) => ({ layer, chiusa: false, punti: [[0, (h * i) / 59], [w, (h * i) / 59]] as [number, number][] }));
    const pianta = letturaDaPolilinee([rett(40, 20), ...righe(40, 20, "A")], "m"), prospetto = letturaDaPolilinee([rett(40000, 9000, "P"), ...righe(40000, 9000, "P")], "mm");
    const r = unisciLetture([pianta, prospetto]);
    expect(r.unita).toBe("m");
    const p = r.tratti.find((t) => t.layer === "P" && t.chiusa)!, xs = p.punti.map((q) => q[0]), ys = p.punti.map((q) => q[1]);
    expect(Math.min(...xs)).toBeGreaterThan(40);           // a destra della pianta, staccato
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(40); // millimetri → metri
    expect(Math.max(...ys)).toBeCloseTo(9);
    expect(r.viste.length).toBeGreaterThanOrEqual(2);
  });
  it("un file solo resta com'è", () => { const a = letturaDaPolilinee([rett(10, 5)], "m"); expect(unisciLetture([a])).toBe(a); });
});

describe("briciole lontane nei file", () => {
  it("un oggetto dimenticato a chilometri non allontana i disegni: restano tutti riconoscibili", () => {
    const righe = (w: number, h: number, layer: string): PoliCad[] => Array.from({ length: 60 }, (_, i) => ({ layer, chiusa: false, punti: [[0, (h * i) / 59], [w, (h * i) / 59]] as [number, number][] }));
    const briciola: PoliCad = { layer: "X", chiusa: false, punti: [[5_000_000, 0], [5_000_010, 0]] };
    const pianta = letturaDaPolilinee([...righe(60000, 40000, "A"), briciola], "mm");
    const sezioni = [1, 2, 3, 4].map((n) => letturaDaPolilinee(righe(50000, 15000, `S${n}`), "mm"));
    const r = unisciLetture([pianta, ...sezioni]);
    expect(r.viste.length).toBe(5);
    expect(Math.max(...r.dimensioni)).toBeLessThan(400000); // cinque disegni affiancati, non chilometri
    expect(r.zona(r.viste[0]!).tratti.every((t) => t.layer === "A")).toBe(true); // la prima vista è la pianta
  });
});
