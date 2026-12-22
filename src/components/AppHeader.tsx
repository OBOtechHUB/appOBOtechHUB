import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { risorsa } from "@/lib/base";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine, ShieldCheck, Box, Boxes, Cpu, ShieldAlert, Building2, Package, ClipboardCheck, Compass, Gauge, ClipboardList, Download, FileText, FolderOpen, Info, LogIn, LogOut,
  Languages, ZoomIn, ZoomOut, Mail, Moon, Sun, SunMoon, Menu, Ruler, Search, Shield, SlidersHorizontal, User, UserPlus, Wrench, X,
  BookOpen, Inbox, BarChart3, Camera, Wind, RadioTower, Users, Mail as Busta, History, Activity, AlertTriangle, Euro, DatabaseBackup, Settings, Library, Briefcase, CalendarRange, Mic, Columns3 } from "lucide-react";
import { MenuLaterale, type GruppoMenu, type VoceMenu } from "@/components/menu/MenuLaterale";
import { useRichiesteInAttesa } from "@/lib/contatoriAdmin";
import { useAuth } from "@/lib/auth";
import { NOMI_TEMA, cambiaZoom, impostaTema, useTema, useZoom, type Tema } from "@/lib/tema";
import { impostaLingua, useLingua } from "@/lib/lingua";
import { supabase } from "@/integrations/supabase/client";
import { salvaAttivo, useStatoSalvataggio } from "@/components/ProjectSync";
import { RicercaGlobale } from "@/components/RicercaGlobale";
import { dettaturaDisponibile } from "@/lib/voce";
import { useAvanzamentoProgetto } from "@/lib/avanzamentoProgetto";
import { SEZIONE_PAGINA, URL_HUB, esciVisitatore, puoVedere, useAccesso } from "@/lib/accesso";
import { impostaAttivo, useAttivo } from "@/lib/statoProgetto";
import { formattaNome } from "@/lib/nomi";
import { FasciaProgetto, FasiProgetto } from "@/components/progetto/FasciaProgetto";

type Icona = ComponentType<{ className?: string; strokeWidth?: number }>;

/** Icona con etichetta della barra in alto (come sul sito OBO). */
function IconaBarra({ etichetta, icona: I, to, onClick, badge, titolo, nascondiMobile, espanso }: { etichetta: string; icona: Icona; to?: string; onClick?: () => void; badge?: number | undefined; titolo?: string; nascondiMobile?: boolean; espanso?: boolean }) {
  const cls = `relative h-12 w-[38px] items-center justify-center text-white hover:bg-white/10 sm:w-11 ${nascondiMobile ? "hidden md:flex" : "flex"}`;
  const corpo = <>
    <span className="relative"><I className="size-[18px]" strokeWidth={1.6} />{badge ? <span className="absolute -right-2 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-white">{badge}</span> : null}</span>
    <span className="sr-only">{etichetta}</span>
  </>;
  if (to) return <Link to={to as "/"} title={titolo ?? etichetta} className={cls} activeProps={{ className: "bg-white/15" }}>{corpo}</Link>;
  return <button type="button" title={titolo ?? etichetta} aria-expanded={espanso} aria-controls={espanso !== undefined ? "menu-principale" : undefined} onClick={onClick} className={cls}>{corpo}</button>;
}

