import { describe, expect, test } from "vitest";
import canaliJson from "../../../public/dati/obo-canali.json";
import tasselliJson from "../../../public/dati/obo-tasselli.json";
import supportiJson from "../../../public/dati/obo-supporti.json";
import { catalogoDaJson, conCodici, daOrdinare, supportiDaJson, trovaArticolo, trovaCanale, trovaTassello, SERIE_CANALI, type Canale, type CatalogoStaffaggi } from "./componenti";
import { MODELLI, distintaSistema } from "./sistemi";

const portacavi = { aggiornato: "2026-12-22", catalogo: [
  { codice: "1488321", nome: "Support clamp, with threaded rod seat", varianti: [{ codice: "1488329", tipo: "SCTR 4-10 M10" }] },
  { codice: "3141047", nome: "Threaded rod G 1000", varianti: [{ codice: "A1", tipo: "TR M10 1M G" }, { codice: "A2", tipo: "TR M12 1M G" }] },
  { codice: "x", nome: "Rail", varianti: [{ codice: "1122920", tipo: "MS4121P3000FS" }, { codice: "1122957", tipo: "MS4121P0800FS" }] },
  { codice: "y", nome: "Spacer", varianti: [{ codice: "7192503", tipo: "DSK 45 FT SO" }, { codice: "6416500", tipo: "DSK 45 FT" }] },
] };
const cat = { ...catalogoDaJson(portacavi), ...supportiDaJson(supportiJson), tasselli: tasselliJson.articoli } as CatalogoStaffaggi;

describe("catalogo OBO", () => {
  test("passerelle: tutte le serie con peso e portata; mai le varianti colorate", () => {
    const c = canaliJson.articoli as unknown as Canale[];
    for (const s of SERIE_CANALI) expect(c.some((x) => x.serie === s && x.finitura === "FS" && !x.variante && x.peso && Object.keys(x.carichi).length)).toBe(true);
    expect(trovaCanale({ serie: "RKSM", larghezza: 400, altezza: 60 }, "FS", c)).toMatchObject({ codice: "6047689", carichi: { "1.5": 1.35 } });
    expect(trovaCanale({ serie: "MKSU", larghezza: 400, altezza: 60 }, "A2", c)).toBeNull();
  });
  test("lunghezze dei profilati e delle mensole come a catalogo", () => {
    const L = (s: string, f: string) => cat.supporti!.filter((x) => x.serie === s && x.finitura === f).map((x) => x.lunghezza).sort((a, b) => a - b);
    expect(L("US5K", "FT")).toEqual([200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1500, 2000]);
    expect(L("US7K", "A4")).toEqual([300, 400, 600, 800, 1000, 1200, 2000]);
    expect(L("IS8K", "A2")).toEqual([]);
    expect(cat.mensole!.find((m) => m.serie === "AW 15" && m.lunghezza === 410 && m.finitura === "FT")).toMatchObject({ codice: "6420745", peso: 0.548 });
  });
  test("con passerelle FS supporti e mensole sono zincati a caldo", () => {
    const r = conCodici(distintaSistema(MODELLI.find((m) => m.id === "2")!.dati), "FS", cat), c = (x: string) => r.find((v) => v.ruolo === x)?.codiceObo;
    expect([c("supporto"), c("mensola"), c("distanziale"), c("tassello")]).toEqual(["6341551", "6420745", "6416500", null]);
  });
  test("GRM: larghezze, altezze, peso e portata dalla scheda", () => {
    const c = canaliJson.articoli as unknown as Canale[], h = [...new Set(c.filter((x) => x.serie === "GRM").map((x) => x.altezza))].sort((a, b) => a! - b!);
    expect(h).toEqual([35, 55, 105]);
    expect(trovaCanale({ serie: "GRM", larghezza: 300, altezza: 55 }, "FS", c)).toMatchObject({ codice: "6001448", peso: 1.923, carichi: { "1.5": 0.5 } });
    expect(trovaCanale({ serie: "GRM", larghezza: 200, altezza: 55 }, "FT", c)?.codice).toBe("6001420");
    expect(trovaCanale({ serie: "GRM", larghezza: 600, altezza: 35 }, "FS", c)).toBeNull();
  });
  test("tassello OBO: misura del calcolo, inox con i materiali inox, mai la versione corta né M8", () => {
    const t = (d: number, f: string) => trovaTassello(d, f, tasselliJson.articoli)?.codice ?? null;
    expect([t(10, "FS"), t(12, "FT"), t(16, "FS"), t(10, "A2"), t(12, "A4")]).toEqual(["3498912", "3498932", "3498950", "3498974", "3498978"]);
    expect([t(8, "FS"), t(16, "A4"), t(20, "FS")]).toEqual([null, null, null]);
    const voci = distintaSistema(MODELLI.find((m) => m.id === "2")!.dati), c = (serve: { d: number | null; nome: string }) => conCodici(voci, "FS", cat, serve).find((v) => v.ruolo === "tassello")!;
    expect(c({ d: 10, nome: "" }).codiceObo).toBe("3498912"); expect(c({ d: null, nome: "" }).codiceObo).toBeNull();
    expect(c({ d: 10, nome: "Altra marca X" })).toMatchObject({ codiceObo: null, descrizione: "Tassello Altra marca X M10" });
  });
  test("asta filettata: tipo esatto, mai un altro articolo con M10", () => {
    expect(trovaArticolo({ ruolo: "asta", tipo: "M10", lunghezza: 560 }, "FS", cat)?.codice).toBe("A1");
    expect(trovaArticolo({ ruolo: "asta", tipo: "M16", lunghezza: 560 }, "FS", cat)).toBeNull();
  });
  test("pezzi da tagliare: si ordinano le barre", () => {
    const [v] = conCodici([{ descrizione: "Puntone", perSupporto: 1, totale: 10, unita: "pz", ruolo: "profilato", tipo: "MS4121", lunghezza: 740 }], "FS", cat);
    expect([v!.codiceObo, daOrdinare(v!)]).toEqual(["1122920", 3]);
    expect(trovaArticolo({ ruolo: "profilato", tipo: "MS4121", lunghezza: 800 }, "FS", cat)?.codice).toBe("1122957");
  });
  test("traverso US5: il profilato senza piastra più corto che basta", () => {
    expect(trovaArticolo({ ruolo: "profilato", tipo: "US5", lunghezza: 550 }, "FT", cat)).toMatchObject({ codice: "6340946", barra: 600 });
  });
});
