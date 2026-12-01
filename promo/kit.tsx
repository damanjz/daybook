// Daybook promo kit: brand, camera over real captures, real cursor, captions, scenes.
// Footage: media/cap/*.png, real captures of the app made by capture.mjs (Finance template, sample data, 2x).
// Numbers on screen and their sources:
//   47 -> 102 invoices processed: media/cap/boxes.json (invBefore/invAfter, read from the app before and after logging 55)
//   55 invoices: the entry logged in capture.mjs
//   7 templates: js/templates.js TEMPLATE_ORDER; 5 setup steps: js/wizard.js STEPS; 11 field kinds: js/store.js FIELD_KINDS
//   8.6 MB Windows app: desktop/out/Daybook.exe, 9,026,048 bytes as Windows counts MB (9.0 decimal MB)
//   25,000 entries and 42 ms: tests/limits.mjs, 23/23 in Chrome, the exe and the installed app (2026-12-01).
//     Its render table: slowest screen at 25,000 entries was the work log, 42 ms in Chrome and 40 ms in the exe.
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "raea";
import { FONTS_CSS } from "./fonts.gen";
import { CAP, DIMS } from "./dims.gen";

export const PAPER = "#f1efea", PANEL = "#fbfaf7", INK = "#1b1a17", INK2 = "#3a3833", MUT = "#66625a", LINE = "#dfdbd2", ACC = "#2338d9";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const prog = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], clamp);
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const expo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const B = (CAP as any).boxes as Record<string, { x: number; y: number; w: number; h: number }>;
const mid = (k: string) => ({ x: B[k].x + B[k].w / 2, y: B[k].y + B[k].h / 2 });

export type Layout = { W: number; H: number; px: number; py: number; pw: number; ph: number; capX: number; capY: number; capW: number; capSize: number; square: boolean };
export const L169: Layout = { W: 1920, H: 1080, px: 120, py: 236, pw: 1680, ph: 724, capX: 120, capY: 128, capW: 1680, capSize: 60, square: false };
export const LSQ: Layout = { W: 1080, H: 1080, px: 60, py: 270, pw: 960, ph: 690, capX: 64, capY: 82, capW: 952, capSize: 50, square: true };

// ---------- camera: a view is the page point at the panel centre and how much page width shows ----------
export type View = { x: number; y: number; vw: number };
type Key = [number, View];
function viewAt(keys: Key[], f: number): View {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [fa, a] = keys[i], [fb, b] = keys[i + 1];
    if (f <= fb) { const t = ease(prog(f, fa, fb)); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, vw: a.vw + (b.vw - a.vw) * t }; }
  }
  return keys[keys.length - 1][1];
}

// One capture inside the footage panel, moved by a camera. The camera never stops: a slow drift runs under every key.
export function Shot({ L, src, keys, from = 0, opacity = 1, children }: { L: Layout; src: string; keys: Key[]; from?: number; opacity?: number; children?: (map: (p: { x: number; y: number }) => { x: number; y: number }, s: number) => any }) {
  const f = useCurrentFrame() - from;
  const d = DIMS[src];
  let v = viewAt(keys, f);
  const drift = 1 - 0.0004 * f;                       // keeps moving, about 2% over a 2 s hold
  let s = L.pw / (v.vw * drift);
  // keep the view inside the capture so no edge shows
  const hw = L.pw / 2 / s, hh = L.ph / 2 / s;
  const x = Math.min(Math.max(v.x, hw), d.w - hw), y = Math.min(Math.max(v.y, hh), Math.max(hh, d.h - hh));
  const map = (p: { x: number; y: number }) => ({ x: L.pw / 2 + (p.x - x) * s, y: L.ph / 2 + (p.y - y) * s });
  return (
    <AbsoluteFill style={{ opacity }}>
      <Img src={staticFile(`cap/${src}.png`)} style={{ position: "absolute", left: L.pw / 2 - x * s, top: L.ph / 2 - y * s, width: d.w * s, height: d.h * s }} />
      {children ? children(map, s) : null}
    </AbsoluteFill>
  );
}

// ---------- the real cursor: moves on an eased path, presses on its click frame ----------
export type Move = [number, string | { x: number; y: number }];   // [frame, box name or page point]
export function Cursor({ moves, clicks = [], map }: { moves: Move[]; clicks?: number[]; map: (p: { x: number; y: number }) => { x: number; y: number } }) {
  const f = useCurrentFrame();
  const pt = (m: Move[1]) => (typeof m === "string" ? mid(m) : m);
  let p = pt(moves[0][1]);
  for (let i = 0; i < moves.length - 1; i++) {
    const [fa, a] = moves[i], [fb, b] = moves[i + 1];
    if (f >= fa) { const t = ease(prog(f, fa, fb)); const A = pt(a), Bp = pt(b); p = { x: A.x + (Bp.x - A.x) * t, y: A.y + (Bp.y - A.y) * t }; }
  }
  const q = map(p);
  const press = clicks.reduce((m, c) => Math.max(m, 1 - Math.abs(f - c) / 4), 0);
  const ring = clicks.map(c => ({ t: prog(f, c, c + 14), on: f >= c && f < c + 14 })).find(r => r.on);
  return (
    <>
      {ring ? <div style={{ position: "absolute", left: q.x - 22 - ring.t * 14, top: q.y - 22 - ring.t * 14, width: 44 + ring.t * 28, height: 44 + ring.t * 28, borderRadius: 999, border: `3px solid ${ACC}`, opacity: 0.55 * (1 - ring.t), boxSizing: "border-box" }} /> : null}
      <Img src={staticFile("cursor.png")} style={{ position: "absolute", left: q.x - 3, top: q.y - 3, width: 24 * (1 - press * 0.12), height: 34 * (1 - press * 0.12) }} />
    </>
  );
}

