# The Curator — installing and using the app

## Where do I download The Curator?

Each link downloads the newest version directly. The links work from version 4.1.0 on.

| Your computer | Download link |
|---|---|
| Windows 10 or 11 (64-bit) | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe |
| Mac with an Apple chip (M1 and later) | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg |
| Mac with an Intel chip | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg |
| Linux | No app. Use the browser install; see "How do I install it on Linux?" |

To tell which Mac you have: Apple menu, then **About This Mac**. "Chip: Apple M…" means an Apple chip; "Processor: Intel…" means an Intel chip.

The steps, in short:

| Computer | Step 1 | Step 2 | Step 3 |
|---|---|---|---|
| Windows | Open the downloaded file | On the blue **"Windows protected your PC"** screen, click **More info**, then **Run anyway** | Click **Next**, wait, then **Finish**. The Curator opens |
| Mac | Open the downloaded file and drag **The Curator** into **Applications** | Open The Curator. macOS stops it the first time: click **Done** | **System Settings → Privacy & Security**, scroll to **Security**, click **Open Anyway**, confirm, then open The Curator again |

The warning appears because the app is not yet signed by Microsoft or Apple. After the first install the app updates itself. Every file of every version is also on the Releases page: https://github.com/talirezun/the-curator/releases

## What do I need before I install it?

| Requirement | Detail |
|---|---|
| Computer | macOS, Windows or Linux. There is a Mac app and a Windows app; Linux uses the browser install. |
| AI provider key | One key from Google Gemini, Anthropic Claude or OpenRouter. Nothing works without one. |
| Node.js 18 or later | Not needed for the Mac app or the Windows app, which bundle their own. Needed for the browser install; the one-line installers put it in for you on a Mac and on Windows. |
| Obsidian | Optional, free, for the visual graph: https://obsidian.md |
| git | Needed for Personal Sync and for updating a browser install. The Windows app carries its own; the Mac app uses the Mac's. |

Which install to use, by computer:

| Computer | Use | Where |
|---|---|---|
| Mac | The Mac app | The download links above, and the next question |
| Windows | The Windows app (recommended), or the one-line browser installer | See "How do I install the Windows app?" and "How do I install it on Windows?" |
| Linux | The manual install, or let your coding agent do it | See "How do I install it on Linux?" |

There are several ways to run The Curator and they are the same program, one codebase and one release. The **Mac app** and the **Windows app** are each a window around the same local server the **browser install** runs, so every screen looks the same in all of them. Four things differ: how it launches, how it updates, where its data lives by default, and how it starts the MCP bridge.

## How do I install the Mac app?

1. Download the app for your Mac. Apple chip (M1 and later): https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg . Intel chip: https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg . Each is about 140 MB, because the app carries its own runtime. The links give the newest version, from version 4.1.0 on.
2. Open the downloaded file and drag **The Curator** into **Applications**. The window that opens includes an Applications shortcut for this.
3. Open it. macOS will refuse the first launch — see the next question.

The app needs no Node.js and no Terminal. Its data lives in `~/Library/Application Support/The Curator/`, and its log in `~/Library/Logs/The Curator/curator.log`.

You only download it once. After that the app updates itself.

The Intel build comes out of the same automated build but has never been run on Intel hardware, because there is no Intel Mac to run it on.

## Why does macOS say the app is blocked or damaged?

The app is ad-hoc signed: its contents are sealed, so macOS can tell it has not been tampered with, but there is no Apple certificate behind that seal and it is not notarized, so macOS cannot tell you who built it. An Apple Developer enrolment is in progress. Until that completes, macOS refuses the first launch. You allow it once.

| Step | What to do |
|---|---|
| 1 | Open the app. macOS says it cannot verify the developer. Click **Done**. |
| 2 | Go to **System Settings → Privacy & Security**, scroll to **Security**, and click **Open Anyway** next to the message about The Curator. |
| 3 | Confirm. It opens normally from then on. |

Do not leave a long gap between steps 1 and 2 — the **Open Anyway** button only appears for a while after a blocked launch. On macOS Ventura and Sonoma, 13 and 14, right-click → **Open** → **Open** still works; on Sequoia, 15, and later it does not.

These steps are what the app's signature state should produce (Apple's own `syspolicy_check` reports notarization as the only remaining problem), but nobody has yet launched a quarantined copy of a current build to watch which dialog macOS actually shows. If you see something different, report it on GitHub.

If macOS instead says the app **"is damaged and can't be opened"** and offers no **Open Anyway** at all, you have a build from v3.30.0 or earlier. Those shipped with a broken signature, which is a different and worse Gatekeeper class. Download v3.31.0 or later.

Later updates do not repeat this. The app fetches its own updates, and macOS only flags files a browser downloaded.

## How do I install it with one command on a Mac?

Open Terminal and paste this single line:

```
curl -fsSL https://raw.githubusercontent.com/talirezun/the-curator/main/install.sh | bash
```

The installer detects and installs Node.js and git if they are missing, downloads the project into `~/the-curator`, installs dependencies, and builds **The Curator.app** for your Dock. When it finishes, the app opens in your browser.

It does not add the app to your Dock for you. Open Finder, go to `~/the-curator/`, and drag **The Curator** into your Dock. From then on one click launches everything. You run the install command once.

## How do I install the Windows app?

1. Download the installer: https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe . The link gives the newest version, from version 4.1.0 on. It needs 64-bit (x64) Windows 10 or 11; there is no ARM build yet.
2. Open the downloaded file. Windows shows a blue screen, **"Windows protected your PC"**, because the installer is not code-signed yet. Click **More info**, then **Run anyway**. This happens once, on the first install.
3. The installer has three pages: **Welcome** (click **Next**), installing (wait), and **Finish** with **Run The Curator** ticked (click **Finish**). The app opens in its own window and its Getting started panel takes over.

There is no administrator prompt, no folder to choose, nothing else to download and no terminal: the app carries its own Node.js and its own git. It installs for your Windows account only, in `%LOCALAPPDATA%\Programs\The Curator`, with a **The Curator** shortcut on the Desktop and in the Start menu.

| What | Where |
|---|---|
| Your knowledge, API keys, settings and Sync history | `%LOCALAPPDATA%\TheCurator\App` (the knowledge in `App\domains`, unless you choose another folder). Never touched by an update or an uninstall. |
| Logs | `%LOCALAPPDATA%\TheCurator\logs\curator.log` |
| The bundled git (for Sync) | MinGit 2.56.1 from Git for Windows, inside the program folder. You do not need Git for Windows. It never opens a sign-in window. Everything in the app that runs git uses it. Its licences are listed in `resources\THIRD-PARTY-NOTICES.txt`; the source code of every GPL, LGPL or MPL part of it is attached to the same GitHub release as the installer. |

**Uninstall:** Settings, Apps, Installed apps (Windows 10: Apps & features), **The Curator**, Uninstall. That removes the program and its shortcuts only; your data stays in `%LOCALAPPDATA%\TheCurator\App`, so installing again brings everything back. To remove your data too, delete that `App` folder. Do not delete the whole `%LOCALAPPDATA%\TheCurator` folder if you also have the browser install: its private Node.js and git are there.

