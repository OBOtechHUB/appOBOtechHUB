-- SQL 30 – File rimasti dei progetti eliminati (Marco 13/12/2026)
-- Dall'SQL 26 (08/12/2026) chi elimina un progetto ne cancella anche i file. I progetti eliminati PRIMA hanno
-- lasciato i loro documenti nello spazio dei file (13/12/2026: 4 progetti, 509 MB, spazio oltre il limite del piano).
-- Con questo SQL l'app chiede a chi aveva creato il progetto di cancellare quei file ogni volta che apre «I miei
-- progetti», finché ci sono; l'amministratore con Authenticator vede e può cancellare quelli di tutti.
-- Riguarda solo i file di progetti che NON esistono più tra i progetti attivi: i dati del progetto restano in archivio.
-- Non cancella nulla da solo: aggiunge due funzioni, una regola e usa il registro progetti_eliminazioni dell'SQL 26.
-- Idempotente: si può eseguire più volte.

-- 1) chi può cancellare i file rimasti di un progetto eliminato: chi l'aveva creato, oppure l'amministratore
create or replace function public.puo_cancellare_file_eliminato(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.progetti x where x.id = p)
     and (public.admin_abilitato()
          or exists (select 1 from public.progetti_archivio a where a.id = p and a.utente = auth.uid()));
$$;
revoke all on function public.puo_cancellare_file_eliminato(uuid) from public, anon;
grant execute on function public.puo_cancellare_file_eliminato(uuid) to authenticated;

-- 2) elenco dei file rimasti: i propri per tutti, quelli di tutti per l'amministratore
create or replace function public.file_progetti_eliminati(p jsonb) returns table
  (progetto uuid, nome text, codice text, di text, eliminato_il timestamptz, mio boolean, bucket text, file text, byte bigint)
language plpgsql stable security definer set search_path = public, storage as $$
declare adm boolean := public.admin_abilitato();
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  return query
    select f.prj, coalesce(a.nome, ''), coalesce(a.codice, ''), coalesce(a.email, ''), a.eliminato_il,
           coalesce(a.utente = auth.uid(), false), f.bucket_id, f.name, f.byte
    from (
      select ((storage.foldername(o.name))[2])::uuid as prj, o.bucket_id::text as bucket_id, o.name::text as name,
             coalesce((o.metadata->>'size')::bigint, 0) as byte
      from storage.objects o
      where o.bucket_id in ('documentazione-progetti', 'sopralluoghi')
        and (storage.foldername(o.name))[2] ~ '^[0-9a-f-]{36}$'
    ) f
    left join lateral (
      select x.nome, x.codice, x.email, x.utente, x.eliminato_il from public.progetti_archivio x
      where x.id = f.prj order by x.eliminato_il desc nulls last limit 1
    ) a on true
    where not exists (select 1 from public.progetti g where g.id = f.prj)
      and (adm or a.utente = auth.uid());
end; $$;
revoke all on function public.file_progetti_eliminati(jsonb) from public, anon;
grant execute on function public.file_progetti_eliminati(jsonb) to authenticated;

-- 3) regola: quei file si possono cancellare dallo Storage (si aggiunge a quella dell'SQL 26, che resta)
drop policy if exists "file_progetto_eliminato_cancella" on storage.objects;
create policy "file_progetto_eliminato_cancella" on storage.objects for delete to authenticated
  using (bucket_id in ('documentazione-progetti', 'sopralluoghi')
    and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
    and public.puo_cancellare_file_eliminato(((storage.foldername(name))[2])::uuid));

-- 3b) per cancellarli lo Storage deve anche poterli leggere: chi aveva creato il progetto non li vedeva più
--     (la regola di lettura vale solo per i progetti attivi)
drop policy if exists "file_progetto_eliminato_lettura" on storage.objects;
create policy "file_progetto_eliminato_lettura" on storage.objects for select to authenticated
  using (bucket_id in ('documentazione-progetti', 'sopralluoghi')
    and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
    and public.puo_cancellare_file_eliminato(((storage.foldername(name))[2])::uuid));

-- 4) ogni pulizia resta scritta nel registro delle eliminazioni (SQL 26), con chi l'ha fatta
create or replace function public.registra_pulizia_file_eliminati(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid; r record;
begin
  begin v := (p->>'progetto')::uuid; exception when others then raise exception 'progetto non valido'; end;
  if v is null or not public.puo_cancellare_file_eliminato(v) then raise exception 'non autorizzato'; end if;
  select x.codice, x.nome into r from public.progetti_archivio x where x.id = v order by x.eliminato_il desc nulls last limit 1;
  insert into public.progetti_eliminazioni (progetto, codice, nome, utente, email, file, byte)
  values (v, coalesce(r.codice, ''), left('File rimasti: ' || coalesce(r.nome, ''), 300), auth.uid(), coalesce(auth.jwt()->>'email', ''),
          greatest(0, coalesce((p->>'file')::int, 0)), greatest(0, coalesce((p->>'byte')::bigint, 0)));
end; $$;
revoke all on function public.registra_pulizia_file_eliminati(jsonb) from public, anon;
grant execute on function public.registra_pulizia_file_eliminati(jsonb) to authenticated;

-- Controllo finale: 4 righe «ok», poi quanti file rimasti ci sono oggi
select 'funzione file_progetti_eliminati' as cosa, case when exists (select 1 from pg_proc where proname = 'file_progetti_eliminati') then 'ok' else 'MANCA' end as esito
union all
select 'regola file_progetto_eliminato_cancella', case when exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'file_progetto_eliminato_cancella') then 'ok' else 'MANCA' end
union all
select 'regola file_progetto_eliminato_lettura', case when exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'file_progetto_eliminato_lettura') then 'ok' else 'MANCA' end
union all
select 'registro della pulizia', case when exists (select 1 from pg_proc where proname = 'registra_pulizia_file_eliminati') then 'ok' else 'MANCA' end
union all
select 'file rimasti di progetti eliminati', count(*)::text || ' file, ' || round(coalesce(sum((o.metadata->>'size')::bigint), 0) / 1048576.0)::text || ' MB'
from storage.objects o
where o.bucket_id in ('documentazione-progetti', 'sopralluoghi') and (storage.foldername(o.name))[2] ~ '^[0-9a-f-]{36}$'
  and not exists (select 1 from public.progetti g where g.id::text = (storage.foldername(o.name))[2]);
