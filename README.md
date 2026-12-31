<img src="Icon.svg" width="96" alt="">

# Airlock

Airlock gets in the way of YouTube Shorts, and makes you rest while your code compiles.

> **This project is unmaintained.** I built it for myself with [Amp](https://ampcode.com) and published it in case it helps you. I don't plan to fix issues or review pull requests. Fork it and make it yours.

It has three parts. Use any of them on their own.

| Part | What it does | Needs |
| --- | --- | --- |
| [Mac app and Safari extension](#mac-app-and-safari-extension) | Shorts pop-up, breaks during builds, no breaks during chess | Apple silicon Mac, macOS 27, Xcode. [LookAway](https://lookaway.com) 2.4.6 or later for the breaks |
| [Chrome extension](#chrome-extension) | Shorts pop-up only, plus a wait before you can switch it off | Chrome, including on a Chromebook |
| [DNS server](#dns-server) | Logs YouTube use and blocks all of YouTube at night, for every device you point at it | An always-on Linux machine with Docker, such as a Raspberry Pi. Docker Engine 28 or later |

![The pop-up suggests three other things to do and asks you to type a paragraph for 5 more Shorts](docs/shorts.png)

- **Shorts:** you type a sentence to watch 5 Shorts. The next 5 that day cost a whole paragraph, and every 5 after that a paragraph and a 60 second wait. The pop-up also suggests three other things to do. Pasting is blocked. From 22:00 to 06:00 the answer is just "no." Move the cursor towards the extension buttons while the pop-up is up, and "What you doin?" windows open, one more each time, up to five. The front one covers the buttons, and closing a window without answering it opens them again.
- **Builds:** switch away from an app that is still compiling, testing or installing, and a LookAway break starts. It ends when the job does, or after 30 minutes. If you skip it, it comes back. Commands run by [coding agents](#add-a-coding-agent), such as Amp, Claude Code and Codex, don't start one.
- **Chess:** breaks wait until your timed chess.com game is over. LookAway then resumes, even if you had paused it yourself.

## Mac app and Safari extension

1. For a signature Safari accepts permanently, open Xcode > Settings > Accounts, add your Apple ID, then choose Manage Certificates > + > Apple Development.
2. Open LookAway, then install Airlock with Homebrew:

   ```sh
   brew tap spacexplorer11/airlock https://github.com/Spacexplorer11/airlock
   brew install spacexplorer11/airlock/airlock
   airlock-install
   ```

   `airlock-install` builds the app on your Mac and puts it in Applications. Run it again after each `brew upgrade`.

   Or build it without Homebrew:

   ```sh
   git clone https://github.com/Spacexplorer11/airlock.git
   cd airlock
   ./build.sh
   cp -R build/Airlock.app /Applications/
   open /Applications/Airlock.app
   ```

3. Allow Airlock to control LookAway when macOS asks. It needs no other permission.
4. In Safari > Settings > Extensions, turn on Airlock and allow it on youtube.com and chess.com.

Without a certificate, the build still works, but Safari does not load the extension until you allow it: in Safari > Settings > Advanced, turn on **Show features for web developers**, then tick **Allow unsigned extensions** in the Developer tab. Safari forgets this when it quits.

Airlock lives in the menu bar as an hourglass, or a pawn during a chess game, and opens at login. It writes why each break started to `~/Library/Logs/Airlock.log`. Those entries include the commands you ran, so read the file before sharing it.

To remove it, quit it from the menu bar and delete `/Applications/Airlock.app`, `~/Library/Logs/Airlock.log` and `~/Library/Logs/Airlock.old.log`. If you used Homebrew, also run `brew uninstall airlock` and `brew untap spacexplorer11/airlock`.

## Chrome extension

1. Download [airlock-chrome.zip](https://github.com/Spacexplorer11/airlock/releases/latest/download/airlock-chrome.zip) and unzip it somewhere you will keep it. You can also build it with `./chrome/build.sh`.
2. Open `chrome://extensions` and turn on Developer mode.
3. Click **Load unpacked** and choose the unzipped folder.
4. Within 5 minutes, open Airlock's Details and turn on **Allow in Incognito**. After that the page locks.
5. If Airlock's icon is on the toolbar, right-click it and choose **Unpin**. Removing it then takes a trip through the puzzle-piece menu.

![Opening the extensions page asks for a sentence and a 10 minute wait](docs/chrome-lock.png)

To open `chrome://extensions` again, you type a sentence and wait 10 minutes. This slows you down but cannot stop you: right-clicking Airlock in the toolbar or the puzzle-piece menu can still remove it, and guest mode does not have it. That right-click menu does start with six other things you could do, and removing Airlock opens [your mugshot](https://spacexplorer11.github.io/airlock/removed.html). Put Airlock back while that page is open and the charges are dropped.

Chrome warns that Airlock can read your browsing history. It uses that only to notice the extensions page and an open mugshot page. It also asks YouTube for the name you are signed in with, keeps it in your browser and puts it on the mugshot. The mugshot page is hosted on GitHub Pages and works out your device, time and time zone in your browser. Your name goes after the `#` in its address, which browsers do not send, so GitHub never receives it.

## DNS server

A browser extension is easy to switch off, so this blocks YouTube on the network instead. It is [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome), an alternative to Pi-hole with a scheduled YouTube block built in.

1. Check that `docker version` says 28 or later. Older versions let other devices on your network open the admin page, which has no login.
2. Give the machine a fixed address in your router. Then, on that machine:

   ```sh
   git clone https://github.com/Spacexplorer11/airlock.git
   cd airlock/dns
   cp .env.example .env
   ```

3. Edit `.env`: set `LAN_IP` to the machine's address and `TZ` to your time zone.
4. Start it:

   ```sh
   docker compose up -d --build
   ```

5. Set your devices' DNS to that address, **as the only server**. With a second one in the list, devices can get round the block. On a Mac:

   ```sh
   sudo networksetup -setdnsservers Wi-Fi 192.168.1.50
   ```

**If this machine is off, devices using it can't load websites.** To undo the Mac setting, run the same command with `empty` in place of the address.

YouTube is blocked from 22:00 to 06:00. In the `dns` folder:

```sh
docker compose exec dns youtube-block usage               # estimated time per day and device
docker compose exec dns youtube-block hours 23:00 07:00   # change the hours
```

After changing `TZ` in `.env`, run `docker compose up -d`, then set the hours again. That moves the block to the new time zone.

- **Usage is an estimate** based on lookups of YouTube's video servers.
- **It logs every site each device looks up**, for 90 days. Tell the people you share the network with.
- **The web page has no login**, so it opens only on the machine itself, at `http://localhost:8053`. From another computer, run `ssh -L 8053:localhost:8053 you@192.168.1.50` first.
- **Do not make port 53 reachable from the internet.**
- **Ways round it remain:** changing the device's DNS, an IPv6 DNS server from your router, a VPN, or mobile data. Common DNS over HTTPS servers and iCloud Private Relay are blocked.

To remove it, put your devices' DNS back first, then run `docker compose down -v`. That deletes the log too.

## Add a coding agent

Airlock already ignores Aider, Amp, Claude Code, Codex, Copilot, Cursor, Gemini, Goose and OpenCode. To add another, use the command you type to start it:

```sh
defaults write singh.akaalroop.airlock agents -array-add my-agent
```

It works straight away and survives updates. To see what you added, run `defaults read singh.akaalroop.airlock agents`. To clear it, run `defaults delete singh.akaalroop.airlock agents`.

A job the agent leaves running after its own shell has exited can still start a break.

## Make it yours

- **Messages and suggestions:** [`messages.js`](Extension/Resources/messages.js), for both browsers.
- **Mugshot page:** [`removed.html`](docs/removed.html). In a fork, turn on GitHub Pages for the `docs` folder and change `REMOVED_PAGE` in [`background.js`](chrome/background.js).
- **Shorts per round, the wait and the night hours:** the top of [`shorts.js`](Extension/Resources/shorts.js).
- **What counts as a build:** the lists in [`Jobs.swift`](Sources/Jobs.swift).
- **How it works, and what to check when it breaks:** [NOTES.md](NOTES.md).

## What has been tested

The Shorts pop-up and its 22:00 cutoff were tested on real YouTube in Safari and Chromium. Rounds of 5 were tested on real YouTube in Safari, and on a stand-in page in Chromium. Breaks were tested with real builds and a real chess.com game on one Mac, and the DNS server on a Raspberry Pi 5. **Not tested:** rounds of 5 on real YouTube in Chrome, the "What you doin?" windows against a real right-click menu, how the suggestions look in Chrome's right-click menu, builds started from the Xcode window, and Chrome on a Chromebook.

## License

[AGPL-3.0](LICENSE). Airlock is not affiliated with LookAway, YouTube, Chess.com or AdGuard.
