// Customisation checks: own fields, own KPIs, targets, breakdowns, statuses,
// templates, setup sharing, and upgrading version-1 data. Run: node tests/custom.mjs
import fs from 'node:fs';
import path from 'node:path';
import { APP_URL as URL, ROOT, launch, finishSetup } from './_env.mjs';
const TMP = path.join(ROOT, 'tests', 'tmp-custom'); fs.mkdirSync(TMP, { recursive: true });

const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
const browser = await launch();
const errors = [];
async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL); await page.waitForTimeout(700);
  return { ctx, page };
}
const go = async (page, r) => { await page.goto(URL + '#/' + r); await page.waitForTimeout(350); };
const card = (page, name) => page.locator('.metric', { has: page.locator('.metric-label', { hasText: name }) });

// ================= own fields, KPIs, targets =================
let { ctx, page } = await fresh();
await finishSetup(page, 'general');
const T = await page.evaluate(() => D.today());

await go(page, 'settings/fields');
await page.click('[data-new]');
await page.fill('.ed-form [name=name]', 'Client');
await page.selectOption('.ed-form [name=kind]', 'choice');
await page.fill('.ed-form [name=options]', 'Acme\nGlobex');
await page.check('.ed-form input[name=t][value=task]');
await page.click('.ed-form button[type=submit]'); await page.waitForTimeout(300);
const client = await page.evaluate(() => D.state.config.fields.find(f => f.name === 'Client'));
check('New choice field saved with its options', client && client.kind === 'choice' && client.options.join() === 'Acme,Globex');
check('New field added to the chosen type', await page.evaluate(id => D.type('task').fields.includes(id), client.id));

await go(page, 'settings/types');
await page.locator('.ed-row', { hasText: 'Task' }).click(); await page.waitForTimeout(150);
await page.fill('.ed-form [name=newField]', 'Pages');
await page.selectOption('.ed-form [name=newKind]', 'number');
await page.click('[data-addfield]'); await page.waitForTimeout(300);
const pages = await page.evaluate(() => D.state.config.fields.find(f => f.name === 'Pages'));
check('Field created from the type editor is added to that type', pages && await page.evaluate(id => D.type('task').fields.includes(id), pages.id));

await go(page, 'overview');
await page.keyboard.press('n'); await page.waitForTimeout(150);
await page.selectOption('dialog [name=type]', 'task');
check('Entry form shows the new fields', await page.locator(`dialog [data-field="${client.id}"]`).isVisible() && await page.locator(`dialog [data-field="${pages.id}"]`).isVisible());
await page.fill('dialog [name=title]', 'Write the Globex brief');
await page.selectOption(`dialog select[name="${client.id}"]`, 'Globex');
await page.fill(`dialog input[name="${pages.id}"]`, 'twelve');
await page.selectOption('dialog [name=status]', 'Done');
await page.click('dialog button[type=submit]'); await page.waitForTimeout(150);
check('Number field rejects text', (await page.locator(`#f_${pages.id}_err`).innerText()).length > 0);
await page.fill(`dialog input[name="${pages.id}"]`, '12');
await page.fill('dialog [name=spent]', '1h 30m');
await page.click('dialog button[type=submit]'); await page.waitForTimeout(300);
const brief = await page.evaluate(() => D.state.entries.find(e => e.title === 'Write the Globex brief'));
check('Custom values stored on the entry; duration "1h 30m" saved as 90 minutes', brief && brief[client.id] === 'Globex' && brief[pages.id] === 12 && brief.spent === 90, JSON.stringify({ c: brief && brief[client.id], p: brief && brief[pages.id], s: brief && brief.spent }));
check('Entry row shows custom values', (await page.locator('#ovRecent .entry', { hasText: 'Globex brief' }).innerText()).includes('Globex') );

await go(page, 'settings/kpis');
await page.click('[data-new]');
await page.fill('.ed-form [name=name]', 'Globex pages');
await page.selectOption('.ed-form [name=agg]', 'sum');
await page.selectOption('.ed-form [name=field]', pages.id);
await page.click('[data-addc]');
await page.selectOption('[data-cf="0"]', client.id);
await page.selectOption('[data-ci="0"]', 'Globex');
await page.fill('.ed-form [name=tval]', '10');
await page.waitForTimeout(150);
check('KPI editor previews the live value', (await page.locator('[data-prev]').innerText()).startsWith('12'), await page.locator('[data-prev]').innerText());
await page.click('.ed-form button[type=submit]'); await page.waitForTimeout(300);
await go(page, 'overview');
check('New KPI card shows on the dashboard with the right value', (await card(page, 'Globex pages').locator('.metric-val').innerText()) === '12');
check('Target progress shows on the card', await card(page, 'Globex pages').locator('.target').count() === 1);

await page.evaluate(async () => { const t = D.state.entries.find(e => e.title === 'Write the Globex brief');
  await D.saveEntry({ ...t, id: undefined, createdAt: undefined, title: 'Acme deck' }); });
