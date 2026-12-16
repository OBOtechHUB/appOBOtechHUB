/**
 * Progetti salvati: chiamate dirette a Supabase dal browser.
 * La sicurezza è garantita dalle regole RLS della tabella "progetti"
 * (tutti gli utenti abilitati vedono i progetti; li modifica solo chi li ha creato o chi li ha in condivisione).
 * Le funzioni mantengono la firma ({ data }) delle vecchie funzioni server.
 */
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { snapshotSchema } from "./statoProgetto";

const payload = z.object({ codice: z.string().max(100), nome: z.string().min(1).max(200), comune: z.string().max(200), dati: snapshotSchema });
const LIMITE = 60000000; // 60 MB di dati del progetto (prima 20)

export async function utenteId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Accesso richiesto.");
  return data.user.id;
}

export async function elencaProgetti({ data }: { data: { pagina?: number; cerca?: string } }) {
  const { pagina, cerca } = z.object({ pagina: z.number().int().nonnegative().default(0), cerca: z.string().max(80).default("") }).parse(data);
  const utente = await utenteId();
  // solo i propri progetti (l'amministratore vede quelli degli altri nella sezione Admin)
  let q = supabase.from("progetti").select("id,codice,nome,comune,data_creazione,data_modifica", { count: "exact" }).eq("utente", utente);
  // ricerca per numero CRM, nome o comune (come in tutte le app di OBO Hub)
  const t = cerca.replace(/[,()%*\\]/g, " ").trim();
  if (t) q = q.or(`codice.ilike.%${t}%,nome.ilike.%${t}%,comune.ilike.%${t}%`);
  const { data: righe, error, count } = await q.order("data_modifica", { ascending: false }).range(pagina * 20, pagina * 20 + 19);
  if (error) throw new Error("Impossibile leggere i progetti.");
  return { righe: righe ?? [], count: count ?? 0 };
}

