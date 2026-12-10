# Progettazione LPS – istruzioni per Claude (leggere prima di ogni modifica)

App di progettazione della protezione contro i fulmini (CEI EN IEC 62305:2026-10 e Guida CEI 81-29) di OBO Hub. Vite + React + TanStack Router, solo browser, dati su Supabase (RLS). Proprietario: Marco Lo Vetere (OBO Italia). Rispondere sempre in **italiano**, in modo semplice. Vedi anche `AGENTS.md` (convenzioni del codice).

## Regole che non si discutono (Marco)
- **Non cancellare mai nulla**: né dati, né accessi, né registri, né storici, né revisioni. Si integra, non si toglie. Negli SQL niente `delete`/`drop`/`truncate` su dati degli utenti.
- L'admin non modifica né cancella i progetti degli utenti.
- **Mai chiavi segrete** (`sb_secret…`) né password nel repository; solo la chiave pubblica.
- **Mai nel repository**: PDF delle norme (stanno solo nel progetto claude.ai e nello scratchpad), PDF/DWG OBO riservati, dati dei clienti. Non copiare testo o figure delle norme: solo valori, verifiche e riferimenti, con parole nostre. Il certificato TNE NG/NSG non si riproduce. Niente video o foto di terzi. I disegni 2D OBO si possono copiare.
- "Integra sempre su app": ogni calcolo o foglio fatto a parte va messo anche nell'app.

## Come si lavora e si pubblica
- Lavorare su un **ramo**, push, attendere il controllo `prova-ramo.yml` (test, tipi, build, prova della build nel browser): `gh run list -R OBOtechHUB/appOBOtechHUB -b <ramo>`. Solo se è verde: `git checkout main && git merge --ff-only <ramo> && git push`.
- `pubblica.yml` (su main) ripete test, controllo dei tipi, build e `scripts/prova-build.mjs` (apre le pagine principali della build in Chromium con le chiamate esterne bloccate): se qualcosa fallisce non pubblica.
- Test in locale: `bun test` sui file di `src/calcoli/…` (alcuni usano librerie disponibili solo in CI).
- Percorsi dei file di `public/` sempre con `risorsa()` di `src/lib/base.ts`.
- **Librerie e avvisi di sicurezza**: dall'ambiente di lavoro di Claude `bun install` non riesce (non si raggiunge `cdn.sheetjs.com`, libreria xlsx), quindi `bun.lock` si rigenera con il workflow `sicurezza-librerie.yml` (a mano, o spingendo il ramo `sicurezza-librerie` con il file del workflow cambiato): installa, mostra `bun audit` e salva `package.json`/`bun.lock` sullo stesso ramo, mai su main. Le correzioni di sicurezza delle librerie indirette si fissano in `overrides` di `package.json` (stessa versione maggiore); niente `bun update` generale (cambia decine di librerie dell'interfaccia). Dopo il salvataggio del workflow serve un altro push sul ramo per far girare `prova-ramo.yml`. Al 10/12/2026: da 32 a 20 avvisi, nessuno critico; restano strumenti di sviluppo (eslint, vite fissato a 8.1.5, esbuild di drizzle-kit) e zod 3.

## Database (Supabase, progetto `qzfosidvjsyivaibnadf`)
- Le modifiche sono file `supabase/<nome>.sql` che **Marco esegue a mano** nel SQL Editor: mandargli sempre il file, idempotente, con controllo finale. Numerarli nel recap (oggi fino a SQL 29: 21 `richieste-app.sql`, 22 `ordine-app.sql`, 23 `conversioni-dwg.sql`, 25 `permessi-truncate.sql`, 26 `elimina-progetto.sql`, 27 `sorveglianza-accessi.sql`, 28 `funzioni-chiuse.sql`, 29 `sicurezza-mappa.sql`). Con il plugin Supabase collegato (dal 10/12/2026) Claude può **leggere** il database per i controlli; le modifiche restano file SQL eseguiti da Marco.
- **DWG pesanti**: il lettore DWG del browser non supera 4 GB di memoria (una pianta da 93 MB non si apre). Conversione esterna: richiesta nella tabella `conversioni_dwg` (SQL 23) → workflow `converti-dwg.yml` (LibreDWG compilato sul computer di GitHub, `scripts/converti-dwg.ts`, `src/calcoli/importazione/dxfLeggero.ts`) → DXF leggero `.dxf.gz` accanto all'originale; in app `src/lib/conversioneDwg.ts` e pulsante «Converti» in Documentazione. Serve il segreto GitHub `SUPABASE_SERVICE_KEY` (mai nel repository); nel registro delle run mai nomi di file.
- Provare ogni SQL su Postgres locale **con `set role authenticated`** e l'utente simulato, non da superutente (guasto del 25/11: policy con subquery su una tabella revocata agli utenti; risolto con funzione security definer).

## Versioni CAD e istruzioni
- Ad ogni modifica di `public/cad/LPS.lsp` o delle istruzioni: aggiornare `src/calcoli/cad/versioni.ts` (`LSP_VERSIONE`, `ISTRUZIONI` rev/data), rigenerare i documenti e copiarli in `public/istruzioni/`. LPS.lsp è in latin-1.

