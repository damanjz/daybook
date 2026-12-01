/* In-memory state mirrored to IndexedDB, plus the user-defined setup ("config").

   Everything a person can customise lives in config (IndexedDB kv key "config"):
   - fields:    [{ id, name, kind, unit, options[], required, showIf }]
   - statuses:  [{ name, done }]          done = counts as finished in KPIs
   - kpis:      [{ id, name, agg, field, filters[], match, unit, target, show, order, color }]
   - dashboard: { chart: 'types' | kpiId, breakdowns: [{ field, kpi }] }
   Work types live in the "types" store: { id, name, color, order, fields: [fieldId] }.

   Entries keep their field values as top-level properties keyed by field id,
   next to the core properties (id, date, type, title, status, notes).

   KPI rules (single source of truth): D.kpiValue(). Snapshot (screenshot)
   figures are NEVER added to KPI values. */
(function (D) {
  const CORE = ['id', 'date', 'type', 'title', 'status', 'notes', 'createdAt', 'updatedAt', 'sample'];
  D.CORE_KEYS = CORE;

  D.FIELD_KINDS = {
    text:     { label: 'Short text' },
    longtext: { label: 'Long text' },
    list:     { label: 'List (one per line)' },
    number:   { label: 'Number', numeric: true },
    duration: { label: 'Duration (minutes)', numeric: true },
    choice:   { label: 'Choice', options: true },
    multi:    { label: 'Multiple choice', options: true },
    bool:     { label: 'Yes / no' },
    date:     { label: 'Date' },
    datetime: { label: 'Date and time' },
    link:     { label: 'Link' },
  };
  D.AGGS = { count: 'Count of entries', sum: 'Sum of', avg: 'Average of', min: 'Lowest', max: 'Highest' };
  D.TYPE_COLORS = ['#2338d9', '#c0361f', '#0b7468', '#8a5800', '#5b3cc4', '#a3245f', '#1d6a9e', '#3f6b12', '#9a3a12', '#3d4a5c', '#6b665e'];
  D.DONE = '@done';     // filter value meaning "any status marked as done"

  const DEFAULT_SETTINGS = {
    name: '',
    snapshotMetrics: [
      { name: 'Productive time', unit: 'h' },
      { name: 'Idle time', unit: 'min' },
      { name: 'Utilization', unit: '%' },
    ],
    ai: { mode: 'off', url: 'http://localhost:11434', model: 'qwen3:14b', provider: 'openai', via: 'direct', proxyUrl: 'http://localhost:8787', cloudModel: 'gpt-5-mini' },
    range: { preset: 'month', from: null, to: null },
    seeded: false,
    setupDone: false,
  };

  const S = D.state = { entries: [], notes: [], snapshots: [], types: [], settings: null, config: null };
  const listeners = new Set();
  D.onChange = fn => listeners.add(fn);
  const emit = what => listeners.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } });
  D.emit = emit;

  D.load = async function () {
    const [entries, notes, snapshots, types, kv] = await Promise.all(
      ['entries', 'notes', 'snapshots', 'types', 'kv'].map(s => D.db.all(s)));
    S.entries = entries; S.notes = notes; S.snapshots = snapshots; S.types = types;
    const row = k => (kv.find(r => r.key === k) || {}).value;
    const saved = row('settings') || {};
    S.settings = Object.assign(structuredClone(DEFAULT_SETTINGS), saved);
    S.settings.ai = Object.assign(structuredClone(DEFAULT_SETTINGS.ai), saved.ai || {});
    if (S.settings.ai.mode === 'proxy') { // settings saved before cloud providers existed
      Object.assign(S.settings.ai, { mode: 'cloud', via: 'proxy', provider: 'custom', proxyUrl: S.settings.ai.url, cloudModel: S.settings.ai.model, url: DEFAULT_SETTINGS.ai.url, model: DEFAULT_SETTINGS.ai.model });
    }
    S.config = row('config') || null;
    // Version 1 had a fixed setup. Turn it into an editable config without losing anything.
    if (!S.config && (types.length || saved.seeded)) await migrateV1(saved);
    if (S.config) normalizeConfig();
    await D.loadAiKeys();
    sortTypes();
  };

  async function migrateV1(old) {
    const t = structuredClone(D.TEMPLATES.designer);
    const f = id => t.fields.find(x => x.id === id);
    if (old.productionUnit) { f('qty').unit = old.productionUnit; f('qty').name = cap(old.productionUnit); }
    if (old.assetUnit) { f('assets').unit = old.assetUnit; f('assets').name = cap(old.assetUnit); }
    if (Array.isArray(old.regions)) f('region').options = old.regions;
    if (Array.isArray(old.deliverables)) f('deliverable').options = old.deliverables;
    const config = { version: 2, template: 'designer', fields: t.fields, statuses: t.statuses, kpis: t.kpis, dashboard: t.dashboard };
    if (!S.types.length) S.types = t.types;
    // v1 types had no project field in their list; it was shown for every type
    S.types.forEach(ty => { if (!ty.fields.includes('project')) ty.fields.unshift('project'); });
    await D.db.putMany('types', S.types);
    S.config = config;
    await D.db.put('kv', { key: 'config', value: config });
    Object.assign(S.settings, { setupDone: true });
    await D.db.put('kv', { key: 'settings', value: S.settings });
  }
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  // names of the parts every entry has; people rename them in Settings > Fields ("Task" instead of "Title")
  D.BASE_LABELS = { date: 'Date', type: 'Work type', title: 'Title', status: 'Status', notes: 'Notes', titleHint: 'What did you work on?' };
  D.label = key => ((S.config && S.config.labels && S.config.labels[key]) || '').trim() || D.BASE_LABELS[key];
  // "Batches (batches)" says the same thing twice: show a unit only when it adds something
  D.unitNote = f => f.unit && f.unit.trim().toLowerCase() !== f.name.trim().toLowerCase() ? f.unit : '';

  function normalizeConfig() {
    const c = S.config;
    c.labels = Object.assign({}, c.labels || {});
    c.fields = c.fields || []; c.statuses = c.statuses && c.statuses.length ? c.statuses : [{ name: 'Done', done: true }];
    c.kpis = c.kpis || []; c.dashboard = Object.assign({ chart: 'types', breakdowns: [] }, c.dashboard || {});
    c.kpis.forEach((k, i) => { if (k.order == null) k.order = i; });   // templates list KPIs in display order
    c.kpis.sort((a, b) => a.order - b.order);
  }
  function sortTypes() { S.types.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name)); }

  D.saveSettings = async patch => {
    Object.assign(S.settings, patch);
    await D.db.put('kv', { key: 'settings', value: S.settings });
    emit('settings');
  };
  D.saveConfig = async (patch, { quiet = false } = {}) => {
    S.config = Object.assign(S.config || {}, patch, { version: 2 });
    normalizeConfig();
    await D.db.put('kv', { key: 'config', value: S.config });
    if (!quiet) emit('config');
  };

  /* ---------- lookups ---------- */
  D.type = id => S.types.find(t => t.id === id) || { id, name: 'Unknown type', color: '#6b665e', fields: [] };
  D.field = id => (S.config && S.config.fields.find(f => f.id === id)) || null;
  D.fieldsOf = typeId => D.type(typeId).fields.map(D.field).filter(Boolean);
  D.hasField = (e, f) => D.type(e.type).fields.includes(f);
  D.statusNames = () => S.config.statuses.map(s => s.name);
  D.isDone = status => S.config.statuses.some(s => s.name === status && s.done);
  D.defaultStatus = () => (S.config.statuses.find(s => s.done) || S.config.statuses[0]).name;
  D.kpi = id => S.config.kpis.find(k => k.id === id) || null;
  D.visibleKpis = () => S.config.kpis.filter(k => k.show);
  D.numericFields = () => S.config.fields.filter(f => D.FIELD_KINDS[f.kind] && D.FIELD_KINDS[f.kind].numeric);
  D.choiceFields = () => S.config.fields.filter(f => f.kind === 'choice' || f.kind === 'multi' || f.kind === 'bool');

  /* ---------- entries ---------- */
  D.normalizeEntry = e => {
    const ids = new Set(D.type(e.type).fields), out = {};
    for (const k of CORE) if (k in e) out[k] = e[k];
    for (const id of ids) {
      if (!(id in e)) continue;
      const f = D.field(id); if (!f) continue;
      let v = e[id];
      if (f.kind === 'number') v = v === '' || v == null ? '' : Number(v);
      if (f.kind === 'duration') v = v === '' || v == null ? '' : Math.max(0, Math.round(Number(v)));
      if (f.kind === 'bool') v = !!v;
      if (f.kind === 'multi') v = Array.isArray(v) ? v : (v ? [v] : []);
      if (typeof v === 'number' && !isFinite(v)) v = '';
      out[id] = v;
    }
    // values for fields this type does not use are dropped, so KPIs never count stale data
    return out;
  };
  D.saveEntry = async e => {
    const now = new Date().toISOString();
    const rec = D.normalizeEntry({ ...e, id: e.id || D.uid(), createdAt: e.createdAt || now, updatedAt: now });
    await D.db.put('entries', rec);
    const i = S.entries.findIndex(x => x.id === rec.id);
    if (i >= 0) S.entries[i] = rec; else S.entries.push(rec);
    emit('entries');
    return rec;
  };
  D.deleteEntry = async id => {
    await D.db.del('entries', id);
    S.entries = S.entries.filter(e => e.id !== id);
    for (const n of S.notes.filter(n => n.linkedEntryId === id)) { n.linkedEntryId = null; await D.db.put('notes', n); }
    emit('entries');
  };
  D.inRange = (list, from, to) => list.filter(e => e.date >= from && e.date <= to);
  D.byDay = entries => { const map = {}; for (const e of entries) (map[e.date] = map[e.date] || []).push(e); return map; };
  D.countByType = entries => { const m = {}; for (const e of entries) m[e.type] = (m[e.type] || 0) + 1; return m; };

  /* ---------- KPI engine ---------- */
  function valueOf(e, field) {
    if (field === 'type') return e.type;
    if (field === 'status') return e.status;
    if (field === 'title') return e.title;
    return D.hasField(e, field) ? e[field] : undefined;
  }
  function test(e, c) {
    const v = valueOf(e, c.field), x = c.value;
    const num = n => n === '' || n == null ? NaN : Number(n);
    switch (c.op) {
      case 'is':
        if (c.field === 'status' && x === D.DONE) return D.isDone(e.status);
        if (Array.isArray(v)) return v.includes(x);
        if (typeof v === 'boolean') return v === (x === true || x === 'true');
        return String(v ?? '') === String(x ?? '');
      case 'isnot':
        if (c.field === 'status' && x === D.DONE) return !D.isDone(e.status);
        if (Array.isArray(v)) return !v.includes(x);
        if (typeof v === 'boolean') return v !== (x === true || x === 'true');
        return String(v ?? '') !== String(x ?? '');
      case 'gt': return num(v) > num(x);
      case 'lt': return num(v) < num(x);
      case 'gte': return num(v) >= num(x);
      case 'lte': return num(v) <= num(x);
      case 'contains': return String(Array.isArray(v) ? v.join(' ') : v ?? '').toLowerCase().includes(String(x ?? '').toLowerCase());
      case 'set': return v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length);
      case 'unset': return v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length);
      default: return true;
    }
  }
  D.kpiMatches = (k, e) => {
    const fs = k.filters || [];
    if (!fs.length) return true;
    return k.match === 'any' ? fs.some(c => test(e, c)) : fs.every(c => test(e, c));
  };
  /* Returns { value, n } where n = number of matching entries. */
  D.kpiValue = (k, entries) => {
    const hits = entries.filter(e => D.kpiMatches(k, e));
    if (k.agg === 'count' || !k.field) return { value: hits.length, n: hits.length };
    const vals = hits.map(e => e[k.field]).filter(v => v !== '' && v != null && isFinite(Number(v))).map(Number);
    if (!vals.length) return { value: 0, n: hits.length };
    if (k.agg === 'sum') return { value: vals.reduce((a, b) => a + b, 0), n: hits.length };
    if (k.agg === 'avg') return { value: vals.reduce((a, b) => a + b, 0) / vals.length, n: hits.length };
    if (k.agg === 'min') return { value: Math.min(...vals), n: hits.length };
    if (k.agg === 'max') return { value: Math.max(...vals), n: hits.length };
    return { value: 0, n: hits.length };
  };
  D.kpiIsDuration = k => k.agg !== 'count' && k.field && D.field(k.field) && D.field(k.field).kind === 'duration';
  D.fmtKpi = (k, v) => {
    if (D.kpiIsDuration(k)) return D.fmtMin(v);
    const n = k.agg === 'avg' ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
    return n.toLocaleString('en-US');
  };
  D.kpiSummary = (k, v) => { const u = D.kpiUnit(k); const n = D.fmtKpi(k, v); return u ? `${n} ${v === 1 && D.singular ? D.singular(u) : u}` : `${n} ${k.name.toLowerCase()}`; };
  D.kpiUnit = k => {
    if (D.kpiIsDuration(k)) return '';
    if (k.unit) return k.unit;
    if (k.agg === 'count') return 'entries';
    const f = D.field(k.field); return f && f.unit || '';
  };
  /* Target scaled to the shown range: "40 per week" over 30 days = 171.4 */
  D.kpiTarget = (k, from, to) => {
    if (!k.target || !(Number(k.target.value) > 0)) return null;
    const days = D.dayCount(from, to), per = { day: 1, week: 7, month: 30.44, range: days }[k.target.per] || days;
    return { value: Number(k.target.value) * (k.target.per === 'range' ? 1 : days / per), dir: k.target.dir || 'atleast' };
  };
  /* Breakdown of a KPI by the values of a choice / multi / yes-no field. */
  D.breakdown = (fieldId, k, entries) => {
    const f = D.field(fieldId); if (!f) return [];
    const groups = new Map();
    for (const e of entries) {
      if (!D.hasField(e, fieldId)) continue;
      let v = e[fieldId];
      const keys = f.kind === 'multi' ? (v || []) : f.kind === 'bool' ? [v ? f.name : 'Not ' + f.name.toLowerCase()] : (v ? [v] : []);
      for (const key of keys) { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(e); }
    }
    return [...groups.entries()].map(([label, list]) => ({ label, value: k ? D.kpiValue(k, list).value : list.length }))
      .filter(r => r.value).sort((a, b) => b.value - a.value);
  };
  /* Plain-English description of a KPI, for lists and previews. */
  D.describeKpi = k => {
    const f = D.field(k.field);
    let s = k.agg === 'count' || !f ? 'Count of entries' : `${D.AGGS[k.agg]} ${f.name}`;
    const conds = (k.filters || []).map(D.describeFilter).filter(Boolean);
    if (conds.length) s += ' where ' + conds.join(k.match === 'any' ? ' or ' : ' and ');
    return s;
  };
  D.OPS = { is: 'is', isnot: 'is not', gt: 'is more than', lt: 'is less than', gte: 'is at least', lte: 'is at most', contains: 'contains', set: 'is filled in', unset: 'is empty' };
  D.describeFilter = c => {
    const name = c.field === 'type' ? D.label('type') : c.field === 'status' ? D.label('status') : (D.field(c.field) || {}).name;
    if (!name) return '';
    let v = c.value;
    if (c.field === 'type') v = D.type(v).name;
    if (c.field === 'status' && v === D.DONE) v = 'done';
    const f = D.field(c.field);
    if (f && f.kind === 'bool') return (c.op === 'isnot') === (v === true || v === 'true') ? `not ${name}` : name;
    return c.op === 'set' || c.op === 'unset' ? `${name} ${D.OPS[c.op]}` : `${name} ${D.OPS[c.op] || c.op} ${v}`;
  };

  /* ---------- range ---------- */
  D.resolveRange = function (r = S.settings.range) {
    const t = D.today();
    switch (r.preset) {
      case 'today': return { from: t, to: t, label: 'Today' };
      case 'week': return { from: D.weekStart(t), to: D.addDays(D.weekStart(t), 6), label: 'This week' };
      case 'custom':
        if (r.from && r.to && r.from <= r.to) return { from: r.from, to: r.to, label: 'Custom range' };
        // fall through to month when custom is incomplete
      default: return { from: D.monthStart(t), to: D.monthEnd(t), label: 'This month' };
    }
  };
  D.previousRange = ({ from, to }) => { const n = D.dayCount(from, to); return { from: D.addDays(from, -n), to: D.addDays(from, -1) }; };

  /* ---------- types and fields ---------- */
  D.saveType = async t => {
    if (!t.id) t.id = 't_' + D.uid();
    if (t.order == null) t.order = S.types.length;
    await D.db.put('types', t);
    const i = S.types.findIndex(x => x.id === t.id);
    if (i >= 0) S.types[i] = t; else S.types.push(t);
    sortTypes(); emit('types');
  };
  D.deleteType = async id => {
    const n = S.entries.filter(e => e.type === id).length;
    if (n) throw new Error(`${n} ${n === 1 ? 'entry uses' : 'entries use'} this type. Move or delete them first.`);
    await D.db.del('types', id);
    S.types = S.types.filter(t => t.id !== id); emit('types');
  };
  D.saveField = async f => {
    if (!f.id) f.id = 'f_' + D.uid();
    const list = S.config.fields.slice(), i = list.findIndex(x => x.id === f.id);
    if (i >= 0) list[i] = f; else list.push(f);
    await D.saveConfig({ fields: list });
    return f;
  };
  D.fieldUsage = id => ({
    types: S.types.filter(t => t.fields.includes(id)),
    kpis: S.config.kpis.filter(k => k.field === id || (k.filters || []).some(c => c.field === id)),
    entries: S.entries.filter(e => id in e && e[id] !== '' && e[id] != null).length,
  });
  D.deleteField = async id => {
    const u = D.fieldUsage(id);
    if (u.kpis.length) throw new Error(`Used by KPI "${u.kpis[0].name}". Change or delete that KPI first.`);
    for (const t of u.types) await D.saveType({ ...t, fields: t.fields.filter(x => x !== id) });
    const b = S.config.dashboard.breakdowns.filter(x => x.field !== id);
    await D.saveConfig({ fields: S.config.fields.filter(f => f.id !== id), dashboard: { ...S.config.dashboard, breakdowns: b } });
  };
  D.saveKpi = async k => {
    if (!k.id) k.id = 'k_' + D.uid();
    if (k.order == null) k.order = S.config.kpis.reduce((m, x) => Math.max(m, x.order ?? 0), -1) + 1;
    const list = S.config.kpis.slice(), i = list.findIndex(x => x.id === k.id);
    if (i >= 0) list[i] = k; else list.push(k);
    await D.saveConfig({ kpis: list });
    return k;
  };
  D.deleteKpi = async id => {
    const d = S.config.dashboard;
    await D.saveConfig({ kpis: S.config.kpis.filter(k => k.id !== id),
      dashboard: { ...d, chart: d.chart === id ? 'types' : d.chart, breakdowns: d.breakdowns.filter(b => b.kpi !== id) } });
  };
  D.moveKpi = async (id, dir) => {
    const list = S.config.kpis.slice(), i = list.findIndex(k => k.id === id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((k, n) => { k.order = n; });
    await D.saveConfig({ kpis: list });
  };

  /* Apply a template (wizard or Settings > Templates). Entries are never deleted. */
  D.applyTemplate = async (tpl, { keepTypes = false } = {}) => {
    const t = structuredClone(tpl);
    if (!keepTypes) {
      const used = new Set(S.entries.map(e => e.type));
      const keep = S.types.filter(x => used.has(x.id) && !t.types.some(n => n.id === x.id));
      await D.db.clear('types');
      S.types = [...t.types, ...keep];
      await D.db.putMany('types', S.types);
    }
    // keep fields that existing entries or kept types still use
    const fieldIds = new Set(t.fields.map(f => f.id));
    const kept = (S.config ? S.config.fields : []).filter(f => !fieldIds.has(f.id) && S.types.some(x => x.fields.includes(f.id)));
    await D.saveConfig({ template: t.id, fields: [...t.fields, ...kept], statuses: t.statuses, kpis: t.kpis, dashboard: t.dashboard, ...(t.labels ? { labels: t.labels } : {}) }, { quiet: true });
    sortTypes(); emit('config');
  };
  D.exportSetup = () => JSON.stringify({ app: 'daybook', kind: 'setup', version: 2, exportedAt: new Date().toISOString(),
    name: S.config.template || 'custom', types: S.types, fields: S.config.fields, statuses: S.config.statuses, kpis: S.config.kpis, dashboard: S.config.dashboard, labels: S.config.labels }, null, 2);
  D.importSetup = async text => {
    let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
    if (d.app !== 'daybook' || d.kind !== 'setup' || !Array.isArray(d.types) || !Array.isArray(d.fields)) throw new Error('That file is not a Daybook setup.');
    await D.applyTemplate({ id: d.name || 'imported', types: d.types, fields: d.fields, statuses: d.statuses || S.config.statuses, kpis: d.kpis || [], dashboard: d.dashboard || {}, labels: d.labels });
  };

  /* ---------- notes ---------- */
  D.saveNote = async n => {
    const now = new Date().toISOString();
    const rec = { ...n, id: n.id || D.uid(), createdAt: n.createdAt || now, updatedAt: now };
    await D.db.put('notes', rec);
    const i = S.notes.findIndex(x => x.id === rec.id);
    if (i >= 0) S.notes[i] = rec; else S.notes.push(rec);
    emit('notes'); return rec;
  };
  D.deleteNote = async id => { await D.db.del('notes', id); S.notes = S.notes.filter(n => n.id !== id); emit('notes'); };
  D.notesFor = entryId => S.notes.filter(n => n.linkedEntryId === entryId);

  /* ---------- snapshots ---------- */
  D.saveSnapshot = async s => {
    const rec = { ...s, id: s.id || D.uid(), createdAt: s.createdAt || new Date().toISOString(), confirmedAt: new Date().toISOString() };
    await D.db.put('snapshots', rec);
    const i = S.snapshots.findIndex(x => x.id === rec.id);
    if (i >= 0) S.snapshots[i] = rec; else S.snapshots.push(rec);
    emit('snapshots'); return rec;
  };
  D.deleteSnapshot = async id => { await D.db.del('snapshots', id); S.snapshots = S.snapshots.filter(s => s.id !== id); emit('snapshots'); };
  /* A snapshot belongs on a calendar day only when its period is exactly that one day. */
  D.daySnapshots = day => S.snapshots.filter(s => s.from === day && s.to === day);
  D.overlappingSnapshots = (from, to) => S.snapshots.filter(s => s.from <= to && s.to >= from).sort((a, b) => a.from.localeCompare(b.from));

  /* ---------- backup ---------- */
  D.exportBackup = async () => {
    const snaps = [];
    for (const s of S.snapshots) snaps.push({ ...s, image: s.image ? await D.blobToDataURL(s.image) : null });
    return JSON.stringify({ app: 'daybook', version: 2, exportedAt: new Date().toISOString(),
      settings: S.settings, config: S.config, types: S.types, entries: S.entries, notes: S.notes, snapshots: snaps }, null, 2);
  };
  D.isDesktop = () => !!(window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke);
  D.hasOwnData = () => S.entries.some(e => !e.sample) || S.notes.some(n => !n.sample) || S.snapshots.some(s => !s.sample);
  D.downloadBackup = async () => D.download(`daybook-backup-${D.today()}.json`, await D.exportBackup(), 'application/json');
  /* Desktop app: one automatic backup a day into Downloads/Daybook backups (newest 14 kept). */
  D.autoBackup = async () => {
    if (!D.isDesktop() || !D.hasOwnData() || S.settings.lastAutoBackup === D.today()) return;
    try {
      const day = D.today(), json = await D.exportBackup();
      const dir = await window.__TAURI_INTERNALS__.invoke('auto_backup', new TextEncoder().encode(json), { headers: { 'x-day': day } });
      S.settings.lastAutoBackup = day; S.settings.autoBackupDir = dir;
      await D.db.put('kv', { key: 'settings', value: S.settings });   // quiet: no re-render
    } catch (e) { console.warn('Automatic backup failed:', e); }
  };
  D.importBackup = async text => {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
    if (data.app !== 'daybook' || !Array.isArray(data.entries)) throw new Error('That file is not a Daybook backup.');
    for (const e of data.entries) if (!D.isValidYmd(e.date || '')) throw new Error('Backup has an entry with an invalid date.');
    const keyRow = (await D.db.all('kv')).find(r => r.key === 'aiKeys');
    for (const s of ['entries', 'notes', 'snapshots', 'types', 'kv']) await D.db.clear(s);
    if (keyRow) await D.db.put('kv', keyRow);
    const snaps = (data.snapshots || []).map(s => ({ ...s, image: s.image ? D.dataURLToBlob(s.image) : null }));
    if (data.types && data.types.length) await D.db.putMany('types', data.types);
    await D.db.putMany('entries', data.entries);
    await D.db.putMany('notes', data.notes || []);
    await D.db.putMany('snapshots', snaps);
    // version 1 backups have no config: load() migrates them like an upgraded install
    if (data.config) await D.db.put('kv', { key: 'config', value: data.config });
    await D.db.put('kv', { key: 'settings', value: Object.assign({}, data.settings || {}, { seeded: true, setupDone: true }) });
    await D.load(); emit('all');
  };
  D.entriesCSV = () => {
    const fields = S.config.fields;
    const head = [D.label('date'), D.label('type'), D.label('title'), D.label('status'), ...fields.map(f => f.name + (D.unitNote(f) ? ` (${D.unitNote(f)})` : '')), D.label('notes')];
    const rows = [...S.entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => [
      e.date, D.type(e.type).name, e.title, e.status,
      ...fields.map(f => { const v = D.hasField(e, f.id) ? e[f.id] : ''; return Array.isArray(v) ? v.join('; ') : typeof v === 'boolean' ? (v ? 'yes' : '') : v; }),
      e.notes,
    ].map(D.csvCell).join(','));
    return [head.map(D.csvCell).join(','), ...rows].join('\r\n');
  };
  D.resetAll = async () => {
    for (const s of ['entries', 'notes', 'snapshots', 'types', 'kv']) await D.db.clear(s);
    S.config = null; S.types = [];
    await D.load(); emit('all');
  };
  D.removeSample = async () => {
    await D.db.delMany('entries', S.entries.filter(e => e.sample).map(e => e.id));
    await D.db.delMany('notes', S.notes.filter(n => n.sample).map(n => n.id));
    await D.db.delMany('snapshots', S.snapshots.filter(s => s.sample).map(s => s.id));
    S.entries = S.entries.filter(e => !e.sample);
    S.notes = S.notes.filter(n => !n.sample);
    S.snapshots = S.snapshots.filter(s => !s.sample);
    emit('all');
  };
  D.hasSample = () => S.entries.some(e => e.sample) || S.notes.some(n => n.sample) || S.snapshots.some(s => s.sample);
})(window.D);
