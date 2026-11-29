/**
 * Numero le cui cifre scorrono quando il valore cambia (Number Flow), scritto all'italiana.
 * Se le animazioni sono spente (vedi animazioniAttive) o il valore non è un numero, è testo normale: il contenuto
 * è lo stesso, cambia solo il movimento. L'attributo data-valore porta sempre il valore scritto.
 */
import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { animazioniAttive } from "@/lib/animazioni";

export function testoNumero(valore: number, decimali = 0, raggruppa = true): string {
  return valore.toLocaleString("it-IT", { minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: raggruppa });
}

export function Numero({ valore, decimali = 0, raggruppa = true, vuoto = "—", className }: { valore: number | null | undefined; decimali?: number; raggruppa?: boolean; vuoto?: string; className?: string }) {
  const [attive] = useState(animazioniAttive);
  if (valore === null || valore === undefined || !Number.isFinite(valore)) return <span className={className}>{vuoto}</span>;
  if (!attive) return <span className={className} data-valore={valore}>{testoNumero(valore, decimali, raggruppa)}</span>;
  return <span className={className} data-valore={valore}><NumberFlow value={valore} locales="it-IT" format={{ minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: raggruppa }} /></span>;
}
