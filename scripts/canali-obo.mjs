// Canali e passerelle OBO per «Staffaggi e antisismico»: RKSM, MKSM, MKSMU, MKS, MKSU, SKSM, SKSMU, SKS, SKSU, GRM (a filo).
// SOLO=GRM legge solo quella serie e la aggiunge al file esistente, senza toccare le altre. Con SOLO=FAZ legge gli ancoranti FAZ II.
// Gli indirizzi vengono dall'elenco articoli dell'app Prodotti; per ogni articolo peso e carichi dalla scheda tecnica OBO.
// Rispetta robots.txt (mai /search/), una richiesta per volta con pausa. Foto, schede e 3D restano sul sito OBO: qui solo i collegamenti.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { leggiProdotto } from "./catalogo-obo.mjs";

const BASE = "https://www.obo-bettermann.com", ELENCO = process.env.ELENCO ?? "https://obotechhub.github.io/prodotti/dati/siti.json";
const USCITA = process.env.USCITA ?? "public/dati/obo-canali.json", PAUSA = Number(process.env.PAUSA_MS ?? 2500);
const SOLO = process.env.SOLO ?? "";
const SERIE = [[/^mesh-cable-tray-gr-magic-\d+-(g|ft|a2|a4)-3000/, "GRM"], [/^cable-tray-rks-magic-/, "RKSM"], [/^cable-tray-mks-magic-\d+-unperforated/, "MKSMU"], [/^cable-tray-mks-magic-/, "MKSM"], [/^cable-tray-mksu-/, "MKSU"], [/^cable-tray-mks-/, "MKS"],
  [/^cable-tray-sks-magic-\d+-unperforated/, "SKSMU"], [/^cable-tray-sks-magic-/, "SKSM"], [/^cable-tray-sksu-/, "SKSU"], [/^cable-tray-sks-/, "SKS"]];
const attesa = (ms) => new Promise((r) => setTimeout(r, ms)), num = (t) => Number(String(t).replace(",", "."));

