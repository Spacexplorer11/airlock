importScripts("caught.js", "messages.js");

// Puts things to do instead above "Remove from Chrome" in the icon's right-click menu. Chrome shows
// 6 at most. They change each time this script starts, and choosing one only closes the menu.
chrome.contextMenus.removeAll(() => {
  const nudges = [...airlockMessages.suggestions].sort(() => Math.random() - 0.5);
  nudges.slice(0, chrome.contextMenus.ACTION_MENU_TOP_LEVEL_LIMIT).forEach((title, i) => {
    chrome.contextMenus.create({ id: `nudge-${i}`, title, contexts: ["action"] });
  });
});

// Chrome opens this page when Airlock is removed. It is docs/removed.html, on GitHub Pages.
const REMOVED_PAGE = "https://spacexplorer11.github.io/airlock/removed.html";
async function setRemovedPage() {
  const { name } = await chrome.storage.local.get("name");
  // Browsers keep what follows # to themselves, so GitHub never receives the name.
  const hash = name ? `#name=${encodeURIComponent([...name].slice(0, 40).join(""))}` : "";
  await chrome.runtime.setUninstallURL(REMOVED_PAGE + hash);
}
setRemovedPage();
chrome.runtime.onMessage.addListener(async (message) => {
  if (message.name === undefined) return; // from name.js, and empty when signed out
  await chrome.storage.local.set({ name: message.name });
  await setRemovedPage();
});

// Puts lock.html in front of Chrome's extensions page, where Airlock can be switched off.
const OPEN_FOR = 5 * 60 * 1000;

async function check(tab) {
  if (!tab.url?.startsWith("chrome://extensions")) return;
  const { opensAt = Infinity } = await chrome.storage.local.get("opensAt");
  const now = Date.now();
  if (now >= opensAt && now < opensAt + OPEN_FOR) return;
  await chrome.tabs.update(tab.id, { url: chrome.runtime.getURL("lock.html") });
}

chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.url || change.status) check(tab);
});
chrome.tabs.onActivated.addListener(async ({ tabId }) => check(await chrome.tabs.get(tabId)));

// Catches a page opened before this script was running, or left open after its 5 minutes.
async function sweep() {
  for (const tab of await chrome.tabs.query({})) await check(tab);
}
const startSweeping = () => chrome.alarms.create("sweep", { periodInMinutes: 0.5 });

chrome.alarms.onAlarm.addListener(sweep);
chrome.runtime.onStartup.addListener(startSweeping);
// Runs whenever this script starts, after onInstalled below has had time to save.
setTimeout(sweep, 1000);
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  // Leaves the page open for a moment to finish setting up.
  if (reason === "install") await chrome.storage.local.set({ opensAt: Date.now() });
  startSweeping();
  // Tells a removed page that is still open that Airlock is back.
  for (const tab of await chrome.tabs.query({})) {
    if (tab.url?.startsWith(REMOVED_PAGE)) chrome.tabs.update(tab.id, { url: `${REMOVED_PAGE}#back` });
  }
});
