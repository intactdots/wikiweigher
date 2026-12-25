import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATE_DEFAULTS, FIRST_RUNS, FIRST_DAYS, DAY, recordRun, shouldPrompt, asked, quiet, never, rated, reviewsUrl, published, STORE_ID, AMO_SLUG } from '../src/core/rate.js';

const LISTED = true;

const NOW = Date.UTC(2027, 0, 31);
const ready = { ...RATE_DEFAULTS, runs: FIRST_RUNS, first: NOW - FIRST_DAYS * DAY };

test('asks only after enough articles and enough days', () => {
  assert.equal(shouldPrompt(ready, LISTED, NOW), true);
  assert.equal(shouldPrompt({ ...ready, runs: FIRST_RUNS - 1 }, LISTED, NOW), false);
  assert.equal(shouldPrompt({ ...ready, first: ready.first + 1 }, LISTED, NOW), false);
});

test('someone who ignores it is asked at most three times, a month apart', () => {
  let r = ready;
  const days = [];
  for (let d = 0; d < 1000; d++) {
    const now = NOW + d * DAY;
    r = recordRun(r, now);
    if (shouldPrompt(r, LISTED, now)) { days.push(d); r = asked(r, now); }
  }
  assert.deepEqual(days, [0, 30, 60]);
});

test('stays quiet for a week after something went wrong', () => {
  const r = quiet(ready, NOW);
  assert.equal(shouldPrompt(r, LISTED, NOW + 6 * DAY), false);
  assert.equal(shouldPrompt(r, LISTED, NOW + 7 * DAY), true);
  assert.equal(quiet(asked(ready, NOW), NOW).after, NOW + 30 * DAY, 'an error never shortens the wait');
});

test('people coming from 1.0.0 start with a fresh quiet period and keep their answer', () => {
  const r = recordRun({ ...RATE_DEFAULTS, runs: 400, next: 5, done: false }, NOW);
  assert.equal(shouldPrompt(r, LISTED, NOW), false);
  assert.equal('next' in r, false);
  assert.equal(recordRun({ runs: 400, next: 5, done: true }, NOW).done, true);
});

test('a wrong computer clock cannot cause nagging or endless silence', () => {
  assert.equal(recordRun({ ...ready, first: NOW + 900 * DAY }, NOW).first, NOW);
  assert.equal(recordRun({ ...ready, after: NOW + 900 * DAY }, NOW).after, NOW + 30 * DAY);
});

test('never asks for a rating before there is a store page to rate on', () => {
  assert.equal(shouldPrompt(ready, false, NOW), false);
  assert.equal(shouldPrompt(ready, undefined, NOW), published(), 'the live default must follow whether a store id is set');
});

test('an unlisted build has no review link to offer', () => {
  if (STORE_ID) {
    assert.match(reviewsUrl(), /^https:\/\/chromewebstore\.google\.com\/detail\/.+\/reviews$/);
  } else {
    assert.equal(published(), false);
    assert.equal(reviewsUrl(), '');
  }
});

test('never and rated are permanent', () => {
  for (const fn of [never, rated]) {
    let r = fn(ready);
    assert.equal(shouldPrompt(r, LISTED, NOW), false);
    for (let i = 0; i < 100; i++) r = recordRun(r, NOW + i * DAY);
    assert.equal(shouldPrompt(r, LISTED, NOW + 100 * DAY), false);
  }
});

test('malformed stored state falls back safely', () => {
  assert.equal(shouldPrompt({ ...RATE_DEFAULTS, ...null }, LISTED), false);
  const r = recordRun({ ...RATE_DEFAULTS, ...{ runs: 'x' } });
  assert.equal(typeof r.runs, 'number');
});

test('a gecko build never points at the chrome web store', () => {
  const url = reviewsUrl(true);
  if (AMO_SLUG) {
    assert.match(url, /^https:\/\/addons\.mozilla\.org\/firefox\/addon\/.+\/reviews\/$/);
  } else {
    assert.equal(url, '', 'with no listing yet there is nothing to link');
    assert.equal(published(true), false);
  }
  assert.doesNotMatch(url, /chromewebstore/);
});