async function scarica(url, binario) {
  for (let t = 1; t <= 6; t++) {
    await attesa(PAUSA);
    try {
      const r = await fetch(url, { headers: { "User-Agent": "LPS-catalogo/1.0 (progettazione, uso tecnico)", "Accept-Language": "en" } });
      if (r.status === 404) return null;
      if (r.status === 429 || r.status === 503) { await attesa((Number(r.headers.get("retry-after")) || 60 * t) * 1000); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return binario ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) { console.warn(url, e.message); await attesa(5000 * t); }
  }
  return null;
}

/** Scheda tecnica (testo) → tipo, misure, materiale, peso kg/m, carichi ammessi { interasse m: kN/m }. */
export function leggiScheda(testo) {
  const riga = testo.replace(/\s+/g, " "), carichi = {};
  for (const m of riga.matchAll(/Support spacing (\d[.,]\d+) ?m (\d+(?:[.,]\d+)?) ?kN\/m/g)) carichi[num(m[1])] = num(m[2]);
  // pdftotext -raw può scrivere prima tutte le etichette e poi tutti i valori
  if (!Object.keys(carichi).length) {
    const et = [...riga.matchAll(/Support spacing (\d[.,]\d+) ?m/g)].map((m) => num(m[1])), val = [...riga.matchAll(/(\d+(?:[.,]\d+)?) ?kN\/m(?! )|(\d+(?:[.,]\d+)?) ?kN\/m/g)].map((m) => num(m[1] ?? m[2]));
    if (et.length && val.length >= et.length) et.forEach((e, i) => { carichi[e] = val[i]; });
  }
  const p = /(\d+(?:[.,]\d+)?) ?kg(?: Weight unit)? kg\/100 ?m/.exec(riga) ?? /Weight (\d+(?:[.,]\d+)?) ?kg/.exec(riga), d = /\b(\d{2,3})x(\d{2,4})x(\d{4})\b/.exec(riga);
  return { tipo: (/\b((?:GRM|RKSM|MKSMU?|MKSU?|SKSMU?|SKSU?) ?\d{2,4}[A-Z0-9. ]{0,14}?)(?= (?:Description|Cable tray|Mesh cable tray|Manufacturer|\d{7}))/.exec(riga) ?? [])[1]?.trim() ?? null,
    altezza: d ? Number(d[1]) : null, larghezza: d ? Number(d[2]) : null, lunghezza: d ? Number(d[3]) : null, peso: p ? Math.round(num(p[1]) * 10) / 1000 : null, carichi };
}
const testoPdf = (b) => execFileSync("pdftotext", ["-raw", "-", "-"], { input: b, maxBuffer: 1 << 26 }).toString();

/** Ancoranti a espansione FAZ II venduti da OBO: tipo e misure dalla tabella delle varianti. */
async function tasselli() {
  const g = JSON.parse(await scarica(ELENCO)).g, da = Object.entries(g).map(([codice, [u]]) => ({ codice, u, slug: u.split("/").pop() })).filter((x) => /^bolt-tie-faz-ii-p/.test(x.slug)), pagine = new Map(), articoli = [];
  for (const x of da) {
    const m = /faz-ii-p-(g|a4)-(\d+)-m(\d+)-/.exec(x.slug); if (!m) continue;
    let p = [...pagine.values()].find((y) => y?.varianti?.some((v) => v.codice === x.codice));
    if (!p) { const h = await scarica(BASE + x.u); p = h ? leggiProdotto(h, x.u) : null; pagine.set(x.codice, p); }
    const v = p?.varianti?.find((y) => y.codice === x.codice);
    const mis = /(\d+)\/(\d+)(K?)/.exec(v?.tipo ?? ""); if (!mis) { console.warn("senza tipo", x.codice); continue; }
    // «10/30» = M10, spessore da fissare fino a 30 mm; K = versione corta (posa meno profonda)
    articoli.push({ codice: x.codice, tipo: v.tipo.replace(/FAZIIPlus ?/, "FAZ II Plus "), nome: p?.nome ?? "", finitura: m[1].toUpperCase(), lunghezza: Number(m[2]), d: Number(m[3]), url: BASE + x.u, spessore: Number(mis[2]), corto: !!mis[3] });
  }
  console.log(JSON.stringify(articoli, null, 1)); if (articoli.length < 15) process.exit(2);
  await writeFile("public/dati/obo-tasselli.json", JSON.stringify({ fonte: `${BASE}/en-xi`, aggiornato: new Date().toISOString().slice(0, 10), articoli }).replace(/\},\{"codice"/g, '},\n{"codice"'));
}
async function principale() {
  const g = JSON.parse(await scarica(ELENCO)).g, da = Object.entries(g).map(([codice, [u]]) => ({ codice, u, slug: u.split("/").pop() })).map((x) => ({ ...x, serie: SERIE.find(([re]) => re.test(x.slug))?.[1] })).filter((x) => x.serie && (!SOLO || x.serie === SOLO));
  console.log(`articoli da leggere: ${da.length}`);
  const articoli = [], pagine = new Map(); let n = 0;
  for (const x of da) {
    // la pagina vale per tutte le larghezze della stessa serie, altezza e finitura
    const gruppo = x.slug.replace(/-(\d{4})-(\d{2,4})-/, "-L-B-").replace(/-\d{7}\.html$/, "").replace(/-(yes|no|s|1-[25]|0-\d+|1|2)(?=-)/g, "");
    if (!pagine.has(gruppo)) { const h = await scarica(BASE + x.u); pagine.set(gruppo, h ? { ...leggiProdotto(h, x.u), schede: Object.fromEntries([...h.matchAll(/\/datasheet\/en-xi\/(\d{7})\/[^"'\s<>\\?]+\.pdf/g)].map((m) => [m[1], BASE + m[0]])) } : null); }
    let p = pagine.get(gruppo);
    const v = p?.varianti?.find((y) => y.codice === x.codice);
    // il nome del file della scheda contiene il tipo: dalla pagina se c'è, altrimenti composto dal tipo della variante
    let scheda = p?.schede?.[x.codice] ?? (v?.tipo ? `${BASE}/datasheet/en-xi/${x.codice}/${v.tipo.trim().replace(/[^\w.]+/g, "_")}-${x.codice}-en_GB.pdf` : null);
    let pdf = scheda ? await scarica(scheda, true) : null;
    if (!pdf) { // ultima strada: la pagina dell'articolo
      const h = await scarica(BASE + x.u); scheda = h ? BASE + ((new RegExp(`/datasheet/en-xi/${x.codice}/[^"'\\s<>\\\\?]+\\.pdf`).exec(h) ?? [])[0] ?? "") : null;
      if (scheda && scheda !== BASE) pdf = await scarica(scheda, true); else scheda = null;
      if (h && !p) p = leggiProdotto(h, x.u);
    }
    let s = null; try { if (pdf?.subarray(0, 4).toString() === "%PDF") s = leggiScheda(testoPdf(pdf)); } catch (e) { console.warn(x.codice, e.message); }
    const dim = /-(\d{4})-(\d{2,4})-(\d{2,3})?-?/.exec(x.slug);
    const h = s?.altezza ?? Number((x.serie === "GRM" ? /gr-magic-(\d+)-/.exec(x.slug)?.[1] : null) ?? (/-(35|60|85|110)(?:-|$)/.exec(x.slug) ?? [])[1]) ?? null, fin = (/-(fs|ft|a2|a4|dd)(?=-)/.exec(x.slug) ?? [])[1]?.toUpperCase() ?? (x.serie === "GRM" ? "FS" : /hot-dip/.test(x.slug) ? "FT" : /strip-galv/.test(x.slug) ? "FS" : /1-4571|1-4404/.test(x.slug) ? "A4" : /1-4301/.test(x.slug) ? "A2" : "");
    const mio = (u) => (u && u.includes(x.codice) ? u : null);
    articoli.push({ codice: x.codice, serie: x.serie, tipo: s?.tipo ?? v?.tipo ?? null, nome: p?.nome ?? "", altezza: h, larghezza: s?.larghezza ?? (dim ? Number(dim[2]) : null), lunghezza: s?.lunghezza ?? (dim ? Number(dim[1]) : null), finitura: fin,
      variante: (/-(somy|black|pure-white|obo-ecoline)\b/.exec(x.slug) ?? [])[1] ?? (x.serie === "GRM" && / 4[.,]8 ?(?:G|FT|A2|A4)$/.test(v?.tipo ?? "") ? "filo 4,8" : null), peso: s?.peso ?? null, carichi: s?.carichi ?? {}, url: BASE + x.u, scheda, foto: mio(p?.foto) ?? p?.foto ?? null, disegno: p?.disegno2d ?? null, stp: mio(p?.file3d?.stp) ?? p?.file3d?.stp ?? null, rfa: p?.file3d?.rfa ?? null });
    if (++n <= 3 || n % 20 === 0) console.log(`${n}/${da.length}`, JSON.stringify(articoli.at(-1)));
  }
  const conPeso = articoli.filter((a) => a.peso).length, conCarichi = articoli.filter((a) => Object.keys(a.carichi).length).length;
  console.log(`articoli ${articoli.length} · con peso ${conPeso} · con carichi ${conCarichi}`);
  const prima = await readFile(USCITA, "utf8").then(JSON.parse, () => null);
  if (SOLO && prima) { const nuovi = new Set(articoli.map((a) => a.codice)); if (!conPeso) { console.error("Nessun peso letto: il file di prima resta."); process.exit(2); } articoli.push(...prima.articoli.filter((a) => !nuovi.has(a.codice))); }
  if (!articoli.length || (!SOLO && prima && conPeso < prima.articoli.filter((a) => a.peso).length * 0.8)) { console.error("Lettura incompleta: il file di prima resta."); process.exit(2); }
  await mkdir(USCITA.replace(/\/[^/]+$/, ""), { recursive: true });
  await writeFile(USCITA, JSON.stringify({ fonte: `${BASE}/en-xi`, aggiornato: new Date().toISOString().slice(0, 10), articoli }, null, 0).replace(/\},\{/g, "},\n{"));
}
if (import.meta.url === `file://${process.argv[1]}`) (SOLO === "FAZ" ? tasselli() : principale()).catch((e) => { console.error(e); process.exit(1); });
