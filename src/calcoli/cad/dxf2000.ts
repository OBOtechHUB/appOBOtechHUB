/**
 * Scrittore DXF 2000 (AC1015) dello stesso disegno scritto in R12 da `ScrittoreDXF`.
 * In più rispetto all'R12: spessori di linea per layer (come la tabella di stampa del PDF), layer del modello 3D
 * segnati «non stampare», testi con le lettere accentate vere, polilinee leggere (LWPOLYLINE).
 * Il file R12 resta quello predefinito: questo è un secondo file per chi lavora con AutoCAD/ZWCAD recenti.
 * Struttura del file: HEADER, CLASSES, TABLES (con BLOCK_RECORD), BLOCKS, ENTITIES, OBJECTS (dizionari e layout),
 * ogni oggetto con il suo identificativo (handle) e il proprietario. Logica pura, nessuna dipendenza.
 */
import type { ContenutoDXF } from "./dxf12";
import { TIPI_LINEA } from "./standard";
import { penna } from "./pdfTavole";

/** Testo per DXF 2000: una riga, gradi e diametro con i codici del CAD, lettere non ASCII come \U+XXXX. */
export function testoDxf2000(v: unknown): string {
  let r = "";
  for (const c of String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/°/g, "%%d").replace(/[Ø⌀]/g, "%%c")) {
    const k = c.codePointAt(0)!;
    if (k >= 0x20 && k <= 0x7e) r += c;
    else if (k < 0x20 || k === 0x7f) r += " ";
    else if (k <= 0xffff) r += `\\U+${k.toString(16).toUpperCase().padStart(4, "0")}`;
    else r += "?";
  }
  return r;
}

/** Spessori di linea ammessi dal DXF (centesimi di millimetro). */
const SPESSORI = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];
/** Spessore di linea del layer (centesimi di mm) dall'indice colore, uguale alla stampa PDF. */
export function spessoreLayer(aci: number): number {
  const v = Math.round(penna(aci).mm * 100);
  return SPESSORI.reduce((m, s) => (Math.abs(s - v) < Math.abs(m - v) ? s : m), SPESSORI[0]!);
}

type Coppia = [string, string];
interface Entita { tipo: string; c: Coppia[] }

/** Righe (codice, valore, …) → entità: ogni entità comincia con il codice 0. */
function entitaDa(righe: readonly string[]): Entita[] {
  const out: Entita[] = [];
  for (let i = 0; i + 1 < righe.length; i += 2) {
    const codice = righe[i]!, valore = righe[i + 1]!;
    if (codice === "0") out.push({ tipo: valore, c: [] });
    else out[out.length - 1]?.c.push([codice, valore]);
  }
  return out;
}

const num = (v: number) => (Number.isFinite(v) ? (Math.abs(v) < 1e-9 ? "0" : Number(v.toFixed(6)).toString()) : "0");

