// Tells Airlock while a timed chess.com game is running, so breaks wait for it to end.
(() => {
  // A running clock changes at least once a second. The slack covers lag between moves.
  const STOPPED_AFTER = 8000;
  const REPEAT_EVERY = 5000;

  let lastText = "";
  let lastTick = 0;
  let lastSent = 0;
  let isPlaying = false;

  function send(playing) {
    isPlaying = playing;
    lastSent = Date.now();
    browser.runtime.sendMessage({ chess: playing ? "playing" : "finished" }).catch(() => {});
  }

  setInterval(() => {
    const onGamePage = /^\/(game|play)\b/.test(location.pathname);
    const text = onGamePage
      ? [...document.querySelectorAll(".clock-component")].map((clock) => clock.textContent.trim()).join("|")
      : "";
    if (text && lastText && text !== lastText) lastTick = Date.now();
    lastText = text;

    const playing = text !== "" && Date.now() - lastTick < STOPPED_AFTER;
    if (playing ? !isPlaying || Date.now() - lastSent > REPEAT_EVERY : isPlaying) send(playing);
  }, 500);

  window.addEventListener("pagehide", () => {
    if (isPlaying) send(false);
  });
})();
