/**
 * Progetto per antenne radiomobili (5G, stazioni radio base): asta di captazione sopra le antenne, distanza di
 * separazione, calata isolata isCon, misure su schermi dei cavi, SPD e terra. Prima versione, da completare con
 * i documenti tecnici in arrivo.
 */
import { Link } from "@tanstack/react-router";
import { FileText, RadioTower } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { aggiornaEsteso, useEsteso } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { DATI_INIZIALI, NOMI_SITO, type DatiAntenne, type TipoSito } from "@/calcoli/antenne/antenne";
import { calcolaProgettoAntenne } from "@/calcoli/antenne/progettoAntenne";
import { relazioneAntenne } from "@/calcoli/antenne/relazioneAntenne";
import { creaDocx, rasterizza } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo, svgPng } from "@/components/progetto/RelazioneTecnica";
import { useState } from "react";
import { ACCESSORI_ISCON, ISCON, VERSIONI_PROPOSTE, lunghezzaMassima, verificaIscon, versioniScelta, type VersioneIscon } from "@/calcoli/calate/iscon";
import type { Livello } from "@/calcoli/calate/separazione";
import { NOMI_STRUTTURA, confrontoCalate, cosaMigliora, scendiConPiuCavi, type StrutturaSostegno } from "@/calcoli/calate/isconAltezza";
import { NastroSchede } from "@/components/NastroSchede";
import { Numero } from "@/components/Numero";
import { useElencoAnimato } from "@/lib/animazioni";
import { SchemaCalateAltezza } from "@/components/antenne/SchemaCalateAltezza";
import { svgParticolareAsta } from "@/calcoli/antenne/astaIscon";
import { CodiceObo, TestoCodici } from "@/components/prodotti/CodiceObo";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");

const nuovoId = () => { try { return crypto.randomUUID(); } catch { return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; } };

