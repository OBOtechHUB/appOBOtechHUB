// @vitest-environment node
import { describe, expect, test } from "vitest";
import { COMPRIMIBILE, comprimi, decomprimi } from "./documentazione";

describe("compressione dei documenti (senza perdita)", () => {
  test("si comprimono IFC, DWG, DXF; non PDF, immagini compresse e zip", () => {
    for (const n of ["a.ifc", "B.DWG", "c.dxf", "d.step"]) expect(COMPRIMIBILE.test(n)).toBe(true);
    for (const n of ["a.pdf", "b.jpg", "c.png", "d.zip", "e.dxf.gz"]) expect(COMPRIMIBILE.test(n)).toBe(false);
  });
  test("comprimi e decomprimi restituiscono gli stessi byte", async () => {
    const testo = Array.from({ length: 20000 }, (_, i) => `#${i}=IFCCARTESIANPOINT((${i}.,0.,${i % 7}.));`).join("\n");
    const orig = new Blob([testo]);
    const gz = await comprimi(orig);
    expect(gz).not.toBeNull();
    expect(gz!.size).toBeLessThan(orig.size * 0.3);
    const indietro = await decomprimi(gz!);
    expect(await indietro.text()).toBe(testo);
  });
  test("un file non compresso torna com'è", async () => {
    const b = new Blob(["AC1032 disegno"]);
    expect(await (await decomprimi(b)).text()).toBe("AC1032 disegno");
  });
});
