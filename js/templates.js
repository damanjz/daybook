/* Starter setups offered by the first-run wizard and Settings > Templates.
   Every part is editable afterwards. Field ids are stable keys stored on entries.
   `sample` drives the removable demo data for that template. */
(function (D) {
  const common = {
    minutes:   { id: 'minutes', name: 'Minutes lost', kind: 'duration', required: true },
    followups: { id: 'followups', name: 'Follow-ups', kind: 'list' },
    impact:    { id: 'impact', name: 'Impact', kind: 'longtext' },
    evidence:  { id: 'evidence', name: 'Evidence', kind: 'text' },
  };
  const done = n => ({ field: 'status', op: 'is', value: D.DONE });
  const typeIs = id => ({ field: 'type', op: 'is', value: id });
  const k = (id, name, agg, field, filters, extra = {}) => ({ id, name, agg, field: field || null, filters, match: 'all', show: true, ...extra });
  const blockedKpi = (typeId) => k('k_blocked', 'Blocked time', 'sum', 'minutes', [typeIs(typeId)], { color: '#6b665e', target: { value: 120, per: 'week', dir: 'atmost' } });
  const oneType = { id: 'one', name: 'Manager 1:1', color: '#0b7468', fields: ['followups'] };
  const winType = { id: 'win', name: 'Win', color: '#8a5800', fields: ['impact', 'evidence'] };
  const SHARED_SAMPLE_TITLES = {
    one: ['1:1 with manager'],
    win: ['Shipped ahead of schedule', 'Praised by the client', 'Cut turnaround time in half'],
  };

  D.TEMPLATES = {
    designer: {
      id: 'designer', name: 'Designer', blurb: 'Batches, assets, regions, rush work. Posters, thumbnails, key art.',
      statuses: [{ name: 'Planned', done: false }, { name: 'In progress', done: false }, { name: 'Done', done: true }, { name: 'Blocked', done: false }],
      fields: [
        { id: 'project', name: 'Project or queue', kind: 'text' },
        { id: 'show', name: 'Show / title', kind: 'text' },
        { id: 'region', name: 'Region', kind: 'choice', options: ['NA', 'UK', 'EU', 'IN', 'JP', 'LATAM', 'MENA', 'APAC'] },
        { id: 'deliverable', name: 'Deliverable', kind: 'choice', options: ['Key art', 'Thumbnail', 'Banner', 'Hero', 'Tile', 'Social'] },
        { id: 'qty', name: 'Batches', kind: 'number', unit: 'batches' },
        { id: 'assets', name: 'Assets', kind: 'number', unit: 'assets' },
        { id: 'rushTag', name: 'Rush', kind: 'bool' },
        { id: 'deadline', name: 'Rush deadline', kind: 'datetime', showIf: 'rushTag' },
        { ...common.minutes, name: 'NPT minutes' }, common.followups, common.impact, common.evidence,
      ],
      types: [
        { id: 'production', name: 'Production', color: '#2338d9', order: 0, fields: ['project', 'show', 'region', 'deliverable', 'qty', 'assets', 'rushTag', 'deadline'] },
        { id: 'rush', name: 'Rush Request', color: '#c0361f', order: 1, fields: ['project', 'show', 'region', 'deliverable', 'deadline', 'qty', 'assets'] },
        { id: 'npt', name: 'NPT', color: '#6b665e', order: 2, fields: ['minutes'] },
        { ...oneType, order: 3 }, { ...winType, name: 'Accomplishment', order: 4 },
      ],
      kpis: [
        k('k_prod', 'Production', 'sum', 'qty', [done()], { color: '#2338d9' }),
        k('k_assets', 'Assets', 'sum', 'assets', [done()], { color: '#6a3fc0' }),
        k('k_rush', 'Rush requests', 'count', null, [typeIs('rush'), { field: 'rushTag', op: 'is', value: true }], { match: 'any', unit: 'requests', color: '#c0361f' }),
        k('k_npt', 'NPT', 'sum', 'minutes', [typeIs('npt')], { color: '#6b665e' }),
        k('k_one', 'Manager 1:1s', 'count', null, [typeIs('one')], { unit: 'meetings', color: '#0b7468' }),
        k('k_win', 'Accomplishments', 'count', null, [typeIs('win')], { unit: 'logged', color: '#8a5800' }),
      ],
      dashboard: { chart: 'types', breakdowns: [{ field: 'region', kpi: 'k_assets' }] },
      sample: {
        rate: { production: [2, 4], rush: 0.14, npt: 0.22, one: 'biweekly', win: 'monthly' },
        titles: { production: ['Key art batch', 'Thumbnail set', 'Banner adapts', 'Hero refresh', 'Tile localisation'], rush: ['Same-day thumbnail fix'],
          npt: ['Render queue down', 'Waiting on approved copy', 'VPN disconnect', 'Tool update'], ...SHARED_SAMPLE_TITLES },
        values: { show: ['Northbound', 'Glass Harbor', 'The Quiet Year', 'Red Meridian', 'Saltwater Kings', 'Iron Orchard'], qty: [1, 3], assets: [6, 36], minutes: [15, 90] },
      },
    },

    developer: {
      id: 'developer', name: 'Developer', blurb: 'Features, bugs, reviews, story points, blocked time.',
      statuses: [{ name: 'To do', done: false }, { name: 'In progress', done: false }, { name: 'In review', done: false }, { name: 'Done', done: true }, { name: 'Blocked', done: false }],
      fields: [
        { id: 'ticket', name: 'Ticket', kind: 'text' },
        { id: 'repo', name: 'Repo', kind: 'choice', options: ['web', 'api', 'mobile', 'infra'] },
        { id: 'severity', name: 'Severity', kind: 'choice', options: ['Low', 'Medium', 'High', 'Critical'] },
        { id: 'points', name: 'Story points', kind: 'number', unit: 'points' },
        { id: 'pr', name: 'Pull request', kind: 'link' },
        common.minutes, common.followups, common.impact, common.evidence,
      ],
      types: [
        { id: 'feature', name: 'Feature work', color: '#2338d9', order: 0, fields: ['ticket', 'repo', 'points', 'pr'] },
        { id: 'bug', name: 'Bug fix', color: '#c0361f', order: 1, fields: ['ticket', 'repo', 'severity', 'points', 'pr'] },
        { id: 'review', name: 'Code review', color: '#5b3cc4', order: 2, fields: ['repo', 'pr'] },
        { id: 'blocked', name: 'Blocked time', color: '#6b665e', order: 3, fields: ['minutes'] },
        { ...oneType, order: 4 }, { ...winType, order: 5 },
      ],
      kpis: [
        k('k_points', 'Points shipped', 'sum', 'points', [done()], { color: '#2338d9', target: { value: 8, per: 'week', dir: 'atleast' } }),
        k('k_bugs', 'Bugs fixed', 'count', null, [typeIs('bug'), done()], { unit: 'bugs', color: '#c0361f' }),
        k('k_reviews', 'Reviews', 'count', null, [typeIs('review')], { unit: 'reviews', color: '#5b3cc4' }),
        blockedKpi('blocked'),
        k('k_win', 'Wins', 'count', null, [typeIs('win')], { unit: 'logged', color: '#8a5800' }),
      ],
      dashboard: { chart: 'types', breakdowns: [{ field: 'repo', kpi: 'k_points' }] },
      sample: {
        rate: { feature: [1, 2], bug: 0.6, review: [1, 2], blocked: 0.2, one: 'biweekly', win: 'monthly' },
        titles: { feature: ['Checkout redesign', 'Search filters', 'Settings page', 'Export to CSV'], bug: ['Fix login redirect', 'Crash on empty cart', 'Timezone bug in reports'],
          review: ['Review payments PR', 'Review API client'], blocked: ['CI pipeline down', 'Waiting on design', 'Staging outage'], ...SHARED_SAMPLE_TITLES },
        values: { ticket: ['DEV-412', 'DEV-433', 'DEV-451', 'DEV-460'], points: [1, 5], minutes: [20, 120] },
      },
    },

    support: {
      id: 'support', name: 'Support', blurb: 'Tickets, satisfaction, handle time, escalations.',
      statuses: [{ name: 'Open', done: false }, { name: 'Done', done: true }],
      fields: [
        { id: 'queue', name: 'Queue', kind: 'choice', options: ['General', 'Billing', 'Technical', 'VIP'] },
        { id: 'channel', name: 'Channel', kind: 'choice', options: ['Email', 'Chat', 'Phone', 'Social'] },
        { id: 'tickets', name: 'Tickets closed', kind: 'number', unit: 'tickets' },
        { id: 'csat', name: 'CSAT', kind: 'number', unit: '%' },
        { id: 'handle', name: 'Average handle time', kind: 'duration' },
        { id: 'escalatedTo', name: 'Escalated to', kind: 'text' },
        { id: 'spent', name: 'Time spent', kind: 'duration' },
        common.minutes, common.followups, common.impact, common.evidence,
      ],
      types: [
        { id: 'shift', name: 'Ticket shift', color: '#2338d9', order: 0, fields: ['queue', 'channel', 'tickets', 'csat', 'handle'] },
        { id: 'escalation', name: 'Escalation', color: '#c0361f', order: 1, fields: ['queue', 'channel', 'escalatedTo'] },
        { id: 'training', name: 'Training', color: '#5b3cc4', order: 2, fields: ['spent'] },
        { id: 'blocked', name: 'Blocked time', color: '#6b665e', order: 3, fields: ['minutes'] },
        { ...oneType, order: 4 }, { ...winType, order: 5 },
      ],
      kpis: [
        k('k_tickets', 'Tickets closed', 'sum', 'tickets', [done()], { color: '#2338d9', target: { value: 60, per: 'week', dir: 'atleast' } }),
        k('k_csat', 'Average CSAT', 'avg', 'csat', [typeIs('shift')], { color: '#0b7468' }),
        k('k_handle', 'Average handle time', 'avg', 'handle', [typeIs('shift')], { color: '#5b3cc4' }),
        k('k_esc', 'Escalations', 'count', null, [typeIs('escalation')], { unit: 'escalations', color: '#c0361f' }),
        blockedKpi('blocked'),
      ],
      dashboard: { chart: 'types', breakdowns: [{ field: 'channel', kpi: 'k_tickets' }] },
      sample: {
        rate: { shift: [1, 2], escalation: 0.3, training: 0.1, blocked: 0.15, one: 'biweekly', win: 'monthly' },
        titles: { shift: ['Morning queue', 'Afternoon queue', 'Chat shift'], escalation: ['Refund over limit', 'Outage report', 'Account locked'],
          training: ['New billing tool training', 'Product update session'], blocked: ['Helpdesk slow', 'Phone line down'], ...SHARED_SAMPLE_TITLES },
        values: { tickets: [8, 25], csat: [78, 99], handle: [6, 18], spent: [30, 90], minutes: [15, 60], escalatedTo: ['Billing team', 'Tier 2', 'Engineering'] },
      },
    },

    sales: {
      id: 'sales', name: 'Sales', blurb: 'Calls, meetings, proposals, pipeline and revenue won.',
      statuses: [{ name: 'Planned', done: false }, { name: 'Done', done: true }, { name: 'Cancelled', done: false }],
      fields: [
        { id: 'account', name: 'Account', kind: 'text' },
        { id: 'segment', name: 'Segment', kind: 'choice', options: ['SMB', 'Mid-market', 'Enterprise'] },
        { id: 'stage', name: 'Stage', kind: 'choice', options: ['Prospect', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] },
        { id: 'value', name: 'Deal value', kind: 'number', unit: 'USD' },
        { id: 'calls', name: 'Calls', kind: 'number', unit: 'calls' },
        common.minutes, common.followups, common.impact, common.evidence,
      ],
      types: [
        { id: 'calls', name: 'Call block', color: '#2338d9', order: 0, fields: ['segment', 'calls'] },
        { id: 'meeting', name: 'Client meeting', color: '#0b7468', order: 1, fields: ['account', 'segment', 'stage'] },
        { id: 'proposal', name: 'Proposal sent', color: '#5b3cc4', order: 2, fields: ['account', 'segment', 'value'] },
        { id: 'won', name: 'Deal won', color: '#8a5800', order: 3, fields: ['account', 'segment', 'value'] },
        { id: 'blocked', name: 'Blocked time', color: '#6b665e', order: 4, fields: ['minutes'] },
        { ...oneType, order: 5 },
      ],
      kpis: [
        k('k_calls', 'Calls made', 'sum', 'calls', [done()], { color: '#2338d9', target: { value: 80, per: 'week', dir: 'atleast' } }),
        k('k_meet', 'Client meetings', 'count', null, [typeIs('meeting'), done()], { unit: 'meetings', color: '#0b7468' }),
        k('k_pipe', 'Pipeline added', 'sum', 'value', [typeIs('proposal')], { color: '#5b3cc4' }),
        k('k_won', 'Revenue won', 'sum', 'value', [typeIs('won')], { color: '#8a5800' }),
        blockedKpi('blocked'),
      ],
      dashboard: { chart: 'types', breakdowns: [{ field: 'segment', kpi: 'k_won' }] },
      sample: {
        rate: { calls: [1, 1], meeting: [0, 2], proposal: 0.3, won: 0.12, blocked: 0.1, one: 'biweekly' },
        titles: { calls: ['Outbound call block', 'Follow-up calls'], meeting: ['Discovery call', 'Demo', 'Pricing review'], proposal: ['Proposal sent'], won: ['Contract signed'],
          blocked: ['CRM outage', 'Waiting on legal'], ...SHARED_SAMPLE_TITLES },
        values: { account: ['Northwind', 'Contoso', 'Fabrikam', 'Tailspin', 'Litware'], value: [2000, 60000], calls: [8, 30], minutes: [20, 90] },
      },
    },

    finance: {
      id: 'finance', name: 'Finance', blurb: 'Invoices, reconciliations, month-end close, reports and audit requests.',
      statuses: [{ name: 'To do', done: false }, { name: 'In progress', done: false }, { name: 'In review', done: false }, { name: 'Done', done: true }],
      fields: [
        { id: 'entity', name: 'Entity', kind: 'choice', options: ['HQ', 'US', 'UK', 'EU', 'India'] },
        { id: 'invoices', name: 'Invoices', kind: 'number', unit: 'invoices' },
        { id: 'amount', name: 'Amount', kind: 'number', unit: 'USD' },
        { id: 'accounts', name: 'Accounts', kind: 'number', unit: 'accounts' },
        { id: 'variance', name: 'Unexplained variance', kind: 'number', unit: 'USD' },
        { id: 'report', name: 'Report', kind: 'choice', options: ['P&L', 'Balance sheet', 'Cash flow', 'Forecast', 'Budget vs actual'] },
        { id: 'period', name: 'Period', kind: 'text' },
        { id: 'due', name: 'Due date', kind: 'date' },
        { id: 'onTime', name: 'On time', kind: 'bool' },
        { id: 'auditor', name: 'Requested by', kind: 'text' },
        common.minutes, common.followups, common.impact, common.evidence,
      ],
      types: [
        { id: 'invoice', name: 'Invoice batch', color: '#2338d9', order: 0, fields: ['entity', 'invoices', 'amount'] },
        { id: 'recon', name: 'Reconciliation', color: '#0b7468', order: 1, fields: ['entity', 'period', 'accounts', 'variance'] },
        { id: 'close', name: 'Close task', color: '#5b3cc4', order: 2, fields: ['entity', 'period', 'due', 'onTime'] },
        { id: 'report', name: 'Report', color: '#8a5800', order: 3, fields: ['report', 'entity', 'period', 'due', 'onTime'] },
        { id: 'audit', name: 'Audit request', color: '#c0361f', order: 4, fields: ['auditor', 'entity', 'due'] },
        { id: 'blocked', name: 'Blocked time', color: '#6b665e', order: 5, fields: ['minutes'] },
        { ...oneType, order: 6 },
      ],
      kpis: [
        k('k_inv', 'Invoices processed', 'sum', 'invoices', [done()], { color: '#2338d9', target: { value: 150, per: 'week', dir: 'atleast' } }),
        k('k_amt', 'Value processed', 'sum', 'amount', [typeIs('invoice'), done()], { color: '#1d6a9e' }),
        k('k_acc', 'Accounts reconciled', 'sum', 'accounts', [typeIs('recon'), done()], { color: '#0b7468' }),
        k('k_var', 'Unexplained variance', 'sum', 'variance', [typeIs('recon')], { color: '#a3245f', target: { value: 500, per: 'month', dir: 'atmost' } }),
        k('k_rep', 'Reports delivered', 'count', null, [typeIs('report'), done()], { unit: 'reports', color: '#8a5800' }),
        k('k_late', 'Missed deadlines', 'count', null, [{ field: 'onTime', op: 'is', value: false }, done()], { unit: 'tasks', color: '#c0361f', show: false }),
        k('k_audit', 'Audit requests closed', 'count', null, [typeIs('audit'), done()], { unit: 'requests', color: '#c0361f' }),
        blockedKpi('blocked'),
      ],
      dashboard: { chart: 'types', breakdowns: [{ field: 'entity', kpi: 'k_amt' }, { field: 'report', kpi: 'k_rep' }] },
      sample: {
        rate: { invoice: [1, 2], recon: 0.5, close: 0.25, report: 0.3, audit: 0.15, blocked: 0.15, one: 'biweekly' },
        titles: { invoice: ['Vendor invoice batch', 'AP run', 'Expense claims batch'], recon: ['Bank reconciliation', 'Intercompany reconciliation', 'Credit card reconciliation'],
          close: ['Accruals', 'Prepaid amortisation', 'Revenue cut-off review'], report: ['Monthly management pack', 'Cash flow forecast update', 'Budget vs actual review'],
          audit: ['Sample of Q3 invoices', 'Fixed asset register support'], blocked: ['ERP slow', 'Waiting on bank statements'], ...SHARED_SAMPLE_TITLES },
        values: { invoices: [20, 60], amount: [5000, 120000], accounts: [3, 15], variance: [0, 400], period: ['Oct 2026', 'Nov 2026'], auditor: ['External audit', 'Group finance'], onTime: 0.88, minutes: [15, 75] },
      },
    },

    general: {
      id: 'general', name: 'General', blurb: 'Tasks, meetings, time spent, wins. A neutral start for any job.',
      statuses: [{ name: 'To do', done: false }, { name: 'In progress', done: false }, { name: 'Done', done: true }],
      fields: [
        { id: 'project', name: 'Project', kind: 'text' },
        { id: 'priority', name: 'Priority', kind: 'choice', options: ['Low', 'Medium', 'High'] },
        { id: 'spent', name: 'Time spent', kind: 'duration' },
        common.minutes, common.followups, common.impact, common.evidence,
      ],
      types: [
        { id: 'task', name: 'Task', color: '#2338d9', order: 0, fields: ['project', 'priority', 'spent'] },
        { id: 'meeting', name: 'Meeting', color: '#5b3cc4', order: 1, fields: ['project', 'spent'] },
        { id: 'blocked', name: 'Blocked time', color: '#6b665e', order: 2, fields: ['minutes'] },
        { ...oneType, order: 3 }, { ...winType, order: 4 },
      ],
      kpis: [
        k('k_tasks', 'Tasks done', 'count', null, [typeIs('task'), done()], { unit: 'tasks', color: '#2338d9' }),
        k('k_time', 'Time on tasks', 'sum', 'spent', [typeIs('task')], { color: '#0b7468' }),
        k('k_meet', 'Meetings', 'count', null, [typeIs('meeting')], { unit: 'meetings', color: '#5b3cc4' }),
        blockedKpi('blocked'),
        k('k_win', 'Wins', 'count', null, [typeIs('win')], { unit: 'logged', color: '#8a5800' }),
      ],
      dashboard: { chart: 'types', breakdowns: [{ field: 'priority', kpi: 'k_tasks' }] },
      sample: {
        rate: { task: [2, 4], meeting: [0, 2], blocked: 0.15, one: 'biweekly', win: 'monthly' },
        titles: { task: ['Draft the quarterly report', 'Update the team wiki', 'Prepare the budget sheet', 'Review vendor contract'], meeting: ['Team stand-up', 'Planning meeting', 'Client check-in'],
          blocked: ['Laptop update', 'Waiting on approval'], ...SHARED_SAMPLE_TITLES },
        values: { project: ['Q1 planning', 'Website', 'Hiring', 'Budget'], spent: [20, 150], minutes: [15, 60] },
      },
    },

    blank: {
      id: 'blank', name: 'Blank', blurb: 'Start empty and build your own.',
      statuses: [{ name: 'To do', done: false }, { name: 'Done', done: true }],
      fields: [],
      types: [{ id: 'task', name: 'Task', color: '#2338d9', order: 0, fields: [] }],
      kpis: [k('k_done', 'Done', 'count', null, [done()], { unit: 'entries', color: '#2338d9' })],
      dashboard: { chart: 'types', breakdowns: [] },
      sample: { rate: { task: [1, 3] }, titles: { task: ['Task'] }, values: {} },
    },
  };
  D.TEMPLATE_ORDER = ['designer', 'developer', 'support', 'sales', 'finance', 'general', 'blank'];
})(window.D);
