-- SQL 25 – Togliere il permesso TRUNCATE (svuotare una tabella) ai ruoli del sito (Marco 08/12/2026).
-- Il controllo-sicurezza.sql l'ha trovato su 14 tabelle per il ruolo anon. Dal sito non si può usare, ma TRUNCATE
-- passa sopra le regole RLS: per sicurezza si toglie ad anon e authenticated su tutte le tabelle di public.
-- Non tocca nessun dato. Idempotente: si può rieseguire.

do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('revoke truncate on table public.%I from anon, authenticated', t.relname);
  end loop;
end $$;

-- anche per le tabelle create in futuro
alter default privileges in schema public revoke truncate on tables from anon, authenticated;

-- Controllo finale: deve restituire zero righe
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type = 'TRUNCATE'
order by 1, 2;