**Folders on Windows.** When you choose a knowledge folder, the app checks it against Windows' rules and says in plain words what is wrong and that nothing was changed: OneDrive busy or not running, Windows Security's Controlled folder access blocking Documents, Desktop, Pictures, Music or Videos (choose another folder, or allow The Curator in Windows Security, Virus and threat protection, Manage ransomware protection, Allow an app through Controlled folder access), a path over 247 characters (a warning over 120), a reserved name such as CON or NUL, a whole drive such as `D:\`, an unreachable network folder, a read-only folder, a path with no drive letter, the app's own program folder, or the app's own working folders (`%LOCALAPPDATA%\TheCurator` outside `App\domains`, and `%APPDATA%\The Curator`), however the path is spelled (a short name, a junction or `\\localhost\C$` count too). If the folder already set breaks that rule, the app reads and writes nothing there and the Domains page says why; nothing is moved or deleted. Move the folder with File Explorer into your user folder and choose it again.

**If the Windows app says "The Curator could not start" because its program files are incomplete,** nothing was read or changed: download the installer again (https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) and run it, and the app finds your notes and settings.

## How do I install it on Windows?

There are two ways, and both need no administrator rights: **the Windows app** (recommended; see the previous question) or the **one-line browser installer**, which runs The Curator in a browser tab. For the browser installer you do not install Node.js or git first. Press Start, type `PowerShell`, and open **Windows PowerShell** (not Command Prompt). Paste this and press Enter:

```
irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex
```

The command is the single line `irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex`.

It takes about 2 to 5 minutes and needs 64-bit Windows 10 (1809 or newer) or Windows 11 and about 500 MB of free disk space. It downloads its own private Node.js (version 24 LTS) and git (checked against fixed checksums), puts the app in `%USERPROFILE%\the-curator`, and opens The Curator in your browser, where the first-run panel takes over. It leaves two icons, each on the Desktop and in the Start menu folder **The Curator**: **The Curator** starts the app and opens it, and **Stop The Curator** stops it. When the Windows app is installed too, all three names end in **(browser)** (**The Curator (browser)**, **Stop The Curator (browser)**, folder **The Curator (browser)**), so neither install overwrites the other's shortcuts. Your knowledge lives in `%USERPROFILE%\the-curator\domains`. To update, press Update in Settings or run the same command again; that repairs and updates the install, restarts the app if it was running, and never touches your notes, keys or settings (it leaves edited program files alone and says so). If the app uses a port other than 3333, put `PORT=3334` in the `.env` file in `%USERPROFILE%\the-curator`. Logs are in `%LOCALAPPDATA%\TheCurator\logs` (`server.log`, `install.log`). The installer stops with a plain message for: PowerShell locked down by an organisation (Constrained Language Mode or a script policy), 32-bit or too-old Windows, under 500 MB free, a different signed-in account, or a program such as Claude Desktop still using its Node.js (quit it and re-run); the icons report a busy or Windows-reserved port, and an antivirus block of `node.exe`. If `irm` is "not recognized", you are in Command Prompt instead of PowerShell. When the Windows app is also installed, the browser install's shortcut is named **The Curator (browser)**.

## Can I have the Windows app and the browser install on the same PC?

Yes. They keep separate settings and copy nothing from each other: the app's data is in `%LOCALAPPDATA%\TheCurator\App`, the browser install's in `%USERPROFILE%\the-curator`. To open your existing notes in the app: double-click **Stop The Curator**; in the app, **Settings → Knowledge folder → Choose folder** and pick `%USERPROFILE%\the-curator\domains` (nothing is copied or moved); paste your API key again in Settings; if you used Personal Sync, connect Sync in the app to the same repository with a GitHub token, and the app carries on with the browser install's sync history instead of starting a second one; then press **Set it up for me** in **Projects → Connect an agent harness** (or, with Pro on, **Install for me** in **Settings → Agents**) so Claude Desktop uses the app. Run only one of them at a time: two installs writing into one folder can get in each other's way, and the app warns "Another Curator is running over this same knowledge folder".

## How do I install it on Linux?

The Mac app is macOS only, so on Linux you run the browser install. It is the same program. You need git and Node.js (the current LTS is recommended, 18 is the minimum).

```
git clone https://github.com/talirezun/the-curator.git
cd the-curator
npm install
CURATOR_NO_OPEN=1 npm start
```

Then open **http://localhost:3333** in any browser. Stop it with Ctrl+C.

| Setting | What it does |
|---|---|
| `CURATOR_NO_OPEN=1` | Stops the server trying to open a browser for you. The server still binds to `localhost:3333`; open it yourself. |
| `DOMAINS_PATH=/path/to/your/knowledge` | Puts your wiki folder somewhere other than `~/the-curator/domains`. The folder picker opens on macOS, Windows and Linux (Linux needs zenity, kdialog or yad); anywhere it cannot open, you can paste the folder's full path instead, and this environment variable works everywhere. A folder set in **Settings → Knowledge base** takes priority over it. |
| `PORT=4000` | Changes the port if 3333 is taken. |

To update a Linux install, run `git pull && npm install` in the `the-curator` folder and restart the server.

## Can my coding agent install it for me?

Yes, and on Linux it is the easiest route. On Windows you can tell the agent to run the one-line PowerShell installer. Any CLI-aware coding agent — Claude Code, Cursor, Cline, Aider, GitHub Copilot CLI — can do the clone, the `npm install`, the Mac app build and the first launch. The user guide on GitHub carries a copy-paste prompt written for exactly this, including the instruction not to ask you for your API key, which you paste into the app's Settings yourself.

## Where do I get an API key, and which provider should I pick?

| Provider | Free tier | Notes | Where |
|---|---|---|---|
| Google Gemini | Yes, with strict daily quotas | Recommended. The lowest pay-as-you-go cost and the app's default. | https://aistudio.google.com/app/apikey |
| Anthropic Claude | No, paid only | Defaults to Claude Haiku 4.5. Claude Haiku 5.5 is far cheaper, can build the wiki, and is what Settings recommends for ingest: it kept 88% of the facts against 39% for Gemini's default on a 7 November 2026 test. | https://console.anthropic.com/ |
| OpenRouter | Free `:free` models exist in its catalogue for chat, with a daily request cap; none is currently hand-listed for building the wiki | One key onto many vendors. It can build your wiki on several hand-measured, paid models — the list is live in Settings and grows over time. | https://openrouter.ai/keys |

To create a Gemini key: sign in at the link above, click **Create API key**, and copy it. It starts with `AIza` and is about 40 characters long. Strongly recommended: click **Set up Billing** in the same console. The free tier is enough to try the app on a few articles, but Gemini 2.5 Flash Lite on the free tier is capped at 15 requests per minute, 1,000 requests per day and 250,000 tokens per minute, and a batch of 5 to 10 PDFs can stall mid-run with `429 RESOURCE_EXHAUSTED`. The paid price is low enough that most users pay between 1 and 10 euros a month.

An API key is like a password. Never share it or post it.

## Where are my API keys stored?

In `.curator-config.json` on your own machine, written with file permissions `0600`, which means only your user account can read it. On Windows those permissions do not apply; the file is in your own user folder (`%LOCALAPPDATA%\TheCurator\App` for the Windows app), which Windows lets only your account and administrators read. Keys are never committed to git, never synced, and never sent anywhere except the provider you are calling. The app calls the provider directly with your key; nothing passes through any server belonging to the project.

Developers running the browser install can also put `GEMINI_API_KEY=...` in a `.env` file. Keys saved in Settings take priority over `.env`. A `.env`-only key does not tick off the setup checklist, because the checklist reads keys saved through the app. In the Mac app and the Windows app, `.env` is not an option — use Settings.

## What happens the first time I open it?

A small **Getting started** panel appears in the corner and asks which of two things you came for. The two doors lead to two different checklists, because the order that is right for one is wrong for the other.

**Build a second brain** — read sources, get a wiki:

| Step | What it means |
|---|---|
| Add an AI key | Opens **Settings → AI model & keys** (Providers & keys before 4.6.0), where the key fields are (since version 4.1.2; before, it opened Settings → General). Needed for ingest and chat; project context and the bridge work without one. |
| Point at a wiki, or start one | Opens **Domains**. Choose the folder your knowledge base already lives in, or create a domain — one subject area with its own wiki. |
| Ingest your first source | Opens **Domains**, on the domain's **Add** tab. Drop in a PDF, Markdown or text file. |

**Give your agents memory** — your agents read and write project context, and no AI key is needed:

| Step | What it means |
|---|---|
| Point at a wiki, or start one | Opens **Domains**. |
| Start a project | Opens **Domains**. A project is what an agent resumes. |
| Connect your agent | Its **Connect an agent** button opens the connect flow on **Projects** (Settings → MCP bridge, now Agents, before 4.3.0): The Curator sets your agent up where it can, otherwise shows exactly what to paste. |
| Add an AI key | Marked optional here, because ingest and chat are the halves that need it. |

Every step **points** at the real screen that owns the job; the panel itself never saves anything. It tracks real state rather than clicks: it reads "2 of 3 done", ticks items off as you actually complete them, and stops appearing once they are all done. An optional step does not count: on the agent list, once the other three are done the guide stops appearing even with no key (version 4.1.2). It never blocks you — it is a panel, not a modal. Dismiss it with the cross in its corner, and bring it back at any time with **Settings → General → Show setup guide**.

An OpenRouter key alone does not tick off step 1; the checklist looks for a Gemini or an Anthropic key specifically. If OpenRouter is your only provider the app works fine and you should just dismiss the panel.

The Mac app behaves identically here. It also starts genuinely empty if you already have a wiki elsewhere, because it never goes looking for one. Point it at your folder under **Settings → Knowledge folder** and everything appears.

## How do I connect a provider?

**Settings → AI model & keys** (called Providers & keys before version 4.6.0). Under **Providers** each provider has one row: its name, a chip reading **Ready** or **Not connected**, the key's last four characters, and one button, **Add key** or **Replace key**, which opens the full key row in place (Save, Cancel, Disconnect, and Test this key on OpenRouter). With Pro on, each provider is a full row from the start.

| Button | On which row | What it does |
|---|---|---|
| **Add key** | A provider with no key | Opens the field to paste one in. Click **Save**. |
| **Replace key** | A provider that already has one | The same field, over the existing key. |
| **Disconnect** | A provider that already has one | Removes that key entirely. It is how you drop a provider, not how you pause one. |
| **Test this key** | OpenRouter only | Asks OpenRouter about the credential. Spends nothing. It confirms the key, not any particular model. |

A local model — Ollama, LM Studio, llama.cpp — is named only in Pro, as one sentence at the foot of the providers. It will connect there once there is a base-URL setting to point it at. It does not exist yet.

## Which model builds my wiki, and how do I change it?

**Settings → AI model & keys → Your AI model**. Ingest, Wiki Health and Save to wiki all run on this one model; there is nothing separate to set for each. One model keeps the ingest prompt cache warm and keeps one bill to read.

The block shows the model in a picker, with its provider and what a typical article costs, for example "Gemini · about $0.04–$0.07 for a typical article" (the same range a domain's Add tab shows; with no domain yet it says the price appears once you have one). Pro adds the model id, its price per million tokens in and out, when that price was checked, and what the measurement found. One sentence says where the choice came from:

| The page says | It means |
|---|---|
| follows the app default | Nobody chose it. A Curator update can move you. |
| You chose this one | Your pick. Updates will not move you off it. A **Follow the app default** button undoes it. |
| Set by `LLM_MODEL` | An environment variable outranks anything you click here. |
| not the one running | You chose a model, The Curator refused it on read, and fell back. Choose again to fix it. |

Under a **CHEAPEST MEASURED** heading it names the cheapest measured model for the keys you have connected, with a **Use it** button when that is not the one you are on. It says cheapest measured, never best, because the first is a fact. A **Recommended for ingest** line, when there is one, says why, with its own **Use it**. In Pro, **Change…** opens the full list, cheapest first within each provider, and **Used by** lists the jobs that run on the model.

**The rule that surprises people, changed in v3.45.0:** saving a key connects that provider and nothing else. It becomes the one that builds your wiki only if nothing else already does, which in practice means on your first key. After that the build lane moves only when you change it under Your AI model. Choosing a model from another provider switches to that provider, so the bill moves with it. If you disconnect the provider that was building, the lane falls to the cheapest measured model you have connected, and the app tells you where it went.

Chat is a separate lane, chosen per message in the composer, and is unaffected by any of this.

## How is Claude Haiku 5.5 priced, and which Anthropic models are offered?

Claude Haiku 5.5, added on 8 October 2026, costs $0.10 in and $0.50 out per million tokens, a tenth of Haiku 4.5, on any call whose prompt is up to 100,000 tokens; a call over that pays five times as much on every token. A chat question stays far below the line; the first call of an ingest into a large wiki does not. The Curator records which calls crossed and charges each at its own rate, and cost estimates and the budget cap assume the higher rate for any call that could cross. It can build the wiki: on a 3,300-page wiki it cost under half of Haiku 4.5 per ingest. The Anthropic default stays Haiku 4.5. The app offers the current Anthropic generation and the one before it: Haiku 5.5 and 4.5, Sonnet 5.5 and 5, Opus 5.5 and 5. Older ones were retired; a saved pick of one moves forward to the same family's newest model, and a note says so once.

## How do I start and quit the app?

**The Mac app.** Open it from Applications or the Dock. It opens in its own window, opens no browser tab, and has no `localhost:3333` to bookmark — it picks a free address each launch so it can never fight with a browser install over a port.

| You do | What happens |
|---|---|
| Close the window, red button or Command-W | The window hides. The app keeps running and anything in flight keeps going. |
| Click the Dock icon again | The same window comes back. Nothing restarts. |
| Open The Curator a second time | It refuses with "The Curator is already running" and brings the existing window forward. |
| Quit, Command-Q or Dock icon → **Quit** | If an ingest, compile or update is in flight, a dialog headed **"Quit now?"** offers **Keep working** and **Quit anyway**, naming what is running. **Keep working** is the default. |

**The Windows app.** Open it from the Start menu or the Desktop; it opens in its own window and only one copy runs at a time. With the tray icon off (the default), closing the window quits the app, and it asks first if an ingest or another write is running (the window stays open while it asks, and **Keep working** keeps it). With the tray icon on, closing the window hides it to the tray; quit with **Quit The Curator** in the tray popover or menu, or **File → Exit**. Its menus are File, Edit, View, Window and Help; **Help** holds **Check for Updates…** and **About The Curator**.

**The browser install.** Click **The Curator** in your Dock, or run `node src/server.js`, then open http://localhost:3333.

| You do | What happens |
|---|---|
| Close the browser tab | The server keeps running in the background at near-zero CPU. Nothing is lost. |
| Click the Dock icon again | The tab reopens and reconnects to the running server. No restart. |
| Right-click the Dock icon → **Quit** | The server actually stops. |
| Press Control-C in the terminal | The server stops. |

There is no **Stop server** button in the interface, deliberately. Quitting the browser install does not warn you about work in progress — that check exists only in the Mac app — so do not quit during a long ingest.

## How do I update to a new version?

**The Mac app updates itself.** Use **The Curator → Check for Updates…** in the menu bar, or **Settings → General → Software update → Check for updates**. It downloads the new version, checks it, swaps it in and restarts, with no Gatekeeper prompt to click through. Your knowledge base, keys and sync settings are untouched. If a check fails it says why and the copy you are running keeps working, because the new version is never put in place until every check on it has passed. You do not download it again. If Check for updates says the release list from GitHub did not arrive in full, the connection was slow or dropped: try again. (Before v4.2.2 the same thing said the response was "not in the expected form"; that sentence now means only that GitHub sent something that is not a release list.)

**The Windows app updates itself.** Use **Help → Check for Updates…** or **Settings → General → Software update → Check for updates**, then **Download and install**. The new setup program is downloaded into `%LOCALAPPDATA%\TheCurator\updates` and checked: its size and SHA-256 must match what GitHub publishes, and its version must be the one offered; a file that fails a check is never run. At **Update ready to install** nothing has changed yet; **Restart and finish** closes the app, runs the installer silently and reopens The Curator on the new version. Your knowledge base, keys and settings are outside the program folder and are never touched. If Claude Desktop is connected to The Curator, it keeps a copy of the app running as its connection and Windows cannot replace a running program, so the update stops before changing anything and offers **Close the connection and update** (afterwards quit and reopen Claude Desktop), or you quit Claude Desktop and press **Restart and finish** again. The app closes only once its update helper is running; if the helper cannot start, the app stays open, keeps the downloaded setup and says so. If an update does not finish, a message box says so and the app says it again when it next opens; every step is logged in `%LOCALAPPDATA%\TheCurator\logs\update-install.log`, and running the kept setup from `%LOCALAPPDATA%\TheCurator\updates` (or the installer downloaded again from https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe ) repairs the app with your data intact. A real update from one version to the next is rehearsed in CI, and the update from 4.0.0 to 4.0.1 was confirmed on a real PC on 2026-11-21 with no security prompt. Known limits: signing out of Windows, or running the installer by hand, while The Curator is saving can cut that one save short; **Close the connection and update** can cut short a save your agent harness is making to your wiki at that moment, so let it finish first; and if your Windows user folder name contains an apostrophe, quit The Curator yourself before running the installer by hand, because the installer may not notice it is open.

**The browser install updates in place.** **Settings → General → Check for updates**; if one is available an install button appears and the confirmation names the versions. It replaces its own program files with the published version, reinstalls dependencies and restarts, and the browser reloads itself. From the terminal, the equivalent is `cd ~/the-curator && git pull && npm install` and then restarting the server.

If your local build is newer than the published one — because you have been working on the code — no install button is offered, deliberately: installing would discard your newer commit.

With Pro on, **Settings → General** tells you which install you have: the **This install** line under Software update, and the **Install mode** row of the System check table, which reads either "Source install (git checkout)" or "Packaged app".

## How do I find my way around the app?

There are no tabs. Everything is reached from a narrow icon rail down the left edge, and the screen is three columns: the rail, a contextual panel beside it that changes with the view, and the main column. Every rail icon carries its name underneath it. **Since v3.76.0 the layout adapts to the window's width:** at 1100px and wider nothing changes; between 800 and 1099px the contextual panel narrows and the Getting started panel sits across the top of the main column instead of down its right side; under 800px the contextual panel folds away, the main column takes the full width, and a **Sidebar** button at the top of the rail slides it back out (it closes when you pick something in it, click beside it, or press Esc). The Mac app's window has a 960px minimum, so it only ever shows the first two steps.

At the top of the rail, the mark is a button: it takes you **Home**.

Since 2026-12 the rail is **Home** and the **three brains** — each brain has one short name everywhere:

| Rail item | What it is for |
|---|---|
| Home | **Who is working where** first — this computer live: each agent harness "in use now" (asked The Curator within 10 minutes), "open now" (its connection is running, it has not asked yet; since v4.13.0) or "used ‹age›"; the Claude app shown once, as its Code tab with its chat as a quiet line under it; harnesses not in use fold into "Set up later here: …". Each other computer is never live: "as of its backup ‹age›", which harnesses were open at that backup, their last saves, and "Backs up automatically every 15 min while The Curator is open there" when it does. Then **Needs you**: one list across the brains and Backup, one row per need, one button (the first violet, priced when it costs money); a project need is a harness in use here ("Codex · Instructions old", **Fix it in Handoffs ›**). An optional need (Health choices, Skills old, Instructions old, set-up prompts) offers **Not now · back in 3 days** (v4.13.0; never on Backup needs, failures, refusals, costs, "Saves under another name" or "Not connected"): it leaves the ◆ count, stays in sight as "N snoozed · back ‹day›" (**Show**, **Show again**), returns early if it changes; this computer only. Then one card per brain; a domain the free background Health scan is reading says "checking…". "Nothing needs you right now" only when every source was read, else "Nothing found · N not checked". Pro adds a 24-hour activity strip and how your knowledge moves.; a Backup need and another computer's newer notes are ONE Needs you row with **Back up now** |
| Your brain | Your domains (was **Domains**): pages, health, adding sources. |
| Team's brain | Your **Shared Brains** (was the domain page's Shared Brain tab and a separate view): one table — Shared Brain · From your domain · You send · You get, one button per row — and one page per Shared Brain. No sidebar. |
| Agents' brain | Your projects (was **Projects**): a notebook your agent harnesses share. |

**Chat is now Ask**, a button in each brain's header (Ask ‹Shared Brain›, Ask a Shared Brain, Ask on Home). It opens the same chat, which still answers one domain's wiki at a time.

At the bottom of the rail: the theme toggle, **Backup** (was captioned **Sync**; the page is "Backup and your computers", its button still **Back up now**), the **Pro** switch and **Settings**.

**A Shared Brain's page** (Team's brain): a picture (you and the others → the shared wiki → your read-only copy); the amber **Send N** row with its price inside the button and the sentence "The group gets an AI summary of each page, never your original files" (Send asks first; "N to send" is said only there and in the header); **Send and receive** — **Get updates** ("Pulled N days ago", or "Nothing to get yet" on a new brain; The Curator never says "in sync", because it cannot know what the group wrote without asking GitHub) and, for an admin, **Combine what people sent** (was Run synthesis: "● N people sent since", "Nothing new to combine · as of ‹age›" or "Not run yet · nobody has sent", priced per difference, never a total); **Who wrote it** (people who have sent, shares adding to 100% — Pro's columns **Pages sent** and **Share of pages sent** count distinct pages each person sent; "Nobody has sent yet" before the first send; **Check again** re-reads); **This connection**, one block whose row says the GitHub token's state — checked when the page opens ("Token works · checked just now": it read the repository and GitHub's repository permissions allow sending — a fine-grained token limited to reading can still show it, and a refused Send then says so; "Can't send · read only" when the permissions say read only, never for a read-only member; "Can't check now" offline or rate-limited) — and opens a drawer with the token, what is shared, the admin token and **Leave**. **Invite** and **Start or join** are header buttons that open drawers with steps; Join's first step, pasting the invite code (not a password), is in the drawer, and Continue opens the setup wizard at its token step. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#7d-home-and-teams-brain

Anything you can press — a button, a row, a menu item, a link — turns the pointer into a hand (since 4.2.0), and in every drop-down menu the row under the pointer or the arrow keys is highlighted in both themes.

## What is Pro mode? I can't find a control the guide describes

Since version 4.2.0 the app has one switch, **Pro**, on the rail directly above **Settings** (on every screen) and in **Settings → General** (the **Pro** row of the Appearance card). Off, the default for everyone, shows the **simple** layout: each screen answers in a sentence and gives the next step. On shows every detail and control, in tables, open. Since version 4.3.0 the two are **different layouts of the same data**: a warning, a cost, a result, a refusal or a confirmation is never Pro-only, every task can be finished with Pro off, each thing has one name in both, and a button does the same thing in both. A Pro setting that is not at its default is said in words in Simple. It is free, saved on this computer only, never synced. There are no PRO labels any more; the glowing switch is the only mark. It changes the **Projects** page (4.3.0), a **domain's page** (4.4.0) and **Chat** (4.5.0: Pro adds the Project, length and Model pickers, the From filter and Select, each answer's model, tokens and time, and the What was read table) and **Settings** (4.6.0: Pro adds the full key rows and per-million rates, All models and Test on my wiki, the Spending limits fields, the agents' install surface, Skills, Test all 24 tools and Tool activity, the System check table); with Pro off a project ends with one quiet line naming what Pro adds (figures beside each picture, every check in one table, every note of every work-stream) and **Turn on Pro ›**. Controls marked (Pro) in these files appear only with Pro on. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#7c-simple-and-pro

**When guiding someone through a screen, first ask whether Pro is on** (the Pro switch at the bottom of the left rail, or Settings → General). If they cannot find a control marked (Pro), tell them to turn Pro on; it changes nothing the app does.

**Ingest left the rail in version 3.64.0 and did not leave the app**: it is the **Add** tab of a domain's page. Shared Brain is now **Team's brain** on the rail (2026-12).

The first time you open The Curator it lands on **Domains**. After that it opens wherever you left off, remembered per browser. Two exceptions: a screen that failed to load last time is not restored, and a screen an update has removed or renamed is ignored. You get Domains in both cases.

**Moving between places** (version 4.5.1): the rail highlight moves at once, the old page fades out in about a tenth of a second while the new one fades in, and the new page can be clicked and typed in straight away. Each place shows what it last knew and checks for news in the background (if a check takes more than about 150 ms, Sync says "— checking…" beside its count until it lands, shown once and never blinking, the same with reduced motion); Domains, Projects, Sync and Settings come back at the scroll they were left at, Chat at the newest message, and a door that goes somewhere specific (Open in Projects, Connect an agent harness) starts at the top. Reduced motion swaps instantly. Switching to another knowledge folder clears what the places remember.

Four things are not rail destinations. **Reading a wiki page** is an overlay that slides over the main column; close it with Escape, a click outside it, or its cross. No reader in this release holds a text field; as a safety net, if one ever does and you typed into it, a click outside does not close it and a rail press asks "Discard what you typed?" first (Keep editing, the focused button, returns you to the field; Discard and go closes it). A field left as drawn is not typing. **Wiki health** and **Ingest** live inside a domain, on that domain's page; Shared Brains are **Team's brain**.

## What do the small dots and bars on a row mean?

Five consistent visual channels, none of them a screen of their own, and — since version 3.66.0 — the same five everywhere the app has a reading, including the Mac menu bar widget, because a Windows or Linux user has no widget and must see the same fact in the app.

| Channel | What it shows | Example |
|---|---|---|
| **Identity dot** | Which domain — one of twelve colours, recorded for the domain itself (since v3.76.0, in a small file in its folder), so adding, deleting or renaming another domain never changes it; the same colour wherever that domain is named, and on every Mac that syncs the folder | A domain's dot in the sidebar, a Chat domain chip, a row in "Domains in this folder" |
| **Freshness dot** | How recent a reading is, as a tier | The dot beside "saved 41 min ago" |
| **Clock + age** | How recent, in words | "saved 41 min ago" itself |
| **Depth bar** | Size or share against a named total — never an unnamed one | A document's size against a project's 200 KB budget, issues per category in Wiki health, a project's saved sessions against the busiest project |
| **Tone** | An outcome — ok, warn, danger or quiet — shown only as a mark (a border, a rule, an icon), never as coloured text | A monitor's status line |

None of the twelve identity colours is also used for freshness, danger or a warning, so a domain's dot can never be mistaken for one of those. A depth bar only turns danger-toned when its named budget is actually exceeded, and that fact is always also stated in words, never colour alone.

## What is on a domain's page?

Since the "Your brain" redesign (December 2026) a domain's page answers "what is in it, and is it healthy?" at a glance. At the top: **Your brain / Domains**, the domain's colour dot and name with an information mark, **one state line** such as "312 pages from 53 sources · last added 2 days ago" with a health mark beside it (**◆ 3 choices wait** in amber, **○ 2 free repairs** in grey when only free fixes wait, **Healthy** (a tick) only when no choice and no free repair waits, or **○ Health not checked yet**; ◆ counts choices on every screen — Home, the rail, the sidebar, the header and the Health tab — never every open issue), then **Goes to**: one link per Shared Brain the domain sends to (with "◆ 23 pages to send" when pages wait) and "2 projects ›" (opens Projects). A mirror says **Comes from** its Shared Brain. Buttons: **Ask ‹domain›** (opens Chat scoped to it) and **···** with **Rename…**, **Projects…**, **New project…**, **Shared Brain…**, **Join a Shared Brain…**, **Start a new Shared Brain…** and **Delete…**. The tabs are **Add · Pages · Health** in both layouts; **Pages** opens first, an empty domain opens on **Add**, and the tab you last chose wins. **Shared Brain** and **Projects** are no longer tabs: they open as panels on the page from Goes to or **···**, with **‹ Back to ‹tab›** at the top. The Files tab is now part of Pages.

| Tab | Simple | Pro |
|---|---|---|
| **Add** | The drop card, each staged file's price, one **Add N to the wiki** button with the total and the short note "An estimate; the actual spend can be a little higher.", Added recently with each run's source file (a row opens its report). Before a file: "AI model: ‹model› · about $0.04–$0.07 for a typical article". Not on a mirror. | + tokens and AI calls per file, **Change** beside the model |
| **Pages** | A picture: What it holds (People & things, Ideas, Sources, with counts) and Sources added per week over 12 weeks ("33 sources in 12 weeks · newest 2 days ago"). Then a search box, chips All · People & things · Ideas · Sources with counts, and rows newest first: a kind tag, a Source's original file name, one figure ("from 4 sources", "23 links in", "links to 9 pages") and an age | (Pro) + the pages' size, a sortable table: Page · Type · Path · Links in · Links out · Size · Changed, a **Columns** menu, a **Wiki · Project files · All** lens, and a **Domain files** chip: read-only `CLAUDE.md`, `wiki/index.md`, `wiki/log.md`, the originals in `raw/` and other notes (originals are not synced) |
| **Health** | Wiki health, unchanged; the badge is the count from the last check | Same |

Every row opens in the right-side reader; a Source's reader shows its original file (**Reveal in Finder**) or says it is not on this computer. Every warning, cost and outcome is in both layouts. On a large domain 150 rows are drawn at a time, with **Show more**; a line under the list says when `.md` files outside the three page folders are not listed. The sidebar marks each domain with **◆ N** or a tick, and its foot has **Connect a chat app** (opens Settings → Agents).

## What is a domain, and how do I create one?

A domain is a focused knowledge silo — a dedicated wiki for one topic area, with its own AI schema, wiki pages, chat conversations and Obsidian graph cluster. Domains are siloed from each other by default.

Click **Your brain** (was Domains) in the rail. The panel beside the rail lists every domain under a **KNOWLEDGE** heading with its page count. Markers on a row: **RO** for a read-only Shared Brain mirror; on the right, **◆ N** in amber when N choices wait in Health, a **tick** when the last scan found no choice and no free repair, and a small **hollow ring** otherwise — free repairs only, health **not checked yet** (open the domain and its free scan runs), or checked before the wiki last changed. The row says its age in words, with no ring or clock glyph. Updating to v3.76.0 may change the domain colours once; after that they stay put. Above the list sit **New domain** and **Use existing folder** (both outlined: the page beside them has the one violet button).

| Action | What happens |
|---|---|
| **New domain** | Give it a **Name**, an optional **Description**, and pick a **Template**: **Generic** (a balanced starting schema, the good default), **Tech**, **Business** or **Personal**. The template writes the domain's starting schema, which tells the AI how to categorise what you ingest; you can edit it later. Nothing is written until you click **Create domain**. |
| **Rename** | Changes the display name immediately. Wiki pages, conversations and Obsidian links are preserved. A read-only Shared Brain mirror cannot be renamed — its name comes from the Shared Brain it mirrors, and there is no rename control on the Shared Brain page either. |
| **Delete** | The confirmation names the folder and counts what goes with it: pages, the Memory of its projects, saved conversations and raw sources. You type the domain's folder name to confirm; the **Delete domain** button stays disabled until it matches exactly. Since v3.73.0 the domain is moved to The Curator's trash (`.curator-trash/domains/` in the Curator data folder), not erased: to restore it, open **Settings → Trash** and press **Restore** (v3.76.0) — it never overwrites; if the name is taken it offers `<name>-restored` — or move the folder back by hand. **Delete forever** there erases one item for good after you type its name. The trash never syncs; a restored folder does, on the next Sync. Nothing empties the trash automatically. With sync configured, the deletion still reaches GitHub and your other computers on the next Sync. |

If one of these is refused because something else is writing to that domain — an ingest, a sync, an MCP write — you get a clearly marked "Not done — the server refused this." message rather than a silent failure. Wait and try again. Changes appear in the app and in Obsidian instantly, with no restart. If sync is configured, run **Back up now** soon after a rename or delete.

## How do I point The Curator at wiki files I already have?

Two entrances to the same action: **Use existing folder** in the Domains sidebar and on the empty-state card, or **Choose folder** in **Settings → Knowledge folder**. Both open a folder picker (on Windows since version 3.87.1, on Linux since 3.88.2 via zenity, kdialog or yad). If the picker cannot open, the message comes with a field: paste the folder's full path (File Explorer's address bar shows it) and press **Use this folder**.

**Pick the folder that CONTAINS your domains, not a domain.** A knowledge folder holds one folder per domain, and each of those holds a `CLAUDE.md` and a `wiki/`.

```
the-curator/
└── domains/          <- pick this one
    ├── articles/     <- not this
    │   ├── CLAUDE.md
    │   └── wiki/
    ├── business/
    └── projects/
