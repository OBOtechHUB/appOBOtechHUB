/**
 * Questionario antisismico OBO: dati del cliente, del sito e tipologici richiesti. Si compila nell'app o si legge dal PDF
 * compilabile rimandato dal cliente; da ogni tipologico l'app propone un sistema OBO verificato, poi da adattare. Logica pura.
 */
import { calcolaSa, coeffSuolo, type Suolo, type Topografia } from "@/calcoli/antisismico/calcolo";
import { LUNGHEZZE, MENSOLE_OBO, MODELLI, PROFILI, calcolaSistema, type DatiSistema, type NomeProfilo } from "./sistemi";

export type Classe = "I" | "II" | "III" | "IV";
export type TipoPasserella = "Asolata" | "Chiusa" | "Grigliata" | "Traversini";
export interface Tipologico {
  attacco: "soffitto" | "parete" | null; passerella: TipoPasserella | null; larghezza: number | null; distanza: number | null; mensola: number | null;
  cavi: number | null; interasse: number | null; funzionale: boolean | null; tasselloMax: number | null; posizione: string;
}
export interface Questionario {
  azienda: string; indirizzo: string; email: string; tel: string; committente: string; luogo: string;
  zona: 1 | 2 | 3 | 4 | null; suolo: Suolo | null; classe: Classe | null; tassello: "C1" | "C2" | null; documentazione: boolean | null;
  edificio: string; requisiti: string; note: string; tipologici: Tipologico[];
}
export const TIPOLOGICO_VUOTO: Tipologico = { attacco: null, passerella: null, larghezza: null, distanza: null, mensola: null, cavi: null, interasse: null, funzionale: null, tasselloMax: null, posizione: "" };

/** ag/g per zona con probabilità 10 % in 50 anni (ritorno 475 anni), come nella legenda del questionario. */
export const AG_ZONA: Record<1 | 2 | 3 | 4, number> = { 1: 0.35, 2: 0.25, 3: 0.15, 4: 0.05 };
/** coefficiente d'importanza usato nei calcoli OBO (EN 1998-1: I 0,8 · II 1 · III 1,2 · IV 1,4) */
export const GAMMA_CLASSE: Record<Classe, number> = { I: 0.8, II: 1, III: 1.2, IV: 1.4 };

/** `agConClasse`: ag letta già per la classe d'uso (reticolo NTC con VR = VN·CU): il coefficiente d'importanza non si applica una seconda volta */
export interface DatiAzione { ag: number | null; F0: number; zSuH: number; qa: number; topografia?: Topografia | undefined; TaSuT1?: number | undefined; agConClasse?: boolean | undefined }
export interface Azione { ag: number; suolo: Suolo; S: number; gamma: number; ah: number; av: number; assunti: string[] }
/**
 * Accelerazioni di progetto con la formula dei calcoli OBO: ah = ag·S·γ·[3(1+z/H) − 0,5]/qa in risonanza (Ta = T1; altrimenti con il termine (1 − Ta/T1)²), av = 0,7·ah.
 * Dove il questionario è vuoto vale il caso più gravoso, come scritto nel questionario stesso.
 */
export function azioneSito(q: Pick<Questionario, "zona" | "suolo" | "classe">, d: DatiAzione): Azione {
  const assunti: string[] = [];
  if (!q.zona && d.ag == null) assunti.push("zona sismica 1");
  if (!q.suolo) assunti.push("sottosuolo più sfavorevole");
  const conClasse = d.ag != null && d.agConClasse === true;
  if (!q.classe && !conClasse) assunti.push("classe d'uso IV");
  const ag = d.ag ?? AG_ZONA[q.zona ?? 1], suolo = q.suolo ?? (["A", "B", "C", "D", "E"] as Suolo[]).reduce((m, s) => (coeffSuolo(s, d.F0, ag) > coeffSuolo(m, d.F0, ag) ? s : m));
  const sa = calcolaSa({ agSuG: ag, F0: d.F0, suolo, topografia: d.topografia ?? "T1", quotaZ: Math.min(1, Math.max(0, d.zSuH)), altezzaH: 1, TaSuT1: d.TaSuT1 ?? 1 });
  const S = sa.S, gamma = conClasse ? 1 : GAMMA_CLASSE[q.classe ?? "IV"], ah = (sa.SaSuG * gamma) / d.qa;
  return { ag, suolo, S, gamma, ah, av: 0.7 * ah, assunti };
}

