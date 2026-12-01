// AI integration checks, no real keys or credits used:
// - direct mode for OpenAI, Anthropic, Gemini, OpenRouter (provider replies mocked at the network layer)
// - key storage: masked, never in settings or backups, forgettable
// - local proxy: OpenAI-compatible pass-through and Anthropic translation (mock upstream)
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { APP_URL as URL, PROXY, launch, finishSetup } from './_env.mjs';
const DRAFT = '# 1:1\n\n## Decisions\n- Use the new JP template\n\n## Action Items\n- Send font list (Owner: Priya, Due: Fri)\n';

const results = []; const check = (n, ok, d = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); };
const browser = await launch();
const ctx = await browser.newContext({ acceptDownloads: true });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));

// ---- mock provider endpoints ----
const seen = {};
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
await ctx.route('https://api.openai.com/**', r => { seen.openai = { url: r.request().url(), h: r.request().headers(), b: r.request().postDataJSON() };
  r.request().method() === 'GET' ? json(r, { data: [] }) : json(r, { choices: [{ message: { content: DRAFT } }] }); });
await ctx.route('https://openrouter.ai/**', r => { seen.openrouter = { url: r.request().url(), h: r.request().headers(), b: r.request().postDataJSON() };
  json(r, { choices: [{ message: { content: DRAFT } }] }); });
await ctx.route('https://api.anthropic.com/**', r => { seen.anthropic = { url: r.request().url(), h: r.request().headers(), b: r.request().postDataJSON() };
  r.request().method() === 'GET' ? json(r, { data: [] }) : json(r, { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: DRAFT }] }); });
await ctx.route('https://generativelanguage.googleapis.com/**', r => { seen.gemini = { url: r.request().url(), h: r.request().headers(), b: r.request().postDataJSON() };
  json(r, { candidates: [{ content: { parts: [{ text: DRAFT }] } }] }); });

await page.goto(URL); await page.waitForTimeout(800);
await finishSetup(page, 'designer', { sample: false });
await page.goto(URL + '#/settings/ai'); await page.waitForTimeout(400);

async function configure(provider, key, { model } = {}) {
  await page.goto(URL + '#/settings/ai'); await page.waitForTimeout(300);
  await page.selectOption('#aiForm [name=mode]', 'cloud');
  await page.selectOption('#aiForm [name=provider]', provider);
  if (model) await page.fill('#aiForm [name=cloudModel]', model);
  await page.check('#aiForm input[name=via][value=direct]');
  if (key) await page.fill('#aiForm [name=key]', key);
  await page.click('#aiForm button[type=submit]'); await page.waitForTimeout(250);
}
let noteMade = false;
async function rewrite() {
  await page.goto(URL + '#/notes'); await page.waitForTimeout(300);
  if (!noteMade) { await page.click('#nNew'); await page.fill('#nSrc', 'agreed new JP template\n@Priya font list by Fri'); await page.click('#nSave'); await page.waitForTimeout(300); noteMade = true; }
  else { await page.locator('[data-open]').first().click(); await page.waitForTimeout(200); }
  await page.click('#nAI');
  const dlg = await page.locator('dialog[open]').innerText();
  await page.click('dialog [data-a=yes]');
  await page.waitForTimeout(600);
  return { dlg, draft: await page.locator('#nDraft').inputValue(), tag: await page.locator('.tag', { hasText: 'AI rewrite' }).count() };
}

// UI shape
await page.selectOption('#aiForm [name=mode]', 'cloud');
check('Cloud mode shows provider, model, connection and key fields',
  await page.locator('#aiForm [name=provider]').isVisible() && await page.locator('#aiForm [name=key]').isVisible() && !(await page.locator('#aiForm [name=proxyUrl]').isVisible()));
await page.selectOption('#aiForm [name=provider]', 'anthropic');
check('Choosing a provider fills its suggested model', (await page.inputValue('#aiForm [name=cloudModel]')) === 'claude-opus-5-5');
await page.click('#aiForm button[type=submit]'); await page.waitForTimeout(150);
check('Direct mode without a key is refused', (await page.locator('#aiErr').innerText()).includes('API key'));

// OpenAI direct
await configure('openai', 'sk-openai-TEST-1234');
await page.click('#aiTest'); await page.waitForTimeout(300);
check('Test connection lists models (no generation)', seen.openai && seen.openai.url.endsWith('/v1/models') && (await page.locator('#toast').innerText()) === 'Connected');
let r = await rewrite();
check('Consent names provider, model and "directly from this browser"', r.dlg.includes('OpenAI (gpt-5-mini)') && r.dlg.includes('directly from this browser'));
check('OpenAI: Bearer key, chat completions, note text only',
  seen.openai.url === 'https://api.openai.com/v1/chat/completions' && seen.openai.h.authorization === 'Bearer sk-openai-TEST-1234'
  && seen.openai.b.messages[1].content.startsWith('agreed new JP') && !('temperature' in seen.openai.b));
check('OpenAI: draft filled and labelled AI rewrite', r.draft.includes('Owner: Priya') && r.tag === 1);

// Anthropic direct
await configure('anthropic', 'sk-ant-TEST-5678');
r = await rewrite();
const a = seen.anthropic;
check('Anthropic: x-api-key, version 2026-10-21, browser-access header',
  a.url === 'https://api.anthropic.com/v1/messages' && a.h['x-api-key'] === 'sk-ant-TEST-5678' && a.h['anthropic-version'] === '2026-10-21' && a.h['anthropic-dangerous-direct-browser-access'] === 'true');
