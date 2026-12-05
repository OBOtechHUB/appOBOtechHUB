import { massimo, minimo } from "@/lib/estremi";
import { analizzaProspetto, type CoperturaProspetto } from "@/calcoli/importazione/prospetto";
import { parapettoDaPianta, riassumiCoperture } from "@/calcoli/importazione/parapetto";
import { contornoEsterno } from "@/calcoli/importazione/contornoEsterno";
import { memo, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent } from "react";
import { analizzaNumero } from "@/components/CampoNumero";
import { eIfcLps, leggiIfcLps, type ModelloIfcLps } from "@/calcoli/cad/ifc";
import { aggiornaEsteso, leggiEsteso } from "@/lib/statoProgetto";
import { Button } from "@/components/ui/button";
import { Maximize2, X } from "lucide-react";
import { Campo, inputCls } from "@/components/Campo";
import type { ModelloEdificio } from "@/calcoli/edificio/tipi";
import { corpoSchema } from "@/calcoli/edificio/tipi";
import {
  SCALE_COMUNI, UNITA, descriviDimensioni, differenzaRelativa, distanza2, fattoreDaMisura, metriPerPuntoPdf, metriUnita, nomeUnita,
  plausibile, proponiUnita, scalaComuneVicina, type PropostaUnita, type Unita,
} from "@/calcoli/importazione/scala";
import { ESTENSIONI_3D, ESTENSIONI_NAVISWORKS, MESSAGGIO_NAVISWORKS, applicaQuota0, dimensioniCorpo, fuoriInvolucro, leggiDXF, leggiMesh, quota0Proposta, scalaCorpo, unitaDichiarata3D, verticaleZProposto, type Corpo3D } from "@/lib/importEdificio";
import { leggiImmagine, leggiPdf, type PianoImportato } from "@/lib/leggiPdf";
import { leggiDWG } from "@/lib/leggiDwg";
import { DwgTroppoPesante } from "@/lib/erroriDwg";
import { SOGLIA_DWG_PESANTE, dwgLeggeroAutomatico } from "@/lib/conversioneDwg";
import { LAYER_CONTORNO, unisciLetture, type LetturaCad } from "@/lib/letturaCad";
import { campioneTratti, nellaZona, type Vista } from "@/calcoli/importazione/viste";
import { areaPoligono } from "@/calcoli/importazione/analisiPianta";
import { NON_EDIFICIO, altezzeDaProspetti, trovaProspetti, type AltezzeProspetti } from "@/calcoli/importazione/altezzeProspetti";
import { analizzaPianta, corpiDaPianta, layerPerContorno, MAX_IMPIANTI, sembraProspetto, type Ruolo } from "@/calcoli/importazione/analisiPianta";

type Tipo = "dxf" | "3d" | "pdf" | "img";
type P2 = [number, number];
type LetturaDxf = LetturaCad;

const ACCETTA = ".dxf,.dwg,.pdf,.png,.jpg,.jpeg,.webp,.obj,.stl,.ply,.glb,.gltf,.bin,.fbx,.ifc,.step,.stp,.iges,.igs,.nwd,.nwc,.nwf";
const num = (v: string) => Number(String(v).replace(",", "."));
const fmt = (v: number, d = 2) => v.toLocaleString("it-IT", { maximumFractionDigits: d });

/**
 * Importazione guidata di disegni e modelli da fonti diverse (CAD 2D, modelli 3D, PDF, immagini di pianta).
 * Per ogni file propone l'unità o la scala più plausibile, chiede conferma e permette la verifica con una misura nota.
 */
