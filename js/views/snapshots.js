/* Productivity Snapshot: screenshot + manually confirmed figures.
   Nothing is saved until the user presses Confirm. Figures are kept as
   reported and never merged into work-log totals. */
(function (D) {
  const { esc } = D;
  D.views = D.views || {};
  let draft = null; // { id?, image(Blob), imageName, from, to, metrics:[{name,value,unit}], suggestions:[] }
  const urls = new Map();
  const imgURL = blob => { if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob); };

  D.parseOcrLine = line => {
    const m = line.replace(/\s+/g, ' ').trim().match(/^(.*?[A-Za-z].*?)[\s:=-]+(-?\d[\d,]*(?:\.\d+)?|\d{1,2}:\d{2}(?::\d{2})?)\s*(%|[A-Za-z]{1,6})?\.?$/);
    if (!m) return null;
    return { name: m[1].replace(/[:\-–|]+$/, '').trim(), value: m[2].replace(/,/g, ''), unit: m[3] || '' };
  };

  function newDraft() {
    const t = D.today();
    return { image: null, imageName: '', from: t, to: t,
      metrics: D.state.settings.snapshotMetrics.map(m => ({ name: m.name, value: '', unit: m.unit })), suggestions: [] };
  }

  function editor(root) {
    const S = D.state, names = S.settings.snapshotMetrics;
    root.innerHTML = `
      <header class="page-head">
        <div><h1 class="display">${draft.id ? 'Edit snapshot' : 'New snapshot'}</h1>
        <p class="sub">Values stay editable until you confirm. Nothing is saved before that.</p></div>
        <div class="head-actions"><button type="button" class="btn ghost" id="snCancel">Cancel</button>
        <button type="button" class="btn primary" id="snConfirm">Confirm and save</button></div>
      </header>
      <div class="snap-editor">
        <section class="card snap-image" aria-label="Screenshot">
          ${draft.image ? `<img src="${imgURL(draft.image)}" alt="Uploaded productivity screenshot ${esc(draft.imageName)}">
            <div class="row"><span class="muted small">${esc(draft.imageName)}</span><label class="btn ghost small file">Replace<input type="file" id="snFile" accept="image/png,image/jpeg" class="sr"></label></div>`
          : `<label class="drop" id="snDrop"><input type="file" id="snFile" accept="image/png,image/jpeg" class="sr">
              <b>Choose a PNG or JPG</b><span>or drop the screenshot here</span></label>`}
          <p class="err" id="snImgErr" role="alert"></p>
        </section>
        <section class="card snap-fields" aria-label="Reported figures">
          <fieldset class="grid2"><legend class="eyebrow">Reporting period</legend>
            <label class="fld"><span>From</span><input type="date" id="snFrom" value="${esc(draft.from)}"></label>
            <label class="fld"><span>To</span><input type="date" id="snTo" value="${esc(draft.to)}"></label>
            <p class="hint wide" id="snScope">${draft.from === draft.to ? 'Single day: these figures will also show on that calendar day.' : 'Period: shown with its dates as reported. Not placed on calendar days.'}</p>
          </fieldset>
          <div class="eyebrow-row"><h2 class="eyebrow">Metrics as displayed</h2>
            <button type="button" class="btn ghost small" id="snOcr" ${draft.image && window.OCR && window.OCR.available ? '' : 'disabled'}>Suggest from image (OCR)</button></div>
          <p class="hint">${window.OCR && window.OCR.available ? 'OCR runs on this device. Suggestions are never applied without your click.' : 'OCR is not available in this browser. Enter values by hand.'}</p>
          <div id="snSug"></div>
          <datalist id="snNames">${names.map(n => `<option value="${esc(n.name)}">`).join('')}</datalist>
          <table class="metric-table"><thead><tr><th scope="col">Metric</th><th scope="col">Value</th><th scope="col">Unit</th><th><span class="sr">Remove</span></th></tr></thead>
          <tbody>${draft.metrics.map((m, i) => `<tr>
            <td><input aria-label="Metric ${i + 1} name" list="snNames" data-i="${i}" data-k="name" value="${esc(m.name)}"></td>
            <td><input aria-label="Metric ${i + 1} value" data-i="${i}" data-k="value" value="${esc(m.value)}" inputmode="decimal"></td>
            <td><input aria-label="Metric ${i + 1} unit" data-i="${i}" data-k="unit" value="${esc(m.unit)}" class="unit-in"></td>
            <td><button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove metric ${i + 1}">Remove</button></td></tr>`).join('')}</tbody></table>
          <button type="button" class="btn ghost small" id="snAddRow">Add metric</button>
          <p class="err" id="snErr" role="alert"></p>
        </section>
      </div>`;

    const rerender = () => editor(root);
    const fileIn = D.$('#snFile', root);
    const takeFile = f => {
      const err = D.$('#snImgErr', root);
      if (!f) return;
      if (!/^image\/(png|jpeg)$/.test(f.type)) { err.textContent = 'Use a PNG or JPG image.'; return; }
      if (f.size > 15 * 1024 * 1024) { err.textContent = 'That image is over 15 MB.'; return; }
      draft.image = f; draft.imageName = f.name; draft.suggestions = []; rerender();
    };
    fileIn.addEventListener('change', () => takeFile(fileIn.files[0]));
    const drop = D.$('#snDrop', root);
    if (drop) {
      drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', e => { e.preventDefault(); takeFile(e.dataTransfer.files[0]); });
    }
    const scope = () => { D.$('#snScope', root).textContent = draft.from === draft.to ? 'Single day: these figures will also show on that calendar day.' : 'Period: shown with its dates as reported. Not placed on calendar days.'; };
    D.$('#snFrom', root).addEventListener('change', e => { draft.from = e.target.value; scope(); });
    D.$('#snTo', root).addEventListener('change', e => { draft.to = e.target.value; scope(); });
    D.$$('[data-k]', root).forEach(inp => inp.addEventListener('input', () => { draft.metrics[+inp.dataset.i][inp.dataset.k] = inp.value; }));
    D.$$('[data-rm]', root).forEach(b => b.addEventListener('click', () => { draft.metrics.splice(+b.dataset.rm, 1); rerender(); }));
    D.$('#snAddRow', root).addEventListener('click', () => { draft.metrics.push({ name: '', value: '', unit: '' }); rerender(); const ins = D.$$('[data-k=name]', root); ins[ins.length - 1].focus(); });
    D.$('#snCancel', root).addEventListener('click', async () => {
      if (draft.image || draft.metrics.some(m => m.value)) { if (!await D.confirm('Discard this snapshot?', 'The image and values have not been saved.', { ok: 'Discard' })) return; }
      draft = null; D.render();
    });

    const sugEl = D.$('#snSug', root);
    const drawSug = () => {
      if (!draft.suggestions.length) { sugEl.innerHTML = ''; return; }
      sugEl.innerHTML = `<div class="sug"><div class="eyebrow-row"><h3 class="eyebrow">OCR suggestions</h3><button type="button" class="btn ghost small" id="sugAll">Use all</button></div>
        <ul role="list">${draft.suggestions.map((s, i) => `<li><span>${esc(s.name)} <b>${esc(s.value)} ${esc(s.unit)}</b>${s.conf != null && s.conf < 70 ? ' <span class="tag warn">low confidence</span>' : ''}</span>
          <button type="button" class="btn ghost small" data-use="${i}">Use</button></li>`).join('')}</ul></div>`;
      const use = s => {
        const hit = draft.metrics.find(m => m.name.trim().toLowerCase() === s.name.toLowerCase());
        if (hit) { hit.value = s.value; if (s.unit) hit.unit = s.unit; }
        else { const blank = draft.metrics.find(m => !m.name && !m.value); if (blank) Object.assign(blank, { name: s.name, value: s.value, unit: s.unit }); else draft.metrics.push({ name: s.name, value: s.value, unit: s.unit }); }
      };
      D.$$('[data-use]', sugEl).forEach(b => b.addEventListener('click', () => { use(draft.suggestions[+b.dataset.use]); rerender(); }));
      D.$('#sugAll', sugEl).addEventListener('click', () => { draft.suggestions.forEach(use); rerender(); });
    };
    drawSug();
    const ocrBtn = D.$('#snOcr', root);
    ocrBtn.addEventListener('click', async () => {
      ocrBtn.disabled = true; ocrBtn.textContent = 'Reading image…';
      await new Promise(r => setTimeout(r, 30)); // let the label paint before OCR blocks the thread
      try {
        const res = await window.OCR.recognize(draft.image);
        draft.suggestions = res.lines.map(l => { const p = D.parseOcrLine(l.text); return p && { ...p, conf: l.confidence }; }).filter(Boolean);
        if (!draft.suggestions.length) D.toast('No metric-looking lines found. Enter values by hand.', 'err');
      } catch (e) { console.error(e); D.toast('OCR failed: ' + e.message + '. Enter values by hand.', 'err'); }
      ocrBtn.disabled = false; ocrBtn.textContent = 'Suggest from image (OCR)';
      drawSug();
    });

    D.$('#snConfirm', root).addEventListener('click', async () => {
      const err = D.$('#snErr', root);
      const metrics = draft.metrics.map(m => ({ name: m.name.trim(), value: String(m.value).trim(), unit: m.unit.trim() })).filter(m => m.name || m.value);
      if (!draft.image) { err.textContent = 'Add the screenshot first.'; return; }
      if (!D.isValidYmd(draft.from) || !D.isValidYmd(draft.to)) { err.textContent = 'Set the reporting dates.'; return; }
      if (draft.from > draft.to) { err.textContent = 'The period starts after it ends.'; return; }
      const bad = metrics.find(m => !m.name || !m.value);
      if (bad) { err.textContent = 'Each metric needs a name and a value. Remove rows you do not need.'; return; }
      if (!metrics.length) { err.textContent = 'Record at least one metric.'; return; }
      await D.saveSnapshot({ id: draft.id, sample: draft.sample, createdAt: draft.createdAt, image: draft.image, imageName: draft.imageName, from: draft.from, to: draft.to, metrics });
      draft = null; D.toast('Snapshot confirmed and saved'); D.render();
    });
  }

  D.views.snapshots = function (root) {
    if (draft) return editor(root);
    const list = [...D.state.snapshots].sort((a, b) => b.from.localeCompare(a.from));
    root.innerHTML = `
      <header class="page-head">
        <div><h1 class="display">Snapshots</h1><p class="sub">AWS WorkSpaces productivity screenshots, with the figures you confirmed.</p></div>
        <div class="head-actions"><button type="button" class="btn primary" id="snNew">New snapshot</button></div>
      </header>
      ${list.length ? `<div class="snap-list">${list.map(s => `
        <article class="card snap-card">
          ${s.image ? `<img src="${imgURL(s.image)}" alt="Screenshot for ${esc(D.fmtRange(s.from, s.to))}">` : ''}
          <div class="snap-meta">
            <h2 class="display-s">${esc(D.fmtRange(s.from, s.to))}</h2>
            <p class="sub">${s.from === s.to ? 'Single day · on the calendar' : 'Reporting period · kept as reported'}</p>
            ${s.metrics.map(m => `<div class="rep-row"><span>${esc(m.name)}</span><b>${esc(m.value)} ${esc(m.unit)}</b></div>`).join('')}
            <div class="row"><button type="button" class="btn ghost small" data-edit-s="${s.id}">Edit</button>
            <button type="button" class="btn ghost small danger-text" data-del-s="${s.id}">Delete</button></div>
          </div>
        </article>`).join('')}</div>`
      : D.empty('No snapshots yet', 'Upload a productivity screenshot, check the figures, then confirm. They show beside your work-log totals without changing them.', '<button type="button" class="btn primary" data-new>New snapshot</button>')}`;
    const start = () => { draft = newDraft(); D.render(); };
    D.$('#snNew', root).addEventListener('click', start);
    const n = D.$('[data-new]', root); if (n) n.addEventListener('click', start);
    D.$$('[data-edit-s]', root).forEach(b => b.addEventListener('click', () => {
      const s = D.state.snapshots.find(x => x.id === b.dataset.editS);
      draft = { ...structuredClone({ ...s, image: null }), image: s.image, suggestions: [] }; D.render();
    }));
    D.$$('[data-del-s]', root).forEach(b => b.addEventListener('click', async () => {
      if (await D.confirm('Delete this snapshot?', 'The screenshot and its confirmed figures will be removed.')) { await D.deleteSnapshot(b.dataset.delS); D.toast('Snapshot deleted'); }
    }));
  };
})(window.D);
