import { fetchJson as defaultFetch } from './api.js';
import { hostOf } from './articleContext.js';

export function langlinksUrl(lang, title, uiLang) {
  return `https://${hostOf(lang)}/w/api.php?action=query&prop=langlinks&llprop=url|langname|autonym&llinlanguagecode=${uiLang}&meta=languageinfo&liprop=name|autonym&licode=${lang}&uselang=${uiLang}&lllimit=500&redirects=1&converttitles=1&format=json&maxlag=5&origin=*&titles=${encodeURIComponent(title)}`;
}

export async function getLanguages(lang, title, deps = {}) {
  const fetchJson = deps.fetchJson || defaultFetch;
  const j = await fetchJson(langlinksUrl(lang, title, deps.uiLang || 'en'));
  if (!j) return null;
  const pages = j?.query?.pages || {};
  const page = Object.values(pages)[0];
  const own = j?.query?.languageinfo?.[lang];
  const out = [{ lang, title: page?.title || title, site: hostOf(lang), name: own?.name, own: own?.autonym }];
  for (const ll of page?.langlinks || []) {
    let site = hostOf(ll.lang);
    if (ll.url) {
      try {
        const host = new URL(ll.url).host;
        if (host.endsWith('.wikipedia.org')) site = host;
      } catch {}
    }
    out.push({ lang: ll.lang, title: ll['*'], site, name: ll.langname, own: ll.autonym });
  }
  return out;
}
