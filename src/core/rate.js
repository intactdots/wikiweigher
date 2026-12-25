export const STORE_ID = 'liepeplciapidcddoaihbemdhgijceja';
export const AMO_SLUG = 'wikiweigher';
export const RATE_DEFAULTS = { runs: 0, first: 0, asks: 0, after: 0, done: false };
export const DAY = 864e5;
export const FIRST_RUNS = 10;
export const FIRST_DAYS = 10;
export const GAP_DAYS = 30;
export const QUIET_DAYS = 7;
export const MAX_ASKS = 3;

function num(v, fb) {
  return typeof v === 'number' && isFinite(v) ? v : fb;
}

export function recordRun(r, now = Date.now()) {
  const first = num(r.first, 0);
  return {
    runs: num(r.runs, 0) + 1,
    first: first > 0 && first <= now ? first : now,
    asks: num(r.asks, 0),
    after: Math.min(num(r.after, 0), now + GAP_DAYS * DAY),
    done: r.done === true
  };
}

export function published(gecko = false) {
  return gecko ? AMO_SLUG.length > 0 : STORE_ID.length > 0;
}

export function shouldPrompt(r, storeReady = published(), now = Date.now()) {
  if (!storeReady || r.done || num(r.asks, 0) >= MAX_ASKS) return false;
  return num(r.runs, 0) >= FIRST_RUNS && num(r.first, now) <= now - FIRST_DAYS * DAY && num(r.after, 0) <= now;
}

export function asked(r, now = Date.now()) {
  return { ...r, asks: num(r.asks, 0) + 1, after: now + GAP_DAYS * DAY };
}

export function quiet(r, now = Date.now(), days = QUIET_DAYS) {
  return { ...r, after: Math.max(num(r.after, 0), now + days * DAY) };
}

export function never(r) {
  return { ...r, done: true };
}

export function rated(r) {
  return { ...r, done: true };
}

export function reviewsUrl(gecko = false) {
  if (!published(gecko)) return '';
  return gecko
    ? 'https://addons.mozilla.org/firefox/addon/' + AMO_SLUG + '/reviews/'
    : 'https://chromewebstore.google.com/detail/' + STORE_ID + '/reviews';
}

export async function getRate(store) {
  const obj = await store.get('wikiweigherRate');
  return { ...RATE_DEFAULTS, ...(obj?.wikiweigherRate || {}) };
}

export async function setRate(r, store) {
  await store.set({ wikiweigherRate: r });
  return r;
}
