/**
 * Sistemi antisismici OBO: questionario del cliente (a mano o dal PDF compilabile), accelerazioni di progetto, tipologici
 * da adattare (interasse, altezze, ingombri, carichi) partendo dai sette sistemi più usati, verifiche, distinta e relazione.
 */
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { FileText, FileUp, Plus, Copy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { PageTitle } from "@/components/PageTitle";
import { DisegnoSistema } from "@/components/staffaggi/DisegnoSistema";
import { aggiornaEsteso, useEsteso, type ProgettoSistemi } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { LUNGHEZZE, MENSOLE_OBO, MODELLI, PROFILI, calcolaSistema, distintaSistema, interasseMassimo, type DatiSistema, type NomeProfilo, type PianoSistema } from "@/calcoli/staffaggi/sistemi";
import { AG_ZONA, azioneSito, proponiSistema, type Classe, type Questionario } from "@/calcoli/staffaggi/questionario";
import { relazioneSistemi } from "@/calcoli/staffaggi/relazioneSistemi";
import { DATI_PIASTRA, ripartisci } from "@/calcoli/antisismico/piastra";
import type { Suolo } from "@/calcoli/antisismico/calcolo";
import { creaDocx } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo } from "@/components/progetto/RelazioneTecnica";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");
const blocco = "mt-5 rounded-[4px] bg-card p-4 shadow-sm", titolo = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const Q0: Questionario = { azienda: "", indirizzo: "", email: "", tel: "", committente: "", luogo: "", zona: null, suolo: null, classe: null, tassello: "C2", documentazione: null, edificio: "", requisiti: "", note: "", tipologici: [] };
const nuovoId = () => Math.random().toString(36).slice(2, 10);
const P0: ProgettoSistemi = { q: Q0, azione: { modo: "sito", ag: null, F0: 2.5, zSuH: 0, qa: 1.5, ah: 0.25, av: 0.175 }, sistemi: [] };

