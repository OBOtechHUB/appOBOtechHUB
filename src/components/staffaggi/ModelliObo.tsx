/** Archivio dei modelli 3D OBO: si apre su richiesta, solo per gli utenti abilitati (vedi src/lib/modelliObo.ts). */
import { lazy, Suspense, useMemo, useState } from "react";
import { inputCls } from "@/components/Campo";
import { elencoModelli, type ModelloObo } from "@/lib/modelliObo";

const VistaModello = lazy(() => import("./VistaModello"));

export function ModelliObo() {
  const [elenco, setElenco] = useState<ModelloObo[] | null>(null), [msg, setMsg] = useState(""), [testo, setTesto] = useState(""), [sel, setSel] = useState<string | null>(null);
  const visti = useMemo(() => { const t = testo.toLowerCase().replace(/[\s_-]/g, ""); return (elenco ?? []).filter((m) => `${m.nome}${m.famiglia}`.toLowerCase().replace(/[\s_-]/g, "").includes(t)); }, [elenco, testo]);
  async function carica() { if (elenco || msg === "Carico l'elenco…") return; setMsg("Carico l'elenco…"); try { const e = await elencoModelli(); setElenco(e); setSel(e[0]?.id ?? null); setMsg(""); } catch (e) { setMsg((e as Error).message); } }
  return <details className="mt-5 rounded-[4px] bg-card p-4 shadow-sm" onToggle={(e) => { if (e.currentTarget.open) void carica(); }}>
    <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted-foreground">Modelli 3D OBO</summary>
    {msg && <p className="mt-3 text-sm" role="status">{msg}</p>}
    {elenco && <div className="mt-3 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div><input className={inputCls} placeholder={`Cerca tra ${elenco.length} modelli`} aria-label="Cerca un modello" value={testo} onChange={(e) => setTesto(e.target.value)} />
        <ul className="mt-2 max-h-[330px] overflow-y-auto text-sm">{visti.map((m, i) => <li key={m.id}>{m.famiglia !== visti[i - 1]?.famiglia && <p className="mt-2 text-xs font-semibold text-muted-foreground">{m.famiglia}</p>}<button type="button" onClick={() => setSel(m.id)} className={`w-full rounded-[4px] px-2 py-1 text-left ${m.id === sel ? "bg-primary/10 font-semibold" : "hover:bg-muted"}`}>{m.nome}</button></li>)}</ul></div>
      {sel && <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Apro il modello…</p>}><VistaModello id={sel} /></Suspense>}
    </div>}
  </details>;
}
