/* Optional AI rewrite of meeting notes. Off by default.
   Modes:
   - "ollama": a local Ollama server. No credentials; nothing leaves the machine.
   - "cloud":  a paid AI API (OpenAI, Anthropic, Gemini, OpenRouter, or any
               OpenAI-compatible service), reached one of two ways:
       via "proxy":  the bundled local proxy (proxy/ai-proxy.mjs) holds the key
                     in its own environment; the browser never sees it.
       via "direct": the key is kept in this browser's IndexedDB (never in
                     settings, backups or exports) and sent straight to the
                     provider. Works on machines where the proxy cannot run.
   Every call is confirmed by the user, naming the destination and what is sent. */
(function (D) {
  const SYSTEM = `You rewrite rough meeting notes into clear Markdown.
Rules:
- Use only these sections, in this order, and omit empty ones: ## Discussion, ## Decisions, ## Action Items, ## Open Questions, ## Follow-ups.
- Concise bullets. Keep the original meaning. Do not add facts.
- Never invent decisions, names, owners, dates or deadlines. Include "(Owner: X, Due: Y)" on an action item only when the notes state them.
- If a phrase is unclear, or an action has no owner or no due date, keep it and append **[Review: reason]**.
- Output Markdown only, starting with "# " and a short title taken from the notes.`;

  // Model names are suggestions; the user can type any model the provider offers.
  D.AI_PROVIDERS = {
    openai:     { name: 'OpenAI', host: 'https://api.openai.com', kind: 'openai', base: 'https://api.openai.com/v1', model: 'gpt-5-mini' },
    anthropic:  { name: 'Anthropic (Claude)', host: 'https://api.anthropic.com', kind: 'anthropic', model: 'claude-opus-5-5' },
    gemini:     { name: 'Google Gemini', host: 'https://generativelanguage.googleapis.com', kind: 'gemini', model: 'gemini-2.5-flash' },
    openrouter: { name: 'OpenRouter', host: 'https://openrouter.ai', kind: 'openai', base: 'https://openrouter.ai/api/v1', model: 'openrouter/auto' },
    custom:     { name: 'Other OpenAI-compatible (proxy only)', kind: 'openai', proxyOnly: true, model: '' },
  };

  /* ---------- key storage: separate from settings so it never reaches a backup ---------- */
  let keys = {};
  D.loadAiKeys = async () => { const row = (await D.db.all('kv')).find(r => r.key === 'aiKeys'); keys = row ? row.value : {}; };
  D.getAiKey = p => keys[p] || '';
  D.setAiKey = async (p, k) => { if (k) keys[p] = k; else delete keys[p]; await D.db.put('kv', { key: 'aiKeys', value: keys }); };
  D.maskKey = k => k ? k.slice(0, 4) + '…' + k.slice(-4) : '';

  const ai = () => D.state.settings.ai;
  const cm = a => a.cloudModel;
  const trimUrl = u => String(u || '').replace(/\/$/, '');

  D.aiConfigured = () => {
    const a = ai();
    if (!a || a.mode === 'off') return false;
    if (a.mode === 'ollama') return !!a.url && !!a.model;
    if (a.mode === 'cloud') return !!a.cloudModel && (a.via === 'proxy' ? !!a.proxyUrl : !!D.getAiKey(a.provider));
    return false;
  };
  D.aiLabel = () => {
    const a = ai(), p = D.AI_PROVIDERS[a.provider] || {};
    if (a.mode === 'ollama') return `Ollama (${a.model}) at ${a.url}, on this computer`;
    if (a.via === 'proxy') return `${p.name} (${a.cloudModel}) through the local proxy at ${a.proxyUrl}`;
    return `${p.name} (${a.cloudModel}) at ${p.host.replace('https://', '')}, directly from this browser`;
  };

  function headersFor(kind, key) {
    if (kind === 'anthropic') return { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' };
    if (kind === 'gemini') return { 'x-goog-api-key': key };
    return { Authorization: `Bearer ${key}` };
  }
  async function errorText(res) {
    let msg = '';
    try { const j = await res.json(); msg = (j.error && (j.error.message || j.error)) || j.message || ''; } catch { /* not JSON */ }
    if (res.status === 401 || res.status === 403) return `The provider rejected the key (${res.status}). Check it in Settings.`;
    if (res.status === 404) return `Model or address not found (404). Check the model name.${msg ? ' ' + msg : ''}`;
    if (res.status === 429) return 'Rate limit or quota reached (429). Try again later or check billing.';
    return `The AI service answered ${res.status}.${msg ? ' ' + msg : ''}`;
  }

  async function callOpenAICompatible(url, headers, model, messages, signal) {
    const res = await fetch(url, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ model, messages }) });
    if (!res.ok) throw new Error(await errorText(res));
    const j = await res.json();
    return j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : '';
  }

  async function callAnthropic(key, model, source, signal) {
    const h = { 'Content-Type': 'application/json', ...headersFor('anthropic', key) };
    const body = { model, max_tokens: 16000, system: SYSTEM, messages: [{ role: 'user', content: source }] };
    // Newer Claude models can decline on a safety classifier; let the API retry on a fallback model.
    if (/^claude-(opus-5|fable-5|sonnet-5-5)/.test(model)) { h['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: h, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(await errorText(res));
    const j = await res.json();
    if (j.stop_reason === 'refusal') throw new Error('Claude declined this request.');
    return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  }

  async function callGemini(key, model, source, signal) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...headersFor('gemini', key) },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: source }] }] }) });
    if (!res.ok) throw new Error(await errorText(res));
    const j = await res.json();
    const c = j.candidates && j.candidates[0];
    if (!c || !c.content) throw new Error('Gemini returned no text' + (c && c.finishReason ? ` (${c.finishReason}).` : '.'));
    return c.content.parts.map(p => p.text || '').join('');
  }

  D.aiRewrite = async function (source) {
    const a = ai();
    const messages = [{ role: 'system', content: SYSTEM }, { role: 'user', content: source }];
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 180000);
    const where = a.mode === 'ollama' ? a.url : a.via === 'proxy' ? a.proxyUrl : (D.AI_PROVIDERS[a.provider] || {}).host;
    try {
      let text;
      if (a.mode === 'ollama') {
        const res = await fetch(trimUrl(a.url) + '/api/chat', { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: a.model, messages, stream: false, think: false, options: { temperature: 0.2 } }) });
        if (!res.ok) throw new Error(await errorText(res));
        text = (await res.json()).message.content;
      } else if (a.via === 'proxy') {
        text = await callOpenAICompatible(trimUrl(a.proxyUrl) + '/v1/chat/completions', {}, cm(a), messages, ctrl.signal);
      } else {
        const p = D.AI_PROVIDERS[a.provider], key = D.getAiKey(a.provider);
        if (!p || p.proxyOnly) throw new Error('This provider works only through the local proxy.');
        if (!key) throw new Error('No API key saved for ' + p.name + '.');
        if (p.kind === 'anthropic') text = await callAnthropic(key, cm(a), source, ctrl.signal);
        else if (p.kind === 'gemini') text = await callGemini(key, cm(a), source, ctrl.signal);
        else text = await callOpenAICompatible(p.base + '/chat/completions', headersFor('openai', key), cm(a), messages, ctrl.signal);
      }
      text = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (!text) throw new Error('The model returned nothing.');
      return text + '\n';
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('The AI request timed out.');
      if (e instanceof TypeError) throw new Error(`Could not reach ${where}. Check the connection, or whether this network blocks it.`);
      throw e;
    } finally { clearTimeout(timer); }
  };

  /* Free connection checks: list models, never generate. */
  D.aiTest = async function (a, key) {
    if (a.mode === 'ollama') return fetch(trimUrl(a.url) + '/api/tags');
    if (a.via === 'proxy') return fetch(trimUrl(a.proxyUrl) + '/health');
    const p = D.AI_PROVIDERS[a.provider];
    if (p.kind === 'anthropic') return fetch('https://api.anthropic.com/v1/models', { headers: headersFor('anthropic', key) });
    if (p.kind === 'gemini') return fetch('https://generativelanguage.googleapis.com/v1beta/models', { headers: headersFor('gemini', key) });
    return fetch(p.base + '/models', { headers: headersFor('openai', key) });
  };
  D.aiErrorText = errorText;
})(window.D);
