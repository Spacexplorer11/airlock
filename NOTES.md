# Notes for changing Airlock

## Where things are

- `Sources/Jobs.swift` decides what counts as a running job. Add tool names here.
- `Sources/Watcher.swift` starts, restores and ends the breaks.
- `Sources/Log.swift` writes `~/Library/Logs/Airlock.log`.
- `Sources/LookAway.swift` holds every AppleScript command sent to LookAway.
- `Sources/ChessPause.swift` pauses and resumes LookAway around a game.
- `Extension/Resources/shorts.js` has the Safari phrases, the night hours and the pop-up.
- `Extension/Resources/caught.js` opens the "What you doin?" windows when `shorts.js` sees the cursor leave through the top of the page near the extension buttons. `caught-page.js` has their messages. Pages cannot see the cursor on the toolbar itself, so this is a guess from where it left.
- `Extension/Resources/chess.js` watches the clock. It reaches the app through `background.js`, `Extension/Handler.swift` and a distributed notification named `singh.akaalroop.airlock.chess`.
- `Icon.svg` is the icon source. `Airlock.icns` and `Extension/Resources/icon-*.png` are rendered from it; the extension ones are cropped to the rounded square (`viewBox="100 100 824 824"`). `build.sh` only copies them.
- `chrome/build.sh` copies `shorts.js`, the `caught` files and two icons from `Extension/Resources`, so a change there reaches both browsers. It makes two downloads that differ only in their messages, `phrases-normal.js` and `phrases-long.js`.
- `Formula/airlock.rb` is the Homebrew formula. It only installs the source and `airlock-install`, which builds outside Homebrew's sandbox because the sandbox hides signing certificates. After tagging a release, update its `tag` and `revision`.
- `dns/entrypoint.sh` writes the starting config on the first run. After that, AdGuard Home owns the copy in the `conf` volume.

## Change and reinstall

    ./build.sh
    pkill -x Airlock; rm -rf /Applications/Airlock.app
    cp -R build/Airlock.app /Applications/ && open /Applications/Airlock.app

With an Apple Development certificate, macOS keeps the app's permission between builds.

## Decisions to keep

- A job in the app you switch **to** never starts a break, so checking on a build is fine.
- A dev server counts as finished once anything in its process group listens on a TCP port. That is why `bun dev --open` does not start a break. The 0.4 second wait after an app switch protects the same case.
- node, bun and python scripts count only in the foreground of a terminal, and only for 30 minutes. Editors and agents keep many of them running in the background.
- `xcodebuild -find`, `-version` and other lookups are not builds. Apple's `git` runs `xcodebuild -find git` after every restart, which once started a break at login.
- LookAway can leave an invisible full-screen window up with no break showing. Airlock ignores windows that were there before its break started, and uses focus to spot LookAway's own breaks.
- A job with a coding agent among its parents never starts a break. `knownAgents` in `Jobs.swift` lists the built-in ones, and the user's own come from the `agents` default (see the README). A job that outlives its agent, such as one started with `nohup`, has lost that link and still counts.
- Routine updating never starts a break, and neither does anything it launches: `brew update`, `brew upgrade`, `brew cleanup`, `cargo install-update` and `npm install -g npm@latest`. `isUpkeep` in `Jobs.swift` lists them. Other installs, such as `brew install`, still start breaks.
- Programs that read single keys, such as amp or vim, are recognised by their terminal mode and ignored.
- LookAway has no command to end a break, so Airlock sends `stop lookaway` then `start lookaway`. This may reset LookAway's normal countdown.
- Airlock asks for one permission, Automation access to LookAway. Avoid System Events and Accessibility, which would add more.

## Chrome lock

`background.js` sends `chrome://extensions` to `lock.html`, which asks for a sentence and a 10 minute wait, then leaves the page open for 5 minutes. The page is also open for 5 minutes after installing.

To make the extension impossible to remove, sign in to Chrome with a managed Google account and set the extension to "Force install" in the Google Admin console. That needs a domain name and the extension hosted somewhere, such as the Chrome Web Store.

## When something goes wrong

- **Why did I get a break?** Read `~/Library/Logs/Airlock.log`. Each break Airlock starts has the command, what launched it, the app it ran in and the app you switched to. A break with no entry is LookAway's own. At 1 MB the file moves to `Airlock.old.log`.
- **No breaks during builds:** check that LookAway and Airlock are running, then System Settings > Privacy & Security > Automation > Airlock > LookAway. Errors appear in `~/Library/Logs/Airlock.log`.
- **A break will not go away:** it ends after 30 minutes at most. To stop it now, run `pkill -x Airlock` over SSH or from an agent, then `osascript -e 'tell application "LookAway" to stop lookaway' -e 'tell application "LookAway" to start lookaway'`.
- **A tool starts breaks when it should not, or never does:** change the lists in `Jobs.swift`.
- **LookAway stays paused:** run `osascript -e 'tell application "LookAway" to resume'`.
- **No pop-up on Shorts:** check Safari > Settings > Extensions > Airlock, and that it may run on youtube.com.
- **Breaks still land during chess:** check that Airlock may run on chess.com in the same place. Then check that the clocks still have the class `clock-component`.
- **YouTube changed its page:** `shorts.js` relies on `/shorts/ID` addresses and `#navigation-button-down button`.
