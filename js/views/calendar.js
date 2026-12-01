(function (D) {
  const { esc } = D;
  D.views = D.views || {};
  let month = null, sel = null;

  D.selectCalendarDay = day => { sel = day; month = D.monthStart(day); };

  function dayPanel(day) {
    const S = D.state;
    const items = S.entries.filter(e => e.date === day).sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title));
    const m = { byType: D.countByType(items) }, snaps = D.daySnapshots(day);
    const byType = S.types.filter(t => m.byType[t.id]);
    const kpis = D.visibleKpis().slice(0, 3);
    return `
      <div class="panel-head">
        <div><h2 class="display-s" id="dayTitle">${esc(D.fmtDay(day))}</h2>
        <p class="sub">${items.length} ${items.length === 1 ? 'entry' : 'entries'}${snaps.length ? ' · screenshot imported' : ''}</p></div>
        <button type="button" class="btn primary" id="dayAdd">Add entry</button>
      </div>
      <dl class="stats">
        <div><dt>Entries</dt><dd>${items.length}</dd></div>
        ${kpis.map(k => `<div><dt>${esc(k.name)}</dt><dd>${esc(D.fmtKpi(k, D.kpiValue(k, items).value))}</dd></div>`).join('')}
      </dl>
      ${byType.length ? `<ul class="type-counts" role="list" aria-label="Entries by type">${byType.map(t => `<li>${D.dot(t.id)}<span>${esc(t.name)}</span><b>${m.byType[t.id]}</b></li>`).join('')}</ul>` : ''}
      ${snaps.map(s => `<div class="snap-box"><h3 class="eyebrow">Screenshot figures for this day</h3>
        ${s.metrics.map(x => `<div class="rep-row"><span>${esc(x.name)}</span><b>${esc(x.value)} ${esc(x.unit)}</b></div>`).join('')}
        <a class="more" href="#/snapshots">Open snapshot</a></div>`).join('')}
      ${items.length ? `<ul class="entries" role="list">${items.map(e => D.entryItem(e)).join('')}</ul>`
        : D.empty('No entries on this day', snaps.length ? 'Only screenshot figures were imported.' : 'Nothing logged yet.')}`;
  }

  D.views.calendar = function (root) {
    const S = D.state, t = D.today();
    if (!month) month = D.monthStart(t);
    if (!sel) sel = t;
    const first = D.parse(month), lead = (first.getDay() + 6) % 7, last = D.monthEnd(month);
    const map = D.byDay(D.inRange(S.entries, month, last));
    const monthEntries = D.inRange(S.entries, month, last);
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="cal-pad" aria-hidden="true"></div>');
    for (const day of D.days(month, last)) {
      const items = map[day] || [], m = { byType: D.countByType(items) }, snap = D.daySnapshots(day).length > 0;
      const types = S.types.filter(ty => m.byType[ty.id]);
      const label = `${D.fmtLong(day)}${day === t ? ', today' : ''}. ${items.length ? items.length + ' entries: ' + types.map(ty => `${m.byType[ty.id]} ${ty.name}`).join(', ') : 'No entries'}${snap ? '. Screenshot imported' : ''}`;
      cells.push(`<button type="button" class="cal-day${items.length ? '' : ' zero'}${snap ? ' snap' : ''}${day === t ? ' today' : ''}"
        data-day="${day}" aria-pressed="${day === sel}" aria-label="${esc(label)}" tabindex="${day === sel || (sel.slice(0, 7) !== month.slice(0, 7) && day === month) ? 0 : -1}">
        <span class="cal-n">${D.parse(day).getDate()}</span>
        ${snap ? '<span class="snap-tag" aria-hidden="true">Snapshot</span>' : ''}
        <span class="badges" aria-hidden="true">${types.map(ty => `<span class="badge" style="--c:${ty.color}" title="${esc(ty.name)}">${m.byType[ty.id]}</span>`).join('')}</span>
      </button>`);
    }
    const mon = D.parse(month);
    root.innerHTML = `
      <header class="page-head">
        <div><h1 class="display">${D.MONTH[mon.getMonth()]} <span class="year">${mon.getFullYear()}</span></h1>
        <p class="sub">${[`${monthEntries.length} entries`, ...D.visibleKpis().slice(0, 3).map(k => D.kpiSummary(k, D.kpiValue(k, monthEntries).value))].map(esc).join(', ')}</p></div>
        <div class="head-actions">
          <button type="button" class="btn ghost" id="calPrev" aria-label="Previous month">Prev</button>
          <button type="button" class="btn ghost" id="calToday">Today</button>
          <button type="button" class="btn ghost" id="calNext" aria-label="Next month">Next</button>
        </div>
      </header>
      <div class="cal-wrap">
        <section class="card cal-card">
          <div class="cal-grid cal-dow" aria-hidden="true">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>
          <div class="cal-grid" id="calGrid" role="group" aria-label="${D.MONTH[mon.getMonth()]} ${mon.getFullYear()}. Use arrow keys to move between days.">${cells.join('')}</div>
          <div class="legend">${S.types.map(ty => `<span>${D.dot(ty.id)}${esc(ty.name)}</span>`).join('')}
            <span><i class="key zero" aria-hidden="true"></i>No entries</span><span><i class="key snap" aria-hidden="true"></i>Screenshot imported</span></div>
        </section>
        <section class="card day-panel" id="dayPanel" aria-live="polite" aria-labelledby="dayTitle"></section>
      </div>`;

    const panel = D.$('#dayPanel', root);
    const showPanel = () => {
      panel.innerHTML = dayPanel(sel);
      D.bindEntryActions(panel);
      D.$('#dayAdd', panel).addEventListener('click', () => D.openEntryForm({ date: sel }));
    };
    const select = (day, focus) => {
      if (day.slice(0, 7) !== month.slice(0, 7)) { sel = day; month = D.monthStart(day); D.render(); focusSel(); return; }
      sel = day;
      D.$$('.cal-day', root).forEach(b => { const on = b.dataset.day === day; b.setAttribute('aria-pressed', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
      showPanel();
    };
    const focusSel = () => { const b = D.$(`.cal-day[data-day="${sel}"]`); if (b) b.focus(); };

    const grid = D.$('#calGrid', root);
    grid.addEventListener('click', e => { const b = e.target.closest('.cal-day'); if (b) select(b.dataset.day, false); });
    grid.addEventListener('keydown', e => {
      const b = e.target.closest('.cal-day'); if (!b) return;
      const d = b.dataset.day;
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      let next = null;
      if (moves[e.key]) next = D.addDays(d, moves[e.key]);
      else if (e.key === 'Home') next = D.weekStart(d);
      else if (e.key === 'End') next = D.addDays(D.weekStart(d), 6);
      else if (e.key === 'PageUp' || e.key === 'PageDown') {
        const dt = D.parse(d), day = dt.getDate(); dt.setDate(1); dt.setMonth(dt.getMonth() + (e.key === 'PageUp' ? -1 : 1));
        const end = D.parse(D.monthEnd(D.ymd(dt))).getDate(); dt.setDate(Math.min(day, end)); next = D.ymd(dt);
      }
      if (next) { e.preventDefault(); select(next, true); }
    });
    D.$('#calPrev', root).addEventListener('click', () => { const d = D.parse(month); d.setMonth(d.getMonth() - 1); month = D.ymd(d); D.render(); });
    D.$('#calNext', root).addEventListener('click', () => { const d = D.parse(month); d.setMonth(d.getMonth() + 1); month = D.ymd(d); D.render(); });
    D.$('#calToday', root).addEventListener('click', () => { sel = t; month = D.monthStart(t); D.render(); focusSel(); });
    showPanel();
  };
})(window.D);