```

Pick `articles` and The Curator looks inside it for domains, finds none, and shows an empty list. An empty folder, a folder picked one level too deep, somebody's Pictures folder and an unmounted drive all produce exactly the same answer and are indistinguishable, so rather than guess the app tells you what it looked in: **No domains found there**, with "Looking in `<path>`", and a **Go back to the previous folder** button.

**While Sync is connected the folder can't change** (version 4.1.2): the app says "Disconnect Sync before you change the folder" and changes nothing, because Sync backs up one folder and, before 4.1.2, the next Sync after a change removed every other domain from GitHub. Open Sync, choose Disconnect, change the folder, then connect again. If the folder changes another way (for example Start fresh on a damaged settings file), Sync stops before sending or receiving anything, names the folder it backs up, and says to set it back (Settings accepts that one folder while Sync is connected) or reconnect.

Nothing is copied, moved or converted. Pointing the app at the folder is the whole migration. What you redo once: paste your API key again, reconnect Personal Sync, and press **Set it up for me** in Projects → Connect an agent harness if you use the MCP. What never happens: no file is deleted, rewritten or converted, and your browser install is not modified.

The **Choose folder** button greys out while anything is writing to your wiki, because changing the folder mid-ingest would scatter the rest of that document's pages into the new location. There is no field to type a path into; on Linux and Windows use the `DOMAINS_PATH` environment variable instead.

Default knowledge folder: `~/Library/Application Support/The Curator/domains` in the Mac app, and your install folder, for example `~/the-curator/domains`, in the browser install.

## What file types can I ingest?

| Type | Extension | Example |
|---|---|---|
| PDF | `.pdf` | Research papers, book chapters, reports |
| Text | `.txt` | Articles you have copied, lecture notes |
| Markdown | `.md` | Notes from other apps, written summaries |

Only text-based PDFs work. A scanned PDF is an image of a page and has no extractable text; there is no OCR step. Run OCR first — macOS Preview → Tools, or `ocrmypdf` — or copy the text into a `.txt` file.

Save `.txt` and `.md` files as UTF-8. A file saved in another encoding (an older Windows or Mac encoding, for example) is still ingested, but letters outside plain English (such as č, ž, é) are replaced by a replacement mark, and the ingest's report says so and names the file: re-save it as UTF-8 and ingest it again to keep them. The Curator does not guess the encoding, because a wrong guess would put wrong letters in the wiki without warning. UTF-16 with a byte-order mark is read correctly. The copy in `raw/` is kept exactly as uploaded.

## How do I ingest a document?

On a domain's **Add** tab (the redesign of 2026-12-02):

1. Click **Domains** in the rail, pick your destination domain, and open its **Add** tab. The destination is the domain whose page you are on.
2. Drop one or more PDF, Markdown or text files on the card that reads **"Drop sources here"** — "PDF · Markdown · text · add several at once" — or press **Choose files…**. The files stay in a list until you add them; **Remove** takes one out, **Clear** empties the list.
3. Each file shows its own price as soon as it is in the list (a grey bar while the app works it out, then for example "≈ $0.020–$0.050"). Working out the price is free: no AI call, nothing uploaded. A file the app has already read says "$0 · no AI call".
4. Press **Add N to the wiki** — the one button carries the total of the rows, for example "Add 2 to the wiki ≈ $0.030–$0.080". It waits while a price is still being worked out, so nothing is spent unpriced. Beside it: "AI model: ‹name›" with an ⓘ; Pro adds **Change** and the tokens per file.
5. Progress runs in the file's own row: the step, and how long this step has taken. Two or more files run as a batch (below); its spending cap and "re-read files already added" are under **Options**, whose summary says what they are set to.
6. When it finishes, one line says what happened — for example "Added "On Computable Numbers": 9 new pages · 4 updated · 1 note." — and the run is first in **Added recently**.

**Added recently** lists what reached this domain, newest first: the source's file name when known, when, how many pages were new and how many updated ("nothing new written" when none), and a tag with how many notes the run left (a page dropped, redirected or renamed, a shortened source). Press a row to open its report on the right: the new pages, the updated ones, every note in full, and what it cost. The list is read from the domain's log, so it includes runs from your other computers; the new/updated split and the cost are kept only for recent runs on this computer, and an older run says "N pages written".

The full-page Ingest view (no button any more; it opens only if it is where you last left off) still has the earlier form: a domain picker, a drop zone, **Ingest**, a progress bar and the result under it.

Dragging from Finder works anywhere in the full-page Ingest view, not only on the drop zone exactly. In the **Add** tab of a domain's page the target is the tab itself: a file dropped elsewhere on that page is refused rather than opened, because dropping a file on a web page normally navigates away from the app. Dropping two or more files at once starts a batch, exactly as picking several from the file browser does.

What actually happens: the document is saved untouched to `raw/`, its text is extracted, and the AI plans and writes pages into three folders — `entities/` for people, tools, companies and frameworks, `concepts/` for ideas and techniques, and `summaries/` for one page per source document. Existing pages are **merged**, not duplicated: a second document about the same person adds to the one page that exists. Links are then repaired and made two-way, and the domain's index and log are updated.

The drop zone in the chat sidebar is not connected, says so on itself, and sends you here.

## How do I ingest many files at once?

Selecting two or more files switches from the single-file flow into a **batch queue** — one durable, resumable job that ingests every file one at a time and survives you closing the tab or restarting the app. Selections add up across as many drops and folders as you like; adding the same file twice does nothing, because files are matched on name and size.

You see a confirm screen first and nothing is spent until you press **Start batch**. It lists every file largest first, any files it will not accept, and an estimated cost range in dollars and tokens. Its controls: a cross on each file to drop it, **Add more files**, **Clear all**, a **Budget cap (optional)** field, and a checkbox reading **Overwrite existing pages for files already ingested**.

| Control or behaviour | What it does |
|---|---|
| Largest file first | Bigger documents build up the wiki's vocabulary early, so smaller files later in the batch link into a richer wiki. |
| One file at a time | Enforced as a hard guarantee, never parallel. Two files ingesting into one domain at once would each believe the same pages already exist and could create competing versions of the same page. |
| **Pause** | Finishes the file currently ingesting, then stops. Lossless: it never interrupts a file partway. |
| **Cancel** | Stops the batch and the current file right away, at the next AI call. Completed work stays in your wiki; nothing is deleted or rolled back. The interrupted file shows as **Stopped** and can be re-ingested with **Overwrite** ticked. |
| **Resume** | Continues exactly where it left off. |
| **Dismiss** | Clears a finished, cancelled or failed batch from the screen. It deletes nothing, and is unavailable while a batch is live. |
| Budget cap | A dollar ceiling. The batch pauses when the running total reaches it. If the model in use has no published price, a cap is refused rather than accepted unenforceably; the batch itself still runs. |
| Already-ingested files | Marked **Skipped** the moment you create the batch, before anything is uploaded or any AI call is made. The Overwrite checkbox re-includes them. |

**Since version 3.66.0**, with a cap set, spend is drawn as a depth bar against it — "$0.04 spent of the $0.05 cap" — appearing once the first file has been charged (before that the line reads "pending first file"). The cap is checked between files, so the file that crosses it finishes and is charged; the bar then turns red and a line states the overshoot in words: "$0.06 spent, $0.01 over the $0.05 cap." Without a cap there is no bar. The estimate carries the same run line — what it runs on and roughly what it costs — beside its existing figures.

The batch can pause itself. The reasons it gives: the AI provider rate-limited us, the AI provider is temporarily unavailable, budget cap reached, 3 files failed in a row, the app restarted mid-batch, or this domain is locked by another process. In the first two cases The Curator has already retried with backoff and nothing was lost — wait a few minutes and click Resume.

If the app itself restarts mid-batch, the batch is deliberately never resumed automatically, because spending money while you are not there to see it is not a decision the app makes for you. The file that was mid-ingest is reset to waiting, and re-running it is safe.

When the batch finishes you get an aggregate report — completed, failed, skipped, total pages, total warnings, total spent — and then a free local Wiki Health scan across the whole domain. On a cancelled batch the total reads "at least $X", because the AI call in flight when you cancelled cannot be measured.

## Why does the cost estimate depend on my existing wiki?

This is the single most counter-intuitive thing about ingest cost. Every ingest call re-sends the list of your domain's existing pages so the AI can link into what is already there instead of creating duplicates. That overhead is near-fixed per AI call, so it weighs far more heavily on a short note than on a long document.

Measured against a real wiki of about 3,300 pages versus an empty one, the same document costs roughly 39 times more as a 2 KB note, 27 times as a 5 KB short article, 15 times as a 13 KB article, 3.3 times as a 40 KB chapter, and 2.1 times once a document is long enough to hit the per-ingest size cap. The confirm screen does not use a generic multiplier: it computes the real ratio for the files in front of you.

There is also a size where cost jumps rather than tapering. Around 15,000 characters a source crosses from a single AI call to the multi-phase pipeline, which roughly doubles the input tokens — so two similar-looking files either side of that line can show noticeably different estimates, and that is expected.

The estimate is a range, not a ceiling. The low figure assumes prompt caching applies and the high figure assumes it does not. Real spend can land above the high figure; on one measured batch it came in at just over 103 percent of it.

## How large a document can The Curator handle?

The ingest pipeline caps the input at 80,000 characters, about 20,000 tokens, per ingest, to keep latency and cost predictable. If your source is longer you get a red **Attention** entry on the result panel saying exactly how much was processed and how much was dropped; content past the cap is not seen by the AI. For inputs over 15,000 characters a multi-phase pipeline kicks in automatically: an outline pass, then page content written in batches, then a programmatic index merge.

| Document size | Behaviour |
|---|---|
| Up to about 25 pages, 10,000 to 15,000 words | Single-pass ingest, 15 to 60 seconds. The most common case. |
| 25 to 100 pages, book chapters, long papers | Multi-phase pipeline, about 1 to 5 minutes. Works reliably. |
| 200 to 300 pages, full books | Multi-phase still works but is not stress-tested at that scale. Expect 10 to 20 minutes. If it stalls, split by chapter. |
| Scanned, image-only PDFs | Will not work. Convert to text first. |

A still percentage with a moving timer means it is working normally — several steps are a single AI request, and there is no way to show progress partway through one response. A frozen timer with no error message for several minutes is worth refreshing and retrying. If the provider is briefly overloaded the progress label turns amber and says so, for example "Service busy — retrying in 9s… (attempt 2/3)".

## Is it safe to ingest the same file twice?

Yes. The pipeline is idempotent on re-ingest. The summary slug is computed from the source filename, so `report.pdf` always lands on `summaries/report.md` and the second ingest merges into it. Entity and concept pages are deduplicated by three passes at write time, index rows for slugs already present are skipped, and duplicate bullets are removed after every write.

To re-ingest one source: open **Ingest**, pick the same domain, drop the same file in and click **Ingest**. The Curator recognises it, under any file name, and says what a press would do before spending anything. A changed file, or an unchanged one with a model that has not read it, gets a real reading: new pages and sentences mostly new to a page, with nothing already written changed. An unchanged file on the same model has nothing to add: there is no button to spend with and no AI call, unless a gap remains (a stub page, no Key Takeaways), which gets one more reading. One exception: a file that holds figures, code names or tables and was read before The Curator kept a source's figures gets one more reading, once, to add its Key Facts; the cost is shown before you press. Measured: the same model found 0-2 more of 12 hand-picked facts a press, another model 5-8.

There is no list of previously ingested files in the app. Your originals live in `domains/<domain>/raw/` on the machine you ingested them on.

## What do the entries in the ingest report mean?

Most of them are successes, not problems: they are the safeguards reporting what they caught and fixed. Each entry is categorised, and the banner's border colour matches the most severe one.

| Category | Mark | What it means |
|---|---|---|
| Auto-fixed | tick, green | The Curator detected something the AI did wrong and already fixed it. Nothing to do. |
| For review | warning, amber | Something it cannot auto-resolve. Read the entry; you may want to act in Wiki health or re-ingest. |
| Attention | warning, red | Something material, usually source truncation. Read the entry. |
| Info | information, blue | A contextual note. Usually safe to ignore. |

From v3.84.0 a summary missing a title, a source or Key Takeaways, and two different sources that map to one summary name (kept as separate summaries), both appear under For review. Typical auto-fixes: an author entity the AI forgot was injected; an honorific slug such as `dr-tali-rezun` was redirected to the canonical one; a concept named as a spelling variant of an existing page (`hand-off`, `handoff`) was written into that page, with nothing that page held lost; a hub page's plain-text mentions were turned into links. Typical review items: some wikilinks do not resolve to an existing page, a page had to be rewritten more briefly, or a stub page was created because the AI failed to write content for it. The two Attention entries you are most likely to see are source truncation at 80,000 characters, and "Could not extract text from *file*", which means the PDF is encrypted, scanned or malformed.

Any issue that happens 3 or more times in one ingest is collapsed into a single summary line. No detail is lost: every page written is still listed individually in the change list above the warnings. Two kinds are deliberately never grouped — "Keeping both" near-duplicate notices and a newly injected parent page — because each names something specific worth looking at. The Curator merges a new page into an existing one on its own only when the names differ by spelling; names that merely look alike keep both pages, for you to compare in Wiki health.

Below the change list a small footer reports the real usage for that ingest, not an estimate: provider and model, how many calls, input and output tokens, and cached-read and cache-write tokens where they are non-zero.

## How do I get better results out of an ingest?

- **Use descriptive filenames.** `atomic-habits-summary.txt` is better than `notes.txt`, because the filename becomes the summary page's name — `report-2024.pdf` always lands on `summaries/report-2024.md`.
- **One document per file.** Do not combine ten articles into one file; each document should get its own summary page. To add many at once, select them all and use batch ingest.
- **Clean up copy-pasted text.** If you paste an article from a website, remove the navigation menus, cookie banners and footer text first. Cleaner input makes better pages.
- **Mind the free-tier rate limits.** Ingesting five or more documents on Gemini's free tier will often hit a quota partway through.
- **Read the warnings panel after each ingest.** If it says the source was truncated or a stub page was created, the ingest finished but with reduced quality, and the entry tells you what to do. Re-ingesting is always safe.
- **A second source on a topic you already have can cost one or two extra calls.** If the AI's reply adds no entity or concept page although the source clearly covers pages you already have, The Curator asks the same model once more, and on Gemini then asks Flash Lite 3.1 once. One line in the result names the models and the extra cost, which is included in what the ingest says it cost. It never asks more than twice, and an unrelated, short or first source never triggers it.

## Does ingest keep numbers, prices and technical details?

Yes, since v3.98.0. A source whose value lies in specific data (pricing, a budget, a plan, a report, a contract, results, an architecture document, a spec, an API reference, a decision record) gets a **Key Facts** section on its summary page, after Key Takeaways, up to 40 bullets: each figure exactly as written, with its unit, meaning, condition and period, date or version ("Q3 2025 revenue: €3.8M"). Endpoints, setting names, file names and versions stay letter for letter, in code style. Entity and concept pages keep the figures that belong to them, and chat reads a summary's Key Facts when it picks pages, so it can answer and calculate from them.

The Curator counts figures, code names and table rows first; an ordinary article gets exactly the ingest it got before, with no Key Facts. A short table is allowed but rarely written, so expect bullets; a source with more than 40 table rows says in the report that the wiki keeps a selection, and the full tables stay in the original file in raw/. A source ingested before v3.98.0 can be read once more with the same model to add its figures: drop it in again and the dialog gives the reason and the price before you press.

Model choice matters for data-heavy sources: on one pricing document with 29 facts, Gemini 3.5 Flash Lite kept about 19 and Claude Haiku 5.5 about 26.

Figures compound: a later source with figures (next year's report, a changelog) that updates pages the wiki already has is shown what those pages say now, and adds each new or changed fact to them as a Key Facts line with its year or version and the earlier value ("As of v1.5: port 7113 (was 7103)"). The old line always stays, so a page shows how a value changed. Measured on a product changelog: the new value reached the existing pages in 8 of 9 runs on Claude Haiku 5.5 (0 of 9 before); the AI can still put a change only on the new summary. It adds about $0.01 a follow-up on Haiku 5.5, included in the estimate. Limits: a technical document written as plain prose may not be recognised; large tables are summarised; chat matches words exactly.

Ingesting technical documents into a domain makes knowledge that compounds with later sources and that chat can answer across. A project's Documents (foundations) are different: canonical text kept verbatim for agents. Both are valid, for different purposes.

## Who sets the instructions an ingest follows?

Two sets of instructions go to the AI on every ingest. The first is the domain's schema, its `CLAUDE.md`: scope, what counts as an entity or a concept, the page formats. It is written from the template when you create the domain, and after that it is yours to edit; The Curator never rewrites it. The second is the app's own ingest instructions, built into The Curator and the same in every domain: one summary per source, a page for the author, reuse existing page names, keep to the three folders, plan roughly 5 to 30 pages. You cannot edit those; they change only with a release.

Since v3.81.0 the app's instructions also say that a source which introduces, announces, launches or reviews a named product, tool, app, service or project must give that product its own `entities/` page, even when concept pages cover its features. The Generic, Business and Personal templates now name tools and products as entities too, for domains created from then on.

## Why didn't the ingest create a page for something the source was about?

The AI decides the page list, and it can still leave something out or file it in the other folder. Check, in order:

1. **The ingest's report**, in the result panel and in the domain's `wiki/log.md` under that ingest's heading. A line saying a page was "redirected to canonical" means its content went into a page that already existed, possibly in the other folder, and that page keeps everything it held. A re-ingest or a later source never removes what a page holds either: the title and opening stay, and new wording joins a section or a bullet list only when at least half its meaningful words are new to the page or it holds a new number. The report counts what was left out as "passages not added". That is a word count and can drop a real new point (17 of 19 new facts survived one live check), so compare the source with the page if it matters. Only a stub page is replaced. Re-ingesting an unchanged file, under any name, changes no existing page: it still runs at its usual cost, creates pages that did not exist, and says so in the report. To correct a section, edit the file. An existing page keeps its folder, so if a product sits in `concepts/`, move the file to `entities/` by hand.
2. **Search the wiki** for a similar name, in both `entities/` and `concepts/`.
3. **Wiki health** on the domain's page: broken links to the missing name mean pages mention it and nothing was written for it.
4. **Fix it**: re-ingest the source, which is always safe, or ask your agent through the MCP to create the page.

Asking Chat why does not help. Chat reads the wiki's pages and the domain's schema, but it cannot see how an ingest ran or the app's own instructions, and since v3.81.0 it is told to say so and point you to the report and Wiki health.

## How do I open and read a wiki page?

Reading a page is not a place you navigate to. It is an overlay that slides over whatever you were doing. Two ways in: click a citation under a chat answer, or click a row in **Pages** on a domain's page. Close it with **Escape**, a click on the dimmed area outside it, or its cross. It never survives moving to another rail item.

The overlay shows the page's path, its title, a coloured type badge reading `entity`, `concept` or `summary`, its tags, and the body rendered as proper formatted text rather than raw markdown. Below the body is a **BACKLINKS** list of every page that links to this one, and clicking a backlink loads that page in the same overlay, so you can walk the graph without leaving it. Links inside the page body are highlighted but not clickable in the reader today — use the backlinks list, or open Obsidian, to follow links forward.

On a summary page a small bar above the content names the original document it came from, with its size and a **Reveal in Finder** button. Seeing "the original file isn't on this machine" there is normal rather than a problem: raw source files are deliberately never synced, so on any machine other than the one you ingested on, the app tells you the filename, size and ingest date but cannot open the file. Your wiki page is unaffected.

Every page is a plain markdown file on your disk, so you can equally open it in Obsidian or any text editor and edit it there. The app and Obsidian read and write the same files.

## How do I chat with my wiki?

Chat in one sentence: ask your pages a question; every answer shows the pages it cites and what it cost.

1. Click **Chat** in the rail.
2. Pick a domain from the composer's **Domain** picker. Chat talks to exactly one domain at a time.
3. Click **New chat**, or just start typing — a new conversation is created automatically. An empty chat offers an example question; pressing **Try: …** fills the box without sending.
4. Type your question and press **Send**, or Command-Enter on a Mac, Control-Enter on Windows. **Send** becomes **Stop** while the answer runs.
5. The answer streams in as the model writes it.

**Since v4.5.0 Chat has the two levels every rebuilt page has** (see "What is Pro mode?"). Ask whether Pro is on before describing a control that only Pro shows; the parts marked (Pro) below appear only with Pro on. Pro only reveals: a warning, a cost, a refusal, a confirmation or an outcome is never Pro-only.

| Part | Simple | Pro adds |
|---|---|---|
| Conversation list | **New chat**, **Search chats** (reads the messages, not only titles), rows with title, domain dot and name, and age, grouped Today, Yesterday, Previous 7 days, Earlier; a trash icon deletes a row after a confirmation | a **From** domain filter, **Select** to delete several (confirmed), message counts on rows (Pro) |
| Head | the domain, the conversation's title, an ⓘ, and **Save to wiki** once a question is asked | one sentence: questions and answers, when it started, pages the last answer read, the project, and the tokens of conversation that go with the next question (Pro) |
| Each answer | the text, numbered citations, **Sources** chips named by page title, the foot line **Cost $x · Copy · Ask again**, and every notice (fallback, cut-off, provider error, a page the budget left out); "answered by ‹model›" when another model than the quiet line's wrote it | the model, tokens in / out / cached and the time on the foot line; each source's page type and path; the reasoning stream where the provider sends it; the **What was read for this answer** table (Pro) |
| Composer | the text box, the **Domain** picker, **Send**, and one quiet line | the **Project** picker, the length (**Short · Balanced · Long**) and the **Model** picker with prices (Pro) |

**The quiet line** under the composer says what the next question runs on, for example "Answers from your Early Computing pages · runs on Flash Lite 3.5 · about $0.001–$0.009 an answer". The price is a RANGE, because what an answer sends grows with the wiki and the conversation: the low end is about 1,000 tokens in and 300 out (a short answer on a small wiki), the high end about 22,000 in and 800 out (the reading budgets full). These are stated assumptions, not a measurement of the user's wiki; on a model that reasons, the high end is a floor. On Haiku 4.5 it reads about $0.003–$0.026. A free model says "free"; a model with no published price shows no figure, never $0.00. The quiet line also states every Pro setting that is not at its default — "runs on Haiku 4.5, your pick", "answers Long", "scoped to project my-app" — so Simple never runs on a setting it does not show. With no key it says "add an AI key in Settings to ask". The real cost of each answer is on its foot line; pressing the cost opens its token breakdown.

The AI answers only from your wiki. If you have not ingested anything on a topic it says so rather than inventing an answer. Citations are numbered inline markers, in order of first appearance, with one **Sources** list under the answer: one chip per page, coloured by page type (entity, concept or summary) and named for the page's own title. Press a marker or a chip to open the page in the reader. Only citations that resolve to an actual page are numbered; anything else the model wrapped as a source is listed as an **unverified mention**, plain text you cannot click.

Chat adapts its shape to your question: a decision question gets a direct recommendation up front, a list or count question gets a focused de-duplicated list, everything else a synthesised answer. If an answer ends with "This answer was cut off", the model reached its per-reply length limit; you still get the partial answer, and a narrower follow-up gets the rest.

**What was read for this answer (Pro).** Chat does not send the whole wiki. It picks the best-matching pages within fixed budgets: up to 50 pages and 60,000 characters of page text, plus a catalogue of the domain's other titles of up to 12,000 characters. The Pro table, measured when the answer was written, lists: Page text (asked as a list, a decision or an explanation) with pages, characters and percent of 60,000; the Catalogue of titles against 12,000; and, when present, Project context and Conversation so far (no budget of their own). Figures are characters, not tokens. An answer from before v4.5.0 shows no table. When the budget left out a page that matched better than one that was read, was the best match, or is the page the question names, BOTH modes show the notice "A matching page did not fit this answer"; a left-out page that ranked no higher than every page read is said only in Pro's table, as "some matches did not fit".

**Plan, then read (large wikis).** When a wiki is too big to read whole (over 50 pages or 60,000 characters of page text), Ask makes two AI calls: the first chooses the pages to read from a short card per page (title, stated date, how it was added), the second reads them and answers. A small wiki, and an Ask about pages selected on the map, make one call. The Ask button shows both calls as one price range (its tooltip says it includes choosing the pages); the thread says "Choosing pages…" while the first call runs; the answer's cost is the total plus its two parts ("choosing pages $x · answer $y"), in Simple and Pro. The drawer under Sources says how the pages were chosen: chosen out of how many cards, each page in order with its reason, read whole or in part, and any chosen page not sent for lack of room. If the first call fails or its reply is unusable, the answer says "Pages were chosen by matching words — choosing pages from the wiki's cards failed (reason)" and uses word matching; a billed first call stays in the cost. Ask again runs both steps and prices both.

A shortcut: in **Domains**, the **Ask this domain** button drops you into Chat already scoped to that domain. If you have no domains yet, Chat offers a **Go to Domains** button.

## What is the Map beside Ask?

**Map** in Ask's header (or **Show on the map** under Sources) opens a 3D map beside the thread. Scroll zooms toward the pointer; titles appear closer in; drag turns, right- or Ctrl/⌘-drag moves. Read pages glint; quoted pages carry the SAME numbers as Sources (the finished answer's decide). A dashed ring = "not linked to the other quoted pages" (said in Sources). Press a number to read it; earlier answers: **Show on the map**. Breadcrumb/0: camera only; **Clear the map** clears. No extra AI call. **Connect two notes** shows how two pages link, free; **Ask about this link** is an ordinary answer, its price on the button. **Select and ask:** **Select** (or Shift-drag) lassoes pages; the composer shows "18 pages from the map" and a free line saying what fits ("All 18 read in full"); **Ask about 18 pages · ≈ $x** is the one priced button and reads only those pages (a source from an earlier answer says so). A dot's card: **Open** and a free **Ask about this page ›**. **Layers** (Research · Everything) only add marks — page types, most linked, nothing links here, added recently — kept on this computer. **Keep ▾**: Save to your wiki (one research page, or with topic pages; each priced), Save this view and Copy as Markdown (free). Map on/off is remembered on this computer. **Settings › General › Map beside Ask**: Auto · Full · Light · Off; a slow computer steps down and says "Running lighter on this computer". Off: "Map is off · Turn on in Settings" instead.

## I picked a domain but the answer came from another one

The **From** filter above the conversation list (Pro) **filters the list** — it never moves a conversation that is already open. What decides where a question goes is the composer's **Domain** picker, or **Ask this domain** on a domain's page. **New chat** starts in the domain the filter shows; with no conversation open, changing the filter moves the empty new chat too. Picking a domain in the composer moves a list set to a different domain along with it. Picking another domain in the composer while a conversation is open starts a fresh conversation there; a conversation lives in one domain's folder. The head always names the domain of the conversation on screen; check it before you send.

## Settings says Flash Lite but chat used another model

**Settings › AI model & keys › Chat** names the model a new chat **starts on** — but only until you pick a model in the composer's Model picker (Pro). The pick is remembered on this computer for every later chat until you pick another, and Settings shows it ("your pick in Chat: Haiku 4.5"). In Simple the quiet line says so: "runs on Haiku 4.5, your pick". In Simple, an answer whose model differs from the one the quiet line names says "answered by ‹model›" on its foot line, on a reopened conversation too (Pro names every answer's model there, without those words); a live fallback instead shows its notice: "‹A› was not available — answered by ‹B›. You are billed for the model that answered." To go back, pick the start model again in the Model picker.

## How do I change the chat model and answer length?

Turn on Pro. The composer then shows, beside the Domain picker, the **Project** picker, the answer length and the **Model** picker. Each is said in the quiet line when not at its default, so with Pro off again you can still see what the next question will run on.

| Control | What it does |
|---|---|
| **Length** | **Short** — a short direct answer, leading with the point and the two or three most important sources. **Balanced**, the default. **Long** — more depth and more supporting sources; it never dumps the whole domain. Remembered in this browser. |
| **Model** | The exact model that answers chat messages, with its price per million tokens and one plain line (any warning first, then how fast it answered when measured). Remembered on this computer. Hidden with no key saved. |
| **Project** | Adds a project's brief, latest handoff and Always-read documents to the answer's reading, on top of the wiki, with its own budget. A reopened conversation restores the project its last answer used. |

When an OpenRouter key puts hundreds of models within reach, the Model menu shows a working set — the model you are on, starred ones, recent ones, and measured ones — in catalogue order; a **browse** row opens the full catalogue with search and filters.

**Ask again** (on every answer's foot line, both modes) asks that answer's question once more on a model you choose. Both answers stay in the thread, each with its cost; in Pro each names its model, in Simple only an answer from a model other than the quiet line's. Picking the model sends immediately and costs one ordinary chat message; the composer's own model stays as it was, so nothing is remembered from an Ask again.

The chat lane is sealed off from the rest of the app: ingest, Save to wiki and Health scans keep using the model set in Settings no matter what you pick here.

## How do I find an old conversation?

Type in the **Search chats** box beside the rail. It reads the messages, not just the titles, and a conversation found by its contents says so on the row. Press Escape to clear it; the conversation you have open stays open. If you type a question into that box by mistake, a no-match result that looks like a question offers **Ask this in a new chat**, which moves your text into a fresh chat's composer without sending it.

To delete one: every row shows a neutral trash icon, always visible; click it and confirm. To delete several (Pro): press **Select**, tick the rows (or **Select all**), and use the bar "N selected · Delete N · Done". Deletions are confirmed first; any that fail are named and stay ticked.

## What does Save to wiki do, and what does it cost?

A chat is a good place to think out loud, but the conversation is not part of your wiki. **Save to wiki** turns a conversation into permanent wiki pages. It was called **Compile to Wiki** before v4.5.0 and does the same thing. It sits in the head, beside the conversation's title, as soon as one question has been asked, in both modes.

1. Press **Save to wiki**. The button reads **Checking cost…** for a moment.
2. A confirmation names the estimated cost and where the pages will land. Nothing has been spent yet. The estimate itself is free: no AI call and no network request.
3. Press **Save to wiki** in it. Now the paid work starts: the button reads Saving… N%, and a progress card appears in the conversation below the last message (a turning ring, "Saving to wiki ·" and the current step, and a running clock). **Cancel** spends nothing.
4. After 15 to 45 seconds the result card takes the progress card's place, without the rest of the conversation being redrawn: pages created and updated, and a "Ran on … · $…" line with what it actually cost.

The cost is a range because half of it is knowable and half is not. The prompt is measured exactly in characters; its token count is an estimate (±15%). How many pages the AI writes cannot be known in advance. The range is generous on the high side; across eleven measured saves every bill landed inside it. It is your wiki's size, not your chat's length, that dominates: the same four-turn conversation measured 5,740 prompt characters on a fresh domain and 12,431 on one of 180 pages.

The confirmation never shows an unknown cost as $0.00. It says one of four things: a range; that the model is free, so saving to your wiki will not cost anything; that no published price is on file, so the cost cannot be shown in dollars while your provider will still bill the save; or that no AI provider is configured. When a fallback model exists, it names it and its price before you confirm. Save to wiki always runs on your one AI model (Settings → Providers & keys), never the model this chat is on, and a second line says so when they differ.

What gets written: one summary page under `summaries/` named `<conversation-title>-<YYYY-MM-DD>-<short-hash>.md`, entity and concept pages for anything central to the discussion, cross-links, and a log entry. Saving the same conversation twice with nothing changed is refused with a clear message — send another message and save again to extend it. A conversation too long for the model says "This conversation is too long to save to your wiki with this model". The conversation itself stays in the list after a save.

## How do I see my knowledge graph in Obsidian?

Obsidian is a free note-taking app that reads the exact markdown files The Curator writes. The Curator does the decomposition into entities, concepts and summaries; Obsidian draws the network.

1. Install Obsidian from https://obsidian.md
2. On the welcome screen click **Open folder as vault**.
3. Navigate to your knowledge folder — the one that contains your domain folders, the same folder rule as above — and open it. The path is shown in **Settings → Knowledge folder**, with a **Copy** button.
4. In Obsidian's left sidebar click the **graph icon** to open Graph View. Each dot is a page, each line a link, bigger dots have more connections. Click a dot to open the page, scroll to zoom, drag to pan.

To colour the graph, once and for all time:

1. Open Graph View and click the gear icon at its top right.
2. Find the **Groups** section and click **New Group** three times.
3. Set each one up:

| Group | Query | Colour |
|---|---|---|
| Entities | `tag:#type/entity` | Blue |
| Concepts | `tag:#type/concept` | Green |
| Summaries | `tag:#type/summary` | Purple |