// ---------- condivisione e passaggio (supabase/condivisione-progetti.sql) ----------
const rpc = (nome: string, args?: Record<string, unknown>) => (supabase.rpc as unknown as (n: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(nome, args);
const mancaSql = (m: string) => (/Could not find|does not exist/.test(m) ? "Condivisione non ancora attiva: eseguire supabase/condivisione-progetti.sql (SQL 15) in Supabase." : m);
export interface ProgettoCondiviso { id: string; codice: string; nome: string; comune: string; data_creazione: string; data_modifica: string; proprietario_email: string; proprietario_nome: string }
/** Progetti che altri hanno condiviso con me (vuoto se la funzione non è ancora installata). */
export async function progettiCondivisi(): Promise<ProgettoCondiviso[]> {
  const { data, error } = await rpc("progetti_condivisi_con_me");
  return error ? [] : ((data ?? []) as ProgettoCondiviso[]);
}
export interface ProgettoDiAltri { id: string; codice: string; nome: string; comune: string; data_modifica: string; proprietario_nome: string; proprietario_email: string }
/** Progetti dei colleghi che non sono né miei né condivisi con me: si vedono e si aprono in sola lettura (supabase/progetti-visibili-a-tutti.sql). */
export async function progettiDiAltri(): Promise<ProgettoDiAltri[]> {
  const { data, error } = await rpc("tutti_i_progetti");
  if (error) return [];
  return ((data ?? []) as (ProgettoDiAltri & { mio: boolean; condiviso: boolean })[]).filter((p) => !p.mio && !p.condiviso);
}
export interface Condivisione { utente: string; email: string; nome: string; attiva: boolean; aggiunta_il: string; proprietario: boolean }
export async function condivisioni(progetto: string): Promise<Condivisione[]> {
  const { data, error } = await rpc("condivisioni_progetto", { p_progetto: progetto });
  if (error) throw new Error(mancaSql(error.message));
  return (data ?? []) as Condivisione[];
}
export async function condividi(progetto: string, email: string): Promise<void> {
  const { error } = await rpc("condividi_progetto", { p_progetto: progetto, p_email: email });
  if (error) throw new Error(mancaSql(error.message));
}
export async function togliCondivisione(progetto: string, utente: string): Promise<void> {
  const { error } = await rpc("togli_condivisione", { p_progetto: progetto, p_utente: utente });
  if (error) throw new Error(mancaSql(error.message));
}
export async function trasferisci(progetto: string, email: string): Promise<void> {
  const { error } = await rpc("trasferisci_progetto", { p_progetto: progetto, p_email: email });
  if (error) throw new Error(mancaSql(error.message));
}

export async function leggiProgetto({ data }: { data: { id: string } }) {
  const { id } = z.object({ id: z.string().uuid() }).parse(data);
  await utenteId();
  const { data: progetto, error } = await supabase.from("progetti").select("*").eq("id", id).single();
  if (error) throw new Error("Progetto non disponibile.");
  return progetto;
}

export async function creaProgetto({ data }: { data: z.input<typeof payload> }) {
  const valori = payload.parse(data);
  const utente = await utenteId();
  if (JSON.stringify(valori.dati).length > LIMITE) throw new Error("Progetto troppo grande: usa file mesh separati.");
  const { data: progetto, error } = await supabase.from("progetti").insert({ ...valori, dati: valori.dati as Json, utente }).select().single();
  if (error) throw new Error("Creazione non riuscita.");
  return progetto;
}

export async function salvaProgetto({ data }: { data: z.input<typeof payload> & { id: string } }) {
  const letto = payload.extend({ id: z.string().uuid() }).safeParse(data);
  if (!letto.success) { const i = letto.error.issues[0]; throw new Error(`dati del progetto non validi (${i ? `${i.path.join(".")}: ${i.message}` : "controllo non superato"})`); }
  const { id, ...valori } = letto.data;
  await utenteId();
  const peso = JSON.stringify(valori.dati).length;
  if (peso > LIMITE) throw new Error(`progetto troppo grande (${Math.round(peso / 1e6)} MB, al massimo ${LIMITE / 1e6} MB): alleggerisci il modello importato`);
  const { data: progetto, error } = await supabase.from("progetti").update({ ...valori, dati: valori.dati as Json }).eq("id", id).select("id,data_modifica").single(); // proprietario o condivisione attiva (RLS)
  if (error) throw new Error(`il server non ha salvato (${error.message || error.code || "errore"})`);
  return progetto;
}

/** File del progetto negli archivi (documentazione e foto del sopralluogo, anche quelli dei colleghi): solo per chi l'ha creato (SQL 26). */
export type FileProgetto = { bucket: string; nome: string; byte: number };
type RpcLibero = { rpc: (f: string, a: { p: Record<string, unknown> }) => Promise<{ data: unknown; error: { message: string; code?: string } | null }> };
const manca26 = (e: { message: string; code?: string }) => e.code === "PGRST202" || /could not find|does not exist|schema cache/i.test(e.message);
export const MANCA_SQL_26 = "Eliminazione con i file non ancora attiva: eseguire supabase/elimina-progetto.sql (SQL 26) in Supabase.";

export async function fileDelProgetto(id: string): Promise<FileProgetto[]> {
  z.string().uuid().parse(id);
  const { data, error } = await (supabase as unknown as RpcLibero).rpc("file_del_progetto", { p: { progetto: id } });
  if (error) throw new Error(manca26(error) ? MANCA_SQL_26 : error.message);
  return ((data as FileProgetto[] | null) ?? []).map((f) => ({ bucket: f.bucket, nome: f.nome, byte: Number(f.byte) || 0 }));
}

/**
 * Elimina il progetto (solo chi l'ha creato, Marco 08/12/2026): prima cancella DEFINITIVAMENTE dallo Storage
 * tutti i suoi file, poi scrive il registro e infine toglie il progetto (che resta nell'archivio degli admin).
 * Se un file non si cancella, il progetto non viene toccato.
 */
export async function eliminaProgetto({ data }: { data: { id: string; avanzamento?: (fatti: number, totale: number) => void } }) {
  const { id } = z.object({ id: z.string().uuid() }).parse({ id: data.id });
  const utente = await utenteId();
  const file = await fileDelProgetto(id);
  const perArchivio = new Map<string, string[]>();
  for (const f of file) perArchivio.set(f.bucket, [...(perArchivio.get(f.bucket) ?? []), f.nome]);
  let fatti = 0;
  for (const [bucket, nomi] of perArchivio) {
    for (let i = 0; i < nomi.length; i += 100) {
      const blocco = nomi.slice(i, i + 100);
      const { data: tolti, error } = await supabase.storage.from(bucket).remove(blocco);
      if (error) throw new Error(`File non cancellati (${error.message}): il progetto non è stato eliminato.`);
      if ((tolti?.length ?? 0) < blocco.length) throw new Error(`Solo ${fatti + (tolti?.length ?? 0)} file su ${file.length} cancellati: il progetto non è stato eliminato. Riprova.`);
      fatti += blocco.length; data.avanzamento?.(fatti, file.length);
    }
  }
  const byte = file.reduce((s, f) => s + f.byte, 0);
  const reg = await (supabase as unknown as RpcLibero).rpc("registra_eliminazione_progetto", { p: { progetto: id, file: file.length, byte } });
  if (reg.error && !manca26(reg.error)) throw new Error(reg.error.message);
  const { error } = await supabase.from("progetti").delete().eq("id", id).eq("utente", utente);
  if (error) throw new Error("Eliminazione non riuscita.");
  return { ok: true, file: file.length, byte };
}

// ---------- file rimasti dei progetti eliminati (supabase/file-progetti-eliminati.sql, SQL 30) ----------
export type FileRimasti = { progetto: string; nome: string; codice: string; di: string; eliminatoIl: string | null; mio: boolean; file: { bucket: string; nome: string; byte: number }[]; byte: number };

/**
 * Documenti rimasti nello spazio dei file di progetti che non esistono più (eliminati prima dell'SQL 26): i propri,
 * e per l'amministratore quelli di tutti. Elenco vuoto se l'SQL 30 non è ancora stato eseguito.
 */
export async function fileProgettiEliminati(): Promise<FileRimasti[]> {
  const { data, error } = await (supabase as unknown as RpcLibero).rpc("file_progetti_eliminati", { p: {} });
  if (error) return [];
  const per = new Map<string, FileRimasti>();
  for (const r of ((data as { progetto: string; nome: string; codice: string; di: string; eliminato_il: string | null; mio: boolean; bucket: string; file: string; byte: number }[] | null) ?? [])) {
    const g = per.get(r.progetto) ?? { progetto: r.progetto, nome: r.nome, codice: r.codice, di: r.di, eliminatoIl: r.eliminato_il, mio: !!r.mio, file: [], byte: 0 };
    const b = Number(r.byte) || 0; g.file.push({ bucket: r.bucket, nome: r.file, byte: b }); g.byte += b; per.set(r.progetto, g);
  }
  return [...per.values()].sort((a, b) => b.byte - a.byte);
}

/** Cancella DEFINITIVAMENTE dallo Storage i file rimasti di un progetto eliminato e lo scrive nel registro delle eliminazioni. */
export async function eliminaFileRimasti(g: FileRimasti): Promise<{ file: number; byte: number }> {
  const perArchivio = new Map<string, string[]>();
  for (const f of g.file) perArchivio.set(f.bucket, [...(perArchivio.get(f.bucket) ?? []), f.nome]);
  let fatti = 0;
  for (const [bucket, nomi] of perArchivio) {
    for (let i = 0; i < nomi.length; i += 100) {
      const blocco = nomi.slice(i, i + 100);
      const { data: tolti, error } = await supabase.storage.from(bucket).remove(blocco);
      if (error) throw new Error(`File non cancellati (${error.message}).`);
      fatti += tolti?.length ?? 0;
      if ((tolti?.length ?? 0) < blocco.length) throw new Error(`Solo ${fatti} file su ${g.file.length} cancellati. Riprova.`);
    }
  }
  await (supabase as unknown as RpcLibero).rpc("registra_pulizia_file_eliminati", { p: { progetto: g.progetto, file: g.file.length, byte: g.byte } });
  return { file: g.file.length, byte: g.byte };
}

// ---------- archivio delle revisioni emesse (supabase/revisioni.sql) ----------
/** Copia della revisione emessa nell'archivio. Restituisce false se l'archivio non è ancora attivo. */
export async function archiviaRevisione(r: { progetto: string; rev: string; autore: string; descrizione: string; impronta: string; dati: unknown }): Promise<boolean> {
  const { error } = await supabase.from("progetti_revisioni").insert({ progetto: r.progetto, rev: r.rev, autore: r.autore, descrizione: r.descrizione, impronta: r.impronta, dati: r.dati as Json });
  if (!error) return true;
  if (error.code === "23505") return true; // già archiviata
  return false;
}
/** Copia archiviata di una revisione (null se assente o archivio non attivo). */
export async function leggiRevisione(progetto: string, rev: string): Promise<{ dati: unknown; data: string } | null> {
  const { data, error } = await supabase.from("progetti_revisioni").select("dati,data").eq("progetto", progetto).eq("rev", rev).maybeSingle();
  if (error || !data) return null;
  return { dati: data.dati, data: data.data };
}