/** Peso della passerella (kg/m): valori dei calcoli OBO dove ci sono, altrimenti stima dalla lamiera. */
export function pesoPasserella(tipo: TipoPasserella | null, larghezza: number): { peso: number; stimato: boolean } {
  if (tipo === "Asolata" && larghezza === 400) return { peso: 4.5, stimato: false };
  if (tipo === "Asolata" && larghezza === 200) return { peso: 2.6, stimato: false };
  if (tipo === "Asolata" && larghezza === 500) return { peso: 3.67, stimato: false };
  if (tipo === "Grigliata" && larghezza === 400) return { peso: 4.4, stimato: false };
  if (tipo === "Grigliata" && larghezza === 600) return { peso: 5.75, stimato: false };
  const base = tipo === "Traversini" ? 3 + 0.005 * larghezza : tipo === "Grigliata" ? 1.7 + 0.0068 * larghezza : 1.4 + 0.0085 * larghezza;
  return { peso: Math.round(base * 100) / 100, stimato: true };
}

export interface Proposta { dati: DatiSistema; note: string[] }
/** Sistema OBO per il tipologico richiesto: mensola, profilato e lunghezza più piccoli che risultano verificati. */
export function proponiSistema(t: Tipologico, ah: number, av: number): Proposta {
  const note: string[] = [], larghezza = t.larghezza ?? 400, cavi = t.cavi ?? 80, interasse = (t.interasse ?? 1500) / 1000;
  if (t.larghezza == null) note.push("larghezza della passerella non indicata: 400 mm");
  if (t.cavi == null) note.push("peso dei cavi non indicato: 80 kg/m");
  if (t.interasse == null) note.push("interdistanza non indicata: 1500 mm");
  const lungh = LUNGHEZZE.find((l) => l >= Math.max(t.mensola ?? 0, larghezza + 10)) ?? LUNGHEZZE[LUNGHEZZE.length - 1]!;
  if (t.mensola && lungh !== t.mensola) note.push(`mensola ${lungh} mm invece di ${t.mensola} mm (misura di serie adatta alla passerella)`);
  const pp = pesoPasserella(t.passerella, larghezza); if (pp.stimato) note.push("peso della passerella stimato");
  const z = t.distanza ?? 500; if (t.attacco !== "parete" && t.distanza == null) note.push("distanza dal soffitto non indicata: 500 mm");
  if (t.attacco == null) note.push("attacco non indicato: a soffitto");
  if (t.funzionale) note.push("mantenimento funzionale richiesto: servono sistemi certificati al fuoco, da verificare a parte");
  if (t.tasselloMax) note.push(`tassello lungo al massimo ${t.tasselloMax} mm: controllare la profondità di posa`);
  const kg = (cavi + pp.peso) * interasse, F = ((kg + 1.5) * 9.81 * (1 + av)) / 1000;
  const mens = (["AW 15", "AW 30", "AW 55"] as const).find((m) => MENSOLE_OBO[m]!.Famm >= F) ?? "AW 55";
  const pesoM = MENSOLE_OBO[mens]!.pesi[lungh] ?? Math.round((mens === "AW 15" ? 0.0013 : mens === "AW 30" ? 0.0029 : 0.0045) * lungh * 1000) / 1000;
  const base = MODELLI.find((m) => m.id === (t.attacco === "parete" ? "1" : "2"))!.dati;
  const piano = { ...base.piani[0]!, passerella: `${t.passerella ?? "Passerella"} ${larghezza}`, larghezza, pesoPasserella: pp.peso, cavi, mensola: mens, lunghezza: lungh, pesoMensola: pesoM, z };
  let dati: DatiSistema = { ...base, ah, av, interasse, piani: [piano] };
  if (t.attacco !== "parete") {
    dati = { ...dati, lunghezzaProfilo: Math.ceil((z + 50) / 100) * 100 };
    const p = (Object.keys(PROFILI) as NomeProfilo[]).filter((x) => x !== "US3K").find((x) => calcolaSistema({ ...dati, profilo: x }).usoMax <= 1);
    dati.profilo = p ?? "IS8K"; if (!p) note.push("nessun profilato basta: ridurre l'interdistanza o aggiungere controventi");
  }
  return { dati, note };
}

