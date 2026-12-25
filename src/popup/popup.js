import { getSettings, setSettings, presetOf, PRESET_WEIGHT } from '../settings/settings.js';
import { migrate } from '../settings/migrate.js';
import { accentHex, accentInk } from '../ui/accents.js';
import { applyI18n } from '../ui/i18nDom.js';
import { getRate, setRate, rated, reviewsUrl } from '../core/rate.js';
import { ext as chrome, gecko } from '../core/ext.js';

const store = chrome.storage.local;
const enabled = document.getElementById('enabled');

function markSegs(id, key, value) {
  for (const b of document.querySelectorAll('#' + id + ' button')) {
    const on = b.dataset[key] === value;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}
function applyTheme(theme) {
  if (theme && theme !== 'auto') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
async function render() {
  const s = await getSettings(store);
  enabled.checked = s.enabled;
  markSegs('presets', 'p', presetOf(s.weight));
  markSegs('completeness', 'a', String(s.analyze || 12));
  applyTheme(s.theme);
  document.documentElement.style.setProperty('--acc', accentHex(s.accent));
  document.documentElement.style.setProperty('--on-acc', accentInk(s.accent));
}

enabled.addEventListener('change', () => setSettings({ enabled: enabled.checked }, store));
for (const b of document.querySelectorAll('#presets button')) b.addEventListener('click', async () => { await setSettings({ weight: PRESET_WEIGHT[b.dataset.p] }, store); render(); });
for (const b of document.querySelectorAll('#completeness button')) b.addEventListener('click', async () => { await setSettings({ analyze: Number(b.dataset.a) }, store); render(); });
document.getElementById('more').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });
document.getElementById('tutorial').addEventListener('click', () => { chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome/welcome.html') }); window.close(); });
document.getElementById('rate').addEventListener('click', async () => {
  await setRate(rated(await getRate(store)), store);
  chrome.tabs.create({ url: reviewsUrl(gecko) });
  window.close();
});
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.settings) render(); });

applyI18n();
migrate(store).then(render);
