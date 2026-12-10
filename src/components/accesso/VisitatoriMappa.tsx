import { useEffect, useState } from "react";
import { Copy, Eye, EyeOff, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, inputCls } from "@/components/Campo";
import { db, urlHubCompleto } from "@/lib/accesso";

/**
 * Password dei visitatori di OBO Hub (sola consultazione, esterni: tutte le app tranne Admin) e link da condividere.
 * Dal 10/12/2026 (SQL 29) la password è salvata cifrata: non si può rileggere, solo reimpostare (minimo 8 caratteri).
 * Il messaggio con link e password si copia subito dopo averla impostata.
 */
export function VisitatoriMappa() {
  const LINK = `${urlHubCompleto()}?visitatore`;
  const [impostata, setImpostata] = useState<boolean | null>(null);
  const [pw, setPw] = useState(""); const [mostra, setMostra] = useState(false);
  const [salvata, setSalvata] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { void db().rpc("mappa_password_visitatori").then(({ data }) => setImpostata(!!(data as string | null))); }, []);
  async function salva(nuova: string) {
    setBusy(true); setMsg("");
    const { error } = await db().rpc("mappa_imposta_password_visitatori", { pw: nuova });
    setBusy(false);
    if (error) { setMsg(/function|schema/i.test(error.message) ? "Esegui prima mappa-carichi/database/4-visitatori.sql su Supabase." : error.message); return; }
    setImpostata(!!nuova); setSalvata(nuova); setPw("");
    setMsg(nuova ? "Password visitatori salvata: chi era dentro con la vecchia deve rientrare. Copia adesso il messaggio per i visitatori: poi la password non si potrà più rileggere."
      : "Accesso visitatori chiuso: chi era dentro deve uscire.");
  }
  const testo = `Ciao, puoi consultare OBO Hub, gli strumenti dell'ufficio tecnico (Mappa carichi, Progettazione LPS…), in sola consultazione:\n${LINK}\nScrivi il tuo nome e la password visitatori: ${salvata}`;
  return <div className="space-y-3 rounded-lg border-[0.8px] border-bordo-scheda p-4">
    <p className="font-semibold">Visitatori di OBO Hub (sola consultazione)</p>
    <p className="text-xs text-muted-foreground">Per esterni (es. sales promoter): entrano in OBO Hub con il loro nome e questa password, senza account né Authenticator. Vedono tutte le app tranne Admin (Mappa carichi in sola lettura, Progettazione LPS senza salvare progetti nel cloud).</p>
    <p className="text-sm">Stato: <b>{impostata === null ? "…" : impostata ? "password impostata, accesso visitatori aperto" : "nessuna password, accesso visitatori chiuso"}</b></p>
    <p className="text-xs text-muted-foreground">Per sicurezza la password è salvata cifrata e non si può rileggere: se non la ricordi, impostane una nuova.</p>
    <Campo etichetta="Nuova password visitatori (almeno 8 caratteri)">
      <span className="flex gap-2"><input className={inputCls} type={mostra ? "text" : "password"} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /><Button type="button" variant="outline" size="icon" aria-label={mostra ? "Nascondi" : "Mostra"} onClick={() => setMostra(!mostra)}>{mostra ? <EyeOff /> : <Eye />}</Button></span>
    </Campo>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || pw.length < 8} onClick={() => void salva(pw)}><Save strokeWidth={1.5} />Imposta la nuova password</Button>
      <Button variant="outline" disabled={!salvata} onClick={() => { void navigator.clipboard.writeText(testo).then(() => setMsg("Messaggio per i visitatori copiato.")); }}><Copy />Copia link e password</Button>
      <Button variant="outline" disabled={busy || !impostata} onClick={() => void salva("")}>Chiudi l'accesso visitatori</Button>
    </div>
    <p className="break-all text-xs">Link visitatori: <a className="text-primary underline" href={LINK} target="_blank" rel="noreferrer">{LINK}</a></p>
    {msg && <p role="status" className="text-sm">{msg}</p>}
  </div>;
}
