/**
 * Aste a parete: si fissano A FIANCO di una struttura che sale dalla copertura (impianto, parapetto, volume più alto), non sopra.
 * Il tratto di asta tra i due supporti (`fissaggio`) sta sotto la cima della struttura e non protegge: la punta arriva
 * a cima + lunghezza − fissaggio (Marco 22/12/2026: prima l'asta partiva dalla cima e contava per intero).
 */
import type { Corpo, Punto2, Punto3 } from "./sferaRotolante";
import { quotaAppoggio, puntoInPoligono } from "./sferaRotolante";

/** Tratto di asta usato per il fissaggio (m), se in «Carico del vento» non è scritto un altro interasse dei supporti. */
export const TRATTO_FISSAGGIO = 0.5;
/** Distanza dell'asse dell'asta dalla struttura (m). */
export const SCOSTO_ASTA = 0.1;
/** Oltre questo dislivello la parete è una facciata, non una struttura sul tetto (m). */
const SALTO_MAX = 8;
/** Supporto dell'asta Ø 16 mm (due per asta, come nel particolare T3.21). */
export const SUPPORTO_ASTA = { codice: "5412609", descrizione: "113 Z-16 – supporto per asta Ø 16 mm", perAsta: 2 };

export interface PosaAFianco { punto: Punto3; /** quota della cima della struttura */ cima: number; /** quota della copertura su cui sta la struttura */ tetto: number }

/** Posizione a fianco della struttura più vicina a (x, y), entro `dMax`; null = nessuna struttura a cui fissarsi. */
export function aFiancoDellaStruttura(corpi: Corpo[], x: number, y: number, fissaggio = TRATTO_FISSAGGIO, dMax = 1.5): PosaAFianco | null {
  const prove: { d: number; p: Punto2; cima: number }[] = [];
  for (const c of corpi) {
    if (c.tipoTetto === "falde" || c.ruolo === "lucernario" || /^lucernario/i.test(c.nome ?? "")) continue;
    const cima = (c.quotaBase ?? 0) + c.altezzaGronda, n = c.impronta.length;
    for (let k = 0; k < n; k++) {
      const [ax, ay] = c.impronta[k]!, [bx, by] = c.impronta[(k + 1) % n]!, L = Math.hypot(bx - ax, by - ay);
      if (L < 0.2) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L, m = Math.min(0.15, L / 2); // mai proprio sullo spigolo
      const t = Math.max(m, Math.min(L - m, (x - ax) * ux + (y - ay) * uy)), qx = ax + ux * t, qy = ay + uy * t, d = Math.hypot(x - qx, y - qy);
      if (d > dMax) continue;
      const fuori = puntoInPoligono(qx - uy * 0.02, qy + ux * 0.02, c.impronta) ? 1 : -1;
      prove.push({ d, p: [qx + uy * SCOSTO_ASTA * fuori, qy - ux * SCOSTO_ASTA * fuori], cima });
    }
  }
  for (const s of prove.sort((a, b) => a.d - b.d)) {
    const tetto = quotaAppoggio(corpi, s.p[0], s.p[1]), salto = s.cima - tetto;
    // serve una copertura al piede e una parete alta almeno quanto il fissaggio
    if (tetto <= 0 || salto < fissaggio - 1e-6 || salto > SALTO_MAX) continue;
    return { punto: [s.p[0], s.p[1], s.cima - fissaggio], cima: s.cima, tetto };
  }
  return null;
}