export function AntennePage() {
  const s = useEsteso(), de = useDatiEdificio();
  const d: DatiAntenne = { ...DATI_INIZIALI, lpl: ((de.lplProgetto ?? s.lpl) as Livello) || "III", ...(s.antenne ?? {}) };
  const set = (p: Partial<DatiAntenne>) => aggiornaEsteso({ antenne: { ...d, ...p }, tipologia: "antenne" });
  // campi numerici con la virgola: se il campo resta vuoto si tiene l'ultimo valore valido (niente zero improvviso)
  const num = (k: keyof DatiAntenne, etichetta: string, min = 0) =>
    <Campo etichetta={etichetta}><CampoNumero className={inputCls} valore={d[k] as number} min={min} onValore={(v) => { if (v != null) set({ [k]: v } as Partial<DatiAntenne>); }} /></Campo>;
  const auto = d.calateAuto !== false;
  const apparecchi = d.apparecchi ?? [];
  const elencoApparecchi = useElencoAnimato<HTMLDivElement>();
  const cambiaApp = (id: string, q: Partial<(typeof apparecchi)[number]>) => set({ apparecchi: apparecchi.map((a) => (a.id === id ? { ...a, ...q } : a)) });
  const P = calcolaProgettoAntenne(d), { r, ca, apparatoBasso, lAuto, lUsata } = P;
  const confronto = confrontoCalate(P.datiCalate);
  const vCavi: VersioneIscon = ca.versione ?? d.versione ?? "proplus", piuCavi = scendiConPiuCavi(P.datiCalate, vCavi), basso = d.obiettivo !== "antenne";
  const sol = r.soluzione.scelta;
  const [msgRel, setMsgRel] = useState("");
  async function relazioneWord() {
    setMsgRel("Preparo la relazione…");
    try {
      const rel = s.relazione, logo = await logoObo();
      const doc = await rasterizza(relazioneAntenne({ dati: d, committente: rel?.committente, opera: rel?.titoloOpera || de.nomeProgetto || undefined, comune: de.comune || undefined, codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined, data: new Date() }), svgPng);
      const nome = `Relazione-antenne-${(de.nomeProgetto || de.comune || "progetto").replace(/[^\w.-]+/g, "_")}.docx`;
      scarica(new Blob([creaDocx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), nome);
      setMsgRel("Relazione scaricata.");
    } catch (e) { setMsgRel(e instanceof Error ? e.message : "Relazione non creata."); }
  }
  // in basso, sempre visibile: la soluzione delle calate
  const esito = ca.fattibile && ca.versione
    ? <><b><Numero valore={ca.n} /> {ca.n === 1 ? "calata" : "calate"} {ISCON[ca.versione].nome.replace("isCon ", "")}</b> · cavo <Numero valore={ca.l + 0.5} decimali={1} /> m{r.protette ? "" : " · antenne esposte"}</>
    : <><b className="text-[#b3261e]">Non isolabile</b> · servono <Numero valore={ca.l} decimali={1} /> m, massimo <Numero valore={ca.lMassimaPossibile} decimali={1} /> m</>;
  const ok = (b: boolean) => (b ? "border-[#1d7a45] bg-[#e3f4ea] text-[#14532d] dark:bg-[#15291d] dark:text-[#a7e3bd]" : "border-[#b3261e] bg-[#fdecea] text-[#7a1f16] dark:bg-[#3a1715] dark:text-[#f5b4ad]");

  return <>
    <section className="bg-ardesia text-white"><div className="mx-auto max-w-5xl px-4 py-10">
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-primary"><RadioTower className="size-5" />Antenne radiomobili · 5G · stazioni radio base</p>
      <h1 className="mt-2 text-3xl font-bold">Protezione contro i fulmini delle antenne</h1>
      <p className="mt-2 max-w-3xl text-white/90">Asta di captazione sopra le antenne con la sfera rotolante, distanza di separazione, calata isolata isCon, schermi dei cavi, SPD e terra (CEI EN IEC 62305-3 e 62305-4).</p>
    </div></section>
    <main className="mx-auto max-w-5xl px-4 py-6">
      <NastroSchede esito={esito} schede={[
        { id: "sito", nome: "Antenne", titolo: "Sito, antenne e asta di captazione", aiuto: "Dove sono le antenne e che cosa c'è sul palo: l'app calcola la punta dell'asta con la sfera rotolante.", contenuto: <>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Campo etichetta="Tipo di installazione"><select className={inputCls} value={d.tipo} onChange={(e) => set({ tipo: e.target.value as TipoSito })}>{(Object.keys(NOMI_SITO) as TipoSito[]).map((t) => <option key={t} value={t}>{NOMI_SITO[t]}</option>)}</select></Campo>
          <Campo etichetta="Livello di protezione (LPL)"><select className={inputCls} value={d.lpl} onChange={(e) => set({ lpl: e.target.value as Livello })}>{(["I", "II", "III", "IV"] as Livello[]).map((l) => <option key={l}>{l}</option>)}</select></Campo>
          {num("sommita", d.tipo === "tetto" ? "Sommità delle antenne sul tetto (m)" : "Sommità delle antenne da terra (m)")}
          {num("sbraccio", "Bordo esterno delle antenne dall'asse dell'asta (m)")}
          <Campo etichetta="Punta dell'asta sul piano (m, vuoto = calcolata)"><CampoNumero className={inputCls} valore={d.astaPunta} placeholder={f(r.astaMinima, 1)} onValore={(v) => set({ astaPunta: v })} /></Campo>
          {d.tipo === "tetto" && <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={d.lpsEdificio} onChange={(e) => set({ lpsEdificio: e.target.checked })} />L'edificio ha già un LPS</label>}
        </div>
        <div className="mt-4 rounded-lg border bg-card p-3" aria-label="Apparecchiature da proteggere">
          <h3 className="font-semibold">Apparecchiature da proteggere sul palo</h3>
          <p className="mt-1 text-xs text-muted-foreground">Antenne, parabole, RRU, armadi, telecamere…: quota della base dal {d.tipo === "tetto" ? "piano del tetto" : "terreno"} e altezza che occupano. L'app le disegna nello schema del passo 2 e dice se restano isolate dalla corrente di fulmine. Se non indichi nulla vale «Antenna più bassa da isolare» del passo 2.</p>
          {apparecchi.length > 0 && <div className="mt-2 space-y-2" ref={elencoApparecchi}>{apparecchi.map((a, i) => <div key={a.id} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_8rem_8rem_auto]">
            <div className="col-span-2 sm:col-span-1"><Campo etichetta="Apparecchiatura"><input className={inputCls} maxLength={120} value={a.nome} placeholder={`apparecchio ${i + 1}`} onChange={(e) => cambiaApp(a.id, { nome: e.target.value })} /></Campo></div>
            <Campo etichetta="Quota base (m)"><CampoNumero className={inputCls} valore={a.quota} onValore={(v) => { if (v != null) cambiaApp(a.id, { quota: v }); }} /></Campo>
            <Campo etichetta="Altezza (m)"><CampoNumero className={inputCls} valore={a.altezza} onValore={(v) => { if (v != null) cambiaApp(a.id, { altezza: v }); }} /></Campo>
            <Button size="sm" variant="outline" className="col-span-2 sm:col-span-1" onClick={() => set({ apparecchi: apparecchi.filter((x) => x.id !== a.id) })}>Togli</Button>
            {P.apparecchi[i] && <p className={`col-span-2 text-xs sm:col-span-4 ${P.apparecchi[i]!.isolato ? "text-[#1d7a45] dark:text-[#a7e3bd]" : "text-[#b3261e] dark:text-[#f5b4ad]"}`}>Da {f(a.quota, 2)} a {f(P.apparecchi[i]!.cima, 2)} m: {P.apparecchi[i]!.esito}</p>}
          </div>)}</div>}
          <Button size="sm" variant="outline" className="mt-3" onClick={() => set({ apparecchi: [...apparecchi, { id: nuovoId(), nome: apparecchi.length ? "" : "Antenne", quota: Math.max(0, (apparecchi.length ? Math.min(...apparecchi.map((x) => x.quota)) : d.sommita) - 3), altezza: apparecchi.length ? 1 : 3 }] })}>+ Aggiungi apparecchiatura</Button>
          {P.sommita > d.sommita && <p className="mt-2 text-xs">Un'apparecchiatura arriva a {f(P.sommita, 2)} m, sopra la sommità delle antenne: l'asta è calcolata su questa quota.</p>}
        </div>
        <div className={`mt-4 rounded-lg border-l-4 p-4 ${ok(r.protette)}`} role="status">
          <p className="text-lg">Sfera r = {r.r} m · punta minima <strong>{f(r.astaMinima)} m</strong> sul piano ({f(r.astaMinima - d.sommita)} m sopra le antenne)</p>
          <p className="mt-1 text-sm">Con la punta a {f(r.asta)} m le antenne sono {r.protette ? "protette dalla fulminazione diretta" : "ESPOSTE: alza l'asta o avvicinala alle antenne"}.</p>
          <p className="mt-1 text-xs opacity-80">Bordo delle antenne a {f(d.sbraccio)} m dall'asse. Oltre l'altezza della sfera la sfera può toccare il palo di lato: per strutture alte la punta deve stare più in alto.</p>
        </div>
        </> },
        { id: "calate", nome: "Calate isCon", titolo: "Calate isolate isCon e collegamenti al palo", aiuto: "Quante calate in parallelo, quale isCon e quanto cavo: lunghezza massima per ogni soluzione, schema quota per quota e materiali.", contenuto: <>
        <p className="mt-2 text-sm text-muted-foreground">L'isCon garantisce la distanza di separazione dalla punta fino al punto in cui il conduttore interno si collega al palo (fine del cavo: il cavo non si prolunga, istruzioni OBO). L'app sceglie il numero di calate e la versione che isolano le antenne, poi usa il cavo per tutta la lunghezza ammessa (fine del cavo il più in basso possibile) e dice cosa collegare a ogni quota fino a terra. Quote dal {d.tipo === "tetto" ? "piano del tetto" : "terreno"}.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          {apparecchi.length ? <Campo etichetta="Apparecchiatura più bassa da isolare (dal passo 1)"><input className={inputCls} readOnly value={`${f(apparatoBasso, 2)} m`} /></Campo>
            : <Campo etichetta={`Antenna più bassa da isolare (m; vuoto = ${f(Math.max(0, d.sommita - 3), 1)})`}><CampoNumero className={inputCls} valore={d.quotaApparatoBasso ?? null} placeholder={f(Math.max(0, d.sommita - 3), 1)} onValore={(v) => set({ quotaApparatoBasso: v })} /></Campo>}
          <Campo etichetta="Struttura di sostegno"><select className={inputCls} value={d.struttura ?? "metallica"} onChange={(e) => set({ struttura: e.target.value as StrutturaSostegno })}>{(Object.keys(NOMI_STRUTTURA) as StrutturaSostegno[]).map((k) => <option key={k} value={k}>{NOMI_STRUTTURA[k]}</option>)}</select></Campo>
          {(d.struttura ?? "metallica") === "isolante" && <>
            <Campo etichetta="Distanza disponibile calate–cavi/impianti (m)"><CampoNumero className={inputCls} valore={d.distanzaImpianti ?? 0.5} onValore={(v) => { if (v != null && v > 0) set({ distanzaImpianti: v }); }} /></Campo>
            </>}
          <label className="flex items-center gap-2 self-end pb-2 text-sm" title="Istruzioni OBO: calate ad almeno 20 cm, il più possibile distanti; se corrono affiancate il kc non si riduce"><input type="checkbox" checked={d.calateDistanziate !== false} onChange={(e) => set({ calateDistanziate: e.target.checked })} />Calate distanziate ≥ 20 cm su lati opposti del palo (kc ridotto)</label>
        </div>
        <div className="mt-4 rounded-lg border bg-card p-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Fin dove isolare">
            <span className="mr-1 text-sm font-semibold">Lunghezza del cavo:</span>
            <Button size="sm" variant={basso ? "default" : "outline"} aria-pressed={basso} onClick={() => set({ obiettivo: "basso" })}>Lunga quanto ammesso (consigliato)</Button>
            <Button size="sm" variant={!basso ? "default" : "outline"} aria-pressed={!basso} onClick={() => set({ obiettivo: "antenne" })}>Corta: finisce sotto l'antenna più bassa</Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Numero di calate">
            <span className="mr-1 text-sm font-semibold">Calate in parallelo:</span>
            {(["auto", 1, 2, 3, 4] as const).map((k) => { const on = k === "auto" ? auto : !auto && Math.min(4, d.numeroCalate) === k; return <Button key={k} size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => set(k === "auto" ? { calateAuto: true } : { calateAuto: false, numeroCalate: k })}>{k === "auto" ? "Automatico" : k}</Button>; })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Versione isCon">
            <span className="mr-1 text-sm font-semibold">Versione isCon:</span>
            {([null, ...VERSIONI_PROPOSTE] as (VersioneIscon | null)[]).map((v) => { const on = (d.versione ?? null) === v; return <Button key={v ?? "auto"} size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => set({ versione: v })}>{v ? ISCON[v].nome.replace("isCon ", "") : "La più semplice"}</Button>; })}
          </div>
          <div className="mt-3 overflow-x-auto" aria-label="Lunghezza massima del cavo isCon">
            <p className="text-sm font-semibold">Lunghezza massima del cavo isCon (LPL {d.lpl}, ki {f(ca.ki, 2)}, in aria{d.calateDistanziate === false ? ", calate affiancate: kc 1" : ""})</p>
            <table className="mt-1 w-full min-w-[520px] text-xs sm:text-sm">
              <thead><tr className="border-b text-left"><th className="p-2">Calate</th>{VERSIONI_PROPOSTE.map((v) => <th key={v} className="p-2 text-right">{ISCON[v].nome.replace("isCon ", "")}</th>)}</tr></thead>
              <tbody>{[1, 2, 3, 4].map((n) => { const kc = d.calateDistanziate === false ? 1 : n <= 1 ? 1 : n === 2 ? 0.66 : 0.44; return <tr key={n} className="border-b">
                <td className="p-2 font-semibold">{n === 1 ? "Singola" : `${n} in parallelo`}<span className="block text-[11px] font-normal text-muted-foreground">kc {f(kc, 2)}</span></td>
                {VERSIONI_PROPOSTE.map((v) => { const lm = lunghezzaMassima(v, ca.ki, kc, 1), noCorr = d.lpl === "I" && n === 1 && v !== "premium", sc = ca.fattibile && ca.n === n && ca.versione === v;
                  return <td key={v} className={`p-2 text-right font-mono ${sc ? "bg-primary/15 font-bold" : ""}`}>{noCorr ? <span className="text-muted-foreground">no (LPL I)</span> : <>{f(lm - 0.5, 1)} m<span className="block text-[11px] font-normal text-muted-foreground">max {f(lm, 2)} m</span></>}</td>; })}
              </tr>; })}</tbody>
            </table>
            <p className="mt-1 text-xs text-muted-foreground">Lunghezza utilizzabile = lunghezza ammessa se × km ÷ (ki × kc) meno 0,5 m per i collegamenti alle estremità. Dalla punta in giù, un pezzo unico per calata: il cavo non si giunta.</p>
          </div>
          {ca.fattibile && ca.versione && <p className="mt-2 text-sm"><strong>Cosa cambia:</strong> {cosaMigliora(ca.n, ca.versione, ca.ki, d.lpl)}</p>}
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[640px] text-xs sm:text-sm">
            <thead><tr className="border-b text-left"><th className="p-2">Calate</th>{VERSIONI_PROPOSTE.map((v) => <th key={v} className="p-2">{ISCON[v].nome.replace("isCon ", "")} (se {f(ISCON[v].sAria)} m)</th>)}</tr></thead>
            <tbody>{[1, 2, 3, 4].map((n) => <tr key={n} className="border-b align-top">
              <td className="p-2 font-semibold">{n}<span className="block text-[11px] font-normal text-muted-foreground">kc {f(n <= 1 ? 1 : n === 2 ? 0.66 : 0.44, 2)}</span></td>
              {VERSIONI_PROPOSTE.map((v) => { const c = confronto.find((x) => x.n === n && x.versione === v)!; const scelta = ca.fattibile && ca.n === n && ca.versione === v;
                return <td key={v} className="p-1"><button type="button" onClick={() => set({ calateAuto: false, numeroCalate: n, versione: v })} className={`w-full rounded-md border p-2 text-left ${scelta ? "border-primary bg-primary/10" : c.fattibile ? "hover:border-primary" : "opacity-70"}`}>
                  {c.fattibile ? <><span className="font-semibold text-[#1d7a45]">basta</span> · fine a {f(c.quotaPAE ?? NaN, 1)} m<br />l {f(c.l, 1)} / max {f(c.lMax, 1)} m · s {f(c.s, 3)} m<br />{c.metriIscon} m isCon · {c.collegamenti} {c.collegamenti === 1 ? "collegamento" : "collegamenti"} · {f(c.correntePerCalata, 0)} kA/calata</>
                    : <><span className="font-semibold text-[#b3261e]">non basta</span><br />l max {f(c.lMax, 1)} m</>}
                </button></td>; })}
            </tr>)}</tbody>
          </table></div>
          <p className="mt-1 text-xs text-muted-foreground">Tocca una casella per sceglierla. Con 3 o 4 calate il kc della norma è lo stesso (0,44): la 4ª calata non allunga la l massima.</p>
        </div>
        <section className="mt-4 rounded-lg border bg-card p-3" aria-label="Come migliora con più cavi">
          <h3 className="font-semibold">Come migliora con più cavi ({ISCON[vCavi].nome}, cavo lungo quanto ammesso)</h3>
          <p className="mt-1 text-sm">Con più cavi in parallelo la corrente di fulmine si divide: in ogni cavo passa meno corrente, la caduta di tensione lungo il cavo è più bassa e quindi, a parità di isolamento (se), il cavo può essere più lungo. Per la norma il coefficiente kc vale 1 con un cavo, 0,66 con due e 0,44 con tre o più; la lunghezza ammessa è se ÷ (ki × kc), quindi con due cavi si scende circa del 50 % in più e con tre più del doppio rispetto a uno. Dal quarto cavo il kc non scende più: serve solo per ridondanza. I cavi devono stare ad almeno 20 cm tra loro, il più possibile distanti (lati opposti del palo): se corrono affiancati il kc non si riduce.</p>
          <div className="mt-3 space-y-1.5">{piuCavi.map((c) => { const isolato = c.quotaFine != null ? r.asta - c.quotaFine : 0, perc = Math.max(2, Math.min(100, (isolato / Math.max(1, r.asta)) * 100));
            return <div key={c.n} className="grid grid-cols-[3.5rem_1fr] items-center gap-2 text-xs sm:grid-cols-[4.5rem_1fr_15rem] sm:text-sm">
              <span className="font-semibold">{c.n} {c.n === 1 ? "cavo" : "cavi"}</span>
              <div className="h-5 rounded bg-muted"><div className={`h-5 rounded ${c.fattibile ? "bg-primary" : "bg-[#b3261e]"}`} style={{ width: `${perc}%` }} title={`isolato per ${f(isolato, 1)} m`} /></div>
              <span className="col-span-2 sm:col-span-1">{c.fattibile && c.quotaFine != null ? <>fino a <strong>{f(c.quotaFine, 1)} m</strong> · isolati {f(isolato, 1)} m · kc {f(c.kc, 2)} · {f(c.corrente, 0)} kA/cavo · {c.metri} m di cavo</> : <>non basta per le antenne (l max {f(c.lMax, 1)} m)</>}</span>
            </div>; })}</div>
          <p className="mt-2 text-xs text-muted-foreground">La barra è la parte del palo isolata dalla punta ({f(r.asta, 1)} m) verso terra. Sotto la fine del cavo il palo porta la corrente di fulmine.</p>
        </section>
        <div className="mt-4 grid gap-4 md:grid-cols-[340px_1fr]">
          <SchemaCalateAltezza punta={r.asta} sommita={P.sommita} apparatoBasso={apparatoBasso} r={ca} piano={d.tipo === "tetto" ? "tetto" : "terreno"} finoATerra={false} apparecchi={P.apparecchi} />
          <div>
            <div className={`rounded-lg border-l-4 p-4 ${ok(ca.fattibile)}`} role="status">
              {ca.fattibile && ca.versione && ca.quotaPAE != null ? <>
                <p className="text-lg font-semibold">{ca.n} {ca.n === 1 ? "calata isolata" : "calate isolate"} {ISCON[ca.versione].nome} dalla punta ({f(r.asta, 1)} m) al collegamento sul palo a {f(ca.quotaPAE, 2)} m</p>
                <p className="mt-1 text-sm">l = {f(ca.l, 2)} m ≤ l massima {f(ca.lMax, 1)} m · s = {f(ca.ki, 2)} · {f(ca.kc, 2)} · {f(ca.l, 1)} = <strong>{f(ca.s, 3)} m</strong> ≤ {f(ISCON[ca.versione].sAria)} m · zona x {f(ca.zonaX)} m{ca.passoIntermedi ? ` · livelli intermedi ogni ${f(ca.passoIntermedi, 1)} m al massimo` : ""}</p>
                <p className="mt-1 text-sm"><strong>Collegamenti del conduttore al palo: {ca.collegamentiTotali}</strong> – {ca.collegamentiPAE} a {f(ca.quotaPAE, 2)} m (uno per calata, fine del cavo){ca.zonaX > 0 ? <>, ognuno con il terminale PAE <CodiceObo codice="5408036" piccolo /> sulla guaina {f(ca.zonaX, 2)} m più in alto</> : ""}{ca.livelliIntermedi ? ` + ${ca.livelliIntermedi} ${ca.livelliIntermedi === 1 ? "livello intermedio" : "livelli intermedi"} × ${ca.n}` : ""}, poi il collegamento a terra alla base.</p>
                {!lAuto && Math.abs(ca.l - d.lunghezzaCalata) > 0.05 && <Button size="sm" variant="outline" className="mt-2" onClick={() => set({ lAuto: true })}>Usa l = {f(ca.l, 2)} m nella verifica del passo 3</Button>}
              </> : <p className="text-lg font-semibold">Non si può isolare tutto con l'isCon</p>}
              {ca.avvisi.map((a, i) => <p key={i} className="mt-1 text-sm"><TestoCodici testo={a} /></p>)}
            </div>
            {ca.livelli.length > 0 && <ol className="mt-4 space-y-2">{ca.livelli.map((l, i) => <li key={i} className="rounded-md border p-3 text-sm">
              <p className="font-semibold"><span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{f(l.quota, 2)} m</span>{l.titolo}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{l.cosa.map((c, k) => <li key={k}><TestoCodici testo={c} /></li>)}</ul>
            </li>)}</ol>}
            {P.materiali.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><thead><tr className="border-b text-left"><th className="p-2">Codice</th><th className="p-2">Materiale</th><th className="p-2 text-right">Quantità</th></tr></thead>
              <tbody>{P.materiali.map((m, i) => <tr key={i} className="border-b"><td className="p-2"><CodiceObo codice={m.codice} vuoto="—" /></td><td className="p-2">{m.descrizione}</td><td className="p-2 text-right font-mono">{m.quantita} {m.unita}</td></tr>)}</tbody></table></div>}
          </div>
        </div>
        {P.asta && <section className="mt-4 rounded-lg border bg-card p-3" aria-label="Particolare dell'asta">
          <h3 className="font-semibold">Particolare dell'asta: calate isCon fissate con il set isCon HM</h3>
          <div className="mt-2 grid gap-4 md:grid-cols-[minmax(0,340px)_1fr]">
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgParticolareAsta(P.asta))}`} alt="Particolare dell'asta con piastra di contatto, supporti, fascetta e fascetta di terra" className="w-full max-w-[340px] rounded-md border bg-white" />
            <div className="text-sm">
              {P.asta.setApplicabile && <p className="font-semibold">Asta da {P.asta.lunghezza} m · set HM SET <CodiceObo codice="5408090" piccolo />{P.asta.estensioni ? <> + estensione HM ERW <CodiceObo codice="5408094" piccolo /></> : ""} · {P.asta.supporti} supporti · {P.asta.fascetteTerra} {P.asta.fascetteTerra === 1 ? "fascetta" : "fascette"} di terra 927 2 6-K</p>}
              <ul className="mt-1 list-disc space-y-1 pl-5">{P.asta.note.map((n, i) => <li key={i}><TestoCodici testo={n} /></li>)}</ul>
              <p className="mt-2 text-xs text-muted-foreground">Dalle istruzioni di montaggio OBO del set isCon HM SET <CodiceObo codice="5408090" piccolo /> e del set di estensione HM ERW <CodiceObo codice="5408094" piccolo />. I materiali sono già nella tabella sopra e nel computo.</p>
            </div>
          </div>
        </section>}
        </> },
        { id: "separazione", nome: "Separazione", titolo: "Distanza di separazione dell'asta", aiuto: "Verifica di s = ki · kc / km · l per la soluzione scelta e confronto tra le versioni isCon.", contenuto: <>
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          <Campo etichetta={`l: dalla punta alla fine del cavo sul palo (m; vuoto = ${lAuto ? "calcolata, " + f(lUsata, 2) : "dal calcolo del passo 2"})`}><CampoNumero className={inputCls} valore={d.lAuto !== false ? null : d.lunghezzaCalata} placeholder={f(lUsata, 2)} onValore={(v) => set(v == null ? { lAuto: true } : { lAuto: false, lunghezzaCalata: v })} /></Campo>
          <Campo etichetta="Calate isolate"><select className={inputCls} value={auto ? "auto" : String(Math.min(4, d.numeroCalate))} onChange={(e) => set(e.target.value === "auto" ? { calateAuto: true } : { calateAuto: false, numeroCalate: Number(e.target.value) })}><option value="auto">Automatico (fino a 4)</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></Campo>
          <Campo etichetta="Versione isCon"><select className={inputCls} value={d.versione ?? ""} onChange={(e) => set({ versione: (e.target.value || null) as VersioneIscon | null })}><option value="">La più semplice che basta</option>{versioniScelta(d.versione).map((v) => <option key={v} value={v}>{ISCON[v].nome}</option>)}</select></Campo>
          <Campo etichetta={`ki (LPL ${d.lpl}; vuoto = da norma)`}><CampoNumero className={inputCls} valore={d.ki} placeholder={f(r.ki, 2)} max={1} onValore={(v) => set({ ki: v && v > 0 ? v : null })} /></Campo>
          {num("distanzaReale", "Distanza reale asta nuda–antenne (m)")}
        </div>
        <div className={`mt-4 rounded-lg border-l-4 p-4 ${ok(!!sol?.versione)}`} role="status">
          {sol?.versione ? <>
            <p className="text-lg font-semibold">Soluzione: {sol.n} {sol.n === 1 ? "calata isolata" : "calate isolate"} {ISCON[sol.versione].nome}</p>
            <p className="mt-1 text-sm">s = {f(r.ki, 2)} · {f(sol.kc, 2)} · {f(lUsata, 1)} = <strong>{f(sol.s, 3)} m</strong> in aria ≤ {f(ISCON[sol.versione].sAria)} m (distanza equivalente) · l massima con questa scelta {f(sol.lMax ?? NaN, 1)} m · <TestoCodici testo={ISCON[sol.versione].codici.map((c) => c.codice).join(" / ")} /></p>
          </> : <>
            <p className="text-lg font-semibold">Con l = {f(lUsata, 1)} m nessun isCon basta{auto ? " neanche con 4 calate" : ` con ${r.nCalate} calate`}</p>
            <p className="mt-1 text-sm">La l massima è <strong>{f(r.soluzione.lMassima, 1)} m</strong> ({ISCON[r.soluzione.versioneLMassima].nome}{auto ? ", 4 calate" : ""}). Porta il collegamento equipotenziale più in alto{r.soluzione.quotaCollegamentoMinima != null ? <> (almeno a <strong>{f(r.soluzione.quotaCollegamentoMinima, 1)} m</strong> da {d.tipo === "tetto" ? "tetto" : "terra"}, sul palo metallico collegato a terra, sotto l'antenna più bassa)</> : null}: così l si accorcia e basta un isCon.</p>
          </>}
          <p className="mt-2 text-xs opacity-90">Parte nuda dell'asta: distanza reale {f(d.distanzaReale)} m {r.separazioneOk ? "≥" : "<"} s = {f(r.s, 3)} m {r.separazioneOk ? "(verificata)" : "(non verificata: supporto isolante più lungo o collegamento più in alto)"}.</p>
        </div>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-sm">
          <thead><tr className="border-b text-left"><th className="p-2">Calate</th><th className="p-2 text-right">kc</th><th className="p-2 text-right">s richiesta</th><th className="p-2">isCon che basta</th><th className="p-2 text-right">l massima</th></tr></thead>
          <tbody>{r.soluzione.opzioni.map((o) => <tr key={o.n} className={`border-b ${sol?.n === o.n ? "bg-primary/10 font-medium" : ""}`}>
            <td className="p-2">{o.n}{sol?.n === o.n ? " · scelta" : ""}</td><td className="p-2 text-right font-mono">{f(o.kc, 2)}</td><td className="p-2 text-right font-mono">{f(o.s, 3)} m</td>
            <td className="p-2">{o.versione ? ISCON[o.versione].nome : <span className="text-[#b3261e] dark:text-[#f5b4ad]">nessuno</span>}</td><td className="p-2 text-right font-mono">{o.lMax ? `${f(o.lMax, 1)} m` : "—"}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b text-left"><th className="p-2">Conduttore isolato</th><th className="p-2">Codici</th><th className="p-2 text-right">s equivalente in aria</th><th className="p-2">Esito con s = {f(r.s, 3)} m</th></tr></thead>
          <tbody>{VERSIONI_PROPOSTE.map((v) => { const e = verificaIscon(v, r.s); return <tr key={v} className={`border-b ${r.isconConsigliato === v ? "bg-primary/10 font-medium" : ""}`}>
            <td className="p-2">{ISCON[v].nome} ({ISCON[v].sigla}){r.isconConsigliato === v ? " · consigliato" : ""}</td>
            <td className="p-2 text-xs"><span className="flex flex-wrap items-center gap-x-3 gap-y-1">{ISCON[v].codici.map((c) => <span key={c.codice} className="inline-flex items-center gap-1"><CodiceObo codice={c.codice} piccolo />{c.colore}</span>)}</span></td>
            <td className="p-2 text-right font-mono">{f(e.sEq)} m</td>
            <td className="p-2"><span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${e.conforme ? "bg-[#e3f4ea] text-[#1d7a45] dark:bg-[#15291d] dark:text-[#a7e3bd]" : "bg-[#fdecea] text-[#b3261e] dark:bg-[#3a1715] dark:text-[#f5b4ad]"}`}>{e.conforme ? "sufficiente" : "non sufficiente"}</span></td>
          </tr>; })}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-muted-foreground">Distanze equivalenti dai dati OBO isCon; con LPL I e una sola calata serve Premium (classe H2). Accessori: {ACCESSORI_ISCON.map((a, i) => <span key={a.codice}>{i ? " · " : ""}{a.descrizione} <CodiceObo codice={a.codice} piccolo /></span>)}.</p>
        </> },
        { id: "cavi", nome: "Cavi e SPD", titolo: "Cavi, SPD e terra", aiuto: "Le misure da prevedere sui cavi che scendono dalle antenne.", contenuto: <>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          {([["coassiali", "Cavi coassiali verso le antenne"], ["fibraDielettrica", "Fibra ottica dielettrica"], ["fibraMetallica", "Fibra con parti metalliche"], ["alimentazione", "Linea di alimentazione degli apparati"]] as const).map(([k, t]) =>
            <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={d.cavi[k]} onChange={(e) => set({ cavi: { ...d.cavi, [k]: e.target.checked } })} />{t}</label>)}
        </div>
        <ol className="mt-4 space-y-2">{r.misure.map((m, i) => <li key={i} className="flex gap-3 rounded-md border p-3 text-sm">
          <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${m.obbligatoria ? "bg-primary text-white" : "bg-muted"}`}>{m.obbligatoria ? "da fare" : "consiglio"}</span>
          <div><p><TestoCodici testo={m.testo} /></p><p className="mt-0.5 text-xs text-muted-foreground">CEI EN IEC {m.rif}</p></div></li>)}</ol>
        <Campo etichetta="Note del progetto"><textarea className={`${inputCls} min-h-24`} maxLength={5000} value={d.note ?? ""} onChange={(e) => set({ note: e.target.value })} /></Campo>
        </> },
        { id: "relazione", nome: "Relazione", titolo: "Relazione tecnica e distinta", contenuto: <>
        <p className="mt-1 text-sm text-muted-foreground">La relazione contiene tutto: sito, captazione, distanza di separazione, numero di calate in parallelo e versione isCon, collegamento al palo (PAE) e collegamenti equipotenziali quota per quota con lo schema, cavi, SPD e terra, posa e materiali. I materiali entrano da soli nel Computo materiali.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3"><Button onClick={() => void relazioneWord()}><FileText strokeWidth={1.5} />Relazione tecnica (Word)</Button><Button asChild variant="outline"><Link to="/computo-materiali">Computo materiali</Link></Button><span role="status" className="text-sm">{msgRel}</span></div>
          <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="outline"><Link to="/rischio">Valutazione del rischio</Link></Button>
        <Button asChild variant="outline"><Link to="/spd">Scelta SPD</Link></Button>
        <Button asChild variant="outline"><Link to="/resistenza-terra">Impianto di terra</Link></Button>
          </div>
        </> },
      ]} />
    </main>
  </>;
}
