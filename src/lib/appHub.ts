/**
 * Le app di OBO Hub lette dal sito (config.js nella radice, la stessa che usa la pagina iniziale): chi ne aggiunge una
 * in hub/config.js la ritrova da sola in Amministrazione. Se il file non si legge, l'elenco di riserva.
 */
import { useEffect, useState } from "react";
import { appDaConfig, APP_HUB_RISERVA, type AppDaConfig, type AppHub } from "@/calcoli/hub/appHub";

let inCorso: Promise<AppHub[]> | null = null;
export function caricaAppHub(): Promise<AppHub[]> {
  if (!inCorso) inCorso = (async () => {
    try {
      if (typeof window === "undefined" || !/github\.io$/.test(window.location.hostname)) return APP_HUB_RISERVA;
      const m = (await import(/* @vite-ignore */ `${window.location.origin}/config.js`)) as { APP?: AppDaConfig[] };
      const l = appDaConfig(m.APP ?? []);
      return l.length ? l : APP_HUB_RISERVA;
    } catch { return APP_HUB_RISERVA; }
  })();
  return inCorso;
}

export function useAppHub(): AppHub[] {
  const [l, setL] = useState<AppHub[]>(APP_HUB_RISERVA);
  useEffect(() => { let vivo = true; void caricaAppHub().then((x) => { if (vivo) setL(x); }); return () => { vivo = false; }; }, []);
  return l;
}
