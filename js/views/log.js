(function (D) {
  const { esc } = D;
  D.views = D.views || {};
  const F = { q: '', type: '', status: '', from: '', to: '', flags: [] };

  D.views.log = function (root) {
    const S = D.state;
    root.innerHTML = `
      <header class="page-head">
        <div><h1 class="display">Work log</h1><p class="sub" id="logCount"></p></div>
        <div class="head-actions">
          <button type="button" class="btn ghost" id="csvBtn">Export CSV</button>
          <button type="button" class="btn primary" id="logAdd">Add entry</button>
        </div>
      </header>
      <form class="filters card" role="search" aria-label="Filter entries" onsubmit="return false">
        <label class="fld grow"><span>Search</span><input type="search" name="q" value="${esc(F.q)}" placeholder="Title, notes or any field"></label>
        <label class="fld"><span>${esc(D.label('type'))}</span><select name="type"><option value="">All types</option>${S.types.map(t => `<option value="${t.id}" ${F.type === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
        <label class="fld"><span>${esc(D.label('status'))}</span><select name="status"><option value="">Any</option>${D.statusNames().map(s => `<option ${F.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="fld"><span>From</span><input type="date" name="from" value="${esc(F.from)}"></label>
        <label class="fld"><span>To</span><input type="date" name="to" value="${esc(F.to)}"></label>
        ${S.config.fields.filter(f => f.kind === 'bool').map(f => `<label class="fld check"><input type="checkbox" name="flag" value="${esc(f.id)}" ${F.flags.includes(f.id) ? 'checked' : ''}><span>${esc(f.name)} only</span></label>`).join('')}
        <button type="button" class="btn ghost" id="clearF">Clear</button>
      </form>
      <div id="logList"></div>`;

    const form = D.$('.filters', root);
    const list = () => {
      const q = F.q.toLowerCase();
      const rows = S.entries.filter(e =>
        (!F.type || e.type === F.type) && (!F.status || e.status === F.status) &&
        (!F.from || e.date >= F.from) && (!F.to || e.date <= F.to) && F.flags.every(id => D.hasField(e, id) && e[id]) &&
        (!q || D.entryText(e).includes(q))
      ).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      D.$('#logCount', root).textContent = [`${rows.length} of ${S.entries.length} entries`, ...D.visibleKpis().slice(0, 2).map(k => D.kpiSummary(k, D.kpiValue(k, rows).value))].join(', ');
      const el = D.$('#logList', root);
      if (!rows.length) {
        el.innerHTML = S.entries.length ? D.empty('No entries match', 'Clear a filter or try another search.')
          : D.empty('Your log is empty', 'Log your first piece of work. It shows up on the overview and calendar right away.', '<button class="btn primary" type="button" data-add>Add entry</button>');
        const a = el.querySelector('[data-add]'); if (a) a.addEventListener('click', () => D.openEntryForm());
        return;
      }
      // group by day for scanability
      const groups = []; let cur = null;
      rows.slice(0, 400).forEach(e => { if (!cur || cur.day !== e.date) groups.push(cur = { day: e.date, items: [] }); cur.items.push(e); });
      el.innerHTML = groups.map(g => `
        <section class="day-group" aria-label="${esc(D.fmtLong(g.day))}">
          <h2 class="day-label"><span>${esc(D.fmtDay(g.day))}</span><small>${g.items.length}</small></h2>
          <ul class="entries" role="list">${g.items.map(e => D.entryItem(e)).join('')}</ul>
        </section>`).join('') + (rows.length > 400 ? `<p class="muted">Showing the latest 400. Narrow the filters to see older entries.</p>` : '');
      D.bindEntryActions(el);
    };
    const read = () => { F.q = form.q.value; F.type = form.type.value; F.status = form.status.value; F.from = form.from.value; F.to = form.to.value; F.flags = D.$$('input[name=flag]:checked', form).map(c => c.value); list(); };
    form.addEventListener('input', D.debounce(read, 120));
    form.addEventListener('change', read);
    D.$('#clearF', root).addEventListener('click', () => { Object.assign(F, { q: '', type: '', status: '', from: '', to: '', flags: [] }); D.render(); });
    D.$('#logAdd', root).addEventListener('click', () => D.openEntryForm());
    D.$('#csvBtn', root).addEventListener('click', () => { D.download(`daybook-worklog-${D.today()}.csv`, '﻿' + D.entriesCSV(), 'text/csv'); D.toast('CSV exported'); });
    list();
  };
})(window.D);
