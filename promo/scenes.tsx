// The eleven storyboard scenes (daybook-promo.board). Each runs on its own local frame inside a <Sequence>.
import { AbsoluteFill, Sequence, useCurrentFrame } from "raea";
import { ACC, CAP, Caption, CountOver, Cursor, INK, Key, Layout, MUT, Mark, PANEL, Panel, Shot, expo, mid, prog } from "./kit";

const before = +String((CAP as any).invBefore).replace(/,/g, "");
const after = +String((CAP as any).invAfter).replace(/,/g, "");
const fade = (f: number) => expo(prog(f, 0, 7));
const card = () => mid("ov.inv");

// A shot that fades in over the previous one (cuts join motion to motion).
function Sub({ L, src, from, dur, keys, children }: { L: Layout; src: string; from: number; dur: number; keys: any; children?: any }) {
  return (
    <Sequence from={from} durationInFrames={dur}>
      <FadeShot L={L} src={src} keys={keys}>{children}</FadeShot>
    </Sequence>
  );
}
function FadeShot({ L, src, keys, children }: { L: Layout; src: string; keys: any; children?: any }) {
  const f = useCurrentFrame();
  return <Shot L={L} src={src} keys={keys} opacity={fade(f)}>{children}</Shot>;
}

// ---------- 1. hook: the KPI counting up ----------
export function Hook({ L, dur = 90 }: { L: Layout; dur?: number }) {
  const c = card();
  return (
    <Shot L={L} src="ov-before" keys={[[0, { x: c.x, y: c.y + 6, vw: L.square ? 420 : 520 }], [dur, { x: c.x - 4, y: c.y + 2, vw: L.square ? 380 : 470 }]]}>
      {(map: any, s: number) => <CountOver map={map} s={s} box="ov.invVal" from={0} to={before} at={6} dur={44} />}
    </Shot>
  );
}

// ---------- 2. the name: pull back to the whole dashboard ----------
export function Reveal({ L }: { L: Layout }) {
  const c = card();
  return <Shot L={L} src="ov-before" keys={[[0, { x: c.x - 4, y: c.y + 2, vw: L.square ? 380 : 470 }], [64, { x: 800, y: 500, vw: L.square ? 1000 : 1600 }], [120, { x: 790, y: 490, vw: L.square ? 960 : 1560 }]]} />;
}
export function NameCaption({ L, at, out }: { L: Layout; at: number; out: number }) {
  const f = useCurrentFrame();
  const t = expo(prog(f, at, at + 16)), gone = expo(prog(f, out - 8, out)), lit = expo(prog(f, at + 10, at + 26));
  const ms = L.square ? 58 : 66;
  return (
    <div style={{ position: "absolute", left: L.capX, top: L.capY - 4, display: "flex", alignItems: "center", gap: 18, opacity: t * (1 - gone), transform: `translateY(${(1 - t) * 16}px)` }}>
      <Mark size={ms} lit={lit} />
      <span style={{ fontFamily: "Serif", fontSize: L.capSize + 4, color: INK }}>Daybook.</span>
      <span style={{ fontFamily: "Serif", fontSize: L.capSize + 4, color: "#56524a" }}>{L.square ? "" : "A private work dashboard for any job."}</span>
    </div>
  );
}

// ---------- 3. setup wizard ----------
export function Setup({ L }: { L: Layout }) {
  const fin = mid("wz1.finance"), next = mid("wz1.next");
  const rail = { x: 640, y: 330, vw: L.square ? 950 : 1400 };
  return (
    <>
      <Sub L={L} src="wz1" from={0} dur={72} keys={[[0, { x: 800, y: 470, vw: L.square ? 1100 : 1500 }], [70, { x: fin.x + 280, y: fin.y + 60, vw: L.square ? 900 : 1320 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, { x: 1250, y: 960 }], [40, "wz1.finance"]]} clicks={[46]} />}
      </Sub>
      <Sub L={L} src="wz1-finance" from={66} dur={52} keys={[[0, { x: fin.x + 280, y: fin.y + 60, vw: L.square ? 900 : 1320 }], [52, { x: 800, y: 560, vw: L.square ? 1100 : 1560 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, "wz1.finance"], [32, "wz1.next"]]} clicks={[38]} />}
      </Sub>
      {["wz2", "wz3", "wz4"].map((s, i) => <Sub key={s} L={L} src={s} from={112 + i * 26} dur={32} keys={[[0, rail], [32, { ...rail, vw: rail.vw - 40 }]]} />)}
      <Sub L={L} src="wz5" from={190} dur={20} keys={[[0, rail], [20, { ...rail, vw: rail.vw - 30 }]]} />
    </>
  );
}

