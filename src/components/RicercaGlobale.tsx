import { useEffect, useMemo, useRef, useState } from "react";
import { useDettatura, pulisciDettato } from "@/lib/voce";
import { Link } from "@tanstack/react-router";
import { Search, Mic } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import base from "@/dati/particolari/particolari.json";
import { caricaCatalogoObo, cercaProdotti, type CatalogoObo } from "@/lib/catalogoObo";
import { valeSimile } from "@/lib/simile";

const PAGINE: { titolo: string; to: string; parole: string }[] = [
  { titolo: "Assistente di progetto", to: "/assistente", parole: "passi guida prossimo" },
  { titolo: "Dati edificio", to: "/dati-edificio", parole: "dimensioni lpl densità fulmini comune" },
  { titolo: "Edificio 3D · captazione e terra", to: "/edificio-3d", parole: "sfera rotolante maglia aste proposta terra dispersore" },
  { titolo: "Calate e distanza di separazione", to: "/calate", parole: "calate kc ki km distanza sicurezza" },
  { titolo: "Scelta SPD", to: "/spd", parole: "sovratensioni scaricatori iimp up uc" },
  { titolo: "Analisi del rischio", to: "/rischio", parole: "rischio r1 perdite probabilità" },
  { titolo: "Norma 62305: calcoli e tabelle", to: "/norma", parole: "sezione minima materiali schermo cavo contatto passo esplosione atex schermatura magnetica campo spd up tensione indotta fotovoltaico parametri fulmine" },
  { titolo: "Resistenza di terra", to: "/resistenza-terra", parole: "picchetto wenner resistività" },
  { titolo: "Computo materiali", to: "/computo-materiali", parole: "distinta quantità excel relazione" },
  { titolo: "Particolari costruttivi", to: "/particolari", parole: "schede tbs dwg pdf" },
  { titolo: "Verifiche e dossier", to: "/verifiche", parole: "ispezione manutenzione checklist" },
  { titolo: "Prodotti OBO", to: "/prodotti", parole: "catalogo articoli novità" },
  { titolo: "Modelli 3D prodotti", to: "/modelli-3d", parole: "stp step dxf dwg" },
  { titolo: "Impianti su palo (isCon)", to: "/palo", parole: "palo antenna tv radio telecamera illuminazione impianto iscon isolato calata isolata numero conduttori lunghezza isfang" },
  { titolo: "Antenne radiomobili (5G)", to: "/antenne", parole: "antenne 5g 4g stazione radio base srb telefonia traliccio palo isfang iscon" },
  { titolo: "Istruzioni e download", to: "/download-cad", parole: "zwcad autocad lsp istruzioni manuale guida pdf word versione aggiornamento download cad" },
  { titolo: "I miei progetti", to: "/progetti", parole: "salvati apri" },
];
const particolari = base as unknown as { id: string; nome: string; componenti: { codiceOBO: string | null }[] }[];

