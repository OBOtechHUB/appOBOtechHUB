import { describe, expect, it } from "vitest";
import DxfParser from "dxf-parser";
import { generaTavola } from "./tavolaDXF";
import { esempio } from "./esempioTavola";
import { ScrittoreDXF } from "./dxf12";
import { dxf2000, spessoreLayer, testoDxf2000 } from "./dxf2000";
import { LAYER_LPS } from "./standard";

type Coppia = [number, string];
export function coppie(testo: string): Coppia[] {
  const righe = testo.split(/\r\n/); if (righe.at(-1) === "") righe.pop();
  if (righe.length % 2) throw new Error("numero di righe dispari");
  const c: Coppia[] = [];
  for (let i = 0; i < righe.length; i += 2) { const k = Number(righe[i]); if (!Number.isInteger(k)) throw new Error(`codice non numerico alla riga ${i + 1}: ${righe[i]}`); c.push([k, righe[i + 1]!]); }
  return c;
}
interface Oggetto { tipo: string; sezione: string; c: Coppia[] }
export function oggetti(testo: string): Oggetto[] {
  const out: Oggetto[] = []; let sezione = "";
  const c = coppie(testo);
  for (let i = 0; i < c.length; i++) {
    const [k, v] = c[i]!;
    if (k === 0 && v === "SECTION") { sezione = c[i + 1]![1]; i++; continue; }
    if (k === 0) out.push({ tipo: v, sezione, c: [] }); else out.at(-1)?.c.push([k, v]);
  }
  return out;
}
const conta = (o: Oggetto[], tipo: string, sezione?: string) => o.filter((x) => x.tipo === tipo && (!sezione || x.sezione === sezione)).length;

