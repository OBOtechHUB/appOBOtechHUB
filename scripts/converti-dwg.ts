/**
 * Conversione esterna dei DWG troppo pesanti per il browser (workflow .github/workflows/converti-dwg.yml).
 *
 *   bun scripts/converti-dwg.ts prova <file.dwg>   prova senza Supabase: DWG → DXF (dwg2dxf) → DXF leggero, con i conteggi
 *   bun scripts/converti-dwg.ts conta              quante richieste sono in attesa (per decidere se installare il lettore)
 *   bun scripts/converti-dwg.ts coda               converte le richieste in attesa della tabella conversioni_dwg
 *
 * Servono SUPABASE_URL e SUPABASE_SERVICE_KEY (segreto di GitHub, mai nel repository). Nel registro della run
 * non si scrivono mai nomi di file o percorsi: solo l'identificativo della richiesta e i numeri.
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, rmSync, statSync, appendFileSync, readFileSync, openSync, readSync, closeSync, renameSync } from "node:fs";
import { createInterface } from "node:readline";
import { spawnSync } from "node:child_process";
import { createGunzip, createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { alleggerisci, blocchiUsati, coppieDaRighe, type StatisticheDxf } from "../src/calcoli/importazione/dxfLeggero";

const BUCKET = "documentazione-progetti";
const LIMITE_RISULTATO = 45 * 1024 * 1024; // un file dello spazio documenti non supera 50 MB
const URL_SB = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, ""), CHIAVE = process.env.SUPABASE_SERVICE_KEY ?? "";
const CARTELLA = process.env.RUNNER_TEMP ? `${process.env.RUNNER_TEMP}/dwg` : "/tmp/converti-dwg";
const DWG2DXF = process.env.DWG2DXF ?? "dwg2dxf";
const MB = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

type Richiesta = { id: string; percorso: string; parti: number | null };

const righeDi = (file: string) => createInterface({ input: createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });

/** DWG → DXF con LibreDWG, poi DXF → DXF leggero (letto due volte, mai tutto in memoria). */
async function converti(dwg: string, leggero: string): Promise<{ st: StatisticheDxf; dxf: number; fuori: number }> {
  const dxf = `${dwg}.dxf`;
  rmSync(dxf, { force: true });
  const r = spawnSync(DWG2DXF, ["-y", "-o", dxf, dwg], { stdio: "ignore", timeout: Number(process.env.DWG_MINUTI ?? 45) * 60 * 1000 });
  if (r.error && (r.error as NodeJS.ErrnoException).code === "ENOENT") throw new Error("lettore DWG non installato sul computer di conversione");
  // dwg2dxf esce spesso con un codice di avviso anche quando il DXF è completo: conta il file scritto
  if (!existsSync(dxf) || statSync(dxf).size < 200) throw new Error(r.signal ? "lettura del DWG interrotta (troppo lunga o memoria finita)" : "il DWG non si legge (versione non supportata o file danneggiato)");
  const dimDxf = statSync(dxf).size;
  const usati = await blocchiUsati(coppieDaRighe(righeDi(dxf)));
  const out = createWriteStream(leggero, { encoding: "utf8" });
  const st = await alleggerisci(coppieDaRighe(righeDi(dxf)), usati, (t) => new Promise<void>((ok, no) => out.write(t, (e) => (e ? no(e) : ok()))));
  await new Promise<void>((ok) => out.end(ok));
  rmSync(dxf, { force: true });
  return { st, dxf: dimDxf, fuori: statSync(leggero).size };
}

const riepilogo = (st: StatisticheDxf) => {
  const n = Object.values(st.tenute).reduce((a, b) => a + b, 0);
  const voci = Object.entries(st.tenute).sort((a, b) => b[1] - a[1]).map(([t, q]) => `${t} ${q}`).join(", ");
  return { n, testo: `${n} elementi tenuti (${voci || "nessuno"}), ${st.blocchi} blocchi; scartati ${st.scartate} elementi e ${st.blocchiScartati} blocchi non usati` };
};

