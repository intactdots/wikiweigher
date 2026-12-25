import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { buildCard, barWidths } from '../src/ui/card.js';
import { t, LANGS, browserLangs, cardLanguage, translateTo } from '../src/ui/i18n.js';
import { localName, nativeName } from '../src/ui/langNames.js';
import { ACCENTS, accentInk } from '../src/ui/accents.js';

const { document } = parseHTML('<!doctype html><html><body></body></html>');

const model = {
  state: 'ready',
  current: 'en',
  ranked: [
    { lang: 'de', words: 10977, refs: 108, score: 0.96 },
    { lang: 'en', words: 7297, refs: 115, score: 0.5 },
    { lang: 'ja', words: 10068, refs: 28, score: 0.38 }
  ],
  best: { lang: 'de', words: 10977, refs: 108, score: 0.96 },
  bestSourced: { lang: 'en', words: 7297, refs: 115 },
  verdict: { type: 'switch', target: 'de', deltaPct: 50 },
  settings: { languagesIRead: ['en'] },
  minimized: false
};

test('ready card renders best block, every row, and controls', () => {
  const card = buildCard(document, model, {});
  assert.ok(card.querySelector('.cx-best'));
  assert.equal(card.querySelectorAll('.cx-row').length, 3);
  assert.ok(card.querySelector('[data-act="min"]'));
  assert.ok(card.querySelector('[data-act="close"]'));
  assert.ok(card.querySelector('[data-act="open"]'));
});

test('best block names the winning language', () => {
  const card = buildCard(document, model, {});
  assert.match(card.querySelector('.cx-best-name').textContent, /German/);
  assert.equal(card.querySelector('.cx-best-own').textContent, 'Deutsch', 'the native name sits beside it');
});

test('card renders in the override ui language, not the article language', () => {
  const m = { ...model, uiLang: 'de' };
  const card = buildCard(document, m, {});
  assert.match(card.querySelector('.cx-best-label').textContent, /Insgesamt/);
});

test('minimized renders a pill, not the full card', () => {
  const card = buildCard(document, { ...model, minimized: true }, {});
  assert.ok(card.classList.contains('cx-pill'));
  assert.equal(card.querySelector('.cx-rows'), null);
});

test('a stay verdict keeps you where you are and offers nothing to open', () => {
  const stay = { ...model, verdict: { type: 'stay', target: 'de', deltaPct: 4 } };
  const card = buildCard(document, stay, {});
  assert.ok(card.querySelector('.cx-best'));
  assert.match(card.querySelector('.cx-best-name').textContent, /English/);
  assert.equal(!!card.querySelector('.cx-open'), false, 'no Open button in the hero');
  assert.equal(!!card.querySelector('.cx-you'), true, 'the here tag is shown');
});

test('a switch verdict names the winner and offers to open it', () => {
  const card = buildCard(document, model, {});
  assert.match(card.querySelector('.cx-best-name').textContent, /German/);
  assert.equal(!!card.querySelector('.cx-open'), true, 'the hero offers to open the winner');
});

test('the ranking still shows the higher scoring language while you stay', () => {
  const stay = { ...model, verdict: { type: 'stay', target: 'de', deltaPct: 4 } };
  const card = buildCard(document, stay, {});
  const rows = [...card.querySelectorAll('.cx-row')].map(r => r.textContent);
  assert.equal(rows.length, 3);
  assert.match(rows[0], /German/);
});

test('when the current language is the best, it is named and marked as yours', () => {
  const m = {
    ...model,
    best: { lang: 'en', words: 7297, refs: 115, score: 0.96 },
    ranked: [
      { lang: 'en', words: 7297, refs: 115, score: 0.96 },
      { lang: 'de', words: 10977, refs: 108, score: 0.5 }
    ],
    verdict: { type: 'stay', target: 'en', deltaPct: 0 }
  };
  const card = buildCard(document, m, {});
  assert.match(card.querySelector('.cx-best-name').textContent, /English/);
  assert.ok(card.querySelector('.cx-you'));
});

const switchModel = {
  state: 'ready', current: 'ar',
  ranked: [
    { lang: 'en', words: 10000, refs: 313, score: 0.98 },
    { lang: 'ar', words: 9000, refs: 177, score: 0.71 }
  ],
  best: { lang: 'en', words: 10000, refs: 313, score: 0.98 },
  bestSourced: { lang: 'en', words: 10000, refs: 313 },
  verdict: { type: 'switch', target: 'en', deltaPct: 27, drivers: { depth: 0.055, refs: 0.38, quality: 0 } },
  settings: { languagesIRead: ['ar'] }, minimized: false, uiLang: 'en'
};

