// Daybook promo, 60 s, 1080x1080 for feeds. Same story and timeline as the 16:9 cut, re-laid (kit.tsx LSQ).
import { Composition, Mix, registerRoot } from "raea";
import { LSQ, Shell } from "./kit";
import { Promo60, T60 } from "./scenes";
import { score } from "./music";

score(30, 14);

function Piece() {
  return <Shell><Promo60 L={LSQ} /><Mix lufs={-14} ceiling={-1.5} /></Shell>;
}
registerRoot(() => <Composition id="daybook-promo-60-square" component={Piece} width={1080} height={1080} fps={30} durationInFrames={T60.total} />);
