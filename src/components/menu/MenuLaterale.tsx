import { useEffect, useRef, useState, type ComponentType, type MouseEvent as EventoMouse, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Clock, LayoutGrid, Menu, Pin, X } from "lucide-react";
import "./menu-laterale.css";

/**
 * Menu laterale comune di OBO Hub (29/11/2026): stesso aspetto e comportamento di comune/menu-laterale.js
 * (Mappa carichi) e stesso stile (menu-laterale.css, file identico nei due repository).
 * Da computer (da 1024 px) colonna sotto la barra in alto, aperta con i nomi o chiusa con le sole icone: come nel CRM si apre e si chiude
 * solo con le tre righette in cima (
 * localStorage obo-menu-fisso, uguale per tutte le app); da telefono e tablet entra da sinistra sopra la pagina
 * (aperto/onChiudi, il pulsante «Menu» sta nella barra in alto). Gruppi che si aprono sul posto, ricordati per app.
 */
export type IconaMenu = ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
export interface VoceMenu {
  chiave: string;
  etichetta: string;
  icona: IconaMenu;
  /** pagina dell'app (TanStack Router) */
  to?: string | undefined;
  /** indirizzo esterno o ancora (#scheda) */
  href?: string | undefined;
  azione?: (() => void) | undefined;
  titolo?: string | undefined;
  badge?: number | string | undefined;
  dettaglio?: string | undefined;
  /** voce attiva decisa dall'app (altrimenti: pagina uguale a «to») */
  attiva?: boolean | undefined;
  disabilitata?: boolean | undefined;
  /** non chiudere il menu da telefono dopo il clic (es. Tema, Testo) */
  resta?: boolean | undefined;
}
export interface GruppoMenu { id: string; titolo: string; icona: IconaMenu; voci: VoceMenu[] }

import { risorsa } from "@/lib/base";

const MQ_LARGO = "(min-width: 1024px)";
interface Rapida { e: string; h: string; a?: string | undefined; i?: string | undefined }
function leggiRapide(k: string): Rapida[] {
  try { const l = JSON.parse(localStorage.getItem(k) ?? "[]") as unknown; return Array.isArray(l) ? (l as Rapida[]).filter((x) => x && typeof x.e === "string" && typeof x.h === "string") : []; } catch { return []; }
}
function leggi(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function scrivi(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* niente */ } }
function useMedia(q: string): boolean {
  const [si, setSi] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q); if (!m) return;
    const f = () => setSi(m.matches); f();
    m.addEventListener?.("change", f);
    return () => m.removeEventListener?.("change", f);
  }, [q]);
  return si;
}

