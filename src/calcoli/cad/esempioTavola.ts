/** Progetto di esempio per le prove delle tavole CAD (capannone con asta, maglia, calate, anello e particolari). */
import type { DatiTavola } from "./tavolaDXF";

export const esempio = (): DatiTavola => ({
  progetto: { codice: "P-001", nome: "Capannone Rossi", comune: "Città di Castello", lpl: "III", data: "17/11/2026" },
  corpi: [{ nome: "Capannone", impronta: [[0, 0], [40, 0], [40, 20], [0, 20]], quotaBase: 0, altezzaGronda: 9, tipoTetto: "falde", altezzaColmo: 11 }],
  aste: [{ x: 20, y: 10, z: 11, altezza: 1.5, codiceOBO: "5401500" }],
  conduttori: [
    { tipo: "captazione", punti: [[0, 0, 9], [40, 0, 9], [40, 20, 9], [0, 20, 9], [0, 0, 9]], materiale: "Alluminio", sezione: "50" },
    ...[[0, 0], [40, 0], [40, 20], [0, 20]].map(([x, y]) => ({ tipo: "calata", punti: [[x!, y!, 9], [x!, y!, 0]] as [number, number, number][], materiale: "Alluminio", sezione: "50" })),
    { tipo: "terra", sottotipo: "anello", punti: [[-1, -1, -0.5], [41, -1, -0.5], [41, 21, -0.5], [-1, 21, -0.5], [-1, -1, -0.5]], materiale: "Acciaio zincato", sezione: "90" },
  ],
  supporti: Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0, z: 9, codiceOBO: "5218700" })),
  morsetti: [{ x: 0, y: 0, z: 9, codiceOBO: "5311600" }],
  compensatori: [{ x: 20, y: 0, z: 9 }],
  picchetti: [{ x: -1, y: -1, z: -0.5, lunghezza: 1.5, codiceOBO: "5000014" }],
  distinta: [{ codice: "5218700", descrizione: "Supporto per tetti piani, con calcestruzzo", quantita: 40, unita: "pz" }, { codice: "5401500", descrizione: "Asta di captazione 1500 mm", quantita: 1, unita: "pz" }],
  particolari: { marcatori: [{ idParticolare: "TBS-01", nome: "Supporto su tetto piano", x: 0, y: 0 }, { idParticolare: "TBS-01", nome: "Supporto su tetto piano", x: 39, y: 0 }, { idParticolare: "TBS-07", nome: "Dispersore a picchetto", x: -1, y: -1 }], usati: [{ idParticolare: "TBS-01", nome: "Supporto su tetto piano", punti: 40 }, { idParticolare: "TBS-07", nome: "Dispersore a picchetto", punti: 1 }] },
  nordInAlto: true,
});