/** Controllo strutturale di un DXF 2000: identificativi unici, proprietari esistenti, $HANDSEED, sottoclassi, tabelle, layout. */
export function controllaDxf2000(testo: string): string[] {
  const err: string[] = [], o = oggetti(testo);
  const sezioni = coppie(testo).filter(([k, v], i, a) => k === 2 && a[i - 1]?.[0] === 0 && a[i - 1]?.[1] === "SECTION").map(([, v]) => v);
  if (sezioni.join(",") !== "HEADER,CLASSES,TABLES,BLOCKS,ENTITIES,OBJECTS") err.push(`sezioni: ${sezioni.join(",")}`);
  if (o.at(-1)?.tipo !== "EOF") err.push("manca EOF");
  const handle = new Map<string, Oggetto>();
  for (const x of o) {
    if (["ENDSEC", "ENDTAB", "EOF", "CLASS"].includes(x.tipo) || x.sezione === "HEADER") continue;
    const h = x.c.find(([k]) => k === (x.tipo === "DIMSTYLE" ? 105 : 5))?.[1];
    if (!h) { err.push(`${x.tipo} senza identificativo`); continue; }
    if (!/^[0-9A-F]+$/.test(h)) err.push(`identificativo non valido: ${h}`);
    if (handle.has(h)) err.push(`identificativo doppio: ${h}`);
    handle.set(h, x);
  }
  for (const [h, x] of handle) {
    const p = x.c.find(([k]) => k === 330)?.[1];
    if (p === undefined) { err.push(`${x.tipo} ${h} senza proprietario`); continue; }
    if (p !== "0" && !handle.has(p)) err.push(`${x.tipo} ${h}: proprietario ${p} inesistente`);
    for (const [k, v] of x.c) if ([340, 350, 390].includes(k) && v !== "0" && !handle.has(v)) err.push(`${x.tipo} ${h}: riferimento ${k} → ${v} inesistente`);
  }
  const c = coppie(testo), iSeed = c.findIndex(([k, v]) => k === 9 && v === "$HANDSEED");
  const seed = parseInt(c[iSeed + 1]?.[1] ?? "0", 16), massimo = Math.max(...[...handle.keys()].map((h) => parseInt(h, 16)));
  if (!(seed > massimo)) err.push(`$HANDSEED ${seed} non supera l'identificativo più alto ${massimo}`);
  // entità: sottoclasse AcDbEntity e layer definito
  const layer = new Set(o.filter((x) => x.tipo === "LAYER").map((x) => x.c.find(([k]) => k === 2)![1]));
  const tipiLinea = new Set(o.filter((x) => x.tipo === "LTYPE").map((x) => x.c.find(([k]) => k === 2)![1].toUpperCase()));
  for (const x of o.filter((y) => y.tipo === "LAYER")) { const l = x.c.find(([k]) => k === 6)?.[1] ?? ""; if (!tipiLinea.has(l.toUpperCase())) err.push(`tipo linea non definito: ${l}`); }
  const blocchi = new Set(o.filter((x) => x.tipo === "BLOCK").map((x) => x.c.find(([k]) => k === 2)![1]));
  const registri = new Set(o.filter((x) => x.tipo === "BLOCK_RECORD").map((x) => x.c.find(([k]) => k === 2)![1]));
  for (const b of blocchi) if (!registri.has(b)) err.push(`blocco senza BLOCK_RECORD: ${b}`);
  for (const b of registri) if (!blocchi.has(b)) err.push(`BLOCK_RECORD senza blocco: ${b}`);
  if (conta(o, "BLOCK") !== conta(o, "ENDBLK")) err.push("blocchi non chiusi");
  for (const x of o.filter((y) => y.sezione === "ENTITIES" || (y.sezione === "BLOCKS" && !["BLOCK", "ENDBLK"].includes(y.tipo)))) {
    if (["ENDSEC"].includes(x.tipo)) continue;
    if (x.c[2]?.[0] !== 100 || x.c[2]?.[1] !== "AcDbEntity") err.push(`${x.tipo}: manca AcDbEntity dopo identificativo e proprietario`);
    const l = x.c.find(([k]) => k === 8)?.[1];
    if (!l || !layer.has(l)) err.push(`${x.tipo}: layer non definito ${l}`);
    if (x.tipo === "INSERT" && !blocchi.has(x.c.find(([k]) => k === 2)?.[1] ?? "")) err.push("INSERT di un blocco non definito");
    if (x.tipo === "LWPOLYLINE") { const nv = Number(x.c.find(([k]) => k === 90)?.[1]); if (nv < 2 || x.c.filter(([k]) => k === 10).length !== nv || x.c.filter(([k]) => k === 20).length !== nv) err.push("LWPOLYLINE: numero di vertici incoerente"); }
    if (["ATTRIB", "VERTEX", "SEQEND"].includes(x.tipo)) { const p = handle.get(x.c.find(([k]) => k === 330)![1]); if (!p || !["INSERT", "POLYLINE"].includes(p.tipo)) err.push(`${x.tipo}: il proprietario non è INSERT/POLYLINE`); }
  }
  // tabelle: numero di voci dichiarato
  for (const t of o.filter((x) => x.tipo === "TABLE")) { const nome = t.c.find(([k]) => k === 2)![1], n = Number(t.c.find(([k]) => k === 70)![1]); if (conta(o, nome, "TABLES") !== n) err.push(`tabella ${nome}: ${conta(o, nome, "TABLES")} voci, dichiarate ${n}`); }
  if (conta(o, "LAYOUT") !== 2) err.push("servono i due layout Model e Layout1");
  return err;
}

