/**
 * Primo passo del progetto: documentazione ricevuta (planimetrie, prospetti, relazioni, zone ATEX, foto…)
 * trascinata o scelta dal dispositivo. I file restano nel progetto (anche per i colleghi con cui è condiviso);
 * un documento si nasconde dall'elenco ma non si cancella.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileUp, ExternalLink, EyeOff, Eye, Boxes, RefreshCw, Trash2, Download } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { aggiornaEsteso, leggiEsteso, useAttivo, useEsteso, type DocumentoProgetto } from "@/lib/statoProgetto";
import { caricaDocumento, fileDocumento, linkDocumentoProgetto } from "@/lib/documentazione";
import { chiediConversione, conversioniProgetto, dwgPesante, fileLeggero, testoStato, MANCA_SQL_23, type ConversioneDwg } from "@/lib/conversioneDwg";
import { CATEGORIE_DOCUMENTO, categoriaDocumento, dimensioneLeggibile, importabileNelModello, type CategoriaDocumento } from "@/calcoli/progetto/documentazione";

export function DocumentazioneProgetto({ onImportaModello }: { /** file da cui ricavare l'edificio (uno, oppure planimetria + prospetti insieme) */ onImportaModello?: (f: File[]) => void }) {
  const attivo = useAttivo(), s = useEsteso(), { user } = useAuth();
  const docs = (s.documentazione ?? []).filter((d) => !d.eliminato);
  const [trascina, setTrascina] = useState(false), [busy, setBusy] = useState(""), [msg, setMsg] = useState(""), [nascosti, setNascosti] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const salva = (lista: DocumentoProgetto[]) => aggiornaEsteso({ documentazione: lista });
  const cambia = (id: string, p: Partial<DocumentoProgetto>) => salva((leggiEsteso().documentazione ?? []).map((d) => (d.id === id ? { ...d, ...p } : d)));

  async function carica(files: File[]) {
    // disegni e modelli da cui si ricava l'edificio: CAD e 3D sempre, PDF e immagini solo se sono piante o prospetti
    const perEdificio = onImportaModello ? files.filter((f) => importabileNelModello(f.name) && (!/\.(pdf|png|jpe?g|webp)$/i.test(f.name) || ["planimetria", "prospetti"].includes(categoriaDocumento(f.name, f.type)))) : [];
    const avvia = () => { if (perEdificio.length) onImportaModello?.(perEdificio); };
    const poi = perEdificio.length ? ` Adesso: più sotto, in «Dal disegno all'edificio», ${perEdificio.length > 1 ? "scegli la pianta delle coperture, " : ""}conferma la scala e premi «Importa»; il modello va anche in Edificio 3D.` : "";
    if (!attivo) { setMsg(perEdificio.length ? `Nessun progetto aperto: i file non si salvano nella documentazione, ma li uso per ricavare l'edificio.${poi}` : "Apri o crea prima un progetto (Progetti): i documenti si salvano nel progetto."); avvia(); return; }
    setMsg(""); let ok = 0; const errori: string[] = [];
    for (const [i, f] of files.entries()) {
      setBusy(`Carico ${i + 1} di ${files.length}: ${f.name}`);
      try { const d = await caricaDocumento(attivo.id, f, (fatto, tot) => { if (tot > 1) setBusy(`Carico ${i + 1} di ${files.length}: ${f.name} – pezzo ${Math.min(fatto + 1, tot)} di ${tot}`); }); salva([...(leggiEsteso().documentazione ?? []), d]); ok++; }
      catch (e) { errori.push(e instanceof Error ? e.message : `${f.name}: non caricato`); }
    }
    setBusy(""); setMsg([ok ? `${ok} ${ok === 1 ? "documento caricato" : "documenti caricati"}: controlla il tipo di ognuno nell'elenco (planimetria, prospetti, relazione, ATEX…).` : "", ...errori].filter(Boolean).join(" ") + poi);
    avvia();
  }
  /** «Elimina»: il documento sparisce dal progetto; per la regola «non si cancella nulla» il file resta nell'archivio e la voce resta segnata come eliminata */
  function elimina(d: DocumentoProgetto) {
    if (typeof window !== "undefined" && !window.confirm(`Eliminare «${d.nome}» dal progetto? Non comparirà più nell'elenco.`)) return;
    cambia(d.id, { eliminato: { il: new Date().toISOString(), da: user?.email ?? "" } });
    setMsg(`«${d.nome}» eliminato dal progetto.`);
  }
  async function apri(d: DocumentoProgetto) {
    if (d.parti || d.compresso) { // file grande caricato a pezzi o salvato compresso: si ricompone e si scarica
      setBusy(`Scarico ${d.nome}…`);
      try { const f = await fileDocumento(d); if (!f) { setMsg("Documento non disponibile."); return; } const u = URL.createObjectURL(f), a = document.createElement("a"); a.href = u; a.download = d.nome; document.body.appendChild(a); a.click(); a.remove(); window.setTimeout(() => URL.revokeObjectURL(u), 60000); }
      finally { setBusy(""); }
      return;
    }
    const u = await linkDocumentoProgetto(d.percorso); if (u) window.open(u, "_blank", "noopener"); else setMsg("Documento non disponibile.");
  }
  // DWG troppo pesanti per il browser: conversione esterna in un DXF leggero (SQL 23 + workflow «Conversione DWG»)
  const [conv, setConv] = useState<Record<string, ConversioneDwg>>({});
  const pesanti = docs.some((d) => dwgPesante(d)), idProgetto = attivo?.id;
  const inCorso = Object.values(conv).some((c) => c.stato === "in_attesa" || c.stato === "in_corso");
  const leggiConversioni = useCallback(async () => {
    if (!idProgetto) return;
    try { const r = await conversioniProgetto(idProgetto); if (r) setConv(r); } catch { /* si riprova al prossimo giro */ }
  }, [idProgetto]);
  useEffect(() => { if (pesanti) void leggiConversioni(); }, [pesanti, leggiConversioni]);
  useEffect(() => { if (!inCorso) return; const t = window.setInterval(() => void leggiConversioni(), 20000); return () => window.clearInterval(t); }, [inCorso, leggiConversioni]);
  // documento pesante che l'utente ha chiesto di usare: si importa da solo quando la conversione è pronta
  const [daUsare, setDaUsare] = useState("");
  // «Usa per l'edificio» in attesa delle conversioni dei DWG pesanti: riparte da solo quando sono tutte pronte
  useEffect(() => {
    if (!daUsare) return;
    const pesanti = perEdificio().filter(dwgPesante);
    if (pesanti.some((d) => conv[d.percorso]?.stato === "errore")) { setDaUsare(""); return; }
    if (pesanti.every((d) => conv[d.percorso]?.stato === "fatto")) { setDaUsare(""); void importaTutti(); }
  }, [daUsare, conv]); // eslint-disable-line react-hooks/exhaustive-deps
  /** scarica la versione leggera (DXF) di un DWG già convertito */
  async function scaricaLeggero(d: DocumentoProgetto) {
    const c = conv[d.percorso]; if (!c) return;
    setBusy(`Scarico la versione leggera di ${d.nome}…`);
    try { const f = await fileLeggero(c, d.nome); const u = URL.createObjectURL(f); const a = document.createElement("a"); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); window.setTimeout(() => URL.revokeObjectURL(u), 60000); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Scaricamento non riuscito."); } finally { setBusy(""); }
  }
  async function converti(d: DocumentoProgetto) {
    if (!attivo) return;
    setBusy(`Chiedo la conversione di ${d.nome}…`);
    try { const c = await chiediConversione(attivo.id, d); setConv((v) => ({ ...v, [d.percorso]: c })); setMsg(c.stato === "fatto" ? `${d.nome}: già convertito: premi «Usa per l'edificio».` : `${d.nome}: conversione chiesta. Puoi continuare a lavorare: questa pagina si aggiorna da sola quando è pronta.`); }
    catch (e) { setMsg(e instanceof Error ? e.message : MANCA_SQL_23); } finally { setBusy(""); }
  }
  /**
   * Documenti da cui ricavare l'edificio (Marco 04/12/2026: un pulsante solo, che li usa tutti): i disegni CAD non
   * nascosti, la planimetria per prima e poi prospetti e sezioni; se non ci sono disegni CAD, il primo modello o la prima pianta.
   */
  function perEdificio(): DocumentoProgetto[] {
    const ordine = (d: DocumentoProgetto) => (d.categoria === "planimetria" ? 0 : d.categoria === "prospetti" ? 1 : 2);
    const buoni = docs.filter((d) => !d.nascosto && importabileNelModello(d.nome)).sort((a, b) => ordine(a) - ordine(b));
    const cad = buoni.filter((d) => /\.(dwg|dxf)$/i.test(d.nome) && d.categoria !== "relazione" && d.categoria !== "atex" && d.categoria !== "foto");
    return cad.length ? cad : buoni.slice(0, 1);
  }
  async function importaTutti() {
    const lista = perEdificio();
    if (!lista.length) { setMsg("Nessun disegno o modello da usare: carica una planimetria (DWG, DXF, PDF) o un modello 3D."); return; }
    setBusy(`Apro ${lista.length === 1 ? lista[0]!.nome : `${lista.length} disegni`}…`);
    try {
      // per i DWG si guarda sempre prima se c'è la versione leggera già pronta (anche se l'elenco non è ancora arrivato)
      let stati = conv;
      if (attivo && lista.some((d) => /\.dwg$/i.test(d.nome) && stati[d.percorso]?.stato !== "fatto")) { const r = await conversioniProgetto(attivo.id).catch(() => null); if (r) { setConv(r); stati = r; } }
      // troppo pesanti per il browser: la conversione parte da sola e, appena sono pronti, l'importazione continua da sola
      const daConvertire = lista.filter((d) => dwgPesante(d) && stati[d.percorso]?.stato !== "fatto");
      if (daConvertire.length) {
        for (const d of daConvertire) if (!stati[d.percorso] || stati[d.percorso]?.stato === "errore") { const c = await chiediConversione(attivo?.id ?? "", d); stati = { ...stati, [d.percorso]: c }; }
        setConv(stati);
        if (daConvertire.some((d) => stati[d.percorso]?.stato !== "fatto")) { setDaUsare("tutti"); setMsg(`${daConvertire.length === 1 ? `${daConvertire[0]!.nome} è troppo pesante` : `${daConvertire.length} disegni sono troppo pesanti`} per il browser: li sto convertendo in una versione leggera. Lascia aperta la pagina: appena è pronto l'importazione parte da sola.`); return; }
      }
      const files: File[] = [];
      for (const [i, d] of lista.entries()) {
        if (lista.length > 1) setBusy(`Apro ${i + 1} di ${lista.length}: ${d.nome}…`);
        const pronta = stati[d.percorso]?.stato === "fatto" ? stati[d.percorso] : undefined;
        const f = pronta ? await fileLeggero(pronta, d.nome) : await fileDocumento(d);
        if (!f) throw new Error(`${d.nome}: documento non scaricato.`);
        files.push(f);
      }
      onImportaModello?.(files);
      setMsg(files.length > 1 ? `Uso ${files.length} disegni insieme (${lista.filter((d) => d.categoria === "planimetria").length} di pianta, ${lista.filter((d) => d.categoria === "prospetti").length} tra prospetti e sezioni): qui sotto scegli la pianta delle coperture, conferma la scala e premi «Importa».` : `${lista[0]!.nome}: segui l'importazione qui sotto.`);
    }
    catch (e) { setMsg(e instanceof Error ? e.message : "Importazione non riuscita."); } finally { setBusy(""); }
  }
  const visibili = docs.filter((d) => nascosti || !d.nascosto), quantiNascosti = docs.filter((d) => d.nascosto).length;
  const atex = docs.some((d) => d.categoria === "atex" && !d.nascosto);

  return <section id="documentazione" aria-labelledby="h-doc" className="mt-6 rounded-lg border border-accent/60 bg-card p-5">
    <h2 id="h-doc" className="font-display text-lg font-semibold">1 · Documentazione del progetto</h2>
    <p className="mt-1 text-sm text-muted-foreground">Trascina qui planimetrie, prospetti e sezioni, relazioni, classificazione delle zone ATEX, foto e altri documenti ricevuti (fino a 500 MB a file: i file grandi si caricano a pezzi). Restano nel progetto, anche per i colleghi con cui lo condividi.</p>
    <div role="button" tabIndex={0} aria-label="Trascina i documenti o scegli i file"
      className={`mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 text-center text-sm ${trascina ? "border-primary bg-primary/5" : "border-input"}`}
      onClick={() => input.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setTrascina(true); }} onDragLeave={() => setTrascina(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setTrascina(false); const l = [...e.dataTransfer.files]; if (l.length) void carica(l); }}>
      <FileUp className="size-7 text-primary" strokeWidth={1.5} />
      <span><b>Trascina qui i documenti</b> oppure tocca per sceglierli</span>
      <span className="text-xs text-muted-foreground">PDF, DWG, DXF, IFC e modelli 3D, Word, Excel, immagini, ZIP… · disegni e modelli si aprono da soli per ricavare l'edificio</span>
    </div>
    <input ref={input} type="file" multiple className="hidden" aria-label="Scegli i documenti" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.currentTarget.value = ""; if (l.length) void carica(l); }} />
    {busy && <p role="status" className="mt-2 text-sm">{busy}</p>}
    {msg && <p role="status" className="mt-2 border-l-4 border-accent pl-3 text-sm">{msg}</p>}
    {atex && <p className="mt-3 rounded-md border-l-4 border-primary bg-muted px-3 py-2 text-sm">Ci sono zone ATEX: tienine conto nell'analisi del rischio (<Link to="/rischio" className="text-primary underline">Analisi del rischio</Link>) e nella posizione di aste, conduttori e distanze di separazione.</p>}
    {onImportaModello && perEdificio().length > 0 && <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button disabled={!!busy} onClick={() => void importaTutti()}><Boxes />Usa per l'edificio{perEdificio().length > 1 ? ` (${perEdificio().length} disegni insieme)` : ""}</Button>
      <span className="text-sm text-muted-foreground">{perEdificio().length > 1 ? "Planimetria, prospetti e sezioni dell'elenco si usano tutti insieme; quelli che non servono nascondili con l'occhio." : `Ricava l'edificio da ${perEdificio()[0]!.nome}.`}</span>
    </div>}
    {visibili.length > 0 && <ul className="mt-3 divide-y rounded-md border text-sm">{visibili.map((d) => <li key={d.id} className={`flex flex-wrap items-center gap-2 p-2 ${d.nascosto ? "opacity-60" : ""}`}>
      <span className="min-w-0 flex-1"><b className="break-all">{d.nome}</b><span className="block text-xs text-muted-foreground">{dimensioneLeggibile(d.dimensione)} · {d.data ? new Date(d.data).toLocaleDateString("it-IT") : ""}{d.autore ? ` · ${d.autore}` : ""}</span>
        {(dwgPesante(d) || conv[d.percorso]) && <span className={`block text-xs ${conv[d.percorso]?.stato === "errore" ? "text-destructive" : "text-muted-foreground"}`}>{testoStato(conv[d.percorso]) || "DWG pesante: il browser potrebbe non riuscire a leggerlo. Premi «Converti» per prepararne una versione leggera (l'originale resta)."}</span>}</span>
      <select className="h-8 rounded-md border bg-background px-2 text-xs" aria-label={`Tipo di ${d.nome}`} value={d.categoria} onChange={(e) => cambia(d.id, { categoria: e.target.value as CategoriaDocumento })}>{CATEGORIE_DOCUMENTO.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
      <Button size="sm" variant="outline" onClick={() => void apri(d)}><ExternalLink />Apri</Button>
      {conv[d.percorso]?.stato === "fatto" && <Button size="sm" variant="outline" disabled={!!busy} title="Scarica la versione leggera del disegno (DXF), per aprirla nel CAD o mandarla a chi controlla" onClick={() => void scaricaLeggero(d)}><Download />DXF leggero</Button>}
      {/\.dwg$/i.test(d.nome) && (!conv[d.percorso] || conv[d.percorso]?.stato === "errore") && <Button size="sm" variant="outline" disabled={!!busy} title="Prepara una versione leggera del disegno su un computer esterno (pochi minuti)" onClick={() => void converti(d)}><RefreshCw />{conv[d.percorso] ? "Riprova la conversione" : "Converti"}</Button>}
      <Button size="sm" variant="ghost" title={d.nascosto ? "Mostra di nuovo" : "Nascondi dall'elenco (il file resta)"} aria-label={d.nascosto ? `Mostra ${d.nome}` : `Nascondi ${d.nome}`} onClick={() => cambia(d.id, { nascosto: !d.nascosto })}>{d.nascosto ? <Eye /> : <EyeOff />}</Button>
      <Button size="sm" variant="ghost" className="text-destructive" title="Elimina dal progetto (per esempio un file che non si riesce a caricare)" aria-label={`Elimina ${d.nome}`} onClick={() => elimina(d)}><Trash2 /></Button>
    </li>)}</ul>}
    {quantiNascosti > 0 && <button type="button" className="mt-2 text-xs text-muted-foreground underline" onClick={() => setNascosti(!nascosti)}>{nascosti ? "Nascondi" : "Mostra"} i documenti nascosti ({quantiNascosti})</button>}
  </section>;
}
