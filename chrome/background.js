importScripts("caught.js");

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
});