// ---------- 4. own field ----------
export function Fields({ L }: { L: Layout }) {
  const name = mid("fields.name"), save = mid("fields.save");
  const form = { x: name.x, y: 560, vw: L.square ? 700 : 860 };
  return (
    <>
      <Sub L={L} src="fields-list" from={0} dur={60} keys={[[0, { x: 760, y: 420, vw: L.square ? 1100 : 1500 }], [60, { x: 820, y: 400, vw: L.square ? 1050 : 1440 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, { x: 700, y: 760 }], [34, "fields.new"]]} clicks={[42]} />}
      </Sub>
      <Sub L={L} src="fields-new" from={54} dur={124} keys={[[0, { ...form, y: 470 }], [70, form], [124, { ...form, y: save.y - 240 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, "fields.name"], [40, "fields.name"], [96, "fields.save"]]} clicks={[106]} />}
      </Sub>
      <Sub L={L} src="fields-saved" from={172} dur={38} keys={[[0, { x: 760, y: 460, vw: L.square ? 1100 : 1460 }], [38, { x: 760, y: 470, vw: L.square ? 1060 : 1420 }]]} />
    </>
  );
}

// ---------- 5. own KPI ----------
export function Kpis({ L, short = false }: { L: Layout; short?: boolean }) {
  const form = mid("kpis.form"), save = mid("kpis.save"), prev = mid("kpis.preview");
  const pv = { x: form.x, vw: L.square ? 720 : 960 };
  const listDur = short ? 0 : 52, formDur = short ? 140 : 156;
  return (
    <>
      {short ? null : (
        <Sub L={L} src="kpis-list" from={0} dur={listDur + 6} keys={[[0, { x: 900, y: 460, vw: L.square ? 1100 : 1500 }], [listDur, { x: 1000, y: 440, vw: L.square ? 1050 : 1440 }]]}>
          {(map: any) => <Cursor map={map} moves={[[0, { x: 900, y: 800 }], [30, "kpis.new"]]} clicks={[38]} />}
        </Sub>
      )}
      <Sub L={L} src="kpis-new" from={listDur} dur={formDur} keys={[[0, { ...pv, y: 420 }], [Math.round(formDur * 0.55), { ...pv, y: 560 }], [formDur, { ...pv, y: prev.y - 60 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, { x: form.x - 100, y: 520 }], [Math.round(formDur * 0.45), "kpis.preview"], [formDur - 30, "kpis.save"]]} clicks={[formDur - 20]} />}
      </Sub>
      {short ? null : <Sub L={L} src="kpis-saved" from={listDur + formDur - 6} dur={240 - listDur - formDur + 6} keys={[[0, { x: 760, y: 500, vw: L.square ? 1100 : 1400 }], [40, { x: 760, y: 520, vw: L.square ? 1060 : 1360 }]]} />}
    </>
  );
}

// ---------- 6. log with N; the KPI ticks up ----------
export function Log({ L, short = false }: { L: Layout; short?: boolean }) {
  const dlg = mid("entry.dialog"), c = card();
  const a = short ? 18 : 40, b = short ? 42 : 80;
  return (
    <>
      <Sub L={L} src="ov-before" from={0} dur={a + 6} keys={[[0, { x: 800, y: 500, vw: L.square ? 1000 : 1600 }], [a, { x: 800, y: 500, vw: L.square ? 960 : 1560 }]]} />
      <Key L={L} label="N" at={0} />
      <Sub L={L} src="entry-form" from={a} dur={b} keys={[[0, { x: dlg.x, y: dlg.y, vw: L.square ? 960 : 1100 }], [b, { x: dlg.x + 20, y: dlg.y + 60, vw: L.square ? 920 : 1040 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, { x: dlg.x - 120, y: dlg.y - 40 }], [b - 30, "entry.save"]]} clicks={[b - 20]} />}
      </Sub>
      <Sub L={L} src="ov-after" from={a + b} dur={(short ? 120 : 180) - a - b} keys={[[0, { x: c.x, y: c.y + 6, vw: L.square ? 440 : 560 }], [60, { x: c.x - 4, y: c.y + 2, vw: L.square ? 400 : 500 }]]}>
        {(map: any, s: number) => <CountOver map={map} s={s} box="ov.invVal" from={before} to={after} at={4} dur={short ? 22 : 36} />}
      </Sub>
    </>
  );
}

