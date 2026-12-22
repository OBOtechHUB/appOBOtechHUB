/**
 * App Antisismico di OBO Hub (Marco 21/12/2026): azione sismica sugli impianti sospesi (tubazioni, canali, passerelle)
 * secondo NTC 2018 §7.2.3, forze nei controventi, disposizione lungo il tratto, carichi sugli ancoranti e relazione Word.
 * Si salva nel progetto (stesso numero CRM delle altre app), in `esteso.antisismico`.
 */
import { useSitoSismico } from "@/lib/sitoSismico";
import { useState } from "react";
import { FileText } from "lucide-react";
import { Fissaggio } from "@/components/staffaggi/Fissaggio";
import { TASSELLO_VUOTO, azioniControvento } from "@/calcoli/staffaggi/tassello";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { aggiornaEsteso, useEsteso } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { ASTE, DATI_ELEMENTO, NOMI_ELEMENTO, calcolaAntisismico, type DatiElemento, type TipoElemento } from "@/calcoli/antisismico/calcolo";
import { relazioneAntisismico } from "@/calcoli/antisismico/relazione";
import { creaDocx } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo } from "@/components/progetto/RelazioneTecnica";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");
const blocco = "mt-5 rounded-[4px] bg-card p-4 shadow-sm";
const titolo = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";

export function ParteControventi() {
  const st = useEsteso(), de = useDatiEdificio();
  const c = useSitoSismico(), s = c.sismici, ahNota = c.daSito ? undefined : c.ah;
  const mio: DatiElemento = { ...DATI_ELEMENTO, ...(st.antisismico?.elemento ?? {}) }, e: DatiElemento = { ...mio, gammaA: c.gamma, qa: c.qa };
  // la verifica dell'ancorante si fa nella linguetta Ancoraggio; i dati salvati in passato restano nel progetto
  const salva = (pe: Partial<DatiElemento>) => { try { aggiornaEsteso({ sistemiObo: c.pr, antisismico: { ...st.antisismico, sismici: s, elemento: { ...mio, ...pe } } }); } catch { /* valore fuori campo: si tiene il precedente */ } };
  const ne = (k: keyof DatiElemento, etichetta: string) => <Campo etichetta={etichetta}><CampoNumero className={inputCls} min={0} valore={e[k] as number} onValore={(v) => { if (v != null) salva({ [k]: v }); }} /></Campo>;
  const r = calcolaAntisismico(s, e, ahNota);
  const [msg, setMsg] = useState("");
  async function relazioneWord() {
    setMsg("Preparo la relazione…");
    try {
      const rel = st.relazione, logo = await logoObo();
      const doc = relazioneAntisismico({ sismici: s, elemento: e, ahNota, tassello: { ...TASSELLO_VUOTO, ...c.pr.tassello }, committente: c.q.committente || rel?.committente, opera: rel?.titoloOpera || de.nomeProgetto || undefined, comune: c.q.luogo || de.comune || undefined, codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined, data: new Date() });
      scarica(new Blob([creaDocx(doc)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `Relazione-antisismica-${(de.nomeProgetto || de.comune || "progetto").replace(/[^\w.-]+/g, "_")}.docx`);
      setMsg("Relazione scaricata.");
    } catch (er) { setMsg(er instanceof Error ? er.message : "Relazione non creata."); }
  }
  const riga = (n: string, a: string, b: string) => <tr key={n} className="border-b"><td className="p-2">{n}</td><td className="p-2 text-right">{a}</td><td className="p-2 text-right">{b}</td></tr>;

  return <div>
    <p className="mt-1 text-sm text-muted-foreground">Azione sismica sugli impianti sospesi con il metodo statico equivalente (NTC 2018 §7.2.3): forza sismica, controventi, disposizione e carichi sugli ancoranti.</p>

    <section className={blocco} aria-label="Impianto">
      <h2 className={titolo}>2 · Impianto e controventi</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-4">
        <Campo etichetta="Tipo di impianto"><select className={inputCls} value={e.tipo} onChange={(ev) => salva({ tipo: ev.target.value as TipoElemento })}>{(Object.keys(NOMI_ELEMENTO) as TipoElemento[]).map((k) => <option key={k} value={k}>{NOMI_ELEMENTO[k]}</option>)}</select></Campo>
        {ne("pesoMetro", "Peso in esercizio (kg/m)")}
        {ne("lunghezza", "Lunghezza del tratto (m)")}
        {ne("passoSostegni", "Interasse dei sostegni (m)")}
        {ne("passoTrasv", "Passo controventi trasversali (m)")}
        {ne("passoLong", "Passo controventi longitudinali (m)")}
        {ne("quotaBaricentro", "Baricentro sotto il soffitto (m)")}
        {ne("altezzaAttacco", "Altezza di attacco del controvento (m)")}
        {ne("angolo", "Inclinazione del controvento (°)")}
        <Campo etichetta="Asta del controvento"><select className={inputCls} value={`${e.asta}|${e.classe}`} onChange={(ev) => { const [a, c] = ev.target.value.split("|"); salva({ asta: Number(a), classe: c as DatiElemento["classe"] }); }}>{Object.keys(ASTE).flatMap((a) => (["5.8", "8.8"] as const).map((c) => <option key={`${a}|${c}`} value={`${a}|${c}`}>M{a} classe {c}</option>))}</select></Campo>
      </div>
      <p className="mt-2 text-sm">Accelerazione di progetto dal punto 1: <strong>ah = {f(c.ah, 3)} g</strong></p>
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
      <p className="mt-2 text-sm">Ancorante del controvento: trazione <strong>{f(r.anc.trazione, 3)} kN</strong>, taglio <strong>{f(r.anc.taglio, 3)} kN</strong> · sostegno verticale: {f(r.anc.pesoPendino, 3)} kN per pendino.</p>
      {r.avvisi.length > 0 && <ul className="mt-3 list-disc space-y-1 rounded-[4px] border-l-4 border-[#b3261e] bg-[#fdecea] p-3 pl-8 text-sm text-[#7a1f16]" role="status">{r.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
      <Fissaggio azioni={azioniControvento(r)} quanti={1} dove="per ogni controvento" />
    </section>

    <div className="mt-5 flex flex-wrap items-center gap-3">
      <Button onClick={relazioneWord}><FileText />Relazione tecnica (Word)</Button>
      <span className="text-sm text-muted-foreground" role="status">{msg}</span>
    </div>
    <p className="mt-4 text-xs text-muted-foreground">Calcolo di supporto da validare da tecnico abilitato: non comprende la verifica dei prodotti né dell'azione verticale.</p>
  </div>;
}
