/**
 * Tabella condivisa «Progettazione LPS – Dati dei prodotti» (Claude Sheets) ↔ dati dell'app.
 *   src/dati/tabella/prodotti-lps.json   fogli Aste, Tetto piano, Falde, Calate, isCon
 *   src/dati/captazione/blocchiTreppiede.json   foglio isFang zavorra
 *
 * Uso:
 *   bun scripts/tabella-lps.ts esporta <cartella>                 → un .csv per foglio + fogli.json ({ foglio: righe })
 *   bun scripts/tabella-lps.ts importa-json <file.json> [--prova]  file = { "<foglio>": <risposta di readCells> | righe[][] }
 * Con --prova mostra solo le differenze. Senza, se non ci sono righe DA CONTROLLARE, riscrive i file dell'app.
 * I codici che non sono nel catalogo obo.it (prodotti.json del repo hub, se c'è accanto) danno un AVVISO, non bloccano.
 */
import fs from "node:fs";
import path from "node:path";

const RADICE = path.resolve((import.meta as { dir?: string }).dir ?? path.dirname(new URL(import.meta.url).pathname), "..");
export const FILE_PRODOTTI = path.join(RADICE, "src/dati/tabella/prodotti-lps.json");
export const FILE_ISFANG = path.join(RADICE, "src/dati/captazione/blocchiTreppiede.json");
const CATALOGO_OBO = [path.join(RADICE, "../obotechhub.github.io/prodotti/dati/prodotti.json"), path.join(RADICE, "../hub/prodotti/dati/prodotti.json")];

type Riga = string[];
type Fogli = Record<string, Riga[]>;
/* eslint-disable @typescript-eslint/no-explicit-any */
type Dati = any;

export const FOGLI = ["Aste", "Tetto piano", "Falde", "Calate", "isCon", "isCon cavi", "isCon accessori", "isFang zavorra"] as const;
const POSE: Record<string, string> = { treppiede: "Set con base (treppiede)", parete: "A parete o parapetto (Ø 16)", irod: "irod con treppiede" };
const SOLUZIONI: Record<string, string> = {
  T1_05: "Guaina: tondo alluminio Ø 8", T1_05_FT: "Guaina: tondo acciaio zincato Ø 8", T1_06: "Guaina: piatto acciaio 30x3,5",
  T1_07: "Tetto con ghiaia", T1_22: "Copertura carrabile: inox annegato",
};
const ELEMENTI: Record<string, string> = { conduttore: "Conduttore", supporto: "Supporto", connettore: "Connettore", compensatore: "Compensatore di dilatazione", asta: "Asta" };
const MANTI: Record<string, string> = { tegole: "Tegole", coppi: "Coppi", bituminoso: "Tegole bituminose", ardesia: "Ardesia", lamiera_grecata: "Lamiera grecata", aggraffata: "Lamiera aggraffata", tegole_metalliche: "Tegole metalliche", kalzip: "Kalzip" };
const PARETI: Record<string, string> = { muratura: "Muratura", cappotto: "Cappotto", sotto_cappotto: "Sotto il cappotto", sotto_intonaco: "Sotto intonaco", facciata_ventilata: "Facciata ventilata", vetrata: "Vetrata", lamiera: "Lamiera" };
const VERSIONI: Record<string, string> = { basic: "isCon Basic 45", pro: "isCon Pro 75", proplus: "isCon Pro+ 75", premium: "isCon Premium 90" };
const USI: Record<string, string> = { piastra1: "Piastra all'asta, 1 conduttore", piastra2: "Piastra all'asta, 2 conduttori", terminalePAE: "Terminale PAE sulla guaina", distanziatore: "Distanziatore tra PAE e fine del cavo", cartello: "Cartello informativo", hmSet: "Set di supporti sul palo (HM SET)", hmErw: "Estensione per pali oltre 6 m (HM ERW)", fascettaTerra: "Fascetta di terra alla muffa dell'asta" };

