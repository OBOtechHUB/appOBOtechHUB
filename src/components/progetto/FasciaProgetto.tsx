/**
 * Fascia del progetto, come l'intestazione di una scheda del CRM: in ogni pagina dice in quale progetto si sta
 * lavorando (numero CRM, nome), i suoi dati principali e lo stato del salvataggio; sotto, le fasi del progetto.
 * Senza progetto aperto la fascia lo dice chiaramente (lavoro locale, uno solo per dispositivo).
 */
import { useEffect, useRef } from "react";
import { mostraGuida, prenotaGuida, guidaPrenotata } from "@/lib/guidaClic";
import { Link, useRouterState } from "@tanstack/react-router";
import { Check, FolderOpen, Lock, TriangleAlert } from "lucide-react";
import { formattaNome } from "@/lib/nomi";
import { useAuth } from "@/lib/auth";
import { useAccesso } from "@/lib/accesso";
import { useAttivo, useEsteso } from "@/lib/statoProgetto";
import { useDatiEdificio } from "@/lib/progettoStore";
import { useApertura, useStatoSalvataggio } from "@/components/ProjectSync";
import { useAvanzamentoProgetto } from "@/lib/avanzamentoProgetto";
import type { Passo } from "@/calcoli/assistente/passi";

/** colore del riquadro con le iniziali: sempre lo stesso per lo stesso progetto, così due progetti si distinguono a colpo d'occhio */
const TINTE = ["#41525d", "#7694a4", "#c77700", "#282a31", "#4f7f6a", "#8a5a6e", "#5a6aa0", "#7a6a3a"];
export function tintaProgetto(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TINTE[h % TINTE.length]!;
}
export function inizialiProgetto(nome: string): string {
  const p = nome.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "P";
  return (p.length === 1 ? p[0]!.slice(0, 2) : p[0]![0]! + p[1]![0]!).toUpperCase();
}

type Tono = "ok" | "attesa" | "avviso" | "errore";
const PALLINO: Record<Tono, string> = { ok: "bg-protected", attesa: "bg-primary animate-pulse", avviso: "bg-primary", errore: "bg-destructive" };

/** dato dell'intestazione: valore sopra, nome sotto (come nel CRM) */
function Dato({ etichetta, valore }: { etichetta: string; valore: string }) {
  return <div className="crm-dato"><b title={valore}>{valore}</b><span>{etichetta}</span></div>;
}

/** Pagine del progetto: sotto l'intestazione compaiono le fasi e le linguette. */
const PAGINE_PROGETTO = ["/dati-edificio", "/dati-normativi", "/rischio", "/edificio-3d", "/calate", "/spd", "/resistenza-terra", "/vento", "/particolari", "/computo-materiali", "/verifiche", "/download-cad", "/assistente", "/sopralluogo", "/antenne", "/palo"];
const paginaProgetto = (percorso: string) => { const p = percorso.replace(/\/+$/, "") || "/"; return PAGINE_PROGETTO.find((x) => p.endsWith(x)); };

