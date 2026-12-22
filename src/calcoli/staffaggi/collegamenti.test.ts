import { describe, expect, it } from "vitest";
import { calcolaTratta } from "./calcolo";
import { controventoVersoAncoraggio, pesoAlMetro, trattaVersoAncoraggio, trattaVersoSismica } from "./collegamenti";
import { nuovaTratta, trattaSchema, type Tipologia } from "./tipi";
import { DATI_ELEMENTO, DATI_SISMICI, calcolaAntisismico } from "@/calcoli/antisismico/calcolo";
import { DATI_PIASTRA, ripartisci } from "@/calcoli/antisismico/piastra";

const tratta = (tipologia: Tipologia) => trattaSchema.parse({ ...nuovaTratta(1), tipologia, interasse: 2.5, lunghezza: 30, piani: [{ larghezza: 300, caricoCavi: 30 }, { larghezza: 200, caricoCavi: 10 }] });

describe("collegamenti staffaggi → antisismico → ancoraggio", () => {
  it("il peso al metro comprende cavi, passerelle e profilati", () => {
    const t = tratta("soffitto-trapezio"), r = calcolaTratta(t);
    const passerelle = r.carichi.reduce((s, c) => s + c.pesoProprio, 0);
    expect(pesoAlMetro(t, r)).toBeGreaterThan(40 + passerelle);
  });
  it("i passi dei controventi sono multipli dell'interasse, entro 6 e 12 m", () => {
    const t = tratta("soffitto-trapezio"), s = trattaVersoSismica(t, calcolaTratta(t));
    expect(s.passoTrasv).toBe(5); expect(s.passoLong).toBe(10); expect(s.passoSostegni).toBe(2.5);
    expect(s.quotaBaricentro!).toBeGreaterThan(t.altezzaStaffa);
  });
  it("a soffitto l'attacco è teso, a pavimento compresso", () => {
    const a = tratta("soffitto-trapezio"), ra = calcolaTratta(a), p = tratta("pavimento"), rp = calcolaTratta(p);
    expect(trattaVersoAncoraggio(a, ra).N).toBeCloseTo((1.5 * ra.Ftotale) / 2, 3);
    expect(trattaVersoAncoraggio(p, rp).N!).toBeLessThan(0);
  });
  it("mensola a parete: gli ancoranti tesi sono quelli in alto", () => {
    const t = tratta("parete-mensola"), d = { ...DATI_PIASTRA, ...trattaVersoAncoraggio(t, calcolaTratta(t)) };
    expect(d.Vy).toBeLessThan(0);
    const f = ripartisci(d).ancoranti;
    expect(Math.min(...f.filter((x) => x.y > 0).map((x) => x.N))).toBeGreaterThan(Math.max(...f.filter((x) => x.y < 0).map((x) => x.N)));
  });
  it("controvento: trazione e taglio passano all'ancoraggio sismico", () => {
    const r = calcolaAntisismico(DATI_SISMICI, DATI_ELEMENTO), d = controventoVersoAncoraggio(r);
    expect(d.N).toBeCloseTo(r.anc.trazione, 3); expect(d.Vx).toBeCloseTo(r.anc.taglio, 3); expect(d.sismica).toBe(true);
  });
});
