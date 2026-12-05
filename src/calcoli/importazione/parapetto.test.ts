import { describe, expect, it } from "vitest";
import { parapettoDaPianta, riassumiCoperture } from "./parapetto";
import { analizzaProspetto } from "./prospetto";
import { contornoEsterno } from "./contornoEsterno";
import type { PoliCad } from "./analisiPianta";

const linea = (layer: string, x1: number, y1: number, x2: number, y2: number): PoliCad => ({ layer, punti: [[x1, y1], [x2, y2]], chiusa: false });
const rett = (layer: string, x: number, y: number, w: number, h: number): PoliCad => ({ layer, punti: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], chiusa: true });

describe("copertura dalle sezioni (Marco 05/12/2026: 24,5 m era la cima dei camini)", () => {
  // sezione in mm: facciata di pannelli fino a 14,2 m, muri del bordo fino a 15,0 m, volume alto fino a 21 m, camino fino a 24,5 m
  const tratti: PoliCad[] = [
    linea("15-floor", 0, 0, 100000, 0),
    ...Array.from({ length: 30 }, (_, i) => linea("15-curtain panels", i * 2000, 0, i * 2000, 14200)), linea("15-curtain panels", 0, 14200, 60000, 14200),
    linea("15-wall", 60000, 0, 60000, 15000), linea("15-wall", 60000, 15000, 100000, 15000), linea("15-wall", 100000, 0, 100000, 15000),
    linea("15-wall", 70000, 15000, 70000, 21000), linea("15-wall", 70000, 21000, 90000, 21000), linea("15-wall", 90000, 15000, 90000, 21000),
    rett("13-electrical eq", 10000, 14200, 2500, 10300), // camino
  ];
  it("copertura 14,2 m, bordo 15,0 m, volume alto 21 m; la sommità resta 24,5 m", () => {
    const a = analizzaProspetto(tratti, [], 0.001, { zeroLibero: true });
    expect(a.sommita).toBeCloseTo(24.5, 1);
    expect(a.copertura).toEqual({ quota: 14.2, bordo: 15, superiori: [21] });
  });
  it("riassunto di più sezioni: la quota che torna più spesso, il volume alto visto in almeno due", () => {
    expect(riassumiCoperture([{ quota: 14.2, bordo: 15, superiori: [21] }, { quota: 15, bordo: null, superiori: [21, 30] }, { quota: 14.2, bordo: 15, superiori: [21] }])).toEqual({ tetto: 14.2, bordo: 15, superiori: [21] });
  });
});

describe("parapetto verificato sulla pianta", () => {
  const contorno: [number, number][] = [[0, 0], [100, 0], [100, 50], [0, 50]];
  it("solo dove la pianta ha muri o pannelli vicino al bordo, con lo spessore dei pannelli", () => {
    const pannelli = Array.from({ length: 40 }, (_, i) => rett("15-curtain panels", 10 + i * 1.2, 0, 1.18, 0.05)); // 48 m sul lato sud
    const e = parapettoDaPianta(contorno, pannelli, 14.2, 0.8);
    expect(e.tuttoIlBordo).toBe(false);
    expect(e.lunghezza).toBeGreaterThan(46);
    expect(e.lunghezza).toBeLessThan(50);
    expect(e.spessore).toBeCloseTo(0.05, 3);
    expect(e.tratti.every((t) => t.quotaBase === 14.2 && t.altezzaGronda === 0.8 && t.ruolo === "parapetto")).toBe(true);
  });
  it("senza niente nella pianta: su tutto il perimetro, e lo dice", () => {
    const e = parapettoDaPianta(contorno, [], 14.2, 0.8);
    expect(e.tuttoIlBordo).toBe(true);
    expect(e.lunghezza).toBeCloseTo(300, 0);
  });
});

describe("zone chiuse dai muri dentro l'edificio (volume alto)", () => {
  it("trova il rettangolo interno anche con un varco di 3 m", () => {
    const muri: PoliCad[] = [rett("15-wall", 0, 0, 190, 100), linea("15-wall", 20, 20, 160, 20), linea("15-wall", 160, 20, 160, 68), linea("15-wall", 160, 68, 20, 68), linea("15-wall", 20, 68, 20, 40), linea("15-wall", 20, 37, 20, 20)];
    const z = contornoEsterno(muri, { regioni: true, areaMinima: 0.02 });
    const interna = z.find((p) => { const xs = p.map((q) => q[0]); return Math.max(...xs) - Math.min(...xs) < 150; });
    expect(interna).toBeDefined();
    const xs = interna!.map((q) => q[0]), ys = interna!.map((q) => q[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(138);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(46);
  });
});
