/**
 * Ricerca che perdona gli errori di battitura (stessa logica di comune/simile.js di OBO Hub).
 * Si usa solo quando la ricerca esatta non trova niente: «captzione» trova «captazione».
 * I numeri (codici articolo, numeri CRM) non si correggono mai: un codice deve essere esatto.
 */
export const normalizza = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const paroleDi = (s: string): string[] => normalizza(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Distanza di battitura (lo scambio di due lettere vicine vale 1); restituisce max + 1 se è più grande di max. */
export function distanza(a: string, b: string, max = Math.max(a.length, b.length)): number {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let pp: number[] = [], p: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const c: number[] = [i]; let minimo = i;
    for (let j = 1; j <= lb; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p[j]! + 1, c[j - 1]! + 1, p[j - 1]! + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2]! + 1);
      c[j] = v; if (v < minimo) minimo = v;
    }
    if (minimo > max) return max + 1;
    pp = p; p = c;
  }
  return p[lb]! > max ? max + 1 : p[lb]!;
}

/** Errori ammessi: nessuno sotto le 4 lettere o se ci sono cifre, 1 fino a 7 lettere, 2 oltre. */
export const tolleranza = (w: string): number => (w.length < 4 || /\d/.test(w) ? 0 : w.length < 8 ? 1 : 2);

/** distanza tra la parola scritta e una parola del testo, anche solo dal suo inizio (parola non finita di scrivere) */
function scarto(w: string, t: string, max: number): number {
  let d = distanza(w, t, max);
  if (d > 0 && t.length > w.length) d = Math.min(d, distanza(w, t.slice(0, w.length), max), distanza(w, t.slice(0, w.length + 1), max));
  return d;
}

/** True se ogni parola della domanda è nel testo, esatta oppure con gli errori ammessi. */
export function valeSimile(domanda: string, testo: string): boolean {
  const q = paroleDi(domanda), t = normalizza(testo);
  let tp: string[] | null = null;
  for (const w of q) {
    if (t.includes(w)) continue;
    const max = tolleranza(w); if (!max) return false;
    tp ??= paroleDi(testo);
    if (!tp.some((x) => (x[0] === w[0] || max > 1) && scarto(w, x, max) <= max)) return false;
  }
  return q.length > 0;
}
