/**
 * App Antisismico di OBO Hub (Marco 21/12/2026): azione sismica sugli impianti sospesi (tubazioni, canali, passerelle)
 * secondo NTC 2018 §7.2.3, forze nei controventi, disposizione lungo il tratto, carichi sugli ancoranti e relazione Word.
 * Si salva nel progetto (stesso numero CRM delle altre app), in `esteso.antisismico`.
 */
import { useState } from "react";
import { FileText } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { controventoVersoAncoraggio } from "@/calcoli/staffaggi/collegamenti";
import { DATI_PIASTRA } from "@/calcoli/antisismico/piastra";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { PageTitle } from "@/components/PageTitle";
import { aggiornaEsteso, useEsteso } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { ASTE, DATI_ELEMENTO, DATI_SISMICI, NOMI_ELEMENTO, NOMI_SUOLO, NOMI_TOPOGRAFIA, calcolaAntisismico, type DatiElemento, type DatiSismici, type Suolo, type TipoElemento, type Topografia } from "@/calcoli/antisismico/calcolo";
import { DATI_ANCORAGGIO, verificaAncoraggio, type DatiAncoraggio } from "@/calcoli/antisismico/ancorante";
import { relazioneAntisismico } from "@/calcoli/antisismico/relazione";
import { creaDocx } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo } from "@/components/progetto/RelazioneTecnica";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");
const blocco = "mt-5 rounded-[4px] bg-card p-4 shadow-sm";
const titolo = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";

