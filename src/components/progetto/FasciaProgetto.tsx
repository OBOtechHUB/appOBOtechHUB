/**
 * Fascia del progetto, come l'intestazione di una scheda del CRM: in ogni pagina dice in quale progetto si sta
 * lavorando (numero CRM, nome), i suoi dati principali e lo stato del salvataggio; sotto, le fasi del progetto.
 * Senza progetto aperto la fascia lo dice chiaramente (lavoro locale, uno solo per dispositivo).
 */
import { useEffect } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Check, FolderOpen, Lock, TriangleAlert } from "lucide-react";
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

function Dato({ etichetta, valore }: { etichetta: string; valore: string }) {
  return <div className="hidden min-w-0 border-l border-border pl-4 lg:block">
    <div className="max-w-[170px] truncate text-sm font-semibold leading-tight">{valore}</div>
    <div className="text-[11px] leading-tight text-muted-foreground">{etichetta}</div>
  </div>;
}

/** Pagine del progetto: qui sotto la fascia compaiono anche le fasi. */
const PAGINE_PROGETTO = ["/dati-edificio", "/dati-normativi", "/rischio", "/edificio-3d", "/calate", "/spd", "/resistenza-terra", "/vento", "/particolari", "/computo-materiali", "/verifiche", "/download-cad", "/assistente", "/sopralluogo", "/antenne", "/palo"];

export function FasciaProgetto() {
  const { user } = useAuth();
  const accesso = useAccesso();
  const attivo = useAttivo(), d = useDatiEdificio(), s = useEsteso();
  const stato = useStatoSalvataggio(), apertura = useApertura();
  const { comp } = useAvanzamentoProgetto();
  const abilitato = accesso.stato === "abilitato", visitatore = abilitato && !!accesso.profilo?.visitatore;
  const nome = (attivo ? d.nomeProgetto || attivo.nome : d.nomeProgetto) || "Senza nome";
  const titolo = attivo ? `${attivo.codice ? `${attivo.codice} · ` : ""}${nome}` : "";

  // anche la scheda del browser dice il progetto: «P-2026-0142 · Arese | Dati edificio – Progettazione LPS»
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const applica = () => {
      const base = document.title.replace(/^.* \| /, "");
      const vuole = titolo ? `${titolo} | ${base}` : base;
      if (document.title !== vuole) document.title = vuole;
    };
    applica();
    const o = new MutationObserver(applica);
    o.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => o.disconnect();
  }, [titolo]);

  if (!abilitato) return null;
  const guscio = "border-t border-border bg-card";
  const riga = "mx-auto flex min-h-[46px] max-w-6xl items-center gap-3 px-3 py-1.5 sm:px-6";

  if (visitatore) return <div className={guscio} role="status" aria-label="Progetto aperto">
    <div className={riga}><TriangleAlert className="size-5 shrink-0 text-primary" aria-hidden="true" /><p className="min-w-0 text-sm"><strong>Lavoro di prova (visitatore).</strong> <span className="text-muted-foreground">Non si salva in nessun progetto.</span></p></div>
  </div>;

  if (apertura && !attivo) return <div className={guscio} role="status" aria-label="Progetto aperto">
    <div className={riga}><span className="size-2.5 shrink-0 animate-pulse rounded-full bg-primary" /><p className="text-sm font-semibold">Apro il progetto…</p></div>
  </div>;

  if (!attivo) return <div className={`${guscio} border-l-4 border-l-destructive`} role="status" aria-label="Progetto aperto">
    <div className={riga}>
      <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm leading-snug"><strong>Nessun progetto aperto.</strong> <span className="text-muted-foreground">{stato === "Progetto non disponibile." ? "Il progetto di prima non è più disponibile. " : ""}Quello che fai resta solo su questo dispositivo, come lavoro unico.</span></p>
      <Link to="/progetti" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90"><FolderOpen className="size-4" aria-hidden="true" />Apri o crea un progetto</Link>
    </div>
  </div>;

  const solaLettura = !!user && attivo.proprietario !== user.id;
  const sospeso = stato.startsWith("Salvataggio sospeso"), fallito = stato.startsWith("Salvataggio non riuscito"), inCorso = stato === "Salvataggio…";
  const tono: Tono = solaLettura ? "avviso" : fallito ? "errore" : inCorso ? "attesa" : sospeso ? "avviso" : "ok";
  const testoStato = solaLettura ? "Sola lettura: non si salva" : fallito ? "Non salvato" : inCorso ? "Salvataggio…" : sospeso ? "Salvataggio sospeso (progetto emesso)" : stato || "Salvato";
  const emesso = s.emissione.stato === "emesso";
  const tipologia = s.tipologia === "antenne" ? "Antenne e pali" : "Edificio";

  return <div className={`${guscio} border-l-4`} style={{ borderLeftColor: tintaProgetto(attivo.id) }} role="status" aria-label="Progetto aperto">
    <div className={riga}>
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md text-sm font-bold text-white" style={{ background: tintaProgetto(attivo.id) }}>{inizialiProgetto(nome)}</span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[15px] font-bold leading-tight sm:text-base" title={titolo}>{titolo}</span>
          {solaLettura && <Lock className="size-3.5 shrink-0 self-center text-muted-foreground" aria-hidden="true" />}
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-muted-foreground sm:text-xs">
          <span className="hidden sm:inline">Progetto · {tipologia} ·</span>
          <span className={`size-2 shrink-0 rounded-full ${PALLINO[tono]}`} aria-hidden="true" />
          <span className={`truncate ${tono === "errore" ? "font-semibold text-destructive" : ""}`}>{testoStato}</span>
        </div>
      </div>
      <Dato etichetta="Comune" valore={d.comune || "—"} />
      <Dato etichetta="Livello di protezione" valore={d.lplProgetto ? `LPL ${d.lplProgetto}` : "—"} />
      <Dato etichetta="Stato" valore={emesso ? `Emesso${s.emissione.rev ? ` · Rev. ${s.emissione.rev}` : ""}` : "In lavorazione"} />
      <Dato etichetta="Avanzamento" valore={`${comp.percento} %`} />
      <Link to="/progetti" title="Apri un altro progetto" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:border-primary hover:text-primary"><FolderOpen className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Cambia progetto</span><span className="sm:hidden">Cambia</span></Link>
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