## Specifiche di calcolo
- Ad ogni modifica che cambia i risultati di un progetto già salvato (regole di calcolo, valori di norma, codici in distinta): aggiungere una voce in fondo a `src/calcoli/progetto/specifiche.ts`. All'apertura di un progetto più vecchio l'app chiede se ricalcolarlo (`AvvisoSpecifiche.tsx`). I codici OBO vanno prima controllati sul catalogo obo.it (`prodotti/dati/prodotti.json` del repo hub).

## Dati dei prodotti = tabella condivisa
- «Progettazione LPS – Dati dei prodotti» (Claude Sheets, https://claude.ai/artifact/QDXAYX97kboG2L9bsTMWJF): fogli dei dati Aste, Tetto piano, Falde, Calate, isCon, isCon cavi, isCon accessori, isFang zavorra (più Regole di posa, Codici da verificare, Documenti e norme: domande e cose che mancano, non entrano nell'app da sole). I dati usati dall'app stanno in `src/dati/tabella/prodotti-lps.json` (letti da `asteCatalogo.ts`, `proponiCaptazione.ts`, `iscon.ts` – ISCON.codici, ACCESSORI, COMPONENTI_ISCON) e `src/dati/captazione/blocchiTreppiede.json`: non modificarli a mano, si cambia la tabella.
- «Aggiorna l'LPS dalla tabella» (a mano o con l'attività pianificata giornaliera): leggere gli otto fogli dei dati con il connettore Claude Docs (`readCells`), salvarli in un JSON `{ "<foglio>": <lettura> }`, `bun scripts/tabella-lps.ts importa-json <file> --prova`, poi senza `--prova`; se cambiano codici o regole voce in `specifiche.ts`; ramo + `prova-ramo.yml` verde + merge su main. Righe «DA CONTROLLARE» = non pubblicare e spiegare. `esporta <cartella>` rifà i fogli dai dati.

## Uniformità (regola di Marco, 29/11/2026: «non te lo devo dire sempre»)
- Un elemento che compare in più punti o in più app deve essere uguale dappertutto. Prima di farne uno nuovo cercare quello comune e usarlo; se lo si cambia, cambiarlo nello stesso lavoro in tutte le app (anche nel repo hub `obotechhub.github.io`).
- Elementi comuni: **menu laterale** (`src/components/menu/MenuLaterale.tsx` + `menu-laterale.css`, file CSS identico a `comune/menu-laterale.css` del repo hub, usato dalla Mappa carichi con `comune/menu-laterale.js`: se cambi uno, cambia l'altro), codice articolo «ART. 5403352» con copia e anteprima (`src/components/prodotti/CodiceObo.tsx`, stili `.cod*` in `styles.css`; nel hub `comune/codice.js` e `CodicePill` di Torrette): mai un codice articolo scritto a mano con `font-mono`; numeri che scorrono ed elenchi animati (`src/components/Numero.tsx`, `src/lib/animazioni.ts`); schede a passi (`NastroSchede`); campi numerici (`CampoNumero`); nomi delle persone (`src/lib/nomi.ts`).

## Niente animazioni (regola di Marco, 03/12/2026)
- Nelle app non ci sono animazioni né transizioni (spente in `src/lib/animazioni.ts`, `EntrataPagina.tsx`, `__root.tsx` e in fondo a `styles.css`); tolte anche sigla d'apertura e saluto (escono subito nei file del repo hub). Non aggiungerne di nuove. Le icone di Tema, Testo, Lingua, Esci stanno solo in alto a destra (pannelli comuni), non nel menu laterale.

## Novità e recap
- Nuova voce in cima a `public/novita.json` (id `AAAA-MM-GG-lps-N`) solo per modifiche che gli utenti notano. **Niente novità per modifiche solo grafiche** (eventualmente in `grafica_non_mostrata`) né per Amministrazione, visitatori o funzioni solo admin.
- Dopo ogni modifica aggiornare il recap `claude/recap-obo-hub.md` nel progetto claude.ai "OBOtechHUB".
- **Presentazione delle novità (regola di Marco, 10/12/2026)**: ogni volta che si aggiunge una voce a `public/novita.json`, aggiornare nello stesso lavoro anche la presentazione «Progettazione LPS – Novità» (Claude Slides, https://claude.ai/artifact/Qp22ZHWsjYmxuHpmnkxRic): aggiungere o aggiornare la slide dell'area interessata (`project/slides/<id>.html` + `order` in `project/deck.json`), con una schermata vera dell'app presa dal browser di Marco quando la novità si vede; mai immagini di terzi, mai numeri non verificati. A inizio mese nuovo cambiare titolo e copertina. **Lo fa sempre Claude, senza chiedere (Marco 10/12/2026: «fallo sempre te»)**: rifare la proposta o i calcoli nel progetto di esempio «Nuovo progettoEsempio slide - impianto complesso» quando i numeri delle slide non tornano più, rifare le schermate, poi riguardare a schermo ogni slide cambiata (testo o immagine fuori dal margine, slide mezze vuote) e correggerle prima di dire che è finito.
