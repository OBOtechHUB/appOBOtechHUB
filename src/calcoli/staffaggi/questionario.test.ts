import { describe, expect, it } from "vitest";
import { TIPOLOGICO_VUOTO, azioneSito, daCampiPdf, proponiSistema } from "./questionario";
import { calcolaSistema } from "./sistemi";

const d = { ag: null, F0: 2.5, zSuH: 0, qa: 1.5 };
describe("questionario antisismico", () => {
  it("azione: stessi valori dei calcoli OBO con gli stessi dati, caso più gravoso dove manca", () => {
    const a = azioneSito({ zona: null, suolo: "A", classe: "III" }, { ...d, ag: (0.6324 * 1.2) / 9.81 });
    expect(a.ah).toBeCloseTo(0.1547, 3); expect(a.av / a.ah).toBeCloseTo(0.7, 9);
    const v = azioneSito({ zona: null, suolo: null, classe: null }, d);
    expect(v.ag).toBe(0.35); expect(v.gamma).toBe(1.4); expect(v.assunti.length).toBe(3);
  });
  it("proposta dall'esempio del questionario: soffitto, asolata 300, distanza 1200, 20 kg/m, 1500 mm", () => {
    const p = proponiSistema({ ...TIPOLOGICO_VUOTO, attacco: "soffitto", passerella: "Asolata", larghezza: 300, distanza: 1200, mensola: 310, cavi: 20, interasse: 1500, funzionale: false, tasselloMax: 90, posizione: "Piano 1°" }, 0.25, 0.175);
    expect(p.dati.piani[0]!.lunghezza).toBe(310); expect(p.dati.lunghezzaProfilo).toBe(1300); expect(p.dati.piani[0]!.mensola).toBe("AW 15");
    expect(calcolaSistema(p.dati).usoMax).toBeLessThanOrEqual(1);
  });
  it("carico maggiore: mensola e profilato più robusti", () => {
    const p = proponiSistema({ ...TIPOLOGICO_VUOTO, attacco: "soffitto", passerella: "Grigliata", larghezza: 600, distanza: 600, cavi: 125, interasse: 1500 }, 0.4, 0.28);
    expect(p.dati.piani[0]!.mensola).toBe("AW 30"); expect(p.dati.profilo).not.toBe("US5K");
  });
  it("legge i campi del PDF compilabile", () => {
    const q = daCampiPdf({ Testo1: "Ditta", Testo5: "Cliente", Testo6: "45,07 7,68", "Check Box3": true, "Check Box7": true, "Check Box13": true, "Check Box15": true, "Check Box16": true, "Check Box001": true, "Check Box002": false,
      "Tipologia passerella 1": "Asolata", Testo001: "300", Testo002: "1.200", Testo003: "310", Testo004: "20", Testo005: "1500 mm", Dropdown001: "No", Dropdown002: "Si, lunghezza limitata", Testo006: "90", Testo0001: "Piano 1°" })!;
    expect(q.zona).toBe(3); expect(q.suolo).toBe("C"); expect(q.classe).toBe("III"); expect(q.tassello).toBe("C2"); expect(q.documentazione).toBe(false);
    expect(q.tipologici).toEqual([{ attacco: "soffitto", passerella: "Asolata", larghezza: 300, distanza: 1200, mensola: 310, cavi: 20, interasse: 1500, funzionale: false, tasselloMax: 90, posizione: "Piano 1°" }]);
    expect(daCampiPdf({ altro: "x" })).toBeNull();
  });
});
