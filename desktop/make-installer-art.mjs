// Draws the installer artwork (NSIS needs 24-bit BMPs): sidebar 164x314, header 150x57.
// Run once: node desktop/make-installer-art.mjs
import fs from 'node:fs';
import path from 'node:path';
import { launch, ROOT } from '../tests/_env.mjs';

function bmp24(w, h, rgba) {
  const row = Math.ceil((w * 3) / 4) * 4, size = 54 + row * h, b = Buffer.alloc(size);
  b.write('BM', 0); b.writeUInt32LE(size, 2); b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28);
  b.writeUInt32LE(row * h, 34); b.writeInt32LE(2835, 38); b.writeInt32LE(2835, 42);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = 54 + y * row + x * 3;
    b[d] = rgba[s + 2]; b[d + 1] = rgba[s + 1]; b[d + 2] = rgba[s];
  }
  return b;
}

const b = await launch();
const p = await b.newPage();
const art = await p.evaluate(async () => {
  const mark = (g, x, y, s, tile, cell) => {
    const u = s / 64, rr = (X, Y, W, H, r) => { g.beginPath(); g.moveTo(X + r, Y); g.arcTo(X + W, Y, X + W, Y + H, r); g.arcTo(X + W, Y + H, X, Y + H, r); g.arcTo(X, Y + H, X, Y, r); g.arcTo(X, Y, X + W, Y, r); g.closePath(); };
    rr(x + 2 * u, y + 2 * u, 60 * u, 60 * u, 15 * u); g.fillStyle = tile; g.fill();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      g.globalAlpha = r === 1 && c === 1 ? 1 : 0.26; g.fillStyle = cell;
      rr(x + (14 + c * 13) * u, y + (14 + r * 13) * u, 10 * u, 10 * u, 2.5 * u); g.fill(); g.globalAlpha = 1;
    }
  };
  const out = {};
  // sidebar: ink panel, reversed mark, name and one plain line
  { const c = document.createElement('canvas'); c.width = 164; c.height = 314; const g = c.getContext('2d');
    g.fillStyle = '#1b1a17'; g.fillRect(0, 0, 164, 314);
    mark(g, 20, 34, 44, '#fbfaf7', '#1b1a17');
    g.fillStyle = '#fbfaf7'; g.font = '400 28px Cambria, Georgia, serif'; g.fillText('Daybook', 20, 116);
    g.fillStyle = '#b9b4aa'; g.font = '12px "Segoe UI", sans-serif';
    ['A private work', 'dashboard for any job.'].forEach((l, i) => g.fillText(l, 20, 140 + i * 17));
    // the day grid, quiet, at the bottom
    g.globalAlpha = 0.09; g.fillStyle = '#fbfaf7';
    for (let r = 0; r < 5; r++) for (let col = 0; col < 7; col++) g.fillRect(20 + col * 18, 206 + r * 18, 13, 13);
    g.globalAlpha = 1; g.fillStyle = '#fbfaf7'; g.fillRect(20 + 3 * 18, 206 + 2 * 18, 13, 13);
    out.sidebar = [...g.getImageData(0, 0, 164, 314).data]; }
  // header: paper strip, mark at the right
  { const c = document.createElement('canvas'); c.width = 150; c.height = 57; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 150, 57);
    mark(g, 104, 8, 40, '#1b1a17', '#fbfaf7');
    out.header = [...g.getImageData(0, 0, 150, 57).data]; }
  return out;
});
await b.close();
const dir = path.join(ROOT, 'desktop', 'icons');
fs.writeFileSync(path.join(dir, 'installer-sidebar.bmp'), bmp24(164, 314, art.sidebar));
fs.writeFileSync(path.join(dir, 'installer-header.bmp'), bmp24(150, 57, art.header));
console.log('installer art written');
