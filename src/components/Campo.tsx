import type { ReactNode } from "react";
import { AiutoNorma } from "@/components/AiutoNorma";

/** Campo con etichetta; se per l'etichetta esiste un aiuto della norma compare il "?" accanto. */
export function Campo({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <label className="crm-campo">
      <span className="crm-etichetta">{etichetta}<AiutoNorma chiave={etichetta} /></span>
      <span className="crm-valore">{children}</span>
    </label>
  );
}

export const inputCls =
  "crm-input w-full rounded-[4px] border border-transparent bg-muted px-3 py-1.5 text-base text-foreground hover:border-input focus:border-accent focus:bg-card focus:outline-none focus:ring-1 focus:ring-accent/40 sm:text-sm";
