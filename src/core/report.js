import { diffFromDefaults, redact } from './diagnostics.js';
import { MAX_RUNS } from './trace.js';

export const REPO = 'intactdots/wikiweigher';
export const TEMPLATE = 'bug.yml';
export const MARKER = 'wikiweigher-report/2';
export const SUPPORT_EMAIL = 'support@intactdots.com';
export const LOG_KEYS = ['wikiweigherDebug', 'wikiweigherDebugSw', 'wikiweigherDebugUi'];
const MAX_LINES = 200;

export function repoUrl(path = '') {
  return `https://github.com/${REPO}${path}`;
}

export function mergeLogs(obj = {}) {
  return LOG_KEYS
    .flatMap(k => (Array.isArray(obj[k]) ? obj[k] : []))
    .filter(e => e && typeof e.t === 'number')
    .sort((a, b) => a.t - b.t);
}

export function scrub(text, title = '') {
  let s = String(text ?? '')
    .replace(/"title"\s*:\s*"(?:[^"\\]|\\.)*"/g, '"title":"[article]"')
    .replace(/(chrome|moz)-extension:\/\/[^/\s]+/g, 'extension:/')
    .replace(/(https?:\/\/[^/\s"')]+)[^\s"')]*/g, '$1/[address]')
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, '[email]')
    .replace(/([\\/](?:Users|home)[\\/])[^\\/\s]+/gi, '$1[user]');
  if (title.length > 2) for (const t of [title, title.replace(/ /g, '_'), encodeURIComponent(title), encodeURIComponent(title.replace(/ /g, '_'))]) s = s.split(t).join('[article]');
  return s;
}

const failed = q => q.tries?.length ? q.tries.at(-1) !== 'ok' : true;
const ago = (now, t) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : s < 172800 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' days'; };
const count = list => Object.entries(list.reduce((o, k) => ({ ...o, [k]: (o[k] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}x ${k}`).join(', ');

function cleanRun(r, now, clean) {
  return {
    ago: ago(now, r.t), version: r.v, wiki: r.lang, phase: r.phase, error: r.errorKind, message: r.message && clean(r.message), ms: r.ms,
    languages: r.total, candidates: r.candidates, measured: r.measured?.join(' '), missing: r.missing?.join(' '), cached: r.cached, view: r.view && { ...r.view, card: r.view.card?.join(' ') }, steps: r.steps?.map(s => s.join(' ')).join(', '),
    requests: (r.requests || []).map(q => `${q.at} ms ${q.kind} ${q.wiki}: ${q.tries?.length ? `${q.tries.join(', ')} after ${q.ms} ms` : 'no answer'}`)
  };
}

export function findings({ diag, runs = [], log = [], env = {} }) {
  const out = [];
  const last = runs.at(-1);
  if (env.siteAccess === false) out.push('The browser does not let Wikiweigher run on Wikipedia (site access is off).');
  if (env.enabled === false) out.push('Wikiweigher is switched off in its settings.');
  if (!diag) out.push('No article run is recorded.');
  else if (diag.phase === 'not-an-article') out.push('The last page was not recognized as an article.');
  else if (diag.phase === 'too-few-languages') out.push('The last article exists in fewer than two languages, so no card is shown.');
  else if (diag.phase === 'error') out.push(`The last run failed: ${diag.errorKind || 'unknown'}.`);
  if (diag?.v && env.version && diag.v !== env.version) out.push(`The last run used version ${diag.v}, but ${env.version} is installed. The page was not reloaded.`);
  if (last) {
    const bad = (last.requests || []).filter(failed);
    if (bad.length) out.push(`Last run: ${bad.length} of ${last.requests.length} requests failed (${count(bad.map(q => `${q.kind} ${q.wiki} ${q.tries?.at(-1) || 'no answer'}`))}).`);
    if (last.missing?.length) out.push(`Last run: not measured: ${last.missing.join(', ')}.`);
    if (last.phase === 'started') out.push('Last run: it started and never finished.');
    if (last.view?.online === false) out.push('Last run: the browser was offline.');
    const c = last.view?.card;
    if (c && (c[0] < 0 || c[1] < 0 || c[0] + c[2] > last.view.w || c[1] + Math.min(c[3], 60) > last.view.h)) out.push('Last run: the card was partly or fully outside the window.');
  }
  const broken = runs.slice(0, -1).filter(r => r.phase === 'error' || r.phase === 'started');
  if (broken.length) out.push(`Earlier runs: ${broken.length} of ${runs.length - 1} did not finish (${count(broken.map(r => r.errorKind || 'never finished'))}).`);
  const errors = log.filter(e => e.level === 'error').length;
  if (errors) out.push(`${errors} errors in log.txt.`);
  return out.length ? out : ['Nothing failed in what was recorded.'];
}

export function buildReport({ diag, runs, log, env = {}, isPublic = false, now = Date.now() }) {
  const safe = redact(diag);
  const title = String(safe?.title || '');
  const clean = s => scrub(s, isPublic ? title : '');
  const list = (Array.isArray(runs) ? runs : []).slice(-MAX_RUNS);
  const lines = (Array.isArray(log) ? log : []).filter(e => !isPublic || !String(e.msg).includes('(page):')).slice(-MAX_LINES);
  const settings = diffFromDefaults(env.settings);
  if (isPublic && settings.languagesIRead) settings.languagesIRead = `${settings.languagesIRead.length} languages`;
  const row = (k, v) => (v === undefined || v === null || v === '' ? null : `${k}: ${v}`);
  const measured = (safe?.analyzed || []).map(a => `${a.lang} ${a.words}/${a.refs}`).join(', ');
  const summary = [
    MARKER, '',
    'What stands out', ...findings({ diag: safe, runs: list, log: lines, env }).map(f => '- ' + clean(f)), '',
    'Setup',
    row('Wikiweigher', env.version), row('Browser', env.browser), row('System', env.os), row('Card language', env.cardLanguage),
    row('Browser language', isPublic ? env.languages?.[0] : env.languages?.join(', ')),
    row('Allowed on Wikipedia', env.siteAccess === undefined ? 'unknown' : env.siteAccess ? 'yes' : 'no'),
    row('Settings changed', Object.keys(settings).length ? JSON.stringify(settings) : 'none'), row('Storage used', env.bytes === undefined ? null : Math.round(env.bytes / 1024) + ' KB'), '',
    'Last run',
    row('Article', isPublic ? 'not included, this file is public' : title), row('Wiki', safe?.host), row('Result', safe?.errorKind ? `${safe.phase} (${safe.errorKind})` : safe?.phase),
    row('Page type', safe?.page), row('Languages found', safe?.total), row('Measured', safe?.analyzedCount), row('Time', safe?.ms && safe.ms + ' ms'), row('When', safe?.ts && ago(now, safe.ts) + ' before this report'),
    isPublic ? null : row('Words/references', measured), '',
    `Recorded runs: ${list.length}, details in runs.json`
  ].filter(l => l !== null).join('\n');
  return {
    'summary.txt': summary + '\n',
    'runs.json': JSON.stringify(list.map(r => cleanRun(r, now, clean)), null, 1) + '\n',
    'log.txt': (lines.map(e => `-${ago(now, e.t)} ${String(e.level).toUpperCase()} ${clean(e.msg).slice(0, 600)}`).join('\n') || 'empty') + '\n'
  };
}

export function reportName(now = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `wikiweigher-report-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}.zip`;
}

const setup = env => ['Wikiweigher ' + env.version, env.browser, env.os].filter(Boolean).join(', ');
const article = diag => (diag?.title ? `${diag.title} (${diag.lang})` : '');

export function issueUrl(diag, env) {
  const url = new URL(repoUrl('/issues/new'));
  url.searchParams.set('template', TEMPLATE);
  url.searchParams.set('setup', setup(env));
  if (article(diag)) url.searchParams.set('article', article(diag));
  return url.href;
}

export function mailtoUrl(diag, env, file) {
  const body = ['What went wrong?', '', '', '', `Please attach ${file} from your Downloads folder.`, '', ...(article(diag) ? ['Article: ' + article(diag)] : []), setup(env)].join('\n');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Wikiweigher bug report ' + env.version)}&body=${encodeURIComponent(body)}`;
}
