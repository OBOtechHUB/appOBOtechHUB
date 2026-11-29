import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Numero, testoNumero } from "./Numero";
import { animazioniAttive } from "@/lib/animazioni";

describe("Numero", () => {
  it("scrive i numeri all'italiana", () => {
    expect(testoNumero(1234.5, 1)).toBe("1.234,5");
    expect(testoNumero(12345)).toBe("12.345");
    expect(testoNumero(12345, 0, false)).toBe("12345");
    expect(testoNumero(18.25, 1)).toBe("18,3");
  });
  it("nei controlli automatici le animazioni sono spente e il numero è testo normale", () => {
    expect(animazioniAttive()).toBe(false);
    const { container, rerender } = render(<Numero valore={18.25} decimali={1} />);
    expect(container.textContent).toBe("18,3");
    expect(container.querySelector("[data-valore]")?.getAttribute("data-valore")).toBe("18.25");
    rerender(<Numero valore={3} />);
    expect(container.textContent).toBe("3");
  });
  it("un valore che non è un numero diventa il segnaposto", () => {
    expect(render(<Numero valore={Number.NaN} />).container.textContent).toBe("—");
    expect(render(<Numero valore={null} vuoto="n.d." />).container.textContent).toBe("n.d.");
  });
});
