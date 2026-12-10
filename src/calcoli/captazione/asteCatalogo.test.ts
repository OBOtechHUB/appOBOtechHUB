import { describe, expect, it } from "vitest";
import { ASTE_CATALOGO, astaCatalogoPer, asteAmmesse } from "./asteCatalogo";

// I dati vengono dalla tabella condivisa: si controllano le regole, non i singoli articoli.
describe("aste di captazione a catalogo", () => {
  it("ogni asta ha posa valida, altezza e diametro plausibili (diametro in metri)", () => {
    expect(ASTE_CATALOGO.length).toBeGreaterThan(0);
    for (const a of ASTE_CATALOGO) {
      expect(["treppiede", "parete", "irod"]).toContain(a.posa);
      expect(a.altezza).toBeGreaterThan(0); expect(a.altezza).toBeLessThanOrEqual(20);
      expect(a.diametro).toBeGreaterThan(0.005); expect(a.diametro).toBeLessThan(0.3);
    }
  });
  it("aste ammesse: mai più alte del massimo scelto, solo quelle da proporre", () => {
    for (const h of [1, 2, 4, 12]) for (const a of asteAmmesse(h)) { expect(a.altezza).toBeLessThanOrEqual(h); expect(a.proponi).toBe(true); }
    expect(asteAmmesse(0.1)).toEqual([]);
    expect(asteAmmesse(4).length).toBeLessThanOrEqual(asteAmmesse(12).length);
  });
  it("cerca per altezza e posa; altezza che non esiste = nessuna", () => {
    const prima = ASTE_CATALOGO[0]!;
    expect(astaCatalogoPer(prima.altezza, prima.posa)).toEqual(prima);
    expect(astaCatalogoPer(prima.altezza)?.altezza).toBe(prima.altezza);
    expect(astaCatalogoPer(7.77)).toBeUndefined();
  });
});
