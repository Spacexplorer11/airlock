const LINES = [
  ["What you doin?", "That cursor was heading somewhere suspicious."],
  ["Hey. HEY.", "Step away from the extension buttons. Slowly."],
  ["I SAW THAT", "You asked for help with Shorts. This is the help."],
  ["PUT THE MOUSE DOWN", "There are more of these windows. There are so many more."],
  ["WE CAN DO THIS ALL DAY", "I am a browser extension. I have nowhere else to be."],
];

const params = new URLSearchParams(location.search);
const level = Math.min(Number(params.get("level")) || 1, LINES.length);
const [title, text] = LINES[level - 1];
document.title = title;
document.querySelector("h1").textContent = title;
document.querySelector("p").textContent = text;
document.body.classList.toggle("berserk", level >= 3);

// Every open window listens, so one click closes them all.
const channel = new BroadcastChannel("airlock-caught");
let answered = false;
async function close() {
  answered = true;
  await chrome.tabs.remove((await chrome.tabs.getCurrent()).id);
}
channel.addEventListener("message", close);

// Closing a window without choosing a button opens the windows again.
window.addEventListener("pagehide", () => {
  if (answered) return;
  const { availLeft: left = 0, availTop: top = 0, availWidth: width, availHeight: height } = window.screen;
  const [attempt, tab] = ["attempt", "tab"].map((name) => Number(params.get(name)));
  chrome.runtime.sendMessage({ caught: { attempt, tab, screen: { left, top, width, height } } }).catch(() => {});
});

async function finish() {
  channel.postMessage("close");
  await close();
}
document.getElementById("stay").addEventListener("click", finish);
document.getElementById("leave").addEventListener("click", async () => {
  // The Shorts tab may be gone already.
  await chrome.tabs.update(Number(params.get("tab")), { url: "https://www.youtube.com/" }).catch(() => {});
  await finish();
});
