import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULTS } from '../src/settings/schema.js';
import { buildReport, findings, issueUrl, mailtoUrl, reportName, scrub, MARKER, REPO, TEMPLATE } from '../src/core/report.js';
import { zip } from '../src/core/zip.js';
import { begin, request, save, step, RUNS_KEY, MAX_RUNS } from '../src/core/trace.js';

const now = Date.now();
const env = { version: '1.1.0', browser: 'Chrome 143', os: 'Windows', languages: ['sv', 'fa', 'en'], cardLanguage: 'sv', enabled: true, siteAccess: true, bytes: 20480, settings: { ...DEFAULTS, weight: 0.25, languagesIRead: ['sv', 'fa'] } };
const diag = { v: '1.1.0', ts: now - 60000, phase: 'ready', host: 'en.wikipedia.org', title: 'Mount Everest', lang: 'en', total: 160, analyzedCount: 2, ms: 2400, analyzed: [{ lang: 'en', words: 12345, refs: 210 }] };
const run = { id: 'a', t: now - 60000, v: '1.1.0', lang: 'en', phase: 'ready', ms: 2400, measured: ['en'], missing: ['ja'], steps: [['languages', 300]], view: { w: 1400, h: 900, online: true, card: [1000, 90, 340, 400] },
  requests: [{ kind: 'text', wiki: 'ja', at: 700, ms: 900, tries: ['429', 'http 503'] }, { kind: 'text', wiki: 'en', at: 700, ms: 400, tries: ['ok'] }] };
const log = [
  { t: now, level: 'info', msg: 'context {"lang":"en","title":"Mount Everest","ns":0}' },
  { t: now, level: 'error', msg: 'failed https://en.wikipedia.org/wiki/Mount_Everest?token=abc at moz-extension://1f2e-uuid/dist/content.js:3 for someone@example.org in C:\\Users\\Someone\\x' },
  { t: now, level: 'error', msg: 'window.onerror secretPageThing (page):3' }
];
const all = files => Object.values(files).join('\n');

test('the private file names the article and says what failed', () => {
  const files = buildReport({ diag, runs: [run], log, env, now });
  assert.ok(files['summary.txt'].startsWith(MARKER));
  for (const part of ['Article: Mount Everest', 'text ja http 503', 'not measured: ja', 'en 12345/210', '"weight":0.25', 'sv, fa, en']) assert.ok(files['summary.txt'].includes(part), part);
  assert.equal(JSON.parse(files['runs.json'])[0].requests[0], '700 ms text ja: 429, http 503 after 900 ms');
});

test('the public file cannot tell anyone what was read or who reported it', () => {
  const text = all(buildReport({ diag, runs: [run], log, env, now, isPublic: true }));
  for (const leak of ['Everest', '12345', '"fa"', 'fa, en', 'secretPageThing']) assert.equal(text.includes(leak), false, leak);
  assert.ok(text.includes('text ja http 503'));
});

test('neither file has page addresses, a browser id, an email or a user name', () => {
  for (const isPublic of [true, false]) {
    const text = all(buildReport({ diag, runs: [run], log, env, now, isPublic }));
    for (const leak of ['/wiki/', 'token=', '1f2e-uuid', 'someone@', 'Someone']) assert.equal(text.includes(leak), false, leak);
  }
});

test('unknown fields on a run or on diagnostics never reach the file', () => {
  const text = all(buildReport({ diag: { ...diag, secret: 'leakA' }, runs: [{ ...run, title: 'leakB', secret: 'leakC' }], log: [], env, now }));
  for (const leak of ['leakA', 'leakB', 'leakC']) assert.equal(text.includes(leak), false, leak);
});

test('an empty install still gives a sendable file', () => {
  assert.ok(buildReport({ env })['summary.txt'].includes('No article run is recorded.'));
});

test('findings point at the cause and never claim all is well when something failed', () => {
  const says = (x, re) => assert.match(findings({ diag, runs: [], env, ...x }).join('\n'), re);
  says({ env: { ...env, siteAccess: false } }, /site access is off/);
  says({ env: { ...env, enabled: false } }, /switched off/);
  says({ diag: { ...diag, phase: 'error', errorKind: 'offline' } }, /failed: offline/);
  says({ diag: { ...diag, v: '1.0.0' } }, /not reloaded/);
  says({ runs: [{ ...run, phase: 'started' }] }, /never finished/);
  says({ runs: [{ ...run, view: { ...run.view, card: [1390, 90, 340, 400] } }] }, /outside the window/);
  says({}, /Nothing failed/);
});

test('scrub also hides the title in its address forms', () => {
  assert.equal(scrub('Kyōto_City and Ky%C5%8Dto_City', 'Kyōto City'), '[article] and [article]');
});

test('the issue link picks the form and fills only fields anyone may fill', () => {
  const u = new URL(issueUrl(diag, env));
  assert.equal(u.origin + u.pathname, `https://github.com/${REPO}/issues/new`);
  assert.deepEqual(Object.fromEntries(u.searchParams), { template: TEMPLATE, setup: 'Wikiweigher 1.1.0, Chrome 143, Windows', article: 'Mount Everest (en)' });
});

test('the email is short, names the file and survives any title', () => {
  const url = mailtoUrl({ ...diag, title: 'エ'.repeat(80) }, env, 'x.zip');
  assert.ok(url.length < 1900, String(url.length));
  assert.ok(decodeURIComponent(url).includes('attach x.zip'));
});

test('the file name sorts by time', () => assert.equal(reportName(new Date(2026, 0, 2, 3, 4, 5)), 'wikiweigher-report-20260102-030405.zip'));

test('the zip opens in a normal unzip tool with the text intact', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'ww-')), 'r.zip');
  writeFileSync(path, Buffer.from(await zip({ 'summary.txt': 'おにぎり ok', 'log.txt': 'x'.repeat(70000) }).arrayBuffer()));
  const out = execFileSync('python', ['-I', '-X', 'utf8', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),z.read("summary.txt").decode("utf8"),len(z.read("log.txt")))', path], { encoding: 'utf8' });
  assert.equal(out.trim(), 'None おにぎり ok 70000');
});

test('runs are recorded without the article and capped', async () => {
  const data = {};
  const store = { get: async () => ({ ...data }), set: async o => Object.assign(data, structuredClone(o)) };
  for (let i = 0; i < MAX_RUNS + 3; i++) {
    begin({ v: '1', lang: 'en' });
    step('languages');
    const done = request('https://ja.wikipedia.org/w/api.php?action=parse&page=Secret_Title');
    await save({ phase: 'started' }, store);
    done('429'); done('ok');
    await save({ phase: 'ready' }, store);
  }
  assert.equal(data[RUNS_KEY].length, MAX_RUNS);
  assert.equal(data[RUNS_KEY].at(-1).phase, 'ready');
  assert.deepEqual(data[RUNS_KEY].at(-1).requests[0].tries, ['429', 'ok']);
  assert.equal(JSON.stringify(data).includes('Secret'), false);
});
