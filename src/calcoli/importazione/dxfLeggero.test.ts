import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { alleggerisci, blocchiUsati, coppieDaRighe } from "./dxfLeggero";

const dxf = (coppie: (string | number)[]) => coppie.join("\n") + "\n";
const PROVA = dxf([
  0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1032", 9, "$INSUNITS", 70, 4, 9, "$EXTMIN", 10, 0, 20, 0, 0, "ENDSEC",
  0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "MURI", 70, 0, 0, "ENDTAB", 0, "ENDSEC",
  0, "SECTION", 2, "BLOCKS",
  0, "BLOCK", 5, "1A", 100, "AcDbEntity", 8, "0", 2, "*Model_Space", 10, 0, 20, 0, 0, "ENDBLK",
  0, "BLOCK", 8, "0", 2, "*Paper_Space", 10, 0, 20, 0, 0, "LINE", 8, "CARTA", 10, 0, 20, 0, 11, 9, 21, 9, 0, "ENDBLK",
  0, "BLOCK", 8, "0", 2, "Finestra", 10, "1.5", 20, 2, 30, 0, 0, "LINE", 5, "2B", 8, "INFISSI", 62, 3, 10, "0.123456789", 20, 0, 11, 1200, 21, 0, 0, "INSERT", 8, "INFISSI", 2, "maniglia", 10, 5, 20, 5, 0, "ENDBLK",
  0, "BLOCK", 8, "0", 2, "MANIGLIA", 10, 0, 20, 0, 0, "CIRCLE", 8, "INFISSI", 10, 0, 20, 0, 40, 30, 0, "ENDBLK",
  0, "BLOCK", 8, "0", 2, "MaiUsato", 10, 0, 20, 0, 0, "LINE", 8, "X", 10, 0, 20, 0, 11, 1, 21, 1, 0, "ENDBLK",
  0, "BLOCK", 8, "0", 2, "*D12", 10, 0, 20, 0, 0, "LINE", 8, "QUOTE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "ENDBLK",
  0, "ENDSEC",
  0, "SECTION", 2, "ENTITIES",
  0, "LINE", 5, "3C", 330, "1F", 100, "AcDbEntity", 8, "MURI", 6, "Continuous", 100, "AcDbLine", 10, "0.0", 20, "0.0", 30, "0.0", 11, "10000.000001", 21, "0.0", 31, "0.0", 1001, "ACAD", 1000, "dato esteso",
  0, "HATCH", 8, "RETINI", 10, 0, 20, 0, 91, 1,
  0, "DIMENSION", 8, "QUOTE", 2, "*D12", 10, 0, 20, 0,
  0, "INSERT", 8, "INFISSI", 66, 1, 2, "FINESTRA", 10, 3000, 20, 0, 41, 1, 42, 1, 50, 90,
  0, "ATTRIB", 8, "INFISSI", 10, 0, 20, 0, 1, "F1", 2, "CODICE",
  0, "SEQEND", 8, "INFISSI",
  0, "POLYLINE", 8, "MURI", 66, 1, 70, 1, 0, "VERTEX", 8, "MURI", 10, 0, 20, 0, 0, "VERTEX", 8, "MURI", 10, 5, 20, 0, 0, "VERTEX", 8, "MURI", 10, 5, 20, 5, 0, "SEQEND", 8, "MURI",
  0, "LWPOLYLINE", 8, "MURI", 90, 3, 70, 1, 10, 0, 20, 0, 10, 8, 20, 0, 10, 8, 20, 6,
  0, "LINE", 8, "CARTIGLIO", 67, 1, 10, 0, 20, 0, 11, 1, 21, 1,
  0, "TEXT", 8, "TESTI", 10, 100, 20, 200, 40, 250, 1, "+12,50",
  0, "3DSOLID", 8, "SOLIDI", 1, "datisolido",
  0, "ENDSEC", 0, "EOF",
]);

async function leggero(testo: string) {
  const righe = testo.split("\n");
  const usati = await blocchiUsati(coppieDaRighe(righe));
  let out = "";
  const st = await alleggerisci(coppieDaRighe(righe), usati, (t) => { out += t; });
  return { usati, out, st };
}

