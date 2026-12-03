/**
 * Altezze dei corpi ricavate dai PROSPETTI che stanno nello stesso file della pianta (file con più disegni affiancati).
 *
 *  1. `trovaProspetti`: tra i disegni del file riconosce i prospetti (hanno i livelli con le quote, oppure portano la
 *     stessa scritta – di solito il nome della via – che compare anche accanto a un lato della pianta) e ne legge il profilo.
 *  2. `altezzeDaProspetti`: abbina ogni prospetto al suo lato della pianta (dalla scritta e dalla larghezza), poi per ogni
 *     punto dell'impronta prende la quota più bassa tra i profili che lo «vedono»: è l'altezza massima compatibile con
 *     tutti i prospetti. L'impronta viene divisa in corpi a quote diverse.
 *
 * È una proposta da controllare: quattro prospetti non dicono tutto di quello che sta in mezzo al tetto (cortili interni,
 * volumi nascosti dietro altri). Logica pura, coordinate nell'unità del file; `fattore` = metri per unità.
 */
import type { P2, PoliCad, TestoCad } from "./analisiPianta";
import { areaPoligono, dentroPoligono } from "./analisiPianta";
import { analizzaProspetto, testoPulito, numeroQuota, type AnalisiProspetto } from "./prospetto";
import { nellaZona, type Vista, type Zona } from "./viste";
import { anelliDaMaschera, areaConSegno, semplificaAnello } from "./contornoEsterno";

/** Layer che in un prospetto non fanno parte dell'edificio: captazione già disegnata, angoli di protezione, appunti, quote. */
export const NON_EDIFICIO = /\bOBO|LPS|APPUNT|PROTEZ|PROIEZ|BEMA|BESCHR|BEARB|FULMIN|CAPTA|SFERA/i;

export interface ProspettoFile {
  /** indice del disegno nel file (come nella scelta dei disegni) */
  vista: number;
  /** scritta in comune con la pianta (di solito il nome della via), se c'è */
  etichetta: string | null;
  /** dove sta la stessa scritta accanto alla pianta (unità del file): dice da che lato è visto il prospetto */
  versoPianta: P2 | null;
  analisi: AnalisiProspetto;
  /** metri da togliere alle quote del profilo: 0 se lo zero viene dai livelli, altrimenti ricavato dagli altri prospetti */
  correzione: number;
  /** lo zero è stato ricavato allineando la sommità a quella degli altri prospetti */
  zeroRicavato: boolean;
}

const allarga = (z: Zona, quota: number): Zona => { const m = Math.max(z.x1 - z.x0, z.y1 - z.y0) * quota; return { x0: z.x0 - m, y0: z.y0 - m, x1: z.x1 + m, y1: z.y1 + m }; };
const dentroZona = (z: Zona, x: number, y: number) => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;
const mediana = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : 0; };

