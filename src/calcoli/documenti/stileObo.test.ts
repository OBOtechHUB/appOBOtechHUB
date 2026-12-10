import { describe, it, expect } from "vitest";
import { it as num, euro, dc, oDc, p, h1, h2, h3, el, eln, tab, dataLunga, dataIt, PIEDE_OBO, testataObo, firma, casella } from "./stileObo";

describe("stile dei documenti OBO", () => {
  it("numeri e importi all'italiana", () => {
    expect(num(12345.6)).toBe("12.345,6");
    expect(num(1234.5)).toBe("1234,5");            // in italiano le migliaia si separano da 10 000 in su
    expect(num(3.14159, 3)).toBe("3,142");
    expect(num(7)).toBe("7");
    expect(euro(12345.6).replace(/\s/g, " ")).toMatch(/^12\.345,60 €$/);
    expect(euro(0).replace(/\s/g, " ")).toMatch(/^0,00 €$/);
  });

  it("date: lunga in italiano e in inglese, corta da ISO; un testo non ISO resta com'è", () => {
    const d = new Date(2026, 11, 10);
    expect(dataLunga(d)).toBe("10 dicembre 2026");
    expect(dataLunga(d, "en")).toBe("10 December 2026");
    expect(dataIt("2026-12-10")).toBe("10/12/2026");
    expect(dataIt("dicembre 2026")).toBe("dicembre 2026");
  });

  it("campi mancanti: «DA COMPLETARE» ben visibile, mai un vuoto", () => {
    expect(dc("committente")).toEqual({ t: "[DA COMPLETARE: committente]", daCompletare: true });
    expect(oDc("  Rossi S.r.l. ", "committente")).toEqual([{ t: "Rossi S.r.l." }]);
    for (const v of ["", "   ", null, undefined]) expect(oDc(v, "committente")).toEqual([dc("committente")]);
  });

  it("blocchi: paragrafi, titoli, elenchi e tabelle", () => {
    expect(p("ciao")).toEqual({ tipo: "par", testo: "ciao" });
    expect([h1("A"), h2("B"), h3("C")].map((b) => (b as { livello: number }).livello)).toEqual([1, 2, 3]);
    expect(el("a", "b")).toEqual({ tipo: "elenco", voci: ["a", "b"] });
    expect(eln("a")).toEqual({ tipo: "elenco", voci: ["a"], numerato: true });
    const t = tab(["Codice", "Q.tà"], [["5021294", "10"]], [70, 30]) as { tipo: string; intestazione: unknown[]; righe: unknown[][]; larghezze?: number[] };
    expect(t.tipo).toBe("tabella"); expect(t.intestazione.length).toBe(2); expect(t.righe.length).toBe(1); expect(t.larghezze).toEqual([70, 30]);
    expect("larghezze" in (tab(["A"], [["1"]]) as object)).toBe(false);
  });

  it("testata, piede e firma: ci sono i dati societari e i blocchi attesi", () => {
    expect(JSON.stringify(PIEDE_OBO)).toContain("OBO Bettermann S.r.l.");
    const te = testataObo("Relazione tecnica", "Protezione contro i fulmini");
    expect(te.length).toBeGreaterThan(0);
    expect(JSON.stringify(te)).toContain("RELAZIONE TECNICA");      // il titolo va in maiuscolo nella fascia scura
    expect(JSON.stringify(te)).toContain("Protezione contro i fulmini");
    const f = firma("Rivoli, 10 dicembre 2026", "Il tecnico", [{ t: "Mario Rossi" }]);
    expect(JSON.stringify(f)).toContain("Mario Rossi"); expect(JSON.stringify(f)).toContain("Il tecnico");
    expect(casella).toBe("□");
  });
});
