import { useSyncExternalStore } from "react";
import { verificaSchema } from "@/calcoli/verifiche/verifiche";
import { z } from "zod";
import { modelloSchema, astaSchema, conduttoreSchema } from "@/calcoli/edificio/tipi";
import { computoIniziale, computoSchema, datiIniziali, edificioSchema, leggiStatoBase, sostituisciStatoBase, impostaSalvataggioLocale, type DatiComputo } from "./progettoStore";
import {particolareSchema} from "@/calcoli/particolari/selezione";
export const componenteSchema = z.object({ tipo: z.string().max(100).optional(), x: z.number().finite(), y: z.number().finite(), z: z.number().finite(), rotazione: z.number().finite().optional(), codiceOBO: z.string().max(100).optional() });
export type Componente = z.infer<typeof componenteSchema>;
const distintaSchema = z.array(z.object({ codice: z.string().max(100), descrizione: z.string().max(500), quantita: z.number().finite().min(0), unita: z.enum(["m","pz"]), riferimento: z.string().max(100).optional() })).max(2000);
export const picchettoSchema = z.object({ id: z.string(), x: z.number().finite(), y: z.number().finite(), z: z.number().finite(), lunghezza: z.number().finite().positive(), diametro: z.number().finite().positive().optional(), codiceOBO: z.string().default("") });
export const separazioneSchema = z.object({ modoKc: z.enum(["semplificato", "dettagliato"]), kcUno: z.boolean().optional(), iscon: z.object({ versione: z.enum(["basic", "pro", "proplus", "premium"]), materiale: z.enum(["aria", "solido"]), l: z.number().finite().nonnegative().max(1000).nullable(), esigenze: z.object({ verniciabile: z.boolean(), atex: z.boolean(), protezioneMeccanica: z.boolean(), tensioniContatto: z.boolean() }).partial().optional() }).nullable().optional(), ki: z.number().positive().max(1).nullable(), kmSolido: z.number().positive().max(1).nullable(), punti: z.array(z.object({ id: z.string().max(100), descrizione: z.string().max(200), l: z.number().finite().nonnegative(), d: z.number().finite().nonnegative(), materiale: z.enum(["aria", "solido", "frp"]) })).max(200) });
export const pianoVerificheSchema = z.object({ critico: z.boolean(), intervalli: z.object({ visiva: z.number().positive().max(20), completa: z.number().positive().max(20), critica: z.number().positive().max(20) }).nullable() });
export const terraSchema = z.object({ tipo: z.enum(["A", "B", "fondazione"]), distanzaAnello: z.number().finite().positive(), profondita: z.number().finite().positive(), lunghezzaPicchetto: z.number().finite().positive(), latoMagliaFondazione: z.number().finite().positive(), picchettiSuAnello: z.boolean(), l1: z.number().finite().nonnegative().nullable(), distinta: distintaSchema });
export const revisioneSchema = z.object({ rev: z.string().max(10), data: z.string().max(40), autore: z.string().max(200), descrizione: z.string().max(1000), impronta: z.string().max(40), archiviata: z.boolean().default(false) });
export const emissioneSchema = z.object({ stato: z.enum(["bozza", "emesso"]), rev: z.string().max(10).nullable(), impronta: z.string().max(40).nullable() });
const t200 = z.string().max(200).default("");
const sn = z.enum(["no", "si", "da-verificare"]);
const naturale = z.enum(["no", "si-collegato", "si-da-collegare", "si-da-verificare"]);
const nNull = z.number().finite().nullable().default(null);
export const relazioneSchema = z.object({
  committente: t200, indirizzoCommittente: t200, cittaCommittente: t200, provincia: t200, titoloOpera: z.string().max(300).default(""), destinazione: z.string().max(500).default(""), luogo: z.string().max(100).default("Rivoli"), descrizione: z.string().max(20000).default(""),
  // intervento e attestato NG/NSG
  tipoIntervento: z.enum(["nuovo", "adeguamento", "integrazione"]).default("nuovo"), ngFornitore: t200, ngData: t200, nsgAttestato: nNull,
  // stato di fatto (sopralluogo)
  parapetto: naturale.default("no"), strutturaMetallica: naturale.default("no"), armature: sn.default("no"), coperturaMetallica: z.boolean().default(false),
  calateEsistenti: z.enum(["nessuna", "naturali", "in-getto", "esterne"]).default("nessuna"), calateNumero: nNull, calateInterasse: nNull,
  terraEsistente: z.enum(["nessuno", "anello", "fondazione", "picchetti", "misto"]).default("nessuno"), terraCollegataAltri: z.boolean().default(false), spdEsistenti: sn.default("no"),
  impiantiCopertura: z.string().max(2000).default(""), altezzaImpianti: nNull,
  // captazione
  fissaggioAste: z.enum(["putrella", "parapetto", "treppiede", "basamento", "parete", "misto"]).default("misto"), ventoKmh: nNull, margineSicurezza: z.number().finite().min(0).max(10).default(1),
  corpi: z.record(z.object({ altezzaDaProteggere: nNull, nota: z.string().max(1000).default(""), metallica: z.boolean().default(false) })).default({}),
  putrellaProfilo: z.string().max(20).default(""), putrellaSpessore: nNull,
  valutazioneEconomica: z.boolean().default(false), tecnico: t200, albo: t200,
  // impresa installatrice e verifiche
  impresaNome: t200, impresaSede: t200, impresaPiva: z.string().max(40).default(""), impresaCciaa: t200, impresaResponsabile: t200,
  luogoDiLavoro: z.boolean().default(false), ambienteSevero: z.boolean().default(false), dataMessaEsercizio: z.string().max(10).default(""),
  lingua: z.enum(["it", "en"]).default("it"),
});
/** Sopralluogo da tablet: foto (nello storage "sopralluoghi"), misure e checklist del verbale di prima verifica, firma. */
const numOpz = z.number().finite().nullable().default(null);
export const sopralluogoSchema = z.object({
  foto: z.array(z.object({ id: z.string().max(60), percorso: z.string().max(300), didascalia: z.string().max(300).default(""), data: z.string().max(40).default(""), lat: z.number().finite().nullable().default(null), lon: z.number().finite().nullable().default(null), inRelazione: z.boolean().default(true),
    /** foto di una misura: calata e grandezza (continuità / terra) */ calata: z.string().max(20).default(""), misura: z.enum(["", "continuita", "terra", "terra-totale"]).default(""),
    /** promemoria: particolare da ricordare, impianto esistente, altro */ categoria: z.enum(["", "particolare", "impianto", "attraversamento", "compartimentazione", "canalina", "altro"]).default(""), nota: z.string().max(1000).default("") })).max(120).default([]),
  appunti: z.string().max(5000).default(""),
  /** messaggi vocali (storage "sopralluoghi"): generali o legati a una foto (`foto` = id della foto) */
  vocali: z.array(z.object({ id: z.string().max(60), percorso: z.string().max(300), data: z.string().max(40).default(""), durata: z.number().finite().min(0).max(3600).default(0),
    foto: z.string().max(60).default(""), testo: z.string().max(2000).default("") })).max(100).default([]),
  dataVerifica: z.string().max(10).default(""), verificatore: z.string().max(200).default(""), strumenti: z.string().max(300).default(""), condizioni: z.string().max(200).default(""),
  calate: z.array(z.object({ nome: z.string().max(20), continuita: numOpz, resistenza: numOpz, giunto: z.boolean().nullable().default(null), note: z.string().max(300).default("") })).max(200).default([]),
  resistenzaTotale: numOpz, metodo: z.string().max(100).default(""),
  esiti: z.record(z.object({ esito: z.enum(["C", "NC", "NA"]), nota: z.string().max(300).default("") })).default({}),
  spd: z.array(z.object({ quadro: z.string().max(100).default(""), tipo: z.string().max(100).default(""), indicatoreOk: z.boolean().nullable().default(null), collegatoOk: z.boolean().nullable().default(null) })).max(40).default([]),
  esitoFinale: z.enum(["", "conforme", "non-conforme"]).default(""), note: z.string().max(3000).default(""),
  /** firma del verificatore: PNG come data URL (max ~150 kB) */
  firma: z.string().max(200000).default(""), firmatoIl: z.string().max(40).default(""),
});
export type Sopralluogo = z.infer<typeof sopralluogoSchema>;
/** Sopralluogo dell'app Antincendio (Marco 14/12/2026): stesse foto, appunti e vocali del sopralluogo LPS, salvati a parte nel progetto. */
export const sopralluogoAntincendioSchema = sopralluogoSchema.pick({ foto: true, appunti: true, vocali: true });
export type SopralluogoAntincendio = z.infer<typeof sopralluogoAntincendioSchema>;
export const offertaSchema = z.object({
  scontoPercento: z.number().finite().min(0).max(100).default(0), scontiFamiglia: z.record(z.number().finite().min(0).max(100)).default({}),
  prezziManuali: z.record(z.number().finite().nonnegative()).default({}), arrotondaConfezioni: z.boolean().default(true),
  destinatario: z.string().max(300).default(""), riferimento: z.string().max(300).default(""), validitaGiorni: z.number().int().min(1).max(365).default(30), note: z.string().max(5000).default(""),
});
/** Vento e zavorre delle aste (pagina /vento): località e parametri NTC 2018 / EN 1991-1-4. Fuori dall'impronta delle revisioni. */
export const ventoSchema = z.object({
  zona: z.number().int().min(1).max(9).default(1), altitudine: z.number().finite().min(0).max(3000).default(200),
  categoria: z.enum(["I", "II", "III", "IV", "V"]).default("III"), quotaBase: z.number().finite().min(0).max(300).default(0),
  mu: z.number().finite().min(0.1).max(1).default(0.4), regione: z.string().max(100).default(""), provincia: z.string().max(100).default(""),
  interasseParete: z.number().finite().min(0.1).max(5).default(0.5), materialeParete: z.enum(["AL", "VA", "FT"]).default("AL"),
});
export type DatiVento = z.infer<typeof ventoSchema>;
/** Documentazione del progetto (primo passo): file nello storage "documentazione-progetti"; si nasconde, non si cancella. */
export const documentoProgettoSchema = z.object({ id: z.string().max(60), nome: z.string().max(260), percorso: z.string().max(400), categoria: z.enum(["planimetria", "prospetti", "relazione", "atex", "foto", "altro"]).default("altro"), dimensione: z.number().nonnegative().default(0), data: z.string().max(40).default(""), autore: z.string().max(200).default(""), nota: z.string().max(500).default(""), nascosto: z.boolean().default(false), parti: z.number().int().min(1).max(200).optional(),
  /** salvato compresso (gzip, senza perdita di dati: Marco 08/12/2026) e quanto occupa nell'archivio; all'apertura si decomprime */ compresso: z.literal("gzip").optional(), salvato: z.number().nonnegative().optional(),
  /** tolto dal progetto con «Elimina» (Marco 04/12/2026): non compare più da nessuna parte, ma il file resta nell'archivio e la voce resta nei dati (chi, quando) */
  eliminato: z.object({ il: z.string().max(40), da: z.string().max(200) }).optional() });