test('the reason shows the pick\'s own words and references, both, never a comparison or percentage', () => {
  const card = buildCard(document, switchModel, {});
  const reason = card.querySelector('.cx-best-reason').textContent;
  assert.doesNotMatch(reason, /%/, 'no synthetic percentage');
  assert.doesNotMatch(reason, /\bvs\b/, 'no vs comparison');
  assert.match(reason, /10k/, 'shows the pick word count');
  assert.match(reason, /313/, 'shows the pick reference count');
  assert.match(reason, /word/i);
});

test('the reason reports both dimensions for a depth-strong pick', () => {
  const m = {
    ...switchModel, current: 'en',
    ranked: [
      { lang: 'de', words: 14000, refs: 208, score: 0.98 },
      { lang: 'en', words: 7000, refs: 100, score: 0.6 }
    ],
    best: { lang: 'de', words: 14000, refs: 208, score: 0.98 },
    bestSourced: { lang: 'de', words: 14000, refs: 208 },
    verdict: { type: 'switch', target: 'de', deltaPct: 50, drivers: { depth: 0.5, refs: 0, quality: 0 } }
  };
  const reason = buildCard(document, m, {}).querySelector('.cx-best-reason').textContent;
  assert.match(reason, /14k/);
  assert.match(reason, /208/);
  assert.match(reason, /word/i);
});

test('a featured pick still shows a star badge next to the name', () => {
  const m = {
    ...switchModel, current: 'en',
    ranked: [
      { lang: 'de', words: 1000, refs: 100, score: 0.98, badge: 'featured' },
      { lang: 'en', words: 1000, refs: 100, score: 0.9 }
    ],
    best: { lang: 'de', words: 1000, refs: 100, score: 0.98, badge: 'featured' },
    bestSourced: { lang: 'de', words: 1000, refs: 100, badge: 'featured' },
    verdict: { type: 'switch', target: 'de', deltaPct: 5, drivers: { depth: 0, refs: 0, quality: 0.05 } }
  };
  const card = buildCard(document, m, {});
  assert.ok(card.querySelector('.cx-best .cx-badge'), 'featured star badge present by the name');
  assert.match(card.querySelector('.cx-best-reason').textContent, /100/, 'reason shows its refs');
});

test('best sourced is surfaced when a different language has more references', () => {
  const m = {
    state: 'ready', current: 'tr',
    ranked: [
      { lang: 'tr', words: 4500, refs: 146, score: 0.96 },
      { lang: 'fr', words: 5200, refs: 174, score: 0.9 }
    ],
    best: { lang: 'tr', words: 4500, refs: 146, score: 0.96 },
    bestSourced: { lang: 'fr', words: 5200, refs: 174 },
    verdict: { type: 'stay', target: 'tr', deltaPct: 0, drivers: { depth: 0, refs: 0, quality: 0 } },
    settings: { languagesIRead: ['tr'] }, minimized: false, uiLang: 'en'
  };
  const card = buildCard(document, m, {});
  const sourced = card.querySelector('.cx-sourced');
  assert.ok(sourced, 'best-sourced line must be present');
  assert.match(sourced.textContent, /French/, 'names the source winner');
  assert.match(sourced.textContent, /174/, 'shows its reference count');
  const link = sourced.querySelector('[data-act="open"]');
  assert.ok(link && link.getAttribute('data-lang') === 'fr', 'source winner is clickable to open');
});

test('best sourced is hidden when the best overall is already the best sourced', () => {
  const card = buildCard(document, switchModel, {});
  assert.equal(card.querySelector('.cx-sourced'), null, 'no redundant best-sourced line');
});

test('best sourced still shows when the CURRENT language is the overall best but a different language has more refs', () => {
  const m = {
    state: 'ready', current: 'en',
    ranked: [
      { lang: 'en', words: 9000, refs: 300, score: 0.95 },
      { lang: 'fr', words: 4000, refs: 450, score: 0.7 }
    ],
    best: { lang: 'en', words: 9000, refs: 300, score: 0.95 },
    bestSourced: { lang: 'fr', words: 4000, refs: 450 },
    verdict: { type: 'stay', target: 'en', deltaPct: 0, drivers: { depth: 0, refs: 0, quality: 0 } },
    settings: { languagesIRead: ['en'] }, minimized: false, uiLang: 'en'
  };
  const card = buildCard(document, m, {});
  assert.ok(card.querySelector('.cx-you'), 'current-is-best still marked as yours');
  const sourced = card.querySelector('.cx-sourced');
  assert.ok(sourced, 'best-sourced line must still appear even when current is the overall best');
  assert.match(sourced.textContent, /French/);
  assert.match(sourced.textContent, /450/);
});

