// Opens "What you doin?" windows when shorts.js sees the cursor heading for the extension buttons.
const CAUGHT_LIMIT = 5;
const CAUGHT_SIZE = { width: 460, height: 340 };
// Safari's extension buttons can be anywhere in its toolbar, so the front window covers all of it.
const COVERS_TOOLBAR = !navigator.userAgent.includes("Chrome");

async function openCaught({ attempt, screen }, tabId) {
  // Fails if the Shorts tab has gone, and then there is nothing left to guard.
  const browser = await chrome.windows.get((await chrome.tabs.get(tabId)).windowId);
  // Replace the last batch, so there are never more than CAUGHT_LIMIT windows.
  const channel = new BroadcastChannel("airlock-caught");
  channel.postMessage("close");
  channel.close();
  const room = { x: Math.max(0, screen.width - CAUGHT_SIZE.width), y: Math.max(0, screen.height - CAUGHT_SIZE.height) };
  const count = Math.min(attempt, CAUGHT_LIMIT);
  for (let i = 0; i < count; i++) {
    // The last window opens in front, over the buttons. The others are scattered behind it.
    const isLast = i === count - 1;
    const width = isLast && COVERS_TOOLBAR ? browser.width : CAUGHT_SIZE.width;
    const overButtons = browser.left + browser.width - width;
    const place = {
      left: Math.round(isLast ? Math.max(screen.left, overButtons) : screen.left + room.x * Math.random()),
      top: Math.round(isLast ? browser.top : screen.top + room.y * Math.random()),
    };
    const window = {
      url: chrome.runtime.getURL(`caught.html?level=${attempt - count + i + 1}&attempt=${attempt}&tab=${tabId}`),
      type: "popup",
      focused: true,
      width,
      height: CAUGHT_SIZE.height,
    };
    // Browsers refuse a place they consider off the screen, so let them choose one instead.
    const opened = await chrome.windows.create({ ...window, ...place }).catch(() => chrome.windows.create(window));
    // Asks again in case the browser opened the front window somewhere else.
    if (isLast && opened) await chrome.windows.update(opened.id, { ...place, width, height: CAUGHT_SIZE.height }).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.caught) onCaught(message.caught, sender).catch(() => {});
});

async function onCaught(caught, sender) {
  // A "What you doin?" window that was closed without an answer names the Shorts tab itself. Asking
  // the tab fails if it has gone to another site.
  if (caught.tab && !(await chrome.tabs.sendMessage(caught.tab, { isPopUpOpen: true }))) return;
  await openCaught(caught, caught.tab ?? sender.tab.id);
}
