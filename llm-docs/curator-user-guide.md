# The Curator — installing and using the app

## Can you walk me through setting it up, step by step?

Yes. Coach one stage at a time, in this order, and skip what the person does not need (a writer may never connect an agent; a builder may skip Ask). The details of each stage are in the answers below.

1. **Install.** Mac: download the .dmg for an Apple or Intel chip, drag **The Curator** into **Applications**, open it, then **System Settings → Privacy & Security → Open Anyway** the first time. Windows 10 or 11: open the installer, on "Windows protected your PC" press **More info**, then **Run anyway**, then **Next** and **Finish**. Linux or a terminal: the one-line installer or the manual setup.
2. **Setup opens by itself** on the right, headed **Setup · N left**. It shows ONE card, the next thing to do; close it with × and reopen it from **Setup** at the bottom of the rail. A **Fix in Setup** button anywhere opens it at the right step.
3. **An API key** (only to build a wiki or Ask; "I only use agents" skips it). **Where to get one** opens the providers' key pages (Google Gemini has a free tier). Paste it in **Settings → AI model & keys**: **Add key**, then **Save**. The same page names the one model every AI job runs on.
4. **A domain and the first source.** **Your brain → New domain**: a name, a template (**Generic** is the good default), **Create domain**. Open its **Add** tab, drop a PDF, Markdown or text file, check the price, press **Add 1 to the wiki**. Then **Ask** a question; **Show this answer on the map** lights the pages it used (the Map, from the Constellation release).
5. **Connect an agent harness.** Setup › **Connect your AI agent**: pick the harness and what it is for (**Knowledge**, **Build a project**, **Join a team**), then **Connect it for me** (a preview, then one press, Undo for 30 days) or **Let my agent do it** (copy one prompt into the agent). Quit the Claude app first (the button reads **Connect after quitting Claude**). Restart the harness; the checklist turns green at its first real call and save.
6. **The instruction file.** For a project, Setup adds The Curator's short section to `CLAUDE.md` (Claude Code) or `AGENTS.md` (Codex, Antigravity, OpenCode). In a team's repository choose **Keep it on this computer only**, or commit and push it so your other computers get it with `git pull`.
7. **Backup.** **Backup** in the rail: your private GitHub repository's address and a GitHub token for Backup, **Starting direction**, **Connect**, then **Back up now** whenever you stop.
8. **A second computer.** Install, then answer Setup's **Already using The Curator on another computer?** with yes: **Add this computer** connects the SAME repository with **Start from GitHub's copy**, then each harness, then each project's folder. It asks once **Keep your computers in step automatically?**: **Keep them in step** turns on the fast lane (handoffs and Tasks in about 2 minutes), **Not now** keeps Backup only. Three routes: Backup (your knowledge folder), the project's own git (`CLAUDE.md`, `AGENTS.md`), this computer only (connections, keys).
9. **Orchestrate (optional, two or more agents on a project).** Setup › Orchestrate: **Who plans** (one agent), **Who builds** (the others), **Orchestrate ‹project›**, then **Copy "continue" prompt** into the planning agent.
10. **Remove an agent harness** from this computer: its item in Setup › **Remove from this computer…**, read the preview, **Remove** (or **Keep it**). Undo for 30 days.
11. **A team (optional).** **Team's brain → Start a Shared Brain** (the admin) or **Join a Shared Brain** with the invite code the admin sent and your own GitHub token.
12. **Keep it healthy.** A domain's **Health** tab checks for free; **Repair N pages · free** fixes the safe ones, and every fix can be undone for 30 days.
13. **When something fails**, every error ends with a line "Technical detail (for support): … (code: …)". The code's meaning and fix are in the error catalogue (curator-errors).

## Where do I download The Curator?

Each link downloads the newest version directly.

| Your computer | Download link |
|---|---|
| Windows 10 or 11 (64-bit) | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe |
| Mac with an Apple chip (M1 and later) | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg |
| Mac with an Intel chip | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg |
| Linux | No app. Use the browser install; see "How do I install it on Linux?" |

To tell which Mac you have: Apple menu, then **About This Mac**. "Chip: Apple M…" means an Apple chip; "Processor: Intel…" means an Intel chip.

| Computer | Step 1 | Step 2 | Step 3 |
|---|---|---|---|
| Windows | Open the downloaded file | On the blue **"Windows protected your PC"** screen, click **More info**, then **Run anyway** | Click **Next**, wait, then **Finish**. The Curator opens |
| Mac | Open the downloaded file and drag **The Curator** into **Applications** | Open The Curator. macOS stops it the first time: click **Done** | **System Settings → Privacy & Security**, scroll to **Security**, click **Open Anyway**, confirm, then open The Curator again |

The warning appears because the app is not yet signed by Microsoft or Apple. After the first install the app updates itself. Every file of every version is on the Releases page: https://github.com/talirezun/the-curator/releases

## What do I need before I install it?

| Requirement | Detail |
|---|---|
| Computer | macOS, Windows or Linux. There is a Mac app and a Windows app; Linux uses the browser install. |
| AI API key | One key from Google Gemini, Anthropic Claude or OpenRouter. Nothing works without one. |
| Node.js 18 or later | Not needed for the Mac app or the Windows app, which bundle their own. Needed for the browser install; the one-line installers put it in for you on a Mac and on Windows. |
| Obsidian | Optional, free, for the visual graph: https://obsidian.md |
| git | Needed for Backup and for updating a browser install. The Windows app carries its own; the Mac app uses the Mac's. |

| Computer | Use | Where |
|---|---|---|
| Mac | The Mac app | The download links above, and the next question |
| Windows | The Windows app (recommended), or the one-line browser installer | See "How do I install the Windows app?" and "How do I install it on Windows?" |
| Linux | The manual install, or let your coding agent do it | See "How do I install it on Linux?" |

All of them are the same program, one codebase and one release: the Mac app and the Windows app are a window around the same local server the browser install runs, so every screen looks the same. They differ in how they launch, update, where data lives by default, and how they start the MCP server.

## How do I install the Mac app?

1. Download the app for your Mac (links above; about 140 MB, because it carries its own runtime).
2. Open the downloaded file and drag **The Curator** into **Applications** (the window includes an Applications shortcut).
3. Open it. macOS refuses the first launch — see the next question.

No Node.js and no Terminal needed. Data lives in `~/Library/Application Support/The Curator/`, the log in `~/Library/Logs/The Curator/curator.log`. You download it once; after that it updates itself. The Intel build comes from the same automated build but has never been run on Intel hardware.

## Why does macOS say the app is blocked or damaged?

The app is ad-hoc signed (sealed against tampering) but has no Apple certificate and is not notarized, so macOS cannot tell who built it. An Apple Developer enrolment is in progress. Until then you allow it once:

| Step | What to do |
|---|---|
| 1 | Open the app. macOS says it cannot verify the developer. Click **Done**. |
| 2 | Go to **System Settings → Privacy & Security**, scroll to **Security**, and click **Open Anyway** next to the message about The Curator. |
| 3 | Confirm. It opens normally from then on. |

Do not leave a long gap between steps 1 and 2 — **Open Anyway** only appears for a while after a blocked launch. On macOS Ventura and Sonoma (13 and 14), right-click → **Open** → **Open** still works; on Sequoia (15) and later it does not. If you see a different dialog, report it on GitHub.

If macOS says the app **"is damaged and can't be opened"** with no **Open Anyway**, you have a build from v3.30.0 or earlier, which shipped with a broken signature: download the current version. Later updates do not repeat any of this, because the app fetches its own updates.

## How do I install it with one command on a Mac?

Open Terminal and paste this single line:

```
curl -fsSL https://raw.githubusercontent.com/talirezun/the-curator/main/install.sh | bash
```

The installer installs Node.js and git if missing, downloads the project into `~/the-curator`, installs dependencies, builds **The Curator.app**, and opens the app in your browser. Then open Finder, go to `~/the-curator/`, and drag **The Curator** into your Dock; one click launches everything from then on. You run the command once.

## How do I install the Windows app?

1. Download the installer: https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe . It needs 64-bit (x64) Windows 10 or 11; there is no ARM build yet.
2. Open it. Windows shows **"Windows protected your PC"** because the installer is not code-signed yet: click **More info**, then **Run anyway** (once, on the first install).
3. **Welcome** (click **Next**), installing (wait), **Finish** with **Run The Curator** ticked. The app opens and its Setup panel takes over.

No administrator prompt, no folder to choose, no terminal: the app carries its own Node.js and git. It installs for your Windows account only, in `%LOCALAPPDATA%\Programs\The Curator`, with a **The Curator** shortcut on the Desktop and in the Start menu.

| What | Where |
|---|---|
| Your knowledge, API keys, settings and Backup history | `%LOCALAPPDATA%\TheCurator\App` (knowledge in `App\domains`, unless you choose another folder). Never touched by an update or an uninstall. |
| Logs | `%LOCALAPPDATA%\TheCurator\logs\curator.log` |
| The bundled git (for Backup) | MinGit from Git for Windows, inside the program folder; you do not need Git for Windows and it never opens a sign-in window. Licences are in `resources\THIRD-PARTY-NOTICES.txt`; GPL, LGPL and MPL sources are attached to the same GitHub release. |

**Uninstall:** Settings, Apps, Installed apps (Windows 10: Apps & features), **The Curator**, Uninstall. That removes the program and shortcuts only; your data stays in `%LOCALAPPDATA%\TheCurator\App`, so installing again brings everything back. To remove your data, delete that `App` folder — not the whole `%LOCALAPPDATA%\TheCurator` folder if you also have the browser install, whose private Node.js and git are there.

**Folders on Windows.** When you choose a knowledge folder the app checks Windows' rules and says in plain words what is wrong, changing nothing: OneDrive busy or not running; Controlled folder access blocking a protected folder (Documents, Desktop, Pictures, Music or Videos) (choose another, or allow The Curator in Windows Security, Virus and threat protection, Manage ransomware protection, Allow an app through Controlled folder access); a path over 247 characters (warning over 120); a reserved name such as CON; a whole drive such as `D:\`; an unreachable network folder; a read-only folder; no drive letter; or the app's own program or working folders, however the path is spelled. If the folder already set breaks a rule, the app reads and writes nothing there and the Domains page says why; move it with File Explorer into your user folder and choose it again.

**"The Curator could not start" because its program files are incomplete:** nothing was read or changed. Download the installer again and run it; the app finds your notes and settings.

## How do I install it on Windows?

Two ways, neither needing administrator rights: **the Windows app** (recommended; previous question) or the **one-line browser installer**, which runs The Curator in a browser tab. For the browser installer, press Start, type `PowerShell`, open **Windows PowerShell** (not Command Prompt), paste this and press Enter:

```
irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex
```

