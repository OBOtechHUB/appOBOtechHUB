/** Sezione quotata di un sistema antisismico OBO, disegnata dai dati (mm). */
import type { ReactNode } from "react";
import { MENSOLE_OBO, PROFILI, type DatiSistema } from "@/calcoli/staffaggi/sistemi";

export function DisegnoSistema({ d }: { d: DatiSistema }) {
  const pr = PROFILI[d.profilo], el: ReactNode[] = [], par = d.tipo === "parete" || d.tipo === "binario", tr = d.tipo === "telaio" || d.tipo === "barra";
  const piani = par ? d.piani.slice(0, 1) : d.piani, Lmax = Math.max(...piani.map((p) => p.lunghezza));
  const H = par ? 300 : Math.max(d.tipo === "soffitto" ? d.lunghezzaProfilo : 0, ...piani.map((p) => p.z + 60)), due = piani.some((p) => p.lato === "sinistra");
  const x0 = par ? -90 : tr ? -d.luce / 2 - 170 : (due ? -Lmax : 0) - 190, x1 = par ? Lmax + 210 : tr ? d.luce / 2 + 120 : Lmax + 200, W = x1 - x0, u = Math.max(W, H + 220) / 100;
  const t = (x: number, y: number, s: string, a: "start" | "middle" | "end" = "middle", r = 0) => <text key={`t${x}${y}${s}`} x={x} y={y} fontSize={u * 3.1} textAnchor={a} fill="currentColor" transform={r ? `rotate(${r} ${x} ${y})` : undefined}>{s}</text>;
  const ret = (k: string, x: number, y: number, w: number, h: number, f: string, o = 1) => <rect key={k} x={x} y={y} width={w} height={h} fill={f} fillOpacity={o} stroke="currentColor" strokeWidth={u * 0.22} />;
  const quotaV = (k: string, x: number, y1: number, y2: number, s: string) => <g key={k} stroke="currentColor" strokeWidth={u * 0.2}><line x1={x} y1={y1} x2={x} y2={y2} /><line x1={x - u} y1={y1} x2={x + u} y2={y1} /><line x1={x - u} y1={y2} x2={x + u} y2={y2} /><g stroke="none">{t(x - u * 1.2, (y1 + y2) / 2, s, "middle", -90)}</g></g>;
  const quotaO = (k: string, y: number, a: number, b: number, s: string) => <g key={k} stroke="currentColor" strokeWidth={u * 0.2}><line x1={a} y1={y} x2={b} y2={y} /><line x1={a} y1={y - u} x2={a} y2={y + u} /><line x1={b} y1={y - u} x2={b} y2={y + u} /><g stroke="none">{t((a + b) / 2, y - u * 1.1, s)}</g></g>;
  const mensola = (k: string, xa: number, z: number, i: number, segno: 1 | -1) => {
    const p = piani[i]!, h = MENSOLE_OBO[p.mensola]?.h ?? 70, xb = xa + segno * p.lunghezza, xp = segno > 0 ? xb - 10 - p.larghezza : xb + 10;
    return [<polygon key={k} points={`${xa},${z} ${xb},${z} ${xb},${z + 22} ${xa},${z + h}`} fill="#7694A4" fillOpacity={0.45} stroke="currentColor" strokeWidth={u * 0.22} />,
      <polyline key={`${k}p`} points={`${xp},${z - p.altezza} ${xp},${z} ${xp + p.larghezza},${z} ${xp + p.larghezza},${z - p.altezza}`} fill="none" stroke="#5a8f2f" strokeWidth={u * 0.6} />,
      <g key={`${k}t`}>{t(xp + p.larghezza / 2, z - p.altezza - u, `${p.larghezza} mm · ${p.cavi.toLocaleString("it-IT")} kg/m`)}</g>];
  };
  if (par) {
    const b = d.tipo === "binario" ? 41 : 0;
    el.push(ret("muro", -70, 0, 70, H, "#9aa4ab", 0.5)); if (b) el.push(ret("bin", 0, 30, 41, H - 60, "#F39900", 0.6));
    el.push(...mensola("m", b, 150, 0, 1), quotaO("q", H - 10, 0, b + piani[0]!.lunghezza, `${b + piani[0]!.lunghezza} mm`));
    el.push(<line key="anc" x1={-55} y1={175} x2={b + 12} y2={175} stroke="#b3261e" strokeWidth={u * 0.7} />);
  } else {
    el.push(ret("sol", x0 + 60, -70, W - 100, 70, "#9aa4ab", 0.5));
    const mont = tr ? [-d.luce / 2, d.luce / 2] : [0];
    mont.forEach((x, k) => {
      if (d.tipo === "barra") el.push(<line key={`b${k}`} x1={x} y1={-45} x2={x} y2={H} stroke="#b3261e" strokeWidth={u * 0.7} />);
      else { el.push(ret(`pl${k}`, x - pr.piastra.lx / 2, 0, pr.piastra.lx, 8, "#F39900", 0.8), ret(`pr${k}`, x - pr.b / 2, 8, pr.b, (tr ? H - 20 : d.lunghezzaProfilo) - 8, "#F39900", 0.55)); for (const s of [-1, 1]) el.push(<line key={`a${k}${s}`} x1={x + (s * pr.piastra.passo) / 2} y1={-50} x2={x + (s * pr.piastra.passo) / 2} y2={14} stroke="#b3261e" strokeWidth={u * 0.7} />); }
    });
    if (tr) piani.forEach((p, i) => {
      el.push(ret(`tv${i}`, -d.luce / 2, p.z, d.luce, 41, "#7694A4", 0.45), <polyline key={`pv${i}`} points={`${-p.larghezza / 2},${p.z - p.altezza} ${-p.larghezza / 2},${p.z} ${p.larghezza / 2},${p.z} ${p.larghezza / 2},${p.z - p.altezza}`} fill="none" stroke="#5a8f2f" strokeWidth={u * 0.6} />, <g key={`tt${i}`}>{t(0, p.z - p.altezza - u, `${p.larghezza} mm · ${p.cavi.toLocaleString("it-IT")} kg/m`)}</g>);
    });
    else piani.forEach((p, i) => el.push(...mensola(`m${i}`, p.lato === "destra" ? pr.b / 2 : -pr.b / 2, p.z, i, p.lato === "destra" ? 1 : -1)));
    [...new Set(piani.map((p) => p.z))].sort((a, b) => a - b).forEach((z, k) => el.push(quotaV(`qz${k}`, x0 + 30 + k * u * 5, 0, z, String(z))));
    if (tr) el.push(quotaO("ql", H + 45, -d.luce / 2, d.luce / 2, `${d.luce} mm`));
    else {
      const sx = due ? pr.b / 2 + Math.max(...piani.filter((p) => p.lato === "sinistra").map((p) => p.lunghezza)) : pr.b / 2, dx = pr.b / 2 + Math.max(0, ...piani.filter((p) => p.lato === "destra").map((p) => p.lunghezza));
      el.push(quotaO("ql", H + 55, -sx, dx, `${sx + dx} mm`), t(u * 1.1, Math.min(...piani.map((p) => p.z)) / 2, `${pr.nome} L ${d.lunghezzaProfilo}`, "middle", -90));
    }
  }
  return <svg viewBox={`${x0} ${par ? -20 : -90} ${W} ${H + (par ? 40 : 170)}`} className="h-auto max-h-[380px] w-full text-foreground" role="img" aria-label="Sezione quotata del sistema">{el}</svg>;
}
