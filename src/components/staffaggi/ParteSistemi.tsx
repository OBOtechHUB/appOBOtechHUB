/**
 * Sistemi antisismici OBO (linguetta della pagina «Staffaggi e antisismico»): tipologici da adattare (interasse, altezze, ingombri, carichi) partendo dai sette sistemi più usati, verifiche, distinta e relazione.
 */
import { useSitoSismico } from "@/lib/sitoSismico";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Plus, Copy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { Fissaggio } from "@/components/staffaggi/Fissaggio";
import { Supporto3D, sistema3D } from "@/components/staffaggi/Supporto3D";
import { TASSELLO_VUOTO, azioniSistema } from "@/calcoli/staffaggi/tassello";
import { DisegnoSistema } from "@/components/staffaggi/DisegnoSistema";
import { useEsteso } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { LUNGHEZZE, MENSOLE_OBO, MODELLI, PROFILI, calcolaSistema, cambiaModello, distintaSistema, interasseMassimo, modelloDi, ugualeAlModello, type DatiSistema, type NomeProfilo, type PianoSistema } from "@/calcoli/staffaggi/sistemi";
import { relazioneSistemi } from "@/calcoli/staffaggi/relazioneSistemi";
import { creaDocx } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo } from "@/components/progetto/RelazioneTecnica";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");
const blocco = "mt-5 rounded-[4px] bg-card p-4 shadow-sm", titolo = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const nuovoId = () => Math.random().toString(36).slice(2, 10);