export type DocumentoProgetto = z.infer<typeof documentoProgettoSchema>;
export const antenneSchema = z.object({ tipo: z.enum(["tetto", "palo", "traliccio"]), lpl: z.enum(["I","II","III","IV"]), quotaPiano: z.number().finite().min(0).max(1000), sommita: z.number().finite().min(0).max(500), sbraccio: z.number().finite().min(0).max(50), astaPunta: z.number().finite().min(0).max(600).nullable(), distanzaReale: z.number().finite().min(0).max(100), lunghezzaCalata: z.number().finite().min(0).max(1000), numeroCalate: z.number().int().min(1).max(50), calateAuto: z.boolean().optional(), quotaApparatoBasso: z.number().finite().min(0).max(1000).nullable().optional(), apparecchi: z.array(z.object({ id: z.string().max(100), nome: z.string().max(120), quota: z.number().finite().min(0).max(1000), altezza: z.number().finite().min(0).max(200) })).max(50).optional(), struttura: z.enum(["metallica", "armata", "isolante"]).optional(), distanzaImpianti: z.number().finite().min(0).max(100).optional(), isconFinoATerra: z.boolean().optional(), lAuto: z.boolean().optional(), calateDistanziate: z.boolean().optional(), obiettivo: z.enum(["antenne", "basso"]).optional(), versione: z.enum(["basic", "pro", "proplus", "premium"]).nullable().optional(), ki: z.number().positive().max(1).nullable(), cavi: z.object({ coassiali: z.boolean(), fibraMetallica: z.boolean(), fibraDielettrica: z.boolean(), alimentazione: z.boolean() }), lpsEdificio: z.boolean(), note: z.string().max(5000).optional() });
export const paloSchema = z.object({ lpl: z.enum(["I","II","III","IV"]), quotaPunta: z.number().finite().min(0).max(1000), quotaCollegamento: z.number().finite().min(0).max(1000), mastoIsolato: z.number().finite().min(0).max(100), materiale: z.enum(["aria", "solido"]),
  apparati: z.array(z.object({ id: z.string().max(100), nome: z.string().max(120), quota: z.number().finite().min(0).max(1000), sbraccio: z.number().finite().min(0).max(100), distanza: z.number().finite().min(0).max(100) })).max(50),
  esigenze: z.object({ verniciabile: z.boolean(), atex: z.boolean(), protezioneMeccanica: z.boolean(), tensioniContatto: z.boolean() }).partial(), conduttori: z.number().int().min(1).max(4).nullable(), versione: z.enum(["basic", "pro", "proplus", "premium"]).nullable().optional(), ki: z.number().positive().max(1).nullable() });
