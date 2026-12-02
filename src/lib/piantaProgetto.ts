/**
 * Pianta del progetto per l'area di raccolta: con "Forma della pianta = pianta vera" si usano le impronte
 * dei corpi del modello (importati da DWG/DXF/PDF, dalla mappa o disegnati in Edificio 3D), altrimenti il rettangolo L × W.
 * Ogni corpo conta con la sua altezza (quota più alta dal suolo); i corpi senza altezza usano H di Dati edificio.
 */
import { areaRaccolta } from "@/calcoli/rischio/areaRaccolta";
import { areaRaccoltaPianta } from "@/calcoli/rischio/areaRaccoltaPianta";
import type { ModelloEdificio } from "@/calcoli/edificio/tipi";

type Dati = { L: number; W: number; H: number; formaPianta?: "rettangolo" | "pianta" | undefined };

export function piantaProgetto(d: Dati, modello: ModelloEdificio | null | undefined): [number, number][][] | null {
  if (d.formaPianta !== "pianta") return null;
  const p = (modello?.corpi ?? []).map((c) => c.impronta).filter((x) => x.length >= 3);
  return p.length ? p : null;
}

/** Altezza dal suolo di ogni corpo della pianta (stesso ordine di piantaProgetto); 0 o mancante = H di Dati edificio. */
export function altezzePianta(d: Dati, modello: ModelloEdificio | null | undefined): number[] {
  return (modello?.corpi ?? []).filter((c) => c.impronta.length >= 3).map((c) => {
    const h = c.quotaBase + Math.max(c.altezzaGronda, c.altezzaColmo);
    return h > 0 ? h : d.H;
  });
}

const cache = new Map<string, number>();
/** AD del progetto in m² (pianta vera se scelta e disponibile, altrimenti formula del rettangolo). */
export function adProgetto(d: Dati, modello: ModelloEdificio | null | undefined): number {
  const p = piantaProgetto(d, modello);
  if (!p) return areaRaccolta(d.L, d.W, d.H);
  const hh = altezzePianta(d, modello);
  const k = JSON.stringify([p, hh]);
  let v = cache.get(k);
  if (v === undefined) { v = areaRaccoltaPianta(p, hh); if (cache.size > 20) cache.clear(); cache.set(k, v); }
  return v;
}
