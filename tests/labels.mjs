// Renaming the parts every entry has (Settings > Fields, the "On every entry" rows): the new names reach the entry form,
// the work log filters, KPI conditions and CSV, survive a reload and a setup export, and can be reset.
// Run: node tests/labels.mjs   (screenshots go to tests/shots/)
import fs from 'node:fs';
import path from 'node:path';
import { launch, APP_URL, ROOT, finishSetup } from './_env.mjs';

const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
const shots = path.join(ROOT, 'tests', 'shots'); fs.mkdirSync(shots, { recursive: true });
const b = await launch();
const p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(APP_URL);
await finishSetup(p, 'designer', { sample: true });

const formLabels = async () => { await p.evaluate(() => D.openEntryForm()); await p.waitForSelector('.entry-form');
  const r = await p.evaluate(() => ({ labels: [...document.querySelectorAll('.entry-form > .grid2 > label.fld > span')].map(s => s.firstChild.textContent.trim()),
    hint: document.querySelector('.entry-form [name=title]').placeholder, batches: [...document.querySelectorAll('#typeFields label span')].map(s => s.textContent).find(t => /^Batches/.test(t)) }));
  return r; };

let f = await formLabels();
check('Default names on the form', f.labels.join('|') === 'Date|Work type|Title|Status|Notes', f.labels.join(', '));
check('A unit that repeats the field name is not shown twice', f.batches && !/\(batches\)/i.test(f.batches), f.batches);
await p.evaluate(() => D.closeModal());

await p.evaluate(() => { location.hash = '#/settings/fields'; });
await p.waitForSelector('[data-open="base:title"]');
const rename = async (k, v, hint) => {
  await p.click(`[data-open="base:${k}"]`); await p.waitForSelector('.ed-panel [name=name]');
  await p.fill('.ed-panel [name=name]', v); if (hint) await p.fill('.ed-panel [name=hint]', hint);
  await p.click('.ed-panel [type=submit]'); await p.waitForTimeout(150);
  return p.evaluate(() => document.querySelector('.ed-panel .err')?.textContent || '');
};
for (const [k, v] of [['date', 'Day'], ['type', 'Category'], ['status', 'Stage'], ['notes', 'Comments']]) await rename(k, v);
await rename('title', 'Task', 'Which task did you finish?');
await p.waitForTimeout(2600);
await p.screenshot({ path: path.join(shots, 'labels-settings.png'), fullPage: true });
const rows = await p.evaluate(() => [...document.querySelectorAll('[data-open^="base:"] b')].map(b => b.textContent));
check('Settings lists the five with their new names', rows.join('|') === 'Day|Category|Task|Stage|Comments', rows.join(', '));

f = await formLabels();
check('Renamed names on the form', f.labels.join('|') === 'Day|Category|Task|Stage|Comments', f.labels.join(', '));
check('Renamed example text in the title box', f.hint === 'Which task did you finish?', f.hint);
await p.screenshot({ path: path.join(shots, 'labels-form.png'), clip: await p.$eval('#modal', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
await p.evaluate(() => D.closeModal());

const csvHead = await p.evaluate(() => D.entriesCSV().replace(/^﻿/, '').split(/\r?\n/)[0]);
check('CSV headers use the new names', /^Day,Category,Task,Stage,/.test(csvHead) && /,Comments$/.test(csvHead), csvHead.slice(0, 60) + '...');
await p.evaluate(() => { location.hash = '#/log'; });
await p.waitForSelector('.filters');
const logLabels = await p.evaluate(() => [...document.querySelectorAll('.filters label.fld > span')].map(s => s.textContent));
check('Work log filters use the new names', logLabels.includes('Category') && logLabels.includes('Stage'), logLabels.join(', '));
check('KPI conditions use the new names', await p.evaluate(() => D.describeFilter({ field: 'status', op: 'is', value: 'Done' }).startsWith('Stage')), await p.evaluate(() => D.describeFilter({ field: 'status', op: 'is', value: 'Done' })));
check('Exported setup carries the names', await p.evaluate(() => JSON.parse(D.exportSetup()).labels.title === 'Task'));

await p.reload(); await p.waitForFunction(() => window.D && D.state && D.state.config);
check('Names survive a reload', await p.evaluate(() => D.label('title') === 'Task' && D.label('notes') === 'Comments'));

await p.evaluate(() => { location.hash = '#/settings/fields'; });
await p.waitForSelector('[data-open="base:title"]');
const clashErr = await rename('title', 'Category');
check('Two parts cannot share a name', clashErr && await p.evaluate(() => D.label('title') === 'Task'), clashErr);
const fieldErr = await rename('title', 'Region');
check('A part cannot take a custom field\'s name', fieldErr && await p.evaluate(() => D.label('title') === 'Task'), fieldErr);
for (const k of ['date', 'type', 'title', 'status', 'notes']) { await p.click(`[data-open="base:${k}"]`); await p.waitForSelector('.ed-panel [data-reset]'); await p.click('.ed-panel [data-reset]'); await p.waitForTimeout(150); }
f = await formLabels();
check('Use the original name resets each one', f.labels.join('|') === 'Date|Work type|Title|Status|Notes' && f.hint === 'What did you work on?', f.labels.join(', '));
check('No page errors', !errors.length, errors.join('; '));
await b.close();
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