/** App Antisismico di OBO Hub (Marco 21/12/2026): dati sismici del sito e dell'impianto da controventare. */
export const antisismicoSchema = z.object({
  sismici: z.object({ agSuG: z.number().finite().min(0).max(2), F0: z.number().finite().min(1).max(4), suolo: z.enum(["A","B","C","D","E"]), topografia: z.enum(["T1","T2","T3","T4"]), quotaZ: z.number().finite().min(0).max(1000), altezzaH: z.number().finite().min(0).max(1000), TaSuT1: z.number().finite().min(0).max(10) }),
  elemento: z.object({ tipo: z.enum(["tubazione","canale","passerella","altro"]), pesoMetro: z.number().finite().min(0).max(100000), lunghezza: z.number().finite().min(0).max(10000), passoTrasv: z.number().finite().min(0.1).max(100), passoLong: z.number().finite().min(0.1).max(100), passoSostegni: z.number().finite().min(0.1).max(100), quotaBaricentro: z.number().finite().min(0).max(100), altezzaAttacco: z.number().finite().min(0.01).max(100), angolo: z.number().finite().min(5).max(85), gammaA: z.number().finite().min(0.1).max(5), qa: z.number().finite().min(0.5).max(5), asta: z.number().finite(), classe: z.enum(["5.8","8.8"]) }),
  /** verifica dell'ancoraggio secondo EN 1992-4 (resistenze dall'ETA inserite a mano) */
  ancoraggio: z.object({ nx: z.number().int().min(1).max(6), ny: z.number().int().min(1).max(6), sx: z.number().finite().min(0).max(5000), sy: z.number().finite().min(0).max(5000), hef: z.number().finite().min(10).max(1000), dnom: z.number().finite().min(4).max(60), fck: z.number().finite().min(12).max(90), fessurato: z.boolean(), h: z.number().finite().min(50).max(5000), c1: z.number().finite().min(0).max(10000), c2: z.number().finite().min(0).max(10000), NRks: z.number().finite().min(0).max(5000), NRkp: z.number().finite().min(0).max(5000), VRks: z.number().finite().min(0).max(5000), gammaMsN: z.number().finite().min(1).max(3), gammaMsV: z.number().finite().min(1).max(3), gammaInst: z.number().finite().min(1).max(2), k8: z.number().finite().min(1).max(3), sismica: z.boolean(), giocoRiempito: z.boolean() }).optional(),
});
/** Ancoraggio di una piastra con momenti (pagina /ancoraggio, EN 1992-4). */
export const ancoraggioPiastraSchema = z.object({ prodotto: z.string().max(200), dati: z.object({ lx: z.number().finite().min(20).max(5000), ly: z.number().finite().min(20).max(5000), nx: z.number().int().min(1).max(6), ny: z.number().int().min(1).max(6), sx: z.number().finite().min(1).max(5000), sy: z.number().finite().min(1).max(5000), N: z.number().finite().min(-10000).max(10000), Vx: z.number().finite().min(-10000).max(10000), Vy: z.number().finite().min(-10000).max(10000), Mx: z.number().finite().min(-10000).max(10000), My: z.number().finite().min(-10000).max(10000), Mz: z.number().finite().min(-10000).max(10000), tipo: z.enum(["chimico","meccanico"]), hef: z.number().finite().min(10).max(1000), d: z.number().finite().min(4).max(60), As: z.number().finite().min(5).max(3000), fck: z.number().finite().min(12).max(90), h: z.number().finite().min(50).max(20000), cxm: z.number().finite().min(0).max(20000), cxp: z.number().finite().min(0).max(20000), cym: z.number().finite().min(0).max(20000), cyp: z.number().finite().min(0).max(20000), fessurato: z.boolean(), armaturaFitta: z.boolean(), sismica: z.boolean(), giocoRiempito: z.boolean(), NRks: z.number().finite().min(0).max(5000), VRks: z.number().finite().min(0).max(5000), NRkp: z.number().finite().min(0).max(5000), gammaMsN: z.number().finite().min(1).max(3), gammaMsV: z.number().finite().min(1).max(3), gammaInst: z.number().finite().min(1).max(2), k8: z.number().finite().min(1).max(3), tauRk: z.number().finite().min(0).max(100), tauUcr: z.number().finite().min(0).max(100) }) });
/** Sistemi antisismici OBO (pagina /sistemi): questionario del cliente, accelerazioni e tipologici adattati. */
export const sistemiOboSchema = z.object({
  /** fissaggio al calcestruzzo, in parole semplici (0 = non indicato) */
  tassello: z.object({ cls: z.enum(["C20/25","C25/30","C28/35","C30/37","C35/45","C40/50"]), spessore: z.number().finite().min(0).max(5000), bordo: z.number().finite().min(0).max(20000), d: z.number().finite().min(0).max(60), nome: z.string().max(200), NRks: z.number().finite().min(0).max(5000), NRkp: z.number().finite().min(0).max(5000), VRks: z.number().finite().min(0).max(5000) }).optional(),
  q: z.object({ azienda: z.string().max(500), indirizzo: z.string().max(500), email: z.string().max(500), tel: z.string().max(500), committente: z.string().max(500), luogo: z.string().max(500), zona: z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4)]).nullable(), suolo: z.enum(["A","B","C","D","E"]).nullable(), classe: z.enum(["I","II","III","IV"]).nullable(), tassello: z.enum(["C1","C2"]).nullable(), documentazione: z.boolean().nullable(), edificio: z.string().max(5000), requisiti: z.string().max(5000), note: z.string().max(10000), tipologici: z.array(z.object({ attacco: z.enum(["soffitto","parete"]).nullable(), passerella: z.enum(["Asolata","Chiusa","Grigliata","Traversini"]).nullable(), larghezza: z.number().finite().min(0).max(100000).nullable(), distanza: z.number().finite().min(0).max(100000).nullable(), mensola: z.number().finite().min(0).max(100000).nullable(), cavi: z.number().finite().min(0).max(100000).nullable(), interasse: z.number().finite().min(0).max(1000000).nullable(), funzionale: z.boolean().nullable(), tasselloMax: z.number().finite().min(0).max(100000).nullable(), posizione: z.string().max(500) })).max(50) }),
  azione: z.object({ modo: z.enum(["sito","date"]), ag: z.number().finite().min(0).max(2).nullable(), F0: z.number().finite().min(1).max(4), zSuH: z.number().finite().min(0).max(1), topografia: z.enum(["T1","T2","T3","T4"]).optional(), TaSuT1: z.number().finite().min(0).max(10).optional(), agConClasse: z.boolean().optional(), qa: z.number().finite().min(0.5).max(5), ah: z.number().finite().min(0).max(20), av: z.number().finite().min(0).max(20) }),
  sistemi: z.array(z.object({ id: z.string().max(40), nome: z.string().max(140), posizione: z.string().max(500), note: z.string().max(2000), dati: z.object({ tipo: z.enum(["parete","binario","soffitto","barra","telaio"]), ah: z.number().finite().min(0).max(20), av: z.number().finite().min(0).max(20), interasse: z.number().finite().min(0.1).max(20), lunghezzaTratta: z.number().finite().min(0).max(100000), profilo: z.enum(["US3K","US5K","US7K","IS8K"]), lunghezzaProfilo: z.number().finite().min(0).max(20000), piani: z.array(z.object({ passerella: z.string().max(120), larghezza: z.number().finite().min(0).max(2000), altezza: z.number().finite().min(0).max(500), pesoPasserella: z.number().finite().min(0).max(500), cavi: z.number().finite().min(0).max(2000), mensola: z.string().max(20), lunghezza: z.number().finite().min(0).max(3000), pesoMensola: z.number().finite().min(0).max(100), z: z.number().finite().min(0).max(20000), lato: z.enum(["destra","sinistra"]) })).min(1).max(12), braccioV: z.number().finite().min(1).max(1000), braccioO: z.number().finite().min(1).max(1000), luce: z.number().finite().min(1).max(10000), pesoTraverso: z.number().finite().min(0).max(500), barra: z.number().finite().min(4).max(60), spazioH: z.number().finite().min(0).max(50000), spazioL: z.number().finite().min(0).max(50000), luceMin: z.number().finite().min(0).max(5000) }) })).max(100),
});
export type ProgettoSistemi = z.infer<typeof sistemiOboSchema>;
export const estesoSchema = z.object({ modello: modelloSchema, aste: z.array(astaSchema).max(1000), conduttori: z.array(conduttoreSchema).max(5000), lpl: z.enum(["I","II","III","IV"]), particolari: z.array(particolareSchema).max(5000), supporti: z.array(componenteSchema).max(50000).default([]), morsetti: z.array(componenteSchema).max(20000).default([]), compensatori: z.array(componenteSchema).max(20000).default([]), distinta: distintaSchema.default([]), picchetti: z.array(picchettoSchema).max(5000).default([]), terra: terraSchema.nullable().default(null), verifiche: z.array(verificaSchema).max(500).default([]), pianoVerifiche: pianoVerificheSchema.default({ critico: false, intervalli: null }), separazione: separazioneSchema.default({ modoKc: "semplificato", ki: null, kmSolido: null, punti: [] }), datiRischio: z.record(z.string(), z.unknown()).nullable().default(null), revisioni: z.array(revisioneSchema).max(500).default([]), emissione: emissioneSchema.default({ stato: "bozza", rev: null, impronta: null }), relazione: relazioneSchema.optional(), offerta: offertaSchema.optional(), sopralluogo: sopralluogoSchema.optional(), antincendio: sopralluogoAntincendioSchema.optional(), vento: ventoSchema.optional(), documentazione: z.array(documentoProgettoSchema).max(500).optional(), tipologia: z.enum(["edificio", "antenne"]).optional(), antenne: antenneSchema.optional(), palo: paloSchema.optional(), antisismico: antisismicoSchema.optional(), ancoraggioPiastra: ancoraggioPiastraSchema.optional(), sistemiObo: sistemiOboSchema.optional(),
  /** specifiche di calcolo con cui il progetto è stato calcolato l'ultima volta (id di src/calcoli/progetto/specifiche.ts) e ultimo aggiornamento per cui si è scelto «Lascia com'è». Fuori dall'impronta delle revisioni. */
  specifiche: z.object({ calcolato: z.string().max(40).default(""), rimandato: z.string().max(40).default("") }).optional() });
