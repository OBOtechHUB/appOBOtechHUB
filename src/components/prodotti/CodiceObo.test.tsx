import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CodiceObo } from "./CodiceObo";

describe("CodiceObo: codice articolo uguale in tutte le app", () => {
  it("mostra «Art.» e il codice, con l'icona dell'anteprima solo per i codici di 7 cifre", () => {
    const { container, rerender } = render(<CodiceObo codice="5403352" />);
    expect(container.querySelector(".cod .cod-chip small")?.textContent).toBe("Art.");
    expect(container.querySelector(".cod .cod-chip b")?.textContent).toBe("5403352");
    expect(screen.getByLabelText("Anteprima articolo 5403352")).toBeTruthy();
    rerender(<CodiceObo codice="5403352" anteprima={false} piccolo />);
    expect(container.querySelector(".cod.piccolo")).toBeTruthy();
    expect(screen.queryByLabelText("Anteprima articolo 5403352")).toBeNull();
    rerender(<CodiceObo codice="RD 8-ALU" />);
    expect(container.querySelector(".cod-chip b")?.textContent).toBe("RD 8-ALU");
    expect(container.querySelector(".cod-ds")).toBeNull();
  });
  it("senza codice scrive il segnaposto", () => {
    expect(render(<CodiceObo codice="" />).container.textContent).toBe("Da definire");
    expect(render(<CodiceObo codice={null} vuoto="—" />).container.textContent).toBe("—");
  });
  it("un tocco copia il codice e non attiva il pulsante che lo contiene", async () => {
    const scrivi = vi.fn(() => Promise.resolve()), fuori = vi.fn();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: scrivi }, configurable: true });
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    const { container } = render(<div onClick={fuori}><CodiceObo codice="5403352" /></div>);
    fireEvent.click(container.querySelector(".cod-chip")!);
    expect(scrivi).toHaveBeenCalledWith("5403352");
    expect(fuori).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelector(".cod-chip b")?.textContent).toBe("Copiato"));
  });
});

import { TestoCodici } from "./CodiceObo";
describe("TestoCodici: i codici dentro un testo", () => {
  it("trasforma solo i codici articolo e lascia il resto del testo", () => {
    const { container } = render(<p><TestoCodici testo="Terminale isCon PAE 5408036 sulla guaina a 0,51 m; set HM SET (5408090)." /></p>);
    expect([...container.querySelectorAll(".cod-chip b")].map((b) => b.textContent)).toEqual(["5408036", "5408090"]);
    expect(container.textContent).toContain("Terminale isCon PAE ");
    expect(container.textContent).toContain(" sulla guaina a 0,51 m; set HM SET (");
  });
  it("non tocca numeri che non sono codici", () => {
    const { container } = render(<p><TestoCodici testo="Area 5234567,5 m², 52345678 punti, 1.523.4567 e 0123456, 3,5234567" /></p>);
    expect(container.querySelector(".cod-chip")).toBeNull();
    expect(container.textContent).toBe("Area 5234567,5 m², 52345678 punti, 1.523.4567 e 0123456, 3,5234567");
  });
  it("più codici nella stessa voce: un'etichetta per codice", () => {
    const { container } = render(<CodiceObo codice="5408014 / 5407980" />);
    expect([...container.querySelectorAll(".cod-chip b")].map((b) => b.textContent)).toEqual(["5408014", "5407980"]);
  });
});
