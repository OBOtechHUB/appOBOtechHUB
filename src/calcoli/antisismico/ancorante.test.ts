import { describe, expect, it } from "vitest";
import { DATI_ANCORAGGIO, verificaAncoraggio } from "./ancorante";

const base = { ...DATI_ANCORAGGIO, hef: 80, dnom: 12, fck: 25, h: 300, NRks: 40, NRkp: 16, VRks: 25, sismica: false, giocoRiempito: true };

describe("ancoraggio EN 1992-4", () => {
  it("cono di calcestruzzo: ancorante singolo lontano dai bordi", () => {
    const r = verificaAncoraggio(base, 5, 0);
    expect(r.N0Rkc).toBeCloseTo((7.7 * 5 * 80 ** 1.5) / 1000, 9); // 27,55 kN
    expect(r.rapportoAreaN).toBeCloseTo(1, 9);
    expect(r.psiSN).toBe(1);
    const cono = r.trazione.find((v) => v.nome.startsWith("Cono"))!;
    expect(cono.Rd).toBeCloseTo(r.N0Rkc / 1.5, 9);
  });
  it("non fessurato usa k1 = 11", () => {
    expect(verificaAncoraggio({ ...base, fessurato: false }, 1, 0).N0Rkc).toBeCloseTo((11 * 5 * 80 ** 1.5) / 1000, 9);
  });
  it("bordo vicino: area ridotta e ψs,N", () => {
    const r = verificaAncoraggio({ ...base, c1: 60 }, 5, 0); // ccr = 120, scr = 240
    expect(r.rapportoAreaN).toBeCloseTo(((60 + 120) * 240) / (240 * 240), 9);
    expect(r.psiSN).toBeCloseTo(0.7 + (0.3 * 60) / 120, 9);
  });
  it("gruppo 2×2 con interasse pieno: area quadrupla", () => {
    const r = verificaAncoraggio({ ...base, nx: 2, ny: 2, sx: 240, sy: 240 }, 5, 0);
    expect(r.rapportoAreaN).toBeCloseTo(4, 9);
    expect(r.n).toBe(4);
  });
  it("sismica: αeq sul cono, αgap sul taglio, interazione lineare", () => {
    const st = verificaAncoraggio(base, 5, 3), si = verificaAncoraggio({ ...base, sismica: true, giocoRiempito: false }, 5, 3);
    const cono = (r: typeof st) => r.trazione.find((v) => v.nome.startsWith("Cono"))!.Rd;
    expect(cono(si)).toBeCloseTo(0.85 * cono(st), 9);
    const acc = (r: typeof st) => r.taglio.find((v) => v.nome.startsWith("Acciaio"))!.Rd;
    expect(acc(si)).toBeCloseTo(0.5 * acc(st), 9);
    expect(si.interazione).toBeCloseTo(si.betaN + si.betaV, 9);
    expect(st.interazione).toBeCloseTo(st.betaN ** 1.5 + st.betaV ** 1.5, 9);
  });
  it("bordo a taglio: formula di base e verifica presente solo con bordo vicino", () => {
    const r = verificaAncoraggio({ ...base, c1: 100 }, 0, 3);
    const a = 0.1 * Math.sqrt(80 / 100), b = 0.1 * (12 / 100) ** 0.2;
    expect(r.V0Rkc).toBeCloseTo((1.7 * 12 ** a * 80 ** b * 5 * 100 ** 1.5) / 1000, 9);
    expect(r.rapportoAreaV).toBeCloseTo((300 * 150) / (4.5 * 100 * 100), 9);
    expect(verificaAncoraggio(base, 0, 3).taglio.some((v) => v.nome.startsWith("Bordo"))).toBe(false);
  });
  it("senza dati dell'ETA l'esito è «dati mancanti»", () => {
    expect(verificaAncoraggio({ ...base, NRks: 0, VRks: 0 }, 0.5, 0.5).esito).toBe("dati mancanti");
    expect(verificaAncoraggio(base, 500, 0).esito).toBe("non verificato");
    expect(verificaAncoraggio(base, 2, 2).esito).toBe("verificato");
  });
});
