/**
 * Regola di Marco (03/12/2026): niente animazioni nelle app, resta solo la sigla d'apertura.
 * Prima qui c'era la dissolvenza a ogni cambio pagina; il componente resta per non cambiare chi lo usa.
 */
import type { ReactNode } from "react";

export function EntrataPagina({ children }: { chiave: string; children: ReactNode }) {
  return <>{children}</>;
}