// ---------- Supabase (REST e storage con la chiave di servizio) ----------
const testa = (extra: Record<string, string> = {}) => ({ apikey: CHIAVE, Authorization: `Bearer ${CHIAVE}`, ...extra });
async function tabella(metodo: "GET" | "PATCH", query: string, corpo?: unknown): Promise<Richiesta[]> {
  const r = await fetch(`${URL_SB}/rest/v1/conversioni_dwg?${query}`, { method: metodo, headers: testa({ "Content-Type": "application/json", Prefer: "return=representation" }), body: corpo ? JSON.stringify(corpo) : undefined });
  if (!r.ok) {
    // il motivo detto dal database (senza dati dei progetti) aiuta a capire: chiave sbagliata, SQL 23 mancante, permessi
    let motivo = ""; try { const j = (await r.json()) as { message?: string; code?: string; hint?: string }; motivo = [j.code, j.message, j.hint].filter(Boolean).join(" · ").slice(0, 200); } catch { /* risposta non leggibile */ }
    throw new Error(`tabella conversioni_dwg: risposta ${r.status}${r.status === 404 ? " (manca l'SQL 23?)" : r.status === 401 || r.status === 403 ? " (chiave SUPABASE_SERVICE_KEY non valida o non segreta?)" : ""}${motivo ? ` – ${motivo}` : ""}`);
  }
  return (await r.json()) as Richiesta[];
}
const percorsoUrl = (p: string) => p.split("/").map(encodeURIComponent).join("/");
async function scarica(percorso: string, su: string): Promise<void> {
  const r = await fetch(`${URL_SB}/storage/v1/object/authenticated/${BUCKET}/${percorsoUrl(percorso)}`, { headers: testa() });
  if (!r.ok || !r.body) throw new Error(`documento non scaricato (risposta ${r.status})`);
  appendFileSync(su, Buffer.from(await r.arrayBuffer()));
}
async function carica(percorso: string, file: string): Promise<void> {
  const r = await fetch(`${URL_SB}/storage/v1/object/${BUCKET}/${percorsoUrl(percorso)}`, { method: "POST", headers: testa({ "Content-Type": "application/gzip", "x-upsert": "false" }), body: readFileSync(file) });
  if (!r.ok) throw new Error(`risultato non salvato (risposta ${r.status})`);
}
const ora = () => new Date().toISOString();
const segna = (id: string, campi: Record<string, unknown>) => tabella("PATCH", `id=eq.${id}`, { ...campi, aggiornato_il: ora() });

