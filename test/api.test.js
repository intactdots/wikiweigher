import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchJson } from '../src/core/api.js';

async function waited(headers) {
  const realFetch = globalThis.fetch, realTimer = globalThis.setTimeout, waits = [];
  let calls = 0;
  globalThis.fetch = async () => (++calls === 1 ? new Response('', { status: 429, headers }) : Response.json({ ok: 1 }));
  globalThis.setTimeout = (fn, ms) => { if (ms !== 15000 || calls === 1) waits.push(ms); return realTimer(fn, calls === 1 ? 0 : ms); };
  try {
    assert.deepEqual(await fetchJson('https://x.test/'), { ok: 1 });
  } finally {
    globalThis.fetch = realFetch;
    globalThis.setTimeout = realTimer;
  }
  return waits[0];
}

test('when Wikipedia says slow down, the wait it asks for is respected, up to 15 seconds', async () => {
  assert.equal(await waited({ 'retry-after': '12' }), 12000);
  assert.equal(await waited({ 'retry-after': '90' }), 15000);
  assert.equal(await waited({}), 1000);
});
