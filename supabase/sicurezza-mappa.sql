-- SQL 29 – Mappa carichi e Amministrazione: sessioni, password e regole dell'admin (Marco 10/12/2026, controllo completo)
-- 1) Sessioni della Mappa legate all'account: durano 7 giorni (12 ore per i visitatori senza account) e smettono
--    di valere appena l'account viene sospeso. Le sessioni vecchie vengono chiuse (segnate, non cancellate).
-- 2) Password: quella dei visitatori si salva cifrata (non si può più rileggere, solo reimpostare, minimo 8 caratteri);
--    le due del vecchio accesso (admin_pw, guest_pw), che non servono più, vengono svuotate; il database non manda
--    più nessuna password al browser.
-- 3) Tentativi sbagliati dei visitatori contati per nome (8 in 10 minuti) oltre che in totale (40 in 10 minuti).
-- 4) Le regole di scrittura dell'admin chiedono anche il codice Authenticator.
-- 5) Regole più veloci e un indice che mancava.
-- Idempotente: si può eseguire più volte. Non cancella progetti, persone, registri o storici.
-- Dopo l'esecuzione chi è nella Mappa rientra da solo passando da OBO Hub; i visitatori rimettono nome e password.

-- ───────────── 1) sessioni ─────────────
alter table public.app_sessions add column if not exists utente uuid;
alter table public.app_sessions add column if not exists chiusa_il timestamptz;
create index if not exists app_sessions_utente_idx on public.app_sessions (utente);

create or replace function public._new_session(p_name text, p_role text) returns text
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  insert into public.app_sessions(name, role, utente) values (p_name, p_role, auth.uid()) returning token into t;
  perform public._log_access(p_name, p_role, true);
  return t::text;
end $$;

create or replace function public._sess(p_token text) returns public.app_sessions
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions;
begin
  begin
    select * into s from public.app_sessions x
     where x.token = p_token::uuid and x.chiusa_il is null
       and x.created_at > now() - case when x.utente is null then interval '12 hours' else interval '7 days' end;
  exception when others then s := null;
  end;
  if s.token is null then raise exception 'SESSIONE_SCADUTA'; end if;
  -- senza account valgono solo le sessioni dei visitatori
  if s.utente is null and s.role <> 'visitor' then raise exception 'SESSIONE_SCADUTA'; end if;
  -- account sospeso o tolto: la sessione non vale più
  if s.utente is not null and not exists (select 1 from public.accessi_profili a where a.utente = s.utente and a.stato = 'attivo') then
    raise exception 'SESSIONE_SCADUTA';
  end if;
  return s;
end $$;

create or replace function public.app_logout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  begin update public.app_sessions set chiusa_il = now() where token = (p->>'token')::uuid and chiusa_il is null; exception when others then null; end;
  return '{}'::jsonb;
end $$;

-- le sessioni vecchie o senza account si chiudono (restano nella tabella)
update public.app_sessions set chiusa_il = now()
 where chiusa_il is null and (created_at < now() - interval '7 days' or utente is null);

-- ───────────── 2) password ─────────────
-- visitatori: da testo leggibile a forma cifrata (la password resta la stessa finché non la cambi)
update public.app_settings set value = extensions.crypt(value, extensions.gen_salt('bf', 10))
 where key = 'visitor_pw' and coalesce(value, '') <> '' and value !~ '^\$2[aby]\$';
-- vecchio accesso Admin/Guest (non esiste più dal passaggio a OBO Hub)
update public.app_settings set value = '' where key in ('admin_pw', 'guest_pw') and coalesce(value, '') <> '';