export function SistemiPage() {
  const st = useEsteso(), de = useDatiEdificio(), vai = useNavigate(), file = useRef<HTMLInputElement>(null);
  const pr: ProgettoSistemi = st.sistemiObo ?? P0, q = pr.q as Questionario;
  const [sel, setSel] = useState(0), [msg, setMsg] = useState("");
  const salva = (p: Partial<ProgettoSistemi>) => { try { aggiornaEsteso({ sistemiObo: { ...pr, ...p } }); } catch { /* valore fuori campo: si tiene il precedente */ } };
  const setQ = (p: Partial<Questionario>) => salva({ q: { ...q, ...p } });
  const sito = azioneSito(q, pr.azione), ah = pr.azione.modo === "sito" ? Math.round(sito.ah * 1000) / 1000 : pr.azione.ah, av = pr.azione.modo === "sito" ? Math.round(sito.av * 1000) / 1000 : pr.azione.av;
  const i = Math.min(sel, Math.max(0, pr.sistemi.length - 1)), s = pr.sistemi[i], d: DatiSistema | null = s ? { ...(s.dati as DatiSistema), ah, av } : null;
  const chiave = JSON.stringify(d), r = useMemo(() => (d ? calcolaSistema(d) : null), [chiave]), max = useMemo(() => (d && d.tipo !== "barra" ? interasseMassimo(d) : null), [chiave]); // eslint-disable-line react-hooks/exhaustive-deps
  const setS = (p: Partial<(typeof pr.sistemi)[number]>) => salva({ sistemi: pr.sistemi.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const setD = (p: Partial<DatiSistema>) => d && setS({ dati: { ...d, ...p } });
  const setP = (k: number, p: Partial<PianoSistema>) => d && setD({ piani: d.piani.map((x, j) => (j === k ? { ...x, ...p } : x)) });
  const aggiungi = (nome: string, dati: DatiSistema) => { salva({ sistemi: [...pr.sistemi, { id: nuovoId(), nome, posizione: "", note: "", dati }] }); setSel(pr.sistemi.length); };
  const n = (k: keyof DatiSistema, e: string) => d && <Campo etichetta={e}><CampoNumero className={inputCls} min={0} valore={d[k] as number} onValore={(v) => { if (v != null) setD({ [k]: v }); }} /></Campo>;
  const testo = (k: "azienda" | "committente" | "luogo" | "email" | "tel" | "indirizzo", e: string) => <Campo etichetta={e}><input className={inputCls} maxLength={300} value={q[k]} onChange={(ev) => setQ({ [k]: ev.target.value })} /></Campo>;

  async function importa(fl: File) {
    setMsg("Leggo il questionario…");
    try {
      const { leggiQuestionario } = await import("@/lib/leggiQuestionario"), nq = await leggiQuestionario(fl), a = azioneSito(nq, pr.azione);
      const nuovi = nq.tipologici.map((t, k) => { const p = proponiSistema(t, a.ah, a.av); return { id: nuovoId(), nome: `Tipologico ${pr.sistemi.length + k + 1}`, posizione: t.posizione, note: p.note.join("; "), dati: p.dati }; });
      salva({ q: nq, sistemi: [...pr.sistemi, ...nuovi] }); setSel(pr.sistemi.length);
      setMsg(nuovi.length ? `Questionario letto: ${nuovi.length} ${nuovi.length === 1 ? "tipologico proposto" : "tipologici proposti"}. Controllare misure e carichi.` : "Questionario letto, senza tipologici compilati.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "PDF non letto."); }
  }
  async function relazione() {
    setMsg("Preparo la relazione…");
    try {
      const rel = st.relazione, logo = await logoObo();
      const doc = relazioneSistemi({ q, azione: pr.azione.modo === "sito" ? sito : null, ah, av, fonte: pr.azione.modo === "sito" ? "calcolate dai dati del sito" : "indicate dal cliente o dallo strutturista", sistemi: pr.sistemi.map((x) => ({ nome: x.nome, posizione: x.posizione, dati: { ...(x.dati as DatiSistema), ah, av } })), codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined });
      scarica(new Blob([creaDocx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `Relazione-staffaggi-antisismici-${(q.committente || de.nomeProgetto || "progetto").replace(/[^\w.-]+/g, "_")}.docx`); setMsg("Relazione scaricata.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Relazione non creata."); }
  }
  function versoAncoraggio() {
    if (!d || !r) return;
    if (st.ancoraggioPiastra && !window.confirm("Nell'ancoraggio ci sono già dei dati: sostituire azioni e piastra con quelle di questo sistema? L'ancorante resta.")) return;
    const b = { ...DATI_PIASTRA, ...st.ancoraggioPiastra?.dati, sismica: true, fessurato: true, Mz: 0 }, c = PROFILI[d.profilo].piastra, q3 = (v: number) => Math.round(v * 1000) / 1000;
    const dati = r.ancParete ? { ...b, lx: 100, ly: 100, nx: 1, ny: 1, N: q3(r.ancParete.N), Vx: q3(r.ancParete.V), Vy: 0, Mx: 0, My: 0 }
      // la combinazione che dà più trazione su un ancorante; la fila degli ancoranti è nella direzione delle mensole
      : r.combinazioni.map((k) => ({ ...b, lx: c.lx, ly: c.ly, nx: 2, ny: 1, sx: c.passo, N: q3(k.s.N), Vx: q3(k.s.Fy), Vy: q3(k.s.Fx), My: q3(k.s.My / 1000), Mx: q3(k.s.Mz / 1000) })).reduce((m, k) => (Math.max(...ripartisci(k).ancoranti.map((a) => a.N)) > Math.max(...ripartisci(m).ancoranti.map((a) => a.N)) ? k : m));
    try { aggiornaEsteso({ ancoraggioPiastra: { prodotto: st.ancoraggioPiastra?.prodotto ?? "", dati } }); void vai({ to: "/ancoraggio" }); } catch { setMsg("Valori fuori dal campo del calcolo dell'ancoraggio."); }
  }
  const rosso = (v: number) => (v > 1 ? "text-[#b3261e]" : ""), par = d?.tipo === "parete" || d?.tipo === "binario", tr = d?.tipo === "telaio" || d?.tipo === "barra";

  return <main className="mx-auto max-w-6xl px-4 py-6">
    <PageTitle titolo="Sistemi antisismici OBO" indietro={false} />
    <p className="mt-1 text-sm text-muted-foreground">Dal questionario del cliente al sistema verificato: si parte da un modello e si adattano interasse, altezze, ingombri e carichi.</p>

    <section className={blocco} aria-label="Questionario"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className={titolo}>1 · Cliente e sito</h2>
      <span><input ref={file} type="file" accept="application/pdf" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) void importa(x); e.target.value = ""; }} /><Button size="sm" variant="outline" onClick={() => file.current?.click()}><FileUp />Leggi il questionario PDF</Button></span></div>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">{testo("azienda", "Azienda")}{testo("committente", "Committente")}{testo("luogo", "Indirizzo o coordinate")}</div>
      <div className="mt-4 grid gap-4 sm:grid-cols-4">
        <Campo etichetta="Zona sismica"><select className={inputCls} value={q.zona ?? ""} onChange={(e) => setQ({ zona: (Number(e.target.value) || null) as Questionario["zona"] })}><option value="">Non indicata</option>{([1, 2, 3, 4] as const).map((z) => <option key={z} value={z}>Zona {z} (ag {f(AG_ZONA[z])} g)</option>)}</select></Campo>
        <Campo etichetta="Categoria di sottosuolo"><select className={inputCls} value={q.suolo ?? ""} onChange={(e) => setQ({ suolo: (e.target.value || null) as Suolo | null })}><option value="">Non indicata</option>{["A", "B", "C", "D", "E"].map((x) => <option key={x}>{x}</option>)}</select></Campo>
        <Campo etichetta="Classe d'uso"><select className={inputCls} value={q.classe ?? ""} onChange={(e) => setQ({ classe: (e.target.value || null) as Classe | null })}><option value="">Non indicata</option>{["I", "II", "III", "IV"].map((x) => <option key={x}>{x}</option>)}</select></Campo>
        <Campo etichetta="Accelerazioni"><select className={inputCls} value={pr.azione.modo} onChange={(e) => salva({ azione: { ...pr.azione, modo: e.target.value as "sito" | "date" } })}><option value="sito">Calcolate dal sito</option><option value="date">Date dallo strutturista</option></select></Campo>
        {pr.azione.modo === "sito" ? <>
          <Campo etichetta="ag/g del sito (vuoto = dalla zona)"><CampoNumero className={inputCls} min={0} max={1} valore={pr.azione.ag} onValore={(v) => salva({ azione: { ...pr.azione, ag: v } })} /></Campo>
          <Campo etichetta="Quota relativa z/H (0 = interrato, 1 = tetto)"><CampoNumero className={inputCls} min={0} max={1} valore={pr.azione.zSuH} onValore={(v) => v != null && salva({ azione: { ...pr.azione, zSuH: v } })} /></Campo>
          <Campo etichetta="Fattore qa"><CampoNumero className={inputCls} min={1} max={3} valore={pr.azione.qa} onValore={(v) => v != null && salva({ azione: { ...pr.azione, qa: v } })} /></Campo>
        </> : <>
          <Campo etichetta="Orizzontale ah (g)"><CampoNumero className={inputCls} min={0} max={5} valore={pr.azione.ah} onValore={(v) => v != null && salva({ azione: { ...pr.azione, ah: v } })} /></Campo>
          <Campo etichetta="Verticale av (g)"><CampoNumero className={inputCls} min={0} max={5} valore={pr.azione.av} onValore={(v) => v != null && salva({ azione: { ...pr.azione, av: v } })} /></Campo></>}
      </div>
      <p className="mt-3 text-sm">Accelerazioni di progetto: <strong>ah = {f(ah, 3)} g</strong> · <strong>av = {f(av, 3)} g</strong>{pr.azione.modo === "sito" && sito.assunti.length > 0 && <> · assunti per prudenza: {sito.assunti.join(", ")}</>}</p>
      <p className="mt-1 text-xs text-muted-foreground">ag si riferisce allo stato limite di salvaguardia della vita (10 % di probabilità; 475 anni di ritorno per 50 anni di riferimento). Un valore con ritorno di 30 anni è molto più basso e non va inserito qui. Le accelerazioni vanno confermate dallo strutturista.</p>
    </section>

    <section className={blocco} aria-label="Modelli"><h2 className={titolo}>2 · Aggiungi un tipologico</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{MODELLI.map((m) => <button key={m.id} type="button" onClick={() => aggiungi(m.nome, m.dati)} className="rounded-[4px] border p-2 text-left text-xs hover:bg-muted"><DisegnoSistema d={m.dati} /><b className="mt-1 block text-[13px] leading-tight"><Plus className="mr-1 inline size-3" />{m.nome}</b><span className="text-muted-foreground">{m.testo}</span></button>)}</div>
      <p className="mt-2 text-sm" role="status">{msg}</p>
    </section>

    {s && d && r && <>
      <nav className="mt-5 flex flex-wrap gap-1 border-b" aria-label="Tipologici">{pr.sistemi.map((x, k) => <button key={x.id} type="button" onClick={() => setSel(k)} className={`px-3 py-2 text-sm ${k === i ? "border-b-2 border-primary font-semibold" : "text-muted-foreground"}`}>{x.nome || `Tipologico ${k + 1}`}</button>)}</nav>
      <section className="rounded-[4px] bg-card p-4 shadow-sm" aria-label="Tipologico">
        <div className="grid gap-4 sm:grid-cols-4"><Campo etichetta="Nome"><input className={inputCls} maxLength={120} value={s.nome} onChange={(e) => setS({ nome: e.target.value })} /></Campo><Campo etichetta="Posizione (piano)"><input className={inputCls} maxLength={120} value={s.posizione} onChange={(e) => setS({ posizione: e.target.value })} /></Campo>
          <div className="flex items-end gap-2 sm:col-span-2"><Button size="sm" variant="outline" onClick={() => { salva({ sistemi: [...pr.sistemi, { ...s, id: nuovoId(), nome: `${s.nome} (copia)` }] }); setSel(pr.sistemi.length); }}><Copy />Duplica</Button><Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Togliere «${s.nome}» da questo progetto?`)) { salva({ sistemi: pr.sistemi.filter((_, k) => k !== i) }); setSel(0); } }}><X />Togli</Button></div></div>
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
            <DisegnoSistema d={d} />
            <p className="mt-2 text-sm">Esito: <strong className={!r.adatto || r.usoMax > 1 ? "text-[#b3261e]" : ""}>{!r.adatto ? "non adatto alle zone sismiche" : r.usoMax <= 1 ? "mensole e profilati verificati" : "non verificato"}</strong> · utilizzo massimo <strong className={rosso(r.usoMax)}>{f(r.usoMax * 100, 0)} %</strong></p>
            {max != null ? <p className="text-sm">Interasse massimo con questi dati: <strong>{f(max)} m</strong>{max !== d.interasse && <Button className="ml-2" size="sm" variant="outline" onClick={() => setD({ interasse: max })}>Usa</Button>} <span className="text-xs text-muted-foreground">(ancoranti e portata della passerella esclusi)</span></p> : d.tipo !== "barra" && <p className="text-sm text-[#b3261e]">Non basta nemmeno un interasse di 0,5 m: scegliere un profilato o una mensola più robusti.</p>}
            {!par && <p className="text-sm">Ingombro: {f(r.ingombro.altezza, 0)} mm in altezza, {f(r.ingombro.larghezza, 0)} mm in larghezza{r.ingombro.luceLibera != null && `, ${f(r.ingombro.luceLibera, 0)} mm liberi tra i piani`}</p>}
            <table className="mt-3 w-full text-sm"><tbody>{r.verifiche.map((v) => <tr key={v.nome} className="border-b"><td className="p-1.5">{v.nome}<span className="block text-xs text-muted-foreground">{v.dettagli}</span></td><td className={`p-1.5 text-right font-semibold ${rosso(v.uso)}`}>{f(v.uso * 100, 0)} %</td></tr>)}</tbody></table>
            {r.ancParete && <p className="mt-2 text-sm">Ancorante: trazione <strong>{f(r.ancParete.N)} kN</strong>, taglio <strong>{f(r.ancParete.V)} kN</strong></p>}
            {r.avvisi.length > 0 && <ul className="mt-3 list-disc space-y-1 rounded-[4px] border-l-4 border-[#b3261e] bg-[#fdecea] p-3 pl-8 text-sm text-[#7a1f16]" role="status">{r.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
          </div>
        </div>
        <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr className="border-b text-left"><th className="p-2">Materiale</th><th className="p-2 text-right">Per supporto</th><th className="p-2 text-right">Totale su {f(d.lunghezzaTratta, 0)} m</th></tr></thead><tbody>{distintaSistema(d).map((v) => <tr key={v.descrizione} className="border-b"><td className="p-2">{v.descrizione}</td><td className="p-2 text-right">{v.perSupporto ? `${v.perSupporto} ${v.unita}` : "—"}</td><td className="p-2 text-right">{f(v.totale, 0)} {v.unita}</td></tr>)}</tbody></table></div>
        <div className="mt-4 flex flex-wrap gap-3">{d.tipo !== "barra" && <Button variant="outline" onClick={versoAncoraggio}>Verifica l'ancoraggio</Button>}<Button onClick={() => void relazione()}><FileText />Relazione tecnica (Word)</Button></div>
      </section></>}
    <p className="mt-4 text-xs text-muted-foreground">Metodo e resistenze dei calcoli statici OBO. Calcolo di supporto da validare da tecnico abilitato: ancoranti, piastre di testa e viteria si verificano a parte.</p>
  </main>;
}
