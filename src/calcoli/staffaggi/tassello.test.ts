import { describe, expect, it } from "vitest";
import { TASSELLO_VUOTO, azioniSistema, scegliTassello } from "./tassello";
import { MODELLI, calcolaSistema } from "./sistemi";
import { verificaPiastra } from "@/calcoli/antisismico/piastra";

const parete = [{ lx: 100, ly: 100, nx: 1, ny: 1, N: 4, Vx: 1.5 }];
describe("tassello in parole semplici", () => {
  it("propone una misura e le resistenze minime bastano davvero, trazione e taglio insieme", () => {
    const r = scegliTassello(parete, TASSELLO_VUOTO); expect(r.stato).toBe("da scegliere");
    const v = verificaPiastra({ ...r.dati, ...r.minimi }); expect(v.usoMax).toBeLessThanOrEqual(1); expect(v.esito).toBe("verificato");
    const p = scegliTassello(parete, { ...TASSELLO_VUOTO, ...r.minimi }); expect(p.stato).toBe("tiene");
  });
  it("prodotto troppo debole: non tiene", () => { expect(scegliTassello(parete, { ...TASSELLO_VUOTO, NRks: 20, NRkp: 2, VRks: 10 }).stato).toBe("non tiene"); });
  it("più carico o bordo vicino: tassello non più piccolo; oltre il limite lo dice", () => {
    const a = scegliTassello(parete, TASSELLO_VUOTO).d; expect(scegliTassello([{ ...parete[0]!, N: 9 }], TASSELLO_VUOTO).d).toBeGreaterThan(a);
    expect(scegliTassello(parete, { ...TASSELLO_VUOTO, bordo: 60 }).d).toBeGreaterThanOrEqual(a);
    expect(scegliTassello([{ ...parete[0]!, N: 200 }], TASSELLO_VUOTO).stato).toBe("calcestruzzo insufficiente");
    expect(scegliTassello(parete, { ...TASSELLO_VUOTO, spessore: 80 }).stato).toBe("calcestruzzo insufficiente");
  });
  it("tutti i modelli danno un risultato leggibile", () => {
    for (const m of MODELLI.filter((x) => x.dati.tipo !== "barra")) { const r = scegliTassello(azioniSistema(m.dati, calcolaSistema(m.dati)), { ...TASSELLO_VUOTO, bordo: 150 }); expect(Number.isFinite(r.trazione)).toBe(true); }
  });
});
