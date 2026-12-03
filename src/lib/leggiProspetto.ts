/** Apre un prospetto o una sezione in DWG / DXF e ne legge livelli e profilo (vedi calcoli/importazione/prospetto.ts). */
import { analizzaProspetto, type AnalisiProspetto } from "@/calcoli/importazione/prospetto";
import { metriUnita, nomeUnita, type Unita } from "@/calcoli/importazione/scala";

export interface ProspettoLetto extends AnalisiProspetto { unita: Unita; unitaDichiarata: boolean; nomeUnita: string }

export async function leggiProspetto(file: File, forza?: Unita): Promise<ProspettoLetto> {
  const dwg = /\.dwg$/i.test(file.name);
  const { tratti, testi, unita } = dwg ? await (await import("@/lib/leggiDwg")).trattiDWG(file) : await (await import("@/lib/importEdificio")).trattiDXF(file);
  // senza unità dichiarata: un prospetto alto più di 500 unità è in millimetri, più di 50 in centimetri, altrimenti in metri
  let alto = 0;
  if (!unita && !forza) { let a = Infinity, b = -Infinity; for (const t of tratti) for (const p of t.punti) { if (p[1] < a) a = p[1]; if (p[1] > b) b = p[1]; } alto = b - a; }
  const u: Unita = forza ?? unita ?? (alto > 5000 ? "mm" : alto > 500 ? "cm" : "m");
  return { ...analizzaProspetto(tratti, testi, metriUnita(u)), unita: u, unitaDichiarata: !!unita, nomeUnita: nomeUnita(u) };
}
