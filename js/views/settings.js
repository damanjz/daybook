(function (D) {
  const { esc } = D;
  D.views = D.views || {};
  const TABS = [['general', 'General'], ['types', 'Work types'], ['fields', 'Fields'], ['kpis', 'KPIs'], ['dashboard', 'Dashboard'], ['templates', 'Templates'], ['ai', 'AI'], ['data', 'Data']];

  D.views.settings = function (root) {
    const sub = (location.hash.match(/^#\/settings\/(\w+)/) || [])[1];
    const tab = TABS.some(t => t[0] === sub) ? sub : 'general';
    root.innerHTML = `
      <header class="page-head"><div><h1 class="display">Settings</h1><p class="sub">Make Daybook count what matters in your job. Everything stays on this device.</p></div></header>
      <nav class="tabs" aria-label="Settings sections">${TABS.map(([k, l]) => `<a href="#/settings/${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
      <div id="tabBody"></div>`;
    const body = D.$('#tabBody', root);
    ({ general, types, fields, kpis, dashboard, templates, ai, data })[tab](body);
  };

  function general(el) {
    const st = D.state.settings;
    el.innerHTML = `<div class="settings">
      <section class="card"><h2 class="eyebrow">You</h2>
        <form id="genForm" class="grid2"><label class="fld"><span>Your name <small>shown in the sidebar</small></span><input name="name" value="${esc(st.name)}"></label>
        <div class="actions wide"><span class="spacer"></span><button class="btn primary" type="submit">Save</button></div></form></section>
      <section class="card"><h2 class="eyebrow">Snapshot metrics</h2>
        <p class="hint">The metric names and units a new productivity screenshot starts with.</p>
        <form id="snapForm"><label class="fld wide"><span>One per line, as <code>Name | unit</code></span>
          <textarea name="m" rows="4">${esc(st.snapshotMetrics.map(m => m.name + (m.unit ? ' | ' + m.unit : '')).join('\n'))}</textarea></label>
          <div class="actions"><span class="spacer"></span><button class="btn primary" type="submit">Save</button></div></form>
        <p class="muted small">OCR: ${window.OCR && window.OCR.available ? 'bundled and runs on this device (English).' : 'not available in this browser.'}</p></section>
    </div>`;
    D.$('#genForm', el).onsubmit = async e => { e.preventDefault(); await D.saveSettings({ name: e.target.name.value.trim() }); D.toast('Saved'); };
    D.$('#snapForm', el).onsubmit = async e => {
      e.preventDefault();
      const m = e.target.m.value.split('\n').map(l => l.split('|')).map(([n, u]) => ({ name: (n || '').trim(), unit: (u || '').trim() })).filter(x => x.name);
      await D.saveSettings({ snapshotMetrics: m }); D.toast('Snapshot metrics saved');
    };
  }
  function types(el) { el.innerHTML = '<div id="edTypes"></div><div id="edStatuses" class="mt"></div>'; D.editors.types(D.$('#edTypes', el)); D.editors.statuses(D.$('#edStatuses', el)); }
  function fields(el) { el.innerHTML = '<div id="edFields"></div>'; D.editors.fields(D.$('#edFields', el)); }
  function kpis(el) { el.innerHTML = '<div id="edKpis"></div>'; D.editors.kpis(D.$('#edKpis', el)); }
  function dashboard(el) { el.innerHTML = '<div id="edDash" class="narrow"></div>'; D.editors.dashboard(D.$('#edDash', el)); }

  function templates(el) {
    const cur = D.state.config.template;
    el.innerHTML = `<div class="settings">
      <section class="card wide-card"><h2 class="eyebrow">Start from a template</h2>
        <p class="hint">Replaces your work types, fields, statuses and KPIs with the template's. Your entries are kept, and types that still have entries stay.</p>
        <div class="tpl-grid">${D.TEMPLATE_ORDER.map(id => { const t = D.TEMPLATES[id]; return `<div class="tpl ${id === cur ? 'on' : ''}">
          <b class="serif">${esc(t.name)}</b><span class="muted small">${esc(t.blurb)}</span>
          <span class="muted small">${t.types.length} ${t.types.length === 1 ? 'type' : 'types'} · ${t.kpis.length} ${t.kpis.length === 1 ? 'KPI' : 'KPIs'}</span>
          <button type="button" class="btn ghost small" data-apply="${id}">${id === cur ? 'Re-apply' : 'Use this'}</button></div>`; }).join('')}</div></section>
      <section class="card"><h2 class="eyebrow">Share your setup</h2>
        <p class="hint">Save your types, fields, statuses and KPIs as a file. A colleague can import it to track the same things. No entries are included.</p>
        <div class="row"><button type="button" class="btn ghost" id="expSetup">Export setup</button>
        <label class="btn ghost file">Import setup…<input type="file" id="impSetup" accept=".json,application/json" class="sr"></label></div></section>
      <section class="card"><h2 class="eyebrow">Setup wizard</h2>
        <p class="hint">Walk through the five setup steps again. Nothing is lost.</p>
        <button type="button" class="btn ghost" id="rerun">Run setup again</button></section>
    </div>`;
    D.$$('[data-apply]', el).forEach(b => b.onclick = async () => {
      const t = D.TEMPLATES[b.dataset.apply];
      if (!await D.confirm(`Use the ${t.name} template?`, 'Your work types, fields, statuses and KPIs are replaced. Entries are kept. Download a backup first if you want to undo this.', { ok: 'Use template', danger: false })) return;
      D.editors.reset(); await D.applyTemplate(t); D.toast(`${t.name} template applied`);
    });
    D.$('#expSetup', el).onclick = () => { D.download(`daybook-setup-${D.today()}.json`, D.exportSetup(), 'application/json'); D.toast('Setup exported'); };
    D.$('#impSetup', el).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      if (!await D.confirm('Import this setup?', `Your types, fields, statuses and KPIs are replaced by "${f.name}". Entries are kept.`, { ok: 'Import', danger: false })) { e.target.value = ''; return; }
      try { D.editors.reset(); await D.importSetup(await D.readText(f)); D.toast('Setup imported'); } catch (err) { D.toast(err.message, 'err'); }
    };
    D.$('#rerun', el).onclick = async () => { await D.saveSettings({ setupDone: false }); };
  }

  function ai(el) {
    const st = D.state.settings;
    el.innerHTML = `<div class="settings"><section class="card" aria-labelledby="h-ai"><h2 id="h-ai" class="eyebrow">AI rewrite for meeting notes</h2>
      <p class="hint">Off by default. Notes are sent only after you confirm each time, and the confirmation names where they go. Offline formatting always works without AI.</p>
      <form id="aiForm" class="grid2" autocomplete="off">
        <label class="fld wide"><span>Mode</span><select name="mode">
          <option value="off" ${st.ai.mode === 'off' ? 'selected' : ''}>Off (offline formatting only)</option>
          <option value="ollama" ${st.ai.mode === 'ollama' ? 'selected' : ''}>Ollama on this computer (free, private)</option>
          <option value="cloud" ${st.ai.mode === 'cloud' ? 'selected' : ''}>AI API subscription (OpenAI, Claude, Gemini, OpenRouter)</option></select></label>
        <div class="wide grid2" data-ai="ollama">
          <label class="fld"><span>Ollama address</span><input name="url" value="${esc(st.ai.url)}" placeholder="http://localhost:11434"></label>
          <label class="fld"><span>Model</span><input name="model" value="${esc(st.ai.model)}"></label>
        </div>
        <div class="wide grid2" data-ai="cloud">
          <label class="fld"><span>Provider</span><select name="provider">${Object.entries(D.AI_PROVIDERS).map(([k, p]) => `<option value="${k}" ${st.ai.provider === k ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
          <label class="fld"><span>Model <small>any model your plan includes</small></span><input name="cloudModel" value="${esc(st.ai.cloudModel)}"></label>
          <fieldset class="wide via"><legend>Connection</legend>
            <label class="fld check"><input type="radio" name="via" value="direct" ${st.ai.via !== 'proxy' ? 'checked' : ''}><span>Direct from this browser <small>works on a locked-down laptop</small></span></label>
            <label class="fld check"><input type="radio" name="via" value="proxy" ${st.ai.via === 'proxy' ? 'checked' : ''}><span>Through the local proxy <small>key stays out of the browser; needs Node</small></span></label>
          </fieldset>
          <div class="wide" data-via="direct">
            <label class="fld"><span>API key <small id="keyState"></small></span><input name="key" type="password" spellcheck="false" placeholder="Paste a key to save or replace it"></label>
            <p class="warn-box">The key is kept only in this browser on this computer. It is never in backups or exports, but anyone using this browser profile could read it. Use a key with a spending limit, and only send work notes if your employer allows that service.</p>
            <button type="button" class="btn ghost small" id="forgetKey">Forget saved key</button>
          </div>
          <label class="fld wide" data-via="proxy"><span>Proxy address <small>start it with <code>node proxy\\ai-proxy.mjs</code>; see README</small></span><input name="proxyUrl" value="${esc(st.ai.proxyUrl)}" placeholder="http://localhost:8787"></label>
        </div>
        <p class="err wide" id="aiErr" role="alert"></p>
        <div class="actions wide"><button type="button" class="btn ghost" id="aiTest">Test connection</button><span class="hint">Lists models only; uses no credits.</span><span class="spacer"></span><button class="btn primary" type="submit">Save</button></div>
      </form></section></div>`;
    const root = el, aiForm = D.$('#aiForm', el);
    const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i;
    const readAi = () => ({ mode: aiForm.mode.value, url: aiForm.url.value.trim(), model: aiForm.model.value.trim(),
      provider: aiForm.provider.value, cloudModel: aiForm.cloudModel.value.trim(), via: aiForm.via.value, proxyUrl: aiForm.proxyUrl.value.trim() });
    const syncAi = () => {
      const a = readAi(), p = D.AI_PROVIDERS[a.provider];
      D.$$('[data-ai]', aiForm).forEach(x => { x.hidden = x.dataset.ai !== a.mode; });
      const direct = aiForm.querySelector('input[name=via][value=direct]');
      direct.disabled = !!p.proxyOnly; if (p.proxyOnly) aiForm.querySelector('input[name=via][value=proxy]').checked = true;
      D.$$('[data-via]', aiForm).forEach(x => { x.hidden = x.dataset.via !== aiForm.via.value; });
      const k = D.getAiKey(a.provider);
      D.$('#keyState', root).textContent = k ? `saved: ${D.maskKey(k)}` : 'none saved';
      D.$('#forgetKey', root).hidden = !k;
    };
    aiForm.provider.addEventListener('change', () => { aiForm.cloudModel.value = D.AI_PROVIDERS[aiForm.provider.value].model; aiForm.key.value = ''; syncAi(); });
    aiForm.addEventListener('change', syncAi); syncAi();
    const validAi = (a, key) => {
      if (a.mode === 'off') return '';
      if (a.mode === 'ollama') { if (!LOCAL.test(a.url)) return 'Ollama must be on this computer, for example http://localhost:11434.'; return a.model ? '' : 'Enter the Ollama model name.'; }
      if (!a.cloudModel) return 'Enter a model name.';
      if (a.via === 'proxy') return LOCAL.test(a.proxyUrl) ? '' : 'The proxy runs on this computer: use an address like http://localhost:8787.';
      if (D.AI_PROVIDERS[a.provider].proxyOnly) return 'This provider works only through the local proxy.';
      return key || D.getAiKey(a.provider) ? '' : 'Paste the API key for ' + D.AI_PROVIDERS[a.provider].name + '.';
    };
    aiForm.addEventListener('submit', async e => {
      e.preventDefault(); const a = readAi(), key = aiForm.key.value.trim(), err = validAi(a, key);
      D.$('#aiErr', root).textContent = err; if (err) return;
      if (a.mode === 'cloud' && a.via === 'direct' && key) await D.setAiKey(a.provider, key);
      await D.saveSettings({ ai: a }); D.toast('AI settings saved');
    });
    D.$('#forgetKey', root).addEventListener('click', async () => {
      const p = aiForm.provider.value;
      if (!await D.confirm('Forget the saved key?', `The ${D.AI_PROVIDERS[p].name} key will be removed from this browser.`, { ok: 'Forget key' })) return;
      await D.setAiKey(p, ''); D.toast('Key removed'); D.render();
    });
    D.$('#aiTest', root).addEventListener('click', async () => {
      const a = readAi(), key = aiForm.key.value.trim() || D.getAiKey(a.provider), err = validAi(a, key);
      D.$('#aiErr', root).textContent = err; if (err || a.mode === 'off') return;
      try { const r = await D.aiTest(a, key); if (r.ok) D.toast('Connected'); else D.$('#aiErr', root).textContent = await D.aiErrorText(r); }
      catch {
        D.$('#aiErr', root).textContent = a.mode === 'ollama' ? `Could not reach ${a.url}. Start Ollama with OLLAMA_ORIGINS=* so this page may call it.`
          : a.via === 'proxy' ? `Could not reach the proxy at ${a.proxyUrl}. Is it running?` : 'Could not reach the provider. This network may block it.';
      }
    });
  }

  function data(el) {
    el.innerHTML = `<div class="settings"><section class="card" aria-labelledby="h-data"><h2 id="h-data" class="eyebrow">Data</h2>
      <div class="data-actions">
        <div><b>Backup</b><p class="muted small">Everything, including your setup and screenshots, as one JSON file.${D.isDesktop() ? ` Daybook also saves one by itself every day you use it, in ${D.esc(D.state.settings.autoBackupDir || 'Downloads\\Daybook backups')}, keeping the last 14.${D.state.settings.lastAutoBackup ? ` Last: ${D.esc(D.fmtLong(D.state.settings.lastAutoBackup))}.` : ''}` : ''}</p><button type="button" class="btn ghost" id="bk">Download backup</button></div>
        <div><b>Restore</b><p class="muted small">Replaces all current data with a backup file.</p><label class="btn ghost file">Choose backup…<input type="file" id="rs" accept=".json,application/json" class="sr"></label></div>
        <div><b>Work log CSV</b><p class="muted small">For Excel or Sheets, one column per field.</p><button type="button" class="btn ghost" id="csv">Export CSV</button></div>
        <div><b>Sample data</b><p class="muted small">${D.hasSample() ? 'Sample entries are loaded.' : 'No sample data.'}</p>
          ${D.hasSample() ? '<button type="button" class="btn ghost" id="rmS">Remove sample data</button>' : '<button type="button" class="btn ghost" id="addS">Load sample data</button>'}</div>
        <div><b>Reset</b><p class="muted small">Deletes all entries, notes, snapshots and your setup. Setup starts again.</p><button type="button" class="btn ghost danger-text" id="reset">Delete everything</button></div>
        <div id="unRow" hidden></div>
      </div></section></div>`;
    uninstallRow(D.$('#unRow', el));
    D.$('#bk', el).onclick = async () => { await D.downloadBackup(); if (!D.isDesktop()) D.toast('Backup downloaded'); };
    D.$('#rs', el).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      if (!await D.confirm('Restore from this backup?', `All current data will be replaced by "${f.name}".`, { ok: 'Replace all' })) { e.target.value = ''; return; }
      try { D.editors.reset(); await D.importBackup(await D.readText(f)); D.toast('Backup restored'); } catch (err) { D.toast(err.message, 'err'); }
    };
    D.$('#csv', el).onclick = () => { D.download(`daybook-worklog-${D.today()}.csv`, '﻿' + D.entriesCSV(), 'text/csv'); D.toast('CSV exported'); };
    const rmS = D.$('#rmS', el); if (rmS) rmS.onclick = D.confirmRemoveSample;
    const addS = D.$('#addS', el); if (addS) addS.onclick = async () => { await D.seedSample(); D.toast('Sample data loaded'); };
    D.$('#reset', el).onclick = async () => {
      if (await D.confirm('Delete everything?', 'All entries, notes, snapshots and your setup will be removed from this browser. Download a backup first if you may need them.', { ok: 'Delete everything' })) { D.editors.reset(); await D.resetAll(); D.toast('All data deleted'); }
    };
  }

  // Desktop app only: the installed app can remove itself (Windows uninstaller, or macOS Trash).
  async function uninstallRow(row) {
    const native = window.__TAURI_INTERNALS__;
    if (!native || !native.invoke) return;
    let kind; try { kind = await native.invoke('uninstall_info'); } catch (e) { return; }
    const mac = /Mac/.test(navigator.platform);
    if (kind === 'portable') {
      row.innerHTML = `<b>Uninstall</b><p class="muted small">${mac ? 'This copy runs from the disk image. Drag Daybook to Applications to install it, or just eject the disk image.' : 'This is the portable app, so there is nothing to uninstall. Delete Daybook.exe to remove it.'}</p>`;
      row.hidden = false;
      return;
    }
    if (kind !== 'installed') return;
    row.innerHTML = `<b>Uninstall</b><p class="muted small">${mac ? 'Moves Daybook to the Trash and closes it.' : 'Removes Daybook from this computer and closes it.'}</p><button type="button" class="btn ghost danger-text" id="unBtn">Uninstall Daybook…</button>`;
    row.hidden = false;
    D.$('#unBtn', row).onclick = () => confirmUninstall(native, mac);
  }

  function confirmUninstall(native, mac) {
    const m = D.openModal(`
      <form method="dialog" class="modal-body confirm">
        <h2 id="modalTitle">Uninstall Daybook?</h2>
        <p>${mac ? 'Daybook closes and moves to the Trash.' : 'Daybook closes and is removed from this computer, with its shortcuts and its Apps list entry.'}</p>
        <p class="muted small">Your data stays unless you tick the box. Reinstall later and it is all still there.</p>
        <label class="fld check"><input type="checkbox" id="unData"><span>Also delete my data: entries, notes, snapshots and setup. This cannot be undone.</span></label>
        <div class="actions">
          <button type="button" class="btn ghost" id="unBk">Download backup</button>
          <span class="spacer"></span>
          <button type="button" class="btn ghost" data-a="no">Cancel</button>
          <button type="button" class="btn danger" id="unGo">Uninstall</button>
        </div>
      </form>`);
    D.$('#unBk', m).onclick = () => D.downloadBackup();
    D.$('[data-a="no"]', m).onclick = () => D.closeModal();
    const box = D.$('#unData', m), go = D.$('#unGo', m);
    box.onchange = () => { go.textContent = box.checked ? 'Uninstall and delete data' : 'Uninstall'; };
    go.onclick = async () => {
      go.disabled = true; go.textContent = 'Uninstalling…';
      try {
        if (box.checked) { D.editors.reset(); await D.resetAll(); }
        await native.invoke('uninstall', { deleteData: box.checked });
      } catch (e) {
        go.disabled = false; go.textContent = 'Uninstall';
        D.toast(String(e), 'err');
      }
    };
  }

  D.confirmRemoveSample = async () => {
    if (await D.confirm('Remove sample data?', 'Only sample entries, notes and snapshots are removed. Anything you added stays.', { ok: 'Remove' })) { await D.removeSample(); D.toast('Sample data removed'); }
  };
})(window.D);
