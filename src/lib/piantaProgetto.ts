/**
 * Pianta del progetto per l'area di raccolta: con "Forma della pianta = pianta vera" si usano le impronte
 * dei corpi del modello (importati da DWG/DXF/PDF, dalla mappa o disegnati in Edificio 3D), altrimenti il rettangolo L × W.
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

const cache = new Map<string, number>();
/** AD del progetto in m² (pianta vera se scelta e disponibile, altrimenti formula del rettangolo). */
export function adProgetto(d: Dati, modello: ModelloEdificio | null | undefined): number {
  const p = piantaProgetto(d, modello);
  if (!p) return areaRaccolta(d.L, d.W, d.H);
  const k = JSON.stringify([p, d.H]);
  let v = cache.get(k);
  if (v === undefined) { v = areaRaccoltaPianta(p, d.H); if (cache.size > 20) cache.clear(); cache.set(k, v); }
  return v;
}
