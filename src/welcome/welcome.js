import { drawSample } from '../ui/sample.js';
import { ext as chrome } from '../core/ext.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const out = x => 1 - (1 - x) ** 3;
const inOut = x => x * x * x * (10 - 15 * x + 6 * x * x);
const W = 1200, H = 750, TOP = 76, HOME = [878, TOP + 134], AWAY = [447, TOP + 100], ICON = [1166, 56, 24], REST = [700, 600];
const STEPS = [
  { id: 'intro', end: 4300, still: 0 },
  { id: 'show', end: 10300, still: 5000, notes: [[2400, 6400, 'card', 'left', 'It does the checking', 'This article is in 49 other languages. Who has time to read them all?'], [6400, 10100, 'best', 'left', 'The best one goes on top', 'Here it’s Japanese. You get the answer in seconds.']] },
  { id: 'compare', end: 9700, still: 3000, notes: [[500, 3700, 'c0', 'left', 'Overall', 'Words and references in one score. The best one has a full bar.'], [3700, 6500, 'c1', 'left', 'Words', 'How much the article says.'], [6500, 9500, 'c2', 'left', 'Refs', 'How many references back it up.']] },
  { id: 'open', end: 8100, still: 6500, notes: [[300, 3600, 'open', 'left', 'Open the best one', 'It opens in a new tab.'], [4300, 7900, 'tab', 'below', 'Here it is', 'Over three times the words of the English one, and five times the references.']] },
  { id: 'read', end: 8800, still: 7000, notes: [[300, 3600, 'tr', 'left', 'Can’t read Japanese?', 'Google Translate opens it in your language.'], [5500, 8600, 'name', 'right', 'Now you can read it', 'The whole article, translated.']] },
  { id: 'move', end: 12900, still: 6000, notes: [[300, 2950, 'head', 'left', 'Move it anywhere', 'Drag it by the top.'], [4100, 6600, 'center', 'left', 'It remembers', 'The next article opens it right here.'], [7500, 10000, 'min', 'left', 'Minimize it', 'It shrinks to one small line.'], [10000, 12000, 'pill', 'left', 'Open it again', 'One click brings it back.']] },
  { id: 'choose', end: 12000, still: 7900, notes: [[300, 3000, 'icon', 'left', 'The menu', 'Click the W in the toolbar.'], [3500, 8400, 'presets', 'left', 'Choose what counts most', 'Complete favors longer articles. Sourced favors more references.'], [8400, 11800, 'toggle', 'left', 'Switch it off any time', 'No card and no requests until you switch it back on.']] },
  { id: 'end', end: 1500 }
];
const N = Object.fromEntries(STEPS.map((x, i) => [x.id, i])), LAST = STEPS.length - 1, FADE = 180;
const icon = (d, fill) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
const I = {
  play: icon('<path d="M7 4.500v15l12.500-7.500z"/>', 1),
  pause: icon('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>', 1)
};
const el = Object.fromEntries([...document.querySelectorAll('[id]')].map(e => [e.id, e]));

