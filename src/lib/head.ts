/** `app`: nome dell'app nel titolo della scheda (Antincendio vive in questo sito ma è un'app a sé di OBO Hub) */
export function paginaHead(titolo: string, descrizione: string, app = "Progettazione LPS") {
  return { meta: [{ title: `${titolo} – ${app}` }, { name: "description", content: descrizione }, { property: "og:title", content: `${titolo} – ${app}` }, { property: "og:description", content: descrizione }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] };
}