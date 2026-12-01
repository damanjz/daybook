// Daybook promo, 15 s loop, 1920x1080, for a launch page: hook, own KPI, log with N, end card.
// It starts and ends on the empty paper ground, so it loops without a jump.
import { AbsoluteFill, Composition, Mix, Sequence, registerRoot, useCurrentFrame } from "raea";
import { Caption, L169, Panel, Shell, prog } from "./kit";
import { End, Hook, Kpis, Log } from "./scenes";
import { score } from "./music";

score(8, 2);   // 8 bars of 2 s; the last bar resolves on C at 14 s

const T = { hook: 0, kpis: 75, log: 215, end: 335, total: 450 };
function Piece() {
  const L = L169;
  return (
    <Shell>
      <Sequence from={0} durationInFrames={T.end}>
        <Panel L={L} enter={0}>
          <Sequence from={T.hook} durationInFrames={T.kpis - T.hook}><Hook L={L} dur={T.kpis - T.hook} /></Sequence>
          <Sequence from={T.kpis} durationInFrames={T.log - T.kpis}><Kpis L={L} short /></Sequence>
        </Panel>
      </Sequence>
      <Sequence from={T.log} durationInFrames={T.end - T.log}>
        <div style={{ position: "absolute", left: L.px, top: L.py, width: L.pw, height: L.ph, borderRadius: 18, overflow: "hidden", background: "#fbfaf7", border: "1px solid #dfdbd2", boxSizing: "border-box" }}>
          <Log L={L} short />
        </div>
      </Sequence>
      <Sequence from={T.end} durationInFrames={T.total - T.end}><FadeOut from={T.total - T.end - 16}><End L={L} /></FadeOut></Sequence>
      <Sequence from={T.hook} durationInFrames={T.kpis}><Caption L={L} text="Count the work your job is judged on." at={4} out={T.kpis} /></Sequence>
      <Sequence from={T.kpis} durationInFrames={T.log - T.kpis}><Caption L={L} text="Build your own KPIs, with conditions and targets." at={4} out={T.log - T.kpis} /></Sequence>
      <Sequence from={T.log} durationInFrames={T.end - T.log}><Caption L={L} text="Press N to log. Your dashboard updates at once." at={4} out={T.end - T.log} /></Sequence>
      <Mix lufs={-14} ceiling={-1.5} />
    </Shell>
  );
}
function FadeOut({ from, children }: { from: number; children: any }) {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: 1 - prog(f, from, from + 16) }}>{children}</AbsoluteFill>;
}
registerRoot(() => <Composition id="daybook-promo-15" component={Piece} width={1920} height={1080} fps={30} durationInFrames={T.total} />);
