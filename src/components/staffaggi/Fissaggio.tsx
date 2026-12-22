/** Fissaggio al calcestruzzo in parole semplici: quale tassello serve e se tiene. Formule e dettagli stanno solo in relazione. */
import { useMemo } from "react";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { CodiceObo } from "@/components/prodotti/CodiceObo";
import type { RigaDistinta } from "@/calcoli/staffaggi/componenti";
import { useSitoSismico } from "@/lib/sitoSismico";
import { CLS, MISURE, TASSELLO_VUOTO, scegliTassello, type AzioniTassello, type Cls, type SceltaTassello } from "@/calcoli/staffaggi/tassello";

const f = (v: number, c = 1) => v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c });

export function Fissaggio({ azioni, quanti, articolo, dove = "per ogni supporto" }: { /** tassello OBO della distinta */ articolo?: RigaDistinta | undefined; azioni: AzioniTassello; quanti: number; dove?: string }) {
  const { pr, salva } = useSitoSismico(), t: SceltaTassello = { ...TASSELLO_VUOTO, ...pr.tassello };
  const set = (p: Partial<SceltaTassello>) => salva({ tassello: { ...t, ...p } }), chiave = JSON.stringify([azioni, t]);
  const r = useMemo(() => scegliTassello(azioni, t), [chiave]); // eslint-disable-line react-hooks/exhaustive-deps
  const num = (k: "spessore" | "bordo" | "NRks" | "NRkp" | "VRks", e: string) => <Campo etichetta={e}><CampoNumero className={inputCls} min={0} valore={t[k] || null} onValore={(v) => set({ [k]: v ?? 0 })} /></Campo>;
  const male = r.stato === "non tiene" || r.stato === "calcestruzzo insufficiente";
  return <section className="rounded-[4px] border bg-card p-4" aria-label="Fissaggio al calcestruzzo">
    <h2 className="font-semibold">Fissaggio al calcestruzzo</h2>
    <div className="mt-3 grid gap-3 sm:grid-cols-4">
      <Campo etichetta="Calcestruzzo"><select className={inputCls} value={t.cls} onChange={(e) => set({ cls: e.target.value as Cls })}>{Object.keys(CLS).map((k) => <option key={k}>{k}</option>)}</select></Campo>
      {num("spessore", "Spessore del solaio o muro (mm)")}{num("bordo", "Distanza dal bordo (mm, vuoto = lontano)")}
      <Campo etichetta="Tassello"><select className={inputCls} value={t.d} onChange={(e) => set({ d: Number(e.target.value) })}><option value={0}>Lo propone l'app</option>{MISURE.map((m) => <option key={m.d} value={m.d}>M{m.d}</option>)}</select></Campo>
    </div>
    <p className={`mt-3 rounded-[4px] border-l-4 p-3 text-sm ${male ? "border-[#b3261e] bg-[#fdecea] text-[#7a1f16]" : "border-primary bg-primary/10"}`} role="status">
      {r.stato === "calcestruzzo insufficiente" ? <>Con questo calcestruzzo il tassello M{r.d} non basta: serve un solaio più spesso, più distanza dal bordo, un tassello più grande oppure supporti più vicini.</>
        : <>{r.stato === "tiene" ? <><strong>Il tassello tiene</strong>: {t.nome || `M${r.d}`} è usato al {f(r.uso * 100, 0)} %.</> : r.stato === "non tiene" ? <><strong>Il tassello non tiene</strong>: serve un prodotto più resistente o una misura più grande.</> : <>{quanti === 1 ? "Serve" : "Servono"} <strong>{quanti} {quanti === 1 ? "tassello" : "tasselli"} M{r.d}</strong> {dove}, con posa di almeno <strong>{r.hef} mm</strong> e omologazione per zona sismica (<strong>categoria C2</strong>).</>} Ognuno deve reggere {f(r.trazione)} kN che tirano e {f(r.taglio)} kN di lato.</>}
    </p>
    {articolo?.codiceObo && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm"><span>In distinta:</span><CodiceObo codice={articolo.codiceObo} piccolo /><span>{articolo.descrizione}</span><span className="basis-full text-xs text-muted-foreground">OBO lo dichiara idoneo al sisma (C1 e C2, ETA-99/0520). Le resistenze vanno confrontate con i minimi qui sotto. Il tipo zincato è per interni asciutti: all'esterno o in ambienti umidi scegliere la finitura inox.</span></div>}
    <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted-foreground">Ho già scelto il tassello: controlla se tiene</summary>
      <p className="mt-2 text-xs text-muted-foreground">Copiare i tre valori sismici C2 dalla scheda del tassello (ETA). Sotto ogni campo c'è il minimo che serve qui con M{r.d}.</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-4">
        <Campo etichetta="Marca e modello"><input className={inputCls} maxLength={200} value={t.nome} onChange={(e) => set({ nome: e.target.value })} /></Campo>
        <div>{num("NRkp", "Sfilamento NRk,p (kN)")}<span className="text-xs text-muted-foreground">minimo {f(r.minimi.NRkp)}</span></div>
        <div>{num("NRks", "Acciaio a trazione NRk,s (kN)")}<span className="text-xs text-muted-foreground">minimo {f(r.minimi.NRks)}</span></div>
        <div>{num("VRks", "Acciaio a taglio VRk,s (kN)")}<span className="text-xs text-muted-foreground">minimo {f(r.minimi.VRks)}</span></div>
      </div></details>
  </section>;
}
