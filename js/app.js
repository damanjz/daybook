(function (D) {
  const ROUTES = ['overview', 'log', 'calendar', 'snapshots', 'notes', 'settings'];
  const TITLES = { overview: 'Overview', log: 'Work log', calendar: 'Calendar', snapshots: 'Snapshots', notes: 'Meeting notes', settings: 'Settings' };
  let route = 'overview';

  D.render = function () {
    const wiz = D.wizardActive() || !D.state.config;
    D.$('#wizard').hidden = !wiz;
    D.$('.shell').hidden = wiz;
    D.$('#addEntryFab').hidden = wiz;
    if (wiz) { document.title = 'Set up · Daybook'; D.renderWizard(); return; }
    const view = D.$('#view');
    const y = window.scrollY;
    view.innerHTML = '';
    D.views[route](view);
    window.scrollTo(0, y);
    D.$$('.nav a').forEach(a => { if (a.dataset.route === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const nm = D.state.settings.name || '', tpl = D.TEMPLATES[(D.state.config || {}).template];
    const setupName = tpl ? `${tpl.name} setup` : 'Custom setup';
    D.$('#whoName').textContent = nm || setupName;
    D.$('#whoInitial').textContent = (nm || setupName).trim()[0].toUpperCase();
    D.$('#whoSetup').textContent = nm ? setupName : 'Add your name';
    document.title = `${TITLES[route]} · Daybook`;
    D.$('#sampleBanner').hidden = !D.hasSample();
  };

  function onHash() {
    const r = (location.hash.match(/^#\/(\w+)/) || [])[1];
    const next = ROUTES.includes(r) ? r : 'overview';
    const changed = next !== route; route = next;
    D.render();
    if (changed) { window.scrollTo(0, 0); D.$('#view').focus({ preventScroll: true }); }
  }

  async function init() {
    try {
      await D.load();
    } catch (e) {
      D.$('#view').innerHTML = `<div class="card fatal"><h1 class="display-s">Storage is blocked</h1><p>This browser did not allow local storage (IndexedDB), so nothing can be saved. Open the page in Chrome or Edge outside private mode.</p><pre>${D.esc(e && e.message)}</pre></div>`;
      return;
    }
    D.$('.brand-mark').innerHTML = D.LOGO;
    D.onChange(() => D.render());
    window.addEventListener('hashchange', onHash);
    const add = () => {
      // pre-fill the selected calendar day when adding from the calendar
      const sel = route === 'calendar' ? D.$('.cal-day[aria-pressed=true]') : null;
      D.openEntryForm(sel ? { date: sel.dataset.day } : {});
    };
    D.$('#addEntryBtn').addEventListener('click', add);
    D.$('#addEntryFab').addEventListener('click', add);
    D.$('#removeSampleBtn').addEventListener('click', D.confirmRemoveSample);
    // ask the browser not to clear Daybook's storage when the disk runs low (granted silently in Chrome and Edge for a bookmarked or often-used page)
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(ok => { D.state.persisted = ok; }).catch(() => {});
    D.autoBackup(); setInterval(D.autoBackup, 36e5);   // desktop app: once a day, checked hourly
    document.addEventListener('keydown', e => {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if (t.closest('input,textarea,select,[contenteditable]') || D.$('#modal').open || D.wizardActive()) return;
      e.preventDefault(); add();
    });
    let w = window.innerWidth;
    window.addEventListener('resize', D.debounce(() => { if (window.innerWidth !== w && route === 'overview') { w = window.innerWidth; D.render(); } }, 150));
    onHash();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})(window.D);
