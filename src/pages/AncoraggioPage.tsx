/**
 * Ancoraggio di una piastra su calcestruzzo (EN 1992-4) con momenti: forze sugli ancoranti, verifiche statiche o
 * sismiche e relazione Word. Pagina comune ad Antisismico e Staffaggi. Si salva in `esteso.ancoraggioPiastra`.
 */
import { useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { PageTitle } from "@/components/PageTitle";
import { aggiornaEsteso, useEsteso } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { DATI_PIASTRA, verificaPiastra, type DatiPiastra, type RisPiastra } from "@/calcoli/antisismico/piastra";
import { relazionePiastra } from "@/calcoli/antisismico/relazionePiastra";
import { creaDocx } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo } from "@/components/progetto/RelazioneTecnica";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");
const blocco = "mt-5 rounded-[4px] bg-card p-4 shadow-sm";
const titolo = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
/** Barre filettate: diametro e area resistente (mm, mm²). */
const BARRE: [number, number][] = [[8, 36.6], [10, 58], [12, 84.3], [16, 157], [20, 245], [24, 353], [27, 459], [30, 561]];

function Pianta({ d, r }: { d: DatiPiastra; r: RisPiastra }) {
  const m = Math.max(d.lx, d.ly) * 0.16, w = d.lx + 2 * m, h = d.ly + 2 * m, u = Math.max(w, h) / 100, N = 40;
  const [e0, kx, ky] = r.rip.piano, celle: React.ReactNode[] = [];
  if (r.rip.C > 0) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = ((i + 0.5) / N - 0.5) * d.lx, y = ((j + 0.5) / N - 0.5) * d.ly;
    if (e0 + kx * x + ky * y < 0) celle.push(<rect key={`${i}-${j}`} x={x - d.lx / N / 2} y={-y - d.ly / N / 2} width={d.lx / N + u * 0.05} height={d.ly / N + u * 0.05} fill="#7694A4" opacity={0.35} />);
  }
  return <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} className="h-auto max-h-[340px] w-full text-foreground" role="img" aria-label="Pianta della piastra con le forze sugli ancoranti">
    <rect x={-d.lx / 2} y={-d.ly / 2} width={d.lx} height={d.ly} fill="none" stroke="currentColor" strokeWidth={u * 0.4} />
    {celle}
    <line x1={0} y1={0} x2={u * 11} y2={0} stroke="currentColor" strokeWidth={u * 0.3} /><text x={u * 12} y={u * 1.2} fontSize={u * 3.4} fill="currentColor">x</text>
    <line x1={0} y1={0} x2={0} y2={-u * 11} stroke="currentColor" strokeWidth={u * 0.3} /><text x={-u} y={-u * 12} fontSize={u * 3.4} fill="currentColor">y</text>
    {r.rip.ancoranti.map((a) => <g key={a.n}>
      <circle cx={a.x} cy={-a.y} r={Math.max(d.d / 2, u * 1.4)} fill={a.N > 0 ? "#F39900" : "none"} stroke="currentColor" strokeWidth={u * 0.35} />
      <text x={a.x} y={-a.y - Math.max(d.d / 2, u * 1.4) - u * 1.4} fontSize={u * 3.4} textAnchor="middle" fill="currentColor">{a.n}: {f(a.N, 2)} kN</text>
    </g>)}
  </svg>;
}