export function AntisismicoPage() {
  const vai = useNavigate(), st = useEsteso(), de = useDatiEdificio();
  const s: DatiSismici = { ...DATI_SISMICI, ...(st.antisismico?.sismici ?? {}) };
  const e: DatiElemento = { ...DATI_ELEMENTO, ...(st.antisismico?.elemento ?? {}) };
  const a: DatiAncoraggio = { ...DATI_ANCORAGGIO, ...(st.antisismico?.ancoraggio ?? {}) };
  const salva = (ps: Partial<DatiSismici>, pe: Partial<DatiElemento>, pa: Partial<DatiAncoraggio> = {}) => { try { aggiornaEsteso({ antisismico: { sismici: { ...s, ...ps }, elemento: { ...e, ...pe }, ancoraggio: { ...a, ...pa } } }); } catch { /* valore fuori campo: si tiene il precedente */ } };
  const na = (k: keyof DatiAncoraggio, etichetta: string) => <Campo etichetta={etichetta}><CampoNumero className={inputCls} min={0} valore={a[k] as number} onValore={(v) => { if (v != null) salva({}, {}, { [k]: v }); }} /></Campo>;
  const sn = (k: "fessurato" | "sismica" | "giocoRiempito", etichetta: string) => <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a[k]} onChange={(ev) => salva({}, {}, { [k]: ev.target.checked })} />{etichetta}</label>;
  const ns = (k: keyof DatiSismici, etichetta: string) => <Campo etichetta={etichetta}><CampoNumero className={inputCls} min={0} valore={s[k] as number} onValore={(v) => { if (v != null) salva({ [k]: v }, {}); }} /></Campo>;
  const ne = (k: keyof DatiElemento, etichetta: string) => <Campo etichetta={etichetta}><CampoNumero className={inputCls} min={0} valore={e[k] as number} onValore={(v) => { if (v != null) salva({}, { [k]: v }); }} /></Campo>;
  const r = calcolaAntisismico(s, e);
  const va = verificaAncoraggio(a, r.anc.trazione, r.anc.taglio);
  const [msg, setMsg] = useState("");
  function versoAncoraggio() {
    if (st.ancoraggioPiastra && !window.confirm("Nell'ancoraggio ci sono già dei dati: sostituire le azioni con quelle di questo controvento? Piastra e ancorante restano.")) return;
    try { aggiornaEsteso({ ancoraggioPiastra: { prodotto: st.ancoraggioPiastra?.prodotto ?? "", dati: { ...DATI_PIASTRA, ...st.ancoraggioPiastra?.dati, ...controventoVersoAncoraggio(r) } } }); void vai({ to: "/ancoraggio" }); } catch { setMsg("Valori fuori dal campo del calcolo dell'ancoraggio."); }
  }
  async function relazioneWord() {
    setMsg("Preparo la relazione…");
    try {
      const rel = st.relazione, logo = await logoObo();
      const doc = relazioneAntisismico({ sismici: s, elemento: e, ancoraggio: a, committente: rel?.committente, opera: rel?.titoloOpera || de.nomeProgetto || undefined, comune: de.comune || undefined, codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined, data: new Date() });
      scarica(new Blob([creaDocx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `Relazione-antisismica-${(de.nomeProgetto || de.comune || "progetto").replace(/[^\w.-]+/g, "_")}.docx`);
      setMsg("Relazione scaricata.");
    } catch (er) { setMsg(er instanceof Error ? er.message : "Relazione non creata."); }
  }
  const riga = (n: string, a: string, b: string) => <tr key={n} className="border-b"><td className="p-2">{n}</td><td className="p-2 text-right">{a}</td><td className="p-2 text-right">{b}</td></tr>;

  return <main className="mx-auto max-w-5xl px-4 py-6">
    <PageTitle titolo="Controventi antisismici degli impianti" indietro={false} />
    <p className="mt-1 text-sm text-muted-foreground">Azione sismica sugli impianti sospesi con il metodo statico equivalente (NTC 2018 §7.2.3): forza sismica, controventi, disposizione e carichi sugli ancoranti.</p>

    <section className={blocco} aria-label="Dati sismici">
      <h2 className={titolo}>1 · Sito ed edificio</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        {ns("agSuG", "ag/g (suolo A, SLV)")}
        {ns("F0", "Fattore F0")}
        <Campo etichetta="Categoria di sottosuolo"><select className={inputCls} value={s.suolo} onChange={(ev) => salva({ suolo: ev.target.value as Suolo }, {})}>{(Object.keys(NOMI_SUOLO) as Suolo[]).map((k) => <option key={k} value={k}>{NOMI_SUOLO[k]}</option>)}</select></Campo>
        <Campo etichetta="Categoria topografica"><select className={inputCls} value={s.topografia} onChange={(ev) => salva({ topografia: ev.target.value as Topografia }, {})}>{(Object.keys(NOMI_TOPOGRAFIA) as Topografia[]).map((k) => <option key={k} value={k}>{NOMI_TOPOGRAFIA[k]}</option>)}</select></Campo>
        {ns("quotaZ", "Quota di fissaggio Z (m)")}
        {ns("altezzaH", "Altezza dell'edificio H (m)")}
        {ns("TaSuT1", "Ta/T1 (1 = prudente)")}
      </div>
      <p className="mt-3 text-sm">S = {f(r.sa.Ss, 3)} × {f(r.sa.St, 2)} = <strong>{f(r.sa.S, 3)}</strong> · amplificazione {f(r.sa.fattoreAmplificazione, 2)} · <strong>Sa = {f(r.sa.SaSuG, 3)} g</strong></p>
      <p className="mt-1 text-xs text-muted-foreground">ag e F0 si leggono dai parametri sismici del sito (reticolo NTC 2018) per lo stato limite di salvaguardia della vita.</p>
    </section>

    <section className={blocco} aria-label="Impianto">
      <h2 className={titolo}>2 · Impianto e controventi</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        <Campo etichetta="Tipo di impianto"><select className={inputCls} value={e.tipo} onChange={(ev) => salva({}, { tipo: ev.target.value as TipoElemento })}>{(Object.keys(NOMI_ELEMENTO) as TipoElemento[]).map((k) => <option key={k} value={k}>{NOMI_ELEMENTO[k]}</option>)}</select></Campo>
        {ne("pesoMetro", "Peso in esercizio (kg/m)")}
        {ne("lunghezza", "Lunghezza del tratto (m)")}
        {ne("passoSostegni", "Interasse dei sostegni (m)")}
        {ne("passoTrasv", "Passo controventi trasversali (m)")}
        {ne("passoLong", "Passo controventi longitudinali (m)")}
        {ne("quotaBaricentro", "Baricentro sotto il soffitto (m)")}
        {ne("altezzaAttacco", "Altezza di attacco del controvento (m)")}
        {ne("angolo", "Inclinazione del controvento (°)")}
        {ne("gammaA", "Importanza γa")}
        {ne("qa", "Fattore qa")}
        <Campo etichetta="Asta del controvento"><select className={inputCls} value={`${e.asta}|${e.classe}`} onChange={(ev) => { const [a, c] = ev.target.value.split("|"); salva({}, { asta: Number(a), classe: c as DatiElemento["classe"] }); }}>{Object.keys(ASTE).flatMap((a) => (["5.8", "8.8"] as const).map((c) => <option key={`${a}|${c}`} value={`${a}|${c}`}>M{a} classe {c}</option>))}</select></Campo>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">γa = 1 secondo NTC 2018, dove l'importanza entra già in ag con la classe d'uso; EN 1998-1 chiede almeno 1,5 per impianti di sicurezza e sostanze pericolose. qa = 2 per supporti e tubazioni comuni; 1 per fluidi pericolosi.</p>
    </section>

    <section className={blocco} aria-label="Risultati">
      <h2 className={titolo}>3 · Forze e controventi</h2>
      <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-sm">
        <thead><tr className="border-b text-left"><th className="p-2">Grandezza</th><th className="p-2 text-right">Trasversale</th><th className="p-2 text-right">Longitudinale</th></tr></thead>
        <tbody>
          {riga("Lunghezza portata da un controvento (m)", f(r.trasv.tributaria, 1), f(r.long.tributaria, 1))}
          {riga("Forza sismica Fa (kN)", f(r.trasv.Fa, 3), f(r.long.Fa, 3))}
          {riga("Sforzo nel controvento (kN)", f(r.trasv.N, 3), f(r.long.N, 3))}
          {riga("Utilizzo dell'asta a trazione", f(r.trasv.usoTrazione, 2), f(r.long.usoTrazione, 2))}
          {riga("Snellezza λ dell'asta", f(r.trasv.lambda, 0), f(r.long.lambda, 0))}
          {riga("N / Ncr in compressione", f(r.trasv.usoCompressione, 2), f(r.long.usoCompressione, 2))}
        </tbody></table></div>
      <p className="mt-3 text-sm">Su {f(e.lunghezza, 1)} m: <strong>{r.disp.nTrasv} controventi trasversali</strong> (a {r.disp.posizioniTrasv.map((v) => f(v, 1)).join(" · ")} m) e <strong>{r.disp.nLong} longitudinali</strong> (a {r.disp.posizioniLong.map((v) => f(v, 1)).join(" · ")} m). Ogni controvento va previsto nei due versi.</p>
      <p className="mt-2 text-sm">Ancorante del controvento: trazione <strong>{f(r.anc.trazione, 3)} kN</strong>, taglio <strong>{f(r.anc.taglio, 3)} kN</strong> · sostegno verticale: {f(r.anc.pesoPendino, 3)} kN per pendino. Da confrontare con la resistenza sismica dell'ancorante scelto.</p>
      {r.avvisi.length > 0 && <ul className="mt-3 list-disc space-y-1 rounded-[4px] border-l-4 border-[#b3261e] bg-[#fdecea] p-3 pl-8 text-sm text-[#7a1f16]" role="status">{r.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
    </section>

    <section className={blocco} aria-label="Ancoraggio">
      <h2 className={titolo}>4 · Ancoraggio al calcestruzzo (EN 1992-4)</h2>
      <p className="mt-2 text-sm text-muted-foreground">Azioni dal punto 3: trazione {f(r.anc.trazione, 3)} kN, taglio {f(r.anc.taglio, 3)} kN. Le resistenze dell'ancorante si leggono nella sua ETA (in zona sismica i valori C2, NTC 2018 §11.4.1); per piastre con momenti usare la pagina «Ancoraggio con piastra».</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        {na("nx", "Ancoranti in direzione x")}
        {na("ny", "Ancoranti in direzione y")}
        {na("sx", "Interasse x (mm)")}
        {na("sy", "Interasse y (mm)")}
        {na("hef", "Profondità efficace hef (mm)")}
        {na("dnom", "Diametro nominale (mm)")}
        {na("fck", "Calcestruzzo fck (N/mm²)")}
        {na("h", "Spessore dell'elemento (mm)")}
        {na("c1", "Bordo nella direzione del taglio c1 (mm, 0 = lontano)")}
        {na("c2", "Bordo laterale c2 (mm, 0 = lontano)")}
        {na("NRks", "ETA: NRk,s acciaio (kN)")}
        {na("NRkp", "ETA: NRk,p sfilamento (kN)")}
        {na("VRks", "ETA: VRk,s acciaio (kN)")}
        {na("gammaMsN", "ETA: γMs trazione")}
        {na("gammaMsV", "ETA: γMs taglio")}
        {na("gammaInst", "ETA: γinst")}
        {na("k8", "ETA: k8 (pry-out)")}
      </div>
      <div className="mt-3 flex flex-wrap gap-5">{sn("sismica", "Verifica sismica (Allegato C)")}{sn("fessurato", "Calcestruzzo fessurato")}{sn("giocoRiempito", "Gioco tra ancorante e piastra riempito")}</div>
      <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-sm">
        <thead><tr className="border-b text-left"><th className="p-2">Verifica</th><th className="p-2 text-right">Azione (kN)</th><th className="p-2 text-right">Resistenza (kN)</th><th className="p-2 text-right">Utilizzo</th></tr></thead>
        <tbody>
          {[...va.trazione.map((v) => ({ ...v, g: "Trazione" })), ...va.taglio.map((v) => ({ ...v, g: "Taglio" }))].map((v) => <tr key={v.g + v.nome} className="border-b"><td className="p-2">{v.g} · {v.nome}</td><td className="p-2 text-right">{f(v.Ed, 3)}</td><td className="p-2 text-right">{f(v.Rd, 3)}</td><td className={"p-2 text-right font-semibold " + (v.uso > 1 ? "text-[#b3261e]" : "")}>{f(v.uso * 100, 0)} %</td></tr>)}
          <tr className="border-b"><td className="p-2" colSpan={3}>Interazione trazione-taglio ({va.formulaInterazione})</td><td className={"p-2 text-right font-semibold " + (va.interazione > 1 ? "text-[#b3261e]" : "")}>{f(va.interazione, 2)}</td></tr>
        </tbody></table></div>
      <p className="mt-3 text-sm">Esito: <strong className={va.esito === "non verificato" ? "text-[#b3261e]" : ""}>{va.esito === "dati mancanti" ? "calcestruzzo verificato, mancano i dati dell'ETA" : va.esito}</strong></p>
      <ul className="mt-2 list-disc space-y-1 pl-6 text-xs text-muted-foreground">{va.avvisi.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>

    <div className="mt-5 flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={versoAncoraggio}>Verifica l'ancoraggio con piastra</Button>
      <Button onClick={relazioneWord}><FileText />Relazione tecnica (Word)</Button>
      <span className="text-sm text-muted-foreground" role="status">{msg}</span>
    </div>
    <p className="mt-4 text-xs text-muted-foreground">Calcolo di supporto da validare da tecnico abilitato: non comprende la verifica dei prodotti, degli ancoranti né dell'azione verticale.</p>
  </main>;
}
