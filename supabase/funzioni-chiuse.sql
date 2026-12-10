-- SQL 28 – Chiudere le funzioni del database che non servono a chi non ha fatto l'accesso (Marco 10/12/2026)
-- Dal Security Advisor di Supabase: 84 funzioni «security definer» si potevano chiamare anche senza accesso (ruolo anon).
-- Le funzioni della Mappa carichi (app_…) restano aperte, perché i visitatori le usano senza account e ognuna
-- controlla da sola il codice d'accesso; restano aperte anche quelle usate dalla pagina di accesso e dalle pagine
-- del hub (stato_manutenzione, segnala_errore, registra_tentativo_fallito, e_admin, ordine_app…).
-- Qui si chiudono a chi non ha fatto l'accesso le 22 funzioni usate solo da Progettazione LPS e dall'Amministrazione
-- (sempre con l'accesso fatto) o solo dai trigger del database; gli utenti con l'accesso continuano a usarle.
-- Inoltre si fissa il «percorso di ricerca» delle 22 funzioni di servizio della Mappa carichi che non l'avevano.
-- Idempotente: si può eseguire più volte. Non tocca nessun dato.

-- 1) funzioni chiuse a chi non ha fatto l'accesso (restano per gli utenti con l'accesso e per il servizio)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      '_richieste_storia', 'admin_abilitato', 'archivia_progetto', 'condividi_progetto', 'condivisioni_progetto',
      'crea_copia_ora', 'crea_profilo_lps', 'elenco_copie', 'giorni_scadenza_password', 'modifica_calcolo_zavorra',
      'modifica_soluzione', 'password_scaduta_il', 'puo_lavorare', 'ripristina_progetto_da_copia', 'scarica_copia',
      'togli_condivisione', 'trasferisci_progetto', 'utente_abilitato', 'mappa_aggiungi_persona',
      'mappa_imposta_password_visitatori', 'mappa_password_visitatori', 'mappa_persone')
  loop
    execute format('revoke execute on function %s from public, anon', f.firma);
    execute format('grant execute on function %s to authenticated, service_role', f.firma);
  end loop;
end $$;

-- 2) percorso di ricerca fisso per le funzioni di servizio che non l'avevano (public + extensions, come le altre)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and (p.proname like '\_mc\_%' or p.proname in ('_crm_id', 'app_resoconto_html', 'app_riepilogo_html'))
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public, extensions, pg_temp', f.firma);
  end loop;
end $$;

-- Controllo finale: deve restituire una sola riga «tutto a posto»
select 'APERTA A CHI NON HA FATTO L''ACCESSO' as problema, p.oid::regprocedure::text as funzione
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in (
  '_richieste_storia', 'admin_abilitato', 'archivia_progetto', 'condividi_progetto', 'condivisioni_progetto',
  'crea_copia_ora', 'crea_profilo_lps', 'elenco_copie', 'giorni_scadenza_password', 'modifica_calcolo_zavorra',
  'modifica_soluzione', 'password_scaduta_il', 'puo_lavorare', 'ripristina_progetto_da_copia', 'scarica_copia',
  'togli_condivisione', 'trasferisci_progetto', 'utente_abilitato', 'mappa_aggiungi_persona',
  'mappa_imposta_password_visitatori', 'mappa_password_visitatori', 'mappa_persone')
  and has_function_privilege('anon', p.oid, 'execute')
union all
select 'PERCORSO NON FISSO', p.oid::regprocedure::text
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
  and (p.proname like '\_mc\_%' or p.proname in ('_crm_id', 'app_resoconto_html', 'app_riepilogo_html'))
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
union all
select 'MAPPA: ACCESSO VISITATORI CHIUSO PER ERRORE', 'app_login_visitatore'
where not exists (select 1 from pg_proc p where p.proname = 'app_login_visitatore' and has_function_privilege('anon', p.oid, 'execute'))
union all
select 'tutto a posto', '22 funzioni chiuse a chi non ha fatto l''accesso, percorso fisso per le funzioni di servizio'
order by 1;
