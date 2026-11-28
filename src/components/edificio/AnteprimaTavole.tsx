/**
 * Anteprima delle tavole prima di scaricarle: le pagine del PDF delle tavole (lo stesso che si scarica, generato
 * dall'app) disegnate nel browser con pdf.js. Si vede subito se scala, squadratura, quote e legenda sono a posto,
 * senza aprire il CAD. Una pagina per tavola, con zoom.
 */
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function AnteprimaTavole({ pdf, nomi, onChiudi }: { pdf: Blob; nomi: string[]; onChiudi: () => void }) {
  const [pagina, setPagina] = useState(1), [pagine, setPagine] = useState(0), [zoom, setZoom] = useState(1), [errore, setErrore] = useState("");
  const tela = useRef<HTMLCanvasElement>(null), contenitore = useRef<HTMLDivElement>(null);
  const doc = useRef<{ numPages: number; getPage: (n: number) => Promise<unknown>; destroy: () => Promise<void> } | null>(null);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        // pdf.js prende possesso dei dati: gli si dà una copia letta dal file, così il PDF da scaricare resta intatto
        const d = await pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise;
        if (!vivo) { void d.destroy(); return; }
        doc.current = d as unknown as typeof doc.current; setPagine(d.numPages); setPronto(true);
      } catch { if (vivo) setErrore("Anteprima non disponibile in questo browser: scarica il PDF delle tavole."); }
    })();
    return () => { vivo = false; void doc.current?.destroy(); doc.current = null; };
  }, [pdf]);

  useEffect(() => {
    if (!pronto || !doc.current || !tela.current || !contenitore.current) return;
    let annullato = false;
    let lavoro: { cancel: () => void; promise: Promise<void> } | null = null;
    void (async () => {
      type Pagina = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { cancel: () => void; promise: Promise<void> } };
      const p = (await doc.current!.getPage(pagina)) as Pagina;
      if (annullato || !tela.current || !contenitore.current) return;
      const base = p.getViewport({ scale: 1 });
      const larga = Math.max(280, contenitore.current.clientWidth - 2);
      // la tavola entra in larghezza; lo zoom la ingrandisce (si scorre nel riquadro). Limite a 16 milioni di punti per i telefoni.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      let scala = (larga / base.width) * zoom * dpr;
      const punti = base.width * base.height * scala * scala;
      if (punti > 16e6) scala *= Math.sqrt(16e6 / punti);
      const v = p.getViewport({ scale: scala });
      const c = tela.current; c.width = Math.round(v.width); c.height = Math.round(v.height);
      c.style.width = `${Math.round(larga * zoom)}px`; c.style.height = `${Math.round((larga * zoom * base.height) / base.width)}px`;
      const ctx = c.getContext("2d"); if (!ctx) return;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      lavoro = p.render({ canvasContext: ctx, viewport: v });
      try { await lavoro.promise; } catch { /* disegno annullato: se ne è avviato un altro */ }
    })();
    return () => { annullato = true; lavoro?.cancel(); };
  }, [pronto, pagina, zoom]);

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onChiudi(); }}>
      <DialogContent aria-describedby={undefined} className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-5xl overflow-hidden p-3 sm:p-5">
        <DialogHeader><DialogTitle>Anteprima delle tavole{pagine ? ` · ${nomi[pagina - 1] ?? `Tavola ${pagina}`} (${pagina} di ${pagine})` : ""}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>← Precedente</Button>
          <Button size="sm" variant="outline" disabled={pagina >= pagine} onClick={() => setPagina(pagina + 1)}>Successiva →</Button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <Button size="sm" variant="outline" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom / 1.5))} aria-label="Riduci">−</Button>
          <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button size="sm" variant="outline" disabled={zoom >= 5} onClick={() => setZoom(Math.min(5, zoom * 1.5))} aria-label="Ingrandisci">+</Button>
          <span className="text-xs text-muted-foreground">È lo stesso disegno del PDF e del DXF che scarichi.</span>
        </div>
        {errore ? <p role="alert" className="text-sm text-destructive">{errore}</p> : (
          <div ref={contenitore} className="max-h-[70dvh] overflow-auto rounded-md border bg-white">
            {!pronto && <p className="p-4 text-sm text-neutral-600">Preparo l'anteprima…</p>}
            <canvas ref={tela} className="block" aria-label={`Tavola ${pagina}`} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