/** Ricerca unica su pagine, particolari costruttivi e prodotti OBO. */
export function RicercaGlobale({ aperta, onChiudi, voceSubito = false }: { aperta: boolean; onChiudi: () => void; /** aperta dal microfono della barra: parte subito l'ascolto */ voceSubito?: boolean }) {
  const [testo, setTesto] = useState("");
  // ricerca a voce: la stessa dettatura del Sopralluogo; qui la frase sostituisce il testo e l'ascolto si ferma da solo
  const fermaVoce = useRef<() => void>(() => {});
  const voce = useDettatura((frase) => { setTesto(pulisciDettato(frase)); fermaVoce.current(); });
  fermaVoce.current = voce.ferma;
  useEffect(() => { if (voce.attiva && voce.parziale) setTesto(pulisciDettato(voce.parziale)); }, [voce.attiva, voce.parziale]);
  const [catalogo, setCatalogo] = useState<CatalogoObo | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (aperta) { void caricaCatalogoObo().then(setCatalogo); setTimeout(() => input.current?.focus(), 50); } }, [aperta]);
  useEffect(() => { if (aperta && voceSubito) voce.avvia(); if (!aperta) voce.ferma(); }, [aperta, voceSubito]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = testo.trim().toLowerCase();
  const risultati = useMemo(() => {
    if (q.length < 2) return null;
    const parole = q.split(/\s+/);
    const ok = (t: string) => parole.every((w) => t.toLowerCase().includes(w));
    const testoPagina = (p: (typeof PAGINE)[number]) => `${p.titolo} ${p.parole}`;
    const testoParticolare = (p: (typeof particolari)[number]) => `${p.nome} ${p.id} ${p.componenti.map((c) => c.codiceOBO ?? "").join(" ")}`;
    const esatti = {
      pagine: PAGINE.filter((p) => ok(testoPagina(p))).slice(0, 5),
      particolari: particolari.filter((p) => ok(testoParticolare(p))).slice(0, 6),
      prodotti: catalogo ? cercaProdotti(catalogo, q, null).slice(0, 8) : [],
      simili: false,
    };
    if (esatti.pagine.length || esatti.particolari.length || esatti.prodotti.length) return esatti;
    // niente di esatto: pagine e particolari con un nome simile (errori di battitura; mai sui codici)
    const simili = { pagine: PAGINE.filter((p) => valeSimile(q, testoPagina(p))).slice(0, 5), particolari: particolari.filter((p) => valeSimile(q, testoParticolare(p))).slice(0, 6), prodotti: [] as typeof esatti.prodotti, simili: true };
    return simili.pagine.length || simili.particolari.length ? simili : esatti;
  }, [q, catalogo]);
  const chiudi = () => { onChiudi(); };
  const vuoto = risultati && !risultati.pagine.length && !risultati.particolari.length && !risultati.prodotti.length;

  return <Dialog open={aperta} onOpenChange={(o) => { if (!o) chiudi(); }}>
    <DialogContent aria-describedby={undefined} className="top-[6px] max-h-[80dvh] w-[calc(100vw-1rem)] max-w-[560px] translate-y-0 gap-3 overflow-y-auto rounded-[4px] p-2 sm:p-3">
      <DialogHeader className="sr-only"><DialogTitle>Cerca</DialogTitle></DialogHeader>
      <label className="mr-8 flex h-9 items-center gap-2 rounded-[4px] border-b-2 border-primary bg-muted px-3">
        <Search className="size-4 text-foreground" strokeWidth={2} />
        <input ref={input} aria-label="Cerca" className="w-full bg-transparent text-base outline-none" placeholder="Pagina, particolare, prodotto o codice (es. isFang, T5.04, 5402864, SPD)" value={testo} onChange={(e) => setTesto(e.target.value)} />
        {voce.disponibile && <button type="button" className="crm-voce-lps" aria-pressed={voce.attiva} title={voce.errore || (voce.attiva ? "Sto ascoltando… clicca per fermare" : "Cerca a voce")} aria-label={voce.attiva ? "Ferma la ricerca a voce" : "Cerca a voce"} onClick={(e) => { e.preventDefault(); if (voce.attiva) voce.ferma(); else voce.avvia(); }}><Mic className="size-4" strokeWidth={2} /></button>}
      </label>
      {!risultati && <p className="text-sm text-muted-foreground">Scrivi almeno 2 caratteri.</p>}
      {vuoto && <p className="text-sm text-muted-foreground">Nessun risultato.</p>}
      {risultati?.simili && !vuoto && <p className="text-sm text-muted-foreground">Niente con «{testo.trim()}»: risultati con un nome simile.</p>}
      {risultati && risultati.pagine.length > 0 && <section><h3 className="text-xs font-bold uppercase text-muted-foreground">Pagine</h3><ul className="mt-1">{risultati.pagine.map((p) => <li key={p.to}><Link to={p.to as "/"} onClick={chiudi} className="block rounded px-2 py-1.5 hover:bg-muted">{p.titolo}</Link></li>)}</ul></section>}
      {risultati && risultati.particolari.length > 0 && <section><h3 className="text-xs font-bold uppercase text-muted-foreground">Particolari costruttivi</h3><ul className="mt-1">{risultati.particolari.map((p) => <li key={p.id}><Link to="/particolari" search={{ rif: p.id }} onClick={chiudi} className="block rounded px-2 py-1.5 hover:bg-muted">{p.nome} <span className="font-mono text-xs text-muted-foreground">{p.id}</span></Link></li>)}</ul></section>}
      {risultati && risultati.prodotti.length > 0 && <section><h3 className="text-xs font-bold uppercase text-muted-foreground">Prodotti OBO</h3><ul className="mt-1">{risultati.prodotti.map((p) => <li key={p.url}><Link to="/prodotti" search={p.codice ? { codice: p.codice } : {}} onClick={chiudi} className="flex items-center gap-3 rounded px-2 py-1.5 hover:bg-muted">{p.foto ? <img src={p.foto} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-10 shrink-0 object-contain" /> : <span className="size-10 shrink-0 rounded bg-muted" />}<span className="min-w-0"><span className="block truncate">{p.nome}</span><span className="font-mono text-xs text-muted-foreground">{p.codice}</span></span></Link></li>)}</ul></section>}
    </DialogContent>
  </Dialog>;
}
