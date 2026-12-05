import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const stato = { valore: null as string | null, funzione: true, salvati: [] as { chiave: string; valore: string }[] };
vi.mock("@/lib/accesso", () => ({
  db: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: stato.valore === null ? null : { valore: stato.valore }, error: null }) }) }),
      upsert: (r: { chiave: string; valore: string }) => { stato.salvati.push(r); stato.valore = r.valore; return Promise.resolve({ error: null }); },
    }),
    rpc: () => Promise.resolve(stato.funzione ? { data: [], error: null } : { data: null, error: { message: "manca" } }),
  }),
}));
import { OrdineApp } from "./OrdineApp";

const nomi = () => screen.getAllByRole("listitem").map((l) => l.getAttribute("data-app"));

describe("Amministrazione: ordine delle app di OBO Hub", () => {
  beforeEach(() => { stato.valore = null; stato.funzione = true; stato.salvati = []; });

  it("mostra le app nell'ordine salvato e le altre in fondo", async () => {
    stato.valore = '["mappa","lps"]';
    render(<OrdineApp />);
    await waitFor(() => expect(nomi().slice(0, 3)).toEqual(["mappa", "lps", "progetti"]));
    expect(nomi()).toHaveLength(9);
  });

  it("con i pulsanti e con le frecce si sposta un'app; «Salva ordine» scrive l'elenco completo", async () => {
    render(<OrdineApp />);
    await waitFor(() => expect(screen.getByRole("button", { name: /Ordine predefinito/ })).toBeTruthy());
    const salva = () => screen.getByRole("button", { name: /Salva ordine/ }) as HTMLButtonElement;
    await waitFor(() => expect(nomi()[0]).toBe("progetti"));
    expect(salva().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Sposta Progetti dopo" }));
    expect(nomi().slice(0, 2)).toEqual(["lps", "progetti"]);
    fireEvent.keyDown(screen.getAllByRole("listitem")[1]!, { key: "ArrowRight" });
    expect(nomi().slice(0, 3)).toEqual(["lps", "mappa", "progetti"]);
    expect(salva().disabled).toBe(false);
    fireEvent.click(salva());
    await waitFor(() => expect(stato.salvati).toHaveLength(1));
    expect(stato.salvati[0]!.chiave).toBe("ordine_app");
    expect(JSON.parse(stato.salvati[0]!.valore)).toEqual(["lps", "mappa", "progetti", "prodotti", "torrette", "zavorra", "spd", "manutenzione", "admin"]);
    await waitFor(() => expect(salva().disabled).toBe(true));
  });

  it("«Ordine predefinito» toglie l'ordine salvato", async () => {
    stato.valore = '["zavorra"]';
    render(<OrdineApp />);
    await waitFor(() => expect(nomi()[0]).toBe("zavorra"));
    fireEvent.click(screen.getByRole("button", { name: /Ordine predefinito/ }));
    await waitFor(() => expect(stato.salvati).toHaveLength(1));
    expect(stato.salvati[0]!.valore).toBe("[]");
    await waitFor(() => expect(nomi()[0]).toBe("progetti"));
  });

  it("avvisa se manca la funzione del database (SQL 22)", async () => {
    stato.funzione = false;
    render(<OrdineApp />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/ordine-app\.sql/));
  });
});
