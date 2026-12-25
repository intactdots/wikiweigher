import { STYLES } from './styles.js';
import { buildCard } from './card.js';
import { buildModel } from '../core/model.js';

const ARTICLE = [
  ['ja', 6956, 116], ['en', 1441, 23], ['pa', 1177, 13], ['de', 344, 16], ['ko', 720, 4],
  ['hi', 602, 4], ['uk', 498, 8], ['my', 697, 3], ['hu', 663, 2], ['ka', 392, 5], ['te', 347, 5]
];

export function drawSample(host, { state = 'ready', current = 'en', uiLang = 'en', minimized = false, settings }) {
  const model = buildModel({
    state, current, uiLang, settings, total: 50, minimized,
    langs: state === 'loading' ? [] : ARTICLE.map(([lang, , , badge]) => ({ lang, badge })),
    sizes: Object.fromEntries(ARTICLE.map(([lang, words]) => [lang, words])),
    exact: state === 'ready' ? Object.fromEntries(ARTICLE.map(([lang, words, refs]) => [lang, { words, refs }])) : {}
  });
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${STYLES}</style>`;
  root.append(buildCard(document, model));
}
