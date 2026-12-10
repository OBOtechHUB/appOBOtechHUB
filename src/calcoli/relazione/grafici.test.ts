import { describe, it, expect } from "vitest";
import { barreLog, graficoSfera, piantaCopertura, graficoSeparazione, schemaSorgenti, curvaCorrente, flussoValutazione, PROBABILITA_CORRENTE } from "./grafici";
import type { Asta, Conduttore, Corpo } from "@/calcoli/edificio/tipi";

const svgValido = (s: string) => { expect(s.trimStart().startsWith("<svg")).toBe(true); expect(s.trimEnd().endsWith("</svg>")).toBe(true); expect(s).not.toMatch(/NaN|undefined|Infinity/); };

describe("grafici della relazione (SVG)", () => {
  it("probabilità della corrente di fulmine: tabella decrescente tra 0 e 1", () => {
    for (let k = 1; k < PROBABILITA_CORRENTE.length; k++) {
      expect(PROBABILITA_CORRENTE[k]![0]).toBeGreaterThan(PROBABILITA_CORRENTE[k - 1]![0]);
      expect(PROBABILITA_CORRENTE[k]![1]).toBeLessThan(PROBABILITA_CORRENTE[k - 1]![1]);
    }
    expect(PROBABILITA_CORRENTE.every(([i, p]) => i > 0 && p > 0 && p < 1)).toBe(true);
  });

  it("ogni grafico è un SVG completo, senza numeri rotti", () => {
    svgValido(barreLog({ categorie: ["Zona 1", "Zona 2"], serie: [{ nome: "R1", valori: [2e-5, 4e-7] }, { nome: "R2", valori: [1e-3, 0] }], soglia: { valore: 1e-5, etichetta: "RT" }, asseY: "Rischio" }));
    svgValido(graficoSfera(30, 10));
    svgValido(graficoSfera(60, null));
    svgValido(graficoSeparazione(0.06, 0.5, 1, [{ l: 12, d: 0.4, conforme: true, nome: "UTA" }, { l: 30, d: 0.2, conforme: false, nome: "Antenna" }]));
    svgValido(schemaSorgenti());
    svgValido(curvaCorrente("II", 5, 150));
    svgValido(flussoValutazione());
  });

  it("barre: compaiono categorie, serie e soglia", () => {
    const s = barreLog({ categorie: ["Uffici", "Magazzino"], serie: [{ nome: "Rischio R1", valori: [2e-5, 4e-7] }], soglia: { valore: 1e-5, etichetta: "Rischio tollerabile" }, asseY: "R" });
    for (const t of ["Uffici", "Magazzino", "Rischio R1", "Rischio tollerabile"]) expect(s).toContain(t);
  });

  it("pianta della copertura: nulla senza geometria, SVG con corpi, conduttori e aste", () => {
    expect(piantaCopertura([], [], [])).toBeNull();
    const corpi = [{ id: "c", nome: "Corpo", impronta: [[0, 0], [40, 0], [40, 20], [0, 20]], quotaBase: 0, altezzaGronda: 8, tipoTetto: "piano" }] as unknown as Corpo[];
    const cond = [{ id: "k", tipo: "captazione", punti: [[0, 0, 8], [40, 0, 8]] }] as unknown as Conduttore[];
    const aste = [{ id: "a", x: 20, y: 10, z: 8, altezza: 2 }] as unknown as Asta[];
    svgValido(piantaCopertura(corpi, cond, aste)!);
    svgValido(piantaCopertura(corpi, [], [])!);
  });
});
