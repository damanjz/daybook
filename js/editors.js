/* Shared customisation editors (list + edit panel), used by the first-run
   wizard and by Settings. Each editor renders into an element and re-renders
   itself after saving. Nothing here computes KPIs: that is D.kpiValue(). */
(function (D) {
  const { esc } = D;
  const E = D.editors = {};
  const sel = { types: null, fields: null, kpis: null };   // which item each editor has open
  let statusDraft = null, bdDraft = null;   // unsaved rows, kept out of the live config
  E.reset = () => { sel.types = sel.fields = sel.kpis = null; statusDraft = bdDraft = null; };

  const kindLabel = k => (D.FIELD_KINDS[k] || { label: k }).label;
  const colorSwatches = (cur, name) => `<div class="swatches" role="radiogroup" aria-label="Colour">${D.TYPE_COLORS.map(c =>
    `<label class="swatch" style="--c:${c}"><input type="radio" name="${name}" value="${c}" ${c.toLowerCase() === String(cur).toLowerCase() ? 'checked' : ''}><span class="sr">${c}</span></label>`).join('')}
    <label class="swatch custom" title="Any colour"><input type="color" name="${name}Custom" value="${esc(cur || '#2338d9')}"><span class="sr">Custom colour</span></label></div>`;
  const readColor = (form, name) => { const r = form.querySelector(`input[name="${name}"]:checked`); return r ? r.value : form[name + 'Custom'].value; };
  const shell = (listHtml, panelHtml, opts = {}) => `<div class="ed ${opts.wide ? 'ed-wide' : ''}"><div class="ed-list card">${listHtml}</div><div class="ed-panel card" aria-live="polite">${panelHtml}</div></div>`;
  const moveBtns = (id, i, n, attr) => `<span class="mv"><button type="button" class="icon-btn" data-${attr}-up="${esc(id)}" ${i === 0 ? 'disabled' : ''} aria-label="Move up"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" class="icon-btn" data-${attr}-down="${esc(id)}" ${i === n - 1 ? 'disabled' : ''} aria-label="Move down"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></span>`;

  /* ================= work types ================= */
  E.types = function (el) {
    const S = D.state, list = S.types;
    if (sel.types && sel.types !== 'new' && !list.some(t => t.id === sel.types)) sel.types = null;
    const cur = sel.types === 'new' ? { name: '', color: D.TYPE_COLORS[list.length % D.TYPE_COLORS.length], fields: [] } : list.find(t => t.id === sel.types);
    const counts = D.countByType(S.entries);
    el.innerHTML = shell(`
      <div class="ed-head"><h3 class="eyebrow">Work types · ${list.length}</h3><button type="button" class="btn primary small" data-new>+ New type</button></div>
      <ul class="ed-rows" role="list">${list.map((t, i) => `<li class="${t.id === sel.types ? 'on' : ''}">
        ${moveBtns(t.id, i, list.length, 't')}
        <button type="button" class="ed-row" data-open="${esc(t.id)}"><span class="dot" style="--c:${esc(t.color)}"></span><b>${esc(t.name)}</b>
        <span class="muted small">${t.fields.length} ${t.fields.length === 1 ? 'field' : 'fields'} · ${counts[t.id] || 0} entries</span></button></li>`).join('')}</ul>`,
      cur ? `<form class="ed-form" novalidate>
        <h3 class="eyebrow">${sel.types === 'new' ? 'New work type' : 'Edit work type'}</h3>
        <label class="fld"><span>Name</span><input name="name" value="${esc(cur.name)}" placeholder="for example Code review, Client call" autofocus></label>
        <div class="fld"><span>Colour</span>${colorSwatches(cur.color, 'color')}</div>
        <fieldset class="fld"><legend>Fields on this type <small>tick to use · order follows the Fields list</small></legend>
          <div class="checks-col">${S.config.fields.map(f => `<label class="fld check"><input type="checkbox" name="f" value="${esc(f.id)}" ${cur.fields.includes(f.id) ? 'checked' : ''}><span>${esc(f.name)} <small>${esc(kindLabel(f.kind))}</small></span></label>`).join('') || '<p class="hint">No fields yet.</p>'}</div>
          <div class="inline-new"><input name="newField" placeholder="New field name"><select name="newKind">${Object.entries(D.FIELD_KINDS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select><button type="button" class="btn ghost small" data-addfield>Add field</button></div>
        </fieldset>
        <p class="err" role="alert"></p>
        <div class="actions">${sel.types !== 'new' ? '<button type="button" class="btn ghost danger-text" data-del>Delete</button>' : ''}<span class="spacer"></span><button type="button" class="btn ghost" data-cancel>Close</button><button type="submit" class="btn primary">Save type</button></div>
      </form>` : `<div class="ed-empty"><p class="empty-title">Pick a type to edit</p><p class="muted">Types are the kinds of work you log. Each has its own colour and fields.</p></div>`);

    const rerender = () => E.types(el);
    el.querySelector('[data-new]').onclick = () => { sel.types = 'new'; rerender(); };
    el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { sel.types = b.dataset.open; rerender(); });
    const move = async (id, dir) => { const arr = S.types.slice(), i = arr.findIndex(t => t.id === id), j = i + dir; [arr[i], arr[j]] = [arr[j], arr[i]];
      for (let n = 0; n < arr.length; n++) if (arr[n].order !== n) await D.db.put('types', Object.assign(arr[n], { order: n })); S.types.sort((a, b) => a.order - b.order); D.emit('types'); rerender(); };
    el.querySelectorAll('[data-t-up]').forEach(b => b.onclick = () => move(b.dataset.tUp, -1));
    el.querySelectorAll('[data-t-down]').forEach(b => b.onclick = () => move(b.dataset.tDown, 1));
    const form = el.querySelector('.ed-form'); if (!form) return;
    const err = form.querySelector('.err');
    form.querySelector('[data-cancel]').onclick = () => { sel.types = null; rerender(); };
    form.querySelector('[data-addfield]').onclick = async () => {
      const name = form.newField.value.trim(); if (!name) { form.newField.focus(); return; }
      if (S.config.fields.some(f => f.name.toLowerCase() === name.toLowerCase())) { err.textContent = 'A field with that name exists. Tick it above.'; return; }
      const checked = D.$$('input[name=f]:checked', form).map(c => c.value);
      const f = await D.saveField({ name, kind: form.newKind.value, options: [] });
      cur.fields = [...checked, f.id]; cur.name = form.name.value; cur.color = readColor(form, 'color');
      if (sel.types === 'new') rerender(); else { await D.saveType({ ...list.find(t => t.id === sel.types), name: cur.name || D.type(sel.types).name, color: cur.color, fields: cur.fields }); rerender(); }
      D.toast(`Added field ${name}`);
    };
    const del = form.querySelector('[data-del]');
    if (del) del.onclick = async () => {
      const t = D.type(sel.types);
      if (!await D.confirm(`Delete "${t.name}"?`, 'Only possible when no entries use it.')) return;
      try { await D.deleteType(t.id); sel.types = null; rerender(); D.toast('Type deleted'); } catch (e) { err.textContent = e.message; }
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      const name = form.name.value.trim();
      if (!name) { err.textContent = 'Give the type a name.'; form.name.focus(); return; }
      if (S.types.some(t => t.id !== sel.types && t.name.toLowerCase() === name.toLowerCase())) { err.textContent = 'Another type has that name.'; return; }
      const picked = new Set(D.$$('input[name=f]:checked', form).map(c => c.value));
      const fields = S.config.fields.map(f => f.id).filter(id => picked.has(id));
      const base = sel.types === 'new' ? {} : list.find(t => t.id === sel.types);
      const saved = { ...base, name, color: readColor(form, 'color'), fields };
      await D.saveType(saved); sel.types = saved.id; rerender(); D.toast('Type saved');
    };
  };

  /* ================= fields ================= */
  E.fields = function (el) {
    const S = D.state, list = S.config.fields;
    const BASE = ['date', 'type', 'title', 'status', 'notes'];
    const baseKey = String(sel.fields || '').startsWith('base:') ? sel.fields.slice(5) : null;
    if (sel.fields && sel.fields !== 'new' && !baseKey && !list.some(f => f.id === sel.fields)) sel.fields = null;
    const cur = sel.fields === 'new' ? { name: '', kind: 'text', unit: '', options: [], required: false } : list.find(f => f.id === sel.fields);
    const usage = cur && sel.fields !== 'new' ? D.fieldUsage(cur.id) : { types: [], kpis: [], entries: 0 };
    el.innerHTML = shell(`
      <div class="ed-head"><h3 class="eyebrow">Fields · ${list.length}</h3><button type="button" class="btn primary small" data-new>+ New field</button></div>
      <ul class="ed-rows" role="list">${list.map((f, i) => { const u = S.types.filter(t => t.fields.includes(f.id)); return `<li class="${f.id === sel.fields ? 'on' : ''}">
        ${moveBtns(f.id, i, list.length, 'f')}
        <button type="button" class="ed-row" data-open="${esc(f.id)}"><b>${esc(f.name)}</b>
        <span class="muted small">${esc([kindLabel(f.kind), f.unit, f.options && f.options.length ? f.options.length + ' options' : '', f.required ? 'required' : '', u.length ? 'on ' + u.map(t => t.name).join(' and ') : 'not used'].filter(Boolean).join(', '))}</span></button></li>`; }).join('') || '<li class="muted small" style="padding:10px 0">No fields yet. Add one for anything you want to record or count.</li>'}</ul>
      ${baseRows(BASE, sel.fields)}`,
      baseKey ? basePanel(BASE, baseKey) : cur ? `<form class="ed-form" novalidate>
        <h3 class="eyebrow">${sel.fields === 'new' ? 'New field' : 'Edit field'}</h3>
        <label class="fld"><span>Name</span><input name="name" value="${esc(cur.name)}" placeholder="for example Client, Pages, Hours on call" autofocus></label>
        <label class="fld"><span>Kind</span><select name="kind">${Object.entries(D.FIELD_KINDS).map(([k, v]) => `<option value="${k}" ${k === cur.kind ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
          ${usage.entries ? `<small class="hint">${usage.entries} entries have a value. Changing the kind keeps them, but values that no longer fit may show oddly.</small>` : ''}</label>
        <label class="fld" data-k="number"><span>Unit <small>shown after numbers, for example pages, USD, %</small></span><input name="unit" value="${esc(cur.unit || '')}"></label>
        <label class="fld" data-k="options"><span>Options <small>one per line</small></span><textarea name="options" rows="5">${esc((cur.options || []).join('\n'))}</textarea></label>
        <label class="fld check"><input type="checkbox" name="required" ${cur.required ? 'checked' : ''}><span>Required when it shows on an entry</span></label>
        <label class="fld" data-k="showif"><span>Show only when <small>optional</small></span><select name="showIf"><option value="">Always show</option>${list.filter(f => f.kind === 'bool' && f.id !== cur.id).map(f => `<option value="${esc(f.id)}" ${cur.showIf === f.id ? 'selected' : ''}>${esc(f.name)} is ticked</option>`).join('')}</select></label>
        <fieldset class="fld"><legend>Use on these types</legend><div class="checks-col">${S.types.map(t => `<label class="fld check"><input type="checkbox" name="t" value="${esc(t.id)}" ${t.fields.includes(cur.id) ? 'checked' : ''}><span><span class="dot" style="--c:${esc(t.color)}"></span>${esc(t.name)}</span></label>`).join('')}</div></fieldset>
        ${usage.kpis.length ? `<p class="hint">Used by KPI${usage.kpis.length > 1 ? 's' : ''}: ${esc(usage.kpis.map(k => k.name).join(', '))}</p>` : ''}
        <p class="err" role="alert"></p>
        <div class="actions">${sel.fields !== 'new' ? '<button type="button" class="btn ghost danger-text" data-del>Delete</button>' : ''}<span class="spacer"></span><button type="button" class="btn ghost" data-cancel>Close</button><button type="submit" class="btn primary">Save field</button></div>
      </form>` : `<div class="ed-empty"><p class="empty-title">Pick a field to edit</p><p class="muted">Fields are what you record on an entry: a client, a count, a yes/no, a list of choices. Number and duration fields can be added up in KPIs.</p></div>`);

    const rerender = () => E.fields(el);
    el.querySelector('[data-new]').onclick = () => { sel.fields = 'new'; rerender(); };
    el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { sel.fields = b.dataset.open; rerender(); });
    const move = async (id, dir) => { const arr = list.slice(), i = arr.findIndex(f => f.id === id), j = i + dir; [arr[i], arr[j]] = [arr[j], arr[i]]; await D.saveConfig({ fields: arr }); rerender(); };
    el.querySelectorAll('[data-f-up]').forEach(b => b.onclick = () => move(b.dataset.fUp, -1));
    el.querySelectorAll('[data-f-down]').forEach(b => b.onclick = () => move(b.dataset.fDown, 1));
    if (baseKey) return bindBase(el, list, BASE, baseKey, rerender);
    const form = el.querySelector('.ed-form'); if (!form) return;
    const err = form.querySelector('.err');
    const sync = () => {
      const k = form.kind.value;
      form.querySelector('[data-k=number]').hidden = k !== 'number';
      form.querySelector('[data-k=options]').hidden = !(D.FIELD_KINDS[k] || {}).options;
      form.querySelector('[data-k=showif]').hidden = k === 'bool';
    };
    form.kind.onchange = sync; sync();
    form.querySelector('[data-cancel]').onclick = () => { sel.fields = null; rerender(); };
    const del = form.querySelector('[data-del]');
    if (del) del.onclick = async () => {
      const u = D.fieldUsage(cur.id);
      if (!await D.confirm(`Delete "${cur.name}"?`, `It will be removed from ${u.types.length} type${u.types.length === 1 ? '' : 's'}.${u.entries ? ` ${u.entries} entries keep their stored value, but it will no longer show.` : ''}`)) return;
      try { await D.deleteField(cur.id); sel.fields = null; rerender(); D.toast('Field deleted'); } catch (e) { err.textContent = e.message; }
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      const name = form.name.value.trim(), kind = form.kind.value;
      if (!name) { err.textContent = 'Give the field a name.'; form.name.focus(); return; }
      if (['title', 'date', 'type', 'status', 'notes'].some(k => k === name.toLowerCase() || D.label(k).toLowerCase() === name.toLowerCase())) { err.textContent = `"${name}" is already on every entry.`; return; }
      if (list.some(f => f.id !== cur.id && f.name.toLowerCase() === name.toLowerCase())) { err.textContent = 'Another field has that name.'; return; }
      const options = [...new Set(form.options.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean))];
      if (D.FIELD_KINDS[kind].options && !options.length) { err.textContent = 'Add at least one option, one per line.'; form.options.focus(); return; }
      const saved = await D.saveField({ ...(sel.fields === 'new' ? {} : cur), name, kind, unit: kind === 'number' ? form.unit.value.trim() : '',
        options: D.FIELD_KINDS[kind].options ? options : [], required: form.required.checked, showIf: kind === 'bool' ? '' : form.showIf.value });
      const want = new Set(D.$$('input[name=t]:checked', form).map(c => c.value));
      for (const t of S.types) {
        const has = t.fields.includes(saved.id);
        if (want.has(t.id) && !has) await D.saveType({ ...t, fields: [...t.fields, saved.id] });
        if (!want.has(t.id) && has) await D.saveType({ ...t, fields: t.fields.filter(x => x !== saved.id) });
      }
      sel.fields = saved.id; rerender(); D.toast('Field saved');
    };
  };

  // Date, work type, title, status and notes are on every entry. They cannot be removed, only renamed,
  // so a team can use its own words ("Task", "Ticket", "Job"). Listed under the custom fields.
  const BASE_ABOUT = { date: 'Date', type: 'Pick from your work types', title: 'Short text, required', status: 'Pick from your statuses', notes: 'Long text' };
  function baseRows(keys, on) {
    return `<div class="ed-head ed-sub"><h3 class="eyebrow">On every entry</h3></div>
      <ul class="ed-rows" role="list">${keys.map(k => { const renamed = D.label(k) !== D.BASE_LABELS[k]; return `<li class="${on === 'base:' + k ? 'on' : ''}"><span class="mv" aria-hidden="true"></span>
        <button type="button" class="ed-row" data-open="base:${k}"><b>${esc(D.label(k))}</b><span class="muted small">${esc([BASE_ABOUT[k], renamed ? 'renamed from ' + D.BASE_LABELS[k] : ''].filter(Boolean).join(', '))}</span></button></li>`; }).join('')}</ul>`;
  }
  function basePanel(keys, k) {
    const isTitle = k === 'title', renamed = D.label(k) !== D.BASE_LABELS[k] || (isTitle && D.label('titleHint') !== D.BASE_LABELS.titleHint);
    return `<form class="ed-form" novalidate>
        <h3 class="eyebrow">Rename "${esc(D.BASE_LABELS[k])}"</h3>
        <p class="hint">Every entry has this, so it cannot be removed. Give it the name your team uses. The new name shows on the entry form, the work log, KPI conditions and CSV exports.</p>
        <label class="fld"><span>Name</span><input name="name" maxlength="30" value="${esc(D.label(k))}" placeholder="${esc(D.BASE_LABELS[k])}" autofocus></label>
        ${isTitle ? `<label class="fld"><span>Example text <small>shown in the empty box</small></span><input name="hint" maxlength="80" value="${esc(D.label('titleHint'))}" placeholder="${esc(D.BASE_LABELS.titleHint)}"></label>` : ''}
        <p class="err" role="alert"></p>
        <div class="actions">${renamed ? '<button type="button" class="btn ghost" data-reset>Use the original name</button>' : ''}<span class="spacer"></span><button type="button" class="btn ghost" data-cancel>Close</button><button type="submit" class="btn primary">Save name</button></div>
      </form>`;
  }
  function bindBase(el, list, keys, k, rerender) {
    const isTitle = k === 'title', form = el.querySelector('.ed-form'), err = form.querySelector('.err');
    const save = async patch => {
      const labels = { ...D.state.config.labels, ...patch };
      Object.keys(labels).forEach(x => { if (!labels[x] || labels[x] === D.BASE_LABELS[x]) delete labels[x]; });
      await D.saveConfig({ labels }); rerender(); D.toast('Name saved');
    };
    form.querySelector('[data-cancel]').onclick = () => { sel.fields = null; rerender(); };
    const reset = form.querySelector('[data-reset]');
    if (reset) reset.onclick = () => save(isTitle ? { [k]: '', titleHint: '' } : { [k]: '' });
    form.onsubmit = async ev => {
      ev.preventDefault();
      const name = form.name.value.trim() || D.BASE_LABELS[k], lower = name.toLowerCase();
      if (keys.some(o => o !== k && D.label(o).toLowerCase() === lower)) { err.textContent = `"${name}" is already the name of another part of the entry.`; return; }
      if (list.some(f => f.name.toLowerCase() === lower)) { err.textContent = `"${name}" is already a field. Pick another name.`; return; }
      await save(isTitle ? { [k]: name, titleHint: form.hint.value.trim() } : { [k]: name });
    };
  }

  /* ================= statuses ================= */
  E.statuses = function (el) {
    const st = statusDraft || D.state.config.statuses;
    el.innerHTML = `<form class="card ed-form" novalidate>
      <h3 class="eyebrow">Statuses</h3>
      <p class="hint">Tick <b>Done</b> on the statuses that mean finished. KPIs can count only finished work.</p>
      <ul class="status-rows" role="list">${st.map((s, i) => `<li><input name="sn" value="${esc(s.name)}" aria-label="Status ${i + 1} name"><label class="fld check"><input type="checkbox" name="sd" ${s.done ? 'checked' : ''}><span>Done</span></label><button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove status ${esc(s.name)}">Remove</button></li>`).join('')}</ul>
      <button type="button" class="btn ghost small" data-add>+ Add status</button>
      <p class="err" role="alert"></p>
      <div class="actions"><span class="spacer"></span><button type="submit" class="btn primary">Save statuses</button></div></form>`;
    const form = el.querySelector('form'), err = form.querySelector('.err');
    const read = () => D.$$('.status-rows li', form).map(li => ({ name: li.querySelector('[name=sn]').value.trim(), done: li.querySelector('[name=sd]').checked }));
    form.querySelector('[data-add]').onclick = () => { statusDraft = [...read(), { name: '', done: false }]; E.statuses(el); D.$$('[name=sn]', el).pop().focus(); };
    form.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const r = read(); r.splice(+b.dataset.rm, 1); statusDraft = r; E.statuses(el); });
    form.onsubmit = async ev => {
      ev.preventDefault();
      const next = read();
      if (!next.length || next.some(s => !s.name)) { err.textContent = 'Every status needs a name.'; return; }
      if (new Set(next.map(s => s.name.toLowerCase())).size !== next.length) { err.textContent = 'Two statuses have the same name.'; return; }
      if (!next.some(s => s.done)) { err.textContent = 'Mark at least one status as Done.'; return; }
      // a renamed status (same position) carries its entries with it
      const saved = (await D.db.all('kv')).find(r => r.key === 'config').value.statuses;
      const renames = saved.map((s, i) => next[i] && next[i].name !== s.name && !next.some(n => n.name === s.name) ? [s.name, next[i].name] : null).filter(Boolean);
      for (const [from, to] of renames) for (const e of D.state.entries.filter(e => e.status === from)) { e.status = to; await D.db.put('entries', e); }
      statusDraft = null; await D.saveConfig({ statuses: next }); D.toast('Statuses saved');
    };
  };

  /* ================= KPIs ================= */
  const OPS_FOR = kind => kind === 'number' || kind === 'duration' ? ['gte', 'lte', 'gt', 'lt', 'is', 'set', 'unset']
    : kind === 'bool' ? ['is'] : kind === 'text' || kind === 'longtext' || kind === 'list' ? ['contains', 'is', 'isnot', 'set', 'unset']
    : kind === 'choice' || kind === 'multi' || kind === 'type' || kind === 'status' ? ['is', 'isnot'] : ['set', 'unset'];
  const condKind = id => id === 'type' ? 'type' : id === 'status' ? 'status' : (D.field(id) || {}).kind;
  function valueControl(c, idx) {
    const kind = condKind(c.field);
    if (c.op === 'set' || c.op === 'unset') return '<span class="cond-v"></span>';
    const opt = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;
    if (kind === 'type') return `<select class="cond-v" data-ci="${idx}" aria-label="Value">${D.state.types.map(t => opt(t.id, t.name, c.value === t.id)).join('')}</select>`;
    if (kind === 'status') return `<select class="cond-v" data-ci="${idx}" aria-label="Value">${opt(D.DONE, 'any done status', c.value === D.DONE)}${D.statusNames().map(s => opt(s, s, c.value === s)).join('')}</select>`;
    if (kind === 'bool') return `<select class="cond-v" data-ci="${idx}" aria-label="Value">${opt('true', 'yes', c.value === true || c.value === 'true')}${opt('false', 'no', c.value === false || c.value === 'false')}</select>`;
    if (kind === 'choice' || kind === 'multi') return `<select class="cond-v" data-ci="${idx}" aria-label="Value">${(D.field(c.field).options || []).map(o => opt(o, o, c.value === o)).join('')}</select>`;
    return `<input class="cond-v" data-ci="${idx}" aria-label="Value" value="${esc(c.value ?? '')}" ${kind === 'number' || kind === 'duration' ? 'inputmode="decimal"' : ''}>`;
  }
  E.kpis = function (el) {
    const S = D.state, list = S.config.kpis;
    if (sel.kpis && sel.kpis !== 'new' && !list.some(k => k.id === sel.kpis)) sel.kpis = null;
    const blank = { name: '', agg: 'count', field: null, filters: [], match: 'all', unit: '', color: D.TYPE_COLORS[list.length % D.TYPE_COLORS.length], target: null, show: true };
    const cur = sel.kpis === 'new' ? blank : list.find(k => k.id === sel.kpis);
    const draft = cur ? structuredClone(cur) : null;
    const tgt = k => { const t = k.target; return t && t.value ? `${t.dir === 'atmost' ? 'at most' : 'at least'} ${D.fmtKpi(k, t.value)} / ${t.per === 'range' ? 'range' : t.per}` : 'None'; };
    const range = D.resolveRange();
    el.innerHTML = shell(`
      <div class="ed-head"><h3 class="eyebrow">Your KPIs · ${list.length}</h3><button type="button" class="btn primary small" data-new>+ New KPI</button></div>
      <table class="kpi-table"><thead><tr><th><span class="sr">Order</span></th><th>Name</th><th>Calculation</th><th>Target</th><th>Dashboard</th></tr></thead>
      <tbody>${list.map((k, i) => `<tr class="${k.id === sel.kpis ? 'on' : ''}">
        <td>${moveBtns(k.id, i, list.length, 'k')}</td>
        <td><button type="button" class="link-btn" data-open="${esc(k.id)}"><span class="dot" style="--c:${esc(k.color || '#3a3833')}"></span>${esc(k.name)}</button></td>
        <td class="muted">${esc(D.describeKpi(k))}</td><td class="muted">${esc(tgt(k))}</td>
        <td><label class="fld check"><input type="checkbox" data-show="${esc(k.id)}" ${k.show ? 'checked' : ''}><span class="sr">Show ${esc(k.name)} on the dashboard</span></label></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No KPIs yet. A KPI counts or adds up entries, for example "Pages drafted" or "Calls made".</td></tr>'}</tbody></table>`,
      draft ? `<form class="ed-form" novalidate>
        <h3 class="eyebrow">${sel.kpis === 'new' ? 'New KPI' : 'Edit KPI'}</h3>
        <label class="fld"><span>Name</span><input name="name" value="${esc(draft.name)}" placeholder="for example Assets delivered" autofocus></label>
        <div class="grid2">
          <label class="fld"><span>Calculate</span><select name="agg">${Object.entries(D.AGGS).map(([k, v]) => `<option value="${k}" ${draft.agg === k ? 'selected' : ''}>${esc(v)}${k === 'count' ? '' : '…'}</option>`).join('')}</select></label>
          <label class="fld" data-needs-field><span>Field</span><select name="field">${D.numericFields().map(f => `<option value="${esc(f.id)}" ${draft.field === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('') || '<option value="">Add a number or duration field first</option>'}</select></label>
        </div>
        <fieldset class="fld conds"><legend>Only count entries where <small>optional</small></legend>
          <div class="cond-rows"></div>
          <div class="row"><button type="button" class="btn ghost small" data-addc>+ Add condition</button>
          <label class="fld inline" data-match><span>Match</span><select name="match"><option value="all" ${draft.match !== 'any' ? 'selected' : ''}>all conditions</option><option value="any" ${draft.match === 'any' ? 'selected' : ''}>any condition</option></select></label></div>
        </fieldset>
        <div class="grid2">
          <label class="fld"><span>Unit shown <small>optional</small></span><input name="unit" value="${esc(draft.unit || '')}" placeholder="automatic"></label>
          <div class="fld"><span>Colour</span>${colorSwatches(draft.color, 'kcolor')}</div>
        </div>
        <fieldset class="fld"><legend>Target <small>optional</small></legend><div class="target-row">
          <select name="tdir" aria-label="Target direction"><option value="atleast" ${!draft.target || draft.target.dir !== 'atmost' ? 'selected' : ''}>At least</option><option value="atmost" ${draft.target && draft.target.dir === 'atmost' ? 'selected' : ''}>At most</option></select>
          <input name="tval" inputmode="decimal" aria-label="Target value" value="${esc(draft.target && draft.target.value || '')}" placeholder="none">
          <select name="tper" aria-label="Target period">${['day', 'week', 'month', 'range'].map(p => `<option value="${p}" ${(draft.target && draft.target.per || 'week') === p ? 'selected' : ''}>${p === 'range' ? 'for the shown range' : 'per ' + p}</option>`).join('')}</select>
        </div><small class="hint" data-dur-hint>Durations are in minutes.</small></fieldset>
        <label class="fld check"><input type="checkbox" name="show" ${draft.show ? 'checked' : ''}><span>Show on the dashboard</span></label>
        <div class="kpi-preview"><span class="muted small">${esc(range.label)}, from your data</span><b class="serif" data-prev></b><span class="muted small" data-desc></span></div>
        <p class="err" role="alert"></p>
        <div class="actions">${sel.kpis !== 'new' ? '<button type="button" class="btn ghost danger-text" data-del>Delete</button>' : ''}<span class="spacer"></span><button type="button" class="btn ghost" data-cancel>Close</button><button type="submit" class="btn primary">Save KPI</button></div>
      </form>` : `<div class="ed-empty"><p class="empty-title">Pick a KPI to edit</p><p class="muted">A KPI counts entries or adds up a number field, optionally only for some entries. Give it a target to track progress.</p></div>`, { wide: true });

    const rerender = () => E.kpis(el);
    el.querySelector('[data-new]').onclick = () => { sel.kpis = 'new'; rerender(); };
    el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { sel.kpis = b.dataset.open; rerender(); });
    el.querySelectorAll('[data-k-up]').forEach(b => b.onclick = async () => { await D.moveKpi(b.dataset.kUp, -1); rerender(); });
    el.querySelectorAll('[data-k-down]').forEach(b => b.onclick = async () => { await D.moveKpi(b.dataset.kDown, 1); rerender(); });
    el.querySelectorAll('[data-show]').forEach(c => c.onchange = async () => { await D.saveKpi({ ...D.kpi(c.dataset.show), show: c.checked }); });
    const form = el.querySelector('.ed-form'); if (!form) return;
    const err = form.querySelector('.err'), rows = form.querySelector('.cond-rows');
    const condFields = [{ id: 'type', name: D.label('type') }, { id: 'status', name: D.label('status') }, ...S.config.fields];
    const drawConds = () => {
      rows.innerHTML = draft.filters.map((c, i) => `<div class="cond">
        <select data-cf="${i}" aria-label="Condition ${i + 1} field">${condFields.map(f => `<option value="${esc(f.id)}" ${c.field === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
        <select data-co="${i}" aria-label="Condition ${i + 1} test">${OPS_FOR(condKind(c.field)).map(o => `<option value="${o}" ${c.op === o ? 'selected' : ''}>${esc(D.OPS[o])}</option>`).join('')}</select>
        ${valueControl(c, i)}
        <button type="button" class="icon-btn" data-cr="${i}" aria-label="Remove condition ${i + 1}">Remove</button></div>`).join('') || '<p class="hint">No conditions: every entry counts.</p>';
      form.querySelector('[data-match]').hidden = draft.filters.length < 2;
      rows.querySelectorAll('[data-cf]').forEach(s => s.onchange = () => { const c = draft.filters[+s.dataset.cf]; c.field = s.value; c.op = OPS_FOR(condKind(c.field))[0]; c.value = defaultValue(c); drawConds(); preview(); });
      rows.querySelectorAll('[data-co]').forEach(s => s.onchange = () => { draft.filters[+s.dataset.co].op = s.value; drawConds(); preview(); });
      rows.querySelectorAll('[data-ci]').forEach(s => s.oninput = s.onchange = () => { const c = draft.filters[+s.dataset.ci], k = condKind(c.field); c.value = k === 'bool' ? s.value === 'true' : s.value; preview(); });
      rows.querySelectorAll('[data-cr]').forEach(b => b.onclick = () => { draft.filters.splice(+b.dataset.cr, 1); drawConds(); preview(); });
    };
    const defaultValue = c => { const k = condKind(c.field); if (k === 'type') return (S.types[0] || {}).id; if (k === 'status') return D.DONE; if (k === 'bool') return true;
      if (k === 'choice' || k === 'multi') return (D.field(c.field).options || [])[0] || ''; return ''; };
    const readDraft = () => {
      draft.name = form.name.value.trim(); draft.agg = form.agg.value; draft.field = draft.agg === 'count' ? null : form.field.value || null;
      draft.match = form.match.value; draft.unit = form.unit.value.trim(); draft.color = readColor(form, 'kcolor'); draft.show = form.show.checked;
      const tv = form.tval.value.trim();
      draft.target = tv ? { value: Number(tv), per: form.tper.value, dir: form.tdir.value } : null;
      return draft;
    };
    const preview = () => {
      readDraft();
      form.querySelector('[data-needs-field]').hidden = draft.agg === 'count';
      form.querySelector('[data-dur-hint]').hidden = !D.kpiIsDuration(draft);
      const ok = draft.agg === 'count' || draft.field;
      const v = ok ? D.kpiValue(draft, D.inRange(S.entries, range.from, range.to)) : null;
      form.querySelector('[data-prev]').textContent = v ? `${D.fmtKpi(draft, v.value)} ${D.kpiUnit(draft)}`.trim() : 'No value yet';
      form.querySelector('[data-desc]').textContent = ok ? `${D.describeKpi(draft)}, ${v.n} matching ${v.n === 1 ? "entry" : "entries"}` : 'Pick a field to add up.';
    };
    form.querySelector('[data-addc]').onclick = () => { const c = { field: 'type', op: 'is' }; c.value = defaultValue(c); draft.filters.push(c); drawConds(); preview(); };
    form.addEventListener('input', preview); form.addEventListener('change', preview);
    drawConds(); preview();
    form.querySelector('[data-cancel]').onclick = () => { sel.kpis = null; rerender(); };
    const del = form.querySelector('[data-del]');
    if (del) del.onclick = async () => { if (!await D.confirm(`Delete "${cur.name}"?`, 'The KPI is removed from the dashboard. Your entries are not touched.')) return; await D.deleteKpi(cur.id); sel.kpis = null; rerender(); D.toast('KPI deleted'); };
    form.onsubmit = async ev => {
      ev.preventDefault(); readDraft();
      if (!draft.name) { err.textContent = 'Give the KPI a name.'; form.name.focus(); return; }
      if (draft.agg !== 'count' && !draft.field) { err.textContent = 'Pick the number or duration field to add up.'; return; }
      if (draft.target && !(draft.target.value > 0)) { err.textContent = 'The target must be a number above 0, or empty.'; form.tval.focus(); return; }
      if (draft.filters.some(c => (condKind(c.field) === 'number' || condKind(c.field) === 'duration') && !['set', 'unset'].includes(c.op) && !isFinite(Number(c.value)))) { err.textContent = 'Number conditions need a number.'; return; }
      const saved = await D.saveKpi(draft); sel.kpis = saved.id; rerender(); D.toast('KPI saved');
    };
  };

  /* ================= dashboard ================= */
  E.dashboard = function (el) {
    const cfg = D.state.config, choice = D.choiceFields();
    const rows = bdDraft || cfg.dashboard.breakdowns;
    el.innerHTML = `<form class="card ed-form" novalidate>
      <h3 class="eyebrow">Breakdowns on the overview</h3>
      <p class="hint">Group a KPI by any choice or yes/no field, for example assets by region or calls by segment.</p>
      <div class="bd-rows">${rows.map((b, i) => `<div class="cond">
        <select data-bk="${i}" aria-label="Breakdown ${i + 1} KPI"><option value="">Entries (count)</option>${cfg.kpis.map(k => `<option value="${esc(k.id)}" ${b.kpi === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
        <span>by</span>
        <select data-bf="${i}" aria-label="Breakdown ${i + 1} field">${choice.map(f => `<option value="${esc(f.id)}" ${b.field === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
        <button type="button" class="icon-btn" data-br="${i}">Remove</button></div>`).join('') || '<p class="hint">No breakdowns.</p>'}</div>
      ${choice.length ? '<button type="button" class="btn ghost small" data-add>+ Add breakdown</button>' : '<p class="hint">Add a choice or yes/no field first.</p>'}
      <div class="actions"><span class="spacer"></span><button type="submit" class="btn primary">Save</button></div></form>`;
    const form = el.querySelector('form');
    const read = () => D.$$('.bd-rows .cond', form).map(r => ({ kpi: r.querySelector('[data-bk]').value || null, field: r.querySelector('[data-bf]').value }));
    const add = form.querySelector('[data-add]');
    if (add) add.onclick = () => { bdDraft = [...read(), { kpi: (cfg.kpis[0] || {}).id || null, field: choice[0].id }]; E.dashboard(el); };
    form.querySelectorAll('[data-br]').forEach(b => b.onclick = () => { const r = read(); r.splice(+b.dataset.br, 1); bdDraft = r; E.dashboard(el); });
    form.onsubmit = async ev => { ev.preventDefault(); const b = read(); bdDraft = null; await D.saveConfig({ dashboard: { ...cfg.dashboard, breakdowns: b } }); D.toast('Dashboard saved'); };
  };
})(window.D);
