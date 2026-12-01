// End-to-end checks over file:// in real Chrome. Run: node tests/e2e.mjs
import fs from 'fs';
import path from 'node:path';
import { APP_URL as URL, ROOT, launch } from './_env.mjs';
const TMP = process.env.E2E_TMP || path.join(ROOT, 'tests', 'tmp');
fs.mkdirSync(TMP, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'America/Los_Angeles', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

const go = async r => { await page.goto(URL + '#/' + r); await page.waitForTimeout(300); };
const metric = async label => (await page.locator('.metric', { hasText: label }).first().locator('.metric-val').innerText()).replace(/,/g, '');
const state = () => page.evaluate(() => ({ entries: D.state.entries.length, snaps: D.state.snapshots.length, notes: D.state.notes.length }));
const today = async () => page.evaluate(() => D.today());
const idbCount = store => page.evaluate(s => new Promise(r => { const q = indexedDB.open('daybook'); q.onsuccess = () => { const t = q.result.transaction(s).objectStore(s).count(); t.onsuccess = () => r(t.result); }; }), store);

await go('overview'); await page.waitForTimeout(1000);
const T = await today();
// ---- first-run wizard (Designer template, with sample data) ----
check('First run opens the setup wizard', await page.locator('#wizard .wz-h').isVisible() && await page.locator('.shell').isHidden());
await page.locator('input[name=tpl][value=designer]').check({ force: true });
for (let i = 0; i < 4; i++) { await page.click('#wizard [data-next]'); await page.waitForTimeout(350); }
check('Review step lists the template setup', (await page.locator('.wz-review').innerText()).includes('Rush requests'));
await page.click('#wizard [data-next]'); await page.waitForTimeout(1500);
check('Finishing setup opens the dashboard', await page.locator('.shell').isVisible() && await page.locator('#wizard').isHidden());
check('Sample data seeded when chosen in setup', (await state()).entries > 50);

// ---- add entry: production, Done, rush-tagged ----
const before = { p: +await metric('Production'), a: +await metric('Assets'), r: +await metric('Rush') };
await page.keyboard.press('n');
check('N shortcut opens Add entry', await page.locator('dialog[open] h2', { hasText: 'Add entry' }).isVisible());
await page.locator('dialog [name=title]').fill('');
await page.locator('dialog button[type=submit]').click();
check('Validation: empty title is blocked', (await page.locator('#c_title_err').innerText()).length > 0);
await page.locator('dialog [name=title]').fill('E2E key art batch');
await page.selectOption('dialog [name=type]', 'production');
check('Production shows qty/assets/rush fields, hides NPT minutes',
  await page.locator('dialog [data-field=qty]').isVisible() && await page.locator('dialog [data-field=assets]').isVisible() && !(await page.locator('dialog [data-field=minutes]').isVisible()));
await page.selectOption('dialog [name=type]', 'npt');
check('NPT shows minutes, hides qty', await page.locator('dialog [data-field=minutes]').isVisible() && !(await page.locator('dialog [data-field=qty]').isVisible()));
await page.selectOption('dialog [name=type]', 'production');
await page.locator('dialog [name=qty]').fill('3');
await page.locator('dialog [name=assets]').fill('20');
await page.locator('dialog [name=rushTag]').check();
check('Rush deadline appears when rush tagged', await page.locator('dialog [data-field=deadline]').isVisible());
await page.locator('dialog [name=region]').selectOption('JP');
await page.locator('dialog button[type=submit]').click();
await page.waitForTimeout(300);
const after = { p: +await metric('Production'), a: +await metric('Assets'), r: +await metric('Rush') };
check('Overview production +3 immediately', after.p - before.p === 3, `${before.p} -> ${after.p}`);
check('Overview assets +20 immediately', after.a - before.a === 20, `${before.a} -> ${after.a}`);
check('Rush-tagged production counts once in rush', after.r - before.r === 1, `${before.r} -> ${after.r}`);

const added = await page.evaluate(() => D.state.entries.find(e => e.title === 'E2E key art batch'));
check('Date stored as local calendar day (LA time zone)', added.date === T, `${added.date} vs ${T}`);

// ---- not-done production is not counted; standalone rush counted once ----
await page.evaluate(async t => {
  await D.saveEntry({ type: 'production', date: t, title: 'E2E planned', status: 'In progress', qty: 5, assets: 50 });
  await D.saveEntry({ type: 'rush', date: t, title: 'E2E rush request', status: 'Done', qty: 1, assets: 4 });
}, T);
await page.waitForTimeout(200);
const after2 = { p: +await metric('Production'), a: +await metric('Assets'), r: +await metric('Rush') };
check('In-progress production not counted; done rush request adds its qty once', after2.p - after.p === 1 && after2.a - after.a === 4, `p ${after.p}->${after2.p}, a ${after.a}->${after2.a}`);
check('Standalone rush request counts once', after2.r - after.r === 1);

// ---- calendar day panel reflects add/edit/delete ----
await go('calendar');
await page.locator(`.cal-day[data-day="${T}"]`).click();
const panelHas = async t => (await page.locator('#dayPanel').innerText()).includes(t);
check('Calendar day panel lists new entry', await panelHas('E2E key art batch'));
const assetsStat = async () => +(await page.locator('#dayPanel .stats div', { hasText: 'assets' }).locator('dd').innerText()).replace(/,/g, '');
const a0 = await assetsStat();
await page.locator('#dayPanel [data-edit]').filter({ has: page.locator('xpath=.') }).first();
await page.locator(`#dayPanel [aria-label="Edit E2E key art batch"]`).click();
await page.locator('dialog [name=assets]').fill('25');
await page.locator('dialog button[type=submit]').click();
await page.waitForTimeout(250);
check('Edit updates selected calendar day immediately', (await assetsStat()) - a0 === 5, `${a0} -> ${await assetsStat()}`);
await go('overview');
check('Edit updates overview assets', +await metric('Assets') - after2.a === 5);

// keyboard navigation in calendar
await go('calendar');
await page.locator(`.cal-day[data-day="${T}"]`).focus();
await page.keyboard.press('ArrowLeft');
const prevDay = await page.evaluate(() => document.activeElement.dataset.day);
check('Arrow keys move calendar selection', prevDay && prevDay < T && (await page.locator('#dayTitle').innerText()).length > 0, prevDay);
await page.keyboard.press('ArrowRight');
// add from day panel pre-fills date
await page.locator('#dayAdd').click();
check('Day panel Add entry pre-fills date', (await page.locator('dialog [name=date]').inputValue()) === T);
await page.keyboard.press('Escape');

// delete
await page.locator(`#dayPanel [aria-label="Delete E2E key art batch"]`).click();
await page.locator('dialog [data-a=yes]').click();
await page.waitForTimeout(250);
check('Delete removes it from the day panel', !(await panelHas('E2E key art batch')));
await go('overview');
check('Delete reverts overview production', +await metric('Production') === after2.p - 3, `${await metric('Production')}`);

// ---- persistence ----
const n1 = (await state()).entries;
await page.reload(); await page.waitForTimeout(800);
check('Entries persist after reload', (await state()).entries === n1 && await page.evaluate(() => D.state.entries.some(e => e.title === 'E2E rush request')));

// ---- work log search / filter ----
await go('log');
await page.locator('.filters [name=q]').fill('E2E');
await page.waitForTimeout(300);
check('Work log search filters', (await page.locator('#logList .entry').count()) === 2);
await page.selectOption('.filters [name=type]', 'rush');
await page.waitForTimeout(200);
check('Work log type filter', (await page.locator('#logList .entry').count()) === 1);
const [csvDl] = await Promise.all([page.waitForEvent('download'), page.locator('#csvBtn').click()]);
const csvPath = TMP + '/log.csv'; await csvDl.saveAs(csvPath);
const csv = fs.readFileSync(csvPath, 'utf8');
check('CSV export has a column per field and all rows', csv.includes('Date,Work type,Title,Status') && csv.includes(',Assets,') && !csv.includes('(assets)') && csv.split('\n').length > 50);

// ---- snapshot: OCR suggestions, editable, saved only on confirm ----
const shotPage = await ctx.newPage();
await shotPage.setViewportSize({ width: 900, height: 420 });
await shotPage.setContent(`<body style="margin:0;background:#fff;font:22px Segoe UI"><div style="padding:30px;line-height:64px">Productive Time 7.25 hrs<br>Idle Time 38 min<br>Utilization 91 %</div></body>`);
await shotPage.screenshot({ path: TMP + '/ws.png' }); await shotPage.close();
await go('snapshots');
const snapsBefore = await idbCount('snapshots');
await page.locator('#snNew').click();
await page.locator('#snFile').setInputFiles(TMP + '/ws.png');
await page.waitForTimeout(300);
check('Uploaded image previews', await page.locator('.snap-image img').isVisible());
await page.locator('#snOcr').click();
await page.waitForSelector('.sug li', { timeout: 30000 });
const sug = await page.locator('.sug li').allInnerTexts();
check('OCR suggests metrics', sug.some(s => /7\.25/.test(s)) && sug.some(s => /91/.test(s)), sug.join(' | '));
await page.locator('#sugAll').click();
const vals = await page.locator('[data-k=value]').evaluateAll(x => x.map(i => i.value));
check('Suggestions fill the editable value fields', vals.includes('7.25') && vals.includes('91'), vals.join(','));
await page.locator('[data-k=value]').first().fill('7.5');
check('Values stay editable before confirmation; nothing saved yet', (await page.locator('[data-k=value]').first().inputValue()) === '7.5' && (await idbCount('snapshots')) === snapsBefore);
// remove empty rows the template left
while (await page.evaluate(() => [...document.querySelectorAll('.metric-table tbody tr')].some(r => !r.querySelector('[data-k=value]').value))) {
  await page.evaluate(() => { const r = [...document.querySelectorAll('.metric-table tbody tr')].find(r => !r.querySelector('[data-k=value]').value); r.querySelector('[data-rm]').click(); });
}
const day = await page.evaluate(() => D.addDays(D.today(), -3));
await page.locator('#snFrom').fill(day); await page.locator('#snFrom').dispatchEvent('change');
await page.locator('#snTo').fill(day); await page.locator('#snTo').dispatchEvent('change');
await page.locator('#snConfirm').click();
await page.waitForTimeout(300);
check('Confirm saves the snapshot', (await idbCount('snapshots')) === snapsBefore + 1);
await page.evaluate(d => D.selectCalendarDay(d), day);
await go('calendar');
check('Single-day snapshot marks the calendar day', await page.locator(`.cal-day.snap[data-day="${day}"]`).count() === 1);
await page.locator(`.cal-day[data-day="${day}"]`).click();
check('Day panel shows confirmed snapshot figures', (await page.locator('#dayPanel').innerText()).includes('7.5'));
const periodSnap = await page.evaluate(() => D.state.snapshots.find(s => s.from !== s.to));
check('Period snapshot does not mark any calendar day', await page.evaluate(s => D.daySnapshots(s.from).every(x => x.id !== s.id), periodSnap));
await go('overview');
const p0 = await metric('Production');
check('Snapshot figures shown separately and not added to totals', (await page.locator('.reported').innerText()).includes('Never added') && p0 === await metric('Production'));

// ---- meeting notes ----
await go('notes');
await page.locator('#nNew').click();
const raw = 'Q4 launch - glass harbor dates??\nagreed: use new template for JP\n@Priya to send font list by Fri\nneed more farm time\nfollow up on promo calendar next 1:1';
await page.locator('#nTitle').fill('E2E 1:1');
await page.locator('#nSrc').fill(raw);
await page.locator('#nSave').click();
await page.waitForTimeout(300);
await page.locator('#nSrc').fill(raw + '\nextra line added by me');
await page.waitForTimeout(600);
await page.locator('#nFormat').click();
await page.waitForTimeout(300);
const draft = await page.locator('#nDraft').inputValue();
check('Offline mode labelled as formatting', (await page.locator('.tag', { hasText: 'Formatting only' }).count()) === 1 && draft.includes('Formatting only'));
check('Draft has Decisions / Action Items / Open Questions / Follow-ups',
  ['## Decisions', '## Action Items', '## Open Questions', '## Follow-ups'].every(h => draft.includes(h)));
check('Owner and due date kept from source', /Owner: Priya, Due: Fri/.test(draft), draft.match(/.*Priya.*/)?.[0]);
check('Incomplete action flagged for review, no invented owner', /need more farm time.*\[Review: no owner, no due date/i.test(draft));
await page.locator('#nOrig').click();
check('Original preserved alongside edited source', (await page.locator('.original pre').innerText()).trim() === raw && (await page.locator('#nSrc').inputValue()).includes('extra line'));
await page.locator('#nDraft').fill(draft + '- Edited by hand\n');
await page.waitForTimeout(600);
const [mdDl] = await Promise.all([page.waitForEvent('download'), page.locator('#nDl').click()]);
const mdPath = TMP + '/note.md'; await mdDl.saveAs(mdPath);
check('Download .md contains the edited draft', fs.readFileSync(mdPath, 'utf8').includes('Edited by hand'));
const oneId = await page.evaluate(() => D.state.entries.find(e => e.type === 'one').id);
await page.selectOption('#nLink', oneId);
await page.waitForTimeout(250);
await page.locator('#nApprove').click();
await page.waitForTimeout(250);
await page.reload(); await page.waitForTimeout(800);
const note = await page.evaluate(() => D.state.notes.find(n => n.title === 'E2E 1:1'));
check('Note persists: approved, linked, edits kept, original intact',
  note.status === 'approved' && note.linkedEntryId === oneId && note.draft.includes('Edited by hand') && note.original === raw, `${note.status}, linked=${!!note.linkedEntryId}`);

// ---- backup / restore round trip (restore from the setup wizard, as on a new computer) ----
await go('settings/data');
const counts = await state();
const cfgBefore = await page.evaluate(() => JSON.stringify(D.state.config));
const [bk] = await Promise.all([page.waitForEvent('download'), page.locator('#bk').click()]);
const bkPath = TMP + '/backup.json'; await bk.saveAs(bkPath);
await page.locator('#reset').click(); await page.locator('dialog [data-a=yes]').click(); await page.waitForTimeout(500);
check('Reset clears data and returns to setup', (await state()).entries === 0 && await page.locator('#wizard .wz-h').isVisible());
await page.locator('#wzRestore').setInputFiles(bkPath);
await page.locator('dialog [data-a=yes]').click();
await page.waitForTimeout(1500);
const rc = await state();
check('Restore brings back entries, notes, snapshots (with images)', rc.entries === counts.entries && rc.notes === counts.notes && rc.snaps === counts.snaps
  && await page.evaluate(() => D.state.snapshots.every(s => s.image instanceof Blob && s.image.size > 0)), JSON.stringify(rc));
check('Restore brings back the custom setup and skips the wizard', (await page.evaluate(() => JSON.stringify(D.state.config))) === cfgBefore && await page.locator('.shell').isVisible());

// ---- remove sample data ----
await page.evaluate(() => D.removeSample()); await page.waitForTimeout(200);
const left = await page.evaluate(() => D.state.entries.map(e => e.title));
check('Remove sample keeps only my entries', left.length === 2 && left.every(t => t.startsWith('E2E')), left.join(', '));
await go('overview');
check('Banner hidden once sample removed', await page.locator('#sampleBanner').isHidden());

check('No page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
