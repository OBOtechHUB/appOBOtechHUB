import { describe, it, expect } from "vitest";
import { aggiornaEsteso, leggiEsteso } from "@/lib/statoProgetto";
import { sostituisciModello } from "./sostituisciModello";
import type { Corpo } from "@/calcoli/edificio/tipi";

const corpo = (id: string, x = 0): Corpo => ({ id, nome: id, impronta: [[x, 0], [x + 10, 0], [x + 10, 5], [x, 5]], quotaBase: 0, altezzaGronda: 6, tipoTetto: "piano", altezzaColmo: 6 }) as Corpo;

describe("sostituzione del modello importato", () => {
  it("sostituisci: restano solo i corpi nuovi e sparisce l'impianto del vecchio edificio", () => {
    aggiornaEsteso({ modello: { corpi: [corpo("vecchio")] }, aste: [{ id: "a1", x: 1, y: 1, z: 6, altezza: 2, diametro: 0.016, codiceOBO: "" }] });
    const r = sostituisciModello({ corpi: [corpo("nuovo", 50)] }, { aggiungi: false, togliImpianto: true });
    expect("errore" in r).toBe(false);
    expect(leggiEsteso().modello.corpi.map((c) => c.id)).toEqual(["nuovo"]);
    expect(leggiEsteso().aste).toEqual([]);
  });
  it("aggiungi: i corpi di prima restano", () => {
    aggiornaEsteso({ modello: { corpi: [corpo("a")] } });
    sostituisciModello({ corpi: [corpo("b", 30)] }, { aggiungi: true });
    expect(leggiEsteso().modello.corpi.map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("troppi corpi: lo dice e lascia il modello di prima", () => {
    aggiornaEsteso({ modello: { corpi: [corpo("a")] } });
    const r = sostituisciModello({ corpi: Array.from({ length: 201 }, (_, i) => corpo(`c${i}`, i * 20)) }, { aggiungi: false });
    expect("errore" in r && r.errore).toMatch(/massimo è 200/);
    expect(leggiEsteso().modello.corpi.map((c) => c.id)).toEqual(["a"]);
  });
});
