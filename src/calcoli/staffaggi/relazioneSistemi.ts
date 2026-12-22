/**
 * Relazione degli staffaggi (Word, stile OBO) con i contenuti dei calcoli statici OBO: introduzione, sistemi, norme, azione
 * sismica, dati delle sezioni, poi per ogni sistema carichi, bracci, sollecitazioni, combinazioni, verifiche, piastra di testa,
 * tassello e controventi; in fondo materiali e conclusioni. Logica pura: i disegni arrivano come SVG da `disegni`.
 */
import type { Blocco, Documento, Run, Testo } from "@/lib/docx";
import { PIEDE_OBO, dataLunga, el, firma, h1, h2, it, oDc, p, tab, testataObo } from "@/calcoli/documenti/stileObo";
import { G, GAMMA_61537, MODELLI, PROFILI, aParete, aPavimento, calcolaSistema, conTraverso, instabilita, modelloDi, type DatiSistema, type NomeProfilo, type RisSistema } from "./sistemi";
import type { RigaDistinta } from "./componenti";
import { bloccoTassello } from "./relazioneTassello";
import { TASSELLO_VUOTO, azioniSistema, scegliTassello, type RisTassello, type SceltaTassello } from "./tassello";
import type { Azione, DatiAzione, Questionario } from "./questionario";
import { NOMI_SUOLO } from "@/calcoli/antisismico/calcolo";

export interface SistemaRelazione { nome: string; posizione: string; dati: DatiSistema; distinta: RigaDistinta[]; /** vista 3D e sezione quotata: SVG completi con le misure in cm */ disegni: { svg: string; larghezza: number; altezza: number }[] }
export interface IngressoRelazioneSistemi { q: Questionario; azione: Azione | null; dati: DatiAzione; ah: number; av: number; sistemi: SistemaRelazione[]; tassello?: SceltaTassello | undefined; codice?: string | undefined; tecnico?: string | undefined; albo?: string | undefined; logo?: Blocco | undefined; data?: Date }

const k = (v: number, c = 2) => it(v, c), si = (ok: boolean): Testo => (ok ? "sì" : [{ t: "NO", b: true, colore: "C62828" }]);
const nomeTipo = (d: DatiSistema) => MODELLI.find((m) => m.id === modelloDi(d))?.nome ?? "Staffaggio";
const coordinate = (l: string) => /(-?\d{1,2}[.,]\d{3,})\s*[,;\s]\s*(-?\d{1,3}[.,]\d{3,})/.exec(l);

