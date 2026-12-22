-- SQL 34 – OBO Hub (22/12/2026)
-- Chiude l'avviso di sicurezza «Function Search Path Mutable» sulle due funzioni che proteggono gli storici
-- di Nota spese e Progetti in area. Non cambia e non cancella nessun dato. Si può eseguire più volte.
do $$
begin
  if to_regprocedure('public.app_ns_blocca_modifiche()') is not null then
    alter function public.app_ns_blocca_modifiche() set search_path = '';
  end if;
  if to_regprocedure('public.app_pa_blocca_modifiche()') is not null then
    alter function public.app_pa_blocca_modifiche() set search_path = '';
  end if;
end $$;

-- controllo finale: due righe, tutte e due con «a posto»
select proname as funzione, case when proconfig::text like '%search_path=%' then 'a posto' else 'DA CONTROLLARE' end as esito
from pg_proc where proname in ('app_ns_blocca_modifiche', 'app_pa_blocca_modifiche') order by 1;
