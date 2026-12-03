import { describe, expect, it } from "vitest";
import type { PoliCad, P2 } from "./analisiPianta";
import { areaPoligono } from "./analisiPianta";
import { campioneTratti, nellaZona, visteDelDisegno } from "./viste";
import { contornoEsterno } from "./contornoEsterno";

const linea = (a: P2, b: P2, layer = "A-WALL"): PoliCad => ({ layer, punti: [a, b], chiusa: false });
/** rettangolo fatto di tante linee corte (come i muri esplosi da un blocco), con una porta aperta su un lato */
function muri(x: number, y: number, w: number, h: number, porta = 0, layer = "A-WALL"): PoliCad[] {
  const out: PoliCad[] = [], passo = 500;
  const lato = (a: P2, b: P2, salta = 0) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / passo); for (let i = 0; i < n; i++) { if (salta && i * passo >= l / 2 - salta / 2 && i * passo < l / 2 + salta / 2) continue; out.push(linea([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n], layer)); } };
  lato([x, y], [x + w, y], porta); lato([x + w, y], [x + w, y + h]); lato([x + w, y + h], [x, y + h]); lato([x, y + h], [x, y]);
  // muri interni: non devono cambiare il contorno esterno
  lato([x + w / 3, y], [x + w / 3, y + h]); lato([x, y + h / 2], [x + w, y + h / 2]);
  return out;
}

describe("disegni separati nello stesso file", () => {
  // pianta 60 × 40 m, prospetto 60 × 25 m a 30 m di distanza, e una scritta isolata (in millimetri)
  const pianta = muri(0, 0, 60000, 40000), prospetto = muri(90000, 0, 60000, 25000), scritta = [linea([40000, 80000], [41000, 80000], "TESTI")];
  const tutto = [...pianta, ...prospetto, ...scritta];

  it("trova i due disegni e scarta le briciole", () => {
    const v = visteDelDisegno(tutto);
    expect(v).toHaveLength(2);
    const a = v.find((z) => z.x0 < 30000)!, b = v.find((z) => z.x0 > 30000)!;
    expect((a.x1 - a.x0) / 1000).toBeCloseTo(60, -1); expect((a.y1 - a.y0) / 1000).toBeCloseTo(40, -1);
    expect((b.x1 - b.x0) / 1000).toBeCloseTo(60, -1); expect((b.y1 - b.y0) / 1000).toBeCloseTo(25, -1);
  });

  it("un disegno solo resta uno, anche con i vuoti dentro", () => {
    expect(visteDelDisegno(pianta)).toHaveLength(1);
    expect(visteDelDisegno([])).toHaveLength(0);
  });

  it("la zona scelta tiene solo le sue linee e i suoi testi", () => {
    const v = visteDelDisegno(tutto).find((z) => z.x0 < 30000)!;
    const d = nellaZona(tutto, [{ layer: "T", x: 1000, y: 1000, testo: "+12,50" }, { layer: "T", x: 100000, y: 1000, testo: "fuori" }], v);
    expect(d.poli).toHaveLength(pianta.length);
    expect(d.testi.map((t) => t.testo)).toEqual(["+12,50"]);
  });

  it("il campione per l'anteprima non supera il massimo", () => {
    expect(campioneTratti(tutto, 100).length).toBeLessThanOrEqual(110);
    expect(campioneTratti(tutto, 1e6)).toHaveLength(tutto.length);
  });
});

describe("contorno esterno delle linee", () => {
  it("muri a linee spezzate con una porta: un solo contorno, area dell'edificio", () => {
    const c = contornoEsterno(muri(1000, 2000, 60000, 40000, 800));
    expect(c).toHaveLength(1);
    const area = Math.abs(areaPoligono(c[0]!)) / 1e6;
    expect(area).toBeGreaterThan(2400 * 0.97); expect(area).toBeLessThan(2400 * 1.03);
    expect(c[0]!.length).toBeLessThanOrEqual(12); // un rettangolo, non mille scalini
  });

  it("pianta a L: il contorno segue la rientranza (non è l'involucro convesso)", () => {
    const l = [...muri(0, 0, 60000, 20000), ...muri(0, 20000, 20000, 30000)];
    const c = contornoEsterno(l);
    expect(c).toHaveLength(1);
    const area = Math.abs(areaPoligono(c[0]!)) / 1e6;
    expect(area).toBeGreaterThan(1800 * 0.96); expect(area).toBeLessThan(1800 * 1.04);
  });

  it("due corpi staccati danno due contorni; niente linee, niente contorno", () => {
    expect(contornoEsterno([...muri(0, 0, 30000, 20000), ...muri(50000, 0, 30000, 20000)])).toHaveLength(2);
    expect(contornoEsterno([])).toHaveLength(0);
  });
});
