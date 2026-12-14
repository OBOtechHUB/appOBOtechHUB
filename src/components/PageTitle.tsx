import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
/** `indietro: false` toglie «← Moduli» (pagine delle app a sé, come Antincendio) */
export function PageTitle({ titolo, indietro = true }: { titolo: string; indietro?: boolean }) {
  return <>{indietro && <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-accent"><ArrowLeft className="size-4" />Moduli</Link>}<h1 className="mt-2 font-display text-2xl font-bold">{titolo}</h1></>;
}