/** Intestazione della scheda: sta nella barra fissa in alto, quindi si vede in ogni pagina. */
export function FasciaProgetto() {
  const { user } = useAuth();
  const accesso = useAccesso();
  const attivo = useAttivo(), d = useDatiEdificio(), s = useEsteso();
  const stato = useStatoSalvataggio(), apertura = useApertura();
  const { comp } = useAvanzamentoProgetto();
  const abilitato = accesso.stato === "abilitato", visitatore = abilitato && !!accesso.profilo?.visitatore;
  const nome = (attivo ? d.nomeProgetto || attivo.nome : d.nomeProgetto) || "Senza nome";
  const baseRif = useRef(""), scrittoRif = useRef("");
  const titolo = attivo ? `${attivo.codice ? `${attivo.codice} · ` : ""}${nome}` : "";

  // come la finestra del CRM, il titolo dice dove sei: «Progettazione LPS: Dati edificio: P-2026-0142 · Arese - OBO Hub»
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const applica = () => {
      if (document.title !== scrittoRif.current) baseRif.current = document.title;
      const pagina = baseRif.current.replace(/\s*–\s*Progettazione LPS.*$/, "").replace(/^Progettazione LPS.*$/, "").trim();
      const vuole = `${["Progettazione LPS", pagina, titolo].filter(Boolean).join(": ")} - OBO Hub`;
      scrittoRif.current = vuole;
      if (document.title !== vuole) document.title = vuole;
    };
    applica();
    const o = new MutationObserver(applica);
    o.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => o.disconnect();
  }, [titolo]);

  if (!abilitato) return null;

  if (visitatore) return <div className="crm-testa" role="status" aria-label="Progetto aperto">
    <div className="crm-testa-riga"><TriangleAlert className="size-5 shrink-0 text-primary" aria-hidden="true" /><p className="min-w-0 text-sm"><strong>Lavoro di prova (visitatore).</strong> <span className="text-muted-foreground">Non si salva in nessun progetto.</span></p></div>
  </div>;

  if (apertura && !attivo) return <div className="crm-testa" role="status" aria-label="Progetto aperto">
    <div className="crm-testa-riga"><span className="size-2.5 shrink-0 animate-pulse rounded-full bg-primary" /><p className="crm-titolo">Apro il progetto…</p></div>
  </div>;

  if (!attivo) return <div className="crm-testa border-l-4 border-l-destructive" role="status" aria-label="Progetto aperto">
    <div className="crm-testa-riga">
      <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm leading-snug"><strong>Nessun progetto aperto.</strong> <span className="text-muted-foreground">{stato === "Progetto non disponibile." ? "Il progetto di prima non è più disponibile. " : ""}Quello che fai resta solo su questo dispositivo, come lavoro unico.</span></p>
      <Link to="/progetti" className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:opacity-90"><FolderOpen className="size-4" aria-hidden="true" />Apri o crea un progetto</Link>
    </div>
  </div>;

  const solaLettura = !!user && attivo.proprietario !== user.id;
  const sospeso = stato.startsWith("Salvataggio sospeso"), fallito = stato.startsWith("Salvataggio non riuscito"), inCorso = stato === "Salvataggio…";
  const tono: Tono = solaLettura ? "avviso" : fallito ? "errore" : inCorso ? "attesa" : sospeso ? "avviso" : "ok";
  const testoStato = solaLettura ? "Sola lettura" : fallito ? "Non salvato" : inCorso ? "Salvataggio…" : sospeso ? "Salvataggio sospeso" : stato || "Salvato";
  const emesso = s.emissione.stato === "emesso";
  const tipologia = s.tipologia === "antenne" ? "Antenne e pali" : "Edificio";
  const chi = formattaNome(accesso.profilo?.nome, accesso.email) || accesso.email || "";

  return <div className="crm-testa" role="status" aria-label="Progetto aperto">
    <div className="crm-testa-riga">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[4px] text-sm font-bold text-white" style={{ background: tintaProgetto(attivo.id) }}>{inizialiProgetto(nome)}</span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="crm-titolo" title={nome}>{nome}</span>
          <span className={`crm-salvato ${tono === "errore" ? "!font-semibold !text-destructive" : ""}`}>- {testoStato}</span>
          {solaLettura && <Lock className="size-3.5 shrink-0 self-center text-muted-foreground" aria-hidden="true" />}
        </div>
        <div className="crm-sotto">Progetto · Progettazione LPS · {tipologia}</div>
      </div>
      <div className="crm-dato !flex items-center gap-1.5 !border-l-0 max-lg:!hidden" title={testoStato}><span className={`size-3 rounded-full ${PALLINO[tono]}`} aria-hidden="true" /></div>
      <Dato etichetta="N. progetto (CRM)" valore={attivo.codice || "---"} />
      <Dato etichetta="Comune" valore={d.comune || "---"} />
      <Dato etichetta="Livello di protezione" valore={d.lplProgetto ? `LPL ${d.lplProgetto}` : "---"} />
      <Dato etichetta="Stato" valore={emesso ? `Emesso${s.emissione.rev ? ` · Rev. ${s.emissione.rev}` : ""}` : `In lavorazione · ${comp.percento} %`} />
      {chi && <Dato etichetta={solaLettura ? "Stai guardando" : "Responsabile"} valore={chi} />}
      <Link to="/progetti" title="Apri un altro progetto" className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border border-border px-2.5 py-1.5 text-sm hover:border-primary hover:text-primary"><FolderOpen className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Cambia progetto</span><span className="sm:hidden">Cambia</span></Link>
    </div>
  </div>;
}

