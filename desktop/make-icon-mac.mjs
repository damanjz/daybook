// Draws the Daybook mark on Apple's icon grid (an 824 px rounded square inside a 1024 px canvas)
// and packs it into icons/icon.icns for the macOS app. Run once: node desktop/make-icon-mac.mjs
import fs from 'node:fs';
import path from 'node:path';
import { launch, ROOT } from '../tests/_env.mjs';

// [icns type, size in px]
const entries = [['ic10', 1024], ['ic09', 512], ['ic08', 256], ['ic07', 128], ['ic12', 64], ['ic11', 32], ['icp5', 32], ['icp4', 16]];
const sizes = [...new Set(entries.map(e => e[1]))];
const b = await launch();
const p = await b.newPage();
const pngs = await p.evaluate(sizes => Object.fromEntries(sizes.map(s => {
  const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  // the master mark is 60 units wide (brand/logo-mark.svg); it fills 824/1024 of the canvas
  const u = (s * 824 / 1024) / 60, o = s * 100 / 1024 - 2 * u;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  rr(o + 2 * u, o + 2 * u, 60 * u, 60 * u, 15 * u); g.fillStyle = '#1b1a17'; g.fill();
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) {
    g.fillStyle = r === 1 && col === 1 ? '#fbfaf7' : (s <= 32 ? 'rgba(251,250,247,.36)' : 'rgba(251,250,247,.28)');
    rr(o + (14 + col * 13) * u, o + (14 + r * 13) * u, 10 * u, 10 * u, 2.5 * u); g.fill();
  }
  return [s, c.toDataURL('image/png').split(',')[1]];
})), sizes);
await b.close();

const parts = entries.map(([type, s]) => {
  const png = Buffer.from(pngs[s], 'base64'), h = Buffer.alloc(8);
  h.write(type, 0, 'ascii'); h.writeUInt32BE(png.length + 8, 4);
  return Buffer.concat([h, png]);
});
const body = Buffer.concat(parts), head = Buffer.alloc(8);
head.write('icns', 0, 'ascii'); head.writeUInt32BE(body.length + 8, 4);
const out = path.join(ROOT, 'desktop', 'icons');
fs.writeFileSync(path.join(out, 'icon.icns'), Buffer.concat([head, body]));
fs.writeFileSync(path.join(out, 'icon-mac-1024.png'), Buffer.from(pngs[1024], 'base64'));
console.log('icon.icns written,', body.length + 8, 'bytes:', entries.map(e => e.join(' ')).join(', '));
