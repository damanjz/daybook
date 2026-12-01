// Uninstall from Settings: drives the real app through WebView2's debugging port.
//   node tests/uninstall.mjs portable        the portable exe shows a note and no button
//   node tests/uninstall.mjs keep            the installed app removes itself, data folder kept
//   node tests/uninstall.mjs delete          the installed app removes itself and its data folder
// "keep" and "delete" need Daybook installed first; tests/uninstall.ps1 runs all three in order
// and puts the person's own app data back afterwards.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromium, ROOT, finishSetup } from './_env.mjs';

const mode = process.argv[2] || 'portable';
const LOCAL = process.env.LOCALAPPDATA;
const EXE = mode === 'portable' ? path.join(ROOT, 'desktop', 'out', 'Daybook.exe') : path.join(LOCAL, 'Daybook', 'Daybook.exe');
const DATA = path.join(LOCAL, 'app.daybook.desktop');
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'daybook-uninstall-test-'));
const PORT = 9334;
const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await wait(250); } return fn(); };
if (!fs.existsSync(EXE)) { console.error('Not found: ' + EXE); process.exit(2); }

const proc = spawn(EXE, [], { env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: PROFILE, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: 'ignore' });
let exited = false; proc.on('exit', () => { exited = true; });
let browser; const t0 = Date.now();
while (!browser && Date.now() - t0 < 20000) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); } catch { await wait(300); } }
if (!browser) { console.error('Could not attach to the app window'); proc.kill(); process.exit(2); }
const ctx = browser.contexts()[0];
let page = ctx.pages()[0]; while (!page) { await wait(200); page = ctx.pages()[0]; }
await page.waitForFunction(() => window.D && D.state && D.state.settings, null, { timeout: 15000 });
await finishSetup(page, 'finance', { sample: true });
await page.evaluate(() => { location.hash = '#/settings/data'; });
await page.waitForSelector('#unRow:not([hidden])', { timeout: 8000 }).catch(() => {});
const row = await page.evaluate(() => { const r = document.querySelector('#unRow'); return r && !r.hidden ? { text: r.innerText, button: !!r.querySelector('#unBtn') } : null; });

if (mode === 'portable') {
  check('Portable app: Settings explains how to remove it', row && /portable/.test(row.text), row && row.text.replace(/\s+/g, ' '));
  check('Portable app: no Uninstall button', row && !row.button);
  await browser.close().catch(() => {}); proc.kill(); await until(() => exited, 5000);
} else {
  check('Installed app: Settings shows Uninstall', row && row.button);
  await page.click('#unBtn');
  const dlg = await page.evaluate(() => ({ title: document.querySelector('#modalTitle')?.textContent, box: !!document.querySelector('#unData'), checked: document.querySelector('#unData')?.checked, backup: !!document.querySelector('#unBk') }));
  check('Dialog asks first, offers a backup, data box off by default', dlg.title === 'Uninstall Daybook?' && dlg.box && dlg.checked === false && dlg.backup, JSON.stringify(dlg));
  await page.click('[data-a="no"]');
  check('Cancel leaves the app running', !exited && fs.existsSync(EXE));
  await page.click('#unBtn');
  if (mode === 'delete') {
    await page.check('#unData');
    check('Ticking the box renames the button', (await page.textContent('#unGo')) === 'Uninstall and delete data');
  }
  await page.click('#unGo');
  check('The app closes itself', await until(() => exited, 8000));
  const dir = path.dirname(EXE);
  check('The app is removed', await until(() => !fs.existsSync(EXE), 20000), dir);
  const sc = [path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Daybook', 'Daybook.lnk'), path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Daybook.lnk'), path.join(os.homedir(), 'Desktop', 'Daybook.lnk')];
  check('Its shortcuts are removed', await until(() => sc.every(s => !fs.existsSync(s)), 10000));
  const listed = () => /DisplayName\s+REG_SZ\s+Daybook\s*$/m.test(spawnSync('reg', ['query', String.raw`HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall`, '/s', '/f', 'Daybook', '/d'], { encoding: 'utf8' }).stdout || '');
  check('Its Apps list entry is removed', await until(() => !listed(), 10000));
  if (mode === 'delete') check('Its data folder is deleted', await until(() => !fs.existsSync(DATA), 20000), DATA);
  else check('Its data folder is kept', fs.existsSync(DATA), DATA);
}
await wait(1500);
try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { console.log('note: temp profile still in use, left in ' + PROFILE); }
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
