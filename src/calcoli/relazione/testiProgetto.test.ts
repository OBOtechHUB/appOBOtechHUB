import { describe, it, expect } from "vitest";
import { tipoAsta, corpoDi, penetrazione, quotaCopertura, blocchiPerVento, NOME_TIPO } from "./testiProgetto";
import type { Asta, Corpo } from "@/calcoli/edificio/tipi";

const corpo = (id: string, x0: number, y0: number, L: number, W: number, H: number, quotaBase = 0): Corpo =>
  ({ id, nome: id, impronta: [[x0, y0], [x0 + L, y0], [x0 + L, y0 + W], [x0, y0 + W]], quotaBase, altezzaGronda: H, tipoTetto: "piano" }) as Corpo;

describe("testi della relazione dal progetto", () => {
  it("tipo di asta: l'isolata vince sempre, poi il fissaggio scelto, poi il nome dell'articolo", () => {
    const art = {
      A: { nome: "isFang asta di captazione isolata" },
      B: { nome: "101 3B-4000 asta con treppiede" },
      C: { nome: "Asta con FangFix" },
      D: { nome: "Asta di captazione" },
      E: { nome: "Asta", dati: { "High voltage-resistant, insulated version": "yes" } },
    };
    expect(tipoAsta("A", art, "putrella")).toBe("isolata");
    expect(tipoAsta("E", art, "treppiede")).toBe("isolata");
    expect(tipoAsta("B", art, "putrella")).toBe("fissa");        // il fissaggio del progetto prevale sul nome
    expect(tipoAsta("B", art, "parapetto")).toBe("fissa");
    expect(tipoAsta("D", art, "treppiede")).toBe("treppiede");
    expect(tipoAsta("D", art, "basamento")).toBe("basamento");
    expect(tipoAsta("B", art, undefined as never)).toBe("treppiede");
    expect(tipoAsta("C", art, undefined as never)).toBe("basamento");
    expect(tipoAsta("D", art, undefined as never)).toBe("fissa");
    expect(tipoAsta("non-in-catalogo", art, undefined as never)).toBe("fissa");
    expect(Object.keys(NOME_TIPO).sort()).toEqual(["basamento", "fissa", "isolata", "treppiede"]);
  });

  it("corpo su cui sta un punto: dentro o entro 2 m dal bordo; con la quota vince la copertura più vicina", () => {
    const basso = corpo("basso", 0, 0, 40, 20, 8), alto = corpo("alto", 10, 5, 10, 10, 6, 8); // volume sul tetto: cima a 14 m
    expect(quotaCopertura(alto)).toBe(14);
    expect(corpoDi(15, 10, [basso, alto])?.id).toBe("alto");        // senza quota: il più alto
    expect(corpoDi(15, 10, [basso, alto], 8)?.id).toBe("basso");    // asta appoggiata a 8 m: sta sul tetto basso
    expect(corpoDi(15, 10, [basso, alto], 14)?.id).toBe("alto");
    expect(corpoDi(41.5, 10, [basso, alto])?.id).toBe("basso");     // 1,5 m fuori dal bordo: vale ancora
    expect(corpoDi(43, 10, [basso, alto])).toBeNull();              // 3 m fuori: nessun corpo
    expect(corpoDi(5, 5, [])).toBeNull();
  });

  it("penetrazione della sfera tra due captatori: p = R − √(R² − (d/2)²), mai oltre R", () => {
    expect(penetrazione(30, 0)).toBe(0);
    expect(penetrazione(30, 10)).toBeCloseTo(30 - Math.sqrt(900 - 25), 9);
    expect(penetrazione(20, 20)).toBeCloseTo(20 - Math.sqrt(300), 9);
    expect(penetrazione(20, 40)).toBe(20);     // captatori a 2R: la sfera scende di R
    expect(penetrazione(20, 100)).toBe(20);
    // cresce con la distanza e cala con il raggio
    expect(penetrazione(30, 15)).toBeGreaterThan(penetrazione(30, 10));
    expect(penetrazione(60, 10)).toBeLessThan(penetrazione(20, 10));
  });

  it("blocchi in calcestruzzo per il vento: tabella del catalogo, 16 kg a blocco", () => {
    const aste = [{ codiceOBO: "5408942" }, { codiceOBO: "5408942" }, { codiceOBO: "5408946" }, { codiceOBO: "0000000" }] as Asta[];
    const b = blocchiPerVento(aste, 130);
    expect(b.map((x) => x.codice)).toEqual(["5408942", "5408946"]);          // l'articolo sconosciuto non compare
    const a4 = b[0]!, a6 = b[1]!;
    expect(a4.numero).toBe(2); expect(a4.altezza).toBe(4);
    expect(a4.blocchi).toBe("6 x 16 kg"); expect(a4.pesoKg).toBe(96); expect(a4.ventoMax).toBe(161);   // 120 non basta per 130 km/h
    expect(a6.blocchi).toBe("9 x 16 kg"); expect(a6.pesoKg).toBe(144); expect(a6.ventoMax).toBe(145);
    // vento oltre la tabella: nessuna combinazione di blocchi
    const troppo = blocchiPerVento(aste, 300)[0]!;
    expect(troppo.blocchi).toBeNull(); expect(troppo.pesoKg).toBeNull();
    // vento non indicato: nessun blocco scelto, resta il vento massimo della tabella
    const senza = blocchiPerVento(aste, null)[0]!;
    expect(senza.blocchi).toBeNull(); expect(senza.ventoMax).toBe(246);
    expect(blocchiPerVento([], 100)).toEqual([]);
  });
});
