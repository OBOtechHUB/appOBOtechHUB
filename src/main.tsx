import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";
import { avviaInstallazione } from "./lib/installazione";
import { avviaTema } from "./lib/tema";
import { avviaLingua } from "./lib/lingua";
import { avviaRegistroErrori } from "./lib/registro";

avviaRegistroErrori();
avviaInstallazione();
avviaTema();
avviaLingua();

// GitHub Pages: 404.html reindirizza qui con ?p=<percorso>; ripristina l'indirizzo originale.
const p = new URLSearchParams(window.location.search).get("p");
if (p) window.history.replaceState(null, "", import.meta.env.BASE_URL.replace(/\/$/, "") + p);

// App installabile (PWA): il service worker vive nella cartella di pubblicazione.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined);
  });
}

const router = getRouter();
const radice = document.getElementById("root");
if (!radice) throw new Error("Elemento #root mancante");
createRoot(radice).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

// Niente zoom del browser (Marco 17/12/2026): stessa regola delle app dell'hub (comune/registro.js).
// Si fermano Ctrl + rotella (anche il pizzico sul trackpad), Ctrl e + / - / 0 e il pizzico su iPad/iPhone.
if (typeof window !== "undefined") {
	window.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
	window.addEventListener("keydown", (e) => {
		if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "_", "0"].includes(e.key)) e.preventDefault();
	}, true);
	for (const n of ["gesturestart", "gesturechange", "gestureend"]) window.addEventListener(n, (e) => e.preventDefault(), { passive: false });
}