/** I prospetti del file: `pianta` è l'indice del disegno scelto come pianta. */
export function trovaProspetti(tratti: PoliCad[], testi: TestoCad[], viste: Vista[], pianta: number, fattore: number): ProspettoFile[] {
  const zonaPianta = viste[pianta]; if (!zonaPianta) return [];
  // scritte «da titolo»: non numeri, almeno 4 lettere; quelle accanto alla pianta (dentro o poco fuori)
  const scritte = testi.map((t) => ({ ...t, testo: testoPulito(t.testo) })).filter((t) => t.testo.length >= 4 && t.testo.length <= 60 && numeroQuota(t.testo) === null && /[A-Za-zÀ-ÿ]{3}/.test(t.testo));
  const attorno = allarga(zonaPianta, 0.2);
  const dellaPianta = new Map<string, P2>();
  for (const t of scritte) if (dentroZona(attorno, t.x, t.y)) { const k = t.testo.toLowerCase(); if (!dellaPianta.has(k)) dellaPianta.set(k, [t.x, t.y]); }

  // scritte in comune con la pianta: ognuna va al disegno più vicino (i titoli stanno sotto o di lato al loro prospetto)
  const distanza = (z: Zona, x: number, y: number) => Math.hypot(Math.max(z.x0 - x, 0, x - z.x1), Math.max(z.y0 - y, 0, y - z.y1));
  const coppie: { vista: number; testo: string; verso: P2; d: number; t: number }[] = [];
  scritte.forEach((t, ti) => {
    if (dentroZona(attorno, t.x, t.y)) return;
    const verso = dellaPianta.get(t.testo.toLowerCase()); if (!verso) return;
    viste.forEach((v, i) => { if (i === pianta) return; const d = distanza(v, t.x, t.y); if (d <= Math.max(v.x1 - v.x0, v.y1 - v.y0) * 0.2) coppie.push({ vista: i, testo: t.testo, verso, d, t: ti }); });
  });
  coppie.sort((a, b) => a.d - b.d);
  const etichette = new Map<number, { testo: string; verso: P2 }>(), usate = new Set<number>();
  for (const c of coppie) { if (etichette.has(c.vista) || usate.has(c.t)) continue; etichette.set(c.vista, { testo: c.testo, verso: c.verso }); usate.add(c.t); }

  const trovati: ProspettoFile[] = [];
  viste.forEach((v, i) => {
    if (i === pianta) return;
    const e = etichette.get(i), etichetta = e?.testo ?? null, versoPianta = e?.verso ?? null;
    // con un'unità sbagliata (es. millimetri letti come metri) il profilo avrebbe milioni di colonne: si salta
    if ((v.x1 - v.x0) * fattore > 3000 || (v.x1 - v.x0) * fattore < 2) return;
    const d = nellaZona(tratti, testi, v);
    // i testi dei livelli possono sporgere di poco dal disegno
    const testiVicini = testi.filter((t) => dentroZona(allarga(v, 0.05), t.x, t.y));
    const analisi = analizzaProspetto(d.poli, testiVicini, fattore, { escludi: NON_EDIFICIO, zeroLibero: true });
    const conLivelli = analisi.zero !== "disegno" && analisi.livelli.length >= 1;
    if (!conLivelli && !etichetta) return; // né livelli né scritta in comune: è un'altra pianta o un particolare
    if (analisi.linea.length < 8) return;
    trovati.push({ vista: i, etichetta, versoPianta, analisi, correzione: 0, zeroRicavato: false });
  });
  // prospetti senza livelli: lo zero si ricava mettendo la loro sommità alla quota di quella degli altri
  const conZero = trovati.filter((p) => p.analisi.zero !== "disegno");
  if (conZero.length) {
    const rif = mediana(conZero.map((p) => p.analisi.sommita));
    for (const p of trovati) if (p.analisi.zero === "disegno") { p.correzione = p.analisi.sommita - rif; p.zeroRicavato = true; }
  }
  return trovati;
}

export interface AbbinamentoProspetto {
  vista: number; etichetta: string | null;
  /** direzione da cui si guarda (normale uscente del lato), unitaria; null se non abbinato */
  normale: P2 | null;
  /** nome del lato per l'utente: nord, est, sud-ovest… */
  lato: string;
  larghezzaProspetto: number; larghezzaPianta: number; sommita: number;
  usato: boolean; nota: string;
}
export interface CorpoDaProspetti { impronta: P2[]; altezza: number; area: number }
export interface AltezzeProspetti {
  /** corpi dal più basso al più alto: il primo è tutta l'impronta alla quota più bassa, gli altri le parti più alte (da terra) */
  corpi: CorpoDaProspetti[];
  abbinamenti: AbbinamentoProspetto[];
  avvisi: string[];
  /** altezza proposta in un punto della pianta (unità del file), null fuori dall'impronta */
  quotaIn: (x: number, y: number) => number | null;
}

const NOMI_LATO = ["est", "nord-est", "nord", "nord-ovest", "ovest", "sud-ovest", "sud", "sud-est"];
const nomeLato = (n: P2) => NOMI_LATO[((Math.round(Math.atan2(n[1], n[0]) / (Math.PI / 4)) % 8) + 8) % 8]!;

