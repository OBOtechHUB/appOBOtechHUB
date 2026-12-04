/**
 * Mette nel progetto il modello appena importato (Marco 04/12/2026: «gli ho detto di sostituirlo ma si vede sempre
 * quello vecchio»). Sostituire vuol dire: via i corpi di prima e, se chiesto, via anche l'impianto disegnato su di
 * loro (aste, conduttori, calate, terra, componenti), che sul nuovo edificio resterebbe sospeso nel vuoto.
 * Se il modello non si può salvare (troppi corpi, modello troppo pesante…) lo dice invece di lasciare in silenzio
 * quello vecchio. Ctrl+Z riporta lo stato di prima.
 */
import { aggiornaEsteso, leggiEsteso } from "@/lib/statoProgetto";
import type { ModelloEdificio } from "@/calcoli/edificio/tipi";

export function sostituisciModello(nuovo: ModelloEdificio, opz: { aggiungi: boolean; togliImpianto?: boolean }): { modello: ModelloEdificio } | { errore: string } {
  const s = leggiEsteso();
  const modello: ModelloEdificio = { ...s.modello, ...(nuovo.origineGeo && !s.modello.origineGeo ? { origineGeo: nuovo.origineGeo } : {}), corpi: opz.aggiungi ? [...s.modello.corpi, ...nuovo.corpi] : nuovo.corpi };
  if (modello.corpi.length > 200) return { errore: `Il file contiene ${nuovo.corpi.length} corpi${opz.aggiungi ? ` (con quelli che ci sono: ${modello.corpi.length})` : ""}: il massimo è 200. Nell'importazione metti su «Non importare» i contorni piccoli (impianti, lucernari) e riprova. Il modello di prima è rimasto com'era.` };
  try {
    aggiornaEsteso(!opz.aggiungi && opz.togliImpianto ? { modello, aste: [], conduttori: [], picchetti: [], supporti: [], morsetti: [], compensatori: [], terra: null } : { modello });
  } catch (e) {
    const dove = (e as { issues?: { path?: (string | number)[]; message?: string }[] })?.issues?.[0];
    return { errore: `Il modello nuovo non si può salvare${dove ? ` (${(dove.path ?? []).join(" › ")}: ${dove.message ?? ""})` : ""}: è troppo pesante o ha dati non validi. Il modello di prima è rimasto com'era.` };
  }
  return { modello };
}
