/**
 * Amministrazione → Impostazioni → Ordine delle app: le app di OBO Hub come riquadri da trascinare, come cartelle.
 * Si tiene premuto un riquadro e lo si porta al suo posto (mouse o dito); con la tastiera si usano le frecce o i due
 * pulsantini. L'ordine vale per tutti nella pagina iniziale di OBO Hub: ognuno vede, in quell'ordine, solo le sue app.
 * Dati: impostazioni_admin, chiave «ordine_app» (elenco JSON degli identificativi); OBO Hub lo legge con la funzione
 * ordine_app() (supabase/ordine-app.sql, SQL 22). Non cambia permessi né dati.
 */
import { useEffect, useRef, useState, type KeyboardEvent as TastoReact, type PointerEvent as PuntatoreReact } from "react";
import { ChevronLeft, ChevronRight, FolderOpen, LayoutGrid, Package, Plug, RotateCcw, Save, Settings, ShieldCheck, Wind, Wrench, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/accesso";
import { useElencoAnimato } from "@/lib/animazioni";
import { APP_HUB_NOTE, leggiOrdine, ordinaApp, sposta } from "@/calcoli/hub/ordineApp";

interface AppHub { id: string; nome: string; soloAdmin?: boolean }
const ICONE: Record<string, typeof Zap> = { progetti: FolderOpen, lps: Zap, mappa: LayoutGrid, prodotti: Package, torrette: Plug, zavorra: Wind, manutenzione: Wrench, admin: ShieldCheck };

/** Elenco vero delle app da OBO Hub (config.js nella radice del sito); se non si legge, quello conosciuto. */
async function appDiHub(): Promise<AppHub[]> {
  try {
    if (typeof window === "undefined" || !/github\.io$/.test(window.location.hostname)) return APP_HUB_NOTE;
    const m = (await import(/* @vite-ignore */ `${window.location.origin}/config.js`)) as { APP?: { id?: unknown; nome?: unknown; soloAdmin?: unknown }[] };
    const l = (m.APP ?? []).filter((a) => typeof a.id === "string" && typeof a.nome === "string").map((a) => ({ id: a.id as string, nome: a.nome as string, ...(a.soloAdmin ? { soloAdmin: true } : {}) }));
    return l.length ? l : APP_HUB_NOTE;
  } catch { return APP_HUB_NOTE; }
}

export function OrdineApp() {
  const [app, setApp] = useState<AppHub[]>(APP_HUB_NOTE);
  const [salvato, setSalvato] = useState<string[] | null>(null); // ordine nel database ([] = predefinito)
  const [ordine, setOrdine] = useState<string[]>(APP_HUB_NOTE.map((a) => a.id));
  const [presa, setPresa] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [errore, setErrore] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [funzione, setFunzione] = useState<boolean | null>(null); // la funzione ordine_app() c'è? (SQL 22)
  const griglia = useElencoAnimato<HTMLOListElement>(180);
  const ultimoSopra = useRef<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [l, riga, f] = await Promise.all([
        appDiHub(),
        db().from("impostazioni_admin").select("valore").eq("chiave", "ordine_app").maybeSingle(),
        db().rpc("ordine_app"),
      ]);
      if (!vivo) return;
      const s = leggiOrdine((riga.data as { valore?: string } | null)?.valore);
      setApp(l); setSalvato(s); setOrdine(ordinaApp(l, s).map((a) => a.id)); setFunzione(!f.error);
      if (riga.error) setErrore("Ordine non letto: riprova più tardi.");
    })();
    return () => { vivo = false; };
  }, []);

  const predefinito = app.map((a) => a.id);
  const inOrdine = ordinaApp(app, ordine);
  const attuale = inOrdine.map((a) => a.id);
  const diPartenza = ordinaApp(app, salvato ?? []).map((a) => a.id);
  const cambiato = salvato !== null && attuale.join() !== diPartenza.join();
  const muovi = (id: string, verso: number) => { const i = attuale.indexOf(id); setOrdine(sposta(attuale, i, i + verso)); setMsg(""); };

  // trascinamento con il puntatore (mouse, dito, penna): il riquadro preso va al posto di quello su cui passa
  const giu = (e: PuntatoreReact<HTMLLIElement>, id: string) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    ultimoSopra.current = null; setPresa(id); setMsg("");
  };
  const mossa = (e: PuntatoreReact<HTMLLIElement>) => {
    if (!presa) return;
    const sotto = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-app]")?.dataset["app"];
    if (!sotto || sotto === presa) { ultimoSopra.current = null; return; }
    if (sotto === ultimoSopra.current) return; // mentre i riquadri si spostano non si rimbalza avanti e indietro
    ultimoSopra.current = sotto;
    setOrdine((o) => { const l = ordinaApp(app, o).map((a) => a.id); return sposta(l, l.indexOf(presa), l.indexOf(sotto)); });
  };
  const su = () => { setPresa(null); ultimoSopra.current = null; };
  const tasto = (e: TastoReact<HTMLLIElement>, id: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); muovi(id, -1); }
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); muovi(id, 1); }
  };

  async function salva(nuovo: string[]) {
    setOccupato(true); setErrore(""); setMsg("");
    const { error } = await db().from("impostazioni_admin").upsert({ chiave: "ordine_app", valore: JSON.stringify(nuovo) });
    setOccupato(false);
    if (error) { setErrore(`Ordine non salvato: ${error.message}`); return; }
    setSalvato(nuovo); setOrdine(ordinaApp(app, nuovo).map((a) => a.id));
    setMsg(nuovo.length ? "Ordine salvato: in OBO Hub vale da subito per tutti (basta riaprire la pagina iniziale)." : "Tornato l'ordine predefinito.");
  }

  return (
    <section className="rounded-lg border p-4" aria-labelledby="ordine-app-t">
      <h3 id="ordine-app-t" className="font-display text-lg font-semibold">Ordine delle app in OBO Hub</h3>
      <p className="mt-1 text-sm text-muted-foreground">Trascina i riquadri per metterli nell'ordine che vuoi, come le cartelle. Vale per tutti nella pagina iniziale di OBO Hub: ognuno vede, in quest'ordine, solo le app che ha. Con la tastiera: seleziona un riquadro e usa le frecce.</p>
      {funzione === false && <p role="alert" className="mt-3 rounded-lg border-l-4 border-[#b3261e] bg-[#fdecea] p-3 text-sm">Per far leggere l'ordine a OBO Hub serve il file SQL 22 <strong>ordine-app.sql</strong> (da eseguire una volta in Supabase). Finché manca, l'ordine si salva ma nella pagina iniziale resta quello predefinito.</p>}
      <ol ref={griglia} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="App di OBO Hub nell'ordine scelto">
        {inOrdine.map((a, i) => { const Icona = ICONE[a.id] ?? Settings; return (
          <li key={a.id} data-app={a.id} tabIndex={0} aria-label={`${a.nome}, posizione ${i + 1} di ${inOrdine.length}. Frecce per spostare.`}
            onPointerDown={(e) => giu(e, a.id)} onPointerMove={mossa} onPointerUp={su} onPointerCancel={su} onKeyDown={(e) => tasto(e, a.id)}
            className={`relative flex min-h-28 cursor-grab touch-none select-none flex-col gap-2 rounded-xl border bg-card p-3 outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary ${presa === a.id ? "z-10 cursor-grabbing border-primary shadow-lg ring-2 ring-primary/40" : "hover:border-primary"}`}>
            <span className="flex items-center justify-between gap-2">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary"><Icona className="size-5" strokeWidth={1.75} aria-hidden /></span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
            </span>
            <span className="text-sm font-semibold leading-snug">{a.nome}</span>
            {a.soloAdmin && <span className="text-xs text-muted-foreground">solo amministratori</span>}
            <span className="mt-auto flex justify-end gap-1">
              <button type="button" className="rounded-md border p-1 text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-30" disabled={i === 0} aria-label={`Sposta ${a.nome} prima`} onClick={() => muovi(a.id, -1)}><ChevronLeft className="size-4" aria-hidden /></button>
              <button type="button" className="rounded-md border p-1 text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-30" disabled={i === inOrdine.length - 1} aria-label={`Sposta ${a.nome} dopo`} onClick={() => muovi(a.id, 1)}><ChevronRight className="size-4" aria-hidden /></button>
            </span>
          </li>); })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button disabled={occupato || !cambiato} onClick={() => void salva(attuale)}><Save strokeWidth={1.5} />Salva ordine</Button>
        <Button variant="outline" disabled={occupato || salvato === null || (!salvato.length && attuale.join() === predefinito.join())} onClick={() => { if (salvato?.length) void salva([]); else setOrdine(predefinito); }}><RotateCcw strokeWidth={1.5} />Ordine predefinito</Button>
        {cambiato && <span className="text-sm text-muted-foreground">Ordine cambiato: ricordati di salvare.</span>}
      </div>
      {msg && <p role="status" className="mt-2 text-sm text-[#1d7a45]">{msg}</p>}
      {errore && <p role="alert" className="mt-2 text-sm text-destructive">{errore}</p>}
    </section>
  );
}