export type StatoEsteso = z.infer<typeof estesoSchema>;
export const estesoIniziale: StatoEsteso = { modello: {corpi:[]}, aste: [], conduttori: [], lpl:"III", particolari:[], supporti: [], morsetti: [], compensatori: [], distinta: [], picchetti: [], terra: null, verifiche: [], pianoVerifiche: { critico: false, intervalli: null }, separazione: { modoKc: "semplificato", ki: null, kmSolido: null, punti: [] }, datiRischio: null, revisioni: [], emissione: { stato: "bozza", rev: null, impronta: null } };
let esteso=estesoIniziale, caricato=false;
const listeners=new Set<()=>void>();
export function leggiEsteso() { return esteso; }
export function aggiornaEsteso(p: Partial<StatoEsteso>) { esteso=estesoSchema.parse({...esteso,...p}); try {if(!attivo)localStorage.setItem("lps-stato-esteso",JSON.stringify(esteso));}catch{} listeners.forEach((f)=>f()); }
export function useEsteso() { return useSyncExternalStore((f)=>{listeners.add(f); if(!caricato&&typeof window!=="undefined"){caricato=true;try{const raw=localStorage.getItem("lps-stato-esteso");if(raw){const parsed=estesoSchema.safeParse(JSON.parse(raw));if(parsed.success)esteso=parsed.data;}}catch{}f();}return()=>listeners.delete(f);},()=>esteso,()=>estesoIniziale); }
export const snapshotSchema=z.object({versione:z.literal(1), edificio:edificioSchema,computo:computoSchema,esteso:estesoSchema});
/** Avvisa a ogni modifica dello stato esteso (per annulla / ripeti). */
export function ascoltaEsteso(f:()=>void){listeners.add(f);return()=>{listeners.delete(f);};}
export function snapshot(){return {versione:1 as const,...leggiStatoBase(),esteso};}
export function snapshotVuoto(){return {versione:1 as const,edificio:datiIniziali,computo:computoIniziale,esteso:estesoIniziale};}
/** progetto creato dalla pagina Progetti di OBO Hub (dati vuoti): si parte da un progetto nuovo */
export function caricaSnapshot(input: unknown, nome?: string){const vuoto=!input||typeof input!=="object"||!("versione" in input);const base=snapshotVuoto();if(vuoto&&nome)base.edificio={...base.edificio,nomeProgetto:nome};const d=snapshotSchema.parse(vuoto?base:input);sostituisciStatoBase(d.edificio,d.computo as DatiComputo);esteso=d.esteso;caricato=true;listeners.forEach((f)=>f());}
export type Attivo={id:string;codice:string;nome:string;proprietario:string;salvato:string};
let attivo:Attivo|null=null;
const attivi=new Set<()=>void>();
export function impostaAttivo(v:Attivo|null){attivo=v;impostaSalvataggioLocale(!v);try{if(v)sessionStorage.setItem("lps-progetto-attivo",JSON.stringify({id:v.id,proprietario:v.proprietario}));else sessionStorage.removeItem("lps-progetto-attivo");}catch{}attivi.forEach((f)=>f());}
export function leggiAttivo(){return attivo;}
export function useAttivo(){return useSyncExternalStore((f)=>{attivi.add(f);return()=>attivi.delete(f);},()=>attivo,()=>null);}
export function ripristinaLocale(){
  try {const edificio=JSON.parse(localStorage.getItem("lps-dati-edificio")??"null")??datiIniziali;const computo=JSON.parse(localStorage.getItem("lps-computo-materiali")??"null")??computoIniziale;const extra=JSON.parse(localStorage.getItem("lps-stato-esteso")??"null")??estesoIniziale;caricaSnapshot({versione:1,edificio:{...datiIniziali,...edificio},computo,esteso:extra});}catch{caricaSnapshot(snapshotVuoto());}
}