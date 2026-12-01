(function (D) {
  const { esc } = D;
  D.views = D.views || {};

  function chartDays(from, to) {
    // short ranges still get a readable 7-day context; days outside the range are muted
    return D.days(D.dayCount(from, to) < 7 ? D.addDays(to, -6) : from, to);
  }

  function signals(entries, range, cur, prev) {
    const out = [], kpis = D.visibleKpis();
    const byDay = D.byDay(entries);
    const busiest = Object.entries(byDay).sort((a, b) => b[1].length - a[1].length)[0];
    if (busiest && D.dayCount(range.from, range.to) > 1) out.push(`Busiest day was <b>${D.fmtDay(busiest[0])}</b> with ${busiest[1].length} entries.`);
    const moves = kpis.map(k => ({ k, c: cur[k.id].value, p: prev[k.id].value })).filter(x => x.p > 0 && x.c > 0 && x.c !== x.p)
      .map(x => ({ ...x, pct: Math.round(((x.c - x.p) / x.p) * 100) })).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    if (moves[0]) out.push(`<b>${esc(moves[0].k.name)}</b> is ${moves[0].pct > 0 ? 'up' : 'down'} <b>${Math.abs(moves[0].pct)}%</b> on the previous period.`);
    const withTarget = kpis.map(k => ({ k, t: D.kpiTarget(k, range.from, range.to), v: cur[k.id].value })).filter(x => x.t);
    if (withTarget.length) {
      const met = withTarget.filter(x => x.t.dir === 'atmost' ? x.v <= x.t.value : x.v >= x.t.value).length;
      out.push(`<b>${met} of ${withTarget.length}</b> targets met for this range so far.`);
    }
    const b = (D.state.config.dashboard.breakdowns || [])[0];
    if (b && D.kpi(b.kpi) && D.field(b.field)) {
      const top = D.breakdown(b.field, D.kpi(b.kpi), entries)[0];
      if (top) out.push(`<b>${esc(top.label)}</b> led ${esc(D.kpi(b.kpi).name.toLowerCase())} (${esc(D.fmtKpi(D.kpi(b.kpi), top.value))}).`);
    }
    return out;
  }

  function delta(k, c, p) {
    if (!p && !c) return '<span class="delta flat">No change</span>';
    if (!p) return '<span class="delta">New this period</span>';
    const pct = Math.round(((c - p) / p) * 100);
    if (pct === 0) return '<span class="delta flat">Level with last period</span>';
    return `<span class="delta ${pct > 0 ? 'up' : 'down'}">${pct > 0 ? '+' : ''}${pct}% vs previous (${esc(D.fmtKpi(k, p))})</span>`;
  }

  function targetBar(k, v, range) {
    const t = D.kpiTarget(k, range.from, range.to); if (!t) return '';
    const pct = Math.min(100, Math.round((v / t.value) * 100));
    const ok = t.dir === 'atmost' ? v <= t.value : v >= t.value;
    const shown = t.value >= 10 ? Math.round(t.value) : Math.round(t.value * 10) / 10;   // scaled targets read as round numbers
    const label = t.dir === 'atmost' ? `Limit ${D.fmtKpi(k, shown)}` : `Target ${D.fmtKpi(k, shown)}`;
    return `<div class="target ${ok ? 'ok' : 'off'}" title="${esc(label)}"><span class="target-track"><span style="width:${pct}%"></span></span>
      <span class="target-text">${esc(label)} · ${t.dir === 'atmost' ? (ok ? 'within' : 'over') : (ok ? 'met' : pct + '%')}</span></div>`;
  }

  D.views.overview = function (root) {
    const S = D.state, cfg = S.config, set = S.settings;
    const range = D.resolveRange(), prevR = D.previousRange(range);
    const entries = D.inRange(S.entries, range.from, range.to), prevEntries = D.inRange(S.entries, prevR.from, prevR.to);
    const kpis = D.visibleKpis();
    const cur = {}, prev = {};
    for (const k of cfg.kpis) { cur[k.id] = D.kpiValue(k, entries); prev[k.id] = D.kpiValue(k, prevEntries); }
    const days = chartDays(range.from, range.to);
    const map = D.byDay(D.inRange(S.entries, days[0], days[days.length - 1]));
    const rb = D.rangeBar(() => D.render());
    const title = set.range.preset === 'month' ? D.MONTH[D.parse(range.from).getMonth()] : range.label;
    const chartK = cfg.dashboard.chart !== 'types' ? D.kpi(cfg.dashboard.chart) : null;
    const byType = D.countByType(entries);
    const typeRows = S.types.map(t => ({ label: t.name, value: byType[t.id] || 0, color: t.color, dot: true })).filter(r => r.value);
    const breakdowns = (cfg.dashboard.breakdowns || []).filter(b => D.field(b.field) && (!b.kpi || D.kpi(b.kpi)));
    const snaps = D.overlappingSnapshots(range.from, range.to);
    const sig = signals(entries, range, cur, prev);

    root.innerHTML = `
      <header class="page-head">
        <div>
          <h1 class="display">${esc(title)}</h1>
          <p class="sub">${esc(D.fmtRange(range.from, range.to))} · ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}</p>
        </div>
        ${rb.html}
      </header>
      <div class="ov">
        <div class="ov-main">
          ${sig.length ? `<section class="card signals" aria-label="Signals"><h2 class="eyebrow">Signals</h2><ul>${sig.map(s => `<li>${s}</li>`).join('')}</ul></section>` : ''}
          <section class="card" aria-labelledby="h-daily">
            <div class="card-head"><h2 id="h-daily" class="eyebrow">Daily activity</h2>
              <label class="chart-pick"><span class="sr">Chart shows</span><select id="chartPick">
                <option value="types" ${!chartK ? 'selected' : ''}>Entries per day, by work type</option>
                ${cfg.kpis.map(k => `<option value="${esc(k.id)}" ${chartK && chartK.id === k.id ? 'selected' : ''}>${esc(k.name)} per day${D.kpiUnit(k) ? ' (' + esc(D.kpiUnit(k)) + ')' : D.kpiIsDuration(k) ? ' (minutes)' : ''}</option>`).join('')}
              </select></label></div>
            <div class="chart" id="dailyChart"></div>
            ${chartK ? '' : `<div class="legend">${S.types.map(t => `<span>${D.dot(t.id)}${esc(t.name)}</span>`).join('')}</div>`}
          </section>
          <div class="two">
            <section class="card" aria-labelledby="h-types">
              <div class="card-head"><h2 id="h-types" class="eyebrow">By work type</h2><span class="unit-note">entries</span></div>
              ${typeRows.length ? D.shareBars(typeRows) : D.empty('Nothing logged', 'No entries in this range yet.')}
            </section>
            ${breakdowns.map((b, i) => {
              const k = b.kpi ? D.kpi(b.kpi) : null, f = D.field(b.field), rows = D.breakdown(b.field, k, entries);
              return `<section class="card" aria-labelledby="h-bd${i}">
                <div class="card-head"><h2 id="h-bd${i}" class="eyebrow">${esc(k ? k.name : 'Entries')} by ${esc(f.name.toLowerCase())}</h2><span class="unit-note">${esc(k ? (D.kpiUnit(k) || (D.kpiIsDuration(k) ? 'time' : '')) : 'entries')}</span></div>
                ${rows.length ? D.shareBars(rows.map(r => ({ ...r, color: (k && k.color) || '#6a3fc0', display: k ? D.fmtKpi(k, r.value) : null }))) : D.empty('Nothing to group yet', `Entries with a ${f.name.toLowerCase()} show here.`)}
              </section>`;
            }).join('')}
            ${breakdowns.length ? '' : `<section class="card"><div class="card-head"><h2 class="eyebrow">Breakdowns</h2></div>${D.empty('No breakdown set', 'Group a KPI by any choice field, for example by region or client.', '<a class="btn ghost" href="#/settings/dashboard">Add a breakdown</a>')}</section>`}
          </div>
          <section class="card" aria-labelledby="h-recent">
            <div class="card-head"><h2 id="h-recent" class="eyebrow">Recent entries</h2>
              <label class="search"><span class="sr">Search recent entries</span><input type="search" id="ovSearch" placeholder="Search"></label></div>
            <div id="ovRecent"></div>
          </section>
        </div>
        <aside class="rail" aria-label="KPIs for ${esc(D.fmtRange(range.from, range.to))}">
          ${kpis.map(k => {
            const c = k.color || '#3a3833', series = days.map(d => D.kpiValue(k, map[d] || []).value);
            return `<div class="metric" style="--c:${esc(c)}" data-kpi="${esc(k.id)}">
              <div class="metric-top"><span class="metric-label"><span class="dot" aria-hidden="true"></span>${esc(k.name)}</span><b class="metric-val">${esc(D.fmtKpi(k, cur[k.id].value))}</b></div>
              <div class="metric-unit">${esc(D.kpiUnit(k))}${D.kpiUnit(k) ? ' · ' : ''}${cur[k.id].n} ${cur[k.id].n === 1 ? 'entry' : 'entries'}</div>
              ${D.sparkline(series, c, 260, 30)}
              ${targetBar(k, cur[k.id].value, range)}
              ${delta(k, cur[k.id].value, prev[k.id].value)}
            </div>`;
          }).join('') || `<div class="metric">${D.empty('No KPIs on the dashboard', 'Create KPIs that count what matters to you.', '<a class="btn primary" href="#/settings/kpis">Set up KPIs</a>')}</div>`}
          <a class="rail-edit" href="#/settings/kpis">Edit KPIs</a>
          <section class="metric reported" aria-labelledby="h-rep">
            <h2 id="h-rep" class="eyebrow">Reported by screenshots</h2>
            ${snaps.length ? snaps.map(s => `<div class="rep">
                <div class="rep-period">${esc(D.fmtRange(s.from, s.to))}${s.from !== range.from || s.to !== range.to ? ' <small>(as reported)</small>' : ''}</div>
                ${s.metrics.map(m => `<div class="rep-row"><span>${esc(m.name)}</span><b>${esc(m.value)} ${esc(m.unit)}</b></div>`).join('')}
              </div>`).join('') : '<p class="muted small">No confirmed snapshot covers this range.</p>'}
            <p class="muted small">Shown as reported. Never added to your KPIs.</p>
          </section>
        </aside>
      </div>`;

    rb.bind(root);
    D.$('#chartPick', root).addEventListener('change', async e => { await D.saveConfig({ dashboard: { ...cfg.dashboard, chart: e.target.value } }); });
    const chartEl = D.$('#dailyChart', root);
    if (chartK) {
      D.dailyChart(chartEl, days.map(d => ({ day: d, inRange: d >= range.from && d <= range.to,
        parts: [{ count: D.kpiValue(chartK, map[d] || []).value, color: chartK.color || '#2338d9', label: chartK.name }].filter(p => p.count) })),
        { unit: D.kpiIsDuration(chartK) ? 'minutes' : (D.kpiUnit(chartK) || chartK.name.toLowerCase()) });
    } else {
      D.dailyChart(chartEl, days.map(d => { const c = D.countByType(map[d] || []);
        return { day: d, inRange: d >= range.from && d <= range.to, parts: S.types.map(t => ({ type: t.id, count: c[t.id] || 0 })).filter(p => p.count) }; }));
    }

    const recent = [...entries].sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const renderRecent = q => {
      q = (q || '').toLowerCase();
      const list = recent.filter(e => !q || D.entryText(e).includes(q)).slice(0, 8);
      D.$('#ovRecent', root).innerHTML = list.length ? `<ul class="entries" role="list">${list.map(e => D.entryItem(e).replace('<div class="entry-main">', `<div class="entry-date">${esc(D.relDay(e.date))}</div><div class="entry-main">`)).join('')}</ul>
        ${recent.length > 8 && !q ? `<a class="more" href="#/log">All ${recent.length} entries in this range</a>` : ''}`
        : D.empty(q ? 'No matches' : 'Nothing logged in this range', q ? 'Try another word.' : 'Add your first entry to see it here.', q ? '' : '<button class="btn primary" type="button" data-add>Add entry</button>');
      D.bindEntryActions(D.$('#ovRecent', root));
      const add = D.$('#ovRecent [data-add]', root); if (add) add.addEventListener('click', () => D.openEntryForm());
    };
    renderRecent('');
    D.$('#ovSearch', root).addEventListener('input', e => renderRecent(e.target.value));
  };

  /* Everything searchable about an entry, lower-cased. */
  D.entryText = e => [e.title, e.notes, D.type(e.type).name, e.status, ...D.fieldsOf(e.type).map(f => Array.isArray(e[f.id]) ? e[f.id].join(' ') : e[f.id])]
    .filter(v => v != null && v !== '').join(' ').toLowerCase();
})(window.D);