Every future ingest colours new nodes automatically. In the same gear panel, setting **Node size** to **Linked mentions** makes your most-connected pages visually larger.

If new pages do not appear after an ingest, press Command-R or Control-R in Obsidian to force a refresh, or close and reopen the vault — Obsidian does not always notice new files.

## What does Wiki health check and fix?

Wiki health lives inside a domain, as the **Health** tab of that domain's page. Selecting a domain runs the free local check by itself. At the top a ring counts the domain's pages: fine, in a free repair, or waiting for your choice ("284 of 312 pages fine · 16 pages in 3 free repairs · 12 pages in 3 choices"), with "checked 2 min ago" and **Check again** (**Check this wiki** if a check failed and there is no result). A page that cannot be named (the page-list check names only a few) is never counted as fine. Under the ring is one list:

| Part | Promise | Rows and buttons |
|---|---|---|
| **Free repairs** | No AI, no cost, no page deleted | Pages missing a link back, Links written with a folder name, Summaries with untidy link lists, Broken links with a known target: **Repair N pages · free** (it never runs a merge). The page list is out of date (`index.md`): its own **Preview the rebuild**. |
| **Your choices** (amber, ◆) | Only you can tell | Two pages may be the same: **Review…** opens the review desk. Spelling variants, Same name in two folders, Nearly the same name: **Review…** opens the drawer, whose **Merge · deletes ‹page›** asks on the row first; the row says "merging deletes N pages". Pages nothing links to: **Suggest links ≈ $x**. Links to pages that don't exist: **Find targets ≈ $x**. |
| **Not checked yet** | An offer, not a problem | Possible duplicates: **Compare N pairs ≈ $x**; "Not checked" until run, "Checked" when every pair was compared. |

