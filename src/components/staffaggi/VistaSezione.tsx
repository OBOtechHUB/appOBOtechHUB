/** Sezione quotata del supporto in SVG (millimetri, y verso l'alto nel modello, ribaltata nello schermo). */
import type { Elemento, Pt, Sezione } from "@/calcoli/staffaggi/disegno";

const COLORI: Record<Elemento["ruolo"], string> = {
  struttura: "var(--sz-struttura)", profilato: "#F39B00", mensola: "#7694A4", passerella: "var(--sz-passerella)", cavi: "#7694A4",
  quote: "var(--sz-quote)", testi: "var(--sz-testo)", asse: "var(--sz-struttura)",
};

/** `stampa` = SVG a sé per la relazione: colori scritti nel file, senza classi. */
export function VistaSezione({ sezione, className = "", stampa = false }: { sezione: Sezione; className?: string; stampa?: boolean }) {
  const C = stampa ? { ...COLORI, asse: "#282A31", struttura: "#282A31", passerella: "#41525D", quote: "#41525D", testi: "#282A31" } : COLORI;
  const [x0, y0] = sezione.min, [x1, y1] = sezione.max;
  const w = x1 - x0, h = y1 - y0;
  const P = (p: Pt) => `${p[0]},${-p[1]}`;
  const sw = Math.max(w, h) / 450; // circa un pixel nella vista
  const fs = (hh: number) => Math.max(hh, sw * 11);
  return (
    <svg viewBox={`${x0} ${-y1} ${w} ${h}`} className={stampa ? undefined : `h-auto max-h-[380px] w-full [--sz-passerella:#41525D] [--sz-quote:#41525D] [--sz-struttura:#282A31] [--sz-testo:#282A31] dark:[--sz-passerella:#C5D9DE] dark:[--sz-quote:#C5D9DE] dark:[--sz-struttura:#C5D9DE] dark:[--sz-testo:#E4EBED] ${className}`} role="img" aria-label="Sezione quotata del supporto">
      <defs>
        <pattern id="sz-tratteggio" width={sw * 14} height={sw * 14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2={sw * 14} stroke="currentColor" strokeWidth={sw * 0.8} />
        </pattern>
      </defs>
      {sezione.elementi.map((e, i) => {
        const c = C[e.ruolo];
        if (e.t === "poli" && e.p) return <polyline key={i} points={e.p.map(P).join(" ")} fill={!e.chiusa ? "none" : e.ruolo === "mensola" ? "#7694A466" : "#F39B0066"} stroke={c} strokeWidth={sw * (e.ruolo === "passerella" || e.ruolo === "asse" ? 2.6 : 1.4)} strokeLinejoin="round" />;
        if (e.t === "rett" && e.a && e.b) {
          const xa = Math.min(e.a[0], e.b[0]), ya = Math.max(e.a[1], e.b[1]);
          return <rect key={i} x={xa} y={-ya} width={Math.abs(e.b[0] - e.a[0])} height={Math.abs(e.b[1] - e.a[1])} fill={e.ruolo === "profilato" ? "#F39B0099" : e.ruolo === "mensola" ? "#7694A466" : "none"} stroke={c} strokeWidth={sw * 1.4} />;
        }
        if (e.t === "tratteggio" && e.a && e.b) {
          const xa = Math.min(e.a[0], e.b[0]), ya = Math.max(e.a[1], e.b[1]);
          return <rect key={i} x={xa} y={-ya} width={Math.abs(e.b[0] - e.a[0])} height={Math.abs(e.b[1] - e.a[1])} fill="url(#sz-tratteggio)" style={{ color: c }} opacity={e.ruolo === "cavi" ? 0.9 : 0.6} />;
        }
        if (e.t === "testo" && e.a) return <text key={i} x={e.a[0]} y={-e.a[1]} fontSize={fs(e.h ?? 40)} fill={c} textAnchor={e.allinea === "centro" ? "middle" : e.allinea === "destra" ? "end" : "start"} dominantBaseline="middle" fontFamily="Arial, sans-serif">{e.testo}</text>;
        if (e.t === "quota" && e.a && e.b) return <Quota key={i} a={e.a} b={e.b} offset={e.offset ?? 0} testo={e.testo ?? ""} sw={sw} c={c} />;
        return null;
      })}
    </svg>
  );
}

function Quota({ a, b, offset, testo, sw, c }: { a: Pt; b: Pt; offset: number; testo: string; sw: number; c: string }) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L; // normale
  const A: Pt = [a[0] + nx * offset, a[1] + ny * offset], B: Pt = [b[0] + nx * offset, b[1] + ny * offset];
  const t = 4 * sw;
  const tick = (p: Pt) => <line x1={p[0] - (dx / L + nx) * t} y1={-(p[1] - (dy / L + ny) * t)} x2={p[0] + (dx / L + nx) * t} y2={-(p[1] + (dy / L + ny) * t)} stroke={c} strokeWidth={sw * 1.2} />;
  const m: Pt = [(A[0] + B[0]) / 2 + nx * 8 * sw, (A[1] + B[1]) / 2 + ny * 8 * sw];
  const ang = (-Math.atan2(dy, dx) * 180) / Math.PI;
  const angolo = ang > 90 || ang < -90 ? ang + 180 : ang;
  return (
    <g>
      {offset !== 0 && <><line x1={a[0]} y1={-a[1]} x2={A[0]} y2={-A[1]} stroke={c} strokeWidth={sw * 0.6} /><line x1={b[0]} y1={-b[1]} x2={B[0]} y2={-B[1]} stroke={c} strokeWidth={sw * 0.6} /></>}
      <line x1={A[0]} y1={-A[1]} x2={B[0]} y2={-B[1]} stroke={c} strokeWidth={sw * 0.8} />
      {tick(A)}{tick(B)}
      <text x={m[0]} y={-m[1]} fontSize={Math.max(34, sw * 11)} fill={c} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${angolo} ${m[0]} ${-m[1]})`} fontFamily="Arial, sans-serif">{testo}</text>
    </g>
  );
}