export function MenuLaterale({ app, gruppi, piede = [], piedeExtra, percorso, aperto, onChiudi, hub, etichetta = "Menu delle sezioni", tuttiAperti = false }: {
  app: string; gruppi: GruppoMenu[]; piede?: VoceMenu[]; piedeExtra?: ReactNode; percorso: string; aperto: boolean; onChiudi: () => void;
  hub?: { href: string; etichetta?: string } | null; etichetta?: string; tuttiAperti?: boolean;
}) {
  const computer = useMedia(MQ_LARGO);
  const [fisso, setFisso] = useState(() => leggi("obo-menu-fisso") !== "0");
  const chiaveGruppi = `obo-menu-${app}`;
  const [statoGruppi, setStatoGruppi] = useState<Record<string, boolean>>(() => { try { return JSON.parse(leggi(chiaveGruppi) ?? "{}") ?? {}; } catch { return {}; } });
  const barra = useRef<HTMLElement>(null);

  const visibili = gruppi.filter((g) => g.voci.length);
  const eAttiva = (v: VoceMenu) => v.attiva ?? (!!v.to && percorso.replace(/\/+$/, "") === v.to.replace(/\/+$/, ""));
  const gruppoAttivo = visibili.find((g) => g.voci.some(eAttiva))?.id;
  const eAperto = (g: GruppoMenu, i: number) => statoGruppi[g.id] ?? (g.id === gruppoAttivo || tuttiAperti || i === 0);
  const largo = fisso && computer || aperto && !computer;

  // spazio per la colonna (classi su <html>, lette da menu-laterale.css)
  useEffect(() => {
    const r = document.documentElement;
    r.classList.add("ml-attivo");
    return () => { r.classList.remove("ml-attivo", "ml-fissato"); };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("ml-fissato", fisso); }, [fisso]);
  // il gruppo della pagina aperta si apre da solo (senza cambiare quello che si ricorda)
  useEffect(() => { if (gruppoAttivo && statoGruppi[gruppoAttivo] === false) setStatoGruppi((s) => ({ ...s, [gruppoAttivo]: true })); }, [gruppoAttivo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!aperto || computer) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    const t = window.setTimeout(() => barra.current?.focus({ preventScroll: true }), 60);
    return () => { window.removeEventListener("keydown", esc); window.clearTimeout(t); };
  }, [aperto, computer, onChiudi]);

  function cambiaGruppo(id: string, si: boolean) {
    setStatoGruppi((s) => { const n = { ...s, [id]: si }; scrivi(chiaveGruppi, JSON.stringify(n)); return n; });
  }
  const nomeApp = app === "admin" ? "Amministrazione" : "Progettazione LPS";
  // Recenti e Fissati, come nel CRM: stessi elenchi di tutte le app di OBO Hub (localStorage obo-menu-recenti / obo-menu-fissati)
  const [rapide, setRapide] = useState<{ recenti: Rapida[]; fissati: Rapida[] }>(() => ({ recenti: leggiRapide("obo-menu-recenti"), fissati: leggiRapide("obo-menu-fissati") }));
  useEffect(() => {
    const s = (e: StorageEvent) => { if (e.key === "obo-menu-recenti" || e.key === "obo-menu-fissati") setRapide({ recenti: leggiRapide("obo-menu-recenti"), fissati: leggiRapide("obo-menu-fissati") }); };
    window.addEventListener("storage", s); return () => window.removeEventListener("storage", s);
  }, []);
  const indirizzo = (v: VoceMenu): string => { try { return v.to ? new URL(risorsa(v.to.replace(/^\//, "")), location.href).href : v.href && !v.href.startsWith("#") ? new URL(v.href, location.href).href : ""; } catch { return ""; } };
  const eFissata = (h: string) => rapide.fissati.some((x) => x.h === h);
  function ricorda(v: VoceMenu) {
    const h = indirizzo(v); if (!h || /privacy|termini/.test(h)) return;
    setRapide((r) => { const recenti = [{ e: v.etichetta, h, a: nomeApp }, ...r.recenti.filter((x) => x.h !== h)].slice(0, 8); scrivi("obo-menu-recenti", JSON.stringify(recenti)); return { ...r, recenti }; });
  }
  function fissa(x: Rapida) {
    setRapide((r) => { const senza = r.fissati.filter((y) => y.h !== x.h), fissati = (senza.length === r.fissati.length ? [...senza, x] : senza).slice(0, 20); scrivi("obo-menu-fissati", JSON.stringify(fissati)); return { ...r, fissati }; });
  }
  const puntina = (x: Rapida) => <span className={`ml-pin${eFissata(x.h) ? " ml-pin-si" : ""}`} role="button" tabIndex={-1} title={eFissata(x.h) ? "Togli dai fissati" : "Fissa nel menu"} aria-label={`${eFissata(x.h) ? "Togli dai fissati" : "Fissa nel menu"}: ${x.e}`}
    onClick={(e) => { e.preventDefault(); e.stopPropagation(); fissa(x); }}><Pin aria-hidden /></span>;
  function cambiaFisso() { setFisso((f) => { scrivi("obo-menu-fisso", f ? "0" : "1"); return !f; }); }
  function clicVoce(v: VoceMenu, e: EventoMouse) {
    if (v.disabilitata) { e.preventDefault(); return; }
    v.azione?.();
    ricorda(v);
    if (!v.resta) onChiudi();
  }

  const corpoVoce = (v: VoceMenu) => <>
    <v.icona aria-hidden strokeWidth={1.5} />
    <span className="ml-nome">{v.etichetta}</span>
    {v.dettaglio ? <span className="ml-dett">{v.dettaglio}</span> : null}
    {v.badge ? <span className="ml-bdg">{v.badge}</span> : null}
    {indirizzo(v) ? puntina({ e: v.etichetta, h: indirizzo(v), a: nomeApp }) : null}
  </>;
  const gruppoRapido = (id: "recenti" | "fissati", titolo: string, Icona: IconaMenu, vuoto: string) => {
    const ap = statoGruppi[id] ?? false, l = rapide[id];
    return <div className={`ml-gruppo ml-speciale${ap ? " aperto" : ""}`} data-gruppo={id}>
      <button type="button" className="ml-titolo" aria-expanded={ap} title={titolo} onClick={() => cambiaGruppo(id, !ap)}><Icona aria-hidden strokeWidth={1.5} /><span className="ml-nome">{titolo}</span><ChevronRight className="ml-freccia" aria-hidden /></button>
      <div className="ml-voci" inert={!ap}><ul className="ml-dentro">
        {l.length ? l.map((x) => <li key={x.h} className="ml-li"><a className="ml-voce ml-rapida" href={x.h} title={`${x.e}${x.a ? ` · ${x.a}` : ""}`} onClick={onChiudi}><Icona aria-hidden strokeWidth={1.5} /><span className="ml-nome">{x.e}</span>{puntina(x)}</a></li>)
          : <li className="ml-li ml-vuoto">{vuoto}</li>}
      </ul></div>
    </div>;
  };
  const voce = (v: VoceMenu) => {
    const att = eAttiva(v);
    const comune = { className: "ml-voce", title: v.titolo ?? v.etichetta, "aria-current": att ? ("page" as const) : undefined, onClick: (e: EventoMouse) => clicVoce(v, e) };
    if (v.to) return <Link key={v.chiave} to={v.to as "/"} {...comune} activeOptions={{ exact: true }} activeProps={{}}>{corpoVoce(v)}</Link>;
    if (v.href) return <a key={v.chiave} href={v.href} {...comune}>{corpoVoce(v)}</a>;
    return <button key={v.chiave} type="button" disabled={v.disabilitata} {...comune}>{corpoVoce(v)}</button>;
  };

  const chiuso = !computer && !aperto;
  return (
    <div className={`ml ml-classe${largo ? " ml-largo" : ""}${fisso ? " ml-fisso" : ""}${aperto && !computer ? " ml-aperto" : ""}`}>
      <div className="ml-velo" aria-hidden="true" onClick={onChiudi} />
      <nav ref={barra} tabIndex={-1} className="ml-barra" aria-label={etichetta} aria-hidden={chiuso} inert={chiuso}>
        <div className="ml-testa">
          {hub ? <a className="ml-voce ml-hub" href={hub.href} title="Torna a OBO Hub (tutte le app)"><LayoutGrid aria-hidden strokeWidth={2} /><span className="ml-nome">{hub.etichetta ?? "OBO Hub"}</span></a> : <span className="ml-voce" aria-hidden="true" />}
          <button type="button" className="ml-tasto ml-fissa" aria-pressed={fisso} title={fisso ? "Chiudi il menu (restano le icone)" : "Apri il menu"} onClick={cambiaFisso}><Menu aria-hidden /></button>
          <button type="button" className="ml-tasto ml-chiudi" aria-label="Chiudi il menu" onClick={onChiudi}><X aria-hidden /></button>
        </div>
        <div className="ml-corpo">
          {gruppoRapido("recenti", "Recenti", Clock, "Le pagine aperte dal menu compaiono qui.")}
          {gruppoRapido("fissati", "Fissati", Pin, "Passa su una voce e tocca la puntina per fissarla qui.")}
          {visibili.map((g, i) => {
            const ap = eAperto(g, i);
            return (
              <div key={g.id} className={`ml-gruppo${ap ? " aperto" : ""}`} data-gruppo={g.id}>
                <button type="button" className={`ml-titolo${g.id === gruppoAttivo ? " ml-con-attiva" : ""}`} aria-expanded={ap} title={g.titolo} onClick={() => cambiaGruppo(g.id, !ap)}>
                  <g.icona aria-hidden strokeWidth={1.5} /><span className="ml-nome">{g.titolo}</span><ChevronRight className="ml-freccia" aria-hidden />
                </button>
                <div className="ml-voci" inert={!ap}><ul className="ml-dentro">{g.voci.map((v) => <li key={v.chiave} className="ml-li">{voce(v)}</li>)}</ul></div>
              </div>
            );
          })}
        </div>
        {piede.length || piedeExtra ? <div className="ml-piede">{piedeExtra}{piede.map(voce)}</div> : null}
      </nav>
    </div>
  );
}