test('every card language fills in every label, in every state', () => {
  assert.equal(LANGS.length, 20);
  const near = { ...model, verdict: { type: 'stay', target: 'de', deltaPct: 4 } };
  const error = { ...model, state: 'error', error: { kind: 'offline' }, ranked: [], best: null };
  for (const uiLang of LANGS) {
    for (const m of [model, near, error, { ...model, state: 'loading', ranked: [], best: null }, { ...model, minimized: true }]) {
      const card = buildCard(document, { ...m, uiLang, total: 161 }, {});
      assert.doesNotMatch(card.textContent, /undefined|null|NaN|[{}]/, uiLang);
      for (const node of card.querySelectorAll('button, .cx-best-label, .cx-colhead span')) assert.ok((node.textContent + (node.getAttribute('aria-label') || '')).trim(), `${uiLang} has an empty label`);
    }
    if (uiLang === 'en') continue;
    for (const key of ['bestBoth', 'nearBest', 'behindBest', 'alreadyOpen', 'overall', 'colWords']) assert.notEqual(t(uiLang, key), t('en', key), `${uiLang} ${key} is still English`);
  }
});

test('language names come from Wikipedia first, then the browser, then the native name', () => {
  assert.equal(localName('ab', 'de', 'Abchasisch'), 'Abchasisch');
  assert.equal(localName('ab', 'sv', 'abchaziska'), 'Abchaziska');
  assert.equal(localName('fr', 'sv'), 'Franska');
  assert.equal(localName('be-tarask', 'en', 'Belarusian (Taraškievica orthography)'), 'Belarusian (Taraškievica)');
  for (const code of ['cbk-zam', 'map-bms', 'nds-nl', 'xx-invalid-code!']) assert.ok(localName(code, 'en'));
  const card = buildCard(document, { ...model, names: { de: { name: 'german', own: 'Deutsch!' } } }, {});
  assert.equal(card.querySelector('.cx-best-name').textContent, 'German');
  assert.equal(card.querySelector('.cx-best-own').textContent, 'Deutsch!');
});

test('bars follow the ranking and never leave 0 to 100', () => {
  for (const weight of [0, 0.25, 0.5, 0.75, 1]) {
    const w = barWidths(model.ranked, weight);
    assert.equal(w[0], 100);
    assert.ok(w.every((x, i) => x >= 0 && x <= 100 && (!i || x <= w[i - 1])), `${weight}: ${w}`);
  }
  assert.deepEqual(barWidths([]), []);
  assert.deepEqual(barWidths([{ lang: 'en', words: 0, refs: 0, score: 0 }]), [100]);
  assert.deepEqual(barWidths([{ lang: 'en', words: 0, refs: 0, score: 0 }, { lang: 'de', words: 0, refs: 0, score: 0 }]), [100, 100]);
  assert.deepEqual(barWidths([{ size: 200, estimated: true }, { size: 50, estimated: true }]), [100, 25]);
});

test('the card speaks the browser language and translates into one you read', () => {
  assert.equal(cardLanguage('auto', ['sv', 'en']), 'sv');
  assert.equal(cardLanguage('auto', ['fi', 'de']), 'de');
  assert.equal(cardLanguage('auto', []), 'en');
  assert.equal(cardLanguage('ja', ['sv']), 'ja');
  assert.equal(translateTo(['sv', 'en'], 'en'), 'en');
  assert.equal(translateTo(['sv'], 'de'), 'sv');
  assert.equal(translateTo([], 'simple'), 'en');
  assert.equal(translateTo([], 'lzh'), 'zh');
  assert.ok(browserLangs().every(l => /^[a-z]{2,3}$/.test(l)));
});

test('a reader of English is not offered a translation of Simple English', () => {
  const simple = { lang: 'simple', words: 9000, refs: 300, score: 0.9 };
  const m = { ...model, ranked: [simple, ...model.ranked], best: simple, bestSourced: simple, verdict: { type: 'switch', target: 'simple', deltaPct: 50 } };
  assert.equal(buildCard(document, m, {}).querySelector('.cx-translate'), null);
});

test('text on every accent color is readable', () => {
  for (const name of Object.keys(ACCENTS)) assert.match(accentInk(name), /^#(ffffff|14161b)$/);
  assert.equal(accentInk('blue'), '#ffffff');
  assert.equal(accentInk('amber'), '#14161b');
});