const popup = await (await fetch('../popup/popup.html')).text();
await new Promise(ok => {
  el.menu.onload = ok;
  el.menu.srcdoc = popup.replace(/<script.*?<\/script>/gs, '').replace('href="popup.css"', 'href="../popup/popup.css"');
});
const m = el.menu.contentDocument, pick = s => m.querySelector(s);
m.documentElement.style.overflow = 'hidden';
for (const b of m.querySelectorAll('[data-a]')) b.classList.toggle('on', b.dataset.a === '12');
let step = 0, T = 0, pass = 0, from = 0, shown = -1, vw = 0, vh = 0, F = null, narrow = false, last = 0, paused = false, press = false, started = false, leaving = false, wait = 0, S = {}, G = {}, MOVES = [], menuH = 0, art = { big: 0, cy: 0 }, close = { big: 0, cy: 0 };
const p = (a, b, e = out) => e(clamp((T - a) / (b - a)));
const put = (n, o, x = 0, y = 0, s = 1) => { n.style.opacity = o; n.style.visibility = o > 0.002 ? 'visible' : 'hidden'; n.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
const lerp = (a, b, q) => a + (b - a) * q;
const CARDS = ['load', 'guess', 'bal', 'com', 'there', 'pill'];

function render() {
  const settings = { weight: 0.5, analyze: 12, theme: 'dark', accent: 'blue', languagesIRead: ['en'] };
  drawSample(el.load, { settings, state: 'loading' });
  drawSample(el.guess, { settings, state: 'estimated' });
  drawSample(el.there, { settings, current: 'ja' });
  drawSample(el.pill, { settings, minimized: true });
  const read = n => [...n.shadowRoot.querySelectorAll('.cx-row')].map((r, i) => { const b = r.querySelector('.cx-bar-fill'); return { r, b, i, lang: r.dataset.lang, w: parseFloat(b.style.width) }; });
  S = { guess: read(el.guess) };
  for (const [k, weight] of [['bal', 0.5], ['com', 0.75]]) { drawSample(el[k], { settings: { ...settings, weight } }); S[k] = read(el[k]); }
  m.documentElement.dataset.theme = 'dark';
  size();
}
function fit() {
  const most = Math.min(vw * 0.42, vh * 0.36), name = flies[0].offsetHeight / 2, top = el.lead.offsetTop + el.lead.offsetHeight + 12, half = (el.keys.offsetTop - 14 - top) / 2 - name;
  const pad = Math.min(half * 0.55, Math.max(vw < 600 ? 78 : vh * 0.075, vh * 0.04 + name + 8)), big = Math.min(most, (half - pad) / 0.35);
  art = { big, cy: top + name + half, ry: big * 0.35 + pad };
  const ready = el.ready.offsetHeight, room = vh - 90, end = clamp((room - ready - 16) / 0.78, 0, most), used = end * 0.78 + 16 + ready, y = clamp((vh - used) / 2, 22, Math.max(22, 22 + room - used));
  close = { big: end, cy: y + end * 0.405 };
  el.ready.style.top = y + end * 0.78 + 16 + 'px';
}
function size() {
  vw = innerWidth; vh = innerHeight; if (!vw || !S.bal) return;
  narrow = vw < 1000 && vh >= 560;
  fit();
  const top = 76, room = vh - top - (narrow ? 250 : 72), s = Math.min(room / H, (vw - 40) / W);
  F = narrow ? { x: 14, y: top, w: vw - 28, h: room } : { x: (vw - W * s) / 2, y: top + (room - H * s) / 2, w: W * s, h: H * s };
  Object.assign(el.frame.style, { left: F.x + 'px', top: F.y + 'px', width: F.w + 'px', height: F.h + 'px' });
  for (const n of [el.head, el.foot]) Object.assign(n.style, { left: F.x + 'px', width: F.w + 'px' });
  F.s = narrow ? Math.max(F.w / W, Math.min(F.h / 640, 0.95)) : s;
  menuH = m.body.offsetHeight; el.menu.style.height = menuH + 'px';
  for (const n of [el.cam, ...document.querySelectorAll('.c'), el.menu]) n.style.transform = 'none';
  el.bal.shadowRoot.querySelector('.cx-rows').scrollTop = 0;
  const f = el.cam.getBoundingClientRect(), q = el.bal.shadowRoot, mr = el.menu.getBoundingClientRect();
  const mid = r => [r.x - f.x + r.width / 2, r.y - f.y + r.height / 2], on = (n, at) => { const [x, y] = mid(n.getBoundingClientRect()); return [x + at[0], y + at[1]]; };
  const inMenu = n => { const [x, y] = mid(n.getBoundingClientRect()); return [x + mr.x, y + mr.y]; };
  const head = on(q.querySelector('.cx-head'), HOME);
  const line = el.pill.shadowRoot.querySelector('.cx-pill');
  G = { min: on(q.querySelector('[data-act=min]'), HOME), pill: on(line, HOME), open: on(q.querySelector('.cx-open'), HOME), tr: on(q.querySelector('.cx-translate'), HOME), head, dropped: [head[0] + AWAY[0] - HOME[0], head[1] + AWAY[1] - HOME[1]], icon: ICON, com: inMenu(pick('[data-p=complete]')) };
  MOVES = {
    show: [[0, 0, REST]], compare: [[0, 0, REST]],
    open: [[0, 0, REST], [2000, 2700, G.open, 3500], [4300, 4900, [700, 640]]],
    read: [[0, 0, REST], [2000, 2700, G.tr, 3500], [4100, 4700, [840, 660]]],
    move: [[0, 0, REST], [1600, 2300, G.head, 2900], [3000, 3900, G.dropped, 0, 1], [6650, 7450, G.head, 0, 1], [8500, 9100, G.min, 9600], [10600, 11200, G.pill, 11900]],
    choose: [[0, 0, REST], [1600, 2300, G.icon, 2900], [5900, 6500, G.com, 7200], [8500, 9100, [1080, 660]]]
  };
  MOVES = STEPS.map(x => MOVES[x.id] || []);
  const cols = q.querySelector('.cx-colhead').children;
  S.boxes = [1, 2, 3].map(i => {
    const ends = [cols[i], ...S.bal.slice(0, 6).map(x => x.r.children[i])].map(n => { const g = document.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect(); });
    const x = Math.min(...ends.map(e => e.left)), r = Math.max(...ends.map(e => e.right));
    return [x - f.x + HOME[0] - 6, ends[0].top - f.y + HOME[1] - 4, r - x + 12, S.bal[5].r.getBoundingClientRect().bottom - ends[0].top + 4];
  });
  const pad = (r, at, n) => [r.x - f.x + at[0] - n, r.y - f.y + at[1] - n, r.width + 2 * n, r.height + 2 * n], part = (x, n = 4) => pad(q.querySelector(x).getBoundingClientRect(), HOME, n), whole = q.querySelector('.cx-card').getBoundingClientRect();
  const menuBox = x => { const r = pick(x).getBoundingClientRect(); return [r.x + mr.x - f.x - 4, r.y + mr.y - f.y - 4, r.width + 8, r.height + 8]; };
  S.at = { min: part('[data-act=min]', 3), pill: pad(line.getBoundingClientRect(), HOME, 5), card: pad(whole, HOME, 3), center: pad(whole, AWAY, 3), best: part('.cx-best', -3), head: part('.cx-head', -3), open: part('.cx-open', 5), tr: part('.cx-translate', 5), c0: S.boxes[0], c1: S.boxes[1], c2: S.boxes[2],
    tab: [214, 5, 204, 31], name: [254, TOP + 86, 122, 46], icon: [ICON[0] - 17, ICON[1] - 17, 34, 34], presets: menuBox('#presets'), toggle: menuBox('.toggle') };
  shown = -1; draw();
}
const cursor = () => {
  let [, , at] = MOVES[step][0];
  for (const [a, b, to, , drag] of MOVES[step].slice(1)) {
    if (T >= b) { at = to; continue; }
    if (T > a) { const q = inOut((T - a) / (b - a)), bow = drag ? 0 : Math.sin(Math.PI * q) * 0.05; at = [lerp(at[0], to[0], q) + (to[1] - at[1]) * bow, lerp(at[1], to[1], q) - (to[0] - at[0]) * bow]; }
    break;
  }
  return at;
};
const LOOK = STEPS.map(x => (x.id === 'compare' ? [1.32, 1031, 447] : [1, 1031, 420]));
const carried = () => (STEPS[step].id === 'move' ? p(3000, 3900, inOut) - p(6650, 7450, inOut) : 0);
const view = () => {
  const enter = pass || from === step ? 1 : p(0, 550, inOut), a = LOOK[from], b = LOOK[step];
  let [z, fx, fy] = b.map((v, i) => lerp(a[i], v, enter));
  if (narrow) { z = 1; if (step === N.open && T > 3600) { fx = 320; fy = 0; } if (step === N.choose) fy = lerp(420, 0, p(0, 300, inOut)); if (step === N.read && T > 3600) fx = 470; if (step === N.move) fx = lerp(1031, 600, carried()); }
  const s = F.s * z, lim = (v, size, full) => size >= full * s ? 0 : clamp(v, size - full * s, 0);
  return [s, lim(F.w / 2 - fx * s, F.w, W), lim(F.h / 2 - fy * s, F.h, H)];
};
const flies = [...document.querySelectorAll('.fly')], dots = [...document.querySelectorAll('.dot3')];
function logo(q, intro) {
  const [s, ox, oy] = view(), w = leaving ? 30 : ICON[2] * s, x = leaving ? vw - w - Math.min(90, vw * 0.08) : clamp(F.x + ox + ICON[0] * s, 0, vw - 20) - w / 2, y = leaving ? -w - 6 : F.y + oy + ICON[1] * s - w / 2, big = size0(), k = lerp(big, w, q);
  Object.assign(el.tile.style, { width: lerp(vw, w, q) + 'px', height: lerp(vh, w, q) + 'px', transform: `translate(${x * q}px,${y * q}px)`, borderRadius: w * 0.25 * q + 'px' });
  Object.assign(el.mark.style, { width: k + 'px', height: k + 'px', left: (vw / 2 - big * 0.41) * (1 - q) + 'px', top: ((step ? close : art).cy - big * 0.57) * (1 - q) + 'px' });
  const ring = intro ? p(80, 600, inOut) : 1, line = intro ? p(350, 850, inOut) : 1;
  el.ringo.style.strokeDasharray = ring < 1 ? `${ring} 2` : 'none'; el.wline.style.strokeDasharray = line < 1 ? `${line} 2` : 'none';
  el.ringo.style.opacity = step ? 1 : 0.24 + 0.76 * p(2650, 2900); el.wline.style.opacity = line > 0.01 ? 1 : 0; el.serif.style.opacity = intro ? p(780, 880) : 1;
  dots.forEach((c, i) => c.setAttribute('r', 2.4 * (intro ? p(1750 + i * 70, 1950 + i * 70) : 1)));
}
const size0 = () => (step ? close : art).big, spin = i => (i + 0.25) / flies.length * Math.PI * 2, leave = i => 200 + (i + 1) % flies.length * 170;
const ink = el.dust.getContext('2d'), rand = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
let dust = [], dusted = '';
function gather(cx, cy, spots) {
  const dpr = devicePixelRatio || 1, key = [vw, vh, dpr].join();
  if (key === dusted) return;
  dusted = key; dust = []; el.dust.width = vw * dpr; el.dust.height = vh * dpr;
  const r = size0() * 0.35, wide = size0() * 0.04, arc = Math.PI * 2 / flies.length, N = 260;
  flies.forEach((f, i) => {
    const c = Object.assign(document.createElement('canvas'), { width: f.offsetWidth, height: f.offsetHeight }), q = c.getContext('2d', { willReadFrequently: true }), css = getComputedStyle(f);
    Object.assign(q, { font: `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`, textAlign: 'center', textBaseline: 'middle' }); q.fillText(f.textContent, c.width / 2, c.height / 2);
    const data = q.getImageData(0, 0, c.width, c.height).data, on = [];
    for (let k = 3; k < data.length; k += 4) if (data[k] > 110) on.push((k - 3) / 4);
    const turn = a => { a -= spin(i); return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2; };
    const from = Array.from({ length: N }, (_, k) => { const at = on[Math.floor(rand(i * N + k) * on.length)], x = spots[i][0] - c.width / 2 + at % c.width - cx, y = spots[i][1] - c.height / 2 + Math.floor(at / c.width) - cy; return { R: Math.hypot(x, y), a: turn(Math.atan2(y, x)) }; }).sort((a, b) => a.a - b.a);
    from.forEach((o, k) => dust.push({ ...o, i, base: spin(i), to: ((k + 0.5) / N - 0.5) * arc, r: r + (rand(k * 3 + i) - 0.5) * wide * 0.8, t: leave(i) + rand(k * 7 + i + 0.3) * 260, bow: 0.25 + rand(k * 5 + i) * 0.35 }));
  });
}
function landing() {
  const on = step === 0, cx = vw / 2, cy = art.cy, big = size0(), r = big * 0.35;
  const rx = Math.min(vw / 2 - 48, r + 60 + vw * 0.11), ry = art.ry, bend = v => Math.sign(v) * Math.abs(v) ** 0.85;
  const spots = flies.map((f, i) => [cx + bend(Math.cos(spin(i))) * rx, cy + bend(Math.sin(spin(i))) * ry]);
  flies.forEach((f, i) => put(f, on ? 1 - p(leave(i), leave(i) + 260) : 0, spots[i][0] - f.offsetWidth / 2, spots[i][1] - f.offsetHeight / 2));
  el.dust.style.visibility = on && T > 0 && T < 3350 ? 'visible' : 'hidden';
  if (on && T > 0 && T < 3350) {
    gather(cx, cy, spots);
    const dpr = devicePixelRatio || 1, dot = Math.max(1.6, big * 0.0085), gone = 1 - p(2750, 2950);
    ink.setTransform(dpr, 0, 0, dpr, 0, 0); ink.clearRect(0, 0, vw, vh); ink.fillStyle = '#fff'; ink.globalAlpha = gone;
    for (const o of dust) {
      if (T < o.t || !gone) continue;
      const q = inOut(clamp((T - o.t) / 850)), a = o.base + lerp(o.a, o.to, q) + Math.sin(Math.PI * q) * o.bow, R = lerp(o.R, o.r, q), z = lerp(1.3, dot, q);
      ink.fillRect(cx + Math.cos(a) * R - z / 2, cy + Math.sin(a) * R - z / 2, z, z);
    }
    const wave = p(2700, 3300);
    if (wave > 0 && wave < 1) { ink.globalAlpha = 0.55 * (1 - wave); ink.lineWidth = big * 0.04 * (1 - wave * 0.7); ink.strokeStyle = '#fff'; ink.beginPath(); ink.arc(cx, cy, r * (1 + wave * 0.45), 0, Math.PI * 2); ink.stroke(); }
    ink.globalAlpha = 1;
  }
  const text = on ? 1 - p(2950, 3300) : 0, still = on && !started;
  put(el.lead, text); put(el.keys, still ? 1 : on ? 1 - p(0, 250) : 0);
  for (const n of [el.head, el.foot]) n.style.visibility = on || leaving ? 'hidden' : 'visible';
  return on;
}
function rows(list, prev, t0, grow) {
  const q = p(t0, t0 + 480, inOut), moving = q < 1;
  for (const n of list) {
    const old = prev ? prev.findIndex(x => x.lang === n.lang) : n.i, up = old > n.i, cur = n.r.classList.contains('cx-current');
    n.r.style.transform = moving ? `translateY(${(old - n.i) * 32 * (1 - q)}px)` : '';
    n.r.style.position = 'relative'; n.r.style.zIndex = moving ? (cur ? 3 : up ? 2 : 1) : '';
    n.r.style.background = moving ? (cur ? 'linear-gradient(var(--acc-soft),var(--acc-soft)),var(--cv)' : 'var(--cv)') : '';
    n.b.style.width = (grow ? n.w * q : prev ? lerp(prev[old].w, n.w, q) : n.w) + '%';
  }
}
function note([s, ox, oy]) {
  const notes = STEPS[step].notes || [], i = notes.findIndex(n => T >= n[0] && T < n[1]), n = notes[i], last = notes[i - 1], joined = last && last[1] === n[0];
  const o = n ? Math.min(joined ? 1 : p(n[0], n[0] + 220), notes[i + 1]?.[0] === n[1] ? 1 : 1 - p(n[1] - 160, n[1])) : 0;
  put(el.spot, o);
  el.cap.style.opacity = n ? Math.min(o, p(n[0], n[0] + 240)) : 0; el.cap.style.visibility = el.line.style.visibility = n ? 'visible' : 'hidden'; el.line.style.opacity = n && !narrow ? el.cap.style.opacity : 0;
  if (!n) return;
  const goal = S.at[n[2]], b = joined ? S.at[last[2]].map((v, j) => lerp(v, goal[j], p(n[0], n[0] + 350, inOut))) : goal;
  ['left', 'top', 'width', 'height'].forEach((k, j) => (el.spot.style[k] = b[j] + 'px'));
  const key = step * 10 + i;
  if (shown !== key) { el.title.textContent = n[4]; el.sub.textContent = n[5]; shown = key; }
  if (narrow) { Object.assign(el.cap.style, { fontSize: '', maxWidth: 'none', left: F.x + 'px', top: F.y + F.h + 12 + 'px', width: F.w + 'px' }); return; }
  const big = Math.max(1, F.s); Object.assign(el.cap.style, { fontSize: 16 * big + 'px', width: '', maxWidth: 290 * big + 'px' });
  const [x, y, w, h] = [F.x + ox + goal[0] * s, F.y + oy + goal[1] * s, goal[2] * s, goal[3] * s], cw = el.cap.offsetWidth, ch = el.cap.offsetHeight, gap = 26 * big, flat = n[3] !== 'below';
  const cx = clamp(n[3] === 'left' ? Math.min(x, n[2] === 'center' ? x : F.x + ox + HOME[0] * s) - gap - cw : n[3] === 'right' ? x + w + gap : x, 8, vw - cw - 8), cy = clamp(flat ? y + Math.min(h, 90 * big) / 2 - ch / 2 : y + h + gap, F.y + 10, F.y + F.h - ch - 10);
  Object.assign(el.cap.style, { left: cx + 'px', top: cy + 'px' });
  const ly = clamp(y + Math.min(h, 90 * big) / 2, cy + 14, cy + ch - 14);
  Object.assign(el.line.style, n[3] === 'left' ? { left: cx + cw + 'px', top: ly + 'px', width: Math.max(0, x - cx - cw) + 'px', height: '2px' } : n[3] === 'right' ? { left: x + w + 'px', top: ly + 'px', width: gap + 'px', height: '2px' } : { left: x + 40 + 'px', top: y + h + 'px', width: '2px', height: gap + 'px' });
  el.line.toggleAttribute('data-up', n[3] === 'below'); el.line.toggleAttribute('data-back', n[3] === 'right');
}
function draw() {
  if (!F) return;
  const intro = step === 0, outro = step === LAST, v = view(), [s, ox, oy] = v, at = STEPS[step].id;
  el.cam.style.transform = `translate(${ox}px,${oy}px) scale(${s})`;
  el.tile.style.visibility = intro || outro ? 'visible' : 'hidden';
  logo(outro ? (leaving ? p(1500, 2350, inOut) : 1 - p(0, 550, inOut)) : intro ? p(3300, 4150, inOut) : 1, false); landing();
  el.hand.style.strokeDashoffset = wait / 5000;
  put(el.ready, outro ? (leaving ? 1 - p(1500, 1700) : p(550, 800)) : 0);
  el.frame.style.opacity = leaving ? 0 : intro ? p(3300, 3500) : outro ? 1 - p(100, 400) : 1;
  [...el.bars.children].forEach((n, k) => (n.firstChild.style.transform = `scaleX(${k < step ? 1 : k > step ? 0 : clamp(T / STEPS[k].end)})`));
  note(v);

  const end = STEPS[step].end, soft = step > 1 && !outro && step !== N.compare;
  put(el.veil, soft ? Math.max(1 - p(0, FADE), end - T < FADE ? p(end - FADE, end) : 0) : 0);

  const two = (at === 'open' || at === 'read') && T >= 3620, wipe = at === 'read' ? p(4300, 5200, inOut) : 0;
  put(el.en, 1); put(el.ja, two ? 1 : 0);
  put(el.tr, wipe > 0 ? 1 : 0); el.tr.style.clipPath = `inset(0 ${(1 - wipe) * 100}% 0 0)`; put(el.edge, wipe > 0 && wipe < 1 ? 1 : 0, W * wipe);
  const url = two ? (at === 'read' ? 'ja-wikipedia-org.translate.goog/wiki/おにぎり' : 'ja.wikipedia.org/wiki/おにぎり') : 'en.wikipedia.org/wiki/Onigiri', name = wipe > 0.5 ? 'Rice ball - Wikipedia' : 'おにぎり - Wikipedia';
  if (el.url.textContent !== url) el.url.textContent = url;
  if (el.tab2.textContent !== name) el.tab2.textContent = name;
  put(el.tab2, two ? 1 : 0); el.tab2.toggleAttribute('data-on', two); el.tab1.toggleAttribute('data-on', !two);

  const vis = Object.fromEntries(CARDS.map(k => [k, 0])), x = lerp(HOME[0], AWAY[0], carried()), y = lerp(HOME[1], AWAY[1], carried());
  if (at === 'show') { vis.load = T < 1200 ? p(500, 680) : 0; vis.guess = T >= 1200 && T < 1900 ? 1 : 0; vis.bal = T >= 1900 ? 1 : 0; }
  if (at === 'compare') vis.bal = 1;
  if (at === 'move') { vis.pill = T >= 9750 && T < 12050 ? 1 : 0; vis.bal = 1 - vis.pill; }
  if (at === 'open') { vis.bal = two ? 0 : 1; vis.there = p(4000, 4150); }
  if (at === 'read') vis.bal = two ? 0 : 1;
  if (at === 'choose') { vis.bal = T < 7220 ? 1 : 0; vis.com = 1 - vis.bal; }
  for (const k of CARDS) put(el[k], vis[k], x, y);
  if (at === 'show') rows(S.bal, S.guess, 1900); else rows(S.bal, null, -1000);
  if (at === 'choose') rows(S.com, S.bal, 7220);
  put(el.menu, at === 'choose' ? p(2920, 3040) : 0);
  const preset = at === 'choose' && T >= 7200 ? 'complete' : 'balanced';
  for (const n of m.querySelectorAll('[data-p]')) n.classList.toggle('on', n.dataset.p === preset);
  pick('#enabled').checked = true;

  if (MOVES[step].length) {
    const [hx, hy] = cursor(), sx = ox + hx * s, sy = oy + hy * s, tap = MOVES[step].map(q => q[3]).filter(q => q && T >= q && T < q + 320).at(-1);
    el.cur.style.transform = `translate(${sx - 6}px,${sy - 3}px)`; el.cur.style.opacity = 1;
    put(el.ring, tap ? 1 - p(tap, tap + 320) : 0, sx - 22, sy - 22, 0.3 + 0.8 * p(tap ?? 0, (tap ?? 0) + 320));
  } else { el.cur.style.opacity = 0; put(el.ring, 0); }
  const only = v => (v && !intro ? 'visible' : 'hidden');
  el.back.style.visibility = only(!leaving); el.go.style.visibility = only(!outro);
  const label = step === LAST - 1 ? 'Finish' : 'Next', count = intro || outro ? '' : `${step} of ${LAST - 1}`;
  if (el.go.textContent !== label) el.go.textContent = label;
  if (el.count.textContent !== count) el.count.textContent = count;
  el.next.style.visibility = el.hold.style.visibility = only(!outro); el.prev.style.visibility = only(true); el.shut.style.visibility = only(!outro);
}
const go = n => { n = clamp(n, 0, LAST); started = leaving = false; wait = 0; from = !paused && Math.abs(n - step) === 1 && n < LAST ? step : n; step = n; pass = 0; T = paused || !n ? STEPS[n].still ?? STEPS[n].end : 0; draw(); };
const hold = v => { paused = v; el.hold.innerHTML = v ? I.play + 'Play' : I.pause + 'Pause'; };
const shut = async () => {
  hold(true);
  const tab = await chrome.tabs.getCurrent();
  if ((await chrome.tabs.query({ windowId: tab.windowId })).length < 2) await chrome.tabs.create({ windowId: tab.windowId });
  await chrome.tabs.remove(tab.id);
};
const forward = dt => {
  T += dt * (leaving && step ? 1.2 : 1.5);
  if (step === LAST && !leaving && T >= STEPS[LAST].end) {
    if (!el.acts.matches(':hover,:focus-within')) wait += dt;
    if (wait >= 5000) return el.done.click();
  }
  if (leaving) { if (T >= (step ? 2350 : 4150)) return shut(); }
  else if (T >= STEPS[step].end) { if (step < LAST) return go(step + 1); T = STEPS[step].end; }
  draw();
};
const tick = ts => {
  const dt = ts - (last || ts); last = ts;
  if (!paused && !press && !document.hidden && (step || started)) forward(Math.min(dt, 1500));
  requestAnimationFrame(tick);
};
for (const [n, by] of [[el.prev, -1], [el.next, 1]]) {
  let t0 = 0;
  n.addEventListener('pointerdown', e => { t0 = performance.now(); press = true; n.setPointerCapture(e.pointerId); });
  n.addEventListener('lostpointercapture', () => (press = false));
  n.addEventListener('click', () => { if (!t0 || performance.now() - t0 < 350) go(step + by); t0 = 0; });
}
addEventListener('blur', () => (press = false));
el.back.onclick = () => go(step - 1); el.go.onclick = () => go(step + 1);
el.pass.onclick = () => { if (leaving) return; hold(false); go(0); started = leaving = true; };
el.done.onclick = () => { if (leaving) return; hold(false); T = STEPS[LAST].end; leaving = true; };
el.shut.onclick = () => {
  if (leaving) return;
  hold(true); leaving = true; for (const n of [el.cap, el.line, el.head, el.foot, el.shut, el.next, el.prev, el.back, el.go, el.hold]) n.style.visibility = 'hidden';
  const fly = el.frame.animate([{ transform: 'none', transformOrigin: '0 0' }, { transform: `translate(${vw - 30 - Math.min(90, vw * 0.08) - F.x}px,${-36 - F.y}px) scale(${30 / F.w})`, transformOrigin: '0 0' }], { duration: 650, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards' });
  setTimeout(() => { shut(); }, 660);
};
const leave0 = () => (step === 0 ? el.pass : step === LAST ? el.done : el.shut).click();
el.play.onclick = el.again.onclick = () => { hold(false); go(0); started = true; };
el.hold.onclick = () => hold(!paused);
el.try.onclick = () => open('https://en.wikipedia.org/wiki/Onigiri', '_blank', 'noopener');
el.opts.onclick = () => chrome.runtime.openOptionsPage();
document.addEventListener('keydown', e => { if (leaving) return; if (e.key === 'Escape') leave0(); else if (e.key === 'ArrowRight') go(step + 1); else if (e.key === 'ArrowLeft') go(step - 1); else return; e.preventDefault(); });
addEventListener('resize', size);
hold(false); render(); go(0); requestAnimationFrame(tick);
