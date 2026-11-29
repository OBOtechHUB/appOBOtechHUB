import { useSyncExternalStore } from "react";

/** Numeri che Amministrazione mostra anche nel menu laterale (es. richieste in attesa). Solo in memoria. */
let richieste = 0;
const ascolto = new Set<() => void>();
export function impostaRichiesteInAttesa(n: number) { if (n === richieste) return; richieste = n; ascolto.forEach((f) => f()); }
export function useRichiesteInAttesa(): number {
  return useSyncExternalStore((f) => { ascolto.add(f); return () => { ascolto.delete(f); }; }, () => richieste, () => 0);
}
