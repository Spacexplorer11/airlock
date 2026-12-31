// Asks for typed consent before each round of YouTube Shorts, and refuses at night.
(() => {
  const { sentences, paragraphs, suggestions } = globalThis.airlockMessages;
  const ROUND = 5; // Shorts per consent
  const WAIT_FROM = 2; // rounds already watched today before a wait is added
  const WAIT = 60; // seconds
  const NIGHT_STARTS = 22;
  const NIGHT_ENDS = 6;

  let allowedShort = null; // ID of the Short that may play now
  let attempts = 0; // times the cursor went for the extension buttons
  let lastAttempt = 0;
  let gate = null; // { kind, rounds, host, dialog, focus }
  let unsaved = null; // today's count when YouTube's storage is blocked or full

  const currentShort = () => location.pathname.match(/^\/shorts\/([^/]+)/)?.[1] ?? null;
  const isNight = () => {
    const hour = new Date().getHours();
    return hour >= NIGHT_STARTS || hour < NIGHT_ENDS;
  };

  // Today's count is kept in YouTube's own storage, so leaving Shorts does not reset it.
  function today() {
    const date = new Date().toDateString();
    let saved = unsaved;
    try {
      saved ??= JSON.parse(localStorage.getItem("airlock"));
    } catch {} // blocked or unreadable, so start again
    // seen lists the Shorts already counted, which can be watched again.
    const fresh = { date, rounds: 0, left: 0, seen: [] };
    return saved?.date === date ? { ...fresh, ...saved } : fresh;
  }
  function save(state) {
    try {
      localStorage.setItem("airlock", JSON.stringify(state));
      unsaved = null;
    } catch {
      unsaved = state;
    }
  }

  function update() {
    const short = currentShort();
    if (!short) {
      allowedShort = null;
      closeGate();
      return;
    }
    if (isNight()) {
      allowedShort = null;
      showGate("night");
    } else if (short !== allowedShort) {
      allowedShort = null;
      const state = today();
      const isSeen = state.seen.includes(short);
      if (!isSeen && state.left <= 0) {
        showGate("consent", state.rounds);
      } else if (document.hidden) {
        pauseVideos(); // a background tab waits until you look at it
      } else {
        if (!isSeen) save({ ...state, left: state.left - 1, seen: [...state.seen, short] });
        allow(short);
      }
    }
    if (!gate) return;
    pauseVideos();
    // YouTube moves focus to its player while it loads.
    if (document.hasFocus() && document.activeElement !== gate.host) gate.focus();
  }

  function allow(short) {
    allowedShort = short;
    closeGate();
    for (const video of document.querySelectorAll("ytd-shorts video, #shorts-player video, ytm-shorts video")) {
      if (video.currentTime >= video.duration - 1) video.currentTime = 0;
      video.play().catch(() => {});
    }
  }

  function consent() {
    const state = today();
    save({ ...state, rounds: state.rounds + 1, left: ROUND });
    update();
  }

  function pauseVideos() {
    for (const video of document.querySelectorAll("video")) video.pause();
  }

  function showGate(kind, rounds = 0) {
    if (gate?.kind === kind && gate.rounds === rounds && gate.host.isConnected && gate.dialog.open) return;
    closeGate();
    const host = document.createElement("airlock-gate");
    const root = host.attachShadow({ mode: "closed" });
    root.append(style(), kind === "night" ? nightDialog() : consentDialog(rounds));
    document.documentElement.append(host);
    const dialog = root.querySelector("dialog");
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    // Keep typing away from YouTube's keyboard shortcuts.
    for (const type of ["keydown", "keypress", "keyup"]) {
      host.addEventListener(type, (event) => event.stopPropagation());
    }
    dialog.showModal();
    gate = { kind, rounds, host, dialog, focus: () => root.querySelector("textarea, button").focus() };
    pauseVideos();
  }

  function closeGate() {
    gate?.host.remove();
    gate = null;
  }

  const pick = (list, count) => [...list].sort(() => Math.random() - 0.5).slice(0, count);

  function consentDialog(rounds) {
    const [phrase] = pick(rounds ? paragraphs : sentences, 1);
    let wait = rounds >= WAIT_FROM ? WAIT : 0;
    const dialog = document.createElement("dialog");
    const title = element(
      "h1",
      rounds ? `That's ${rounds * ROUND} Shorts today. Still want more?` : "Are you sure you wish to watch short form content?",
    );
    const ideas = element("section");
    const list = element("ul");
    list.append(...pick(suggestions, 3).map((idea) => element("li", idea)));
    ideas.append(element("h2", "You could do this instead:"), list);
    const label = element("label", `For ${ROUND} Shorts, type:`);
    const quote = element("p", phrase);
    const input = document.createElement("textarea");
    input.id = "phrase";
    input.rows = Math.max(3, Math.ceil(phrase.length / 80));
    input.autofocus = true;
    input.spellcheck = false;
    input.setAttribute("autocorrect", "off");
    input.setAttribute("autocapitalize", "off");
    label.htmlFor = input.id;
    const watch = element("button", `Watch ${ROUND}`);
    watch.disabled = true;

    const typed = () => input.value.trimStart().replace(/\s+/g, " ");
    const matches = () => typed().trimEnd() === phrase;
    function submit() {
      if (!matches() || input.readOnly) return;
      if (!wait) return consent();
      input.readOnly = true; // keeps focus here, away from Leave Shorts
      watch.disabled = true;
      watch.textContent = `Wait ${wait}s`;
      const timer = setInterval(() => {
        if (!dialog.isConnected) return clearInterval(timer);
        wait -= 1;
        watch.textContent = `Wait ${wait}s`;
        if (wait > 0) return;
        clearInterval(timer);
        consent();
      }, 1000);
    }
    input.addEventListener("input", () => {
      watch.disabled = !matches();
      input.classList.toggle("wrong", !phrase.startsWith(typed()) && !matches());
    });
    for (const type of ["paste", "drop"]) input.addEventListener(type, (event) => event.preventDefault());
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
    watch.addEventListener("click", submit);

    const buttons = element("div");
    buttons.append(leaveButton(), watch);
    dialog.append(title, ideas, label, quote, input, buttons);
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
        box-sizing: border-box; width: min(760px, calc(100vw - 32px)); max-height: calc(100vh - 32px);
        overflow: auto; padding: 24px; border: 0; border-radius: 16px;
        background: #fff; color: #111; font: 16px/1.5 -apple-system, system-ui, sans-serif;
      }
      dialog::backdrop { background: #000; }
      h1 { margin: 0 0 12px; font-size: 22px; line-height: 1.25; }
      section { margin: 0 0 14px; padding: 10px 16px; border-radius: 10px; background: #e8f1fd; }
      h2 { margin: 0 0 6px; font-size: 16px; }
      ul { margin: 0; padding-left: 20px; }
      p { margin: 4px 0 12px; font-weight: 600; user-select: none; -webkit-user-select: none; }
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
        section { background: #1f2f45; }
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

  // Heading for the extension buttons, above the top of the page, while the pop-up is up. Chrome
  // keeps them on the right. Safari can have them anywhere in its toolbar.
  const isSafari = !navigator.userAgent.includes("Chrome");
  const onMouse = ({ type, clientX, clientY, movementY, relatedTarget }) => {
    const isNearTop = type === "mousemove" && clientY < 30 && movementY < 0;
    // A fast cursor can be last seen well below the top edge.
    const isLeaving = type === "mouseout" && !relatedTarget && clientY < innerHeight / 2;
    const across = clientX / innerWidth;
    const nearButtons = isSafari || across > 0.6;
    if (!gate || !(isNearTop || isLeaving) || !nearButtons || Date.now() - lastAttempt < 1000) return;
    lastAttempt = Date.now();
    attempts += 1;
    const { availLeft: left = 0, availTop: top = 0, availWidth: width, availHeight: height } = window.screen;
    const caught = { attempt: attempts, screen: { left, top, width, height } };
    chrome.runtime.sendMessage({ caught }).catch(() => {});
  };
  for (const type of ["mousemove", "mouseout"]) document.addEventListener(type, onMouse, true);
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message.isPopUpOpen) reply(Boolean(gate));
  });

  for (const type of ["yt-navigate-start", "yt-navigate-finish", "popstate", "DOMContentLoaded"]) {
    window.addEventListener(type, update, true);
  }
  // YouTube changes the address without an event when you scroll to the next Short.
  setInterval(update, 150);
  update();
})();
