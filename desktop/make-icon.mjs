// Draws the Daybook mark at several sizes in a browser canvas and packs them into icons/icon.ico.
// Windows' shell (Start menu, taskbar, Apps list) reads small icon sizes only as classic bitmaps (DIB),
// so 16-64 px are stored as 32-bit bitmaps and only 256 px as PNG, the standard Windows layout.
// Run once (needs the test setup's Playwright): node desktop/make-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import { launch, ROOT } from '../tests/_env.mjs';

const sizes = [256, 64, 48, 40, 32, 24, 20, 16];
const b = await launch();
const p = await b.newPage();
const drawn = await p.evaluate(sizes => sizes.map(s => {
  const c = document.createElement('canvas'); c.width = c.height = s;
  // the master mark (brand/logo-mark.svg geometry): a 3x3 calendar with today lit
  const g = c.getContext('2d'), u = s / 64;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  rr(2 * u, 2 * u, 60 * u, 60 * u, 15 * u); g.fillStyle = '#1b1a17'; g.fill();
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) {
    const lit = r === 1 && col === 1;
    g.fillStyle = lit ? '#fbfaf7' : (s <= 24 ? 'rgba(251,250,247,.36)' : 'rgba(251,250,247,.28)');
    rr((14 + col * 13) * u, (14 + r * 13) * u, 10 * u, 10 * u, 2.5 * u); g.fill();
  }
  return { png: c.toDataURL('image/png').split(',')[1], rgba: Array.from(g.getImageData(0, 0, s, s).data) };
}), sizes);
await b.close();

// a 32-bit DIB icon image: BITMAPINFOHEADER (height doubled), BGRA rows bottom-up, then an all-zero AND mask
function dib(s, rgba) {
  const maskRow = Math.ceil(s / 32) * 4, xor = s * s * 4, buf = Buffer.alloc(40 + xor + maskRow * s);
  buf.writeUInt32LE(40, 0); buf.writeInt32LE(s, 4); buf.writeInt32LE(s * 2, 8); buf.writeUInt16LE(1, 12); buf.writeUInt16LE(32, 14);
  buf.writeUInt32LE(0, 16); buf.writeUInt32LE(xor + maskRow * s, 20);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const src = ((s - 1 - y) * s + x) * 4, dst = 40 + (y * s + x) * 4;
    buf[dst] = rgba[src + 2]; buf[dst + 1] = rgba[src + 1]; buf[dst + 2] = rgba[src]; buf[dst + 3] = rgba[src + 3];
  }
  return buf;
}
const imgs = drawn.map((d, i) => (sizes[i] >= 256 ? Buffer.from(d.png, 'base64') : dib(sizes[i], d.rgba)));
const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4);
let offset = 6 + 16 * imgs.length;
const dir = imgs.map((img, i) => {
  const e = Buffer.alloc(16), s = sizes[i];
  e.writeUInt8(s >= 256 ? 0 : s, 0); e.writeUInt8(s >= 256 ? 0 : s, 1);
  e.writeUInt8(0, 2); e.writeUInt8(0, 3); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(img.length, 8); e.writeUInt32LE(offset, 12); offset += img.length;
  return e;
});
const out = path.join(ROOT, 'desktop', 'icons');
fs.mkdirSync(out, { recursive: true });
const ico = Buffer.concat([head, ...dir, ...imgs]);
fs.writeFileSync(path.join(out, 'icon.ico'), ico);
fs.writeFileSync(path.join(out, 'icon-256.png'), imgs[0]);
console.log('icon.ico written,', ico.length, 'bytes:', sizes.map(s => `${s}${s >= 256 ? ' png' : ' bmp'}`).join(', '));
