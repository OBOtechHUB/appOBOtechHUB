// Errore separato da leggiDwg.ts: così chi importa lo riconosce anche quando il lettore è sostituito nei test.
/**
 * Il lettore DWG del browser si è fermato (memoria finita: «Aborted()», «out of memory»…). Il file va convertito
 * fuori dal browser (conversione esterna, `dwgLeggeroAutomatico`): chi importa lo fa da solo (Marco 04/12/2026,
 * pianta da meno di 40 MB che dava «Aborted(). Build with -sASSERTIONS for more info.»).
 */
export class DwgTroppoPesante extends Error {
  constructor(file: File) {
    super(`Questo DWG è troppo pesante per essere letto nel browser (${Math.round(file.size / 1048576)} MB). Caricalo in Dati edificio → «Documentazione del progetto» e premi «Converti»: quando è pronto, «Usa per l'edificio» apre la versione leggera. In alternativa, nel CAD salva solo la pianta che serve in un file nuovo con il comando MBLOCCO (WBLOCK).`);
    this.name = "DwgTroppoPesante";
  }
}
