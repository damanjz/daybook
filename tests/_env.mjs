// Shared test setup. Works from wherever the Daybook folder is.
// Needs Playwright: run `npm install` once in the Daybook folder (see AGENTS.md).
import { createRequire } from 'module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APP_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
export const PROXY = path.join(ROOT, 'proxy', 'ai-proxy.mjs');

function loadPlaywright() {
  try { return createRequire(import.meta.url)('playwright'); } catch { /* not installed in this folder */ }
  if (process.env.PLAYWRIGHT_DIR) return createRequire(path.join(process.env.PLAYWRIGHT_DIR, '/'))('playwright');
  console.error('Playwright not found. Run "npm install" in the Daybook folder first.');
  process.exit(2);
}
export const { chromium } = loadPlaywright();

// Prefer the installed Chrome or Edge (no browser download needed); fall back to Playwright's own.
export async function launch() {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try { return await chromium.launch(channel ? { channel } : {}); } catch { /* try next */ }
  }
  throw new Error('No browser found. Install Chrome or Edge, or run "npx playwright install chromium".');
}

// Completes the first-run wizard with a template. Call after the first page load.
export async function finishSetup(page, template = 'designer', { sample = true } = {}) {
  await page.waitForSelector('#wizard .wz-h');
  await page.locator(`input[name=tpl][value=${template}]`).check({ force: true });
  for (let i = 0; i < 4; i++) { await page.click('#wizard [data-next]'); await page.waitForTimeout(250); }
  if (!sample) await page.locator('#wzSample').uncheck();
  await page.click('#wizard [data-next]');
  await page.waitForSelector('.shell:not([hidden])');
  await page.waitForTimeout(300);
}
