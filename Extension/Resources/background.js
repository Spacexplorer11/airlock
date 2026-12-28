// Only extension pages may talk to the app, so this passes on what chess.js sees.
browser.runtime.onMessage.addListener((message) => {
  if (message.chess) return browser.runtime.sendNativeMessage("singh.akaalroop.airlock", message);
});
