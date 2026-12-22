import { describe, it, expect, beforeEach } from "vitest";
import { cercaInIndice, trovaSchedaPdf, svuotaCacheSchede, CARTELLA_ONEDRIVE, fileCollegato, trovaFileArchivio } from "./schedeParticolari";

const risposta = (ok: boolean, tipo: string) => async () => ({ ok, headers: new Headers({ "content-type": tipo }) });
const nessunArchivio = async () => null;

describe("trovaSchedaPdf", () => {
  beforeEach(() => svuotaCacheSchede());

  it("PDF presente in public/particolari → locale", async () => {
    const r = await trovaSchedaPdf("OBO-TBS-200-T5.04.pdf", risposta(true, "application/pdf"), nessunArchivio);
    expect(r).toEqual({ tipo: "locale", url: "/particolari/OBO-TBS-200-T5.04.pdf" });
  });

  it("file assente nell'app ma presente nell'archivio → link firmato", async () => {
    const r = await trovaSchedaPdf("A.pdf", risposta(true, "text/html"), async (f) => `https://archivio/firmato/${f}`);
    expect(r).toEqual({ tipo: "locale", url: "https://archivio/firmato/A.pdf" });
  });

  it("file mancante ovunque → cartella OneDrive", async () => {
    expect((await trovaSchedaPdf("X.pdf", risposta(false, "text/plain"), nessunArchivio)).tipo).toBe("cartella");
    const r = await trovaSchedaPdf("X.pdf", risposta(true, "text/html"), nessunArchivio);
    expect(r).toEqual({ tipo: "cartella", url: CARTELLA_ONEDRIVE, fileAtteso: "X.pdf" });
  });

  it("errore di rete → archivio, poi cartella OneDrive", async () => {
    const r = await trovaSchedaPdf("Y.pdf", async () => { throw new Error("rete"); }, nessunArchivio);
    expect(r.tipo).toBe("cartella");
  });
});

describe("file collegati (DWG/DXF)", () => {
  it("cambia l'estensione del PDF", () => {
    expect(fileCollegato("OBO-TBS-200-T5.04.pdf", "dwg")).toBe("OBO-TBS-200-T5.04.dwg");
    expect(fileCollegato("OBO-TBS-250-T2.16_V2.pdf", "dxf")).toBe("OBO-TBS-250-T2.16_V2.dxf");
    expect(fileCollegato("", "dwg")).toBe("");
    expect(fileCollegato(null, "dxf")).toBe("");
  });
  it("archivio: link firmato o null", async () => {
    expect(await trovaFileArchivio("A.dwg", async (f) => `https://x/${f}`)).toBe("https://x/A.dwg");
    expect(await trovaFileArchivio("A.dwg", async () => null)).toBeNull();
    expect(await trovaFileArchivio("", async () => "no")).toBeNull();
  });
});

describe("indice dell'archivio", () => {
  it("un file che non c'è non si chiede; con l'elenco vuoto si prova lo stesso", () => {
    const i = new Map([["a.pdf", "cartella/A.pdf"]]);
    expect(cercaInIndice(i, "A.pdf")).toEqual({ percorso: "cartella/A.pdf" }); expect(cercaInIndice(i, "A.dxf")).toBe("assente"); expect(cercaInIndice(new Map(), "A.pdf")).toBe("elenco vuoto");
  });
});