await page.evaluate(async id => { const e = D.state.entries.find(x => x.title === 'Acme deck'); e[id] = 'Acme'; await D.saveEntry(e); }, client.id);
await page.waitForTimeout(200);
check('KPI condition excludes other clients', (await card(page, 'Globex pages').locator('.metric-val').innerText()) === '12');

const gid = await page.evaluate(() => D.state.config.kpis.find(k => k.name === 'Globex pages').id);
await go(page, 'settings/kpis');
check('A new KPI is added at the end of the list', (await page.locator('.kpi-table tbody tr').last().innerText()).includes('Globex pages'));
await page.locator(`[data-show="${gid}"]`).uncheck(); await page.waitForTimeout(250);
await go(page, 'overview');
check('Hiding a KPI removes its card', await card(page, 'Globex pages').count() === 0);
await go(page, 'settings/kpis');
await page.locator(`[data-show="${gid}"]`).check(); await page.waitForTimeout(250);
await page.locator(`[data-open="${gid}"]`).click(); await page.fill('.ed-form [name=name]', 'Globex pages written');
await page.click('.ed-form button[type=submit]'); await page.waitForTimeout(250);
await go(page, 'overview');
check('Renaming a KPI updates the dashboard', await card(page, 'Globex pages written').count() === 1);

// breakdown by the custom choice field
await go(page, 'settings/dashboard');
await page.click('form [data-add]');
const kid = await page.evaluate(() => D.state.config.kpis.find(k => k.name === 'Globex pages written').id);
await page.locator('[data-bk]').last().selectOption(kid);
await page.locator('[data-bf]').last().selectOption(client.id);
await page.click('form button[type=submit]'); await page.waitForTimeout(250);
await go(page, 'overview');
check('Breakdown by a custom field appears', (await page.locator('.ov-main').innerText()).toLowerCase().includes('globex pages written by client'));

// chart picker
await page.selectOption('#chartPick', kid); await page.waitForTimeout(300);
check('Daily chart can plot any KPI', await page.evaluate(k => D.state.config.dashboard.chart === k, kid) && (await page.locator('#dailyChart svg').getAttribute('aria-label')).length > 0);

// statuses: rename carries entries; "done" still counts
await go(page, 'settings/types');
const statusInputs = page.locator('.status-rows [name=sn]');
const n = await statusInputs.count();
for (let i = 0; i < n; i++) if ((await statusInputs.nth(i).inputValue()) === 'Done') await statusInputs.nth(i).fill('Finished');
await page.click('.status-rows ~ .actions button[type=submit]').catch(async () => page.locator('form', { has: page.locator('.status-rows') }).locator('button[type=submit]').click());
await page.waitForTimeout(400);
const st = await page.evaluate(() => ({ s: D.statusNames(), brief: D.state.entries.find(e => e.title === 'Write the Globex brief').status }));
check('Renaming a status updates existing entries', st.s.includes('Finished') && !st.s.includes('Done') && st.brief === 'Finished', JSON.stringify(st));
await go(page, 'overview');
check('KPIs counting finished work still count after the rename', (await card(page, 'Globex pages written').locator('.metric-val').innerText()) === '12');

// required field
await page.evaluate(async id => { const f = D.field(id); await D.saveField({ ...f, required: true }); }, client.id);
await page.keyboard.press('n'); await page.selectOption('dialog [name=type]', 'task');
await page.fill('dialog [name=title]', 'Missing client'); await page.click('dialog button[type=submit]'); await page.waitForTimeout(150);
check('Required custom field is enforced', (await page.locator(`#f_${client.id}_err`).innerText()).includes('required'));
await page.keyboard.press('Escape');

// CSV
await go(page, 'settings/data');
const [csvDl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]);
const csv = fs.readFileSync(await csvDl.path(), 'utf8');
check('CSV has columns for custom fields', csv.includes('Client') && csv.includes('Pages') && csv.includes('Globex'));

// export setup for the sharing test
await go(page, 'settings/templates');
const [setupDl] = await Promise.all([page.waitForEvent('download'), page.click('#expSetup')]);
const setupPath = path.join(TMP, 'setup.json'); await setupDl.saveAs(setupPath);
const setup = JSON.parse(fs.readFileSync(setupPath, 'utf8'));
check('Exported setup has no entries', !('entries' in setup) && setup.kpis.some(k => k.name === 'Globex pages written'));

// switch template: entries kept, used types kept
const before = await page.evaluate(() => D.state.entries.length);
await page.click('[data-apply=developer]'); await page.click('dialog [data-a=yes]'); await page.waitForTimeout(500);
const after = await page.evaluate(() => ({ n: D.state.entries.length, types: D.state.types.map(t => t.id), kpis: D.state.config.kpis.map(k => k.name) }));
check('Switching template keeps every entry', after.n === before, `${before} -> ${after.n}`);
check('Switching template keeps types that have entries and adds the new ones', after.types.includes('task') && after.types.includes('feature'), after.types.join(','));
check('Switching template loads its KPIs', after.kpis.includes('Points shipped'), after.kpis.join(', '));
await ctx.close();