export function relazioneSistemi(x: IngressoRelazioneSistemi): Documento {
  const { q } = x, data = x.data ?? new Date(), t: SceltaTassello = { ...TASSELLO_VUOTO, ...x.tassello }, c = coordinate(q.luogo);
  const calc = x.sistemi.map((s) => { const r = calcolaSistema(s.dati), az = azioniSistema(s.dati, r); return { s, d: s.dati, r, tass: scegliTassello(az, t) }; });
  const ancora = (a: RisTassello) => `${t.nome && a.stato !== "da scegliere" ? t.nome : `M${a.d} C2`}, hef ${k(a.hef, 0)} mm`;
  const supporto = (d: DatiSistema) => (d.tipo === "parete" ? "a parete" : d.tipo === "binario" ? "binario MS4141" : d.tipo === "barra" ? `2 aste M${d.barra}` : `${conTraverso(d.tipo) ? "2 × " : ""}${PROFILI[d.profilo].nome} L ${k(d.lunghezzaProfilo, 0)}`);
  const piani = (d: DatiSistema) => (aParete(d.tipo) ? d.piani.slice(0, 1) : d.piani);
  const B: Blocco[] = [
    ...testataObo("Relazione di calcolo – sistemi portacavi", "Staffaggi OBO · verifica statica e sismica", x.logo),
    h1("1. Introduzione"),
    p("Nel progetto si usano componenti OBO Bettermann. Il documento riporta le verifiche di resistenza e stabilità dei sistemi di staffaggio proposti."),
    tab(["Dato", "Valore"], [
      ["Progetto", oDc(x.codice, "codice CRM / numero progetto")], ["Committente", oDc(q.committente, "committente")], ["Azienda", oDc(q.azienda, "azienda")], ["Luogo", oDc(q.luogo, "indirizzo o coordinate")],
      ...(c ? [["Mappa", `https://www.google.com/maps?q=${c[1]!.replace(",", ".")},${c[2]!.replace(",", ".")}`]] : []),
      ["Zona sismica", q.zona ? String(q.zona) : "non indicata"], ["Categoria di sottosuolo", q.suolo ?? "non indicata"], ["Classe d'uso", q.classe ?? "non indicata"], ["Categoria dei tasselli", "C2"], ["Posizione dei sistemi", [...new Set(x.sistemi.map((s) => s.posizione).filter(Boolean))].join(", ") || oDc("", "piano dell'edificio")], ["Data", dataLunga(data)],
    ], [4, 8]),
    h1("2. Sistemi"),
    p([{ t: "Accelerazioni di progetto: " }, { t: `ah = ${k(x.ah, 3)} g, av = ${k(x.av, 3)} g`, b: true }, { t: ". " }, { t: "Questi valori devono essere confermati dal progettista strutturale dell'edificio.", b: true }]),
    tab(["Nome", "Passerella + cavi", "Interasse", "Mensola o traverso", "Supporto", "Tassello"], calc.map(({ s, d, tass }) => [
      s.nome, piani(d).map((v) => `${v.passerella} + ${k(v.cavi, 1)} kg/m`).join("\n"), `${k(d.interasse)} m`, conTraverso(d.tipo) ? `${PROFILI[d.profilo].nome.replace(/K$/, "")} L ${k(d.luce + 50, 0)}` : piani(d).map((v) => `${v.mensola} L ${k(v.lunghezza, 0)}`).join("\n"), supporto(d), ancora(tass),
    ]), [2.4, 2.9, 1.4, 2, 2, 2.1], { dimensione: 8 }),
  ];
  calc.forEach(({ s, d }) => {
    B.push(h2(s.nome), p(`${nomeTipo(d)}. Fissaggio su calcestruzzo di classe minima ${t.cls}. Interasse massimo dei supporti ${k(d.interasse)} m. Livelli: ${piani(d).length}. ${d.tipo === "barra" ? "Controventi: un puntone MS4121 a 45° su ogni supporto in direzione trasversale e due, uno per lato, ogni 3 m al massimo lungo la tratta, con angolari GMS 4 VW 45. Se una parete in calcestruzzo è vicina, il traverso può essere prolungato fino alla parete al posto del puntone." : "La forza sismica orizzontale è portata a sbalzo da ogni supporto: non servono puntoni."}`));
    for (const g of s.disegni) B.push({ tipo: "immagine", svg: g.svg, larghezza: g.larghezza, altezza: g.altezza });
  });
  B.push(h1("3. Norme"), el("EN 61537 – sistemi di passerelle portacavi a fondo continuo e a traversini", "EN 1993-1-1 – progettazione delle strutture di acciaio, regole generali", "EN 1992-4 – progettazione degli attacchi per calcestruzzo", "EN 1998-1 – progettazione per la resistenza sismica, elementi non strutturali (§4.3.5)", "NTC 2018 – norme tecniche per le costruzioni (§7.2.3, §7.2.4, §11.4.1)"));

  // ---------- azione sismica
  B.push(h1("4. Azione sismica"), h2("4.1 Dati"));
  if (x.azione) {
    const a = x.azione, amp = (a.ah * x.dati.qa) / (a.ag * a.S * a.gamma);
    B.push(p("Elementi non strutturali, azione allo stato limite di salvaguardia della vita (probabilità di superamento 10 % in 50 anni, periodo di ritorno 475 anni):"),
      p("ah = α · S · γ · [3 · (1 + z/H) / (1 + (1 − Ta/T1)²) − 0,5] / qa          av = 0,7 · ah", { formula: true, allinea: "centro" }),
      tab(["Grandezza", "Valore"], [
        ["Accelerazione al suolo α = ag/g", `${k(a.ag, 3)}${x.dati.ag == null ? ` (dalla zona sismica${q.zona ? "" : ", caso più gravoso"})` : " (dato del sito)"}`], ["Categoria di sottosuolo", NOMI_SUOLO[a.suolo]], ["Coefficiente di suolo S", k(a.S, 3)], ["α · S", `${k(a.ag * a.S, 3)} g`],
        ["Coefficiente d'importanza γ", `${k(a.gamma, 2)}${x.dati.agConClasse && x.dati.ag != null ? " (importanza già compresa in ag)" : ""}`], ["Fattore di comportamento qa", k(x.dati.qa, 2)], ["Quota nell'edificio z/H (0 = piano terra, 1 = copertura)", k(x.dati.zSuH, 2)], ["Rapporto Ta/T1", k(x.dati.TaSuT1 ?? 1, 2)], ["Amplificazione", k(amp, 2)],
        ["Accelerazione orizzontale / verticale al suolo", `${k(a.ag * a.S * a.gamma, 3)} g / ${k(0.7 * a.ag * a.S * a.gamma, 3)} g`],
      ], [6, 6]), ...(a.assunti.length ? [p(`Dati non indicati, assunti nel caso più gravoso: ${a.assunti.join(", ")}.`)] : []));
  } else B.push(p("Le accelerazioni sono indicate dal progettista strutturale dell'edificio."));
  B.push(h2("4.2 Accelerazioni di progetto"), tab(["Direzione", "Accelerazione"], [["Orizzontale ah", `${k(x.ah, 3)} g`], ["Verticale av", `${k(x.av, 3)} g`]], [6, 6], { evidenziaColonna: 1 }), p([{ t: "Questi valori devono essere confermati dal progettista strutturale dell'edificio.", b: true }]));

  // ---------- sezioni
  B.push(h1("5. Calcoli e verifiche"), h2("5.1 Dati delle sezioni"), p(`Valori caratteristici (k) e ammessi con il coefficiente ${k(GAMMA_61537, 1)} di EN 61537 (d). In condizione sismica si usano i valori caratteristici.`));
  const usati = [...new Set(calc.flatMap(({ d }) => [...(aParete(d.tipo) ? [] : [d.profilo]), ...(d.tipo === "barra" ? (["MS4121"] as NomeProfilo[]) : []), ...(d.tipo === "binario" ? (["MS4141"] as NomeProfilo[]) : [])]))];
  if (usati.length) B.push(tab(["Profilato", "A (cm²)", "fy (N/mm²)", "Wy / Wz (cm³)", "NRk / NRd (kN)", "My,Rk / My,Rd (Nm)", "Mz,Rk / Mz,Rd (Nm)"], usati.map((n) => { const f = PROFILI[n], z = f.sez; return [f.nome, k(z.A), k(z.fy, 0), `${k(z.Wy, 1)} / ${k(z.Wz, 1)}`, `${k(f.NRk, 1)} / ${k(f.NRk / GAMMA_61537, 1)}`, `${k(f.MyRk, 0)} / ${k(f.MyRk / GAMMA_61537, 0)}`, `${k(f.MzRk, 0)} / ${k(f.MzRk / GAMMA_61537, 0)}`]; }), [1.6, 1.2, 1.5, 1.9, 2.1, 2.3, 2.3], { dimensione: 8 }));
  else B.push(p("Le mensole a parete si verificano con il carico ammesso OBO e con il tassello."));
  calc.forEach(({ s, d, r, tass }, i) => B.push(...sistema(`5.${i + 2} ${s.nome}`, d, r, tass, t)));

  // ---------- materiali e conclusioni
  B.push(h1("6. Materiali"));
  x.sistemi.forEach((s) => B.push(h2(s.nome), tab(["Codice OBO", "Materiale", "Per supporto", `Totale su ${k(s.dati.lunghezzaTratta, 0)} m`], s.distinta.map((v) => [v.codiceObo ?? "da assegnare", v.descrizione, v.perSupporto ? `${k(v.perSupporto, 0)} ${v.unita}` : "—", `${k(v.totale, 0)} ${v.unita}`]), [2, 6, 2, 2])));
  const ko = calc.filter(({ r, tass }) => !r.adatto || r.usoMax > 1 || tass.stato === "non tiene" || tass.stato === "calcestruzzo insufficiente"), aperti = calc.some(({ tass }) => tass.stato === "da scegliere");
  B.push(h1("7. Conclusioni"), p([{ t: ko.length ? `Non risultano verificati: ${ko.map(({ s }) => s.nome).join(", ")}.` : "I sistemi proposti sono in grado di portare i carichi indicati.", b: true }]),
    ...(aperti ? [p("Il tassello deve ancora essere scelto: il prodotto deve avere almeno le resistenze sismiche C2 indicate per ogni sistema.")] : []),
    p("I calcoli valgono solo per le azioni e le misure indicate; altri carichi ed effetti non sono stati considerati. Un sistema dello stesso tipo con mensola, carico e altezza inferiori è coperto da quello verificato. La piastra di testa è considerata rigida; viteria e mantenimento funzionale al fuoco non sono compresi."),
    p([{ t: "Le accelerazioni usate devono essere confermate dal progettista strutturale dell'edificio.", b: true }]), p("Calcolo di supporto da validare da tecnico abilitato."),
    ...firma(`${c ? "Luogo" : q.luogo || "Luogo"}, ${dataLunga(data)}`, "Il progettista", [...oDc(x.tecnico, "nome del progettista"), ...(x.albo ? [{ t: ` · ${x.albo}` } as Run] : [])]));
  return { blocchi: B, titolo: "Relazione di calcolo staffaggi", autore: "OBO Bettermann", piede: PIEDE_OBO };
}

