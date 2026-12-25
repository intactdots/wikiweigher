import { STYLES } from './styles.js';
import { ICONS } from './icons.js';
import { nativeName, localName } from './langNames.js';
import { t } from './i18n.js';
import { accentHex, accentInk } from './accents.js';

const RTL = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'sd', 'ckb', 'yi', 'dv', 'arz', 'azb']);

function fmtK(n) {
  if (n == null) return '';
  return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n);
}

function el(doc, tag, props = {}, kids = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) if (kid) node.appendChild(kid);
  return node;
}

function iconBtn(doc, act, label, icon) {
  return el(doc, 'button', { class: 'cx-icon-btn', 'data-act': act, 'aria-label': label, html: icon });
}

function tag(doc, L) {
  return el(doc, 'span', { class: 'cx-you', text: cap(t(L, 'here'), L) });
}

function cap(text, L) {
  return text.charAt(0).toLocaleUpperCase(L) + text.slice(1);
}

function badgeEl(doc, lang, badge) {
  return el(doc, 'span', { class: 'cx-badge cx-badge-' + badge, text: '★', title: t(lang, badge) });
}

function nameOf(model, code) {
  return localName(code, model.uiLang || model.current, model.names?.[code]?.name);
}

function ownName(model, code) {
  return model.names?.[code]?.own || nativeName(code);
}

function reads(model, lang) {
  const list = model.settings?.languagesIRead || [];
  return list.includes(lang) || list.includes(lang === 'simple' ? 'en' : lang === 'be-tarask' ? 'be' : lang);
}

function head(doc, lang) {
  return el(doc, 'div', { class: 'cx-head', 'data-drag-handle': '1' }, [
    el(doc, 'span', { class: 'cx-head-title', html: ICONS.logo + '<span>Wikiweigher</span>' }),
    el(doc, 'span', { class: 'cx-spacer' }),
    iconBtn(doc, 'min', t(lang, 'minimize'), ICONS.minus),
    iconBtn(doc, 'close', t(lang, 'close'), ICONS.x)
  ]);
}

function reasonText(L, best) {
  if (best.words == null) return best.refs != null ? `${best.refs} ${t(L, 'refsWord')}` : '';
  return `${fmtK(best.words)} ${t(L, 'words')} · ${best.refs} ${t(L, 'refsWord')}`;
}

function sourcedLine(doc, L, model, shown) {
  const bs = model.bestSourced;
  if (!bs || !(bs.refs > shown.refs)) return null;
  const text = `${nameOf(model, bs.lang)} · ${bs.refs}`;
  const target = bs.lang === model.current
    ? el(doc, 'span', { class: 'cx-sourced-link', text }, [tag(doc, L)])
    : el(doc, 'button', { class: 'cx-sourced-link', 'data-act': 'open', 'data-lang': bs.lang }, [
      el(doc, 'span', { text }),
      el(doc, 'span', { html: ICONS.external })
    ]);
  return el(doc, 'div', { class: 'cx-sourced' }, [
    el(doc, 'span', { class: 'cx-sourced-icon', html: ICONS.bookmark }),
    el(doc, 'span', { class: 'cx-sourced-label', text: t(L, 'bestSourcedLabel') }),
    target
  ]);
}

function hero(doc, model) {
  const L = model.uiLang || model.current;
  const current = (model.ranked || []).find(r => r.lang === model.current);
  const staying = model.verdict?.type === 'stay' && current;
  const shown = staying || model.best;
  const top = shown.lang === model.best.lang;
  const sourced = sourcedLine(doc, L, model, shown);
  const name = nameOf(model, shown.lang);
  const own = ownName(model, shown.lang);

  const label = !top ? 'nearBest' : sourced ? 'bestOverall' : 'bestBoth';
  const title = el(doc, 'div', { class: 'cx-best-title' }, [
    el(doc, 'span', { class: 'cx-best-name', text: name }),
    own.toLowerCase() === name.toLowerCase() ? null : el(doc, 'span', { class: 'cx-best-own', lang: shown.lang, text: own }),
    shown.badge ? badgeEl(doc, L, shown.badge) : null
  ]);
  const action = staying
    ? el(doc, 'span', { class: 'cx-now', html: ICONS.check + `<span>${t(L, 'alreadyOpen')}</span>` })
    : el(doc, 'button', { class: 'cx-open', 'data-act': 'open', 'data-lang': shown.lang, html: t(L, 'open') + ' ' + ICONS.external });
  const kids = [
    el(doc, 'div', { class: 'cx-best-label', text: t(L, label) }),
    el(doc, 'div', { class: 'cx-best-main' }, [title, action]),
    el(doc, 'div', { class: 'cx-best-reason', text: reasonText(L, shown) })
  ];
  if (!top) kids.push(el(doc, 'div', { class: 'cx-best-reason', text: t(L, 'behindBest', { best: nameOf(model, model.best.lang) }) }));
  if (!staying && !reads(model, shown.lang)) {
    kids.push(el(doc, 'button', { class: 'cx-translate', 'data-act': 'translate', 'data-lang': shown.lang, html: ICONS.translate + ' ' + t(L, 'translate') }));
  }
  kids.push(sourced);
  return el(doc, 'div', { class: 'cx-best' }, kids);
}

