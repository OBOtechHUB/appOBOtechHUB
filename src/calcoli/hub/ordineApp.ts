/**
 * Ordine delle app nella pagina iniziale di OBO Hub, deciso dall'amministratore
 * (impostazioni_admin, chiave «ordine_app»: elenco di identificativi; funzione ordine_app() di supabase/ordine-app.sql).
 * La stessa regola è in hub/index.html del repository obotechhub.github.io (`ordinaApp`): se cambia qui, cambia anche lì.
 */

/** App di OBO Hub conosciute: servono solo se l'elenco vero (config.js di OBO Hub) non si può leggere. */
export const APP_HUB_NOTE: { id: string; nome: string; soloAdmin?: boolean }[] = [
  { id: "progetti", nome: "Progetti" },
  { id: "lps", nome: "Progettazione LPS" },
  { id: "mappa", nome: "Mappa carichi ufficio tecnico" },
  { id: "prodotti", nome: "Prodotti OBO" },
  { id: "torrette", nome: "Configuratore torrette" },
  { id: "zavorra", nome: "Zavorra telai inverter WRR" },
  { id: "spd", nome: "Conversione SPD" },
  { id: "manutenzione", nome: "Manutenzione app", soloAdmin: true },
  { id: "admin", nome: "Amministrazione", soloAdmin: true },
];

/** Legge l'ordine salvato (testo JSON): solo identificativi validi, senza doppioni. Un valore sbagliato dà elenco vuoto. */
export function leggiOrdine(valore: string | null | undefined): string[] {
  if (!valore) return [];
  try {
    const j: unknown = JSON.parse(valore);
    if (!Array.isArray(j)) return [];
    const visti = new Set<string>();
    return j.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 40 && !visti.has(x) && (visti.add(x), true));
  } catch { return []; }
}

/**
 * Mette le app nell'ordine salvato: prima quelle elencate (nell'ordine dato), poi le altre nell'ordine di partenza
 * (così un'app nuova, non ancora ordinata, compare in fondo). Gli identificativi sconosciuti si ignorano.
 */
export function ordinaApp<T extends { id: string }>(app: readonly T[], ordine: readonly string[]): T[] {
  const posto = new Map(ordine.map((id, i) => [id, i] as const));
  return app.map((a, i) => ({ a, i })).sort((x, y) => {
    const px = posto.get(x.a.id), py = posto.get(y.a.id);
    if (px !== undefined && py !== undefined) return px - py;
    if (px !== undefined) return -1;
    if (py !== undefined) return 1;
    return x.i - y.i;
  }).map((x) => x.a);
}

/** Sposta l'elemento dalla posizione `da` alla posizione `a` (gli altri scalano). Indici fuori elenco: nessun cambio. */
export function sposta<T>(elenco: readonly T[], da: number, a: number): T[] {
  const r = elenco.slice();
  if (da < 0 || da >= r.length || a < 0 || a >= r.length || da === a) return r;
  const [x] = r.splice(da, 1);
  r.splice(a, 0, x as T);
  return r;
}
