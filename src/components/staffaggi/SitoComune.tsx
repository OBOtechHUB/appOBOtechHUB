/** Cliente, sito e accelerazioni della pagina «Staffaggi e antisismico», con il questionario antisismico OBO in PDF. */
import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { useSitoSismico } from "@/lib/sitoSismico";
import { AG_ZONA, azioneSito, type Classe, type Questionario } from "@/calcoli/staffaggi/questionario";
import { NOMI_SUOLO, NOMI_TOPOGRAFIA, type Suolo, type Topografia } from "@/calcoli/antisismico/calcolo";

const f = (v: number, c = 2) => v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c });

/** `onLetto` riceve il questionario con le accelerazioni che ne derivano. */
export function SitoComune({ onLetto }: { onLetto: (q: Questionario, ah: number, av: number) => void }) {
  const { pr, q, sito, daSito, ah, av, salva } = useSitoSismico(), a = pr.azione, file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState("");
  const setQ = (p: Partial<Questionario>) => salva({ q: { ...q, ...p } }), setA = (p: Partial<typeof a>) => salva({ azione: { ...a, ...p } });
  const testo = (k: "azienda" | "committente" | "luogo", e: string) => <Campo etichetta={e}><input className={inputCls} maxLength={300} value={q[k]} onChange={(ev) => setQ({ [k]: ev.target.value })} /></Campo>;
  const num = (e: string, k: "F0" | "zSuH" | "qa" | "ah" | "av" | "TaSuT1", min: number, max: number, val: number) => <Campo etichetta={e}><CampoNumero className={inputCls} min={min} max={max} valore={val} onValore={(v) => { if (v != null) setA({ [k]: v }); }} /></Campo>;

  async function importa(fl: File) {
    setMsg("Leggo il questionario…");
    try {
      const { leggiQuestionario } = await import("@/lib/leggiQuestionario"), nq = await leggiQuestionario(fl), z = daSito ? azioneSito(nq, a) : { ah: a.ah, av: a.av };
      salva({ q: nq }); onLetto(nq, z.ah, z.av); const n = nq.tipologici.length;
      setMsg(n ? `Questionario letto: ${n} ${n === 1 ? "tipologico proposto" : "tipologici proposti"}. Controllare misure e carichi.` : "Questionario letto, senza tipologici compilati.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "PDF non letto."); }
  }

  return <section className="rounded-[4px] bg-card p-4 shadow-sm" aria-label="Cliente e sito">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Progetto e sito</h2>
      <span className="flex flex-wrap gap-2"><input ref={file} type="file" accept="application/pdf" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) void importa(x); e.target.value = ""; }} /><Button size="sm" variant="outline" onClick={() => file.current?.click()}><FileUp />Leggi il questionario PDF</Button></span></div>
    <div className="mt-3 grid gap-4 sm:grid-cols-3">{testo("azienda", "Azienda")}{testo("committente", "Committente")}{testo("luogo", "Indirizzo o coordinate")}</div>
    <div className="mt-4 grid gap-4 sm:grid-cols-4">
      <Campo etichetta="Accelerazioni"><select className={inputCls} value={a.modo} onChange={(e) => setA({ modo: e.target.value as "sito" | "date" })}><option value="sito">Calcolate dal sito</option><option value="date">Date dallo strutturista</option></select></Campo>
      {daSito ? <>
        <Campo etichetta="Zona sismica"><select className={inputCls} value={q.zona ?? ""} onChange={(e) => setQ({ zona: (Number(e.target.value) || null) as Questionario["zona"] })}><option value="">Non indicata</option>{([1, 2, 3, 4] as const).map((z) => <option key={z} value={z}>Zona {z} (ag {f(AG_ZONA[z])} g)</option>)}</select></Campo>
        <Campo etichetta="Categoria di sottosuolo"><select className={inputCls} value={q.suolo ?? ""} onChange={(e) => setQ({ suolo: (e.target.value || null) as Suolo | null })}><option value="">Non indicata</option>{(Object.keys(NOMI_SUOLO) as Suolo[]).map((x) => <option key={x} value={x}>{NOMI_SUOLO[x]}</option>)}</select></Campo>
        <Campo etichetta="Classe d'uso"><select className={inputCls} value={q.classe ?? ""} onChange={(e) => setQ({ classe: (e.target.value || null) as Classe | null })}><option value="">Non indicata</option>{["I", "II", "III", "IV"].map((x) => <option key={x}>{x}</option>)}</select></Campo>
        {num("Quota nell'edificio z/H (da 0 a 1)", "zSuH", 0, 1, a.zSuH)}
        <Campo etichetta="ag/g del sito (vuoto = dalla zona)"><CampoNumero className={inputCls} min={0} max={1} valore={a.ag} onValore={(v) => setA({ ag: v })} /></Campo>
      </> : <>{num("Orizzontale ah (g)", "ah", 0, 5, a.ah)}{num("Verticale av (g)", "av", 0, 5, a.av)}</>}
    </div>
    {daSito && <p className="mt-2 text-xs text-muted-foreground"><strong>Quota nell'edificio z/H</strong>: a che altezza dell'edificio si fissano gli staffaggi, perché più si sale più il sisma scuote. <strong>0</strong> = piano terra o interrato, <strong>1</strong> = solaio di copertura; in mezzo si divide l'altezza da terra del solaio o del muro di fissaggio per l'altezza dell'edificio (soffitto a 6 m in un edificio di 12 m = 0,5). Conta l'edificio, non la distanza della passerella dal pavimento. Nel dubbio mettere 1: è il caso più prudente.</p>}
    {daSito && <details className="mt-3 text-sm"><summary className="cursor-pointer text-muted-foreground">Altri dati sismici</summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        <Campo etichetta="Categoria topografica"><select className={inputCls} value={a.topografia ?? "T1"} onChange={(e) => setA({ topografia: e.target.value as Topografia })}>{(Object.keys(NOMI_TOPOGRAFIA) as Topografia[]).map((x) => <option key={x} value={x}>{NOMI_TOPOGRAFIA[x]}</option>)}</select></Campo>
        {num("Fattore F0", "F0", 1, 4, a.F0)}{num("Ta/T1 (1 = prudente)", "TaSuT1", 0, 10, a.TaSuT1 ?? 1)}{num("Fattore qa", "qa", 1, 3, a.qa)}
      </div>
      {a.ag != null && <label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={!!a.agConClasse} onChange={(e) => setA({ agConClasse: e.target.checked })} />L'ag scritta sopra tiene già conto della classe d'uso (reticolo NTC): non applicare di nuovo il coefficiente d'importanza</label>}
    </details>}
    <p className="mt-3 text-sm">Accelerazioni di progetto: <strong>ah = {f(ah, 3)} g</strong> · <strong>av = {f(av, 3)} g</strong>{daSito && <> · S = {f(sito.S)} · importanza γ = {f(sito.gamma)}{sito.assunti.length > 0 && <> · assunti per prudenza: {sito.assunti.join(", ")}</>}</>}</p>
    <p className="mt-1 text-xs text-muted-foreground">ag va presa allo stato limite di salvaguardia della vita (475 anni di ritorno per la classe II). Un valore con ritorno di 30 anni è molto più basso e non va usato. Le accelerazioni vanno confermate dallo strutturista.</p>
    <p className="mt-1 text-sm" role="status">{msg}</p>
  </section>;
}
