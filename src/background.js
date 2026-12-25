import { getSettings, setSettings } from './settings/settings.js';
import { setStore, setKey, install } from './core/debug.js';
import { ext as chrome } from './core/ext.js';

const store = chrome.storage.local;

setStore(store);
setKey('wikiweigherDebugSw');
install('service worker');

chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome/welcome.html') });
});

chrome.runtime.onMessage.addListener(msg => {
  if (msg?.type !== 'open-support') return;
  chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#diag') }).catch(() => {});
});

chrome.commands.onCommand.addListener(async command => {
  if (command !== 'toggle-enabled') return;
  const current = await getSettings(store);
  await setSettings({ enabled: !current.enabled }, store);
});
