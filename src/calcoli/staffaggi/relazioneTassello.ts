/** Parte della relazione sul fissaggio al calcestruzzo: qui stanno i dettagli che nella pagina non si mostrano (EN 1992-4). */
import type { Blocco } from "@/lib/docx";
import { el, it, oDc, p, tab } from "@/calcoli/documenti/stileObo";
import type { RisTassello, SceltaTassello } from "./tassello";

export function bloccoTassello(r: RisTassello, s: SceltaTassello): Blocco[] {
  const k = (v: number, c = 2) => it(v, c), noto = r.stato === "tiene" || r.stato === "non tiene", d = r.dati, R = noto ? s : r.minimi;
  return [
    p([{ t: "Verifica del tassello", b: true }], { conSuccessivo: true }),
    tab(["Fissaggio al calcestruzzo", "Valore"], [
      ["Tassello", noto ? oDc(s.nome, "marca, modello e numero dell'ETA") : `da scegliere, M${r.d}, categoria sismica C2`], ["Profondità efficace di posa", `${k(r.hef, 0)} mm`],
      ["Piastra e tasselli", `${k(d.lx, 0)} × ${k(d.ly, 0)} mm, ${d.nx * d.ny} ${d.nx * d.ny === 1 ? "tassello" : "tasselli"}${d.nx > 1 ? `, interasse ${k(d.sx, 0)} mm` : ""}`],
      ["Calcestruzzo", `${s.cls}, fessurato, spessore ${k(s.spessore, 0)} mm, bordo ${s.bordo > 0 ? `a ${k(s.bordo, 0)} mm` : "lontano"}`],
      ["Azioni sul gruppo", `N ${k(d.N)} kN · V ${k(Math.hypot(d.Vx, d.Vy))} kN · Mx ${k(d.Mx, 3)} kNm · My ${k(d.My, 3)} kNm`], ["Tassello più caricato", `trazione ${k(r.trazione)} kN · taglio ${k(r.taglio)} kN`],
      [noto ? "Resistenze C2 dall'ETA" : "Resistenze C2 minime richieste", `NRk,s ${k(R.NRks, 1)} kN · NRk,p ${k(R.NRkp, 1)} kN · VRk,s ${k(R.VRks, 1)} kN`],
    ], [4.5, 7.5]),
    tab(["Verifica EN 1992-4 (Allegato C)", "Azione (kN)", "Resistenza (kN)", "Utilizzo"], [
      ...r.ris.trazione.map((v) => [`Trazione – ${v.nome}`, k(v.Ed), k(v.Rd), `${k(v.uso * 100, 0)} %`]), ...r.ris.taglio.map((v) => [`Taglio – ${v.nome}`, k(v.Ed), k(v.Rd), `${k(v.uso * 100, 0)} %`]),
      ...r.ris.interazioni.map((i) => [`Trazione e taglio insieme – ${i.nome}`, "—", "—", `${k(i.valore * 100, 0)} %`]),
    ], [6, 2, 2, 2]),
    p(r.stato === "tiene" ? `Esito: fissaggio verificato, utilizzo massimo ${k(r.uso * 100, 0)} %.` : r.stato === "non tiene" ? "Esito: fissaggio NON verificato." : r.stato === "calcestruzzo insufficiente" ? "Esito: calcestruzzo NON sufficiente con questo tassello." : "Esito: calcestruzzo verificato; il tassello scelto deve avere almeno le resistenze indicate e la posa prescritta dalla sua ETA."),
    ...(r.ris.avvisi.length ? [el(...r.ris.avvisi)] : []),
  ];
}