export function barWidths(ranked, weight = 0.5) {
  if (!ranked.length) return [];
  if (ranked[0].estimated) {
    const biggest = Math.max(...ranked.map(l => l.size || 0)) || 1;
    return ranked.map(l => 100 * (l.size || 0) / biggest);
  }
  const depth = l => l.depth ?? l.words;
  const mostDepth = Math.max(...ranked.map(depth)) || 1;
  const mostRefs = Math.max(...ranked.map(l => l.refs)) || 1;
  const share = l => weight * depth(l) / mostDepth + (1 - weight) * l.refs / mostRefs;
  const first = ranked[0];
  const last = ranked[ranked.length - 1];
  const low = Math.min(1, share(last) / (share(first) || 1));
  const span = (first.score - last.score) || 1;
  return ranked.map(l => 100 * (low + (1 - low) * (first.score === last.score ? 1 : (l.score - last.score) / span)));
}

function row(doc, model, l, width) {
  const L = model.uiLang || model.current;
  const isCur = l.lang === model.current;
  const name = nameOf(model, l.lang);
  const words = name.split(' ');
  const end = [doc.createTextNode(words.pop())];
  if (l.badge) end.push(badgeEl(doc, L, l.badge));
  if (isCur) end.push(tag(doc, L));
  const nameKids = [words.length ? doc.createTextNode(words.join(' ') + ' ') : null, el(doc, 'span', { class: 'cx-keep' }, end)];
  const aria = `${name}${isCur ? ' (' + t(L, 'current') + ')' : ''}${l.estimated ? '' : `, ${l.words} ${t(L, 'words')}, ${l.refs ?? 0} ${t(L, 'refsWord')}`}${l.badge ? ', ' + t(L, l.badge) : ''}`;
  return el(doc, 'button', { class: isCur ? 'cx-row cx-current' : 'cx-row', 'data-act': 'lang', 'data-lang': l.lang, title: ownName(model, l.lang), 'aria-label': aria }, [
    el(doc, 'span', { class: 'cx-row-name' }, nameKids),
    el(doc, 'span', { class: 'cx-bar' }, [el(doc, 'span', { class: 'cx-bar-fill', style: `width:${width.toFixed(1)}%` })]),
    el(doc, 'span', { class: 'cx-num', text: l.estimated ? '…' : fmtK(l.words) }),
    el(doc, 'span', { class: 'cx-num', text: l.estimated ? '…' : String(l.refs ?? '-') })
  ]);
}

function list(doc, model) {
  const ranked = model.ranked || [];
  if (!ranked.length) return null;
  const L = model.uiLang || model.current;
  const widths = barWidths(ranked, model.settings?.weight);
  const head = el(doc, 'div', { class: 'cx-colhead' }, ['language', 'overall', 'colWords', 'colRefs'].map(k => el(doc, 'span', { text: cap(t(L, k), L) })));
  return el(doc, 'div', { class: 'cx-rows' }, [head, ...ranked.map((l, i) => row(doc, model, l, widths[i]))]);
}

const ERROR_KEY = { network: 'errNetwork', timeout: 'errTimeout', offline: 'errOffline', unknown: 'errUnknown' };

function errorBlock(doc, model) {
  const L = model.uiLang || model.current;
  const key = ERROR_KEY[model.error && model.error.kind] || ERROR_KEY.unknown;
  return el(doc, 'div', { class: 'cx-error', role: 'alert' }, [
    el(doc, 'div', { class: 'cx-error-head', html: ICONS.warn + '<span>' + t(L, 'errorTitle') + '</span>' }),
    el(doc, 'div', { class: 'cx-error-msg', text: t(L, key) }),
    el(doc, 'div', { class: 'cx-error-acts' }, [
      el(doc, 'button', { class: 'cx-error-btn cx-error-pri', 'data-act': 'retry', text: t(L, 'retry') }),
      el(doc, 'button', { class: 'cx-error-btn', 'data-act': 'report', text: t(L, 'reportBug') })
    ])
  ]);
}

function rateBanner(doc, model) {
  if (!model.ratePrompt || model.state !== 'ready') return null;
  const L = model.uiLang || model.current;
  return el(doc, 'div', { class: 'cx-rate' }, [
    el(doc, 'span', { class: 'cx-rate-star', text: '★' }),
    el(doc, 'span', { class: 'cx-rate-text' }, [el(doc, 'b', { text: t(L, 'enjoying') }), el(doc, 'small', { text: t(L, 'rateWhy') })]),
    el(doc, 'button', { class: 'cx-icon-btn cx-rate-x', 'data-act': 'rate-never', 'aria-label': t(L, 'noThanks'), html: ICONS.x }),
    el(doc, 'span', { class: 'cx-rate-acts' }, [
      el(doc, 'button', { class: 'cx-rate-btn cx-rate-pri', 'data-act': 'rate', text: t(L, 'rateIt') }),
      el(doc, 'button', { class: 'cx-rate-btn', 'data-act': 'rate-later', text: t(L, 'later') })
    ])
  ]);
}