/** Valori dei campi del PDF compilabile (nome del campo → testo, oppure true/false per le caselle). */
export type CampiPdf = Record<string, string | boolean | null | undefined>;
export function daCampiPdf(c: CampiPdf): Questionario | null {
  if (!("Testo5" in c) || !("Tipologia passerella 1" in c)) return null;
  const s = (k: string) => String(c[k] ?? "").trim(), b = (k: string) => c[k] === true;
  const n = (k: string) => { const m = s(k).replace(/\./g, "").replace(",", ".").match(/\d+(?:\.\d+)?/); return m ? Number(m[0]) : null; };
  const scelta = <T,>(v: [string, T][]) => { const x = v.filter(([k]) => b(k)); return x.length === 1 ? x[0]![1] : null; };
  const riga = (i: number, sf: string, pr: string, primo: number, dr: [string, string]): Tipologico => {
    const t = (k: number) => n(`Testo${String(primo + k).padStart(3, "0")}`), f = s(dr[0]), l = s(dr[1]), p = s(`Tipologia passerella ${i}`);
    return { attacco: scelta([[sf, "soffitto" as const], [pr, "parete" as const]]), passerella: (["Asolata", "Chiusa", "Grigliata", "Traversini"] as const).find((x) => x === p) ?? null,
      larghezza: t(0), distanza: t(1), mensola: t(2), cavi: t(3), interasse: t(4), funzionale: f === "Si" ? true : f === "No" ? false : null, tasselloMax: l.startsWith("No") ? null : t(5), posizione: s(`Testo000${i}`) };
  };
  const tip = [riga(1, "Check Box001", "Check Box002", 1, ["Dropdown001", "Dropdown002"]), riga(2, "Check Box003", "Check Box004", 7, ["Dropdown003", "Dropdown004"]), riga(3, "Check Box005", "Check Box006", 13, ["Dropdown005", "Dropdown006"])];
  return {
    azienda: s("Testo1"), indirizzo: s("Testo2"), email: s("Testo3"), tel: s("Testo4"), committente: s("Testo5"), luogo: s("Testo6"),
    zona: scelta([["Check Box17", 1 as const], ["Check Box2", 2 as const], ["Check Box3", 3 as const], ["Check Box4", 4 as const]]),
    suolo: scelta([["Check Box5", "A" as const], ["Check Box6", "B" as const], ["Check Box7", "C" as const], ["Check Box8", "D" as const], ["Check Box9", "E" as const]]),
    classe: scelta([["Check Box11", "I" as const], ["Check Box12", "II" as const], ["Check Box13", "III" as const], ["Check Box20", "IV" as const]]),
    tassello: scelta([["Check Box1", "C1" as const], ["Check Box15", "C2" as const]]), documentazione: scelta([["Check Box10", true], ["Check Box16", false]]),
    edificio: s("Testo11"), requisiti: s("Testo13"), note: s("Zusätzliche Informationen die Sie uns mitteilen möchtenRow1"),
    tipologici: tip.filter((t) => t.attacco || t.larghezza != null || t.cavi != null || t.distanza != null),
  };
}
