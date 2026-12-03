import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { impostaRichiesteInAttesa } from "@/lib/contatoriAdmin";
import { Check, Download, Eye, EyeOff, KeyRound, RefreshCw, Save, ShieldCheck, ShieldX, Trash2, UserCheck, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SEZIONI, db, gestione, useAccesso, type Profilo } from "@/lib/accesso";
import { ProgettiAdmin } from "@/components/accesso/ProgettiAdmin";
import { MappaUtente, type PersonaMappa } from "@/components/accesso/MappaUtente";
import { InvitaUtenti } from "@/components/accesso/InvitaUtenti";
import { VisitatoriMappa } from "@/components/accesso/VisitatoriMappa";
import { OrdineApp } from "@/components/accesso/OrdineApp";
import { MappaAdmin } from "@/components/accesso/MappaAdmin";
import { ErroriAdmin } from "@/components/accesso/ErroriAdmin";
import { UsoAdmin } from "@/components/accesso/UsoAdmin";
import { ListinoAdmin } from "@/components/accesso/ListinoAdmin";
import { CopiaSicurezza, giorniDallaCopia } from "@/components/accesso/CopiaSicurezza";
import { oggiFile, scaricaCsv } from "@/lib/csv";
import { GraficoBarre } from "@/components/GraficoBarre";
import { formattaNome } from "@/lib/nomi";

interface Richiesta { id: string; email: string; nome: string; azienda: string; motivo: string; stato: "in_attesa" | "approvata" | "rifiutata"; sezioni: string[]; creata_il: string; gestita_il: string | null }
interface Evento { id: number; utente: string | null; email: string | null; evento: string; quando: string; dettagli: Record<string, unknown> }

/** Richiesta di accesso a un'app da parte di chi ha già un account (OBO Hub, scheda bloccata; tabella richieste_app, SQL 21). */
interface RichiestaApp { id: string; utente: string; email: string; nome: string; app: string; motivo: string; stato: "in_attesa" | "approvata" | "rifiutata"; creata_il: string; gestita_il: string | null }
const NOMI_APP: Record<string, string> = { lps: "Progettazione LPS", mappa: "Mappa carichi ufficio tecnico", prodotti: "Prodotti OBO", zavorra: "Zavorra telai inverter WRR", torrette: "Configuratore torrette" };
/** Sezioni da aggiungere per abilitare l'app (come hub/config.js): per LPS le sezioni predefinite (o tutte se non ce ne sono). */
function sezioniPerApp(app: string, predefinite: string[]): string[] {
  if (app === "mappa") return ["app_mappa"];
  if (app === "prodotti") return ["app_prodotti"];
  if (app === "zavorra") return ["app_zavorra"];
  if (app === "torrette") return ["app_torrette"];
  if (app === "lps") { const p = predefinite.filter((x) => !x.startsWith("app_") && x !== "tutte"); return p.length ? p : SEZIONI.filter((s) => !s.id.startsWith("app_")).map((s) => s.id); }
  return [];
}
const data = (d: string | null) => (d ? new Date(d).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "—");
const NOMI_EVENTO: Record<string, string> = { accesso: "Accesso", uscita: "Uscita", password_cambiata: "Password cambiata", authenticator_attivato: "Authenticator collegato", approvazione: "Richiesta approvata", rifiuto: "Richiesta rifiutata", modifica_utente: "Utente modificato", reimpostazione: "Reimpostazione", eliminazione: "Utente eliminato", invito: "Invito creato", accesso_negato: "Accesso negato" };

function Kpi({ titolo, valore, nota, evidenzia }: { titolo: string; valore: number | string; nota?: string; evidenzia?: boolean }) {
  return <div className={`rounded-lg border-[0.8px] p-4 ${evidenzia ? "border-primary bg-primary/5" : "border-bordo-scheda"}`}>
    <p className="text-sm text-muted-foreground">{titolo}</p>
    <p className="mt-1 text-3xl font-bold">{valore}</p>
    {nota && <p className="mt-1 text-xs text-muted-foreground">{nota}</p>}
  </div>;
}

/** App di OBO Hub che una persona può usare, come in OBO Hub (hub/config.js): etichette leggibili. */
function AppUtente({ ruolo, sezioni }: { ruolo: string; sezioni: string[] }) {
  const lps = SEZIONI.filter((s) => !s.id.startsWith("app_"));
  const tutte = ruolo === "admin" || sezioni.includes("tutte");
  const mieLps = lps.filter((s) => tutte || sezioni.includes(s.id));
  const app: { nome: string; nota?: string }[] = [];
  if (mieLps.length) app.push({ nome: "Progettazione LPS", nota: mieLps.length === lps.length ? "tutte le sezioni" : mieLps.map((s) => s.nome).join(", ") });
  if (tutte || sezioni.includes("app_mappa")) app.push({ nome: "Mappa carichi" });
  if (tutte || sezioni.includes("app_prodotti")) app.push({ nome: "Prodotti OBO" });
  if (tutte || sezioni.includes("app_zavorra")) app.push({ nome: "Zavorra telai WRR" });
  if (tutte || sezioni.includes("app_torrette")) app.push({ nome: "Torrette" });
  if (!app.length) return <p className="text-muted-foreground">Nessuna app</p>;
  if (ruolo === "admin") app.push({ nome: "Configuratore torrette" }, { nome: "Manutenzione app" }, { nome: "Amministrazione" });
  return <div>
    {tutte && ruolo !== "admin" && <p className="mb-1 font-semibold">Tutte le app, anche quelle future</p>}
    {ruolo === "admin" && <p className="mb-1 font-semibold">Amministratore: tutte le app</p>}
    <ul className="flex flex-wrap gap-1">{app.map((a) => <li key={a.nome} title={a.nota} className="rounded-full border-[0.8px] border-bordo-scheda bg-muted px-2 py-0.5 font-semibold">{a.nome}{a.nota && a.nota !== "tutte le sezioni" ? <span className="font-normal text-muted-foreground"> · {mieLps.length} sezioni</span> : null}</li>)}</ul>
    {mieLps.length > 0 && mieLps.length < lps.length && <p className="mt-1 text-muted-foreground">LPS: {mieLps.map((s) => s.nome).join(", ")}</p>}
  </div>;
}

