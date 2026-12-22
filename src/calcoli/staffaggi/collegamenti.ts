/**
 * Passaggio dei dati tra le tre pagine dell'app «Staffaggi e antisismico» (unite il 22/12/2026):
 * tratta di staffaggio → controventi sismici; tratta → ancoraggio; controvento → ancoraggio. Logica pura.
 */
import { PROFILATI, type RisultatoTratta } from "./calcolo";
import type { Tratta } from "./tipi";
import { G as G_KN } from "./statica";
import type { DatiElemento, RisAntisismico } from "@/calcoli/antisismico/calcolo";
import type { DatiPiastra } from "@/calcoli/antisismico/piastra";

/** Coefficiente sui carichi statici (NTC 2018 Tab. 2.6.I: 1,5 per i permanenti non strutturali e i variabili). */
export const GAMMA_CARICHI = 1.5;

/** Peso al metro della tratta (kg/m): passerelle, cavi, carico extra e profilati dei supporti (mensole e viteria escluse). */
export function pesoAlMetro(t: Tratta, r: RisultatoTratta): number {
  const A = PROFILATI.find((p) => p.tipo === t.profilato)?.statica?.A ?? 0; // cm²
  const profili = r.perSupporto.filter((c) => ["pendino", "montante", "traverso"].includes(c.ruolo)).reduce((s, c) => s + c.quantita * ((c.lunghezza ?? 0) / 1000), 0) * A * 0.785;
  return r.carichi.reduce((s, c) => s + c.qTotale / G_KN, 0) + (t.caricoExtra + profili) / t.interasse;
}

/** Dati dell'impianto per il calcolo dei controventi: i passi sono multipli dell'interasse, perché il controvento si mette su un supporto. */
export function trattaVersoSismica(t: Tratta, r: RisultatoTratta): Partial<DatiElemento> {
  const passo = (max: number) => Math.max(1, Math.floor(max / t.interasse + 1e-9)) * t.interasse, dp = t.distanzaPiani / 1000;
  const tot = r.carichi.reduce((s, c) => s + c.qTotale, 0);
  const baric = t.altezzaStaffa + (tot > 0 ? r.carichi.reduce((s, c, i) => s + c.qTotale * i * dp, 0) / tot : 0);
  const q = (v: number) => Math.round(v * 100) / 100, soffitto = t.tipologia.startsWith("soffitto");
  return { tipo: "passerella", pesoMetro: q(pesoAlMetro(t, r)), lunghezza: t.lunghezza, passoSostegni: t.interasse, passoTrasv: q(passo(6)), passoLong: q(passo(12)), ...(soffitto ? { quotaBaricentro: q(baric), altezzaAttacco: q(Math.max(0.1, baric)) } : {}) };
}

/** Azioni statiche di progetto sull'attacco più caricato di un supporto (già moltiplicate per 1,5). */
export function trattaVersoAncoraggio(t: Tratta, r: RisultatoTratta): Partial<DatiPiastra> {
  const g = GAMMA_CARICHI, q = (v: number) => Math.round(v * 1000) / 1000;
  const zero = { N: 0, Vx: 0, Vy: 0, Mx: 0, My: 0, Mz: 0, sismica: false };
  const M = (r.geometria.mensole ?? []).map((m, i) => (r.carichi[i]?.F ?? 0) * (m.lunghezza / 2000)); // kNm per piano
  const Mtot = M.reduce((s, v) => s + v, 0);
  switch (t.tipologia) {
    case "soffitto-trapezio": return { ...zero, N: q((g * r.Ftotale) / 2) };
    case "portale": return { ...zero, N: q((-g * r.Ftotale) / 2) };
    case "soffitto-mensola": return { ...zero, N: q(g * r.Ftotale), My: q(g * Mtot) };
    case "pavimento": return { ...zero, N: q(-g * r.Ftotale), My: q(g * Mtot) };
    case "parete-mensola": {
      // si verifica la mensola più caricata: taglio verso il basso (−y) e momento che tende gli ancoranti in alto (+y)
      const i = M.indexOf(Math.max(...M));
      return { ...zero, Vy: q(-g * (r.carichi[i]?.F ?? 0)), Mx: q(g * (M[i] ?? 0)) };
    }
  }
}

/** Azioni sismiche sull'attacco del controvento. */
export function controventoVersoAncoraggio(r: RisAntisismico): Partial<DatiPiastra> {
  const q = (v: number) => Math.round(v * 1000) / 1000;
  return { N: q(r.anc.trazione), Vx: q(r.anc.taglio), Vy: 0, Mx: 0, My: 0, Mz: 0, sismica: true, fessurato: true };
}
