-- SQL 24 · Richieste di accesso anche per le app nuove di OBO Hub (06/12/2026)
-- Prima la richiesta accettava solo lps, mappa, prodotti, zavorra, torrette: per Conversione SPD (e le app future)
-- rispondeva «App sconosciuta». Ora vale qualsiasi identificativo di app scritto come in hub/config.js
-- (lettere minuscole, cifre, trattino basso). Non tocca nessuna richiesta già fatta. Si può rieseguire.
-- Da eseguire nello SQL Editor di Supabase dopo SQL 21 (richieste-app.sql). Controllo finale in fondo.

-- il vecchio vincolo con l'elenco fisso lascia il posto a un controllo sul formato (le righe esistenti lo rispettano)
ALTER TABLE public.richieste_app DROP CONSTRAINT IF EXISTS richieste_app_app_check;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'richieste_app_app_formato') THEN
    ALTER TABLE public.richieste_app ADD CONSTRAINT richieste_app_app_formato CHECK (app ~ '^[a-z][a-z0-9_]{1,30}$');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.richiedi_app(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  io public.accessi_profili;
  a text := lower(coalesce(p->>'app', ''));
  m text := left(coalesce(p->>'motivo', ''), 1000);
  gia public.richieste_app;
  nuova uuid;
BEGIN
  SELECT * INTO io FROM public.accessi_profili WHERE utente = auth.uid() AND stato = 'attivo';
  IF NOT FOUND THEN RETURN jsonb_build_object('errore', 'Account non attivo.'); END IF;
  IF a !~ '^[a-z][a-z0-9_]{1,30}$' OR a IN ('admin', 'manutenzione', 'progetti') THEN RETURN jsonb_build_object('errore', 'App sconosciuta.'); END IF;
  SELECT * INTO gia FROM public.richieste_app WHERE utente = io.utente AND app = a AND stato = 'in_attesa' ORDER BY creata_il DESC LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('id', gia.id, 'gia', true, 'creata_il', gia.creata_il); END IF;
  IF (SELECT count(*) FROM public.richieste_app WHERE utente = io.utente AND creata_il > now() - interval '1 day') >= 10 THEN
    RETURN jsonb_build_object('errore', 'Troppe richieste oggi: riprova domani.');
  END IF;
  INSERT INTO public.richieste_app (utente, email, nome, app, motivo) VALUES (io.utente, io.email, io.nome, a, m) RETURNING id INTO nuova;
  INSERT INTO public.registro_accessi (utente, email, evento, dettagli) VALUES (io.utente, io.email, 'richiesta_app', jsonb_build_object('app', a));
  RETURN jsonb_build_object('id', nuova, 'gia', false);
END $$;
REVOKE ALL ON FUNCTION public.richiedi_app(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.richiedi_app(jsonb) TO authenticated;

-- controllo finale: deve restituire una riga con tutti "ok"
SELECT
  CASE WHEN NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'richieste_app_app_check') THEN 'ok' ELSE 'ANCORA IL VECCHIO ELENCO' END AS vecchio_vincolo,
  CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'richieste_app_app_formato') THEN 'ok' ELSE 'MANCA' END AS nuovo_vincolo,
  CASE WHEN pg_get_functiondef('public.richiedi_app(jsonb)'::regprocedure) LIKE '%a-z0-9_%' THEN 'ok' ELSE 'VECCHIA' END AS funzione;