const si = (v: unknown) => (v ? "sì" : "no");
const eSi = (v: unknown) => /^(s[iì]|true|x|1)$/i.test(String(v ?? "").trim());
const num = (v: unknown): number | null => { const t = String(v ?? "").trim().replace(",", "."); if (t === "") return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const txt = (v: unknown) => String(v ?? "").trim();
const vuota = (r: Riga) => r.every((x) => !txt(x));
const fmt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

/** risposta di readCells ({ rows: { "1": [...] } }) o righe → righe di testo */
export function daLettura(l: unknown): Riga[] {
  if (Array.isArray(l)) return (l as unknown[][]).map((r) => r.map(testo));
  const rows: Record<string, unknown[]> = (l as { rows?: Record<string, unknown[]> })?.rows ?? {};
  const n = Math.max(0, ...Object.keys(rows).map(Number)), out: Riga[] = [];
  for (let i = 1; i <= n; i++) out.push((rows[i] ?? []).map(testo));
  const w = out[0]?.length ?? 0;
  return out.map((r) => { while (r.length < w) r.push(""); return r; });
}
function testo(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") { const o = v as Record<string, unknown>; return testo(o.value ?? o.number ?? o.markdown ?? o.shown ?? o.date ?? ""); }
  const t = String(v); return t.startsWith("'") ? t.slice(1) : t;
}

export function esporta(P: Dati, F: Dati): Fogli {
  const aste: Riga[] = [["ID", "Tipo di posa", "Altezza (m)", "Diametro (mm)", "Codice OBO", "Descrizione", "Proponi in automatico", "Note"]];
  for (const a of P.aste) aste.push([a.id, POSE[a.posa] ?? a.posa, fmt(a.altezza), fmt(a.diametroMm), a.codice, a.descrizione, si(a.proponi !== false), a.note ?? ""]);
  const piano: Riga[] = [["ID", "Soluzione", "Elemento", "Codice OBO", "Descrizione", "Materiale", "Ø o larghezza (mm)", "Passo massimo supporti (m)", "Ogni quanti m", "Particolare OBO"]];
  for (const [k, c] of Object.entries<any>(P.captazione)) for (const e of Object.keys(ELEMENTI)) {
    const x = c[e]; if (x === undefined) continue;
    if (x === null) { piano.push([`${k}.${e}`, SOLUZIONI[k] ?? k, ELEMENTI[e]!, "", "nessuno (conduttore annegato)", "", "", "", "", c.riferimento]); continue; }
    piano.push([`${k}.${e}`, SOLUZIONI[k] ?? k, ELEMENTI[e]!, x.codice, x.descrizione, x.materiale ?? "", fmt(x.diametroMm), fmt(x.passoMax), x.ogni === undefined ? "" : x.ogni === null ? "non posato" : fmt(x.ogni), c.riferimento]);
  }
  const falde: Riga[] = [["ID", "Manto", "Posizione", "Codice OBO", "Descrizione", "Passo massimo (m)", "Particolare OBO"]];
  for (const [k, m] of Object.entries<any>(P.supportiFalda)) for (const pos of ["falda", "colmo"]) { const s = m[pos]; falde.push([`${k}.${pos}`, MANTI[k] ?? k, pos === "falda" ? "Falda" : "Colmo", s.codice, s.descrizione, fmt(s.passoMax), s.riferimento]); }
  const calate: Riga[] = [["ID", "Parete", "Elemento", "Codice OBO", "Descrizione", "Quantità per supporto", "Passo massimo (m)", "Particolare OBO"]];
  for (const [k, s] of Object.entries<any>(P.supportiCalata)) {
    calate.push([k, PARETI[k] ?? k, "Supporto", s.codice, s.descrizione, "", s.passoMax == null ? "senza supporti" : fmt(s.passoMax), s.riferimento]);
    (s.accessori ?? []).forEach((a: any, i: number) => calate.push([`${k}.accessorio${i + 1}`, PARETI[k] ?? k, `Accessorio ${i + 1}`, a.codice, a.descrizione, fmt(a.quantita), "", ""]));
    if (s.conduttore) calate.push([`${k}.conduttore`, PARETI[k] ?? k, "Conduttore", s.conduttore.codice, s.conduttore.descrizione, "", "", ""]);
  }
  const iscon: Riga[] = [["ID", "Versione", "Elemento di collegamento", "Nota collegamento", "Supporto", "Nota supporto", "Supporto metallico"]];
  for (const [k, c] of Object.entries<any>(P.isconComponenti)) iscon.push([k, VERSIONI[k] ?? k, c.collegamento, c.collegamentoNota, c.supporto, c.supportoNota, si(c.supportoMetallico)]);
  const cavi: Riga[] = [["ID", "Versione", "Codice OBO", "Colore", "Bobina (m)", "Venduto al metro", "Nota"]];
  for (const c of P.isconCavi) cavi.push([c.id, VERSIONI[c.versione] ?? c.versione, c.codice, c.colore, c.bobina ? String(c.bobina) : "", si(c.alMetro), c.nota ?? ""]);
  const acc: Riga[] = [["ID", "Uso", "Codice OBO", "Descrizione"]];
  for (const [k, a] of Object.entries<any>(P.isconAccessori)) acc.push([k, USI[k] ?? k, a.codice, a.descrizione]);
  const isfang: Riga[] = [["ID", "Tabella", "Altezza asta (m)", "Materiale", "Codice asta", "Codice sostegno", ...F.blocchi.map((b: string) => `${b}: vento fino a (km/h)`)]];
  F.tabelle.forEach((t: any, i: number) => t.colonne.forEach((c: any, j: number) => isfang.push([`t${i + 1}.c${j + 1}`, t.titolo, fmt(c.altezza), c.materiale ?? "", c.asta, c.sostegno, ...F.blocchi.map((_: string, n: number) => (c.vento[n] == null ? "" : String(c.vento[n])))])));
  return { Aste: aste, "Tetto piano": piano, Falde: falde, Calate: calate, isCon: iscon, "isCon cavi": cavi, "isCon accessori": acc, "isFang zavorra": isfang };
}

export function importa(P0: Dati, F0: Dati, fogli: Fogli, catalogo?: Set<string>) {
  const P = structuredClone(P0), F = structuredClone(F0), diff: string[] = [], errori: string[] = [], avvisi: string[] = [];
  const cambia = (dove: string, vecchio: unknown, nuovo: unknown, applica: () => void) => {
    const a = vecchio == null ? "" : String(vecchio), b = nuovo == null ? "" : String(nuovo);
    if (a !== b) { applica(); diff.push(`${dove}: «${a}» → «${b}»`); }
  };
  const codice = (foglio: string, n: number, v: unknown): string | null => {
    const c = txt(v).replace(/\s/g, "");
    if (c && !/^\d{7}$/.test(c)) { errori.push(`${foglio}, riga ${n}: codice «${txt(v)}» non valido (7 cifre, oppure vuoto)`); return null; }
    if (c && catalogo && !catalogo.has(c)) avvisi.push(`${foglio}, riga ${n}: il codice ${c} non è nel catalogo obo.it`);
    return c;
  };
  const positivo = (foglio: string, n: number, nome: string, v: unknown, vuotoOk = false): number | null | undefined => {
    const x = num(v); if (x === null) { if (vuotoOk) return null; errori.push(`${foglio}, riga ${n}: ${nome} mancante`); return undefined; }
    if (!(x > 0)) { errori.push(`${foglio}, riga ${n}: ${nome} «${txt(v)}» non è un numero maggiore di zero`); return undefined; }
    return x;
  };
  const scorri = (nome: string, f: (r: Riga, n: number, id: string) => void) => {
    const righe = fogli[nome]; if (!righe) return;
    const visti = new Set<string>();
    righe.slice(1).forEach((r, i) => { if (vuota(r)) return; const id = txt(r[0]); if (id && visti.has(id)) { errori.push(`${nome}, riga ${i + 2}: ID «${id}» ripetuto`); return; } visti.add(id); f(r, i + 2, id); });
  };

  // Aste: le righe nuove (ID vuoto) si aggiungono; una riga tolta dal foglio NON toglie l'asta (si mette «Proponi» = no)
  scorri("Aste", (r, n, id) => {
    const posa = Object.entries(POSE).find(([, l]) => l.toLowerCase() === txt(r[1]).toLowerCase())?.[0] ?? (POSE[txt(r[1])] ? txt(r[1]) : null);
    if (!posa) { errori.push(`Aste, riga ${n}: tipo di posa «${txt(r[1])}» non previsto (${Object.values(POSE).join(" / ")})`); return; }
    const h = positivo("Aste", n, "altezza", r[2]), d = positivo("Aste", n, "diametro", r[3]), c = codice("Aste", n, r[4]);
    if (h == null || d == null || c == null) return;
    const desc = txt(r[5]); if (!desc) { errori.push(`Aste, riga ${n}: descrizione mancante`); return; }
    let a = id ? P.aste.find((x: any) => x.id === id) : null;
    if (id && !a) { errori.push(`Aste, riga ${n}: ID «${id}» sconosciuto (per un'asta nuova lasciare l'ID vuoto)`); return; }
    if (!a) {
      const nuovoId = `${posa}-${String(h).replace(".", "_")}`;
      if (P.aste.some((x: any) => x.id === nuovoId)) { errori.push(`Aste, riga ${n}: esiste già un'asta ${POSE[posa]} da ${fmt(h)} m (ID ${nuovoId})`); return; }
      a = { id: nuovoId, posa, altezza: h, diametroMm: d, codice: c, descrizione: desc, proponi: eSi(r[6]), note: txt(r[7]) };
      P.aste.push(a); diff.push(`Aste: nuova asta ${nuovoId} «${desc}»`); return;
    }
    const dove = `Aste ${a.id}`;
    cambia(`${dove} · tipo di posa`, a.posa, posa, () => { a.posa = posa; });
    cambia(`${dove} · altezza`, a.altezza, h, () => { a.altezza = h; });
    cambia(`${dove} · diametro`, a.diametroMm, d, () => { a.diametroMm = d; });
    cambia(`${dove} · codice`, a.codice, c, () => { a.codice = c; });
    cambia(`${dove} · descrizione`, a.descrizione, desc, () => { a.descrizione = desc; });
    cambia(`${dove} · proponi`, si(a.proponi !== false), si(eSi(r[6])), () => { a.proponi = eSi(r[6]); });
    cambia(`${dove} · note`, a.note ?? "", txt(r[7]), () => { a.note = txt(r[7]); });
  });
  P.aste.sort((x: any, y: any) => ["treppiede", "parete", "irod"].indexOf(x.posa) - ["treppiede", "parete", "irod"].indexOf(y.posa) || x.altezza - y.altezza);

  const soloEsistenti = (foglio: string, n: number, id: string) => { errori.push(`${foglio}, riga ${n}: ID «${id || "(vuoto)"}» non previsto. Le righe nuove in questo foglio le aggiunge Claude: scrivere la richiesta nelle Note o a Marco`); };
  const riferimenti: Record<string, string> = {};
  scorri("Tetto piano", (r, n, id) => {
    const [k, e] = id.split("."), c = k ? P.captazione[k] : undefined;
    if (!c || !e || !(e in ELEMENTI) || c[e] === undefined) return soloEsistenti("Tetto piano", n, id);
    const rif = txt(r[9]); if (riferimenti[k!] !== undefined && riferimenti[k!] !== rif) errori.push(`Tetto piano, riga ${n}: particolare OBO diverso dalle altre righe di «${SOLUZIONI[k!]}»`); riferimenti[k!] = rif;
    if (c[e] === null) { if (txt(r[3])) errori.push(`Tetto piano, riga ${n}: questa soluzione non ha ${ELEMENTI[e]!.toLowerCase()} (conduttore annegato)`); return; }
    const x = c[e], dove = `Tetto piano ${id}`, cod = codice("Tetto piano", n, r[3]); if (cod == null) return;
    if (!cod) { errori.push(`Tetto piano, riga ${n}: codice mancante`); return; }
    cambia(`${dove} · codice`, x.codice, cod, () => { x.codice = cod; });
    cambia(`${dove} · descrizione`, x.descrizione, txt(r[4]), () => { x.descrizione = txt(r[4]); });
    if (e === "conduttore") {
      cambia(`${dove} · materiale`, x.materiale, txt(r[5]), () => { x.materiale = txt(r[5]); });
      const d = positivo("Tetto piano", n, "Ø o larghezza", r[6]); if (d != null) cambia(`${dove} · Ø`, x.diametroMm, d, () => { x.diametroMm = d; });
    }
    if (e === "supporto") { const p = positivo("Tetto piano", n, "passo massimo", r[7]); if (p != null) cambia(`${dove} · passo`, x.passoMax, p, () => { x.passoMax = p; }); }
    if (e === "compensatore") {
      const t = txt(r[8]); const o = /non/i.test(t) ? null : positivo("Tetto piano", n, "ogni quanti m", t);
      if (o !== undefined) cambia(`${dove} · ogni`, x.ogni === null ? "non posato" : x.ogni, o === null ? "non posato" : o, () => { x.ogni = o; });
    }
    cambia(`Tetto piano ${k} · particolare`, c.riferimento, rif, () => { c.riferimento = rif; });
  });
  scorri("Falde", (r, n, id) => {
    const [k, pos] = id.split("."), s = k && pos ? P.supportiFalda[k]?.[pos] : undefined;
    if (!s) return soloEsistenti("Falde", n, id);
    const dove = `Falde ${id}`, cod = codice("Falde", n, r[3]), p = positivo("Falde", n, "passo massimo", r[5]); if (cod == null || p == null) return;
    cambia(`${dove} · codice`, s.codice, cod, () => { s.codice = cod; });
    cambia(`${dove} · descrizione`, s.descrizione, txt(r[4]), () => { s.descrizione = txt(r[4]); });
    cambia(`${dove} · passo`, s.passoMax, p, () => { s.passoMax = p; });
    cambia(`${dove} · particolare`, s.riferimento, txt(r[6]), () => { s.riferimento = txt(r[6]); });
  });
  scorri("Calate", (r, n, id) => {
    const [k, el] = id.split("."), s = k ? P.supportiCalata[k] : undefined;
    if (!s) return soloEsistenti("Calate", n, id);
    const cod = codice("Calate", n, r[3]); if (cod == null) return;
    const dove = `Calate ${id}`;
    if (!el) {
      const pt = txt(r[6]); const p = /senza/i.test(pt) || pt === "" ? null : positivo("Calate", n, "passo massimo", pt);
      if (p === undefined) return;
      cambia(`${dove} · codice`, s.codice, cod, () => { s.codice = cod; });
      cambia(`${dove} · descrizione`, s.descrizione, txt(r[4]), () => { s.descrizione = txt(r[4]); });
      cambia(`${dove} · passo`, s.passoMax ?? "senza supporti", p ?? "senza supporti", () => { s.passoMax = p; });
      cambia(`${dove} · particolare`, s.riferimento, txt(r[7]), () => { s.riferimento = txt(r[7]); });
      return;
    }
    const ma = /^accessorio(\d+)$/.exec(el), x = ma ? s.accessori?.[Number(ma[1]) - 1] : el === "conduttore" ? s.conduttore : undefined;
    if (!x) return soloEsistenti("Calate", n, id);
    cambia(`${dove} · codice`, x.codice, cod, () => { x.codice = cod; });
    cambia(`${dove} · descrizione`, x.descrizione, txt(r[4]), () => { x.descrizione = txt(r[4]); });
    if (ma) { const q = positivo("Calate", n, "quantità", r[5]); if (q != null) cambia(`${dove} · quantità`, x.quantita, q, () => { x.quantita = q; }); }
  });
  scorri("isCon", (r, n, id) => {
    const c = P.isconComponenti[id]; if (!c) return soloEsistenti("isCon", n, id);
    const a = codice("isCon", n, r[2]), b = codice("isCon", n, r[4]); if (a == null || b == null) return;
    const dove = `isCon ${id}`;
    cambia(`${dove} · collegamento`, c.collegamento, a, () => { c.collegamento = a; });
    cambia(`${dove} · nota collegamento`, c.collegamentoNota, txt(r[3]), () => { c.collegamentoNota = txt(r[3]); });
    cambia(`${dove} · supporto`, c.supporto, b, () => { c.supporto = b; });
    cambia(`${dove} · nota supporto`, c.supportoNota, txt(r[5]), () => { c.supportoNota = txt(r[5]); });
    cambia(`${dove} · supporto metallico`, si(c.supportoMetallico), si(eSi(r[6])), () => { c.supportoMetallico = eSi(r[6]); });
  });
  // isCon cavi: le righe nuove (ID vuoto) si aggiungono; per toglierne una si scrive «non usare» nella nota
  scorri("isCon cavi", (r, n, id) => {
    const v = Object.entries(VERSIONI).find(([, l]) => l.toLowerCase() === txt(r[1]).toLowerCase())?.[0] ?? (VERSIONI[txt(r[1])] ? txt(r[1]) : null);
    if (!v) { errori.push(`isCon cavi, riga ${n}: versione «${txt(r[1])}» non prevista (${Object.values(VERSIONI).join(" / ")})`); return; }
    const cod = codice("isCon cavi", n, r[2]); if (cod == null) return;
    if (!cod) { errori.push(`isCon cavi, riga ${n}: codice mancante`); return; }
    const colore = txt(r[3]).toLowerCase(); if (!["nero", "grigio chiaro"].includes(colore)) { errori.push(`isCon cavi, riga ${n}: colore «${txt(r[3])}» non previsto (nero / grigio chiaro)`); return; }
    const bob = positivo("isCon cavi", n, "bobina", r[4], true); if (bob === undefined) return;
    let c = id ? P.isconCavi.find((x: any) => x.id === id) : null;
    if (id && !c) { errori.push(`isCon cavi, riga ${n}: ID «${id}» sconosciuto (per un codice nuovo lasciare l'ID vuoto)`); return; }
    if (!c) {
      const k = P.isconCavi.filter((x: any) => x.versione === v).length + 1;
      c = { id: `${v}.${k}`, versione: v, codice: cod, colore, bobina: bob, alMetro: eSi(r[5]), nota: txt(r[6]) };
      P.isconCavi.push(c); diff.push(`isCon cavi: nuovo codice ${cod} per ${VERSIONI[v]}`); return;
    }
    const dove = `isCon cavi ${c.id}`;
    cambia(`${dove} · versione`, c.versione, v, () => { c.versione = v; });
    cambia(`${dove} · codice`, c.codice, cod, () => { c.codice = cod; });
    cambia(`${dove} · colore`, c.colore, colore, () => { c.colore = colore; });
    cambia(`${dove} · bobina`, c.bobina ?? "", bob ?? "", () => { c.bobina = bob; });
    cambia(`${dove} · al metro`, si(c.alMetro), si(eSi(r[5])), () => { c.alMetro = eSi(r[5]); });
    cambia(`${dove} · nota`, c.nota ?? "", txt(r[6]), () => { c.nota = txt(r[6]); });
  });
  P.isconCavi.sort((x: any, y: any) => Object.keys(VERSIONI).indexOf(x.versione) - Object.keys(VERSIONI).indexOf(y.versione));
  scorri("isCon accessori", (r, n, id) => {
    const a = P.isconAccessori[id]; if (!a) return soloEsistenti("isCon accessori", n, id);
    const cod = codice("isCon accessori", n, r[2]); if (cod == null) return;
    cambia(`isCon accessori ${id} · codice`, a.codice, cod, () => { a.codice = cod; });
    const d = txt(r[3]); if (!d) { errori.push(`isCon accessori, riga ${n}: descrizione mancante`); return; }
    cambia(`isCon accessori ${id} · descrizione`, a.descrizione, d, () => { a.descrizione = d; });
  });
  scorri("isFang zavorra", (r, n, id) => {
    const m = /^t(\d+)\.c(\d+)$/.exec(id), t = m ? F.tabelle[Number(m[1]) - 1] : undefined, c = t && m ? t.colonne[Number(m[2]) - 1] : undefined;
    if (!c) return soloEsistenti("isFang zavorra", n, id);
    const dove = `isFang zavorra ${id}`, h = positivo("isFang zavorra", n, "altezza", r[2]), a = codice("isFang zavorra", n, r[4]), s = codice("isFang zavorra", n, r[5]);
    if (h == null || a == null || s == null) return;
    cambia(`${dove} · altezza`, c.altezza, h, () => { c.altezza = h; });
    const mat = txt(r[3]); cambia(`${dove} · materiale`, c.materiale ?? "", mat, () => { if (mat) c.materiale = mat; else delete c.materiale; });
    cambia(`${dove} · asta`, c.asta, a, () => { c.asta = a; });
    cambia(`${dove} · sostegno`, c.sostegno, s, () => { c.sostegno = s; });
    F.blocchi.forEach((b: string, j: number) => {
      const v = num(r[6 + j]); if (Number.isNaN(v) || (v !== null && !(v > 0))) { errori.push(`isFang zavorra, riga ${n}, ${b}: «${txt(r[6 + j])}» non è una velocità`); return; }
      cambia(`${dove} · ${b}`, c.vento[j] ?? "", v ?? "", () => { c.vento[j] = v; });
    });
  });
  return { P, F, diff, errori, avvisi };
}

const csv = (righe: Riga[]) => righe.map((r) => r.map((v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
function catalogoObo(): Set<string> | undefined {
  for (const f of CATALOGO_OBO) if (fs.existsSync(f)) { const d = JSON.parse(fs.readFileSync(f, "utf8")) as unknown[][]; return new Set(d.map((r) => String(r[0]))); }
  return undefined;
}

if (import.meta.main) {
  const [azione, arg = "."] = process.argv.slice(2);
  const P = JSON.parse(fs.readFileSync(FILE_PRODOTTI, "utf8")), F = JSON.parse(fs.readFileSync(FILE_ISFANG, "utf8"));
  if (azione === "esporta") {
    const fogli = esporta(P, F); fs.mkdirSync(arg, { recursive: true });
    for (const [n, r] of Object.entries(fogli)) fs.writeFileSync(path.join(arg, `${n}.csv`), csv(r));
    fs.writeFileSync(path.join(arg, "fogli.json"), JSON.stringify(fogli));
    console.log(Object.entries(fogli).map(([n, r]) => `${n}: ${r.length - 1} righe`).join(", "));
  } else if (azione === "importa-json") {
    const letto = JSON.parse(fs.readFileSync(arg, "utf8")), fogli: Fogli = {};
    for (const n of FOGLI) if (letto[n]) fogli[n] = daLettura(letto[n]);
    const mancanti = FOGLI.filter((n) => !fogli[n]); if (mancanti.length) console.log(`Fogli non letti (lasciati come sono): ${mancanti.join(", ")}`);
    const { P: P2, F: F2, diff, errori, avvisi } = importa(P, F, fogli, catalogoObo());
    console.log(diff.length ? diff.join("\n") : "Nessuna differenza.");
    if (avvisi.length) console.log("\nAVVISI (non bloccano):\n" + avvisi.join("\n"));
    if (errori.length) console.log("\nDA CONTROLLARE (niente è stato scritto):\n" + errori.join("\n"));
    if (diff.length && !errori.length && !process.argv.includes("--prova")) {
      fs.writeFileSync(FILE_PRODOTTI, JSON.stringify(P2, null, 1) + "\n");
      fs.writeFileSync(FILE_ISFANG, JSON.stringify(F2, null, 2) + "\n");
      console.log("\nAggiornati src/dati/tabella/prodotti-lps.json e src/dati/captazione/blocchiTreppiede.json: aggiungere la voce in src/calcoli/progetto/specifiche.ts se cambiano codici o regole, poi ramo + prova-ramo.yml.");
    }
    if (errori.length) process.exitCode = 2;
  } else console.log("Uso: bun scripts/tabella-lps.ts esporta <cartella> | importa-json <file.json> [--prova]");
}
