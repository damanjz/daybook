/* Meeting notes: source (original kept untouched) -> editable source -> draft -> approve/export/link. */
(function (D) {
  const { esc } = D;
  D.views = D.views || {};
  let openId = null, showOriginal = false, busy = false;

  D.views.notes = function (root) {
    const S = D.state;
    const notes = [...S.notes].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const n = openId === 'new' ? null : notes.find(x => x.id === openId);
    root.innerHTML = `
      <header class="page-head">
        <div><h1 class="display">Meeting notes</h1><p class="sub">Paste or upload rough notes, check the text, then turn it into a clean summary.</p></div>
        <div class="head-actions"><button type="button" class="btn primary" id="nNew">New note</button></div>
      </header>
      <div class="notes-wrap">
        <nav class="card notes-list" aria-label="Saved notes">
          ${notes.length ? `<ul role="list">${notes.map(x => `<li><a href="#/notes" data-open="${x.id}" ${x.id === openId ? 'aria-current="true"' : ''}>
            <b>${esc(x.title || 'Untitled')}</b><span>${esc(D.fmtShort(x.date))} · ${x.status === 'approved' ? 'Approved' : x.draft ? 'Draft' : 'Source only'}</span></a></li>`).join('')}</ul>`
          : '<p class="muted small">No notes yet.</p>'}
        </nav>
        <div class="notes-main" id="noteMain"></div>
      </div>`;
    D.$('#nNew', root).addEventListener('click', () => { openId = 'new'; showOriginal = false; D.render(); });
    D.$$('[data-open]', root).forEach(a => a.addEventListener('click', e => { e.preventDefault(); openId = a.dataset.open; showOriginal = false; D.render(); }));
    const main = D.$('#noteMain', root);
    if (openId === 'new') return sourceStep(main);
    if (!n) { main.innerHTML = `<div class="card">${D.empty('Pick a note or start a new one', 'Your original text is always kept next to the edited draft.', '<button type="button" class="btn primary" data-n>New note</button>')}</div>`;
      D.$('[data-n]', main).addEventListener('click', () => { openId = 'new'; D.render(); }); return; }
    noteEditor(main, n);
  };

  function sourceStep(main) {
    main.innerHTML = `
      <section class="card">
        <h2 class="eyebrow">1 · Source</h2>
        <div class="grid2">
          <label class="fld"><span>Title</span><input id="nTitle" type="text" placeholder="1:1 with manager"></label>
          <label class="fld"><span>Meeting date</span><input id="nDate" type="date" value="${D.today()}"></label>
        </div>
        <div class="row"><label class="btn ghost small file">Upload .txt or .md<input type="file" id="nFile" accept=".txt,.md,.markdown,text/plain,text/markdown" class="sr"></label>
          <span class="muted small" id="nFileName">or paste below</span></div>
        <label class="fld wide"><span>Notes text <small>check and correct it before processing</small></span>
          <textarea id="nSrc" rows="14" placeholder="Paste rough notes here"></textarea></label>
        <p class="err" id="nErr" role="alert"></p>
        <div class="actions"><span class="spacer"></span><button type="button" class="btn primary" id="nSave">Save source</button></div>
      </section>`;
    let original = null;
    const src = D.$('#nSrc', main);
    D.$('#nFile', main).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      if (!/\.(txt|md|markdown)$/i.test(f.name)) { D.$('#nErr', main).textContent = 'Use a .txt or .md file.'; return; }
      if (f.size > 2 * 1024 * 1024) { D.$('#nErr', main).textContent = 'That file is over 2 MB.'; return; }
      original = (await D.readText(f)).replace(/^﻿/, '');
      src.value = original; D.$('#nFileName', main).textContent = f.name;
      if (!D.$('#nTitle', main).value) D.$('#nTitle', main).value = f.name.replace(/\.(txt|md|markdown)$/i, '');
    });
    src.addEventListener('paste', () => setTimeout(() => { if (original == null) original = src.value; }, 0));
    D.$('#nSave', main).addEventListener('click', async () => {
      const text = src.value;
      if (!text.trim()) { D.$('#nErr', main).textContent = 'Paste or upload some notes first.'; src.focus(); return; }
      const date = D.$('#nDate', main).value;
      if (!D.isValidYmd(date)) { D.$('#nErr', main).textContent = 'Pick the meeting date.'; return; }
      const rec = await D.saveNote({ title: D.$('#nTitle', main).value.trim() || 'Meeting notes', date,
        original: original != null ? original : text, source: text, draft: '', mode: null, status: 'source', linkedEntryId: null });
      openId = rec.id; D.render();
    });
  }

  function noteEditor(main, n) {
    const S = D.state, ai = D.aiConfigured();
    const linkable = [...S.entries].sort((a, b) => (b.type === 'one') - (a.type === 'one') || b.date.localeCompare(a.date)).slice(0, 300);
    const linked = n.linkedEntryId && S.entries.find(e => e.id === n.linkedEntryId);
    main.innerHTML = `
      <section class="card">
        <div class="eyebrow-row"><h2 class="eyebrow">1 · Source <small>${esc(n.title)} · ${esc(D.fmtLong(n.date))}</small></h2>
          <button type="button" class="btn ghost small" id="nOrig" aria-expanded="${showOriginal}">${showOriginal ? 'Hide original' : 'Show original'}</button></div>
        ${showOriginal ? `<div class="original"><h3 class="eyebrow">Original, unchanged</h3><pre>${esc(n.original)}</pre></div>` : ''}
        <label class="fld wide"><span>Working source <small>edit freely; the original above is kept</small></span>
          <textarea id="nSrc" rows="${Math.min(14, Math.max(5, n.source.split('\n').length + 1))}">${esc(n.source)}</textarea></label>
        <div class="row process">
          <button type="button" class="btn ${ai ? 'ghost' : 'primary'}" id="nFormat">${n.draft ? 'Re-run formatting' : 'Format offline'}</button>
          ${ai ? `<button type="button" class="btn primary" id="nAI">${n.draft ? 'Re-run AI rewrite' : 'Rewrite with AI'}</button>` : `<span class="muted small">AI rewrite is off. <a href="#/settings">Set it up in Settings</a>. Offline mode sorts and tidies your lines; it does not rewrite them.</span>`}
        </div>
      </section>
      ${n.draft ? `<section class="card">
        <div class="eyebrow-row"><h2 class="eyebrow">2 · Draft <span class="tag ${n.mode === 'ai' ? '' : 'warn'}">${n.mode === 'ai' ? 'AI rewrite' : 'Formatting only'}</span>
          ${n.status === 'approved' ? '<span class="tag ok">Approved</span>' : ''}</h2></div>
        <div class="draft-split">
          <label class="fld"><span>Markdown <small>editable</small></span><textarea id="nDraft" rows="18">${esc(n.draft)}</textarea></label>
          <div class="md-preview" aria-label="Preview" id="nPrev">${D.mdToHtml(n.draft)}</div>
        </div>
        <div class="row draft-actions">
          <button type="button" class="btn ghost" id="nCopy">Copy Markdown</button>
          <button type="button" class="btn ghost" id="nDl">Download .md</button>
          <label class="fld inline"><span>Link to entry</span><select id="nLink"><option value="">Not linked</option>
            ${linkable.map(e => `<option value="${e.id}" ${e.id === n.linkedEntryId ? 'selected' : ''}>${esc(D.fmtShort(e.date))} · ${esc(D.type(e.type).name)} · ${esc(e.title.slice(0, 50))}</option>`).join('')}</select></label>
          <span class="spacer"></span>
          <button type="button" class="btn ghost danger-text" id="nDel">Delete</button>
          <button type="button" class="btn primary" id="nApprove">${n.status === 'approved' ? 'Approved' : 'Approve draft'}</button>
        </div>
        ${linked ? `<p class="muted small">Linked to ${esc(linked.title)} on ${esc(D.fmtLong(linked.date))}.</p>` : ''}
      </section>` : `<div class="row"><span class="spacer"></span><button type="button" class="btn ghost danger-text" id="nDel">Delete note</button></div>`}`;

    const src = D.$('#nSrc', main);
    const saveSrc = D.debounce(() => D.saveNoteQuiet({ ...n, source: src.value }), 400);
    src.addEventListener('input', () => { n.source = src.value; saveSrc(); });
    D.$('#nOrig', main).addEventListener('click', () => { showOriginal = !showOriginal; D.render(); });
    D.$('#nFormat', main).addEventListener('click', async () => {
      if (!src.value.trim()) { D.toast('The source is empty.', 'err'); return; }
      if (n.status === 'approved' && !await D.confirm('Replace the approved draft?', 'Re-running replaces the current draft text.', { ok: 'Replace', danger: false })) return;
      await D.saveNote({ ...n, source: src.value, draft: D.formatNotes(src.value, { date: n.date }), mode: 'format', status: 'draft' });
    });
    const aiBtn = D.$('#nAI', main);
    if (aiBtn) aiBtn.addEventListener('click', async () => {
      if (busy || !src.value.trim()) return;
      const ok = await D.confirm('Send these notes to the AI service?',
        `This sends the working source text (${src.value.length} characters, titled "${n.title}") to ${D.aiLabel()}. Nothing else is sent.`, { ok: 'Send', danger: false });
      if (!ok) return;
      busy = true; aiBtn.disabled = true; aiBtn.textContent = 'Rewriting…';
      try {
        const draftText = await D.aiRewrite(src.value);
        await D.saveNote({ ...n, source: src.value, draft: draftText, mode: 'ai', status: 'draft' });
        D.toast('AI draft ready. Review it before approving.');
      } catch (e) { D.toast(e.message + ' Use offline formatting instead.', 'err'); aiBtn.disabled = false; aiBtn.textContent = 'Rewrite with AI'; }
      busy = false;
    });
    const draft = D.$('#nDraft', main);
    if (draft) {
      const saveDraft = D.debounce(() => D.saveNoteQuiet({ ...n, draft: draft.value, status: n.status === 'approved' ? 'draft' : n.status }), 400);
      draft.addEventListener('input', () => { n.draft = draft.value; D.$('#nPrev', main).innerHTML = D.mdToHtml(draft.value); if (n.status === 'approved') { n.status = 'draft'; } saveDraft(); });
      D.$('#nCopy', main).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(draft.value); D.toast('Markdown copied'); }
        catch { draft.select(); document.execCommand('copy'); D.toast('Markdown copied'); }
      });
      D.$('#nDl', main).addEventListener('click', () => {
        const name = (n.title || 'meeting-notes').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'meeting-notes';
        D.download(`${name}-${n.date}.md`, draft.value, 'text/markdown');
      });
      D.$('#nLink', main).addEventListener('change', async e => { await D.saveNote({ ...n, draft: draft.value, linkedEntryId: e.target.value || null }); D.toast(e.target.value ? 'Linked' : 'Unlinked'); });
      D.$('#nApprove', main).addEventListener('click', async () => { await D.saveNote({ ...n, draft: draft.value, status: 'approved' }); D.toast('Draft approved'); });
    }
    D.$('#nDel', main).addEventListener('click', async () => {
      if (await D.confirm('Delete this note?', 'The original, the source and the draft will be removed.')) { await D.deleteNote(n.id); openId = null; D.toast('Note deleted'); }
    });
  }

  /* Save while typing without re-rendering (keeps cursor position). */
  D.saveNoteQuiet = async n => {
    const rec = { ...n, updatedAt: new Date().toISOString() };
    await D.db.put('notes', rec);
    const i = D.state.notes.findIndex(x => x.id === rec.id); if (i >= 0) D.state.notes[i] = rec;
  };
})(window.D);
