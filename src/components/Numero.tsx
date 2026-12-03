/**
 * Numero scritto all'italiana. Le cifre non scorrono più (regola di Marco 03/12/2026: niente animazioni) e la
 * libreria Number Flow è stata tolta: è sempre testo normale. L'attributo data-valore porta sempre il valore scritto.
 */

export function testoNumero(valore: number, decimali = 0, raggruppa = true): string {
  return valore.toLocaleString("it-IT", { minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: raggruppa });
}

export function Numero({ valore, decimali = 0, raggruppa = true, vuoto = "—", className }: { valore: number | null | undefined; decimali?: number; raggruppa?: boolean; vuoto?: string; className?: string }) {
  if (valore === null || valore === undefined || !Number.isFinite(valore)) return <span className={className}>{vuoto}</span>;
  return <span className={className} data-valore={valore}>{testoNumero(valore, decimali, raggruppa)}</span>;
}