export function dxf2000(d: ContenutoDXF): string {
  const r: string[] = [];
  const w = (...c: (string | number)[]) => { for (let i = 0; i < c.length; i += 2) r.push(String(c[i]), typeof c[i + 1] === "number" ? num(c[i + 1] as number) : String(c[i + 1])); };
  let prossimo = 1;
  const nuovo = () => (prossimo++).toString(16).toUpperCase();

  // ---------------- identificativi fissi
  const H = {
    tVport: nuovo(), tLtype: nuovo(), tLayer: nuovo(), tStyle: nuovo(), tView: nuovo(), tUcs: nuovo(), tAppid: nuovo(), tDimstyle: nuovo(), tBlockRecord: nuovo(),
    radice: nuovo(), gruppi: nuovo(), layout: nuovo(), stiliStampa: nuovo(), segnaposto: nuovo(),
    brModello: nuovo(), brCarta: nuovo(), layoutModello: nuovo(), layoutCarta: nuovo(),
  };
  const blocchi = d.blocchi.map((b) => ({ ...b, br: nuovo() }));
  const larghezza = Math.max(d.max[0] - d.min[0], 1), altezza = Math.max(d.max[1] - d.min[1], 1);

  // ---------------- entità: da R12 a 2000
  const righe: string[] = [];
  const e = (...c: (string | number)[]) => { for (let i = 0; i < c.length; i += 2) righe.push(String(c[i]), typeof c[i + 1] === "number" ? num(c[i + 1] as number) : String(c[i + 1])); };
  const prendi = (x: Entita, codice: string) => x.c.find((p) => p[0] === codice)?.[1];
  const copia = (x: Entita, codici: string[]) => { for (const k of codici) { const v = prendi(x, k); if (v !== undefined) e(k, v); } };
  const testa = (x: Entita, tipo: string, proprietario: string, carta: boolean): string => {
    const h = nuovo();
    e(0, tipo, 5, h, 330, proprietario, 100, "AcDbEntity");
    if (carta) e(67, 1);
    e(8, prendi(x, "8") ?? "0");
    return h;
  };
  const testoBase = (x: Entita, conRotazione: boolean) => {
    e(100, "AcDbText");
    copia(x, ["10", "20", "30", "40"]);
    e(1, testoDxf2000(prendi(x, "1") ?? ""));
    if (conRotazione) copia(x, ["50"]);
    copia(x, ["7", "72", "11", "21", "31"]);
  };

  function scrivi(lista: Entita[], proprietario: string, carta = false) {
    for (let i = 0; i < lista.length; i++) {
      const x = lista[i]!;
      switch (x.tipo) {
        case "LINE": testa(x, "LINE", proprietario, carta); e(100, "AcDbLine"); copia(x, ["10", "20", "30", "11", "21", "31"]); break;
        case "CIRCLE": testa(x, "CIRCLE", proprietario, carta); e(100, "AcDbCircle"); copia(x, ["10", "20", "30", "40"]); break;
        case "ARC": testa(x, "ARC", proprietario, carta); e(100, "AcDbCircle"); copia(x, ["10", "20", "30", "40"]); e(100, "AcDbArc"); copia(x, ["50", "51"]); break;
        case "3DFACE": testa(x, "3DFACE", proprietario, carta); e(100, "AcDbFace"); copia(x, ["10", "20", "30", "11", "21", "31", "12", "22", "32", "13", "23", "33"]); break;
        case "SOLID": testa(x, "SOLID", proprietario, carta); e(100, "AcDbTrace"); copia(x, ["10", "20", "30", "11", "21", "31", "12", "22", "32", "13", "23", "33"]); break;
        case "TEXT": {
          testa(x, "TEXT", proprietario, carta); testoBase(x, true);
          e(100, "AcDbText"); copia(x, ["73"]);
          break;
        }
        case "ATTDEF": {
          testa(x, "ATTDEF", proprietario, carta); testoBase(x, true);
          e(100, "AcDbAttributeDefinition", 3, testoDxf2000(prendi(x, "3") ?? ""), 2, prendi(x, "2") ?? "", 70, prendi(x, "70") ?? "0"); copia(x, ["74"]);
          break;
        }
        case "INSERT": {
          const h = testa(x, "INSERT", proprietario, carta);
          e(100, "AcDbBlockReference"); copia(x, ["66", "2", "10", "20", "30", "41", "42", "43", "50"]);
          if (prendi(x, "66") === "1") {
            // attributi fino a SEQEND: appartengono all'inserimento
            for (i++; i < lista.length && lista[i]!.tipo === "ATTRIB"; i++) {
              const a = lista[i]!;
              testa(a, "ATTRIB", h, carta); testoBase(a, true);
              e(100, "AcDbAttribute", 2, prendi(a, "2") ?? "", 70, prendi(a, "70") ?? "0"); copia(a, ["74"]);
            }
            const fine = lista[i];
            if (fine?.tipo !== "SEQEND") throw new Error("DXF 2000: inserimento con attributi senza SEQEND.");
            testa(fine, "SEQEND", h, carta);
          }
          break;
        }
        case "POLYLINE": {
          const bandiere = Number(prendi(x, "70") ?? 0), vertici: Entita[] = [];
          for (i++; i < lista.length && lista[i]!.tipo === "VERTEX"; i++) vertici.push(lista[i]!);
          const fine = lista[i];
          if (fine?.tipo !== "SEQEND") throw new Error("DXF 2000: polilinea senza SEQEND.");
          if (bandiere & 8) {
            const h = testa(x, "POLYLINE", proprietario, carta);
            e(100, "AcDb3dPolyline", 66, 1, 10, 0, 20, 0, 30, 0, 70, bandiere);
            for (const v of vertici) { testa(v, "VERTEX", h, carta); e(100, "AcDbVertex", 100, "AcDb3dPolylineVertex"); copia(v, ["10", "20", "30"]); e(70, 32); }
            testa(fine, "SEQEND", h, carta);
          } else {
            testa(x, "LWPOLYLINE", proprietario, carta);
            e(100, "AcDbPolyline", 90, vertici.length, 70, bandiere & 1);
            const quota = Number(prendi(x, "30") ?? 0);
            if (quota) e(38, quota);
            for (const v of vertici) copia(v, ["10", "20"]);
          }
          break;
        }
        default: throw new Error(`DXF 2000: entità ${x.tipo} non prevista.`);
      }
    }
  }

  // blocchi ed entità si preparano prima (servono gli identificativi), poi si scrive il file nell'ordine giusto
  const sezioneBlocchi: string[] = [];
  const bloccoVuoto = (nome: string, br: string, carta: boolean) => {
    e(0, "BLOCK", 5, nuovo(), 330, br, 100, "AcDbEntity"); if (carta) e(67, 1);
    e(8, "0", 100, "AcDbBlockBegin", 2, nome, 70, 0, 10, 0, 20, 0, 30, 0, 3, nome, 1, "");
    e(0, "ENDBLK", 5, nuovo(), 330, br, 100, "AcDbEntity"); if (carta) e(67, 1);
    e(8, "0", 100, "AcDbBlockEnd");
  };
  bloccoVuoto("*Model_Space", H.brModello, false);
  bloccoVuoto("*Paper_Space", H.brCarta, true);
  for (const b of blocchi) {
    const lista = entitaDa(b.righe);
    e(0, "BLOCK", 5, nuovo(), 330, b.br, 100, "AcDbEntity", 8, "0", 100, "AcDbBlockBegin", 2, b.nome, 70, lista.some((x) => x.tipo === "ATTDEF") ? 2 : 0, 10, 0, 20, 0, 30, 0, 3, b.nome, 1, "");
    scrivi(lista, b.br);
    e(0, "ENDBLK", 5, nuovo(), 330, b.br, 100, "AcDbEntity", 8, "0", 100, "AcDbBlockEnd");
  }
  sezioneBlocchi.push(...righe); righe.length = 0;
  scrivi(entitaDa(d.entita), H.brModello);
  const sezioneEntita = righe.slice(); righe.length = 0;

  // identificativi delle voci di tabella (prima di $HANDSEED, che deve essere più grande di tutti)
  const tipi = Object.entries(TIPI_LINEA);
  const hTipi = { perBlocco: nuovo(), perLayer: nuovo(), continuo: nuovo(), altri: tipi.map(() => nuovo()) };
  const hLayer0 = nuovo(), hLayer = d.layer.map(() => nuovo());
  const hStili = [nuovo(), nuovo()], hVport = nuovo(), hAppid = nuovo(), hDimstyle = nuovo();

  // ---------------- HEADER
  w(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1015", 9, "$DWGCODEPAGE", 3, "ANSI_1252", 9, "$INSBASE", 10, 0, 20, 0, 30, 0,
    9, "$EXTMIN", 10, d.min[0], 20, d.min[1], 30, 0, 9, "$EXTMAX", 10, d.max[0], 20, d.max[1], 30, 0,
    9, "$LIMMIN", 10, d.min[0], 20, d.min[1], 9, "$LIMMAX", 10, d.max[0], 20, d.max[1],
    9, "$LTSCALE", 40, d.ltscale, 9, "$TEXTSTYLE", 7, "LPS", 9, "$CLAYER", 8, "0", 9, "$CELTYPE", 6, "ByLayer", 9, "$CECOLOR", 62, 256,
    9, "$HANDSEED", 5, prossimo.toString(16).toUpperCase(), 9, "$MEASUREMENT", 70, 1, 9, "$INSUNITS", 70, 6, 9, "$LWDISPLAY", 290, 1, 0, "ENDSEC");

  // ---------------- CLASSES
  w(0, "SECTION", 2, "CLASSES");
  for (const [dxf, cpp] of [["ACDBDICTIONARYWDFLT", "AcDbDictionaryWithDefault"], ["ACDBPLACEHOLDER", "AcDbPlaceHolder"], ["LAYOUT", "AcDbLayout"]])
    w(0, "CLASS", 1, dxf!, 2, cpp!, 3, "ObjectDBX Classes", 90, 0, 280, 0, 281, 0);
  w(0, "ENDSEC");

  // ---------------- TABLES
  const tabella = (nome: string, h: string, voci: number) => w(0, "TABLE", 2, nome, 5, h, 330, 0, 100, "AcDbSymbolTable", 70, voci);
  w(0, "SECTION", 2, "TABLES");
  tabella("VPORT", H.tVport, 1);
  w(0, "VPORT", 5, hVport, 330, H.tVport, 100, "AcDbSymbolTableRecord", 100, "AcDbViewportTableRecord", 2, "*ACTIVE", 70, 0,
    10, 0, 20, 0, 11, 1, 21, 1, 12, d.min[0] + larghezza / 2, 22, d.min[1] + altezza / 2, 13, 0, 23, 0, 14, 0.5, 24, 0.5, 15, 0.5, 25, 0.5,
    16, 0, 26, 0, 36, 1, 17, 0, 27, 0, 37, 0, 40, altezza * 1.05, 41, Math.max(larghezza / altezza, 0.1), 42, 50, 43, 0, 44, 0, 50, 0, 51, 0,
    71, 0, 72, 100, 73, 1, 74, 3, 75, 0, 76, 0, 77, 0, 78, 0);
  w(0, "ENDTAB");
  tabella("LTYPE", H.tLtype, tipi.length + 3);
  const tipoLinea = (h: string, nome: string, descr: string, schema: number[]) => {
    w(0, "LTYPE", 5, h, 330, H.tLtype, 100, "AcDbSymbolTableRecord", 100, "AcDbLinetypeTableRecord", 2, nome, 70, 0, 3, descr, 72, 65, 73, schema.length, 40, schema.reduce((s, v) => s + Math.abs(v), 0));
    for (const v of schema) w(49, v, 74, 0);
  };
  tipoLinea(hTipi.perBlocco, "ByBlock", "", []);
  tipoLinea(hTipi.perLayer, "ByLayer", "", []);
  tipoLinea(hTipi.continuo, "CONTINUOUS", "Solid line", []);
  tipi.forEach(([nome, t], i) => tipoLinea(hTipi.altri[i]!, nome, t.descrizione, t.schema));
  w(0, "ENDTAB");
  tabella("LAYER", H.tLayer, d.layer.length + 1);
  const layer = (h: string, nome: string, colore: number, linea: string, stampa: boolean, spessore: number) => {
    w(0, "LAYER", 5, h, 330, H.tLayer, 100, "AcDbSymbolTableRecord", 100, "AcDbLayerTableRecord", 2, nome, 70, 0, 62, colore, 6, linea);
    if (!stampa) w(290, 0);
    w(370, spessore, 390, H.segnaposto);
  };
  layer(hLayer0, "0", 7, "CONTINUOUS", true, -3);
  d.layer.forEach((l, i) => layer(hLayer[i]!, l.nome, l.colore, l.linea, l.stampa !== false, spessoreLayer(l.colore)));
  w(0, "ENDTAB");
  tabella("STYLE", H.tStyle, 2);
  const stile = (h: string, nome: string, font: string) => w(0, "STYLE", 5, h, 330, H.tStyle, 100, "AcDbSymbolTableRecord", 100, "AcDbTextStyleTableRecord", 2, nome, 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 0.25, 3, font, 4, "");
  stile(hStili[0]!, "Standard", "txt");
  stile(hStili[1]!, "LPS", "arial.ttf");
  w(0, "ENDTAB");
  tabella("VIEW", H.tView, 0); w(0, "ENDTAB");
  tabella("UCS", H.tUcs, 0); w(0, "ENDTAB");
  tabella("APPID", H.tAppid, 1);
  w(0, "APPID", 5, hAppid, 330, H.tAppid, 100, "AcDbSymbolTableRecord", 100, "AcDbRegAppTableRecord", 2, "ACAD", 70, 0, 0, "ENDTAB");
  tabella("DIMSTYLE", H.tDimstyle, 1);
  w(100, "AcDbDimStyleTable", 71, 1);
  w(0, "DIMSTYLE", 105, hDimstyle, 330, H.tDimstyle, 100, "AcDbSymbolTableRecord", 100, "AcDbDimStyleTableRecord", 2, "Standard", 70, 0, 0, "ENDTAB");
  tabella("BLOCK_RECORD", H.tBlockRecord, blocchi.length + 2);
  const registro = (h: string, nome: string, lay: string) => w(0, "BLOCK_RECORD", 5, h, 330, H.tBlockRecord, 100, "AcDbSymbolTableRecord", 100, "AcDbBlockTableRecord", 2, nome, 340, lay);
  registro(H.brModello, "*Model_Space", H.layoutModello);
  registro(H.brCarta, "*Paper_Space", H.layoutCarta);
  for (const b of blocchi) registro(b.br, b.nome, "0");
  w(0, "ENDTAB", 0, "ENDSEC");

  // ---------------- BLOCKS ed ENTITIES
  w(0, "SECTION", 2, "BLOCKS"); for (const x of sezioneBlocchi) r.push(x); w(0, "ENDSEC");
  w(0, "SECTION", 2, "ENTITIES"); for (const x of sezioneEntita) r.push(x); w(0, "ENDSEC");

  // ---------------- OBJECTS
  w(0, "SECTION", 2, "OBJECTS");
  w(0, "DICTIONARY", 5, H.radice, 330, 0, 100, "AcDbDictionary", 281, 1, 3, "ACAD_GROUP", 350, H.gruppi, 3, "ACAD_LAYOUT", 350, H.layout, 3, "ACAD_PLOTSTYLENAME", 350, H.stiliStampa);
  w(0, "DICTIONARY", 5, H.gruppi, 330, H.radice, 100, "AcDbDictionary", 281, 1);
  w(0, "DICTIONARY", 5, H.layout, 330, H.radice, 100, "AcDbDictionary", 281, 1, 3, "Layout1", 350, H.layoutCarta, 3, "Model", 350, H.layoutModello);
  w(0, "ACDBDICTIONARYWDFLT", 5, H.stiliStampa, 330, H.radice, 100, "AcDbDictionary", 281, 1, 3, "Normal", 350, H.segnaposto, 100, "AcDbDictionaryWithDefault", 340, H.segnaposto);
  w(0, "ACDBPLACEHOLDER", 5, H.segnaposto, 330, H.stiliStampa);
  const foglio = (h: string, nome: string, ordine: number, br: string, modello: boolean) => {
    w(0, "LAYOUT", 5, h, 330, H.layout, 100, "AcDbPlotSettings", 1, "", 2, "none_device", 4, "", 6, "",
      40, 0, 41, 0, 42, 0, 43, 0, 44, modello ? 0 : 420, 45, modello ? 0 : 297, 46, 0, 47, 0, 48, 0, 49, 0, 140, 0, 141, 0, 142, 1, 143, 1,
      70, modello ? 1712 : 688, 72, modello ? 0 : 1, 73, 0, 74, modello ? 0 : 5, 7, "", 75, 16, 147, 1, 148, 0, 149, 0,
      100, "AcDbLayout", 1, nome, 70, 1, 71, ordine);
    if (modello) w(10, d.min[0], 20, d.min[1], 11, d.max[0], 21, d.max[1], 12, 0, 22, 0, 32, 0, 14, d.min[0], 24, d.min[1], 34, 0, 15, d.max[0], 25, d.max[1], 35, 0);
    else w(10, 0, 20, 0, 11, 420, 21, 297, 12, 0, 22, 0, 32, 0, 14, 0, 24, 0, 34, 0, 15, 0, 25, 0, 35, 0);
    w(146, 0, 13, 0, 23, 0, 33, 0, 16, 1, 26, 0, 36, 0, 17, 0, 27, 1, 37, 0, 76, 0, 330, br);
  };
  foglio(H.layoutModello, "Model", 0, H.brModello, true);
  foglio(H.layoutCarta, "Layout1", 1, H.brCarta, false);
  w(0, "ENDSEC", 0, "EOF");
  return r.join("\r\n") + "\r\n";
}
