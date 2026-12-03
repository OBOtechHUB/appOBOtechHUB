-- =====================================================================
-- 23) Conversione esterna dei DWG troppo pesanti per il browser
-- Da eseguire una volta nell'editor SQL di Supabase (si può rieseguire), dopo il 15 e il 16.
--
-- Il lettore DWG del browser non va oltre 4 GB di memoria: una pianta da 93 MB non si apre.
-- Con questo SQL chi lavora su un progetto può chiedere la conversione di un DWG già caricato in
-- «Documentazione del progetto». La richiesta finisce nella tabella conversioni_dwg; un computer di GitHub
-- (workflow «Conversione DWG» del repository appOBOtechHUB) legge il DWG, tiene solo linee, blocchi e testi
-- e salva accanto all'originale un DXF leggero compresso. L'originale non viene toccato. Niente si cancella.
--
-- Per far partire subito la conversione (altrimenti parte entro un'ora) serve nel Vault un token di GitHub:
--   select vault.create_secret('<token GitHub con permesso Actions: scrittura sul repository appOBOtechHUB>', 'github_converti_dwg');
-- =====================================================================

create table if not exists public.conversioni_dwg (
  id uuid primary key default gen_random_uuid(),
  utente uuid not null,
  progetto uuid not null,
  percorso text not null,           -- percorso del DWG nello spazio documentazione-progetti
  parti integer,                    -- numero di pezzi se il file è stato caricato a pezzi
  stato text not null default 'in_attesa' check (stato in ('in_attesa', 'in_corso', 'fatto', 'errore')),
  messaggio text,                   -- cosa è stato tenuto, oppure perché non è riuscita
  risultato text,                   -- percorso del DXF leggero compresso (.dxf.gz)
  dimensione bigint,                -- byte del risultato
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);
create index if not exists conversioni_dwg_stato on public.conversioni_dwg (stato, creato_il);
create index if not exists conversioni_dwg_progetto on public.conversioni_dwg (progetto);

alter table public.conversioni_dwg enable row level security;
revoke all on public.conversioni_dwg from anon, authenticated;
grant select on public.conversioni_dwg to authenticated;
-- il computer di conversione (chiave segreta) legge la coda e segna l'esito: niente inserimenti, niente cancellazioni
grant select, update on public.conversioni_dwg to service_role;

-- la vede chi lavora sul progetto (proprietario e colleghi con condivisione attiva) e l'amministratore;
-- nessuna regola di inserimento, modifica o cancellazione: si chiede solo con la funzione qui sotto
drop policy if exists "conversioni_dwg_lettura" on public.conversioni_dwg;
create policy "conversioni_dwg_lettura" on public.conversioni_dwg for select to authenticated
  using (utente = (select auth.uid()) or public.puo_lavorare(progetto) or public.e_admin());

-- Chiede la conversione: p = { "progetto": "<id>", "percorso": "<percorso del DWG>", "parti": <numero o null> }
create or replace function public.chiedi_conversione_dwg(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  io uuid := auth.uid();
  prog uuid;
  perc text := btrim(coalesce(p ->> 'percorso', ''));
  np integer;
  r public.conversioni_dwg;
  token text;
  avviata boolean := false;
begin
  if io is null then raise exception 'accesso scaduto'; end if;
  begin prog := (p ->> 'progetto')::uuid; exception when others then raise exception 'progetto non valido'; end;
  if not public.puo_lavorare(prog) then raise exception 'progetto non disponibile'; end if;
  -- il file deve stare nella cartella di quel progetto: <utente>/<progetto>/<nome>.dwg
  if perc !~* ('^[0-9a-f-]{36}/' || prog::text || '/[^/]+\.dwg$') or length(perc) > 400 then raise exception 'documento non valido'; end if;
  begin np := nullif(p ->> 'parti', '')::integer; exception when others then np := null; end;
  if np is not null and (np < 2 or np > 20) then raise exception 'documento non valido'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documentazione-progetti'
                 and o.name = case when np is null then perc else perc || '.parte-001' end) then
    raise exception 'documento non trovato';
  end if;

  -- una sola conversione per documento: se c'è già (in attesa, in corso o fatta) si restituisce quella
  select * into r from public.conversioni_dwg c where c.percorso = perc and c.stato in ('in_attesa', 'in_corso', 'fatto')
    order by c.creato_il desc limit 1;
  if not found then
    if (select count(*) from public.conversioni_dwg c where c.utente = io and c.creato_il > now() - interval '1 day') >= 20 then
      raise exception 'troppe conversioni chieste oggi: riprova domani';
    end if;
    insert into public.conversioni_dwg (utente, progetto, percorso, parti) values (io, prog, perc, np) returning * into r;
  end if;

  -- avvio immediato del workflow di GitHub, se nel Vault c'è il token (altrimenti il workflow passa da solo ogni ora)
  if r.stato = 'in_attesa' then
    begin
      execute 'select decrypted_secret from vault.decrypted_secrets where name = ''github_converti_dwg'' limit 1' into token;
      if token is not null and token <> '' then
        execute 'select net.http_post(url := $1, headers := $2, body := $3)'
          using 'https://api.github.com/repos/OBOtechHUB/appOBOtechHUB/actions/workflows/converti-dwg.yml/dispatches',
                jsonb_build_object('Authorization', 'Bearer ' || token, 'Accept', 'application/vnd.github+json',
                                   'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'obo-hub', 'Content-Type', 'application/json'),
                jsonb_build_object('ref', 'main');
        avviata := true;
      end if;
    exception when others then avviata := false; end;
  end if;

  return jsonb_build_object('id', r.id, 'stato', r.stato, 'messaggio', r.messaggio, 'risultato', r.risultato,
                            'dimensione', r.dimensione, 'creato_il', r.creato_il, 'avviata', avviata);
end $$;
revoke all on function public.chiedi_conversione_dwg(jsonb) from public, anon;
grant execute on function public.chiedi_conversione_dwg(jsonb) to authenticated;

-- Controllo finale: deve rispondere «fatto»
select case when to_regclass('public.conversioni_dwg') is not null
             and to_regprocedure('public.chiedi_conversione_dwg(jsonb)') is not null then 'fatto' else 'DA ESEGUIRE' end as sql_23_conversioni_dwg,
       (select count(*) from public.conversioni_dwg) as richieste,
       case when exists (select 1 from pg_extension where extname = 'pg_net') then 'sì' else 'no (parte entro un''ora)' end as avvio_immediato_possibile;
