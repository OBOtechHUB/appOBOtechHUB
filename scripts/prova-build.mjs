// Prova della build PRIMA della pubblicazione (pubblica.yml e prova-ramo.yml).
// Serve la cartella dist sotto il percorso dell'app, apre le pagine principali in Chromium e si ferma
// se ci sono errori JavaScript o file della build mancanti. Le chiamate esterne (Supabase, mappe…) sono bloccate:
// si controlla solo che il codice pubblicato si avvii.
// Uso: PW_DIR=<cartella con node_modules/playwright> VITE_BASE=/appOBOtechHUB/ node scripts/prova-build.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname, resolve, relative } from "node:path";

const DIST = resolve("dist");
const BASE = (process.env.VITE_BASE || "/").replace(/\/?$/, "/");
const req = createRequire(join(resolve(process.env.PW_DIR || "."), "x.js"));
const { chromium } = req("playwright");

const TIPI = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const server = createServer((rq, rs) => {
  let p = decodeURIComponent(new URL(rq.url, "http://x").pathname);
  if (!p.startsWith(BASE)) { rs.writeHead(404); rs.end(); return; }
  let f = join(DIST, p.slice(BASE.length));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
  // rotte dell'app (come GitHub Pages con 404.html): pagina principale
  if (!existsSync(f)) { if (extname(p)) { rs.writeHead(404); rs.end(); return; } f = join(DIST, "index.html"); }
  rs.writeHead(200, { "content-type": TIPI[extname(f)] || "application/octet-stream" }); rs.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const ORIGINE = `http://127.0.0.1:${server.address().port}`;

// Telefono (390 px) e accessibilità (axe-core, se installato in PW_DIR): solo AVVISI, non fermano la pubblicazione.
// Lo stesso controllo è in strumenti/controllo/prima-di-pubblicare.mjs del repo hub.
const avvisi = [];
let AXE = null;
try { AXE = readFileSync(req.resolve("axe-core/axe.min.js"), "utf8"); } catch { /* axe-core non installato: solo il controllo dei 390 px */ }
async function provaTelefono(b, origine, url, nome) {
  const ctx = await b.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.route("**/*", (r) => (r.request().url().startsWith(origine) ? r.continue() : r.abort()));
  try {
    await p.goto(url, { waitUntil: "load", timeout: 45000 }); await p.waitForSelector("#root > *", { timeout: 20000 }); await p.waitForTimeout(1500);
    const m = await p.evaluate(() => {
      const w = window.innerWidth, sw = document.documentElement.scrollWidth;
      const chi = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1 && getComputedStyle(e).position !== "fixed"; })
        .slice(0, 3).map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/)[0] : ""));
      return { w, sw, chi };
    });
    if (m.sw > m.w + 1) avvisi.push(`${nome}: a 390 px la pagina è larga ${m.sw} px e scorre di lato (${m.chi.join(", ") || "elemento non trovato"})`);
    if (AXE) {
      await p.addScriptTag({ content: AXE });
      const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, resultTypes: ["violations"] }))
        .violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length})`));
      if (v.length) avvisi.push(`${nome}: accessibilità – ${v.slice(0, 6).join(", ")}`);
    }
  } catch (e) { avvisi.push(`${nome}: prova a 390 px non riuscita (${e.message.split("\n")[0]})`); }
  await ctx.close();
}
const PAGINE = ["", "dati-edificio", "edificio-3d", "rischio", "calate", "computo-materiali", "antenne", "palo", "vento", "download-cad", "progetti", "staffaggi", "antisismico", "ancoraggio", "sistemi"];
const problemi = [];

// Chiavi segrete (Marco 08/12/2026, sicurezza): l'app è pubblica, una chiave segreta finita nella build sarebbe leggibile
// da chiunque. Se se ne trova una la pubblicazione si ferma (la chiave pubblica sb_publishable va bene). Uguale al controllo del repo hub.
const SEGRETI = [
  [/sb_secret_[A-Za-z0-9_-]{10,}/, "chiave segreta Supabase (sb_secret)"],
  [/-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/, "chiave privata"],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})/, "token GitHub"],
  [/\bAKIA[0-9A-Z]{16}\b/, "chiave AWS"],
  [/\bsk_live_[A-Za-z0-9]{20,}/, "chiave Stripe"],
];
const TESTO = /\.(?:js|mjs|html|json|css|txt|md|map|webmanifest|svg|csv|xml|lsp)$/i;
const tutti = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? tutti(p) : [p]; });
for (const f of tutti(DIST).filter((f) => TESTO.test(f))) {
  const t = readFileSync(f, "latin1");
  for (const [re, nome] of SEGRETI) if (re.test(t)) problemi.push(`Possibile ${nome} nel file pubblicato ${relative(DIST, f)}: toglierla e cambiarla subito`);
  for (const m of t.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try { if (JSON.parse(Buffer.from(m[1], "base64url").toString()).role === "service_role") problemi.push(`Chiave service_role Supabase nel file pubblicato ${relative(DIST, f)}: toglierla e cambiarla subito`); } catch { /* non è un JWT */ }
  }
}
if (problemi.length) { console.error(`\nChiavi segrete nella build: la pubblicazione si ferma.\n- ` + problemi.join("\n- ")); process.exit(1); }
const b = await chromium.launch();
for (const pg of PAGINE) {
  const ctx = await b.newContext({ serviceWorkers: "block" });
  const p = await ctx.newPage();
  const errori = [];
  await p.route("**/*", (r) => (r.request().url().startsWith(ORIGINE) ? r.continue() : r.abort()));
  p.on("pageerror", (e) => errori.push("errore JavaScript: " + e.message));
  p.on("response", (r) => { if (r.url().startsWith(ORIGINE) && r.status() === 404 && !/favicon|version\.json|novita\.json/.test(r.url())) errori.push("file mancante: " + r.url().slice(ORIGINE.length)); });
  try {
    await p.goto(`${ORIGINE}${BASE}${pg}?nofx`, { waitUntil: "load", timeout: 45000 });
    await p.waitForSelector("#root > *", { timeout: 20000 });
    await p.waitForTimeout(1500);
  } catch (e) { errori.push("la pagina non si apre: " + e.message.split("\n")[0]); }
  const veri = [...new Set(errori)].filter((e) => !/Failed to fetch|NetworkError|ERR_FAILED|net::|Load failed|supabase/i.test(e));
  if (veri.length) problemi.push(`/${pg}: ${veri.slice(0, 4).join(" · ")}`); else console.log(`ok  /${pg}`);
  await ctx.close();  await provaTelefono(b, ORIGINE, `${ORIGINE}${BASE}${pg}?nofx`, `/${pg}`);
}
await b.close(); server.close();
if (avvisi.length) {
  console.log("\nAvvisi (non fermano la pubblicazione):\n- " + avvisi.join("\n- "));
  if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, "### Telefono e accessibilità\n\n" + avvisi.map((x) => `- ${x}`).join("\n") + "\n"); } catch { /* niente riepilogo */ } }
} else console.log(`\nTelefono (390 px)${AXE ? " e accessibilità" : ""}: nessun avviso.`);
if (problemi.length) { console.error(`\n${problemi.length} pagine con problemi: la pubblicazione si ferma.\n- ` + problemi.join("\n- ")); process.exit(1); }
console.log("\nBuild provata: tutte le pagine si avviano.");
