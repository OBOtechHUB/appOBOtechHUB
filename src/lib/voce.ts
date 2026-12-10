import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Ricerca a voce (Marco 10/12/2026): riconoscimento vocale del browser (Chrome, Edge, Safari).
 * Stesso comportamento del microfono della barra di OBO Hub (`comune/barra-crm.js` del repo hub):
 * quello che si dice finisce nella casella come se fosse scritto. Dove il browser non lo offre, `disponibile` è false.
 */
interface Riconoscitore {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
type Costruttore = new () => Riconoscitore;

function costruttore(): Costruttore | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: Costruttore; webkitSpeechRecognition?: Costruttore };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Testo pulito di quello che è stato detto: spazi doppi e punto finale tolti. */
export function pulisciDettato(t: string): string { return t.replace(/\s+/g, " ").replace(/^\s+|[.\s]+$/g, ""); }

export function useVoce(onTesto: (t: string) => void, lingua = "it-IT") {
  const [attiva, setAttiva] = useState(false);
  const [negata, setNegata] = useState(false);
  const rec = useRef<Riconoscitore | null>(null);
  const scrivi = useRef(onTesto);
  scrivi.current = onTesto;
  const disponibile = costruttore() !== null;
  const ferma = useCallback(() => { try { rec.current?.stop(); } catch { /* già fermo */ } }, []);
  const avvia = useCallback(() => {
    const SR = costruttore();
    if (!SR) return;
    try {
      const r = new SR();
      r.lang = lingua; r.interimResults = true; r.maxAlternatives = 1;
      r.onresult = (ev) => { let t = ""; for (let k = 0; k < ev.results.length; k++) t += ev.results[k]![0]!.transcript; scrivi.current(pulisciDettato(t)); };
      r.onerror = (ev) => { if (ev.error === "not-allowed" || ev.error === "service-not-allowed") setNegata(true); };
      r.onend = () => { setAttiva(false); rec.current = null; };
      rec.current = r; setNegata(false); r.start(); setAttiva(true);
    } catch { setAttiva(false); }
  }, [lingua]);
  useEffect(() => ferma, [ferma]);
  return { disponibile, attiva, negata, avvia, ferma, cambia: () => (attiva ? ferma() : avvia()) };
}
