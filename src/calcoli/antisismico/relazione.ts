/**
 * Relazione tecnica (Word, stile OBO) del calcolo antisismico degli impianti: dati sismici e dell'impianto,
 * accelerazione Sa, forza Fa, controventi, disposizione, carichi sugli ancoranti. Riferimenti: NTC 2018 §3.2.3 e §7.2.3,
 * EN 1998-1 §4.3.5. Nessun testo delle norme è copiato.
 */
import type { Blocco, Documento, Run } from "@/lib/docx";
import { PIEDE_OBO, dataLunga, el, firma, h1, it, oDc, p, tab, testataObo } from "@/calcoli/documenti/stileObo";
import { verificaAncoraggio, type DatiAncoraggio } from "@/calcoli/antisismico/ancorante";
import { azioniControvento, scegliTassello, type SceltaTassello } from "@/calcoli/staffaggi/tassello";
import { bloccoTassello } from "@/calcoli/staffaggi/relazioneTassello";
import { NOMI_ELEMENTO, NOMI_SUOLO, NOMI_TOPOGRAFIA, calcolaAntisismico, type DatiElemento, type DatiSismici } from "@/calcoli/antisismico/calcolo";

export interface IngressoRelazioneAntisismico {
  sismici: DatiSismici; elemento: DatiElemento; ancoraggio?: DatiAncoraggio | undefined;
  tassello?: SceltaTassello | undefined;
  /** accelerazione ah/g data dallo strutturista: sostituisce il calcolo dal sito */ ahNota?: number | undefined;
  committente?: string | undefined; opera?: string | undefined; comune?: string | undefined; codice?: string | undefined;
  tecnico?: string | undefined; albo?: string | undefined; logo?: Blocco | undefined; data?: Date;
}

