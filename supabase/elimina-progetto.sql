-- SQL 26 – Eliminare un progetto insieme ai suoi file (Marco 08/12/2026)
-- Chi ha creato il progetto può eliminarlo da Progettazione LPS o dalla pagina Progetti di OBO Hub:
-- prima si cancellano DEFINITIVAMENTE dallo Storage i file del progetto (documentazione e foto del sopralluogo,
-- caricati da lui o dai colleghi con cui l'aveva condiviso), poi il progetto (che, come oggi, resta nell'archivio
-- degli admin: trigger archivia_progetto). Ogni eliminazione resta scritta nel registro progetti_eliminazioni.
-- Idempotente: si può eseguire più volte. Non cancella nessun dato.

-- 1) chi ha creato il progetto (funzione sicura: la tabella si legge con i permessi del proprietario)
create or replace function public.proprietario_progetto(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.progetti x where x.id = p and x.utente = auth.uid());
$$;
revoke all on function public.proprietario_progetto(uuid) from public, anon;
grant execute on function public.proprietario_progetto(uuid) to authenticated;

-- 2) elenco dei file del progetto in tutti gli archivi (anche quelli caricati dai colleghi), solo per chi l'ha creato
create or replace function public.file_del_progetto(p jsonb) returns table (bucket text, nome text, byte bigint)
language plpgsql stable security definer set search_path = public, storage as $$
declare v uuid;
begin
  begin v := (p->>'progetto')::uuid; exception when others then raise exception 'progetto non valido'; end;
  if v is null or not public.proprietario_progetto(v) then raise exception 'solo chi ha creato il progetto può eliminarlo'; end if;
  return query
    select o.bucket_id::text, o.name::text, coalesce((o.metadata->>'size')::bigint, 0)
    from storage.objects o
    where o.bucket_id in ('documentazione-progetti', 'sopralluoghi')
      and (storage.foldername(o.name))[2] = v::text;
end; $$;
revoke all on function public.file_del_progetto(jsonb) from public, anon;
grant execute on function public.file_del_progetto(jsonb) to authenticated;

-- 3) chi ha creato il progetto può cancellare dallo Storage i file del progetto (anche quelli dei colleghi)
drop policy if exists "file_progetto_cancella_proprietario" on storage.objects;
create policy "file_progetto_cancella_proprietario" on storage.objects for delete to authenticated
  using (bucket_id in ('documentazione-progetti', 'sopralluoghi')
    and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
    and public.proprietario_progetto(((storage.foldername(name))[2])::uuid));

-- 4) registro delle eliminazioni (solo aggiunta; lo leggono gli admin)
create table if not exists public.progetti_eliminazioni (
  id          bigint generated always as identity primary key,
  progetto    uuid not null,
  codice      text not null default '',
  nome        text not null default '',
  utente      uuid not null default auth.uid(),
  email       text not null default '',
  file        integer not null default 0,
  byte        bigint not null default 0,
  eliminato_il timestamptz not null default now()
);
alter table public.progetti_eliminazioni enable row level security;
revoke all on public.progetti_eliminazioni from anon, authenticated;
grant select on public.progetti_eliminazioni to authenticated;
drop policy if exists "eliminazioni_admin" on public.progetti_eliminazioni;
create policy "eliminazioni_admin" on public.progetti_eliminazioni for select to authenticated using (public.admin_abilitato());

create or replace function public.registra_eliminazione_progetto(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid; r record;
begin
  begin v := (p->>'progetto')::uuid; exception when others then raise exception 'progetto non valido'; end;
  select x.codice, x.nome into r from public.progetti x where x.id = v and x.utente = auth.uid();
  if not found then raise exception 'solo chi ha creato il progetto può eliminarlo'; end if;
  insert into public.progetti_eliminazioni (progetto, codice, nome, utente, email, file, byte)
  values (v, coalesce(r.codice, ''), coalesce(r.nome, ''), auth.uid(), coalesce(auth.jwt()->>'email', ''),
          greatest(0, coalesce((p->>'file')::int, 0)), greatest(0, coalesce((p->>'byte')::bigint, 0)));
end; $$;
revoke all on function public.registra_eliminazione_progetto(jsonb) from public, anon;
grant execute on function public.registra_eliminazione_progetto(jsonb) to authenticated;

-- Controllo finale: deve restituire 3 righe «ok»
select 'funzione file_del_progetto' as cosa, case when exists (select 1 from pg_proc where proname = 'file_del_progetto') then 'ok' else 'MANCA' end as esito
union all
select 'regola di cancellazione dei file', case when exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'file_progetto_cancella_proprietario') then 'ok' else 'MANCA' end
union all
select 'registro progetti_eliminazioni', case when to_regclass('public.progetti_eliminazioni') is not null then 'ok' else 'MANCA' end;