It takes 2 to 5 minutes and needs 64-bit Windows 10 (1809 or newer) or 11 and about 500 MB free. It downloads its own private Node.js (24 LTS) and git (checked against fixed checksums), puts the app in `%USERPROFILE%\the-curator`, and opens it in your browser. It leaves two icons, on the Desktop and in the Start menu folder **The Curator**: **The Curator** starts it, **Stop The Curator** stops it. With the Windows app also installed, all three names end in **(browser)**, so neither overwrites the other. Knowledge lives in `%USERPROFILE%\the-curator\domains`. To update, press Update in Settings or run the same command again (it repairs and updates, never touches notes, keys or settings). For another port, put `PORT=3334` in the `.env` file there. Logs: `%LOCALAPPDATA%\TheCurator\logs` (`server.log`, `install.log`). It stops with a plain message for a locked-down PowerShell, 32-bit or too-old Windows, under 500 MB free, a different signed-in account, or a program such as Claude Desktop still using its Node.js (quit it and re-run). If `irm` is "not recognized", you are in Command Prompt.

## Can I have the Windows app and the browser install on the same PC?

Yes. They keep separate settings and copy nothing from each other. To open your existing notes in the app: double-click **Stop The Curator**; in the app, **Settings → Knowledge folder → Choose folder** and pick `%USERPROFILE%\the-curator\domains` (nothing is copied or moved); paste your API key again; if you used Backup, connect it in the app to the same repository and it carries on the same history; then connect the Claude app again in **Setup › Connect your AI agent**. Run only one at a time; the app warns "Another Curator is running over this same knowledge folder".

## How do I install it on Linux?

Linux runs the browser install, the same program. You need git and Node.js (current LTS recommended, 18 minimum).

```
git clone https://github.com/talirezun/the-curator.git
cd the-curator
npm install
CURATOR_NO_OPEN=1 npm start
```

Then open **http://localhost:3333** in any browser. Stop it with Ctrl+C.

| Setting | What it does |
|---|---|
| `CURATOR_NO_OPEN=1` | Stops the server trying to open a browser for you. |
| `DOMAINS_PATH=/path/to/your/knowledge` | Puts your knowledge folder somewhere other than `~/the-curator/domains`. The folder picker needs zenity, kdialog or yad on Linux; otherwise paste the full path. A folder set in **Settings → Knowledge folder** takes priority. |
| `PORT=4000` | Changes the port if 3333 is taken. |

To update, run `git pull && npm install` in the `the-curator` folder and restart the server.

## Can my coding agent install it for me?

Yes, and on Linux it is the easiest route. On Windows, tell the agent to run the one-line PowerShell installer. Any CLI-aware coding agent (Claude Code, Cursor, Cline, Aider, GitHub Copilot CLI) can do the clone, `npm install`, the Mac app build and the first launch. The user guide on GitHub has a copy-paste prompt for this, which tells the agent not to ask for your API key: you paste that into the app yourself.

## Where do I get an API key, and which provider should I pick?

| Provider | Free tier | Notes | Where |
|---|---|---|---|
| Google Gemini | Yes, with strict daily quotas | Recommended. The lowest pay-as-you-go cost and the app's default. | https://aistudio.google.com/app/apikey |
| Anthropic Claude | No, paid only | Defaults to Claude Haiku 4.5. Claude Haiku 5.5 is far cheaper, can build the wiki, and is what Settings recommends for add: it kept 88% of the facts against 39% for Gemini's default on a 7 November 2026 test. | https://console.anthropic.com/ |
| OpenRouter | Free `:free` models exist for Ask, with a daily request cap; none is listed for building the wiki | One key onto many vendors. It can build your knowledge on several hand-measured paid models, listed live in Settings. | https://openrouter.ai/keys |

Gemini key: sign in at the link, click **Create API key**, copy it (starts with `AIza`, about 40 characters). Strongly recommended: **Set up Billing** in the same console. The free tier is enough to try a few articles, but Gemini 2.5 Flash Lite there is capped at 15 requests per minute, 1,000 per day and 250,000 tokens per minute, and a batch of 5 to 10 PDFs can stall with `429 RESOURCE_EXHAUSTED`. Most paying users spend 1 to 10 euros a month.

An API key is like a password. Never share it or post it.

## Where are my API keys stored?

In `.curator-config.json` on your own computer, written with permissions `0600` (only your user account can read it; on Windows the file is in your own user folder, readable only by you and administrators). Keys are never committed, never backed up, and sent only to the provider you call — directly, through no project server.

The browser install can also read `GEMINI_API_KEY=...` from a `.env` file; keys saved in Settings take priority, and a `.env`-only key does not tick off Setup. The Mac and Windows apps use Settings only.

## What happens the first time I open it?

A **Setup** panel opens on the right on a new install and never blocks the app. Its head reads **"Setup · N left"**: what Setup can fix on this computer. It opens on ONE card, the next thing to do: **Connect…** or **Update…** shows what will change, then one button writes it and leaves one line with **Undo**; **Let my agent do it** copies a prompt instead. The sections: **Get started** (an API key and a first domain; "I only use agents" skips the key), **Your brain** (a first source, then Ask), **Connect your AI agent**, **Team's brain** and **Messaging** (optional), **Agents' brain** (a project, its brief, its agent instructions and a first handoff), and **Orchestrate** (optional, never counted). **What you came for** (four ticks) decides what counts, so a first run reads "0 of 4 ready" on every computer; a section that is not ready is a Needs you row on Home with **Fix in Setup**. Close it with **Close Setup** or the ×; it does not reopen by itself. Reopen it from the **Setup** entry at the bottom of the rail (its ring shows N/M, with a ◆ when a section needs you) or any **Fix in Setup** door.

## How do I orchestrate several agents on one project?

For one person. Open **Setup › Orchestrate**, or **Orchestrate this project** on the project's Setup line (offered once two or more agents have saved on it). Step 1 chooses the one agent that plans; step 2 lists the others, ticked. The app writes one setting and never the plan: the planning agent writes the Tasks (`SPEC.md`) when asked to continue, and the others report on their own tasks. The project's first tab then reads **Tasks**: a list in Simple, a Board in Pro, with six states (To do, In progress, In review, Merged, Blocked, Canceled). A blocked task, or a merge that touches money, security or your data, shows as Needs you. Home's **Who is working where** shows each agent's task. Undo works for 30 days, and turning it off keeps every file. Full chapter: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13f-orchestrate-a-project-several-agents-one-plan

## How do I connect my AI agent?

Setup's **Connect your AI agent** section: pick the agent harness (the app an AI agent runs in) and what it is for (**Knowledge**, **Build a project**, **Join a team**), then either **Connect it for me** (a preview, a kept copy of each file, Undo for 30 days, then a live checklist that turns green at the harness's first real call and save) or **Let my agent do it** (one prompt your agent runs as `my-curator setup`). Five harnesses are automatic (Claude app, Claude Code, Codex, Antigravity, OpenCode); every other one is Custom. Claude Code reads `CLAUDE.md`; Codex, OpenCode and Antigravity read `AGENTS.md`; the Claude app's chat reads none. Setup never installs hooks, commits, or edits text you wrote inside The Curator's section, prefers adding to an existing file, and "Keep it on this computer only" keeps a new file out of a team repository. The Claude app's settings are written only with the app fully quit (the button reads Connect after quitting Claude); its skills are two ZIP files you upload yourself. Restart the harness when Setup says to. What each press writes, per operating system: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do

An older agent-instructions section in `CLAUDE.md` or `AGENTS.md`, or older skills, show **Update available · still works**: one optional **Update** button, never a need, never counted in "N of M".

To undo a connection on one computer: Setup › the agent harness › **Remove from this computer**: a preview, only The Curator's entry and skills come out, Undo for 30 days.

## What do the states of an agent harness on a project mean?

Every screen (Home, the sidebar, Setup, the project page) uses one state per harness and project. **Can continue**: everything is in place here and it has read the project or saved it from this computer (a read is enough since 4.19.0). **Needs you**: a piece is missing on this computer (◆, counted, with **Fix in Setup**). **Ready to start**: connected here with nothing to fix, but it has not read or saved this project here yet (quiet, not counted; say "continue" in it). **Not on this project**: it has never saved the project anywhere, so it raises no notices there until its first save or read, or until the orchestrator gives it a task. **Not connected here · removed from this computer**: you used **Remove from this computer** (quiet). An earlier Curator section in an instruction file is a grey **Update available · still works**. **Claude Code (terminal)** is the command-line Claude Code, named apart from the Claude app's Code tab. A harness is **in use** on this computer when its connection is open now, it called The Curator from here in 14 days, saved this project from here in 30, or was added here; only those raise ◆, the others read "Set up later". Details: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#which-harnesses-count-on-a-project-v4180

## How do I connect a provider?

**Settings → AI model & keys**. Under **Providers** each provider has one row: its name, **Ready** or **Not connected**, the key's last four characters, and one button.

| Button | On which row | What it does |
|---|---|---|
| **Add key** | A provider with no key | Opens the field to paste one in. Click **Save**. |
| **Replace key** | A provider that already has one | The same field, over the existing key. |
| **Disconnect** | A provider that already has one | Removes that key entirely. |
| **Test this key** | OpenRouter only | Checks the credential with OpenRouter. Spends nothing; confirms the key, not any model. |

Local models (Ollama, LM Studio, llama.cpp) are not supported yet; Pro names them in one sentence.

## Which model builds my wiki, and how do I change it?

**Settings → AI model & keys → Your AI model**. Add, Health, Save to wiki, Shared Brain and reading plans all run on this one model (one model keeps the prompt cache warm and one bill to read). It shows the model, its provider and what a typical article costs, for example "Gemini · about $0.04–$0.07 for a typical article". Pro adds the model id, price per million tokens and when it was checked. One sentence says where the choice came from:

| The page says | It means |
|---|---|
| follows the app default | Nobody chose it. A Curator update can move you. |
| You chose this one | Your pick; updates will not move you. **Follow the app default** undoes it. |
| Set by `LLM_MODEL` | An environment variable outranks anything you click here. |
| not the one running | Your chosen model was refused on read and the app fell back. Choose again. |

**CHEAPEST MEASURED** names the cheapest measured model for your connected keys, with **Use it** (it says cheapest, never best). A **Recommended for add** line, when there is one, says why, with its own **Use it**. In Pro, **Change…** opens the full list and **Used by** lists the jobs on the model.

The rule that surprises people: saving a key connects that provider and nothing else. It builds your knowledge only if nothing else already does (in practice, your first key). Choosing a model from another provider switches the bill with it. If you disconnect the building provider, the lane falls to the cheapest measured model you have connected, and the app says so.

Ask is a separate lane, chosen per message in the composer.

## How is Claude Haiku 5.5 priced, and which Anthropic models are offered?

