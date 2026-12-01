/* First-run setup wizard: role/template -> what you log -> fields -> KPIs -> review.
   Each step edits the real setup (the same editors as Settings), so nothing has to
   be copied at the end. It shows while settings.setupDone is false. */
(function (D) {
  const { esc } = D;
  const STEPS = ['Your role', 'What you log', 'Fields', 'KPIs', 'Review'];
  const W = { step: 0, pick: 'designer', sample: true, name: '' };

  D.wizardActive = () => !D.state.settings.setupDone;

  D.renderWizard = function () {
    const host = D.$('#wizard');
    const S = D.state, cfg = S.config;
    if (cfg && cfg.template && W.step === 0 && !W.touched) W.pick = cfg.template;
    const body = [step1, step2, step3, step4, step5][W.step]();
    host.innerHTML = `
      <div class="wz">
        <aside class="wz-rail">
          <div class="wz-brand"><span class="wz-mark" aria-hidden="true">${D.LOGO}</span><span class="serif">Daybook</span></div><div class="wz-title">Set up your workspace</div>
          <ol class="wz-steps">${STEPS.map((s, i) => `<li class="${i < W.step ? 'done' : i === W.step ? 'on' : ''}" ${i === W.step ? 'aria-current="step"' : ''}><i>${i + 1}</i><span>${s}</span></li>`).join('')}</ol>
          <p class="muted small wz-note">Everything here can be changed later in Settings.</p>
        </aside>
        <main class="wz-body" id="wzBody" tabindex="-1">
          <div class="eyebrow">Step ${W.step + 1} of ${STEPS.length}</div>
          ${body.html}
          <footer class="wz-foot">
            ${W.step > 0 ? '<button type="button" class="btn ghost" data-back>Back</button>' : ''}
            <span class="spacer"></span>
            ${W.step > 0 && W.step < 4 ? '<button type="button" class="btn ghost" data-skip>Skip to review</button>' : ''}
            <button type="button" class="btn primary" data-next>${W.step === 4 ? 'Finish setup' : W.step === 0 ? 'Next: what you log' : 'Next: ' + STEPS[W.step + 1].toLowerCase()}</button>
          </footer>
        </main>
      </div>`;
    if (body.bind) body.bind(host);
    const go = async n => { if (W.step === 0) { const ok = await commitStep1(host); if (!ok) return; } W.step = n; D.editors.reset(); D.renderWizard(); D.$('#wzBody').focus(); };
    host.querySelector('[data-next]').onclick = () => W.step === 4 ? finish(host) : go(W.step + 1);
    const back = host.querySelector('[data-back]'); if (back) back.onclick = () => go(W.step - 1);
    const skip = host.querySelector('[data-skip]'); if (skip) skip.onclick = () => go(4);
  };

  function step1() {
    return {
      html: `<h1 class="wz-h">What kind of work do you do?</h1>
        <p class="sub">Pick the closest starting point. You will rename, remove or add anything in the next steps.</p>
        <label class="fld wz-name"><span>Your name <small>optional, shown in the sidebar</small></span><input id="wzName" value="${esc(W.name || D.state.settings.name || '')}"></label>
        <div class="tpl-grid" role="radiogroup" aria-label="Starting template">${D.TEMPLATE_ORDER.map(id => { const t = D.TEMPLATES[id]; return `
          <label class="tpl ${W.pick === id ? 'on' : ''}"><input type="radio" name="tpl" value="${id}" ${W.pick === id ? 'checked' : ''} class="sr">
            <b class="serif">${esc(t.name)}</b><span class="muted small">${esc(t.blurb)}</span>
            <span class="tpl-types">${t.types.slice(0, 5).map(x => `<span class="chip"><span class="dot" style="--c:${x.color}"></span>${esc(x.name)}</span>`).join('')}</span>
          </label>`; }).join('')}</div>
        <p class="muted small wz-restore">Moving from another computer? <label class="link-file">Restore a backup<input type="file" id="wzRestore" accept=".json,application/json" class="sr"></label> instead.</p>`,
      bind: host => {
        host.querySelectorAll('input[name=tpl]').forEach(r => r.onchange = () => { W.pick = r.value; W.touched = true; W.name = D.$('#wzName').value; D.renderWizard(); });
        D.$('#wzRestore', host).onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          if (!await D.confirm('Restore this backup?', `Your entries, notes, snapshots and setup come back from "${f.name}". Setup is skipped.`, { ok: 'Restore', danger: false })) { e.target.value = ''; return; }
          try { await D.importBackup(await D.readText(f)); W.step = 0; location.hash = '#/overview'; D.toast('Backup restored'); }
          catch (err) { D.toast(err.message, 'err'); e.target.value = ''; }
        };
      },
    };
  }
  async function commitStep1(host) {
    W.name = D.$('#wzName', host).value.trim();
    const cfg = D.state.config;
    if (!cfg || cfg.template !== W.pick || W.touched) await D.applyTemplate(D.TEMPLATES[W.pick]);
    W.touched = false;
    await D.saveSettings({ name: W.name });
    return true;
  }
  function step2() {
    return { html: `<h1 class="wz-h">What do you log in a day?</h1><p class="sub">These are your work types. Rename them, change colours, remove what you don't do, or add your own.</p><div id="wzEd" class="wz-ed"></div>`,
      bind: host => D.editors.types(D.$('#wzEd', host)) };
  }
  function step3() {
    return { html: `<h1 class="wz-h">What do you record on each entry?</h1><p class="sub">Fields hold details like a client, a count or a yes/no. Name them in your own words and choose which types use them.</p><div id="wzEd" class="wz-ed"></div>`,
      bind: host => D.editors.fields(D.$('#wzEd', host)) };
  }
  function step4() {
    return { html: `<h1 class="wz-h">What do you want to measure?</h1><p class="sub">KPIs count entries or add up a field, for the date range you pick on the dashboard. Name them, set targets, choose what shows.</p><div id="wzEd" class="wz-ed"></div>`,
      bind: host => D.editors.kpis(D.$('#wzEd', host)) };
  }
  function step5() {
    const S = D.state, cfg = S.config;
    return {
      html: `<h1 class="wz-h">Ready to go</h1><p class="sub">Here is your setup. Change any of it later in Settings.</p>
        <div class="wz-review">
          <section class="card"><h2 class="eyebrow">Work types · ${S.types.length}</h2><ul class="plain">${S.types.map(t => `<li><span class="dot" style="--c:${esc(t.color)}"></span>${esc(t.name)} <span class="muted small">${D.fieldsOf(t.id).map(f => esc(f.name)).join(', ') || 'no extra fields'}</span></li>`).join('')}</ul></section>
          <section class="card"><h2 class="eyebrow">KPIs · ${cfg.kpis.length}</h2><ul class="plain">${cfg.kpis.map(k => `<li><span class="dot" style="--c:${esc(k.color || '#3a3833')}"></span><b>${esc(k.name)}</b> <span class="muted small">${esc(D.describeKpi(k))}${k.show ? '' : ' · hidden'}</span></li>`).join('') || '<li class="muted">None yet</li>'}</ul></section>
        </div>
        <label class="fld check wz-sample"><input type="checkbox" id="wzSample" ${W.sample ? 'checked' : ''}><span>Add sample data so I can look around first <small>removable any time with one click</small></span></label>`,
      bind: host => { D.$('#wzSample', host).onchange = e => { W.sample = e.target.checked; }; },
    };
  }
  async function finish(host) {
    const btn = host.querySelector('[data-next]'); btn.disabled = true; btn.textContent = 'Setting up…';
    if (W.sample && !D.hasSample() && !D.state.entries.length) await D.seedSample();
    W.step = 0; D.editors.reset();
    await D.saveSettings({ setupDone: true, seeded: true });
    location.hash = '#/overview';
    D.toast('Setup done. Press N any time to add an entry.');
  }
})(window.D);
