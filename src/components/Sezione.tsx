import type { ReactNode } from "react";

/**
 * Sezione di una scheda, come nel CRM: riquadro bianco con il titolo in maiuscolo piccolo e i campi su due colonne
 * (una sola da telefono). `colonne={1}` per contenuti a tutta larghezza.
 */
export function Sezione({ titolo, azioni, colonne = 2, id, children }: { titolo: string; azioni?: ReactNode; colonne?: 1 | 2; id?: string; children: ReactNode }) {
  return <section id={id} aria-label={titolo} className="crm-sezione">
    <header className="crm-sezione-testa"><h2 className="crm-sezione-titolo">{titolo}</h2>{azioni && <div className="flex flex-wrap items-center gap-2">{azioni}</div>}</header>
    <div className={colonne === 2 ? "crm-griglia" : "space-y-3"}>{children}</div>
  </section>;
}
/** elemento a tutta larghezza dentro una Sezione a due colonne */
export function Intera({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`crm-intera ${className}`}>{children}</div>;
}