function sistema(titolo: string, d: DatiSistema, r: RisSistema, tass: RisTassello, t: SceltaTassello): Blocco[] {
  const pr = PROFILI[d.profilo], par = aParete(d.tipo), tr = conTraverso(d.tipo), pav = aPavimento(d.tipo), P = par ? d.piani.slice(0, 1) : d.piani, B: Blocco[] = [{ tipo: "salto" }, h2(titolo)];
  const col = P.map((_, i) => `Livello ${i + 1}`), kgLin = P.map((v) => v.cavi + v.pesoPasserella), kgSup = kgLin.map((v) => v * d.interasse), kgAcc = P.map((v) => (tr ? d.pesoTraverso : v.pesoMensola));
  B.push(p([{ t: "Carico per supporto", b: true }], { conSuccessivo: true }), tab(["Grandezza", ...col], [
    ["Passerella", ...P.map((v) => v.passerella)], ["Interasse dei supporti", ...P.map(() => `${k(d.interasse)} m`)], ["Carico dei cavi", ...P.map((v) => `${k(v.cavi, 1)} kg/m`)], ["Peso della passerella", ...P.map((v) => `${k(v.pesoPasserella)} kg/m`)], ["Somma del carico lineare", ...kgLin.map((v) => `${k(v)} kg/m`)],
    ["Carico sul supporto", ...kgSup.map((v) => `${k(v, 1)} kg`)], [tr ? "Peso del traverso" : "Peso della mensola", ...kgAcc.map((v) => `${k(v)} kg`)], ["Totale", ...P.map((_, i) => `${k(kgSup[i]! + kgAcc[i]!, 1)} kg = ${k(((kgSup[i]! + kgAcc[i]!) * G) / 1000)} kN`)],
  ], [4, ...P.map(() => 8 / P.length)], { evidenziaRighe: [7] }));
  const statiche = r.verifiche.filter((v) => /^(Mensola|Passerella|Binario|Traverso)/.test(v.nome));
  if (statiche.length) B.push(p([{ t: par ? "Verifica della mensola e della passerella" : "Verifica di mensole, traversi e passerelle", b: true }], { conSuccessivo: true }), tab(["Elemento", "Dettagli", "Utilizzo", "< 100 %"], statiche.map((v) => [v.nome, v.dettagli, `${k(v.uso * 100, 0)} %`, si(v.uso <= 1)]), [4, 5, 1.6, 1.4]));

  if (r.aste) {
    // asta filettata con puntoni
    const a = r.aste, b = PROFILI.MS4121, y = instabilita(a.puntone.L0, b.sez.iy), z = instabilita(a.puntone.L0, b.sez.iz);
    B.push(p([{ t: "Forze su un supporto", b: true }], { conSuccessivo: true }), tab(["Grandezza", "Valore"], [
      ["Peso totale G", `${k(r.Gtot)} kN`], ["Accelerazioni ah / av", `${k(d.ah, 3)} g / ${k(d.av, 3)} g`], ["Forza sismica orizzontale Sh = ah · G", `${k(r.Fh)} kN`], ["Forza sismica verticale Sv = av · G", `${k(r.Fv)} kN`],
      ["Passo dei puntoni longitudinali", `${k(a.passoLong)} m`], ["Forza longitudinale su una sezione con puntoni", `${k(a.Flong)} kN, metà per lato`],
      ["Asta più tesa", `${k(a.asta.trazione)} kN, ammessi ${k(a.asta.NRd)} kN`], ["Compressione nell'asta", a.asta.compressione > 0 ? `${k(a.asta.compressione)} kN, carico critico ${k(a.asta.Ncr)} kN` : "nessuna"],
    ], [6, 6]), combinazioni(r, true),
    p([{ t: "Puntone MS4121 a 45°: verifica a instabilità", b: true }], { conSuccessivo: true }), instab(a.puntone.L0, y, z, b.sez, b.NRk, true),
    p(`Sforzo nel puntone trasversale ${k(a.puntone.N)} kN e in ogni puntone longitudinale ${k(a.puntone.Nlong)} kN, ammessi ${k(a.puntone.Namm)} kN (asse debole, coefficiente ${k(GAMMA_61537, 1)}).`),
    tab(["Controventi e aste", "Dettagli", "Utilizzo", "< 100 %"], r.verifiche.filter((v) => /^(Asta|Punton)/.test(v.nome)).map((v) => [v.nome, v.dettagli, `${k(v.uso * 100, 0)} %`, si(v.uso <= 1)]), [4, 5, 1.6, 1.4]));
  } else {
    // braccio e baricentro
    if (!tr) B.push(p([{ t: "Braccio del carico", b: true }], { conSuccessivo: true }), tab(["Componente", ...col], par
      ? [["Piastra della mensola", "6 mm"], ...(d.tipo === "binario" ? [["Binario", "41 mm"]] : []), ["Lunghezza della mensola", `${k(P[0]!.lunghezza, 0)} mm`], ["Metà passerella, da togliere", `−${k(P[0]!.larghezza / 2, 0)} mm`], ["Braccio totale", `${k(r.ex, 0)} mm`]]
      : [["Metà del profilato", ...P.map(() => `${k(pr.mezzo, 1)} mm`)], ["Piastra della mensola", ...P.map(() => `${k(pr.piastraSp, 0)} mm`)], ["Lunghezza della mensola", ...P.map((v) => `${k(v.lunghezza, 0)} mm`)], ["Metà passerella, da togliere", ...P.map((v) => `−${k(v.larghezza / 2, 0)} mm`)], ["Braccio totale", ...P.map((v) => `${k(pr.mezzo + pr.piastraSp + v.lunghezza - v.larghezza / 2, 0)} mm`)]], [4, ...P.map(() => 8 / P.length)]));
    if (!par && P.length > 1) B.push(p([{ t: "Posizione del baricentro", b: true }], { conSuccessivo: true }), tab(["Livello", "G (kN)", "z (mm)", "z · G (Nm)", ...(tr ? [] : ["x (mm)", "x · G (Nm)"])], [...P.map((v, i) => { const X = (v.lato === "destra" ? 1 : -1) * (pr.mezzo + pr.piastraSp + v.lunghezza - v.larghezza / 2); return [String(i + 1), k(r.Gi[i]!), k(v.z, 0), k(r.Gi[i]! * v.z, 0), ...(tr ? [] : [k(X, 0), k(r.Gi[i]! * X, 0)])]; }), ["Totale", k(r.Gtot), k(r.ez, 0), k(r.Gtot * r.ez, 0), ...(tr ? [] : [k(r.ex, 0), k(r.Gtot * r.ex, 0)])]], undefined, { evidenziaRighe: [P.length] }));
    if (new Set(P.map((v) => v.lato)).size > 1) B.push(p("Con passerelle sui due lati si considera il riempimento più sfavorevole: cavi verso l'esterno da un lato e verso l'interno dall'altro."));
    B.push(p([{ t: "Forze sismiche", b: true }], { conSuccessivo: true }), tab(["Grandezza", "Valore"], [["Peso totale G", `${k(r.Gtot, 3)} kN`], ["Fs,x = Fs,y = ah · G", `${k(d.ah, 3)} · ${k(r.Gtot, 3)} = ${k(r.Fh, 3)} kN`], ["Fs,v = av · G", `${k(d.av, 3)} · ${k(r.Gtot, 3)} = ${k(r.Fv, 3)} kN`], ...(tr ? [["Bracci", `ez = ${k(r.ez, 0)} mm; ogni montante porta metà della forza`]] : par ? [["Braccio", `ex = ${k(r.ex, 0)} mm`]] : [["Bracci", `ex = ${k(r.ex, 0)} mm, ez = ${k(r.ez, 0)} mm`]])], [5, 7]),
      p([{ t: `Sollecitazioni${tr ? " su un montante" : ""}`, b: true }], { conSuccessivo: true }), tab(["Caso", "N (kN)", "My (Nm)", "Mz (Nm)", "Fx (kN)", "Fy (kN)"], r.casi.map((v) => [v.nome, k(v.s.N), k(v.s.My, 1), k(v.s.Mz, 1), k(v.s.Fx), k(v.s.Fy)]), [4, 1.5, 1.7, 1.7, 1.5, 1.6]), combinazioni(r, false));
    if (r.ancParete) B.push(p([{ t: "Forze sul tassello", b: true }], { conSuccessivo: true }), tab(["Origine", "Calcolo", "Forza"], [
      ["Peso", `${k(r.Gtot * r.ex, 1)} Nm / ${k(d.braccioV, 0)} mm`, `${k((r.Gtot * r.ex) / d.braccioV)} kN`], ["Sisma verticale", `${k(r.Fv * r.ex, 1)} Nm / ${k(d.braccioV, 0)} mm`, `${k((r.Fv * r.ex) / d.braccioV)} kN`], ["Sisma trasversale", "forza diretta", `${k(r.Fh)} kN`], ["Sisma lungo la tratta", `${k(r.casi[1]!.s.Mz, 1)} Nm / ${k(d.braccioO, 0)} mm`, `${k(r.casi[1]!.s.Mz / d.braccioO)} kN`],
      ["Trazione massima", "combinazione più gravosa", `${k(r.ancParete.N)} kN`], ["Taglio", "√((G + Fs,v)² + Fs,x²)", `${k(r.ancParete.V)} kN`]], [4, 5, 3], { evidenziaRighe: [4, 5] }));
    else {
      const m = r.massimi, u = [m.N / pr.NRk, m.My / pr.MyRk, m.Mz / pr.MzRk];
      B.push(p([{ t: "Verifica della sezione", b: true }], { conSuccessivo: true }), tab(["", "N (kN)", "My (Nm)", "Mz (Nm)", "Somma"], [["Valori massimi", k(m.N), k(m.My, 1), k(m.Mz, 1), ""], [`Resistenza ${pr.nome}`, k(pr.NRk, 1), k(pr.MyRk, 0), k(pr.MzRk, 0), ""], ["Utilizzo", ...u.map((v) => k(v, 3)), `${k(u[0]! + u[1]! + u[2]!)} ${u[0]! + u[1]! + u[2]! <= 1 ? "< 1,0" : "> 1,0"}`]], [3.5, 2, 2.2, 2.2, 2.1], { evidenziaRighe: [2] }));
      const es = r.verifiche.find((v) => v.nome.includes("in esercizio")); if (es) B.push(p(`In esercizio, senza sisma e con i valori ammessi: ${es.dettagli}, utilizzo ${k(es.uso * 100, 0)} %.`));
      if (r.montante) B.push(p([{ t: "Instabilità del montante", b: true }], { conSuccessivo: true }), instab(r.montante.L0, r.montante.y, r.montante.z, pr.sez, pr.NRk, false), p(`Sforzo normale con il valore ammesso ridotto e momenti con i valori caratteristici: utilizzo ${k(r.montante.uso * 100, 0)} % ${r.montante.uso <= 1 ? "(verificato)" : "(NON verificato)"}.`));
      const an = tass.ris.rip.ancoranti; if (an.length === 2) { const [f1, f2] = an.map((v) => v.N).sort((a, b) => b - a) as [number, number]; B.push(p([{ t: `Piastra di ${pav ? "base" : "testa"}`, b: true }], { conSuccessivo: true }), tab(["Interasse k", "Ft1", "Ft2", "N risultante", "M risultante"], [[`${k(pr.piastra.passo, 0)} mm`, `${k(f1)} kN`, `${k(f2)} kN`, `${k(f1 + f2)} kN`, `${k(((f1 - f2) * pr.piastra.passo) / 2, 1)} Nm`]])); }
    }
  }
  B.push(...bloccoTassello(tass, t), ...(r.avvisi.length ? [el(...r.avvisi)] : []));
  const ok = r.adatto && r.usoMax <= 1;
  B.push(p([{ t: ok ? `Verifiche soddisfatte: utilizzo massimo ${k(r.usoMax * 100, 0)} %.` : "Verifiche NON soddisfatte.", b: true, ...(ok ? {} : { colore: "C62828" }) }], { allinea: "destra" }));
  return B;
}

