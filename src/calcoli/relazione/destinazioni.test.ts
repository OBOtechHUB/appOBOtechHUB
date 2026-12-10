import { describe, expect, it } from "vitest";
import { DESTINAZIONI, dataIt, destinazioneDi } from "./destinazioni";

describe("destinazioni d'uso della relazione", () => {
  it("le tre destinazioni ammesse, ognuna con testo e obbligo", () => {
    expect(DESTINAZIONI.map((d) => d.id)).toEqual(["abitativa", "ricettiva", "promiscua"]);
    for (const d of DESTINAZIONI) { expect(d.testo.length).toBeGreaterThan(50); expect(d.obbligo).toContain("81/2008"); }
  });
  it("cerca per identificativo; sconosciuta = nessuna", () => {
    expect(destinazioneDi("ricettiva")?.nome).toContain("Ricettiva");
    expect(destinazioneDi("industriale")).toBeNull();
  });
  it("data in formato italiano; gli altri testi restano come sono", () => {
    expect(dataIt("2026-12-10")).toBe("10/12/2026");
    expect(dataIt("10/12/2026")).toBe("10/12/2026");
    expect(dataIt("")).toBe("");
    expect(dataIt("2026-12-10T08:00")).toBe("2026-12-10T08:00");
  });
});
