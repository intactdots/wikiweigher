export const RUNS_KEY = 'wikiweigherRuns';
export const MAX_RUNS = 20;
const MAX_REQUESTS = 90;

let run = null;

export function begin(meta, now = Date.now()) {
  run = { id: now + '-' + Math.random().toString(36).slice(2, 7), t: now, ...meta, steps: [], requests: [] };
  return run;
}

export function step(name) {
  if (run && run.steps.length < 40) run.steps.push([name, Date.now() - run.t]);
}

function kindOf(u) {
  if (u.hostname.endsWith('wikidata.org')) return 'badges';
  const p = u.searchParams;
  if (p.get('action') === 'parse') return 'text';
  return p.get('prop') === 'info' ? 'size' : p.get('prop') || 'other';
}

export function request(url) {
  if (!run) return () => {};
  let u;
  try { u = new URL(url); } catch { return () => {}; }
  const entry = { kind: kindOf(u), wiki: u.hostname.split('.')[0], at: Date.now() - run.t, ms: null, tries: [] };
  if (run.requests.length < MAX_REQUESTS) run.requests.push(entry);
  const { t } = run;
  return outcome => { entry.tries.push(outcome); entry.ms = Date.now() - t - entry.at; };
}

export async function save(fields, store) {
  if (!run || !store) return;
  Object.assign(run, fields);
  const mine = run;
  try {
    const old = (await store.get(RUNS_KEY))?.[RUNS_KEY];
    const rest = (Array.isArray(old) ? old : []).filter(r => r && r.id !== mine.id);
    await store.set({ [RUNS_KEY]: [...rest, mine].slice(-MAX_RUNS) });
  } catch {}
}
