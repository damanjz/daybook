// Anti-slop and polish audit (vault: Knowledge/Anti AI Slop Playbook, section 4 scriptable checks).
// Measures every main screen at 375, 768 and 1440 px. Run: node tests/slop-audit.mjs [out.json]
import fs from 'node:fs';
import { APP_URL, launch, finishSetup } from './_env.mjs';

const ROUTES = ['wizard', 'overview', 'log', 'calendar', 'snapshots', 'notes', 'settings/kpis', 'settings/fields', 'settings/templates'];
const WIDTHS = [375, 768, 1440];
const BANNED = /\b(seamless|robust|best-in-class|world-class|unlock|supercharge|empower|streamline|elevate|transform(?:s|ing)?|leverage|foster|delve|tapestry|testament|pivotal|vibrant|crucial|boasts?|showcas\w*|ensur\w*|genuinely|effortless\w*|game.?chang\w*|cutting.?edge|next.?gen)\b/i;
const STRUCT = /(not just .{1,40} but|it's not .{1,40}, it's|isn't .{1,40}, it's|rather than|why .{1,30} matters|this matters|it's important to note)/i;

const browser = await launch();
const report = {};
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(APP_URL); await page.waitForTimeout(700);
  for (const route of ROUTES) {
    if (route !== 'wizard') {
      if (await page.locator('#wizard:not([hidden])').count()) await finishSetup(page, 'designer');
      await page.goto(APP_URL + '#/' + route); await page.waitForTimeout(450);
    }
    const r = await page.evaluate(({ width, BANNED_SRC, STRUCT_SRC }) => {
      const BAN = new RegExp(BANNED_SRC, 'i'), STR = new RegExp(STRUCT_SRC, 'i');
      const visible = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
      const all = [...document.querySelectorAll('body *')].filter(el => !el.closest('svg, .sr, .toast') && visible(el));
      const textEls = all.filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
      // 1-2 type
      const fam = new Set(textEls.map(el => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim()));
      const sizes = new Set(textEls.map(el => getComputedStyle(el).fontSize));
      // 3 radius histogram on boxed elements
      const boxed = all.filter(el => { const s = getComputedStyle(el); return parseFloat(s.borderTopWidth) > 0 || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent'); });
      const rad = {}; boxed.forEach(el => { const v = getComputedStyle(el).borderTopLeftRadius; rad[v] = (rad[v] || 0) + 1; });
      const radTop = Object.entries(rad).sort((a, b) => b[1] - a[1])[0] || ['0', 0];
      // 4 border + shadow cards
      const borderShadow = all.filter(el => { const s = getComputedStyle(el); return parseFloat(s.borderTopWidth) > 0 && s.boxShadow !== 'none'; }).length;
      // 5 contrast
      const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > .5) return c; } return { r: 241, g: 239, b: 234, a: 1 }; };
      const lowContrast = [];
      textEls.forEach(el => {
        const s = getComputedStyle(el), fg = parse(s.color); if (!fg) return;
        const bg = bgOf(el), a = fg.a * (+s.opacity || 1);
        const mix = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
        const L1 = lum(mix), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
        const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
        if (ratio < (big ? 3 : 4.5) && !el.closest('[disabled],.col.out')) lowContrast.push(`${el.tagName.toLowerCase()}.${el.className || ''} "${el.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)}`);
      });
      // 6 transition all
      const transAll = all.filter(el => { const s = getComputedStyle(el); return s.transitionProperty.split(',').some(p => p.trim() === 'all') && s.transitionDuration.split(',').some(d => parseFloat(d) > 0); }).map(el => el.className).slice(0, 5);
      // 7 all caps
      const caps = textEls.filter(el => getComputedStyle(el).textTransform === 'uppercase').length;
      // 8-9 copy
      const text = document.body.innerText;
      const dashes = (text.match(/[–—]/g) || []).length;
      const maxDots = Math.max(0, ...text.split('\n').map(l => (l.match(/·/g) || []).length));
      const banned = (text.match(new RegExp(BAN.source, 'gi')) || []);
      const structs = (text.match(new RegExp(STR.source, 'gi')) || []);
      // 10 tap targets (phone only)
      const small = width <= 400 ? all.filter(el => el.matches('button, a[href], input:not([type=hidden]), select, summary, label.swatch')).filter(el => { const b = el.getBoundingClientRect(); return b.height < 44 || b.width < 44; }).length : null;
      // 11 overlays
      const overlays = all.filter(el => { const s = getComputedStyle(el); if (s.position !== 'fixed') return false; const b = el.getBoundingClientRect(); return b.width * b.height > innerWidth * innerHeight * .1; }).length;
      return { fonts: [...fam], sizes: sizes.size, radiusTop: `${radTop[0]} on ${Math.round(radTop[1] / Math.max(1, boxed.length) * 100)}%`, borderShadow, lowContrast: lowContrast.length, lowContrastSample: lowContrast.slice(0, 4), transAll, caps, dashes, maxDots, banned, structs, smallTargets: small, overlays };
    }, { width, BANNED_SRC: BANNED.source, STRUCT_SRC: STRUCT.source });
    report[`${route}@${width}`] = r;
  }
  await ctx.close();
}
// reduced motion: no transition or animation longer than 1 ms
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); await page.goto(APP_URL); await page.waitForTimeout(600); await finishSetup(page, 'designer');
  report.reducedMotion = await page.evaluate(() => [...document.querySelectorAll('*')].filter(el => { const s = getComputedStyle(el); return [...s.transitionDuration.split(','), ...s.animationDuration.split(',')].some(d => parseFloat(d) > 0.001); }).length);
  await ctx.close();
}
await browser.close();

const rows = Object.entries(report).filter(([k]) => k !== 'reducedMotion');
const sum = f => rows.reduce((n, [, r]) => n + (f(r) || 0), 0);
const totals = {
  fontFamilies: [...new Set(rows.flatMap(([, r]) => r.fonts))],
  maxSizesOnAScreen: Math.max(...rows.map(([, r]) => r.sizes)),
  borderPlusShadow: sum(r => r.borderShadow),
  lowContrastText: sum(r => r.lowContrast),
  transitionAll: sum(r => r.transAll.length),
  allCapsElements: sum(r => r.caps),
  dashes: sum(r => r.dashes),
  maxMiddleDotsOnALine: Math.max(...rows.map(([, r]) => r.maxDots)),
  bannedWords: [...new Set(rows.flatMap(([, r]) => r.banned.map(w => w.toLowerCase())))],
  bannedStructures: sum(r => r.structs.length),
  phoneTargetsUnder44: sum(r => r.smallTargets),
  overlaysOnLoad: sum(r => r.overlays),
  reducedMotionLeaks: report.reducedMotion,
};
console.log(JSON.stringify(totals, null, 2));
const worst = rows.filter(([, r]) => r.lowContrast).slice(0, 6).map(([k, r]) => `${k}: ${r.lowContrastSample.join(' | ')}`);
if (worst.length) console.log('contrast samples:\n' + worst.join('\n'));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ totals, report }, null, 2));
