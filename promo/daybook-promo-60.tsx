// Daybook promo, 60 s, 1920x1080. Board: daybook-promo.board. Kit and sources: kit.tsx.
import { Composition, Mix, registerRoot } from "raea";
import { L169, Shell } from "./kit";
import { Promo60, T60 } from "./scenes";
import { score } from "./music";

score(30, 14);   // 30 bars of 2 s; the bass joins at bar 14 (0:28), just before "press N"

function Piece() {
  return <Shell><Promo60 L={L169} /><Mix lufs={-14} ceiling={-1.5} /></Shell>;
}
registerRoot(() => <Composition id="daybook-promo-60" component={Piece} width={1920} height={1080} fps={30} durationInFrames={T60.total} />);
