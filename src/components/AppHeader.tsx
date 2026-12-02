import { useEffect, useState, type ComponentType } from "react";
import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine, ShieldCheck, Box, Boxes, Cpu, ShieldAlert, Building2, Package, ClipboardCheck, Compass, Gauge, ChevronLeft, ClipboardList, Download, FileText, FolderOpen, Info, LogIn, LogOut,
  Languages, LayoutGrid, Sparkles, ZoomIn, ZoomOut, Mail, Moon, Sun, SunMoon, Menu, Ruler, Search, Shield, SlidersHorizontal, User, UserPlus, Wrench, X,
  BookOpen, Inbox, BarChart3, Camera, Wind, RadioTower, Users, Mail as Busta, History, Activity, AlertTriangle, Euro, DatabaseBackup, Settings, Library, Briefcase, CalendarRange } from "lucide-react";
import { MenuLaterale, type GruppoMenu, type VoceMenu } from "@/components/menu/MenuLaterale";
import { useRichiesteInAttesa } from "@/lib/contatoriAdmin";
import { useAuth } from "@/lib/auth";
import { NOMI_TEMA, cambiaZoom, impostaTema, useTema, useZoom, type Tema } from "@/lib/tema";
import { impostaLingua, useLingua } from "@/lib/lingua";
import { supabase } from "@/integrations/supabase/client";
import { salvaAttivo, useStatoSalvataggio } from "@/components/ProjectSync";
import { SaettaFigura } from "@/components/Saetta";
import { RicercaGlobale } from "@/components/RicercaGlobale";
import { useAvanzamentoProgetto } from "@/lib/avanzamentoProgetto";
import { SEZIONE_PAGINA, URL_HUB, esciVisitatore, puoVedere, useAccesso } from "@/lib/accesso";
import { impostaAttivo, useAttivo } from "@/lib/statoProgetto";

type Icona = ComponentType<{ className?: string; strokeWidth?: number }>;

/** Icona con etichetta della barra in alto (come sul sito OBO). */
function IconaBarra({ etichetta, icona: I, to, onClick, badge, titolo, nascondiMobile, espanso }: { etichetta: string; icona: Icona; to?: string; onClick?: () => void; badge?: number | undefined; titolo?: string; nascondiMobile?: boolean; espanso?: boolean }) {
  const cls = `relative flex min-w-[46px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold text-foreground hover:text-primary sm:min-w-[60px] sm:px-1.5 sm:text-xs ${nascondiMobile ? "hidden md:flex" : "flex"}`;
  const corpo = <>
    <span className="relative"><I className="size-5 sm:size-[22px]" strokeWidth={1.5} />{badge ? <span className="absolute -right-2 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-white">{badge}</span> : null}</span>
    <span>{etichetta}</span>
  </>;
  if (to) return <Link to={to as "/"} title={titolo ?? etichetta} className={cls} activeProps={{ className: "text-primary" }}>{corpo}</Link>;
  return <button type="button" title={titolo ?? etichetta} aria-expanded={espanso} aria-controls={espanso !== undefined ? "menu-principale" : undefined} onClick={onClick} className={cls}>{corpo}</button>;
}

