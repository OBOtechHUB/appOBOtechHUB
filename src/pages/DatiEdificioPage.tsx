import { CampoLuogo } from "@/components/edificio/CampoLuogo";
import { sostituisciModello } from "@/lib/sostituisciModello";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { aggiornaEsteso, useEsteso } from "@/lib/statoProgetto";
import { useMemo, useState } from "react";
import { ImportaFile } from "@/components/edificio/ImportaFile";
import { DocumentazioneProgetto } from "@/components/progetto/DocumentazioneProgetto";
import { massimo, minimo } from "@/lib/estremi";
import type { ModelloEdificio } from "@/calcoli/edificio/tipi";
import { ArrowLeft } from "lucide-react";
import opzioni from "@/dati/opzioniEdificio.json";
import fattoriPosizione from "@/dati/rischio/fattorePosizione.json";
import { adProgetto, altezzePianta, piantaProgetto } from "@/lib/piantaProgetto";
import { useAttivo } from "@/lib/statoProgetto";
import { useAuth } from "@/lib/auth";
import { misurePianta } from "@/calcoli/rischio/areaRaccoltaPianta";
import { eventiPericolosi } from "@/calcoli/rischio/eventiPericolosi";
import { aggiornaDati, useDatiEdificio } from "@/lib/progettoStore";
import { Campo, inputCls } from "@/components/Campo";
import { Intera, Sezione } from "@/components/Sezione";
import { RevisioniProgetto } from "@/components/progetto/RevisioniProgetto";
import { ControlloProgetto } from "@/components/progetto/ControlloProgetto";
import { useControlloProgetto } from "@/lib/controlloProgetto";
import { problemi } from "@/calcoli/progetto/controllo";

const fmt = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const fmtND = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 4, minimumFractionDigits: 4 });

