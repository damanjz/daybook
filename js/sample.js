/* Removable demo data, generated for whatever setup is active.
   Every record carries sample:true. Names and titles are invented. */
(function (D) {
  let seed = 20261130;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

  function valueFor(f, hints, day) {
    const h = hints[f.id];
    switch (f.kind) {
      case 'number': return h && typeof h[0] === 'number' ? (f.unit === '%' ? int(h[0], h[1]) : int(h[0], h[1])) : int(1, 10);
      case 'duration': return h && typeof h[0] === 'number' ? int(h[0], h[1]) : int(15, 90);
      case 'choice': return f.options && f.options.length ? pick(f.options) : '';
      case 'multi': return f.options && f.options.length ? [pick(f.options)] : [];
      case 'bool': return rnd() < (typeof h === 'number' ? h : 0.12);
      case 'date': return day;
      case 'datetime': return `${day}T17:00`;
      case 'list': return h ? h.join('\n') : 'Share this week\'s numbers\nConfirm next priorities';
      case 'longtext': return h ? pick(h) : 'Finished a day early and reused the layout for the next batch.';
      case 'link': return '';
      default: return h ? pick(h) : '';
    }
  }

  function snapshotImage() {
    const c = document.createElement('canvas'); c.width = 720; c.height = 360;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 720, 360);
    g.fillStyle = '#232f3e'; g.fillRect(0, 0, 720, 56);
    g.fillStyle = '#ffffff'; g.font = '600 20px Segoe UI, sans-serif'; g.fillText('Productivity summary (sample)', 24, 36);
    g.fillStyle = '#111'; g.font = '20px Segoe UI, sans-serif';
    [['Productive time', '6.5 h'], ['Idle time', '42 min'], ['Utilization', '87 %']].forEach(([k, v], i) => {
      g.fillText(k, 24, 120 + i * 70); g.fillText(v, 520, 120 + i * 70);
      g.strokeStyle = '#ddd'; g.beginPath(); g.moveTo(24, 140 + i * 70); g.lineTo(696, 140 + i * 70); g.stroke();
    });
    return new Promise(r => c.toBlob(r, 'image/png'));
  }

  D.seedSample = async function () {
    seed = 20261130;
    const S = D.state, t = D.today();
    const tpl = D.TEMPLATES[S.config.template] || {};
    const spec = tpl.sample || {};
    const rate = spec.rate || {}, titles = spec.titles || {}, hints = spec.values || {};
    const doneName = D.defaultStatus();
    const openName = (S.config.statuses.find(s => !s.done) || { name: doneName }).name;
    const start = D.monthStart(D.addDays(D.monthStart(t), -1));
    const entries = [];
    const make = (type, day, i) => {
      const e = { type: type.id, date: day, title: '', status: day < t || rnd() < 0.6 ? doneName : openName, notes: '', sample: true };
      const fields = D.fieldsOf(type.id);
      for (const f of fields) e[f.id] = valueFor(f, hints, day);
      // a field shown only when a yes/no is ticked stays empty when it is not
      for (const f of fields) if (f.showIf && fields.some(x => x.id === f.showIf) && !e[f.showIf]) e[f.id] = '';
      const showField = fields.find(f => ['show', 'account', 'project'].includes(f.id) && e[f.id]);
      const base = titles[type.id] ? pick(titles[type.id]) : type.name;
      e.title = showField && !titles[type.id + '_plain'] ? `${base}, ${e[showField.id]}` : base;
      return e;
    };
    const days = D.days(start, t);
    for (const type of S.types) {
      const r = rate[type.id] != null ? rate[type.id] : (type.fields.length ? 0.4 : 0.3);
      days.forEach((day, i) => {
        const dow = D.parse(day).getDay();
        if (dow === 0 || dow === 6) return;
        let n = 0;
        if (Array.isArray(r)) n = int(r[0], r[1]);
        else if (r === 'biweekly') n = dow === 4 && D.parse(day).getDate() % 14 < 7 ? 1 : 0;
        else if (r === 'monthly') n = dow === 3 && D.parse(day).getDate() > 7 && D.parse(day).getDate() <= 14 ? 1 : 0;
        else n = rnd() < r ? 1 : 0;
        for (let k = 0; k < n; k++) entries.push(make(type, day, i));
      });
    }
    // one planned item ahead, if the first type exists
    if (S.types[0]) { const e = make(S.types[0], D.addDays(t, 2)); e.status = openName; entries.push(e); }
    for (const e of entries) await D.saveEntryQuiet(e);

    // one single-day snapshot (shows on the calendar) and one period snapshot (does not)
    const img = await snapshotImage();
    let yest = D.addDays(t, -1); while ([0, 6].includes(D.parse(yest).getDay())) yest = D.addDays(yest, -1);
    await D.saveSnapshot({ sample: true, image: img, imageName: 'sample-day.png', from: yest, to: yest,
      metrics: [{ name: 'Productive time', value: '6.5', unit: 'h' }, { name: 'Idle time', value: '42', unit: 'min' }, { name: 'Utilization', value: '87', unit: '%' }] });
    const lmS = D.monthStart(D.addDays(D.monthStart(t), -1)), lmE = D.monthEnd(lmS);
    await D.saveSnapshot({ sample: true, image: img, imageName: 'sample-month.png', from: lmS, to: lmE,
      metrics: [{ name: 'Productive time', value: '128', unit: 'h' }, { name: 'Utilization', value: '84', unit: '%' }] });

    const one = S.entries.filter(e => e.type === 'one').sort((a, b) => b.date.localeCompare(a.date))[0];
    const raw = 'q4 plan - launch moved up a week??\nagreed: use the new shared template\n@Priya to send the font list by Fri\nneed more review time - who owns this\nfollow up next 1:1 on the promo calendar';
    await D.saveNote({ sample: true, title: '1:1 notes (sample)', date: one ? one.date : t, original: raw, source: raw,
      draft: D.formatNotes(raw, { date: one ? one.date : t }), mode: 'format', status: 'draft', linkedEntryId: one ? one.id : null });
    D.emit('all');
  };

  D.saveEntryQuiet = async e => {
    const now = new Date().toISOString();
    const rec = D.normalizeEntry({ ...e, id: D.uid(), createdAt: now, updatedAt: now });
    await D.db.put('entries', rec); D.state.entries.push(rec);
  };
})(window.D);
