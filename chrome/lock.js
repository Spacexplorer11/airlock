// Opens the extensions page only after a typed phrase and a 10 minute wait.
const PHRASE =
  "I asked for help to stop watching Shorts and I now wish to remove that help so that the algorithm can have me back";
const WAIT = 10 * 60 * 1000;
const OPEN_FOR = 5 * 60 * 1000; // same as background.js

const $ = (id) => document.getElementById(id);
const input = $("phrase");
const go = $("go");
let opensAt = null;

$("quote").textContent = PHRASE;

const typed = () => input.value.trimStart().replace(/\s+/g, " ");
const matches = () => typed().trimEnd() === PHRASE;

function render() {
  if (opensAt && Date.now() >= opensAt + OPEN_FOR) opensAt = null;
  const left = opensAt ? Math.max(0, Math.ceil((opensAt - Date.now()) / 1000)) : 0;
  $("ask").hidden = opensAt !== null;
  $("wait").hidden = opensAt === null;
  if (opensAt === null) {
    go.textContent = "Start the wait";
    go.disabled = !matches();
    return;
  }
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("wait").textContent = left
    ? `The extensions page opens in ${clock}. You can close this tab and come back.`
    : "The extensions page is open for the next few minutes.";
  go.textContent = "Open extensions";
  go.disabled = left > 0;
}

async function submit() {
  if (go.disabled) return;
  if (opensAt) {
    const tab = await chrome.tabs.getCurrent();
    chrome.tabs.update(tab.id, { url: "chrome://extensions" });
    return;
  }
  opensAt = Date.now() + WAIT;
  await chrome.storage.local.set({ opensAt });
  input.value = "";
  render();
}

input.addEventListener("input", () => {
  input.classList.toggle("wrong", !PHRASE.startsWith(typed()) && !matches());
  render();
});
for (const type of ["paste", "drop"]) input.addEventListener(type, (event) => event.preventDefault());
input.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  submit();
});
go.addEventListener("click", submit);
$("leave").addEventListener("click", async () => {
  await chrome.storage.local.remove("opensAt");
  location.assign("https://www.google.com/");
});

chrome.storage.local.get("opensAt").then((saved) => {
  opensAt = saved.opensAt ?? null;
  render();
  setInterval(render, 500);
});
