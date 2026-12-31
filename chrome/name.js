// Reads the signed-in name from YouTube, for the mugshot page that opens when Airlock is removed.
// YouTube does not document this address, so any surprise just leaves the page saying "You".
(async () => {
  if (chrome.extension.inIncognitoContext) return; // it shares storage with normal windows
  const response = await fetch("/getAccountSwitcherEndpoint");
  if (!response.ok) return;
  const accounts = [];
  // The reply starts with )]}' to stop other sites reading it.
  JSON.parse((await response.text()).replace(/^\)\]\}'/, ""), (key, value) => {
    if (value?.accountName) accounts.push(value);
    return value;
  });
  const { accountName } = accounts.find((account) => account.isSelected) ?? accounts[0] ?? {};
  const name = accountName?.simpleText ?? accountName?.runs?.map((run) => run.text).join("") ?? "";
  await chrome.runtime.sendMessage({ name });
})().catch(() => {});
