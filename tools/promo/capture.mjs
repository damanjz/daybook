// Captures real footage of Daybook for the promo: one finance person's loop, at 2x (3840x2160),
// plus the page position of every control the cursor touches (media/cap/boxes.json, CSS px at 1600x1000).
// Run: node promo/capture.mjs   (uses the test setup's Playwright and installed Chrome)
import fs from 'node:fs';
import path from 'node:path';
import { APP_URL, ROOT, launch, finishSetup } from '../../tests/_env.mjs';

const OUT = path.join(ROOT, 'promo', 'media', 'cap');
fs.mkdirSync(OUT, { recursive: true });
const boxes = {};
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
const wait = ms => page.waitForTimeout(ms);
const box = async (name, sel) => { const b = await page.locator(sel).first().boundingBox(); boxes[name] = b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
const shot = async (name, { full = false } = {}) => { await page.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.className = 'toast'; }); await wait(250); await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full }); };
const go = async r => { await page.goto(APP_URL + '#/' + r); await wait(450); };

// ---------- setup wizard ----------
await page.goto(APP_URL); await wait(800);
await box('wz1.finance', 'label.tpl:has(input[value=finance])');
await box('wz1.next', '#wizard [data-next]');
await shot('wz1');
await page.locator('input[name=tpl][value=finance]').check({ force: true }); await wait(300);
await page.fill('#wzName', 'Ananya Rao'); await wait(100);
await shot('wz1-finance');
for (const n of [2, 3, 4]) { await page.click('#wizard [data-next]'); await wait(450); await shot('wz' + n); }
await page.click('#wizard [data-next]'); await wait(450);
await box('wz5.next', '#wizard [data-next]');
await shot('wz5');
await page.click('#wizard [data-next]'); await page.waitForSelector('.shell:not([hidden])'); await wait(800);
await page.evaluate(() => D.saveSettings({ range: { preset: 'week' } })); await wait(400);

// ---------- dashboard before ----------
await go('overview');
await box('ov.inv', '.metric[data-kpi=k_inv]');
await box('ov.invVal', '.metric[data-kpi=k_inv] .metric-val');
const invBefore = await page.locator('.metric[data-kpi=k_inv] .metric-val').innerText();
await shot('ov-before');

// ---------- own field: Cost centre ----------
await go('settings/fields');
await box('fields.new', '[data-new]');
await shot('fields-list');
await page.click('[data-new]'); await wait(250);
await page.fill('.ed-form [name=name]', 'Cost centre');
await page.selectOption('.ed-form [name=kind]', 'choice'); await wait(150);
await page.fill('.ed-form [name=options]', 'Finance ops\nTreasury\nTax');
await page.check('.ed-form input[name=t][value=invoice]');
await box('fields.save', '.ed-form button[type=submit]');
await box('fields.name', '.ed-form [name=name]');
await shot('fields-new');
await page.click('.ed-form button[type=submit]'); await wait(400);
await shot('fields-saved');

// ---------- own KPI: HQ invoices ----------
await go('settings/kpis');
await box('kpis.new', '[data-new]');
await shot('kpis-list');
await page.click('[data-new]'); await wait(250);
await page.fill('.ed-form [name=name]', 'HQ invoices');
await page.selectOption('.ed-form [name=agg]', 'sum'); await wait(100);
await page.selectOption('.ed-form [name=field]', 'invoices');
await page.click('[data-addc]'); await wait(100);
await page.selectOption('[data-cf="0"]', 'entity'); await wait(100);
await page.selectOption('[data-ci="0"]', 'HQ');
await page.click('[data-addc]'); await wait(100);
await page.selectOption('[data-cf="1"]', 'status'); await wait(100);
await page.fill('.ed-form [name=tval]', '80'); await wait(300);
await box('kpis.preview', '.kpi-preview');
await box('kpis.save', '.ed-form button[type=submit]');
await box('kpis.form', '.ed-panel');
await shot('kpis-new');
await page.click('.ed-form button[type=submit]'); await wait(400);
await shot('kpis-saved');

// ---------- log with N ----------
await go('overview');
await page.keyboard.press('n'); await wait(300);
await page.selectOption('dialog [name=type]', 'invoice'); await wait(200);
await page.fill('dialog [name=title]', 'Vendor invoice batch, December');
await page.fill('dialog input[name=invoices]', '55');
await page.fill('dialog input[name=amount]', '48210');
await page.selectOption('dialog select[name=entity]', 'HQ');
await box('entry.save', 'dialog button[type=submit]');
await box('entry.dialog', 'dialog');
await shot('entry-form');
await page.click('dialog button[type=submit]'); await wait(600);
const invAfter = await page.locator('.metric[data-kpi=k_inv] .metric-val').innerText();
await shot('ov-after');

// ---------- calendar ----------
await go('calendar');
const day = await page.evaluate(() => D.today());
await box('cal.day', `.cal-day[data-day="${day}"]`);
await page.click(`.cal-day[data-day="${day}"]`); await wait(400);
await box('cal.panel', '#dayPanel');
await shot('calendar');

// ---------- snapshot with OCR ----------
const shotImg = await (async () => {
  const p2 = await page.context().newPage();
  await p2.setViewportSize({ width: 900, height: 420 });
  await p2.setContent(`<body style="margin:0;background:#fff;font:22px Segoe UI"><div style="background:#232f3e;color:#fff;padding:18px 28px;font-weight:600">Productivity summary</div><div style="padding:26px 28px;line-height:62px">Productive Time 7.25 hrs<br>Idle Time 38 min<br>Utilization 91 %</div></body>`);
  const f = path.join(OUT, 'ws-source.png'); await p2.screenshot({ path: f }); await p2.close(); return f;
})();
await go('snapshots');
await page.click('#snNew'); await wait(300);
await page.locator('#snFile').setInputFiles(shotImg); await wait(500);
await box('snap.ocr', '#snOcr');
await shot('snap-image');
await page.click('#snOcr'); await page.waitForSelector('.sug li', { timeout: 30000 }); await wait(300);
await box('snap.useAll', '#sugAll');
await shot('snap-suggest');
await page.click('#sugAll'); await wait(300);
await box('snap.confirm', '#snConfirm');
await shot('snap-filled');

// ---------- meeting notes ----------
await go('notes');
await page.click('#nNew'); await wait(250);
await page.fill('#nTitle', 'Month-end close check-in');
await page.fill('#nSrc', 'accruals late again - AP waiting on 3 vendors??\nagreed: freeze the vendor master on day 3\n@Ravi to chase the 3 vendors by Wed\nneed a backup for bank recs\nfollow up next week on the audit sample');
await page.click('#nSave'); await wait(400);
await box('notes.format', '#nFormat');
await shot('notes-source');
await page.click('#nFormat'); await wait(500);
await box('notes.preview', '#nPrev');
await shot('notes-draft', { full: true });

// ---------- settings: templates (privacy line is in the header) ----------
await go('settings/data');
await shot('data');

fs.writeFileSync(path.join(OUT, 'boxes.json'), JSON.stringify({ invBefore, invAfter, boxes }, null, 2));
console.log('captured', fs.readdirSync(OUT).length, 'files; invoices', invBefore, '->', invAfter);
await browser.close();
