# The Windows app — The Curator

## Download

**[Download The Curator for Windows](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe)** (Windows 10 or 11, 64-bit)

**The first install has a few extra screens**, because the app is not signed with a paid certificate yet: your browser and Windows do not
know it and ask first. This happens only at the first install. Updates inside the app do not ask again.

In short: **keep the download**, open it, **More info → Run anyway**, **Next**, **Finish**. Every screen is in the
[table below](#the-install-screen-by-screen).

There are no administrator rights to give, no folder to choose and nothing else to download.
The app's [Setup panel](user-guide.md#5-first-run--the-setup-panel) then helps you go on. From then on **the app updates itself** ([§ Updating](#updating)).

*The download link always gives you the newest version. It works from version 4.1.0 on; every
file of every version is also on the [Releases page](https://github.com/talirezun/the-curator/releases).*

---

## What it is

The Curator for Windows is a normal Windows program in its own window. It carries everything it
needs, including its own copy of git for Backup, so there is nothing else to install and no terminal
to open.

| | |
|---|---|
| **Works on** | Windows 10 or Windows 11, 64-bit (x64). There is no ARM build yet, and the x64 build has not been tried on an ARM PC. |
| **Administrator rights** | Not needed. It installs for your Windows account only. |
| **Also needs** | For adding sources and Ask: an API key from an AI provider ([how to get one](user-guide.md#4-get-your-api-key-gemini-claude-or-openrouter)). For agents only: nothing. No Node.js, no Git for Windows. |
| **Code signing** | Not signed yet, so your browser and Windows ask you once, at the first install ([screen by screen](#the-install-screen-by-screen)). |

**Which Windows install should I use?** There are two, and they are the same program:

| | **The Windows app** (this page, recommended) | **The one-line browser installer** ([install-windows.md](install-windows.md)) |
|---|---|---|
| How you install it | [Download the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) and open it | Paste one line into PowerShell |
| Where it appears | Its own window | A tab in your browser at `http://localhost:3333` |
| Tray icon | Optional ([§ The tray icon](#the-tray-icon)) | None |
| Updates | From inside the app: it downloads and installs the new version and reopens | Settings › General → Check for updates, or the same PowerShell line again |
| Your notes live in | `%LOCALAPPDATA%\TheCurator\App\domains` (or any folder you choose) | `%USERPROFILE%\the-curator\domains` (or any folder you choose) |

You can have both on one PC; see [§ Switching from the browser install](#switching-from-the-browser-install).
On a Mac, use [the Mac app](mac-app.md). On Linux, use the [manual install](user-guide.md#manual-setup-alternative--linux-or-technical-users-on-mac-and-windows)
or [let your coding agent do it](user-guide.md#20-install-with-a-coding-agent).

---

## The install, screen by screen

<a id="the-browser-holds-the-download-back"></a>
**First, your browser.** It may hold the download back. If it says nothing, go on with the next table.

| Browser | You see | You click |
|---|---|---|
| **Edge** (the browser that comes with Windows) | In the list of downloads: the file is blocked, or it *isn't commonly downloaded*. List closed? Press **Ctrl + J** | Point at the file, **...** → **Keep**. On the next screen **Show more** → **Keep anyway** |
| **Chrome** | *This file isn't commonly downloaded and it may be dangerous* | The arrow at the top right → the line of the file → **Download suspicious file** (older versions: **Keep**) |
| **Firefox** | *This file is not commonly downloaded.* | The arrow at the top right → the line of the file → **Allow download** |

**Then, Windows.**

| Step | You see | You click |
|---|---|---|
| 1 | The file `TheCurator-Windows-Setup.exe` in your Downloads folder | Open it |
| 2 | A blue screen: **Windows protected your PC** | **More info**, the small link under the text |
| 3 | The same screen, now with the name of the file and *Unknown publisher* | **Run anyway** |
| 4 | The installer: **Welcome** | **Next**, then wait |
| 5 | **Finish**, with **Run The Curator** ticked | **Finish**. The Curator opens in its own window |

You get **The Curator** on the Desktop and in the Start menu, and the app is listed in
**Settings → Apps → Installed apps** (Windows 10: **Apps & features**).

<a id="the-blue-windows-protected-your-pc-screen"></a>
### When a screen looks different

| You see | What it means | What to do |
|---|---|---|
| The blue screen has **no Run anyway** button, on a work or school PC | Your organization does not allow unknown apps | Ask the administrator to allow or install it. Do not try to go around it |
| No **Run anyway**, on your own Windows 11 PC | **Smart App Control** may be on. Look in **Windows Security → App & browser control**. It allows no exception for a single app | The app cannot be installed on this PC today. You can try the [one-line browser installer](install-windows.md#1-open-powershell), which does not use this file; it has not been tested with Smart App Control on. Otherwise use another computer, or wait for a signed version |
| Windows says only apps from the **Microsoft Store** can be installed | Windows may be in **S mode** (**Settings → System → Activation** names it) | Neither of the two installs works in S mode. Use another computer. Leaving S mode cannot be undone, so that is your own decision |
| Chrome says **Dangerous download blocked** | This is a stronger warning than the ones above | Stop, and [tell us](https://github.com/talirezun/the-curator/issues) |
| Your antivirus removed the file | Some are wary of installers without a signature | Download it again from the link on this page. If it is removed again, ask the maker of the antivirus, and [tell us](https://github.com/talirezun/the-curator/issues) |

Continue only with the file from the link on this page. You never need to turn off SmartScreen, Smart App Control or your antivirus.

*The words on the buttons come from the help pages and the source of the browsers (read on 16 December 2026) and can differ a little between
versions.*

---

## Where everything is

| What | Where | Removed by an update or an uninstall? |
|---|---|---|
| The program | `%LOCALAPPDATA%\Programs\The Curator` | Replaced by every update, removed by uninstall |
| Your knowledge (domains), API keys, settings, Backup's history | `%LOCALAPPDATA%\TheCurator\App` (the knowledge itself in `…\App\domains`, unless you chose another folder) | **No, never** |
| Logs (`curator.log`, `update-install.log`) | `%LOCALAPPDATA%\TheCurator\logs` | No |
| Downloaded updates | `%LOCALAPPDATA%\TheCurator\updates` | Tidied by the app itself |
| Window size and position | `%APPDATA%\The Curator` | No |

Type any of these into the address bar of File Explorer to open it. Your knowledge is plain
markdown, so you can also open the `domains` folder in [Obsidian](user-guide.md#12-see-your-knowledge-graph-in-obsidian).

**Why your data is not in the program folder.** Windows lets you write into your own program
folder, and the installer replaces that folder on every update and deletes it on uninstall.
So the app keeps nothing of yours there, and it refuses a knowledge folder inside it
(`folder-inside-app` in [the error catalogue](errors.md#choosing-a-folder-on-windows)). It also
refuses one inside its own working folders, which it tidies itself: `%LOCALAPPDATA%\TheCurator`
anywhere outside `App`, the `App` folder itself (its `domains` folder is fine), and
`%APPDATA%\The Curator`. The check follows every spelling of a folder: a short name such as
`THECUR~1`, a junction or link that leads there, and `\\localhost\C$\…` all count. The update
tidy-up deletes only the update files it downloaded itself, never a folder. The installer also
refuses to install into, or uninstall from, the data folder.

**If the folder already set breaks these rules** (set before this check existed, or by hand), the
app reads and writes nothing in it, and the Domains page says why. Nothing is moved or deleted:
move the folder with File Explorer to one in your user folder, then choose it again. A folder
setting that is not a full path (no drive letter) is treated the same way.

**If the program files are incomplete,** the app does not start at all. It shows *The Curator
could not start* and exits, because without them it could not tell your notes apart from the
program and might keep them inside the program folder. Nothing is read or changed: download the
installer again and run it, and the new copy finds your notes and settings.

**How your keys are protected.** Your API keys and GitHub token are in files inside
`%LOCALAPPDATA%`, which Windows lets only your own account (and administrators) read. That is the
same protection the browser install has. One known gap, on every platform: while Backup connects,
or saves a replaced token, the token is on git's command line for a moment, where another program
running under your own account could read it.

---

## Simple and Pro

The **Pro** switch on the left rail, above the theme button and **Settings**, shows live pictures of your
agents on **Home**, **All projects** and each project's three tabs, plus extra details in Ask, Your brain
and Team's brain. With Pro off, Home stays calm: what needs you, a box to ask, and Carry on. Nothing is
locked behind Pro; it is free and saved on this computer only. Full description:
[user guide §7c](user-guide.md#7c-simple-and-pro).

---

## Updating

The app updates itself. There are two ways in, and they run the same update:

- **Settings › General › Software update › Check for updates**
- **Help → Check for Updates…** in the menu

| Step | What happens |
|---|---|
| **Update available** | Both version numbers. Click **Download and install** and confirm. |
| **Downloading and checking** | The installer goes to `%LOCALAPPDATA%\TheCurator\updates`. Its size and SHA-256 must equal what GitHub publishes for the file, and its version must be the one offered; a download that fails a check is never run. |
| **Update ready to install** | Nothing has changed yet. Click **Restart and finish**. |
| **Installing** | The app starts a small helper and closes only once the helper is running. The helper checks the installer's size and SHA-256 once more, runs it without any pages, and The Curator opens again on the new version. |

Your notes, keys and settings are not in the program folder, so an update never touches them.

**If Claude Desktop is connected to The Curator.** Claude Desktop keeps a copy of The Curator
running as its connection to your knowledge (the MCP server), and Windows cannot replace a program
that is running. The update then stops before changing anything and offers:

| Choice | What it does |
|---|---|
| **Close the connection and update** | The Curator ends that connection itself, then installs. Quit Claude Desktop and open it again afterwards to reconnect. |
| Quit Claude Desktop (tray icon → Quit), then **Restart and finish** again | The same result, done by you |

If the helper cannot start, the app stays open, keeps the downloaded installer and says so; nothing
has changed. If the helper itself fails before the installer runs, the old version opens again and a
message box says the update did not finish. Every step is written to `%LOCALAPPDATA%\TheCurator\logs\update-install.log`,
which is the file to send us if an update fails.

**If an update does not finish**, The Curator says so in a message box and again when it next
opens, in words, with what to do ([all the messages](errors.md#updating-the-windows-app)). The
verified installer stays in `%LOCALAPPDATA%\TheCurator\updates`; running it again from there
repairs the app. An
update replaces the program's files in one step and cannot be rolled back halfway, so a power cut
in the middle can leave the program incomplete. Your data is untouched in that case too: download
[the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and run it, and the app is back with everything in it. Before
it runs a downloaded installer again, the app checks its SHA-256 again.

**Known limits, so you can avoid them:**

| Situation | What can happen | What to do |
|---|---|---|
| You sign out of Windows, or run the installer by hand, while The Curator is saving (an add, a compile, a Backup) | Windows closes the app without waiting, so that one save can be cut short. Your other pages are not affected. | Let the save finish first. If one was cut short, run the adding again. |
| **Close the connection and update** while your agent harness is saving to your wiki | Ending the connection stops that save part-way | Wait until the agent harness has finished saving, then update |
| Your Windows user folder has an apostrophe in its name (`C:\Users\O'Brien`) and you run the installer **by hand** | The installer may not notice that The Curator is still open | Quit The Curator (tray icon → Quit, or **File → Exit**) before running the installer. Updates from inside the app are not affected: the app closes itself first. |

> **Seen on a real PC:** an update from inside the app, 4.0.0 → 4.0.1, was confirmed on a real
> PC on 2026-11-21, with no security prompt (no SmartScreen screen). Every release also rehearses
> an update in CI (install, check, close, silent install, reopen; your data byte-identical). If you
> do see the SmartScreen screen, choose **More info → Run anyway** and please
> [tell us](https://github.com/talirezun/the-curator/issues).

---

## The tray icon

The app can show an icon in the notification area (by the clock) that answers three questions without opening the window: **what needs you**, **who is working where**, and **when your other computers and your team were last heard from**. It carries the same three sections, in the same order and words, as the Mac app's menu bar icon ([User Guide § 6b](user-guide.md#6b-the-menu-bar-icon-mac-app)), then **Open The Curator** and **Quit The Curator**. One level, one press per row; it reads and never writes.

| | |
|---|---|
| Turn it on | **Settings › General → Tray icon → Show the tray icon**. It is off by default. |
| The icon | A ring, white on a dark taskbar and black on a light one. Four states: empty ring (quiet), a **dot in the middle** when an agent on this computer just used The Curator (on within 1 to 2 seconds, out 30 seconds after the last call), a **small dot at the top right** when something needs you now, or both at once ([what the icon tells you](user-guide.md#what-the-icon-tells-you)); point at it and it says which. No number, no movement. |
| **Left-click** the icon | Opens the **popover**: a small panel above the clock with the three sections, each row with its second line under it and a small mark (◆ needs you, ✓ done, a ring for work in progress, ● waiting, ○ nothing). Pressing a row opens The Curator at that row's place (Home, a project, Setup). It paints the last reading at once and refreshes in place; the window is created on first use and removed again after a minute hidden |
| Keyboard | **Win+B** then the arrow keys reach the icon; **Enter** opens the popover. **↑ ↓**, **Home** and **End** move, **Enter** presses a row, **Esc** closes. |
| **Right-click** the icon | Opens the classic Windows menu with the same rows. Windows menus cannot show a second line or a section header, so a second line follows the label after " — " and a section header is a greyed line. |
| If the popover cannot open | That click opens the classic menu instead (a click always opens one or the other), and one line is written to `curator.log`. If that happens twice in a row, the left click opens the classic menu for the rest of the session; a popover that opened in between starts the count again. |
| Can't see it? | Windows often puts a new icon with the hidden ones. Click the **^** arrow beside the clock, and drag the icon onto the taskbar to keep it in view. |
| Close the window (X) **with the tray icon on** | The window hides; the app keeps running in the tray. Quit from the popover or the tray menu (**Quit The Curator**), or **File → Exit**. Quitting from the popover asks first if a write is running, as every quit does. |
| Close the window (X) **with the tray icon off** | The app quits. If an add or another write is running, it asks first (**Quit now?**), with the window still open; **Keep working** keeps it open. |

**Not tested.** The Windows popover and tray have not been run on a real Windows computer for v4.19.0 (the suites paint the rows with fakes and the CI runner has a self-test); how the popover sits at 125 and 150 % scaling, in light and dark taskbars, and with Narrator is unseen.

The taskbar button always stays. The Mac app has an extra choice to hide its Dock icon; Windows
has no such setting, because Windows often hides a new tray icon and an app with neither would be
hard to get back to. (A copy of that choice saved by an earlier test build simply shows the tray
icon.)

---

## Connecting your agent harnesses on Windows

Setup connects them: open **Setup** (the rail's bottom entry) › **Agents**. The whole story, with the diagrams, is one chapter, [Connect an agent harness: what it needs, and what you do](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do). What is specific to Windows:

| Harness | What a press does on Windows | What your agent or you do |
|---|---|---|
| **Claude app** | Writes its settings entry, only with the app opened once before and fully quit now ([steps](#the-claude-app-on-a-new-windows-pc)) | Quit it from the system tray (right-click its icon by the clock › **Quit**; closing its window is not enough), press **Connect after quitting Claude**, open it again. Upload the two skill ZIPs (Customize › Skills › Upload a skill) |
| **Claude Code** | Its own command, `claude mcp add`; skills; `CLAUDE.md` | Start a new session |
| **Codex** | Appends to `%USERPROFILE%\.codex\config.toml` and checks it with Codex's own `codex.exe` (found in `%LOCALAPPDATA%\OpenAI\Codex\bin\…`); skills into `%USERPROFILE%\.agents\skills`; `AGENTS.md` | Restart Codex |
| **Antigravity** | Merges into `%USERPROFILE%\.gemini\config\mcp_config.json` (an empty file is fine); skills into `%USERPROFILE%\.gemini\config\skills`; `AGENTS.md` | Restart Antigravity |
| **OpenCode** | Writes `%USERPROFILE%\.config\opencode\opencode.json` (created if missing) and checks it with OpenCode's own `opencode-cli.exe` (found in `%APPDATA%\ai.opencode.desktop\cli\…`); skills into `%USERPROFILE%\.agents\skills`; `AGENTS.md` | Restart OpenCode |
| **Any other** | Nothing: a **Custom agent harness** | **Let my agent do it** |

**Verified on a real Windows PC on 2026-12-15 with v4.18.1:** OpenCode, Codex, the Claude app and Antigravity each connected and each recorded a handoff in one project. At that version Antigravity got only one of the two skills (`my-curator`, in `%USERPROFILE%\.gemini\config\skills`); since v4.19.0 Setup installs both, and that has **not** been checked on Windows yet. The Claude app's skills copy was measured at `%APPDATA%\Claude\rpm\<id>\<id>` (Claude app 19.9903.1.0) and is read there since v4.19.0, also not yet checked on that PC. v4.19.0 also fixes a Windows-only fault in how a wiki page is named (backslashes against forward slashes): Ask called every cited page an unverified mention and a small domain showed no backlinks or map dots; the fix is tested in the suites and **not yet checked on Windows**. Windows locations are verified one harness at a time on a real PC, so a cell that says *prompt* may become a press later. The Claude app's settings file is looked for in the places the app uses (`%APPDATA%\Claude`, and a packaged install's own folder); with more than one or none, Setup says so and does not guess. There is no **Reveal** button on Windows; open the path the row names in File Explorer.

The entry starts The Curator's own program (`The Curator.exe`) as the MCP server, with `ELECTRON_RUN_AS_NODE=1` so it runs as a background helper instead of opening a second window; you never type it. Setup refuses, with the reason, when the app runs from Downloads or a temporary folder (a path that would later disappear): install it with the installer and open it from the Start menu. Every refusal is in [errors](errors.md#setup-refusals-when-connecting-an-agent-harness). The `my-curator` command is not on your PATH in the Windows app; the **Let my agent do it** prompt names this install's own command by its full path (PowerShell form, with `ELECTRON_RUN_AS_NODE=1` set first), so nothing has to be on PATH.

### The Claude app on a new Windows PC

Claude makes its settings file when it is first opened. Until then The Curator has no file to add its entry to, and it does not guess where the file will be. Setup then shows *Open the Claude app once first* in the place of the Connect button (since v4.21.1).

1. Open the **Claude** app and sign in.
2. Quit it fully: right-click its icon in the tray, beside the clock, and press **Quit**. If you don't see it, click the **^** arrow first. Closing the window is not enough.
3. In The Curator: **Setup › Agents**, press **Claude app**, choose **Knowledge**, press **Continue**. If the page is still open, press **Check again**.
4. Press **Connect Claude app**, then open Claude again.
5. The two skill downloads on that page come after this. They teach Claude how to use The Curator; they do not connect it.

---

## Backup works out of the box

Backup (backing your knowledge up to a private GitHub repository, [User Guide § 15](user-guide.md#15-backup-across-computers))
needs git, and the Windows app brings its own: **MinGit 2.56.1** from the
[Git for Windows](https://gitforwindows.org/) project, inside the program folder at
`resources\git`. You do not need to install Git for Windows. If you have it anyway, the app still
uses its own copy first, and so does everything else in the app that runs git (Shared Brain, the
setup check, the agents' working state and the `my-curator` command line).

- It does not open a sign-in window: the app's token travels with each request, so a rejected token
  is a plain message with **Fix in Setup**, not a Windows sign-in window.
- It trusts the certificates Windows trusts, so a company network's own certificates work.
- It handles file paths longer than Windows' old 260-character limit.
- If the copy is damaged or removed, Backup and **Run the check** say so; running the latest
  installer again puts it back and keeps your notes and settings.
- No console window flashes while Backup runs git (v4.1.2).
- Line endings are never converted: a repository Backup creates from v4.1.2 on is set so that a page
  pushed from a Mac arrives with the same bytes. A repository connected before v4.1.2 is left as it
  was, because changing it would make every page look changed.
- Folder names with `%`, `$`, quotes or a network share root no longer break Backup (v4.1.2).
- **The knowledge folder can't change while Backup is connected** (v4.1.2): disconnect Backup, change the
  folder, then connect again. See [User Guide § 16 → Knowledge folder](user-guide.md#knowledge-folder--where-your-domains-live).

**Your brain is on GitHub from another computer?** Do not create a domain first. Open **Your brain** and press **Get it from GitHub**: it downloads your brain and sends nothing. [Every step](user-guide.md#your-brain-is-empty-three-ways-to-begin).

---

## Choosing a folder

The knowledge folder is set in **Setup › Start › Knowledge folder → Change…** (Windows' own folder
dialog), or by pasting a path. The app checks the folder before it uses it, and says in words what
is wrong. Every message is in [the error catalogue → Choosing a folder on Windows](errors.md#choosing-a-folder-on-windows).

| Situation | What the app does | What to do |
|---|---|---|
| A folder in **OneDrive** | Works. When OneDrive, an antivirus scan or the search indexer holds a file for a moment, the save waits and tries again for up to about 3 seconds (v4.1.2). While OneDrive is backing up, or not running, a save can still be refused with a OneDrive message. | Wait until OneDrive shows the folder up to date, or keep it **Always on this device** |
| **Controlled folder access** (Windows Security) is on, and the folder is in Documents, Desktop, Pictures, Music or Videos | Windows blocks the save; the app says so | Choose a folder outside those, or allow The Curator in **Windows Security → Virus & threat protection → Manage ransomware protection → Allow an app through Controlled folder access** |
| A **long path** | Over 120 characters: accepted with a warning. Over 247: refused. | Choose a folder near the top of the drive, for example `C:\Users\<you>\Curator` |
| A **reserved name** (CON, PRN, AUX, NUL, COM1–COM9, LPT1–LPT9) or a name ending in a dot or a space | Refused | Rename the folder, or choose another |
| A **whole drive** (`D:\`) | Refused | Make a folder on it (`D:\Curator`) and choose that |
| A **network folder** | Works while it can be reached; otherwise refused with a network message | Check the connection to the share |
| A folder inside the **program folder**, or inside the app's own working folders (`%LOCALAPPDATA%\TheCurator` outside `App\domains`, `%APPDATA%\The Curator`), however it is spelled | Refused (updates replace or tidy them) | Choose a folder in your user folder |
| A path with **no drive letter** (`notes\wiki`) | Refused | Choose the folder in the dialog, or paste the full path |
| A **read-only** folder | Refused | Choose a folder you can change |
| The same folder typed in **another case** (`c:\users\ana\wiki`) | Used under its real name | Nothing |

Spaces and letters such as é, č and ž are allowed in folder names. A new domain whose name Windows reserves, or that differs from an existing one only in case (`Notes` beside `notes`), gets a folder with a number added (`con-2`, `notes-2`).

---

## Uninstalling

**Settings → Apps → Installed apps → The Curator → Uninstall** (Windows 10: **Apps & features**).
This removes the program and its shortcuts and nothing else. Your knowledge, keys and settings
stay in `%LOCALAPPDATA%\TheCurator\App`, so installing again later brings everything back.

To remove your data as well, delete `%LOCALAPPDATA%\TheCurator\App` after uninstalling (and your
knowledge folder, if you chose one elsewhere). **Do not delete the whole `%LOCALAPPDATA%\TheCurator`
folder if you also have the browser install:** its private Node.js and git live there, in `runtime`.

---

## Switching from the browser install

The two installs can live side by side. Each keeps its own settings, and they do not copy anything
from each other.

| | Windows app | Browser install |
|---|---|---|
| Shortcut names | **The Curator** | **The Curator (browser)** and **Stop The Curator (browser)** when the app is installed (otherwise without "(browser)") |
| Knowledge folder | `%LOCALAPPDATA%\TheCurator\App\domains` | `%USERPROFILE%\the-curator\domains` |
| API keys and settings | `%LOCALAPPDATA%\TheCurator\App` | `%USERPROFILE%\the-curator` |
| Remove it | Installed apps → Uninstall | Delete `%USERPROFILE%\the-curator` |

**To use the knowledge you already have in the app:**

1. Double-click **Stop The Curator (browser)**, so the browser install is not running.
2. Open the app. In **Setup › Start › Knowledge folder → Change…**, pick `%USERPROFILE%\the-curator\domains`.
   Nothing is copied or moved: the app now works on the same files.
3. Paste your API key again in **Settings › AI model & keys** (keys are never copied between installs).
4. If you used Backup: connect Backup in the app to the **same** repository, with a GitHub
   token. The app finds the browser install's back up history next to that folder and carries on with
   it, instead of starting a second history over the same files. If you later replace the token in
   one install, replace it in the other too.
5. Connect the Claude app again in **Setup › Agents** (quit it first; Setup says
   **Update available** when an older entry is there), so it starts the app's bridge
   instead of the browser install's (the Claude app holds one My Curator entry).

**Run one of them at a time.** Two installs writing into one knowledge folder at once can get in
each other's way; the app shows *"Another Curator is running over this same knowledge folder"* if
you forget.

---

## Third-party software

The app is open source under the MIT licence. The Windows app also contains third-party software,
listed in `THIRD-PARTY-NOTICES.txt` in `%LOCALAPPDATA%\Programs\The Curator\resources`:

| Component | Licence | Where |
|---|---|---|
| **MinGit** (Git for Windows), unmodified | git: GNU General Public License, version 2. Its 65 components each have their own licence (GPL, LGPL, MPL, MIT, BSD, Apache 2.0, zlib, curl and others) | `resources\git`. `THIRD-PARTY-NOTICES.txt` lists every component with its licence and where its source is, and carries every licence text in full |
| Electron, Chromium and Node.js | Their own licences | `LICENSE.electron.txt` and `LICENSES.chromium.html` in the program folder |
| The JavaScript packages | Their own licences | Each package's folder in `resources\app\node_modules` |

**The source code.** Every part of MinGit under the GPL, the LGPL or the MPL has its complete
source attached to the same [GitHub release](https://github.com/talirezun/the-curator/releases) as
the installer: GitHub's archive of git's `v2.56.1.windows.1` tag plus 28 source packages (the
build recipe, every patch and the original source of each), named in section 3 of the notices
file. Before the release is published, each file is checked against its pinned size (and SHA-256,
where Git for Windows publishes one); the installer is published only after all of them passed,
and the release is then checked for every one by its exact name. The
permissive components name their source package in the notices. Git for Windows also publishes
its sources and build recipes at its [v2.56.1 release](https://github.com/git-for-windows/git/releases/tag/v2.56.1.windows.1)
and [build-extra](https://github.com/git-for-windows/build-extra).

---

## If something goes wrong

| What you see | What to do |
|---|---|
| The browser holds the download back, **Windows protected your PC**, or no **Run anyway** button | [The install, screen by screen](#the-install-screen-by-screen) |
| *The Curator could not start* … *its program files are incomplete* | [Download the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and run it; your notes and settings are safe ([§ Where everything is](#where-everything-is)) |
| *The Curator cannot be installed in …* | Run the installer again without choosing a folder |
| The Domains page says your knowledge folder is inside The Curator's own folders | Move that folder with File Explorer into your user folder, then choose it again; nothing was moved or deleted |
| The app is running but no window shows | The tray icon is on: click it and choose **Open The Curator**, or look under the **^** by the clock |
| *The Curator is already running* | Only one copy may run. Switch to the open window (or the tray icon). |
| An update stops because an agent harness is using The Curator | **Close the connection and update**, or quit Claude Desktop first ([§ Updating](#updating)) |
| Backup says its git is missing or damaged | [Download the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and run it; your data is kept |
| A folder is refused | The message says why; see [§ Choosing a folder](#choosing-a-folder) |
| *Disconnect Backup before you change the folder* | Backup is connected, and it backs up the folder you have now. Open **Backup → Disconnect**, change the folder, then connect again |
| A red banner: *The Curator can't read its settings file* | The file in `%LOCALAPPDATA%\TheCurator\App` is damaged and nothing is saved over it. Fix it by hand, or press **Start fresh** ([User Guide § 18](user-guide.md#everything-else)) |
| Anything else | **Settings › General → Run the check**, and the log at `%LOCALAPPDATA%\TheCurator\logs\curator.log` |

How the app is built, and the decisions behind it, are in [desktop/README.md](../desktop/README.md)
and [docs/dev/decisions-app.md](dev/decisions-app.md#app-lifecycle-install-and-update).