async function coda(): Promise<void> {
  if (!URL_SB || !CHIAVE) { console.log("Conversione DWG: mancano SUPABASE_URL o il segreto SUPABASE_SERVICE_KEY: niente da fare."); return; }
  // richieste rimaste «in corso» da più di due ore (run interrotta): si segnano come non riuscite, così si possono richiedere
  const vecchie = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  try { await tabella("PATCH", `stato=eq.in_corso&aggiornato_il=lt.${encodeURIComponent(vecchie)}`, { stato: "errore", messaggio: "Conversione interrotta: chiedila di nuovo.", aggiornato_il: ora() }); }
  catch (e) { console.log(`Conversione DWG non attiva: ${e instanceof Error ? e.message : e}`); return; }
  const attesa = await tabella("GET", "stato=eq.in_attesa&order=creato_il.asc&limit=5&select=id,percorso,parti");
  console.log(`Richieste in attesa: ${attesa.length}`);
  let errori = 0;
  for (const rich of attesa) {
    // la richiesta si prende solo se è ancora in attesa (due run insieme non la convertono due volte)
    const presa = await tabella("PATCH", `id=eq.${rich.id}&stato=eq.in_attesa`, { stato: "in_corso", aggiornato_il: ora() });
    if (!presa.length) continue;
    rmSync(CARTELLA, { recursive: true, force: true }); mkdirSync(CARTELLA, { recursive: true });
    const dwg = `${CARTELLA}/disegno.dwg`, leggero = `${CARTELLA}/leggero.dxf`, gz = `${leggero}.gz`;
    const t0 = Date.now();
    try {
      if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[^/]+\.dwg$/i.test(rich.percorso)) throw new Error("percorso del documento non valido");
      if (rich.parti) for (let i = 0; i < rich.parti; i++) await scarica(`${rich.percorso}.parte-${String(i + 1).padStart(3, "0")}`, dwg);
      else await scarica(rich.percorso, dwg);
      // DWG salvato compresso dall'app (gzip, Marco 08/12/2026): un DWG vero inizia con «AC10», un gzip con 1f 8b
      const testa = Buffer.alloc(2), fd = openSync(dwg, "r"); readSync(fd, testa, 0, 2, 0); closeSync(fd);
      if (testa[0] === 0x1f && testa[1] === 0x8b) { await pipeline(createReadStream(dwg), createGunzip(), createWriteStream(`${dwg}.tmp`)); renameSync(`${dwg}.tmp`, dwg); }
      const dimDwg = statSync(dwg).size;
      console.log(`Richiesta ${rich.id}: DWG di ${MB(dimDwg)}`);
      const { st, dxf, fuori } = await converti(dwg, leggero);
      const { n, testo } = riepilogo(st);
      if (!n) throw new Error("nel DWG non ci sono linee nello spazio modello");
      await pipeline(createReadStream(leggero), createGzip({ level: 9 }), createWriteStream(gz));
      const dimGz = statSync(gz).size;
      console.log(`Richiesta ${rich.id}: DXF ${MB(dxf)} → leggero ${MB(fuori)} → compresso ${MB(dimGz)}; ${testo}; ${Math.round((Date.now() - t0) / 1000)} s`);
      if (dimGz > LIMITE_RISULTATO) throw new Error(`anche alleggerito il disegno resta troppo pesante (${MB(dimGz)} compresso): nel CAD salva solo la pianta che serve`);
      const risultato = `${rich.percorso}.leggero-${rich.id.slice(0, 8)}.dxf.gz`;
      await carica(risultato, gz);
      await segna(rich.id, { stato: "fatto", risultato, dimensione: dimGz, messaggio: `DWG di ${MB(dimDwg)} → DXF leggero di ${MB(fuori)}: ${testo}.` });
    } catch (e) {
      errori++;
      const m = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      console.log(`Richiesta ${rich.id}: NON riuscita – ${m}`);
      await segna(rich.id, { stato: "errore", messaggio: m }).catch(() => {});
    } finally { rmSync(CARTELLA, { recursive: true, force: true }); }
  }
  if (errori) process.exitCode = 1;
}

async function main(): Promise<void> {
  const [modo, file] = process.argv.slice(2);
  if (modo === "conta") {
    if (!URL_SB || !CHIAVE) { console.error("Conversione DWG: manca SUPABASE_URL o il segreto SUPABASE_SERVICE_KEY."); console.log("0"); return; }
    console.error(`Chiave: ${CHIAVE.startsWith("sb_secret_") ? "segreta nuova (sb_secret…)" : CHIAVE.startsWith("sb_publishable_") ? "PUBBLICA (sb_publishable…): serve quella segreta" : CHIAVE.startsWith("eyJ") ? "vecchio formato (JWT)" : "formato non riconosciuto"}, ${CHIAVE.length} caratteri`);
    try { console.log(String((await tabella("GET", "stato=eq.in_attesa&select=id&limit=5")).length)); }
    catch (e) { console.error(`Conversione DWG: ${e instanceof Error ? e.message : e}`); console.log("0"); }
  } else if (modo === "prova") {
    if (!file) throw new Error("Uso: bun scripts/converti-dwg.ts prova <file.dwg>");
    const leggero = `${file}.leggero.dxf`;
    const { st, dxf, fuori } = await converti(file, leggero);
    const { n, testo } = riepilogo(st);
    console.log(`DWG ${MB(statSync(file).size)} → DXF ${MB(dxf)} → leggero ${MB(fuori)} (unità ${st.unita ?? "non dichiarata"}); ${testo}`);
    if (!n) throw new Error("nessun elemento tenuto");
  } else if (modo === "coda") await coda();
  else throw new Error("Uso: bun scripts/converti-dwg.ts prova <file.dwg> | conta | coda");
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