// ---------- brand pieces ----------
export function Mark({ size, lit = 1, tile = INK, cell = PANEL }: { size: number; lit?: number; tile?: string; cell?: string }) {
  const u = size / 64;
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const center = r === 1 && c === 1;
    cells.push(<div key={`${r}${c}`} style={{ position: "absolute", left: (14 + c * 13) * u, top: (14 + r * 13) * u, width: 10 * u, height: 10 * u, borderRadius: 2.5 * u, background: cell, opacity: center ? 0.28 + 0.72 * lit : 0.28 }} />);
  }
  return <div style={{ position: "relative", width: size, height: size }}><div style={{ position: "absolute", left: 2 * u, top: 2 * u, width: 60 * u, height: 60 * u, borderRadius: 15 * u, background: tile }} />{cells}</div>;
}

// a caption that rises in word by word and leaves cleanly
export function Caption({ L, text, at, out, size }: { L: Layout; text: string; at: number; out: number; size?: number }) {
  const f = useCurrentFrame();
  const words = text.split(" ");
  const gone = expo(prog(f, out - 8, out));
  return (
    <div style={{ position: "absolute", left: L.capX, top: L.capY, width: L.capW, fontFamily: "Serif", fontSize: size || L.capSize, lineHeight: 1.12, color: INK, letterSpacing: -0.5, display: "flex", flexWrap: "wrap", opacity: 1 - gone }}>
      {words.map((w, i) => { const t = expo(prog(f, at + i * 1.6, at + i * 1.6 + 14)); return <span key={i} style={{ marginRight: (size || L.capSize) * 0.26, opacity: t, transform: `translateY(${(1 - t) * 18}px)` }}>{w}</span>; })}
    </div>
  );
}

export function Panel({ L, children, enter = 0 }: { L: Layout; children: any; enter?: number }) {
  const f = useCurrentFrame();
  const t = expo(prog(f, enter, enter + 16));
  return (
    <div style={{ position: "absolute", left: L.px, top: L.py + (1 - t) * 40, width: L.pw, height: L.ph, borderRadius: 18, overflow: "hidden", background: PANEL, border: `1px solid ${LINE}`, boxSizing: "border-box", opacity: t }}>
      {children}
    </div>
  );
}

// number counting up, drawn over the capture's own number (covers it with the card's colour)
export function CountOver({ map, s, box, from, to, at, dur }: { map: any; s: number; box: string; from: number; to: number; at: number; dur: number }) {
  const f = useCurrentFrame();
  const b = B[box];
  const v = Math.round(from + (to - from) * expo(prog(f, at, at + dur)));
  const tl = map({ x: b.x - 6, y: b.y - 2 }), br = map({ x: b.x + b.w + 2, y: b.y + b.h + 2 });
  return (
    <div style={{ position: "absolute", left: tl.x - 60 * s, top: tl.y, width: br.x - tl.x + 60 * s, height: br.y - tl.y, background: PANEL, display: "flex", alignItems: "center", justifyContent: "flex-end", fontFamily: "Serif", fontSize: 28 * s, color: INK, boxSizing: "border-box", paddingRight: 2 * s }}>
      {String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
    </div>
  );
}

export function Key({ L, label, at }: { L: Layout; label: string; at: number }) {
  const f = useCurrentFrame();
  const t = expo(prog(f, at, at + 10)), press = 1 - Math.min(1, Math.abs(f - at - 14) / 5);
  const gone = prog(f, at + 34, at + 42);
  const size = L.square ? 140 : 170;
  return (
    <div style={{ position: "absolute", left: L.pw / 2 - size / 2, top: L.ph / 2 - size / 2 + press * 8, width: size, height: size, borderRadius: 26, background: INK, color: PANEL, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Sans", fontWeight: 600, fontSize: size * 0.48, opacity: t * (1 - gone), transform: `scale(${0.8 + 0.2 * t})`, boxShadow: `0 ${10 - press * 8}px 0 #000` }}>{label}</div>
  );
}

export function Shell({ children }: { children: any }) {
  return (<><style>{FONTS_CSS}</style><AbsoluteFill style={{ background: PAPER, fontFamily: "Sans", color: INK }}>{children}</AbsoluteFill></>);
}
export { CAP, mid };
