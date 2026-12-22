/**
 * App «Staffaggi e antisismico»: una schermata sola (Marco 22/12/2026). In alto progetto e sito (anche dal questionario PDF), poi
 * i tipologici: si sceglie il modello dal disegno 3D, si adattano misure, canali e carichi, si leggono esito, fissaggio e distinta.
 * Controventi e passaggi sismici si calcolano da soli e si leggono solo nella relazione.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, FileDown, FileSpreadsheet, FileText, PenTool, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { CampoNumero } from "@/components/CampoNumero";
import { PageTitle } from "@/components/PageTitle";
import { CodiceObo } from "@/components/prodotti/CodiceObo";
import { DistintaSistemi, prezzoUnitario } from "@/components/staffaggi/DistintaSistemi";
import { Fissaggio } from "@/components/staffaggi/Fissaggio";
import { ModelliObo } from "@/components/staffaggi/ModelliObo";
import { SitoComune } from "@/components/staffaggi/SitoComune";
import { Supporto3D, sistema3D } from "@/components/staffaggi/Supporto3D";
import { VistaSezione } from "@/components/staffaggi/VistaSezione";
import { FINITURE, SERIE_CANALI, conCodici, daOrdinare, finituraSupporti, trovaCanale, type Finitura } from "@/calcoli/staffaggi/componenti";
import { sezioneSistema } from "@/calcoli/staffaggi/disegno";
import { proponiSistema, type Questionario } from "@/calcoli/staffaggi/questionario";
import { LUNGHEZZE, MENSOLE_OBO, MODELLI, PROFILI, aParete, aPavimento, bracciMensola, calcolaSistema, cambiaModello, conTraverso, distintaSistema, interasseMassimo, nomeAttuale, modelloDi, pesoMensola, tasselliSupporto, type DatiSistema, type NomeProfilo, type PianoSistema } from "@/calcoli/staffaggi/sistemi";
import { TASSELLO_VUOTO, azioniSistema, scegliTassello } from "@/calcoli/staffaggi/tassello";
import { bloccoImmagine } from "@/calcoli/relazione/relazioneTecnica";
import { logoObo, svgPng } from "@/components/progetto/RelazioneTecnica";
import { CATALOGO_VUOTO, useCatalogoStaffaggi } from "@/lib/catalogoStaffaggi";
import { creaDocx, rasterizza } from "@/lib/docx";
import { scarica } from "@/lib/esportazioni";
import { useDatiEdificio } from "@/lib/progettoStore";
import { useSitoSismico } from "@/lib/sitoSismico";
import { useEsteso } from "@/lib/statoProgetto";

const f = (v: number, c = 2) => (Number.isFinite(v) ? v.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c }) : "—");
const blocco = "mt-5 rounded-[4px] bg-card p-4 shadow-sm", titolo = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const nuovoId = () => Math.random().toString(36).slice(2, 10);

export function StaffaggiPage() {
  const st = useEsteso(), de = useDatiEdificio(), { pr, q, sito, daSito, ah, av, salva } = useSitoSismico(), catalogo = useCatalogoStaffaggi(), cat = catalogo ?? CATALOGO_VUOTO;
  const [sel, setSel] = useState(0), [msg, setMsg] = useState("");
  // un tipologico appena aggiunto si apre da solo
  const quanti = useRef(pr.sistemi.length);
  useEffect(() => { if (pr.sistemi.length > quanti.current) setSel(quanti.current); quanti.current = pr.sistemi.length; }, [pr.sistemi.length]);
  /** Peso, carichi e codice del canale dal catalogo OBO; se la misura non c'è restano i valori scritti a mano. */
  const conCanale = (p: PianoSistema, fin: string | undefined): PianoSistema => {
    if (!p.serie || !cat.canali?.length) return p;
    const c = trovaCanale({ serie: p.serie, larghezza: p.larghezza, altezza: p.altezza }, fin ?? "FS", cat.canali), { codice: _c, carichi: _q, ...resto } = p;
    return c ? { ...resto, passerella: (c.tipo ?? `${p.serie} ${p.larghezza}`).replace(/\s+(FS|FT|G|A2|A4|DD)\b.*$/, ""), ...(c.peso ? { pesoPasserella: c.peso } : {}), codice: c.codice, ...(Object.keys(c.carichi).length ? { carichi: c.carichi } : {}) } : { ...resto, passerella: `${p.serie} ${p.larghezza}×${p.altezza}` };
  };
  /** Dati completi di un tipologico: azione sismica del sito e passerelle con i valori del catalogo. */
  const completi = (x: DatiSistema): DatiSistema => ({ ...x, ah, av, piani: x.piani.map((p) => (p.codice ? p : conCanale(p, x.finitura))) });
  const i = Math.min(sel, Math.max(0, pr.sistemi.length - 1)), s = pr.sistemi[i], d: DatiSistema | null = s ? completi(s.dati as DatiSistema) : null;
  const chiave = JSON.stringify(d), r = useMemo(() => (d ? calcolaSistema(d) : null), [chiave]), max = useMemo(() => (d ? interasseMassimo(d) : null), [chiave]); // eslint-disable-line react-hooks/exhaustive-deps
  const setS = (p: Partial<(typeof pr.sistemi)[number]>) => salva({ sistemi: pr.sistemi.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const setD = (p: Partial<DatiSistema>) => d && setS({ dati: { ...d, ...p } as (typeof pr.sistemi)[number]["dati"] });
  const setP = (k: number, p: Partial<PianoSistema>) => d && setD({ piani: d.piani.map((x, j) => (j === k ? { ...x, ...p } : x)) });

  const canali = (x: DatiSistema): DatiSistema => ({ ...x, ...(aParete(x.tipo) || x.tipo === "barra" ? {} : { lunghezzaProfilo: lunghezzaPer(x.profilo, x.finitura ?? "FS", x.lunghezzaProfilo) }), piani: x.piani.map((p) => conCanale(p.serie ? p : { ...p, serie: "RKSM" }, x.finitura)) });
  const scelto = d ? modelloDi(d) : null, nomeModello = (x: string) => MODELLI.some((m) => nomeAttuale(x) === m.nome || nomeAttuale(x).startsWith(`${m.nome} (copia`));
  const aggiungi = (nome: string, dati: DatiSistema) => salva({ sistemi: [...pr.sistemi, { id: nuovoId(), nome, posizione: "", note: "", dati: canali(dati) as (typeof pr.sistemi)[number]["dati"] }] });
  // il clic su un modello cambia il tipologico aperto (il primo clic lo crea): per averne un altro c'è «Nuovo tipologico»
  function scegli(m: (typeof MODELLI)[number]) {
    if (!s || !d) return aggiungi(m.nome, m.dati);
    if (m.id === scelto) return;
    const mio = MODELLI.find((x) => x.id === scelto), uguale = mio && JSON.stringify(misure(canali(cambiaModello(mio.dati, d)))) === JSON.stringify(misure(d));
    if (!uguale && !window.confirm(`Passare a «${m.nome}»? Livelli e profilato di questo tipologico tornano quelli del modello; interasse, tratta, spazi e finitura restano.`)) return;
    setS({ dati: canali(cambiaModello(m.dati, d)) as typeof s.dati, note: "", ...(nomeModello(s.nome) ? { nome: m.nome } : {}) });
  }
  function daQuestionario(nq: Questionario, oah: number, oav: number) {
    const serie = { Asolata: "RKSM", Chiusa: "MKSMU", Grigliata: "GRM", Traversini: undefined } as const;
    const nuovi = nq.tipologici.map((t, k) => { const p = proponiSistema(t, oah, oav), se = t.passerella ? serie[t.passerella] : "RKSM"; return { id: nuovoId(), nome: `Tipologico ${pr.sistemi.length + k + 1}`, posizione: t.posizione, note: p.note.join("; "), dati: { ...p.dati, piani: p.dati.piani.map((x) => conCanale(se ? { ...x, serie: se } : x, p.dati.finitura)) } as (typeof pr.sistemi)[number]["dati"] }; });
    if (nuovi.length) salva({ q: nq, sistemi: [...pr.sistemi, ...nuovi] });
  }
  const nomeFile = `Staffaggi_${(de.nomeProgetto || q.committente || "progetto").replace(/[^\w-]+/g, "_").slice(0, 60)}`;
  /** Distinta con i codici OBO, tassello compreso: la misura è quella del riquadro «Fissaggio al calcestruzzo». */
  const distintaDi = (x: DatiSistema) => { const t = { ...TASSELLO_VUOTO, ...pr.tassello }, a = scegliTassello(azioniSistema(x, calcolaSistema(x)), t); return conCodici(distintaSistema(x), x.finitura ?? "FS", cat, { d: a.stato === "calcestruzzo insufficiente" ? null : a.d, nome: t.nome.trim() }); };
  const chiaveTassello = JSON.stringify(pr.tassello), distinta = useMemo(() => (d ? distintaDi(d) : []), [chiave, chiaveTassello, catalogo]); // eslint-disable-line react-hooks/exhaustive-deps
  const tutti = () => pr.sistemi.map((x) => { const dati = completi(x.dati as DatiSistema); return { nome: nomeAttuale(x.nome) || "Tipologico", posizione: x.posizione, dati, distinta: distintaDi(dati) }; });

  async function relazione() {
    setMsg("Preparo la relazione…");
    try {
      const [{ relazioneSistemi }, { renderToStaticMarkup }, logo] = await Promise.all([import("@/calcoli/staffaggi/relazioneSistemi"), import("react-dom/server"), logoObo()]), rel = st.relazione;
      const figura = (x: React.ReactElement, cm: number, hMax: number) => { const m = renderToStaticMarkup(x), [, , w, h] = /viewBox="([^"]+)"/.exec(m)![1]!.split(" ").map(Number) as [number, number, number, number], k = Math.min(cm / w, hMax / h); return { svg: m.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * k * 60)}" height="${Math.round(h * k * 60)}" color="#282A31" `), larghezza: Math.round(w * k * 100) / 100, altezza: Math.round(h * k * 100) / 100 }; };
      const doc = relazioneSistemi({ q, azione: daSito ? sito : null, dati: pr.azione, ah, av, tassello: { ...TASSELLO_VUOTO, ...pr.tassello }, sistemi: tutti().map((x) => ({ ...x, disegni: [figura(<Supporto3D d={sistema3D(x.dati, true)} />, 11, 8), figura(<VistaSezione sezione={sezioneSistema(x.dati, true)} stampa />, 13, 9)] })), codice: de.nomeProgetto || undefined, tecnico: rel?.tecnico, albo: rel?.albo, logo: logo ? bloccoImmagine(logo, 4.2, "sinistra", 3) : undefined });
      scarica(new Blob([creaDocx(await rasterizza(doc, svgPng))], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `${nomeFile}_relazione.docx`); setMsg("Relazione scaricata.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Relazione non creata."); }
  }
  async function excel() {
    try {
      const [XLSX, { prezziListino }] = await Promise.all([import("xlsx"), import("@/lib/listino")]), righe = tutti().flatMap((x) => x.distinta.map((v) => ({ ...v, tipologico: x.nome, finitura: x.dati.finitura ?? "FS" })));
      const prezzi = (await prezziListino(righe.map((v) => v.codiceObo).filter((c): c is string => !!c)).catch(() => null))?.voci, fo = XLSX.utils.aoa_to_sheet([["Tipologico", "Codice OBO", "Materiale", "Finitura", "Unità", "Quantità", "Prezzo di listino (€)", "Importo (€)"]]); let somma = 0;
      righe.forEach((v, k) => {
        const n = k + 2, o = daOrdinare(v), e = v.codiceObo && o != null ? prezzoUnitario(prezzi?.get(v.codiceObo)) : null, tot = o ?? Math.ceil(v.totale); somma += (e ?? 0) * tot;
        XLSX.utils.sheet_add_aoa(fo, [[v.tipologico, v.codiceObo ?? (v.ruolo === "tassello" ? "da scegliere" : "da assegnare"), v.ordine !== undefined && v.nomeCatalogo ? `${v.descrizione} (da ${v.nomeCatalogo}, ${Math.ceil(v.totale)} pezzi)` : v.descrizione, v.ruolo === "tassello" ? (v.codiceObo ? (/^A/.test(v.finitura) ? "A4" : "G") : "") : v.ruolo === "passerella" && v.finitura === "FS" && /GRM/.test(v.descrizione) ? "G" : v.ruolo === "passerella" || /^MS/.test(v.tipo ?? "") ? v.finitura : finituraSupporti(v.finitura), v.unita, tot, e]], { origin: `A${n}` });
        if (fo[`G${n}`]) fo[`G${n}`].z = "#,##0.00"; fo[`H${n}`] = { t: "n", f: `IF(ISNUMBER(G${n}),F${n}*G${n},0)`, v: (e ?? 0) * tot, z: "#,##0.00" };
      });
      const n = righe.length + 2; fo[`G${n}`] = { t: "s", v: "Totale" }; fo[`H${n}`] = { t: "n", f: `SUM(H2:H${n - 1})`, v: somma, z: "#,##0.00" }; fo["!ref"] = `A1:H${n}`; fo["!cols"] = [28, 14, 54, 9, 7, 10, 18, 14].map((wch) => ({ wch }));
      const libro = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro, fo, "Distinta");
      scarica(new Blob([XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${nomeFile}_distinta.xlsx`); setMsg("Distinta scaricata.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Distinta non creata."); }
  }
  async function tavole(formato: "dxf" | "pdf") {
    try {
      const [{ tavoleStaffaggi }, { pdfTavole }] = await Promise.all([import("@/calcoli/staffaggi/tavole"), import("@/calcoli/cad/pdfTavole")]), { w, fogli, layer } = tavoleStaffaggi({ nome: de.nomeProgetto || q.committente, codice: "", cliente: q.committente, luogo: q.luogo, progettista: st.relazione?.tecnico ?? "", sistemi: tutti() });
      if (formato === "dxf") scarica(new Blob([w.finale()], { type: "application/dxf" }), `${nomeFile}_tavole.dxf`); else scarica(new Blob([pdfTavole(w, fogli, layer, { titolo: "Staffaggi" }) as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), `${nomeFile}_tavole.pdf`);
      setMsg("Tavole scaricate.");
    } catch (e) { setMsg((e as Error).message); }
  }

  const n = (k: keyof DatiSistema, e: string, vuoto = false) => d && <Campo etichetta={e}><CampoNumero className={inputCls} min={0} valore={vuoto ? (d[k] as number) || null : (d[k] as number)} onValore={(v) => { if (v != null || vuoto) setD({ [k]: v ?? 0 }); }} /></Campo>;
  const scelta = <T extends string | number>(e: string, v: T, voci: readonly (T | [T, string])[], set: (v: string) => void) => <Campo etichetta={e}><select className={inputCls} value={v} onChange={(ev) => set(ev.target.value)}>{voci.map((x) => (Array.isArray(x) ? <option key={x[0]} value={x[0]}>{x[1]}</option> : <option key={x} value={x}>{x}</option>))}</select></Campo>;
  const rosso = (v: number) => (v > 1 ? "text-[#b3261e]" : ""), par = !!d && aParete(d.tipo), tr = !!d && conTraverso(d.tipo), pav = !!d && aPavimento(d.tipo), asta = d?.tipo === "barra", ok = !!r && r.adatto && r.usoMax <= 1;
  // ---- menu dei prodotti: solo le misure presenti a catalogo nella finitura scelta
  const unici = (v: number[]) => [...new Set(v)].sort((a, b) => a - b), finitura = d?.finitura ?? "FS";
  const lunghezzeSupporto = (serie: string, fin: string) => unici((cat.supporti ?? []).filter((x) => x.serie === serie && x.finitura === finituraSupporti(fin)).map((x) => x.lunghezza));
  const lunghezzeMensola = (serie: string, fin: string) => { const v = unici((cat.mensole ?? []).filter((x) => x.serie === serie && x.finitura === finituraSupporti(fin)).map((x) => x.lunghezza)); return v.length ? v : [...LUNGHEZZE]; };
  /** La lunghezza a catalogo più corta che basta; se nessuna basta, la più lunga. */
  const lunghezzaPer = (serie: string, fin: string, serve: number) => { const v = lunghezzeSupporto(serie, fin); return v.length ? v.find((x) => x >= serve) ?? v[v.length - 1]! : Math.ceil(serve / 100) * 100; };
  const serve = (piani: PianoSistema[]) => Math.max(...piani.map((p) => p.z)) + 40;
  // quote: distanza del primo piano e passo tra i piani, uguali sui due lati
  const quote = d ? unici(d.piani.map((p) => p.z)) : [], primo = quote[0] ?? 0, passo = quote.length > 1 ? quote[1]! - quote[0]! : 200;
  const conQuote = (piani: PianoSistema[], z0: number, dp: number) => { const c = { destra: 0, sinistra: 0 }; return piani.map((p) => ({ ...p, z: z0 + (tr ? c.destra++ : c[p.lato]++) * dp })); };
  const setPiani = (piani: PianoSistema[], altro: Partial<DatiSistema> = {}) => d && setD({ piani, ...(!asta && !par && d.lunghezzaProfilo < serve(piani) - 40 ? { lunghezzaProfilo: lunghezzaPer(d.profilo, finitura, serve(piani)) } : {}), ...altro });
  const misureDi = (serie: string, fin: string, h?: number) => { const c = (cat.canali ?? []).filter((x) => x.serie === serie && x.finitura === fin && !x.variante); const u = (v: (number | null)[]) => [...new Set(v.filter((y): y is number => !!y))].sort((a, b) => a - b); return { h: u(c.map((x) => x.altezza)), b: u(c.filter((x) => h == null || x.altezza === h).map((x) => x.larghezza)) }; };

  return <main className="mx-auto max-w-7xl px-4 py-6">
    <PageTitle titolo="Staffaggi e antisismico" indietro={false} />
    <div className="mt-5"><SitoComune onLetto={daQuestionario} /></div>

    {pr.sistemi.length > 0 && <nav className="mt-5 flex flex-wrap gap-1 border-b" aria-label="Tipologici">{pr.sistemi.map((x, k) => <button key={x.id} type="button" onClick={() => setSel(k)} className={`px-3 py-2 text-sm ${k === i ? "border-b-2 border-primary font-semibold" : "text-muted-foreground"}`}>{nomeAttuale(x.nome) || `Tipologico ${k + 1}`}</button>)}<Button className="ml-2" size="sm" variant="outline" onClick={() => aggiungi(`Tipologico ${pr.sistemi.length + 1}`, d ? cambiaModello(MODELLI[0]!.dati, d) : MODELLI[0]!.dati)}><Plus />Nuovo tipologico</Button></nav>}
    <section className={blocco} aria-label="Modelli"><h2 className={titolo}>{d ? "Tipo di staffaggio" : "Scegli il tipo di staffaggio"}</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="radiogroup" aria-label="Tipo di staffaggio">{MODELLI.map((m) => <button key={m.id} type="button" role="radio" aria-checked={m.id === scelto} onClick={() => scegli(m)} className={`flex flex-col rounded-[4px] border p-2 text-left text-xs ${m.id === scelto ? "border-primary bg-primary/10" : "hover:bg-muted"}`}><Supporto3D d={sistema3D(m.dati)} className="mx-auto h-44 w-full" nome={m.nome} /><b className="mt-1 block text-[13px] leading-tight">{m.nome}</b><span className="text-muted-foreground">{m.testo}</span></button>)}</div>
    </section>

    {s && d && r && <section className={blocco} aria-label="Tipologico">
      <div className="grid gap-4 sm:grid-cols-4"><Campo etichetta="Nome"><input className={inputCls} maxLength={120} value={nomeAttuale(s.nome)} onChange={(e) => setS({ nome: e.target.value })} /></Campo><Campo etichetta="Posizione piano edificio"><input className={inputCls} maxLength={120} value={s.posizione} onChange={(e) => setS({ posizione: e.target.value })} /></Campo>
        <div className="flex items-end gap-2 sm:col-span-2"><Button size="sm" variant="outline" onClick={() => salva({ sistemi: [...pr.sistemi, { ...s, id: nuovoId(), nome: `${nomeAttuale(s.nome)} (copia)` }] })}><Copy />Duplica</Button><Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Togliere «${nomeAttuale(s.nome)}» da questo progetto?`)) { salva({ sistemi: pr.sistemi.filter((_, k) => k !== i) }); setSel(0); } }}><X />Togli</Button></div></div>
      {s.note && <p className="mt-2 text-xs text-muted-foreground">Proposta dal questionario: {s.note}.</p>}
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <div className="grid gap-3 sm:grid-cols-3">
            {n("lunghezzaTratta", "Lunghezza tratta (m)")}{n("interasse", "Interasse supporti (m)")}
            {!par && <Campo etichetta={pav ? "Distanziamento da pavimento (mm)" : "Distanziamento da soffitto (mm)"}><CampoNumero className={inputCls} min={50} valore={primo} onValore={(v) => { if (v != null) setPiani(conQuote(d.piani, v, passo)); }} /></Campo>}
            {!par && quote.length > 1 && <Campo etichetta="Distanza tra livelli (mm)"><CampoNumero className={inputCls} min={50} valore={passo} onValore={(v) => { if (v != null) setPiani(conQuote(d.piani, primo, v)); }} /></Campo>}
            {scelta("Finitura", d.finitura ?? "FS", Object.entries(FINITURE) as [string, string][], (v) => setD({ finitura: v, piani: d.piani.map((p) => conCanale(p, v)), ...(!par && !asta ? { lunghezzaProfilo: lunghezzaPer(d.profilo, v, Math.max(serve(d.piani), d.lunghezzaProfilo)) } : {}) }))}
            {!par && scelta(asta ? "Traverso" : "Profilato", d.profilo, asta ? ([["MS4121", "MS 41x21"], ["MSL4141", "MSL 41x41"], ["MS4141", "MS 41x41"]] as [NomeProfilo, string][]) : (([["US3K", "US 3"], ["US5K", "US 5"], ["US7K", "US 7"], ["IS8K", "IS 8"]] as [NomeProfilo, string][]).filter(([x]) => x === d.profilo || !cat.supporti?.length || lunghezzeSupporto(x, finitura).length)), (v) => setD({ profilo: v as NomeProfilo, ...(asta ? {} : { lunghezzaProfilo: lunghezzaPer(v, finitura, serve(d.piani)) }), ...(tr ? { pesoTraverso: Math.round((d.luce / 1000 + 0.1) * PROFILI[v as NomeProfilo].pesoM * 100) / 100 } : {}) }))}
            {!par && !asta && (() => { const v = lunghezzeSupporto(d.profilo, finitura), e = "Lunghezza profilato (mm)"; return v.length ? scelta(e, d.lunghezzaProfilo, v.includes(d.lunghezzaProfilo) ? v : ([...v, [d.lunghezzaProfilo, `${d.lunghezzaProfilo} (non a catalogo)`]] as (number | [number, string])[]), (x) => setD({ lunghezzaProfilo: Number(x) })) : n("lunghezzaProfilo", e); })()}
            {tr && n("luce", asta ? "Luce tra le aste (mm)" : "Luce tra i profilati (mm)")}{asta && scelta("Asta filettata", d.barra, [8, 10, 12, 16, 20].map((m) => [m, `M${m}`] as [number, string]), (v) => setD({ barra: Number(v) }))}
            {!par && n("spazioH", "Altezza disponibile (mm, vuoto = libera)", true)}{n("spazioL", "Larghezza disponibile (mm, vuoto = libera)", true)}{!par && d.piani.length > 1 && n("luceMin", "Luce minima tra i livelli (mm)", true)}
          </div>
          {(par ? d.piani.slice(0, 1) : d.piani).map((p, k) => {
            const np = (c: keyof PianoSistema, e: string) => <Campo etichetta={e}><CampoNumero className={inputCls} min={0} valore={p[c] as number} onValore={(v) => { if (v != null) setP(k, { [c]: v }); }} /></Campo>;
            const fin = d.finitura ?? "FS", mis = p.serie ? misureDi(p.serie, fin, p.altezza) : null, art = p.codice ? cat.canali?.find((c) => c.codice === p.codice) : undefined, conMis = (v: number[], x: number) => (v.includes(x) ? v : [...v, x].sort((a, b) => a - b));
            const cambia = (x: Partial<PianoSistema>) => setD({ piani: d.piani.map((y, j) => (j === k ? conCanale({ ...y, ...x }, fin) : y)) });
            const mensola = (tipo: string, L: number) => { const b = bracciMensola(tipo, L); setD({ piani: d.piani.map((y, j) => (j === k ? { ...y, mensola: tipo, lunghezza: L, pesoMensola: cat.mensole?.find((x) => x.serie === tipo && x.lunghezza === L && x.finitura === finituraSupporti(fin) && x.peso)?.peso ?? pesoMensola(tipo, L) } : y)), ...(d.tipo === "parete" ? { braccioV: b.v, braccioO: b.o } : {}) }); };
            return <fieldset key={k} className="mt-4 border-t pt-3"><legend className="pr-2 text-sm font-semibold">Livello {k + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {scelta("Passerella", p.serie ?? "", [...SERIE_CANALI.filter((x) => x === p.serie || !cat.canali?.length || misureDi(x, fin).h.length), ["", "Altro (dati a mano)"]] as (string | [string, string])[], (v) => { if (v) { const m = misureDi(v, fin), h = m.h.length ? m.h.reduce((a, x) => (Math.abs(x - p.altezza) < Math.abs(a - p.altezza) ? x : a)) : p.altezza, b = misureDi(v, fin, h).b; cambia({ serie: v, altezza: h, larghezza: b.includes(p.larghezza) || !b.length ? p.larghezza : b.reduce((a, x) => (Math.abs(x - p.larghezza) < Math.abs(a - p.larghezza) ? x : a)) }); } else { const { serie: _s, codice: _c, carichi: _q, ...x } = p; setD({ piani: d.piani.map((y, j) => (j === k ? x : y)) }); } })}
                {mis?.b.length ? scelta("Larghezza (mm)", p.larghezza, conMis(mis.b, p.larghezza), (v) => cambia({ larghezza: Number(v) })) : np("larghezza", "Larghezza (mm)")}
                {mis?.h.length ? scelta("Altezza (mm)", p.altezza, conMis(mis.h, p.altezza), (v) => cambia({ altezza: Number(v) })) : np("altezza", "Altezza (mm)")}
                {!p.serie && <Campo etichetta="Nome"><input className={inputCls} maxLength={120} value={p.passerella} onChange={(e) => setP(k, { passerella: e.target.value })} /></Campo>}
                {np("cavi", "Peso cavi (kg/m)")}{art?.peso ? <Campo etichetta="Peso passerella (kg/m)"><p className="py-1.5 text-sm">{f(art.peso)}</p></Campo> : np("pesoPasserella", "Peso passerella (kg/m)")}
                {!tr && <>{scelta("Mensola", p.mensola, Object.entries(MENSOLE_OBO).filter(([m]) => (par ? m.startsWith("AW") : m !== "AW 80") && (m === p.mensola || !cat.mensole?.length || cat.mensole.some((x) => x.serie === m && x.finitura === finituraSupporti(fin)))).map(([m, v]) => [m, `${m} (${f(v.Famm, 1)} kN)`] as [string, string]), (v) => { const l = lunghezzeMensola(v, fin); mensola(v, l.find((x) => x >= Math.max(p.lunghezza, p.larghezza + 10)) ?? l[l.length - 1]!); })}{scelta("Lunghezza mensola (mm)", p.lunghezza, conMis(lunghezzeMensola(p.mensola, fin), p.lunghezza), (v) => mensola(p.mensola, Number(v)))}</>}
                {(d.tipo === "soffitto" || d.tipo === "pavimento") && scelta("Lato", p.lato, [["destra", "Destra"], ["sinistra", "Sinistra"]] as [string, string][], (v) => setPiani(conQuote(d.piani.map((y, j) => (j === k ? { ...y, lato: v as PianoSistema["lato"] } : y)), primo, passo)))}
              </div>
              {art && <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">{art.foto && <img src={art.foto} alt={art.nome} loading="lazy" referrerPolicy="no-referrer" className="h-12 w-16 object-contain" onError={(e) => { e.currentTarget.hidden = true; }} />}<CodiceObo codice={art.codice} piccolo /><a className="underline" href={art.url} target="_blank" rel="noopener noreferrer">Pagina OBO</a>{art.scheda && <a className="underline" href={art.scheda} target="_blank" rel="noopener noreferrer">Scheda tecnica</a>}{(art.rfa ?? art.stp) && <a className="underline" href={(art.rfa ?? art.stp)!} target="_blank" rel="noopener noreferrer">File {art.rfa ? "BIM (Revit)" : "3D (STEP)"}</a>}</div>}
              {p.serie && !!catalogo?.canali?.length && !art && <p className="mt-2 text-xs text-muted-foreground">Misura non a catalogo in questa finitura: controllare a mano peso e portata.</p>}
              {d.piani.length > 1 && <Button className="mt-2" size="sm" variant="ghost" onClick={() => setPiani(conQuote(d.piani.filter((_, j) => j !== k), primo, passo))}><X />Togli il livello</Button>}</fieldset>; })}
          {!par && d.piani.length < 6 && <Button className="mt-3" size="sm" variant="outline" onClick={() => { const u = d.piani.reduce((a, b) => (b.z > a.z ? b : a)); setPiani(conQuote([...d.piani, u], primo, passo)); }}><Plus />Aggiungi un livello</Button>}
        </div>
        <div>
          <div className="grid items-center gap-3 sm:grid-cols-2"><Supporto3D d={sistema3D(d)} className="h-72 w-full" /><VistaSezione sezione={sezioneSistema(d)} /></div>
          <p className="mt-2 text-sm">Esito: <strong className={ok ? "" : "text-[#b3261e]"}>{ok ? "verificato, anche con il sisma" : "non verificato"}</strong> · utilizzo massimo <strong className={rosso(r.usoMax)}>{f(r.usoMax * 100, 0)} %</strong></p>
          {max != null ? <p className="text-sm">Interasse massimo con questi dati: <strong>{f(max)} m</strong>{max !== d.interasse && <Button className="ml-2" size="sm" variant="outline" onClick={() => setD({ interasse: max })}>Usa</Button>} <span className="text-xs text-muted-foreground">(tasselli esclusi)</span></p> : <p className="text-sm text-[#b3261e]">Non basta nemmeno un interasse di 0,5 m: servono un profilato, una mensola o un'asta più robusti.</p>}
          {!par && <p className="text-sm">Ingombro: {f(r.ingombro.altezza, 0)} mm in altezza, {f(r.ingombro.larghezza, 0)} mm in larghezza{r.ingombro.luceLibera != null && `, ${f(r.ingombro.luceLibera, 0)} mm liberi tra i livelli`}</p>}
          <table className="mt-3 w-full text-sm"><tbody>{r.verifiche.filter((v) => !v.relazione || v.uso > 1).map((v) => <tr key={v.nome} className="border-b"><td className="p-1.5">{v.nome}<span className="block text-xs text-muted-foreground">{v.dettagli}</span></td><td className={`p-1.5 text-right font-semibold ${rosso(v.uso)}`}>{f(v.uso * 100, 0)} %</td></tr>)}</tbody></table>
          {r.avvisi.length > 0 && <ul className="mt-3 list-disc space-y-1 rounded-[4px] border-l-4 border-[#b3261e] bg-[#fdecea] p-3 pl-8 text-sm text-[#7a1f16]" role="status">{r.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>}
        </div>
      </div>
      <div className="mt-5"><Fissaggio articolo={distinta.find((v) => v.ruolo === "tassello" && v.codiceObo)} azioni={azioniSistema(d, r)} quanti={tasselliSupporto(d)} /></div>
      <DistintaSistemi righe={distinta} metri={d.lunghezzaTratta} />
      <div className="mt-4 flex flex-wrap items-center gap-3"><Button onClick={() => void relazione()}><FileText />Relazione tecnica (Word)</Button><Button variant="outline" onClick={() => void excel()}><FileSpreadsheet />Distinta Excel</Button><Button variant="outline" onClick={() => void tavole("dxf")}><PenTool />Tavole DXF</Button><Button variant="outline" onClick={() => void tavole("pdf")}><FileDown />Tavole PDF</Button><span className="text-sm text-muted-foreground" role="status">{msg}</span></div>
      <p className="mt-2 text-xs text-muted-foreground">Relazione, distinta e tavole comprendono tutti i tipologici del progetto.</p>
    </section>}
    <ModelliObo />
    <p className="mt-4 text-xs text-muted-foreground">Metodo e resistenze dei calcoli statici OBO. Calcolo di supporto da validare da tecnico abilitato: piastre di testa e viteria si verificano a parte.</p>
  </main>;
}
/** Le sole misure, in ordine fisso, per capire se un tipologico è ancora quello del modello. */
const misure = (d: DatiSistema) => [d.profilo, d.lunghezzaProfilo, d.luce, d.barra, d.piani.map((p) => [p.serie, p.larghezza, p.altezza, p.cavi, p.mensola, p.lunghezza, p.z, p.lato])];
