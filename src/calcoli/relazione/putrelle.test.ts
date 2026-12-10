import { describe, expect, it } from "vitest";
import { IPE, spessorePutrella } from "./putrelle";

describe("putrelle IPE (spessore dell'ala per il morsetto dell'asta)", () => {
  it("valori di tabella EN 10365", () => {
    expect(IPE["IPE 80"]).toBe(5.2); expect(IPE["IPE 200"]).toBe(8.5); expect(IPE["IPE 300"]).toBe(10.7); expect(IPE["IPE 600"]).toBe(19.0);
  });
  it("lo spessore cresce con il profilo", () => {
    const v = Object.entries(IPE).sort((a, b) => Number(a[0].slice(4)) - Number(b[0].slice(4))).map((x) => x[1]);
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!);
  });
  it("vale lo spessore scritto; altrimenti quello del profilo; altrimenti niente", () => {
    expect(spessorePutrella("IPE 200", 12)).toBe(12);
    expect(spessorePutrella("IPE 200", null)).toBe(8.5);
    expect(spessorePutrella("HEA 200", undefined)).toBeNull();
    expect(spessorePutrella(undefined, undefined)).toBeNull();
  });
});