interface Fase { id: string; nome: string; to: string; passi: string[] }
const FASI_EDIFICIO: Fase[] = [
  { id: "dati", nome: "Dati", to: "/dati-edificio", passi: ["edificio"] },
  { id: "rischio", nome: "Rischio", to: "/rischio", passi: ["rischio"] },
  { id: "captazione", nome: "Captazione", to: "/edificio-3d", passi: ["modello", "captazione"] },
  { id: "calate", nome: "Calate e terra", to: "/calate", passi: ["calate", "terra"] },
  { id: "spd", nome: "SPD", to: "/spd", passi: ["spd"] },
  { id: "materiali", nome: "Materiali e relazione", to: "/computo-materiali", passi: ["computo"] },
];
const PAGINE_FASE: Record<string, string> = { "/dati-edificio": "dati", "/dati-normativi": "dati", "/sopralluogo": "dati", "/rischio": "rischio", "/edificio-3d": "captazione", "/vento": "captazione", "/calate": "calate", "/resistenza-terra": "calate", "/spd": "spd", "/computo-materiali": "materiali", "/particolari": "materiali", "/download-cad": "materiali", "/verifiche": "emissione", "/antenne": "antenne", "/palo": "antenne" };

type StatoFase = "fatta" | "incorso" | "dafare";
function statoFase(f: Fase, passi: Passo[]): StatoFase {
  const miei = passi.filter((p) => f.passi.includes(p.id));
  if (!miei.length) return "dafare";
  if (miei.every((p) => p.stato === "completo")) return "fatta";
  return miei.some((p) => p.stato === "completo" || p.stato === "in corso") ? "incorso" : "dafare";
}

/** Linguette della scheda del progetto (le pagine del progetto), come quelle in alto nel CRM. */
const LINGUETTE_EDIFICIO: [string, string][] = [["/assistente", "Riepilogo"], ["/dati-edificio", "Dati edificio"], ["/rischio", "Rischio"], ["/edificio-3d", "Edificio 3D"], ["/calate", "Calate"], ["/spd", "SPD"], ["/resistenza-terra", "Terra"], ["/vento", "Vento"], ["/particolari", "Particolari"], ["/computo-materiali", "Materiali e documenti"], ["/verifiche", "Verifiche"], ["/sopralluogo", "Sopralluogo"], ["/dati-normativi", "Dati normativi"], ["/download-cad", "CAD"]];
const LINGUETTE_ANTENNE: [string, string][] = [["/antenne", "Antenne"], ["/palo", "Impianti su palo"], ["/vento", "Vento"], ["/computo-materiali", "Materiali e documenti"], ["/sopralluogo", "Sopralluogo"], ["/download-cad", "CAD"]];

/**
 * Sotto l'intestazione, nelle pagine del progetto: le fasi (fatta, in corso, da fare; evidenziata quella della pagina aperta)
 * e le linguette delle pagine. `visibile` = pagine che la persona può vedere.
 */