describe("DXF leggero", () => {
  it("tiene solo i blocchi inseriti davvero, anche uno dentro l'altro", async () => {
    const { usati } = await leggero(PROVA);
    expect([...usati].sort()).toEqual(["FINESTRA", "MANIGLIA"]);
  });

  it("tiene la geometria dello spazio modello e butta il resto", async () => {
    const { out, st } = await leggero(PROVA);
    expect(st.tenute).toEqual({ LINE: 2, INSERT: 2, CIRCLE: 1, POLYLINE: 1, LWPOLYLINE: 1, TEXT: 1 });
    expect(st.blocchi).toBe(2);
    expect(st.unita).toBe("4");
    for (const via of ["HATCH", "DIMENSION", "ATTRIB", "3DSOLID", "MaiUsato", "*D12", "Paper_Space", "CARTA", "CARTIGLIO", "AcDbEntity", "dato esteso", "Continuous", "TABLES"]) expect(out).not.toContain(via);
    expect(out).toContain("$INSUNITS\n70\n4\n");
    expect(out).toContain("0.12346\n"); // numeri arrotondati
    expect(out).toContain("11\n10000\n");
    expect(out).toContain("+12,50");
    expect(out.match(/\nSEQEND\n/g)?.length).toBe(1); // solo quello della polilinea, non quello degli attributi
    expect(out).not.toMatch(/INSERT\n8\nINFISSI\n66/); // l'inserimento non annuncia più attributi
    expect(out.trimEnd().endsWith("0\nEOF")).toBe(true);
  });

  it("una polilinea rimasta senza SEQEND viene chiusa", async () => {
    const { out } = await leggero(dxf([0, "SECTION", 2, "ENTITIES", 0, "POLYLINE", 8, "A", 66, 1, 0, "VERTEX", 8, "A", 10, 0, 20, 0, 0, "VERTEX", 8, "A", 10, 1, 20, 1, 0, "LINE", 8, "A", 10, 0, 20, 0, 11, 1, 21, 1, 0, "POLYLINE", 8, "A", 66, 1, 0, "VERTEX", 8, "A", 10, 0, 20, 0, 0, "ENDSEC", 0, "EOF"]));
    expect(out.match(/\nSEQEND\n/g)?.length).toBe(2);
    expect(out.indexOf("SEQEND")).toBeLessThan(out.indexOf("\nLINE\n8"));
  });

  it("il risultato si rilegge con il lettore DXF dell'app e resta uguale se alleggerito di nuovo", async () => {
    const { out } = await leggero(PROVA);
    const { default: DxfParser } = await import("dxf-parser");
    const d = new DxfParser().parseSync(out) as unknown as { entities: { type: string }[]; blocks: Record<string, unknown>; header: Record<string, unknown> };
    expect(d.entities.map((e) => e.type).sort()).toEqual(["INSERT", "LINE", "LWPOLYLINE", "POLYLINE", "TEXT"]);
    expect(Object.keys(d.blocks).sort()).toEqual(["Finestra", "MANIGLIA"]);
    expect(d.header["$INSUNITS"]).toBe(4);
    expect((await leggero(out)).out).toBe(out);
  });

  it("un disegno vero dell'app passa intero: stesse linee prima e dopo", async () => {
    const vero = readFileSync("public/istruzioni/prova/CRM-123_LPS.dxf", "latin1");
    const { out, st } = await leggero(vero);
    const { default: DxfParser } = await import("dxf-parser");
    const conta = (t: string) => { const c: Record<string, number> = {}; for (const e of (new DxfParser().parseSync(t) as unknown as { entities: { type: string }[] }).entities) c[e.type] = (c[e.type] ?? 0) + 1; return c; };
    const prima = conta(vero), dopo = conta(out);
    for (const t of ["LINE", "LWPOLYLINE", "POLYLINE", "ARC", "CIRCLE", "INSERT", "TEXT"]) expect(dopo[t] ?? 0).toBe(prima[t] ?? 0);
    // i vertici delle polilinee restano tutti (senza, il lettore DXF non uscirebbe più dalla polilinea)
    const vertici = (t: string) => t.split(/\r?\n/).filter((r) => r.trim() === "VERTEX").length;
    expect(vertici(out)).toBe(vertici(vero));
    expect(vertici(out)).toBeGreaterThan(100);
    expect(out.length).toBeLessThanOrEqual(vero.length);
    expect(Object.values(st.tenute).reduce((a, b) => a + b, 0)).toBeGreaterThan(10);
  });
});
