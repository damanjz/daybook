// A minimal music bed made in code with Tone.js (no samples to license).
// 120 bpm: one beat is 15 frames at 30 fps, one bar is 60 frames, so every scene change lands on a beat.
// Cmaj7, Am7, Fmaj7, G6 under a soft pluck; a bass joins at the "press N" scene; it resolves on C at the end card.
import * as Tone from "raea/tone";

Tone.getTransport().bpm.value = 120;
const pad = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "triangle" }, envelope: { attack: 0.9, decay: 0.4, sustain: 0.7, release: 2.4 }, volume: -20 }).connect(Tone.buses.music);
const pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "sine" }, envelope: { attack: 0.004, decay: 0.28, sustain: 0.06, release: 0.5 }, volume: -15 }).connect(Tone.buses.music);
const bass = new Tone.Synth({ oscillator: { type: "triangle" }, envelope: { attack: 0.02, decay: 0.3, sustain: 0.5, release: 0.6 }, volume: -15 }).connect(Tone.buses.music);

const CHORDS = [["C3", "E3", "G3", "B3"], ["A2", "C3", "E3", "G3"], ["F2", "A2", "C3", "E3"], ["G2", "B2", "D3", "E3"]];
const ARP = [["C4", "E4", "G4", "B4"], ["A3", "C4", "E4", "G4"], ["F3", "A3", "C4", "E4"], ["G3", "B3", "D4", "E4"]];
const ROOT = ["C2", "A1", "F1", "G1"];
const ORDER = [0, 2, 1, 3, 2, 0, 1, 2];   // arp note order across one bar of eighths

/** Schedules `bars` bars of music. bassFrom: bar where the bass joins. The last bar resolves on C. */
export function score(bars: number, bassFrom: number) {
  const padPart: [string, string[]][] = [], arpPart: [string, string][] = [], bassPart: [string, string][] = [];
  for (let b = 0; b < bars; b++) {
    const last = b === bars - 1, c = last ? 0 : b % 4;
    padPart.push([`${b}:0`, CHORDS[c]]);
    if (!last) for (let e = 0; e < 8; e++) arpPart.push([`${b}:${Math.floor(e / 2)}:${(e % 2) * 2}`, ARP[c][ORDER[e]]]);
    else arpPart.push([`${b}:0`, "C5"]);
    if (b >= bassFrom) { bassPart.push([`${b}:0`, ROOT[c]]); if (!last) bassPart.push([`${b}:2`, ROOT[c]]); }
  }
  new Tone.Part((t, ch) => pad.triggerAttackRelease(ch as any, last2(bars), t), padPart).start(0);
  new Tone.Part((t, n) => pluck.triggerAttackRelease(n as any, "8n", t), arpPart).start(0);
  new Tone.Part((t, n) => bass.triggerAttackRelease(n as any, "4n", t), bassPart).start(0);
  Tone.getTransport().start();
}
const last2 = (_bars: number) => "1m";