check('Anthropic: claude-opus-5-5, system separate, refusal fallback on, no temperature',
  a.b.model === 'claude-opus-5-5' && a.b.system.includes('Never invent') && a.b.messages.length === 1 && a.b.fallbacks === 'default'
  && a.h['anthropic-beta'] === 'server-side-fallback-2026-07-01' && !('temperature' in a.b));
check('Anthropic: only text blocks used for the draft', r.draft.startsWith('# 1:1') && r.tag === 1);

// Gemini direct
await configure('gemini', 'AIza-TEST-9999');
r = await rewrite();
check('Gemini: x-goog-api-key header, key not in URL, generateContent',
  seen.gemini.url.endsWith('/v1beta/models/gemini-2.5-flash:generateContent') && seen.gemini.h['x-goog-api-key'] === 'AIza-TEST-9999' && !seen.gemini.url.includes('AIza'));
check('Gemini: draft filled', r.draft.includes('Owner: Priya'));

// OpenRouter direct
await configure('openrouter', 'sk-or-TEST-0000');
r = await rewrite();
check('OpenRouter: Bearer key to openrouter.ai', seen.openrouter.url === 'https://openrouter.ai/api/v1/chat/completions' && seen.openrouter.h.authorization === 'Bearer sk-or-TEST-0000');

// error mapping
await ctx.unroute('https://api.openai.com/**');
await ctx.route('https://api.openai.com/**', route => json(route, { error: { message: 'bad key' } }, 401));
await configure('openai');
await page.goto(URL + '#/notes'); await page.waitForTimeout(300); await page.locator('[data-open]').first().click(); await page.waitForTimeout(200);
await page.click('#nAI'); await page.click('dialog [data-a=yes]'); await page.waitForTimeout(500);
check('Rejected key shows a plain error and keeps offline fallback', (await page.locator('#toast').innerText()).includes('rejected the key'));

// key storage
const settingsJSON = await page.evaluate(() => JSON.stringify(D.state.settings));
check('Keys never stored in settings', !/TEST/.test(settingsJSON));
await page.goto(URL + '#/settings/data'); await page.waitForTimeout(300);
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bk')]);
const bk = fs.readFileSync(await dl.path(), 'utf8');
check('Keys never in the backup file', !/TEST|aiKeys/.test(bk));
await page.goto(URL + '#/settings/ai'); await page.reload(); await page.waitForTimeout(800);
await page.selectOption('#aiForm [name=provider]', 'openai');
await page.dispatchEvent('#aiForm [name=provider]', 'change');
check('Saved key survives reload and shows masked', (await page.locator('#keyState').innerText()) === 'saved: sk-o…1234');
await page.click('#forgetKey'); await page.click('dialog [data-a=yes]'); await page.waitForTimeout(300);
check('Forget key removes it', await page.evaluate(() => D.getAiKey('openai') === ''));

// proxy: custom pass-through and Anthropic translation
let up = null;
const mock = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  up = { url: req.url, h: req.headers, b: JSON.parse(b) };
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(req.url === '/v1/messages' ? { stop_reason: 'end_turn', content: [{ type: 'text', text: DRAFT }] } : { choices: [{ message: { content: DRAFT } }] }));
}); }).listen(8799);
async function withProxy(env, fn) {
  const p = spawn(process.execPath, [PROXY], { env: { ...process.env, PORT: '8787', ...env } });
  await new Promise(res => p.stdout.once('data', res));
  try { await fn(); } finally { p.kill(); await new Promise(res => setTimeout(res, 300)); }
}
const viaProxy = async (provider, model) => {
  await page.goto(URL + '#/settings/ai'); await page.waitForTimeout(300);
  await page.selectOption('#aiForm [name=mode]', 'cloud'); await page.selectOption('#aiForm [name=provider]', provider);
  await page.fill('#aiForm [name=cloudModel]', model);
  await page.check('#aiForm input[name=via][value=proxy]'); await page.fill('#aiForm [name=proxyUrl]', 'http://localhost:8787');
  await page.click('#aiForm button[type=submit]'); await page.waitForTimeout(250);
};
const proxyHeaders = []; page.on('request', q => { if (q.url().includes(':8787')) proxyHeaders.push(q.headers()); });
await withProxy({ PROVIDER: 'custom', UPSTREAM_URL: 'http://localhost:8799/v1', UPSTREAM_KEY: 'sk-proxy-only' }, async () => {
  await viaProxy('custom', 'test-model');
  r = await rewrite();
  check('Proxy (custom): consent names the proxy', r.dlg.includes('through the local proxy'));
  check('Proxy (custom): key added by proxy only', up.h.authorization === 'Bearer sk-proxy-only' && proxyHeaders.every(h => !h.authorization) && r.draft.includes('Owner: Priya'));
});
await withProxy({ PROVIDER: 'anthropic', UPSTREAM_URL: 'http://localhost:8799', UPSTREAM_KEY: 'sk-ant-proxy' }, async () => {
  await viaProxy('anthropic', 'claude-opus-5-5');
  r = await rewrite();
  check('Proxy (anthropic): translated to Messages API with key and version',
    up.url === '/v1/messages' && up.h['x-api-key'] === 'sk-ant-proxy' && up.h['anthropic-version'] === '2026-10-21' && up.b.system.includes('Never invent') && up.b.messages.every(m => m.role !== 'system'));
  check('Proxy (anthropic): reply translated back into a draft', r.draft.includes('Owner: Priya'));
});
check('No page errors', errors.length === 0, errors.join(' | '));
await browser.close(); mock.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