Each row's **›** opens the right-side drawer with its items (each with **Leave as is**). **Recent changes** (Undo, 30 days, this computer, all or nothing) and **Left as is** (Bring back) are two quiet rows at the end, each opening the drawer. While a choice waits, the first choice's button is the one primary button; with none, **Repair N pages · free** is. A clean wiki is a full ring and "Nothing to look at · 8 checks · no AI". Pro draws the same list as one table: Check · Affects · Last repair here (a check with nothing open affects "nothing open" with a Clear marker; no repair on this computer reads "none here"). Possible duplicates is never Clear in Pro until every pair is compared: like Simple, it waits under Not checked yet.

**Every button answers where you pressed it:** its own label changes at once, a question opens directly under the row, and the outcome appears on the row, then the row closes smoothly. There is no banner. A free repair runs without asking; anything that deletes a page asks first. A failure stays on the row, with **Try again**, until you act.

**Compare all N** finishes the whole domain as one job. The question shows the total (count, tokens, dollars, and a time only where measured), so it may go over the limit for one run, and it stops by itself at 120% of what you confirmed. It keeps running if you leave the page, one job at a time across domains, and shows **Pause**, then **Resume** or **Stop**. It never starts by itself: after a restart it reads *Paused when The Curator closed*. Out of credits (a 402), it pauses at once, says so in words and keeps anything it had compared: add credits, then Resume. Stopped at 120%, press Compare all again for a new confirm. Not offered on a read-only mirror.

An AI action: press, a question names what is sent and what it costs, you confirm, the AI works, you see a plan headed "Nothing is written yet.", you press **Add these links** or **Apply**, and the wiki is checked again. Without an API key the AI buttons stay visible and disabled, with a line linking to AI model & keys. The first time you use any AI action, a one-time notice names your provider and says what leaves your machine.

Run it after a large batch of ingests, when a wiki starts to feel messy, or about once a month on an active domain. A scan is always safe and idempotent, and never touches your source files or conversations.

On a read-only Shared Brain mirror the scan runs but no fix buttons appear, because a fix there would be overwritten on the next Pull. Fix it in the personal domain you contribute from.

## What does the duplicate-page scan cost, and is it safe?

The semantic-duplicate scan finds pages the algorithm cannot catch — `rag` and `retrieval-augmented-generation`, `email` and `e-mail`, `neural-network` and `neural-networks`. It is opt-in, user-gated and cost-gated: nothing happens until you click and then confirm.

It typically costs between $0.005 and $0.03 per scan on Gemini Flash Lite. A confirm card shows the estimate and how many pairs it will check before it runs, and if there is nothing left to check it costs nothing.

On a large domain it takes several runs. Each run compares the next batch of possible pairs (500 by default) and remembers the answers on that computer, so running it again moves forward instead of starting over. The row says how far you are, for example "500 of 36,333 pairs compared". Pairs found earlier and not yet decided come back at no cost; a pair is compared again if either page's opening or the model changes. "Forget all comparisons" forgets this domain's answers, costs money again on the next run, and keeps the pairs you kept apart.

The scan asks how two pages relate; only "the same subject" counts. On 100 real pairs against Claude Opus 5.5 (30 the same), Gemini 2.5 Flash Lite missed 9 to 17 and changed 20 answers between two runs; Claude Haiku 5.5 missed 4. Change model checks every pair again with that model (it costs again).

It does not catch everything: two pages are compared only if their names share a word, look alike, are spelling variants, or one is the other's initials (`car` and `automobile` never are).

After an ingest, the result may say "6 of 19 new pages have names close to other pages. Compare them under Wiki health." That means only that the names look alike, and nothing has been read or charged. Ingest does not fold a new page onto an old one unless the names are spelling variants. The next comparison in that domain starts with the pairs touching those new pages, ahead of older pairs. The order is kept on that computer only.

What it finds waits under Possible duplicates: press **Review**. The card becomes the review desk: one pair at a time, both pages side by side, with the app's own fact about the names (Spelling variant, Version numbers differ or Different names) and the AI's reason quoted as the AI's. The old confidence badge is gone from the screen. Nothing moves from pair to pair; a long page scrolls inside its pane. The buttons: **Merge into `<page>`**, which names the page that stays and deletes the other, and opens only after half of each page, this way round, has been on screen for half a second (two seconds by touch), with a line saying why while it is shut; **Keep both**, which keeps the pair apart for good, with Undo; **Next** and **Previous**, which record nothing; **Keep this one instead**, which swaps which page stays and so whose title and opening stay at the top; **Read full page**, which opens the reader; **All N pairs**, a summary and then a list; and **Done**, back to the lanes. There is no keyboard shortcut for either choice, on purpose. If a page changes while you read it, the merge is refused, nothing is written, and the desk shows the new text and says so.

When pairs share pages the desk offers a family instead (*Family of 8 pages*), because a match between two pages says nothing about a third and the AI usually compared few of the possible pairs. You press the page that stays, which merges nothing, and the others come up one at a time in the same side-by-side. Each page says only what the AI knows about it and the page that stays, including, plainly, "The AI never compared these two pages." **Merge `<page>` into `<stays>`** does one merge per press, with the same wait as a pair; **Keep both**, **Next** and **Previous** work as usual. **Keep all N apart** keeps every pair the AI matched there apart, with Undo. You can stop at any point and see a summary; pages left over that still match come back as a smaller family. Nothing is ticked and nothing is merged in a batch. Your choice and the pages still waiting are remembered on this computer, reloads included.

There is a batch row, **Spelling variants**, with **Merge N**. It takes only pairs the AI rated high confidence whose names are the same word spelled differently, such as `hand-off` and `handoff`. Every other pair goes through the review desk, including high-confidence pairs whose names differ, because a merge deletes a page and the AI's confidence alone has proved wrong.

You can tune **Cost ceiling per scan** and **Maximum candidate pairs per scan** in **Settings → AI model & keys → Spending limits** (Pro; with Pro off the tab says both values in a sentence). The defaults, 200,000 tokens and 500 pairs, set one run's size (about $0.03 on Gemini Flash Lite). A scan estimates its own cost first and refuses to start, before you can click Scan, when the estimate is over the ceiling.

## Can I undo a health fix or a merge?

Yes, from **Wiki health › Recent changes**, for 30 days. Before any Health fix or merge changes a page, The Curator saves a copy of every page it will change, on your computer. Recent changes lists each change (what, how many pages, when) with an **Undo** button that puts every page back exactly as it was, deleted pages included, or none.

Its limits: it works only on the computer that made the change; it refuses, naming the page, if any of those pages changed since (an edit, a later ingest, a sync); ingest and compile are not covered; and an agent cannot undo over the MCP. For anything older, git through Personal Sync is the route.

A merge never loses text. The page you keep stays the base, however long the other page is. The removed page's bullets join same-named sections, and everything else the kept page lacks (its title, opening, prose, tables, code blocks, other sections) goes under a heading `## Merged from <page>`, whole. Tags become the union. Merging twice repeats nothing. Merges on earlier versions worked differently: the longer page was the base and only bullets were carried over, so the other page's opening and prose were lost, and if the deleted page was the longer one the kept page lost its own. That text can be recovered only from git history, and only if you use GitHub Sync and a sync committed the pages before the merge.

A middle option exists for things you do not want to act on: **Leave as is** on a row only you can judge, or **Skip** on a duplicate pair, marks the issue as not a problem so it stops appearing on future checks. It is reversible from the **Left as is (N)** row with **Bring back**, it lives inside the wiki folder so your sync carries it between computers, and it self-cleans when a page it refers to is renamed or deleted.

## How do I back my wiki up to GitHub?

**Sync** is the refresh icon in the rail footer. It keeps your wiki and chat history in sync across your computers using a free, private GitHub repository. No subscription, no third-party service, nothing on a server you do not control. Setup takes about three minutes and you do it once.

**Step 1 — create a private repository.** Go to github.com/new, name it anything, make sure **Private** is selected, and leave it empty — do not tick "Add a README", ".gitignore" or "license", because a pre-filled repo makes the first push fail. Create it and copy the URL.

**Step 2 — create a Personal Access Token.** Either token type works. A fine-grained token is more secure and is the recommendation: under GitHub's developer settings, create one, name it, pick an expiration, set **Repository access** to **Only select repositories** and pick the repo, then under **Repository permissions** set **Contents** to **Read and write** — that is the critical one; Metadata read-only is added automatically. Generate it and copy it immediately; it starts with `github_pat_`. A classic token with the top-level `repo` scope also works and can be set never to expire; it starts with `ghp_`.

**Step 3 — connect in the app.** Click **Sync** in the rail footer. The **Connect a GitHub repository** card has three fields on one screen: **Repository URL**, **Personal access token**, and **Starting direction** — **Push my wiki**, for the machine that has the knowledge; **Merge — keep both**, when both this folder and the repository already have content (nothing here is deleted); or **Pull an existing wiki**, if you have already synced elsewhere and this computer is empty. Click **Connect**. It takes about 30 seconds. The address and token are checked first, and a message names which one is wrong. A connect that does not finish (wrong token, no network, a refused push) leaves nothing behind: no half-made sync folder, no saved token, no `.gitignore` in your folder (version 4.1.2). A stale git lock file has its own message: quit every Curator window, delete `index.lock` inside `.knowledge-git`, and sync again.

Daily, the golden rule is to click **Back up now** at the start and end of each work session. It pulls anything new from GitHub, then pushes anything new from this machine, so you never have to remember which computer is ahead. **Push only** and **Pull only** are on the Sync page's **Changes** tab with Pro on, for when you know exactly what you need.

Since version 4.2.1 Sync asks before it deletes a lot: if a push or pull would delete more than 5 files, a whole domain, or at least 3 files that are over 10% of what Sync tracks, it stops and nothing changes. The Sync page asks "This sync would delete 41 pages from your GitHub backup" with **Cancel** (changes nothing), **Show the pages** and **Delete them**. One or two deleted pages never ask. If the person did not delete those pages on purpose, tell them to press Cancel and check that the knowledge folder is the right one and fully present (a drive plugged in, a cloud folder finished downloading). If the question is about pages on this computer that another computer removed from GitHub, and they want them kept: Cancel, then **Disconnect…** in the "···" menu beside Back up now, connect to the same repository again with **Merge — keep both**, then press **Back up now**, which puts them back on GitHub. The question stays until it is answered, even if the person leaves the Sync page and comes back.

If Back up now is greyed out, something else is writing to your wiki — an ingest, a health fix, a Shared Brain push — and the page says *Waiting on another write* and names it. This is deliberate: a sync mid-write would commit a half-written wiki.

## What does the Backup page show?

Since v4.12.0 the page is **Backup and your computers**. Its headline never says "Everything is backed up" while original files are only here: "Your wiki is backed up. 97 original files (412 MB) are only on this computer." (originals in each domain's `raw/` are never sent to GitHub). A picture joins this computer, GitHub and each other computer: what waits to send and to bring in (as of the last check), what was sent since each other computer's last backup (a backup that only brings changes in leaves no mark, so that computer may already have them), any newer save of theirs waiting on GitHub ("1 newer handoff waiting on GitHub · Back up now brings it in"), and when each computer last backed up — another computer's time comes from the backup's own record, so a backup made before v4.12.0 reads "its last backup isn't known here yet". Then up to three rows: Changes (only when there are some), the original files ("only on this computer · a lost disk loses them", ○ Not in the backup · **See which files ›**: one verdict, sizes by domain, **Show in Finder** per domain, **Copy the list**, on a Mac one Time Machine line; names an older upload garbled are fixed from the domain's Health tab — previewed, undone from Wiki health › Recent changes for 30 days), and Connection (Token works › **Replace token…**, **Disconnect…**).

◆ appears only when the backup needs you: changes here not on GitHub for 3 days or more, the last backup failed (token refused, push refused, a merge stopped), a secret in the repository, a folder with its own git history not backed up, or connected but never backed up. Incoming changes, another computer's old backup and original files are states, never ◆. **Back up now** (it also brings in other computers' changes) is the violet button only when there is something to send or a need. Pro adds tabs Now · Changes (Push only, Pull only, the file list) · Connection, each only when it holds something. If the status cannot be read, the page says so with **Try again**, never "Not connected".

## What does "Another install already syncs this folder" mean?

Connect found a hidden `.knowledge-git` folder next to the knowledge folder: another copy of The Curator (often an older one run from the folder above) syncs this folder to a different repository. The card names that folder and repository and offers two ways out. **Use that repository instead**: this computer joins that history and the files stay as they are (the card says what was typed, and Cancel puts it back). **Set that connection aside…**: after a confirm, the folder is renamed to `.knowledge-git-set-aside-<date>` in the same place, never deleted; the note under the form says where it went and stays until the computer connects; then press Connect for the typed repository. To undo, disconnect and rename the folder back to `.knowledge-git`. Set aside refuses and moves nothing while a sync runs, while git is writing in that folder (any `.lock` file inside it, or `gc.pid`), while a page write runs, or when a link has the new name.

## What does the mark on the Backup icon mean?

Since v4.12.1 the rail's Backup icon shows a **grey number** while changes wait to go to GitHub and nothing is wrong, an amber **◆ N** only when the backup needs you (the needs above), and nothing when nothing waits. Home shows the same number in a chip beside its header line ("● 14 changes not backed up · Back up now"), and the Backup page says it too: all three read one status reading, so the figures agree. With a need the rail's ◆ counts the needs and its tooltip the changes. Chat conversations are synced deliberately, so one message adds one change.

## What is synced and what stays on my computer?

| Synced | Local only |
|---|---|
| All wiki pages | Original source files — your PDFs and text files in `raw/` |
| Chat conversations | Your AI provider API keys and every other app setting |
| Domain schemas | The app's own code |
| Each project's standing brief, handoffs, journal and Documents | Each agent harness's MCP entry, skills and hooks |
| Health dismissals | Your project's code folder, including its `CLAUDE.md`, `AGENTS.md` and `.curator-project` — those travel by the project's own git |

## How do I set up a second computer?

Install the app, add your API key, then click **Sync** in the rail footer and enter the **same repository URL** and the **same token** as before, with **Starting direction** set to **Pull an existing wiki**. Click **Connect**. Everything downloads. You do not need to create a domain first — they arrive with the pull. If you left it on **Push my wiki**, the push is refused because GitHub already has a wiki; then choose **Merge — keep both** or **Pull an existing wiki**, and both work (version 4.1.2; before, only Overwrite did). That brings your knowledge folder only: a project's code and its `CLAUDE.md`, `AGENTS.md` and `.curator-project` come by that project's own git, and each agent harness's MCP entry and skills are set up again on the new computer.

If you worked on two machines without syncing, **Back up now** on either one commits your local changes, merges the remote in, then pushes, and in most cases resolves cleanly because the two machines touched different parts of the wiki. The one case worth knowing: if the same part of the same page was edited on both machines, the merge does not stop to ask — it silently keeps the GitHub version for the conflicting section and drops the local one, while still reporting success. Your pre-merge local version is committed to local git history first, so it is recoverable with a git client. The reliable habit is to sync at the start and the end of every session.

## Which things sync through The Curator, and which through my project's git?

When you work on one project from two computers, everything travels by one of three routes, and the routes never mix:

| What | Where it lives | How it reaches your other computer | What you do |
|---|---|---|---|
| A project's standing brief, handoffs, journal and Documents; wiki pages; chat conversations; domain schemas; Health dismissals | Your knowledge folder | Personal Sync, through your private knowledge repository on GitHub | **Back up now**, before you start and after the agent's last save |
| The project's code, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` and `.curator-project` | The project folder, a git clone | The project's own git repository | Commit and `git push` on one computer, `git pull` on the other (the first time, `git clone`) |
| Each agent harness's MCP entry, the two skills, hooks, the project folder you chose on the Agent harnesses tab, harnesses you added there, the Pro switch, API keys, the Personal Sync connection and app settings | That computer | Nothing — they stay on the computer | Set them up once on each computer |

A handoff is what an agent saves about where the work stands; a scope is the name it is saved under. Your ingested source files in `raw/` are never synced. **Back up now** syncs your whole knowledge folder, every domain, not only one project.

Since v4.12.0 each computer has a **friendly name** ("Mac mini"; default: the computer's own name without the owner part, or "Mac" / "Windows PC" / "Linux computer"), changed with **Rename** in any header that says "This computer: …". It travels by Back up now in one small file per install, `.curator/computers/<install>.json` in the knowledge folder (only while Backup is connected; other computers see a new name after the next backup); which computer made each backup is read from the backup's own record. Two copies of The Curator on one computer show as one. Tokens never travel. A harness is **in use** on this computer when its connection to The Curator is open now, it called The Curator from here in 14 days, saved this project from here in 30, or was added here; only those raise ◆ (Home, the rail, the sidebar, the Handoffs tab — one count). Others are "Set up later", shown without ◆.

**Back up automatically** (v4.13.0, opt-in): one switch in Backup › **Connection**, off by default, this computer only. Every 15 min while the app is open it only sends (never brings changes in), and it never answers a question: a deletion on GitHub, GitHub ahead, or a refused token pauses it ("Automatic backup paused · Back up now to decide") until you press Back up now. A pause is never a ◆ of its own.

In the app, a project's **Agent harnesses** tab lists the three routes (in its notices): handoffs, the brief, documents and the wiki by **Back up now**; the instruction file and `.curator-project` by **your project's git**; the agent connection, skills and hooks **set up on each computer**.

Full answer, with a diagram: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#what-travels-between-your-computers-and-how

## What do I do when I switch computers?

1. On the first computer, before you start: `git pull` in the project folder, then **Back up now** in The Curator.
2. Work. A new conversation reads the project's context first, and the agent saves handoffs under its own scope as it goes.
3. When you stop: make sure the agent saved, then **Back up now** — after the last save — and commit and `git push` the code.
4. On the second computer: **Back up now**, then `git pull`.
5. Start a new conversation there, or say "continue" in an open one. It opens the newest handoff — the one the first computer saved — and should say it came from another machine.
6. When you stop there, repeat step 3.

Common mistakes, and what the Agent harnesses tab shows:

| Mistake | What happens | What the app shows |
|---|---|---|
| No Back up now after the last save | The other computer opens an older handoff | Nothing on the other computer, because the handoff never reached GitHub. On this one, the Agent harnesses tab says "N files are only on this computer" with Back up now |
| No Back up now before starting | Same: an older note | "[computer] saved newer notes; they're waiting in your backup on GitHub", with a Back up now button (on Home it is that project's own row, under Agents' brain, with Back up now; it joins the Backup row only when the backup itself needs you) |
| Instructions pasted into `AGENTS.md` but not committed and pushed | The other computer's copy has none; its tool doesn't know the project and may save under another tool's scope | On the other computer: "AGENTS.md in [folder] has no Curator instructions". On this one, the file's reader says "Not committed to the project's git yet" |
| `.curator-project` not committed, or not pushed | Agents and hooks on the other computer can't tell which project the folder is | Here: "isn't committed" or "is committed but not pushed". There: "[folder] has no .curator-project" |
| No `git pull` on the second computer | It keeps the old files | The same lines, until you pull |
| A tool, its skills or its MCP entry never set up on the second computer | No Curator tools there, or old skills | That agent's row is not "Ready"; its setup steps show the step that is left |

## Why isn't my AGENTS.md or CLAUDE.md on my other computer?

Because those files live in your project folder, and they travel by the project's own git, not by The Curator. Commit and `git push` them on the computer where you changed them, then `git pull` on the other. The same goes for `.curator-project`. Until you do, the Setup step on the other computer says the file "has no Curator instructions" (or has older ones), and on the first computer the file's reader says whether it is committed and pushed.

## Why doesn't Back up now bring my CLAUDE.md?

**Back up now** moves only your knowledge folder — handoffs, the standing brief, Documents, wiki pages, conversations — to and from your private knowledge repository. `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` and `.curator-project` sit in the project's code folder, which Sync never touches, so they travel only by that project's `git push` and `git pull`. MCP settings, skills and hooks travel by neither: set them up on each computer.

## How do I disconnect sync?

Open **Sync** in the rail footer, choose **Disconnect…** in the "···" menu beside **Back up now** (with Pro on, also on the Connection tab), then confirm with **Disconnect**. Your local wiki files stay exactly as they are; only the connection is removed, and your GitHub repository is not changed. You can reconnect any time. Disconnecting is not how to change the token: use Replace token.

## How do I replace the GitHub token Sync uses, or fix "GitHub rejected the token saved for Sync"?

Since version 3.99.2, without disconnecting. When the token has expired or been deleted, Sync says "GitHub rejected the token saved for Sync… Nothing was lost" and opens a **Replace the GitHub token** panel under the message; to renew early, choose **Replace token…** in the "···" menu beside **Back up now** (with Pro on, also on the Connection tab). Create a new token on GitHub (Contents: Read and write on the repository, or a classic token with `repo`), paste it into **New personal access token** and press **Check and save**. The Curator checks it with GitHub against the repository Sync already uses and changes nothing unless GitHub accepts it; then it saves it and answers "Token replaced. Sync uses the new token from now on." Sync history, repository and files stay as they are. For a repository on github.com the check also asks GitHub whether the token can write, so a Read-only token is refused there and nothing changes; on another git host the check proves reading only, and the next push asks for a token with Read and write. Each refusal and its code is in the error catalogue (curator-errors).

## What is Shared Brain, and how do I join one?

Shared Brain is an opt-in beta, and a different feature from Personal Sync. Personal Sync backs up your full wiki to your own private repository. Shared Brain lets a group of people contribute to one shared wiki without merging private data — an educational cohort, a research team, a company. Solo users do not need it.

| | Personal Sync | Shared Brain |
|---|---|---|
| People | Just you | Many |
| What is synced | Your full wiki | Only the domains you opt in |
| Repository | Yours | The cohort's |
| Direction | Both ways | Push to contribute, Pull to mirror |
| What appears in your app | Your own pages | A new `shared-<slug>` domain, read-only |

**Two primitives that are easy to confuse.** An **invite token**, starting `sbi_`, is created once by the admin, contains metadata only — repository, brain name, branch, folder — grants no access at all, and is safe to share with the whole cohort over Slack or email. A **Personal Access Token**, starting `github_pat_` or `ghp_`, is a GitHub credential and is your identity: each contributor creates their own and shares it with nobody. The admin never shares theirs.

**Which kind of GitHub token** (version 4.5.1; the wizard's "Your token" step shows both, each with its GitHub link). If the cohort repository belongs to an organization you are a member of, or to you: a **fine-grained** token for that repository only, with **Contents: Read and write** (choose the repository's owner as the Resource owner, or the repository will not appear). If you were added as a **collaborator on someone's personal repository**, or as an **outside collaborator on an organization's repository** (added to the repository without being a member of the organization): a **classic** token with the **repo** scope — say plainly that it can read and write every private repository the account can reach, so set an expiry and delete it when leaving. This follows GitHub's documented limits on fine-grained tokens (they cannot contribute where the user is a collaborator) and was not tested live. The admin makes their own token the same way.

**The wizard does not close by accident** (version 4.5.1). Clicking outside it never closes it. Escape, Close (×) or Cancel on a wizard with something typed in it shows a bar that says why it appeared and asks "Discard what you typed?", with focus on **Keep editing**; a second Escape means Keep editing, and only the bar's **Discard** button discards; Keep editing returns you to the field you were typing in. Going to another place while the wizard holds typed text, a checked token or a made admin token (the Mac app's ⌘, and tray items can do that without a click on the page) asks "Discard what you typed?" first, naming where it would go and, with an admin token, that it is not saved and cannot be shown again; Keep editing (also Enter or Escape) keeps the wizard, and only Discard and go discards. An empty wizard closes and goes as before. The admin's Repository field accepts a pasted GitHub link (`https://github.com/owner/name.git` becomes `owner/name`).

**To join.** In **Team's brain**, press **Start or join** and take the **Join** door (a domain page's **··· › Join a Shared Brain…** opens the same drawer). On a fresh install the same press turns Shared Brain on first; turning it on connects you to nothing. Paste the invite code your admin sent into the drawer (it is read at once, with no request), press **Continue to join**, and create your own GitHub Personal Access Token when the wizard, already at its token step, asks. Invite tokens are GitHub-only; a token describing any other backend is refused at the first step with an explanation.

