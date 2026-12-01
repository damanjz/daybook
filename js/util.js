/* Daybook utilities. Dates are stored as local "YYYY-MM-DD" strings so a
   day never drifts across time zones. */
window.D = window.D || {};
(function (D) {
  const pad = n => String(n).padStart(2, '0');

  D.ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  D.parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  D.today = () => D.ymd(new Date());
  D.addDays = (s, n) => { const d = D.parse(s); d.setDate(d.getDate() + n); return D.ymd(d); };
  D.weekStart = s => { const d = D.parse(s); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return D.ymd(d); };
  D.monthStart = s => s.slice(0, 8) + '01';
  D.monthEnd = s => { const d = D.parse(D.monthStart(s)); d.setMonth(d.getMonth() + 1, 0); return D.ymd(d); };
  D.days = (a, b) => { const out = []; for (let s = a; s <= b; s = D.addDays(s, 1)) out.push(s); return out; };
  D.dayCount = (a, b) => Math.round((D.parse(b) - D.parse(a)) / 864e5) + 1;
  D.isValidYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && D.ymd(D.parse(s)) === s;

  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const MONTH = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  D.MONTH = MONTH; D.MON = MON;
  D.fmtDay = s => { const d = D.parse(s); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
  D.fmtShort = s => { const d = D.parse(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
  D.fmtLong = s => { const d = D.parse(s); return `${d.getDate()} ${MONTH[d.getMonth()]} ${d.getFullYear()}`; };
  D.fmtRange = (a, b) => {
    if (a === b) return D.fmtLong(a);
    const A = D.parse(a), B = D.parse(b);
    if (A.getFullYear() === B.getFullYear()) {
      if (A.getMonth() === B.getMonth()) return `${A.getDate()} to ${B.getDate()} ${MON[B.getMonth()]} ${B.getFullYear()}`;
      return `${A.getDate()} ${MON[A.getMonth()]} to ${B.getDate()} ${MON[B.getMonth()]} ${B.getFullYear()}`;
    }
    return `${D.fmtLong(a)} to ${D.fmtLong(b)}`;
  };
  D.relDay = s => {
    const t = D.today();
    if (s === t) return 'Today';
    if (s === D.addDays(t, -1)) return 'Yesterday';
    return D.fmtShort(s);
  };
  D.fmtMin = m => {
    m = Math.round(m || 0);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `${h}h ${r}m` : `${h}h`;
  };
  D.num = n => Number(n || 0).toLocaleString('en-US');

  D.esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  D.LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"> <rect x="2" y="2" width="60" height="60" rx="15" fill="#1b1a17"/> <g fill="#fbfaf7"> <rect x="14" y="14" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="27" y="14" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="40" y="14" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="14" y="27" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="27" y="27" width="10" height="10" rx="2.5"/> <rect x="40" y="27" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="14" y="40" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="27" y="40" width="10" height="10" rx="2.5" opacity=".28"/> <rect x="40" y="40" width="10" height="10" rx="2.5" opacity=".28"/> </g> </svg>';
  D.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  D.$ = (sel, root = document) => root.querySelector(sel);
  D.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  D.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  D.download = (filename, data, mime) => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' });
    // Desktop app: hand the bytes to the native side, which writes them to Downloads.
    const native = window.__TAURI_INTERNALS__;
    if (native && native.invoke) {
      blob.arrayBuffer()
        .then(buf => native.invoke('save_download', new Uint8Array(buf), { headers: { 'x-file-name': encodeURIComponent(filename) } }))
        .then(p => D.toast && D.toast('Saved to Downloads: ' + String(p).split(/[\\/]/).pop()))
        .catch(e => D.toast && D.toast('Could not save the file: ' + e, 'err'));
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  D.readText = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(file); });
  D.blobToDataURL = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  D.dataURLToBlob = url => {
    const [head, b64] = url.split(',');
    const mime = head.match(/data:([^;]+)/)[1];
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: mime });
  };
  D.csvCell = v => {
    const s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
})(window.D);
