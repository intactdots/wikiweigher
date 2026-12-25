import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer';
import { mkdirSync } from 'node:fs';

const EXT = ROOT;
const SHOTS = ROOT + '/.artifacts';
mkdirSync(SHOTS, { recursive: true });

const results = [];
const ok = (name, pass, note = '') => { results.push({ name, pass, note }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${note ? '  | ' + note : ''}`); };

const browser = await puppeteer.launch({
  headless: true,
  protocolTimeout: 300000,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-first-run', '--no-default-browser-check', '--window-size=1500,1300']
});

const extPage = await browser.newPage();
await extPage.goto('chrome://extensions', { waitUntil: 'domcontentloaded' });
const ID = await extPage.evaluate(() => new Promise(res => chrome.developerPrivate.getExtensionsInfo(list => res(list[0]?.id))));
await extPage.close();
ok('extension id resolved', !!ID, ID);

const art = await browser.newPage();
await art.setViewport({ width: 1440, height: 1100 });
await art.goto('https://en.wikipedia.org/wiki/Mount_Everest', { waitUntil: 'domcontentloaded', timeout: 60000 });
await art.waitForFunction(() => document.documentElement.dataset.wikiweigherStatus === 'ready', { timeout: 120000, polling: 1000 });
ok('article run completed', true);

const pageData = await art.evaluate(() => ({ ...document.documentElement.dataset }));
ok('the extension log is not exposed to the page at all', !('wikiweigherLog' in pageData), Object.keys(pageData).join(','));
ok('only an opaque status token is exposed', pageData.wikiweigherStatus === 'ready' && !/[=,]/.test(pageData.wikiweigherStatus), pageData.wikiweigherStatus);
await art.close();

const opt = await browser.newPage();
opt.errors = [];
opt.on('pageerror', e => opt.errors.push(String(e.message || e).slice(0, 200)));
await opt.setViewport({ width: 1180, height: 1000 });
await opt.goto(`chrome-extension://${ID}/src/options/options.html#diag`, { waitUntil: 'domcontentloaded' });
await new Promise(r => setTimeout(r, 1200));

const stored = await opt.evaluate(() => new Promise(res => chrome.storage.local.get('wikiweigherDiag', o => res(o.wikiweigherDiag))));
ok('stored diagnostics carry no full page address', !('url' in (stored || {})), Object.keys(stored || {}).join(','));
ok('stored diagnostics carry no raw user agent', !('ua' in (stored || {})));
ok('stored diagnostics identify the browser and system', !!stored?.browser && !!stored?.os, `${stored?.browser} / ${stored?.os}`);
ok('stored settings are a diff, not a dump', stored?.settings && Object.keys(stored.settings).length <= 2, JSON.stringify(stored?.settings));

const pane = await opt.evaluate(() => {
  const sec = document.querySelector('[data-view="diag"]');
  const order = [...sec.children].map(n => n.id || n.className.split(' ')[0]);
  const health = sec.querySelector('#health');
  const rep = sec.querySelector('.card.rep');
  return {
    label: [...document.querySelectorAll('.rbl')].map(e => e.textContent),
    visible: [...document.querySelectorAll('[data-view]')].filter(s => !s.hidden).map(s => s.dataset.view),
    body: document.getElementById('reportBody')?.textContent || '',
    buttons: ['reportEmail', 'reportOpen', 'mailCopy', 'reportDownload'].filter(id => !!document.getElementById(id)),
    order,
    reportFirst: !!(health && rep) && (health.compareDocumentPosition(rep) & Node.DOCUMENT_POSITION_PRECEDING) !== 0,
    collapsed: !sec.querySelector('.wgs')?.open,
    payloadVisible: document.getElementById('reportBody').checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }),
    hasIcon: !!sec.querySelector('.bugico svg'),
    visibleText: sec.innerText.replace(/\s+/g, ' ').trim().length
  };
});
ok('the pane is called Support and is the one shown', pane.label.includes('Support') && pane.visible.includes('diag'), pane.visible.join(','));
ok('the report box comes before the last run', pane.reportFirst, pane.order.join(' > '));
ok('the payload is collapsed, not shown as a wall of text', pane.collapsed && !pane.payloadVisible);
ok('the report box carries a bug icon', pane.hasIcon);
ok('the pane reads short', pane.visibleText < 900, `${pane.visibleText} visible chars`);
ok('the report is still available to read before sending', pane.body.length > 50, `${pane.body.length} chars`);
ok('the report carries the extension marker', pane.body.includes('wikiweigher-report/2'));
ok('the report contains no full wiki page address', !/https?:\/\/[a-z-]+\.wikipedia\.org\/wiki\//.test(pane.body));
ok('email, issue, address copy and download are all offered', pane.buttons.length === 4, pane.buttons.join(','));

const DL = mkdtempSync(join(tmpdir(), 'ww-report-'));
await (await browser.target().createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
const press = async id => {
  await opt.evaluate(() => { window.opened = ''; window.open = u => { window.opened = u; return null; }; });
  await opt.bringToFront();
  await opt.click('#' + id);
  await opt.waitForFunction(() => window.opened, { timeout: 8000 }).catch(() => {});
  const link = await opt.evaluate(() => window.opened);
  const name = await opt.evaluate(() => document.getElementById('savedName').textContent);
  const path = join(DL, name);
  for (let i = 0; i < 40 && !existsSync(path); i++) await new Promise(r => setTimeout(r, 150));
  const text = existsSync(path) ? readFileSync(path).toString('utf8') : '';
  rmSync(path, { force: true });
  return { link, name, text, hint: await opt.evaluate(() => document.getElementById('savedHint').textContent) };
};
const issue = await press('reportOpen');
const u = issue.link ? new URL(issue.link) : null;
ok('report opens a GitHub issue form', !!u && u.hostname === 'github.com' && u.pathname.endsWith('/issues/new'), issue.link.slice(0, 90));
ok('the bug template is selected', u?.searchParams.get('template') === 'bug.yml');
ok('version, browser and article are filled in', /1\.\d+\.\d+, .+, .+/.test(u?.searchParams.get('setup') || '') && u?.searchParams.get('article') === 'Mount Everest (en)', issue.link);
ok('no permission-gated parameter is present', !['labels', 'assignees', 'milestone', 'projects'].some(k => u?.searchParams.has(k)));
ok('a zip is saved for the public issue', issue.text.startsWith('PK') && issue.text.includes('summary.txt') && issue.text.includes('log.txt'), issue.name);
ok('the public zip never names the article or its numbers', issue.text.includes('wikiweigher-report/2') && !/Everest/.test(issue.text) && !/\d+\/\d+, [a-z]+ \d+\/\d+/.test(issue.text));
const mail = await press('reportEmail');
ok('email opens addressed to support with the file named', mail.link.startsWith('mailto:support@intactdots.com?') && decodeURIComponent(mail.link).includes(mail.name), mail.name);
ok('the private zip names the article', mail.text.includes('Article: Mount Everest'));
ok('both zips carry the recorded run and no page address', [issue, mail].every(z => z.text.includes('langlinks en: ok') && !/wikipedia\.org\/wiki\//.test(z.text)));
ok('the next step is spelled out for each way', !!issue.hint && !!mail.hint && issue.hint !== mail.hint, issue.hint);

await opt.screenshot({ path: `${SHOTS}/support-pane.png` });
await opt.bringToFront();
await opt.evaluate(() => document.querySelector('.wgs summary').click());
await new Promise(r => setTimeout(r, 400));
const opened2 = await opt.evaluate(() => ({
  payload: document.getElementById('reportBody').checkVisibility({ contentVisibilityAuto: true }),
  actions: ['reportDownload', 'diagRefresh'].filter(id => document.getElementById(id).checkVisibility({ contentVisibilityAuto: true }))
}));
ok('opening the disclosure reveals the payload and its actions', opened2.payload && opened2.actions.length === 2, opened2.actions.join(','));
await opt.screenshot({ path: `${SHOTS}/support-pane-open.png` });

await opt.evaluate(() => document.querySelector('.rb[data-pane="about"]').click());
await new Promise(r => setTimeout(r, 900));
const about = await opt.evaluate(() => ({
  current: chrome.runtime.getManifest().version,
  version: document.getElementById('ab-version').textContent,
  log: document.getElementById('ab-changelog').textContent.trim(),
  rateHidden: !!document.getElementById('ab-rate').hidden
}));
ok('About shows the current version', about.version === about.current, about.version);
ok('what is new opens on the current release', about.log.startsWith(about.current + '\n') && about.log.includes('First release'), about.log.split('\n').slice(0, 2).join(' / '));
ok('changelog entries are one-liners', about.log.split('\n').filter(l => l.trim().startsWith('-')).every(l => l.length < 120), 'longest ' + Math.max(...about.log.split('\n').map(l => l.length)));
ok('the rate link shows now that the store listing is live', !about.rateHidden);
await opt.screenshot({ path: `${SHOTS}/about-pane.png` });
ok('no page errors on the options page', opt.errors.length === 0, opt.errors.join(' ; '));

await browser.close();
const fails = results.filter(r => !r.pass);
console.log(`\n${results.length - fails.length}/${results.length} PASS`);
if (fails.length) { console.log('FAILURES:'); fails.forEach(f => console.log('  - ' + f.name + (f.note ? ' | ' + f.note : ''))); process.exit(1); }
