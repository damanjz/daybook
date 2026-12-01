// Checks an exported MP4 without ffmpeg: decodes it in Chrome, pulls frames into a contact sheet,
// and (with --audio) measures the sound: integrated loudness (approximate EBU R128 gating) and sample peak.
// Usage: node tools/promo/inspect.mjs <video.mp4> <sheet.png> [times in s, comma separated] [--audio]
import fs from 'node:fs';
import http from 'node:http';
import { launch } from '../../tests/_env.mjs';
const args = process.argv.slice(2);
const wantAudio = args.includes('--audio');
const [file, out, timesArg] = args.filter(a => a !== '--audio');
const size = fs.statSync(file).size;
// tiny server with byte ranges, which Chrome's video element needs
const server = http.createServer((req, res) => {
  if (!req.url.startsWith('/v.mp4')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<body style="margin:0"></body>'); }
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  const start = m ? +m[1] : 0, end = m && m[2] ? +m[2] : size - 1;
  res.writeHead(m ? 206 : 200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': end - start + 1, ...(m ? { 'content-range': `bytes ${start}-${end}/${size}` } : {}) });
  fs.createReadStream(file, { start, end }).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const b = await launch();
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
await p.goto(base + '/');
const res = await p.evaluate(async ({ timesArg, wantAudio }) => {
  const v = document.createElement('video'); v.src = '/v.mp4'; v.muted = true; v.preload = 'auto';
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('video will not decode')); });
  const dur = v.duration, W = v.videoWidth, H = v.videoHeight;
  const times = timesArg ? timesArg.split(',').map(Number) : Array.from({ length: 12 }, (_, i) => +(dur * (i + 0.5) / 12).toFixed(2));
  const thumbs = [];
  for (const t of times) {
    v.currentTime = Math.min(t, dur - 0.05); await new Promise(ok => v.onseeked = ok);
    const c = document.createElement('canvas'); c.width = 560; c.height = Math.round(560 * H / W); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    thumbs.push({ t, url: c.toDataURL('image/jpeg', 0.85) });
  }
  if (!wantAudio) return { dur, W, H, thumbs, audio: 'not measured' };
  // audio: play it through a MediaElementSource into an analyser? Simpler and exact: decode the file's audio track.
  const buf = await (await fetch('/v.mp4')).arrayBuffer();
  let audio;
  try {
    const ab = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(buf);
    const ch = [...Array(ab.numberOfChannels)].map((_, i) => ab.getChannelData(i));
    let peak = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const x = Math.abs(c[i]); if (x > peak) peak = x; }
    const block = Math.round(ab.sampleRate * 0.4), hop = block / 4, blocks = [];
    for (let i = 0; i + block <= ab.length; i += hop) { let s = 0; for (const c of ch) for (let j = i; j < i + block; j++) s += c[j] * c[j]; blocks.push(s / block); }
    const L = m => -0.691 + 10 * Math.log10(m || 1e-12);
    const abs = blocks.filter(m => L(m) > -70);
    const g1 = abs.reduce((a, x) => a + x, 0) / Math.max(1, abs.length);
    const rel = abs.filter(m => L(m) > L(g1) - 10);
    audio = { seconds: +ab.duration.toFixed(2), channels: ab.numberOfChannels, lufsApprox: +L(rel.reduce((a, x) => a + x, 0) / Math.max(1, rel.length)).toFixed(1),
      samplePeakDbfs: +(20 * Math.log10(peak || 1e-12)).toFixed(2), silentShare: +(blocks.filter(m => L(m) < -60).length / blocks.length).toFixed(2) };
  } catch (e) { audio = { error: String(e) }; }
  return { dur, W, H, thumbs, audio };
}, { timesArg: timesArg || '', wantAudio });
const html = `<body style="margin:0;padding:6px;background:#222;display:grid;grid-template-columns:repeat(3,560px);gap:6px;font:12px sans-serif;color:#ccc">${res.thumbs.map(t => `<figure style="margin:0"><img src="${t.url}" style="width:100%;display:block"><figcaption>${t.t}s</figcaption></figure>`).join('')}</body>`;
const p2 = await b.newPage({ viewport: { width: 1700, height: 400 } }); await p2.setContent(html); await p2.waitForTimeout(300);
await p2.screenshot({ path: out, fullPage: true });
await b.close(); server.close();
console.log(JSON.stringify({ duration: +res.dur.toFixed(2), size: `${res.W}x${res.H}`, audio: res.audio }, null, 1));
