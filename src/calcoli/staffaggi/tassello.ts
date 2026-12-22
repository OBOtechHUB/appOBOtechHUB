/**
 * Scelta del tassello in parole semplici (Marco 22/12/2026: «troppo specifica per noi, rendila umana»): dalle azioni sul
 * fissaggio al tassello più piccolo per cui il calcestruzzo tiene (EN 1992-4, sismico, fessurato), con le resistenze C2 minime
 * da cercare nella scheda del prodotto; se il prodotto è già noto, dice se tiene. I dettagli vanno solo in relazione.
 */
import { DATI_PIASTRA, verificaPiastra, type DatiPiastra, type RisPiastra } from "@/calcoli/antisismico/piastra";
import { PROFILI, aPavimento, type DatiSistema, type RisSistema } from "./sistemi";

export const CLS = { "C20/25": 20, "C25/30": 25, "C28/35": 28, "C30/37": 30, "C35/45": 35, "C40/50": 40 } as const;
export type Cls = keyof typeof CLS;
/** misure correnti dei tasselli ad espansione: diametro, profondità efficace e area resistente */
export const MISURE = [{ d: 8, hef: 45, As: 36.6 }, { d: 10, hef: 60, As: 58 }, { d: 12, hef: 70, As: 84.3 }, { d: 16, hef: 85, As: 157 }, { d: 20, hef: 100, As: 245 }] as const;

/** `d` 0 = lo propone l'app; bordo 0 = lontano; resistenze 0 = prodotto non ancora scelto */
export interface SceltaTassello { cls: Cls; spessore: number; bordo: number; d: number; nome: string; NRks: number; NRkp: number; VRks: number }
export const TASSELLO_VUOTO: SceltaTassello = { cls: "C25/30", spessore: 200, bordo: 0, d: 0, nome: "", NRks: 0, NRkp: 0, VRks: 0 };
export type AzioniTassello = Partial<DatiPiastra>[];
export interface RisTassello {
  stato: "da scegliere" | "tiene" | "non tiene" | "calcestruzzo insufficiente";
  d: number; hef: number; trazione: number; taglio: number;
  /** resistenze caratteristiche C2 minime (kN) che servono con questa misura */
  minimi: { NRks: number; NRkp: number; VRks: number }; uso: number; dati: DatiPiastra; ris: RisPiastra;
}

const su = (v: number) => Math.ceil(v * 10 - 1e-9) / 10;

export function azioniSistema(d: DatiSistema, r: RisSistema): AzioniTassello {
  if (r.ancParete) return [{ lx: 100, ly: 100, nx: 1, ny: 1, N: r.ancParete.N, Vx: r.ancParete.V }];
  if (r.aste) { const F = Math.max(r.Fh, r.aste.Flong / 2); return [{ lx: 100, ly: 100, nx: 1, ny: 1, N: r.aste.asta.trazione, Vx: 0 }, { lx: 100, ly: 100, nx: 1, ny: 1, N: F, Vx: F }]; }
  const c = PROFILI[d.profilo].piastra, segno = aPavimento(d.tipo) ? -1 : 1; // la fila dei tasselli è nella direzione delle mensole
  return r.combinazioni.map((k) => ({ lx: c.lx, ly: c.ly, nx: 2, ny: 1, sx: c.passo, N: segno * k.s.N, Vx: k.s.Fy, Vy: k.s.Fx, My: k.s.My / 1000, Mx: k.s.Mz / 1000 }));
}

export function scegliTassello(azioni: AzioniTassello, s: SceltaTassello): RisTassello {
  const bordi: Partial<DatiPiastra>[] = s.bordo > 0 ? [{ cxm: s.bordo }, { cxp: s.bordo }, { cym: s.bordo }, { cyp: s.bordo }] : [{}];
  const peggiore = (m: (typeof MISURE)[number], R: { NRks: number; NRkp: number; VRks: number }) => azioni.flatMap((a) => bordi.map((b) => {
    const dati: DatiPiastra = { ...DATI_PIASTRA, ...a, ...b, tipo: "meccanico", d: m.d, hef: m.hef, As: m.As, k8: m.hef < 60 ? 1 : 2, fck: CLS[s.cls], h: s.spessore, sismica: true, fessurato: true, giocoRiempito: false, Mz: 0, ...R };
    return { dati, ris: verificaPiastra(dati) };
  })).reduce((x, y) => (y.ris.usoMax > x.ris.usoMax ? y : x));
  const enorme = { NRks: 1e6, NRkp: 1e6, VRks: 1e6 };
  // si parte da M10, come nei calcoli OBO; servono almeno due volte la profondità di posa di spessore
  const possibili = MISURE.filter((m) => (s.d ? m.d === s.d : m.d >= 10 && s.spessore >= Math.max(100, 2 * m.hef))), lista = possibili.length ? possibili : [MISURE[1]];
  const m = lista.find((x) => peggiore(x, enorme).ris.usoMax <= 1) ?? lista[lista.length - 1]!, base = peggiore(m, enorme);
  const forze = azioni.flatMap((a) => verificaPiastra({ ...DATI_PIASTRA, ...a, ...enorme, tipo: "meccanico" }).rip.ancoranti), trazione = Math.max(0, ...forze.map((x) => x.N)), taglio = Math.max(0, ...forze.map((x) => x.V));
  const fuori = { d: m.d, hef: m.hef, trazione, taglio };
  const cls = base.ris.usoMax <= 1 && s.spessore >= Math.max(100, 2 * m.hef);
  // resistenze minime: si parte dall'utilizzo pieno e si scende finché passano anche trazione e taglio insieme
  const n = Math.max(1, (base.dati.nx || 1) * (base.dati.ny || 1)), eq = n > 1 ? 0.85 : 1;
  // a taglio si chiede un margine ampio (utilizzo 35 %, almeno 4 kN): così la richiesta a trazione resta realistica
  const min = (u: number) => ({ NRks: su((trazione * 1.5) / u), NRkp: su((trazione * 1.5) / eq / u), VRks: su(Math.max(4, (taglio * 1.25) / (0.5 * eq) / 0.35)) });
  let minimi = min(1);
  if (cls) for (let u = 1; u >= 0.2; u -= 0.05) { minimi = min(u); if (peggiore(m, minimi).ris.usoMax <= 1) break; }
  const scelto = s.NRks > 0 && s.NRkp > 0 && s.VRks > 0, w = peggiore(m, scelto ? { NRks: s.NRks, NRkp: s.NRkp, VRks: s.VRks } : minimi);
  return { ...fuori, minimi, uso: w.ris.usoMax, dati: w.dati, ris: w.ris, stato: !cls ? "calcestruzzo insufficiente" : !scelto ? "da scegliere" : w.ris.usoMax <= 1 ? "tiene" : "non tiene" };
}
