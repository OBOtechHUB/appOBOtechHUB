import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, ExternalLink, FileText } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { caricaCatalogoObo, trovaArticolo, type ProdottoObo, type VarianteObo } from "@/lib/catalogoObo";

/**
 * Codici articolo OBO dentro un testo: 7 cifre che cominciano da 2 a 7, non attaccate ad altre cifre né a un
 * numero con la virgola o i punti delle migliaia. (Senza «lookbehind», che i Safari vecchi non conoscono.)
 */
export function codiciNelTesto(testo: string): { inizio: number; codice: string }[] {
  const trovati: { inizio: number; codice: string }[] = [];
  for (const m of testo.matchAll(/[2-7]\d{6}/g)) {
    const i = m.index ?? 0, prima = testo[i - 1] ?? "", dopo = testo[i + 7] ?? "", poi = testo[i + 8] ?? "";
    if (/[\d.,]/.test(prima) || /\d/.test(dopo) || (/[.,]/.test(dopo) && /\d/.test(poi))) continue;
    trovati.push({ inizio: i, codice: m[0] });
  }
  return trovati;
}

/**
 * Testo (avvisi, note, descrizioni scritte dai calcoli) in cui i codici articolo diventano l'etichetta comune.
 * Il resto del testo resta com'è.
 */
export function TestoCodici({ testo, piccolo = true, anteprima = true }: { testo: string | null | undefined; piccolo?: boolean; anteprima?: boolean }) {
  if (!testo) return null;
  const pezzi: (string | { codice: string })[] = [];
  let da = 0;
  for (const m of codiciNelTesto(testo)) {
    if (m.inizio > da) pezzi.push(testo.slice(da, m.inizio));
    pezzi.push({ codice: m.codice });
    da = m.inizio + m.codice.length;
  }
  if (da < testo.length) pezzi.push(testo.slice(da));
  return <>{pezzi.map((x, i) => (typeof x === "string" ? <span key={i}>{x}</span> : <CodiceObo key={i} codice={x.codice} piccolo={piccolo} anteprima={anteprima} />))}</>;
}

/**
 * Codice articolo OBO, uguale in tutte le app di OBO Hub: etichetta chiara «ART. 5403352» (un tocco copia il codice)
 * e, accanto, l'icona che apre l'anteprima del prodotto dal catalogo (foto, disegno 2D quotato, dati principali, scheda).
 * Stesso disegno di comune/codice.js di OBO Hub e del Configuratore torrette: stili `.cod*` in styles.css.
 * `vuoto` = testo quando il codice manca; `piccolo` per le righe fitte; `anteprima={false}` toglie l'icona.
 */
export function CodiceObo({ codice, className = "", vuoto = "Da definire", piccolo = false, anteprima = true }: { codice: string | null | undefined; className?: string; vuoto?: string; piccolo?: boolean; anteprima?: boolean }) {
  const [aperto, setAperto] = useState(false);
  const [copiato, setCopiato] = useState(false);
  const [trovato, setTrovato] = useState<{ prodotto: ProdottoObo; variante: VarianteObo | null } | null | undefined>(undefined);
  useEffect(() => {
    if (!aperto || trovato !== undefined || !codice) return;
    void caricaCatalogoObo().then((c) => setTrovato(c ? trovaArticolo(c, codice) : null));
  }, [aperto, trovato, codice]);
  if (!codice) return <span className={`cod-vuoto ${className}`}>{vuoto}</span>;
  // più codici nella stessa voce («5408014 / 5407980»): un'etichetta per codice
  if (!/^\d{7}$/.test(codice.trim()) && codiciNelTesto(codice).length > 1 && codice.replace(/\d{7}/g, "").replace(/[\s/+,;·-]/g, "") === "") return <TestoCodici testo={codice} piccolo={piccolo} anteprima={anteprima} />;
  // il tocco copia il codice e non attiva la scheda, il pulsante o il collegamento che lo contiene
  const copia = (e: { stopPropagation: () => void; preventDefault: () => void }) => {
    e.stopPropagation(); e.preventDefault();
    const fatto = () => { setCopiato(true); setTimeout(() => setCopiato(false), 1400); };
    try { if (navigator.clipboard && window.isSecureContext) void navigator.clipboard.writeText(codice).then(fatto, () => {}); } catch { /* senza appunti il codice resta leggibile */ }
  };
  // span con ruolo di pulsante (non <button>): così può stare anche dentro schede e righe che sono già pulsanti o collegamenti
  const chip = <span role="button" tabIndex={0} className="cod-chip" onClick={copia} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") copia(e); }} title="Tocca per copiare il codice" aria-label={`Copia il codice ${codice}`}>
    <small>Art.</small><b>{copiato ? "Copiato" : codice}</b>{copiato ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
  </span>;
  if (!anteprima || !/^\d{7}$/.test(codice)) return <span className={`cod${piccolo ? " piccolo" : ""} ${className}`}>{chip}</span>;
  const p = trovato?.prodotto, v = trovato?.variante;
  const scheda = v?.scheda ?? p?.scheda ?? null;
  const dati = p ? Object.entries(p.datiTecnici).slice(0, 6) : [];
  return <span className={`cod${piccolo ? " piccolo" : ""} ${className}`}>{chip}<Popover open={aperto} onOpenChange={setAperto}>
    <PopoverTrigger asChild>
      <button type="button" className="cod-ds" aria-label={`Anteprima articolo ${codice}`} title="Anteprima del prodotto: foto, disegno, dati e scheda"><FileText size={14} aria-hidden /></button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-[min(92vw,420px)] p-3">
      {trovato === undefined && <p className="text-sm text-muted-foreground">Caricamento…</p>}
      {trovato === null && <p className="text-sm">Articolo <span className="font-mono">{codice}</span> non presente nel catalogo OBO letto (protezione esterna, sovratensioni, terra).</p>}
      {p && <div className="space-y-2">
        <p className="font-medium leading-snug">{p.nome}{v?.tipo ? <span className="text-muted-foreground"> · {v.tipo}</span> : null}</p>
        <p className="text-xs text-muted-foreground">art. <span className="font-mono">{codice}</span></p>
        <div className="grid grid-cols-2 gap-2">
          {p.foto && <img src={p.foto} alt={p.nome} loading="lazy" referrerPolicy="no-referrer" className="h-32 w-full rounded border-[0.8px] border-bordo-scheda object-contain" />}
          {p.disegno2d && <img src={p.disegno2d} alt={`Disegno quotato ${p.nome}`} loading="lazy" referrerPolicy="no-referrer" className="h-32 w-full rounded border-[0.8px] border-bordo-scheda object-contain" />}
        </div>
        {dati.length > 0 && <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">{dati.map(([k, x]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{x}</dd></div>)}</dl>}
        <div className="flex flex-wrap gap-3 pt-1 text-xs">
          {scheda && <a href={scheda} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><FileText className="size-3.5" />Scheda PDF</a>}
          <Link to="/prodotti" search={{ codice }} className="text-primary hover:underline">Apri nel catalogo</Link>
          <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:underline"><ExternalLink className="size-3.5" />OBO</a>
        </div>
      </div>}
    </PopoverContent>
  </Popover></span>;
}
