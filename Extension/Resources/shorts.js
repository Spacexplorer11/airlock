// Asks for typed consent before each YouTube Short, and refuses at night.
(() => {
  // The Chrome downloads bring their own lists, in chrome/phrases-*.js.
  const PHRASES = globalThis.airlockPhrases ?? {
    first: [
      "Yes I explicitly consent to the algorithm taking control over what I wish to watch and I wish for the content to be served in a short, dopamine-inducing format",
    ],
    next: [
      "I wish to consume information provided by strangers living anywhere on the planet served by an algorithm over which I have no control",
    ],
  };
  const NIGHT_STARTS = 22;
  const NIGHT_ENDS = 6;

  let allowedShort = null; // ID of the Short that may play now
  let hasWatched = false; // a Short was allowed since entering Shorts
  let hasCredit = false; // consent given after a Short ended, for the one that follows
  let lastTime = 0;
  let lastPhrase = null;
  let attempts = 0; // times the cursor went for the extension buttons
  let lastAttempt = 0;
  let gate = null; // { kind, host, dialog, focus }

  const currentShort = () => location.pathname.match(/^\/shorts\/([^/]+)/)?.[1] ?? null;
  const isNight = () => {
    const hour = new Date().getHours();
    return hour >= NIGHT_STARTS || hour < NIGHT_ENDS;
  };

  function update() {
    const short = currentShort();
    if (!short) {
      allowedShort = null;
      hasWatched = false;
      hasCredit = false;
      closeGate();
      return;
    }
    if (isNight()) {
      allowedShort = null;
      showGate("night");
    } else if (short !== allowedShort) {
      if (hasCredit) {
        hasCredit = false;
        allow(short);
      } else {
        allowedShort = null;
        showGate(hasWatched ? "next" : "first");
      }
    }
    if (!gate) return;
    pauseVideos();
    // YouTube moves focus to its player while it loads.
    if (document.hasFocus() && document.activeElement !== gate.host) gate.focus();
  }

  function allow(short) {
    allowedShort = short;
    hasWatched = true;
    lastTime = 0;
    closeGate();
    for (const video of document.querySelectorAll("ytd-shorts video, #shorts-player video, ytm-shorts video")) {
      if (video.currentTime >= video.duration - 1) video.currentTime = 0;
      video.play().catch(() => {});
    }
  }

  function consent() {
    const finishedShort = allowedShort;
    if (!finishedShort) {
      allow(currentShort());
      return;
    }
    // The Short ended, so this consent is for the next one.
    hasCredit = true;
    closeGate();
    document.querySelector("#navigation-button-down button")?.click();
    setTimeout(() => {
      if (hasCredit && currentShort() === finishedShort) {
        hasCredit = false;
        allow(finishedShort);
      }
    }, 1500);
  }

  function pauseVideos() {
    for (const video of document.querySelectorAll("video")) video.pause();
  }

  function showGate(kind) {
    if (gate?.kind === kind && gate.host.isConnected && gate.dialog.open) return;
    closeGate();
    const host = document.createElement("airlock-gate");
    const root = host.attachShadow({ mode: "closed" });
    root.append(style(), kind === "night" ? nightDialog() : consentDialog(pickPhrase(PHRASES[kind])));
    document.documentElement.append(host);
    const dialog = root.querySelector("dialog");
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    // Keep typing away from YouTube's keyboard shortcuts.
    for (const type of ["keydown", "keypress", "keyup"]) {
      host.addEventListener(type, (event) => event.stopPropagation());
    }
    dialog.showModal();
    gate = { kind, host, dialog, focus: () => root.querySelector("textarea, button").focus() };
    pauseVideos();
  }

  function closeGate() {
    gate?.host.remove();
    gate = null;
  }

  function pickPhrase(phrases) {
    const fresh = phrases.filter((phrase) => phrase !== lastPhrase);
    const choices = fresh.length ? fresh : phrases;
    lastPhrase = choices[Math.floor(Math.random() * choices.length)];
    return lastPhrase;
  }

  function consentDialog(phrase) {
    const dialog = document.createElement("dialog");
    const title = element("h1", "Are you sure you wish to watch short form content?");
    const label = element("label", "To continue, type:");
    const quote = element("p", phrase);
    const input = document.createElement("textarea");
    input.id = "phrase";
    input.rows = Math.max(4, Math.ceil(phrase.length / 50));
    input.autofocus = true;
    input.spellcheck = false;
    input.setAttribute("autocorrect", "off");
    input.setAttribute("autocapitalize", "off");
    label.htmlFor = input.id;
    const watch = element("button", "Watch it");
    watch.disabled = true;

    const typed = () => input.value.trimStart().replace(/\s+/g, " ");
    const matches = () => typed().trimEnd() === phrase;
    input.addEventListener("input", () => {
      watch.disabled = !matches();
      input.classList.toggle("wrong", !phrase.startsWith(typed()) && !matches());
    });
    for (const type of ["paste", "drop"]) input.addEventListener(type, (event) => event.preventDefault());
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (matches()) consent();
    });
    watch.addEventListener("click", consent);

    const buttons = element("div");
    buttons.append(leaveButton(), watch);
    dialog.append(title, label, quote, input, buttons);
    return dialog;
  }

  function nightDialog() {
    const dialog = document.createElement("dialog");
    dialog.className = "night";
    dialog.append(element("h1", "no."), leaveButton());
    return dialog;
  }

  function leaveButton() {
    const button = element("button", "Leave Shorts");
    button.className = "leave";
    button.addEventListener("click", () => location.assign("/"));
    return button;
  }

  function element(tag, text = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function style() {
    return element(
      "style",
      `
      :host { all: initial; }
      dialog {
        box-sizing: border-box; width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 32px);
        overflow: auto; padding: 28px; border: 0; border-radius: 16px;
        background: #fff; color: #111; font: 16px/1.5 -apple-system, system-ui, sans-serif;
      }
      dialog::backdrop { background: #000; }
      h1 { margin: 0 0 16px; font-size: 22px; line-height: 1.25; }
      p { margin: 4px 0 16px; font-weight: 600; user-select: none; -webkit-user-select: none; }
      textarea {
        box-sizing: border-box; width: 100%; padding: 12px; resize: none; border: 2px solid #999;
        border-radius: 10px; background: transparent; color: inherit; font: inherit;
      }
      textarea:focus { outline: none; border-color: #0a66d8; }
      textarea.wrong { border-color: #d3261b; }
      div { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
      button {
        padding: 10px 18px; border: 0; border-radius: 10px; background: #e4e4e7; color: #111;
        font: inherit; font-weight: 600; cursor: pointer;
      }
      button:disabled { opacity: 0.45; cursor: default; }
      button:focus-visible { outline: 3px solid #7ab4ff; outline-offset: 2px; }
      .night { background: #000; color: #fff; text-align: center; }
      .night h1 { margin: 0 0 32px; font-size: 96px; line-height: 1; }
      @media (prefers-color-scheme: dark) {
        dialog { background: #1c1c1e; color: #f5f5f7; }
        button { background: #3a3a3c; color: #f5f5f7; }
        .night { background: #000; }
      }
      button.leave { background: #0a66d8; color: #fff; }
    `,
    );
  }

  document.addEventListener(
    "play",
    (event) => {
      update();
      if (gate) event.target.pause();
    },
    true,
  );

  // Shorts loop, so the end of one is a jump from its last moments back to the start.
  document.addEventListener(
    "timeupdate",
    (event) => {
      const video = event.target;
      if (gate || hasCredit || video.paused || !allowedShort || currentShort() !== allowedShort) return;
      const { currentTime, duration } = video;
      const looped = duration > 2 && lastTime > duration - 1 && currentTime < 1;
      lastTime = currentTime;
      if (looped || currentTime >= duration - 0.3) showGate("next");
    },
    true,
  );

  // Leaving through the top of the page, near the extension buttons, while the pop-up is up. Chrome
  // keeps them on the right, Safari to the left of the address bar.
  const isSafari = !navigator.userAgent.includes("Chrome");
  const onMouseOut = ({ clientX, clientY, relatedTarget }) => {
    if (relatedTarget) return; // still on the page
    const across = clientX / innerWidth;
    const nearButtons = isSafari ? across > 0.1 && across < 0.5 : across > 0.6;
    if (!gate || clientY > 10 || !nearButtons || Date.now() - lastAttempt < 1000) return;
    lastAttempt = Date.now();
    attempts += 1;
    const { availLeft: left = 0, availTop: top = 0, availWidth: width, availHeight: height } = window.screen;
    // side is how far across the screen the front window goes, from 0 to 1.
    const caught = { attempt: attempts, screen: { left, top, width, height, side: isSafari ? 0.2 : 1 } };
    chrome.runtime.sendMessage({ caught }).catch(() => {});
  };
  document.addEventListener("mouseout", onMouseOut, true);

  for (const type of ["yt-navigate-start", "yt-navigate-finish", "popstate", "DOMContentLoaded"]) {
    window.addEventListener(type, update, true);
  }
  // YouTube changes the address without an event when you scroll to the next Short.
  setInterval(update, 150);
  update();
})();