export function DatiEdificioPage() {
  const controllo = useControlloProgetto(), problemiProgetto = problemi(controllo);
  const d = useDatiEdificio();
  const s = useEsteso();
  const navigate = useNavigate();
  const [esitoImport, setEsitoImport] = useState(""), [daAprire, setDaAprire] = useState<File[] | null>(null);
  /** File importato: il modello va in Edificio 3D e le dimensioni d'ingombro compilano L, W e H. */
  /** import in attesa: nel progetto c'è già un modello, si chiede se aggiungere o sostituire */
  const [inAttesa, setInAttesa] = useState<ModelloEdificio | null>(null), [togliImpianto, setTogliImpianto] = useState(true);
  const impianto = s.aste.length + s.conduttori.length + s.picchetti.length;
  function importaDaFile(m: ModelloEdificio) {
    if (!m.corpi.length) return;
    if (s.modello.corpi.length) { setInAttesa(m); setEsitoImport(""); return; }
    applicaImport(m, false);
  }
  function applicaImport(nuovo: ModelloEdificio, aggiungi: boolean) {
    setInAttesa(null);
    const esito = sostituisciModello(nuovo, { aggiungi, togliImpianto });
    if ("errore" in esito) { setEsitoImport(esito.errore); return; }
    const m = esito.modello;
    const xs = m.corpi.flatMap((c) => c.impronta.map((p) => p[0])), ys = m.corpi.flatMap((c) => c.impronta.map((p) => p[1]));
    const dx = massimo(xs) - minimo(xs), dy = massimo(ys) - minimo(ys);
    const h = massimo([0, ...m.corpi.map((c) => c.quotaBase + Math.max(c.altezzaGronda, c.altezzaColmo))]);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    // pianta non rettangolare (trapezi, L, U, corti): l'area di raccolta si calcola dalla pianta vera
    const nonRett = misurePianta(m.corpi.map((c) => c.impronta)).area < 0.95 * dx * dy;
    aggiornaDati({ L: r2(Math.max(dx, dy)), W: r2(Math.min(dx, dy)), ...(h > 0 ? { H: r2(h) } : {}), ...(nonRett ? { formaPianta: "pianta" as const } : {}) });
    // dopo «Importa» ci si trova in Edificio 3D con l'edificio fatto (Marco 04/12/2026)
    try { sessionStorage.setItem("lps-esito-import", `Edificio importato: ${m.corpi.length} ${m.corpi.length === 1 ? "corpo" : "corpi"}, ingombro ${fmt.format(Math.max(dx, dy))} × ${fmt.format(Math.min(dx, dy))} m${h > 0 ? `, altezza ${fmt.format(h)} m` : " (manca l'altezza: scrivila nella scheda del corpo)"}. Controlla il modello, poi scegli il livello di protezione e chiedi la proposta di captazione.`); } catch { /* sessione non disponibile */ }
    window.setTimeout(() => void navigate({ to: "/edificio-3d" }), 0);
    setEsitoImport(`Dimensioni compilate dal file: L ${fmt.format(Math.max(dx, dy))} m, W ${fmt.format(Math.min(dx, dy))} m${h > 0 ? `, H ${fmt.format(h)} m` : " (manca l'altezza: scrivila nel campo H)"}. Il modello è anche in Edificio 3D.${nonRett ? " La pianta non è rettangolare: l'area di raccolta si calcola dalla pianta vera." : ""}`);
  }
  function caricaEsempio() {
    if (!window.confirm("Caricare l'esempio di prova? I dati edificio e il modello 3D attuali saranno sostituiti.")) return;
    aggiornaDati({ nomeProgetto: "Prova capannone", comune: "Torino", L: 60, W: 40, H: 8, copertura: "Piana", materiale: "Cemento armato", lplProgetto: "II" });
    aggiornaEsteso({ lpl: "II", aste: [], conduttori: [], supporti: [], morsetti: [], compensatori: [], distinta: [], picchetti: [], terra: null, modello: { corpi: [{ id: "corpo-prova", nome: "Capannone", impronta: [[0, 0], [60, 0], [60, 40], [0, 40]], quotaBase: 0, altezzaGronda: 8, tipoTetto: "piano", altezzaColmo: 8 }] } });
    void navigate({ to: "/edificio-3d" });
  }
  const num = (v: string) => Math.max(0, Number(v.replace(",", ".")) || 0);
  const irregolare = d.formaPianta === "pianta";
  const pianta = useMemo(() => piantaProgetto({ L: 0, W: 0, H: 0, formaPianta: irregolare ? "pianta" : "rettangolo" }, s.modello), [irregolare, s.modello]);
  const misure = useMemo(() => (pianta ? misurePianta(pianta) : null), [pianta]);
  const AD = useMemo(() => adProgetto({ L: d.L, W: d.W, H: d.H, formaPianta: d.formaPianta }, s.modello), [d.L, d.W, d.H, d.formaPianta, s.modello]);
  // altezze dei corpi usate per la zona a 3·h (i corpi senza altezza usano H)
  const altezze = pianta ? altezzePianta(d, s.modello) : [];
  const hMin = altezze.length ? minimo(altezze) : 0, hMax = altezze.length ? massimo(altezze) : 0;
  const { user } = useAuth(), attivo = useAttivo();
  const posizione = fattoriPosizione.find((f) => f.id === d.posizioneId)
    ?? { id: "isolata", descrizione: "Isolata, nessun oggetto nelle vicinanze", valore: 1, riferimentoNorma: "" };
  const ND = eventiPericolosi(2 * d.densita, AD, posizione.valore); // NSG = k·NG con k = 2 (CEI EN IEC 62305-2:2026-10, A.1)

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 pb-32 md:pb-8">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-accent">
        <ArrowLeft className="h-4 w-4" /> Moduli
      </Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-2xl font-bold">Dati edificio</h1><Button type="button" variant="outline" onClick={caricaEsempio}>Carica esempio di prova</Button></div>
      {user && !attivo && <p className="mt-3 rounded-md border-l-4 border-destructive bg-muted/40 px-3 py-2 text-sm"><strong>Nessun progetto aperto.</strong> Stai lavorando sul «lavoro corrente», che è uno solo per questo dispositivo: se cambi nome ed edificio, modello 3D, analisi del rischio e computo restano quelli di prima. Per tenere separati due lavori apri o crea un progetto per ciascuno in <Link to="/progetti" className="underline">Progetti</Link>.</p>}
      <DocumentazioneProgetto onImportaModello={(f) => { setDaAprire(f); setTimeout(() => document.getElementById("importa-edificio")?.scrollIntoView?.({ behavior: "auto", block: "start" }), 50); }} />
      <ControlloProgetto voci={controllo} />
      <RevisioniProgetto problemi={problemiProgetto} />

      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_280px]">
        <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
          <details id="importa-edificio" className="crm-sezione" open>
            <summary className="crm-sezione-titolo cursor-pointer">Dal disegno all'edificio (CAD, PDF, 3D)</summary>
            <p className="mt-1 text-sm text-muted-foreground">Si carica una volta sola, qui sopra in «Documentazione del progetto»: disegni e modelli (DWG, DXF, PDF, immagini, OBJ, STL, PLY, GLB/GLTF, FBX, IFC, STEP, IGES) si aprono qui da soli; per uno già caricato premi «Usa per l'edificio». Con planimetria e prospetti insieme l'app ricava anche le altezze. Lunghezza, larghezza e altezza si compilano da sole; il modello va anche in Edificio 3D.</p>
            <div className="mt-3"><ImportaFile onImporta={importaDaFile} daAprire={daAprire} senzaZona /></div>
            {inAttesa && <div role="alertdialog" aria-label="Modello già presente" className="mt-3 rounded-md border-2 border-accent bg-card p-3 text-sm">
              <p><strong>In questo progetto{d.nomeProgetto ? ` («${d.nomeProgetto}»)` : ""} c'è già un modello</strong> ({s.modello.corpi.length} {s.modello.corpi.length === 1 ? "corpo" : "corpi"}). Il file letto ne contiene {inAttesa.corpi.length}. Cosa faccio?</p>
              {impianto > 0 && <label className="mt-2 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={togliImpianto} onChange={(e) => setTogliImpianto(e.target.checked)} /><span>Se sostituisco, togli anche l'impianto disegnato sul vecchio edificio ({s.aste.length} aste, {s.conduttori.length} conduttori, {s.picchetti.length} picchetti): sul nuovo va riproposto.</span></label>}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" onClick={() => applicaImport(inAttesa, false)}>Sostituisci il modello con questo file</Button>
                <Button type="button" variant="outline" onClick={() => applicaImport(inAttesa, true)}>Aggiungi ai corpi che ci sono</Button>
                <Button type="button" variant="ghost" onClick={() => setInAttesa(null)}>Non importare</Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Se sostituisci per sbaglio: Ctrl+Z riporta il modello di prima.</p>
            </div>}
            {esitoImport && <p role="status" className="mt-3 border-l-4 border-accent pl-3 text-sm font-medium">{esitoImport}</p>}
          </details>
          <Sezione titolo="Informazioni del progetto">
            <Campo etichetta="Nome progetto">
              <input data-guida="nome" className={inputCls} value={d.nomeProgetto} onChange={(e) => aggiornaDati({ nomeProgetto: e.target.value })} />
            </Campo>
            <Intera><div data-guida="comune"><CampoLuogo valore={{ comune: d.comune, indirizzo: d.indirizzo, lat: d.lat, lon: d.lon }} onChange={(v) => aggiornaDati({ comune: v.comune, indirizzo: v.indirizzo, lat: v.lat ?? null, lon: v.lon ?? null })} /></div></Intera>
          </Sezione>
          <Sezione titolo="Dimensioni e struttura">
            {(["L", "W", "H"] as const).map((k) => (
              <Campo key={k} etichetta={`${k === "L" ? "Lunghezza" : k === "W" ? "Larghezza" : "Altezza"} ${k} (m)`}>
                <input data-guida={k === "L" ? "dimensioni" : undefined} className={`${inputCls} font-mono`} type="number" inputMode="decimal" min={0} step="0.1"
                  value={d[k] || ""} onChange={(e) => aggiornaDati({ [k]: num(e.target.value) })} />
              </Campo>
            ))}
            <Campo etichetta="Forma della pianta">
              <select className={inputCls} value={d.formaPianta ?? "rettangolo"} onChange={(e) => aggiornaDati({ formaPianta: e.target.value as "rettangolo" | "pianta" })}>
                <option value="rettangolo">Rettangolare: area di raccolta da L × W</option>
                <option value="pianta">Irregolare: area di raccolta dalla pianta vera (trapezio, L, U, corte interna, più corpi)</option>
              </select>
            </Campo>
            {d.formaPianta === "pianta" && (misure
              ? <p className="crm-intera rounded-md border-l-4 border-accent bg-muted/40 px-3 py-2 text-sm">Pianta del modello: {s.modello.corpi.length} {s.modello.corpi.length === 1 ? "corpo" : "corpi"}, superficie {fmt.format(misure.area)} m² (rettangolo d'ingombro {fmt.format(misure.L)} × {fmt.format(misure.W)} m = {fmt.format(misure.L * misure.W)} m²). L e W servono solo come ingombro: l'area di raccolta è la zona a 3·h dal perimetro vero di ogni corpo ({hMin === hMax ? `h = ${fmt.format(hMax)} m` : `altezze dei corpi da ${fmt.format(hMin)} a ${fmt.format(hMax)} m`}; i corpi senza altezza usano H).</p>
              : <p className="crm-intera rounded-md border-l-4 border-destructive bg-muted/40 px-3 py-2 text-sm">Manca la pianta: importa il DWG/DXF o il PDF qui sopra, oppure prendi il contorno dalla mappa o disegnalo in <Link to="/edificio-3d" className="underline">Edificio 3D</Link>. Finché manca si usa il rettangolo L × W.</p>)}
            <Campo etichetta="Tipo di copertura">
              <select className={inputCls} value={d.copertura} onChange={(e) => aggiornaDati({ copertura: e.target.value })}>
                {opzioni.coperture.map((o) => <option key={o}>{o}</option>)}
              </select>
            </Campo>
            <Campo etichetta="Materiale della struttura">
              <select className={inputCls} value={d.materiale} onChange={(e) => aggiornaDati({ materiale: e.target.value })}>
                {opzioni.materiali.map((o) => <option key={o}>{o}</option>)}
              </select>
            </Campo>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-accent" checked={d.impiantiTetto}
              onChange={(e) => aggiornaDati({ impiantiTetto: e.target.checked })} />
            Presenza di impianti sul tetto
          </label>
          </Sezione>

          <Sezione titolo="Posizione e fulminazione">
            <Campo etichetta="Posizione della struttura">
              <select className={inputCls} value={d.posizioneId} onChange={(e) => aggiornaDati({ posizioneId: e.target.value })}>
                {fattoriPosizione.map((f) => (
                  <option key={f.id} value={f.id}>{f.descrizione} (C<sub>D</sub> = {f.valore})</option>
                ))}
              </select>
            </Campo>
            <Campo etichetta="Densità di fulminazione al suolo (fulmini/km²·anno)">
              <input className={`${inputCls} font-mono`} type="number" inputMode="decimal" min={0} step="0.1"
                value={d.densita || ""} onChange={(e) => aggiornaDati({ densita: num(e.target.value) })} />
              <p className="mt-1 text-xs text-muted-foreground">
                Valore da ricavare per il comune di progetto dalla mappa ufficiale di riferimento
              </p>
            </Campo>
          </Sezione>

          <Sezione titolo="Livello di protezione (LPL)" colonne={1}>
            <div role="group" aria-label="Livello di protezione (LPL)" data-guida="lpl" className="grid grid-cols-4 gap-2">
              {(["I", "II", "III", "IV"] as const).map((l) => (
                <Button key={l} type="button" variant={d.lplProgetto === l ? "default" : "outline"} aria-pressed={d.lplProgetto === l}
                  onClick={() => { aggiornaDati({ lplProgetto: l }); aggiornaEsteso({ lpl: l }); }}>{l}</Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Scelta manuale finché l'Analisi del rischio non è attiva</p>
          </Sezione>
        </form>

        <aside className="fixed inset-x-0 bottom-0 z-10 border-t-4 border-primary bg-ardesia p-4 text-white md:static md:rounded-lg md:border-t-0 md:border-l-4 md:self-start">
          <div className="font-mono text-xs uppercase tracking-wider opacity-70">Area di raccolta A<sub>D</sub></div>
          <div className="mt-1 font-mono text-3xl font-bold text-accent">{fmt.format(AD)} <span className="text-base">m²</span></div>
          <div className="mt-2 hidden font-mono text-xs opacity-70 md:block">{pianta ? <>A<sub>D</sub> = zona a 3·h dal perimetro della pianta (metodo grafico)</> : <>A<sub>D</sub> = L·W + 2·(3H)·(L+W) + π·(3H)²</>}</div>

          <div className="mt-4 border-t border-primary-foreground/20 pt-3">
            <div className="font-mono text-xs uppercase tracking-wider opacity-70">Fattore di posizione C<sub>D</sub></div>
            <div className="mt-1 font-mono text-xl font-bold">{posizione.valore}</div>

            <div className="mt-3 font-mono text-xs uppercase tracking-wider opacity-70">Eventi pericolosi N<sub>D</sub> · N<sub>SG</sub> = 2 · N<sub>G</sub></div>
            <div className="mt-1 font-mono text-xl font-bold text-accent">{fmtND.format(ND)} <span className="text-sm">eventi/anno</span></div>
            {ND > 0 && (
              <div className="mt-1 font-mono text-sm opacity-80">1 fulmine ogni {Math.round(1 / ND)} anni</div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
