import { describe, expect, it } from "vitest";
import { DATI_PALO } from "./palo";
import { relazionePalo } from "./relazionePalo";

describe("relazione tecnica del palo con calate isCon", () => {
  const doc = relazionePalo({ dati: DATI_PALO, comune: "Paese", data: new Date(2026, 11, 16) });
  const titoli = doc.blocchi.filter((b) => b.tipo === "titolo").map((b) => (b as { testo: string }).testo);
  it("ha le sezioni principali", () => {
    expect(titoli).toContain("1. Oggetto");
    expect(titoli).toContain("2. Dati dimensionali");
    expect(titoli.length).toBeGreaterThanOrEqual(5);
  });
  it("è deterministica con la stessa data", () => {
    const di = relazionePalo({ dati: DATI_PALO, comune: "Paese", data: new Date(2026, 11, 16) });
    expect(JSON.stringify(di)).toBe(JSON.stringify(doc));
  });
  it("cambiando la quota cambia il testo (il tratto isolato entra nei dati)", () => {
    const altro = relazionePalo({ dati: { ...DATI_PALO, quotaPunta: 40 }, data: new Date(2026, 11, 16) });
    expect(JSON.stringify(altro)).not.toBe(JSON.stringify(doc));
  });
});
