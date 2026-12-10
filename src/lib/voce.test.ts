import { describe, it, expect } from "vitest";
import { pulisciDettato } from "./voce";

describe("ricerca a voce", () => {
  it("pulisce il testo dettato: spazi e punto finale", () => {
    expect(pulisciDettato("  canalina   a filo. ")).toBe("canalina a filo");
    expect(pulisciDettato("T5.04")).toBe("T5.04");
    expect(pulisciDettato("")).toBe("");
  });
});
