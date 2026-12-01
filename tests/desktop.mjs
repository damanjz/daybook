// Drives the real desktop app (desktop/out/Daybook.exe) through WebView2's debugging port.
// Uses a throwaway WebView2 profile, so the person's real app data is never touched.
// Run after building:  node tests/desktop.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium, ROOT, finishSetup } from './_env.mjs';

const EXE = process.env.DAYBOOK_EXE || path.join(ROOT, 'desktop', 'out', 'Daybook.exe');
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'daybook-desktop-test-'));
const PORT = 9333;
const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
if (!fs.existsSync(EXE)) { console.error('Build first: desktop\\build.ps1'); process.exit(2); }
check('Portable exe is small', fs.statSync(EXE).size < 15 * 1024 * 1024, (fs.statSync(EXE).size / 1048576).toFixed(1) + ' MB');

async function start() {
  const proc = spawn(EXE, [], { env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: PROFILE, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: 'ignore' });
  const t0 = Date.now();
  let browser;
  while (Date.now() - t0 < 20000) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); break; } catch { await new Promise(r => setTimeout(r, 300)); }
  }
  if (!browser) throw new Error('Could not attach to the app window');
  const ctx = browser.contexts()[0];
  let page = ctx.pages()[0];
  while (!page) { await new Promise(r => setTimeout(r, 200)); page = ctx.pages()[0]; }
  await page.waitForFunction(() => window.D && D.state && D.state.settings, null, { timeout: 15000 });
  return { proc, browser, page, startMs: Date.now() - t0 };
}
async function stop({ proc, browser }) {
  await browser.close().catch(() => {});
  proc.kill();
  await new Promise(r => setTimeout(r, 1200));
}

const errors = [];
let app = await start();
app.page.on('pageerror', e => errors.push(e.message));
check('App window opens and loads', true, `${app.startMs} ms to attach`);
check('Served from inside the exe, not from files on disk', /tauri\.localhost|^tauri:/.test(app.page.url()), app.page.url());
check('First run shows the setup wizard', await app.page.locator('#wizard .wz-h').isVisible());
await finishSetup(app.page, 'finance');
const cards = await app.page.locator('.metric-val').allInnerTexts();
check('Dashboard and KPI cards render', cards.length >= 5 && !cards.some(v => /NaN|undefined/.test(v)), cards.join(' | '));

// add an entry through the UI
await app.page.keyboard.press('n');
await app.page.fill('dialog [name=title]', 'Desktop test entry');
await app.page.click('dialog button[type=submit]'); await app.page.waitForTimeout(300);
check('Adding an entry works', await app.page.evaluate(() => D.state.entries.some(e => e.title === 'Desktop test entry')));

// offline OCR inside the app
const ocr = await app.page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 700; c.height = 220; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 700, 220); g.fillStyle = '#111'; g.font = '24px Segoe UI';
  g.fillText('Productive Time 6.5 hrs', 30, 80); g.fillText('Utilization 87 %', 30, 150);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const t0 = performance.now(); const res = await window.OCR.recognize(blob);
  return { text: res.text, ms: Math.round(performance.now() - t0) };
});
check('Offline OCR works in the desktop app', /6\.5/.test(ocr.text) && /87/.test(ocr.text), `${ocr.ms} ms`);

// downloads (backup, CSV, notes) land in the Downloads folder
const dlName = `daybook-desktop-check-${Date.now()}.txt`;
const dlPath = path.join(os.homedir(), 'Downloads', dlName);
await app.page.evaluate(n => D.download(n, 'desktop download check', 'text/plain'), dlName);
let saved = false; for (let i = 0; i < 30 && !saved; i++) { await new Promise(r => setTimeout(r, 300)); saved = fs.existsSync(dlPath); }
check('Downloads save to the Downloads folder', saved, dlPath);
if (saved) fs.rmSync(dlPath);

const count = await app.page.evaluate(() => D.state.entries.length);
await stop(app);

// close and reopen: data must still be there
app = await start();
const after = await app.page.evaluate(() => ({ n: D.state.entries.length, setup: D.state.settings.setupDone, has: D.state.entries.some(e => e.title === 'Desktop test entry') }));
check('Data survives closing and reopening the app', after.n === count && after.setup && after.has, JSON.stringify(after));
check('No page errors', errors.length === 0, errors.join(' | '));
await stop(app);

fs.rmSync(PROFILE, { recursive: true, force: true });
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
