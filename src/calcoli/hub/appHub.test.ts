import { describe, expect, it } from "vitest";
import { appDaConfig, APP_HUB_RISERVA, conSezione, perTutti } from "./appHub";

describe("app di OBO Hub per l'Amministrazione", () => {
  it("ricava la sezione dalla regola dell'app, anche per un'app nuova", () => {
    const l = appDaConfig([
      { id: "nuova", nome: "App nuova", abilitataSe: (s: string[]) => s.includes("app_nuova") },
      { id: "aperta", nome: "Per tutti", abilitataSe: () => true },
      { id: "strana", nome: "Sezione dichiarata", sezione: "app_altro", abilitataSe: (s: string[]) => s.includes("app_altro") },
      { id: "admin", nome: "Amministrazione", soloAdmin: true },
    ]);
    expect(l.map((a) => [a.id, a.sezione])).toEqual([["nuova", "app_nuova"], ["aperta", null], ["strana", "app_altro"], ["admin", null]]);
    expect(conSezione(l).map((a) => a.id)).toEqual(["nuova", "strana"]);
    expect(perTutti(l).map((a) => a.id)).toEqual(["aperta"]);
  });
  it("l'elenco di riserva ha le app di oggi con le loro sezioni", () => {
    expect(conSezione(APP_HUB_RISERVA).map((a) => a.sezione)).toEqual(["app_mappa", "app_prodotti", "app_torrette", "app_zavorra", "app_spd"]);
    expect(perTutti(APP_HUB_RISERVA).map((a) => a.id)).toEqual(["progetti"]);
  });
});
