import { describe, expect, it } from "vitest";
import { distanza, tolleranza, valeSimile } from "./simile";

describe("ricerca che perdona gli errori di battitura", () => {
  it("distanza: lettera mancante, lettera in più, scambio di due lettere vicine", () => {
    expect(distanza("captazione", "captazione")).toBe(0);
    expect(distanza("captzione", "captazione")).toBe(1);
    expect(distanza("calatte", "calate")).toBe(1);
    expect(distanza("sepraazione", "separazione")).toBe(1);
    expect(distanza("abc", "xyz", 1)).toBe(2);
  });
  it("tolleranza: niente sulle parole corte e sui numeri", () => {
    expect(tolleranza("spd")).toBe(0);
    expect(tolleranza("5403352")).toBe(0);
    expect(tolleranza("p2026")).toBe(0);
    expect(tolleranza("calate")).toBe(1);
    expect(tolleranza("separazione")).toBe(2);
  });
  it("trova la pagina anche con un errore, ma non confonde parole diverse", () => {
    expect(valeSimile("captzione", "Captazione sfera rotolante maglia aste")).toBe(true);
    expect(valeSimile("seprazione", "Calate e distanza di separazione")).toBe(true);
    expect(valeSimile("rischo", "Analisi del rischio")).toBe(true);
    expect(valeSimile("capta", "Captazione")).toBe(true);
    expect(valeSimile("calate", "Analisi del rischio")).toBe(false);
    expect(valeSimile("terra", "Analisi del rischio")).toBe(false);
  });
  it("i codici devono essere esatti", () => {
    expect(valeSimile("5403352", "Asta 5403352")).toBe(true);
    expect(valeSimile("5403353", "Asta 5403352")).toBe(false);
    expect(valeSimile("", "qualcosa")).toBe(false);
  });
});
