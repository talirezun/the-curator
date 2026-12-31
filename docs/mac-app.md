# Mac App — The Curator

## Download

| Your Mac | Download |
|---|---|
| **Apple chip** (M1, M2, M3, M4 …) | **[Download The Curator for Mac with Apple chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg)** |
| **Intel chip** | **[Download The Curator for Mac with Intel chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg)** |

**Which Mac do I have?** Click the Apple menu (the apple in the top-left corner of the screen) →
**About This Mac**. *Chip: Apple M…* means an Apple chip; *Processor: Intel…* means Intel.

**The first start has a few extra screens**, because the app is not signed with a paid Apple certificate yet:
your Mac does not know it and asks first. This happens only at the first install. Updates inside the app do not ask again.

### First start, screen by screen

| Step | You see | You do |
|---|---|---|
| 1 | The downloaded file opens as a window with **The Curator** and an **Applications** folder | Drag The Curator onto Applications |
| 2 | You open The Curator from Applications. A message says that Apple could not check or verify it | Click **Done**. Do **not** click **Move to Trash** |
| 3 | Nothing opened. That is expected | Apple menu → **System Settings** → **Privacy & Security**. Scroll down to **Security** and click **Open Anyway** beside The Curator |
| 4 | A second question, because you are about to open it | Click **Open Anyway** again (some versions of macOS say **Open**) |
| 5 | Your Mac asks for a password | Type the password you use to log in to this Mac, then **OK** |
| 6 | The Curator opens in its own window, with **Setup** on the right | Done. From now on you open it like any other app |

**Some people have to do this twice.** If the first message comes back, start again at step 2.

