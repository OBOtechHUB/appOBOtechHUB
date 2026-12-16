-- =====================================================================
-- 31) Progetti visibili a tutti i colleghi (Marco 16/12/2026)
-- Da eseguire una volta nell'editor SQL di Supabase (si può rieseguire). Non cancella nulla.
--  - ogni utente abilitato può LEGGERE tutti i progetti (elenco e apertura in sola lettura);
--  - modificare resta del proprietario e di chi ha la condivisione attiva (nessuna regola di scrittura cambia);
--  - condividere, passare a un altro ed eliminare un progetto resta solo del proprietario (funzioni già esistenti).
-- =====================================================================

drop policy if exists "progetti_tutti_lettura" on public.progetti;
create policy "progetti_tutti_lettura" on public.progetti for select to authenticated
  using (public.utente_abilitato());

-- controllo: deve contare tutti i progetti, non solo i tuoi; modifica/elimina restano ai soli proprietari
select (select count(*) from public.progetti) as progetti_leggibili,
       (select count(*) from public.progetti where utente = auth.uid()) as miei,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'progetti' and policyname = 'progetti_tutti_lettura') as regola_presente;
