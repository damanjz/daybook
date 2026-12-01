// Walks the first-run wizard in a fresh browser and screenshots each step and screen.
// Usage: node tests/wizard-shots.mjs [outDir] [templateId] [width]
import fs from 'node:fs';
import path from 'node:path';
import { APP_URL, ROOT, launch } from './_env.mjs';
const out = process.argv[2] || path.join(ROOT, 'tests', 'shots');
const tpl = process.argv[3] || 'designer';
const width = +(process.argv[4] || 1440);
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const shot = async name => page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: true });
await page.goto(APP_URL); await page.waitForTimeout(800);
await shot('wz1');
await page.locator(`input[name=tpl][value=${tpl}]`).check({ force: true }); await page.waitForTimeout(150);
await page.click('[data-next]'); await page.waitForTimeout(400); await shot('wz2');
await page.locator('[data-open]').first().click(); await page.waitForTimeout(200); await shot('wz2-edit');
await page.click('[data-next]'); await page.waitForTimeout(400);
await page.locator('[data-open]').nth(2).click(); await page.waitForTimeout(200); await shot('wz3');
await page.click('[data-next]'); await page.waitForTimeout(400);
await page.locator('[data-open]').first().click(); await page.waitForTimeout(200); await shot('wz4');
await page.click('[data-next]'); await page.waitForTimeout(400); await shot('wz5');
await page.click('[data-next]'); await page.waitForTimeout(1500);
for (const r of ['overview', 'log', 'calendar', 'settings/kpis', 'settings/fields', 'settings/templates']) {
  await page.goto(APP_URL + '#/' + r); await page.waitForTimeout(500); await shot(r.replace('/', '-'));
}
console.log(errs.length ? errs.join('\n') : 'no errors');
await browser.close();
