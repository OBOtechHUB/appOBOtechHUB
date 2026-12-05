/**
 * Operazioni precise sui poligoni in pianta (metri) con Clipper2 (copia in src/lib/clipper2):
 * allargare o restringere un contorno, togliere le parti sottili, tagliare linee dentro o fuori da poligoni.
 * Logica pura, nessuna interfaccia.
 */
import { ClipperD, ClipType, EndType, FillRule, JoinType, inflatePathsD, unionD, type PathD, type PathsD } from "@/lib/clipper2/index";

export type P2 = [number, number];
export type P3 = [number, number, number];
const PRECISIONE = 4; // decimi di millimetro
const aPath = (p: P2[]): PathD => p.map(([x, y]) => ({ x, y }));
const daPath = (p: PathD): P2[] => p.map((q) => [q.x, q.y] as P2);

/** Allarga (d > 0) o restringe (d < 0) i poligoni di d metri, con spigoli vivi. */
export function allarga(poligoni: P2[][], d: number): P2[][] {
  if (!poligoni.length) return [];
  return inflatePathsD(poligoni.map(aPath), d, JoinType.Miter, EndType.Polygon, 4, PRECISIONE).map(daPath).filter((p) => p.length >= 3);
}

/** Unione dei poligoni (al centimetro). */
export function unisci(poligoni: P2[][]): P2[][] {
  if (!poligoni.length) return [];
  return unionD(poligoni.map(aPath) as PathsD, FillRule.NonZero).map(daPath).filter((p) => p.length >= 3);
}

/** Toglie le parti più strette di 2 × d metri (restringe e riallarga): muri e linee che sporgono. */
export function apertura(poligono: P2[], d: number): P2[][] {
  return allarga(allarga([poligono], -d), d);
}

/**
 * Taglia le polilinee (quota costante per polilinea) con i poligoni: `dentro` = tiene i tratti dentro, altrimenti quelli fuori.
 * La quota di ogni tratto è quella della polilinea da cui viene.
 */
export function tagliaLinee(linee: P3[][], poligoni: P2[][], dentro: boolean): P3[][] {
  if (!linee.length) return [];
  if (!poligoni.length) return dentro ? [] : linee;
  const out: P3[][] = [];
  for (const l of linee) {
    const c = new ClipperD(PRECISIONE);
    c.addOpenSubject(l.map(([x, y]) => ({ x, y })));
    c.addClipPaths(poligoni.map(aPath));
    const chiusi: PathsD = [], aperti: PathsD = [];
    c.execute(dentro ? ClipType.Intersection : ClipType.Difference, FillRule.NonZero, chiusi, aperti);
    const z = l[0]![2];
    for (const a of aperti) if (a.length >= 2) out.push(a.map((q) => [q.x, q.y, z] as P3));
  }
  return out;
}
