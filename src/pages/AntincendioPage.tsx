/**
 * App Antincendio di OBO Hub (Marco 14/12/2026): per ora il sopralluogo, uguale a quello di Progettazione LPS
 * (foto con tipo, didascalia e nota scritta o dettata, appunti, messaggi vocali, anche senza rete), con i tipi di foto
 * dell'antincendio. Si salva nello stesso progetto (stesso numero CRM delle altre app), in `esteso.antincendio`.
 */
import { CATEGORIE_ANTINCENDIO, PaginaSopralluogo } from "@/pages/SopralluogoPage";

export function AntincendioPage() {
  return <PaginaSopralluogo chiave="antincendio" titolo="Antincendio – Sopralluogo" categorie={CATEGORIE_ANTINCENDIO} conNuovoProgetto
    esempioDidascalia="Cosa si vede (es. passaggio cavi solaio piano 1, parete REI 120)"
    esempioNota="Nota (es. attraversamento da sigillare, misure del foro, tipo di parete)"
    esempioAppunti="Compartimenti, classi di resistenza al fuoco, accessi, cose da chiedere al cliente…" />;
}
