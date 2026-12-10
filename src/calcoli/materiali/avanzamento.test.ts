import { describe, it, expect } from "vitest";
import { avanzamento } from "./avanzamento";
import type { DatiEdificio } from "@/lib/progettoStore";
import type { RigaComputo, RisultatiModuli } from "./tipi";

const vuoto = { nomeProgetto: "", comune: "", L: 0, W: 0, H: 0, densita: 0 } as unknown as DatiEdificio;
const pieno = { nomeProgetto: "Capannone", comune: "Rivoli", L: 60, W: 40, H: 8, densita: 2.5 } as unknown as DatiEdificio;
const riga = (codice: string) => ({ codice, descrizione: "x", quantita: 1 }) as unknown as RigaComputo;
const tutti: RisultatiModuli = {
  rischio: { esito: "ok", lpl: "II" }, captazione: { lunghezzaConduttori: 100, giunzioni: 4, incroci: 6, descrizione: "maglia" },
  calate: { lunghezzaConduttori: 80, numero: 10, distanzaSeparazione: 0.4 }, terra: { numeroPicchetti: 10, lunghezzaPicchetto: 1.5, lunghezzaAnello: 200, descrizione: "anello" },
  spd: { dispositivi: [], descrizione: "SPD" },
};
const stato = (a: ReturnType<typeof avanzamento>, nome: string) => a.moduli.find((m) => m.nome === nome)!.stato;

describe("avanzamento del progetto", () => {
  it("progetto vuoto: tutto da fare, 0 %", () => {
    const a = avanzamento(vuoto, {}, [], []);
    expect(a.moduli.length).toBe(7); expect(a.completi).toBe(0); expect(a.percento).toBe(0);
    expect(a.moduli.every((m) => m.stato === "da fare")).toBe(true);
  });

  it("dati edificio: iniziati ma incompleti = «dati mancanti»", () => {
    expect(stato(avanzamento({ ...pieno, comune: "" } as DatiEdificio, {}, [], []), "Dati edificio")).toBe("dati mancanti");
    expect(stato(avanzamento({ ...pieno, densita: 0 } as DatiEdificio, {}, [], []), "Dati edificio")).toBe("dati mancanti");
    expect(stato(avanzamento({ ...pieno, nomeProgetto: "   " } as DatiEdificio, {}, [], []), "Dati edificio")).toBe("dati mancanti");
    expect(stato(avanzamento(pieno, {}, [], []), "Dati edificio")).toBe("completo");
  });

  it("computo: righe senza codice o prodotti mancanti = «dati mancanti»", () => {
    expect(stato(avanzamento(pieno, {}, [riga("5021294")], []), "Computo materiali")).toBe("completo");
    expect(stato(avanzamento(pieno, {}, [riga("5021294"), riga("")], []), "Computo materiali")).toBe("dati mancanti");
    expect(stato(avanzamento(pieno, {}, [riga("5021294")], ["supporto"]), "Computo materiali")).toBe("dati mancanti");
    expect(stato(avanzamento(pieno, {}, [], ["supporto"]), "Computo materiali")).toBe("da fare");
  });

  it("percentuale: moduli completi su sette, arrotondata", () => {
    expect(avanzamento(pieno, {}, [], []).percento).toBe(14);                                   // 1 su 7
    expect(avanzamento(pieno, { rischio: tutti.rischio!, captazione: tutti.captazione! }, [], []).percento).toBe(43);  // 3 su 7
    const fine = avanzamento(pieno, tutti, [riga("5021294")], []);
    expect(fine.completi).toBe(7); expect(fine.percento).toBe(100);
  });
});