// ---------- 7. calendar ----------
export function Calendar({ L }: { L: Layout }) {
  const d = mid("cal.day"), p = mid("cal.panel");
  return (
    <Sub L={L} src="calendar" from={0} dur={150} keys={[[0, { x: 800, y: 500, vw: L.square ? 1100 : 1600 }], [60, { x: d.x + 300, y: 520, vw: L.square ? 1100 : 1560 }], [150, { x: p.x - 120, y: p.y - 40, vw: L.square ? 900 : 1320 }]]}>
      {(map: any) => <Cursor map={map} moves={[[0, { x: 1100, y: 800 }], [36, "cal.day"], [110, { x: p.x - 60, y: p.y + 80 }]]} clicks={[44]} />}
    </Sub>
  );
}

// ---------- 8. snapshot with offline OCR ----------
export function Snapshot({ L }: { L: Layout }) {
  const ocr = mid("snap.ocr"), all = mid("snap.useAll"), conf = mid("snap.confirm");
  const v = { x: L.square ? ocr.x - 200 : 800, y: 430, vw: L.square ? 1000 : 1600 };
  return (
    <>
      <Sub L={L} src="snap-image" from={0} dur={50} keys={[[0, v], [50, { ...v, vw: v.vw - 40 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, { x: 900, y: 700 }], [30, "snap.ocr"]]} clicks={[38]} />}
      </Sub>
      <Sub L={L} src="snap-suggest" from={44} dur={56} keys={[[0, { ...v, vw: v.vw - 40 }], [56, { x: all.x - 260, y: 560, vw: L.square ? 820 : 1200 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, "snap.ocr"], [30, "snap.useAll"]]} clicks={[38]} />}
      </Sub>
      <Sub L={L} src="snap-filled" from={94} dur={56} keys={[[0, { x: all.x - 260, y: 600, vw: L.square ? 820 : 1200 }], [56, { x: conf.x - 380, y: 560, vw: L.square ? 860 : 1260 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, "snap.useAll"], [36, "snap.confirm"]]} clicks={[44]} />}
      </Sub>
    </>
  );
}

// ---------- 9. meeting notes ----------
export function Notes({ L }: { L: Layout }) {
  const fm = mid("notes.format"), pv = (CAP as any).boxes["notes.preview"];
  return (
    <>
      <Sub L={L} src="notes-source" from={0} dur={50} keys={[[0, { x: 860, y: 420, vw: L.square ? 1000 : 1450 }], [50, { x: fm.x + 300, y: fm.y - 120, vw: L.square ? 1000 : 1400 }]]}>
        {(map: any) => <Cursor map={map} moves={[[0, { x: 1200, y: 300 }], [30, "notes.format"]]} clicks={[38]} />}
      </Sub>
      <Sub L={L} src="notes-draft" from={44} dur={106} keys={[[0, { x: pv.x + pv.w / 2 + 90, y: pv.y + 250, vw: L.square ? 640 : 780 }], [106, { x: pv.x + pv.w / 2 + 90, y: pv.y + pv.h - 240, vw: L.square ? 640 : 780 }]]} />
    </>
  );
}

