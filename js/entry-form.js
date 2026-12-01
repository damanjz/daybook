/* Add / edit entry form. Built from the person's own fields for the chosen type. */
(function (D) {
  const { esc } = D;

  D.fieldInput = function (f, v, { idPrefix = 'f_' } = {}) {
    const id = idPrefix + f.id, label = esc(f.name) + (D.unitNote(f) && f.kind === 'number' ? ` <small>(${esc(D.unitNote(f))})</small>` : '') + (f.required ? '' : ' <small>optional</small>');
    const err = `<em class="err" id="${id}_err"></em>`;
    const val = v == null ? '' : v;
    const attrs = `id="${id}" name="${esc(f.id)}" data-kind="${f.kind}" aria-describedby="${id}_err" ${f.required ? 'aria-required="true"' : ''}`;
    switch (f.kind) {
      case 'number': return `<label class="fld" data-field="${esc(f.id)}"><span>${label}</span><input ${attrs} type="text" inputmode="decimal" value="${esc(val)}">${err}</label>`;
      case 'duration': return `<label class="fld" data-field="${esc(f.id)}"><span>${esc(f.name)} <small>minutes${f.required ? '' : ', optional'}</small></span><input ${attrs} type="text" inputmode="numeric" value="${esc(val)}" placeholder="e.g. 45">${err}</label>`;
      case 'bool': return `<label class="fld check" data-field="${esc(f.id)}"><input ${attrs} type="checkbox" ${val ? 'checked' : ''}><span>${esc(f.name)}</span></label>`;
      case 'date': return `<label class="fld" data-field="${esc(f.id)}"><span>${label}</span><input ${attrs} type="date" value="${esc(val)}">${err}</label>`;
      case 'datetime': return `<label class="fld" data-field="${esc(f.id)}"><span>${label}</span><input ${attrs} type="datetime-local" value="${esc(val)}">${err}</label>`;
      case 'link': return `<label class="fld" data-field="${esc(f.id)}"><span>${label}</span><input ${attrs} type="url" value="${esc(val)}" placeholder="https://">${err}</label>`;
      case 'choice': return `<label class="fld" data-field="${esc(f.id)}"><span>${label}</span><select ${attrs}><option value="">None</option>${(f.options || []).map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}${val && !(f.options || []).includes(val) ? `<option selected>${esc(val)}</option>` : ''}</select>${err}</label>`;
      case 'multi': return `<fieldset class="fld wide multi" data-field="${esc(f.id)}" ${attrs}><legend>${label}</legend><div class="multi-opts">${(f.options || []).map(o => `<label class="chip-check"><input type="checkbox" value="${esc(o)}" ${(val || []).includes(o) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>${err}</fieldset>`;
      case 'list': return `<label class="fld wide" data-field="${esc(f.id)}"><span>${esc(f.name)} <small>one per line${f.required ? '' : ', optional'}</small></span><textarea ${attrs} rows="3">${esc(val)}</textarea>${err}</label>`;
      case 'longtext': return `<label class="fld wide" data-field="${esc(f.id)}"><span>${label}</span><textarea ${attrs} rows="2">${esc(val)}</textarea>${err}</label>`;
      default: return `<label class="fld" data-field="${esc(f.id)}"><span>${label}</span><input ${attrs} type="text" value="${esc(val)}">${err}</label>`;
    }
  };

  /* Read and validate one field. Returns { value, error }. */
  D.readField = function (f, root) {
    const el = root.querySelector(`[data-field="${CSS.escape(f.id)}"]`);
    if (!el) return { value: undefined };
    if (f.kind === 'multi') {
      const value = [...el.querySelectorAll('input:checked')].map(i => i.value);
      return { value, error: f.required && !value.length ? 'Pick at least one.' : '' };
    }
    const input = el.matches('input,select,textarea') ? el : el.querySelector('input,select,textarea');
    if (f.kind === 'bool') return { value: input.checked };
    const raw = input.value.trim();
    if (!raw) return { value: '', error: f.required ? `${f.name} is required.` : '' };
    if (f.kind === 'number') {
      const n = Number(raw.replace(/,/g, ''));
      return isFinite(n) ? { value: n } : { value: raw, error: 'Use a number, for example 12 or 3.5.' };
    }
    if (f.kind === 'duration') {
      // accept "45", "1h 30m", "1:30"
      let m = null;
      if (/^\d+$/.test(raw)) m = +raw;
      else if (/^(\d+):(\d{1,2})$/.test(raw)) { const [, h, mm] = raw.match(/^(\d+):(\d{1,2})$/); m = +h * 60 + +mm; }
      else { const h = raw.match(/(\d+(?:\.\d+)?)\s*h/i), mm = raw.match(/(\d+)\s*m/i); if (h || mm) m = Math.round((h ? +h[1] * 60 : 0) + (mm ? +mm[1] : 0)); }
      return m == null ? { value: raw, error: 'Use minutes (45), 1h 30m or 1:30.' } : { value: m, error: f.required && m <= 0 ? 'Enter more than 0 minutes.' : '' };
    }
    if (f.kind === 'link' && !/^https?:\/\//i.test(raw)) return { value: raw, error: 'Start the link with https://' };
    return { value: raw };
  };

  D.openEntryForm = function ({ id, date, type } = {}) {
    const S = D.state;
    const existing = id ? S.entries.find(e => e.id === id) : null;
    const firstType = (S.types[0] || {}).id;
    const e = existing ? { ...existing } : { date: date || D.today(), type: type || firstType, status: D.defaultStatus(), title: '' };
    if (!S.types.length) { D.toast('Add a work type in Settings first.', 'err'); return; }
    const m = D.openModal(`
      <form class="modal-body entry-form" novalidate>
        <header class="modal-head">
          <h2 id="modalTitle">${existing ? 'Edit entry' : 'Add entry'}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Close">Close</button>
        </header>
        <div class="grid2">
          <label class="fld"><span>${esc(D.label('date'))}</span><input name="date" type="date" required value="${esc(e.date)}" aria-describedby="c_date_err"><em class="err" id="c_date_err"></em></label>
          <label class="fld"><span>${esc(D.label('type'))}</span><select name="type">${S.types.map(t => `<option value="${esc(t.id)}" ${t.id === e.type ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
          <label class="fld wide"><span>${esc(D.label('title'))}</span><input name="title" type="text" required maxlength="160" value="${esc(e.title)}" placeholder="${esc(D.label('titleHint'))}" autofocus aria-describedby="c_title_err"><em class="err" id="c_title_err"></em></label>
          <label class="fld"><span>${esc(D.label('status'))}</span><select name="status">${D.statusNames().map(s => `<option ${s === e.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}${e.status && !D.statusNames().includes(e.status) ? `<option selected>${esc(e.status)}</option>` : ''}</select></label>
          <span></span>
          <div class="wide grid2" id="typeFields"></div>
          <label class="fld wide"><span>${esc(D.label('notes'))} <small>optional</small></span><textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>
        </div>
        <footer class="actions">
          ${existing ? '<button type="button" class="btn ghost danger-text" data-delete>Delete</button>' : ''}
          <span class="spacer"></span>
          <button type="button" class="btn ghost" data-close>Cancel</button>
          <button type="submit" class="btn primary">${existing ? 'Save changes' : 'Add entry'}</button>
        </footer>
      </form>`, { wide: true });

    const form = m.querySelector('form'), box = m.querySelector('#typeFields');
    const values = { ...e };
    const renderFields = () => {
      const fields = D.fieldsOf(form.type.value);
      box.innerHTML = fields.length ? fields.map(f => D.fieldInput(f, values[f.id])).join('') : '<p class="hint wide">This type has no extra fields. Add some in Settings > Fields.</p>';
      const sync = () => {
        fields.forEach(f => {
          if (!f.showIf) return;
          const ctl = box.querySelector(`[data-field="${CSS.escape(f.showIf)}"] input`);
          const el = box.querySelector(`[data-field="${CSS.escape(f.id)}"]`);
          if (ctl && el) el.hidden = !ctl.checked;
        });
      };
      box.addEventListener('change', sync); sync();
    };
    // keep typed values when switching type
    form.type.addEventListener('change', () => { D.fieldsOf(e.type).concat(S.config.fields).forEach(f => { const r = D.readField(f, box); if (r.value !== undefined) values[f.id] = r.value; }); renderFields(); });
    renderFields();
    m.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', D.closeModal));
    const del = m.querySelector('[data-delete]');
    if (del) del.addEventListener('click', async () => { D.closeModal(); await D.confirmDeleteEntry(existing.id); });

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      m.querySelectorAll('.err').forEach(x => { x.textContent = ''; });
      m.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
      const errs = [];
      const flag = (elId, inputEl, msg) => { const er = m.querySelector('#' + CSS.escape(elId)); if (er) er.textContent = msg; if (inputEl) inputEl.setAttribute('aria-invalid', 'true'); errs.push(inputEl); };
      if (!D.isValidYmd(form.date.value)) flag('c_date_err', form.date, 'Pick a date.');
      if (!form.title.value.trim()) flag('c_title_err', form.title, 'Give the entry a title.');
      const rec = { ...(existing || {}), date: form.date.value, type: form.type.value, title: form.title.value.trim(), status: form.status.value, notes: form.notes.value.trim() };
      for (const f of D.fieldsOf(rec.type)) {
        const wrap = box.querySelector(`[data-field="${CSS.escape(f.id)}"]`);
        if (wrap && wrap.hidden) { rec[f.id] = f.kind === 'bool' ? false : ''; continue; }
        const r = D.readField(f, box);
        if (r.error) flag('f_' + f.id + '_err', wrap && (wrap.matches('input,select,textarea') ? wrap : wrap.querySelector('input,select,textarea')), r.error);
        rec[f.id] = r.value;
      }
      if (errs.length) { const first = errs.find(Boolean); if (first) first.focus(); return; }
      await D.saveEntry(rec);
      D.closeModal();
      D.toast(existing ? 'Entry updated' : `Added to ${D.fmtShort(rec.date)}`);
    });
  };
})(window.D);
