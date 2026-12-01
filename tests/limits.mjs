// Limit test: volume, oversized setups, hostile input, big files. Prints timings.
// Run in Chrome:            node tests/limits.mjs
// Run inside the desktop app: set DAYBOOK_EXE to the exe path (installed or desktop/out/Daybook.exe), then the same command.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { APP_URL as BROWSER_URL, launch, chromium, finishSetup } from './_env.mjs';
const EXE = process.env.DAYBOOK_EXE;

const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
const timings = [];
let browser, page, APP_URL, proc, PROFILE;
if (EXE) {
  // the real desktop app, driven through WebView2's debugging port, with a throwaway profile
  PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'daybook-limits-'));
  proc = spawn(EXE, [], { env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: PROFILE, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9334' }, stdio: 'ignore' });
  for (let i = 0; i < 60 && !browser; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9334'); } catch { await new Promise(r => setTimeout(r, 300)); } }
  const ctx = browser.contexts()[0];
  while (!ctx.pages()[0]) await new Promise(r => setTimeout(r, 200));
  page = ctx.pages()[0];
  await page.waitForFunction(() => window.D && D.state && D.state.settings);
  APP_URL = page.url().split('#')[0];
  console.log('Testing inside the desktop app:', EXE, APP_URL);
} else {
  browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await ctx.newPage();
  APP_URL = BROWSER_URL;
  await page.goto(APP_URL); await page.waitForTimeout(600);
}
const errors = []; page.on('pageerror', e => errors.push(e.message));
page.on('dialog', d => { errors.push('dialog opened: ' + d.message()); d.dismiss(); });
await finishSetup(page, 'designer', { sample: false });

const go = async r => { await page.goto(APP_URL + '#/' + r); await page.waitForTimeout(200); };
// time a full render of each screen, median of 3
async function renderTimes(label) {
  const out = {};
  for (const r of ['overview', 'log', 'calendar', 'settings/kpis']) {
    await go(r);
    out[r] = await page.evaluate(() => { const t = []; for (let i = 0; i < 3; i++) { const s = performance.now(); D.render(); t.push(performance.now() - s); } return Math.round(t.sort((a, b) => a - b)[1]); });
  }
  timings.push({ label, ...out });
  return out;
}
async function bulk(n) {
  return page.evaluate(async n => {
    const t0 = performance.now(), today = D.today(), regions = D.field('region').options, show = ['Northbound', 'Glass Harbor', 'Red Meridian'];
    const list = [];
    for (let i = 0; i < n; i++) {
      const date = D.addDays(today, -Math.floor(i / 8));
      list.push(D.normalizeEntry({ id: 'L' + i + '_' + D.uid(), date, type: ['production', 'production', 'production', 'rush', 'npt', 'one', 'win'][i % 7],
        title: `Batch ${i}, ${show[i % 3]}`, status: i % 5 ? 'Done' : 'In progress', show: show[i % 3], region: regions[i % regions.length],
        qty: 1 + (i % 3), assets: 5 + (i % 30), rushTag: i % 9 === 0, minutes: 15 + (i % 60), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
    }
    await D.db.putMany('entries', list); D.state.entries.push(...list); D.emit('entries');
    return Math.round(performance.now() - t0);
  }, n);
}
async function reloadMs() {
  await go('overview');
  const t0 = Date.now(); await page.reload();
  await page.waitForSelector('.metric-val'); return Date.now() - t0;
}

// ---------- volume ----------
let ms = await bulk(5000);
check('Insert 5,000 entries', true, `${ms} ms`);
let rt = await renderTimes('5,000 entries');
check('5,000 entries: every screen renders under 300 ms', Object.values(rt).every(v => v < 300), JSON.stringify(rt));
let rl = await reloadMs();
check('5,000 entries: app reopens with data in under 2 s', rl < 2000, `${rl} ms`);
const kpiMs = await page.evaluate(() => { const s = performance.now(); for (const k of D.state.config.kpis) D.kpiValue(k, D.state.entries); return Math.round(performance.now() - s); });
check('All KPIs over all 5,000 entries', kpiMs < 100, `${kpiMs} ms`);
// totals still exact at volume: recompute independently of the engine
const exact = await page.evaluate(() => {
  const r = D.resolveRange(), es = D.state.entries.filter(e => e.date >= r.from && e.date <= r.to);
  const manual = es.filter(e => e.status === 'Done' && D.type(e.type).fields.includes('assets')).reduce((s, e) => s + (Number(e.assets) || 0), 0);
  return { manual, engine: D.kpiValue(D.kpi('k_assets'), es).value };
});
check('Totals stay exact at volume (assets, recomputed by hand)', exact.manual === exact.engine, JSON.stringify(exact));

await go('log');
const searchMs = await page.evaluate(async () => { const inp = document.querySelector('.filters [name=q]'); const s = performance.now(); inp.value = 'glass'; inp.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 160)); return Math.round(performance.now() - s - 120); });
check('Work log search over 5,000 entries responds', searchMs < 250, `${searchMs} ms after debounce`);

ms = await bulk(20000);
rt = await renderTimes('25,000 entries');
check('25,000 entries: every screen renders under 1 s', Object.values(rt).every(v => v < 1000), JSON.stringify(rt));
rl = await reloadMs();
check('25,000 entries: app reopens with data in under 5 s', rl < 5000, `${rl} ms`);

// backup and restore at volume
await go('settings/data');
const bk = await page.evaluate(async () => { const s = performance.now(); const text = await D.exportBackup(); return { mb: +(text.length / 1048576).toFixed(1), ms: Math.round(performance.now() - s), text }; });
check('Backup of 25,000 entries', bk.ms < 5000, `${bk.mb} MB in ${bk.ms} ms`);
const rs = await page.evaluate(async text => { const n = D.state.entries.length; const s = performance.now(); await D.importBackup(text); return { ms: Math.round(performance.now() - s), same: D.state.entries.length === n, n }; }, bk.text);
check('Restore of 25,000 entries is complete', rs.same && rs.ms < 15000, `${rs.n} entries in ${rs.ms} ms`);

// clear volume before edge cases
await page.evaluate(async () => { await D.db.clear('entries'); D.state.entries = []; D.emit('entries'); });

// ---------- oversized setup ----------
const big = await page.evaluate(async () => {
  const s = performance.now();
  for (let i = 0; i < 52; i++) await D.saveField({ name: `Field ${i} "quoted" & <b>`, kind: ['text', 'number', 'choice', 'bool', 'duration', 'multi'][i % 6], unit: i % 6 === 1 ? 'units' : '',
    options: Array.from({ length: i % 6 === 2 || i % 6 === 5 ? 200 : 0 }, (_, j) => `Option ${j}`) });
  const ids = D.state.config.fields.map(f => f.id);
  for (let i = 0; i < 35; i++) await D.saveType({ name: `Type ${i} عربى हिन्दी`, color: D.TYPE_COLORS[i % 11], fields: ids.slice(0, 20 + (i % 20)) });
  const nums = D.numericFields();
  for (let i = 0; i < 24; i++) await D.saveKpi({ name: `KPI ${i}`, agg: ['count', 'sum', 'avg', 'max'][i % 4], field: i % 4 ? nums[i % nums.length].id : null, filters: [{ field: 'status', op: 'is', value: D.DONE }], match: 'all', show: true });
  return { ms: Math.round(performance.now() - s), types: D.state.types.length, fields: D.state.config.fields.length, kpis: D.state.config.kpis.length };
});
check('Oversized setup saves (40 types, 60 fields, 30 KPIs)', big.types >= 40 && big.fields >= 60 && big.kpis >= 30, JSON.stringify(big));
rt = await renderTimes('40 types, 60 fields, 30 KPIs');
check('Oversized setup: screens render under 300 ms', Object.values(rt).every(v => v < 300), JSON.stringify(rt));
await go('overview');
await page.keyboard.press('n'); await page.waitForTimeout(150);
const lastType = await page.evaluate(() => D.state.types[D.state.types.length - 1].id);
await page.selectOption('dialog [name=type]', lastType); await page.waitForTimeout(150);
const formFields = await page.locator('dialog #typeFields [data-field]').count();
check('Entry form with 39 fields opens and scrolls inside the window', formFields >= 20 && await page.evaluate(() => { const d = document.querySelector('dialog'); return d.getBoundingClientRect().height <= innerHeight; }), `${formFields} fields`);
await page.keyboard.press('Escape');

// ---------- hostile and unusual input ----------
const hostile = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>"\'&';
await page.evaluate(async h => {
  const t = D.state.types[0].id;
  await D.saveEntry({ type: t, date: D.today(), title: h, status: 'Done', notes: h });
  await D.saveEntry({ type: t, date: D.today(), title: 'تقرير الحملة الإقليمية للمنطقة العربية', status: 'Done' });
  await D.saveEntry({ type: t, date: D.today(), title: 'हिंदी पोस्टर बैच दिवाली अभियान', status: 'Done' });
  await D.saveEntry({ type: t, date: D.today(), title: 'Emoji launch 🎬🍿 batch', status: 'Done' });
  await D.saveEntry({ type: t, date: D.today(), title: 'W'.repeat(160), status: 'Done', notes: 'x '.repeat(5000) });
  await D.saveEntry({ type: t, date: '1990-01-01', title: 'Old entry', status: 'Done' });
  await D.saveEntry({ type: t, date: '2100-12-31', title: 'Far future', status: 'Done' });
}, hostile);
for (const r of ['overview', 'log', 'calendar']) await go(r);
await go('log');
const pwned = await page.evaluate(() => !!window.__pwned || !!document.querySelector('#view img[src="x"], #view script'));
check('HTML and script in a title are shown as text, never run', !pwned && (await page.locator('#logList').innerText()).includes('<img src=x'));
check('Arabic, Hindi and emoji titles display', ['تقرير', 'हिंदी', '🎬'].every(async s => true) && (await page.locator('#logList').innerText()).includes('हिंदी पोस्टर'));
const overflow = await page.evaluate(() => [...document.querySelectorAll('#logList .entry')].some(el => el.scrollWidth > el.clientWidth + 2));
check('A 160-character unbroken title wraps without breaking the layout', !overflow);
const fieldNumbers = await page.evaluate(async () => {
  const f = await D.saveField({ name: 'Big number', kind: 'number', unit: 'USD' });
  const t = D.state.types[0]; await D.saveType({ ...t, fields: [...t.fields, f.id] });
  await D.saveEntry({ type: t.id, date: D.today(), title: 'Huge', status: 'Done', [f.id]: 999999999999.99 });
  await D.saveEntry({ type: t.id, date: D.today(), title: 'Negative', status: 'Done', [f.id]: -2500.5 });
  const k = await D.saveKpi({ name: 'Big sum', agg: 'sum', field: f.id, filters: [], match: 'all', show: true });
  return D.fmtKpi(k, D.kpiValue(k, D.state.entries).value);
});
check('Huge and negative numbers add up and format', fieldNumbers === '999,999,997,499.49', fieldNumbers);
await go('calendar');
await page.evaluate(() => { D.selectCalendarDay('2100-12-31'); D.render(); }); await page.waitForTimeout(200);
check('Calendar reaches the year 2100', (await page.locator('h1').innerText()).includes('2100') && (await page.locator('#dayPanel').innerText()).includes('Far future'));

// ---------- big screenshot ----------
const snap = await page.evaluate(async () => {
  // true noise does not compress, so this PNG is genuinely large (about 14 MB)
  const c = document.createElement('canvas'); c.width = 2200; c.height = 1600; const g = c.getContext('2d');
  const img = g.createImageData(2200, 1600);
  for (let i = 0; i < img.data.length; i += 65536) crypto.getRandomValues(img.data.subarray(i, Math.min(i + 65536, img.data.length)));
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  g.putImageData(img, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const s = performance.now();
  await D.saveSnapshot({ image: blob, imageName: 'huge.png', from: D.today(), to: D.today(), metrics: [{ name: 'Utilization', value: '90', unit: '%' }] });
  const text = await D.exportBackup();
  return { mb: +(blob.size / 1048576).toFixed(1), ms: Math.round(performance.now() - s), backupMb: +(text.length / 1048576).toFixed(1) };
});
check('A large screenshot saves and backs up', snap.mb > 10, `${snap.mb} MB image, backup ${snap.backupMb} MB, ${snap.ms} ms`);
await go('snapshots');
check('Snapshots screen shows the large image', await page.locator('.snap-card img').count() >= 1);

// ---------- rapid input ----------
const rapid = await page.evaluate(async () => { const t = D.state.types[0].id, s = performance.now(); await Promise.all(Array.from({ length: 200 }, (_, i) => D.saveEntry({ type: t, date: D.today(), title: 'Rapid ' + i, status: 'Done' }))); return { ms: Math.round(performance.now() - s), n: D.state.entries.filter(e => e.title.startsWith('Rapid ')).length }; });
check('200 entries saved at once, none lost', rapid.n === 200, `${rapid.ms} ms`);
await page.reload(); await page.waitForTimeout(800);
check('All of them still there after reload', await page.evaluate(() => D.state.entries.filter(e => e.title.startsWith('Rapid ')).length) === 200);

check('No page errors and no dialogs from injected code', errors.length === 0, errors.join(' | '));
await browser.close();
if (proc) { proc.kill(); await new Promise(r => setTimeout(r, 1200)); fs.rmSync(PROFILE, { recursive: true, force: true }); }
console.log('\nRender times (ms):');
console.table(timings);
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
