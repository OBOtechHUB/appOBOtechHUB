import dati from "./prodotti-lps.json";
import isfang from "../captazione/blocchiTreppiede.json";
import { ASTE_CATALOGO, asteAmmesse } from "@/calcoli/captazione/asteCatalogo";
import { CATALOGO_T1_05, CATALOGO_T1_22, SUPPORTI_CALATA, SUPPORTI_FALDA } from "@/calcoli/captazione/proponiCaptazione";
import { COMPONENTI_ISCON } from "@/calcoli/calate/iscon";

// Dati dalla tabella condivisa «Progettazione LPS – Dati dei prodotti» (scripts/tabella-lps.ts): controlli di forma
const codiceOk = (c: string) => c === "" || /^\d{7}$/.test(c);

describe("dati dei prodotti dalla tabella condivisa", () => {
  it("aste: posa nota, misure positive, codici a 7 cifre, ID unici", () => {
    expect(dati.aste.length).toBeGreaterThan(5);
    expect(new Set(dati.aste.map((a) => a.id)).size).toBe(dati.aste.length);
    for (const a of dati.aste) {
      expect(["treppiede", "parete", "irod"]).toContain(a.posa);
      expect(a.altezza).toBeGreaterThan(0);
      expect(a.diametroMm).toBeGreaterThan(0);
      expect(codiceOk(a.codice)).toBe(true);
    }
    expect(ASTE_CATALOGO.find((a) => a.altezza === 1.5 && a.posa === "parete")?.diametro).toBeCloseTo(0.016, 6);
  });
  it("solo le aste con «Proponi» entrano nella proposta automatica", () => {
    const tutte = ASTE_CATALOGO.filter((a) => a.altezza <= 4).length;
    expect(asteAmmesse(4).length).toBe(ASTE_CATALOGO.filter((a) => a.altezza <= 4 && a.proponi).length);
    expect(asteAmmesse(4).length).toBeLessThanOrEqual(tutte);
  });
  it("tetto piano, falde e calate hanno codice e passo", () => {
    expect(CATALOGO_T1_05.conduttore.codice).toMatch(/^\d{7}$/);
    expect(CATALOGO_T1_05.supporto?.passoMax).toBeGreaterThan(0);
    expect(CATALOGO_T1_22.supporto).toBeNull();
    for (const m of Object.values(SUPPORTI_FALDA)) for (const s of [m.falda, m.colmo]) { expect(s.codice).toMatch(/^\d{7}$/); expect(s.passoMax).toBeGreaterThan(0); }
    for (const s of Object.values(SUPPORTI_CALATA)) { expect(codiceOk(s.codice)).toBe(true); for (const a of s.accessori ?? []) expect(a.codice).toMatch(/^\d{7}$/); }
  });
  it("isCon: un elemento di collegamento e un supporto per versione", () => {
    for (const v of ["basic", "pro", "proplus", "premium"] as const) { expect(COMPONENTI_ISCON[v].collegamento).toMatch(/^\d{7}$/); expect(COMPONENTI_ISCON[v].supporto).toMatch(/^\d{7}$/); }
  });
  it("isFang zavorra: una velocità per numero di blocchi, crescente", () => {
    for (const t of isfang.tabelle) for (const c of t.colonne) {
      expect(c.vento.length).toBe(isfang.blocchi.length);
      const v = c.vento.filter((x): x is number => typeof x === "number");
      for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!);
    }
  });
});
