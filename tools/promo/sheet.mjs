// Contact sheet of rendered check frames. Usage: node tools/promo/sheet.mjs <framesDir> <out.png> [cols] [thumbW]
import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../../tests/_env.mjs';
const [, , dir, out, cols = '4', tw = '640'] = process.argv;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.png')).sort();
const imgs = files.map(f => `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
const b = await launch(); const p = await b.newPage({ viewport: { width: +cols * (+tw + 12) + 12, height: 400 } });
await p.setContent(`<style>body{margin:0;padding:6px;background:#333;display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:6px;font:12px sans-serif;color:#ddd}figure{margin:0}img{width:100%;display:block}</style>${imgs}`);
await p.waitForTimeout(300); await p.screenshot({ path: out, fullPage: true }); await b.close();
console.log('sheet', files.length, 'frames');
