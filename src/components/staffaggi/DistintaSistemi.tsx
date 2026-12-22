/** Distinta di un tipologico con codici OBO e prezzi di listino. */
import { useEffect, useState } from "react";
import { CodiceObo } from "@/components/prodotti/CodiceObo";
import { daOrdinare, type RigaDistinta } from "@/calcoli/staffaggi/componenti";
import { prezziListino } from "@/lib/listino";
import type { VoceListino } from "@/lib/listinoMetel";

const euro = (v: number) => v.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
export const prezzoUnitario = (v: VoceListino | undefined): number | null => (v ? v.prezzoPubblico / (v.moltiplicatore || 1) : null);

export function DistintaSistemi({ righe, metri }: { righe: RigaDistinta[]; metri: number }) {
  const codici = [...new Set(righe.map((r) => r.codiceObo).filter(Boolean))].join(","), [prezzi, setPrezzi] = useState<Map<string, VoceListino>>(new Map());
  useEffect(() => { if (!codici) return; let vivo = true; prezziListino(codici.split(",")).then(({ voci }) => { if (vivo) setPrezzi(voci); }, () => {}); return () => { vivo = false; }; }, [codici]);
  const prezzo = (r: RigaDistinta) => (r.codiceObo ? prezzoUnitario(prezzi.get(r.codiceObo)) : null), con = righe.some((r) => prezzo(r) != null);
  return <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[620px] text-sm">
    <thead><tr className="border-b text-left"><th className="p-2">Codice OBO</th><th className="p-2">Materiale</th><th className="p-2 text-right">Per supporto</th><th className="p-2 text-right">Totale su {metri.toLocaleString("it-IT")} m</th>{con && <><th className="p-2 text-right">Listino</th><th className="p-2 text-right">Importo</th></>}</tr></thead>
    <tbody>{righe.map((r) => { const e = prezzo(r), o = daOrdinare(r); return <tr key={r.descrizione} className="border-b"><td className="p-2">{r.ruolo === "tassello" && !r.codiceObo ? <span className="text-xs text-muted-foreground">da scegliere</span> : <CodiceObo codice={r.codiceObo} vuoto="da assegnare" piccolo />}</td><td className="p-2">{r.descrizione}{r.ordine !== undefined && r.nomeCatalogo && <span className="block text-xs text-muted-foreground">{r.ordine != null ? `Ordinare ${r.ordine} pz di ${r.nomeCatalogo}` : `Da tagliare da ${r.nomeCatalogo}`}</span>}</td><td className="p-2 text-right">{r.perSupporto ? `${r.perSupporto} ${r.unita}` : "—"}</td><td className="p-2 text-right">{r.totale.toLocaleString("it-IT", { maximumFractionDigits: 0 })} {r.unita}</td>{con && <><td className="p-2 text-right">{e != null ? euro(e) : "—"}</td><td className="p-2 text-right">{e != null && o != null ? euro(e * o) : "—"}</td></>}</tr>; })}</tbody>
  </table></div>;
}
