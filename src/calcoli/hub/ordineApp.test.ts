import { describe, expect, it } from "vitest";
import { leggiOrdine, ordinaApp, sposta } from "./ordineApp";

const APP = ["progetti", "lps", "mappa", "prodotti", "zavorra"].map((id) => ({ id }));
const ids = (l: { id: string }[]) => l.map((a) => a.id).join(",");

describe("ordine delle app di OBO Hub", () => {
  it("senza ordine salvato resta l'ordine di partenza", () => {
    expect(ids(ordinaApp(APP, []))).toBe("progetti,lps,mappa,prodotti,zavorra");
  });
  it("le app elencate vengono prima, nell'ordine dato; le altre restano in fondo nel loro ordine", () => {
    expect(ids(ordinaApp(APP, ["mappa", "lps"]))).toBe("mappa,lps,progetti,prodotti,zavorra");
    expect(ids(ordinaApp(APP, ["zavorra", "prodotti", "mappa", "lps", "progetti"]))).toBe("zavorra,prodotti,mappa,lps,progetti");
  });
  it("identificativi sconosciuti si ignorano e un'app nuova compare in fondo", () => {
    expect(ids(ordinaApp(APP, ["app-tolta", "mappa"]))).toBe("mappa,progetti,lps,prodotti,zavorra");
    expect(ids(ordinaApp([...APP, { id: "nuova" }], ["zavorra", "progetti", "lps", "mappa", "prodotti"]))).toBe("zavorra,progetti,lps,mappa,prodotti,nuova");
  });
  it("non cambia l'elenco di partenza", () => {
    const copia = APP.slice(); ordinaApp(APP, ["zavorra"]);
    expect(APP).toEqual(copia);
  });
  it("legge l'ordine salvato e scarta i valori sbagliati", () => {
    expect(leggiOrdine('["mappa","lps"]')).toEqual(["mappa", "lps"]);
    expect(leggiOrdine('["mappa", 3, "", "mappa", null, "lps"]')).toEqual(["mappa", "lps"]);
    expect(leggiOrdine("non json")).toEqual([]);
    expect(leggiOrdine('{"a":1}')).toEqual([]);
    expect(leggiOrdine(null)).toEqual([]);
    expect(leggiOrdine(JSON.stringify(["x".repeat(41), "ok"]))).toEqual(["ok"]);
  });
  it("sposta un elemento e fa scalare gli altri", () => {
    expect(sposta(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(sposta(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(sposta(["a", "b", "c"], 1, 1)).toEqual(["a", "b", "c"]);
    expect(sposta(["a", "b", "c"], -1, 2)).toEqual(["a", "b", "c"]);
    expect(sposta(["a", "b", "c"], 0, 5)).toEqual(["a", "b", "c"]);
  });
});