function foot(doc, model) {
  const L = model.uiLang || model.current;
  const base = model.state === 'estimated' ? t(L, 'sharpening') : t(L, 'metric');
  const note = model.total && model.total > 1 ? `${base} · ${t(L, 'langsOf', { total: model.total })}` : base;
  return el(doc, 'div', { class: 'cx-foot' }, [
    el(doc, 'span', { class: 'cx-foot-note', text: note })
  ]);
}

function pill(doc, model) {
  const L = model.uiLang || model.current;
  const label = model.best ? nameOf(model, model.best.lang) : '…';
  const theme = model.settings?.theme;
  const props = { class: 'cx-pill', 'data-act': 'restore', 'data-drag-handle': '1', style: `--cx-acc:${accentHex(model.settings?.accent)};--cx-ink:${accentInk(model.settings?.accent)}`, 'aria-label': t(L, 'openApp') };
  if (theme && theme !== 'auto') props['data-theme'] = theme;
  return el(doc, 'button', props, [
    el(doc, 'span', { class: 'cx-pill-logo', html: ICONS.logo }),
    el(doc, 'span', { text: t(L, 'best') + ': ' + label }),
    el(doc, 'span', { html: ICONS.chevronUp })
  ]);
}

function shell(doc, model, kids) {
  const L = model.uiLang || model.current;
  const theme = model.settings?.theme;
  const props = { class: 'cx-card', dir: RTL.has(L) ? 'rtl' : 'ltr', role: 'complementary', style: `--cx-acc:${accentHex(model.settings?.accent)};--cx-ink:${accentInk(model.settings?.accent)}`, 'aria-label': t(L, 'openApp') };
  if (theme && theme !== 'auto') props['data-theme'] = theme;
  return el(doc, 'div', props, kids);
}

export function buildCard(doc, model, handlers = {}) {
  if (model.minimized) return pill(doc, model);
  const L = model.uiLang || model.current;
  if (model.state === 'error') return shell(doc, model, [head(doc, L), errorBlock(doc, model), foot(doc, model)]);
  let heroEl;
  if (model.state === 'ready') heroEl = hero(doc, model);
  else heroEl = el(doc, 'div', { class: 'cx-loading', text: model.state === 'estimated' ? t(L, 'ranking') : t(L, 'finding') });
  return shell(doc, model, [head(doc, L), heroEl, list(doc, model), rateBanner(doc, model), foot(doc, model)]);
}

function bind(node, handlers) {
  node.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    e.preventDefault();
    handlers.onClose?.();
  });
  node.addEventListener('click', e => {
    const tgt = e.target.closest('[data-act]');
    if (!tgt) return;
    const act = tgt.getAttribute('data-act');
    const lang = tgt.getAttribute('data-lang');
    const map = {
      min: handlers.onMinimize,
      close: handlers.onClose,
      restore: handlers.onRestore,
      open: () => handlers.onOpen?.(lang),
      translate: () => handlers.onTranslate?.(lang),
      lang: () => handlers.onClickLang?.(lang),
      rate: handlers.onRate,
      'rate-later': handlers.onRateLater,
      'rate-never': handlers.onRateNever,
      retry: handlers.onRetry,
      report: handlers.onReport
    };
    const fn = map[act];
    if (fn) { e.preventDefault(); fn(); }
  });
}

function attachDrag(host, node, onMoved) {
  const handle = node.querySelector('[data-drag-handle]') || node;
  let dragging = false, startX = 0, startY = 0, startTop = 0, startLeft = 0, moved = false;
  handle.addEventListener('pointerdown', e => {
    if (e.target.closest('.cx-icon-btn')) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    const rect = host.getBoundingClientRect();
    startTop = rect.top;
    startLeft = rect.left;
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    const rect = host.getBoundingClientRect();
    const maxTop = Math.max(0, window.innerHeight - rect.height);
    const maxLeft = Math.max(0, window.innerWidth - rect.width);
    const top = Math.min(maxTop, Math.max(0, startTop + dy));
    const left = Math.min(maxLeft, Math.max(0, startLeft + dx));
    host.style.top = top + 'px';
    host.style.left = left + 'px';
    host.style.right = 'auto';
  });
  handle.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    if (moved && onMoved) onMoved({ top: parseFloat(host.style.top), left: parseFloat(host.style.left) });
  });
  handle.addEventListener('click', e => {
    if (moved) { e.stopImmediatePropagation(); moved = false; }
  });
}

export function renderCard(host, model, handlers = {}) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${STYLES}</style>`;
  const card = buildCard(document, model, handlers);
  attachDrag(host, card, handlers.onMoved);
  bind(card, handlers);
  root.appendChild(card);
}
