import { useEffect, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fileCollegato, statoArchivio, trovaFileArchivio, trovaSchedaPdf, type SchedaPdf } from "@/lib/schedeParticolari";
import { disegnoSchema, svgTipologico } from "@/calcoli/particolari/tipologico";
import { VisualizzatoreDxf } from "./VisualizzatoreDxf";
import { CodiceObo } from "@/components/prodotti/CodiceObo";

export interface DatiSchedaParticolare {
  id: string;
  nome: string;
  immagine?: string | null | undefined;
  note?: string | null | undefined;
  /** tipologico disegnato nell'app (al posto della scheda PDF) */
  disegno?: unknown;
  componenti: {
    codiceOBO: string | null;
    descrizione: string;
    quantita: number | null;
    unitaQuantita: string;
    nota?: string | undefined;
  }[];
}

/** I link firmati di Supabase accettano "download" per forzare il salvataggio con il nome indicato. */
function conDownload(url: string, nome: string): string {
  return url + (url.includes("?") ? "&" : "?") + "download=" + encodeURIComponent(nome);
}

export function SchedaParticolare({ particolare, open, onOpenChange }: {
  particolare: DatiSchedaParticolare;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pdf, setPdf] = useState<SchedaPdf | null>(null);
  const [dwg, setDwg] = useState<string | null>(null);
  const [dxf, setDxf] = useState<string | null>(null);
  const [archivio, setArchivio] = useState<{ collegato: boolean; file: number } | null>(null);
  useEffect(() => {
    setPdf(null); setDwg(null); setDxf(null); setArchivio(null);
    if (!open || !particolare.immagine) return;
    let attivo = true;
    void trovaSchedaPdf(particolare.immagine).then((risultato) => {
      if (!attivo) return;
      setPdf(risultato);
      if (risultato.tipo === "cartella") void statoArchivio().then((st) => { if (attivo) setArchivio(st); });
    });
    void trovaFileArchivio(fileCollegato(particolare.immagine, "dwg")).then((u) => { if (attivo) setDwg(u); });
    void trovaFileArchivio(fileCollegato(particolare.immagine, "dxf")).then((u) => { if (attivo) setDxf(u); });
    return () => { attivo = false; };
  }, [open, particolare.id, particolare.immagine]);

  const vistaPdf = particolare.disegno && !particolare.immagine ? <div className="[&_svg]:h-auto [&_svg]:max-w-full" role="img" aria-label={`Disegno ${particolare.nome}`} dangerouslySetInnerHTML={{ __html: svgTipologico(disegnoSchema.parse(particolare.disegno), { titolo: particolare.nome }) }} /> : <>
    {!pdf && <p role="status" className="text-sm text-muted-foreground">Caricamento scheda…</p>}
    {pdf?.tipo === "locale" && <iframe src={pdf.url} title={`PDF ${particolare.id}`} className="h-[70vh] w-full border" />}
    {pdf?.tipo === "cartella" && <div role="status" className="break-words text-sm">
      <p>Scheda non disponibile: {pdf.fileAtteso}</p>
      {archivio && !archivio.collegato && <p className="mt-1 text-muted-foreground">Le schede sono nell'archivio privato: accedi per vederle.</p>}
      {archivio?.collegato && archivio.file === 0 && <p className="mt-1 text-muted-foreground">L'archivio "particolari" risulta vuoto: carica i file in Supabase → Storage → particolari.</p>}
      {archivio?.collegato && archivio.file > 0 && <p className="mt-1 text-muted-foreground">Nell'archivio ci sono {archivio.file} file, ma non questo: controlla il nome del file.</p>}
    </div>}
  </>;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent aria-describedby={undefined} className="max-h-[95dvh] w-[calc(100vw-2rem)] min-w-0 max-w-5xl overflow-x-hidden overflow-y-auto p-4 sm:p-6">
      <DialogHeader><DialogTitle className="break-words pr-8 leading-snug tracking-normal">{particolare.id} · {particolare.nome}</DialogTitle></DialogHeader>
      {dxf ? <Tabs defaultValue="pdf" className="min-w-0">
        <TabsList><TabsTrigger value="pdf">Scheda PDF</TabsTrigger><TabsTrigger value="dxf">Disegno 2D (DXF)</TabsTrigger></TabsList>
        <TabsContent value="pdf">{vistaPdf}</TabsContent>
        <TabsContent value="dxf"><VisualizzatoreDxf url={dxf} titolo={particolare.id} /></TabsContent>
      </Tabs> : vistaPdf}
      <div className="flex flex-wrap gap-2">
        {pdf?.tipo === "locale" && <Button variant="outline" asChild><a href={pdf.url} target="_blank" rel="noopener noreferrer"><ExternalLink />Apri PDF</a></Button>}
        {dwg && <Button variant="outline" asChild><a href={conDownload(dwg, fileCollegato(particolare.immagine, "dwg"))}><Download />Scarica DWG</a></Button>}
        {dxf && <Button variant="outline" asChild><a href={conDownload(dxf, fileCollegato(particolare.immagine, "dxf"))}><Download />Scarica DXF</a></Button>}
        {pdf?.tipo === "cartella" && <Button variant="outline" className="h-auto whitespace-normal" asChild><a href={pdf.url} target="_blank" rel="noopener noreferrer"><ExternalLink />Apri cartella TYPICAL DATASHEET</a></Button>}
      </div>
      <section className="min-w-0" aria-label="Componenti del particolare">
        <h3 className="font-semibold">Componenti</h3>
        <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[540px] text-sm">
          <thead><tr className="border-b text-left">{["Codice OBO", "Descrizione", "Quantità", "Unità"].map((titolo) => <th key={titolo} className="p-2">{titolo}</th>)}</tr></thead>
          <tbody>{particolare.componenti.map((c, i) => <tr key={i} className="border-b">
            <td className="p-2"><CodiceObo codice={c.codiceOBO} /></td>
            <td className="p-2">{c.descrizione}{c.nota && <p className="mt-1 text-xs text-muted-foreground">{c.nota}</p>}</td>
            <td className="p-2 font-mono">{c.quantita?.toLocaleString("it-IT") ?? "Da verificare"}</td><td className="p-2">{c.unitaQuantita}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      {particolare.note && <section><h3 className="font-semibold">Note</h3><p className="mt-2 whitespace-pre-line text-sm">{particolare.note}</p></section>}
    </DialogContent>
  </Dialog>;
}