function SceltaSezioni({ valore, onChange }: { valore: string[]; onChange: (v: string[]) => void }) {
  const tutte = valore.includes("tutte");
  const cambia = (id: string, on: boolean) => onChange(on ? [...valore.filter((x) => x !== "tutte"), id] : valore.filter((x) => x !== id));
  const lps = SEZIONI.filter((s) => !s.id.startsWith("app_"));
  const tutteLps = lps.every((s) => valore.includes(s.id));
  return <div className="space-y-3">
    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={tutte} onChange={(e) => onChange(e.target.checked ? ["tutte"] : [])} />Tutte le app e sezioni (anche quelle future)</label>
    {!tutte && <>
      <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">App di OBO Hub</p>
        <label className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked disabled />Progetti <span className="text-xs">(sempre attiva per tutti)</span></label>
        <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={valore.includes("app_mappa")} onChange={(e) => cambia("app_mappa", e.target.checked)} />Mappa carichi ufficio tecnico</label>
        <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={valore.includes("app_prodotti")} onChange={(e) => cambia("app_prodotti", e.target.checked)} />Prodotti OBO <span className="text-xs text-muted-foreground">(catalogo di obo.it e novità)</span></label>
        <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={valore.includes("app_zavorra")} onChange={(e) => cambia("app_zavorra", e.target.checked)} />Zavorra telai inverter WRR <span className="text-xs text-muted-foreground">(Magic PV Mount)</span></label>
        <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={valore.includes("app_torrette")} onChange={(e) => cambia("app_torrette", e.target.checked)} />Configuratore torrette <span className="text-xs text-muted-foreground">(torrette a pavimento UFS)</span></label>
        <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={tutteLps} onChange={(e) => onChange(e.target.checked ? [...new Set([...valore, ...lps.map((x) => x.id)])] : valore.filter((x) => x.startsWith("app_")))} />Progettazione LPS (tutte le sezioni)</label>
      </div>
      <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Progettazione LPS · singole sezioni</p>
        <div className="mt-1 grid gap-1 sm:grid-cols-2">{lps.map((s) => <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={valore.includes(s.id)} onChange={(e) => cambia(s.id, e.target.checked)} />{s.nome}</label>)}</div>
      </div>
      <p className="text-xs text-muted-foreground">Amministrazione e Manutenzione app le vede solo chi ha ruolo Amministratore (scheda Utenti).</p>
    </>}
  </div>;
}

/** Grafico a barre degli accessi per giorno (ultimi 30 giorni). */
// ---------- statistiche accessi: periodo scelto, barre con i numeri, persone attive, CSV ----------
type Periodo = "settimana" | "mese" | "2mesi" | "semestre" | "anno";
const PERIODI: { id: Periodo; nome: string }[] = [
  { id: "settimana", nome: "Settimana lavorativa" }, { id: "mese", nome: "Mese" }, { id: "2mesi", nome: "Due mesi" }, { id: "semestre", nome: "Semestre" }, { id: "anno", nome: "Anno" },
];
const chiaveGiorno = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; // data locale, non UTC
/** Numero della settimana ISO (la settimana inizia il lunedì; la prima è quella con il primo giovedì dell'anno). */
const numeroSettimana = (d: Date) => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const g = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - g); const inizio = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x.getTime() - inizio.getTime()) / 864e5 + 1) / 7); };
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

/** Inizio del periodo e barre (per giorno, settimana o mese). */
function barrePeriodo(periodo: Periodo): { inizio: Date; barre: { da: Date; a: Date; etichetta: string; titolo: string }[] } {
  const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
  const piu = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const barre: { da: Date; a: Date; etichetta: string; titolo: string }[] = [];
  const perGiorno = (da: Date, n: number, soloFeriali: boolean) => {
    for (let i = 0; i < n; i++) { const d = piu(da, i); if (soloFeriali && (d.getDay() === 0 || d.getDay() === 6)) continue;
      barre.push({ da: d, a: piu(d, 1), etichetta: n <= 7 ? `${GIORNI[d.getDay()]} ${d.getDate()}` : String(d.getDate()), titolo: d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }) }); }
  };
  if (periodo === "settimana") { const lun = piu(oggi, -((oggi.getDay() + 6) % 7)); perGiorno(lun, 5, true); return { inizio: lun, barre }; }
  if (periodo === "mese" || periodo === "2mesi") { const n = periodo === "mese" ? 30 : 60; const da = piu(oggi, -(n - 1)); perGiorno(da, n, false); return { inizio: da, barre }; }
  if (periodo === "semestre") { // per settimana (lunedì)
    const lun = piu(oggi, -((oggi.getDay() + 6) % 7)); const da = piu(lun, -25 * 7);
    for (let i = 0; i < 26; i++) { const d = piu(da, i * 7); barre.push({ da: d, a: piu(d, 7), etichetta: `S${numeroSettimana(d)}`, titolo: `settimana ${numeroSettimana(d)} (dal ${d.toLocaleDateString("it-IT")})` }); }
    return { inizio: da, barre };
  }
  const da = new Date(oggi.getFullYear(), oggi.getMonth() - 11, 1); // anno: per mese
  for (let i = 0; i < 12; i++) { const d = new Date(da.getFullYear(), da.getMonth() + i, 1); barre.push({ da: d, a: new Date(d.getFullYear(), d.getMonth() + 1, 1), etichetta: MESI[d.getMonth()]!, titolo: d.toLocaleDateString("it-IT", { month: "long", year: "numeric" }) }); }
  return { inizio: da, barre };
}

function GraficoAccessi({ accessi, periodo }: { accessi: Evento[]; periodo: Periodo }) {
  const { barre } = useMemo(() => barrePeriodo(periodo), [periodo]);
  const valori = useMemo(() => barre.map((b) => accessi.filter((e) => { const t = new Date(e.quando); return t >= b.da && t < b.a; }).length), [barre, accessi]);
  return <GraficoBarre voci={barre.map((b, i) => ({ etichetta: b.etichetta, titolo: b.titolo, valore: valori[i] ?? 0 }))} decimali={0} nome="Accessi" altezza="3 / 0.9" vuoto="Nessun accesso nel periodo." />;
}

/** Tipi di risultato della ricerca di OBO Hub (impostazione "ricerca", letta da stato_manutenzione()). */
const TIPI_RICERCA: [string, string, string][] = [
  ["app", "App e sezioni", "Le app di OBO Hub e le sezioni di Progettazione LPS"],
  ["prodotti", "Prodotti OBO", "Catalogo di obo.it, con numero d'articolo"],
  ["notizie", "Notizie OBO", "Notizie e comunicati di obo.it"],
  ["progetti", "Progetti salvati", "I propri progetti di Progettazione LPS"],
];
/** Tipi scelti: senza impostazione tutti; "nessuno" = ricerca nascosta. */
export function tipiRicerca(v: string | undefined): string[] {
  if (v === undefined || v === "") return TIPI_RICERCA.map(([id]) => id);
  return v.split(",").map((x) => x.trim()).filter((x) => TIPI_RICERCA.some(([id]) => id === x));
}

