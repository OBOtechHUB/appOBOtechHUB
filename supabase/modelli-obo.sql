-- =====================================================================
-- SQL 33 – Modelli 3D OBO: chiave dei file cifrati (22/12/2026)
-- Si esegue una volta in Supabase → SQL Editor. Si può rieseguire.
-- Sul sito stanno solo file cifrati (AES-256-GCM). La chiave sta in questa tabella, che nessuno può leggere direttamente:
-- la consegna solo la funzione chiave_modelli_obo() a chi è abilitato a «Staffaggi e antisismico» (o è amministratore) ed è
-- entrato con la verifica in due passaggi. Ogni consegna è annotata nel registro. Niente viene cancellato.
-- ATTENZIONE: nel repository la chiave NON c'è (segnaposto): il file con la chiave vera lo riceve solo Marco.
-- =====================================================================

create table if not exists public.modelli_obo_chiave (
  versione int primary key,
  chiave text not null check (char_length(chiave) = 44),
  creata_il timestamptz not null default now()
);
create table if not exists public.modelli_obo_accessi (
  id bigserial primary key,
  utente uuid not null,
  quando timestamptz not null default now()
);
create index if not exists modelli_obo_accessi_q on public.modelli_obo_accessi(quando desc);
alter table public.modelli_obo_chiave enable row level security;
alter table public.modelli_obo_accessi enable row level security;
revoke all on public.modelli_obo_chiave, public.modelli_obo_accessi from public, anon, authenticated;
revoke all on sequence public.modelli_obo_accessi_id_seq from public, anon, authenticated;
grant select on public.modelli_obo_accessi to authenticated;
drop policy if exists "modelli_accessi_admin" on public.modelli_obo_accessi;
create policy "modelli_accessi_admin" on public.modelli_obo_accessi for select to authenticated using (public.e_admin());

insert into public.modelli_obo_chiave(versione, chiave) values (1, '__CHIAVE__') on conflict (versione) do nothing;

create or replace function public.chiave_modelli_obo() returns text
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if auth.uid() is null or not public.utente_abilitato() then raise exception 'non abilitato' using errcode = '42501'; end if;
  if not public.e_admin() and not exists (select 1 from public.accessi_profili where utente = auth.uid() and 'app_staffaggi' = any(sezioni)) then
    raise exception 'non abilitato' using errcode = '42501';
  end if;
  select chiave into k from public.modelli_obo_chiave order by versione desc limit 1;
  insert into public.modelli_obo_accessi(utente) values (auth.uid());
  return k;
end $$;
revoke all on function public.chiave_modelli_obo() from public, anon;
grant execute on function public.chiave_modelli_obo() to authenticated;

-- controllo finale: chiave = 1, lettura_diretta = false, funzione_anonimi = false
select (select count(*) from public.modelli_obo_chiave) as chiave,
       has_table_privilege('authenticated', 'public.modelli_obo_chiave', 'select') as lettura_diretta,
       has_function_privilege('anon', 'public.chiave_modelli_obo()', 'execute') as funzione_anonimi;
