/** Relazione tecnica (Word, stile OBO) dell'ancoraggio di una piastra con momenti (EN 1992-4). */
import type { Blocco, Documento, Run } from "@/lib/docx";
import { PIEDE_OBO, dataLunga, el, firma, h1, it, oDc, p, tab, testataObo } from "@/calcoli/documenti/stileObo";
import { verificaPiastra, type DatiPiastra, type VerificaPiastra } from "@/calcoli/antisismico/piastra";

export interface IngressoRelazionePiastra {
  dati: DatiPiastra; prodotto?: string | undefined;
  committente?: string | undefined; opera?: string | undefined; comune?: string | undefined; codice?: string | undefined;
  tecnico?: string | undefined; albo?: string | undefined; logo?: Blocco | undefined; data?: Date;
}

export function relazionePiastra(x: IngressoRelazionePiastra): Documento {
  const d = x.dati, r = verificaPiastra(d), data = x.data ?? new Date(), k = (v: number, c = 2) => it(v, c);
  const bordo = (c: number) => (c > 0 ? `${k(c, 0)} mm` : "lontano");
  const righe = (v: VerificaPiastra[]) => v.map((y) => [y.nome, k(y.Ed, 3), k(y.Rd, 3), `${k(y.uso * 100, 0)} %`, y.dettagli]);
  const B: Blocco[] = [
    ...testataObo("Relazione tecnica – ancoraggio su calcestruzzo", `Piastra con ${r.rip.ancoranti.length} ancoranti · EN 1992-4${d.sismica ? " con verifica sismica (Allegato C)" : ""}`, x.logo),
    tab(["Dato", "Valore"], [
      ["Committente", oDc(x.committente, "committente")], ["Opera", oDc(x.opera, "descrizione dell'opera")],
      ["Comune", oDc(x.comune, "comune")], ["Codice progetto", oDc(x.codice, "codice CRM / numero progetto")], ["Data", dataLunga(data)],
    ], [4, 8]),
    h1("1. Dati"),
    tab(["Grandezza", "Valore"], [
      ["Ancorante", oDc(x.prodotto, "marca, modello e numero dell'ETA")], ["Tipo", d.tipo === "chimico" ? "chimico (barra con resina)" : "meccanico"],
      ["Diametro / profondità efficace hef", `${k(d.d, 0)} mm / ${k(d.hef, 0)} mm`], ["Area resistente", `${k(d.As, 1)} mm²`],
      ["Disposizione", `${d.nx} × ${d.ny}, interassi ${k(d.sx, 0)} × ${k(d.sy, 0)} mm`], ["Piastra", `${k(d.lx, 0)} × ${k(d.ly, 0)} mm, considerata rigida`],
      ["Calcestruzzo", `fck = ${k(d.fck, 0)} N/mm², ${d.fessurato ? "fessurato" : "non fessurato"}, spessore ${k(d.h, 0)} mm`],
      ["Bordi −x / +x / −y / +y", [d.cxm, d.cxp, d.cym, d.cyp].map(bordo).join(" / ")],
      ["Resistenze dall'ETA", `NRk,s = ${k(d.NRks, 1)} kN; VRk,s = ${k(d.VRks, 1)} kN; ${d.tipo === "chimico" ? `τRk = ${k(d.tauRk, 1)} N/mm²; τRk non fessurato = ${k(d.tauUcr, 1)} N/mm²` : `NRk,p = ${k(d.NRkp, 1)} kN`}`],
      ["Verifica", d.sismica ? `sismica, gioco tra ancorante e piastra ${d.giocoRiempito ? "riempito" : "non riempito"}` : "statica"],
    ], [5, 7]),
    h1("2. Azioni di progetto"),
    p(`N = ${k(d.N, 3)} kN; Vx = ${k(d.Vx, 3)} kN; Vy = ${k(d.Vy, 3)} kN; Mx = ${k(d.Mx, 3)} kNm; My = ${k(d.My, 3)} kNm; Mz = ${k(d.Mz, 3)} kNm (N positivo = trazione).`),
    h1("3. Forze sugli ancoranti"),
    tab(["Ancorante", "x (mm)", "y (mm)", "Trazione (kN)", "Taglio (kN)"], r.rip.ancoranti.map((a) => [String(a.n), k(a.x, 1), k(a.y, 1), k(a.N, 3), k(a.V, 3)]), [2, 2, 2, 3, 3]),
    p(`Risultante di trazione ${k(r.rip.T, 3)} kN in (${k(r.rip.xT, 1)}; ${k(r.rip.yT, 1)}); risultante di compressione ${k(r.rip.C, 3)} kN in (${k(r.rip.xC, 1)}; ${k(r.rip.yC, 1)}); tensione massima sul calcestruzzo ${k(r.rip.sigmaMax, 2)} N/mm².`),
  ];
  if (r.trazione.length) B.push(h1("4. Trazione"), tab(["Verifica", "Azione (kN)", "Resistenza (kN)", "Utilizzo", "Dettagli"], righe(r.trazione), [3, 1.6, 1.8, 1.4, 4.2]));
  if (r.taglio.length) B.push(h1("5. Taglio"), tab(["Verifica", "Azione (kN)", "Resistenza (kN)", "Utilizzo", "Dettagli"], righe(r.taglio), [3, 1.6, 1.8, 1.4, 4.2]));
  B.push(h1("6. Trazione e taglio insieme"), tab(["Rottura", "βN", "βV", "Valore", "Formula"], r.interazioni.map((i) => [i.nome, k(i.betaN, 3), k(i.betaV, 3), k(i.valore, 2), i.formula]), [4, 1.5, 1.5, 1.5, 3.5]),
    h1("7. Esito"),
    p(r.esito === "verificato" ? `Ancoraggio verificato, utilizzo massimo ${k(r.usoMax * 100, 0)} %.` : r.esito === "non verificato" ? "Ancoraggio NON verificato." : `Verifica incompleta: mancano dall'ETA ${r.mancano.join(", ")}.`),
    el(...r.avvisi), p("Calcolo di supporto da validare da tecnico abilitato."),
    ...firma(`${x.comune || "Luogo"}, ${dataLunga(data)}`, "Il progettista", [...oDc(x.tecnico, "nome del progettista"), ...(x.albo ? [{ t: ` · ${x.albo}` } as Run] : [])]));
  return { blocchi: B, titolo: "Relazione ancoraggio", autore: "OBO Bettermann", piede: PIEDE_OBO };
}
