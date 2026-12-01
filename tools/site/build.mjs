// Assembles the website into _site/ (GitHub Pages serves it; .github/workflows/pages.yml runs this):
//   /            site/index.html and site.css, with the version filled in from desktop/tauri.conf.json
//   /screens/    the README screenshots (docs/screens)
//   /media/      the logo, the video poster and the promo video
//   /app/        the browser version of Daybook itself (same files as the desktop app)
// Usage: node tools/site/build.mjs [path to the promo video]
// The promo video is not in the repository: pass its path, or the workflow downloads it from the latest release.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = path.join(root, '_site');
const video = process.argv[2] || path.join(root, 'promo', 'out', 'daybook-promo-60-share.mp4');
const version = JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'tauri.conf.json'), 'utf8')).version;
const copy = (from, to) => fs.cpSync(path.join(root, from), path.join(out, to), { recursive: true });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'media'), { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(root, 'site', 'index.html'), 'utf8').replaceAll('{{VERSION}}', version));
copy('site/site.css', 'site.css');
copy('site/media', 'media');
for (const f of ['overview', 'setup', 'calendar', 'meeting-notes']) copy(`docs/screens/${f}.png`, `screens/${f}.png`);
copy('docs/screens/logo.png', 'media/logo.png');
if (!fs.existsSync(video)) throw new Error('Promo video not found: ' + video);
fs.copyFileSync(video, path.join(out, 'media', 'daybook-promo.mp4'));
copy('index.html', 'app/index.html');
for (const d of ['css', 'js', 'vendor']) copy(d, 'app/' + d);
fs.rmSync(path.join(out, 'app', 'vendor', 'ocr', 'test.html'), { force: true });
fs.writeFileSync(path.join(out, '.nojekyll'), '');
const size = dir => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`_site built for version ${version}, ${(size(out) / 1e6).toFixed(1)} MB`);
