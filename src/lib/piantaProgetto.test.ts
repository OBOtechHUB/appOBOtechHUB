import { describe, expect, test } from "vitest";
import { adProgetto, altezzePianta, piantaProgetto } from "./piantaProgetto";
import { leggiStato, strutturaRischio } from "./statoRischio";
import { calcolaZone } from "@/calcoli/rischio/rischioR1";
import { areaRaccolta } from "@/calcoli/rischio/areaRaccolta";
import type { ModelloEdificio } from "@/calcoli/edificio/tipi";

const corpo = (id: string, impronta: [number, number][], h: number, quotaBase = 0) => ({ id, nome: id, impronta, quotaBase, altezzaGronda: h, tipoTetto: "piano" as const, altezzaColmo: h });
const aL: ModelloEdificio = { corpi: [corpo("a", [[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]], 0)] };
const d = { L: 60, W: 50, H: 10, densita: 2, posizioneId: "isolata" };

describe("pianta del progetto per l'area di raccolta", () => {
  test("senza la scelta «pianta vera» resta il rettangolo L × W", () => {
    expect(piantaProgetto(d, aL)).toBeNull();
    expect(adProgetto(d, aL)).toBe(areaRaccolta(60, 50, 10));
    expect(strutturaRischio(d, leggiStato(null), aL).pianta).toBeNull();
  });
  test("pianta vera senza modello: rettangolo", () => {
    expect(adProgetto({ ...d, formaPianta: "pianta" }, { corpi: [] })).toBe(areaRaccolta(60, 50, 10));
  });
  test("pianta a L: AD più piccola del rettangolo d'ingombro, usata anche dal rischio", () => {
    const dp = { ...d, formaPianta: "pianta" as const };
    const ad = adProgetto(dp, aL);
    expect(ad).toBeLessThan(areaRaccolta(60, 50, 10));
    const stato = leggiStato(null), st = strutturaRischio(dp, stato, aL), rett = strutturaRischio(d, stato, aL);
    const e = calcolaZone(st, stato.zone, { lps: "nessuno", spd: "nessuno" }), r = calcolaZone(rett, stato.zone, { lps: "nessuno", spd: "nessuno" });
    expect(e.AD).toBeCloseTo(ad, 6);
    expect(e.ND).toBeLessThan(r.ND);
    expect(e.AM).toBeLessThanOrEqual(r.AM * 1.0001);
  });
  test("altezze: quella del corpo se c'è, altrimenti H; corpo sopra un altro = quota + altezza", () => {
    const m: ModelloEdificio = { corpi: [corpo("basso", [[0, 0], [100, 0], [100, 60], [0, 60]], 10), corpo("torre", [[40, 20], [60, 20], [60, 40], [40, 40]], 32, 10), corpo("senza", [[0, 60], [10, 60], [10, 70], [0, 70]], 0)] };
    expect(altezzePianta({ L: 0, W: 0, H: 42 }, m)).toEqual([10, 42, 42]);
    const ad = adProgetto({ L: 100, W: 70, H: 42, formaPianta: "pianta" }, m);
    expect(ad).toBeLessThan(areaRaccolta(100, 70, 42));
    expect(ad).toBeGreaterThan(areaRaccolta(20, 20, 42));
  });
});
