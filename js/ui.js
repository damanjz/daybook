/* Shared UI: toast, modal, confirm, range bar, chips. */
(function (D) {
  const { esc } = D;

  D.toast = (msg, kind) => {
    const t = D.$('#toast');
    t.textContent = msg; t.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(t._h); t._h = setTimeout(() => { t.className = 'toast'; }, 2600);
  };

  /* Modal: one <dialog>; content is replaced each time. Returns the dialog. */
  let lastFocus = null;
  D.openModal = (html, { wide = false, onClose } = {}) => {
    const m = D.$('#modal');
    lastFocus = document.activeElement;
    m.className = wide ? 'wide' : '';
    m.innerHTML = html;
    m._onClose = onClose;
    if (!m.open) m.showModal();
    const f = m.querySelector('[autofocus]') || m.querySelector('input,select,textarea,button');
    if (f) f.focus();
    return m;
  };
  D.closeModal = () => {
    const m = D.$('#modal');
    if (m.open) m.close();
  };
  document.addEventListener('DOMContentLoaded', () => {
    const m = D.$('#modal');
    m.addEventListener('close', () => {
      const cb = m._onClose; m._onClose = null; m.innerHTML = '';
      if (cb) cb();
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    });
    m.addEventListener('click', e => { if (e.target === m) D.closeModal(); });
  });

  D.confirm = (title, body, { ok = 'Delete', danger = true } = {}) => new Promise(res => {
    let answered = false;
    const m = D.openModal(`
      <form method="dialog" class="modal-body confirm">
        <h2 id="modalTitle">${esc(title)}</h2>
        <p>${esc(body)}</p>
        <div class="actions">
          <button type="button" class="btn ghost" data-a="no">Cancel</button>
          <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-a="yes" autofocus>${esc(ok)}</button>
        </div>
      </form>`, { onClose: () => { if (!answered) res(false); } });
    m.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => {
      answered = true; res(b.dataset.a === 'yes'); D.closeModal();
    }));
  });

  D.chip = (typeId, text) => {
    const t = D.type(typeId);
    return `<span class="chip" style="--c:${t.color}">${esc(text != null ? text : t.name)}</span>`;
  };
  D.dot = typeId => `<span class="dot" style="--c:${D.type(typeId).color}" aria-hidden="true"></span>`;

  /* Range bar used by Overview. Calls onChange after saving the range. */
  D.rangeBar = (onChange) => {
    const r = D.state.settings.range;
    const P = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['custom', 'Custom']];
    const cur = D.resolveRange();
    const html = `
      <div class="range" role="group" aria-label="Date range">
        <div class="seg">${P.map(([k, l]) => `<button type="button" data-p="${k}" aria-pressed="${r.preset === k}">${l}</button>`).join('')}</div>
        <div class="custom" ${r.preset === 'custom' ? '' : 'hidden'}>
          <label><span class="sr">From</span><input type="date" data-f="from" value="${esc(r.from || cur.from)}"></label>
          <span aria-hidden="true">to</span>
          <label><span class="sr">To</span><input type="date" data-f="to" value="${esc(r.to || cur.to)}"></label>
        </div>
      </div>`;
    const bind = root => {
      root.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', async () => {
        const p = b.dataset.p, c = D.resolveRange();
        const next = p === 'custom' ? { preset: 'custom', from: r.from || c.from, to: r.to || c.to } : { preset: p, from: r.from, to: r.to };
        await D.saveSettings({ range: next }); onChange();
      }));
      root.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', async () => {
        const from = root.querySelector('[data-f=from]').value, to = root.querySelector('[data-f=to]').value;
        if (!from || !to) return;
        if (from > to) { D.toast('Start date must be on or before the end date.', 'err'); return; }
        await D.saveSettings({ range: { preset: 'custom', from, to } }); onChange();
      }));
    };
    return { html, bind };
  };

  D.empty = (title, body, action) => `
    <div class="empty-state">
      <p class="empty-title">${esc(title)}</p>
      <p>${esc(body)}</p>
      ${action || ''}
    </div>`;

  /* Entry row summary, built from the type's own fields. */
  D.singular = u => /(ch|sh|x|ss)es$/i.test(u) ? u.slice(0, -2) : /[^s]s$/i.test(u) ? u.slice(0, -1) : u;
  D.qtyText = (n, unit) => `${D.num(n)}${unit ? ' ' + (n === 1 ? D.singular(unit) : unit) : ''}`;
  D.fmtValue = (f, v) => {
    if (v === '' || v == null || (Array.isArray(v) && !v.length)) return '';
    switch (f.kind) {
      case 'number': return D.qtyText(v, f.unit || f.name.toLowerCase());
      case 'duration': return `${D.fmtMin(v)} ${f.name.toLowerCase()}`;
      case 'multi': return v.join(', ');
      case 'list': { const n = String(v).split(/\r?\n/).filter(Boolean).length; return `${n} ${n === 1 ? D.singular(f.name.toLowerCase()) : f.name.toLowerCase()}`; }
      case 'date': return D.fmtShort(v);
      case 'datetime': return 'due ' + D.fmtShort(v.slice(0, 10)) + (v.length > 10 ? ' ' + v.slice(11, 16) : '');
      case 'bool': case 'longtext': case 'link': return '';
      default: return String(v);
    }
  };
  D.entryMeta = e => {
    const bits = [];
    for (const f of D.fieldsOf(e.type)) {
      const v = e[f.id];
      if (f.kind === 'text' && v && e.title.includes(v)) continue;
      if (f.showIf && D.hasField(e, f.showIf) && !e[f.showIf]) continue;
      const t = D.fmtValue(f, v); if (t) bits.push(t);
      if (bits.length >= 6) break;
    }
    if (e.status && !D.isDone(e.status)) bits.push(e.status);
    return bits.join(', ');
  };
  D.entryTags = e => D.fieldsOf(e.type).filter(f => f.kind === 'bool' && e[f.id])
    .map(f => ` <span class="tag flag">${esc(f.name)}</span>`).join('');
  D.entryItem = (e, { actions = true } = {}) => `
    <li class="entry" style="--c:${D.type(e.type).color}">
      <div class="entry-main">
        <div class="entry-title">${esc(e.title)}${D.entryTags(e)}${D.notesFor(e.id).length ? ' <span class="tag">Notes</span>' : ''}</div>
        <div class="entry-meta">${D.dot(e.type)}${esc(D.type(e.type).name)}${D.entryMeta(e) ? ' · ' + esc(D.entryMeta(e)) : ''}</div>
      </div>
      ${actions ? `<div class="entry-actions">
        <button type="button" class="icon-btn" data-edit="${e.id}" aria-label="Edit ${esc(e.title)}">Edit</button>
        <button type="button" class="icon-btn" data-del="${e.id}" aria-label="Delete ${esc(e.title)}">Delete</button>
      </div>` : ''}
    </li>`;
  D.bindEntryActions = root => {
    root.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => D.openEntryForm({ id: b.dataset.edit })));
    root.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => D.confirmDeleteEntry(b.dataset.del)));
  };
  D.confirmDeleteEntry = async id => {
    const e = D.state.entries.find(x => x.id === id); if (!e) return;
    if (await D.confirm('Delete this entry?', `"${e.title}" on ${D.fmtLong(e.date)} will be removed. This cannot be undone.`)) {
      await D.deleteEntry(id); D.toast('Entry deleted');
    }
  };
})(window.D);