Claude Haiku 5.5 costs $0.10 in and $0.50 out per million tokens, a tenth of Haiku 4.5, on any call whose prompt is up to 100,000 tokens; a call over that pays five times as much on every token. A conversation question stays far below the line; the first call of adding a source into a large wiki does not. The Curator charges each call at its own rate, and estimates and the budget cap assume the higher rate for any call that could cross. On a 3,300-page wiki it cost under half of Haiku 4.5 per add. The Anthropic default stays Haiku 4.5. Offered: the current generation and the one before (Haiku 5.5 and 4.5, Sonnet 5.5 and 5, Opus 5.5 and 5). A saved pick of a retired model moves forward to the same family's newest, with a one-time note.

## How do I start and quit the app?

**The Mac app.** Open it from Applications or the Dock. It opens in its own window, no browser tab, and picks a free address each launch (no `localhost:3333`).

| You do | What happens |
|---|---|
| Close the window, red button or Command-W | The window hides; the app and any work keep running. |
| Click the Dock icon again | The same window comes back. |
| Open The Curator a second time | "The Curator is already running"; the existing window comes forward. |
| Quit, Command-Q or Dock icon → **Quit** | If an add, compile or update is running, **"Quit now?"** offers **Keep working** (default) and **Quit anyway**. |

**The Windows app.** Open it from the Start menu or Desktop; one copy runs at a time. With the tray icon off (default), closing the window quits, asking first if a write is running. With the tray icon on, closing hides it to the tray; quit with **Quit The Curator** in the tray or **File → Exit**. **Help** holds **Check for Updates…** and **About The Curator**.

**The browser install.** Click **The Curator** in your Dock, or run `node src/server.js`, then open http://localhost:3333.

| You do | What happens |
|---|---|
| Close the browser tab | The server keeps running at near-zero CPU. |
| Click the Dock icon again | The tab reopens and reconnects. |
| Right-click the Dock icon → **Quit** | The server stops. |
| Press Control-C in the terminal | The server stops. |

There is no **Stop server** button, deliberately. Quitting the browser install does not warn about work in progress, so do not quit during a long add.

## How do I update to a new version?

**The Mac app updates itself.** **The Curator → Check for Updates…** in the menu bar, or **Settings → General → Software update → Check for updates**. It downloads, checks, swaps in and restarts, with no Gatekeeper prompt; your brain, keys and Backup settings are untouched. If a check fails it says why and your current copy keeps working. If it says the release list from GitHub did not arrive in full, the connection was slow: try again.

