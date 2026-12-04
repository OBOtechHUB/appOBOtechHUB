import { describe, expect, it } from "vitest";
import { altezzaDaTesto, analizzaPianta, corpiDaPianta, layerPerContorno, MAX_IMPIANTI, sembraProspetto, type PoliCad } from "./analisiPianta";

const rett = (layer: string, x: number, y: number, w: number, h: number, chiusa = true): PoliCad => ({ layer, chiusa, punti: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });

describe("analisi della pianta CAD", () => {
  it("legge le altezze scritte nei testi", () => {
    expect(altezzaDaTesto("+12,50")).toBe(12.5);
    expect(altezzaDaTesto("H=9")).toBe(9);
    expect(altezzaDaTesto("h 2.5 m")).toBe(2.5);
    expect(altezzaDaTesto("quota +6.40")).toBe(6.4);
    expect(altezzaDaTesto("\\fArial|b0;Hgr 10")).toBe(10);
    expect(altezzaDaTesto("UTA 3")).toBeNull();
    expect(altezzaDaTesto("Capannone")).toBeNull();
  });
  it("riconosce corpi, impianti sul tetto, lucernari e doppioni (disegno in mm)", () => {
    const poli = [
      rett("EDIFICIO", 0, 0, 40000, 20000),           // corpo principale
      rett("EDIFICIO", 40000, 0, 15000, 10000),       // corpo accanto
      rett("EDIFICIO", 0, 0, 40000, 20000),           // doppione
      rett("IMPIANTI", 5000, 5000, 3000, 2000),       // UTA sul tetto
      rett("LUCERNARI", 20000, 8000, 2000, 2000),     // lucernario
      rett("EDIFICIO", 1000, 1000, 100, 100),         // troppo piccolo
    ];
    const el = analizzaPianta(poli, [
      { layer: "TESTI", x: 30000, y: 15000, testo: "+12,50" },
      { layer: "TESTI", x: 6000, y: 6000, testo: "UTA h 2,8" },
      { layer: "TESTI", x: 45000, y: 5000, testo: "H=8" },
    ], 0.001);
    const per = (r: string) => el.filter((e) => e.ruolo === r);
    expect(per("corpo")).toHaveLength(2);
    expect(per("impianto")).toHaveLength(1);
    expect(per("lucernario")).toHaveLength(1);
    expect(per("ignora")).toHaveLength(2);
    expect(per("corpo").map((e) => e.altezza).sort()).toEqual([12.5, 8]);
    expect(per("impianto")[0]!.altezza).toBe(2.8);
    const corpi = corpiDaPianta(el, 0.001, { corpo: 10, impianto: 1.5, lucernario: 0.6 });
    expect(corpi).toHaveLength(4);
    const uta = corpi.find((c) => c.nome.startsWith("Impianto"))!, luc = corpi.find((c) => c.nome.startsWith("Lucernario"))!;
    expect(uta.quotaBase).toBe(12.5); expect(uta.altezzaGronda).toBe(2.8);
    expect(luc.quotaBase).toBe(12.5); expect(luc.altezzaGronda).toBe(0.6);
    expect(uta.impronta[0]).toEqual([5, 5]);
  });
  it("una grande parte interna è un corpo (es. corpo più alto), non un impianto", () => {
    const el = analizzaPianta([rett("A", 0, 0, 30, 20), rett("A", 0, 0, 20, 20)], [], 1);
    expect(el.map((e) => e.ruolo)).toEqual(["corpo", "corpo"]);
  });
});

describe("prospetti scambiati per piante", () => {
  const q = (x: number, y: number, l: number, h: number): [number, number][] => [[x, y], [x + l, y], [x + l, y + h], [x, y + h]];
  it("contorni minuscoli o sottili senza un corpo intorno non sono corpi", () => {
    const el = analizzaPianta([{ layer: "A-ROOF", punti: q(0, 0, 7, 0.06), chiusa: true }, { layer: "A-ROOF", punti: q(20, 0, 0.6, 0.6), chiusa: true }, { layer: "A", punti: q(0, 10, 30, 20), chiusa: true }], [], 1);
    expect(el.filter((e) => e.ruolo === "corpo").map((e) => Math.round(e.area))).toEqual([600]);
    expect(el.filter((e) => e.ruolo === "ignora").length).toBe(2);
  });
  it("avviso dal nome del file o dal contenuto", () => {
    expect(sembraProspetto("--Elevation - HPS_Prospetto 01.dwg", [{ ruolo: "corpo", area: 600 }], [30, 20])).toMatch(/prospetto o una sezione/);
    expect(sembraProspetto("pianta coperture.dwg", [{ ruolo: "corpo", area: 600 }], [30, 20])).toBeNull();
    expect(sembraProspetto("disegno.dwg", [{ ruolo: "ignora", area: 0.4 }, { ruolo: "ignora", area: 0.2 }], [71.3, 41.4])).toMatch(/non sembra una pianta/);
    expect(sembraProspetto("disegno.dwg", [], [10, 10])).toBeNull();
  });
  it("accanto a un impianto un numero grande è la quota a cui arriva, non la sua altezza", () => {
    const base = { layer: "A", area: 1, testo: "" };
    const el = [
      { ...base, id: 0, punti: [[0, 0], [30, 0], [30, 20], [0, 20]] as [number, number][], area: 600, genitore: null, ruolo: "corpo" as const, altezza: 45.5 },
      { ...base, id: 1, punti: [[5, 5], [7, 5], [7, 7], [5, 7]] as [number, number][], genitore: 0, ruolo: "impianto" as const, altezza: 47 },
      { ...base, id: 2, punti: [[9, 5], [11, 5], [11, 7], [9, 7]] as [number, number][], genitore: 0, ruolo: "impianto" as const, altezza: 80 },
    ];
    const corpi = corpiDaPianta(el, 1, { corpo: 10, impianto: 1.5, lucernario: 0.6 });
    expect(corpi.map((c) => [c.quotaBase, c.altezzaGronda])).toEqual([[0, 45.5], [45.5, 1.5], [45.5, 1.5]]);
  });
});

