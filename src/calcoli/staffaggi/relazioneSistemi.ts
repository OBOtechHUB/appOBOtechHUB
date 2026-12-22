/** Relazione tecnica (Word, stile OBO) dei sistemi antisismici: dati del questionario, azione sismica, verifiche e materiali. */
import type { Blocco, Documento, Run } from "@/lib/docx";
import { PIEDE_OBO, dataLunga, el, firma, h1, it, oDc, p, tab, testataObo } from "@/calcoli/documenti/stileObo";
import { PROFILI, calcolaSistema, distintaSistema, type DatiSistema } from "./sistemi";
import { bloccoTassello } from "./relazioneTassello";
import { TASSELLO_VUOTO, azioniSistema, scegliTassello, type SceltaTassello } from "./tassello";
import type { Azione, Questionario } from "./questionario";

export interface SistemaRelazione { nome: string; posizione: string; dati: DatiSistema }
export interface IngressoRelazioneSistemi { q: Questionario; azione: Azione | null; ah: number; av: number; fonte: string; sistemi: SistemaRelazione[]; tassello?: SceltaTassello | undefined; codice?: string | undefined; tecnico?: string | undefined; albo?: string | undefined; logo?: Blocco | undefined; data?: Date }

const NOMI = { parete: "mensola a parete", binario: "mensola su binario a parete", soffitto: "profilato a soffitto con mensole", barra: "barre filettate con traverso", telaio: "telaio a soffitto" } as const;

export function relazioneSistemi(x: IngressoRelazioneSistemi): Documento {
  const { q } = x, data = x.data ?? new Date(), k = (v: number, c = 2) => it(v, c), B: Blocco[] = [
    ...testataObo("Relazione tecnica – staffaggi antisismici", "Sistemi portacavi OBO · NTC 2018, EN 1998-1, EN 61537", x.logo),
    tab(["Dato", "Valore"], [["Azienda", oDc(q.azienda, "azienda")], ["Committente", oDc(q.committente, "committente")], ["Luogo", oDc(q.luogo, "indirizzo o coordinate")], ["Codice progetto", oDc(x.codice, "codice CRM / numero progetto")], ["Data", dataLunga(data)]], [4, 8]),
    h1("1. Dati sismici"),
    tab(["Grandezza", "Valore"], [
      ["Zona sismica", q.zona ? String(q.zona) : "non indicata"], ["Categoria di sottosuolo", q.suolo ?? "non indicata"], ["Classe d'uso", q.classe ?? "non indicata"], ["Categoria degli ancoranti", "C2 (NTC 2018 §11.4.1)"],
      ...(x.azione ? [["ag/g su suolo rigido", k(x.azione.ag, 3)], ["Coefficiente di suolo S", k(x.azione.S, 2)], ["Coefficiente d'importanza γ", k(x.azione.gamma, 2)]] : []),
      ["Accelerazione orizzontale ah", `${k(x.ah, 3)} g`], ["Accelerazione verticale av", `${k(x.av, 3)} g`], ["Origine dei valori", x.fonte],
    ], [6, 6]),
    p("Le accelerazioni di progetto devono essere confermate dal progettista strutturale dell'edificio."),
    ...(x.azione?.assunti.length ? [p(`Dati non indicati nel questionario, assunti nel caso più gravoso: ${x.azione.assunti.join(", ")}.`)] : []),
  ];
  x.sistemi.forEach((s, i) => {
    const d = s.dati, r = calcolaSistema(d), par = d.tipo === "parete" || d.tipo === "binario";
    B.push(h1(`${i + 2}. ${s.nome}`),
      tab(["Grandezza", "Valore"], [
        ["Sistema", NOMI[d.tipo]], ["Posizione", oDc(s.posizione, "piano dell'edificio")], ["Interasse dei supporti", `${k(d.interasse, 2)} m`],
        ...(par ? [] : d.tipo === "barra" ? [["Barre", `2 × M${d.barra}`]] : [["Profilato", `${d.tipo === "telaio" ? "2 × " : ""}${PROFILI[d.profilo].nome} L ${k(d.lunghezzaProfilo, 0)} mm`]]),
        ...(par ? d.piani.slice(0, 1) : d.piani).map((q2, j) => [`Piano ${j + 1}`, `${q2.passerella}, ${k(q2.larghezza, 0)} mm, cavi ${k(q2.cavi, 1)} kg/m${d.tipo === "telaio" || d.tipo === "barra" ? "" : `, mensola ${q2.mensola} L ${k(q2.lunghezza, 0)} mm`}${par ? "" : `, ${k(q2.z, 0)} mm dal soffitto`}`]),
        ["Carico su un supporto", `${k(r.Gtot, 2)} kN`], ["Forza sismica orizzontale / verticale", `${k(r.Fh, 3)} / ${k(r.Fv, 3)} kN`],
        ...(par ? [] : [["Ingombro (altezza × larghezza)", `${k(r.ingombro.altezza, 0)} × ${k(r.ingombro.larghezza, 0)} mm`]]),
      ], [5, 7]),
      tab(["Combinazione", "N (kN)", "My (Nm)", "Mz (Nm)"], r.combinazioni.map((c) => [c.nome, k(c.s.N, 2), k(c.s.My, 0), k(c.s.Mz, 0)]), [5, 2, 2.5, 2.5]),
      tab(["Verifica", "Utilizzo", "Dettagli"], r.verifiche.map((v) => [v.nome, `${k(v.uso * 100, 0)} %`, v.dettagli]), [4.5, 1.5, 6]),
      p(!r.adatto ? "Esito: sistema NON adatto alle zone sismiche." : r.usoMax <= 1 ? `Esito: mensole e profilati verificati, utilizzo massimo ${k(r.usoMax * 100, 0)} %.` : "Esito: NON verificato."));
    if (d.tipo !== "barra") { const t = { ...TASSELLO_VUOTO, ...x.tassello }; B.push(...bloccoTassello(scegliTassello(azioniSistema(d, r), t), t)); }
    if (r.avvisi.length) B.push(el(...r.avvisi));
    B.push(tab(["Materiale", "Per supporto", `Totale su ${k(d.lunghezzaTratta, 0)} m`], distintaSistema(d).map((v) => [v.descrizione, v.perSupporto ? `${k(v.perSupporto, 0)} ${v.unita}` : "—", `${k(v.totale, 0)} ${v.unita}`]), [7, 2.5, 2.5]));
  });
  B.push(h1(`${x.sistemi.length + 2}. Limiti`), p("Il calcolo vale per i carichi e le misure indicati; un sistema dello stesso tipo con prestazioni inferiori (mensola, carico, altezza) è coperto da quello verificato. Non sono compresi le piastre di testa, la viteria e il mantenimento funzionale al fuoco. Calcolo di supporto da validare da tecnico abilitato."),
    ...firma(`${q.luogo || "Luogo"}, ${dataLunga(data)}`, "Il progettista", [...oDc(x.tecnico, "nome del progettista"), ...(x.albo ? [{ t: ` · ${x.albo}` } as Run] : [])]));
  return { blocchi: B, titolo: "Relazione staffaggi antisismici", autore: "OBO Bettermann", piede: PIEDE_OBO };
}