export function AncoraggioPage() {
  const st = useEsteso(), de = useDatiEdificio();
  const salvato = st.ancoraggioPiastra;
  const d: DatiPiastra = { ...DATI_PIASTRA, ...(salvato?.dati ?? {}) }, prodotto = salvato?.prodotto ?? "";
  const salva = (p: Partial<DatiPiastra>, pr = prodotto) => { try { aggiornaEsteso({ ancoraggioPiastra: { dati: { ...d, ...p }, prodotto: pr } }); } catch { /* valore fuori campo: si tiene il precedente */ } };
  const r = useMemo(() => verificaPiastra(d), [JSON.stringify(d)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [msg, setMsg] = useState("");
  const n = (k: keyof DatiPiastra, etichetta: string, negativi = false) => <Campo etichetta={etichetta}><CampoNumero className={inputCls} {...(negativi ? { negativi: true } : { min: 0 })} valore={d[k] as number} onValore={(v) => { if (v != null) salva({ [k]: v }); }} /></Campo>;
  const s = (k: "fessurato" | "sismica" | "giocoRiempito" | "armaturaFitta", etichetta: string) => <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d[k]} onChange={(e) => salva({ [k]: e.target.checked })} />{etichetta}</label>;
  async function relazioneWord() {
    setMsg("Preparo la relazione…");
    try {
      const rel = st.relazione, logo = await logoObo();
      const doc = relazionePiastra({ dati: d, prodotto: prodotto || undefined, committente: rel?.committente, opera: rel?.titoloOpera || de.nomeProgetto || undefined, comune: de.comune || undefined, codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined, data: new Date() });
      scarica(new Blob([creaDocx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `Relazione-ancoraggio-${(de.nomeProgetto || de.comune || "progetto").replace(/[^\w.-]+/g, "_")}.docx`);
      setMsg("Relazione scaricata.");
    } catch (er) { setMsg(er instanceof Error ? er.message : "Relazione non creata."); }
  }
  const rosso = (v: number) => (v > 1 ? "text-[#b3261e]" : "");
  const ko = r.esito === "non verificato";

  return <main className="mx-auto max-w-5xl px-4 py-6">
    <PageTitle titolo="Ancoraggio su calcestruzzo – piastra con momenti" indietro={false} />
    <p className="mt-1 text-sm text-muted-foreground">Forze sugli ancoranti e verifiche secondo EN 1992-4, statiche o sismiche (Allegato C). Le resistenze del prodotto si leggono nella sua ETA.</p>

    <section className={blocco} aria-label="Azioni"><h2 className={titolo}>1 · Azioni di progetto</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-6">{n("N", "N (kN, + = trazione)", true)}{n("Vx", "Vx (kN)", true)}{n("Vy", "Vy (kN)", true)}{n("Mx", "Mx (kNm)", true)}{n("My", "My (kNm)", true)}{n("Mz", "Mz (kNm)", true)}</div>
      <div className="mt-3 flex flex-wrap gap-5">{s("sismica", "Verifica sismica (Allegato C)")}{s("giocoRiempito", "Gioco tra ancorante e piastra riempito")}</div>
    </section>

    <section className={blocco} aria-label="Piastra e calcestruzzo"><h2 className={titolo}>2 · Piastra e calcestruzzo</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        {n("lx", "Piastra lx (mm)")}{n("ly", "Piastra ly (mm)")}{n("nx", "Ancoranti in x")}{n("ny", "Ancoranti in y")}
        {n("sx", "Interasse x (mm)")}{n("sy", "Interasse y (mm)")}{n("fck", "Calcestruzzo fck (N/mm²)")}{n("h", "Spessore del calcestruzzo (mm)")}
        {n("cxm", "Bordo verso −x (mm, 0 = lontano)")}{n("cxp", "Bordo verso +x (mm, 0 = lontano)")}{n("cym", "Bordo verso −y (mm, 0 = lontano)")}{n("cyp", "Bordo verso +y (mm, 0 = lontano)")}
      </div>
      <div className="mt-3 flex flex-wrap gap-5">{s("fessurato", "Calcestruzzo fessurato")}{s("armaturaFitta", "Armatura fitta (interasse sotto 150 mm)")}</div>
    </section>

    <section className={blocco} aria-label="Ancorante"><h2 className={titolo}>3 · Ancorante (dati dell'ETA)</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        <Campo etichetta="Prodotto ed ETA"><input className={inputCls} value={prodotto} maxLength={200} onChange={(e) => salva({}, e.target.value)} /></Campo>
        <Campo etichetta="Tipo"><select className={inputCls} value={d.tipo} onChange={(e) => salva({ tipo: e.target.value as DatiPiastra["tipo"] })}><option value="chimico">Chimico (barra con resina)</option><option value="meccanico">Meccanico</option></select></Campo>
        <Campo etichetta="Diametro"><select className={inputCls} value={d.d} onChange={(e) => { const b = BARRE.find((q) => q[0] === Number(e.target.value)); if (b) salva({ d: b[0], As: b[1] }); }}>{BARRE.map(([m]) => <option key={m} value={m}>M{m}</option>)}</select></Campo>
        {n("hef", "Profondità efficace hef (mm)")}
        {n("NRks", "NRk,s acciaio a trazione (kN)")}{n("gammaMsN", "γMs trazione")}{n("VRks", "VRk,s acciaio a taglio (kN)")}{n("gammaMsV", "γMs taglio")}
        {d.tipo === "chimico" ? <>{n("tauRk", "τRk di verifica (N/mm²)")}{n("tauUcr", "τRk non fessurato C20/25 (N/mm²)")}</> : n("NRkp", "NRk,p sfilamento (kN)")}
        {n("gammaInst", "γinst")}{n("k8", "k8 (pry-out)")}
      </div>
      {d.sismica && <p className="mt-2 text-xs text-muted-foreground">Verifica sismica: usare i valori di categoria C2 dell'ETA (NTC 2018 §11.4.1 la richiede per tutte le classi d'uso).</p>}
    </section>

    <section className={blocco} aria-label="Risultati"><h2 className={titolo}>4 · Risultati</h2>
      <p className="mt-2 text-sm">Esito: <strong className={ko ? "text-[#b3261e]" : ""}>{r.esito === "dati mancanti" ? `incompleto, mancano: ${r.mancano.join("; ")}` : r.esito}</strong> · utilizzo massimo <strong className={rosso(r.usoMax)}>{f(r.usoMax * 100, 0)} %</strong></p>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        <div><Pianta d={d} r={r} /><p className="text-xs text-muted-foreground">In grigio la zona compressa, in arancio gli ancoranti tesi.</p></div>
        <div className="text-sm">
          <p>Trazione totale <strong>{f(r.rip.T, 3)} kN</strong> · compressione <strong>{f(r.rip.C, 3)} kN</strong></p>
          <p className="mt-1">Tensione massima sul calcestruzzo {f(r.rip.sigmaMax, 2)} N/mm²</p>
          <table className="mt-3 w-full"><thead><tr className="border-b text-left"><th className="p-1">N.</th><th className="p-1 text-right">Trazione (kN)</th><th className="p-1 text-right">Taglio (kN)</th></tr></thead>
            <tbody>{r.rip.ancoranti.map((a) => <tr key={a.n} className="border-b"><td className="p-1">{a.n}</td><td className="p-1 text-right">{f(a.N, 3)}</td><td className="p-1 text-right">{f(a.V, 3)}</td></tr>)}</tbody></table>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-sm">
        <thead><tr className="border-b text-left"><th className="p-2">Verifica</th><th className="p-2 text-right">Azione (kN)</th><th className="p-2 text-right">Resistenza (kN)</th><th className="p-2 text-right">Utilizzo</th></tr></thead>
        <tbody>
          {[...r.trazione.map((v) => ({ ...v, g: "Trazione" })), ...r.taglio.map((v) => ({ ...v, g: "Taglio" }))].map((v) => <tr key={v.g + v.nome} className="border-b"><td className="p-2">{v.g} · {v.nome}<span className="block text-xs text-muted-foreground">{v.dettagli}</span></td><td className="p-2 text-right">{f(v.Ed, 3)}</td><td className="p-2 text-right">{f(v.Rd, 3)}</td><td className={`p-2 text-right font-semibold ${rosso(v.uso)}`}>{f(v.uso * 100, 0)} %</td></tr>)}
          {r.interazioni.map((i) => <tr key={i.nome} className="border-b"><td className="p-2" colSpan={3}>Trazione e taglio insieme · {i.nome} ({i.formula})</td><td className={`p-2 text-right font-semibold ${rosso(i.valore)}`}>{f(i.valore * 100, 0)} %</td></tr>)}
        </tbody></table></div>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-xs text-muted-foreground">{r.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>
    </section>

    <div className="mt-5 flex flex-wrap items-center gap-3"><Button onClick={() => void relazioneWord()}><FileText />Relazione tecnica (Word)</Button><span className="text-sm text-muted-foreground" role="status">{msg}</span></div>
    <p className="mt-4 text-xs text-muted-foreground">Calcolo di supporto da validare da tecnico abilitato.</p>
  </main>;
}