/** Fasi del progetto (come il percorso delle fasi del CRM): fatta, in corso, da fare; la fase della pagina aperta è evidenziata. */
export function FasiProgetto() {
  const accesso = useAccesso();
  const attivo = useAttivo(), s = useEsteso();
  const { passi } = useAvanzamentoProgetto();
  const percorso = useRouterState({ select: (r) => r.location.pathname }).replace(/\/+$/, "") || "/";
  const pagina = PAGINE_PROGETTO.find((p) => percorso.endsWith(p));
  if (accesso.stato !== "abilitato" || !pagina) return null;
  const emesso = s.emissione.stato === "emesso";
  const antenne = s.tipologia === "antenne";
  const fasi: { id: string; nome: string; to: string; stato: StatoFase }[] = antenne
    ? [{ id: "antenne", nome: "Antenne e pali", to: "/antenne", stato: s.antenne || s.palo ? "incorso" : "dafare" }, { id: "materiali", nome: "Materiali e relazione", to: "/computo-materiali", stato: statoFase(FASI_EDIFICIO[5]!, passi) }]
    : FASI_EDIFICIO.map((f) => ({ id: f.id, nome: f.nome, to: f.to, stato: statoFase(f, passi) }));
  fasi.push({ id: "emissione", nome: "Emissione", to: "/dati-edificio", stato: emesso ? "fatta" : "dafare" });
  const qui = PAGINE_FASE[pagina];
  const fatte = fasi.filter((f) => f.stato === "fatta").length;
  return <nav aria-label="Fasi del progetto" className="border-b border-border bg-muted/40">
    <div className="mx-auto flex max-w-6xl items-stretch gap-0 px-3 sm:px-6">
      <div className="hidden shrink-0 flex-col justify-center bg-ardesia px-3 py-1.5 text-white md:flex">
        <span className="text-xs font-bold leading-tight">Fasi del progetto</span>
        <span className="text-[11px] leading-tight opacity-80">{attivo ? `${fatte} di ${fasi.length} completate` : "lavoro locale"}</span>
      </div>
      <ol className="fasi-progetto flex min-w-0 flex-1 items-center overflow-x-auto py-2 md:pl-3">
        {fasi.map((f, i) => {
          const attiva = f.id === qui;
          return <li key={f.id} className="flex shrink-0 items-center">
            {i > 0 && <span aria-hidden="true" className={`h-0.5 w-4 sm:w-7 ${fasi[i - 1]!.stato === "fatta" ? "bg-ardesia" : "bg-border"}`} />}
            <Link to={f.to as "/"} aria-current={attiva ? "step" : undefined} title={`${f.nome}: ${f.stato === "fatta" ? "completata" : f.stato === "incorso" ? "in corso" : "da fare"}`}
              className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs ${attiva ? "bg-card font-bold shadow-sm ring-1 ring-primary" : "font-medium hover:bg-card"}`}>
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${f.stato === "fatta" ? "bg-ardesia text-white" : f.stato === "incorso" ? "border-2 border-primary bg-card text-foreground" : "border-2 border-border bg-card text-muted-foreground"}`}>
                {f.stato === "fatta" ? <Check className="size-3" strokeWidth={3} aria-hidden="true" /> : i + 1}
              </span>
              <span className={f.stato === "dafare" && !attiva ? "text-muted-foreground" : ""}>{f.nome}</span>
            </Link>
          </li>;
        })}
      </ol>
    </div>
  </nav>;
}
