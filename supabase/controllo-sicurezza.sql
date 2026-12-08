-- Controllo di sicurezza del database (Marco 08/12/2026). SOLO LETTURA: non cambia niente, si può rieseguire quando si vuole.
-- Si esegue nel SQL Editor di Supabase. Ogni riga del risultato è una cosa da guardare; nessuna riga = tutto a posto.

with
-- 1. tabelle dello schema public senza RLS: chiunque abbia la chiave pubblica potrebbe leggerle o scriverle
senza_rls as (
  select 'Tabella senza RLS' as problema, c.relname::text as oggetto,
         'attivare la RLS (alter table … enable row level security) e scrivere le policy' as cosa_fare
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
),
-- 2. RLS attiva ma nessuna policy: la tabella è chiusa a tutti (va bene solo se è voluto)
rls_senza_policy as (
  select 'RLS senza policy (tabella chiusa)', c.relname::text, 'controllare che sia voluto'
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
    and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
),
-- 3. permessi di scrittura dati al ruolo anon (visitatore non collegato)
scrittura_anon as (
  select 'Il ruolo anon può scrivere', table_name::text || ' (' || string_agg(privilege_type, ', ') || ')',
         'togliere i permessi di scrittura ad anon se non servono (revoke insert, update, delete … from anon)'
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
  group by table_name
),
-- 4. policy che lasciano passare tutti (using true) per anon o public
policy_aperte as (
  select 'Policy aperta a tutti', c.relname::text || ' – ' || p.polname,
         'controllare che la tabella possa davvero essere letta/scritta da chiunque'
  from pg_policy p join pg_class c on c.oid = p.polrelid join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and (pg_get_expr(p.polqual, p.polrelid) = 'true' or pg_get_expr(p.polwithcheck, p.polrelid) = 'true')
    and (p.polroles = '{0}' or exists (select 1 from pg_roles r where r.oid = any (p.polroles) and r.rolname = 'anon'))
),
-- 5. funzioni security definer senza search_path fisso (rischio di dirottamento)
funzioni_definer as (
  select 'Funzione security definer senza search_path', p.proname::text,
         'aggiungere set search_path = public alla funzione'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s like 'search_path=%')
)
select * from senza_rls
union all select * from rls_senza_policy
union all select * from scrittura_anon
union all select * from policy_aperte
union all select * from funzioni_definer
order by 1, 2;
