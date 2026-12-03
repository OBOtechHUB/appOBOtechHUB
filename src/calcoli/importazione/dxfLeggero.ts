/**
 * DXF «leggero»: da un DXF qualsiasi (anche di diversi GB) tiene solo quello che serve all'importazione
 * dell'edificio – linee, polilinee, archi, cerchi, ellissi, spline, blocchi inseriti e testi dello spazio modello –
 * e butta il resto (retini, quote, solidi 3D, attributi, tabelle, dati estesi, spazio carta, blocchi mai usati).
 *
 * Lavora a coppie «codice, valore» lette una alla volta, senza mai tenere il file in memoria: lo usa la conversione
 * esterna dei DWG troppo pesanti per il browser (scripts/converti-dwg.ts), che legge il file due volte:
 * prima `blocchiUsati`, poi `alleggerisci`.
 */

export type Coppia = [codice: number, valore: string];

const TIPI = new Set(["LINE", "LWPOLYLINE", "POLYLINE", "VERTEX", "SEQEND", "ARC", "CIRCLE", "ELLIPSE", "SPLINE", "INSERT", "TEXT", "MTEXT"]);
const maiuscolo = (s: string) => s.trim().toUpperCase();
const spazioCarta = (nome: string) => /^\*PAPER_SPACE/i.test(nome.trim());
const spazioModello = (nome: string) => /^\*MODEL_SPACE/i.test(nome.trim());

/** Le righe di un DXF a due a due: codice (numero intero) e valore. */
export async function* coppieDaRighe(righe: AsyncIterable<string> | Iterable<string>): AsyncGenerator<Coppia> {
  let codice: number | null = null;
  for await (const r of righe as AsyncIterable<string>) {
    if (codice === null) { const n = Number.parseInt(r, 10); if (Number.isFinite(n)) codice = n; continue; }
    yield [codice, r.replace(/\r$/, "").trim()];
    codice = null;
  }
}

/** Entità lette una alla volta, con la sezione e (dentro BLOCKS) il blocco a cui appartengono. */
async function* entita(coppie: AsyncIterable<Coppia>): AsyncGenerator<{ sezione: string; blocco: string | null; tipo: string; dati: Coppia[] }> {
  let sezione = "", attesaNome = false, blocco: string | null = null;
  let tipo = "", dati: Coppia[] = [];
  const chiudi = function* () { if (tipo) yield { sezione, blocco, tipo, dati }; tipo = ""; dati = []; };
  for await (const [c, v] of coppie) {
    if (attesaNome) { attesaNome = false; if (c === 2) { sezione = maiuscolo(v); continue; } }
    if (c === 0) {
      yield* chiudi();
      const t = maiuscolo(v);
      if (t === "SECTION") { attesaNome = true; sezione = ""; blocco = null; continue; }
      if (t === "ENDSEC") { sezione = ""; blocco = null; continue; }
      if (t === "EOF") break;
      tipo = t; dati = [];
      continue;
    }
    if (!tipo) { if (sezione === "HEADER") yield { sezione, blocco: null, tipo: "$", dati: [[c, v]] }; continue; }
    dati.push([c, v]);
    if (sezione === "BLOCKS" && tipo === "BLOCK" && c === 2) blocco = v;
  }
  yield* chiudi();
}

const valore = (dati: Coppia[], codice: number) => dati.find((d) => d[0] === codice)?.[1];
const inCarta = (dati: Coppia[]) => valore(dati, 67) === "1";

/** Primo passaggio: i nomi (in maiuscolo) dei blocchi davvero inseriti nello spazio modello, anche uno dentro l'altro. */
export async function blocchiUsati(coppie: AsyncIterable<Coppia>): Promise<Set<string>> {
  const radici = new Set<string>(), dentro = new Map<string, Set<string>>();
  for await (const e of entita(coppie)) {
    if (e.tipo !== "INSERT" || inCarta(e.dati)) continue;
    const nome = maiuscolo(valore(e.dati, 2) ?? ""); if (!nome) continue;
    if (e.sezione === "ENTITIES" || (e.sezione === "BLOCKS" && e.blocco && spazioModello(e.blocco))) radici.add(nome);
    else if (e.sezione === "BLOCKS" && e.blocco && !spazioCarta(e.blocco)) {
      const k = maiuscolo(e.blocco); let s = dentro.get(k); if (!s) dentro.set(k, (s = new Set())); s.add(nome);
    }
  }
  const usati = new Set<string>(), coda = [...radici];
  while (coda.length) { const n = coda.pop() as string; if (usati.has(n)) continue; usati.add(n); for (const f of dentro.get(n) ?? []) coda.push(f); }
  return usati;
}

/** Numeri con al massimo 5 decimali e senza zeri inutili (0,01 mm con disegni in metri). */
function numero(v: string): string {
  const n = Number.parseFloat(v); if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 1e5) / 1e5;
  return Object.is(r, -0) ? "0" : String(r);
}
const intero = (v: string) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? String(n) : "0"; };

