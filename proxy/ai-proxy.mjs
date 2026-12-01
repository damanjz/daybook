// Optional local AI proxy for Daybook meeting notes.
// Keeps the API key in this process's environment, never in the browser.
// Node 18+ only, no dependencies. Listens on 127.0.0.1 only.
//
//   PROVIDER      openai | anthropic | gemini | openrouter | custom   (default custom)
//   UPSTREAM_KEY  API key for that provider (leave empty for a local Ollama)
//   UPSTREAM_URL  for "custom": an OpenAI-compatible base URL, e.g.
//                 http://localhost:11434/v1 for Ollama; for the others,
//                 optional override of the provider's address
//   PORT          default 8787
//
// The page always speaks the OpenAI chat format to this proxy; the proxy
// translates for Anthropic and Gemini.
// In Daybook > Settings > AI: "AI API subscription", connection "Through the
// local proxy", address http://localhost:8787.
import http from 'node:http';

const PROVIDER = (process.env.PROVIDER || 'custom').toLowerCase();
const KEY = process.env.UPSTREAM_KEY || '';
const PORT = Number(process.env.PORT || 8787);
const MAX = 1024 * 1024;
const BASES = { openai: 'https://api.openai.com/v1', openrouter: 'https://openrouter.ai/api/v1', anthropic: 'https://api.anthropic.com', gemini: 'https://generativelanguage.googleapis.com' };
// UPSTREAM_URL may also override a named provider's base (a company gateway, or a test server)
const BASE = (process.env.UPSTREAM_URL || (PROVIDER === 'custom' ? 'http://localhost:11434/v1' : BASES[PROVIDER]) || '').replace(/\/$/, '');
if (!BASE) { console.error(`Unknown PROVIDER "${PROVIDER}". Use openai, anthropic, gemini, openrouter or custom.`); process.exit(1); }
if (PROVIDER !== 'custom' && !KEY) { console.error(`Set UPSTREAM_KEY to your ${PROVIDER} API key.`); process.exit(1); }

const cors = origin => ({
  // file:// pages send Origin "null"; also allow local dev hosts. Nothing else.
  'Access-Control-Allow-Origin': origin === 'null' || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '') ? origin : 'null',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Vary': 'Origin',
});
const asOpenAI = text => ({ choices: [{ message: { role: 'assistant', content: text } }] });

async function forward(req) {
  const system = req.messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const turns = req.messages.filter(m => m.role !== 'system');
  if (PROVIDER === 'anthropic') {
    const headers = { 'Content-Type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2026-10-21' };
    const body = { model: req.model, max_tokens: 16000, system, messages: turns };
    if (/^claude-(opus-5|fable-5|sonnet-5-5)/.test(req.model)) { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
    const r = await fetch(BASE + '/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });
    if (!r.ok) return [r.status, await r.text()];
    const j = await r.json();
    if (j.stop_reason === 'refusal') return [422, JSON.stringify({ error: { message: 'Claude declined this request.' } })];
    return [200, JSON.stringify(asOpenAI(j.content.filter(b => b.type === 'text').map(b => b.text).join('')))];
  }
  if (PROVIDER === 'gemini') {
    const url = `${BASE}/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;
    const body = { systemInstruction: { parts: [{ text: system }] }, contents: turns.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) };
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body) });
    if (!r.ok) return [r.status, await r.text()];
    const c = (await r.json()).candidates?.[0];
    return [200, JSON.stringify(asOpenAI(c?.content?.parts?.map(p => p.text || '').join('') || ''))];
  }
  const r = await fetch(BASE + '/chat/completions', { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(KEY ? { Authorization: `Bearer ${KEY}` } : {}) },
    body: JSON.stringify({ model: req.model, messages: req.messages }) });
  return [r.status, await r.text()];
}

http.createServer(async (req, res) => {
  const h = cors(req.headers.origin);
  if (req.method === 'OPTIONS') { res.writeHead(204, h); return res.end(); }
  if (req.method === 'GET' && req.url === '/health') { res.writeHead(200, { ...h, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, provider: PROVIDER })); }
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404, h); return res.end(); }
  let body = '', size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > MAX) { res.writeHead(413, h); return res.end(); } body += chunk; }
  try {
    const [status, text] = await forward(JSON.parse(body));
    res.writeHead(status, { ...h, 'Content-Type': 'application/json' });
    res.end(text);
  } catch (e) {
    res.writeHead(502, { ...h, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Upstream unreachable: ' + e.message } }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Daybook AI proxy on http://localhost:${PORT} -> ${PROVIDER} (${BASE})${KEY ? ', key set' : ''}`));