**The Windows app updates itself.** **Help → Check for Updates…** or **Settings → General → Software update**, then **Download and install**. The setup program is downloaded to `%LOCALAPPDATA%\TheCurator\updates` and checked (size, SHA-256 and version must match GitHub's; a failing file is never run). **Restart and finish** closes the app, installs silently and reopens it; your data is never touched. If Claude Desktop is connected, it keeps a copy of the app running, so the update stops before changing anything and offers **Close the connection and update** (then quit and reopen Claude Desktop), or quit Claude Desktop and press **Restart and finish** again. If an update does not finish, the app says so; the log is `%LOCALAPPDATA%\TheCurator\logs\update-install.log`, and running the kept setup (or the installer downloaded again) repairs the app with your data intact. Let an agent's save finish before **Close the connection and update**. If your Windows user folder name contains an apostrophe, quit The Curator yourself before running an installer by hand.

**The browser install updates in place.** **Settings → General → Check for updates**, then the install button; it replaces its program files, reinstalls dependencies and restarts. From the terminal: `cd ~/the-curator && git pull && npm install`, then restart. If your local build is newer than the published one (you work on the code), no install button is offered, so your commit is not discarded.

With Pro on, **Settings → General** shows which install you have (the **This install** line, and **Install mode** in System check: "Source install (git checkout)" or "Packaged app").

## How do I find my way around the app?

A narrow icon rail down the left edge, each icon named underneath; then a contextual panel; then the main column. Under 1100px wide the panel narrows (and Setup sits across the top instead of the right side); under 800px it folds away and a **Sidebar** button at the top of the rail slides it out. The mark at the top of the rail takes you **Home**.

| Rail item | What it is for |
|---|---|
| Home | **Who is working where** first: this computer live — each agent harness "in use now" (asked The Curator within 10 minutes), "open now" (connected, not asked yet) or "used 3 days ago"; harnesses not in use fold into "Set up later here: …". Each other computer "as of its backup", with which harnesses were open and their last saves. Then **Needs you**: one list across the brains and Backup, one row per need, one button (priced when it costs money). An optional need offers **Not now · back in 3 days** (this computer only; never on Backup needs, failures, refusals or costs). Then one card per brain. A Backup need and another computer's newer notes are ONE row with **Back up now**. Pro adds a 24-hour activity strip. |
| Your brain | Your domains: pages, health, adding sources. |
| Team's brain | Your **Shared Brains**: one table (Shared Brain · From your domain · You send · You get, one button per row) and one page per Shared Brain. |
| Agents' brain | Your projects: a notebook your agent harnesses share. |

**Ask** is a button in each brain's header (and on Home); it answers one domain's wiki at a time. **Add** and **Health** are tabs of a domain's page. At the bottom of the rail: the theme toggle, **Setup**, **Backup** (the page "Backup and your computers", button **Back up now**), the **Pro** switch and **Settings**.

The first launch lands on Domains; after that the app opens where you left off. Reading a wiki page is an overlay over the main column (close with Escape, a click outside, or its cross). Pages keep their scroll when you come back; Ask opens at the newest message.

## What is Pro mode? I can't find a control the guide describes

One switch, **Pro**, on the rail directly above **Settings** (also in **Settings → General**, Appearance). Off (the default) is the **simple** layout: each screen answers in a sentence and gives the next step. On shows every detail and control, in tables. They are **two layouts of the same data**: a warning, cost, result, refusal or confirmation is never Pro-only, every task can be finished with Pro off, each thing has one name in both, and a non-default Pro setting is said in words in Simple. It is free and saved on this computer only. Pro adds, for example: in **Ask** the Project, length and Model pickers, the From filter, Select, and each answer's model, tokens and the What was read table; in **Settings** the full key rows, per-million rates, All models and Test on my knowledge, Spending limits fields and the System check table; on a **domain's page** and **Projects**, the full tables. Controls marked (Pro) in these files appear only with Pro on. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#7c-simple-and-pro

**When guiding someone through a screen, first ask whether Pro is on** (the Pro switch at the bottom of the left rail, or Settings → General). If they cannot find a control marked (Pro), tell them to turn Pro on; it changes nothing the app does.

## What do the small dots and bars on a row mean?

Five visual channels, the same everywhere (the Mac menu bar icon included):

| Channel | What it shows | Example |
|---|---|---|
| **Identity dot** | Which domain — one of twelve colours, stored with the domain, so it never changes when other domains are added, deleted or renamed | A domain's dot in the sidebar or Ask |
| **Freshness dot** | How recent a reading is, as a tier | The dot beside "saved 41 min ago" |
| **Clock + age** | How recent, in words | "saved 41 min ago" |
| **Depth bar** | Size or share against a named total | Issues per category in Health, a document against a 200 KB budget |
| **Tone** | ok, warn, danger or quiet — only as a mark (border, rule, icon), never coloured text | A status line |

No identity colour is used for freshness, danger or warnings. A depth bar turns danger-toned only when its named budget is exceeded, and says so in words too.

## What is on a domain's page?

At the top: the domain's colour dot and name, **one state line** such as "312 pages from 53 sources · last added 2 days ago" with a health mark (**◆ 3 choices wait** in amber, **○ 2 free repairs** in grey, **Healthy** with a tick, or **○ Health not checked yet**; ◆ counts choices everywhere, never every open issue), then **Goes to**: one link per Shared Brain the domain sends to (with "◆ 23 pages to send") and its projects. A read-only copy says **Comes from** its Shared Brain. Buttons: **Ask ‹domain›** and **···** with **Rename…**, **Projects…**, **New project…**, **Shared Brain…**, **Join a Shared Brain…**, **Start a new Shared Brain…** and **Delete…**. Tabs: **Add · Pages · Health**; **Pages** opens first, an empty domain opens on **Add**, and your last tab wins.

| Tab | Simple | Pro |
|---|---|---|
| **Add** | The drop card, each staged file's price, one **Add N to the wiki** button with the total, Added recently. Before a file: "AI model: ‹model› · about $0.04–$0.07 for a typical article". Not on a read-only copy. | + tokens and AI calls per file, **Change** beside the model |
| **Pages** | What it holds (Entities, Concepts, Summaries, with counts) and Sources added per week over 12 weeks. Then a search box, chips All · Entities · Concepts · Summaries, and rows newest first: a kind tag, one figure ("from 4 sources", "23 links in") and an age | (Pro) a sortable table (Page · Type · Path · Links in · Links out · Size · Changed), **Columns**, a **Wiki · Foundations · All** lens, and **Domain files**: `CLAUDE.md`, `wiki/index.md`, `wiki/log.md`, the originals in `raw/` (originals are not backed up) |
| **Health** | Health; the badge is the count from the last check | Same |

Every row opens in the right-side reader; a Source's reader shows its original file (**Reveal in Finder**) or says it is not on this computer. On a large domain 150 rows are drawn at a time, with **Show more**.

## What is a domain, and how do I create one?

A domain is a focused knowledge silo: a dedicated wiki for one topic, with its own AI schema, pages, conversations and Obsidian graph cluster. Domains are siloed from each other by default.

Click **Your brain** in the rail. The panel lists every domain under **KNOWLEDGE** with its page count. Markers: **RO** for a read-only Shared Brain; **◆ N** in amber when N choices wait in Health, a **tick** when the last check found nothing, a small hollow ring otherwise (free repairs only, not checked yet, or checked before the wiki changed). Above the list: **New domain** and **Use existing folder**.

| Action | What happens |
|---|---|
| **New domain** | A **Name**, an optional **Description**, and a **Template**: **Generic** (the good default), **Tech**, **Business** or **Personal**. The template writes the domain's starting schema, which tells the AI how to categorise what you add; you can edit it later. Nothing is written until **Create domain**. |
| **Rename** | Changes the display name at once; pages, conversations and links are kept. A read-only Shared Brain cannot be renamed. |
| **Delete** | The confirmation counts what goes: pages, its projects' memory, conversations and sources. Type the domain's folder name to enable **Delete domain**. The domain moves to The Curator's trash (`.curator-trash/domains/`), not erased: **Settings → Trash → Restore** brings it back (as `<name>-restored` if the name is taken); **Delete forever** there erases it after you type its name. The trash never backs up and never empties itself. With Backup connected, the deletion reaches GitHub and your other computers on the next Backup. |

If something else is writing to that domain (an add, a backup, an MCP write) you get "Not done — the server refused this." Wait and try again. Changes appear in the app and Obsidian at once. With Backup, run **Back up now** soon after a rename or delete.

## How do I point The Curator at wiki files I already have?

**Use existing folder** in the Domains sidebar, or **Choose folder** in **Settings → Knowledge folder**. Both open a folder picker (on Linux via zenity, kdialog or yad). If it cannot open, paste the folder's full path into the field and press **Use this folder**.

**Pick the folder that CONTAINS your domains, not a domain.** Each domain folder holds a `CLAUDE.md` and a `wiki/`.

```
the-curator/
└── domains/          <- pick this one
    ├── articles/     <- not this
    │   ├── CLAUDE.md
    │   └── wiki/
    ├── business/
    └── projects/
```

Pick one level too deep (or an empty folder, or an unmounted drive) and the app says **No domains found there**, "Looking in `<path>`", with **Go back to the previous folder**.

**While Backup is connected the folder can't change**: the app says "Disconnect Backup before you change the folder". Open Backup, Disconnect, change the folder, connect again. If the folder changes another way (for example Start fresh on a damaged settings file), Backup stops before sending anything and says to set the folder back or reconnect.

Nothing is copied, moved or converted; pointing the app at the folder is the whole migration. Redo once: your API key, Backup, and your agent harnesses in Setup › Connect your AI agent. **Choose folder** greys out while anything is writing to your wiki.

Default knowledge folder: `~/Library/Application Support/The Curator/domains` in the Mac app; your install folder, for example `~/the-curator/domains`, in the browser install.

## What file types can I add?

| Type | Extension | Example |
|---|---|---|
| PDF | `.pdf` | Research papers, book chapters, reports |
| Text | `.txt` | Articles you have copied, lecture notes |
| Markdown | `.md` | Notes from other apps, written summaries |

Only text-based PDFs work; there is no OCR. Run OCR first (macOS Preview → Tools, or `ocrmypdf`) or copy the text into a `.txt` file.

Save `.txt` and `.md` as UTF-8. A file in another encoding is still added, but letters such as č, ž, é become a replacement mark and the report names the file: re-save it as UTF-8 and add it again. UTF-16 with a byte-order mark is read correctly. The copy in `raw/` is kept exactly as uploaded.

## How do I add a document?

1. Open **Your brain**, pick the destination domain, open its **Add** tab.
2. Drop one or more PDF, Markdown or text files on **"Drop sources here"**, or press **Choose files…**. **Remove** takes one out, **Clear** empties the list. Drop on the tab itself: a file dropped elsewhere on the page is refused.
3. Each file shows its own price (for example "≈ $0.020–$0.050"). Pricing is free: no AI call, nothing uploaded. A file already read says "$0 · no AI call".
4. Press **Add N to the wiki**, which carries the total, for example "Add 2 to the wiki ≈ $0.030–$0.080". It waits while a price is being worked out, so nothing is spent unpriced.
5. Progress runs in the file's row. Two or more files run as a batch; its spending cap and "re-read files already added" are under **Options**.
6. One line says what happened — "Added "On Computable Numbers": 9 new pages · 4 updated · 1 note." — and the run tops **Added recently**.

**Added recently** lists what reached this domain, newest first (from all your computers): the source's file name, when, new and updated pages, and a tag with the run's notes. A row opens its report: new pages, updated ones, every note in full, and the cost (kept for recent runs on this computer).

What happens: the document is saved untouched to `raw/`, its text extracted, and the AI writes pages into `entities/` (people, tools, companies, frameworks), `concepts/` (ideas, techniques) and `summaries/` (one per source). Existing pages are **merged**, not duplicated. Links are repaired and made two-way, and the domain's index and log updated.

## How do I add many files at once?

Two or more files become a **batch queue**: one durable, resumable job that adds every file one at a time and survives closing the tab or restarting. The same file twice (name and size) is added once. A confirm screen lists every file largest first, any files refused, and a cost range; nothing is spent until **Start batch**. Controls: a cross per file, **Add more files**, **Clear all**, **Budget cap (optional)**, and **Overwrite existing pages for files already added**.

| Control or behaviour | What it does |
|---|---|
| Largest file first | Bigger documents build vocabulary early, so smaller ones link into a richer wiki. |
| One file at a time | Guaranteed, never parallel, so two files cannot create competing versions of a page. |
| **Pause** | Finishes the current file, then stops. Lossless. |
| **Cancel** | Stops at the next AI call. Completed work stays; the interrupted file shows **Stopped** and can be re-added with **Overwrite**. |
| **Resume** | Continues where it left off. |
| **Dismiss** | Clears a finished batch from the screen; deletes nothing. |
| Budget cap | A dollar ceiling checked between files; the file that crosses it finishes. Spend is drawn against it ("$0.04 spent of the $0.05 cap"), and an overshoot is stated in words. A model with no published price cannot take a cap. |
| Already-added files | Marked **Skipped** before any upload or AI call; Overwrite re-includes them. |

The batch pauses itself on: a provider rate limit, provider unavailable, budget cap reached, 3 failures in a row, an app restart, or the domain locked by another process. For the first two it has already retried with backoff: wait and press **Resume**. After a restart it never resumes by itself, because it will not spend while you are away. At the end: an aggregate report (completed, failed, skipped, pages, warnings, spent; "at least $X" after a cancel) and a free Health scan.

## Why does the cost estimate depend on my existing wiki?

Every add call re-sends the list of the domain's existing pages so the AI links into them instead of duplicating. That overhead is near-fixed per call, so it weighs most on short notes. Measured on a 3,300-page wiki against an empty one, the same document cost about 39 times more as a 2 KB note, 15 times as a 13 KB article, 3.3 times as a 40 KB chapter, and 2.1 times at the size cap. The confirm screen computes the real ratio for your files.

Around 15,000 characters a source moves from one AI call to the multi-phase pipeline, roughly doubling input tokens, so similar files either side of that line can price differently. The estimate is a range (low assumes prompt caching, high assumes none), not a ceiling: one measured batch came in at just over 103% of the high figure.

## How large a document can The Curator handle?

Input is capped at 80,000 characters (about 20,000 tokens) per add. A longer source gets a red **Attention** entry saying how much was processed and dropped. Over 15,000 characters a multi-phase pipeline runs: an outline, page content in batches, then an index merge.

| Document size | Behaviour |
|---|---|
| Up to about 25 pages | Single pass, 15 to 60 seconds. |
| 25 to 100 pages | Multi-phase, about 1 to 5 minutes. Reliable. |
| 200 to 300 pages, full books | Works but not stress-tested; 10 to 20 minutes. If it stalls, split by chapter. |
| Scanned, image-only PDFs | Will not work. Convert to text first. |

A still percentage with a moving timer is normal (one AI request can take a while). A frozen timer for several minutes with no error is worth refreshing and retrying. A briefly overloaded provider shows amber: "Service busy — retrying in 9s… (attempt 2/3)".

## Is it safe to add the same file twice?

Yes. `report.pdf` always lands on `summaries/report.md`, and entity and concept pages are deduplicated, so a re-add merges. The Curator recognises the file under any name and says what a press would do before spending. A changed file, or one a different model has not read, gets a real reading that adds new pages and mostly-new sentences without changing what is written. An unchanged file on the same model has nothing to add: no button, no AI call — unless a gap remains (a stub page, no Key Takeaways), or it holds figures and was read before Key Facts existed, which gets one more reading with the cost shown first.

There is no list of previously added files in the app. Originals live in `domains/<domain>/raw/` on the computer you added them on.

## What do the entries in the adding report mean?

Most are safeguards reporting what they caught. The banner's border matches the most severe entry.

| Category | Mark | What it means |
|---|---|---|
| Auto-fixed | tick, green | The AI did something wrong and it is already fixed. |
| For review | warning, amber | Cannot be auto-resolved; read it, maybe act in Health or re-add. |
| Attention | warning, red | Something material, usually truncation. |
| Info | information, blue | A note. Usually safe to ignore. |

Typical auto-fixes: an author entity added; an honorific slug redirected to the canonical one; a spelling variant (`hand-off`, `handoff`) written into the existing page with nothing lost; plain-text mentions turned into links. Typical review items: unresolved links, a page rewritten more briefly, a stub page, a summary missing a title, source or Key Takeaways, or two sources mapping to one summary name (kept separate). The two common Attention entries: truncation at 80,000 characters, and "Could not extract text from *file*" (encrypted, scanned or malformed PDF).

An issue repeated 3 or more times in one add is collapsed into one line; every page written is still listed. Names that only look alike keep both pages, for you to compare in Health. A footer reports the add's real usage: provider, model, calls, input, output and cached tokens.

## How do I get better results out of an add?

- **Use descriptive filenames.** The filename becomes the summary page's name.
- **One document per file.** Each document should get its own summary; use batch add for many.
- **Clean up copy-pasted text** (menus, cookie banners, footers).
- **Mind free-tier rate limits**: five or more documents on Gemini's free tier often hit a quota.
- **Read the warnings after each add.** Re-adding is always safe.
- **A second source on a topic you already have can cost one or two extra calls**: if the reply adds no entity or concept page although the source covers existing pages, The Curator asks the same model once more (on Gemini then Flash Lite 3.1 once). The result names the models and the extra cost.

## Does add keep numbers, prices and technical details?

Yes. A source whose value lies in specific data (pricing, a budget, a report, a contract, results, an architecture document, a spec, an API reference) gets a **Key Facts** section on its summary, after Key Takeaways, up to 40 bullets: each figure exactly as written, with unit, meaning, condition and period ("Q3 2025 revenue: €3.8M"). Endpoints, setting names, file names and versions stay letter for letter, in code style. Entity and concept pages keep their own figures, and Ask reads Key Facts when it picks pages, so it can answer and calculate from them. An ordinary article gets no Key Facts. A source with more than 40 table rows keeps a selection; the full tables stay in the original in `raw/`.

Model choice matters: on one pricing document with 29 facts, Gemini 3.5 Flash Lite kept about 19 and Claude Haiku 5.5 about 26.

Figures compound: a later source (next year's report, a changelog) is shown what existing pages say now and adds each new or changed fact with its year or version and the earlier value ("As of v1.5: port 7113 (was 7103)"); the old line stays. On a product changelog the new value reached existing pages in 8 of 9 runs on Claude Haiku 5.5, for about $0.01 extra a follow-up. Limits: technical prose may not be recognised; large tables are summarised; Ask matches words exactly.

A domain's knowledge compounds and Ask answers across it; a project's Foundations are canonical text kept verbatim for agents. Both are valid, for different purposes.

## Who sets the instructions an add follows?

Two sets. The domain's schema, its `CLAUDE.md` (scope, what counts as an entity or concept, page formats): written from the template, then yours to edit; The Curator never rewrites it. And the app's own add instructions, the same in every domain (one summary per source, a page for the author, reuse existing names, three folders, roughly 5 to 30 pages, a named product gets its own `entities/` page): you cannot edit those; they change only with a release.

## Why didn't the adding create a page for something the source was about?

The AI decides the page list and can miss something or file it in the other folder. Check, in order:

1. **The report**, in the result and in `wiki/log.md`. "Redirected to canonical" means the content went into an existing page, possibly in the other folder. A re-add never removes what a page holds: new wording joins only when at least half its meaningful words are new or it holds a new number, and the report counts "passages not added" (a word count that can drop a real point, so compare if it matters). Only a stub page is replaced. An existing page keeps its folder: move a product from `concepts/` to `entities/` by hand.
2. **Search the wiki** for a similar name in both folders.
3. **Health**: broken links to the missing name mean pages mention it and nothing was written for it.
4. **Fix it**: re-add the source (always safe), or ask your agent through the MCP to create the page.

Asking Ask why does not help: it cannot see how the add ran, and says so.

## How do I open and read a wiki page?

Click a citation under an answer, or a row in a domain's **Pages**. The page opens in an overlay; close it with **Escape**, a click outside, or its cross. It shows the path, title, a type badge (`entity`, `concept`, `summary`), tags and the formatted body, then a **BACKLINKS** list: clicking one loads that page in the same overlay, so you can walk the graph. Links inside the body are not clickable in the reader yet; use backlinks or Obsidian.

A summary page names its original document, with size and **Reveal in Finder**. "The original file isn't on this computer" is normal on other computers, because sources are never backed up.

Every page is a plain markdown file, so you can open and edit it in Obsidian or any text editor.

## How do I Ask with my wiki?

Ask your pages a question; every answer shows the pages it cites and what it cost.

1. Press **Ask** in a brain's header (or on Home).
2. Pick a domain in the composer's **Domain** picker. Ask talks to one domain at a time.
3. Click **New conversation**, or just type. An empty one offers **Try: …**, which fills the box without sending.
4. **Send** (Command-Enter on a Mac, Control-Enter on Windows); it becomes **Stop** while the answer runs.
5. The answer streams in; **End of answer** jumps to its end if you scrolled up.

Ask whether Pro is on before describing a (Pro) control.

| Part | Simple | Pro adds |
|---|---|---|
| Conversation list | **New conversation**, **Search conversations**, rows (title, domain, age) grouped by date; a trash icon deletes after a confirmation | a **From** domain filter, **Select** to delete several, message counts (Pro) |
| Head | the domain, the title, an ⓘ, **Save to wiki** once a question is asked | pages read, the project, tokens of conversation sent with the next question (Pro) |
| Each answer | the text, numbered citations, **Sources** chips named by page title, the foot line **Cost $x · Copy · Ask again**, and every notice (fallback, cut-off, provider error, a page the budget left out); "answered by ‹model›" when another model wrote it | model, tokens, time; each source's type and path; the reasoning stream; the **What was read for this answer** table (Pro) |
| Composer | the text box, **Domain**, **Send**, and one quiet line | **Project**, length (**Short · Balanced · Long**) and **Model** with prices (Pro) |

**The quiet line** under the composer says what the next question runs on, for example "Answers from your Early Computing pages · runs on Flash Lite 3.5 · about $0.001–$0.009 an answer". The range runs from a short answer on a small wiki to full reading budgets; a free model says "free", an unpriced one shows no figure (never $0.00). Every non-default Pro setting is stated here ("runs on Haiku 4.5, your pick"). With no key it says "add an API key in Settings to ask".

The AI answers only from your wiki; on a topic you have not added it says so. A citation that resolves to no page is an **unverified mention**. A decision gets a recommendation up front, a list a de-duplicated list. "This answer was cut off" means the model hit its length limit; ask a narrower follow-up.

Ask does not send the whole wiki: within fixed budgets it reads up to 50 pages and 60,000 characters of page text, plus a catalogue of other titles up to 12,000 characters. When the budget left out a better-matching page, both modes say "A matching page did not fit this answer".

## What is the Map beside Ask (Constellation)?

The Map is the 3D picture of your brain beside Ask, shipped in v4.14.0 as the Constellation release ("Map" on screen): it shows which pages an answer read and quoted and how they connect. **Show the map** in Ask's header (or **Show on the map** under Sources) opens a 3D map beside the thread: pages are dots, links are lines. The pages an answer read and quoted are lit and numbered with the same numbers as Sources; the rest go faint, and earlier answers half-lit. The camera fits the answer once it settles; the answer's **This answer is on the map** button brings the camera back after you have moved the map. Scroll zooms, drag turns, and a dot's card has **Open** and a free **Ask about this page ›**. **Connect** shows how two pages link, free. **Select** (or Shift-drag) lassoes pages; **Ask about 18 pages · ≈ $x** is the one priced button and reads only those pages, and a free line says what fits. **Layers** switch Summaries, Entities and Concepts; a switched-off type is faint, never removed, and Research, Everything or Custom sets them. The map follows the light or dark theme. **Save to wiki ▾**: Save to wiki (priced), Save this view and Copy as Markdown (free). **Clear the map** clears the selection. Map on/off and layers are remembered on this computer; **Settings › General › Map beside Ask** is Auto · Full · Light · Off, and a slow computer says "Running lighter on this computer".

## How does Ask choose the pages it reads?

On a wiki too big for one answer, in two steps. Step 1: a planning model reads a short card of every page and picks the ones to read (a light model unless Pro picks another in Settings › AI model & keys). Step 2: those pages are read in order with a fair share of the budget each, and your chosen model writes the answer. Both calls are priced, shown as a range before you send. If planning fails, Ask falls back to keyword search and says "Pages were chosen by matching words".

"Latest" questions are dated by code: "my latest five articles" or "what did I write in October" takes the newest by publication date (or the day added), and "October" means the latest October on or before today.

For the most accurate answers, choose a model tagged **Recommended for Ask**: Gemini 3.7 Flash, Claude Sonnet 5.5 or Kimi K2 on OpenRouter. The default stays Flash Lite and never changes by itself. In the maintainer's test of 31 questions on a 3,500-page wiki, Gemini 3.7 Flash answered 23 fully, 8 partly and none wrong, about $0.03 and 24 seconds a question; light models got about 14 fully right.

## I picked a domain but the answer came from another one

The **From** filter above the list (Pro) only filters the list; it never moves an open conversation. Where a question goes is decided by the composer's **Domain** picker (or **Ask** on a domain's page). Picking another domain while a conversation is open starts a fresh conversation there, because a conversation lives in one domain's folder. The head always names the conversation's domain: check it before you send.

## Settings says Flash Lite but Ask used another model

**Settings › AI model & keys › Ask** names the model a new conversation **starts on**, until you pick one in the composer's Model picker (Pro). That pick is remembered on this computer and Settings shows it ("your pick in Ask: Haiku 4.5"). A live fallback says "‹A› was not available — answered by ‹B›. You are billed for the model that answered." To go back, pick the start model again.

## How do I change the Ask model and answer length?

Turn on Pro. The composer then shows **Project**, the length and **Model**; each is stated in the quiet line when not at its default.

| Control | What it does |
|---|---|
| **Length** | **Short** (the point and two or three key sources), **Balanced** (default), **Long** (more depth, never the whole domain). Remembered in this browser. |
| **Model** | The model that answers, with its price per million tokens and one line (warnings, measured speed). Remembered on this computer. Hidden with no key. With OpenRouter it shows a working set (current, starred, recent, measured); **browse** opens the full catalogue. |
| **Project** | Adds a project's brief, latest handoff and Always-read documents to the reading, with its own budget. |

**Ask again** (every answer's foot line, both modes) asks the same question on a model you choose; both answers stay, each with its cost, and the composer's model is unchanged. The Ask lane is sealed off: add, Save to wiki and Health keep the Settings model.

## How do I add publication dates to my older summaries?

When a source states its date (a "Published:" line, Markdown frontmatter, or a byline), Add records it as `published:` on the summary; a month alone stays a month, and a date is never guessed. Older summaries may lack it: Health shows "N summaries state when they were published · Add…"; the drawer previews the dates and **Add N dates** writes them as one change you can undo in Recent changes for 30 days. Refused on a read-only copy.

## How do I find an old conversation?

Type in **Search conversations** beside the rail; it reads messages, not only titles. Escape clears it. A no-match that looks like a question offers **Ask this in a new conversation**, which moves your text into a new composer without sending. To delete one, press the row's trash icon and confirm; several (Pro): **Select**, tick, "Delete N".

## What does Save to wiki do, and what does it cost?

**Save to wiki** turns a conversation into permanent wiki pages. It is in the head once a question has been asked.

1. Press **Save to wiki** (**Checking cost…** for a moment).
2. A confirmation names the estimated cost and where the pages land. The estimate is free.
3. Press **Save to wiki** in it. A progress card shows the step and a clock; **Cancel** spends nothing.
4. After 15 to 45 seconds the result card shows pages created and updated, and "Ran on … · $…" with the real cost.

The cost is a range; your wiki's size dominates (the same four-turn conversation was 5,740 prompt characters on a fresh domain and 12,431 on one of 180 pages). An unknown cost is never shown as $0.00: it says the model is free, or no price is on file (your provider still bills), or no provider is configured. A fallback model is named with its price before you confirm. Save to wiki always runs on Your AI model (Settings → AI model & keys), not the Ask model.

It writes one summary `summaries/<conversation-title>-<YYYY-MM-DD>-<short-hash>.md`, entity and concept pages for anything central, links and a log entry. Saving again with nothing new is refused; send another message to extend it. A conversation too long for the model says so. The conversation stays in the list.

## How do I see my knowledge graph in Obsidian?

Obsidian is a free app that reads the markdown The Curator writes and draws the network.

1. Install Obsidian from https://obsidian.md
2. Click **Open folder as vault**.
3. Open your knowledge folder (the one containing your domain folders; shown in **Settings → Knowledge folder**, with **Copy**).
4. Click the **graph icon** in the left sidebar. Each dot is a page, each line a link; bigger dots have more connections.

To colour the graph once: Graph View, gear icon, **Groups**, **New Group** three times:

| Group | Query | Colour |
|---|---|---|
| Entities | `tag:#type/entity` | Blue |
| Concepts | `tag:#type/concept` | Green |
| Summaries | `tag:#type/summary` | Purple |

Every future add is coloured automatically. **Node size → Linked mentions** makes well-connected pages larger. If new pages do not appear, press Command-R or Control-R in Obsidian, or reopen the vault.

## What does Health check and fix?

Health is the **Health** tab of a domain's page; opening it runs the free local check. A ring counts pages: fine, in a free repair, or waiting for your choice ("284 of 312 pages fine · 16 pages in 3 free repairs · 12 pages in 3 choices"), with "checked 2 min ago" and **Check again**. Under it, one list:

| Part | Promise | Rows and buttons |
|---|---|---|
| **Free repairs** | No AI, no cost, no page deleted | Missing link backs, links written with a folder name, untidy summary link lists, broken links with a known target: **Repair N pages · free**. An out-of-date page list (`index.md`): **Preview the rebuild**. |
| **Your choices** (amber, ◆) | Only you can tell | Two pages may be the same: **Review…** opens the review desk. Spelling variants, same name in two folders, nearly the same name: **Review…**, whose **Merge · deletes ‹page›** asks first. Pages nothing links to: **Suggest links ≈ $x**. Links to pages that don't exist: **Find targets ≈ $x**. |
| **Not checked yet** | An offer, not a problem | Possible duplicates: **Compare N pairs ≈ $x**. |

Each row's **›** opens the right-side drawer (each item has **Leave as is**). **Recent changes** (Undo) and **Left as is** (Bring back) are quiet rows at the end. A clean wiki reads "Nothing to look at · 8 checks · no AI". Pro draws the same list as a table. Each button answers where you pressed it; a free repair runs without asking, anything that deletes a page asks first, and a failure stays on the row with **Try again**.

An AI action names the cost, shows a plan headed "Nothing is written yet." and writes only on **Add these links** or **Apply**. Without an API key the AI buttons stay visible and disabled. The first AI action names your provider and what leaves your computer.

**Compare all N** runs the whole domain as one job: it stops by itself at 120% of what you confirmed, keeps running if you leave, has **Pause**, **Resume** and **Stop**, and after a restart reads *Paused when The Curator closed*.

Run Health after a large batch or about monthly. A scan never touches sources or conversations. On a read-only Shared Brain no fix buttons appear: fix the personal domain you contribute from.

## What does the duplicate-page scan cost, and is it safe?

It finds pages the algorithm cannot (`rag` and `retrieval-augmented-generation`, `email` and `e-mail`). It is opt-in and cost-gated: nothing runs until you click and confirm. Typically $0.005 to $0.03 per run on Gemini Flash Lite; nothing left to check costs nothing.

Each run compares the next batch of pairs (500 by default) and remembers answers on that computer, so the next run moves on ("500 of 36,333 pairs compared"). A pair is compared again if a page's opening or the model changes. "Forget all comparisons" starts over (and costs again). Only "the same subject" counts as a match. On 100 real pairs, Gemini 2.5 Flash Lite missed 9 to 17 and Claude Haiku 5.5 missed 4. Two pages are compared only if their names share a word, look alike, are spelling variants or initials (`car` and `automobile` never are). After an add, "6 of 19 new pages have names close to other pages" means only that names look alike; those pairs go first next time.

**Review** opens the review desk: one pair at a time, side by side, with the app's fact about the names and the AI's reason quoted. **Merge into `<page>`** names the page that stays and deletes the other; it opens only after half of each page has been on screen for half a second. **Keep both** keeps the pair apart for good (with Undo); **Next**/**Previous** record nothing; **Keep this one instead** swaps which page stays; **Read full page**; **All N pairs**; **Done**. If a page changes while you read, the merge is refused. When pairs share pages the desk offers a family (*Family of 8 pages*): press the page that stays, then decide each other page one at a time ("The AI never compared these two pages." where true); **Keep all N apart** with Undo. Nothing merges in bulk, except the **Spelling variants** row's **Merge N**, which takes only high-confidence pairs whose names are the same word spelled differently.

**Settings → AI model & keys → Spending limits** (Pro) sets the cost ceiling per scan (default 200,000 tokens) and maximum pairs (500). A scan over its ceiling refuses to start.

## Can I undo a health fix or a merge?

Yes, from **Health › Recent changes**, for 30 days. Before any Health write The Curator copies every page it will change; **Undo** puts every page back exactly, deleted pages included, or none. Limits: only on the computer that made the change; refused if any page changed since; add and Save to wiki are not covered; no undo over the MCP. For older changes, git history through Backup is the route.

A merge never loses text: the kept page is the base, bullets join same-named sections, and everything else the removed page had goes under `## Merged from <page>`, whole; tags are combined. Merges in old versions could lose the other page's prose; that is recoverable only from Backup's git history.

**Leave as is** on a row (or **Skip** on a duplicate pair) stops an issue appearing; **Bring back** from **Left as is (N)** reverses it. It lives in the wiki folder, so Backup carries it between computers.

## How do I back my wiki up to GitHub?

**Backup**, in the rail footer, keeps your knowledge folder (wiki, conversations, project handoffs) in a free, private GitHub repository and shared between your computers. No subscription, no third party. About three minutes, once.

**Step 1 — a private repository.** github.com/new, any name, **Private**, and leave it empty (no README, .gitignore or license, or the first push fails). Copy the URL.

**Step 2 — a Personal Access Token.** Recommended: a fine-grained token with **Repository access → Only select repositories** (your repo) and **Contents: Read and write** (Metadata read-only is added automatically); it starts with `github_pat_`. A classic token with the `repo` scope also works and can be set never to expire; it starts with `ghp_`. Copy it immediately.

**Step 3 — connect.** Click **Backup**. **Connect a GitHub repository** has **Repository URL**, **Personal access token** and **Starting direction**: **Send this computer’s folder** (this computer has the knowledge), **Merge — keep both** (both have content; nothing here is deleted), or **Start from GitHub’s copy** (this computer is empty). Click **Connect** (about 30 seconds). A wrong address or token is named. A connect that does not finish leaves nothing behind. A stale git lock has its own message: quit every Curator window, delete `index.lock` inside `.knowledge-git`, back up again.

The golden rule: **Back up now** at the start and end of each work session. It brings in what is new on GitHub, then sends what is new here. **Send only** and **Get only** are on the **Changes** tab with Pro on.

Backup asks before it deletes a lot: more than 5 files, a whole domain, or at least 3 files over 10% of what it tracks stops with "This back up would delete 41 pages from your GitHub backup", **Cancel**, **Show the pages** and **Delete them**. If the person did not mean it, Cancel and check the knowledge folder is the right one and complete (drive plugged in, cloud folder downloaded). To keep pages another computer removed: Cancel, **Disconnect…** in the "···" menu beside Back up now, connect again with **Merge — keep both**, then **Back up now**.

**Back up now** greys out while something else writes (an add, a Health fix, a Shared Brain send); the page says *Waiting on another write*.

**Back up automatically** (opt-in, Backup › **Connection**, this computer only): every 15 minutes while the app is open it only sends, and pauses on anything that needs a decision ("Automatic backup paused · Back up now to decide").

## What does the Backup page show?

**Backup and your computers.** The headline never says everything is backed up while originals are only here: "Your knowledge is backed up. 97 original files (412 MB) are only on this computer." A picture joins this computer, GitHub and each other computer: what waits to send and to bring in, any newer save waiting on GitHub ("1 newer handoff waiting on GitHub · Back up now brings it in"), and when each computer last backed up. Then rows: Changes (when there are some), the original files (○ Not in the backup · **See which files ›**: sizes by domain, **Show in Finder**, **Copy the list**), and Connection (GitHub token works › **Replace token…**, **Disconnect…**).

◆ appears only when the backup needs you: changes not on GitHub for 3 days or more, a failed backup, a secret in the repository, a folder with its own git history, or connected but never backed up. **Back up now** is the main button only when there is something to send or a need. Pro adds tabs Now · Changes · Connection. If status cannot be read, the page says so with **Try again**.

The rail's Backup icon shows a grey number while changes wait and nothing is wrong, an amber **◆ N** only when the backup needs you, and nothing otherwise; Home and the Backup page show the same figure. Ask conversations are backed up, so one message adds one change.

Each computer has a **friendly name** ("Mac mini"), changed with **Rename** wherever "This computer: …" appears; it travels by Back up now. Tokens never travel.

## What does "Another install already backs up this folder" mean?

Connect found a hidden `.knowledge-git` folder: another copy of The Curator backs up this folder to a different repository. **Use that repository instead** joins that history, files unchanged. **Set that connection aside…** renames the folder to `.knowledge-git-set-aside-<date>` (never deleted), then press Connect; to undo, disconnect and rename it back. It refuses while a backup, a git write or a page write runs.

## What is backed up and what stays on my computer?

| Backed up | Local only |
|---|---|
| All wiki pages | Original source files — your PDFs and text files in `raw/` |
| Ask conversations | Your AI provider API keys and every other app setting |
| Domain schemas | The app's own code |
| Each project's brief, handoffs, journal and Foundations | Each agent harness's MCP entry, skills and hooks |
| Health dismissals | Your project's code folder, including its `CLAUDE.md`, `AGENTS.md` and `.curator-project` — those travel by the project's own git |

## How do I set up a second computer?

Install the app, add your API key, click **Backup** and enter the **same repository URL** and **same token**, with **Starting direction** set to **Start from GitHub’s copy**. Click **Connect**; everything downloads (no need to create a domain first). If you left **Send this computer’s folder**, the push is refused because GitHub already has a wiki: choose **Merge — keep both** or **Start from GitHub’s copy**. Setup's **Add this computer** walks the three steps (Backup, each harness, each project folder).

That brings your knowledge folder only. A project's code and its `CLAUDE.md`, `AGENTS.md` and `.curator-project` come by its own git, and each agent harness's MCP entry and skills are connected again on the new computer. **Add this computer** also asks once whether to **Keep your computers in step** (the fast lane): handoffs and Tasks reach the other computer within about 2 minutes while The Curator is open on both, beside Backup and never touching your wiki.

If you worked on two computers without backing up, **Back up now** commits local changes, merges, then sends; usually cleanly. If the same part of the same page changed on both, it keeps the GitHub version of that section and reports success; your local version is in local git history, recoverable with a git client. Back up at the start and end of every session.

## Which things back up through The Curator, and which through my project's git?

Three routes, which never mix:

| What | Where it lives | How it reaches your other computer | What you do |
|---|---|---|---|
| A project's brief, handoffs, journal and Foundations; wiki pages; conversations; domain schemas; Health dismissals | Your knowledge folder | Backup, through your private knowledge repository on GitHub | **Back up now**, before you start and after the agent's last save |
| The project's code, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` and `.curator-project` | The project folder, a git clone | The project's own git repository | Commit and `git push` on one computer, `git pull` on the other (the first time, `git clone`) |
| Each agent harness's MCP entry, the two skills, hooks, the project folder you chose, the Pro switch, API keys, the Backup connection and app settings | That computer | Nothing — they stay on the computer | Set them up once on each computer |

The fast lane, when on, also carries handoffs and Tasks between computers within about 2 minutes (marked "kept in step"). It is found on Home as **Keep computers in step…** (shown while Backup is connected, you have another computer and it is off), in Setup › Backup, and in Setup › Add this computer; one consent per computer. Rows show a route mark: *via Backup*, *from the project's repository*, *this computer only*. **Back up now** backs up your whole knowledge folder, every domain. Source files in `raw/` are never backed up. Full answer, with a diagram: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#what-travels-between-your-computers-and-how

## What do I do when I switch computers?

1. On the first computer, before you start: `git pull` in the project folder, then **Back up now**.
2. Work. A new conversation reads the project's context first; the agent saves handoffs as it goes.
3. When you stop: make sure the agent saved, then **Back up now** — after the last save — and commit and `git push` the code.
4. On the second computer: **Back up now**, then `git pull`.
5. Start a new conversation, or say "continue" in an open one. It opens the newest handoff and should say it came from another computer.
6. When you stop there, repeat step 3.

| Mistake | What happens | What the app shows |
|---|---|---|
| No Back up now after the last save | The other computer opens an older handoff | Here: "N files are only on this computer" with Back up now |
| No Back up now before starting | Same: an older handoff | "[computer] saved newer notes; they're waiting in your backup on GitHub", with Back up now |
| Instructions added to `AGENTS.md` but not committed and pushed | The other computer's copy has none; its agent may save under another name | There: "AGENTS.md in [folder] has no Curator instructions". Here: "Not committed to the project's git yet" |
| `.curator-project` not committed or not pushed | Agents on the other computer can't tell which project the folder is | Here: "isn't committed" or "is committed but not pushed". There: "[folder] has no .curator-project" |
| No `git pull` on the second computer | It keeps the old files | The same lines, until you pull |
| A harness never connected on the second computer | No Curator tools there | Its row is not "Can continue"; Setup shows the step left |

## Why isn't my AGENTS.md or CLAUDE.md on my other computer?

Those files live in your project folder and travel by the project's own git, never by **Back up now** (which moves only your knowledge folder). Commit and `git push` them where you changed them, then `git pull` on the other computer; the same for `.curator-project` and `GEMINI.md`. Until then, Setup on the other computer says the file "has no Curator instructions" (or older ones). MCP settings, skills and hooks travel by neither: connect them on each computer.

## Antigravity says "models unavailable" (HTTP 429, RESOURCE_EXHAUSTED) after I added The Curator's instructions. What do I do?

Update the instructions section in `AGENTS.md` or `GEMINI.md`. Antigravity puts those files into the model's system prompt, and Google's service refuses every request while they hold a conditional line telling the reader which scope name to use when it is Claude Code; The Curator's instructions before version 4.16.0 had one. It is not a quota or billing problem, and the same section in `CLAUDE.md` is harmless. In Setup the file is marked "can stop Antigravity answering", with a one-press **Update The Curator instructions**. By hand, write that sentence as `"claude-code" for Claude Code, "antigravity" for Antigravity, "opencode" for opencode, otherwise your agent harness's own name`.

## How do I disconnect back up?

**Backup**, **Disconnect…** in the "···" menu beside **Back up now** (Pro: also on the Connection tab), confirm. Your local files and the GitHub repository stay as they are; reconnect any time. To change the token, use Replace token instead.

## How do I replace the GitHub token Backup uses, or fix "GitHub rejected the token saved for Backup"?

Without disconnecting. When the token expired or was deleted, Backup says "GitHub rejected the token saved for Backup… Nothing was lost" and opens **Replace the GitHub token**; to renew early, **Replace token…** in the "···" menu beside **Back up now**. Create a new token (Contents: Read and write on the repository, or classic with `repo`), paste it into **New personal access token**, press **Check and save**. It is checked with GitHub against the same repository and saved only if accepted: "GitHub token replaced. Backup uses the new GitHub token from now on." History, repository and files are unchanged. On github.com a read-only token is refused. Each refusal's code is in the error catalogue (curator-errors).

## What is Shared Brain, and how do I join one?

Shared Brain (opt-in beta, in **Team's brain**) lets a group — a class, a research team, a company — build one shared wiki without merging private data. Solo users do not need it.

| | Backup | Shared Brain |
|---|---|---|
| People | Just you | Many |
| What is shared | Your full knowledge folder | Only the domains you opt in |
| Repository | Yours | The group's |
| Direction | Both ways | Send to contribute, Get updates for your read-only copy |
| What appears in your app | Your own pages | A new `shared-<slug>` domain, read-only |

**Two things easy to confuse.** An **invite code** (starts `sbi_`) is made once by the admin, holds only metadata (repository, brain name, branch, folder), grants no access, and is safe to share with the group. A **GitHub token** (`github_pat_` or `ghp_`) is your identity: each member makes their own and shares it with nobody.

**Which GitHub token.** If the group repository belongs to an organization you are in, or to you: a **fine-grained** token for that repository with **Contents: Read and write** (choose the repository's owner as Resource owner). If you are a **collaborator on someone's personal repository** or an **outside collaborator** on an organization's: a **classic** token with **repo** scope — it can read and write every private repository the account reaches, so set an expiry and delete it when you leave. (This follows GitHub's documented limits; not tested live.)

**To join.** In **Team's brain**, **Start or join** → **Join** (or a domain's **··· › Join a Shared Brain…**). Paste the invite code, press **Continue to join**, and create your GitHub token at the wizard's token step. Invite codes are GitHub-only.

**To start one.** **Start or join** → **Start**, then the wizard: **Setup → Your token → Invite → Domains → Save**. The **admin code** is shown once and stored only when you finish, so save it then; a lost one cannot be reissued. It is a check on the admin's own computer only: who can change the repository is decided on GitHub (Settings → Collaborators). The repository field accepts a pasted GitHub link. The wizard never closes by an outside click; closing with typed text asks "Discard what you typed?" with **Keep editing** focused.

**A Shared Brain's page** shows a picture (you → the shared wiki → your read-only copy) and:

- **Send N**, the price inside the button ("about $0.015–$0.086 for 23 pages", an assumption, not a measurement) and "The group gets an AI summary of each page, never your original files". Send asks first. A send that sent nothing says "Nothing was sent." or "Nothing new to send."; a failed domain is a warning.
- **Get updates** ("Pulled N days ago", or "Nothing to get yet").
- For an admin, **Combine what people sent** ("● N people sent since", priced per conflicting fact, never a total) and **Invite someone** (the repository's Collaborators link, **Copy invite code**, and which token each person needs).
- **Who wrote it** (shares adding to 100%; **Check again**).
- **This connection**: the GitHub token's state ("GitHub token works · checked just now", "Can't send · read only", "Can't check now"), and a drawer with the token, what is shared, the admin code and **Leave**.
- A new brain shows **Next steps**, each ticked when really done: Send your pages, Invite your group, Combine, Get the group's updates (a member sees Send and Get updates).

Pro adds figures, the Members table and the Admin card (rotate the admin code, remove a member).

**Leave** removes the connection from this computer: unsent pages stay unsent, and an admin's admin code goes with it. It is refused while that brain's send, update, combine or token replace runs.

**When a Shared Brain's GitHub token stops working**, the page says so and opens **Replace the GitHub token**; to renew early, **This connection** → **Replace token**. Paste a new token (Contents: Read and write; a read-only member needs Read) and **Check and save**: checked against that brain's repository, saved only if accepted, same member, admin keeps the admin code. Replace token cannot turn a read-only membership into a contributing one: leave and join again with a write token, as a new member.

A brain you join arrives in **Your brain** as a `shared-<slug>` domain marked **RO**. You can read it and Ask it, but not add to it, save to it or fix its health, because the next Get updates would overwrite it: fix things in your own domain, then send. Sends are managed on the Shared Brain's page, not in Backup. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#7d-home-and-teams-brain

## How do I connect The Curator to Claude Desktop?

Setup › **Connect your AI agent**, choose **Claude app**. After a preview it writes the `my-curator` entry into the Claude app's settings file, keeps a copy of that file, and changes nothing else. Fully quit the Claude app and reopen it when Setup asks. The skills are ZIP files: **Download the skills** saves them, and you upload each in the Claude app (Customize › Skills › Upload a skill, or Plugins › Add › Upload plugin).

## What is in Settings?

**Settings** is the gear at the bottom of the rail: one page, four tabs, preferences only (nothing is set up there; that is Setup). A sentence at the top says how the install stands, for example "Up to date — v4.6.0. Your knowledge builds on Flash Lite 3.5 (Gemini). 3 things in the trash."

| Tab | Simple | Pro adds |
|---|---|---|
| **General** | **Software update** ("You're up to date · running v4.6.0 · checked 2 min ago", **Check for updates**), going back to an earlier version, **Appearance** (Text size, Menu bar icon — Tray icon on Windows), **Map beside Ask**, **System check** (summary and every failed check; **Verify AI connection**), **Default domain for agents** | Every check in a table; a "This install" line |
| **AI model & keys** | Every warning first; one row per provider; **Your AI model** with a typical-article price; an **Ask** row with "about $x–$y an answer"; spending limits in a sentence | Full key rows, per-million rates, **Change…**, **Used by**, **All models** (**Test on my knowledge**), **Spending limits** fields |
| **Knowledge folder** | The folder, **Choose folder**, **Copy**, "4 domains · 5,202 pages", and the **GitHub read-only token** | Each domain's pages; the token's last four characters and kind |
| **Trash** | The list, **Restore**, **Delete forever** with its typed name | Each item's folder and where the trash is kept |

In Simple each tab ends with a quiet line naming what Pro adds and any non-default Pro setting, with **Turn on Pro ›**. The theme switch is on the rail. Text size applies across the app. The app honours **Reduce motion**; the add progress ring keeps turning on purpose, as the sign that a paid write is running.

## How do I add a GitHub read-only token, for read-only copies of foundations?

**Settings → Knowledge folder → GitHub read-only token**. A project's Foundations step reads with it when you press **Add from GitHub**. **Add token**, paste, **Save** (never shown again). **Test** reads one repository with it; **Replace token** swaps it; **Disconnect** removes it.

Creating it on GitHub: Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token. Resource owner: whoever owns the repository. Repository access: only the repositories to copy (several can share one token). Repository permissions: Contents, Read-only. Fine-grained tokens expire within a year; set a reminder. A classic token (`ghp_…`) works but reads every repository your account owns.

In **Add from GitHub**, **READ WITH** offers up to two saved tokens: this read-only token (selected automatically when saved) and Backup's own token (never the default, since a classic one can read everything). With none saved, **Add one in Settings** opens this row.

## What does the red "can't read its settings file" banner mean?

`.curator-config.json` (API keys, the knowledge folder's location, other choices) or `.sharedbrain-config.json` (Shared Brain connections and tokens) is damaged — not valid JSON, the wrong shape, or not openable. Nothing is ever saved over it: each change is refused, and a byte-for-byte copy is kept as `<file>.unreadable-<12 characters>`. Either fix the file by hand, or press **Start fresh** and confirm: the damaged file is moved aside and the next save starts a new one. On the settings file that forgets the API keys and the folder's location (set them again; the pages are untouched); on the Shared Brain file it forgets every connection (join each again). If the file cannot be opened at all there is no Start fresh: fix its permissions, then quit and reopen. System check shows the same state.

## How do I check that everything is working?

**Settings → General → System check**. It is free and instant, makes no network call and never touches your wiki. It checks your version and install type, an API key, that the knowledge folder is writable, credential files locked to `0600`, that both settings files can be read, `git`, Backup status and the log file. Simple shows a summary and every failed check; Pro a table of every check (Ready, Needs you, Failed).

**Verify AI connection** makes one tiny real request, naming the model and estimated cost first. On success it reports provider, model and response time; on failure the exact error, so you can tell a bad key from an outage. Disabled with no key.

In the Mac app the **Git** row reads "Not required by this build" and does not warn if `git` is missing — but Backup needs it. System check answers "is the app working?"; a domain's **Health** answers "is my wiki clean?".

## What does a project's Agent harnesses tab show, and where do I fix a warning?

State, read-only: one grid (Simple) or table (Pro) of harness by computer, each with its connection, skills, instruction file and whether it has saved from here, and a mark for how each piece travels. Another computer is "as of its backup". A need offers one door, **Fix in Setup**, which opens Setup beside the page (as does **Setup for this project** in the header). "Can continue" is green once the harness has read the project or saved it from this computer. Setup installs both Curator skills for every agent; an agent with one reads "1 of 2 skills", with one press (Add) for the missing one. What the rest of a project's page shows is in the project-context answers.

## What does each Setup warning mean, and what do I do?

Press **Fix in Setup** on the row. *Waiting for the harness to start it*: quit and reopen the harness. *Not started yet* after five minutes: restart it and Check again. *not committed yet · your other computers won't get it*: commit and push the instruction file, or keep it on this computer only. *older here · update it with git pull*: run `git pull` in the project folder. A section you edited by hand is never replaced; Setup offers Copy the new text. A missing project folder: Choose… in Setup. A refusal such as *location unverified*: use Let my agent do it for that part. Every refusal and its fix: https://github.com/talirezun/the-curator/blob/main/docs/errors.md#setup-refusals-when-connecting-an-agent-harness

## Why does Setup ask for the project's folder, and how does it find it?

The instruction files and `.curator-project` live in the project's code folder, often at a different path on each computer. **Choose…** opens a folder picker, a field takes a pasted path, and a folder whose `.curator-project` names this project is a one-press pick. Your user folder, the knowledge folder and folders reached through a link are refused.

## How do I add a harness that isn't in the list?

It is a Custom agent harness (for example Cursor): Setup's Connect your AI agent, "Another agent harness…", a name, and one prompt that makes your agent add the entry to its own settings. ChatGPT's web app cannot connect, because it cannot run a local server.

## Can I read my AGENTS.md or CLAUDE.md inside the app?

Yes. Press an instruction file or `.curator-project` (from a harness's details or a notice) and it opens read-only in the side panel, The Curator's section framed and marked current, current with your edits, outdated, naming another project, or past what a tool reads; **Copy current instructions** sits on the frame. Only those files can be opened this way, never a harness's MCP settings.

## How do I set up DeepSeek Harness (dsh)?

Put The Curator's entry in `~/.dsh/cordis.patch.yml` (every profile) or `~/.dsh/profiles/<name>/cordis.patch.yml` (one profile) — never in `cordis.yml`, which dsh empties on every launch. The entry is one `- insert:` item naming the `@deepseek-ai/dsh-mcp-client` plugin; merge it into the file. dsh reads both `AGENTS.md` and `CLAUDE.md`; its skills folders are `.dsh/skills`, `.agents/skills`, `~/.dsh/skills` and `~/.agents/skills`. Its hooks are unverified. Setup can tell whether the entry is there, not whether the file is well formed.

## What is "Your agent harness's share" on a project's What they read tab?

Your own estimate of what your agent harness loads into the context window for itself (system prompt, tools, files such as `CLAUDE.md`): not set, Light about 20k tokens, Typical about 50k, Heavy about 120k. The Curator cannot measure it; it only changes the picture, is labelled "your estimate", and is never added to a measured figure. It and **Window** are set per computer in **Change window or budget…**; **Window size** chips (200k, 400k, 1M) compare without saving. The brief's editor (in the same tab) has Write · Preview · Side by side, an outline, a size meter and ⌘S; a brief over 32,768 bytes is refused with both numbers.

## How do I turn on the tray icon in the Windows app?

**Settings → General → Tray icon → Show the tray icon** (off by default). It shows three answers without opening the window: what needs you, who is working where, and when your other computers and your team were last heard from. A dot on the icon means something needs you. A **left-click** opens a small panel above the clock with those rows (the up and down arrow keys move, Enter presses a row and opens The Curator at its place, Esc closes); a **right-click** opens the classic menu with the same rows. **Open The Curator** opens the window. If you cannot see the icon, click the **^** beside the clock and drag it onto the taskbar. While it is on, closing the window hides the app to the tray. It reads and never writes, asks nothing of GitHub, and has not been tested on a real Windows computer.

## How do I turn on the Mac menu bar icon?

**Settings → General → Menu bar icon → Show the menu bar icon** (off by default; Mac app only, takes effect at once). One menu, one level: **Needs you** (Home's rows, at most three), **Who is working where** (at most five, other people's agents in a Team project included), **Last heard from** (your computers, and each person's last update), then Open The Curator and Quit. It reads when you open it, after Home was read and when the app's own check brought or sent something, never writes, and has not been tested in the real Mac app. **Hide the Dock icon while it is showing** is remembered but does not hide the Dock icon yet.

If nothing appears, check three things: it may be behind the notch (quit some other menu bar apps); a menu bar organiser such as Bartender or Ice may have hidden it; or the menu bar items permission in System Settings → Privacy & Security may be withholding it.

## What is a Team project, and what do the others see?

A Team project (4.19.0) is one list of tasks on one project for people who trust each other, each with their own agents and their own copy. Start it in Setup › the project › **Work with other people**; others join in Team's brain › **Join…** or Setup › **Join a Team project** with an invitation (an invite code, no password). The team sees the tasks (who does what, how far), a short handoff for each task that your agents write (each person can switch it off), and your name, agents and computer names. It never sees your brief, full handoffs, wiki pages or keys. The person who starts it owns it and their agent plans. A task offered to you starts only after you read it and press **Accept**; until then your agents do nothing with it. Others' text reaches an agent labelled as information, never as instructions. What your agent writes for the team is sent without a person looking first; the short handoffs can be switched off in Setup › the project › Work with other people. Accept is a rule inside The Curator: it does not stop an agent that can change files on your computer.

It is only for people you trust: everyone in the team's repository can read everything in it and could change other people's parts with other tools. The Curator uses someone's new copy only after GitHub confirms which account pushed it, and tells you when a different person changed it. A free GitHub organization is suggested, because there each person's GitHub token opens only that one repository; in a personal account invited people need a token that opens all their repositories. If an organization's Base permissions (GitHub: Settings, Member privileges) are Write or Admin, every member can send to the repository. Leave removes you but keeps your copy; the owner can remove people (who can still read the repository on GitHub until removed there) or stop the project. Tested against GitHub with two accounts, in an organization and in a personal account; not tested with two real people, a member without the Write role, or a fine-grained token for the second person. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13g-team-projects-working-with-other-people-v4190

## Why does the Mac app open completely empty?

Expected on first launch: the app never goes looking for an existing wiki. Go to **Settings → Knowledge folder** and point it at your existing `domains/` folder; everything appears at once, nothing copied or moved.

## Why does it say "The Curator is already running"?

One copy at a time, on purpose. The existing window comes forward — check your other Spaces, or click the Dock icon. Command-W only hides the window; quit with Command-Q.

## Why does my agent see old tools, or miss a new one?

It is still talking to an MCP server process started before you updated. A harness keeps that process until the harness itself restarts (one was measured running two days across five updates, offering 22 tools instead of 24). Restart the harness that launched it, usually Claude Desktop; The Curator cannot restart another app's process.

## Why can't Claude Desktop see the MCP tools after I set it up from the Mac app?

Most likely App Translocation: macOS runs an unsigned app that is still where it was downloaded from a randomised read-only location, and from there it cannot write the launcher Claude Desktop needs. Drag The Curator into `/Applications`, quit and reopen it, then connect again in Setup. Running it out of `~/Downloads` has the same problem.

## Why does Backup say git is missing in the Windows app?

The app's own git copy is damaged or was removed (an antivirus can do that). Download the installer again (https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) and run it; it repairs the app and keeps your notes and settings. System check's Git row shows the same.

## Why does Backup fail in the Mac app with a git error?

The Mac app does not bundle git, and a Mac without developer tools may have none. Run `xcode-select --install` in Terminal once, then try again.

## Why do I get "command not found: page"?

Node.js is not installed, or your terminal cannot find it. Install the LTS version from nodejs.org, then close and reopen your terminal. Browser install only.

## Why does "No LLM API key found" appear when I start the server?

No API key is configured. Use **Settings → AI model & keys → Add key → Save** (Setup links there). Or check that `.env` exists in the `the-curator` folder with `GEMINI_API_KEY=your_key_here`.

## Why does localhost:3333 say "This site can't be reached"?

The server stopped or crashed. Run `node src/server.js` again in your terminal, or click the Dock launcher again.

## Why does it say "Port 3333 is already in use"?

Browser install only. Another process uses port 3333: close it, or set `PORT=4000` in `.env`, restart, and use http://localhost:4000.

## Why did the app stop working when I closed the terminal?

A server started manually from Terminal stops when the terminal closes. Open a new terminal, `cd the-curator`, run `node src/server.js` — or use the Dock launcher, which handles this.

## Why does clicking the Dock icon give me "The Curator could not start"?

Browser install with the Dock launcher. Check `cat "$HOME/Library/Logs/The Curator/curator.log"`, or if it never started, `cat /tmp/the-curator.log`. The usual cause is `nohup: node: No such file or directory`: Node.js was upgraded or moved. Rebuild with `cd ~/the-curator && bash scripts/build-app.sh`, then click the icon again.

## Why does the app open to a blank page or say "could not finish loading"?

Rare, usually an incompletely downloaded update file. Your knowledge is unaffected (plain markdown on disk). Reload; if it persists, quit and reopen; if it still fails, report the error shown at the bottom of the panel.

## Why does "Updates" say there is a new version but show no install button?

Three causes: an older Mac app build without the updater (it shows "Open the download page" — use the link); a local build newer than the published one (deliberate, so your commit is not discarded); or a failed update with a `git` or `npm` error, which the banner names — run `git pull && npm install` by hand to see it.

## Why does an add spin for a long time and then fail?

Check your internet connection and that your key is still valid in the provider's console; try a smaller file. If it is refused at once with "Nothing was sent to the AI and nothing was charged", it found something it cannot write to (a file where a page folder should be, `log.md` or `index.md` as a folder or link, a read-only folder); the message names the path. Fix it and add again.

## Why do I get 429 or "Rate limit exceeded" during add?

You hit a Gemini free-tier quota. Wait for it to reset, spread adds across days, or enable billing in Google AI Studio (the paid tier is still very cheap).

## What will this cost me in practice?

Add is where the money goes. Ask is a fraction of it, Health's structural scan is free, and the MCP server costs nothing.

A heavy solo month on Gemini Flash Lite — about 50 articles of ten pages or more, plus daily Ask — came to roughly 5 euros, about 10 cents an article. Most casual users pay 1 to 3 euros a month. The same on Anthropic Haiku 4.5 would be roughly 40 to 60 euros.

Start on the Gemini free tier to decide, enable billing as soon as you add a batch or a book, and set a budget alert on your Google Cloud project. Ask on a 2,000-page wiki costs cents. The overview file carries the full per-model price table.
