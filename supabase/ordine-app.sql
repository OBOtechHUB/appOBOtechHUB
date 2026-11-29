-- SQL 22 · Ordine delle app nella pagina iniziale di OBO Hub (Amministrazione → Impostazioni → Ordine delle app).
-- L'ordine sta in impostazioni_admin, chiave 'ordine_app' (JSON: ["progetti","lps","mappa",…]), che solo gli admin
-- possono leggere e scrivere. Questa funzione lo rende leggibile a OBO Hub per tutti (anche visitatori e prima
-- dell'accesso): restituisce solo l'elenco degli identificativi delle app, nient'altro.
-- Da eseguire una volta nell'editor SQL di Supabase; si può rieseguire. Non modifica né cancella dati.
CREATE OR REPLACE FUNCTION public.ordine_app() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v text; j jsonb;
BEGIN
  SELECT valore INTO v FROM public.impostazioni_admin WHERE chiave = 'ordine_app';
  IF v IS NULL OR v !~ '^\s*\[' THEN RETURN '[]'::jsonb; END IF;
  BEGIN j := v::jsonb; EXCEPTION WHEN others THEN RETURN '[]'::jsonb; END;
  -- solo testi corti: identificativi delle app
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY n) FROM jsonb_array_elements(j) WITH ORDINALITY AS t(x, n)
                   WHERE jsonb_typeof(x) = 'string' AND length(x #>> '{}') BETWEEN 1 AND 40), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.ordine_app() FROM public;
GRANT EXECUTE ON FUNCTION public.ordine_app() TO anon, authenticated;

-- Controllo finale: deve rispondere «fatto» e mostrare l'ordine salvato ([] = ordine predefinito)
SELECT CASE WHEN to_regprocedure('public.ordine_app()') IS NOT NULL THEN 'fatto' ELSE 'DA ESEGUIRE' END AS sql_22_ordine_app,
       public.ordine_app() AS ordine_salvato;