export function FasiProgetto({ visibile }: { visibile: (to: string) => boolean }) {
  const accesso = useAccesso();
  const attivo = useAttivo(), s = useEsteso();
  const { passi, prossimo } = useAvanzamentoProgetto();
  const percorso = useRouterState({ select: (r) => r.location.pathname });
  const pagina = paginaProgetto(percorso);
  useEffect(() => { const g = guidaPrenotata(); if (g) mostraGuida(g, 4000); }, [percorso]);
  if (accesso.stato !== "abilitato" || !pagina) return null;
  const emesso = s.emissione.stato === "emesso";
  const antenne = s.tipologia === "antenne";
  const fasi: { id: string; nome: string; to: string; stato: StatoFase }[] = antenne
    ? [{ id: "antenne", nome: "Antenne e pali", to: "/antenne", stato: s.antenne || s.palo ? "incorso" : "dafare" }, { id: "materiali", nome: "Materiali e relazione", to: "/computo-materiali", stato: statoFase(FASI_EDIFICIO[5]!, passi) }]
    : FASI_EDIFICIO.map((f) => ({ id: f.id, nome: f.nome, to: f.to, stato: statoFase(f, passi) }));
  fasi.push({ id: "emissione", nome: "Emissione", to: "/dati-edificio", stato: emesso ? "fatta" : "dafare" });
  const qui = PAGINE_FASE[pagina];
  const fatte = fasi.filter((f) => f.stato === "fatta").length;
  const linguette = (antenne ? LINGUETTE_ANTENNE : LINGUETTE_EDIFICIO).filter(([to]) => visibile(to) || to === pagina);
  const testo = (st: StatoFase) => (st === "fatta" ? "completata" : st === "incorso" ? "in corso" : "da fare");
  return <div className="crm-sotto-testa">
    <nav aria-label="Fasi del progetto" className="crm-fasi">
      <div className="crm-fasi-nome"><b>Fasi del progetto</b><span>{attivo ? `${fatte} di ${fasi.length} completate` : "lavoro locale"}</span></div>
      <ol className="crm-fasi-lista">
        {fasi.map((f) => <li key={f.id} className="crm-fase" data-stato={f.stato} data-qui={f.id === qui ? "" : undefined}>
          <Link to={f.to as "/"} aria-current={f.id === qui ? "step" : undefined} title={`${f.nome}: ${testo(f.stato)}`}>
            <span className="crm-pallino">{f.stato === "fatta" && <Check className="size-3" strokeWidth={4} aria-hidden="true" />}</span>
            <span className="crm-fase-nome">{f.nome}</span>
          </Link>
        </li>)}
      </ol>
    </nav>
    {/* guida: il prossimo clic da fare, sempre nello stesso punto di ogni pagina del progetto (Marco 04/12/2026: dice anche cosa cliccare) */}
    {!antenne && !emesso && prossimo && <p className="crm-prossimo" role="status">
      <b>Adesso</b>
      <span>{prossimo.titolo}: {prossimo.motivo}{prossimo.clic && <small className="crm-prossimo-cosa">Cosa cliccare: {prossimo.clic.testo}</small>}</span>
      {prossimo.to && prossimo.to !== pagina
        ? <Link to={prossimo.to as "/"} className="crm-prossimo-vai" onClick={() => prenotaGuida(prossimo.clic?.guida)}>Vai a {(LINGUETTE_EDIFICIO.find(([to]) => to === prossimo.to)?.[1]) ?? "questa pagina"}</Link>
        : prossimo.clic?.guida?.length
          ? <button type="button" className="crm-prossimo-vai" onClick={() => mostraGuida(prossimo.clic!.guida!)}>Mostrami dove</button>
          : prossimo.to && <i>Si fa in questa pagina</i>}
    </p>}
    <nav aria-label="Pagine del progetto" className="crm-linguette">
      {linguette.map(([to, nome]) => <Link key={to} to={to as "/"} className="crm-linguetta" aria-current={to === pagina ? "page" : undefined}>{nome}</Link>)}
    </nav>
  </div>;
}
