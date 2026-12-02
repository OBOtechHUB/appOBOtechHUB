import { useCallback, useEffect, useState } from "react";
import { Eye, Plus, RefreshCw, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { db } from "@/lib/accesso";
import { formattaNome } from "@/lib/nomi";

/**
 * Amministrazione OBO Hub → «Mappa carichi» (02/12/2026, Marco: «tutta questa parte admin spostala in admin generale»).
 * Team (persone, «nel resoconto», riferimento gerarchico, email), persone nei carichi, calendario aziendale
 * e resoconti email del lunedì e del mese. Usa le stesse funzioni della Mappa (SQL 5, 13, 17, 18) con la sessione
 * della Mappa ottenuta da app_login_hub. Niente si cancella: un team tolto resta con annullato = true.
 */

interface Team { id: string; nome: string; persone: string[]; resoconto: boolean; annullato: boolean }
interface Chiusura { id: string; dal: string; al: string; nome: string; annullata?: boolean }
interface Resoconto { id: number; tipo: string; team: string; periodo: string; oggetto: string; esito: string; prova: boolean; destinatario: string; quando: string }
interface PersonaM { name: string; is_admin: boolean; is_visitor: boolean }

interface Risposta { team?: Team[]; email?: Record<string, string>; responsabili?: Record<string, string>; persone?: Record<string, boolean>; calendario?: { patrono?: string; chiusure?: Chiusura[] }; items?: Resoconto[]; error?: string; esito?: string; html?: string }
type Rpc = (fn: string, p?: Record<string, unknown>) => Promise<Risposta>;

const manca = (e: unknown) => /schema cache|Could not find|does not exist|HTTP 404/i.test(String((e as Error)?.message ?? e));
const nome = (n: string) => formattaNome(n) || n;

export function MappaAdmin() {
  const [token, setToken] = useState<string | null>(null);
  const [errore, setErrore] = useState("");
  const [persone, setPersone] = useState<string[]>([]);
  const [team, setTeam] = useState<Team[]>([]);
  const [email, setEmail] = useState<Record<string, string>>({});
  const [resp, setResp] = useState<Record<string, string>>({});
  const [carichi, setCarichi] = useState<Record<string, boolean>>({});
  const [patrono, setPatrono] = useState("");
  const [chiusure, setChiusure] = useState<Chiusura[]>([]);
  const [resoconti, setResoconti] = useState<Resoconto[] | null>(null);
  const [anteprima, setAnteprima] = useState<{ id: number; html: string } | null>(null);
  const [nuovoTeam, setNuovoTeam] = useState("");
  const [nuovaCh, setNuovaCh] = useState({ dal: "", al: "", nome: "" });
  const [armato, setArmato] = useState("");
  const [msg, setMsg] = useState<Record<string, string>>({});
  const scrivi = (k: string, t: string) => setMsg((m) => ({ ...m, [k]: t }));

  const rpc: Rpc = useCallback(async (fn, p = {}) => {
    const { data, error } = await db().rpc(fn, { p: { token, ...p } });
    if (error) throw new Error(error.message);
    return (data ?? {}) as Risposta;
  }, [token]);

  // sessione della Mappa (stessa dell'app)
  useEffect(() => {
    void db().rpc("app_login_hub", { p: {} }).then(({ data, error }) => {
      const d = (data ?? {}) as { token?: string; role?: string; error?: string };
      if (error || !d.token) { setErrore(d.error || error?.message || "Accesso alla Mappa carichi non riuscito."); return; }
      if (d.role !== "admin") { setErrore("Nella Mappa carichi il tuo account non è amministratore."); return; }
      setToken(d.token);
    });
  }, []);

  const carica = useCallback(async () => {
    if (!token) return;
    try { const m = await db().rpc("mappa_persone"); setPersone(((m.data ?? []) as PersonaM[]).filter((x) => !x.is_visitor).map((x) => x.name).sort((a, b) => nome(a).localeCompare(nome(b), "it"))); } catch { /* */ }
    try { const t = await rpc("app_team_get"); setTeam((t.team as Team[]) ?? []); setEmail((t.email as Record<string, string>) ?? {}); setResp((t.responsabili as Record<string, string>) ?? {}); scrivi("team", ""); }
    catch (e) { scrivi("team", manca(e) ? "Esegui in Supabase mappa-carichi/database/17-team-resoconto-mensile.sql (e poi il 18)." : String((e as Error).message)); }
    try { const c = await rpc("app_carichi_get"); setCarichi((c.persone as Record<string, boolean>) ?? {}); } catch { /* script 5 non eseguito: tutti nei carichi */ }
    try { const c = await rpc("app_calendario_get"); const cal = (c.calendario ?? {}) as { patrono?: string; chiusure?: Chiusura[] }; setPatrono(cal.patrono ?? ""); setChiusure(cal.chiusure ?? []); }
    catch (e) { scrivi("cal", manca(e) ? "Esegui in Supabase mappa-carichi/database/13-calendario-consegne-ore-competenze.sql." : String((e as Error).message)); }
    try { const r = await rpc("app_riepiloghi_list"); setResoconti((r.items as Resoconto[]) ?? []); } catch (e) { setResoconti(null); scrivi("res", manca(e) ? "Esegui in Supabase mappa-carichi/database/18-riferimenti-amministrazione.sql." : String((e as Error).message)); }
  }, [token, rpc]);
  useEffect(() => { void carica(); }, [carica]);

  async function salvaTeam(t: Team[], em: Record<string, string>, rs: Record<string, string>, testo: string) {
    scrivi("team", "Salvataggio…");
    try {
      const r = await rpc("app_team_set", { team: t, email: em, responsabili: rs });
      if (r.error) { scrivi("team", String(r.error)); return; }
      const g = await rpc("app_team_get"); setTeam((g.team as Team[]) ?? t); setEmail((g.email as Record<string, string>) ?? em); setResp((g.responsabili as Record<string, string>) ?? rs);
      scrivi("team", testo);
    } catch (e) { scrivi("team", manca(e) ? "Esegui in Supabase gli SQL 17 e 18 della Mappa carichi." : String((e as Error).message)); }
  }
  const attivi = team.filter((t) => !t.annullato);
  const cambiaTeam = (id: string, f: (t: Team) => void, testo = "Team salvato.") => { const l = team.map((t) => ({ ...t, persone: [...(t.persone ?? [])] })); const t = l.find((x) => x.id === id); if (!t) return; f(t); void salvaTeam(l, email, resp, testo); };

  async function salvaCarichi(n: string, si: boolean) {
    try { const r = await rpc("app_carichi_set", { name: n, si }); if (r.error) { scrivi("per", String(r.error)); return; } setCarichi((c) => ({ ...c, [n]: si })); scrivi("per", `${nome(n)}: ${si ? "compare" : "non compare più"} nei carichi.`); }
    catch (e) { scrivi("per", manca(e) ? "Esegui in Supabase mappa-carichi/database/5-daily-task-e-persone.sql." : String((e as Error).message)); }
  }
  async function salvaCal(p: string, ch: Chiusura[], testo: string) {
    scrivi("cal", "Salvataggio…");
    try { const r = await rpc("app_calendario_set", { calendario: { patrono: p, chiusure: ch } }); if (r.error) { scrivi("cal", String(r.error)); return; } setPatrono(p); setChiusure(ch); scrivi("cal", testo); }
    catch (e) { scrivi("cal", manca(e) ? "Esegui in Supabase l'SQL 13 della Mappa carichi." : String((e as Error).message)); }
  }
  async function prova(tipo: "settimana" | "mese") {
    scrivi("res", "Preparazione e invio…");
    try { const r = await rpc("app_resoconto_prova", { tipo }); scrivi("res", String(r.error ?? r.esito ?? "")); const l = await rpc("app_riepiloghi_list"); setResoconti((l.items as Resoconto[]) ?? []); }
    catch (e) { scrivi("res", manca(e) ? "Esegui in Supabase gli SQL 14, 16, 17 e 18 della Mappa carichi." : String((e as Error).message)); }
  }
  async function vedi(id: number) {
    try { const r = await rpc("app_riepilogo_vedi", { id }); setAnteprima({ id, html: String(r.html ?? "") }); } catch (e) { scrivi("res", String((e as Error).message)); }
  }
  /** due tocchi per le azioni che tolgono qualcosa dalla vista (come nella Mappa) */
  const conferma = (chiave: string, azione: () => void) => { if (armato === chiave) { setArmato(""); azione(); } else { setArmato(chiave); window.setTimeout(() => setArmato((a) => (a === chiave ? "" : a)), 4000); } };

  if (errore) return <p className="text-sm text-muted-foreground">{errore}</p>;
  if (!token) return <p className="text-sm text-muted-foreground">Collegamento alla Mappa carichi…</p>;
  const ora = new Date().getFullYear();
  const Msg = ({ k }: { k: string }) => (msg[k] ? <p role="status" className="text-sm">{msg[k]}</p> : null);

  return <div className="space-y-6">
    <p className="text-sm text-muted-foreground">Impostazioni della Mappa carichi ufficio tecnico: valgono per la mappa, il Cruscotto, la presentazione e le email del resoconto.</p>

    {/* Team */}
    <section className="space-y-3 rounded-lg border-[0.8px] border-bordo-scheda p-4">
      <h3 className="text-lg font-semibold">Team</h3>
      <p className="text-xs text-muted-foreground">Una persona può stare in più team. Ogni team «nel resoconto» riceve la sua email del lunedì e del primo del mese, con solo le sue persone; nel Cruscotto c'è il filtro Team. Senza team l'email comprende tutti.</p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const n = nuovoTeam.trim(); if (!n) { scrivi("team", "Scrivi il nome del team."); return; } if (attivi.some((t) => t.nome.toLowerCase() === n.toLowerCase())) { scrivi("team", "C'è già un team con questo nome."); return; }
        void salvaTeam([...team, { id: `t${Date.now().toString(36)}`, nome: n, persone: [], resoconto: true, annullato: false }], email, resp, `Team «${n}» creato: ora scegli le persone.`); setNuovoTeam(""); }}>
        <Campo etichetta="Nuovo team"><input className={inputCls} maxLength={60} value={nuovoTeam} placeholder="Es. Ufficio tecnico" onChange={(e) => setNuovoTeam(e.target.value)} /></Campo>
        <Button type="submit"><Plus />Crea team</Button>
      </form>
      {!attivi.length && <p className="text-sm text-muted-foreground">Nessun team: l'email del lunedì e del mese comprende tutti.</p>}
      {attivi.map((t) => <div key={t.id} className="space-y-2 rounded-lg border-[0.8px] border-bordo-scheda p-3">
        <div className="flex flex-wrap items-center gap-3">
          <input className={`${inputCls} max-w-xs font-semibold`} aria-label="Nome del team" defaultValue={t.nome} maxLength={60} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.nome) cambiaTeam(t.id, (x) => { x.nome = v; }); else e.target.value = t.nome; }} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={t.resoconto !== false} onChange={(e) => cambiaTeam(t.id, (x) => { x.resoconto = e.target.checked; })} />Nel resoconto (email del lunedì e del mese)</label>
          <Button type="button" size="sm" variant="outline" onClick={() => conferma(`t-${t.id}`, () => cambiaTeam(t.id, (x) => { x.annullato = true; }, "Team tolto (resta nello storico)."))}><X />{armato === `t-${t.id}` ? `Conferma: togli «${t.nome}»` : "Togli team"}</Button>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1">{persone.map((n) => <label key={n} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={(t.persone ?? []).includes(n)} onChange={(e) => cambiaTeam(t.id, (x) => { x.persone = e.target.checked ? [...x.persone.filter((y) => y !== n), n] : x.persone.filter((y) => y !== n); })} />{nome(n)}</label>)}</div>
        <p className="text-xs text-muted-foreground">{(t.persone ?? []).length} {(t.persone ?? []).length === 1 ? "persona" : "persone"}</p>
      </div>)}
      <Msg k="team" />
    </section>

    {/* Persone */}
    <section className="space-y-3 rounded-lg border-[0.8px] border-bordo-scheda p-4">
      <h3 className="text-lg font-semibold">Persone</h3>
      <p className="text-xs text-muted-foreground">«Nei carichi»: chi è su No non compare in mappa, Cruscotto ed email (i suoi dati restano). «Riferimento»: il responsabile a livello gerarchico, mostrato nel resoconto e sopra le email già scritte del resoconto mensile. «Email»: serve al pulsante «Scrivi a …» del resoconto mensile.</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Persona</th><th className="py-2 pr-3">Nei carichi</th><th className="py-2 pr-3">Riferimento</th><th className="py-2">Email</th></tr></thead>
        <tbody>{persone.map((n) => { const si = carichi[n] !== false; return <tr key={n} className="border-b border-bordo-scheda/60">
          <td className="py-2 pr-3 font-medium">{nome(n)}</td>
          <td className="py-2 pr-3"><span className="inline-flex overflow-hidden rounded-full border-[0.8px] border-bordo-scheda">{[true, false].map((v) => <button key={String(v)} type="button" aria-pressed={si === v} className={`px-3 py-1 text-xs ${si === v ? "bg-primary text-primary-foreground" : ""}`} onClick={() => { if (si !== v) void salvaCarichi(n, v); }}>{v ? "Sì" : "No"}</button>)}</span></td>
          <td className="py-2 pr-3"><select className={`${inputCls} py-1.5`} aria-label={`Riferimento di ${nome(n)}`} value={resp[n] ?? ""} onChange={(e) => { const rs = { ...resp }; if (e.target.value) rs[n] = e.target.value; else delete rs[n]; void salvaTeam(team, email, rs, "Riferimento salvato."); }}>
            <option value="">—</option>{persone.filter((x) => x !== n).map((x) => <option key={x} value={x}>{nome(x)}</option>)}</select></td>
          <td className="py-2"><input className={`${inputCls} py-1.5`} type="email" aria-label={`Email di ${nome(n)}`} defaultValue={email[n] ?? ""} placeholder="nome.cognome@obo.it" onBlur={(e) => { const v = e.target.value.trim(); if (v === (email[n] ?? "")) return; const em = { ...email }; if (v) em[n] = v; else delete em[n]; void salvaTeam(team, em, resp, "Email salvata."); }} /></td>
        </tr>; })}</tbody>
      </table></div>
      <Msg k="per" />
    </section>

    {/* Calendario */}
    <section className="space-y-3 rounded-lg border-[0.8px] border-bordo-scheda p-4">
      <h3 className="text-lg font-semibold">Calendario aziendale</h3>
      <p className="text-xs text-muted-foreground">Le festività nazionali (anche Pasquetta) le calcola la Mappa. Patrono e chiusure non sono giorni lavorativi: le ore disponibili si abbassano.</p>
      <div className="flex flex-wrap items-end gap-2">
        <Campo etichetta="Santo patrono (vale ogni anno)"><input className={inputCls} type="date" value={patrono ? `${ora}-${patrono}` : ""} onChange={(e) => setPatrono(e.target.value ? e.target.value.slice(5) : "")} /></Campo>
        <Button type="button" variant="outline" onClick={() => void salvaCal(patrono, chiusure, "Patrono salvato.")}>Salva patrono</Button>
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!nuovaCh.dal || !nuovaCh.al) { scrivi("cal", "Scegli le date."); return; } if (nuovaCh.al < nuovaCh.dal) { scrivi("cal", "La data «al» viene prima di «dal»."); return; }
        void salvaCal(patrono, [...chiusure, { id: `c${Date.now().toString(36)}`, dal: nuovaCh.dal, al: nuovaCh.al, nome: nuovaCh.nome.trim() }], "Chiusura aggiunta."); setNuovaCh({ dal: "", al: "", nome: "" }); }}>
        <Campo etichetta="Chiusura dal"><input className={inputCls} type="date" value={nuovaCh.dal} onChange={(e) => setNuovaCh({ ...nuovaCh, dal: e.target.value })} /></Campo>
        <Campo etichetta="al"><input className={inputCls} type="date" value={nuovaCh.al} onChange={(e) => setNuovaCh({ ...nuovaCh, al: e.target.value })} /></Campo>
        <Campo etichetta="Nome"><input className={inputCls} maxLength={80} value={nuovaCh.nome} placeholder="Es. Chiusura estiva" onChange={(e) => setNuovaCh({ ...nuovaCh, nome: e.target.value })} /></Campo>
        <Button type="submit"><Plus />Aggiungi chiusura</Button>
      </form>
      {chiusure.filter((c) => !c.annullata).length > 0 && <ul className="space-y-1 text-sm">{chiusure.filter((c) => !c.annullata).sort((a, b) => (a.dal < b.dal ? -1 : 1)).map((c) => <li key={c.id} className="flex flex-wrap items-center gap-2">
        <span>{new Date(c.dal + "T00:00").toLocaleDateString("it-IT")} – {new Date(c.al + "T00:00").toLocaleDateString("it-IT")}{c.nome ? ` · ${c.nome}` : ""}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => conferma(`c-${c.id}`, () => void salvaCal(patrono, chiusure.map((x) => (x.id === c.id ? { ...x, annullata: true } : x)), "Chiusura tolta (resta nello storico)."))}>{armato === `c-${c.id}` ? "Conferma: togli" : "Togli"}</Button>
      </li>)}</ul>}
      <Msg k="cal" />
    </section>

    {/* Resoconti */}
    <section className="space-y-3 rounded-lg border-[0.8px] border-bordo-scheda p-4">
      <h3 className="text-lg font-semibold">Resoconti email</h3>
      <p className="text-xs text-muted-foreground">Partono da soli: ogni lunedì alle 6:00 (settimana precedente) e il primo di ogni mese alle 6:00 (mese precedente, con le email già scritte da mandare alle persone). Arrivano all'email dell'amministratore (scheda Impostazioni).</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void prova("settimana")}><Send />Manda adesso il resoconto della settimana</Button>
        <Button type="button" variant="outline" onClick={() => void prova("mese")}><Send />Manda adesso il resoconto del mese</Button>
        <Button type="button" variant="ghost" onClick={() => void carica()}><RefreshCw />Aggiorna</Button>
      </div>
      <Msg k="res" />
      {resoconti && <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Preparato</th><th className="py-2 pr-3">Oggetto</th><th className="py-2 pr-3">Esito</th><th className="py-2" /></tr></thead>
        <tbody>{resoconti.map((r) => <tr key={r.id} className="border-b border-bordo-scheda/60">
          <td className="py-2 pr-3 whitespace-nowrap">{r.quando}{r.prova ? <span className="ml-1 text-xs text-muted-foreground">(prova)</span> : null}</td>
          <td className="py-2 pr-3">{r.oggetto}</td>
          <td className={`py-2 pr-3 text-xs ${/^inviata/.test(r.esito) ? "" : "text-destructive"}`}>{r.esito}</td>
          <td className="py-2"><Button type="button" size="sm" variant="outline" onClick={() => void vedi(r.id)}><Eye />Anteprima</Button></td>
        </tr>)}</tbody>
      </table>{!resoconti.length && <p className="mt-2 text-sm text-muted-foreground">Nessun resoconto preparato finora.</p>}</div>}
      {anteprima && <div className="space-y-2">
        <div className="flex items-center justify-between"><p className="text-sm font-semibold">Anteprima</p><Button type="button" size="sm" variant="ghost" onClick={() => setAnteprima(null)}><X />Chiudi</Button></div>
        <iframe title="Anteprima del resoconto" sandbox="allow-popups" srcDoc={anteprima.html} className="h-[70vh] w-full rounded-lg border-[0.8px] border-bordo-scheda bg-white" />
      </div>}
    </section>
  </div>;
}