| It looks different | What to do |
|---|---|
| There is no **Open Anyway** button | It is there for about an hour after the app was stopped. Open the app once more, click **Done**, and go straight back to **Privacy & Security** |
| **Security** shows a button **Open** first | Press it |
| You have macOS 13 or 14 | In Finder, hold **Control** and click the app → **Open** → **Open**. The table above works too. From macOS 15 on, only the table works |
| It is a work or school Mac and the button never appears | Your organization manages it. Ask the administrator to allow the app |
| *"is damaged and can't be opened"* | You have a version from v3.30.0 or earlier. Delete it and [download the newest](#download) |
| A message that the app is **malware**, and it was moved to the Trash | This is something else. Stop, and [tell us](https://github.com/talirezun/the-curator/issues) |

Continue only with a file you downloaded from the links on this page. You never need to turn a protection of your Mac off.

*The words on the buttons come from Apple's help pages (read on 16 December 2026) and can differ a little between versions of macOS. If you see
something else, please [tell us](https://github.com/talirezun/the-curator/issues).*

**From then on the app updates itself** ([§ Updating](#updating-the-packaged-app)). The download links always give you the newest version, from
version 4.1.0 on; every file of every version is on the [Releases page](https://github.com/talirezun/the-curator/releases).

---

## The two Mac shapes

There are **two** Mac shapes, both current, and this page covers both.

| | **The packaged app** (`.dmg`) | **The Dock launcher** (built by `install.sh`) |
|---|---|---|
| What you get | A real macOS application you download and drag to Applications | A compiled AppleScript applet in `~/the-curator/` that starts a Node server and opens your browser |
| Needs Node.js? | **No** — it carries its own runtime | Yes; the installer puts it there for you |
| Where the interface appears | Its own window | A browser tab at `http://localhost:3333` |
| Menu bar icon | **Optional** — off by default, switched on in Settings ([§ The menu bar icon](#the-menu-bar-icon-packaged-app-only)) | None. A browser install has no menu bar presence |
| How it updates | **In the app** — Settings → General → *Check for updates* → **Download and install** ([§ Updating](#updating-the-packaged-app)) | Settings → General → *Check for updates*, which runs `git` against the checkout |
| Install mode reported by System Check | *Packaged app* | *Source install (git checkout)* |

Which one you have is not a guess: the end of **Software update**'s ⓘ (**Settings › General**) says it, and so does
the **Install mode** row of **Every check** under System check.

**In one line, and it is the same line for both:** what you launch is a *shell*
around the same server, and neither shell owns your knowledge. That lives in a
`domains/` folder as plain markdown, which is why swapping one shell for the
other — or replacing, reinstalling or deleting either — costs you nothing.

The difference between the two is only where the server runs. The Dock launcher
starts `node src/server.js` as a detached background process and opens your
browser at a fixed `localhost:3333`. The packaged app *imports* the same
`src/server.js` into its own process — one program, no child process, and a fresh
free port chosen each launch, so it can never collide with a checkout you are
already running on 3333.

> The decisions behind the packaged app — with the reasoning, the evidence, and
> whether code exists for each — are in
> [desktop-app-decisions.md](desktop-app-decisions.md). What the shell *is*
> internally is [architecture.md § The macOS desktop shell](architecture.md#the-macos-desktop-shell-desktop).

---

## Getting the packaged app

Use the [Download](#download) buttons at the top of this page: one for a Mac
with an Apple chip ([download](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg)), one for a Mac with an Intel chip
([download](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg)). About 140 MB, because the app carries its own runtime.
Open it and drag **The Curator** onto **Applications**.

> Those links always lead to the newest release, from **v4.1.0** onward, which
> carries the two installers under these fixed names as well as under their
> versioned names (`TheCurator-<version>-arm64-AppleSilicon.dmg`,
> `TheCurator-<version>-x64-Intel.dmg`, attached to every release from
> **v3.38.0** onward). Earlier releases were named differently and some carry no
> installer at all.

**This is a first install only.** Once the app is on your computer it updates
itself — you should not need to download it again. See
[§ Updating](#updating-the-packaged-app).

**The first start is stopped by macOS, and you allow it once:** [First start, screen by screen](#first-start-screen-by-screen). The technical
reason: the app is **ad-hoc signed**. Its contents are sealed, so macOS can tell that nobody changed them, but there is no Apple developer identity
behind the seal and the app is not notarized, so macOS cannot say *who* built it. Apple Developer enrolment is in progress. Builds up to v3.30.0
had a broken signature ("is damaged"); v3.31.0 and later do not.

---

## The menu bar icon (packaged app only)

The app can put a small icon in the macOS menu bar that answers three questions without you opening the window: **what needs you**, **who is working where**, and **when your other computers and your team were last heard from**. Click it and you get one native menu, one level, one press per row: **Needs you** (Home's own rows, at most three), **Who is working where** (at most five), **Last heard from**, then **Open The Curator** and **Quit The Curator**. The icon is an empty ring when quiet; a **dot in the middle** means an agent on this computer just used The Curator (on within 1 to 2 seconds, out 30 seconds after the last call), a **small dot at the top right** means something needs you now, and both can show at once ([what the icon tells you](user-guide.md#what-the-icon-tells-you)). Point at the icon and it says which.

**It is off by default.** Turn it on in **Settings › General › Menu bar icon**; it applies at once, nothing restarts. *Hide the Dock icon while it is showing* is remembered but hides nothing yet: the macOS call that would is not safe to use untested. The browser install has no menu bar presence, and the setting says so there.

**It reads, and costs nothing while off.** It has no poll, no extra file watch and no request of its own, and only one one-shot timeout that puts the middle dot out 30 seconds after the last call. The watch that already watches the settings folder hears the usage log and updates the middle dot within 1 to 2 seconds; the menu rows are read when you open it, when you have just read Home, when an agent on this computer calls The Curator, and when the app's own check (the one that keeps your computers in step and carries a Team project) brought or sent something, at most once every 30 seconds. It never asks GitHub and never writes. **Quit** runs the same work-in-progress check as ⌘Q. A question from an agent on this computer while **Keep your computers in step** is off, and anything that is not about tasks (a failed backup), can wait until you open the menu or the app.

The menu's light or dark colours follow your system appearance, not the app's theme. The rows, their order and the words are the ones Home uses; the whole description is in **[user-guide.md § 6b](user-guide.md#6b-the-menu-bar-icon-mac-app)**, the engineering in [architecture.md § The menu bar widget](architecture.md#the-menu-bar-widget-desktoplibtray-glancejs--srcbrainglancejs).

> **If the icon does not appear.** macOS gives an app no way to find out why, so check all three: it can be pushed off the edge behind the notch on a narrow screen; a menu bar organiser such as Bartender or Ice can file it into a hidden section; and macOS has a menu bar items permission in **System Settings → Privacy & Security**.

> **Not tested.** The icon and its dots were seen in a real menu bar (v4.26.2, a copy of the packaged app on invented data); the menu was not: its rows are tested against the same reading Home uses, and the menu template without Electron. Whether macOS draws the second line under a row (it needs macOS 14.4), how the dot looks in dark appearance, and the first press right after a start are unseen.

---

## The Dock launcher (`install.sh`)

Everything from here to [§ Updating](#updating-the-packaged-app) describes the
**AppleScript Dock launcher** the one-command installer builds. It is not
deprecated and it is not going away — it is the same server, and on Windows and
Linux the browser install is the only option.

---

## How it gets built

The **installer** (`install.sh`) builds The Curator.app automatically as part of installation. You do not need to create it manually. The app is a compiled AppleScript applet that manages the Node.js server behind the scenes.

If you used the one-command installer, the app is already at `~/the-curator/The Curator.app`.

---

## How it works

The app is a "stay-open" AppleScript applet. It handles three scenarios:

### Scenario 1 — Fresh start (app is not running)

You double-click **The Curator** in your Dock or Finder.

1. The `on run` handler checks if the server is already running (via `curl`)
2. If not running, it calls `doStart()`:
   - Kills any stale process on port 3333
   - Launches Node.js using its **absolute path** (resolved at build time)
   - Polls `http://localhost:3333` every second (up to 20 attempts)
   - Once the server responds, opens your browser
3. If already running, it simply opens the browser

### Scenario 2 — Reopen (browser tab was closed)

You closed the browser tab but the server is still running in the background. You click the Dock icon.

1. The `on reopen` handler checks if the server is responding
2. If yes, opens the browser — that's it
3. If the server has stopped for any reason, it calls `doStart()` to restart it

### Scenario 3 — Update and restart

You click **Check for updates** in the **Settings** view (reached from the left rail's footer) and apply an update.

1. The frontend calls `/api/config/update` which runs `git fetch origin main` + `git reset --hard origin/main`, then `npm install`, then `bash scripts/build-app.sh` (rebuilds the .app with the current page path). It hard-resets rather than pulling because `npm install` regenerates `package-lock.json` with machine-specific diffs, which makes a plain `git pull` abort — the reasoning is in the `POST /api/config/update` docblock in `src/routes/config.js`
2. The frontend then calls `/api/restart`
3. The server spawns a new process using `process.execPath` (the absolute path to the running Node binary) and exits
4. The frontend polls for the new server and reloads automatically

---

## Updating the packaged app

**The app updates itself.** You do not download it again — that is a
first install only. There are two ways in and they run the same update:
**Settings → General → Check for updates**, and **Check for Updates…** in the
 menu, which since v3.42.0 opens a small **Software Update** window showing
the same progress ([§ Updating from the menu bar](#updating-from-the-menu-bar)).

A checkout replaces its own files (`git fetch` + `git reset --hard` + `npm install`
+ a restart). **A packaged app cannot**, and does not pretend to: it is read-only,
has no `.git` and no `node_modules` to install into, and re-running
`scripts/build-app.sh` would destroy a code signature. The capability record in
`src/brain/install-mode.js` says so by name — `canSelfUpdateViaGit: false` — and the
git route refuses with a `501`. So the app takes the other route: it downloads a
new copy of itself, checks it, and swaps it in.

### What the flow looks like

```mermaid
flowchart TD
    A["Settings → General<br/>Check for updates"] --> B{"Newer release<br/>carrying an installer?"}
    B -->|no| C["Up to date — or one of three<br/>other messages, each different"]
    B -->|yes| D["Update available<br/>v3.32.0 → v3.33.0"]
    D --> E["Download and install<br/>(a confirm dialog first)"]
    E --> F["Finding · Downloading · Checking<br/>· Preparing · Installing"]
    F --> G["Update ready to install<br/>NOTHING REPLACED YET"]
    G --> H["Restart and finish"]
    H --> I["The app restarts into the new version<br/>and this page reloads itself"]
    D -.->|"you can still do it by hand"| J["Open the download page"]
    F -.->|"anything fails"| K["A named reason.<br/>The copy you are running still works."]
```

1. **Check for updates** reads GitHub's public release list — one unauthenticated
   `GET` for the ten newest releases, no credentials, no personal data; GitHub has
   8 seconds to answer and then 15 more to send the list. It selects **the
   newest release that actually carries an installer** and compares that version
   with the one you are running. If the list does not arrive in full (a slow or
   dropped connection), the check says so and asks you to **try again**; only a
   list that arrived and is not a release list says it was *not in the expected
   form* (before v4.2.2 a cut-off download said that too).
2. If yours is older you get **Update available** with both version numbers and
   the release name, a **Download and install** button, and — still — a link to
   open the download page if you would rather do it by hand.
3. **Download and install** asks you to confirm first. It deliberately does **not**
   quote a download size: nobody knows it until the server has asked, and the real
   figure appears on the progress line the moment it is measured.
4. Five named steps run, on a progress ring: **Finding · Downloading · Checking ·
   Preparing · Installing**. While downloading you see real byte counts
   (`58.2 MB of 137 MB · 43%`). If the total size is not known the app says so
   rather than showing a bar sitting at 0%. If GitHub answers the download with a
   server error, or the connection drops before any bytes arrive, the request is
   **made up to three times** (waiting a second, then three); only if all three fail
   is anything reported, and the message then says whether it was **GitHub's server**
   or **the connection** — a download address that no longer exists, and a download
   you cancelled, are never retried.
5. **The download does not stop if you navigate away.** Switch to Ask, or reload
   the page entirely, and the update keeps going — the stream is a view of the job,
   not the job. It also means **there is no cancel**.
6. At **Update ready to install** the new version has been downloaded and checked
   and **nothing has been replaced**. One button, **Restart and finish**, does the
   swap. It takes a few seconds.
7. The app restarts into the new version and the page reloads itself. **There is
   no Gatekeeper warning to click through** — see below.

### Updating from the menu bar

There are two doors and they do the same thing. **Check for Updates…** in the
 menu answers in a dialog; if you choose **Download and Install**, a small
**Software Update** window opens and shows the same five steps, the same byte
counts and the same sentences the Settings panel shows — because it is reading
the same job record from the same place. The Dock icon carries a progress bar
while the download runs, and macOS shows one notification at the moment the app
restarts.

A few things about that window, all of them deliberate:

* **It has no buttons.** It shows what is happening; it does not start, finish or
  cancel anything. The update itself is driven by the app, exactly as it is from
  Settings.
* **Closing it does not cancel the update** — there is no cancel anywhere, by
  design (the download is a job, and the display is a view of it). Close it and
  the update carries on; the menu item's own label keeps the count.
* **It is not the only place to look.** Open Settings ▸ General mid-download and
  the full progress ring is already there, because both surfaces read the same
  job. You can watch it in either, or neither.
* **If something fails**, the window closes and a dialog says what happened and
  what was *not* changed — the same sentence the Settings panel would show.

Before v3.41.0 this path showed nothing at all between the click and the restart.
The menu item's label did move, but a menu you have to pull down to read is not a
progress display, which is what the maintainer reported after the first real
in-app update.

**Starting a new add while the update runs is refused** with a clear message
rather than being allowed to race the restart — both the single add and the
batch queue check the update flag. In the other direction, if a write is already
in flight when you press **Restart and finish**, the app keeps the update parked
at *ready to install* instead of truncating your work; finish it when the write is
done.

*(Backup is deliberately not gated on the download — it is short and is not a paid
write. The gate that matters is on the swap, and that one covers everything.)*

### No security warning on an update, and why

A `.dmg` your **browser** downloads is stamped with `com.apple.quarantine`, which
is what produces the Privacy & Security detour on a first install. A `.dmg` **the
app itself** fetched is not — measured, with the browser download kept as the
control. So an in-app update opens straight into the new version with no dialog and
no App Translocation.

### What is checked, and what cannot be

| Checked | How |
|---|---|
| The file arrived complete | Byte length against the size GitHub publishes for the asset |
| The file is the file GitHub published | **sha256 against the `digest` GitHub publishes on the asset** |
| The app inside it is the version claimed | `CFBundleShortVersionString` read out of the staged bundle |
| The bundle is internally intact | `codesign --verify --deep --strict` |

**What none of that proves is that Apple vouches for the bytes.** `codesign
--verify` on an ad-hoc-signed bundle is an *integrity* check, not an authenticity
one. Authenticity rests entirely on the published digest and on TLS to GitHub,
which is why the digest check is not optional and why the download host is
restricted to `github.com` and `objects.githubusercontent.com`. Nothing in the app
claims Apple checked anything.

### If it fails

Every failure names a reason in plain language and says what was **not** changed;
the copy you are running keeps working. The swap itself is two renames of
neighbouring folders on the same disk, so a half-replaced application is not a
state that can exist: either the old app is complete or the new one is. Lose power
in the two-syscall window between them and both complete copies are sitting side by
side under known names, with the recovery written into
`~/Library/Logs/The Curator/update-install.log`.

> **What has not been proven.** No automated run has ever replaced a real
> installed application. The test suite swaps a real ad-hoc-signed *fixture*
> bundle in a temporary folder — it genuinely replaces it, and the result genuinely
> still passes `codesign` — but the 140 MB round trip to GitHub against a live
> release has not been exercised end to end, and **the update screens have never
> been rendered in a browser**. Treat the first real update as the first real test.

> **Rosetta:** an arm64 build installed under x64 emulation stays on x64. The app
> updates like for like and will not silently migrate you to another architecture
> behind a progress bar.

### Why a pre-release can be offered

GitHub's `/releases/latest` means *newest release that is neither a draft nor a
pre-release*. Measured against this repository on 2026-08-31, when the flow was
built:

| Query | Answer | Carries an installer? |
|---|---|---|
| `/releases/latest` | `v3.9.0` | **No** — zero assets |
| `/releases` | 5 releases; exactly one had a `.dmg` | `v3.30.0`, flagged **pre-release** |

Excluding pre-releases would therefore have told every packaged user they were
*ahead of the published version*, permanently, and — if it had ever offered
anything — pointed them at a page with nothing to download. The rule is instead
**newest release with an installer**, chosen by version number rather than by
publication order, and the pre-release status is shown in the status box rather
than hidden. Today the only way to have the Mac app at all is an ad-hoc-signed
preview build, so hiding that would be the dishonest half of the trade. When
signed stable builds start shipping they become the newest installable release
with no code change.

*(The counts in that table are a snapshot of the day, not a live figure. The rule
is what matters and the rule has not changed.)*

### Going back to an earlier version

**Updating is in-app; going back is not.** There is no in-app rollback, and the
panel behind the ⓘ next to *Software update* does not claim one. Going back means
installing an older build the way you installed the first one — and **only
releases that carry a download can be reinstalled**. Check
[the releases page](https://github.com/talirezun/the-curator/releases) to see which
ones do before relying on it. Releases from **v3.38.0** onward always carry both
installers; several before it carry none, because publishing them was a manual
step that was often missed. Your brain, API keys and back up settings are
stored outside the app and are untouched by installing, reinstalling or deleting
it.

---

## Simple and Pro

The **Pro** switch on the left rail, directly above **Settings**, changes **Home** only: off shows your
knowledge and the next thing to do; on shows the work of all your agents over time. Every other page is
one version. It is free, and saved on this computer only. Full description:
[user guide §7c](user-guide.md#7c-simple-and-pro).

---

## Adding to Dock

After installation:

1. Open **Finder**
2. Press `Cmd + Shift + G` and type: `~/the-curator`
3. Drag **The Curator** to your Dock

---

## How to use it

| Action | How |
|--------|-----|
| Start the app | Click the Dock icon |
| Reopen after closing the tab | Click the Dock icon again |
| Fully quit | Right-click the Dock icon → **Quit** |
| View logs (if something goes wrong) | `cat "$HOME/Library/Logs/The Curator/curator.log"` |

> **Closing the browser tab does not stop the server.** The server continues running in the background using virtually no CPU. This is normal and intentional — click the Dock icon to reopen.

---

## Rebuilding the app

If the app gets corrupted, or you moved the project folder, rebuild it from Terminal:

```bash
cd ~/the-curator
bash scripts/build-app.sh
```

This regenerates the AppleScript with the correct project path and page path, compiles it, applies the icon, and signs the bundle **ad-hoc** (`codesign --sign -`, an identity-less signature that satisfies macOS locally). It is **not** a Developer ID signature, which is why a rebuild is safe here and would be destructive in a properly signed app.

The build script also runs automatically during updates (via the **Settings** view).

---

## Moving from the Dock launcher to the packaged app

Both are supported and you can keep both. If you want to move, this is what it
costs. The reasoning behind each row is in
[desktop-app-decisions.md](desktop-app-decisions.md).

| | The Dock launcher | The packaged app |
|---|---|---|
| **What you install** | The installer clones the repo and builds a `.app` **on your computer** | An application you download and drag to Applications |
| **Where your knowledge lives by default** | Inside the checkout, at `~/the-curator/domains/` | `~/Library/Application Support/The Curator/domains` — but you point it wherever you like |
| **Updates** | Settings › General → Check for updates runs `git` against the checkout | Either entry point — the menu bar's **Check for Updates…** or Settings → General — downloads, verifies and installs a new copy of the app — see [§ Updating](#updating-the-packaged-app). The git route refuses with a `501` |
| **Rebuilding the `.app`** | `bash scripts/build-app.sh`, as below | Never — that ad-hoc `codesign` would destroy the bundle's own signature |
| **Your files** | Plain markdown in `domains/` | **Identical.** Same files, same folder, same Obsidian vault |

**What you would have to redo, and what you would not:**

| ✅ Comes across untouched | ⚠️ You redo it once |
|---|---|
| Every wiki page, domain and summary | Paste your API key again |
| Conversation history and working state | Reconnect Backup, if you use it |
| Your Obsidian vault and graph settings | Connect it again in **Setup › Agents**, if you use it |

The one thing that must work is that **your existing wiki appears**. There is no
importer and no conversion: the wiki is plain markdown, and pointing the app at
the folder *is* the migration. While **Your brain** has no domain, its card carries **Use existing
folder** for exactly this; later it is **Setup › Start › Knowledge folder → Change…**.

> ⚠️ **Pick the folder that CONTAINS your domains, not a domain itself.** If your
> wiki is at `~/the-curator/domains/articles/`, the folder to pick is
> `…/domains` — the one holding a subfolder per domain. Pick `articles` and you
> get an empty list, because there are no domains *inside* it. The full trap, and
> why the app cannot tell you which mistake you made, is in
> [user-guide.md § Knowledge folder](user-guide.md#knowledge-folder--where-your-domains-live).

**Credentials are deliberately not migrated**; that decision, and why re-typing a
key beats writing a one-shot importer for three secret files, is
[D11](desktop-app-decisions.md#d11--credentials-do-not-migrate).

> **Running both at once over one folder** is possible and is not guarded
> against — but since v3.46.0 both windows SAY so, with a banner naming the other
> copy and its port ("Another Curator is running over this same knowledge folder
> … quit one before adding"). It is **advisory**: nothing is refused, nothing
> is locked, and dismissing it lasts for that window only. See
> [§ Two installs, one knowledge folder](user-guide.md#two-installs-one-knowledge-folder)
> — including the part people get caught by, which is that **closing the browser
> tab does not stop the browser install's server**.
>
> The banner exists because the protection used to be an ACCIDENT. Both copies
> wanted port 3333, so the second one died on startup. The packaged app now picks
> a free port instead — otherwise it would refuse to start on any computer already
> running a checkout — and `desktop/lib/port.js` records that this was a real
> reduction in protection, to be replaced deliberately. This is that replacement.
> It detects the situation; it does not prevent it.

---

## Troubleshooting

> **Most of this section is about the Dock launcher**, because that is the shape with
> a `node` path and a fixed port to go wrong. The packaged app's own troubleshooting
> is in [user-guide.md § 18 → Mac app](user-guide.md#mac-app). It writes to the same
> `curator.log`, plus one file of its own:
> `~/Library/Logs/The Curator/update-install.log`, which records what the update
> helper did during a bundle swap. There is no `/tmp/the-curator.log` there —
> that file is the AppleScript launcher's stdout capture and nothing else writes it.

**A red banner says "The Curator can't read its settings file"** *(v4.1.2)*

`.curator-config.json` (or `.sharedbrain-config.json`) in `~/Library/Application Support/The Curator/`
is damaged, so the app saves nothing over it and keeps a copy beside it named
`<file>.unreadable-<12 characters>`. Fix the file by hand, or press **Start fresh** on the banner. Start
fresh on the settings file forgets your API keys and where your knowledge folder is (the folder itself is
untouched): set the keys again and choose the folder again in Setup › Start › Knowledge folder. Full steps:
[user-guide.md § 18 → Everything else](user-guide.md#everything-else).

**"Disconnect Backup before you change the folder"** *(v4.1.2)*

Backup is connected and backs up the folder you have now, so the knowledge folder can't change. Open
**Backup → Disconnect**, change the folder, then connect again. After **Start fresh** on the settings
file, Backup says your folder is not the one it backs up and names that folder: choose it again in
Setup › Start › Knowledge folder (accepted while Backup is connected) and Backup works again.

**"The Curator could not start" dialog appears**

Check the log first:
```bash
cat "$HOME/Library/Logs/The Curator/curator.log"
```

The most common causes:

| Log message | Cause | Fix |
|-------------|-------|-----|
| `nohup: node: No such file or directory` | Node.js path changed (e.g. after an upgrade or nvm switch) | Rebuild the app: `bash scripts/build-app.sh` |
| `Error: No LLM API key found` | No API key configured | Open `http://localhost:3333` manually and paste a key into **Settings › AI model & keys**. The first-run panel points you there; it is dismissible and never blocks the app |
| `EADDRINUSE: address already in use :::3333` | Another process is using port 3333 | The launcher ends only its own server; another program is named and left alone. To free the port by hand, in the install folder: `bash scripts/free-port.sh 3333 "$PWD"` |

**The Dock icon bounces but nothing happens**

The app is waiting for the server to start (up to 20 seconds). If the server can't start, a dialog appears after the timeout.

**Two logs exist and they answer different questions.** The app writes its own log at
`~/Library/Logs/The Curator/curator.log` — startup facts, provider and model, update outcomes,
and errors it could catch. But a failure that happens *before* the server is running
never reaches it, because nothing is there to write it yet. For that case check
`/tmp/the-curator.log`, which is the launcher's raw stdout capture.

**I moved the project folder**

The app has the old path embedded. Rebuild it from the new location:
```bash
cd /new/path/to/the-curator
bash scripts/build-app.sh
```

**I upgraded Node.js (or switched versions with nvm/fnm)**

The app has the old Node.js path embedded. Rebuild it:
```bash
cd ~/the-curator
bash scripts/build-app.sh
```

The build script resolves the current `node` path and embeds it in the app.

**The icon doesn't appear in the Dock**

macOS caches icons. Force a refresh:
```bash
killall Dock
```