create or replace function public.app_login_visitatore(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare vn text := left(btrim(coalesce(p->>'name', '')), 60); pw text := coalesce(p->>'pw', ''); atteso text; chiave text;
begin
  if length(vn) < 2 then return jsonb_build_object('error', 'Scrivi il tuo nome (almeno 2 caratteri).'); end if;
  chiave := 'visitatore:' || lower(vn);
  perform public._throttle(chiave);
  if (select count(*) from public.app_attempts t where t.k = 'visitatore' and at > now() - interval '10 minutes') >= 40 then
    raise exception 'TROPPI_TENTATIVI';
  end if;
  select value into atteso from public.app_settings where key = 'visitor_pw';
  if coalesce(atteso, '') = '' then return jsonb_build_object('error', 'Accesso visitatori non attivo.'); end if;
  if atteso !~ '^\$2[aby]\$' or extensions.crypt(pw, atteso) <> atteso then
    insert into public.app_attempts(k) values ('visitatore'), (chiave);
    return jsonb_build_object('error', 'Password visitatori errata.');
  end if;
  return jsonb_build_object('token', public._new_session(vn, 'visitor'), 'name', vn, 'role', 'visitor');
end $$;

-- Amministrazione: imposta la password dei visitatori (vuota = accesso visitatori chiuso)
create or replace function public.mappa_imposta_password_visitatori(pw text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.admin_abilitato() then raise exception 'NON_AUTORIZZATO'; end if;
  if coalesce(pw, '') <> '' and length(pw) < 8 then raise exception 'La password visitatori deve avere almeno 8 caratteri.'; end if;
  insert into public.app_settings(key, value)
  values ('visitor_pw', case when coalesce(pw, '') = '' then '' else extensions.crypt(pw, extensions.gen_salt('bf', 10)) end)
  on conflict (key) do update set value = excluded.value;
  -- chi era dentro con la vecchia password deve rientrare
  update public.app_sessions set chiusa_il = now() where role = 'visitor' and chiusa_il is null;
end $$;

-- Amministrazione: dice solo se la password c'è («impostata»), non la restituisce più
create or replace function public.mappa_password_visitatori() returns text
language sql stable security definer set search_path = public as $$
  select case when public.e_admin() and coalesce((select value from public.app_settings where key = 'visitor_pw'), '') <> ''
              then 'impostata' else '' end;
$$;

-- Mappa: il vecchio modulo delle password ora può solo reimpostare quella dei visitatori
create or replace function public.app_set_passwords(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; v text := coalesce(p->>'visitor', '');
begin
  s := public._sess(p->>'token');
  if s.role <> 'admin' then raise exception 'NON_AUTORIZZATO'; end if;
  if v <> '' then
    if length(v) < 8 then return jsonb_build_object('error', 'La password Visitatore deve avere almeno 8 caratteri.'); end if;
    update public.app_settings set value = extensions.crypt(v, extensions.gen_salt('bf', 10)) where key = 'visitor_pw';
    update public.app_sessions set chiusa_il = now() where role = 'visitor' and chiusa_il is null;
  end if;
  return '{}'::jsonb;
end $$;

-- Mappa: lo stato non contiene più nessuna password
create or replace function public.app_state(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.app_sessions; out jsonb;
begin
  s := public._sess(p->>'token');
  perform public._log_access(s.name, s.role, false);
  out := jsonb_build_object(
    'role', s.role, 'name', s.name,
    'people',   (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'is_admin', is_admin, 'is_visitor', is_visitor) order by name), '[]'::jsonb) from public.app_people),
    'projects', (select coalesce(jsonb_agg(public._proj_json(r) order by r.updated_at, r.id), '[]'::jsonb) from public.app_projects r));
  if s.role = 'admin' then
    out := out || jsonb_build_object('secrets', jsonb_build_object('admin', '', 'guest', '', 'visitor', '', 'personal', '{}'::jsonb));
  end if;
  return out;
end $$;

-- ───────────── 4) regole di scrittura dell'admin: serve anche il codice Authenticator ─────────────
alter policy "profili_admin"        on public.accessi_profili    using (public.admin_abilitato()) with check (public.admin_abilitato());
alter policy "impostazioni_admin"   on public.impostazioni_admin using (public.admin_abilitato()) with check (public.admin_abilitato());
alter policy "richieste_admin"      on public.richieste_accesso  using (public.admin_abilitato()) with check (public.admin_abilitato());
alter policy "richieste_app_admin"  on public.richieste_app      using (public.admin_abilitato()) with check (public.admin_abilitato());
alter policy "errori_admin_risolto" on public.errori_app         using (public.admin_abilitato()) with check (public.admin_abilitato());

-- ───────────── 5) regole più veloci (l'utente si calcola una volta sola, non per ogni riga) ─────────────
alter policy "profilo_letto" on public.accessi_profili using ((utente = (select auth.uid())) or public.e_admin());
alter policy "richieste_app_proprie" on public.richieste_app using ((utente = (select auth.uid())) or public.e_admin());
alter policy "leggi propri calcoli" on public.calcoli_zavorra
  using ((user_id = (select auth.uid())) or public.e_admin() or ((progetto_lps is not null) and public.puo_lavorare(progetto_lps)));
alter policy "modifica propri calcoli" on public.calcoli_zavorra
  using ((user_id = (select auth.uid())) or ((progetto_lps is not null) and public.puo_lavorare(progetto_lps)))
  with check ((user_id = (select auth.uid())) or ((progetto_lps is not null) and public.puo_lavorare(progetto_lps)));
alter policy "inserisci propri calcoli" on public.calcoli_zavorra
  with check ((user_id = (select auth.uid())) and ((progetto_lps is null) or public.puo_lavorare(progetto_lps)));
alter policy "soluzioni lettura" on public.progetti_soluzioni
  using ((utente = (select auth.uid())) or public.e_admin() or ((progetto is not null) and public.puo_lavorare(progetto)));
alter policy "soluzioni modifica" on public.progetti_soluzioni
  using ((utente = (select auth.uid())) or ((progetto is not null) and public.puo_lavorare(progetto)))
  with check ((utente = (select auth.uid())) or ((progetto is not null) and public.puo_lavorare(progetto)));
alter policy "soluzioni inserimento" on public.progetti_soluzioni
  with check ((utente = (select auth.uid())) and public.utente_abilitato() and ((progetto is null) or public.puo_lavorare(progetto)));
create index if not exists progetti_condivisioni_utente_idx on public.progetti_condivisioni (utente);

-- Controllo finale: deve restituire una sola riga «tutto a posto»
select 'PASSWORD ANCORA LEGGIBILE' as problema, key as dove from public.app_settings
 where (key = 'visitor_pw' and coalesce(value, '') <> '' and value !~ '^\$2[aby]\$') or (key in ('admin_pw', 'guest_pw') and coalesce(value, '') <> '')
union all
select 'SESSIONE VECCHIA ANCORA APERTA', count(*)::text from public.app_sessions
 where chiusa_il is null and (created_at < now() - interval '7 days' or (utente is null and role <> 'visitor')) having count(*) > 0
union all
select 'REGOLA ADMIN SENZA AUTHENTICATOR', tablename || ' «' || policyname || '»' from pg_policies
 where schemaname = 'public' and policyname in ('profili_admin', 'impostazioni_admin', 'richieste_admin', 'richieste_app_admin', 'errori_admin_risolto')
   and qual not like '%admin_abilitato%'
union all
select 'tutto a posto', 'sessioni legate all''account, password cifrate, regole dell''admin con Authenticator'
order by 1;
