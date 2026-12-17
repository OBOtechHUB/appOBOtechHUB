/**
 * Specifiche di calcolo dell'app: ogni voce è un aggiornamento che può cambiare i risultati di un progetto già salvato
 * (regole di calcolo, valori di norma, codici in distinta). Quando si apre un progetto calcolato con specifiche più
 * vecchie compare l'avviso «Vuoi ricalcolarlo?» (src/components/AvvisoSpecifiche.tsx).
 * AD OGNI MODIFICA DEI CALCOLI O DEI CODICI: aggiungere una voce IN FONDO (id = data + numero, mai cambiare quelli vecchi).
 */
export interface Specifica { id: string; data: string; titolo: string; cosa: string; riguarda: ("edificio" | "antenne")[] }

export const SPECIFICHE: Specifica[] = [
  { id: "2026-11-25-1", data: "25/11/2026", titolo: "Rischio secondo la Guida CEI 81-29", cosa: "Rischio per le persone e per i servizi verificati separatamente, valori di perdita della guida italiana.", riguarda: ["edificio"] },
  { id: "2026-11-26-1", data: "26/11/2026", titolo: "isCon con i dati OBO", cosa: "Distanze equivalenti, classi di corrente e regole di posa dal manuale OBO; fine del cavo e collegamenti al palo ricalcolati.", riguarda: ["edificio", "antenne"] },
  { id: "2026-11-27-1", data: "27/11/2026", titolo: "Antenne: nuove avvertenze di norma", cosa: "Fulmini laterali oltre 60 m, condizione di validità di kc con più calate, correzione per l'altitudine.", riguarda: ["antenne"] },
  { id: "2026-11-27-2", data: "27/11/2026", titolo: "Controllo del progetto", cosa: "Edifici oltre 60 m e dispersori aggiuntivi dell'anello di terra.", riguarda: ["edificio"] },
  { id: "2026-11-27-3", data: "27/11/2026", titolo: "Codici isCon in distinta", cosa: "Cavo al metro o in bobina, elemento di collegamento e supporto secondo la versione, Pro+ con il codice a catalogo.", riguarda: ["edificio", "antenne"] },
  { id: "2026-11-27-4", data: "27/11/2026", titolo: "Aste proposte sui modelli 3D importati", cosa: "«Suggerisci aste» non mette più un'asta per ogni cornicione o balcone: le piccole sporgenze basse restano segnalate. Le proposte già accettate non cambiano.", riguarda: ["edificio"] },
  { id: "2026-11-28-1", data: "28/11/2026", titolo: "Antenne: cavo isCon lungo quanto ammesso", cosa: "Con la soluzione scelta (numero di calate e versione) il cavo isCon si usa per tutta la lunghezza ammessa e finisce il più in basso possibile; prima finiva subito sotto l'antenna più bassa. Cambiano lunghezza del cavo, distanza di separazione e metri in distinta. Il cavo corto resta scegliendo «Cavo corto».", riguarda: ["antenne"] },
  { id: "2026-12-03-1", data: "03/12/2026", titolo: "Regole di posa dell'ufficio tecnico (questionario)", cosa: "Nella proposta mista le aste sugli spigoli sono rientrate di 1 m dal bordo (prima 0,5 m); niente calate lungo le facciate vetrate; la maglia dei tetti piani si può orientare secondo campate o travi. Le proposte già accettate non cambiano finché non si chiede una nuova proposta.", riguarda: ["edificio"] },
  { id: "2026-12-04-1", data: "04/12/2026", titolo: "Modelli 3D importati: niente captazione sulle parti basse", cosa: "Nella proposta automatica le parti del modello più basse di 3 m (o di un quarto dell'altezza dell'edificio: piazzali, rampe, basamenti) non sono più trattate come coperture, e le calate seguono il perimetro dell'edificio vero. Le proposte già accettate non cambiano finché non si chiede una nuova proposta.", riguarda: ["edificio"] },
  { id: "2026-12-04-2", data: "04/12/2026", titolo: "Importazione delle piante: muri e facciate non sono impianti", cosa: "Importando una pianta CAD, i contorni chiusi sui layer di muri, facciate continue, strutture, scale e serramenti dentro un corpo non diventano più impianti sul tetto. Vale per le importazioni nuove: i modelli già importati non cambiano.", riguarda: ["edificio"] },
  { id: "2026-12-04-3", data: "04/12/2026", titolo: "Impianti sul tetto: la maglia gira attorno", cosa: "Nella proposta automatica gli impianti sul tetto (UTA, macchine) e i lucernari non ricevono più una maglia propria: la maglia del tetto si interrompe a 0,5 m da loro e un anello sul tetto li circonda; se sporgono dalla sfera la proposta mette le aste. Le parti escluse dalla proposta in Edificio 3D non ricevono né maglia né aste né calate.", riguarda: ["edificio"] },
  { id: "2026-12-05-1", data: "05/12/2026", titolo: "Impianti sul tetto: anello sulla forma vera", cosa: "L'anello di captazione attorno agli impianti sul tetto segue la loro forma reale (allargata di 0,5 m) invece del rettangolo che li contiene, e la maglia si interrompe con precisione al bordo della fascia. Per impianti rettangolari non cambia nulla.", riguarda: ["edificio"] },
  { id: "2026-12-05-2", data: "05/12/2026", titolo: "Maglia fuori dai volumi più alti", cosa: "Nella proposta automatica la maglia di una copertura non passa più dentro un corpo più alto che ci sta sopra (per esempio il volume alto trovato dalle sezioni): i tratti dentro la sua impronta si tolgono.", riguarda: ["edificio"] },
  { id: "2026-12-10-1", data: "10/12/2026", titolo: "Proposta mista: tondo solo dove serve, aste sul resto", cosa: "Nella proposta «Mista: maglia + aste dove serve» il tondo non si posa più sulle coperture più basse che la sfera rotolante non raggiunge perché riparate dalle parti più alte con la loro captazione (resta sul bordo esterno, dove si attaccano le calate). Se una copertura bassa resta esposta solo per una piccola parte, al posto della maglia vengono proposte le aste. Con «Solo maglia» la maglia resta dappertutto.", riguarda: ["edificio"] },
  { id: "2026-12-10-2", data: "10/12/2026", titolo: "Modelli 3D: proposta verificata sul modello vero", cosa: "Con un modello 3D importato (IFC, glTF, OBJ) la proposta automatica viene verificata sul modello vero, lo stesso di «Calcola sfera», e non più solo sulle coperture piane riconosciute: l'esito della proposta è quello che si ritrova dopo averla accettata. Dove la maglia non basta vengono proposte aste a catalogo; le piccole sporgenze sotto la soglia scelta restano segnalate.", riguarda: ["edificio"] },
  { id: "2026-12-10-3", data: "10/12/2026", titolo: "Proposta: aste a catalogo solo dove serve", cosa: "Nella proposta automatica le aste sono quelle a catalogo ammesse in «Aste proposte: altezza massima a catalogo» (non più tutte da 1,5 m) e vanno solo dove né la sfera né la maglia proteggono: niente aste sui tetti già coperti dalla maglia. Il numero di aste diminuisce.", riguarda: ["edificio"] },
  { id: "2026-12-15-1", data: "15/12/2026", titolo: "Distinta: ci sono anche le aste", cosa: "La distinta della proposta di captazione non riportava le aste che la proposta stessa metteva (10 aste nel riepilogo e nessuna riga in distinta). Ora ogni asta proposta compare in distinta con il suo codice; le aste a catalogo senza codice nella tabella dei prodotti compaiono senza codice, con un avviso. Il resto della proposta non cambia.", riguarda: ["edificio"] },
  { id: "2026-12-17-1", data: "17/12/2026", titolo: "Distinta: codici delle aste a parete da 1,0, 2,0 e 2,5 m", cosa: "Le aste a parete da 1,0 m (5401771), 2,0 m (5401836) e 2,5 m (5401852) sono ora in tabella con il loro codice OBO, stessa serie delle aste da 1,5 e 3,0 m: in distinta compaiono con il codice e senza l'avviso «codice da verificare». Il resto della proposta non cambia.", riguarda: ["edificio"] },
];

export const SPECIFICA_ATTUALE = SPECIFICHE[SPECIFICHE.length - 1]!.id;

/** Aggiornamenti arrivati dopo le specifiche indicate (id sconosciuto o vuoto = progetto precedente a tutte), per il tipo di progetto. */
export function specificheDopo(calcolato: string | undefined | null, tipologia?: "edificio" | "antenne"): Specifica[] {
  const i = SPECIFICHE.findIndex((s) => s.id === calcolato);
  return SPECIFICHE.slice(i + 1).filter((s) => !tipologia || s.riguarda.includes(tipologia));
}

/** true se all'apertura va chiesto se ricalcolare: ci sono aggiornamenti dopo quelli del progetto e non è già stato scelto «Lascia com'è» per l'ultimo. */
export function daChiedere(sp: { calcolato?: string; rimandato?: string } | undefined, tipologia?: "edificio" | "antenne"): boolean {
  if (sp?.calcolato === SPECIFICA_ATTUALE || sp?.rimandato === SPECIFICA_ATTUALE) return false;
  return specificheDopo(sp?.calcolato, tipologia).length > 0;
}
