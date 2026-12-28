// Opens "What you doin?" windows when shorts.js sees the cursor heading for the extension buttons.
const CAUGHT_LIMIT = 5;
const CAUGHT_SIZE = { width: 460, height: 340 };

async function openCaught({ attempt, screen }, tabId) {
  // Replace the last batch, so there are never more than CAUGHT_LIMIT windows.
  const channel = new BroadcastChannel("airlock-caught");
  channel.postMessage("close");
  channel.close();
  const room = { x: Math.max(0, screen.width - CAUGHT_SIZE.width), y: Math.max(0, screen.height - CAUGHT_SIZE.height) };
  const count = Math.min(attempt, CAUGHT_LIMIT);
  for (let i = 0; i < count; i++) {
    // The last window opens in front, over the buttons. The others are scattered behind it.
    const isLast = i === count - 1;
    const place = {
      left: Math.round(screen.left + (isLast ? room.x * screen.side : room.x * Math.random())),
      top: Math.round(screen.top + (isLast ? 0 : room.y * Math.random())),
    };
    const window = {
      url: chrome.runtime.getURL(`caught.html?level=${attempt - count + i + 1}&tab=${tabId}`),
      type: "popup",
      focused: true,
      ...CAUGHT_SIZE,
    };
    // Browsers refuse a place they consider off the screen, so let them choose one instead.
    await chrome.windows.create({ ...window, ...place }).catch(() => chrome.windows.create(window));
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.caught) openCaught(message.caught, sender.tab.id);
});