export function relazioneAntisismico(x: IngressoRelazioneAntisismico): Documento {
  const s = x.sismici, e = x.elemento, r = calcolaAntisismico(s, e, x.ahNota), data = x.data ?? new Date();
  const k = (v: number, d = 2) => it(v, d);
  const B: Blocco[] = [
    ...testataObo("Relazione tecnica – azione sismica sugli impianti", "Controventi e staffaggi antisismici · NTC 2018 §7.2.3", x.logo),
    tab(["Dato", "Valore"], [
      ["Committente", oDc(x.committente, "committente")], ["Opera", oDc(x.opera, "descrizione dell'opera")],
      ["Comune", oDc(x.comune, "comune")], ["Codice progetto", oDc(x.codice, "codice CRM / numero progetto")], ["Data", dataLunga(data)],
    ], [4, 8]),
    h1("1. Oggetto"),
    p(`La relazione determina l'azione sismica sull'impianto (${NOMI_ELEMENTO[e.tipo].toLowerCase()}) con il metodo statico equivalente per gli elementi non strutturali e ricava le forze nei controventi, la loro disposizione e i carichi da trasmettere agli ancoranti. Le azioni vanno confrontate con i carichi ammessi dei prodotti scelti (binari, aste, ancoranti con valutazione tecnica europea).`),
    ...(x.ahNota != null ? [
      h1("2. Dati sismici del sito"), p("Le accelerazioni di progetto sono indicate dal progettista strutturale dell'edificio."),
      h1("3. Accelerazione sull'elemento"), p(`Accelerazione orizzontale di progetto ah = ${k(x.ahNota, 3)} g, comprensiva del coefficiente d'importanza e del fattore di comportamento: Fa = ah · Wa.`),
    ] : [
    h1("2. Dati sismici del sito"),
    tab(["Grandezza", "Valore"], [
      ["Accelerazione orizzontale ag/g (suolo A, stato limite considerato)", k(s.agSuG, 3)], ["Fattore F0", k(s.F0, 2)],
      ["Categoria di sottosuolo", NOMI_SUOLO[s.suolo]], ["Categoria topografica", NOMI_TOPOGRAFIA[s.topografia]],
      ["Coefficiente di suolo Ss", k(r.sa.Ss, 3)], ["Coefficiente topografico St", k(r.sa.St, 2)], ["S = Ss · St", k(r.sa.S, 3)],
      ["Quota relativa Z/H del fissaggio", k(s.altezzaH > 0 ? s.quotaZ / s.altezzaH : 0, 2)], ["Rapporto Ta/T1", k(s.TaSuT1, 2)],
    ], [7, 5]),
    h1("3. Accelerazione sull'elemento"),
    p(`Sa/g = (ag/g) · S · [3 (1 + Z/H) / (1 + (1 − Ta/T1)²) − 0,5], non minore di (ag/g) · S (EN 1998-1 §4.3.5.2; per Sa la NTC 2018 §7.2.3 rimanda a documenti di comprovata validità). Con i dati inseriti il fattore di amplificazione vale ${k(r.sa.fattoreAmplificazione, 2)} e Sa = ${k(r.sa.SaSuG, 3)} g.`),
    ]),
    h1("4. Dati dell'impianto"),
    tab(["Grandezza", "Valore"], [
      ["Tipo", NOMI_ELEMENTO[e.tipo]], ["Peso per metro in esercizio", `${k(e.pesoMetro, 1)} kg/m`], ["Lunghezza del tratto", `${k(e.lunghezza, 1)} m`],
      ["Passo dei controventi trasversali / longitudinali", `${k(e.passoTrasv, 1)} m / ${k(e.passoLong, 1)} m`], ["Interasse dei sostegni verticali", `${k(e.passoSostegni, 2)} m`],
      ["Baricentro sotto il piano di fissaggio", `${k(e.quotaBaricentro, 2)} m`], ["Altezza di attacco del controvento", `${k(e.altezzaAttacco, 2)} m`], ["Inclinazione del controvento", `${k(e.angolo, 0)}°`],
      ...(x.ahNota != null ? [] : [["Coefficiente d'importanza γa / fattore qa", `${k(e.gammaA, 2)} / ${k(e.qa, 2)}`]]), ["Controvento in asta filettata", `M${e.asta}, classe ${e.classe}`],
    ], [7, 5]),
    h1("5. Forze sismiche e controventi"),
    p("Fa = Sa · Wa · γa / qa (NTC 2018 [7.2.1]; γa è il coefficiente d'importanza di EN 1998-1, pari a 1 se l'importanza è già compresa in ag), con Wa peso della parte di impianto portata da ciascun controvento. Lo sforzo assiale nel controvento vale Fa / cos α; sull'attacco si ha il taglio Fa e una componente verticale Fa · tan α."),
    tab(["Grandezza", "Trasversale", "Longitudinale"], [
      ["Lunghezza portata da un controvento (m)", k(r.trasv.tributaria, 1), k(r.long.tributaria, 1)],
      ["Peso Wa (kN)", k(r.trasv.Wa, 3), k(r.long.Wa, 3)], ["Forza sismica Fa (kN)", k(r.trasv.Fa, 3), k(r.long.Fa, 3)],
      ["Sforzo assiale nel controvento (kN)", k(r.trasv.N, 3), k(r.long.N, 3)], ["Componente verticale sull'attacco (kN)", k(r.trasv.Vv, 3), k(r.long.Vv, 3)],
      ["Lunghezza del controvento (m)", k(r.trasv.Lc, 2), k(r.long.Lc, 2)], ["Snellezza λ dell'asta", k(r.trasv.lambda, 0), k(r.long.lambda, 0)],
      ["Resistenza a trazione dell'asta (kN)", k(r.trasv.Nt, 2), k(r.long.Nt, 2)], ["Utilizzo a trazione", k(r.trasv.usoTrazione, 2), k(r.long.usoTrazione, 2)],
      ["Carico critico di Eulero (kN)", k(r.trasv.Ncr, 2), k(r.long.Ncr, 2)], ["N / Ncr in compressione", k(r.trasv.usoCompressione, 2), k(r.long.usoCompressione, 2)],
    ], [6, 3, 3]),
    h1("6. Disposizione dei controventi"),
    p(`Su ${k(e.lunghezza, 1)} m: ${r.disp.nTrasv} controventi trasversali (passo ${k(r.disp.passoTrasvReale, 2)} m, a ${r.disp.posizioniTrasv.map((v) => k(v, 1)).join(" · ")} m dall'inizio) e ${r.disp.nLong} longitudinali (a ${r.disp.posizioniLong.map((v) => k(v, 1)).join(" · ")} m). Il controvento va previsto nelle due direzioni, perché la forza sismica agisce nei due versi; ai cambi di direzione servono controventi per entrambe le direzioni orizzontali.`),
    h1("7. Carichi sugli ancoranti"),
    tab(["Ancorante", "Trazione (kN)", "Taglio (kN)"], [
      ["Attacco del controvento (peggiore dei due)", k(r.anc.trazione, 3), k(r.anc.taglio, 3)],
      ["Sostegno verticale (carico permanente, per pendino)", k(r.anc.pesoPendino, 3), "—"],
    ], [6, 3, 3]),
    p("Sono carichi di calcolo da confrontare con la resistenza dell'ancorante scelto (valutazione tecnica europea, verifica secondo EN 1992-4 in classe sismica C1 o C2 dove richiesta)"+(x.tassello || x.ancoraggio ? ": vedi il punto 7.1." : ": la verifica dell'ancorante non è compresa in questa relazione.")),
  ];
  if (x.tassello) B.push(h1("7.1 Fissaggio al calcestruzzo (EN 1992-4)"), ...bloccoTassello(scegliTassello(azioniControvento(r), x.tassello), x.tassello));
  if (x.ancoraggio) {
    const a = x.ancoraggio, va = verificaAncoraggio(a, r.anc.trazione, r.anc.taglio);
    B.push(h1("7.1 Verifica dell'ancoraggio (EN 1992-4)"),
      p(`Gruppo di ${va.n} ancorant${va.n > 1 ? "i" : "e"} (${a.nx} × ${a.ny}), hef = ${k(a.hef, 0)} mm, diametro ${k(a.dnom, 0)} mm, calcestruzzo fck = ${k(a.fck, 0)} N/mm² ${a.fessurato ? "fessurato" : "non fessurato"}, spessore ${k(a.h, 0)} mm; bordi c1 = ${a.c1 > 0 ? k(a.c1, 0) + " mm" : "lontano"}, c2 = ${a.c2 > 0 ? k(a.c2, 0) + " mm" : "lontano"}. ${a.sismica ? `Verifica sismica secondo l'Allegato C, gioco ${a.giocoRiempito ? "riempito" : "non riempito"}.` : "Verifica statica."} Resistenze dell'ancorante dall'ETA: NRk,s = ${k(a.NRks, 1)} kN, NRk,p = ${k(a.NRkp, 1)} kN, VRk,s = ${k(a.VRks, 1)} kN.`),
      tab(["Verifica", "Azione (kN)", "Resistenza (kN)", "Utilizzo"], [
        ...va.trazione.map((v) => [`Trazione – ${v.nome}`, k(v.Ed, 3), k(v.Rd, 3), `${k(v.uso * 100, 0)} %`]),
        ...va.taglio.map((v) => [`Taglio – ${v.nome}`, k(v.Ed, 3), k(v.Rd, 3), `${k(v.uso * 100, 0)} %`]),
        [`Interazione (${va.formulaInterazione})`, "—", "—", k(va.interazione, 2)],
      ], [6, 2, 2, 2]),
      p(`Esito: ${va.esito === "dati mancanti" ? "rotture del calcestruzzo verificate; mancano le resistenze dell'acciaio dall'ETA" : va.esito}.`), el(...va.avvisi));
  }
  if (r.avvisi.length) B.push(h1("8. Avvisi"), el(...r.avvisi));
  B.push(h1(r.avvisi.length ? "9. Limiti" : "8. Limiti"), p("Metodo statico equivalente, azione sismica orizzontale; l'azione verticale è trascurata. L'impianto va vincolato con dispositivi meccanici, senza contare sull'attrito (NTC 2018 §7.2.4). La verifica dei prodotti, degli ancoranti e dell'interazione con la struttura spetta al progettista. Calcolo di supporto da validare da tecnico abilitato."));
  B.push(...firma(`${x.comune || "Luogo"}, ${dataLunga(data)}`, "Il progettista", [...oDc(x.tecnico, "nome del progettista"), ...(x.albo ? [{ t: ` · ${x.albo}` } as Run] : [])]));
  return { blocchi: B, titolo: "Relazione antisismica", autore: "OBO Bettermann", piede: PIEDE_OBO };
}
