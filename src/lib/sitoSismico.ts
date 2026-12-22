/**
 * Dati comuni a tutta la pagina «Staffaggi e antisismico»: cliente, sito e accelerazioni si inseriscono una volta sola
 * (in `esteso.sistemiObo`) e valgono per sistemi, controventi e ancoraggio.
 */
import { aggiornaEsteso, useEsteso, type ProgettoSistemi } from "@/lib/statoProgetto";
import { azioneSito, type Azione, type Questionario } from "@/calcoli/staffaggi/questionario";
import type { DatiSismici } from "@/calcoli/antisismico/calcolo";

export type ParteStaffaggi = "sistemi" | "staffaggi" | "controventi";
export const Q_VUOTO: Questionario = { azienda: "", indirizzo: "", email: "", tel: "", committente: "", luogo: "", zona: null, suolo: null, classe: null, tassello: "C2", documentazione: null, edificio: "", requisiti: "", note: "", tipologici: [] };
const VUOTO: ProgettoSistemi = { q: Q_VUOTO, azione: { modo: "sito", ag: null, F0: 2.5, zSuH: 0, qa: 1.5, ah: 0.25, av: 0.175 }, sistemi: [] };

export interface SitoSismico {
  pr: ProgettoSistemi; q: Questionario; sito: Azione; daSito: boolean; ah: number; av: number; qa: number; gamma: number; sismici: DatiSismici;
  salva: (p: Partial<ProgettoSistemi>) => void;
}
const tre = (v: number) => Math.round(v * 1000) / 1000;

export function useSitoSismico(): SitoSismico {
  const st = useEsteso(), vecchi = st.antisismico?.sismici;
  // progetti che avevano solo i controventi: si riprendono i loro dati del sito
  const pr: ProgettoSistemi = st.sistemiObo ?? (vecchi ? { ...VUOTO, q: { ...Q_VUOTO, suolo: vecchi.suolo, classe: "II" }, azione: { ...VUOTO.azione, ag: vecchi.agSuG, F0: vecchi.F0, topografia: vecchi.topografia, TaSuT1: vecchi.TaSuT1, zSuH: vecchi.altezzaH > 0 ? Math.min(1, vecchi.quotaZ / vecchi.altezzaH) : 0, qa: st.antisismico?.elemento.qa ?? 1.5 } } : VUOTO);
  const q = pr.q as Questionario, a = pr.azione, sito = azioneSito(q, a), daSito = a.modo === "sito";
  const sismici: DatiSismici = { agSuG: sito.ag, F0: a.F0, suolo: sito.suolo, topografia: a.topografia ?? "T1", quotaZ: a.zSuH, altezzaH: 1, TaSuT1: a.TaSuT1 ?? 1 };
  const salva = (p: Partial<ProgettoSistemi>) => { try { aggiornaEsteso({ sistemiObo: { ...pr, ...p } }); } catch { /* valore fuori campo: si tiene il precedente */ } };
  return { pr, q, sito, daSito, ah: daSito ? tre(sito.ah) : a.ah, av: daSito ? tre(sito.av) : a.av, qa: a.qa, gamma: sito.gamma, sismici, salva };
}
