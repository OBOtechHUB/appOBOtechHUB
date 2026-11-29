/**
 * Converte un DXF R12 scritto dall'app (ScrittoreDXF) nello stesso disegno in DXF 2000, con lo scrittore dell'app.
 * Serve per il progetto di prova delle istruzioni, che è un file già pubblicato.
 * Le lettere accentate, che nell'R12 sono scritte senza accento, si riprendono da un DXF 2000 dell'app passato come
 * terzo argomento (stessi testi fissi: legenda, testalino…): un testo si sostituisce solo se, tolti gli accenti, è identico.
 * Uso: bun scripts/dxf-r12-a-2000.ts <r12.dxf> <uscita_2000.dxf> [<dxf2000 dell'app con i testi originali>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { testoDxf, type ContenutoDXF } from "../src/calcoli/cad/dxf12";
import { dxf2000 } from "../src/calcoli/cad/dxf2000";
import { LAYER_LPS, LAYER_SFERA, type LayerLps } from "../src/calcoli/cad/standard";

const [, , ingresso, uscita, conTesti] = process.argv;
if (!ingresso || !uscita) { console.error("Uso: bun scripts/dxf-r12-a-2000.ts <r12.dxf> <uscita_2000.dxf> [<dxf2000 con i testi>]"); process.exit(2); }
const righe = readFileSync(ingresso, "latin1").split(/\r?\n/);
if (righe.at(-1) === "") righe.pop();
if (righe.length % 2) throw new Error("File DXF con un numero dispari di righe.");

/** righe (codice, valore) di una sezione, senza «0 SECTION 2 nome» e «0 ENDSEC» */
function sezione(nome: string): string[] {
  for (let i = 0; i + 3 < righe.length; i += 2) {
    if (righe[i]!.trim() === "0" && righe[i + 1] === "SECTION" && righe[i + 2]!.trim() === "2" && righe[i + 3] === nome) {
      const out: string[] = [];
      for (let j = i + 4; j + 1 < righe.length; j += 2) { if (righe[j]!.trim() === "0" && righe[j + 1] === "ENDSEC") return out; out.push(righe[j]!.trim(), righe[j + 1]!); }
    }
  }
  throw new Error(`Sezione ${nome} non trovata.`);
}
const testa = sezione("HEADER"), tabelle = sezione("TABLES"), blocchiR = sezione("BLOCKS"), entita = sezione("ENTITIES");
const variabile = (nome: string, codice: string) => { const i = testa.findIndex((v, k) => k % 2 === 1 && v === nome); if (i < 0) throw new Error(`${nome} non trovata.`); for (let j = i + 1; j < testa.length; j += 2) { if (testa[j] === "9") break; if (testa[j] === codice) return Number(testa[j + 1]); } throw new Error(`${nome}/${codice} non trovata.`); };

// layer: quelli della tabella del file, con le definizioni dello standard dell'app
const standard = new Map<string, LayerLps>([...Object.values(LAYER_LPS), ...Object.values(LAYER_SFERA)].map((l) => [l.nome, l as LayerLps]));
const layer: LayerLps[] = [];
for (let i = 0; i + 1 < tabelle.length; i += 2) {
  if (tabelle[i] === "0" && tabelle[i + 1] === "LAYER") {
    let nome = "";
    for (let j = i + 2; j + 1 < tabelle.length && tabelle[j] !== "0"; j += 2) if (tabelle[j] === "2") nome = tabelle[j + 1]!;
    if (nome === "0") continue;
    const l = standard.get(nome); if (!l) throw new Error(`Layer ${nome} non previsto dallo standard dell'app.`);
    layer.push(l);
  }
}

// blocchi: «0 BLOCK … 2 nome …» fino al primo oggetto, poi le righe fino a «0 ENDBLK»
const blocchi: { nome: string; righe: string[] }[] = [];
for (let i = 0; i + 1 < blocchiR.length; i += 2) {
  if (blocchiR[i] === "0" && blocchiR[i + 1] === "BLOCK") {
    let nome = "", j = i + 2;
    for (; j + 1 < blocchiR.length && blocchiR[j] !== "0"; j += 2) if (blocchiR[j] === "2") nome = blocchiR[j + 1]!;
    const r: string[] = [];
    for (; j + 1 < blocchiR.length && !(blocchiR[j] === "0" && blocchiR[j + 1] === "ENDBLK"); j += 2) r.push(blocchiR[j]!, blocchiR[j + 1]!);
    blocchi.push({ nome, righe: r }); i = j;
  }
}

// testi originali (con accenti) da un DXF 2000 dell'app
let ripresi = 0;
if (conTesti) {
  const t = readFileSync(conTesti, "latin1").split(/\r?\n/), originali = new Map<string, string>();
  const decodifica = (s: string) => s.replace(/\\U\+([0-9A-F]{4})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16))).replace(/%%d/g, "°").replace(/%%c/g, "Ø");
  for (let i = 0; i + 1 < t.length; i += 2) if ((t[i]!.trim() === "1" || t[i]!.trim() === "3") && /\\U\+|%%[dc]/.test(t[i + 1]!)) { const o = decodifica(t[i + 1]!); originali.set(testoDxf(o), o); }
  const ripristina = (r: string[]) => { for (let i = 0; i + 1 < r.length; i += 2) if (r[i] === "1" || r[i] === "3") { const o = originali.get(r[i + 1]!); if (o && o !== r[i + 1]) { r[i + 1] = o; ripresi++; } } };
  ripristina(entita); for (const b of blocchi) ripristina(b.righe);
}

const d: ContenutoDXF = { entita, blocchi, layer, min: [variabile("$EXTMIN", "10"), variabile("$EXTMIN", "20")], max: [variabile("$EXTMAX", "10"), variabile("$EXTMAX", "20")], ltscale: variabile("$LTSCALE", "40") };
const testo = dxf2000(d);
writeFileSync(uscita, testo, "latin1");
const conta = (r: readonly string[]) => r.filter((v, i) => i % 2 === 0 && v === "0").length;
console.log(`${uscita}: ${testo.length} byte, ${conta(entita)} oggetti nel disegno, ${blocchi.length} blocchi, ${layer.length} layer, ${ripresi} testi con le lettere accentate riprese`);