// ================= import a shared setup on another "computer" =================
({ ctx, page } = await fresh());
await finishSetup(page, 'blank', { sample: false });
await go(page, 'settings/templates');
await page.locator('#impSetup').setInputFiles(setupPath); await page.click('dialog [data-a=yes]'); await page.waitForTimeout(500);
const imported = await page.evaluate(() => ({ kpis: D.state.config.kpis.map(k => k.name), fields: D.state.config.fields.map(f => f.name), entries: D.state.entries.length }));
check('Imported setup brings the custom fields and KPIs, no entries', imported.kpis.includes('Globex pages written') && imported.fields.includes('Client') && imported.entries === 0, JSON.stringify(imported.kpis));
await ctx.close();

// ================= upgrade from version 1 (the friend's existing data) =================
({ ctx, page } = await fresh());
await page.evaluate(async () => {
  for (const s of ['entries', 'notes', 'snapshots', 'types', 'kv']) await D.db.clear(s);
  const t = D.today();
  await D.db.putMany('types', [
    { id: 'production', name: 'Production', color: '#2338d9', builtin: true, order: 0, fields: ['show', 'region', 'deliverable', 'qty', 'assets', 'rushTag', 'deadline'] },
    { id: 'rush', name: 'Rush Request', color: '#c0361f', builtin: true, order: 1, fields: ['show', 'region', 'deliverable', 'deadline', 'qty', 'assets'] },
    { id: 'npt', name: 'NPT', color: '#6b665e', builtin: true, order: 2, fields: ['minutes'] },
    { id: 'one', name: 'Manager 1:1', color: '#0b7468', builtin: true, order: 3, fields: ['followups'] },
    { id: 'win', name: 'Accomplishment', color: '#8a5800', builtin: true, order: 4, fields: ['impact', 'evidence'] },
    { id: 'c_qa', name: 'QA', color: '#5b3cc4', order: 10, fields: ['assets'] }]);
  await D.db.putMany('entries', [
    { id: 'v1a', date: t, type: 'production', title: 'Old batch', project: 'Adapts', status: 'Done', show: 'Northbound', region: 'North', qty: 3, assets: 20, rushTag: true, deadline: t + 'T17:00' },
    { id: 'v1b', date: t, type: 'production', title: 'Old planned', status: 'Planned', qty: 5, assets: 50, rushTag: false },
    { id: 'v1c', date: t, type: 'rush', title: 'Old rush', status: 'Done', qty: 1, assets: 4 },
    { id: 'v1d', date: t, type: 'npt', title: 'Old outage', status: 'Done', minutes: 45 },
    { id: 'v1e', date: t, type: 'c_qa', title: 'Old QA', status: 'Done', assets: 7 }]);
  await D.db.put('kv', { key: 'settings', value: { name: 'Friend', productionUnit: 'batches', assetUnit: 'files', regions: ['North', 'South'], deliverables: ['Poster'], seeded: true, range: { preset: 'month' } } });
});
await page.reload(); await page.waitForTimeout(900);
check('Version-1 data skips the wizard', await page.locator('.shell').isVisible() && await page.locator('#wizard').isHidden());
const mig = await page.evaluate(() => {
  const r = D.resolveRange(), es = D.inRange(D.state.entries, r.from, r.to), v = id => D.kpiValue(D.kpi(id), es).value;
  return { prod: v('k_prod'), assets: v('k_assets'), rush: v('k_rush'), npt: v('k_npt'), unit: D.field('assets').unit, regions: D.field('region').options,
    qa: D.type('c_qa').fields, project: D.state.entries.find(e => e.id === 'v1a').project, name: D.state.settings.name };
});
check('Upgrade keeps version-1 totals (production 4, assets 31, rush 2, NPT 45m)', mig.prod === 4 && mig.assets === 31 && mig.rush === 2 && mig.npt === 45, JSON.stringify(mig));
check('Upgrade carries custom units, regions, custom types and old project values', mig.unit === 'files' && mig.regions.join() === 'North,South' && mig.qa.includes('assets') && mig.project === 'Adapts' && mig.name === 'Friend');
await ctx.close();

// ================= every template sets up cleanly =================
const ids = await (async () => { const { ctx: c, page: p } = await fresh(); const v = await p.evaluate(() => D.TEMPLATE_ORDER); await c.close(); return v; })();
for (const id of ids) {
  ({ ctx, page } = await fresh());
  await finishSetup(page, id);
  await go(page, 'overview');
  const vals = await page.locator('.metric-val').allInnerTexts();
  const kpiCount = await page.evaluate(() => D.visibleKpis().length);
  const bad = vals.filter(v => /NaN|undefined|Infinity/.test(v));
  check(`Template "${id}": setup, sample data and ${kpiCount} KPI cards render`, vals.length === kpiCount && !bad.length && (await page.evaluate(() => D.state.entries.length)) > 5, vals.join(' | '));
  await ctx.close();
}

check('No page errors', errors.length === 0, errors.join(' | '));
await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
