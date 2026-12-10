import { describe, expect, it } from "vitest";
import { codiciComputo } from "./codiciComputo";

// I codici vengono dalla tabella condivisa dei prodotti e possono cambiare: qui si controllano le regole, non i singoli articoli.
const RIGHE_FISSE = ["captazione-conduttore", "maglia-giunzioni", "maglia-incroci", "calate-conduttore", "calate-sezionamenti", "terra-picchetti", "terra-anello"];

describe("codici del computo (righe generiche della distinta)", () => {
  it("senza libreria dà comunque tutte le righe, con codice OBO di 7 cifre, descrizione e particolare di riferimento", () => {
    const c = codiciComputo([]);
    for (const k of RIGHE_FISSE) {
      expect(c[k], k).toBeDefined();
      expect(c[k]!.codice, k).toMatch(/^\d{7}$/);
      expect(c[k]!.descrizione.length, k).toBeGreaterThan(3);
      expect(c[k]!.riferimento, k).toMatch(/^OBO-TBS-/);
    }
  });
  it("tetto piano con guaina: c'è il supporto del conduttore, dello stesso particolare del conduttore", () => {
    const c = codiciComputo([], { copertura: "Piana" });
    expect(c["captazione-supporti"]?.codice).toMatch(/^\d{7}$/);
    expect(c["captazione-supporti"]?.riferimento).toBe(c["captazione-conduttore"]?.riferimento);
  });
  it("tetto a falde: il supporto è quello di falda, diverso da quello del tetto piano", () => {
    const piano = codiciComputo([], { copertura: "Piana" }), falde = codiciComputo([], { copertura: "A falde" });
    expect(falde["captazione-supporti"]?.codice).toMatch(/^\d{7}$/);
    expect(falde["captazione-supporti"]?.codice).not.toBe(piano["captazione-supporti"]?.codice);
  });
  it("ghiaia e guaina usano particolari diversi", () => {
    expect(codiciComputo([], { copertura: "ghiaia" })["captazione-conduttore"]?.riferimento)
      .not.toBe(codiciComputo([], { copertura: "guaina" })["captazione-conduttore"]?.riferimento);
  });
  it("il materiale del conduttore cambia l'articolo su guaina e ghiaia", () => {
    for (const copertura of ["guaina", "ghiaia"]) {
      const al = codiciComputo([], { copertura, materialeConduttore: "alluminio" }), fe = codiciComputo([], { copertura, materialeConduttore: "acciaio" });
      expect(fe["captazione-conduttore"]?.codice, copertura).not.toBe(al["captazione-conduttore"]?.codice);
    }
  });
  it("tetto carrabile: nessun supporto del conduttore nella distinta", () => {
    expect(codiciComputo([], { copertura: "carrabile" })["captazione-supporti"]).toBeUndefined();
  });
  it("la parete delle calate cambia il particolare delle calate; manto o parete sconosciuti non fanno fallire", () => {
    expect(codiciComputo([], { parete: "cappotto" })["calate-conduttore"]?.riferimento)
      .not.toBe(codiciComputo([], { parete: "muratura" })["calate-conduttore"]?.riferimento);
    expect(() => codiciComputo([], { copertura: "A falde", manto: "manto-che-non-esiste", parete: "parete-che-non-esiste" })).not.toThrow();
  });
  it("le righe che non dipendono dalla copertura restano uguali", () => {
    const a = codiciComputo([], { copertura: "Piana" }), b = codiciComputo([], { copertura: "A falde", manto: "lamiera" });
    for (const k of ["maglia-giunzioni", "calate-sezionamenti", "terra-picchetti", "terra-anello"]) expect(b[k]).toEqual(a[k]);
  });
});