export function ImportaFile({ onImporta, paginaIntera = false, daAprire, senzaZona = false }: { onImporta: (m: ModelloEdificio) => void; /** senza la zona di caricamento: i file arrivano solo da `daAprire` (in Dati edificio si carica una volta sola, nella documentazione) */ senzaZona?: boolean; /** accetta i file trascinati in qualsiasi punto della pagina */ paginaIntera?: boolean; /** file da aprire subito (es. dalla documentazione del progetto) */ daAprire?: File[] | null }) {
  const [trascina, setTrascina] = useState(false), [lps, setLps] = useState<ModelloIfcLps | null>(null);
  const [tipo, setTipo] = useState<Tipo | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [attesa, setAttesa] = useState("");
  /** più disegni insieme: quale file fa da pianta e quali da prospetti e sezioni (per dire a chi importa che cosa sta usando) */
  const [ruoli, setRuoli] = useState<{ nome: string; pianta: boolean }[]>([]), [altezzeSezioni, setAltezzeSezioni] = useState<number[]>([]);
  // copertura, parapetto/pannelli sul bordo e volumi più alti letti nelle sezioni (Marco 05/12/2026)
  const [coperturaSez, setCoperturaSez] = useState<{ tetto: number; bordo: number | null; superiori: number[]; cima: number } | null>(null), [conParapetto, setConParapetto] = useState(true);
  const [busy, setBusy] = useState(false), [errore, setErrore] = useState(""), [fatto, setFatto] = useState("");
  // CAD e 3D
  // file con più disegni affiancati: la lettura intera resta qui finché non si sceglie il disegno da usare
  const [intero, setIntero] = useState<LetturaDxf | null>(null), [vistaScelta, setVistaScelta] = useState<number | null>(null), [conContorno, setConContorno] = useState(true);
  const [dxf, setDxf] = useState<LetturaDxf | null>(null), [layersSel, setLayersSel] = useState<string[]>([]), [altezzaDxf, setAltezzaDxf] = useState("");
  const [scelte, setScelte] = useState<Record<number, { ruolo?: Ruolo; altezza?: string }>>({}), [hImpianti, setHImpianti] = useState("1,5"), [hLucernari, setHLucernari] = useState("0,6");
  const [corpo1, setCorpo1] = useState<Corpo3D | null>(null), [verticaleZ, setVerticaleZ] = useState(false);
  // parti dell'IFC tolte dall'utente (classi IFC in maiuscolo): si rilegge il file senza quelle parti
  const [escluseIfc, setEscluseIfc] = useState<string[]>([]);
  // quota 0 del modello 3D (piano di campagna): "auto" = proposta (piano terra dell'IFC), "min" = punto più basso, "man" = valore a mano, "l<i>" = piano i
  const [quotaSel, setQuotaSel] = useState("auto"), [quotaMan, setQuotaMan] = useState("");
  const [unita, setUnita] = useState<Unita | "misura">("m");
  const [asse, setAsse] = useState<0 | 1 | 2>(0), [reale, setReale] = useState("");
  // PDF e immagini
  const [piano, setPiano] = useState<PianoImportato | null>(null), [rapporto, setRapporto] = useState<number | null>(null);
  const [modo, setModo] = useState<"calibra" | "traccia">("calibra");
  const [cal, setCal] = useState<P2[]>([]), [calReale, setCalReale] = useState("");
  const [poli, setPoli] = useState<P2[]>([]), [altezza, setAltezza] = useState(""), [zoom, setZoom] = useState(1);
  const svgRef = useRef<SVGSVGElement | null>(null);

  function azzera() {
    setLps(null); setTipo(null); setFiles([]); setErrore(""); setRuoli([]); setAltezzeSezioni([]); setCoperturaSez(null); setDxf(null); setIntero(null); setVistaScelta(null); setConContorno(true); setLayersSel([]); setScelte({}); setCorpo1(null); setPiano(null); setRapporto(null); setQuotaSel("auto"); setQuotaMan(""); setEscluseIfc([]);
    setCal([]); setCalReale(""); setPoli([]); setAltezza(""); setReale(""); setUnita("m"); setModo("calibra"); setZoom(1);
  }
  async function esegui(f: () => Promise<void>) {
    setBusy(true); setErrore("");
    try { await f(); } catch (e) { setErrore(e instanceof Error ? e.message : "File non leggibile."); } finally { setBusy(false); setAttesa(""); }
  }

  /** La lettura da usare (tutto il file o il disegno scelto): layer proposti e unità. */
  function usaLettura(r: LetturaCad) {
    setDxf(r); setScelte({});
    const conChiuse = [...new Set(r.poligoni.map((p) => p.layer))];
    // muri e contorni dell'edificio (anche senza polilinee chiuse: se ne ricava il contorno esterno), impianti e lucernari
    const edificio = r.layers.filter((l) => /edif|build|bldg|sagoma|contorn|pianta|copert|tetto|roof|fabbric|wall|mur[io]|paret|impiant|uta\b|hvac|eqpm|lucern|skylight|torrin|camin|cupol/i.test(l) && !/patt|anno|iden|hdln/i.test(l));
    setLayersSel(edificio.length ? edificio : conChiuse.slice(0, 1).length ? conChiuse.slice(0, 1) : r.layers.slice(0, 1));
    setConContorno(true);
    setUnita(proponiUnita(r.dimensioni, r.unita).consigliata);
  }
  function scegliVista(i: number | null) {
    if (!intero) return;
    setVistaScelta(i); setDxf(null);
    // la lettura del disegno scelto tiene occupata la pagina per qualche decina di secondi: prima si mostra l'avviso
    void esegui(async () => { await new Promise((ok) => window.setTimeout(ok, 80)); usaLettura(i === null ? intero : intero.zona(intero.viste[i] as Vista)); });
  }

  async function scegli(lista0: File[]) {
    azzera(); setFatto("");
    let lista = lista0;
    // DWG troppo pesante per il browser: si converte da solo in una versione leggera (documentazione del progetto + conversione esterna)
    const pesante = lista.find((f) => /\.dwg$/i.test(f.name) && f.size > SOGLIA_DWG_PESANTE);
    if (pesante) {
      setFiles(lista); setBusy(true); setErrore("");
      try { const leggero = await dwgLeggeroAutomatico(pesante, setAttesa); lista = lista.map((f) => (f === pesante ? leggero : f)); }
      catch (e) { setErrore(e instanceof Error ? e.message : "Conversione non riuscita."); setBusy(false); setAttesa(""); return; }
      setAttesa(""); setBusy(false);
    }
    if (lista.length && lista.every((f) => ESTENSIONI_NAVISWORKS.test(f.name))) { setFiles(lista); setErrore(MESSAGGIO_NAVISWORKS); return; }
    const main = lista.find((f) => /\.(dxf|dwg|pdf|png|jpe?g|webp)$/i.test(f.name) || ESTENSIONI_3D.test(f.name));
    if (!main) { setErrore("Formato non riconosciuto. Puoi importare DWG, DXF, PDF, immagini (PNG, JPG), OBJ, STL, PLY, GLB/GLTF, FBX, IFC, STEP e IGES."); return; }
    setFiles(lista);
    await esegui(async () => {
      if (/\.(dxf|dwg)$/i.test(main.name)) {
        const leggiUno = async (f: File): Promise<LetturaCad> => {
          if (!/\.dwg$/i.test(f.name)) return leggiDXF(f, 1);
          try { return await leggiDWG(f); }
          catch (e) {
            if (!(e instanceof DwgTroppoPesante)) throw e;
            // il lettore del browser si è fermato: conversione esterna in automatico, poi si legge la versione leggera
            try { return await leggiDXF(await dwgLeggeroAutomatico(f, setAttesa), 1); } finally { setAttesa(""); }
          }
        };
        // più disegni CAD insieme (planimetria + prospetti in file separati): si leggono tutti e si affiancano, la pianta per prima
        const cad = lista.filter((f) => /\.(dxf|dwg)$/i.test(f.name)).sort((a, b) => Number(/prospett|sezion|elevation|section|facciat/i.test(a.name)) - Number(/prospett|sezion|elevation|section|facciat/i.test(b.name)));
        const letture: LetturaCad[] = [], daLeggere = cad.length > 1 ? cad : [main];
        const respiro = () => new Promise((ok) => window.setTimeout(ok, 40)); // lascia comparire il messaggio prima del lavoro pesante
        for (const [i, f] of daLeggere.entries()) { setAttesa(daLeggere.length > 1 ? `Leggo il disegno ${i + 1} di ${daLeggere.length}: ${f.name}…` : `Leggo ${f.name}…`); await respiro(); letture.push(await leggiUno(f)); }
        if (letture.length > 1) { setAttesa("Affianco i disegni, riconosco la pianta e cerco le altezze nei prospetti e nelle sezioni…"); await respiro(); }
        const r = unisciLetture(letture, "DXF", daLeggere.map((f) => f.name));
        setAttesa("");
        setRuoli(daLeggere.length > 1 ? daLeggere.map((f, i) => ({ nome: f.name, pianta: i === 0 })) : []);
        // sezioni e prospetti in file separati, anche senza scritte né quote (es. esportati da Revit): l'altezza dell'edificio
        // è la sommità dei disegni misurata dallo zero del disegno; si propone la più frequente come altezza di gronda predefinita
        if (letture.length > 1) {
          // altezza dell'edificio dalle sezioni (un disegno per file, dallo zero del disegno): si propone la più alta
          const m = UNITA.find((x) => x.id === r.unita)?.metri ?? null;
          const sommita: number[] = [], coperture: CoperturaProspetto[] = [];
          if (m) for (const v of r.viste.slice(1)) { const d = r.zona(v); const a = analizzaProspetto(d.tratti, d.testi, m, { escludi: NON_EDIFICIO, zeroLibero: true }); if (a.sommita > 2 && a.sommita < 300) { sommita.push(a.sommita); if (a.copertura && a.copertura.quota < a.sommita + 0.01) coperture.push(a.copertura); } }
          // la sommità è spesso la cima di camini e impianti: l'altezza predefinita è la copertura vista nelle sezioni
          const rc = riassumiCoperture(coperture);
          setCoperturaSez(rc && sommita.length ? { ...rc, cima: Math.max(...sommita) } : null);
          if (sommita.length) { const h = rc ? rc.tetto : Math.max(...sommita); setAltezzaDxf((x) => x || h.toFixed(1).replace(".", ",")); setAltezzeSezioni(sommita); }
        }
        if (!r.layers.length || (!r.poligoni.length && !r.tratti.length)) throw new Error("Nel disegno non ci sono linee utilizzabili nello spazio modello: prova a salvarlo di nuovo dal CAD oppure importa il PDF della pianta.");
        setTipo("dxf");
        // più disegni nello stesso file (piante, prospetti, particolari): prima si sceglie quale usare
        // (solo nei file grandi: una pianta semplice con due edifici staccati resta un disegno solo)
        if (r.viste.length > 1 && letture.length > 1) {
          // più file: la pianta è il primo (quello segnato come planimetria), si sceglie da sola la sua zona; gli altri servono per le altezze
          const xs = letture[0]!.tratti.flatMap((p) => p.punti.map((q) => q[0])), ys = letture[0]!.tratti.flatMap((p) => p.punti.map((q) => q[1]));
          const b = { x0: minimo(xs), x1: massimo(xs), y0: minimo(ys), y1: massimo(ys) };
          const sovrapposta = (v: Vista) => Math.max(0, Math.min(v.x1, b.x1) - Math.max(v.x0, b.x0)) * Math.max(0, Math.min(v.y1, b.y1) - Math.max(v.y0, b.y0));
          let idx = 0; r.viste.forEach((v, i) => { if (sovrapposta(v) > sovrapposta(r.viste[idx]!)) idx = i; });
          setIntero(r); setVistaScelta(idx); usaLettura(r.zona(r.viste[idx] as Vista));
        } else if (r.viste.length > 1 && r.tratti.length > 3000) { setIntero(r); setDxf(null); } else usaLettura(r);
      } else if (/\.pdf$/i.test(main.name)) {
        const p = await leggiPdf(main, 1);
        setPiano(p); setRapporto(p.scalaTesto); setTipo("pdf");
      } else if (/\.(png|jpe?g|webp)$/i.test(main.name)) {
        setPiano(await leggiImmagine(main)); setTipo("img");
      } else if (/\.ifc$/i.test(main.name) && eIfcLps(await main.text())) {
        // IFC esportato da Progettazione LPS: si ricostruiscono corpi, aste, conduttori e picchetti
        setLps(leggiIfcLps(await main.text()));
      } else {
        const z = verticaleZProposto(main.name);
        setAttesa(`Leggo il modello 3D ${main.name}: può servire qualche decina di secondi…`); await new Promise((ok) => window.setTimeout(ok, 40));
        const c = await leggiMesh(lista, 1, z); setAttesa("");
        setVerticaleZ(z); setCorpo1(c); setTipo("3d");
        setUnita(proponiUnita(dimensioniCorpo(c), unitaDichiarata3D(main.name)).consigliata);
      }
    });
  }
  useEffect(() => { if (daAprire?.length) void scegli(daAprire); }, [daAprire]); // eslint-disable-line react-hooks/exhaustive-deps
  const main = files[0];

  // ---------- quota 0 del modello 3D (valore dal punto più basso, nell'unità del file)
  const quota0 = !corpo1 ? 0 : quotaSel === "min" ? 0 : quotaSel === "man" ? Math.max(0, (num(quotaMan) || 0) + quota0Proposta(corpo1)) : quotaSel.startsWith("l") ? Math.max(0, corpo1.livelli?.[Number(quotaSel.slice(1))]?.z ?? 0) : quota0Proposta(corpo1);
  const corpoQ = useMemo(() => (corpo1 ? applicaQuota0(corpo1, quota0) : null), [corpo1, quota0]);
  // ---------- contorni del disegno CAD: polilinee chiuse dei layer scelti e, se serve, il contorno esterno delle loro linee
  const chiusiScelti = useMemo(() => (tipo === "dxf" && dxf ? dxf.poligoni.filter((p) => layersSel.includes(p.layer)) : []), [tipo, dxf, layersSel]);
  const contornoLinee = useMemo(() => { try { return tipo === "dxf" && dxf && layersSel.length ? dxf.contorno(layerPerContorno(layersSel)) : []; } catch { return []; } }, [tipo, dxf, layersSel]);
  // il contorno serve quando le polilinee chiuse non coprono l'edificio (muri a doppia linea, blocchi esplosi)
  const areaContorno = contornoLinee.reduce((s, p) => s + Math.abs(areaPoligono(p.punti)), 0), areaMaxChiusi = chiusiScelti.reduce((m, p) => Math.max(m, Math.abs(areaPoligono(p.punti))), 0);
  const contornoUtile = contornoLinee.length > 0 && areaMaxChiusi < areaContorno * 0.6;
  const poligoniScelti = useMemo(() => (contornoUtile && conContorno ? [...contornoLinee, ...chiusiScelti] : chiusiScelti), [contornoUtile, conContorno, contornoLinee, chiusiScelti]);
  // ---------- scala di DXF e 3D
  const dimensioniGrezze = useMemo<number[]>(() => {
    if (tipo === "dxf" && dxf) { const sel = poligoniScelti; const xs = sel.flatMap((p) => p.punti.map((q) => q[0])), ys = sel.flatMap((p) => p.punti.map((q) => q[1])); return xs.length ? [massimo(xs) - minimo(xs), massimo(ys) - minimo(ys)] : dxf.ingombro(); }
    return tipo === "3d" && corpoQ ? dimensioniCorpo(corpoQ) : [];
  }, [tipo, dxf, poligoniScelti, corpoQ]);
  const dichiarata: Unita | null = tipo === "dxf" ? dxf?.unita ?? null : tipo === "3d" && main ? unitaDichiarata3D(main.name) : null;
  const proposta: PropostaUnita | null = dimensioniGrezze.length ? proponiUnita(dimensioniGrezze, dichiarata) : null;
  const fattoreMisura = fattoreDaMisura(dimensioniGrezze[asse] ?? 0, num(reale));
  const fattore = unita === "misura" ? fattoreMisura : metriUnita(unita);
  const dimFinali = fattore ? dimensioniGrezze.map((d) => d * fattore) : [];
  const unitaMisura = fattoreMisura ? UNITA.find((u) => differenzaRelativa(u.metri, fattoreMisura) <= 0.03) : undefined;

  // ---------- analisi della pianta CAD: corpi, impianti sul tetto, lucernari e altezze dai testi
  const elementi = useMemo(() => tipo === "dxf" && dxf && fattore ? analizzaPianta(poligoniScelti, dxf.testi, fattore) : [], [tipo, dxf, poligoniScelti, fattore]);
  const elementiScelti = elementi.map((e) => { const c = scelte[e.id]; const h = c?.altezza !== undefined ? num(c.altezza) : NaN; return { ...e, ruolo: c?.ruolo ?? e.ruolo, altezza: Number.isFinite(h) && h > 0 ? h : e.altezza }; });
  const contaRuolo = (r: Ruolo) => elementiScelti.filter((e) => e.ruolo === r).length;
  // prospetto o sezione scambiati per una pianta (nome del file o contenuto)
  // ---------- altezze dai prospetti che stanno nello stesso file (file con più disegni): proposta dei corpi a quote diverse
  const [conAltezze, setConAltezze] = useState(true);
  const prospettiFile = useMemo(() => { try { return tipo === "dxf" && intero && vistaScelta !== null && fattore ? trovaProspetti(intero.tratti, intero.testi, intero.viste, vistaScelta, fattore) : []; } catch { return []; } }, [tipo, intero, vistaScelta, fattore]);
  const principale = useMemo(() => [...elementiScelti].filter((e) => e.ruolo === "corpo").sort((a, b) => b.area - a.area)[0] ?? null, [elementiScelti]);
  const altezze = useMemo<AltezzeProspetti | null>(() => { try { return prospettiFile.length && principale && fattore ? altezzeDaProspetti(principale.punti, prospettiFile, fattore) : null; } catch { return null; } }, [prospettiFile, principale?.id, principale?.punti, fattore]); // eslint-disable-line react-hooks/exhaustive-deps
  const usaAltezze = !!altezze && altezze.corpi.length > 0 && conAltezze;
  const avvisoProspetto = tipo === "dxf" && dxf && layersSel.length ? sembraProspetto(files[0]?.name ?? "", elementiScelti, dimFinali) : null;

  async function cambiaAsse(z: boolean) {
    if (!files.length) return;
    await esegui(async () => { const c = await leggiMesh(files, 1, z, escluseIfc); setVerticaleZ(z); setCorpo1(c); });
  }
  /** Rilegge l'IFC senza le classi indicate; se fallisce (non resta niente) la scelta precedente non cambia. */
  async function cambiaPartiIfc(escluse: string[]) {
    if (!files.length) return;
    await esegui(async () => { const c = await leggiMesh(files, 1, verticaleZ, escluse); setCorpo1(c); setEscluseIfc(escluse); });
  }
  // classi dell'IFC raggruppate per nome italiano (Pareti = IfcWall + IfcWallStandardCase…)
  const gruppiIfc = useMemo(() => {
    const g = new Map<string, { nome: string; classi: string[]; triangoli: number; importata: boolean }>();
    for (const c of corpo1?.classi ?? []) { const x = g.get(c.nome) ?? { nome: c.nome, classi: [], triangoli: 0, importata: false }; x.classi.push(c.classe); x.triangoli += c.triangoli; x.importata = x.importata || c.importata; g.set(c.nome, x); }
    return [...g.values()].sort((a, b) => b.triangoli - a.triangoli);
  }, [corpo1]);
  function importaCad() {
    if (!fattore) return;
    if (tipo === "dxf" && dxf) {
      const h = num(altezzaDxf), hi = num(hImpianti), hl = num(hLucernari);
      const senzaAltezza = usaAltezze ? 0 : elementiScelti.filter((e) => e.ruolo === "corpo" && !e.altezza).length;
      // con le altezze dai prospetti: il corpo principale prende la quota più bassa, le parti più alte diventano corpi in più
      // e gli impianti sul tetto appoggiano alla quota del punto in cui stanno
      const A = usaAltezze && altezze && principale ? altezze : null;
      const elementiImporta = A && principale ? elementiScelti.map((e) => (e.id === principale.id && !(num(scelte[e.id]?.altezza ?? "") > 0) ? { ...e, altezza: A.corpi[0]!.altezza } : e)) : elementiScelti;
      const daPianta = corpiDaPianta(elementiImporta, fattore, { corpo: h > 0 ? h : 0, impianto: hi > 0 ? hi : 1.5, lucernario: hl > 0 ? hl : 0.6 }).map((c) => {
        if (!A || !(c.quotaBase > 0)) return c;
        const q = A.quotaIn(c.impronta.reduce((s, p) => s + p[0], 0) / c.impronta.length / fattore, c.impronta.reduce((s, p) => s + p[1], 0) / c.impronta.length / fattore);
        return q !== null && q > 0 ? { ...c, quotaBase: q } : c;
      });
      const alti = A ? A.corpi.slice(1).map((c, i) => ({ nome: `Corpo alto ${i + 1} (dai prospetti)`, impronta: c.impronta.map((p) => [p[0] * fattore, p[1] * fattore] as [number, number]), quotaBase: 0, altezzaGronda: c.altezza, tipoTetto: "piano" as const, altezzaColmo: c.altezza, ruolo: "edificio" as const })) : [];
      // dalle sezioni: volume più alto (la zona chiusa dai muri nella pianta) e parapetto o pannelli sul bordo (verificati sulla pianta)
      const extra: { nome: string; impronta: [number, number][]; quotaBase: number; altezzaGronda: number; tipoTetto: "piano"; altezzaColmo: number; ruolo: "edificio" | "parapetto" }[] = [];
      let notaSez = "";
      const principale0 = daPianta.filter((c) => c.ruolo === "edificio").sort((a, b) => areaPoligono(b.impronta) - areaPoligono(a.impronta))[0];
      if (coperturaSez && principale0 && !A) {
        const aP = areaPoligono(principale0.impronta), dentro = (x: number, y: number, p: [number, number][]) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i]!, [xj, yj] = p[j]!; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d; } return d; };
        const centro = (p: [number, number][]) => [p.reduce((t, q) => t + q[0], 0) / p.length, p.reduce((t, q) => t + q[1], 0) / p.length] as const;
        const qSup = coperturaSez.superiori[0];
        if (qSup !== undefined) {
          const muri = [...dxf.tratti, ...dxf.poligoni].filter((p) => /wall|mur[oi]|paret/i.test(p.layer) && !/curtain/i.test(p.layer));
          const zone = muri.length ? contornoEsterno(muri, { regioni: true, areaMinima: 0.02 }).map((z) => z.map((q) => [q[0] * fattore, q[1] * fattore] as [number, number])) : [];
          const alta = zone.find((z) => { const a = areaPoligono(z), c = centro(z); return a > aP * 0.05 && a < aP * 0.85 && dentro(c[0], c[1], principale0.impronta); });
          if (alta) {
            extra.push({ nome: "Volume alto (dalle sezioni)", impronta: alta, quotaBase: 0, altezzaGronda: qSup, tipoTetto: "piano" as const, altezzaColmo: qSup, ruolo: "edificio" as const });
            for (const c of daPianta) if (c.ruolo !== "edificio") { const k = centro(c.impronta); if (dentro(k[0], k[1], alta)) c.quotaBase = qSup; }
            notaSez += ` Volume più alto a ${fmt(qSup, 1)} m (${fmt(areaPoligono(alta), 0)} m², dalla zona chiusa dai muri nella pianta): gli impianti che ci stanno sopra appoggiano lì.`;
          } else notaSez += ` Nelle sezioni c'è un volume più alto a ${fmt(qSup, 1)} m, ma nella pianta non ho trovato la sua zona chiusa dai muri: aggiungilo in Edificio 3D.`;
        }
        if (coperturaSez.bordo !== null && conParapetto) {
          const tuttiM = [...dxf.tratti, ...dxf.poligoni].map((e) => ({ ...e, punti: e.punti.map((q) => [q[0] * fattore, q[1] * fattore] as [number, number]) }));
          const par = parapettoDaPianta(principale0.impronta, tuttiM, coperturaSez.tetto, coperturaSez.bordo - coperturaSez.tetto);
          if (par.tratti.length && daPianta.length + extra.length + par.tratti.length <= 190) {
            extra.push(...par.tratti);
            notaSez += ` Parapetto / pannelli sul bordo: ${fmt(coperturaSez.bordo - coperturaSez.tetto, 2)} m sopra la copertura (dalle sezioni), spessore ${fmt(par.spessore, 2)} m, ${par.tuttoIlBordo ? "su tutto il perimetro (nella pianta non ho trovato muri o pannelli lungo il bordo: controlla)" : `su ${fmt(par.lunghezza, 0)} m dei ${fmt(par.perimetro, 0)} m di bordo, dove la pianta ha muri o pannelli`}.`;
          }
        }
        if (coperturaSez.cima > coperturaSez.tetto + 2) notaSez += ` Il punto più alto delle sezioni è a ${fmt(coperturaSez.cima, 1)} m (camini, impianti): se servono aggiungili con «Elemento sul tetto».`;
      }
      const corpi = [...daPianta, ...alti, ...extra].map((c) => corpoSchema.parse({ id: crypto.randomUUID(), ...c }));
      if (!corpi.length) { setErrore(elementi.length ? "Niente da importare: tutti i contorni sono su «Non importare». Sono troppo piccoli per essere edifici (probabile prospetto o sezione). Se uno è davvero un corpo, sceglilo nella tabella." : "Nei layer scelti non ci sono polilinee chiuse da importare: scegli i layer con il contorno delle coperture."); return; }
      const parti = ([["corpo", "corpo", "corpi"], ["impianto", "impianto sul tetto", "impianti sul tetto"], ["lucernario", "lucernario", "lucernari"]] as const).map(([r, uno, piu]) => [contaRuolo(r), uno, piu] as const).filter(([n]) => n > 0).map(([n, uno, piu]) => `${n} ${n === 1 ? uno : piu}`);
      const dettagli = elementi.filter((e) => e.motivo === "dettagli").length, troppi = elementi.filter((e) => e.motivo === "troppi").length;
      const scarti = dettagli || troppi ? ` Non importati ${[dettagli ? `${dettagli} contorni piccoli dei layer di dettaglio (${[...new Set(elementi.filter((e) => e.motivo === "dettagli").map((e) => e.layer))].join(", ")})` : "", troppi ? `${troppi} impianti più piccoli oltre i ${MAX_IMPIANTI} più grandi` : ""].filter(Boolean).join(" e ")}: se servono, sceglili a mano nella tabella.` : "";
      onImporta({ corpi }); setFatto(`Importati ${parti.join(", ")} dai layer ${layersSel.join(", ")}${senzaAltezza && !(h > 0) ? `: l'altezza di ${senzaAltezza === 1 ? "un corpo" : `${senzaAltezza} corpi`} si imposta in Edificio 3D` : ". Le altezze si possono correggere in Edificio 3D"}.${notaSez}${scarti}`); setAltezzaDxf(""); azzera();
    } else if (tipo === "3d" && corpoQ) {
      onImporta({ corpi: [scalaCorpo(corpoQ, fattore)] }); setFatto(`Modello importato: ${descriviDimensioni(dimFinali)}.`); azzera();
    }
  }

  // ---------- PDF e immagini: scala da disegno o da misura nota, poi si ricalca l'impronta
  const mPerPxScala = tipo === "pdf" && piano?.ptPerPx && rapporto ? piano.ptPerPx * metriPerPuntoPdf(rapporto) : null;
  const pxCal = cal.length === 2 ? distanza2(cal[0] as P2, cal[1] as P2) : 0;
  const mPerPxMisura = fattoreDaMisura(pxCal, num(calReale));
  const rapportoMisurato = mPerPxMisura && piano?.ptPerPx ? mPerPxMisura / (piano.ptPerPx * metriPerPuntoPdf(1)) : null;
  const scartoScale = mPerPxScala && mPerPxMisura ? differenzaRelativa(mPerPxScala, mPerPxMisura) : null;
  const mPerPx = mPerPxMisura ?? mPerPxScala; // la misura nota, se c'è, è la più affidabile
  const improntaM: P2[] = mPerPx && poli.length >= 3 ? (() => {
    const pts = poli.map(([x, y]) => [x * mPerPx, -y * mPerPx] as P2);
    const mx = minimo(pts.map((p) => p[0])), my = minimo(pts.map((p) => p[1]));
    return pts.map((p) => [p[0] - mx, p[1] - my] as P2);
  })() : [];
  const dimPiano = improntaM.length ? [massimo(improntaM.map((p) => p[0])), massimo(improntaM.map((p) => p[1]))] : [];
  const area = improntaM.length ? Math.abs(improntaM.reduce((s, p, i) => { const q = improntaM[(i + 1) % improntaM.length] as P2; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2 : 0;

  function punto(ev: ReactMouseEvent<SVGSVGElement>): P2 | null {
    const svg = svgRef.current; const m = svg?.getScreenCTM(); if (!svg || !m) return null;
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const p = pt.matrixTransform(m.inverse());
    return [p.x, p.y];
  }
  function clic(ev: ReactMouseEvent<SVGSVGElement>) {
    const p = punto(ev); if (!p) return;
    if (modo === "calibra") setCal((c) => (c.length >= 2 ? [p] : [...c, p]));
    else setPoli((c) => [...c, p]);
  }
  function importaPiano() {
    const h = num(altezza);
    if (improntaM.length < 3 || !(h > 0)) return;
    const corpo = corpoSchema.parse({ id: crypto.randomUUID(), nome: (main?.name ?? "Pianta").replace(/\.[^.]+$/, ""), impronta: improntaM, quotaBase: 0, altezzaGronda: h, tipoTetto: "piano", altezzaColmo: h });
    onImporta({ corpi: [corpo] }); setFatto(`Corpo importato dalla pianta: ${descriviDimensioni(dimPiano)}, ${fmt(area, 1)} m², altezza ${fmt(h)} m.`);
    setPoli([]); setAltezza("");
  }
  const r = piano ? Math.max(piano.larghezzaPx, piano.altezzaPx) / 300 : 1; // raggio dei punti proporzionato all'immagine

  function importaLps() {
    if (!lps) return;
    if (lps.corpi.length) onImporta({ corpi: lps.corpi });
    const e = leggiEsteso();
    aggiornaEsteso({ aste: [...e.aste, ...lps.aste], conduttori: [...e.conduttori, ...lps.conduttori], picchetti: [...e.picchetti, ...lps.picchetti] });
    setFatto(`Importati dal file IFC: ${lps.corpi.length} corpi, ${lps.aste.length} aste, ${lps.conduttori.length} conduttori, ${lps.picchetti.length} picchetti (aggiunti a quelli già presenti).`); azzera();
  }
  // trascina e rilascia: sul riquadro e, se richiesto, in tutta la pagina
  useEffect(() => {
    if (!paginaIntera) return;
    const sopra = (ev: DragEvent) => { if (ev.dataTransfer?.types.includes("Files")) { ev.preventDefault(); setTrascina(true); } };
    const via = (ev: DragEvent) => { if (!ev.relatedTarget) setTrascina(false); };
    const lascia = (ev: DragEvent) => { if (!ev.dataTransfer?.files.length) return; ev.preventDefault(); setTrascina(false); void scegli([...ev.dataTransfer.files]); };
    document.addEventListener("dragover", sopra); document.addEventListener("dragleave", via); document.addEventListener("drop", lascia);
    return () => { document.removeEventListener("dragover", sopra); document.removeEventListener("dragleave", via); document.removeEventListener("drop", lascia); };
  });
  return (
    <div className="space-y-4">
      {!senzaZona && <>
      <p className="text-sm text-muted-foreground">
        Carica un disegno o un modello: <strong>DWG, DXF</strong>, <strong>PDF</strong>, immagini di pianta (PNG, JPG), <strong>OBJ, STL, PLY, GLB/GLTF, FBX, IFC, STEP, IGES</strong>.
        Prima di importare l'app controlla la scala, ti propone quella più realistica e ti chiede di confermarla.
      </p>
      <label onDragOver={(e) => { e.preventDefault(); setTrascina(true); }} onDragLeave={() => setTrascina(false)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setTrascina(false); const l = [...e.dataTransfer.files]; if (l.length) void scegli(l); }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm transition-colors ${trascina ? "border-primary bg-primary/10" : "border-input bg-card hover:border-primary"}`}>
        <span className="text-base font-semibold">{busy ? "Lettura in corso…" : trascina ? "Rilascia qui il file" : "Trascina qui il file oppure clicca per sceglierlo"}</span>
        <span className="text-xs text-muted-foreground">DWG, DXF, PDF, PNG/JPG, OBJ, STL, PLY, GLB/GLTF, FBX, IFC, STEP, IGES{paginaIntera ? " · puoi rilasciarlo in qualsiasi punto della pagina" : ""}</span>
        <input type="file" className="sr-only" multiple accept={ACCETTA} disabled={busy} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length) void scegli(l); }} />
      </label>
      </>}
      {main && <span className="ml-3 text-sm text-muted-foreground">{main.name}{files.length > 1 ? ` + ${files.length - 1} file collegati` : ""}</span>}
      {attesa && <p role="status" className="border-l-4 border-primary pl-3 text-sm font-semibold">{attesa}</p>}
      {errore && <p role="alert" className="border-l-4 border-destructive pl-3 text-sm text-destructive">{errore}</p>}
      {fatto && <p role="status" className="border-l-4 border-accent pl-3 text-sm">{fatto}</p>}
      {ruoli.length > 1 && tipo === "dxf" && <div role="status" className="rounded-md border-l-4 border-primary bg-muted px-3 py-2 text-sm">
        <p className="font-semibold">Che cosa sto usando ({ruoli.length} disegni insieme)</p>
        <p className="mt-1"><b>Pianta delle coperture:</b> {ruoli.filter((x) => x.pianta).map((x) => x.nome).join(", ")} – da qui prendo i contorni dei corpi (l'ho scelta da sola: se non è quella giusta toccane un'altra nell'anteprima).</p>
        <p className="mt-1"><b>Prospetti e sezioni:</b> {ruoli.filter((x) => !x.pianta).map((x) => x.nome).join(", ")} – da qui prendo le altezze.</p>
        {altezzeSezioni.length > 0 && !coperturaSez && <p className="mt-1"><b>Altezze trovate nelle sezioni:</b> {altezzeSezioni.map((h) => `${h.toFixed(1).replace(".", ",")} m`).join(", ")}. Ho messo la più alta, {altezzaDxf || "—"} m, come altezza di gronda predefinita: cambiala qui sotto se serve; le parti più basse si correggono poi in Edificio 3D.</p>}
        {coperturaSez && <div className="mt-1"><p><b>Dalle sezioni:</b> copertura a {fmt(coperturaSez.tetto, 1)} m{coperturaSez.bordo !== null ? `, parapetto o pannelli sul bordo fino a ${fmt(coperturaSez.bordo, 1)} m (${fmt(coperturaSez.bordo - coperturaSez.tetto, 2)} m sopra la copertura)` : ""}{coperturaSez.superiori.length ? `, volume più alto a ${coperturaSez.superiori.map((q) => fmt(q, 1)).join(" / ")} m` : ""}; punto più alto {fmt(coperturaSez.cima, 1)} m (camini e impianti, non la copertura). Ho messo la copertura, {altezzaDxf || "—"} m, come altezza predefinita: dove stanno parapetto e volume alto lo verifico sulla pianta quando importi.</p>
          {coperturaSez.bordo !== null && <label className="mt-1 flex items-center gap-2"><input type="checkbox" checked={conParapetto} onChange={(e) => setConParapetto(e.target.checked)} />Aggiungi il parapetto / i pannelli sul bordo dove la pianta ha muri o pannelli</label>}</div>}
        <p className="mt-1 text-muted-foreground">Controlla scala e layer qui sotto e premi «Importa con questa scala»: l'edificio completo si apre in Edificio 3D.</p>
      </div>}
      {tipo === "dxf" && intero && <ScegliVista lettura={intero} scelta={vistaScelta} conScelta={!!dxf} occupato={busy} onScegli={scegliVista} />}
      {tipo === "dxf" && dxf?.approssimato && <p className="border-l-4 border-amber-500 pl-3 text-sm">Nel disegno non ci sono contorni chiusi: ho usato il contorno esterno delle linee di ogni layer. Scegli il layer dell'edificio, controlla l'impronta nell'anteprima e correggila dopo in Edificio 3D se serve.</p>}
      {lps && <section className="rounded-md border border-primary p-4" aria-labelledby="h-ifc-lps">
        <h3 id="h-ifc-lps" className="font-display text-lg font-semibold">File IFC di Progettazione LPS</h3>
        <p className="mt-1 text-sm">Contiene {lps.corpi.length} corpi dell'edificio, {lps.aste.length} aste, {lps.conduttori.length} conduttori e {lps.picchetti.length} picchetti, con codici OBO, materiali e sezioni. Vengono aggiunti al progetto (quello che c'è già resta).</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button onClick={importaLps}>Importa nel progetto</Button><Button variant="outline" onClick={azzera}>Annulla</Button></div>
      </section>}

      {(tipo === "dxf" || tipo === "3d") && proposta && (
        <section className="rounded-md border border-border p-4" aria-labelledby="h-scala">
          <h3 id="h-scala" className="font-display text-lg font-semibold">1. Verifica la scala</h3>
          <p className={`mt-2 border-l-4 pl-3 text-sm ${proposta.dichiarataSospetta ? "border-destructive" : "border-accent"}`}>{proposta.motivo}</p>
          {tipo === "dxf" && dxf && dxf.layers.length > 1 && (
            <fieldset className="mt-3">
              <legend className="text-sm font-medium">Layer da importare (tra parentesi le polilinee chiuse)</legend>
              <div className="mt-1 flex flex-wrap gap-2 text-sm">
                <button type="button" className="rounded-[4px] border border-border px-2 py-0.5 hover:border-primary hover:text-primary" onClick={() => { setScelte({}); setLayersSel([...dxf.layers]); }}>Seleziona tutti</button>
                <button type="button" className="rounded-[4px] border border-border px-2 py-0.5 hover:border-primary hover:text-primary" onClick={() => { setScelte({}); setLayersSel([]); }}>Deseleziona tutti</button>
                <span className="text-muted-foreground">{layersSel.length} di {dxf.layers.length} scelti</span>
              </div>
              <div className="mt-1 flex max-h-40 flex-wrap gap-x-4 gap-y-1 overflow-y-auto text-sm">
                {dxf.layers.map((l) => { const n = dxf.poligoni.filter((p) => p.layer === l).length; return (
                  <label key={l} className={`inline-flex items-center gap-1.5 ${n ? "" : "text-muted-foreground"}`}>
                    <input type="checkbox" checked={layersSel.includes(l)} onChange={(e) => { setScelte({}); setLayersSel((v) => e.target.checked ? [...v, l] : v.filter((x) => x !== l)); }} />{l} <span className="text-xs text-muted-foreground">({n})</span>
                  </label>); })}
              </div>
              {contornoUtile && <label className="mt-2 flex items-start gap-2 border-l-4 border-accent pl-3 text-sm">
                <input type="checkbox" className="mt-1" checked={conContorno} onChange={(e) => { setScelte({}); setConContorno(e.target.checked); }} />
                <span><b>Usa il contorno esterno delle linee</b> dei layer scelti come impronta dell'edificio ({contornoLinee.length === 1 ? "un contorno" : `${contornoLinee.length} contorni`}). Serve quando i muri sono disegnati a linee e non c'è una polilinea chiusa. È una proposta: controllala nell'anteprima; i cortili interni restano dentro l'impronta.</span>
              </label>}
            </fieldset>
          )}
          {tipo === "dxf" && altezze && <RiquadroAltezze a={altezze} attive={conAltezze} onAttive={setConAltezze} fattore={fattore ?? 1} />}
          {tipo === "dxf" && (
            <div className="mt-3 grid max-w-xl gap-3 sm:grid-cols-3">
              <Campo etichetta="Altezza di gronda predefinita (m)"><input className={inputCls} inputMode="decimal" placeholder="es. 9 (il DXF è solo in pianta)" value={altezzaDxf} onChange={(e) => setAltezzaDxf(e.target.value)} /></Campo>
              <Campo etichetta="Impianti sul tetto (m sopra il tetto)"><input className={inputCls} inputMode="decimal" value={hImpianti} onChange={(e) => setHImpianti(e.target.value)} /></Campo>
              <Campo etichetta="Lucernari (m sopra il tetto)"><input className={inputCls} inputMode="decimal" value={hLucernari} onChange={(e) => setHLucernari(e.target.value)} /></Campo>
            </div>
          )}
          {tipo === "3d" && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span>Asse verticale del modello:</span>
              <Button size="sm" variant={verticaleZ ? "outline" : "default"} disabled={busy} onClick={() => void cambiaAsse(false)}>Y (OBJ, glTF, IFC)</Button>
              <Button size="sm" variant={verticaleZ ? "default" : "outline"} disabled={busy} onClick={() => void cambiaAsse(true)}>Z (STEP, IGES, STL)</Button>
              <span className="text-xs text-muted-foreground">Se l'edificio risulta "sdraiato" (altezza più grande della pianta), prova l'altro asse.</span>
            </div>
          )}
          {tipo === "3d" && corpo1 && gruppiIfc.length > 1 && (
            <div className="mt-3 rounded-md border p-3 text-sm">
              <p className="font-semibold">Parti del modello IFC</p>
              <p className="text-xs text-muted-foreground">Togli quello che non fa parte dell'edificio da proteggere (terreno, arredi, fondazioni): impronta e altezze si ricalcolano. «Solo involucro» lo fa da solo e tiene tetti, pareti, parapetti e impianti (quelli sul tetto vanno protetti).</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy || !(corpo1.classi ?? []).some((c) => fuoriInvolucro(c.classe) && c.importata)} title="Toglie terreno, arredi, locali, fondazioni e armature" onClick={() => void cambiaPartiIfc([...new Set([...escluseIfc, ...(corpo1.classi ?? []).filter((c) => fuoriInvolucro(c.classe)).map((c) => c.classe)])])}>Solo involucro</Button>
                <Button size="sm" variant="outline" disabled={busy || !escluseIfc.length} onClick={() => void cambiaPartiIfc([])}>Tutto il modello</Button>
              </div>
              <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {gruppiIfc.map((g) => (
                  <li key={g.nome}><label className="flex items-center gap-2"><input type="checkbox" className="size-4" checked={g.importata} disabled={busy}
                    onChange={(e) => void cambiaPartiIfc(e.target.checked ? escluseIfc.filter((c) => !g.classi.includes(c)) : [...new Set([...escluseIfc, ...g.classi])])} />
                    <span className="min-w-0 flex-1">{g.nome}</span><span className="text-xs text-muted-foreground">{g.triangoli.toLocaleString("it-IT")} facce</span></label></li>
                ))}
              </ul>
              {busy && <p className="mt-2 text-xs text-muted-foreground">Rileggo il modello…</p>}
            </div>
          )}
          {tipo === "3d" && corpo1 && (
            <div className="mt-3 rounded-md border p-3 text-sm">
              <p className="font-medium">Quota 0 (piano di campagna)</p>
              <p className="text-xs text-muted-foreground">Le altezze si misurano da qui; fondazioni, pali e interrati sotto la quota 0 vengono tolti.{corpo1.livelli?.length ? " Proposto il piano dell'IFC con quota di progetto più vicina a 0." : ""}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <select aria-label="Quota 0" className={inputCls} value={quotaSel} onChange={(e) => setQuotaSel(e.target.value)}>
                  <option value="auto">{corpo1.livelli?.length ? "Piano terra proposto" : "Punto più basso del modello"}</option>
                  {corpo1.livelli?.length ? <option value="min">Punto più basso del modello (fondazioni comprese)</option> : null}
                  {(corpo1.livelli ?? []).map((l, i) => <option key={i} value={`l${i}`}>{l.nome}{Number.isFinite(l.quota) ? ` · quota ${fmt(l.quota)}` : ""} · {fmt(l.z)} sopra il punto più basso</option>)}
                  <option value="man">Spostamento a mano rispetto alla proposta</option>
                </select>
                {quotaSel === "man" && <input aria-label="Spostamento della quota 0" className={inputCls} inputMode="decimal" placeholder="es. -0,5 o 1,2 (unità del file)" value={quotaMan} onChange={(e) => setQuotaMan(e.target.value)} />}
              </div>
              <p className="mt-2">Quota 0 a {fmt(quota0)} dal punto più basso: altezza dell'edificio {fmt(corpoQ?.altezzaGronda ?? 0)} (unità del file){corpo1.altezzaGronda !== corpoQ?.altezzaGronda ? `, prima ${fmt(corpo1.altezzaGronda)}` : ""}.</p>
            </div>
          )}
          <fieldset className="mt-3">
            <legend className="text-sm font-medium">Unità del file</legend>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead><tr className="border-b text-left"><th className="p-2"></th><th className="p-2">Unità</th><th className="p-2">L'edificio misurerebbe</th><th className="p-2">Esito</th></tr></thead>
                <tbody>
                  {proposta.candidati.map((c) => (
                    <tr key={c.unita} className="border-b">
                      <td className="p-2"><input type="radio" name="unita" aria-label={nomeUnita(c.unita)} checked={unita === c.unita} onChange={() => setUnita(c.unita)} /></td>
                      <td className="p-2">{nomeUnita(c.unita)}{c.unita === proposta.consigliata && <strong className="ml-2 text-accent">consigliata</strong>}{c.unita === proposta.dichiarata && <span className="ml-2 text-xs text-muted-foreground">(indicata nel file)</span>}</td>
                      <td className="p-2 font-mono">{descriviDimensioni(c.dimensioniM)}</td>
                      <td className="p-2">{c.plausibile ? "realistico" : <span className="text-destructive">non realistico</span>}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="p-2 align-top"><input type="radio" name="unita" aria-label="Da una misura nota" checked={unita === "misura"} onChange={() => setUnita("misura")} /></td>
                    <td className="p-2" colSpan={3}>
                      <span className="font-medium">Da una misura nota</span> (la verifica più sicura)
                      <div className="mt-2 flex flex-wrap items-end gap-2">
                        <select aria-label="Quale misura" className={`${inputCls} max-w-[220px]`} value={asse} onChange={(e) => { setAsse(Number(e.target.value) as 0 | 1 | 2); setUnita("misura"); }}>
                          <option value={0}>Lunghezza totale (X)</option><option value={1}>Larghezza totale (Y)</option>{tipo === "3d" && <option value={2}>Altezza totale</option>}
                        </select>
                        <input aria-label="Misura reale in metri" className={`${inputCls} max-w-[160px]`} inputMode="decimal" placeholder="metri reali" value={reale} onChange={(e) => { setReale(e.target.value); setUnita("misura"); }} />
                        <span className="pb-2 text-xs text-muted-foreground">nel file vale {fmt(dimensioniGrezze[asse] ?? 0, 3)} unità</span>
                      </div>
                      {fattoreMisura && <p className="mt-1 text-xs">Fattore ricavato: 1 unità = {fmt(fattoreMisura, 6)} m{unitaMisura ? ` → corrisponde ai ${unitaMisura.nome}` : " → nessuna unità standard: il file potrebbe essere stato scalato"}.</p>}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </fieldset>
          {avvisoProspetto && <p role="alert" className="mt-4 rounded-md border-l-4 border-[#f39b00] bg-[#fff4e0] p-3 text-sm text-[#5c3b00] dark:bg-[#3a2a08] dark:text-[#ffd9a0]">{avvisoProspetto}</p>}
          <h3 className="mt-4 font-display text-lg font-semibold">2. Controlla e importa</h3>
          {fattore ? (
            <p className="mt-1 text-sm">Dimensioni dopo l'importazione: <strong className="font-mono">{descriviDimensioni(dimFinali)}</strong>
              {!plausibile(dimFinali) && <span className="ml-2 text-destructive">— non sembrano quelle di un edificio: controlla l'unità.</span>}</p>
          ) : <p className="mt-1 text-sm text-muted-foreground">Scrivi la misura reale per calcolare la scala.</p>}
          {tipo === "dxf" && elementiScelti.length > 0 && <AnteprimaPianta elementi={elementiScelti} onRuolo={(id, ruolo) => setScelte((v) => ({ ...v, [id]: { ...v[id], ruolo } }))} onAltezza={(id, altezza) => setScelte((v) => ({ ...v, [id]: { ...v[id], altezza } }))} />}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={!fattore || busy} onClick={importaCad}>Importa con questa scala</Button>
            <Button variant="outline" onClick={azzera}>Annulla</Button>
          </div>
        </section>
      )}

      {(tipo === "pdf" || tipo === "img") && piano && (
        <section className="rounded-md border border-border p-4" aria-labelledby="h-piano">
          <h3 id="h-piano" className="font-display text-lg font-semibold">1. Scala del disegno</h3>
          {tipo === "pdf" && (
            <div className="mt-2 space-y-2 text-sm">
              <p>Pagina {piano.pagina} di {piano.pagine}{piano.formatoMm ? `, formato ${piano.formatoMm[0]} × ${piano.formatoMm[1]} mm` : ""}.
                {piano.scalaTesto ? <> Sul disegno è scritto <strong>1:{piano.scalaTesto}</strong>.</> : <> Sul disegno non ho trovato la scala scritta.</>}</p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="max-w-[200px]"><Campo etichetta="Scala del disegno">
                  <select className={inputCls} value={rapporto ?? ""} onChange={(e) => setRapporto(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">Non nota</option>
                    {[...new Set([...(piano.scalaTesto ? [piano.scalaTesto] : []), ...SCALE_COMUNI])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>1:{s}{s === piano.scalaTesto ? " (sul disegno)" : ""}</option>)}
                  </select>
                </Campo></div>
                {piano.pagine > 1 && <div className="max-w-[140px]"><Campo etichetta="Pagina">
                  <select className={inputCls} value={piano.pagina} onChange={(e) => { const n = Number(e.target.value); if (main) void esegui(async () => { const p = await leggiPdf(main, n); setPiano(p); setRapporto(p.scalaTesto); setCal([]); setPoli([]); }); }}>
                    {Array.from({ length: piano.pagine }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                  </select>
                </Campo></div>}
              </div>
            </div>
          )}
          <p className="mt-2 text-sm">
            <strong>Verifica con una misura nota</strong>{tipo === "img" ? " (necessaria per le immagini)" : " (consigliata: un PDF stampato ridotto, ad esempio da A3 ad A4, cambia la scala)"}:
            scegli "Misura nota", tocca i due estremi di una quota nota sul disegno e scrivi la lunghezza reale.
          </p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Button size="sm" variant={modo === "calibra" ? "default" : "outline"} onClick={() => setModo("calibra")}>Misura nota</Button>
            <Button size="sm" variant={modo === "traccia" ? "default" : "outline"} onClick={() => setModo("traccia")}>Ricalca l'impronta</Button>
            <input aria-label="Lunghezza reale della misura in metri" className={`${inputCls} max-w-[170px]`} inputMode="decimal" placeholder="lunghezza reale (m)" value={calReale} onChange={(e) => setCalReale(e.target.value)} />
            <span className="pb-2 text-xs text-muted-foreground">{cal.length < 2 ? `Punti misura: ${cal.length} di 2` : "Misura presa"}</span>
            <span className="ml-auto flex gap-1">
              <Button size="sm" variant="outline" aria-label="Riduci" onClick={() => setZoom((z) => Math.max(1, z / 1.5))}>−</Button>
              <Button size="sm" variant="outline" aria-label="Ingrandisci" onClick={() => setZoom((z) => Math.min(8, z * 1.5))}>+</Button>
            </span>
          </div>
          {(mPerPxMisura || mPerPxScala) && (
            <div className="mt-2 space-y-1 text-sm">
              {scartoScale !== null && scartoScale > 0.03 && (
                <p className="border-l-4 border-destructive pl-3">La misura nota non corrisponde alla scala 1:{rapporto} (differenza {fmt(scartoScale * 100, 0)}%): il PDF potrebbe essere stato stampato o salvato ridotto.
                  Uso la misura nota{rapportoMisurato ? `, che corrisponde a circa 1:${fmt(rapportoMisurato, 0)}${scalaComuneVicina(rapportoMisurato) ? ` (scala normale 1:${scalaComuneVicina(rapportoMisurato)})` : ""}` : ""}.</p>
              )}
              {scartoScale !== null && scartoScale <= 0.03 && <p className="border-l-4 border-accent pl-3">La misura nota conferma la scala 1:{rapporto} (differenza {fmt(scartoScale * 100, 1)}%).</p>}
              {scartoScale === null && mPerPxScala && !mPerPxMisura && <p className="border-l-4 border-accent pl-3">Uso la scala 1:{rapporto}. Ti consiglio di confermarla con una misura nota.</p>}
              {scartoScale === null && mPerPxMisura && <p className="border-l-4 border-accent pl-3">Scala ricavata dalla misura nota{rapportoMisurato ? `: circa 1:${fmt(rapportoMisurato, 0)}` : ""}.</p>}
            </div>
          )}
          <div className="mt-3 max-h-[70vh] overflow-auto rounded border border-border bg-white" style={{ touchAction: "pan-x pan-y" }}>
            <svg ref={svgRef} viewBox={`0 0 ${piano.larghezzaPx} ${piano.altezzaPx}`} style={{ width: `${zoom * 100}%`, height: "auto", display: "block", cursor: "crosshair" }}
              role="img" aria-label="Disegno importato: tocca per misurare o ricalcare" onClick={clic}>
              <image href={piano.immagine} x={0} y={0} width={piano.larghezzaPx} height={piano.altezzaPx} />
              {cal.map((p, i) => <circle key={`c${i}`} cx={p[0]} cy={p[1]} r={r} fill="#0ea5e9" />)}
              {cal.length === 2 && <line x1={cal[0]?.[0]} y1={cal[0]?.[1]} x2={cal[1]?.[0]} y2={cal[1]?.[1]} stroke="#0ea5e9" strokeWidth={r / 2} />}
              {poli.length > 1 && <polygon points={poli.map((p) => p.join(",")).join(" ")} fill="rgba(243,155,0,.25)" stroke="#f39b00" strokeWidth={r / 2} />}
              {poli.map((p, i) => <circle key={`p${i}`} cx={p[0]} cy={p[1]} r={r} fill={i === 0 ? "#c2410c" : "#f39b00"} />)}
            </svg>
          </div>
          <h3 className="mt-4 font-display text-lg font-semibold">2. Ricalca l'impronta e importa</h3>
          <p className="text-sm text-muted-foreground">Scegli "Ricalca l'impronta" e tocca gli spigoli dell'edificio uno dopo l'altro: il poligono si chiude da solo.</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Button size="sm" variant="outline" disabled={!poli.length} onClick={() => setPoli((p) => p.slice(0, -1))}>Togli l'ultimo punto</Button>
            <Button size="sm" variant="outline" disabled={!poli.length} onClick={() => setPoli([])}>Ricomincia</Button>
            <div className="max-w-[180px]"><Campo etichetta="Altezza di gronda (m)"><input className={inputCls} inputMode="decimal" value={altezza} onChange={(e) => setAltezza(e.target.value)} placeholder="es. 9" /></Campo></div>
          </div>
          {improntaM.length > 0 && (
            <p className="mt-2 text-sm">Impronta: <strong className="font-mono">{descriviDimensioni(dimPiano)}</strong>, {fmt(area, 1)} m²
              {!plausibile(dimPiano) && <span className="ml-2 text-destructive">— non sembrano le dimensioni di un edificio: controlla la scala.</span>}</p>
          )}
          {!mPerPx && <p className="mt-2 text-sm text-destructive">Manca la scala: scegli la scala del disegno o prendi una misura nota.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={improntaM.length < 3 || !(num(altezza) > 0)} onClick={importaPiano}>Importa il corpo</Button>
            <Button variant="outline" onClick={azzera}>Chiudi il disegno</Button>
          </div>
        </section>
      )}
    </div>
  );
}

const COLORI: Record<Ruolo, string> = { corpo: "#41525D", impianto: "#F39B00", lucernario: "#0ea5e9", ignora: "#c5d9de" };
const NOMI_RUOLO: Record<Ruolo, string> = { corpo: "Corpo", impianto: "Impianto sul tetto", lucernario: "Lucernario", ignora: "Non importare" };
type ElementoVista = ReturnType<typeof analizzaPianta>[number];

/** Riga della tabella dei contorni: memorizzata, così passare con il mouse non ridisegna migliaia di righe. */
const RigaContorno = memo(function RigaContorno({ e, n, acceso, righeRef, onAcceso, onRuolo, onAltezza }: { e: ElementoVista; n: number; acceso: boolean; righeRef: MutableRefObject<Map<number, HTMLTableRowElement>>; onAcceso: (id: number) => void; onRuolo: (id: number, r: Ruolo) => void; onAltezza: (id: number, h: string) => void }) {
  return <tr ref={(el) => { if (el) righeRef.current.set(e.id, el); else righeRef.current.delete(e.id); }} className={`border-b ${acceso ? "bg-accent/30" : ""}`} onMouseEnter={() => onAcceso(e.id)}>
    <td className="p-1.5 font-semibold" style={{ color: COLORI[e.ruolo] }}>{n}</td>
    <td className="p-1.5"><select aria-label={`Ruolo del contorno ${n}`} className="h-8 rounded border border-input bg-background px-1 text-sm" value={e.ruolo} onFocus={() => onAcceso(e.id)} onChange={(ev) => onRuolo(e.id, ev.target.value as Ruolo)}>{(Object.keys(NOMI_RUOLO) as Ruolo[]).map((r) => <option key={r} value={r}>{NOMI_RUOLO[r]}</option>)}</select></td>
    <td className="p-1.5"><input aria-label={`Altezza del contorno ${n}`} className="h-8 w-20 rounded border border-input bg-background px-1 text-sm" inputMode="decimal" placeholder="predef." defaultValue={e.altezza ? String(e.altezza).replace(".", ",") : ""} disabled={e.ruolo === "ignora"} onFocus={() => onAcceso(e.id)} onChange={(ev) => onAltezza(e.id, ev.target.value)} /></td>
    <td className="p-1.5 font-mono text-xs">{fmt(e.area, 1)} m²</td>
    <td className="max-w-[180px] truncate p-1.5 text-xs text-muted-foreground" title={`${e.layer}${e.testo ? ` · ${e.testo}` : ""}`}>{e.layer}{e.testo ? ` · ${e.testo}` : ""}</td>
  </tr>;
});

/** Pianta letta dal CAD: ogni contorno con il suo ruolo (colore e numero) e la tabella per cambiarlo e scrivere l'altezza. */
function AnteprimaPianta({ elementi, onRuolo, onAltezza }: { elementi: ElementoVista[]; onRuolo: (id: number, r: Ruolo) => void; onAltezza: (id: number, h: string) => void }) {
  const { x0, x1, y0, y1 } = useMemo(() => { const xs = elementi.flatMap((e) => e.punti.map((p) => p[0])), ys = elementi.flatMap((e) => e.punti.map((p) => p[1])); return { x0: minimo(xs), x1: massimo(xs), y0: minimo(ys), y1: massimo(ys) }; }, [elementi]);
  const w = x1 - x0 || 1, h = y1 - y0 || 1, m = Math.max(w, h) * 0.04;
  const vista = useMemo(() => [...elementi].sort((a, b) => b.area - a.area), [elementi]);
  // con migliaia di contorni tutto si calcola una volta sola (Marco 05/12/2026: «è un po' lenta la selezione»)
  const numero = useMemo(() => new Map(elementi.map((e, i) => [e.id, i + 1])), [elementi]);
  const perId = useMemo(() => new Map(elementi.map((e) => [e.id, e])), [elementi]);
  const num = (e: ElementoVista) => numero.get(e.id) ?? 0;
  // ogni contorno ha il suo numero, anche quelli «Non importare», così si ritrovano nella tabella (Marco 05/12/2026);
  // se sono troppi si nascondono con un clic. Passando su una riga il contorno si accende nel disegno e viceversa.
  const ignorati = useMemo(() => elementi.filter((e) => e.ruolo === "ignora").length, [elementi]);
  const [nascondi, setNascondi] = useState(false);
  const [acceso, setAcceso] = useState<number | null>(null);
  const righeRef = useRef<Map<number, HTMLTableRowElement>>(new Map());
  const visibili = useMemo(() => nascondi ? vista.filter((e) => e.ruolo !== "ignora") : vista, [vista, nascondi]);
  const righe = useMemo(() => nascondi ? elementi.filter((e) => e.ruolo !== "ignora") : elementi, [elementi, nascondi]);
  const base = Math.max(w, h) / 55;
  const latoMin = (e: ElementoVista) => Math.min(massimo(e.punti.map((p) => p[0])) - minimo(e.punti.map((p) => p[0])), massimo(e.punti.map((p) => p[1])) - minimo(e.punti.map((p) => p[1])));
  const scegli = (id: number) => { setAcceso(id); righeRef.current.get(id)?.scrollIntoView?.({ block: "nearest" }); };
  // clic sul contorno: lo porta nel modello o lo toglie (Marco 05/12/2026); «Non importare» → impianto se sta dentro un corpo, se no corpo
  const scambia = (e: ElementoVista) => { onRuolo(e.id, e.ruolo !== "ignora" ? "ignora" : e.genitore !== null ? "impianto" : "corpo"); scegli(e.id); };
  const [schermo, setSchermo] = useState(false);
  const selRef = useRef<Set<number>>(new Set());
  const [zoom, setZoom] = useState(1);
  useEffect(() => { if (!schermo) return; const esc = (ev: KeyboardEvent) => { if (ev.key !== "Escape") return; if (selRef.current.size) setSel(new Set()); else setSchermo(false); }; window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc); }, [schermo]);
  // nel riquadro piccolo i numeri dei contorni minuscoli non si leggerebbero: si scrivono solo dove ci stanno; a schermo intero tutti
  // selezione come in AutoCAD (Marco 05/12/2026): trascinando da sinistra a destra si prendono i contorni tutti dentro il
  // rettangolo (finestra), da destra a sinistra quelli toccati (interseca); Maiusc aggiunge, il clic semplice resta importa / non importare
  const [sel, setSel] = useState<Set<number>>(new Set());
  const rett = useRef<{ a: [number, number]; b: [number, number] } | null>(null), rettEl = useRef<SVGRectElement | null>(null);
  const disegnaRett = () => {
    const el = rettEl.current, r = rett.current; if (!el) return;
    if (!r) { el.setAttribute("visibility", "hidden"); return; }
    const fin = r.b[0] >= r.a[0], k = Math.max(w, h) / Math.max(1, zoom);
    el.setAttribute("visibility", "visible");
    el.setAttribute("x", String(Math.min(r.a[0], r.b[0]))); el.setAttribute("y", String(Math.min(r.a[1], r.b[1])));
    el.setAttribute("width", String(Math.abs(r.b[0] - r.a[0]))); el.setAttribute("height", String(Math.abs(r.b[1] - r.a[1])));
    el.setAttribute("fill", fin ? "rgba(30,117,193,.12)" : "rgba(34,160,80,.12)"); el.setAttribute("stroke", fin ? "#1e75c1" : "#22a050");
    el.setAttribute("stroke-width", String(k / 800)); if (fin) el.removeAttribute("stroke-dasharray"); else el.setAttribute("stroke-dasharray", String(k / 200));
  };
  const trascinato = useRef(false), inizio = useRef<{ p: [number, number]; px: [number, number]; agg: boolean } | null>(null);
  const ingombri = useMemo(() => new Map(elementi.map((e) => [e.id, { x0: minimo(e.punti.map((p) => p[0])), x1: massimo(e.punti.map((p) => p[0])), y0: -massimo(e.punti.map((p) => p[1])), y1: -minimo(e.punti.map((p) => p[1])) }])), [elementi]);
  const inSvg = (svg: SVGSVGElement, cx: number, cy: number): [number, number] => { const m2 = svg.getScreenCTM(); if (!m2) return [0, 0]; const q = new DOMPoint(cx, cy).matrixTransform(m2.inverse()); return [q.x, q.y]; };
  const giu = (ev: ReactPointerEvent<SVGSVGElement>) => { if (ev.button !== 0) return; trascinato.current = false; inizio.current = { p: inSvg(ev.currentTarget, ev.clientX, ev.clientY), px: [ev.clientX, ev.clientY], agg: ev.shiftKey || ev.ctrlKey }; };
  const muovi = (ev: ReactPointerEvent<SVGSVGElement>) => {
    const i0 = inizio.current; if (!i0) return;
    if (!trascinato.current && Math.hypot(ev.clientX - i0.px[0], ev.clientY - i0.px[1]) < 6) return;
    if (!trascinato.current) { trascinato.current = true; ev.currentTarget.setPointerCapture?.(ev.pointerId); }
    rett.current = { a: i0.p, b: inSvg(ev.currentTarget, ev.clientX, ev.clientY) }; disegnaRett();
  };
  const su = () => {
    const i0 = inizio.current; inizio.current = null;
    const r = rett.current; rett.current = null; disegnaRett();
    if (!trascinato.current || !r || !i0) return;
    const xa = Math.min(r.a[0], r.b[0]), xb = Math.max(r.a[0], r.b[0]), ya = Math.min(r.a[1], r.b[1]), yb = Math.max(r.a[1], r.b[1]);
    const finestra = r.b[0] >= r.a[0];
    const presi = visibili.filter((e) => { const g = ingombri.get(e.id)!; return finestra ? g.x0 >= xa && g.x1 <= xb && g.y0 >= ya && g.y1 <= yb : g.x1 >= xa && g.x0 <= xb && g.y1 >= ya && g.y0 <= yb; }).map((e) => e.id);
    setSel((v) => new Set([...(i0.agg ? v : []), ...presi]));
  };
  const clicContorno = (ev: ReactMouseEvent, e: ElementoVista) => {
    if (trascinato.current) { trascinato.current = false; return; }
    if (ev.shiftKey || ev.ctrlKey) { setSel((v) => { const n = new Set(v); if (n.has(e.id)) n.delete(e.id); else n.add(e.id); return n; }); scegli(e.id); return; }
    scambia(e);
  };
  const assegna = (r: Ruolo | "auto") => { for (const id of sel) { const e = elementi.find((x) => x.id === id); if (e) onRuolo(id, r === "auto" ? (e.genitore !== null ? "impianto" : "corpo") : r); } setSel(new Set()); };
  // selezione rapida (come QSELECT): per layer, per area massima, o simili a quello sotto il mouse
  const layersPresenti = useMemo(() => [...new Set(elementi.map((e) => e.layer))].sort(), [elementi]);
  const [qLayer, setQLayer] = useState(""), [qArea, setQArea] = useState(""), [qRuolo, setQRuolo] = useState<Ruolo | "">("");
  const selezioneRapida = () => {
    const amax = analizzaNumero(qArea);
    setSel(new Set(visibili.filter((e) => (!qLayer || e.layer === qLayer) && (!qRuolo || e.ruolo === qRuolo) && (amax == null || e.area <= amax)).map((e) => e.id)));
  };
  const simili = (id: number) => { const e0 = elementi.find((x) => x.id === id); if (!e0) return; setSel(new Set(visibili.filter((e) => e.layer === e0.layer && Math.abs(e.area - e0.area) <= Math.max(0.05, e0.area * 0.1)).map((e) => e.id))); };
  selRef.current = sel;
  const puntiSvg = useMemo(() => new Map(elementi.map((e) => [e.id, e.punti.map((p) => `${p[0]},${-p[1]}`).join(" ")])), [elementi]);
  const centri = useMemo(() => new Map(elementi.map((e) => [e.id, [e.punti.reduce((t, p) => t + p[0], 0) / e.punti.length, -e.punti.reduce((t, p) => t + p[1], 0) / e.punti.length] as [number, number]])), [elementi]);
  const lati = useMemo(() => new Map(elementi.map((e) => [e.id, latoMin(e)])), [elementi]); // eslint-disable-line react-hooks/exhaustive-deps
  // strato fisso: contorni e numeri, si ridisegna solo se cambiano i contorni, i ruoli o lo zoom (non al passaggio del mouse)
  const strato = (grande: boolean, z: number) => {
    const minimoCar = Math.max(w, h) / (grande ? 3000 : 260), k = grande ? Math.max(1, z) : 1;
    const car = (e: ElementoVista) => Math.min(base, Math.max(minimoCar, lati.get(e.id)! * 0.7));
    return <g>
      {visibili.map((e) => <polygon key={e.id} data-id={e.id} points={puntiSvg.get(e.id)} fill={COLORI[e.ruolo]} fillOpacity={e.ruolo === "corpo" ? 0.12 : e.ruolo === "ignora" ? 0.1 : 0.35} stroke={COLORI[e.ruolo]} strokeOpacity={e.ruolo === "ignora" ? 0.6 : 1} strokeWidth={Math.max(w, h) / ((e.ruolo === "ignora" ? 1000 : 400) * k)} style={{ cursor: "pointer" }} />)}
      {visibili.filter((e) => e.ruolo !== "ignora" || lati.get(e.id)! * 0.7 >= minimoCar).map((e) => { const c = centri.get(e.id)!, f = car(e); return <text key={e.id} data-id={e.id} x={c[0]} y={c[1]} fontSize={f} fontWeight={600} textAnchor="middle" dominantBaseline="middle" fill={e.ruolo === "ignora" ? "#6b7280" : "#282A31"} stroke="#ffffff" strokeWidth={f / 8} paintOrder="stroke" style={{ cursor: "pointer" }}>{num(e)}</text>; })}
    </g>;
  };
  const stratoPiccolo = useMemo(() => schermo ? null : strato(false, 1), [visibili, schermo, puntiSvg]); // eslint-disable-line react-hooks/exhaustive-deps
  const stratoGrande = useMemo(() => schermo ? strato(true, zoom) : null, [visibili, schermo, zoom, puntiSvg]); // eslint-disable-line react-hooks/exhaustive-deps
  const idDa = (t: EventTarget) => { const v = (t as Element).getAttribute?.("data-id"); return v == null ? null : Number(v); };
  const disegno = (grande: boolean) => {
    const k = Math.max(w, h) / (grande ? Math.max(1, zoom) : 1);
    const ea = acceso !== null ? perId.get(acceso) : undefined;
    const selezionati = grande && sel.size ? visibili.filter((e) => sel.has(e.id)) : [];
    return <svg viewBox={`${x0 - m} ${-(y1 + m)} ${w + 2 * m} ${h + 2 * m}`} className={grande ? "block bg-white" : "max-h-[520px] w-full rounded-md border bg-white"} style={grande ? { width: `${zoom * 100}%`, height: "auto", touchAction: "none" } : undefined}
      onPointerDown={grande ? giu : undefined} onPointerMove={grande ? muovi : undefined} onPointerUp={grande ? su : undefined}
      onClick={(ev) => { const id = idDa(ev.target); const e = id !== null ? perId.get(id) : undefined; if (e) clicContorno(ev, e); else trascinato.current = false; }}
      onMouseOver={(ev) => { const id = idDa(ev.target); if (id !== null && id !== acceso) setAcceso(id); }}
      role="img" aria-label={grande ? "Pianta a schermo intero" : "Anteprima della pianta importata"}>
      {grande ? stratoGrande : stratoPiccolo}
      {selezionati.map((e) => <polygon key={e.id} points={puntiSvg.get(e.id)} fill="#1e75c1" fillOpacity={0.15} stroke="#1e75c1" strokeWidth={k / 150} strokeDasharray={`${k / 300}`} pointerEvents="none" />)}
      {ea && (!nascondi || ea.ruolo !== "ignora") && <g pointerEvents="none">
        <polygon points={puntiSvg.get(ea.id)} fill="none" stroke="#f39b00" strokeWidth={k / 150} />
        <text x={centri.get(ea.id)![0]} y={centri.get(ea.id)![1]} fontSize={grande ? Math.min(base, Math.max(Math.max(w, h) / 3000, lati.get(ea.id)! * 0.7)) * 1.2 : base * 1.3} fontWeight={700} textAnchor="middle" dominantBaseline="middle" fill="#f39b00" stroke="#ffffff" strokeWidth={base / 10} paintOrder="stroke">{num(ea)}</text>
      </g>}
      {grande && <rect ref={rettEl} visibility="hidden" pointerEvents="none" />}
    </svg>;
  };
  return (
    <div className="mt-3 space-y-3">
      <div className="relative">
        {disegno(false)}
        <Button type="button" variant="outline" size="sm" className="absolute right-2 top-2 bg-card" title="Apri la pianta a tutto schermo con lo zoom: si leggono i numeri di tutti i contorni" onClick={() => { setZoom(1); setSchermo(true); }}><Maximize2 />Schermo intero</Button>
      </div>
      {schermo && <div className="fixed inset-0 z-50 flex flex-col bg-background" role="dialog" aria-label="Pianta a schermo intero">
        <div className="flex flex-wrap items-center gap-2 border-b bg-card p-2">
          <strong className="text-sm">Pianta: clic = importa / non importare · trascina = seleziona</strong>
          <Button type="button" variant="outline" size="sm" onClick={() => setZoom((z) => Math.max(1, z / 1.5))} aria-label="Riduci">−</Button>
          <span className="w-14 text-center font-mono text-xs">{Math.round(zoom * 100)} %</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setZoom((z) => Math.min(30, z * 1.5))} aria-label="Ingrandisci">+</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setNascondi(!nascondi)}>{nascondi ? "Mostra anche quelli da non importare" : "Nascondi quelli da non importare"}</Button>
          {acceso !== null && (() => { const e = elementi.find((x) => x.id === acceso); return e ? <span className="text-sm">N. {num(e)} · <span style={{ color: COLORI[e.ruolo] }}>{NOMI_RUOLO[e.ruolo]}</span> · {fmt(e.area, 1)} m² · {e.layer}</span> : null; })()}
          <Button type="button" size="sm" className="ml-auto" onClick={() => setSchermo(false)}><X />Chiudi</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b bg-card p-2 text-sm">
          <span className="text-xs font-semibold uppercase">Selezione rapida</span>
          <select aria-label="Layer" className="h-8 rounded border border-input bg-background px-1 text-sm" value={qLayer} onChange={(ev) => setQLayer(ev.target.value)}><option value="">Tutti i layer</option>{layersPresenti.map((l) => <option key={l}>{l}</option>)}</select>
          <select aria-label="Cosa è" className="h-8 rounded border border-input bg-background px-1 text-sm" value={qRuolo} onChange={(ev) => setQRuolo(ev.target.value as Ruolo | "")}><option value="">Qualsiasi tipo</option>{(Object.keys(NOMI_RUOLO) as Ruolo[]).map((r) => <option key={r} value={r}>{NOMI_RUOLO[r]}</option>)}</select>
          <label className="flex items-center gap-1">area fino a <input aria-label="Area massima" className="h-8 w-16 rounded border border-input bg-background px-1 text-sm" inputMode="decimal" value={qArea} onChange={(ev) => setQArea(ev.target.value)} placeholder="m²" /> m²</label>
          <Button type="button" variant="outline" size="sm" onClick={selezioneRapida}>Seleziona</Button>
          {acceso !== null && <Button type="button" variant="outline" size="sm" title="Seleziona i contorni dello stesso layer con area simile (±10 %)" onClick={() => simili(acceso)}>Seleziona simili al N. {(() => { const e = elementi.find((x) => x.id === acceso); return e ? num(e) : ""; })()}</Button>}
          {sel.size > 0 && <>
            <span className="ml-2 font-semibold text-[#1e75c1]">{sel.size} selezionati:</span>
            <Button type="button" size="sm" onClick={() => assegna("auto")} title="Impianto se sta dentro un corpo, se no corpo">Importa</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => assegna("corpo")}>Corpo</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => assegna("impianto")}>Impianto sul tetto</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => assegna("lucernario")}>Lucernario</Button>
            <Button type="button" variant="outline" size="sm" className="text-destructive" onClick={() => assegna("ignora")}>Non importare</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSel(new Set())}>Deseleziona</Button>
          </>}
        </div>
        <div className="flex-1 overflow-auto" onWheel={(ev) => { if (!ev.ctrlKey) return; ev.preventDefault(); setZoom((z) => Math.min(30, Math.max(1, ev.deltaY < 0 ? z * 1.2 : z / 1.2))); }}>{disegno(true)}</div>
        <p className="border-t bg-card p-2 text-xs text-muted-foreground">Ingrandisci con + e − (o Ctrl + rotellina) e scorri per muoverti. Trascina per selezionare come in AutoCAD: da sinistra a destra prende i contorni tutti dentro il riquadro, da destra a sinistra quelli toccati; Maiusc + clic o Maiusc + trascina aggiunge. Poi scegli cosa sono con i pulsanti in alto. Clic semplice = importa / non importare. Contorno arancione = impianto sul tetto, azzurro = lucernario, grigio scuro = corpo; numero grigio chiaro = «Non importare». Esc per chiudere.</p>
      </div>}
      {ignorati > 0 && <p className="text-sm text-muted-foreground">{ignorati} contorni sono segnati «Non importare» (numero grigio). Clic su un contorno nel disegno per importarlo o non importarlo; passa su una riga per vederla accesa nel disegno. I numeri dei contorni piccoli si leggono a «Schermo intero». <button type="button" className="text-primary underline" onClick={() => setNascondi(!nascondi)}>{nascondi ? "Mostra anche quelli da non importare" : "Nascondi quelli da non importare"}</button></p>}
      <div className="max-h-96 overflow-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card"><tr className="border-b text-left"><th className="p-1.5">N.</th><th className="p-1.5">Cosa è</th><th className="p-1.5">Altezza (m)</th><th className="p-1.5">Area</th><th className="p-1.5">Layer · testo</th></tr></thead>
          <tbody>
            {righe.map((e) => <RigaContorno key={e.id} e={e} n={num(e)} acceso={acceso === e.id} righeRef={righeRef} onAcceso={setAcceso} onRuolo={onRuolo} onAltezza={onAltezza} />)}
          </tbody>
        </table>
        <p className="p-2 text-xs text-muted-foreground">Contorni piccoli dentro un corpo = impianti sul tetto (o lucernari se il layer o il testo lo dice). Le altezze scritte nel disegno dentro il contorno ("+12,50", "H=9") sono già lette; per impianti e lucernari è l'altezza sopra il tetto.</p>
      </div>
    </div>
  );
}

/** File con più disegni affiancati: anteprima di tutto il file con i disegni numerati, e scelta di quello da usare. */
/** nome del file senza la parte comune lunga dei progetti BIM (es. «MXP01-…-P01-Section - Section 2 DWG.dwg» → «Section 2 DWG») */
const nomeBreve = (n: string) => { const s = n.replace(/\.(dwg|dxf)$/i, ""); const i = s.lastIndexOf(" - "); return (i > 0 ? s.slice(i + 3) : s).slice(0, 40); };
function ScegliVista({ lettura, scelta, conScelta, occupato, onScegli }: { lettura: LetturaCad; scelta: number | null; conScelta: boolean; occupato: boolean; onScegli: (i: number | null) => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const viste = lettura.viste;
  const fattore = lettura.unita ? metriUnita(lettura.unita) : null;
  const misura = (v: Vista) => fattore ? `${((v.x1 - v.x0) * fattore).toFixed(0)} × ${((v.y1 - v.y0) * fattore).toFixed(0)} m` : `${(v.x1 - v.x0).toFixed(0)} × ${(v.y1 - v.y0).toFixed(0)}`;
  const box = useMemo(() => { const x0 = minimo(viste.map((v) => v.x0)), x1 = massimo(viste.map((v) => v.x1)), y0 = minimo(viste.map((v) => v.y0)), y1 = massimo(viste.map((v) => v.y1)); const m = Math.max(x1 - x0, y1 - y0) * 0.02; return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m }; }, [viste]);
  const campione = useMemo(() => campioneTratti(lettura.tratti, 400000), [lettura]);
  const W = 1400, H = Math.max(200, Math.round((W * (box.y1 - box.y0)) / (box.x1 - box.x0)));
  useEffect(() => {
    const c = tela.current, g = c?.getContext("2d"); if (!c || !g) return;
    const s = W / (box.x1 - box.x0), X = (x: number) => (x - box.x0) * s, Y = (y: number) => H - (y - box.y0) * s;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#2f3b43"; g.lineWidth = 1.1; g.beginPath();
    for (const t of campione) { g.moveTo(X(t[0] as number), Y(t[1] as number)); g.lineTo(X(t[2] as number), Y(t[3] as number)); }
    g.stroke();
    viste.forEach((v, i) => {
      const sel = scelta === i;
      g.lineWidth = sel ? 5 : 2.5; g.strokeStyle = sel ? "#f39b00" : "#1e75c1"; g.fillStyle = sel ? "rgba(243,155,0,.12)" : "rgba(30,117,193,.05)";
      g.fillRect(X(v.x0), Y(v.y1), (v.x1 - v.x0) * s, (v.y1 - v.y0) * s); g.strokeRect(X(v.x0), Y(v.y1), (v.x1 - v.x0) * s, (v.y1 - v.y0) * s);
      g.fillStyle = sel ? "#f39b00" : "#1e75c1"; g.fillRect(X(v.x0), Y(v.y1), 44, 44);
      g.fillStyle = "#ffffff"; g.font = "bold 28px Segoe UI, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(i + 1), X(v.x0) + 22, Y(v.y1) + 23);
    });
  }, [campione, viste, scelta, box, H]);
  const tocco = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), s = (box.x1 - box.x0) / r.width;
    const x = box.x0 + (e.clientX - r.left) * s, y = box.y1 - (e.clientY - r.top) * s;
    const i = viste.findIndex((v) => x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1);
    if (i >= 0 && !occupato) onScegli(i);
  };
  return <section className="rounded-md border border-primary p-4" aria-labelledby="h-viste">
    <h3 id="h-viste" className="font-display text-lg font-semibold">Scegli il disegno da usare</h3>
    <p className="mt-1 text-sm">{viste.some((v) => v.nome) ? <>Hai caricato <b>{viste.length} disegni</b>, uno per file.</> : <>In questo file ci sono <b>{viste.length} disegni</b> affiancati (piante, prospetti, particolari…).</>} Tocca nell'anteprima, o premi il pulsante, quello con la <b>pianta delle coperture</b>: i contorni e le misure si leggono solo da lì.</p>
    <canvas ref={tela} width={W} height={H} onClick={tocco} role="img" aria-label="Anteprima di tutto il file con i disegni numerati" className="mt-3 w-full cursor-pointer rounded-md border bg-white" />
    <div className="mt-3 flex flex-wrap gap-2">
      {viste.map((v, i) => <Button key={i} size="sm" disabled={occupato} variant={scelta === i ? "default" : "outline"} onClick={() => onScegli(i)}>{v.nome ? `${i + 1} · ${nomeBreve(v.nome)}` : `Disegno ${i + 1}`} · {misura(v)}</Button>)}
      <Button size="sm" disabled={occupato} variant={conScelta && scelta === null ? "default" : "ghost"} onClick={() => onScegli(null)}>Tutto il file</Button>
    </div>
    {occupato && <p role="status" className="mt-3 border-l-4 border-primary pl-3 text-sm font-semibold">Leggo {scelta === null ? "tutto il file" : `il disegno ${scelta + 1}`}: può servire anche mezzo minuto, la pagina resta ferma finché non ha finito. Poi qui sotto compare «1. Verifica la scala».</p>}
    {!occupato && conScelta && <p role="status" className="mt-3 border-l-4 border-accent pl-3 text-sm">Uso {scelta === null ? "tutto il file" : `il disegno ${scelta + 1}`}: continua qui sotto con «1. Verifica la scala».</p>}
  </section>;
}

/** Altezze ricavate dai prospetti dello stesso file: prospetti abbinati ai lati, quote trovate e pianta colorata per quota. */
function RiquadroAltezze({ a, attive, onAttive, fattore }: { a: AltezzeProspetti; attive: boolean; onAttive: (v: boolean) => void; fattore: number }) {
  const usati = a.abbinamenti.filter((x) => x.usato);
  const base = a.corpi[0]?.impronta ?? [];
  const xs = base.map((p) => p[0]), ys = base.map((p) => p[1]);
  const x0 = minimo(xs), x1 = massimo(xs), y0 = minimo(ys), y1 = massimo(ys), w = x1 - x0 || 1, h = y1 - y0 || 1, m = Math.max(w, h) * 0.04;
  const TINTE = ["#E4EBED", "#C5D9DE", "#9FB9C4", "#7694A4", "#41525D", "#F39B00"];
  const tinta = (i: number) => TINTE[Math.min(TINTE.length - 1, i === a.corpi.length - 1 && a.corpi.length > 1 ? TINTE.length - 1 : i)]!;
  return <div className="mt-3 rounded-md border border-primary p-3">
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={attive} disabled={!a.corpi.length} onChange={(e) => onAttive(e.target.checked)} />
      <span><b>Altezze dai prospetti di questo file</b>{a.corpi.length ? <> – ho abbinato {usati.length === 1 ? "un prospetto" : `${usati.length} prospetti`} ai lati della pianta e ricavato {a.corpi.length === 1 ? "una quota" : `${a.corpi.length} quote`}: da {a.corpi[0]!.altezza.toLocaleString("it-IT")} a {a.corpi[a.corpi.length - 1]!.altezza.toLocaleString("it-IT")} m. Con la spunta i corpi si importano già con queste altezze.</> : " – non sono riuscito ad abbinarli alla pianta."}</span>
    </label>
    <div className="mt-2 grid gap-3 lg:grid-cols-2">
      <table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-1">Prospetto</th><th className="p-1">Visto da</th><th className="p-1">Larghezza: prospetto / pianta</th><th className="p-1">Sommità</th></tr></thead>
        <tbody>{a.abbinamenti.map((x) => <tr key={x.vista} className={`border-b ${x.usato ? "" : "text-muted-foreground"}`}>
          <td className="p-1">Disegno {x.vista + 1}{x.etichetta ? ` · ${x.etichetta}` : ""}</td><td className="p-1">{x.lato}</td>
          <td className="p-1">{x.usato ? `${x.larghezzaProspetto.toLocaleString("it-IT")} / ${x.larghezzaPianta.toLocaleString("it-IT")} m` : "–"}</td><td className="p-1">{x.sommita.toLocaleString("it-IT")} m{x.nota ? <span className="block text-xs text-muted-foreground">{x.nota}</span> : null}</td>
        </tr>)}</tbody></table>
      {a.corpi.length > 0 && <div>
        <svg viewBox={`${x0 - m} ${-(y1 + m)} ${w + 2 * m} ${h + 2 * m}`} className="max-h-64 w-full rounded-md border bg-white" role="img" aria-label="Pianta colorata per quota">
          {a.corpi.map((c, i) => <polygon key={i} points={c.impronta.map((p) => `${p[0]},${-p[1]}`).join(" ")} fill={tinta(i)} stroke="#282A31" strokeWidth={Math.max(w, h) / 500} />)}
        </svg>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">{a.corpi.map((c, i) => <span key={i} className="inline-flex items-center gap-1"><i className="inline-block size-3 border border-[#282A31]" style={{ background: tinta(i) }} />{c.altezza.toLocaleString("it-IT")} m · {(i === 0 ? c.area : c.area).toLocaleString("it-IT", { maximumFractionDigits: 0 })} m²{i === 0 ? " (tutta l'impronta)" : ""}</span>)}</p>
      </div>}
    </div>
    {a.avvisi.map((t) => <p key={t} className="mt-2 border-l-4 border-amber-500 pl-3 text-xs">{t}</p>)}
    <p className="sr-only">Fattore di scala {fattore}</p>
  </div>;
}

