// Screenshot every route at desktop and phone widths; report console errors.
// Usage: node tests/shots.mjs [outDir] [routes,comma,separated] [d,t,m]
import fs from 'node:fs';
import path from 'node:path';
import { APP_URL as url, ROOT, launch } from './_env.mjs';
const out = process.argv[2] || path.join(ROOT, 'tests', 'shots');
fs.mkdirSync(out, { recursive: true });
const routes = (process.argv[3] || 'overview,log,calendar,snapshots,notes,settings').split(',');
const sizes = (process.argv[4] || 'd').split(',');
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto(url + '#/overview'); await page.waitForTimeout(1500);
for (const s of sizes) {
  await page.setViewportSize(s === 'm' ? { width: 390, height: 844 } : s === 't' ? { width: 1024, height: 900 } : { width: 1440, height: 900 });
  for (const r of routes) {
    await page.goto(url + '#/' + r); await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${r}-${s}.png`, fullPage: true });
  }
}
console.log(errs.length ? errs.join('\n') : 'no console errors');
await browser.close();
