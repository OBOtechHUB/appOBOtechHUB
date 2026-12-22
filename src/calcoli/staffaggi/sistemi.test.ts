import { describe, expect, it } from "vitest";
import { MODELLI, calcolaSistema, distintaSistema, interasseMassimo, type DatiSistema, cambiaModello, modelloDi, ugualeAlModello } from "./sistemi";
import { DATI_PIASTRA, ripartisci } from "@/calcoli/antisismico/piastra";
import { DATI_SISMICI, calcolaSa } from "@/calcoli/antisismico/calcolo";

/** Valori di confronto: calcoli statici OBO dei sistemi più usati (ah 0,25 g, av 0,175 g). */
const m = (id: string): DatiSistema => MODELLI.find((x) => x.id === id)!.dati;
const vicino = (v: number, atteso: number, perc = 1) => expect(Math.abs(v / atteso - 1)).toBeLessThan(perc / 100);
const uso = (d: DatiSistema, n: string) => calcolaSistema(d).verifiche.find((v) => v.nome.startsWith(n))!.uso;

describe("sistemi OBO: confronto con i calcoli statici", () => {
  it("sistema 1, mensola a parete: trazione e taglio sull'ancorante", () => {
    const r = calcolaSistema(m("1"));
    vicino(r.Gtot, 1.249); expect(r.ex).toBe(216); vicino(r.combinazioni[2]!.s.My, 316.92); vicino(r.ancParete!.N, 6.8); vicino(r.ancParete!.V, 1.5);
  });
  it("sistema 2, US5K un piano", () => {
    const r = calcolaSistema(m("2"));
    expect(r.ex).toBe(241); vicino(r.casi[1]!.s.My, 22.67); vicino(r.casi[1]!.s.Mz, 141.1);
    vicino(r.combinazioni[0]!.s.My, 381.74); vicino(r.combinazioni[1]!.s.My, 464.65); vicino(r.combinazioni[2]!.s.My, 402.74);
    // OBO: 0,70 con MRk,z 779 Nm; qui si usa il valore più basso degli altri calcoli (665 Nm)
    vicino(uso(m("2"), "Profilato US5K in condizione"), 1.47 / 52.1 + 464.65 / 950 + 141.1 / 665, 1.5);
  });
  it("sistema 3, due piani: US7K e US5K", () => {
    const a = calcolaSistema(m("3b")), b = calcolaSistema(m("3a"));
    vicino(a.ez, 382.5); vicino(a.combinazioni[1]!.s.My, 738.43); vicino(uso(m("3b"), "Profilato US7K in condizione"), 0.45, 2);
    vicino(b.ez, 389.5); vicino(b.combinazioni[1]!.s.My, 469.63);
  });
  it("sistema 4, due lati con riempimento sfavorevole", () => {
    const r = calcolaSistema(m("4"));
    vicino(r.ex, 66.67); vicino(r.combinazioni[1]!.s.My, 458.02); vicino(r.massimi.Mz, 278.59); vicino(uso(m("4"), "Profilato US7K in condizione"), 0.4, 2);
  });
  it("sistema 5, binario a parete", () => {
    const r = calcolaSistema(m("5")); expect(r.ex).toBe(257); vicino(r.ancParete!.N, 5.73); vicino(uso(m("5"), "Binario"), 0.81, 1.5);
  });
  it("sistema 6, barre filettate: non adatto", () => {
    const r = calcolaSistema(m("6")); vicino(uso(m("6"), "Barra"), 2.28); expect(r.adatto).toBe(false);
  });
  it("sistema 7, telaio", () => {
    const r = calcolaSistema(m("7")); vicino(r.massimi.Mz, 79.66); expect(r.usoMax).toBeLessThan(1);
    vicino(uso(m("7"), "Traverso"), 0.36, 6);
  });
  it("accelerazioni: stesso risultato dei calcoli OBO con gli stessi dati di ingresso", () => {
    const a = (ag: number, S: number, z: number, gI: number) => (calcolaSa({ ...DATI_SISMICI, suolo: "A", agSuG: (ag * S) / 9.81, quotaZ: z, altezzaH: 6, TaSuT1: 1 }).SaSuG * gI) / 1.5;
    vicino(a(0.6324, 1.2, 0, 1.2), 0.1547); vicino(a(0.308, 1.45, 6, 1.5), 0.25);
  });
  it("piastra di testa: la piastra rigida dà forze dello stesso ordine dell'analisi OBO", () => {
    const f = ripartisci({ ...DATI_PIASTRA, lx: 140, ly: 75, nx: 2, ny: 1, sx: 100, As: 58, fck: 20, N: 1.31, My: 0.38174, Mx: 0.1411 });
    vicino(Math.max(...f.ancoranti.map((x) => x.N)), 6.05, 25);
  });
});

describe("sistemi OBO: adattamento al cliente", () => {
  it("più interasse, più utilizzo; l'interasse massimo è verificato", () => {
    const d = m("2"), max = interasseMassimo(d)!;
    expect(calcolaSistema({ ...d, interasse: max }).usoMax).toBeLessThanOrEqual(1);
    expect(calcolaSistema({ ...d, interasse: max + 0.05 }).usoMax).toBeGreaterThan(1);
  });
  it("spazi: avvisa se l'ingombro supera quello disponibile", () => {
    const r = calcolaSistema({ ...m("4"), spazioH: 450, spazioL: 800 });
    expect(r.ingombro.larghezza).toBe(906); expect(r.avvisi.filter((a) => a.startsWith("Ingombro")).length).toBe(2);
  });
  it("distinta: supporti per la tratta", () => {
    const v = distintaSistema(m("3a")); expect(v.find((x) => x.descrizione.startsWith("Profilato"))!.totale).toBe(21); expect(v.find((x) => x.descrizione.startsWith("Mensola"))!.totale).toBe(42);
  });
});

describe("modello scelto", () => {
  it("ogni modello si riconosce da sé e resta riconosciuto con misure cambiate", () => {
    for (const m of MODELLI) { expect(modelloDi(m.dati)).toBe(m.id); expect(modelloDi({ ...m.dati, interasse: 2.2, lunghezzaProfilo: 900 })).toBe(m.id); }
  });
  it("cambiando modello restano interasse, tratta e spazi; le misure a mano si riconoscono", () => {
    const a = { ...MODELLI[1]!.dati, interasse: 2, lunghezzaTratta: 55, spazioH: 800 }, b = cambiaModello(MODELLI[4]!.dati, a);
    expect(modelloDi(b)).toBe(MODELLI[4]!.id); expect([b.interasse, b.lunghezzaTratta, b.spazioH]).toEqual([2, 55, 800]);
    expect(ugualeAlModello(a)).toBe(true); expect(ugualeAlModello({ ...a, lunghezzaProfilo: 999 })).toBe(false);
  });
});
