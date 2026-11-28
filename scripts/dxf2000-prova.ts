/**
 * Crea un disegno di prova completo (4 tavole + polilinee 3D, facce, blocchi con attributi, testi accentati)
 * nei due formati DXF R12 e DXF 2000, per il controllo con lettori esterni (scripts/verifica-dxf2000.py).
 * Uso: bun scripts/dxf2000-prova.ts <cartella>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { generaTavola, type DatiTavola } from "../src/calcoli/cad/tavolaDXF";
import { aggiungiTavole } from "../src/calcoli/cad/tavoleLPS";
import { dxf2000 } from "../src/calcoli/cad/dxf2000";
import { LAYER_LPS } from "../src/calcoli/cad/standard";

const out = process.argv[2] ?? "dxf-prova";
mkdirSync(out, { recursive: true });
const calata = (x: number, y: number) => ({ tipo: "calata", punti: [[x, y, 10], [x, y, 0]] as [number, number, number][] });
const dati: DatiTavola = {
  progetto: { codice: "CRM-1", nome: "Capannone di prova – città è°Ø «ok»", comune: "Città di Castello", lpl: "III", data: "28/11/2026", committente: "Cliente S.p.A.", progettista: "Ing. Verdi", rev: "A", revisioni: [{ rev: "A", data: "2026-11-28", descrizione: "Prima emissione" }] },
  corpi: [{ nome: "Capannone", impronta: [[0, 0], [40, 0], [40, 20], [0, 20]], quotaBase: 0, altezzaGronda: 10, tipoTetto: "falde", altezzaColmo: 12 }],
  aste: [{ x: 20, y: 10, z: 10, altezza: 3, codiceOBO: "5401500" }],
  conduttori: [{ tipo: "captazione", punti: [[0, 0, 10], [40, 0, 10], [40, 20, 10], [0, 20, 10], [0, 0, 10]] }, calata(0, 0), calata(20, 0), calata(40, 0), calata(40, 20), calata(20, 20), calata(0, 20), { tipo: "terra", punti: [[-1, -1, -0.5], [41, -1, -0.5], [41, 21, -0.5], [-1, 21, -0.5], [-1, -1, -0.5]] }],
  supporti: Array.from({ length: 12 }, (_, i) => ({ x: i, y: 0, z: 10, codiceOBO: "5218700" })), morsetti: [{ x: 0, y: 0, z: 9, codiceOBO: "5311600" }], compensatori: [{ x: 20, y: 0, z: 9 }],
  picchetti: [{ x: -1, y: -1, lunghezza: 1.5 }],
  distinta: [{ codice: "5218700", descrizione: "Supporto per tetti piani, con calcestruzzo", quantita: 12, unita: "pz" }],
  particolari: { marcatori: [{ idParticolare: "P-A", nome: "Giunzione", x: 0, y: 0 }], usati: [{ idParticolare: "P-A", nome: "Giunzione", punti: 4 }] }, nordInAlto: true, latoMaglia: 15,
};
const base = generaTavola(dati);
aggiungiTavole(base.dxf, dati, base, { raggioSfera: 45, distanzaCalate: { tipica: 15 }, particolari: [{ idParticolare: "P-A", nome: "Giunzione", punti: 4, componenti: [{ codiceOBO: "5311600", descrizione: "Morsetto", quantita: 1, unita: "pz" }] }] });
// modello 3D come nel file dell'app: polilinee 3D e facce
const w = base.dxf, dx = base.foglio.x + base.foglio.larghezza * 1.1;
w.poli3d(LAYER_LPS.calate3d.nome, [[dx, 0, 10], [dx, 0, 0], [dx + 3, 0, 0]]);
w.poli3d(LAYER_LPS.captazione3d.nome, [[dx, 0, 10], [dx + 40, 0, 10], [dx + 40, 20, 10], [dx, 20, 10]], true);
w.faccia(LAYER_LPS.edificio3d.nome, [dx, 0, 0], [dx + 40, 0, 0], [dx + 40, 0, 10], [dx, 0, 10]);
w.faccia(LAYER_LPS.edificio3d.nome, [dx, 0, 10], [dx + 40, 0, 10], [dx + 40, 20, 12], [dx, 20, 12]);
writeFileSync(`${out}/prova-r12.dxf`, w.finale());
writeFileSync(`${out}/prova-2000.dxf`, dxf2000(w.contenuto()));
console.log(`Scritti ${out}/prova-r12.dxf e ${out}/prova-2000.dxf`);