**To start one.** In **Team's brain**, press **Start or join** and take the **Start** door (or a domain page's **··· › Start a new Shared Brain…**), then follow the wizard: **Setup → Your token → Invite → Domains → Save** (your own token comes before the invite, because checking it proves the repository exists and you can write to it). The admin token the Invite step shows you is shown once and never again, and is stored only when you finish the last step, so save it then.

**A Shared Brain's page** in Team's brain (the domain page's Shared Brain tab until December 2026; a domain's **Goes to** link opens it) shows each brain: its name, your role, "N to send", the repository and one sentence about where it stands. A new brain shows **Next steps** in both layouts, each ticked as it is really done: for an admin 1 Send your pages (ticks when a push actually sent pages), 2 Invite your group (GitHub brains; ticks when Copy invite token has copied it — a refused clipboard leaves it open and says to copy by hand), 3 Combine (it was called Run a synthesis), 4 Get the group's updates (ticks when a pull brought pages); a member sees Send and Get updates. A push that sent nothing says "Nothing was sent." or "Nothing new to send.", never "Sent."; when a whole domain failed, the title says so ("Nothing was sent: 1 domain failed." or "Sent, but 1 domain failed."), as a warning. Then one row per task, each with its confirm and outcome under it: **What leaves this computer** (an AI summary of each new or changed page, never sources or other domains), **Send your contributions** (with a typical price such as "about $0.015–$0.086 for 23 pages": an assumption of one summary call per page, from about 500 tokens in / 200 out to 5,000 / 900, not a measurement of your wiki), **Run synthesis** for an admin in Simple and Pro (priced per pair of conflicting facts, never as a total), **Invite someone** for the admin of a GitHub brain in Simple and Pro, at any time (opens the invite helper: the repository's Collaborators link, **Copy invite token**, and what each person needs from GitHub — a fine-grained token with Contents: Read and write for an organization's repository they belong to, a classic token with the repo scope for a collaborator on a personal repository; the invite token is not the admin token), **Get the group's updates**, **Skipped pages** with Retry on next push, **Access token** with Check now and Replace token, and **Leave this Shared Brain…**. Rotating the admin token (it needs the current one) and removing a member are in Pro; a new admin token shown once and every outcome show in both layouts. Pro adds six figures, the Members table (by name, never an id) and the Admin card. An admin token is made only when a Shared Brain is created; nothing adds one to an existing connection, and a lost one cannot be reissued (version 4.1.2). It is a check on the admin's own computer only: who can change the repository is decided on GitHub, in its Settings → Collaborators.

**Leave** removes the connection from this computer. Its confirm says what you lose: unpushed pages stay unpushed, and an admin's admin token goes with it and does not come back with an invite. It is refused while that brain's push, pull, synthesis or token replace is running. Since version 4.1.2 a brain name must be one line of at most 200 characters (a bad invite is refused at step 1), creating a brain refuses a read-only token, a token check gives up after 30 seconds and reports GitHub's rate limit as such, and a Pull refuses an existing `shared-…` folder that holds your own files but no `CLAUDE.md` instead of deleting them.

**When a Shared Brain's GitHub token stops working** (version 3.99.2). GitHub tokens expire without warning. When GitHub rejects the token, the card says so and opens a **Replace the GitHub token** panel under the message; a new refusal opens it again, even after **Cancel**. To renew early, open that Shared Brain's page in **Team's brain**, open **This connection** and press **Replace token** beside **Check now**. Paste a new token (Contents: Read and write; a read-only member's needs only Read) and press **Check and save**. The Curator checks it with GitHub against that brain's repository and changes nothing unless GitHub accepts it; then only the token changes. The person stays the same member, and an admin keeps their admin token. Leaving and re-joining is not the way to change a token. Replace token also cannot turn a read-only membership into a contributing one: that takes leaving (Open Shared Brain, Leave this Shared Brain on the brain's card) and joining again with the same invite and a write token, as a new member. Each refusal and its code is in the error catalogue (curator-errors).

A brain you join arrives in **Domains** as a `shared-<slug>` domain marked **RO**, read-only. You can read it and chat with it like any other domain, but you cannot ingest into it, compile into it or fix its health, because the next Pull would overwrite whatever you changed. Fix things in the personal domain you contribute from, then push.

Shared Brain sends are managed on that Shared Brain's page in **Team's brain**, not in Backup. The Backup view only reports them, with an **Open** button that brings you back.

## How do I connect The Curator to Claude Desktop?

The MCP bridge lets an AI client read and write your wiki directly. Since version 3.85.0, on a Mac (the Mac app, or a local install on macOS), and since 3.86.0 for Claude Desktop on Windows, The Curator does the setup for you: it shows what it would write, keeps a copy of your original file, and changes only its own `my-curator` entry. It takes under two minutes. **Since version 4.3.0 the quickest way in is a project: Projects → open a project → Connect an agent harness** — one flow in a drawer (the side panel): pick the agent, connect it on this computer (**Set it up for me**, or **Update it for me**, where The Curator can write the entry; otherwise the setup text to paste, with **Copy the setup text**; and the skills), point it at this project (instructions, first save), then **Done**. The agent joins the project only when you go ahead. The same install also lives in **Settings → Agents** (MCP bridge before 4.6.0; with Pro on) as **Install for me**; that tab opens with the notice "Connect agents from a project." and a **Connect an agent** button, as do the first-run guide's step and the card Domains shows after you create a project. The old setup wizard, and its Re-connect, View config and Copy snippet buttons, no longer exist.

