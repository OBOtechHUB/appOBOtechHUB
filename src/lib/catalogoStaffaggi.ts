/** Catalogo OBO per gli staffaggi: canali (obo-canali.json), supporti e mensole (obo-supporti.json) e sistemi portacavi (obo-staffaggi.json), caricati una volta sola. */
import { useEffect, useState } from "react";
import { risorsa } from "@/lib/base";
import { catalogoDaJson, supportiDaJson, type Canale, type CatalogoStaffaggi } from "@/calcoli/staffaggi/componenti";

export const CATALOGO_VUOTO: CatalogoStaffaggi = { articoli: [], aggiornato: null, canali: [] };
let promessa: Promise<CatalogoStaffaggi> | null = null;
const json = (f: string): Promise<unknown> => fetch(risorsa(`dati/${f}`)).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export function caricaCatalogoStaffaggi(): Promise<CatalogoStaffaggi> {
  promessa ??= Promise.all([json("obo-staffaggi.json"), json("obo-canali.json"), json("obo-supporti.json")]).then(([a, b, c]) => ({ ...catalogoDaJson(a), ...supportiDaJson(c), canali: (b as { articoli?: Canale[] } | null)?.articoli ?? [] }));
  return promessa;
}
/** null finché non è caricato */
export function useCatalogoStaffaggi(): CatalogoStaffaggi | null {
  const [cat, setCat] = useState<CatalogoStaffaggi | null>(null);
  useEffect(() => { let vivo = true; void caricaCatalogoStaffaggi().then((c) => vivo && setCat(c)); return () => { vivo = false; }; }, []);
  return cat;
}
