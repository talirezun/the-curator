# Install The Curator

Every way to install The Curator, by platform. The [README](../README.md) has the download buttons; this page has the rest.

## Other ways to install

**Most people only need the [Download](../README.md#download) buttons at the top of this page.** This section
is the rest: more about the two apps, the browser installs, and Linux.

| Your computer | Install | Guide |
|---|---|---|
| **macOS** | The Mac app ([download](../README.md#download)), or the one-command browser installer | [More about the Mac app](#more-about-the-mac-app) · [docs/mac-app.md](mac-app.md) · [Option B](#option-b--one-command-installer-mac-no-download) |
| **Windows** | The Windows app ([download](../README.md#download), recommended), or the one-line browser installer | [More about the Windows app](#more-about-the-windows-app) · [one-line install](#windows--one-line-install) |
| **Linux** | Manual install, or let your coding agent do it | [Option C](#option-c--manual-setup-windows--linux--mac) · [User Guide § 20](user-guide.md#20-install-with-a-coding-agent) |

On **Linux** — and on a Mac or a PC too, if you prefer it — The Curator runs as a **local server
you open in your browser**: one shell around `src/`, not a fork, so the browser install is **not**
a legacy path and is fully supported everywhere.

### More about the Windows app

A normal Windows program in its own window, carrying its own runtime and its own git, so nothing
else needs installing (64-bit Windows 10 or 11). **[Download it](../README.md#download)**; the three steps are
in the table at the top.

No administrator rights and no folder to choose. Your notes, keys and settings live in
`%LOCALAPPDATA%\TheCurator\App`, outside the program folder, so updates and uninstalling never
touch them. **It updates itself** (Settings → General, or **Help → Check for Updates…**), can show
an optional **tray icon** with what your agents just saved, connects your agent harnesses from **Setup**
([what a harness needs](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)), and **Backup works out of the box** with the git it carries
(MinGit from Git for Windows; every component's licence is in the app's `THIRD-PARTY-NOTICES.txt`,
and the source of each GPL, LGPL or MPL part is attached to the same release as the installer).
Everything, including switching from the browser install: **[docs/windows-app.md](windows-app.md)**.

### Windows — one-line install

Prefer the browser? Open PowerShell, paste one line, press Enter → [Install on Windows](install-windows.md) (a one-page handout).

1. Press **Start**, type **PowerShell**, and open **Windows PowerShell** (not "Command Prompt").
2. Paste this, then press **Enter**:

```powershell
irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex
```

That is the whole install. It takes about **2 to 5 minutes**, needs **no administrator rights**
and installs nothing on your system: it downloads its own private copy of Node.js (version 24 LTS) and git (each
download is checked against a fixed checksum), puts the app in `%USERPROFILE%\the-curator`, and
opens The Curator in your browser. It needs Windows 10 (version 1809 or newer) or Windows 11, 64-bit, and about 500 MB of free disk space. The app's own first-run panel takes over from there.

Afterwards you have two icons, each in two places (four shortcuts in all): on your Desktop and in the Start menu folder **The Curator**. When the Windows app is installed too, all three are named with **(browser)** at the end (**The Curator (browser)**, **Stop The Curator (browser)**, folder **The Curator (browser)**), so the two installs never overwrite each other's shortcuts:

| Icon | What it does |
|---|---|
| **The Curator** | Starts the app if it is not running, and opens it in your browser |
| **Stop The Curator** | Stops the app |

Your knowledge lives in `%USERPROFILE%\the-curator\domains` (open that folder in Obsidian).
To **update**, press Update in the app's Settings, or run the same command again — it repairs and
updates (and restarts the app if it was running), and never touches your notes, keys or settings. Step-by-step help, troubleshooting and uninstalling:
[User Guide § 3 → Windows](user-guide.md#windows-one-line-installer).

### More about the Mac app

**[Download it](../README.md#download)**: one button for a Mac with an Apple chip (M1 and later), one for a Mac
with an Intel chip. Not sure which you have? Apple menu → **About This Mac**: *Chip: Apple M…* is
an Apple chip; *Processor: Intel…* is Intel. It is a big download — about **140 MB** — because the
app carries its own runtime.

Open the downloaded file and **drag The Curator onto the Applications folder** in the window that
appears. Eject the disk image afterwards.

**Nothing below is hard — it is three clicks, once.** macOS asks you to confirm the very first
launch of any app it cannot yet identify, and The Curator is in that position until Apple
Developer enrolment completes. After that first confirmation you never see it again, not even
when the app updates itself. The honest detail:

> **⚠️ First launch — you have to allow it explicitly.**
>
> **The app is not yet signed with an Apple developer identity.** Apple Developer enrolment is
> in progress; until it completes, macOS cannot verify who built The Curator, so Gatekeeper
> refuses a plain double-click. That is a signing status, not a verdict on the app — everything
> that goes into it is in this repository.
>
> 1. Open **Applications** and double-click **The Curator**. macOS blocks it — dismiss the dialog.
> 2. Open **System Settings → Privacy & Security**, scroll down to **Security**, and click
>    **Open Anyway**. Confirm, and enter your password if asked.
> 3. Open the app again. The exception is remembered — you do this once, and **updates the
>    app installs for itself never ask again.**
>
> Don't leave a long gap between steps 1 and 2: the button appears only for a while after a
> blocked launch. If it isn't there, double-click the app again and go straight back.
>
> **Control-click → Open no longer works.** Apple removed that shortcut in macOS Sequoia (15);
> System Settings is the only route on Sequoia and later.
>
> These steps are what the app's signature state *should* produce — Apple's own
> `syspolicy_check` reports notarization as the only remaining problem — but nobody has yet
> launched a quarantined copy of a current build to watch which dialog appears. If you see
> something different, please [tell us](https://github.com/talirezun/the-curator/issues).
>
> **If macOS instead says the app *"is damaged and can't be opened"*** — and offers no Open
> Anyway button — **you have a build from `v3.30.0` or earlier.** Those shipped with a
> *broken* signature (a header declaring sealed contents the bundle did not have), which is a
> different and worse Gatekeeper class than "unidentified developer". **The fix is to download
> `v3.31.0` or later**, where that class is gone. If you must open an old build first:
>
> ```bash
> xattr -dr com.apple.quarantine "/Applications/The Curator.app"
> ```
>
> then open it normally. (Don't disable Gatekeeper system-wide to get around this.)

**One optional extra the browser install has no equivalent for:** a **menu bar icon** showing
what your agents have just saved, so you can check your state is written without leaving
what you are doing — a **save pulse** drawing the last seven days (with a "Saves by tool"
submenu, one strip per tool), then the last 24 hours' active work — one row per project and
tool, newest first, up to five rows with the rest behind a "+N more" — each with a coloured
freshness dot. Idle projects and your domains fold into one row each, and a single notice
appears when one tool's save replaced another's (since v3.74.0). It is **off by default** —
a fresh install has no agent memory, so an on-by-default icon would have nothing to show — and
lives in **Settings › General › Menu bar icon**.
See [docs/user-guide.md § 6b](user-guide.md#6b-the-menu-bar-icon-mac-app).

**After that it updates itself.** **The Curator → Check for Updates…** (or Settings → General)
downloads the new version, verifies it against the sha256 GitHub publishes on the asset, and
swaps it in, showing progress as it goes. You do not come back to this page for updates — the
download is for a first install. An update installed this way carries **no Gatekeeper prompt
at all**, because macOS flags a file your *browser* downloads but not one the app fetched itself
— measured, with the browser download kept as the control.

**One limit, stated rather than glossed:** no automated run has ever replaced a real installed
application. The swap is proven against a real signed bundle in a test folder, and the design
makes a half-replaced app impossible — either the old one is complete or the new one is — but
the first real update is the first real test.

Your knowledge is plain markdown in a folder you chose, so nothing above affects it. Coming
from the shell installer below? Your wiki comes across untouched; you re-paste your API key and
press **Connect** in Projects → Connect an agent — and point the app at your existing folder, which is
[one button and one trap](user-guide.md#pick-the-folder-that-contains-your-domains). The
decisions behind the packaging — and, for each, whether code exists yet — are in
[docs/desktop-app-decisions.md](desktop-app-decisions.md).

### Option B — One-command installer (Mac, no download)

```bash
curl -fsSL https://raw.githubusercontent.com/talirezun/the-curator/main/install.sh | bash
```

The script auto-detects and installs Node.js if needed, clones the repo, installs dependencies and
builds **The Curator.app**. When it finishes the app opens automatically, and a first-run guide
points you to API key setup.

> **Pin it to your Dock** — and note that closing the browser tab does *not* stop the server; it
> keeps running on virtually no CPU, so the Dock icon reopens it instantly. That, quitting properly
> and rebuilding the app are all in [docs/mac-app.md](mac-app.md). The repo also ships a
> `research/` folder of second-brain articles that the app does not need — delete it for the disk
> space if you like.

### Option C — Manual setup (Windows / Linux / Mac)

**There is no Linux app**, so this is the way in on Linux — and it is a first-class one: add,
Ask, wiki, MCP, back up and Health are all here. (On Windows use the
[Windows app](../README.md#download) or the [one-line install](#windows--one-line-install)
above; the steps below also work there if you prefer to manage Node and git yourself.) The Node
server runs anywhere Node 18+ runs; only the `.dmg`, the Mac one-command installer and the
auto-built `.app` Dock launcher are macOS-specific, and only the `.exe` is Windows-specific.

**Prerequisites:** [git](https://git-scm.com) · [Node.js](https://nodejs.org) — **the current LTS
recommended**, 18 is the minimum · an API key from
[Google Gemini](https://aistudio.google.com/app/apikey) (free tier available),
[Anthropic](https://console.anthropic.com/) (paid only) or
[OpenRouter](https://openrouter.ai/) (one key onto many vendors) ·
[Obsidian](https://obsidian.md) for the graph (free, optional).

```bash
git clone https://github.com/talirezun/the-curator.git
cd the-curator
npm install
CURATOR_NO_OPEN=1 npm start
```

Then open **http://localhost:3333**. Stop it with **Ctrl+C**. To update, stop it, run
`git pull && npm install` in the `the-curator` folder, and start it again.

> **Linux notes:** the Dock-app button is macOS-only, and the folder picker needs `zenity`, `kdialog`
> or `yad` (otherwise paste the path); add, Ask, wiki, MCP, back up and Health work identically. Set `DOMAINS_PATH=…` to point at your knowledge folder.
> `CURATOR_NO_OPEN=1` keeps the server from trying to open a browser for you.
>
> **Connecting your AI tools:** one place, **Setup › Connect your AI agent**, on macOS, Windows and
> Linux. It connects the Claude app, Claude Code, Codex, Antigravity and OpenCode in one press where
> your operating system is verified, and any other agent harness through one prompt your agent runs.
> It refuses with a reason rather than guess. What it needs and what it writes: [the chapter](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do).

> **Install with a coding agent** — Claude Code, Cursor, Cline and friends can do the whole thing
> from one pasted prompt: [User Guide § 20](user-guide.md#20-install-with-a-coding-agent).

> **First time?** The [User Guide](user-guide.md) covers every step in plain language —
> getting a key, real cost estimates, using the Ask, and setting up Obsidian. For the whole
> product in one document — every capability, the scenarios it serves, and what it deliberately
> does not do — read the [Product Overview](product-overview.md).

---