| Step | What to do |
|---|---|
| 1 | At the top, the overview reads **Connected**, **Needs attention**, **Tools working** ("24 of 24" from the last test) and **Last used** (when an agent harness last used a tool; tests do not count). Section ① *Agent harnesses* has **Check again**. |
| 2 | If anything needs doing, a **Next step · N to do** card lists it, one line each ("Cursor isn't connected yet.", "Antigravity's my-curator skill is out of date. …"), then **Install for me** (the apps are ticked for you) and **Copy the setup text**. **Install for me** shows **Check the change · nothing written yet**: each app and file, "Adds:" with the exact setup text, your other connections (which stay as they are) and the backup's name. When nothing needs doing the page says "Everything is connected." |
| 3 | Click **Apply**. One result line per file stays on screen, for example "Cursor is set up. Quit Cursor completely and open it again to use My Curator." |
| 4 | Fully quit and reopen the agent harness (Command-Q on a Mac; closing the window is not enough), because an app reads its MCP list only when it starts. |
| 5 | Click **Check again**. Each app has one row with its state (connected, needs attention, not connected, can't read its settings). Open it for one sentence ("Connected. Claude Desktop last used My Curator 2 days ago.") and at most one button: **Test connection** starts My Curator the way the app does and answers "Works — … all 24 tools", or why not. The row's **Details** fold lists each settings file that exists, **Remove** and **Restore original**. |

The page has four sections: ① *Agent harnesses*, ② *Skills*, ③ *Connection test* (**Test connection**, **Test all 24 tools**, one result line, and **Default domain for writes** — leave it on "Ask every time" to make the agent harness name the domain) and ④ *Tool activity*.

**Skills (since version 3.90.0).** Section ② lists the two skills, `my-curator` and `curator-continuity`, with **Download** for each and every agent harness's copy. Skills don't update on their own: after an update, download them again. For Claude, upload the .zip in Claude under **Customize → Skills**; The Curator cannot see your Claude account, so it cannot tell whether that copy is current. For Antigravity the row says "up to date", "out of date" or "not installed" and offers **Show the folder**.

Which agent harnesses can be installed this way depends on the computer: on a Mac, the Claude app, Cursor and Antigravity; on Windows, the Claude app only, and it must be fully quit first (right-click its icon by the clock, Quit). Every other app says "can't be set up automatically yet" with **Copy the setup text**.

**In the Windows app** the entry Install for me writes starts The Curator's own `The Curator.exe` as the bridge, with the setting `ELECTRON_RUN_AS_NODE=1` so it runs as a background helper instead of opening a second window; the copied setup text for other tools includes that setting too. Install for me refuses, with the reason, when the app runs from Downloads or a temporary folder: install it with the installer and open it from the Start menu. The entry is started and checked by an automated test on Windows, but Claude Desktop itself starting it has not yet been watched on a real PC.

**Tool activity (Pro).** "Which of My Curator's 24 tools your agent harnesses used in the last 7 days. Tests are not counted." It shows the last time an agent harness started My Curator, the five busiest tools as depth bars, "N tools not used this week", and a folded "All 24 tools" list with one plain line per tool. Handoffs per project are not on this page: they are project notes, shown on the Projects page.

## What is in Settings?

**Settings** is the gear icon at the bottom of the rail. Since version 4.6.0 it is one page with five tabs and no sidebar. At the top, one sentence says how the install stands, for example "Up to date — v4.6.0. Your wiki builds on Flash Lite 3.5 (Gemini). 2 agents connected on this computer. 3 things in the trash." (a clause the page cannot know is left out), and a **Show setup guide** button. The tab you last used is remembered on this computer; a button elsewhere that sends you to Settings opens the tab it is about.

| Tab (old name) | Simple | Pro adds |
|---|---|---|
| **General** | **Software update** (a state line such as "You're up to date · running v4.6.0 · checked 2 min ago", **Check for updates**, every update box), Going back to an earlier version, one **Appearance** card (Dark / Light, Text size, Menu bar icon — Tray icon on Windows —, and **Pro**), **System check** (the summary and every check that failed or needs you; **Verify AI connection**), **Show setup guide** | Every check in a table with its detail; a "This install" line (Mac app, Windows app or Source install, and how it updates) |
| **AI model & keys** (Providers & keys) | Every warning first (fallback model, model no longer offered, key errors); one row per provider; **Your AI model** with a typical-article price; one **Chat** row with "about $x–$y an answer"; the spending limits in a sentence | The full key rows, per-million rates, **Change…**, **Used by**, **All models** (catalogue, Model lists, Worth testing, **Test on my wiki**), **Spending limits** fields (Health & scan limits before 4.6.0) |
| **Knowledge folder** (Knowledge base) | The folder, **Choose folder**, **Copy**, every refusal, "4 domains · 5,202 pages", and the **GitHub read-only token** (see the next question) | Each domain's pages in a table; the token's last four characters and kind |
| **Agents** (MCP bridge) | The notice "Connect agents from a project." with **Connect an agent**; one row per agent app (Ready, Needs you, Not connected) with **Fix** or **Connect**, both opening the connect flow in Projects; **Test connection**; **Default domain for writes** | An overview, **Agent harnesses** (Check again, Next step, **Install for me**, **Remove**, **Restore**), **Skills**, **Test all 24 tools**, Details, **Tool activity** |
| **Trash** | Everything: the list, **Restore**, **Delete forever** with its typed name | Each item's folder and where the trash is kept |

In Simple each tab ends with one quiet line naming what Pro adds there, any Pro setting that is not the default ("Duplicate scans stop at 150,000 tokens — your setting."), and **Turn on Pro ›**. Every warning, cost, refusal and outcome is in both layouts. With Pro off, setup sentences about agents use plain words (the setup text, the instruction file, the notes folder); Pro keeps the technical ones (MCP entry, snippet, marker line, `state/`).

The old sidebar's **Updates** button and version line are gone: the version is on General's Software update row, and the Mac and Windows update dialogs' **Open Settings** lands there.

**Your AI model** is the one model every AI job runs on: ingest, compile, wiki health, Shared Brain and reading plans. Chat is separate — you pick any connected model per message, in the composer.

The theme switch in the rail footer and the **Appearance** control in General are the same setting and stay in step. Text size applies across the whole app, including button and text-box labels, and is remembered in this browser; control heights and icons deliberately stay put so buttons do not grow into each other.

The app honours your operating system's **Reduce motion** setting. Movement is removed and the shade change on a press stays, so every control still confirms your click. The ingest progress ring keeps turning on purpose, because it is the only sign a paid multi-minute write is still running.

## How do I add a GitHub read-only token, for mirroring documents?

**Settings → Knowledge folder → GitHub read-only token**, in Simple and Pro. This is the credential a project's Documents step reads with when you press **Add from GitHub** (since version 3.68.0; through v3.67.x it was a separate "Mirror from GitHub" control) instead of adding documents from this computer. One sentence says whether a token is saved. Press **Add token**, paste a token and press **Save**; the value is never shown again (Pro shows its last four characters and kind). **Test** reads one repository with the saved token, to confirm it can see it, before you rely on it; a failed test is also shown as a notice. **Replace token** swaps it; **Disconnect** removes it.

**Creating the token.** In GitHub: Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token. Resource owner: the account or organisation that owns the repository. Repository access: only the repository or repositories you want to mirror — several can share one token. Permissions, repository permissions: Contents, Read-only; metadata read-only is added automatically, nothing else is needed. Fine-grained tokens require an expiry of up to a year — set a reminder to renew it.

A classic token (`ghp_…`) also works, but it can read every repository your account owns, not just the ones you intend to mirror — which is why a fine-grained token is recommended, and why Personal Sync's own token (used for push, not for a read-only mirror) is never the default.

**Choosing which saved token to read with, since version 3.65.3.** When a project's Documents step opens the **Add from GitHub** checklist, a **READ WITH** control offers up to two saved tokens, each named by where it lives: the read-only token above (shown by its last four characters) and Personal Sync's own token (which, if it is a classic token, can read every repository its account can see — which is why it is never the default). Whichever a read-only token is saved, it is selected automatically; when none is saved, nothing is selected and **Add one in Settings** takes you straight to this row, with Pro on or off. Nothing ever falls back to Personal Sync's token without you pressing it.

## What does the red "can't read its settings file" banner mean?

Since version 4.1.2. `.curator-config.json` (API keys, where the knowledge folder is, other choices) or `.sharedbrain-config.json` (Shared Brain connections and tokens) is damaged — not valid JSON, the wrong shape, or not openable. Before 4.1.2 the app treated it as empty and the next save erased everything in it. Now nothing is ever saved over it: each change is refused, and a byte-for-byte copy is kept beside it as `<file>.unreadable-<12 characters>`. The banner stays until the file can be read. Either fix the file by hand, or press **Start fresh** and confirm: the damaged file is moved aside (the copy stays) and the next save starts a new one. Start fresh on the settings file forgets the API keys and the knowledge folder's location, so set the keys again and choose the folder again; the folder and its pages are untouched. On the Shared Brain file it forgets every connection; join each again. If the app cannot open the file at all there is no Start fresh: fix the file's permissions, then quit and reopen. System check shows the same state.

## How do I check that everything is working?

**Settings → General → System check**.

**Run system check** is free and instant. It makes no network call, costs nothing, and never touches your wiki content. It checks your installed version; which install you are running and how updates reach it; whether an AI key is configured; that your knowledge folder is writable; that your credential files are locked down at `0600`; whether your two settings files can be read (version 4.1.2); whether `git` is available; your sync status; and your application log file. In Simple you see a one-line summary and every check that failed or needs attention; with Pro on, a table of every check (Ready, Needs you, Failed, or a dash for a plain reading such as the version) with its detail.

**Verify AI connection** makes one tiny real request to your provider. Since version 3.67.0 its confirm no longer shows a fixed placeholder price — it names the model that will run and the estimated real cost before anything runs, the same "Runs on … · ≈cost" line every other AI action shows. With no provider key the button is disabled and says why. On success it reports the provider, the model and the response time; on failure it reports the exact error, so you can tell a bad key from a provider outage in one click.

One gap worth knowing: in the Mac app the **Git** row reports "Not required by this build" and does not warn you if `git` is missing — but Personal Sync still needs `git`.

System check answers "is the app working?". A domain's **Wiki health** panel answers "is my wiki clean?". They are different things.

## What does a project's page show? (Projects, since 6.1; tabbed since round 3)

A project's page is headed "Agents' brain / Projects" and says **agent harness** everywhere, in Simple and Pro. An agent harness is the app an AI agent runs in: Claude Code, the Claude app's Code tab, Codex, Cursor, Antigravity, opencode. Since 4.13.0 the page is a header and three tabs, the same in both layouts: **Handoffs · Agent harnesses · What they read** (Next session until 4.12.x; Now · Agent harnesses · Starting kit before round 3). A **save** is one write; a **handoff** is what it leaves for the next agent ("note" until 4.13.0). The latest handoff of each harness on each computer is kept in full; an older save keeps only its headline. On disk nothing was renamed (`state/`, `current.md`, `scope`).

The **header**: the project's name, one line of state ("Claude Code and Codex can continue from Claude Code's handoff, 8 min ago.", a "N need a step" count, "Checking…" while the setup check runs), **Connect an agent harness** (secondary) and ··· (**Copy the instructions**). "Resumes" means all four checks hold on this computer, or the only one left can't be checked (folder not set) and its own save from here in 7 days proves it. Everything that needs you is in ONE place, **Needs you**, at the top of Handoffs ("Before your next session" until 4.13.0); other places link there with **Fix it in Handoffs ›**. The instruction difference says in Simple, in one line, what changes and that your own lines stay; Pro adds word-level runs ("old Curator words" / "in your file", never "yours"); edits saying "not" or "never" are flagged outside the fold.

| Tab | Content |
|---|---|
| Handoffs | **Needs you**: one row per problem, effect as title ("Codex · Instructions old"), one fix, a › to its drawer; the first fix is the page's main button (else **Copy "continue" prompt**). A file problem in the project's folder is fixed by **Copy a message for your agent harness** (The Curator never writes the folder); "Saves under another name" by **Copy the fix message**. Then **Latest handoff** as a card (harness, computer, age, headline, counts) opening its drawer (**Delete this handoff and its journal…**, **Copy "continue" prompt**), flowing into **Who can continue on this computer** (Resumes, a reason word, or Not connected here). Then the timeline **Handoffs · last 7 days** in both modes: a dot per save, a lane per computer, the latest ringed; **every dot opens that save** ("Latest handoff · kept in full" or "Older handoff · only its headline is kept"). Then **Earlier work (N)** (earlier work's latest handoffs, by harness) and **Every save** (a table of every save, each opening it). Pro adds 7 days · 30 days · All, lanes per harness × computer, saves per day |
| Agent harnesses | ONE grid, harness × computer (this computer first; another "as of its last backup"). A cell: Resumes, a ◆ reason with **Fix it in Handoffs ›**, or "Set up later · reason" (no ◆; **I use it** in its drawer), plus "in use now", "open now" or "used …"; another computer only "Saved … · setup not known here" or "No save there". The **Claude app** is one row (its Code tab; its chat never); a **Claude Code** row only when its own setup is found or it was used here. Pro adds the **steps table** (Connected · Knows The Curator · Knows this project · Saved from here; no "Another computer" or "Next session" column since 4.13.0; "can't check here" is a marker + ⓘ) and Skills on this Mac. **This project's instructions**: file chips, **Copy the instructions**, an instructions drawer (the app never writes the file) |
| What they read | **What they read at the start**: the start to scale against the window, then enlarged in named parts, "measured just now", **Window size** chips (compare only), **Change window or budget…**. Three rows, each opening the drawer with the row kept selected: **Brief**, **Foundational documents** (**Add a document…**), **Your brain and Team's brain** (**Add a brain…**; was "Knowledge") |

Reason words, a closed list: Not connected · No skills · Skills old · No instructions · Instructions old · Saves under another name · No save yet · Folder not set · Not connected here. Before the first save Handoffs shows three steps (connect, give it the instructions, let it save once; "No handoff yet"). Sidebar rows: name, harness and age, one mark from the last-known reading.

Rules: the next agent opens the **newest** handoff, on whichever computer. Another computer's save under another name is that computer's matter, a plain notice; its setup is "Can't be seen from here", never a failure. **The reading budget caps only the foundational documents set to Always read.**

**The drawer.** Details open in the one side panel on the right: kicker, title with ⓘ, marker and one line, groups with one action per line, a footer. Focus moves to its title and stays inside; Esc, the close cross or Close returns focus to what opened it. **Loading:** the setup check starts when a project is selected; the last good reading is kept on this computer (never synced, no file text, pruned after 30 days) and drawn at once, "as of ‹age›", with "Resumes" said as "Checking…" until the fresh check answers.

Retired in 4.13.0: Next session, "Before your next session", Recent/Past sessions, the History drawer, the Reading budget row, "Knowledge", "Copy the drafting request", "Suggest a reading plan".

Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#project-context--what-the-screen-shows

## What does the Agent harnesses tab of a project check? (the Setup check)

**Projects → a project → Agent harnesses** (the Agents tab from 4.3.0 until 6.1; step 5 "Setup" of the Context page from 3.77.0) checks whether each agent harness — the app your agent runs in: Claude Code, Claude Desktop, Codex, Cursor, Antigravity, opencode — can reach that project from this computer. The check is read-only: it reads files and runs read-only `git`, and never writes to a skills folder or your repository. Every fix is a button that copies, downloads, reveals a file in Finder (on a Mac only), or runs Back up now, and you paste. The exception is **Set it up for me** in Connect an agent harness (**Install for me** in Settings → MCP bridge) for Claude Desktop, Cursor or Antigravity (Claude Desktop only on Windows), which writes only the `my-curator` entry, after a preview, keeping the original. On Windows it reads Claude Desktop's settings under `%APPDATA%` and `%LOCALAPPDATA%`.

It checks, for this project on this computer: each harness's MCP entry; both skills (`my-curator` and `curator-continuity`); the Curator instructions in `CLAUDE.md`, `AGENTS.md` or `GEMINI.md` (present, naming this project, current, not past what the harness reads); `.curator-project` (present, naming this project, committed and pushed); whether each harness has saved this project from this computer under its own name; and whether another computer's newer handoff is waiting on GitHub.

**The tab**: every agent harness needs three things on a computer and one save from it. The grid sits on top, harness × computer (the steps table under it in Pro); then the row "This project's instructions" (the files in the project's folder, AGENTS.md, CLAUDE.md, GEMINI.md, carried by the project's git; **Copy the instructions**; its drawer lists each file's state with Change folder). A harness that needs you is a row in Needs you on the Handoffs tab, with its one fix there and not again on its row. Notices: "N files are only on this computer" with Back up now, one "What does not travel" notice, the optional folder notice, and "Another copy of ‹project› is on this Mac" (behind by N commits as of its last fetch; a linked git worktree of the same repository is not another copy).

**A harness's drawer** (its row's ›) holds the checklist, four lines — Connected to The Curator (this computer only), Knows how to use The Curator (skills, this computer only), Knows this project (the instruction file, project's git), Has saved from this computer (the proof, Back up now) — each with a reason and one action; the instructions line always offers Copy the instructions and Show the file (there is nothing to paste into the agent app itself). Then **Open this project in ‹harness› ›** (the folder, three steps, and a check prompt whose expected answer is the folder and the line its .curator-project really holds, or that it has none), **On your other computers** (what a save there proves), Pro's facts, and **Every step, in full** folded (the one step left first, then what is done, then the evidence). Footer: **Remove from this computer's list** for a harness you added.

| Marker | Means | Example reason |
|---|---|---|
| Needs you | Something is wrong, or steps are left — including only the first save | "Has not saved from this Mac yet — it last saved 2 months ago on travel-air." |
| Not connected | Not set up on this computer | "Not connected to The Curator on this Mac yet." (Set it up for me…: preview, then Apply) |
| Resumes | Connected, current instructions, saved from this computer; or the instructions can't be checked (the project's folder is not set) and it saved here under its own name (any name but another harness's or "main") in the last 7 days — the folder is then one needs-you item | where it saved |
| Checking… | The check is running | — |

The row, the drawer, the needs-you band and Pro's Reason column say one reason from one rule. A step that can't be checked here is never counted as done (Claude Code's skills in the Claude account: "can't check here"); a skills folder in the project's folder (for example `.agents/skills/`) is read only once the project's folder is set; until then it says "Its skills can't be checked here". A harness used on two computers counts its own save from this computer. Computers are shown by name, not by folder id; another computer's save under another name is that computer's matter. The folder a save came from is not recorded yet ("unknown").

**With Pro on** (Pro): **Rows / Table**; the table has one row per harness per computer: Agent harness · Computer · Status · Reason · Connection · Skills · Instructions · Saved from it · Hooks (not wired / wired · seen ‹age› / not seen running; optional, never decides Ready) · Saves 7 d. Another computer's row says what a save proves ("worked 2 months ago (its last save)") and "unknown" for the rest.

**Connect an agent harness** (the header's button) walks one harness through four steps in a drawer: **Which do you use?** (a search field: type an app, an editor or a command, such as "VS Code", "ChatGPT app", "claude" or "agy"; harnesses **Found on this Mac** come first, then **Others The Curator knows**), **Set it up here**, **Knows this project**, **First save**. Each row is one agent harness with a plain line saying where it runs ("Runs in Terminal · ChatGPT app · IDE extension").

## Which places does each agent harness run in, and how do I connect a chat app?

The Curator lists **one entry per agent harness**: its terminal command, desktop app and editor extension read the **same setup** on a computer (one MCP entry, one skills folder, one instruction file), so one setup covers them all. In Simple the line names only the places the maker confirms; with Pro on it also names unconfirmed places, marked "not confirmed", and marks places found on this computer "found here" (names of apps, commands on the PATH and VS Code extension folders; never file contents). A cloud or web version cannot reach The Curator on your computer.

| Agent harness | Runs in (one setup) | Skills folder | Instruction file |
|---|---|---|---|
| Claude Code | Terminal, VS Code, JetBrains | `~/.claude/skills` | `CLAUDE.md` |
| Claude app (chat) | the Claude app's Chat (Your brain only) | your Claude account | none |
| Codex | Terminal, ChatGPT app, IDE extension | `~/.agents/skills` | `AGENTS.md` |
| Antigravity | App, IDE, Terminal (`agy`) | `~/.gemini/config/skills` | `AGENTS.md`, `GEMINI.md` |
| Gemini CLI | Terminal, VS Code (Gemini Code Assist) | `~/.gemini/skills` or `~/.agents/skills` | `GEMINI.md` |
| GitHub Copilot | Terminal, VS Code | `~/.copilot/skills` or `~/.agents/skills` | `AGENTS.md` |
| Cursor | Editor, Terminal (`grok`) | `~/.agents/skills` or `~/.cursor/skills` | `AGENTS.md`, `.cursor/rules` |
| Cline | VS Code, JetBrains, Terminal | `~/.cline/skills` or `~/.agents/skills` | `AGENTS.md` |
| Devin Desktop (Windsurf) | Devin Desktop, Devin CLI, the Windsurf plugin | `~/.config/devin/skills` or `~/.agents/skills` | `AGENTS.md` |
| Kilo, goose, OpenCode, DeepSeek Harness, Zed | Terminal or editor (others not confirmed) | `~/.agents/skills` (OpenCode: `.agents/skills` in the project) | `AGENTS.md` |

Two cases need two setups. The **Claude app** and **Claude Code** are two products: the Claude app's **Chat** and its **Code** tab read the Claude app's settings file (one install covers both), while Claude Code in the Terminal, VS Code and JetBrains reads `~/.claude.json`. One is never counted as set up because of the other: Claude Code named only in the Claude app's file reads "Connected in the Claude app only". An entry that is there but cannot work (a settings file that is not valid JSON, a missing launch file, another knowledge folder) reads "Needs you" with the reason, never Ready. **Gemini Code Assist in JetBrains** keeps its own `mcp.json` in the IDE's configuration folder; The Curator lists it and cannot check it. Since 18 June 2026 Google serves free, Google AI Pro and Ultra individual accounts through the Antigravity CLI instead of Gemini CLI.

**Connect a chat app** (the foot of Your brain's sidebar, or the link in **Settings › Agents**) is Your brain's door: **Which app?**, **Connect** (the same one-press install with a preview and a kept copy; then quit and reopen the Claude app), **Add the skill** (download the `my-curator` skill and upload it in Claude under **Customize → Skills**; this can't be checked here) and **Try it** ("What domains are in my Curator?"; the answer should name your domains). No project, no instruction file, no first save. Any agent harness you already connected reads your brain too.

Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#where-each-agent-harness-runs--one-setup-several-places

Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13e-the-setup-check-in-the-app

## What do the Agent harnesses tab's words mean?

The words in Pro's table cells (yes, needs a fix, can’t check here, not checked, not wired, not seen running, no, unknown) and inside a harness's steps:

| Word | Means |
|---|---|
| ready | Checked, and it works. A harness is ready only once it has saved this project from this computer under its own name |
| to fix | Shown at the top, with its fix |
| no save from here | It has not saved this project from this computer yet |
| can't check here | Nothing on this computer to read, for example skills held by your Claude account |
| not checked | Needs the project's folder to be set first |
| unmeasured | A fact nobody has measured, such as most harnesses' hooks or a custom harness's instruction file |

## Does an agent harness have to be running for Setup to check it?

No. Setup only reads files already on disk; it never asks a harness whether it is open. A closed harness with a correct config file reads the same as an open one.

## When does Setup check again?

Press **Check again** on the Agent harnesses tab, beside "checked N ago" (it moved there from the sidebar in round 3; it was Re-check before 4.3.0). It also re-checks by itself when you come back to the window and the last reading is more than 10 seconds old, so a fix made in Finder or a terminal shows up without a click. Re-checking changes nothing.

## Why does Setup ask for a repository folder, and how does it find it?

The instruction files and `.curator-project` live in your project's code folder — not in your knowledge folder, and often at a different path on each computer — so Setup has to know where that folder is before it can check them. It offers folders it found on this computer, each with **Use**: a folder Claude Code opened whose `.curator-project` names this project, a folder this project's Documents were read from, a folder a Curator hook started a session in, or a folder whose git remote matches the project's documents. Only folders under your home folder that name this project, or match its remote, are offered. Otherwise press **Choose another folder** (the question appears on the Agent harnesses tab while the folder is not set; the instructions drawer also offers Set the folder / Change folder). The choice is kept on this computer only and is never synced.

## Why does Setup show more computers, or installs, than I own?

It doesn't any more. Since version 3.78.0 computers are grouped by physical machine: a Mac running both the downloaded app and a source checkout has two installs, each with its own name, and the Other computers row (Pro: a column per computer) on the Agent harnesses tab shows them as one computer, its installs named in the App column (Pro). Each computer's row shows which tools saved from it, its newest save, and the Curator version it saved with. Press a row to read it in the side panel.

## What does Back up now on the Agent harnesses tab sync?

Your whole knowledge folder, every domain — not only this project. The "files not on GitHub" count likewise adds up every domain.

## What does each Setup warning mean, and what do I do?

Each warning is a row in the project page's needs-you band (one that asks for nothing stays a notice on the Agent harnesses tab), in Simple and Pro alike, with its one fix; the harness it names shows Needs you. Since 4.6.0 Simple words them plainly (the setup text, the instruction file, the notes folder) and its button reads **Copy the setup text**; Pro and the reader keep the technical words used below (MCP entry, snippet, marker line, `state/`, **Copy MCP entry**).

| Warning | What to do |
|---|---|
| A tool's config file is empty, not valid JSON, or can't be opened | Open the tool once (it may fill the file), fix the syntax, or check macOS Privacy and Security; then Check again. It only counts when no other file of that tool names The Curator |
| A row says "has comments or trailing commas — check ‹app› loads it" | The entry works as far as The Curator can tell; that app's tolerance of comments is not verified. Open the app and check The Curator's tools appear; remove the comment or comma if not. The Claude app and Claude Code read strict JSON, so there it is a Needs you |
| The MCP entry reads a different knowledge folder, launches a missing file, or has no launch command | **Copy MCP entry**, paste it over the old one, restart the tool |
| The MCP entry is in one of Antigravity's three config files but not the others | Add the entry to the file named, restart Antigravity |
| An instruction file has no Curator instructions | **Copy instructions**, paste at the very top (create the file if needed), commit and push |
| An instruction file names another project, or is outdated (words of the current instructions are missing; the notice says which) | Replace it with this project's current instructions, commit and push |
| An instruction file doesn't name the domain (the project's name is in more than one domain, so calls without the domain are refused) | **Copy instructions** (since 4.10.1 they name the domain), replace the block, commit and push |
| The instructions run past what the tool reads | Move them to the top, commit and push |
| A tool saved under another tool's name | If its instructions are current, nothing: it clears on its next save. Otherwise fix the instructions |
| A skill is older than the app's copy, or one of the two is missing | Download the `.zip`, replace or add the folder, start a new session |
| The project folder isn't on this computer | Clone it, then choose the folder |
| `.curator-project` is missing, names another project, isn't committed, or isn't pushed | Use the git command the line offers (it creates or rewrites, commits and pushes); if another computer already saved this project, `git pull` first |
| Another computer's newer handoff is waiting on GitHub | **Back up now** before you start the agent |

## I edited the Curator instructions in my CLAUDE.md. Will the app call them outdated?

No, since 4.10.1. The check compares the first paragraph of the instructions (the one naming the project and the two calls). If every word of it is still there, in order, your additions (a domain on a call, a note, a sentence of your own) are fine: the file reads **current, with your edits**, counts as Ready, and the file's reader lists every addition, marking any that says not, never or skip, and says how many it left out if they are very long. Line breaks, spacing, `**bold**` and a comma stuck to a word don't count. Only a block missing words of that paragraph is outdated, and the app says which words. When a project's name is in more than one domain, **Copy agent instructions** names the domain at both calls, because a call without it is refused as ambiguous; that wording is not measured with agents yet, and the check is satisfied when the domain is named once anywhere in the first paragraph.

## How do I add an agent harness to Setup, and what does its checklist ask?

With Pro on, press **Connect an agent harness** on the Agent harnesses tab (called "+ Add an agent harness" until 4.11.0 and "+ Add a tool" before 4.2.0; with Pro off the header's **Connect an agent harness** opens the same choice); a pick opens the connect flow at that harness. The menu has two groups, **Known harnesses** and **Other**; each row gives the harness's name, then what it reads and where its MCP settings live, with "not measured" where that location hasn't been verified. Its foot line: "Adds it to this list so Setup can guide you through it on this computer." Nothing is written.

Its drawer on the Agent harnesses tab has three things and a proof, the same in both views (Pro's table shows them as columns); **Every step, in full** in the drawer opens on the one step left, then what is done:

| Line | What it asks | Route |
|---|---|---|
| Connected to The Curator | The connection in the harness's own settings: **Set it up for me** (a preview, then Apply), or **Copy the setup text** | This computer only |
| Knows how to use The Curator | The two skills. A skill is a short instruction pack a harness loads when a task calls for it: my-curator teaches it to read and write your wiki, curator-continuity when to save a handoff. A skill never updates itself, so an old copy can miss a rule added since. Skipped when the harness has no skills support | This computer only |
| Knows this project | The agent instructions at the very top of the file it reads in the project's folder, committed and pushed; always **Copy the instructions** and **Show the file**; "not checked yet" until the project's folder is set | The project's git |
| Has saved from this computer (the proof) | Open the project's folder in it and give it a task; Ready once it saves under its own name from this computer | Your notes, Back up now |

A warning about the harness appears once, in the needs-you band. Closing the drawer returns focus to the row.

## How do I add a harness that isn't in the list?

Pick **Another harness…** (called "Custom tool…" before 4.2.0) at the bottom of **+ Add an agent harness** and type its name (up to 40 characters: letters, digits, spaces, dots, dashes, underscores). A name that matches a known harness joins that row instead. It gets a generic `mcpServers` entry to paste, the two skills' `.zip` files, and `AGENTS.md` assumed as its instruction file (marked unmeasured, never "to fix"). It turns ready once it saves this project from this computer under its own name. Kept per computer, never synced, up to 12.

## How do I remove a harness from Setup?

Press **Remove from this computer's list** in the footer of its drawer. There is no confirmation, because nothing is uninstalled: it only stops Setup checking it on this computer, and **+ Add an agent harness** brings it back. Two kinds of row can't be removed, and the page says why: a harness that has saved this project (until those notes are deleted), and one whose MCP settings on this computer already name The Curator.

## Can I read my AGENTS.md or CLAUDE.md inside the app?

Yes, since version 3.79.0. Press an instruction file or `.curator-project` (from a harness's evidence or a notice) and it opens read-only in the side panel, with the Curator instructions framed and marked current, current with your edits, outdated, naming another project, or past what a tool reads (with what you added or what is missing listed above the text); a line shows where a tool stops reading when it has a limit, and **Copy current instructions** sits on the frame. Only `.curator-project` and the instruction files of tools this project lists can be opened this way — never a tool's MCP config.

## How do I set up DeepSeek Harness (dsh)?

Put The Curator's entry in `~/.dsh/cordis.patch.yml` (every profile) or `~/.dsh/profiles/<name>/cordis.patch.yml` (one profile) — never in `cordis.yml`, which dsh empties on every launch. The entry is one `- insert:` item naming the `@deepseek-ai/dsh-mcp-client` plugin; merge it into the file rather than copying over it. dsh reads both `AGENTS.md` and `CLAUDE.md`, and its skills folders are `.dsh/skills`, `.agents/skills`, `~/.dsh/skills` and `~/.agents/skills`. Its hooks are unverified. Setup finds the entry by reading the patch file line by line, so it can tell whether the entry is there but cannot tell a malformed file from a correct one.

## What does a project's What they read tab and Reading budget show, and what is "Your harness's share"?

**Projects → a project → What they read** (Starting kit until round 3; step 4 "Session start" before 4.3.0; rebuilt in 4.13.0) shows what every agent harness reads first. Its picture, **What they read at the start**, gives the size ("≈3,800 words" in Simple, tokens in Pro) and the share of the window ("2% of a 200k window · … left for the work"), drawn to scale and then enlarged in named parts: The Curator's guide, Brief, Latest handoff, Recent saves (headlines), List of the other documents, and the foundational documents marked Always read. It says "measured just now" and is measured again after every change on the tab. **Window size** chips (200k, 400k, 1M, this computer's setting) redraw it against another window; nothing is saved. A start over the window says "The start does not fit this window." in both modes.

Under the picture, three rows; pressing one opens the right-side drawer and the row stays selected: **Brief** (Edit turns the drawer into a Markdown editor: toolbar, line numbers, Write · Preview · Side by side, a headings outline, a size meter, an unsaved-changes guard, ⌘S to save; the 32,768-byte limit is unchanged and an over-size brief is refused with both numbers), **Foundational documents** (a table Document · At start · Words or Tokens · Updated; each **At start** picker is **Always read**, **When needed** or **Hidden**; then **Fit them to the budget**, a proposal you apply or discard — it was "Suggest a reading plan") and **Your brain and Team's brain** (was "Knowledge": the brains this project's agents may search when needed, never read at the start, each with Remove). **Add a document…** is one door: From this computer · From GitHub · Write one here · **Ask your agent to draft them** (was "Copy the drafting request"; it copies a request, The Curator sends nothing). **Add a brain…** lists your domains and the Shared Brains you are in — adding a Shared Brain is how a team's knowledge reaches every member's agent harnesses.

**Change window or budget…** (the link in the picture's head; until 4.13.0 the Reading budget row and drawer) opens one drawer with three pickers: **Window** (this computer), **Reading budget** (this project; it caps only the foundational documents read at the start — Index only, Lean, Standard (recommended), Deep, Large, Extra large, Max) and **Your agent harness's share**. A budget or share saved before 4.13.0 that is no preset stays as its own option ("Custom · …", "Your own · …").

**Your agent harness's share** ("Harness" until 3.79.0, "Your tool's share" until 4.2.0, "Your harness's share" until 4.13.0, same setting) is your own estimate of what your agent harness loads into the context window for itself — its system prompt, tools and files such as `CLAUDE.md` or `AGENTS.md`: not set, Light about 20k tokens, Typical about 50k, Heavy about 120k (an exact figure saved earlier stays as "Your own"). The Curator can't measure it; it only changes the picture, is labelled "your estimate", is never added to a measured figure, and nothing is sent anywhere. It and **Window** are set per computer.

## How do I turn on the tray icon in the Windows app?

**Settings → General → Tray icon → Show the tray icon**. It is off by default. The icon sits in the notification area by the clock and carries the same facts as the Mac menu bar icon (the next question). Like the Mac icon it is a ring, empty while the app runs and with a filled centre while an agent is saving on this PC. A **left-click** opens the **popover** (since 4.1.0): a small panel above the clock with the Mac menu's facts, order and pictures, each item's second line under it; an item marked **›** opens its own page in the panel (**‹** goes back), **Esc** or a click elsewhere closes it, and it follows Windows' light or dark mode. A **right-click** opens the classic Windows menu with the same facts, where second lines and hover text go after the label or into a submenu; if the popover cannot open, that click shows this menu instead. **Open The Curator** opens the window. If you cannot see it, Windows has probably put it with the hidden icons: click the **^** arrow beside the clock and drag it onto the taskbar. While it is on, closing the window hides the app to the tray. There is no option to hide the taskbar button on Windows (the Mac app's **Hide the Dock icon** has no Windows equivalent): it always stays, so the app can always be found.

## How do I turn on the Mac menu bar icon?

**Settings → General → Menu bar icon**: one switch, **Show the menu bar icon**, off by default, which puts a small icon in the macOS menu bar alongside your Dock icon. While it is on, a checkbox under it, **Hide the Dock icon while it is showing**, hides the Dock icon. It takes effect immediately with nothing to restart. It applies to the Mac app only, and the control says so in a browser install rather than hiding itself.

The icon answers one question in about a second without leaving what you are doing: whether your agent has actually written its handoff, and how long ago. What each row in its menu means belongs to the agent memory material, not here.

**Since version 3.74.0 ("Layout A")** the menu leads with a **pulse strip** (saves over the last 7 days, with a **Saves by tool** submenu, one strip per tool), then an **Active · last 24 h** section — one row per project and harness that saved in that window, each with the app's own freshness dot (filled hot with a halo under a minute, filled hot under an hour, filled mid under a day, filled cold under a week, hollow cold beyond that) in place of the old pie-chart glyph, and up to five projects shown before an **"+N more active projects"** line. Notices (stale docs, two tools writing one handoff, a GitHub handoff waiting, another machine's newer save) sit directly under the Active rows. Below that, **Idle · N projects** and **Knowledge · N domains** each fold into a submenu — the domains one still drawing each domain's page-count bar against the largest domain, in that domain's own colour. **Dropped from this release: the "Working on" headline, the "Session start" line, the documents line, and the "N of M saved" bars** — those bars counted MCP bridge connections, not real sessions, and are gone for that reason; the app's own Context screen still shows the fuller picture.

**"On, and hide the Dock icon" does not hide the Dock icon yet.** The setting is remembered and the app deliberately does the safe half of it, because the macOS call that hides a Dock icon has a return path that is reported broken and could not be tested.

If you turn it on and nothing appears, three separate things can swallow a new menu bar icon on a modern Mac and macOS gives the app no way to find out which, so check all three: it may be pushed off the edge behind the notch — quit some other menu bar apps and look again; a menu bar organiser such as Bartender or Ice may have filed it into a hidden section; or the menu bar items permission in System Settings → Privacy & Security may be withholding it.

## Why does the Mac app open completely empty?

That is the expected first-launch state, not a fault. The app never goes looking for a wiki you already have; it starts empty and waits for you to say where yours is. Go to **Settings → Knowledge folder** and point it at your existing `domains/` folder — everything appears at once. Nothing is copied, moved or converted.

## Why does it say "The Curator is already running"?

One copy at a time, on purpose. The existing window is brought forward — check your other Spaces, or click the Dock icon. Closing the window with Command-W or the red button only hides it; the app is still running. To actually stop it, quit with Command-Q.

## Why does my agent see old tools, or miss a new one?

Because it is still talking to a bridge it started before you updated. An MCP client launches the bridge as a child process and keeps it alive until the client itself is restarted, so a bridge started last week carries on serving the tools it was launched with, whatever is now on disk. Measured on one machine: a bridge running for two days across five updates, offering 22 tools while the files beside it offered 24. **Settings → MCP bridge** reports any it finds, with how old it is and the remedy — restart the app that launched it, usually Claude Desktop. Nothing in The Curator can restart it for you, because the process belongs to the client. The self-test cannot see it either: it spawns a fresh bridge, which is why it passes while your agent is served by the old one.

## Why can't Claude Desktop see the MCP tools after I set it up from the Mac app?

The most likely cause is App Translocation: macOS runs an unsigned app that is still sitting where it was downloaded from a randomised read-only location, and from there the app cannot write the small launcher Claude Desktop needs. Drag The Curator into `/Applications` — the disk image includes a shortcut for exactly this — then quit and reopen it, then re-run **Settings → MCP bridge**. Running the app straight out of `~/Downloads` has the same problem for the same reason.

## Why does Personal Sync say git is missing in the Windows app?

The Windows app carries its own git, so this means that copy is damaged or was removed (an antivirus can do that). Download the installer again (https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) and run it: it repairs the app and keeps your notes and settings. **Settings → General → Run system check** shows the same on its Git row.

## Why does Personal Sync fail in the Mac app with a git error?

Personal Sync uses `git` and the app does not bundle one. On a Mac that has never had developer tools installed there may not be one. Run `xcode-select --install` in Terminal once, then try Sync again. The Git row in System check does not warn you about this in the Mac app.

## Why do I get "command not found: node"?

Node.js is not installed, or your terminal cannot find it. Install the LTS version from nodejs.org and then close and reopen your terminal. This applies to the browser install only; the Mac app bundles its own runtime.

## Why does "No LLM API key found" appear when I start the server?

No API key is configured. Open the app and use **Settings → AI model & keys → Add key → Save**; the Getting started panel links you straight there. If you prefer a file, check that `.env` exists in the `the-curator` folder with `GEMINI_API_KEY=your_key_here`.

## Why does localhost:3333 say "This site can't be reached"?

The server stopped or crashed. Go back to your terminal and run `node src/server.js` again. If you use the Dock launcher, click it again.

## Why does it say "Port 3333 is already in use"?

Browser install only; the Mac app picks a free address each launch and cannot hit this. Another process is using port 3333. Close that process, or set `PORT=4000` in your `.env` file, restart the server and use http://localhost:4000 instead.

## Why did the app stop working when I closed the terminal?

If you are running the server manually from Terminal, the server stops when the terminal closes. Open a new terminal, `cd the-curator`, and run `node src/server.js`. If you use the Dock launcher instead this is handled for you — just click the icon.

## Why does clicking the Dock icon give me "The Curator could not start"?

Browser install with the macOS Dock launcher only. Check the log with `cat "$HOME/Library/Logs/The Curator/curator.log"`, or, if the app never started at all, `cat /tmp/the-curator.log`. The most common cause is `nohup: node: No such file or directory`, which means Node.js was upgraded or moved since the app was built. Rebuild it with `cd ~/the-curator && bash scripts/build-app.sh`, then click the Dock icon again.

## Why does the app open to a blank page or say "could not finish loading"?

Rare, and usually an update where a file did not download completely. Your knowledge is not affected — every page is a plain markdown file on your disk, and you can open your domains folder in Obsidian or a text editor while the app is broken. Reload the page first; a partly-downloaded file usually fixes itself. If it keeps happening, quit The Curator and open it again. If it still fails, report the error shown at the bottom of the panel.

## Why does "Updates" say there is a new version but show no install button?

Three different causes that look the same. You are running an older Mac app build with no updater engine attached, in which case you see "Open the download page" instead of **Download and install** — use the link. Or your local build is newer than the published one, in which case no install button is offered on purpose, because installing would discard your newer commit. Or the update itself failed with a `git` or `npm` error, which the banner names; run `git pull && npm install` by hand to see the full message.

## Why does an ingest spin for a long time and then fail?

Check your internet connection, since the app needs to reach the provider's API. Check that your key is still valid in the provider's console. Try a smaller file first to confirm the setup works. A missing `wiki/log.md` or `wiki/index.md` no longer fails an ingest: it is created. If the ingest is refused at once with "Nothing was sent to the AI and nothing was charged", it found something it could not write to before spending anything (a file where a page folder should be, `log.md` or `index.md` as a folder or a symbolic link, a read-only folder); the message names the path. Fix that and ingest again.

## Why do I get 429 or "Rate limit exceeded" during ingest?

You are on Gemini's free tier and have hit a per-minute or daily quota. Either wait for the limits to reset, spread your ingests across days, or enable billing in Google AI Studio to move to the paid tier. The paid tier is still very cheap.

## What will this cost me in practice?

Ingest is where the money goes. Chat is a fraction of it, the structural Wiki health scan is free, and the MCP bridge costs nothing.

A heavy solo month on Gemini Flash Lite — about 50 articles of ten pages or more, plus daily chat — came to roughly 5 euros, which is about 10 cents an article. Most casual users pay between 1 and 3 euros a month. The same workload on Anthropic Haiku 4.5 would be roughly 40 to 60 euros, because Anthropic is about 10 times the input cost and 12 and a half times the output cost.

Practical guidance: start on the Gemini free tier to decide whether the app is for you, and enable billing in Google AI Studio as soon as you want to ingest a batch or a book. Set a budget alert on your Google Cloud project. Do not worry about chat cost — multi-turn conversations on a 2,000-page wiki cost cents. Use Anthropic only if you specifically need it.

The overview file in this knowledge base carries the full per-model price table.
