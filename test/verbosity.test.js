import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verbosity, calibratedDepth } from '../src/core/verbosity.js';

test('verbose Romance languages get a factor above 1', () => {
  assert.ok(verbosity('es') > 1);
  assert.ok(verbosity('fr') > 1);
  assert.ok(verbosity('pt') > 1);
});

test('compact languages get a factor below 1', () => {
  assert.ok(verbosity('ru') < 1);
  assert.ok(verbosity('fi') < 1);
  assert.ok(verbosity('de') < 1);
});

test('english and unknown languages default to 1', () => {
  assert.equal(verbosity('en'), 1);
  assert.equal(verbosity('zz'), 1);
});

test('calibratedDepth deflates verbose and inflates compact', () => {
  assert.ok(calibratedDepth('es', 1100) < 1100);
  assert.ok(calibratedDepth('ru', 920) > 920);
  assert.equal(calibratedDepth('en', 1000), 1000);
});

test('every language the card prefers to measure has its own measured factor', () => {
  const source = readFileSync(new URL('../src/content/main.js', import.meta.url), 'utf8');
  const major = source.match(/const MAJOR = \[([^\]]+)\]/)[1].match(/[a-z]+/g);
  assert.ok(major.length > 40);
  assert.deepEqual(major.filter(l => !['en', 'simple'].includes(l) && verbosity(l) === verbosity('zz')), []);
});

test('Thai, Urdu and Persian are not treated as compact, and a variant follows its language', () => {
  assert.ok(verbosity('th') > 1);
  assert.ok(verbosity('ur') > 1.2);
  assert.ok(verbosity('fa') > 1);
  assert.equal(verbosity('be-tarask'), verbosity('be'));
});