/** Profilo a colonne di 0,25 m ripulito dalle cose sottili (aste, antenne, pennoni sotto 1 m di larghezza). */
function profiloPulito(a: AnalisiProspetto, correzione: number): { x0: number; passo: number; q: Float64Array } {
  const passo = 0.25;
  const xs = a.linea.map((p) => p[0]), x0 = Math.min(...xs), n = Math.round((Math.max(...xs) - x0) / passo) + 1;
  const grezzo = new Float64Array(n).fill(NaN);
  for (const [x, y] of a.linea) grezzo[Math.round((x - x0) / passo)] = y - correzione;
  for (let i = 0; i < n; i++) if (Number.isNaN(grezzo[i]!)) grezzo[i] = 0; // colonne senza linee: niente edificio
  const finestra = (v: Float64Array, f: (...n: number[]) => number) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { let r = v[i]!; for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < n) r = f(r, v[j]!); } o[i] = r; } return o; };
  return { x0, passo, q: finestra(finestra(grezzo, Math.min), Math.max) };
}

/** Il tratto continuo più lungo in cui il profilo supera `soglia` (buchi fino a 1 m tollerati): [inizio, fine] in metri. */
function trattoAlto(p: { x0: number; passo: number; q: Float64Array }, soglia: number): [number, number] | null {
  let migliore: [number, number] | null = null, inizio = -1, buco = 0;
  const chiudi = (fine: number) => { if (inizio >= 0 && (!migliore || fine - inizio > migliore[1] - migliore[0])) migliore = [inizio, fine]; inizio = -1; };
  for (let i = 0; i < p.q.length; i++) {
    if (p.q[i]! >= soglia) { if (inizio < 0) inizio = i; buco = 0; }
    else if (inizio >= 0 && ++buco > 4) chiudi(i - buco + 1);
  }
  chiudi(p.q.length - buco);
  const m = migliore as [number, number] | null;
  return m ? [p.x0 + m[0] * p.passo, p.x0 + m[1] * p.passo] : null;
}

/**
 * @param impronta  contorno dell'edificio in pianta (unità del file)
 * @param prospetti da `trovaProspetti`
 * @param lati      per i prospetti senza scritta in comune: direzione da cui sono visti, scelta dall'utente (indice vista → normale)
 */
