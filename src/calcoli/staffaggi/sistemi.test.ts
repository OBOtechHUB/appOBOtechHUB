import { describe, expect, it } from "vitest";
import { MODELLI, nomeAttuale, calcolaSistema, distintaSistema, interasseMassimo, type DatiSistema, cambiaModello, caricoCanale, instabilita, modelloDi } from "./sistemi";
import { DATI_PIASTRA, ripartisci } from "@/calcoli/antisismico/piastra";
import { DATI_SISMICI, calcolaSa } from "@/calcoli/antisismico/calcolo";

/** Valori di confronto: calcoli statici OBO dei sistemi più usati (ah 0,25 g, av 0,175 g). */
// due livelli con US7K e AW 30: non è più un modello a sé (Marco 22/12/2026), resta il confronto con il calcolo OBO
const pesante = (): DatiSistema => { const d = MODELLI.find((x) => x.id === "3a")!.dati; return { ...d, interasse: 1.2, profilo: "US7K", piani: [320, 445].map((z) => ({ ...MODELLI.find((x) => x.id === "2")!.dati.piani[0]!, mensola: "AW 30", pesoMensola: 0.885, z })) }; };
const m = (id: string): DatiSistema => { if (id === "3b") return pesante(); const d = MODELLI.find((x) => x.id === id)!.dati; return id === "6" ? { ...d, barra: 12, controventi: false } : d; };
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
    const v = distintaSistema(m("3a")); expect(v.find((x) => x.descrizione.startsWith("Supporto"))!.totale).toBe(21); expect(v.find((x) => x.descrizione.startsWith("Mensola"))!.totale).toBe(42);
  });
});

describe("instabilità", () => {
  it("come nel calcolo OBO del montante US5 (L0 1,2 m) e del puntone MS4121 (L0 1,26 e 2,15 m)", () => {
    expect(instabilita(1200, 2.14).chi).toBeCloseTo(0.787, 2); expect(instabilita(1200, 1.74).chi).toBeCloseTo(0.703, 2);
    expect(instabilita(1260, 0.76).chi).toBeCloseTo(0.24215, 3); expect(instabilita(2150, 0.76).chi).toBeCloseTo(0.09435, 3);
  });
});

describe("asta filettata con puntoni a 45° (calcolo OBO delle sbarre: 48,8 kg, 1,5 m dal soffitto, 0,31 g e 0,22 g)", () => {
  const p = { ...MODELLI.find((x) => x.id === "6")!.dati.piani[0]!, cavi: 32.5, pesoPasserella: 0, z: 1500 }, d: DatiSistema = { ...MODELLI.find((x) => x.id === "6")!.dati, ah: 0.31, av: 0.22, interasse: 1.5, pesoTraverso: 0, piani: [p] };
  it("puntone: sforzo 0,22 kN, ammesso 1,73 kN; carico 0,48 kN", () => {
    const r = calcolaSistema(d), a = r.aste!; vicino(r.Gtot, 0.478, 1); vicino(a.puntone.N, 0.21, 6); vicino(a.puntone.Namm, 1.73, 2); expect(r.adatto).toBe(true); expect(a.passoLong).toBe(3); expect(r.usoMax).toBeLessThan(1);
  });
  it("distinta: 21 supporti e 11 sezioni con i puntoni longitudinali", () => {
    const v = distintaSistema({ ...d, lunghezzaTratta: 30 }), q = (x: string) => v.find((y) => y.descrizione.startsWith(x))!.totale;
    expect(q("Asta")).toBe(42); expect(q("Puntone")).toBe(21 + 22); expect(q("Tassello")).toBe(63 + 22);
  });
});
describe("pavimento, canali e modelli", () => {
  it("piantone: stessi momenti della sospensione, più l'instabilità", () => {
    const a = calcolaSistema(m("2")), b = calcolaSistema({ ...m("2"), tipo: "pavimento" }); vicino(b.massimi.My, a.massimi.My); expect(b.montante!.uso).toBeGreaterThan(b.verifiche.find((v) => v.nome.startsWith("Profilato"))!.uso - 0.03);
  });
  it("canale: carico interpolato dalla scheda, oltre il massimo non verificato", () => {
    const c = { "1": 1.2, "1.5": 0.9, "2": 0.6, "2.5": 0.4 }; expect(caricoCanale(c, 1.75)).toBeCloseTo(0.75, 9); expect(caricoCanale(c, 3)).toBeNull();
    const d = { ...m("2"), piani: [{ ...m("2").piani[0]!, carichi: c }] }; vicino(uso(d, "Passerella"), (80 * 9.81) / 1000 / 0.9); expect(uso({ ...d, interasse: 2.6 }, "Passerella")).toBeGreaterThan(1);
  });
  it("ogni modello si riconosce; cambiandolo restano interasse, tratta e spazi", () => {
    expect(modelloDi(m("3b"))).toBe("3a"); expect(nomeAttuale("A soffitto (sospensione, due piani pesanti) (copia)")).toBe("A soffitto (sospensione, due livelli) (copia)"); expect(nomeAttuale("Il mio")).toBe("Il mio");
    for (const x of MODELLI) { expect(modelloDi(x.dati)).toBe(x.id); expect(calcolaSistema(x.dati).verifiche.length).toBeGreaterThan(0); }
    const b = cambiaModello(m("4"), { ...m("2"), interasse: 2, spazioH: 800 }); expect([b.interasse, b.spazioH]).toEqual([2, 800]);
  });
});