/** I soli codici utili di un'entità, già ripuliti. */
function pulita(tipo: string, dati: Coppia[]): Coppia[] {
  const out: Coppia[] = [];
  for (const [c, v] of dati) {
    if (c === 8) out.push([8, v || "0"]);
    else if (c === 2) { if (tipo === "INSERT" || tipo === "BLOCK") out.push([2, v]); }
    else if (c === 1 || c === 3) { if (tipo === "TEXT" || tipo === "MTEXT") out.push([c, v.slice(0, 250)]); }
    else if ((c >= 10 && c <= 59) || (c >= 210 && c <= 239)) out.push([c, numero(v)]);
    else if (c === 66) { if (tipo === "POLYLINE") out.push([66, "1"]); }
    else if ((c >= 70 && c <= 78) || c === 90) out.push([c, intero(v)]);
  }
  return out;
}

export type StatisticheDxf = { tenute: Record<string, number>; scartate: number; blocchi: number; blocchiScartati: number; unita: string | null };

/**
 * Secondo passaggio: scrive il DXF leggero. `usati` = risultato di `blocchiUsati` (null = tieni tutti i blocchi).
 * `scrivi` riceve il testo a pezzi.
 */
export async function alleggerisci(coppie: AsyncIterable<Coppia>, usati: Set<string> | null, scrivi: (testo: string) => void | Promise<void>): Promise<StatisticheDxf> {
  const st: StatisticheDxf = { tenute: {}, scartate: 0, blocchi: 0, blocchiScartati: 0, unita: null };
  let pezzo = "";
  const righe = async (dati: Coppia[]) => { for (const [c, v] of dati) pezzo += `${c}\n${v}\n`; if (pezzo.length > 1 << 20) { const p = pezzo; pezzo = ""; await scrivi(p); } };
  let sezioneAperta = "", attesaUnita = false, bloccoTenuto = false, bloccoAperto = false, inPoli = false;
  const apri = async (s: string) => { if (sezioneAperta === s) return; if (sezioneAperta) await righe([[0, "ENDSEC"]]); sezioneAperta = s; if (s) await righe([[0, "SECTION"], [2, s]]); };
  // una polilinea a vertici deve sempre finire con SEQEND: senza, il lettore DXF dell'app non ne esce più
  const chiudiPoli = async () => { if (inPoli) { inPoli = false; await righe([[0, "SEQEND"], [8, "0"]]); } };
  const chiudiBlocco = async () => { if (!bloccoAperto) return; if (bloccoTenuto) { await chiudiPoli(); await righe([[0, "ENDBLK"], [8, "0"]]); } bloccoAperto = false; bloccoTenuto = false; inPoli = false; };
  const geometria = async (tipo: string, dati: Coppia[]) => {
    const diPoli = tipo === "VERTEX" || tipo === "SEQEND";
    if (!diPoli) await chiudiPoli();
    if (!TIPI.has(tipo) || inCarta(dati)) { st.scartate++; return; }
    if (diPoli) { if (!inPoli) { st.scartate++; return; } if (tipo === "SEQEND") inPoli = false; }
    else inPoli = tipo === "POLYLINE";
    await righe([[0, tipo], ...pulita(tipo, dati)]);
    if (tipo !== "VERTEX" && tipo !== "SEQEND") st.tenute[tipo] = (st.tenute[tipo] ?? 0) + 1;
  };

  for await (const e of entita(coppie)) {
    if (e.sezione === "HEADER") {
      const [c, v] = e.dati[0] as Coppia;
      if (c === 9) attesaUnita = maiuscolo(v) === "$INSUNITS"; else if (attesaUnita && c === 70) { st.unita = intero(v); attesaUnita = false; }
      continue;
    }
    if (e.sezione !== "BLOCKS" && e.sezione !== "ENTITIES") continue;
    if (!sezioneAperta) { // l'intestazione minima si scrive una volta sola, prima della prima sezione di disegno
      await righe([[0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, "AC1009"], ...(st.unita ? ([[9, "$INSUNITS"], [70, st.unita]] as Coppia[]) : []), [0, "ENDSEC"]]);
    }
    if (e.sezione === "BLOCKS") {
      await apri("BLOCKS");
      if (e.tipo === "BLOCK") {
        await chiudiBlocco();
        const nome = valore(e.dati, 2) ?? "";
        bloccoAperto = true;
        bloccoTenuto = !!nome && !spazioCarta(nome) && !spazioModello(nome) && (!usati || usati.has(maiuscolo(nome)));
        if (bloccoTenuto) { st.blocchi++; await righe([[0, "BLOCK"], [8, "0"], [2, nome], [70, "0"], [10, numero(valore(e.dati, 10) ?? "0")], [20, numero(valore(e.dati, 20) ?? "0")], [30, numero(valore(e.dati, 30) ?? "0")]]); }
        else st.blocchiScartati++;
      } else if (e.tipo === "ENDBLK") await chiudiBlocco();
      else if (bloccoAperto && bloccoTenuto) await geometria(e.tipo, e.dati);
      else if (bloccoAperto && e.blocco && spazioModello(e.blocco)) { /* le entità dello spazio modello stanno già in ENTITIES */ }
      else st.scartate++;
      continue;
    }
    await chiudiBlocco();
    await apri("ENTITIES");
    await geometria(e.tipo, e.dati);
  }
  await chiudiBlocco();
  await chiudiPoli();
  if (!sezioneAperta) { await righe([[0, "SECTION"], [2, "ENTITIES"]]); sezioneAperta = "ENTITIES"; }
  await apri("");
  await righe([[0, "EOF"]]);
  if (pezzo) await scrivi(pezzo);
  return st;
}