export function altezzeDaProspetti(impronta: P2[], prospetti: ProspettoFile[], fattore: number, lati: Record<number, P2> = {}): AltezzeProspetti {
  const avvisi: string[] = [], abbinamenti: AbbinamentoProspetto[] = [];
  const f = fattore > 0 ? fattore : 1;
  // centro dell'ingombro (la media dei vertici pende verso i lati con più spigoli)
  const cx = (Math.min(...impronta.map((p) => p[0])) + Math.max(...impronta.map((p) => p[0]))) / 2, cy = (Math.min(...impronta.map((p) => p[1])) + Math.max(...impronta.map((p) => p[1]))) / 2;
  // direzioni possibili da cui guardare: le normali uscenti dei lati lunghi dell'impronta e i quattro assi
  const verso = areaConSegno(impronta) >= 0 ? 1 : -1, perimetro = impronta.reduce((s, p, i) => { const q = impronta[(i + 1) % impronta.length]!; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  const candidate: P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  impronta.forEach((p, i) => { const q = impronta[(i + 1) % impronta.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l >= perimetro * 0.08) candidate.push([((q[1] - p[1]) / l) * verso, (-(q[0] - p[0]) / l) * verso]); });
  const larghezzaPianta = (n: P2) => { const r: P2 = [-n[1], n[0]]; let a = Infinity, b = -Infinity; for (const p of impronta) { const s = p[0] * r[0] + p[1] * r[1]; if (s < a) a = s; if (s > b) b = s; } return { a, b, r }; };

  type Registrato = { profilo: ReturnType<typeof profiloPulito>; r: P2; centroPianta: number; centroProfilo: number };
  const registrati: Registrato[] = [];
  for (const p of prospetti) {
    const profilo = profiloPulito(p.analisi, p.correzione);
    const sommita = Math.max(...profilo.q);
    const base = { vista: p.vista, etichetta: p.etichetta, sommita: Math.round(sommita * 100) / 100 };
    const dir: P2 | null = lati[p.vista] ?? (p.versoPianta ? [p.versoPianta[0] - cx, p.versoPianta[1] - cy] : null);
    if (!dir || !(sommita > 1)) { abbinamenti.push({ ...base, normale: null, lato: "–", larghezzaProspetto: p.analisi.larghezza, larghezzaPianta: 0, usato: false, nota: !dir ? "non si sa da che lato è visto: manca una scritta in comune con la pianta (es. il nome della via)" : "profilo non leggibile" }); continue; }
    const dl = Math.hypot(dir[0], dir[1]) || 1, d: P2 = [dir[0] / dl, dir[1] / dl];
    // tra le direzioni vicine a quella della scritta vale quella per cui la larghezza dell'edificio nel prospetto torna con la pianta
    let scelta: { n: P2; scarto: number; voto: number; tratto: [number, number]; lp: number } | null = null;
    for (const n of candidate) {
      const allineata = n[0] * d[0] + n[1] * d[1];
      if (allineata < 0.42) continue; // entro 65° circa: le scritte stanno spesso verso uno spigolo
      const { a, b } = larghezzaPianta(n), lp = (b - a) * f;
      for (const quota of [0.75, 0.5, 0.25]) {
        const t = trattoAlto(profilo, sommita * quota); if (!t) continue;
        const scarto = Math.abs(t[1] - t[0] - lp) / lp, voto = scarto + (1 - allineata) * 0.05; // a parità di larghezza vale il lato più in asse con la scritta
        if (!scelta || voto < scelta.voto - 1e-9) scelta = { n, scarto, voto, tratto: t, lp };
      }
    }
    if (!scelta) { abbinamenti.push({ ...base, normale: null, lato: "–", larghezzaProspetto: p.analisi.larghezza, larghezzaPianta: 0, usato: false, nota: "nessun lato della pianta guarda in quella direzione" }); continue; }
    const { a, b, r } = larghezzaPianta(scelta.n), largoProspetto = scelta.tratto[1] - scelta.tratto[0];
    const ok = scelta.scarto <= 0.12;
    if (!ok) avvisi.push(`Prospetto del disegno ${p.vista + 1}${p.etichetta ? ` («${p.etichetta}»)` : ""}: l'edificio nel prospetto è largo ${largoProspetto.toFixed(1)} m, in pianta da quel lato ${scelta.lp.toFixed(1)} m. L'ho centrato, ma controlla le altezze da quel lato.`);
    registrati.push({ profilo, r, centroPianta: ((a + b) / 2) * f, centroProfilo: (scelta.tratto[0] + scelta.tratto[1]) / 2 });
    abbinamenti.push({ ...base, normale: scelta.n, lato: nomeLato(scelta.n), larghezzaProspetto: Math.round(largoProspetto * 10) / 10, larghezzaPianta: Math.round(scelta.lp * 10) / 10, usato: true, nota: ok ? (p.zeroRicavato ? "zero ricavato dagli altri prospetti (qui non ci sono i livelli)" : "") : "larghezza diversa dalla pianta: centrato" });
  }
  const vuoto = (): AltezzeProspetti => ({ corpi: [], abbinamenti, avvisi, quotaIn: () => null });
  if (!registrati.length) { avvisi.push("Nessun prospetto abbinato a un lato della pianta: le altezze restano da mettere a mano."); return vuoto(); }
  if (registrati.length === 1) avvisi.push("Ho un solo prospetto: le altezze valgono solo viste da quel lato.");

  // ---- quota di ogni punto dell'impronta: la più bassa tra i profili ----
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of impronta) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const cella = Math.max(0.5 / f, Math.max(x1 - x0, y1 - y0) / 400);
  const nx = Math.ceil((x1 - x0) / cella) + 2, ny = Math.ceil((y1 - y0) / cella) + 2, ox = x0 - cella, oy = y0 - cella;
  const quotaDi = (x: number, y: number): number => {
    let h = Infinity;
    for (const g of registrati) {
      const s = (x * g.r[0] + y * g.r[1]) * f - g.centroPianta + g.centroProfilo; // metri lungo il profilo
      const i = Math.round((s - g.profilo.x0) / g.profilo.passo);
      h = Math.min(h, i >= 0 && i < g.profilo.q.length ? g.profilo.q[i]! : 0);
    }
    return h;
  };
  const H = new Float32Array(nx * ny).fill(-1);
  let celle = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = ox + (i + 0.5) * cella, y = oy + (j + 0.5) * cella;
    if (!dentroPoligono([x, y], impronta)) continue;
    H[j * nx + i] = Math.max(0, quotaDi(x, y)); celle++;
  }
  if (!celle) return vuoto();
  const areaCella = cella * cella * f * f, areaTot = celle * areaCella;

  // ---- quote principali: fasce di mezzo metro con abbastanza superficie; le fasce vicine diventano una quota sola,
  //      la più alta del gruppo (a favore di sicurezza per la sfera rotolante) ----
  const fasce = new Map<number, number>();
  for (let k = 0; k < H.length; k++) if (H[k]! >= 0) { const q = Math.round(H[k]! * 2) / 2; fasce.set(q, (fasce.get(q) ?? 0) + 1); }
  const minima = Math.max(20, areaTot * 0.015) / areaCella;
  let quote = [...fasce.entries()].filter(([, n]) => n >= minima).map(([q, n]) => ({ q, n })).sort((a, b) => a.q - b.q);
  if (!quote.length) quote = [...fasce.entries()].sort((a, b) => b[1] - a[1]).slice(0, 1).map(([q, n]) => ({ q, n }));
  const gruppi: { da: number; a: number; n: number }[] = [];
  // una quota nuova comincia dove tra una fascia e la successiva c'è un salto di più di 1 m (o il gruppo supererebbe 3 m)
  for (const k of quote) { const u = gruppi[gruppi.length - 1]; if (u && k.q - u.a <= 1 && k.q - u.da <= 3) { u.a = k.q; u.n += k.n; } else gruppi.push({ da: k.q, a: k.q, n: k.n }); }
  while (gruppi.length > 6) { let im = 1; for (let i = 1; i < gruppi.length; i++) if (gruppi[i]!.n < gruppi[im]!.n) im = i; gruppi.splice(im, 1); }
  const livelli = gruppi.map((u) => Math.round(u.a * 10) / 10);
  // ogni punto va al gruppo che contiene la sua quota, altrimenti a quello più vicino
  const livelloDi = (h: number) => { let m = 0, d = Infinity; gruppi.forEach((u, i) => { const e = h < u.da ? u.da - h : h > u.a ? h - u.a : 0; if (e < d) { d = e; m = i; } }); return m; };

  // ---- corpi: tutta l'impronta alla quota più bassa, poi le parti che arrivano alle quote più alte ----
  const corpi: CorpoDaProspetti[] = [{ impronta, altezza: livelli[0]!, area: Math.abs(areaPoligono(impronta)) * f * f }];
  const idx = new Int8Array(nx * ny).fill(-1);
  for (let k = 0; k < H.length; k++) if (H[k]! >= 0) idx[k] = livelloDi(H[k]!);
  for (let l = 1; l < livelli.length; l++) {
    const m = new Uint8Array(nx * ny);
    for (let k = 0; k < idx.length; k++) if (idx[k]! >= l) m[k] = 1;
    for (const anello of anelliDaMaschera(m, nx, ny, ox, oy, cella)) {
      const area = areaConSegno(anello) * f * f;
      if (area < Math.max(10, areaTot * 0.004)) continue; // buchi e briciole
      const semplice = semplificaAnello(anello, cella * 1.2);
      if (semplice.length >= 3) corpi.push({ impronta: semplice, altezza: livelli[l]!, area: Math.round(area * 10) / 10 });
    }
  }
  if (livelli.length === 1) avvisi.push(`Dai prospetti risulta una sola quota: ${livelli[0]} m.`);
  avvisi.push("Altezze ricavate dai prospetti: è una proposta. I cortili interni e i volumi nascosti dietro altri non si vedono nei prospetti: controllali in Edificio 3D.");
  return {
    corpi, abbinamenti, avvisi,
    quotaIn: (x, y) => { const i = Math.floor((x - ox) / cella), j = Math.floor((y - oy) / cella); if (i < 0 || j < 0 || i >= nx || j >= ny) return null; const k = idx[j * nx + i]!; return k >= 0 ? livelli[k]! : null; },
  };
}
