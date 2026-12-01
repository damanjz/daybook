/* Small hand-built SVG charts. Sized from their container so text never stretches. */
(function (D) {
  const { esc } = D;

  function niceMax(v) {
    if (v <= 4) return 4;
    if (v <= 40) return Math.ceil(v / 4) * 4; // whole-number ticks for counts
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
    return 10 * p;
  }

  /* Stacked daily columns. days: [{day, inRange, parts:[{type,count}]}] */
  D.dailyChart = function (el, days, { unit = 'entries' } = {}) {
    const W = Math.max(280, el.clientWidth), H = 220;
    const padL = 34, padR = 8, padT = 12, padB = 26;
    const iw = W - padL - padR, ih = H - padT - padB;
    const max = niceMax(Math.max(1, ...days.map(d => d.parts.reduce((s, p) => s + p.count, 0))));
    const step = iw / days.length, bw = Math.max(3, Math.min(22, step * 0.62));
    const t = D.today();
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i, y = padT + ih - (v / max) * ih;
      g += `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" class="grid"/>`;
      g += `<text x="${padL - 8}" y="${y + 4}" class="tick" text-anchor="end">${+v.toFixed(1)}</text>`;
    }
    const labelEvery = Math.ceil(days.length / Math.floor(iw / 42));
    days.forEach((d, i) => {
      const x = padL + i * step + (step - bw) / 2;
      let y = padT + ih;
      const total = d.parts.reduce((s, p) => s + p.count, 0);
      const tip = `${D.fmtDay(d.day)}: ${+total.toFixed(2)} ${unit}` + (d.parts.length > 1 || d.parts[0] && d.parts[0].type ? d.parts.map(p => `, ${p.count} ${p.label || D.type(p.type).name}`).join('') : '');
      g += `<g class="col${d.inRange ? '' : ' out'}"><title>${esc(tip)}</title>`;
      g += `<rect x="${padL + i * step}" y="${padT}" width="${step}" height="${ih}" fill="transparent"/>`;
      d.parts.forEach((p, k) => {
        const h = (p.count / max) * ih; y -= h;
        g += `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(0, h - (k < d.parts.length - 1 ? 1 : 0))}" rx="1.5" fill="${p.color || D.type(p.type).color}"/>`;
      });
      g += `</g>`;
      if (i % labelEvery === 0 || d.day === t) {
        const dd = D.parse(d.day);
        g += `<text x="${padL + i * step + step / 2}" y="${H - 8}" class="tick${d.day === t ? ' today' : ''}" text-anchor="middle">${dd.getDate()}${dd.getDate() === 1 || i === 0 ? ' ' + D.MON[dd.getMonth()] : ''}</text>`;
      }
    });
    g += `<text x="${padL}" y="${padT - 2}" class="unit">${esc(unit)}</text>`;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily activity, ${esc(unit)} per day by work type">${g}</svg>`;
  };

  D.sparkline = function (values, color, w = 120, h = 28) {
    if (!values.length) return '';
    const max = Math.max(1, ...values), n = values.length;
    const pts = values.map((v, i) => `${(n === 1 ? w / 2 : (i / (n - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`);
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${pts[n - 1].split(',')[0]}" cy="${pts[n - 1].split(',')[1]}" r="2.4" fill="${color}"/></svg>`;
  };

  /* Horizontal share bars: rows [{label, value, color, suffix}] */
  D.shareBars = function (rows, { unit = '' } = {}) {
    const total = rows.reduce((s, r) => s + r.value, 0) || 1;
    const max = Math.max(1, ...rows.map(r => r.value));
    return `<ul class="share" role="list">${rows.map(r => `
      <li>
        <span class="share-label">${r.dot ? `<span class="dot" style="--c:${r.color}" aria-hidden="true"></span>` : ''}${esc(r.label)}</span>
        <span class="share-track" aria-hidden="true"><span style="width:${(r.value / max) * 100}%;background:${r.color}"></span></span>
        <span class="share-val">${esc(r.display != null ? r.display : D.num(r.value))}${unit ? ' ' + esc(unit) : ''} <small>${Math.round((r.value / total) * 100)}%</small></span>
      </li>`).join('')}</ul>`;
  };
})(window.D);