function combinazioni(r: RisSistema, soloN: boolean): Blocco {
  const m = r.massimi, righe = r.combinazioni.map((c) => [c.nome, k(c.s.N), ...(soloN ? [] : [k(c.s.My, 1), k(c.s.Mz, 1), k(Math.hypot(c.s.Fx, c.s.Fy))])]);
  return tab(["Combinazione", soloN ? "Trazione nell'asta (kN)" : "N (kN)", ...(soloN ? [] : ["My (Nm)", "Mz (Nm)", "Fh (kN)"])], [...righe, ["Valori determinanti", k(m.N), ...(soloN ? [] : [k(m.My, 1), k(m.Mz, 1), k(Math.max(...r.combinazioni.map((c) => Math.hypot(c.s.Fx, c.s.Fy))))])]], soloN ? [7, 5] : [4.6, 1.8, 1.9, 1.9, 1.8], { evidenziaRighe: [righe.length] });
}
function instab(L0: number, y: ReturnType<typeof instabilita>, z: ReturnType<typeof instabilita>, s: { A: number; fy: number; iy: number; iz: number }, NRk: number, breve: boolean): Blocco {
  const g = (n: string, a: string, b: string) => [n, a, b];
  return tab(["Instabilità (EN 1993-1-1, curva c)", "y-y", "z-z"], [g("Lunghezza libera L0", `${k(L0 / 1000)} m`, `${k(L0 / 1000)} m`), g("Raggio d'inerzia i", `${k(s.iy)} cm`, `${k(s.iz)} cm`), g("Snellezza λ", k(y.lambda), k(z.lambda)), g("Snellezza relativa (λ1 = 93,9)", k(y.rel, 3), k(z.rel, 3)), g("Φ", k(y.phi, 3), k(z.phi, 3)), g("Riduzione χ", k(y.chi, 3), k(z.chi, 3)), g("N ridotto caratteristico", `${k(y.chi * NRk)} kN`, `${k(z.chi * NRk)} kN`), g(breve ? "N ammesso" : "N ammesso (1,7)", `${k((y.chi * NRk) / GAMMA_61537)} kN`, `${k((z.chi * NRk) / GAMMA_61537)} kN`)], [6, 3, 3]);
}
