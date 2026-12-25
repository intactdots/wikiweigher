import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLayout, setLayout, placeIn, LAYOUT_DEFAULTS, LAYOUT_KEY } from '../src/settings/layout.js';
import { getSettings, setSettings } from '../src/settings/settings.js';

function memStore() {
  const m = {};
  return {
    raw: m,
    async get(k) { return k in m ? { [k]: m[k] } : {}; },
    async set(o) { await Promise.resolve(); Object.assign(m, o); }
  };
}

test('layout defaults to no position and not minimized', async () => {
  assert.deepEqual(await getLayout(memStore()), LAYOUT_DEFAULTS);
  assert.equal(LAYOUT_DEFAULTS.position, null);
  assert.equal(LAYOUT_DEFAULTS.startMinimized, false);
});

test('a position round-trips through its own key', async () => {
  const store = memStore();
  await setLayout({ position: { top: 120, left: 400 } }, store);
  assert.deepEqual((await getLayout(store)).position, { top: 120, left: 400 });
  assert.ok(LAYOUT_KEY in store.raw);
});

test('a corrupt position is discarded rather than rendered', async () => {
  const store = memStore();
  await store.set({ [LAYOUT_KEY]: { position: { top: 'high', left: NaN }, startMinimized: 'yes' } });
  const layout = await getLayout(store);
  assert.equal(layout.position, null);
  assert.equal(layout.startMinimized, false);
});

test('negative coordinates are pulled back on screen', async () => {
  const store = memStore();
  await setLayout({ position: { top: -500, left: -20 } }, store);
  assert.deepEqual((await getLayout(store)).position, { top: 0, left: 0 });
});

const card = { width: 306, height: 400 };

test('the whole card stays inside a small window', () => {
  assert.deepEqual(placeIn({ top: 5000, left: 5000 }, { width: 800, height: 600 }, card), { top: 192, left: 486 });
  assert.deepEqual(placeIn({ top: 10, left: 10 }, { width: 800, height: 600 }, card), { top: 10, left: 10 });
  assert.deepEqual(placeIn({ top: 10, left: 10 }, { width: 300, height: 300 }, card), { top: 8, left: 8 });
});

test('a card on the right keeps its distance to the right edge when the page width changes', () => {
  const pos = { top: 90, left: 900, w: 1300 };
  assert.equal(placeIn(pos, { width: 1000, height: 900 }, card).left, 600);
  assert.equal(placeIn(pos, { width: 1600, height: 900 }, card).left, 1200);
  assert.equal(placeIn({ ...pos, left: 40 }, { width: 1600, height: 900 }, card).left, 40);
});

test('the page width a position was saved at survives storage', async () => {
  const store = memStore();
  await setLayout({ position: { top: 1, left: 2, w: 1300 } }, store);
  assert.deepEqual((await getLayout(store)).position, { top: 1, left: 2, w: 1300 });
});

test('a layout write and a settings write in the same tick both survive', async () => {
  const store = memStore();
  await Promise.all([
    setLayout({ position: { top: 7, left: 9 } }, store),
    setSettings({ accent: 'teal' }, store)
  ]);
  assert.deepEqual((await getLayout(store)).position, { top: 7, left: 9 });
  assert.equal((await getSettings(store)).accent, 'teal');
});

test('settings no longer carry layout keys', async () => {
  const s = await getSettings(memStore());
  assert.equal('position' in s, false);
  assert.equal('startMinimized' in s, false);
});
