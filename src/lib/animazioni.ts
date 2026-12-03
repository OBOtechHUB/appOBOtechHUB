/**
 * Animazioni comuni (come comune/animazioni.js di OBO Hub): numeri che scorrono (Number Flow) ed elenchi che si
 * sistemano da soli quando una voce entra, esce o si sposta (AutoAnimate). Non cambiano dati.
 * Spente con «riduci movimento», nei controlli automatici (salvo ?fx), con ?nofx e dove il browser non le regge:
 * in quei casi i numeri sono testo normale e gli elenchi restano fermi.
 */
import { useCallback } from "react";
import autoAnimate from "@formkit/auto-animate";

export function animazioniAttive(): boolean {
  // regola di Marco 03/12/2026: niente animazioni nelle app, resta solo la sigla d'apertura (?fx le riaccende per le prove)
  if (typeof window === "undefined" || !/[?&]fx\b/.test(window.location.search)) return false;
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (!("ResizeObserver" in window) || !("MutationObserver" in window) || typeof Element.prototype.animate !== "function") return false;
  const q = window.location.search;
  if (/[?&]nofx\b/.test(q) || (navigator.webdriver && !/[?&]fx\b/.test(q))) return false;
  try { if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false; } catch { return false; }
  return true;
}

/**
 * Da mettere come `ref` sul contenitore di un elenco con le chiavi (key) stabili:
 * le voci che entrano, escono o cambiano posto si animano. Vale per i figli diretti.
 */
export function useElencoAnimato<T extends HTMLElement>(durata = 220): (el: T | null) => void {
  return useCallback((el: T | null) => {
    if (!el || (el as T & { __oboElenco?: boolean }).__oboElenco || !animazioniAttive()) return;
    (el as T & { __oboElenco?: boolean }).__oboElenco = true;
    try { autoAnimate(el, { duration: durata, easing: "ease-out" }); } catch { /* senza animazione l'elenco resta com'è */ }
  }, [durata]);
}