describe("DXF 2000", () => {
  const r = generaTavola(esempio());
  const testo = dxf2000(r.dxf.contenuto()), r12 = r.dxf.finale();

  it("struttura valida: identificativi, proprietari, tabelle, layout", () => {
    expect(controllaDxf2000(testo)).toEqual([]);
    expect(testo).toContain("AC1015");
  });

  it("stesse entità del file R12 (le polilinee 2D diventano LWPOLYLINE)", () => {
    const a = oggetti(r12), b = oggetti(testo);
    for (const t of ["LINE", "CIRCLE", "ARC", "TEXT", "SOLID", "INSERT", "ATTRIB", "ATTDEF", "3DFACE"]) expect(conta(b, t)).toBe(conta(a, t));
    const poli3d = a.filter((x) => x.tipo === "POLYLINE" && (Number(x.c.find(([k]) => k === 70)?.[1]) & 8)).length;
    expect(conta(b, "POLYLINE")).toBe(poli3d);
    expect(conta(b, "LWPOLYLINE")).toBe(conta(a, "POLYLINE") - poli3d);
    expect(conta(b, "LWPOLYLINE")).toBeGreaterThan(0);
    // stessi blocchi (più spazio modello e spazio carta)
    expect(conta(b, "BLOCK")).toBe(conta(a, "BLOCK") + 2);
  });

  it("lettere accentate vere, spessori e layer 3D non stampati", () => {
    expect(testo).toContain("Citt\\U+00E0 di Castello");
    expect(r12).toContain("Citta' di Castello");
    expect(testoDxf2000("Città · 20° Ø8\n«ok»")).toBe("Citt\\U+00E0 \\U+00B7 20%%d %%c8 \\U+00ABok\\U+00BB");
    const o = oggetti(testo), layer = (n: string) => o.find((x) => x.tipo === "LAYER" && x.c.some(([k, v]) => k === 2 && v === n))!;
    expect(layer(LAYER_LPS.captazione.nome).c.find(([k]) => k === 370)?.[1]).toBe("50");
    expect(layer(LAYER_LPS.quote.nome).c.find(([k]) => k === 370)?.[1]).toBe("18");
    expect(layer(LAYER_LPS.edificio3d.nome).c.find(([k]) => k === 290)?.[1]).toBe("0");
    expect(layer(LAYER_LPS.captazione.nome).c.some(([k]) => k === 290)).toBe(false);
    expect(spessoreLayer(30)).toBe(40);
  });

  it("il file R12 non cambia: i testi restano convertiti in ASCII", () => {
    expect(/[^\x00-\x7f]/.test(r12)).toBe(false);
    expect(/[^\x00-\x7f]/.test(testo)).toBe(false);
  });

  it("polilinee 3D, facce e attributi restano coerenti", () => {
    const w = new ScrittoreDXF([LAYER_LPS.calate3d, LAYER_LPS.testi]);
    w.poli3d(LAYER_LPS.calate3d.nome, [[0, 0, 0], [0, 0, 9], [3, 0, 9]]);
    w.faccia(LAYER_LPS.calate3d.nome, [0, 0, 0], [1, 0, 0], [1, 1, 2], [0, 1, 2]);
    w.poli(LAYER_LPS.testi.nome, [[0, 0], [2, 0], [2, 2]], true, undefined, 4.5);
    w.definisciBlocco("PROVA", [{ t: "cerchio", c: [0, 0], r: 0.2 }], [{ tag: "CODICE", valore: "", visibile: true }]);
    w.inserisci(LAYER_LPS.testi.nome, "PROVA", [5, 5], 2, 30, [{ tag: "CODICE", valore: "5403353", visibile: true }]);
    const t = dxf2000(w.contenuto()), o = oggetti(t);
    expect(controllaDxf2000(t)).toEqual([]);
    expect(conta(o, "VERTEX")).toBe(3);
    const lw = o.find((x) => x.tipo === "LWPOLYLINE")!;
    expect(lw.c.find(([k]) => k === 38)?.[1]).toBe("4.5");
    expect(lw.c.find(([k]) => k === 70)?.[1]).toBe("1");
    expect(o.find((x) => x.tipo === "ATTRIB")!.c.some(([k, v]) => k === 1 && v === "5403353")).toBe(true);
  });

  it("si legge con il lettore DXF dell'app", () => {
    const p = new DxfParser().parseSync(testo);
    expect(p?.header?.["$ACADVER"]).toBe("AC1015");
    const layer = Object.keys(p?.tables?.layer?.layers ?? {});
    for (const l of ["LPS-EDIF-CONT", "LPS-CAPT-COND", "LPS-CALA", "LPS-TERR-ANEL", "LPS-SUPP", "LPS-CART"]) expect(layer).toContain(l);
    expect(p?.blocks?.["OBO_5218700"]).toBeTruthy();
    expect((p?.entities ?? []).filter((e) => e.type === "INSERT" && (e as unknown as { name: string }).name === "OBO_5218700" && e.layer === LAYER_LPS.supporti.nome)).toHaveLength(40);
    expect((p?.entities ?? []).some((e) => e.type === "LWPOLYLINE")).toBe(true);
  });
});