// ---------- 10. facts ----------
export function Facts({ L }: { L: Layout }) {
  const f = useCurrentFrame();
  const n = Math.round(25000 * expo(prog(f, 32, 80)));
  const items: [string, string][] = [["8.6 MB", "Windows app with an installer, or one HTML file"], ["No account", "No server. Your data stays on your computer."], [String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","), "entries tested; the slowest screen drew in 42 ms"]];
  const drift = 1 + 0.0004 * f;   // the row keeps moving: about 2% over the scene
  return (
    <AbsoluteFill style={{ transform: `scale(${drift})` }}>
      {items.map(([big, small], i) => {
        const t = expo(prog(f, 8 + i * 12, 26 + i * 12));
        const sq = L.square;
        const w = sq ? L.pw : (L.pw - 48) / 3, h = sq ? 200 : 300;
        const x = sq ? L.px : L.px + i * (w + 24), y = sq ? L.py + i * (h + 24) : L.py + (L.ph - h) / 2 - 20;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y + (1 - t) * 40, width: w, height: h, borderRadius: 18, background: PANEL, border: "1px solid #dfdbd2", boxSizing: "border-box", padding: sq ? "30px 40px" : "48px 44px", opacity: t, display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
            <div style={{ fontFamily: "Serif", fontSize: sq ? 76 : 96, lineHeight: 1, color: INK }}>{big}</div>
            <div style={{ fontFamily: "Sans", fontSize: sq ? 30 : 34, lineHeight: 1.25, color: "#4a463f" }}>{small}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

// ---------- 11. end card ----------
export function End({ L }: { L: Layout }) {
  const f = useCurrentFrame();
  const t = expo(prog(f, 0, 20)), lit = expo(prog(f, 14, 34)), line = expo(prog(f, 18, 36)), link = expo(prog(f, 28, 46));
  const sq = L.square;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: sq ? 26 : 30 }}>
      <div style={{ opacity: t, transform: `scale(${0.9 + 0.1 * t})` }}><Mark size={sq ? 150 : 170} lit={lit} /></div>
      <div style={{ fontFamily: "Serif", fontSize: sq ? 120 : 140, lineHeight: 1, color: INK, opacity: t }}>Daybook</div>
      <div style={{ fontFamily: "Sans", fontSize: sq ? 36 : 40, color: "#4a463f", opacity: line, transform: `translateY(${(1 - line) * 12}px)` }}>A private work dashboard for any job.</div>
      <div style={{ fontFamily: "Sans", fontWeight: 600, fontSize: sq ? 36 : 40, color: ACC, opacity: link, marginTop: 10, padding: "12px 26px", border: `2px solid ${ACC}`, borderRadius: 999 }}>github.com/damanjz/daybook</div>
    </AbsoluteFill>
  );
}

// ---------- the 60 s timeline, shared by the 16:9 and square cuts ----------
export const T60 = { hook: 0, name: 90, setup: 210, fields: 420, kpis: 630, log: 870, cal: 1050, snap: 1200, notes: 1350, facts: 1500, end: 1650, total: 1800 };
export function Promo60({ L }: { L: Layout }) {
  const T = T60;
  const caps: [number, number, string][] = [
    [T.hook, T.name, "Count the work your job is judged on."],
    [T.setup, T.fields, "Set up in five steps. Seven starting templates."],
    [T.fields, T.kpis, "Name your own fields. Eleven kinds, from yes/no to durations."],
    [T.kpis, T.log, "Build your own KPIs, with conditions and targets."],
    [T.log, T.cal, "Press N to log. Your dashboard updates at once."],
    [T.cal, T.snap, "Every day, one click away."],
    [T.snap, T.notes, "Reads productivity screenshots offline. You confirm every number."],
    [T.notes, T.facts, "Turns rough meeting notes into clear actions."],
    [T.facts, T.end, "Runs on your computer."],
  ];
  return (
    <>
      <Sequence from={0} durationInFrames={T.facts}>
        <Panel L={L} enter={0}>
          <Sequence from={T.hook} durationInFrames={T.name - T.hook}><Hook L={L} /></Sequence>
          <Sequence from={T.name} durationInFrames={T.setup - T.name}><Reveal L={L} /></Sequence>
          <Sequence from={T.setup} durationInFrames={T.fields - T.setup}><Setup L={L} /></Sequence>
          <Sequence from={T.fields} durationInFrames={T.kpis - T.fields}><Fields L={L} /></Sequence>
          <Sequence from={T.kpis} durationInFrames={T.log - T.kpis}><Kpis L={L} /></Sequence>
          <Sequence from={T.cal} durationInFrames={T.snap - T.cal}><Calendar L={L} /></Sequence>
          <Sequence from={T.snap} durationInFrames={T.notes - T.snap}><Snapshot L={L} /></Sequence>
          <Sequence from={T.notes} durationInFrames={T.facts - T.notes}><Notes L={L} /></Sequence>
        </Panel>
      </Sequence>
      {/* the log scene draws its key outside the panel's clip, so it sits in its own layer */}
      <Sequence from={T.log} durationInFrames={T.cal - T.log}><LogLayer L={L} /></Sequence>
      <Sequence from={T.facts} durationInFrames={T.end - T.facts}><Facts L={L} /></Sequence>
      <Sequence from={T.end} durationInFrames={T.total - T.end}><End L={L} /></Sequence>
      {caps.map(([a, b, text]) => <Sequence key={a} from={a} durationInFrames={b - a}><Caption L={L} text={text} at={4} out={b - a} /></Sequence>)}
      <Sequence from={T.name} durationInFrames={T.setup - T.name}><NameCaption L={L} at={8} out={T.setup - T.name} /></Sequence>
    </>
  );
}
function LogLayer({ L }: { L: Layout }) {
  return (
    <>
      <div style={{ position: "absolute", left: L.px, top: L.py, width: L.pw, height: L.ph, borderRadius: 18, overflow: "hidden", background: PANEL, border: "1px solid #dfdbd2", boxSizing: "border-box" }}>
        <Log L={L} />
      </div>
    </>
  );
}
export { MUT };
