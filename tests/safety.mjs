// Data safety: the browser version asks the browser to keep its storage;
// the desktop app saves a backup by itself once a day into Downloads\Daybook backups, keeping the newest 14.
//   node tests/safety.mjs            browser checks
//   node tests/safety.mjs desktop    desktop checks (drives desktop/out/Daybook.exe; never touches backups it did not make)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { launch, chromium, APP_URL, ROOT, finishSetup } from './_env.mjs';

const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const done = () => { const pass = results.filter(Boolean).length; console.log(`\n${pass}/${results.length} passed`); process.exit(pass === results.length ? 0 : 1); };

if (process.argv[2] !== 'desktop') {
  const b = await launch();
  const p = await (await b.newContext()).newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(APP_URL);
  await finishSetup(p, 'finance', { sample: true });
  check('Asks the browser to keep its storage', await p.evaluate(() => typeof D.state.persisted === 'boolean'), 'granted: ' + await p.evaluate(() => D.state.persisted));
  check('No page errors', !errors.length, errors.join('; '));
  await b.close();
  done();
} else {
  const EXE = process.env.DAYBOOK_EXE || path.join(ROOT, 'desktop', 'out', 'Daybook.exe');
  const downloads = path.join(os.homedir(), 'Downloads');
  const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'daybook-safety-desktop-'));
  const PORT = 9335;
  const proc = spawn(EXE, [], { env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: PROFILE, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: 'ignore' });
  let browser; const t0 = Date.now();
  while (!browser && Date.now() - t0 < 20000) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); } catch { await wait(300); } }
  const ctx = browser.contexts()[0]; let p = ctx.pages()[0]; while (!p) { await wait(200); p = ctx.pages()[0]; }
  await p.waitForFunction(() => window.D && D.state && D.state.settings, null, { timeout: 15000 });
  await finishSetup(p, 'finance', { sample: false });
  check('No automatic backup while there is nothing of your own', await p.evaluate(async () => { await D.autoBackup(); return !D.state.settings.lastAutoBackup; }));
  await p.evaluate(async () => { await D.saveEntry({ date: D.today(), type: D.state.types[0].id, title: 'Desktop own work', status: D.defaultStatus() }); });
  // where the app writes: ask it, then make sure only backups this test makes are ever in play
  await p.evaluate(async () => { await D.autoBackup(); });
  const dir = await p.evaluate(() => D.state.settings.autoBackupDir);
  const today = await p.evaluate(() => D.today());
  check('Writes a backup on the first day with your own data', dir && fs.existsSync(path.join(dir, `daybook-backup-${today}.json`)), dir);
  check('Into Downloads\\Daybook backups', dir && path.resolve(dir) === path.join(downloads, 'Daybook backups'), dir);
  const others = fs.readdirSync(dir).filter(n => n !== `daybook-backup-${today}.json`);
  if (others.length) { console.log('The backups folder already has other files; skipping the pruning check so they are never touched: ' + others.join(', ')); }
  else {
    const saved = JSON.parse(fs.readFileSync(path.join(dir, `daybook-backup-${today}.json`), 'utf8'));
    check('The backup holds your entries', saved.entries.some(e => e.title === 'Desktop own work'));
    for (let i = 1; i <= 15; i++) fs.writeFileSync(path.join(dir, `daybook-backup-2000-01-${String(i).padStart(2, '0')}.json`), '{}');
    fs.writeFileSync(path.join(dir, 'my-notes.txt'), 'not a backup');
    await p.evaluate(async () => { D.state.settings.lastAutoBackup = null; await D.autoBackup(); });
    const left = fs.readdirSync(dir).sort();
    const backups = left.filter(n => /^daybook-backup-\d{4}-\d\d-\d\d\.json$/.test(n));
    check('Keeps the newest 14 and removes older ones', backups.length === 14 && backups.includes(`daybook-backup-${today}.json`) && !backups.includes('daybook-backup-2000-01-01.json'), backups.length + ' kept');
    check('Never removes other files in the folder', left.includes('my-notes.txt'));
    check('Once a day: a second call the same day writes nothing new', await p.evaluate(async () => { const before = D.state.settings.lastAutoBackup; await D.autoBackup(); return D.state.settings.lastAutoBackup === before; }));
    for (const n of left) fs.rmSync(path.join(dir, n));
    if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
  }
  await p.evaluate(() => { location.hash = '#/settings/data'; }); await wait(300);
  const note = await p.evaluate(() => document.querySelector('.data-actions').innerText);
  check('Settings > Data explains the automatic backups', /saves one by itself every day/.test(note) && /Daybook backups/.test(note));
  await browser.close().catch(() => {}); proc.kill(); await wait(1500);
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch {}
  done();
}
