/**
 * Parte selezionata in Edificio 3D (Marco 04/12/2026): si dice che cos'è (edificio, impianto sul tetto come le UTA, lucernario),
 * si cambiano quota e altezza, si esclude dalla proposta o si elimina. Impianti e lucernari non ricevono una maglia propria:
 * la maglia del tetto gira loro attorno e, se sporgono, la proposta aggiunge le aste.
 */
import { useEffect, useState } from "react";
import { Scissors, Trash2, X } from "lucide-react";
import { senzaSporgenze } from "@/calcoli/importazione/contornoEsterno";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { ruoloCorpo, type Corpo, type RuoloCorpo } from "@/calcoli/edificio/tipi";

export const NOMI_RUOLO: Record<RuoloCorpo, string> = {
  edificio: "Edificio / copertura",
  impianto: "Impianto sul tetto (UTA, macchine, apparecchiature)",
  lucernario: "Lucernario",
  parapetto: "Parapetto / pannelli sul bordo",
};

const SPIEGA: Record<RuoloCorpo, string> = {
  edificio: "Riceve la maglia sul tetto e le calate sulle pareti.",
  impianto: "Niente maglia sopra: la maglia del tetto gli gira attorno a 0,5 m e, se sporge dalla sfera, la proposta mette le aste.",
  lucernario: "Niente maglia sopra: la maglia del tetto gli gira attorno a 0,5 m; se sporge, la proposta mette le aste.",
  parapetto: "La proposta posa il conduttore sopra il parapetto (o i pannelli), lungo il bordo: fa parte della maglia.",
};

export function PannelloParte({ corpo, onModifica, onElimina, onChiudi }: { corpo: Corpo; onModifica: (p: Partial<Corpo>) => void; onElimina: () => void; onChiudi: () => void }) {
  const ruolo = ruoloCorpo(corpo);
  const [esito, setEsito] = useState("");
  useEffect(() => setEsito(""), [corpo.id]);
  // un muro o una linea uscita dal disegno resta attaccata all'impronta del corpo: si toglie qui (Marco 05/12/2026)
  const togliSporgenze = () => {
    const n = senzaSporgenze(corpo.impronta, 1);
    if (!n) { setEsito("Nessuna parte sottile da togliere in questo corpo."); return; }
    // le pareti sono per lato: se erano tutte uguali restano uguali sui lati nuovi, se no si riscelgono
    const tipi = Object.values(corpo.pareti ?? {});
    const pareti = tipi.length && tipi.every((t) => t.tipo === tipi[0]!.tipo) ? Object.fromEntries(n.map((_, i) => [String(i), tipi[0]!])) : {};
    onModifica({ impronta: n, pareti });
    setEsito("Tolte le parti più sottili di 2 m che sporgevano. Ctrl+Z per tornare indietro.");
  };
  return <div className="basis-full border bg-card p-3" data-guida="parte-selezionata">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-xs font-semibold uppercase">Parte selezionata</h3>
      <Button variant="ghost" size="sm" title="Chiudi" aria-label="Chiudi" onClick={onChiudi}><X /></Button>
    </div>
    <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Campo etichetta="Nome"><input className={inputCls} value={corpo.nome} onChange={(e) => onModifica({ nome: e.target.value })} /></Campo>
      <Campo etichetta="Che cos'è">
        <select aria-label="Che cos'è" className={inputCls} value={ruolo} onChange={(e) => onModifica({ ruolo: e.target.value as RuoloCorpo })}>
          {(Object.keys(NOMI_RUOLO) as RuoloCorpo[]).map((r) => <option key={r} value={r}>{NOMI_RUOLO[r]}</option>)}
        </select>
      </Campo>
      <Campo etichetta={ruolo === "edificio" ? "Quota della base (m)" : "Appoggia a quota (m) – il tetto sotto"}>
        <CampoNumero aria-label="Quota della base" className={inputCls} min={0} valore={Math.round((corpo.quotaBase ?? 0) * 100) / 100} onValore={(v) => onModifica({ quotaBase: v ?? 0 })} />
      </Campo>
      <Campo etichetta={ruolo === "edificio" ? "Altezza di gronda (m)" : "Altezza dell'oggetto (m)"}>
        <CampoNumero aria-label="Altezza" className={inputCls} min={0} valore={Math.round(corpo.altezzaGronda * 100) / 100} onValore={(v) => { const h = v ?? 0; onModifica(corpo.tipoTetto === "falde" ? { altezzaGronda: h } : { altezzaGronda: h, altezzaColmo: h }); }} />
      </Campo>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">{SPIEGA[ruolo]}</p>
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm" title="La parte resta nel modello ma la proposta automatica non la considera (né maglia, né aste, né calate)">
        <input type="checkbox" checked={!!corpo.escluso} onChange={(e) => onModifica({ escluso: e.target.checked })} />Escludi dalla proposta
      </label>
      {!corpo.mesh && <Button variant="outline" size="sm" title="Toglie dall'impronta del corpo i pezzi più sottili di 2 m che sporgono (un muro o una linea usciti dal disegno)" onClick={togliSporgenze}><Scissors />Togli le parti sottili che sporgono</Button>}
      <Button variant="outline" size="sm" className="text-destructive" title="Toglie la parte dal modello (Ctrl+Z la riporta)" onClick={onElimina}><Trash2 />Elimina</Button>
      {esito && <span className="text-xs">{esito}</span>}
      <span className="text-xs text-muted-foreground">Dopo le modifiche rifai la proposta automatica per vedere la nuova maglia.</span>
    </div>
  </div>;
}
