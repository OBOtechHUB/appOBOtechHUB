/**
 * «Leggi il testo della foto»: l'OCR dell'app legge targhe, etichette e cartelli fotografati e aggiunge il testo
 * alla nota della foto (che resta modificabile). Tutto sul dispositivo, nessun servizio esterno.
 */
import { useState } from "react";
import { ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { scaricaFoto } from "@/lib/fotoSopralluogo";

export function LeggiTestoFoto({ percorso, valore, onValore, massimo }: { percorso: string; valore: string; onValore: (t: string) => void; massimo: number }) {
  const [stato, setStato] = useState<"" | "lavoro">(""), [quota, setQuota] = useState(0), [msg, setMsg] = useState("");
  async function leggi() {
    setStato("lavoro"); setQuota(0); setMsg("");
    try {
      const foto = await scaricaFoto(percorso);
      if (!foto) { setMsg("Foto non disponibile su questo dispositivo."); return; }
      const { leggiTestoImmagine } = await import("@/lib/ocr");
      const r = await leggiTestoImmagine(foto, setQuota);
      if (!r.testo) { setMsg("Nessun testo leggibile nella foto: avvicinati alla targa e scatta con buona luce."); return; }
      const nuovo = `${valore}${valore && !/\n$/.test(valore) ? "\n" : ""}${r.testo}`.slice(0, massimo);
      onValore(nuovo);
      setMsg(r.fiducia < 60 ? "Testo aggiunto alla nota: la lettura è incerta, controllalo." : "Testo aggiunto alla nota: controllalo.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Lettura del testo non riuscita."); }
    finally { setStato(""); }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={stato === "lavoro"} onClick={() => void leggi()} title="Legge targhe, etichette e cartelli nella foto e li scrive nella nota">
        <ScanText />{stato === "lavoro" ? `Leggo il testo… ${Math.round(quota * 100)} %` : "Leggi il testo della foto"}
      </Button>
      {msg && <span role="status" className="text-xs text-muted-foreground">{msg}</span>}
    </div>
  );
}
