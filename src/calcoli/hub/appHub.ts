/**
 * Le app di OBO Hub per l'Amministrazione, lette da hub/config.js (Marco 06/12/2026: «ogni volta che ce n'è una nuova
 * compaia in amministrazione»). Per ogni app si ricava da sola la sezione che la abilita: per convenzione «app_<id>»,
 * provata sulla sua regola `abilitataSe`; un'app che si apre già senza sezioni è «per tutti». Logica pura.
 */
export interface AppDaConfig { id?: unknown; nome?: unknown; descrizione?: unknown; soloAdmin?: unknown; richiesta?: unknown; sezione?: unknown; abilitataSe?: unknown }
export interface AppHub {
  id: string;
  nome: string;
  descrizione: string;
  /** sezione da dare all'utente per aprirla; null = la apre chiunque abbia un accesso */
  sezione: string | null;
  /** per Progettazione LPS le sezioni sono quelle dell'app, non una sola */
  lps: boolean;
  soloAdmin: boolean;
}

/** Sezioni valide per le app di OBO Hub: «app_» e lettere minuscole, cifre o trattino basso. */
export const SEZIONE_APP = /^app_[a-z0-9_]+$/;

export function appDaConfig(lista: AppDaConfig[]): AppHub[] {
  const out: AppHub[] = [];
  for (const a of lista ?? []) {
    if (typeof a.id !== "string" || typeof a.nome !== "string") continue;
    const regola = typeof a.abilitataSe === "function" ? (a.abilitataSe as (s: string[]) => unknown) : null;
    const prova = (s: string[]) => { try { return !!regola?.(s); } catch { return false; } };
    let sezione: string | null = null;
    if (typeof a.sezione === "string" && SEZIONE_APP.test(a.sezione)) sezione = a.sezione;
    else if (regola && !prova([])) {
      const c = `app_${a.id.toLowerCase().replace(/[^a-z0-9_]/g, "_")}`;
      sezione = prova([c]) ? c : null;
    }
    out.push({ id: a.id, nome: a.nome, descrizione: typeof a.descrizione === "string" ? a.descrizione : "", sezione, lps: a.id === "lps", soloAdmin: !!a.soloAdmin });
  }
  return out;
}

/** Elenco di riserva se OBO Hub non si legge (sviluppo, rete): le app conosciute oggi. */
export const APP_HUB_RISERVA: AppHub[] = appDaConfig([
  { id: "progetti", nome: "Progetti", abilitataSe: () => true },
  { id: "lps", nome: "Progettazione LPS", abilitataSe: (s: string[]) => s.some((x) => !x.startsWith("app_")) },
  { id: "mappa", nome: "Mappa carichi ufficio tecnico", abilitataSe: (s: string[]) => s.includes("app_mappa") },
  { id: "prodotti", nome: "Prodotti OBO", abilitataSe: (s: string[]) => s.includes("app_prodotti") },
  { id: "torrette", nome: "Configuratore torrette", abilitataSe: (s: string[]) => s.includes("app_torrette") },
  { id: "zavorra", nome: "Zavorra telai inverter WRR", abilitataSe: (s: string[]) => s.includes("app_zavorra") },
  { id: "spd", nome: "Conversione SPD", abilitataSe: (s: string[]) => s.includes("app_spd") },
  { id: "manutenzione", nome: "Manutenzione app", soloAdmin: true },
  { id: "admin", nome: "Amministrazione", soloAdmin: true },
]);

/** Le app di OBO Hub che si abilitano persona per persona con una sezione (né LPS, né per tutti, né solo admin). */
export const conSezione = (l: AppHub[]) => l.filter((a) => a.sezione && !a.lps && !a.soloAdmin);
/** Le app aperte a chiunque abbia un accesso (per esempio Progetti, Conversione SPD). */
export const perTutti = (l: AppHub[]) => l.filter((a) => !a.sezione && !a.lps && !a.soloAdmin);
