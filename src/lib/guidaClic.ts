/**
 * Guida al clic (Marco 04/12/2026: «suggerisci cosa cliccare per andare avanti nei vari passaggi»).
 * I pulsanti e i campi dei passi hanno l'attributo data-guida (vedi `clic.guida` in src/calcoli/assistente/passi.ts):
 * «Mostrami dove» porta in vista il primo visibile e lo contorna per qualche secondo. Niente animazioni: il contorno
 * compare e sparisce, lo scorrimento è immediato.
 */
const CHIAVE = "lps-guida-clic";
const CLASSE = "guida-evidenzia";

function visibile(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** primo elemento visibile tra quelli indicati (nell'ordine dato) */
export function trovaGuida(ids: string[]): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const id of ids) {
    const el = Array.from(document.querySelectorAll<HTMLElement>(`[data-guida="${CSS.escape(id)}"]`)).find(visibile);
    if (el) return el;
  }
  return null;
}

/** Porta in vista ed evidenzia il pulsante; se la pagina sta ancora caricando riprova per `attesa` ms. Restituisce false se non lo trova. */
export function mostraGuida(ids: string[], attesa = 0): Promise<boolean> {
  return new Promise((ok) => {
    const inizio = Date.now();
    const prova = () => {
      const el = trovaGuida(ids);
      if (!el) { if (Date.now() - inizio < attesa) { setTimeout(prova, 250); return; } ok(false); return; }
      el.scrollIntoView({ block: "center", behavior: "auto" });
      document.querySelectorAll(`.${CLASSE}`).forEach((x) => x.classList.remove(CLASSE));
      el.classList.add(CLASSE);
      const focale = el.matches("button, input, select, textarea, a[href]") ? el : el.querySelector<HTMLElement>("button, input, select, textarea, a[href]");
      focale?.focus({ preventScroll: true });
      setTimeout(() => el.classList.remove(CLASSE), 6000);
      ok(true);
    };
    prova();
  });
}

/** Ricorda il pulsante da evidenziare quando si arriva sulla pagina con «Vai a …». */
export function prenotaGuida(ids?: string[]): void {
  try { if (ids?.length) sessionStorage.setItem(CHIAVE, JSON.stringify(ids)); else sessionStorage.removeItem(CHIAVE); } catch { /* sessione non disponibile */ }
}

/** Legge e consuma la prenotazione. */
export function guidaPrenotata(): string[] | null {
  try {
    const v = sessionStorage.getItem(CHIAVE);
    if (!v) return null;
    sessionStorage.removeItem(CHIAVE);
    const a = JSON.parse(v);
    return Array.isArray(a) ? a.filter((x) => typeof x === "string") : null;
  } catch { return null; }
}