describe("pezzi dell'edificio dentro la pianta (modelli BIM)", () => {
  const r = (x0: number, y0: number, x1: number, y1: number, layer: string) => ({ layer, chiusa: true, punti: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][] });
  it("i contorni chiusi dei layer di muri e facciate non diventano impianti sul tetto", () => {
    const el = analizzaPianta([r(0, 0, 100, 50, "15-roof"), r(10, 10, 12, 30, "15-wall"), r(20, 10, 22, 11, "15-curtain wall"), r(40, 20, 45, 25, "15-roof"), r(60, 20, 63, 23, "M-HVAC")], [], 1);
    const ruolo = (layer: string) => el.find((e) => e.layer === layer)?.ruolo;
    expect(ruolo("15-wall")).toBe("ignora");
    expect(ruolo("15-curtain wall")).toBe("ignora");
    expect(el.filter((e) => e.layer === "15-roof" && e.ruolo === "impianto").length).toBe(1);
    expect(ruolo("M-HVAC")).toBe("impianto");
  });
});

describe("«Seleziona tutti» i layer di una pianta BIM (Marco 04/12/2026: 2051 parti, import rifiutato)", () => {
  it("i pezzi dentro una macchina fanno parte della macchina, non sono altri impianti", () => {
    const el = analizzaPianta([rett("15-roof", 0, 0, 100, 50), rett("10-0-apparecchiature", 10, 10, 8, 4), rett("10-0-apparecchiature", 11, 11, 1, 1), rett("10-0-apparecchiature", 13, 11, 1, 1)], [], 1);
    expect(el.filter((e) => e.ruolo === "impianto").length).toBe(1);
  });
  it("un layer con centinaia di contorni piccoli (quadri elettrici, arredi) è di dettaglio: non si importa e lo dice", () => {
    const poli = [rett("15-roof", 0, 0, 200, 100), ...Array.from({ length: 150 }, (_, i) => rett("13-electrical eq", 5 + (i % 30) * 6, 5 + Math.floor(i / 30) * 15, 1, 1))];
    const el = analizzaPianta(poli, [], 1);
    expect(el.filter((e) => e.ruolo === "impianto").length).toBe(0);
    expect(el.filter((e) => e.motivo === "dettagli").length).toBe(150);
  });
  it("oltre MAX_IMPIANTI si tengono i più grandi", () => {
    const poli = [rett("15-roof", 0, 0, 1000, 1000), ...Array.from({ length: MAX_IMPIANTI + 20 }, (_, i) => rett("M-HVAC", 5 + (i % 20) * 40, 5 + Math.floor(i / 20) * 40, 2 + i * 0.01, 2))];
    const el = analizzaPianta(poli, [], 1);
    expect(el.filter((e) => e.ruolo === "impianto").length).toBe(MAX_IMPIANTI);
    expect(el.filter((e) => e.motivo === "troppi").every((e) => e.area < 2.3 * 2)).toBe(true);
  });
  it("apparecchiature e pilastri fuori dall'edificio non diventano corpi; il contorno usa solo i layer dell'involucro", () => {
    const el = analizzaPianta([rett("15-roof", 0, 0, 100, 50), rett("10-0-apparecchiature", 120, 0, 10, 5), rett("15-struct", 130, 20, 3, 3)], [], 1);
    expect(el.filter((e) => e.ruolo === "corpo").map((e) => e.layer)).toEqual(["15-roof"]);
    expect(layerPerContorno(["10-0-apparecchiature", "15-wall", "15-roof", "15-stairs", "Railings", "15-curtain panels", "15-curtain wall", "15-struct", "15-win", "13-electrical eq", "Sections", "15-floor", "15-doors"])).toEqual(["15-wall", "15-roof", "15-curtain wall", "15-struct", "15-floor"]);
  });
});
