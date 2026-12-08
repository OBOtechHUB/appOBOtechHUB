-- SQL 27 – Sorveglianza degli accessi (Marco 08/12/2026)
-- La pagina di accesso di OBO Hub scrive ogni accesso NON riuscito (email e motivo, mai la password) nella tabella
-- tentativi_accesso; ogni mattina il controllo automatico «Sorveglianza accessi» (GitHub, con la chiave di servizio
-- custodita nei segreti) legge solo i numeri e, se sono troppi, apre una segnalazione. Gli admin vedono i dettagli.
-- Idempotente: si può eseguire più volte. Non cancella nessun dato.

create table if not exists public.tentativi_accesso (
  id      bigint generated always as identity primary key,
  email   text not null default '',
  motivo  text not null default '',
  quando  timestamptz not null default now()
);
create index if not exists tentativi_accesso_quando on public.tentativi_accesso (quando desc);
alter table public.tentativi_accesso enable row level security;
revoke all on public.tentativi_accesso from anon, authenticated;
grant select on public.tentativi_accesso to authenticated;
drop policy if exists "tentativi_admin" on public.tentativi_accesso;
create policy "tentativi_admin" on public.tentativi_accesso for select to authenticated using (public.e_admin());

-- scrittura dalla pagina di accesso (anche senza aver fatto l'accesso): solo email e motivo, testi accorciati,
-- al massimo 60 righe al minuto in tutto (chi prova a riempire la tabella viene ignorato)
create or replace function public.registra_tentativo_fallito(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.tentativi_accesso where quando > now() - interval '1 minute') >= 60 then return; end if;
  insert into public.tentativi_accesso (email, motivo)
  values (lower(left(coalesce(p->>'email', ''), 120)), left(coalesce(p->>'motivo', ''), 80));
end; $$;
revoke all on function public.registra_tentativo_fallito(jsonb) from public;
grant execute on function public.registra_tentativo_fallito(jsonb) to anon, authenticated;

-- riepilogo delle ultime 24 ore, solo numeri (nessuna email): lo legge solo il controllo automatico (service_role)
create or replace function public.riepilogo_sicurezza(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tentativi_falliti_24h', (select count(*) from public.tentativi_accesso where quando > now() - interval '24 hours'),
    'email_con_5_falliti', (select count(*) from (select email from public.tentativi_accesso where quando > now() - interval '24 hours' group by email having count(*) >= 5) x),
    'email_diverse_fallite', (select count(distinct email) from public.tentativi_accesso where quando > now() - interval '24 hours'),
    'accessi_riusciti_24h', (select count(*) from public.registro_accessi where evento = 'accesso' and quando > now() - interval '24 hours')
  );
$$;
revoke all on function public.riepilogo_sicurezza(jsonb) from public, anon, authenticated;
grant execute on function public.riepilogo_sicurezza(jsonb) to service_role;

-- Controllo finale: deve restituire 3 righe «ok»
select 'tabella tentativi_accesso' as cosa, case when to_regclass('public.tentativi_accesso') is not null then 'ok' else 'MANCA' end as esito
union all
select 'funzione registra_tentativo_fallito', case when exists (select 1 from pg_proc where proname = 'registra_tentativo_fallito') then 'ok' else 'MANCA' end
union all
select 'funzione riepilogo_sicurezza', case when exists (select 1 from pg_proc where proname = 'riepilogo_sicurezza') then 'ok' else 'MANCA' end;