/** Barra superiore bianca (Saetta, nome, stato del progetto · icone con etichetta) con filo di avanzamento e menu laterale a sezioni. */
export function AppHeader() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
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
        { chiave: "novita", etichetta: "Novità delle app", href: `${URL_HUB}novita.html?app=lps`, icona: Sparkles },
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
  const home = percorso.replace(/\/+$/, "").endsWith("/Lighting") || percorso === "/" || percorso === "";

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
      <header className="sticky top-0 z-40 bg-background shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="mx-auto flex h-[52px] max-w-6xl items-center gap-3 px-3 sm:h-14 sm:px-6">
          <a href={URL_HUB} aria-label="OBO Hub – pagina iniziale" className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white sm:size-9"><LayoutGrid className="size-5" strokeWidth={1.8} /></span>
            <span className="min-w-0">
              <span className="block whitespace-nowrap text-base font-bold leading-tight sm:text-lg">Amministrazione<span className="hidden text-primary sm:inline"> OBO Hub</span></span>
              <span className="block truncate text-[11px] text-muted-foreground sm:text-xs">Accessi, utenti e impostazioni di tutte le app</span>
            </span>
          </a>
          <nav aria-label="Accessi rapidi" className="ml-auto flex items-stretch">
            <a href={URL_HUB} title="Torna a OBO Hub (tutte le app)" className="flex min-w-[46px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-bold text-primary hover:text-[#d98a00] sm:min-w-[60px] sm:text-xs"><LayoutGrid className="size-5 sm:size-[22px]" strokeWidth={2} /><span>OBO Hub</span></a>
            <IconaBarra etichetta="Tema" icona={IT} onClick={cambiaTema} titolo={`Aspetto: ${NOMI_TEMA[tema]}`} />
            {abilitato && <IconaBarra etichetta="Esci" icona={LogOut} onClick={() => void esci()} titolo="Esci da tutte le app di OBO Hub" />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
      </header>
      <MenuLaterale app="admin" etichetta="Sezioni di Amministrazione" gruppi={gruppiAdmin} piede={piedeComune} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} tuttiAperti />
      </>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-background shadow-[0_2px_14px_rgba(0,0,0,0.07)]">
        <div className="mx-auto flex h-[52px] max-w-6xl items-center gap-2 px-3 sm:h-14 sm:gap-3 sm:px-6">
          {!home && <button type="button" aria-label="Indietro" onClick={() => router.history.back()} className="-ml-1 flex size-9 shrink-0 items-center justify-center text-foreground hover:text-primary sm:hidden">
            <ChevronLeft className="size-7" strokeWidth={1.5} />
          </button>}
          <Link to="/" aria-label="Progettazione LPS – home" className="flex min-w-0 items-center gap-2">
            <SaettaFigura className="h-8 w-7 shrink-0 sm:h-9 sm:w-8" />
            <span className="hidden min-w-0 sm:block">
              <span className="block whitespace-nowrap text-base font-bold leading-tight sm:text-lg">Progettazione <span className="text-primary">LPS</span></span>
              <span className="block max-w-[46vw] truncate text-[11px] text-muted-foreground sm:max-w-[320px] sm:text-xs">{!abilitato ? "CEI EN IEC 62305:2026-10 · smart planning" : visitatore ? `Visitatore · ${accesso.profilo?.nome ?? ""} · niente salvataggi nel cloud` : attivo ? `${attivo.codice ? attivo.codice + " · " : ""}${attivo.nome} · ${statoSalvataggio || "salvato"}` : "Lavoro locale · nessun progetto aperto"}</span>
            </span>
          </Link>
          <nav aria-label="Accessi rapidi" className="ml-auto flex items-stretch">
            <a href={URL_HUB} title="Torna a OBO Hub (tutte le app)" aria-label="Torna alla pagina iniziale di OBO Hub" className="mr-1 flex min-w-[46px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-bold text-primary hover:text-[#d98a00] sm:min-w-[60px] sm:px-1.5 sm:text-xs"><LayoutGrid className="size-5 sm:size-[22px]" strokeWidth={2.2} /><span>OBO Hub</span></a>
            {abilitato ? <>
              {visibile("/assistente") && <IconaBarra to="/assistente" etichetta="Assistente" icona={Compass} badge={mancanti.length || undefined} titolo={prossimo ? `Prossimo passo: ${prossimo.titolo}` : "Progetto completo"} nascondiMobile />}
              {visibile("/progetti") && !visitatore && <IconaBarra to="/progetti" etichetta="Progetti" icona={ClipboardList} />}
              {!visitatore && <IconaBarra to="/sopralluogo" etichetta="Sopralluogo" icona={Camera} titolo="Sopralluogo: foto di particolari e impianti esistenti" />}
            </> : accesso.stato === "anonimo" && <IconaBarra to="/auth" etichetta="Accedi" icona={LogIn} />}
            <span className="flex lg:hidden"><IconaBarra etichetta={aperto ? "Chiudi" : "Menu"} icona={aperto ? X : Menu} onClick={() => setAperto((v) => !v)} espanso={aperto} /></span>
          </nav>
        </div>
        {abilitato && <div className="h-[3px] w-full bg-muted" role="progressbar" aria-label="Avanzamento del progetto" aria-valuemin={0} aria-valuemax={100} aria-valuenow={comp.percento} title={`Progetto al ${comp.percento}%`}>
          <div className="h-full bg-primary transition-all" style={{ width: `${comp.percento}%` }} />
        </div>}
      </header>
      <RicercaGlobale aperta={ricerca} onChiudi={() => setRicerca(false)} />
      <MenuLaterale app="lps" etichetta="Sezioni di Progettazione LPS" gruppi={gruppiVisibili} piede={piede} piedeExtra={rigaTesto} percorso={percorso} aperto={aperto} onChiudi={chiudiMenu} hub={{ href: URL_HUB }} />
    </>
  );
}