/** Griglia delle app (come nel CRM): torna a OBO Hub. */
function Griglia() {
  return <a href={URL_HUB} title="OBO Hub: tutte le app" aria-label="OBO Hub: tutte le app" className="-ml-3 flex size-12 shrink-0 items-center justify-center text-white hover:bg-primary sm:-ml-4">
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>{[5, 12, 19].flatMap((y) => [5, 12, 19].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.7} />))}</svg>
  </a>;
}
/** Pannelli della barra, uguali in tutte le app di OBO Hub: li disegna /pannelli-crm.js del sito (comune/pannelli-crm.js del repo hub). */
type TipoPannello = "assistente" | "nuovo" | "notifiche" | "impostazioni" | "aiuto" | "account";
interface Pannelli { apri: (t: TipoPannello, el?: Element | null) => void; configura: (o: Record<string, unknown>) => void; nonLette: (cb: (n: number) => void) => void; utente: () => { nome: string; email: string; sigla: string } }
const pannelli = (): Pannelli | undefined => (window as unknown as { oboPannelli?: Pannelli }).oboPannelli;
/** «LO VETERE Marco» → «Lo Vetere, Marco» e sigla «LV», come nel CRM. */
function cognomeNome(nome: string): { nome: string; sigla: string } {
  const w = nome.split(/\s+/).filter(Boolean), cog: string[] = [], nom: string[] = [];
  for (const x of w) (x.length > 1 && x === x.toUpperCase() && x !== x.toLowerCase() ? cog : nom).push(x);
  const cap = (x: string) => x.toLowerCase().replace(/(^|['’-])([^'’-])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  const testo = cog.length && nom.length ? `${cog.map(cap).join(" ")}, ${nom.join(" ")}` : nome;
  const p = testo.replace(/,/g, " ").split(/\s+/).filter(Boolean);
  return { nome: testo, sigla: ((p[0]?.charAt(0) ?? "") + (p[1]?.charAt(0) ?? "")).toUpperCase() || "?" };
}
const DISEGNI: Record<Exclude<TipoPannello, "account">, ReactNode> = {
  assistente: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.4.3.6.8.6 1.2h6c0-.4.2-.9.6-1.2A6 6 0 0 0 12 3z" />,
  nuovo: <path d="M12 5v14M5 12h14" />,
  notifiche: <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />,
  impostazioni: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>,
  aiuto: <path d="M8 8.6a4 4 0 1 1 6.3 3.3c-1.4 1-2.3 1.8-2.3 3.3M12 19.2h.01" />,
};
const NOMI_ICONE: Record<Exclude<TipoPannello, "account">, string> = { assistente: "Assistente: novità da leggere, pagine fissate e recenti", nuovo: "Nuovo: crea un progetto, un calcolo o un'attività", notifiche: "Notifiche", impostazioni: "Impostazioni: aspetto, testo, lingua e informazioni", aiuto: "Aiuto: istruzioni e guide" };
/** Le sei icone a destra, come nel CRM: Assistente, Nuovo, Notifiche, Impostazioni, Aiuto e il cerchio con le iniziali. */
/** nome scritto dalle altre app di OBO Hub all'accesso: riserva quando il profilo non lo dà */
function nomeSalvato(): string { try { return (JSON.parse(localStorage.getItem("obo-utente") || "{}") as { nome?: string }).nome || localStorage.getItem("obo-nome") || ""; } catch { return ""; } }

function SeiIcone({ nome, email, esci, riserva }: { nome: string; email: string; esci: () => void; riserva: Record<TipoPannello, () => void> }) {
  const chi = cognomeNome(nome);
  const [daLeggere, setDaLeggere] = useState(0);
  useEffect(() => {
    const aggiorna = () => { const p = pannelli(); if (!p) return; p.configura({ nome: chi.nome, email, esci, profilo: risorsa("profilo") }); p.nonLette(setDaLeggere); };
    aggiorna();
    document.addEventListener("obo-pannelli-pronti", aggiorna); document.addEventListener("obo-notifiche", aggiorna);
    return () => { document.removeEventListener("obo-pannelli-pronti", aggiorna); document.removeEventListener("obo-notifiche", aggiorna); };
  }, [chi.nome, email, esci]);
  const apri = (t: TipoPannello, el: Element) => { const p = pannelli(); if (p) p.apri(t, el); else riserva[t](); };
  const cls = "relative flex h-12 w-[38px] shrink-0 items-center justify-center text-white hover:bg-primary sm:w-12";
  return <>
    {(Object.keys(DISEGNI) as Exclude<TipoPannello, "account">[]).map((t) => <button key={t} type="button" data-st={NOMI_ICONE[t].split(":")[0]} data-sd={NOMI_ICONE[t].split(": ")[1]} aria-label={NOMI_ICONE[t].split(":")[0]} aria-haspopup="dialog"
      className={`${cls} ${t === "notifiche" || t === "impostazioni" ? "" : "hidden sm:flex"}`} onClick={(e) => apri(t, e.currentTarget)}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{DISEGNI[t]}</svg>
      {t === "notifiche" && daLeggere > 0 && <span className="absolute right-[13px] top-3 size-2 !rounded-full border border-[#7694a4] bg-primary" />}
    </button>)}
    <button type="button" data-st={`Account di ${chi.nome}`} aria-label={`Account di ${chi.nome}`} aria-haspopup="dialog" className={cls} onClick={(e) => apri("account", e.currentTarget)}>
      <span className="flex size-8 items-center justify-center !rounded-full border-[1.5px] border-white text-[13px]">{chi.sigla}</span>
    </button>
  </>;
}

/** Barra superiore bianca (Saetta, nome, stato del progetto · icone con etichetta) con filo di avanzamento e menu laterale a sezioni. */
export function AppHeader() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const ancora = useRouterState({ select: (s) => s.location.hash });
  const richiesteAttesa = useRichiesteInAttesa();
  const [aperto, setAperto] = useState(false);
  const tema = useTema();
  const lingua = useLingua();
  const zoom = useZoom();
  const cambiaTema = () => { const ordine: Tema[] = ["auto", "light", "dark"]; impostaTema(ordine[(ordine.indexOf(tema) + 1) % 3]!); };
  const iconaTema = tema === "dark" ? Moon : tema === "light" ? Sun : SunMoon;
  const [ricerca, setRicerca] = useState(false);
  const [ricercaVoce, setRicercaVoce] = useState(false);
  const voceDisponibile = dettaturaDisponibile();
  const { comp, prossimo, mancanti } = useAvanzamentoProgetto();
  const attivo = useAttivo();
  const statoSalvataggio = useStatoSalvataggio();
  const accesso = useAccesso();
  const abilitato = accesso.stato === "abilitato";
  const admin = abilitato && accesso.profilo?.ruolo === "admin";
  const visitatore = abilitato && !!accesso.profilo?.visitatore;
  const visibile = (to: string) => { const sez = SEZIONE_PAGINA[to]; return abilitato ? !sez || puoVedere(accesso, sez) : ["/", "/auth", "/richiesta-accesso", "/guida", "/contatti", "/termini", "/privacy"].includes(to); };

  useEffect(() => { setAperto(false); }, [percorso]);
  useEffect(() => {
    if (!aperto) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAperto(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aperto]);

  async function esci() {
    if (visitatore) { esciVisitatore(); window.location.assign(URL_HUB + "?visitatore"); return; }
    try { await salvaAttivo(); } catch {
      if (!window.confirm("Il progetto aperto non è stato salvato. Uscire lo stesso?")) return;
    }
    try { await qc.cancelQueries(); qc.clear(); impostaAttivo(null); } catch { /* niente */ }
    try { await supabase.auth.signOut(); } catch { /* niente */ }
    try { await supabase.auth.signOut({ scope: "local" }); } catch { /* esce comunque da questo dispositivo */ }
    window.location.assign(URL_HUB); // si torna alla pagina iniziale di OBO Hub
  }

  // menu laterale comune (MenuLaterale): gruppi di Progettazione LPS
  const gruppi: GruppoMenu[] = [
    {
      id: "progetto", titolo: "Il mio progetto", icona: FolderOpen,
      voci: visitatore
        ? [{ chiave: "assistente", etichetta: "Assistente di progetto", to: "/assistente", icona: Compass, badge: mancanti.length || undefined }]
        : user
        ? [
            { chiave: "progetti", etichetta: "I miei progetti", to: "/progetti", icona: FolderOpen },
            { chiave: "assistente", etichetta: "Assistente di progetto", to: "/assistente", icona: Compass, badge: mancanti.length || undefined, titolo: prossimo ? `Prossimo passo: ${prossimo.titolo}` : "Progetto completo" },
            { chiave: "sopralluogo", etichetta: "Sopralluogo (foto)", to: "/sopralluogo", icona: Camera },
            { chiave: "richieste", etichetta: "Richieste all'ufficio tecnico", to: "/richieste", icona: Inbox },
            { chiave: "profilo", etichetta: "Profilo", to: "/profilo", icona: User },
          ]
        : [
            { chiave: "accedi", etichetta: "Accedi", to: "/auth", icona: LogIn },
            { chiave: "richiesta", etichetta: "Richiedi l'accesso", to: "/richiesta-accesso", icona: UserPlus },
          ],
    },
    {
      id: "edificio", titolo: "Edificio", icona: Building2,
      voci: [
        { chiave: "dati", etichetta: "Dati edificio", to: "/dati-edificio", icona: Building2 },
        { chiave: "normativi", etichetta: "Dati normativi", to: "/dati-normativi", icona: SlidersHorizontal },
        { chiave: "rischio", etichetta: "Analisi del rischio", to: "/rischio", icona: ShieldAlert },
        { chiave: "3d", etichetta: "Edificio 3D", to: "/edificio-3d", icona: Box },
        { chiave: "calate", etichetta: "Calate e separazione", titolo: "Calate e distanza di separazione", to: "/calate", icona: ArrowDownToLine },
        { chiave: "spd", etichetta: "Scelta SPD", to: "/spd", icona: Cpu },
        { chiave: "terra", etichetta: "Resistenza di terra", to: "/resistenza-terra", icona: Gauge },
        { chiave: "vento", etichetta: "Vento e zavorre delle aste", to: "/vento", icona: Wind },
      ],
    },
    {
      id: "antenne", titolo: "Antenne e pali", icona: RadioTower,
      voci: [
        { chiave: "antenne", etichetta: "Antenne radiomobili (5G)", to: "/antenne", icona: RadioTower },
        { chiave: "palo", etichetta: "Impianti su palo (isCon)", to: "/palo", icona: RadioTower },
      ],
    },
    {
      id: "documenti", titolo: "Documenti e materiali", icona: ClipboardList,
      voci: [
        { chiave: "computo", etichetta: "Computo materiali", to: "/computo-materiali", icona: ClipboardList },
        { chiave: "particolari", etichetta: "Particolari costruttivi", to: "/particolari", icona: Ruler },
        { chiave: "verifiche", etichetta: "Verifiche e dossier", to: "/verifiche", icona: ClipboardCheck },
        { chiave: "download", etichetta: "Istruzioni e download", to: "/download-cad", icona: Download },
      ],
    },
    {
      id: "catalogo", titolo: "Catalogo e norma", icona: Library,
      voci: [
        { chiave: "prodotti", etichetta: "Prodotti OBO", to: "/prodotti", icona: Package },
        { chiave: "modelli", etichetta: "Modelli 3D prodotti", to: "/modelli-3d", icona: Boxes },
        { chiave: "norma", etichetta: "Norma 62305: calcoli e tabelle", to: "/norma", icona: BookOpen },
        { chiave: "strumenti", etichetta: "Panoramica strumenti", to: "/strumenti", icona: Wrench },
      ],
    },
    ...(admin ? [{ id: "admin", titolo: "Amministrazione", icona: ShieldCheck, voci: [
      { chiave: "admin", etichetta: "Amministrazione OBO Hub", to: "/admin", icona: ShieldCheck, badge: richiesteAttesa || undefined },
      { chiave: "cruscotto", etichetta: "Cruscotto di direzione", to: "/cruscotto", icona: BarChart3 },
    ] as VoceMenu[] }] : []),
    {
      id: "aiuto", titolo: "Aiuto", icona: Info,
      voci: [
        { chiave: "guida", etichetta: "Guida", to: "/guida", icona: Info },
        { chiave: "contatti", etichetta: "Contatti", to: "/contatti", icona: Mail },
        { chiave: "termini", etichetta: "Termini d'uso", to: "/termini", icona: FileText },
        { chiave: "privacy", etichetta: "Privacy", to: "/privacy", icona: Shield },
      ],
    },
  ];
  const gruppiVisibili = gruppi.map((g) => ({ ...g, voci: g.voci.filter((v) => !v.to || visibile(v.to)) }));
  const IT = iconaTema;
  const piedeComune: VoceMenu[] = [
    { chiave: "tema", etichetta: "Tema", dettaglio: NOMI_TEMA[tema], icona: IT, azione: cambiaTema, resta: true, titolo: "Aspetto: automatico, chiaro o scuro" },
    ...(abilitato ? [{ chiave: "esci", etichetta: visitatore ? "Esci (visitatore)" : "Esci", icona: LogOut, azione: () => void esci(), titolo: "Esci da tutte le app di OBO Hub" } as VoceMenu] : []),
  ];
  const piede: VoceMenu[] = [
    { chiave: "cerca", etichetta: "Cerca", icona: Search, azione: () => setRicerca(true) },
    { chiave: "lingua", etichetta: lingua === "en" ? "Italiano" : "English", icona: Languages, azione: () => impostaLingua(lingua === "en" ? "it" : "en"), resta: true, titolo: lingua === "en" ? "Passa all'italiano" : "Switch to English" },
    ...piedeComune,
  ];
  const rigaTesto = (
    <div className="ml-voce ml-riga" role="group" aria-label="Dimensione del testo">
      <ZoomIn aria-hidden strokeWidth={1.5} /><span className="ml-nome">Testo</span>
      <span className="ml-mini">
        <button type="button" aria-label="Testo più piccolo" disabled={zoom <= 0.85} onClick={() => cambiaZoom(-1)}><ZoomOut aria-hidden /></button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Testo più grande" disabled={zoom >= 1.45} onClick={() => cambiaZoom(1)}><ZoomIn aria-hidden /></button>
      </span>
    </div>
  );
  const chiudiMenu = () => setAperto(false);
  const emailUtente = accesso.email || accesso.profilo?.email || user?.email || "";
  const esciRif = useRef(esci); esciRif.current = esci;
  const esciSubito = useCallback(() => { void esciRif.current(); }, []);
  // senza i pannelli comuni (in sviluppo, fuori dal sito) le icone portano alle pagine dell'app
  const riserva: Record<TipoPannello, () => void> = { assistente: () => void navigate({ to: "/assistente" }), nuovo: () => void navigate({ to: "/progetti" }), notifiche: () => { window.location.href = `${URL_HUB}novita.html?app=lps`; },
    impostazioni: cambiaTema, aiuto: () => void navigate({ to: "/guida" }), account: () => void navigate({ to: "/profilo" }) };
  const nomeUtente = abilitato ? formattaNome(accesso.profilo?.nome && !/^amministratore$/i.test(accesso.profilo.nome) ? accesso.profilo.nome : "", accesso.email || accesso.profilo?.email || user?.email) || (visitatore ? accesso.profilo?.nome ?? "Visitatore" : "") || nomeSalvato() || "Utente" : "";

  // Amministrazione: è di tutto OBO Hub (accessi di tutte le app), quindi ha la sua barra senza le voci di Progettazione LPS
  if (/\/admin(\/|$)/.test(percorso)) {
    const scheda = ancora || "";
    const sv = (chiave: string, etichetta: string, icona: VoceMenu["icona"], extra: Partial<VoceMenu> = {}): VoceMenu => ({ chiave, etichetta, icona, href: `#${chiave}`, attiva: scheda === chiave || (!scheda && chiave === (richiesteAttesa ? "richieste" : "utenti")), ...extra });
    const gruppiAdmin: GruppoMenu[] = [
      { id: "persone", titolo: "Persone e accessi", icona: Users, voci: [
        sv("richieste", "Richieste", Inbox, { badge: richiesteAttesa || undefined }), sv("utenti", "Utenti", Users), sv("invita", "Invita", Busta) ] },
      { id: "registri", titolo: "Progetti e registri", icona: History, voci: [
        sv("progetti", "Progetti salvati", FolderOpen), sv("registro", "Registro accessi", History), sv("uso", "Uso delle app", Activity), sv("errori", "Errori", AlertTriangle) ] },
      { id: "impostazioni", titolo: "Dati e impostazioni", icona: Settings, voci: [
        sv("listino", "Listino prezzi", Euro), sv("copia", "Copia di sicurezza", DatabaseBackup), sv("impostazioni", "Impostazioni", Settings), sv("mappa", "Mappa carichi", CalendarRange) ] },
      { id: "altro", titolo: "Altre pagine", icona: Briefcase, voci: [
        { chiave: "cruscotto", etichetta: "Cruscotto di direzione", to: "/cruscotto", icona: BarChart3 },
        { chiave: "lps", etichetta: "Progettazione LPS", to: "/", icona: Compass, attiva: false } ] },
    ];
    return (
      <>
      <header className="sticky top-0 z-40 bg-card shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="crm-barra flex h-12 items-center gap-3 px-3 sm:px-4">
          <Griglia />
          <a href={URL_HUB} title="OBO Hub: tutte le app" className="hidden shrink-0 whitespace-nowrap pr-3 text-base font-semibold text-white sm:block">OBO Hub</a>
          <span className="min-w-0 truncate whitespace-nowrap text-[15px] font-semibold text-white sm:border-l sm:border-white/55 sm:pl-3 sm:text-sm sm:font-normal">Amministrazione</span>
          <nav aria-label="Accessi rapidi" className="ml-auto flex items-center">
            {abilitato && nomeUtente ? <SeiIcone nome={nomeUtente} email={emailUtente} esci={esciSubito} riserva={riserva} /> : <IconaBarra etichetta="Tema" icona={IT} onClick={cambiaTema} titolo={`Aspetto: ${NOMI_TEMA[tema]}`} />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
      </header>
      <MenuLaterale app="admin" etichetta="Sezioni di Amministrazione" gruppi={gruppiAdmin} piede={abilitato ? [] : piedeComune} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} tuttiAperti />
      </>
    );
  }

  // Antincendio: app a sé di OBO Hub (Marco 14/12/2026) che vive in questo sito: barra e menu suoi, senza le voci di Progettazione LPS
  if (/\/antincendio(\/|$)/.test(percorso)) {
    const gruppiAI: GruppoMenu[] = [
      { id: "antincendio", titolo: "Antincendio", icona: Camera, voci: [
        { chiave: "ai-sopralluogo", etichetta: "Sopralluogo (foto)", to: "/antincendio", icona: Camera } ] },
      { id: "altro", titolo: "Altre pagine", icona: Briefcase, voci: [
        { chiave: "ai-progetti", etichetta: "Progetti di tutte le app", href: `${URL_HUB}progetti.html`, icona: FolderOpen, attiva: false },
        ...(abilitato && visibile("/progetti") ? [{ chiave: "lps", etichetta: "Progettazione LPS", to: "/", icona: Compass, attiva: false } as VoceMenu] : []) ] },
    ];
    return (
      <>
      <header className="sticky top-0 z-40 bg-card shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="crm-barra flex h-12 items-center gap-3 px-3 sm:px-4">
          <Griglia />
          <a href={URL_HUB} title="OBO Hub: tutte le app" className="hidden shrink-0 whitespace-nowrap pr-3 text-base font-semibold text-white sm:block">OBO Hub</a>
          <Link to="/antincendio" className="min-w-0 truncate whitespace-nowrap text-[15px] font-semibold text-white sm:border-l sm:border-white/55 sm:pl-3 sm:text-sm sm:font-normal">Antincendio</Link>
          <nav aria-label="Accessi rapidi" className="ml-auto flex items-center">
            {abilitato && nomeUtente ? <SeiIcone nome={nomeUtente} email={emailUtente} esci={esciSubito} riserva={riserva} /> : <IconaBarra etichetta="Tema" icona={IT} onClick={cambiaTema} titolo={`Aspetto: ${NOMI_TEMA[tema]}`} />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
      </header>
      <MenuLaterale app="antincendio" etichetta="Sezioni di Antincendio" gruppi={gruppiAI} piede={abilitato ? [] : piedeComune} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} tuttiAperti />
      </>
    );
  }

  // Antisismico: app a sé di OBO Hub (Marco 21/12/2026) che vive in questo sito: barra e menu suoi, senza le voci di Progettazione LPS
  if (/\/(antisismico|ancoraggio)(\/|$)/.test(percorso)) {
    const gruppiAS: GruppoMenu[] = [
      { id: "antisismico", titolo: "Antisismico", icona: Activity, voci: [
        { chiave: "as-calcolo", etichetta: "Calcolo dei controventi", to: "/antisismico", icona: Activity },
        { chiave: "as-ancoraggio", etichetta: "Ancoraggio con piastra", to: "/ancoraggio", icona: Boxes } ] },
      { id: "altro", titolo: "Altre pagine", icona: Briefcase, voci: [
        { chiave: "as-progetti", etichetta: "Progetti di tutte le app", href: `${URL_HUB}progetti.html`, icona: FolderOpen, attiva: false },
        ...(abilitato && visibile("/progetti") ? [{ chiave: "lps", etichetta: "Progettazione LPS", to: "/", icona: Compass, attiva: false } as VoceMenu] : []) ] },
    ];
    return (
      <>
      <header className="sticky top-0 z-40 bg-card shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="crm-barra flex h-12 items-center gap-3 px-3 sm:px-4">
          <Griglia />
          <a href={URL_HUB} title="OBO Hub: tutte le app" className="hidden shrink-0 whitespace-nowrap pr-3 text-base font-semibold text-white sm:block">OBO Hub</a>
          <Link to="/antisismico" className="min-w-0 truncate whitespace-nowrap text-[15px] font-semibold text-white sm:border-l sm:border-white/55 sm:pl-3 sm:text-sm sm:font-normal">Antisismico</Link>
          <nav aria-label="Accessi rapidi" className="ml-auto flex items-center">
            {abilitato && nomeUtente ? <SeiIcone nome={nomeUtente} email={emailUtente} esci={esciSubito} riserva={riserva} /> : <IconaBarra etichetta="Tema" icona={IT} onClick={cambiaTema} titolo={`Aspetto: ${NOMI_TEMA[tema]}`} />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
      </header>
      <MenuLaterale app="antisismico" etichetta="Sezioni di Antisismico" gruppi={gruppiAS} piede={abilitato ? [] : piedeComune} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} tuttiAperti />
      </>
    );
  }

  // Staffaggi OBO: app a sé di OBO Hub (ripristinata il 22/12/2026) che vive in questo sito: barra e menu suoi, senza le voci di Progettazione LPS
  if (/\/staffaggi(\/|$)/.test(percorso)) {
    const gruppiST: GruppoMenu[] = [
      { id: "staffaggi", titolo: "Staffaggi OBO", icona: Columns3, voci: [
        { chiave: "st-calcolo", etichetta: "Configuratore staffaggi", to: "/staffaggi", icona: Columns3 },
        ...(visibile("/ancoraggio") ? [{ chiave: "st-ancoraggio", etichetta: "Ancoraggio con piastra", to: "/ancoraggio", icona: Boxes, attiva: false } as VoceMenu] : []) ] },
      { id: "altro", titolo: "Altre pagine", icona: Briefcase, voci: [
        { chiave: "st-progetti", etichetta: "Progetti di tutte le app", href: `${URL_HUB}progetti.html`, icona: FolderOpen, attiva: false },
        ...(abilitato && visibile("/progetti") ? [{ chiave: "lps", etichetta: "Progettazione LPS", to: "/", icona: Compass, attiva: false } as VoceMenu] : []) ] },
    ];
    return (
      <>
      <header className="sticky top-0 z-40 bg-card shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="crm-barra flex h-12 items-center gap-3 px-3 sm:px-4">
          <Griglia />
          <a href={URL_HUB} title="OBO Hub: tutte le app" className="hidden shrink-0 whitespace-nowrap pr-3 text-base font-semibold text-white sm:block">OBO Hub</a>
          <Link to="/staffaggi" className="min-w-0 truncate whitespace-nowrap text-[15px] font-semibold text-white sm:border-l sm:border-white/55 sm:pl-3 sm:text-sm sm:font-normal">Staffaggi OBO</Link>
          <nav aria-label="Accessi rapidi" className="ml-auto flex items-center">
            {abilitato && nomeUtente ? <SeiIcone nome={nomeUtente} email={emailUtente} esci={esciSubito} riserva={riserva} /> : <IconaBarra etichetta="Tema" icona={IT} onClick={cambiaTema} titolo={`Aspetto: ${NOMI_TEMA[tema]}`} />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
      </header>
      <MenuLaterale app="staffaggi" etichetta="Sezioni di Staffaggi OBO" gruppi={gruppiST} piede={abilitato ? [] : piedeComune} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} tuttiAperti />
      </>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-card shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="crm-barra flex h-12 items-center gap-1 px-3 sm:gap-2 sm:px-4">
          <Griglia />
          <a href={URL_HUB} title="OBO Hub: tutte le app" className="hidden shrink-0 whitespace-nowrap pr-3 text-base font-semibold text-white sm:block">OBO Hub</a>
          <Link to="/" aria-label="Progettazione LPS – home" className="shrink-0 whitespace-nowrap text-[15px] font-semibold text-white sm:border-l sm:border-white/55 sm:pl-3 sm:text-sm sm:font-normal"><span className="hidden sm:inline">Progettazione </span>LPS</Link>
          <span className="crm-cerca-gruppo">
            <button type="button" onClick={() => { setRicercaVoce(false); setRicerca(true); }} title="Cerca nell'app (pagine, strumenti, prodotti)" className="crm-cerca-barra">
              <Search className="size-4 shrink-0" strokeWidth={2} /><span>Cerca</span>
            </button>
            {voceDisponibile && <button type="button" onClick={() => { setRicercaVoce(true); setRicerca(true); }} title="Cerca a voce" aria-label="Cerca a voce" className="crm-voce-barra"><Mic className="size-4" strokeWidth={2} /></button>}
          </span>
          <nav aria-label="Accessi rapidi" className="flex shrink-0 items-center">
            {abilitato ? <>
              {nomeUtente ? <SeiIcone nome={nomeUtente} email={emailUtente} esci={esciSubito} riserva={riserva} /> : <IconaBarra etichetta="Tema" icona={IT} onClick={cambiaTema} titolo={`Aspetto: ${NOMI_TEMA[tema]}`} />}
            </> : accesso.stato === "anonimo" && <IconaBarra to="/auth" etichetta="Accedi" icona={LogIn} />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
        <FasciaProgetto />
        {abilitato && <div className="h-[3px] w-full bg-muted" role="progressbar" aria-label="Avanzamento del progetto" aria-valuemin={0} aria-valuemax={100} aria-valuenow={comp.percento} title={`Progetto al ${comp.percento}%`}>
          <div className="h-full bg-primary transition-all" style={{ width: `${comp.percento}%` }} />
        </div>}
      </header>
      <FasiProgetto visibile={visibile} />
      <RicercaGlobale aperta={ricerca} voceSubito={ricercaVoce} onChiudi={() => { setRicerca(false); setRicercaVoce(false); }} />
      <MenuLaterale app="lps" etichetta="Sezioni di Progettazione LPS" gruppi={gruppiVisibili} piede={abilitato ? [] : piede} piedeExtra={abilitato ? undefined : rigaTesto} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} />
    </>
  );
}
