/**
 * Elemento aggiunto a mano sulla copertura (Marco 05/12/2026): impianto (UTA, macchine), pannelli fonoassorbenti o
 * barriere, lucernario. È un corpo con ruolo: la proposta non ci mette la maglia sopra, la maglia gli gira attorno
 * e, se sporge, mette le aste.
 */
import type { Corpo, RuoloCorpo } from "./tipi";
import { rettangoloMinimo } from "../captazione/verificaMaglia";

export type TipoElemento = "impianto" | "barriera" | "lucernario";
export const ELEMENTI: Record<TipoElemento, { nome: string; L: number; W: number; H: number; ruolo: RuoloCorpo }> = {
  impianto: { nome: "Impianto sul tetto", L: 3, W: 2, H: 1.5, ruolo: "impianto" },
  barriera: { nome: "Pannelli fonoassorbenti", L: 10, W: 0.3, H: 3, ruolo: "impianto" },
  lucernario: { nome: "Lucernario", L: 2, W: 1.5, H: 0.6, ruolo: "lucernario" },
};

/**
 * Corpo rettangolare L × W × H centrato nel punto cliccato, appoggiato sulla copertura.
 * Senza angolo segue l'orientamento del corpo sotto (il lato lungo parallelo al suo lato lungo).
 */
export function elementoSulTetto(p: [number, number, number], tipo: TipoElemento, dim: { L: number; W: number; H: number; angolo?: number | null | undefined }, sotto: Corpo | undefined, id: string, nome?: string): Corpo {
  const ang = dim.angolo ?? (sotto ? rettangoloMinimo(sotto.impronta).angolo : 0);
  const th = (ang * Math.PI) / 180, co = Math.cos(th), si = Math.sin(th);
  const hl = Math.max(0.05, dim.L) / 2, hw = Math.max(0.05, dim.W) / 2, h = Math.max(0.05, dim.H);
  const impronta = ([[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]] as [number, number][]).map(([u, v]) => [p[0] + u * co - v * si, p[1] + u * si + v * co] as [number, number]);
  const tetto = sotto && sotto.tipoTetto !== "falde" && !sotto.mesh ? (sotto.quotaBase ?? 0) + sotto.altezzaGronda : null;
  const quotaBase = p[2] > 0.1 ? p[2] : tetto ?? 0;
  return { id, nome: nome?.trim() || ELEMENTI[tipo].nome, impronta, quotaBase: Math.round(quotaBase * 1000) / 1000, altezzaGronda: h, tipoTetto: "piano", altezzaColmo: h, ruolo: ELEMENTI[tipo].ruolo };
}
