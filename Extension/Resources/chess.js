// Tells Airlock while a timed chess.com game is running, so breaks wait for it to end.
(() => {
  // A running clock changes at least once a second. The slack covers lag between moves.
  const STOPPED_AFTER = 8000;
  const REPEAT_EVERY = 5000;

  let lastClocks = [];
  let lastLook = 0;
  let lastTick = 0;
  let lastSent = 0;
  let isPlaying = false;

  function send(playing) {
    isPlaying = playing;
    lastSent = Date.now();
    browser.runtime.sendMessage({ chess: playing ? "playing" : "finished" }).catch(() => {});
  }

  // "9:58", "0:09.8" or "1:00:00" in seconds.
  function seconds(text) {
    const time = text.match(/\d+(:\d\d)+(\.\d+)?/)?.[0];
    return time ? time.split(":").reduce((total, part) => total * 60 + Number(part), 0) : NaN;
  }

  setInterval(() => {
    const onGamePage = /^\/(game|play)\b/.test(location.pathname);
    const clocks = onGamePage
      ? [...document.querySelectorAll(".clock-component")].map((clock) => seconds(clock.textContent))
      : [];
    // A running clock drops by about the time since the last look. Clicking through an old game's
    // moves changes the clocks too, but mostly by other amounts.
    const now = Date.now();
    const mostDrop = (now - lastLook) / 1000 + 1.5;
    const isTicking = clocks.some((left, i) => lastClocks[i] - left > 0 && lastClocks[i] - left <= mostDrop);
    if (isTicking) lastTick = now;
    lastClocks = clocks;
    lastLook = now;

    const playing = clocks.length > 0 && now - lastTick < STOPPED_AFTER;
    if (playing ? !isPlaying || Date.now() - lastSent > REPEAT_EVERY : isPlaying) send(playing);
  }, 500);

  window.addEventListener("pagehide", () => {
    if (isPlaying) send(false);
  });
})();