/** Schede di Amministrazione (anche voci del menu laterale in AppHeader). */
export const SCHEDE_ADMIN = ["richieste", "utenti", "invita", "progetti", "registro", "uso", "errori", "listino", "copia", "impostazioni", "mappa"];
const NOMI_SCHEDE: Record<string, string> = { richieste: "Richieste", utenti: "Utenti", invita: "Invita", progetti: "Progetti salvati", registro: "Registro accessi", uso: "Uso delle app", errori: "Errori", listino: "Listino prezzi", copia: "Copia di sicurezza", impostazioni: "Impostazioni", mappa: "Mappa carichi" };

export function AdminPage() {
  const io = useAccesso();
  const [profili, setProfili] = useState<Profilo[]>([]);
  const [richieste, setRichieste] = useState<Richiesta[]>([]);
  const [richiesteApp, setRichiesteApp] = useState<RichiestaApp[] | null>(null); // null = SQL 21 non ancora eseguito
  const [eventi, setEventi] = useState<Evento[]>([]);
  const [impostazioni, setImpostazioni] = useState<Record<string, string>>({});
  const [conAuth, setConAuth] = useState<Set<string> | null>(null); // null = dato non disponibile
  const [erroreRegistro, setErroreRegistro] = useState("");
  const [persone, setPersone] = useState<PersonaMappa[]>([]);
  const [sezioniRichiesta, setSezioniRichiesta] = useState<Record<string, string[]>>({});
  const [modifica, setModifica] = useState<{ utente: string; sezioni: string[]; errore?: string } | null>(null);
  const [filtro, setFiltro] = useState("");
  const [mostraPw, setMostraPw] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const carica = useCallback(async () => {
    const anno = new Date(Date.now() - 370 * 864e5).toISOString();
    const leggiRegistro = async () => { // a pagine: il server ne dà al massimo 1000 per volta
      const tutti: Evento[] = []; let errore: { message: string } | null = null;
      for (let da = 0; da < 50000; da += 1000) {
        const r = await db().from("registro_accessi").select("*").gte("quando", anno).order("quando", { ascending: false }).range(da, da + 999);
        if (r.error) { errore = r.error; break; }
        tutti.push(...((r.data ?? []) as Evento[])); if ((r.data ?? []).length < 1000) break;
      }
      return { data: tutti, error: errore };
    };
    const [p, r, e, i] = await Promise.all([
      db().from("accessi_profili").select("*").order("creato_il", { ascending: false }),
      db().from("richieste_accesso").select("*").order("creata_il", { ascending: false }).limit(500),
      leggiRegistro(),
      db().from("impostazioni_admin").select("*"),
    ]);
    // una volta sola: Prodotti OBO prima era aperto a tutti; diventa un'app da abilitare per persona,
    // quindi la si lascia a chi c'è già e la si mette nelle sezioni predefinite dei nuovi utenti
    const imp = Object.fromEntries(((i.data ?? []) as { chiave: string; valore: string }[]).map((x) => [x.chiave, x.valore]));
    if (!p.error && !i.error && !imp["sezione_prodotti"]) {
      const daAggiornare = ((p.data ?? []) as Profilo[]).filter((x) => x.ruolo !== "admin" && !x.sezioni.includes("tutte") && !x.sezioni.includes("app_prodotti"));
      let ok = true;
      for (const x of daAggiornare) { const u = await db().from("accessi_profili").update({ sezioni: [...x.sezioni, "app_prodotti"] }).eq("utente", x.utente); if (u.error) { ok = false; break; } x.sezioni = [...x.sezioni, "app_prodotti"]; }
      if (ok) {
        const pred = (imp["sezioni_predefinite"] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
        const righe = [{ chiave: "sezione_prodotti", valore: new Date().toISOString() }];
        if (imp["sezioni_predefinite"] !== undefined && !pred.includes("tutte") && !pred.includes("app_prodotti")) righe.push({ chiave: "sezioni_predefinite", valore: [...pred, "app_prodotti"].join(",") });
        await db().from("impostazioni_admin").upsert(righe);
        for (const x of righe) (i.data as { chiave: string; valore: string }[]).push(x);
        if (daAggiornare.length) setMsg(`Prodotti OBO ora si abilita per persona (finestra "Cambia sezioni"): l'ho lasciato a tutti i ${daAggiornare.length} utenti che lo avevano già.`);
      }
    }
    setProfili((p.data ?? []) as Profilo[]);
    setRichieste((r.data ?? []) as Richiesta[]);
    try { const ra = await db().from("richieste_app").select("*").order("creata_il", { ascending: false }).limit(500); setRichiesteApp(ra.error ? null : (ra.data ?? []) as RichiestaApp[]); } catch { setRichiesteApp(null); }
    setEventi((e.data ?? []) as Evento[]);
    setErroreRegistro(e.error ? e.error.message : "");
    setImpostazioni(Object.fromEntries(((i.data ?? []) as { chiave: string; valore: string }[]).map((x) => [x.chiave, x.valore])));
    try { const m = await db().rpc("mappa_persone"); setPersone((m.data ?? []) as PersonaMappa[]); } catch { /* script della Mappa non ancora eseguito */ }
    // chi ha Authenticator: prima dal database (statistiche-admin.sql), poi dalla funzione gestione-accessi; se nessuna risponde il dato resta "non disponibile"
    let ids: string[] | null = null;
    try { const a = await db().rpc("admin_con_authenticator"); if (!a.error) ids = ((a.data ?? []) as unknown[]).map((x) => typeof x === "string" ? x : String((x as Record<string, unknown>)["admin_con_authenticator"] ?? "")); } catch { /* script non ancora eseguito */ }
    if (!ids) { try { const f = await gestione("fattori"); const l = f["conAuthenticator"]; if (Array.isArray(l)) ids = l as string[]; } catch { /* funzione non pubblicata */ } }
    setConAuth(ids ? new Set(ids) : null);
  }, []);
  useEffect(() => { void carica(); }, [carica]);

  const predefinite = (impostazioni["sezioni_predefinite"] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const inAttesa = richieste.filter((r) => r.stato === "in_attesa");
  const appInAttesa = (richiesteApp ?? []).filter((r) => r.stato === "in_attesa");
  const totaleAttesa = inAttesa.length + appInAttesa.length;
  useEffect(() => { impostaRichiesteInAttesa(totaleAttesa); }, [totaleAttesa]);
  useEffect(() => () => impostaRichiesteInAttesa(0), []);
  // scheda aperta = ancora dell'indirizzo (#utenti…), così la sceglie anche il menu laterale
  const ancora = useRouterState({ select: (s) => s.location.hash });
  const scheda = SCHEDE_ADMIN.includes(ancora) ? ancora : totaleAttesa ? "richieste" : "utenti";
  const zonaSchede = useRef<HTMLDivElement>(null);
  const primaAncora = useRef(ancora);
  useEffect(() => { if (ancora && ancora !== primaAncora.current) zonaSchede.current?.scrollIntoView({ behavior: "smooth", block: "start" }); primaAncora.current = ancora; }, [ancora]);
  const [periodo, setPeriodo] = useState<Periodo>("mese");
  const settimanaOra = numeroSettimana(new Date());
  const nomePeriodo = periodo === "settimana" ? (() => { const { barre } = barrePeriodo("settimana"); const f = (d: Date) => `${d.getDate()} ${MESI[d.getMonth()]}`; return `settimana lavorativa ${settimanaOra} (${f(barre[0]!.da)} – ${f(barre[barre.length - 1]!.da)})`; })() : PERIODI.find((x) => x.id === periodo)!.nome.toLowerCase();
  // nei conteggi solo gli utenti: gli accessi degli amministratori non contano (restano nel registro completo)
  const admin = useMemo(() => { const ids = new Set<string>(), mail = new Set<string>(); for (const p of profili) if (p.ruolo === "admin") { ids.add(p.utente); if (p.email) mail.add(p.email.toLowerCase()); } return { ids, mail }; }, [profili]);
  const [conAdmin, setConAdmin] = useState(false); // "Includi amministratori": per vedere anche i propri accessi
  const accessiTutti = eventi.filter((e) => e.evento === "accesso" && (conAdmin || (!(e.utente && admin.ids.has(e.utente)) && !(e.email && admin.mail.has(e.email.toLowerCase())))));
  const inizioPeriodo = useMemo(() => barrePeriodo(periodo).inizio, [periodo]);
  const accessi = accessiTutti.filter((e) => new Date(e.quando) >= inizioPeriodo);
  const nomePersona = useCallback((utente: string | null, email: string | null) => {
    const p = profili.find((x) => x.utente === utente);
    return formattaNome((p?.nome || p?.mappa_persona || "").trim() || (email ?? "").split("@")[0]!.split(/[._-]/).filter(Boolean).reverse().map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(" "), p?.email || email) || "—";
  }, [profili]);
  const perUtente = useMemo(() => {
    // una riga per persona: se la stessa persona entra con più account o email, gli accessi si sommano
    const m = new Map<string, { nome: string; n: number; ultimo: string; account: Set<string>; email: Set<string> }>();
    for (const e of accessi) {
      const nome = nomePersona(e.utente, e.email), k = nome.trim().toLowerCase() || (e.utente ?? e.email ?? "—");
      const x = m.get(k) ?? { nome, n: 0, ultimo: e.quando, account: new Set<string>(), email: new Set<string>() };
      x.n++; if (e.quando > x.ultimo) x.ultimo = e.quando;
      x.account.add(e.utente ?? `email:${e.email ?? "-"}`); if (e.email) x.email.add(e.email);
      m.set(k, x);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [accessi, nomePersona]);
  function esportaCsv() {
    const c = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const righe = [["Data", "Ora", "Giorno", "Settimana", "Persona", "Email", "App"].map(c).join(";")];
    for (const e of [...accessi].reverse()) { const d = new Date(e.quando); const app = (e.dettagli as Record<string, unknown> | null)?.["app"];
      righe.push([d.toLocaleDateString("it-IT"), d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }), GIORNI[d.getDay()], numeroSettimana(d), nomePersona(e.utente, e.email), e.email, app === "obo-hub" ? "OBO Hub" : app === "lps" ? "Progettazione LPS" : app ?? ""].map(c).join(";")); }
    righe.push("", [c("Persona"), c(`Accessi (${nomePeriodo})`), c("Ultimo accesso")].join(";"));
    for (const p of perUtente) righe.push([p.nome, p.n, data(p.ultimo)].map(c).join(";"));
    const blob = new Blob(["\ufeff" + righe.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `accessi-obo-hub-${periodo === "settimana" ? `settimana-${settimanaOra}` : periodo}-${chiaveGiorno(new Date())}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // registro accessi completo (tutte le righe dall'inizio, amministratori compresi), a blocchi di 1000
  const [scaricando, setScaricando] = useState(false);
  async function scaricaRegistro() {
    setScaricando(true);
    try {
      const tutte: Evento[] = [];
      for (let da = 0; ; da += 1000) { const r = await db().from("registro_accessi").select("*").order("quando", { ascending: true }).range(da, da + 999); if (r.error) throw new Error(r.error.message); const l = (r.data ?? []) as Evento[]; tutte.push(...l); if (l.length < 1000) break; }
      scaricaCsv(`registro-accessi-obo-hub-completo-${oggiFile()}.csv`, ["Data", "Ora", "Persona", "Email", "Evento", "Amministratore", "Dettagli"],
        tutte.map((e) => { const d = new Date(e.quando); return [d.toLocaleDateString("it-IT"), d.toLocaleTimeString("it-IT"), nomePersona(e.utente, e.email), e.email, NOMI_EVENTO[e.evento] ?? e.evento, (e.utente && admin.ids.has(e.utente)) || (e.email && admin.mail.has(e.email.toLowerCase())) ? "sì" : "", Object.keys(e.dettagli ?? {}).length ? JSON.stringify(e.dettagli) : ""]; }));
      setMsg(`Registro accessi scaricato: ${tutte.length} righe.`);
    } catch (e) { setMsg("Download non riuscito: " + (e instanceof Error ? e.message : String(e))); }
    finally { setScaricando(false); }
  }

  // sezioni di un utente: scrittura diretta (l'admin può aggiornare accessi_profili per le regole del database), senza passare dalla funzione sul server
  async function salvaSezioni() {
    if (!modifica) return;
    const valide = new Set(["tutte", ...SEZIONI.map((x) => x.id)]);
    const sezioni = [...new Set(modifica.sezioni)].filter((x) => valide.has(x as never));
    setBusy(true);
    try {
      const { data, error } = await db().from("accessi_profili").update({ sezioni }).eq("utente", modifica.utente).select("utente");
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error("Il database non ha accettato la modifica: controlla di essere entrato come amministratore con Authenticator.");
      await db().rpc("registra_accesso", { evento: "modifica_utente", dettagli: { utente: modifica.utente, sezioni } }).then(() => undefined, () => undefined);
      const chi = profili.find((x) => x.utente === modifica.utente);
      setModifica(null); setMsg(`Sezioni di ${chi?.nome || chi?.email || "utente"} aggiornate.`); await carica();
    } catch (e) {
      setModifica({ ...modifica, errore: "Non salvato: " + (e instanceof Error ? e.message : String(e)) });
    } finally { setBusy(false); }
  }

  async function azione(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg("");
    try { await fn(); setMsg(ok); await carica(); } catch (e) { setMsg(e instanceof Error ? e.message : "Operazione non riuscita."); } finally { setBusy(false); }
  }
  async function salvaImpostazioni() {
    if (impostazioni["password_iniziale"] && impostazioni["password_iniziale"].length < 6) { setMsg("La password iniziale deve avere almeno 6 caratteri."); return; }
    await azione(async () => {
      const righe = Object.entries(impostazioni).filter(([chiave]) => !["manutenzione", "ultima_copia_sicurezza", "cartella_copie"].includes(chiave)).map(([chiave, valore]) => ({ chiave, valore })); // la manutenzione si gestisce da OBO Hub → Manutenzione app
      const { error } = await db().from("impostazioni_admin").upsert(righe);
      if (error) throw new Error(error.message);
    }, "Impostazioni salvate.");
  }
  const eventiFiltrati = eventi.filter((e) => !filtro || `${e.email} ${e.evento} ${NOMI_EVENTO[e.evento] ?? ""}`.toLowerCase().includes(filtro.toLowerCase())).slice(0, 300);

  return <>
    <section className="bg-ardesia text-white"><div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 py-10">
      <div><h1 className="text-3xl font-bold">Amministrazione accessi</h1><p className="mt-2 text-white/90">Richieste, utenti, sezioni abilitate, registro degli accessi e impostazioni.</p></div>
      <Button variant="outline" onClick={() => void carica()} disabled={busy}><RefreshCw strokeWidth={1.5} />Aggiorna</Button>
    </div></section>
    <main className="mx-auto max-w-6xl px-4 py-8">
      {msg && <p role="status" className="mb-4 rounded-lg border-l-4 border-primary bg-muted p-3 text-sm">{msg}</p>}
      {erroreRegistro && <p className="mb-4 rounded-lg border-l-4 border-[#b3261e] bg-[#fdecea] p-3 text-sm">Il registro accessi non si legge ({erroreRegistro}): i conteggi degli accessi restano a 0. Esegui supabase/statistiche-admin.sql.</p>}
      {(() => { const g = giorniDallaCopia(impostazioni["ultima_copia_sicurezza"]); return g === null || g > 7 ? <p className="mb-4 rounded-lg border-l-4 border-[#b3261e] bg-[#fdecea] p-3 text-sm">{g === null ? "Non è ancora stata fatta una copia di sicurezza dei dati." : `L'ultima copia di sicurezza è di ${g} giorni fa.`} Controlla la scheda <strong>Copia di sicurezza</strong> (copie automatiche: SQL 13 supabase/copie-automatiche.sql).</p> : null; })()}
      {!impostazioni["password_iniziale"] && <p className="mb-4 rounded-lg border-l-4 border-[#b3261e] bg-[#fdecea] p-3 text-sm">Imposta la <strong>password iniziale comune</strong> nella scheda Impostazioni prima di approvare le richieste.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Kpi titolo="Richieste in attesa" valore={totaleAttesa} evidenzia={totaleAttesa > 0} {...(appInAttesa.length ? { nota: `${appInAttesa.length} per abilitare un'app` } : {})} />
        <Kpi titolo="Utenti attivi" valore={profili.filter((p) => p.stato === "attivo" && p.ruolo !== "admin").length} nota={`più ${profili.filter((p) => p.ruolo === "admin").length} amministratori`} />
        <Kpi titolo="Accessi oggi" valore={accessiTutti.filter((e) => chiaveGiorno(new Date(e.quando)) === chiaveGiorno(new Date())).length} />
        <Kpi titolo="Accessi nel periodo" valore={accessi.length} nota={nomePeriodo} />
        <Kpi titolo="Persone attive nel periodo" valore={perUtente.length} nota={nomePeriodo} />
        <Kpi titolo="Senza Authenticator" valore={conAuth ? profili.filter((p) => !conAuth.has(p.utente)).length : "?"} nota={conAuth ? "non hanno ancora completato il primo accesso" : "dato non disponibile: esegui supabase/statistiche-admin.sql"} />
      </div>

      <section className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-lg border-[0.8px] border-bordo-scheda p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{conAdmin ? "Accessi" : "Accessi degli utenti"} · {nomePeriodo} <span className="font-normal text-muted-foreground">({accessi.length}{conAdmin ? ", amministratori compresi" : ", amministratori esclusi"})</span></h2>
            <span className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={conAdmin} onChange={(e) => setConAdmin(e.target.checked)} />Includi amministratori</label>
              <Button variant="outline" size="sm" disabled={!accessi.length} onClick={esportaCsv}><Download strokeWidth={1.5} />Esporta CSV</Button>
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Periodo">
            {PERIODI.map((x) => <button key={x.id} type="button" onClick={() => setPeriodo(x.id)} aria-pressed={periodo === x.id}
              className={`rounded-full border-[0.8px] px-3 py-1 text-sm ${periodo === x.id ? "border-primary bg-primary text-primary-foreground" : "border-bordo-scheda hover:border-primary"}`}>{x.id === "settimana" ? `${x.nome} ${settimanaOra}` : x.nome}</button>)}
          </div>
          <div className="mt-5"><GraficoAccessi accessi={accessiTutti} periodo={periodo} /></div>
        </div>
        <div className="rounded-lg border-[0.8px] border-bordo-scheda p-4"><h2 className="font-semibold">Persone attive · {nomePeriodo}</h2>
          <ul className="mt-3 space-y-2">{perUtente.map((p) => <li key={p.nome + p.ultimo} className="text-sm"><div className="flex justify-between gap-2"><span className="truncate">{p.nome}</span><span className="font-mono">{p.n}</span></div><div className="mt-0.5 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(p.n / (perUtente[0]?.n ?? 1)) * 100}%` }} /></div><p className="mt-0.5 text-xs text-muted-foreground">ultimo accesso {data(p.ultimo)}{p.account.size > 1 && <> · {p.account.size} account{p.email.size ? `: ${[...p.email].join(", ")}` : ""}</>}</p></li>)}</ul>
          {!perUtente.length && <p className="mt-3 text-sm text-muted-foreground">Nessun accesso nel periodo.</p>}
        </div>
      </section>

      <div ref={zonaSchede} className="scroll-mt-20" />
      <Tabs value={scheda} onValueChange={(v) => { window.location.hash = v; }} className="mt-8">
        <h2 className="hidden text-2xl font-bold lg:block">{NOMI_SCHEDE[scheda]}</h2>
        <TabsList className="h-auto flex-wrap lg:hidden"><TabsTrigger value="richieste">Richieste{totaleAttesa ? ` (${totaleAttesa})` : ""}</TabsTrigger><TabsTrigger value="utenti">Utenti ({profili.length})</TabsTrigger><TabsTrigger value="invita">Invita</TabsTrigger><TabsTrigger value="progetti">Progetti salvati</TabsTrigger><TabsTrigger value="registro">Registro accessi</TabsTrigger><TabsTrigger value="uso">Uso delle app</TabsTrigger><TabsTrigger value="errori">Errori</TabsTrigger><TabsTrigger value="listino">Listino prezzi</TabsTrigger><TabsTrigger value="copia">Copia di sicurezza</TabsTrigger><TabsTrigger value="impostazioni">Impostazioni</TabsTrigger><TabsTrigger value="mappa">Mappa carichi</TabsTrigger></TabsList>

        <TabsContent value="richieste" className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">Accesso alle app (personale con account)</h2>
          {richiesteApp === null && <p className="text-sm text-muted-foreground">Per ricevere le richieste di accesso alle app da OBO Hub esegui <strong>supabase/richieste-app.sql</strong> (SQL 21).</p>}
          {richiesteApp !== null && !appInAttesa.length && <p className="text-sm text-muted-foreground">Nessuna richiesta di accesso alle app in attesa.</p>}
          {appInAttesa.map((r) => { const chi = profili.find((x) => x.utente === r.utente); const sez = sezioniPerApp(r.app, predefinite);
            return <div key={r.id} className="rounded-lg border-[0.8px] border-primary p-4">
              <p className="text-lg font-semibold">{formattaNome(r.nome, r.email)} <span className="font-normal text-muted-foreground">chiede</span> {NOMI_APP[r.app] ?? r.app}</p>
              <p className="text-sm">{r.email} · {data(r.creata_il)}</p>{r.motivo && <p className="mt-2 max-w-3xl text-sm italic">“{r.motivo}”</p>}
              <p className="mt-2 text-xs text-muted-foreground">{chi?.sezioni.includes("tutte") ? "Ha già tutte le app: approvando la richiesta si chiude e basta." : `Approvando si aggiunge: ${sez.length ? sez.map((x) => SEZIONI.find((y) => y.id === x)?.nome ?? x).join(", ") : "nessuna sezione (app solo per amministratori)"}. Si può cambiare dopo con «Cambia sezioni».`}{r.app === "mappa" ? " Per la Mappa collega poi la persona nella colonna «Mappa carichi» della scheda Utenti." : ""}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={busy || !chi} onClick={() => void azione(async () => {
                  if (chi && !chi.sezioni.includes("tutte") && sez.length) { const u = await db().from("accessi_profili").update({ sezioni: [...new Set([...chi.sezioni, ...sez])] }).eq("utente", r.utente); if (u.error) throw new Error(u.error.message); }
                  const g = await db().from("richieste_app").update({ stato: "approvata", gestita_il: new Date().toISOString(), gestita_da: io.profilo?.utente ?? null }).eq("id", r.id); if (g.error) throw new Error(g.error.message);
                }, `${NOMI_APP[r.app] ?? r.app} abilitata per ${formattaNome(r.nome, r.email)}: la vede al prossimo accesso a OBO Hub.`)}><UserCheck strokeWidth={1.5} />Approva e abilita</Button>
                <Button variant="outline" disabled={busy} onClick={() => void azione(async () => { const g = await db().from("richieste_app").update({ stato: "rifiutata", gestita_il: new Date().toISOString(), gestita_da: io.profilo?.utente ?? null }).eq("id", r.id); if (g.error) throw new Error(g.error.message); }, "Richiesta rifiutata.")}><UserX strokeWidth={1.5} />Rifiuta</Button>
                {!chi && <span className="self-center text-xs text-[#b3261e]">Utente non trovato tra gli account.</span>}
              </div>
            </div>; })}
          {(richiesteApp ?? []).some((r) => r.stato !== "in_attesa") && <details className="rounded-lg border-[0.8px] border-bordo-scheda p-4"><summary className="cursor-pointer font-semibold">Richieste di app gestite</summary>
            <ul className="mt-3 divide-y text-sm">{(richiesteApp ?? []).filter((r) => r.stato !== "in_attesa").map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{formattaNome(r.nome, r.email)} · {NOMI_APP[r.app] ?? r.app}</span><span className={r.stato === "approvata" ? "text-[#1d7a45]" : "text-[#b3261e]"}>{r.stato} il {data(r.gestita_il)}</span></li>)}</ul>
          </details>}
          <h2 className="pt-2 text-lg font-semibold">Nuovi account</h2>
          {!inAttesa.length && <p className="text-sm text-muted-foreground">Nessuna richiesta in attesa.</p>}
          {inAttesa.map((r) => { const sez = sezioniRichiesta[r.id] ?? predefinite; return <div key={r.id} className="rounded-lg border-[0.8px] border-primary p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-lg font-semibold">{formattaNome(r.nome, r.email)} <span className="font-normal text-muted-foreground">· {r.azienda || "azienda non indicata"}</span></p><p className="text-sm">{r.email} · {data(r.creata_il)}</p>{r.motivo && <p className="mt-2 max-w-3xl text-sm italic">“{r.motivo}”</p>}</div></div>
            <div className="mt-4"><p className="mb-2 text-sm font-semibold">Sezioni da abilitare</p><SceltaSezioni valore={sez} onChange={(v) => setSezioniRichiesta({ ...sezioniRichiesta, [r.id]: v })} /></div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void azione(() => gestione("approva", { richiesta: r.id, sezioni: sez, email: r.email }), `Accesso approvato per ${r.email}: comunicagli la password iniziale.`)}><UserCheck strokeWidth={1.5} />Approva</Button>
              <Button variant="outline" disabled={busy} onClick={() => void azione(() => gestione("rifiuta", { richiesta: r.id }), "Richiesta rifiutata.")}><UserX strokeWidth={1.5} />Rifiuta</Button>
            </div>
          </div>; })}
          {richieste.some((r) => r.stato !== "in_attesa") && <details className="rounded-lg border-[0.8px] border-bordo-scheda p-4"><summary className="cursor-pointer font-semibold">Richieste gestite</summary>
            <ul className="mt-3 divide-y text-sm">{richieste.filter((r) => r.stato !== "in_attesa").map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{formattaNome(r.nome, r.email)} · {r.email}</span><span className={r.stato === "approvata" ? "text-[#1d7a45]" : "text-[#b3261e]"}>{r.stato} il {data(r.gestita_il)}</span></li>)}</ul>
          </details>}
        </TabsContent>

        <TabsContent value="utenti" className="mt-4">
          <ScadenzaPassword />
          <div className="overflow-x-auto"><table className="w-full min-w-[1100px] text-sm">
            <thead><tr className="border-b text-left"><th className="p-2">Utente</th><th className="p-2">Ruolo</th><th className="p-2">Stato</th><th className="p-2">App che può usare</th><th className="p-2">Mappa carichi</th><th className="p-2">Authenticator</th><th className="p-2">Ultimo accesso</th><th className="p-2">Azioni</th></tr></thead>
            <tbody>{profili.map((p) => { const me = p.utente === io.profilo?.utente; return <tr key={p.utente} className="border-b align-top">
              <td className="p-2"><p className="font-semibold">{formattaNome(p.nome, p.email) || "—"}</p><p className="text-xs text-muted-foreground">{p.email}{p.azienda ? ` · ${p.azienda}` : ""}</p>{p.deve_cambiare_password && <p className="text-xs text-[#9a6200]">deve cambiare la password</p>}{p.password_cambiata_il && <p className="text-xs text-muted-foreground">password cambiata il {new Date(p.password_cambiata_il).toLocaleDateString("it-IT")}</p>}</td>
              <td className="p-2"><select aria-label="Ruolo" className="rounded border px-2 py-1" disabled={busy || me} value={p.ruolo} onChange={(e) => void azione(() => gestione("aggiorna", { utente: p.utente, ruolo: e.target.value }), "Ruolo aggiornato.")}><option value="utente">Utente</option><option value="admin">Amministratore</option></select></td>
              <td className="p-2"><Button size="sm" variant={p.stato === "attivo" ? "outline" : "default"} disabled={busy || me} onClick={() => void azione(() => gestione("aggiorna", { utente: p.utente, stato: p.stato === "attivo" ? "sospeso" : "attivo" }), p.stato === "attivo" ? "Utente sospeso." : "Utente riattivato.")}>{p.stato === "attivo" ? "Attivo · sospendi" : "Sospeso · riattiva"}</Button></td>
              <td className="max-w-[300px] p-2 text-xs"><AppUtente ruolo={p.ruolo} sezioni={p.sezioni} />
                {p.ruolo !== "admin" && <Button size="sm" variant="outline" className="mt-1 h-7 text-xs" onClick={() => setModifica({ utente: p.utente, sezioni: p.sezioni })}>Cambia sezioni</Button>}</td>
              <td className="p-2"><MappaUtente p={p} persone={persone} abilitata={p.ruolo === "admin" || p.sezioni.includes("tutte") || p.sezioni.includes("app_mappa")}
                onCambio={(m) => { setMsg(m); void carica(); }}
                onNuovaPersona={async (nome) => { const { error } = await db().rpc("mappa_aggiungi_persona", { nome }); if (error) throw new Error(error.message); }} /></td>
              <td className="p-2">{!conAuth ? <span className="text-muted-foreground">?</span> : conAuth.has(p.utente) ? <span className="inline-flex items-center gap-1 text-[#1d7a45]"><ShieldCheck className="size-4" />Collegato</span> : <span className="inline-flex items-center gap-1 text-muted-foreground"><ShieldX className="size-4" />No</span>}</td>
              <td className="p-2 text-xs">{data(p.ultimo_accesso)}</td>
              <td className="p-2"><div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" disabled={busy} title="Rimette la password iniziale comune e chiede di cambiarla" onClick={() => { if (window.confirm(`Reimpostare la password di ${p.email} alla password iniziale comune?`)) void azione(() => gestione("reimposta", { utente: p.utente }), "Password reimpostata: comunica la password iniziale."); }}><KeyRound />Password</Button>
                <Button size="sm" variant="outline" disabled={busy} title="Password iniziale e nuovo collegamento dell'Authenticator (telefono cambiato)" onClick={() => { if (window.confirm(`Reimpostare password e Authenticator di ${p.email}?`)) void azione(() => gestione("reimposta", { utente: p.utente, authenticator: true }), "Password e Authenticator reimpostati."); }}><ShieldX />Authenticator</Button>
                {!me && <Button size="sm" variant="ghost" disabled={busy} aria-label="Elimina utente" onClick={() => { if (window.confirm(`Eliminare definitivamente l'account ${p.email}? I suoi progetti restano salvati e visibili nella scheda Progetti salvati.`)) void azione(() => gestione("elimina", { utente: p.utente }), "Utente eliminato."); }}><Trash2 /></Button>}
              </div></td>
            </tr>; })}</tbody>
          </table></div>
          {modifica && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="titolo-sezioni" onClick={(e) => { if (e.target === e.currentTarget && !busy) setModifica(null); }}>
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-card shadow-2xl">
              <div className="border-b border-bordo-scheda p-4">
                <p id="titolo-sezioni" className="text-lg font-semibold">App e sezioni di {(() => { const x = profili.find((y) => y.utente === modifica.utente); return x?.nome || x?.email; })()}</p>
                <p className="mt-1 text-xs text-muted-foreground">Valgono dal prossimo caricamento della pagina dell'utente. I suoi progetti e dati salvati non vengono modificati né cancellati.</p>
              </div>
              <div className="overflow-y-auto p-4"><SceltaSezioni valore={modifica.sezioni} onChange={(v) => setModifica({ ...modifica, sezioni: v, errore: "" })} /></div>
              <div className="flex flex-wrap items-center gap-2 border-t border-bordo-scheda p-4">
                <Button disabled={busy} onClick={() => void salvaSezioni()}><Check />{busy ? "Salvo…" : "Salva"}</Button>
                <Button variant="outline" disabled={busy} onClick={() => setModifica(null)}><X />Annulla</Button>
                {modifica.errore && <p role="alert" className="w-full text-sm text-[#b3261e]">{modifica.errore}</p>}
              </div>
            </div>
          </div>}
        </TabsContent>

        <TabsContent value="invita" className="mt-4">
          <InvitaUtenti profili={profili} persone={persone} password={impostazioni["password_iniziale"] ?? ""} predefinite={predefinite} onFatto={carica}
            scelta={(v, f) => <SceltaSezioni valore={v} onChange={f} />} />
        </TabsContent>

        <TabsContent value="progetti" className="mt-4"><ProgettiAdmin profili={profili} /></TabsContent>

        <TabsContent value="registro" className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Filtra registro" className={`${inputCls} max-w-sm`} placeholder="Filtra per email o evento" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
            <Button variant="outline" size="sm" className="ml-auto" disabled={scaricando} onClick={() => void scaricaRegistro()}><Download strokeWidth={1.5} />{scaricando ? "Preparo…" : "Scarica registro completo (CSV)"}</Button>
          </div>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead><tr className="border-b text-left"><th className="p-2">Quando</th><th className="p-2">Utente</th><th className="p-2">Evento</th><th className="p-2">Dettagli</th></tr></thead>
            <tbody>{eventiFiltrati.map((e) => <tr key={e.id} className="border-b"><td className="whitespace-nowrap p-2 font-mono text-xs">{data(e.quando)}</td><td className="p-2">{e.email ?? "—"}</td><td className="p-2">{NOMI_EVENTO[e.evento] ?? e.evento}</td><td className="p-2 text-xs text-muted-foreground">{Object.keys(e.dettagli ?? {}).length ? JSON.stringify(e.dettagli) : ""}</td></tr>)}</tbody></table></div>
          <p className="mt-2 text-xs text-muted-foreground">Qui l'ultimo anno, al massimo 300 righe. Il registro non si cancella mai: "Scarica registro completo" contiene tutte le righe dall'inizio, amministratori compresi.</p>
        </TabsContent>

        <TabsContent value="uso" className="mt-4"><UsoAdmin nomePersona={nomePersona} /></TabsContent>
        <TabsContent value="errori" className="mt-4"><ErroriAdmin nomePersona={nomePersona} /></TabsContent>
        <TabsContent value="listino" className="mt-4"><ListinoAdmin /></TabsContent>
        <TabsContent value="copia" className="mt-4"><CopiaSicurezza ultima={impostazioni["ultima_copia_sicurezza"]} cartella={impostazioni["cartella_copie"]} onFatto={() => void carica()} /></TabsContent>

        <TabsContent value="mappa" className="mt-4"><MappaAdmin /></TabsContent>

        <TabsContent value="impostazioni" className="mt-4 max-w-2xl space-y-5">
          <Campo etichetta="Email che riceve le richieste di accesso"><input className={inputCls} type="email" value={impostazioni["email_admin"] ?? ""} onChange={(e) => setImpostazioni({ ...impostazioni, email_admin: e.target.value })} /></Campo>
          <Campo etichetta="Password iniziale comune (almeno 6 caratteri, da cambiare al primo accesso)">
            <span className="flex gap-2"><input className={inputCls} type={mostraPw ? "text" : "password"} autoComplete="off" value={impostazioni["password_iniziale"] ?? ""} onChange={(e) => setImpostazioni({ ...impostazioni, password_iniziale: e.target.value })} /><Button type="button" variant="outline" size="icon" aria-label={mostraPw ? "Nascondi" : "Mostra"} onClick={() => setMostraPw(!mostraPw)}>{mostraPw ? <EyeOff /> : <Eye />}</Button></span>
          </Campo>
          <div><p className="mb-2 text-sm font-semibold">Sezioni proposte per i nuovi utenti</p><SceltaSezioni valore={predefinite} onChange={(v) => setImpostazioni({ ...impostazioni, sezioni_predefinite: v.join(",") })} /></div>
          <fieldset className="rounded-lg border-[0.8px] border-bordo-scheda p-4">
            <legend className="px-1 text-sm font-semibold">Cosa compare nella ricerca di OBO Hub</legend>
            <p className="mb-3 text-xs text-muted-foreground">Vale per tutti gli utenti e i visitatori; ognuno vede comunque solo le app, le sezioni e i progetti per cui è abilitato.</p>
            <div className="grid gap-2 sm:grid-cols-2">{TIPI_RICERCA.map(([id, nome, nota]) => { const scelti = tipiRicerca(impostazioni["ricerca"]); return <label key={id} className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={scelti.includes(id)} onChange={(e) => setImpostazioni({ ...impostazioni, ricerca: (e.target.checked ? [...scelti, id] : scelti.filter((x) => x !== id)).join(",") || "nessuno" })} />
              <span><span className="font-semibold">{nome}</span><span className="block text-xs text-muted-foreground">{nota}</span></span></label>; })}</div>
          </fieldset>
          <Button size="lg" disabled={busy} onClick={() => void salvaImpostazioni()}><Save strokeWidth={1.5} />Salva impostazioni</Button>
          <OrdineApp />
          <VisitatoriMappa />
          <p className="text-xs text-muted-foreground">La password iniziale è visibile solo agli amministratori. Ogni utente la cambia al primo accesso e collega Microsoft Authenticator: senza codice dell'app non si accede ai dati.</p>
        </TabsContent>
      </Tabs>
    </main>
  </>;
}

/** Scadenza della password per tutti (impostazioni_admin, chiave giorni_scadenza_password; supabase/scadenza-password.sql). */
function ScadenzaPassword() {
  const [giorni, setGiorni] = useState<string | null>(null), [msg, setMsg] = useState("");
  useEffect(() => { void db().from("impostazioni_admin").select("valore").eq("chiave", "giorni_scadenza_password").maybeSingle().then(({ data }) => setGiorni((data as { valore?: string } | null)?.valore ?? null)); }, []);
  async function salva(v: string) {
    setMsg("");
    const { error } = await db().from("impostazioni_admin").upsert({ chiave: "giorni_scadenza_password", valore: v });
    if (error) { setMsg("Non salvato: " + error.message); return; }
    setGiorni(v); setMsg(v === "0" ? "Scadenza della password disattivata." : `Da ora la password scade dopo ${v} giorni dall'ultimo cambio.`);
  }
  return <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border-[0.8px] border-bordo-scheda p-3 text-sm">
    <label htmlFor="scadenza-password" className="font-semibold">Cambio password obbligatorio</label>
    {giorni === null
      ? <span className="text-muted-foreground">Per attivarlo esegui supabase/scadenza-password.sql in Supabase.</span>
      : <select id="scadenza-password" className="rounded border px-2 py-1" value={giorni} onChange={(e) => void salva(e.target.value)}>
          <option value="60">ogni 60 giorni</option><option value="90">ogni 90 giorni (consigliato)</option><option value="180">ogni 180 giorni</option><option value="0">mai</option>
        </select>}
    <span className="text-xs text-muted-foreground">Alla scadenza OBO Hub e Progettazione LPS chiedono una nuova password al primo accesso.</span>
    {msg && <span role="status">{msg}</span>}
  </div>;
}

