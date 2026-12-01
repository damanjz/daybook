/* Offline meeting-notes FORMATTING (not an AI rewrite).
   It sorts the user's own lines into sections by explicit keywords, tidies
   them into bullets, and flags anything incomplete. It never adds words that
   change meaning, never invents owners, dates or decisions. */
(function (D) {
  const SECTIONS = ['Discussion', 'Decisions', 'Action Items', 'Open Questions', 'Follow-ups'];

  const RX = {
    decision: /^(decided|decision|agreed|agreement|approved|final(?:ised|ized)?|we will go with|going with)\b[:\s-]*/i,
    action: /^(action|todo|to do|to-do|ai|task|next step)\s*[:\-–]|^(todo|to-do)\b/i,
    actionInline: /(^|\s)@[\w.-]+|\b(will|to send|to share|to update|to check|to follow up|needs?|must|should|have to)\b/i,
    question: /\?\s*$|^(q|question|open question|unclear|tbd|tbc)\b[:\s-]*/i,
    followup: /^(follow[- ]?up|fu|revisit|next time|next 1:1|circle back)\b[:\s-]*|\bfollow[- ]?up\b|\bnext (1:1|meeting|week)\b|\brevisit\b/i,
    owner: /@([\w.-]+)|\bowner\s*[:=-]\s*([A-Z][\w.-]*(?:\s[A-Z][\w.-]*)?)/,
    due: /\b(?:by|due|before|until)\s+((?:mon|tue|wed|thu|fri|sat|sun)[a-z]*|today|tomorrow|eod|eow|end of (?:day|week|month)|next week|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{4}-\d{2}-\d{2})\b/i,
    vague: /\?\?|\b(something|stuff|etc|whatever|some kind of|not sure|idk|tbd|tbc|xx+)\b|\.\.\.$/i,
  };

  function clean(line) {
    return line.replace(/^\s*(?:[-*•·>]+|\d+[.)])\s*/, '').replace(/\s+/g, ' ').trim();
  }
  function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

  D.classifyLine = function (raw) {
    const l = clean(raw);
    if (!l) return null;
    if (/^#+\s/.test(raw.trim())) return { heading: l.replace(/^#+\s*/, '') };
    let section = 'Discussion', text = l;
    // a keyword prefix is removed only when it is used as a label ("Agreed: x", "FU - y"),
    // so "decided to drop X" or "follow up on Y" keep their full wording
    const LBL = /^(decided|decision|agreed|agreement|approved|action|todo|to do|to-do|ai|task|next step|q|question|open question|follow[- ]?up|fu)\s*[:\-–]\s*/i;
    const unlabel = () => l.replace(LBL, '');
    if (RX.decision.test(l)) { section = 'Decisions'; text = unlabel(); }
    else if (RX.action.test(l)) { section = 'Action Items'; text = unlabel(); }
    else if (RX.question.test(l)) { section = 'Open Questions'; text = unlabel(); }
    else if (/^(follow[- ]?up|fu|revisit|next time|circle back)\b/i.test(l)) { section = 'Follow-ups'; text = unlabel(); }
    else if (RX.actionInline.test(l)) section = 'Action Items';
    else if (RX.followup.test(l)) section = 'Follow-ups';

    const flags = [];
    const om = l.match(RX.owner), dm = l.match(RX.due);
    const owner = om ? (om[1] || om[2]) : null, due = dm ? dm[1] : null;
    if (section === 'Action Items') {
      if (!owner) flags.push('no owner');
      if (!due) flags.push('no due date');
    }
    if (RX.vague.test(l)) flags.push('unclear wording');
    if (text.split(/\s+/).length < 3 && section !== 'Decisions') flags.push('fragment');
    return { section, text: cap(text.replace(/\?\?+/g, '?')), owner, due, flags };
  };

  D.formatNotes = function (source, { date } = {}) {
    const groups = Object.fromEntries(SECTIONS.map(s => [s, []]));
    let title = null;
    for (const raw of String(source).split(/\r?\n/)) {
      const c = D.classifyLine(raw);
      if (!c) continue;
      if (c.heading) { if (!title) title = c.heading; else groups.Discussion.push({ text: c.heading, flags: [] }); continue; }
      groups[c.section].push(c);
    }
    const out = [`# ${title || 'Meeting notes'}${date ? ', ' + D.fmtLong(date) : ''}`, '',
      '> Formatting only: your lines sorted into sections by keywords and tidied. Not an AI rewrite. Check placement before approving.', ''];
    for (const s of SECTIONS) {
      if (!groups[s].length) continue;
      out.push(`## ${s}`);
      for (const it of groups[s]) {
        const meta = [];
        if (s === 'Action Items') { if (it.owner) meta.push(`Owner: ${it.owner}`); if (it.due) meta.push(`Due: ${it.due}`); }
        const flag = it.flags && it.flags.length ? ` **[Review: ${it.flags.join(', ')}]**` : '';
        out.push(`- ${it.text}${meta.length ? ` (${meta.join(', ')})` : ''}${flag}`);
      }
      out.push('');
    }
    return out.join('\n').trim() + '\n';
  };

  /* Minimal, safe Markdown to HTML for the preview (escapes first). */
  D.mdToHtml = function (md) {
    const lines = D.esc(md).split('\n'); let html = '', inList = false;
    const inline = s => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/`(.+?)`/g, '<code>$1</code>');
    for (const l of lines) {
      const li = l.match(/^\s*[-*]\s+(?:\[( |x)\]\s+)?(.*)$/);
      if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[2])}</li>`; continue; }
      if (inList) { html += '</ul>'; inList = false; }
      const h = l.match(/^(#{1,3})\s+(.*)$/);
      if (h) html += `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`;
      else if (/^&gt;\s?/.test(l)) html += `<blockquote>${inline(l.replace(/^&gt;\s?/, ''))}</blockquote>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    if (inList) html += '</ul>';
    return html;
  };
  D.NOTE_SECTIONS = SECTIONS;
})(window.D);