export function ParteSistemi() {
  const st = useEsteso(), de = useDatiEdificio();
  const { pr, q, sito, daSito, ah, av, salva } = useSitoSismico();
  const [sel, setSel] = useState(0), [msg, setMsg] = useState("");
  // un tipologico appena aggiunto (dai modelli o dal questionario) si apre da solo
  const quanti = useRef(pr.sistemi.length);
  useEffect(() => { if (pr.sistemi.length > quanti.current) setSel(quanti.current); quanti.current = pr.sistemi.length; }, [pr.sistemi.length]);
  const i = Math.min(sel, Math.max(0, pr.sistemi.length - 1)), s = pr.sistemi[i], d: DatiSistema | null = s ? { ...(s.dati as DatiSistema), ah, av } : null;
  const chiave = JSON.stringify(d), r = useMemo(() => (d ? calcolaSistema(d) : null), [chiave]), max = useMemo(() => (d && d.tipo !== "barra" ? interasseMassimo(d) : null), [chiave]); // eslint-disable-line react-hooks/exhaustive-deps
  const setS = (p: Partial<(typeof pr.sistemi)[number]>) => salva({ sistemi: pr.sistemi.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const setD = (p: Partial<DatiSistema>) => d && setS({ dati: { ...d, ...p } });
  const setP = (k: number, p: Partial<PianoSistema>) => d && setD({ piani: d.piani.map((x, j) => (j === k ? { ...x, ...p } : x)) });
  const scelto = d ? modelloDi(d) : null, nomeModello = (x: string) => MODELLI.some((m) => x === m.nome || x.startsWith(`${m.nome} (`));
  const aggiungi = (nome: string, dati: DatiSistema) => { salva({ sistemi: [...pr.sistemi, { id: nuovoId(), nome, posizione: "", note: "", dati }] }); };
  // il clic su un modello cambia il tipologico aperto (il primo clic lo crea): per averne un altro c'è «Nuovo tipologico»
  function scegli(m: (typeof MODELLI)[number]) {
    if (!s || !d) return aggiungi(m.nome, m.dati);
    if (m.id === scelto) return;
    if (!ugualeAlModello(d) && !window.confirm(`Passare a «${m.nome}»? Piani e profilato di questo tipologico tornano quelli del modello; interasse, tratta e spazi restano.`)) return;
    setS({ dati: cambiaModello(m.dati, d), note: "", ...(nomeModello(s.nome) ? { nome: m.nome } : {}) });
  }
  const nuovo = () => aggiungi(`Tipologico ${pr.sistemi.length + 1}`, d ? cambiaModello(MODELLI[0]!.dati, d) : MODELLI[0]!.dati);
  const n = (k: keyof DatiSistema, e: string) => d && <Campo etichetta={e}><CampoNumero className={inputCls} min={0} valore={d[k] as number} onValore={(v) => { if (v != null) setD({ [k]: v }); }} /></Campo>;
  async function relazione() {
    setMsg("Preparo la relazione…");
    try {
      const rel = st.relazione, logo = await logoObo();
      const doc = relazioneSistemi({ q, azione: daSito ? sito : null, ah, av, fonte: daSito ? "calcolate dai dati del sito" : "indicate dal cliente o dallo strutturista", tassello: { ...TASSELLO_VUOTO, ...pr.tassello }, sistemi: pr.sistemi.map((x) => ({ nome: x.nome, posizione: x.posizione, dati: { ...(x.dati as DatiSistema), ah, av } })), codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined });
      scarica(new Blob([creaDocx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `Relazione-staffaggi-antisismici-${(q.committente || de.nomeProgetto || "progetto").replace(/[^\w.-]+/g, "_")}.docx`); setMsg("Relazione scaricata.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Relazione non creata."); }
  }
  const rosso = (v: number) => (v > 1 ? "text-[#b3261e]" : ""), par = d?.tipo === "parete" || d?.tipo === "binario", tr = d?.tipo === "telaio" || d?.tipo === "barra";

  return <div>
    {pr.sistemi.length > 0 && <nav className="mt-5 flex flex-wrap gap-1 border-b" aria-label="Tipologici">{pr.sistemi.map((x, k) => <button key={x.id} type="button" onClick={() => setSel(k)} className={`px-3 py-2 text-sm ${k === i ? "border-b-2 border-primary font-semibold" : "text-muted-foreground"}`}>{x.nome || `Tipologico ${k + 1}`}</button>)}<Button className="ml-2" size="sm" variant="outline" onClick={nuovo}><Plus />Nuovo tipologico</Button></nav>}
    <section className={blocco} aria-label="Modelli"><h2 className={titolo}>2 · {d ? "Modello del tipologico" : "Scegli il modello"}</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Modello">{MODELLI.map((m) => <button key={m.id} type="button" role="radio" aria-checked={m.id === scelto} onClick={() => scegli(m)} className={`rounded-[4px] border p-2 text-left text-xs ${m.id === scelto ? "border-primary bg-primary/10" : "hover:bg-muted"}`}><Supporto3D d={sistema3D(m.dati)} className="mx-auto h-44 w-full" nome={m.nome} /><b className="mt-1 block text-[13px] leading-tight">{m.nome}</b><span className="text-muted-foreground">{m.testo}</span></button>)}</div>
      <p className="mt-2 text-sm" role="status">{msg}</p>
    </section>

    {s && d && r && <>
      <section className="rounded-[4px] bg-card p-4 shadow-sm" aria-label="Tipologico">
        <div className="grid gap-4 sm:grid-cols-4"><Campo etichetta="Nome"><input className={inputCls} maxLength={120} value={s.nome} onChange={(e) => setS({ nome: e.target.value })} /></Campo><Campo etichetta="Posizione (piano)"><input className={inputCls} maxLength={120} value={s.posizione} onChange={(e) => setS({ posizione: e.target.value })} /></Campo>
          <div className="flex items-end gap-2 sm:col-span-2"><Button size="sm" variant="outline" onClick={() => { salva({ sistemi: [...pr.sistemi, { ...s, id: nuovoId(), nome: `${s.nome} (copia)` }] }); }}><Copy />Duplica</Button><Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Togliere «${s.nome}» da questo progetto?`)) { salva({ sistemi: pr.sistemi.filter((_, k) => k !== i) }); setSel(0); } }}><X />Togli</Button></div></div>
        {s.note && <p className="mt-2 text-xs text-muted-foreground">Proposta dal questionario: {s.note}.</p>}
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div>
            <div className="grid gap-3 sm:grid-cols-3">
              {n("interasse", "Interasse dei supporti (m)")}{n("lunghezzaTratta", "Lunghezza della tratta (m)")}
              {(d.tipo === "soffitto" || d.tipo === "telaio") && <Campo etichetta="Profilato"><select className={inputCls} value={d.profilo} onChange={(e) => setD({ profilo: e.target.value as NomeProfilo })}>{Object.keys(PROFILI).map((k) => <option key={k}>{k}</option>)}</select></Campo>}
              {(d.tipo === "soffitto" || d.tipo === "telaio") && n("lunghezzaProfilo", "Lunghezza del profilato (mm)")}
              {tr && n("luce", "Luce tra i montanti (mm)")}{d.tipo === "barra" && <Campo etichetta="Barra filettata"><select className={inputCls} value={d.barra} onChange={(e) => setD({ barra: Number(e.target.value) })}>{[8, 10, 12, 16, 20].map((m) => <option key={m} value={m}>M{m}</option>)}</select></Campo>}
              {par && n("braccioV", "Braccio verticale della piastra (mm)")}{par && n("braccioO", "Braccio orizzontale della piastra (mm)")}
              {!par && n("spazioH", "Altezza disponibile (mm, 0 = libera)")}{n("spazioL", "Larghezza disponibile (mm, 0 = libera)")}{!par && d.piani.length > 1 && n("luceMin", "Luce minima tra i piani (mm)")}
            </div>
            {(par ? d.piani.slice(0, 1) : d.piani).map((p, k) => { const np = (c: keyof PianoSistema, e: string) => <Campo etichetta={e}><CampoNumero className={inputCls} min={0} valore={p[c] as number} onValore={(v) => { if (v != null) setP(k, { [c]: v }); }} /></Campo>;
              return <fieldset key={k} className="mt-4 border-t pt-3"><legend className="pr-2 text-sm font-semibold">Piano {k + 1}</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Campo etichetta="Passerella"><input className={inputCls} maxLength={120} value={p.passerella} onChange={(e) => setP(k, { passerella: e.target.value })} /></Campo>{np("larghezza", "Larghezza passerella (mm)")}{np("altezza", "Altezza passerella (mm)")}
                  {np("cavi", "Peso cavi (kg/m)")}{np("pesoPasserella", "Peso passerella (kg/m)")}{!par && np("z", "Distanza dal soffitto (mm)")}
                  {!tr && <><Campo etichetta="Mensola"><select className={inputCls} value={p.mensola} onChange={(e) => setP(k, { mensola: e.target.value })}>{Object.entries(MENSOLE_OBO).map(([m, v]) => <option key={m} value={m}>{m} ({f(v.Famm, 1)} kN)</option>)}</select></Campo>
                    <Campo etichetta="Lunghezza mensola (mm)"><select className={inputCls} value={p.lunghezza} onChange={(e) => setP(k, { lunghezza: Number(e.target.value) })}>{LUNGHEZZE.map((l) => <option key={l}>{l}</option>)}</select></Campo>{np("pesoMensola", "Peso mensola (kg)")}</>}
                  {d.tipo === "soffitto" && <Campo etichetta="Lato"><select className={inputCls} value={p.lato} onChange={(e) => setP(k, { lato: e.target.value as PianoSistema["lato"] })}><option value="destra">Destra</option><option value="sinistra">Sinistra</option></select></Campo>}
                </div>{d.piani.length > 1 && <Button className="mt-2" size="sm" variant="ghost" onClick={() => setD({ piani: d.piani.filter((_, j) => j !== k) })}><X />Togli il piano</Button>}</fieldset>; })}
            {!par && d.piani.length < 6 && <Button className="mt-3" size="sm" variant="outline" onClick={() => { const u = d.piani[d.piani.length - 1]!; setD({ piani: [...d.piani, { ...u, z: u.z + 200 }], lunghezzaProfilo: Math.max(d.lunghezzaProfilo, Math.ceil((u.z + 250) / 100) * 100) }); }}><Plus />Aggiungi un piano</Button>}
          </div>
          <div>
            <div className="grid gap-3 sm:grid-cols-2"><Supporto3D d={sistema3D(d)} className="h-72 w-full" /><DisegnoSistema d={d} /></div>
            <p className="mt-2 text-sm">Esito: <strong className={!r.adatto || r.usoMax > 1 ? "text-[#b3261e]" : ""}>{!r.adatto ? "non adatto alle zone sismiche" : r.usoMax <= 1 ? "mensole e profilati verificati" : "non verificato"}</strong> · utilizzo massimo <strong className={rosso(r.usoMax)}>{f(r.usoMax * 100, 0)} %</strong></p>
            {max != null ? <p className="text-sm">Interasse massimo con questi dati: <strong>{f(max)} m</strong>{max !== d.interasse && <Button className="ml-2" size="sm" variant="outline" onClick={() => setD({ interasse: max })}>Usa</Button>} <span className="text-xs text-muted-foreground">(tasselli e portata della passerella esclusi)</span></p> : d.tipo !== "barra" && <p className="text-sm text-[#b3261e]">Non basta nemmeno un interasse di 0,5 m: scegliere un profilato o una mensola più robusti.</p>}
            {!par && <p className="text-sm">Ingombro: {f(r.ingombro.altezza, 0)} mm in altezza, {f(r.ingombro.larghezza, 0)} mm in larghezza{r.ingombro.luceLibera != null && `, ${f(r.ingombro.luceLibera, 0)} mm liberi tra i piani`}</p>}
            <table className="mt-3 w-full text-sm"><tbody>{r.verifiche.map((v) => <tr key={v.nome} className="border-b"><td className="p-1.5">{v.nome}<span className="block text-xs text-muted-foreground">{v.dettagli}</span></td><td className={`p-1.5 text-right font-semibold ${rosso(v.uso)}`}>{f(v.uso * 100, 0)} %</td></tr>)}</tbody></table>
            {r.avvisi.length > 0 && <ul className="mt-3 list-disc space-y-1 rounded-[4px] border-l-4 border-[#b3261e] bg-[#fdecea] p-3 pl-8 text-sm text-[#7a1f16]" role="status">{r.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
          </div>
        </div>
        <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr className="border-b text-left"><th className="p-2">Materiale</th><th className="p-2 text-right">Per supporto</th><th className="p-2 text-right">Totale su {f(d.lunghezzaTratta, 0)} m</th></tr></thead><tbody>{distintaSistema(d).map((v) => <tr key={v.descrizione} className="border-b"><td className="p-2">{v.descrizione}</td><td className="p-2 text-right">{v.perSupporto ? `${v.perSupporto} ${v.unita}` : "—"}</td><td className="p-2 text-right">{f(v.totale, 0)} {v.unita}</td></tr>)}</tbody></table></div>
        {d.tipo !== "barra" && <Fissaggio azioni={azioniSistema(d, r)} quanti={d.tipo === "telaio" ? 4 : r.ancParete ? 1 : 2} />}
        <div className="mt-4 flex flex-wrap gap-3"><Button onClick={() => void relazione()}><FileText />Relazione tecnica (Word)</Button></div>
      </section></>}
    <p className="mt-4 text-xs text-muted-foreground">Metodo e resistenze dei calcoli statici OBO. Calcolo di supporto da validare da tecnico abilitato: piastre di testa e viteria si verificano a parte.</p>
  </div>;
}
