// Supporti US 3, US 5, US 7, IS 8 (con piastra di testa e semplici) e mensole AW, AS, MWA dal sito OBO: tipo, lunghezza, finitura, codice;
// per le mensole anche il peso dalla scheda tecnica. Salva public/dati/obo-supporti.json. Rispetta robots.txt, una richiesta per volta.
import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { leggiProdotto } from "./catalogo-obo.mjs";

const BASE = "https://www.obo-bettermann.com", ELENCO = "https://obotechhub.github.io/prodotti/dati/siti.json", USCITA = "public/dati/obo-supporti.json", PAUSA = Number(process.env.PAUSA_MS ?? 2500);
const FAM = [/^us-(3|5|7)-(suspended-)?support-/, /^is-8-support-/, /^(wall-and-support|support|wall)-bracket-(aw|as|mwa)-/];
const attesa = (ms) => new Promise((r) => setTimeout(r, ms));
async function scarica(url, bin) {
  for (let t = 1; t <= 6; t++) {
    await attesa(PAUSA);
    try {
      const r = await fetch(url, { headers: { "User-Agent": "LPS-catalogo/1.0 (progettazione, uso tecnico)", "Accept-Language": "en" } });
      if (r.status === 404) return null;
      if (r.status === 429 || r.status === 503) { await attesa((Number(r.headers.get("retry-after")) || 60 * t) * 1000); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return bin ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) { console.warn(url, e.message); await attesa(4000 * t); }
  }
  return null;
}
const g = JSON.parse(await scarica(ELENCO)).g, da = Object.entries(g).map(([codice, [u]]) => ({ codice, u, slug: u.split("/").pop() })).filter((x) => FAM.some((r) => r.test(x.slug)));
console.log("articoli", da.length);
const visti = new Map(); let pagine = 0;
for (const x of da) {
  if (visti.has(x.codice)) continue;
  const h = await scarica(BASE + x.u); if (!h) continue; pagine++;
  const p = leggiProdotto(h, x.u), vv = p.varianti.length ? p.varianti : [{ codice: x.codice, tipo: "", valori: [] }];
  if (pagine <= 3) console.log(JSON.stringify(p).slice(0, 1500));
  for (const v of vv) if (!visti.has(v.codice)) visti.set(v.codice, { codice: v.codice, tipo: v.tipo, valori: v.valori.includes("Item no.") ? v.valori.slice(0, v.valori.indexOf("Item no.")) : v.valori, colonne: v.colonne, nome: p.nome, gruppo: x.slug, dati: v.codice === x.codice ? p.datiTecnici : undefined, foto: p.foto, stp: v.codice === x.codice ? p.file3d.stp : null, url: BASE + (g[v.codice]?.[0] ?? x.u) });
  if (!visti.has(x.codice)) visti.set(x.codice, { codice: x.codice, tipo: "", valori: [], nome: p.nome, gruppo: x.slug, dati: p.datiTecnici, foto: p.foto, stp: p.file3d.stp, url: BASE + x.u });
}
const tutti = [...visti.values()]; console.log("pagine", pagine, "articoli", tutti.length);
let n = 0;
for (const a of tutti.filter((x) => /^(AW|AS|MWA)/.test(x.tipo))) {
  const b = await scarica(`${BASE}/datasheet/en-xi/${a.codice}/${a.tipo.trim().replace(/[^\w.]+/g, "_")}-${a.codice}-en_GB.pdf`, true);
  try { if (b?.subarray(0, 4).toString() === "%PDF") { const t = execFileSync("pdftotext", ["-raw", "-", "-"], { input: b, maxBuffer: 1 << 26 }).toString().replace(/\s+/g, " "), m = /(\d+(?:\.\d+)?) ?kg(?: Weight unit)? kg\/100/.exec(t); if (m) { a.peso = Math.round(Number(m[1]) * 10) / 1000; n++; } } } catch (e) { console.warn(a.codice, e.message); }
}
console.log("mensole con peso", n);
if (tutti.length < 200) { console.error("Lettura incompleta"); process.exit(2); }
await mkdir("public/dati", { recursive: true });
await writeFile(USCITA, JSON.stringify({ fonte: `${BASE}/en-xi`, aggiornato: new Date().toISOString().slice(0, 10), articoli: tutti }).replace(/\},\{"codice"/g, '},\n{"codice"'));
