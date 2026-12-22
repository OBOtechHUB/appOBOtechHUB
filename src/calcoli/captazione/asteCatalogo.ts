/**
 * Aste di captazione a catalogo OBO usate dalla proposta automatica: altezza e diametro dei prodotti reali.
 * - treppiede: set asta con base (FangFix) 1,5 / 2 / 3 / 4 m, asta Ø 16 mm;
 * - parete: aste Ø 16 mm da fissare a parete o parapetto, 1,0–3,0 m;
 * - irod: aste telescopiche con treppiede 10 e 12 m sul tetto (14 e 19,5 m solo a terra), diametro alla base.
 */
import dati from "@/dati/tabella/prodotti-lps.json";

export type PosaAsta = "treppiede" | "parete" | "irod";
export interface AstaCatalogo { posa: PosaAsta; altezza: number; diametro: number; codice: string; descrizione: string; /** proposta in automatico (colonna «Proponi» della tabella) */ proponi: boolean }

/** Dalla tabella condivisa «Progettazione LPS – Dati dei prodotti» (foglio Aste), file src/dati/tabella/prodotti-lps.json. */
export const ASTE_CATALOGO: AstaCatalogo[] = dati.aste.map((a) => ({
  posa: a.posa as PosaAsta, altezza: a.altezza, diametro: a.diametroMm / 1000, codice: a.codice, descrizione: a.descrizione, proponi: a.proponi !== false,
}));

/** Aste proposte in automatico fino all'altezza massima scelta (le irod solo se l'altezza massima lo consente). */
export function asteAmmesse(altezzaMax: number): AstaCatalogo[] { return ASTE_CATALOGO.filter((a) => a.proponi && a.altezza <= altezzaMax + 1e-9); }
/** Codici delle aste che si fissano a parete (tabella dei prodotti). */
export const CODICI_PARETE: ReadonlySet<string> = new Set(ASTE_CATALOGO.filter((a) => a.posa === "parete" && a.codice).map((a) => a.codice));

export function astaCatalogoPer(altezza: number, posa?: PosaAsta): AstaCatalogo | undefined {
  return ASTE_CATALOGO.find((a) => Math.abs(a.altezza - altezza) < 1e-6 && (!posa || a.posa === posa)) ?? ASTE_CATALOGO.find((a) => Math.abs(a.altezza - altezza) < 1e-6);
}
