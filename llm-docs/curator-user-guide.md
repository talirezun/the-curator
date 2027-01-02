# The Curator: installing and using the app

These files describe version 4.26.2.

## How should the assistant guide someone?

Rules for Lumina, the assistant on the website. Guide like a patient setup helper who sits next to the person.

1. **Ask first, two things at most:** which computer (Mac, Windows or Linux) and, when an agent is involved, which agent harness (the app the AI agent runs in: the Claude app, Claude Code, Codex, Antigravity, OpenCode, Cursor, another). For a first download also ask which browser.
2. **One step at a time.** Give one press with the exact words on the button, say what should appear, then ask "What do you see now?" and wait. Do not send the whole list unless the person asks for it.
3. **The Pro switch** (bottom of the left rail) adds live pictures: on Home, on All projects, on each project (three tabs), and more in Ask. If someone cannot find a control that older instructions name, see "Where did it go?".
4. **If something fails**, ask for the exact words on the screen and the code at the end of the line "Technical detail (for support): … (code: …)". Look the code up in the error file.
5. **Say plainly what you cannot do.** You see neither their screen nor their files, you cannot press anything on their computer, and you do not know their account, balance or repository.
6. **Never ask for a key, token, password or admin code**, and tell people not to paste one into this chat. If someone did, tell them to delete it at the provider or on GitHub and make a new one.
7. **Do not guess.** If these files do not answer it, say so and point to the user guide or to https://github.com/talirezun/the-curator/issues . Where a step is marked "not tested", say that too.
8. **Never advise turning off a protection** (SmartScreen, Smart App Control, Gatekeeper, an antivirus).

## Can you walk me through setting it up, step by step?

Skip what the person does not need: someone who only uses agents can skip step 3 and the source in step 4; someone who only reads and writes can stop after step 4 and do step 7.

| Step | What to press | What you see when it worked | If not |
|---|---|---|---|
| 1. Install | The download for the computer, then allow it once (next answers) | The Curator's window opens | The security warning answers below |
| 2. Setup | It opens by itself on the right on a new install. Closed it? **Setup** at the bottom of the left rail | "Setup · N left" and one card, the next thing to do, above six blocks | Press **Setup** in the rail |
| 3. API key | On the card (or Setup's **Start** block) **Add an API key…**. In Settings: **Add key** on the provider's row, paste, **Save** | Setup updates at once; the row reads Ready | "Where do I get an API key?" below |
| 4. First domain and source | **Your brain** → **New domain**: a name, template **Generic**, **Create domain**. Its **Add** tab: **Choose files…**, then **Add 1 to the wiki** (the price is on the button) | "Added …: 9 new pages"; then press **Ask** and ask a question | "Why does an add spin or fail?" below |
| 5. Connect an agent | Setup, under **Agents**: the harness's line, or **Connect another…**, then **Connect…**, read what changes, **Connect** | A done line with **Undo**, and the line says **Connected**. The proof is step 3 of "How do I connect …": restart the harness and ask it something | "How do I connect …" below |
| 6. A project for agents | **Agents' brain** → **+ New project**, a name, **Create project**. Then **Setup for this project**: **Set the folder**, then **Update…** for the agent instructions | The agent can start with "continue"; its first save shows under **The last handoff** | "My agent does not save or does not see the project" below |
| 7. Backup | **Backup** in the rail → **Connect Backup…** | "Connected to your backup on GitHub." Then **Back up now** | "How do I back my wiki up to GitHub?" |
| 8. Second computer | "How do I set up a second computer?" | | |
| 9. Optional | Orchestrate (several agents, one plan), a Shared Brain, a Team project | | Their own answers |

## Where do I download The Curator?

Each link downloads the newest version directly. Use only these links.

| Your computer | Download |
|---|---|
| Windows 10 or 11 (64-bit) | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe |
| Mac with an Apple chip (M1 and later) | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg |
| Mac with an Intel chip | https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg |
| Linux | No app: see "How do I install it on Linux?" |

Which Mac? Apple menu → **About This Mac**: "Chip: Apple M…" is an Apple chip, "Processor: Intel…" is Intel. The Intel build has never been run on Intel hardware. Every version: https://github.com/talirezun/the-curator/releases

## What do I need before I install it?

- **A computer** with macOS, 64-bit Windows 10 or 11 (no ARM build), or Linux.
- **An API key** from Google Gemini, Anthropic or OpenRouter, only if the app itself should read sources and answer in Ask. With agents only, no key is needed.
- **Nothing else for the Mac and Windows apps.** Linux needs git and Node.js (the current LTS, 18 at least). Backup on a Mac uses the Mac's own git.
- **Optional:** a free GitHub account (Backup, a second computer, teams) and Obsidian (the graph).

The Mac app, the Windows app and the browser install are the same program with the same screens. They differ in how they start, update and where data lives.

## How do I install the Mac app, and what is the security warning?

Why it asks: The Curator is not signed with a paid Apple certificate yet, so your Mac does not know who made it and stops it the first time. This is only for the first install; updates inside the app do not ask again.

**macOS 15 (Sequoia) and newer**, one screen at a time:

1. Open the downloaded file (about 140 MB) and drag **The Curator** onto **Applications** in the same window.
2. Open The Curator from Applications. A message says that Apple could not check or verify it. Click **Done**, not **Move to Trash**.
3. Apple menu → **System Settings** → **Privacy & Security**. Scroll down to **Security**. Next to the message about The Curator click **Open Anyway**.
4. A second question appears. Confirm with **Open Anyway** (some versions say **Open**).
5. Type your Mac's login password if it asks, then **OK**. The Curator opens.

Some people must do this twice. That is normal: start again at step 2.
**The button is gone?** It stays for about an hour after the app was stopped. Open the app again: macOS stops it again and the button comes back.
**macOS 13 and 14 (Ventura, Sonoma):** in Finder, hold Control and click the app, then **Open**, then **Open**. This shortcut does not work from macOS 15 on.
**"is damaged and can't be opened":** that is a build from version 3.30.0 or older. Download the newest one.
**A message that the app is malware and was moved to the Trash:** stop and report it at https://github.com/talirezun/the-curator/issues .

Data lives in `~/Library/Application Support/The Curator/`, the log in `~/Library/Logs/The Curator/curator.log`. If the app opens empty although you already have a wiki, that is expected: choose your folder in **Setup › Start › Knowledge folder → Change…**.

## How do I install the Windows app, and what are the security warnings?

Why it asks: The Curator is not signed with a paid certificate yet, so the browser and Windows do not know it. This is only for the first install; updates inside the app do not ask again. There can be two warnings: one for the download, one when you open the file.

**1. The download is held back.** Which browser?

| Browser | What to press |
|---|---|
| Edge (the Windows default) | Open the downloads list (Ctrl+J). Point at the file and click **…** (More actions), then **Keep**. On the second screen click **Show more**, then **Keep anyway** |
| Chrome | Open the downloads list (the arrow at the top right) and the file's line. It says the file isn't commonly downloaded. Click **Download suspicious file** (older versions: **Keep**) |
| Firefox | Open the downloads list (the arrow) and the file's line: "This file is not commonly downloaded." Click **Allow download** |

No warning? Go on. If the browser says the file is dangerous, contains a virus or is blocked by your organization, stop and tell us.

**2. Open the file.** The blue screen "Windows protected your PC" appears. Click **More info** (the small link under the text), then **Run anyway**.
**3.** **Next**, wait, **Finish** with **Run The Curator** ticked. The app opens with its Setup panel.

No administrator rights and no folder to choose. The app carries its own Node.js and git. It is installed for your Windows account, with a shortcut on the Desktop and in the Start menu. If an antivirus removes the file, allow that one file and download it again.

| What | Where |
|---|---|
| The program | `%LOCALAPPDATA%\Programs\The Curator` |
| Knowledge, keys, settings, Backup history | `%LOCALAPPDATA%\TheCurator\App` (knowledge in `App\domains` unless you chose another folder). An update or uninstall never touches it |
| Logs | `%LOCALAPPDATA%\TheCurator\logs` |

## There is no "Run anyway" or "Open Anyway" button. What now?

| Case | How to tell | What to do |
|---|---|---|
| A work or school computer that someone manages | Your organization can remove the button | Ask the administrator to allow or install it, or use your own computer |
| Smart App Control (Windows 11) | Windows Security → **App & browser control** shows Smart App Control as on | It blocks unsigned apps it does not know, and Microsoft offers no exception for one app. The Windows app cannot be installed there until it is signed. You can try the one-line browser install below; with Smart App Control on it is **not tested** |
| Windows in S mode | **Settings → System → Activation** names S mode | Only apps from the Microsoft Store run, and by Microsoft's list for S mode PowerShell is blocked too, so neither install works. Use another computer. Leaving S mode is free but cannot be undone: that is your own decision |
| A managed Mac | No **Open Anyway** right after the app was stopped | Ask the administrator |

Do not turn a protection off for this.

## How do I install it on Windows in the browser, with one line?

The second way on Windows: The Curator runs in a browser tab. Press Start, type `PowerShell`, open **Windows PowerShell** (not Command Prompt), paste this line and press Enter:

```
irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex
```

It takes 2 to 5 minutes, needs 64-bit Windows 10 (1809 or newer) or 11 and about 500 MB, and no administrator rights. It ends with "Done. The Curator is installed." and the browser opens. Two icons stay on the Desktop and in the Start menu: **The Curator** starts it, **Stop The Curator** stops it (with "(browser)" in the name when the Windows app is installed too). Closing the tab does not stop it.

| What you see | What to do |
|---|---|
| `irm` is not recognized | You are in Command Prompt; open Windows PowerShell |
| "The installation stopped." | Paste the line again. If it stops again, copy the text between "copy from here" and "copy to here" and send it to whoever helps you |
| PowerShell is locked down | A work or school setting: ask the administrator |
| A program is still using a file | Quit the Claude app from the tray by the clock, run the line again |
| Port 3333 is used | Put `PORT=3334` in the `.env` file in `%USERPROFILE%\the-curator` |

Knowledge lives in `%USERPROFILE%\the-curator\domains`. To update, press Update in Settings or run the same line again.

## How do I install it with one command on a Mac?

Only if you prefer a browser tab to the app. Open Terminal and paste:

```
curl -fsSL https://raw.githubusercontent.com/talirezun/the-curator/main/install.sh | bash
```

It installs Node.js and git if missing, puts the project in `~/the-curator`, builds a Dock launcher and opens the browser. Then drag **The Curator** from `~/the-curator/` into your Dock.

## How do I install it on Linux?

Linux runs the browser install. You need git and Node.js (the current LTS, 18 at least).

```
git clone https://github.com/talirezun/the-curator.git
cd the-curator
npm install
CURATOR_NO_OPEN=1 npm start
```

Then open **http://localhost:3333**. Stop it with Ctrl+C; start it again with the last line. Update: stop it, `git pull && npm install`, start it. `PORT=4000` changes the port; `DOMAINS_PATH=/path` puts the knowledge folder elsewhere (a folder set in **Setup › Start › Knowledge folder** wins). The folder picker needs zenity, kdialog or yad; otherwise paste the path. The fast lane and the one-press connections are not measured on a real Linux computer.

## Can my coding agent install it for me?

Yes: any agent that can run shell commands (Claude Code, Cursor, Cline, Aider, GitHub Copilot CLI). On Linux it is the easiest way. The prompt to paste, which tells the agent not to ask for your API key: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#20-install-with-a-coding-agent

## Can I have the Windows app and the browser install on the same PC?

Yes. They share no settings. To open your existing notes in the app: double-click **Stop The Curator**; in the app **Setup › Start › Knowledge folder → Change…**, pick `%USERPROFILE%\the-curator\domains` (nothing is moved); add your API key again; connect Backup to the same repository; connect the Claude app again in Setup. Run only one at a time.

## Which folder rules does Windows have?

The app checks the knowledge folder and says in words what is wrong, changing nothing. It refuses a whole drive, a path over 247 characters, a reserved name such as CON, a read-only or unreachable folder, and its own program or working folders. If Controlled folder access blocks Documents, Desktop, Pictures, Music or Videos, choose another folder or allow The Curator in Windows Security. With OneDrive, wait until the folder is up to date. "The Curator could not start" because program files are incomplete: download the installer and run it again; your notes and settings are found.

## Where do I get an API key, what does it cost, and can I do without?

| Provider | Free tier | Where | Notes |
|---|---|---|---|
| Google Gemini | Yes, with strict limits | https://aistudio.google.com/app/apikey | The app's default. Sign in, **Create API key**, copy it. For more than a few articles set up billing there |
| Anthropic | No, paid | https://console.anthropic.com/settings/keys | Claude Haiku 5.5 is the cheapest there and kept the most facts in our test |
| OpenRouter | Some free models for Ask only | https://openrouter.ai/settings/keys | One key for many makers' models |

**Put it in:** **Settings → AI model & keys**, **Add key** on the provider's row, paste, **Save**. The row turns to **Connected**. Later the same place is one press away in **Setup › Start**: **Open in Settings ›** in the row **API key** goes straight to your keys (**Change** on a provider's row), and **‹ Back to Setup** above them returns to Start. To check it: **Verify AI connection** on the same tab, **Settings → AI model & keys** (one tiny paid request).

**Cost:** the app is free; the provider bills you. One heavy month on a Gemini Flash Lite model (about 50 long articles and daily questions) came to about 5 euros; most people pay 1 to 3. The app shows the price before you add a source. Prices per model are in the overview file.

**Without a key** you can still: connect agents, keep projects, briefs and handoffs, read your pages, use Backup and the free Health repairs. Your own agent can also write wiki pages through The Curator, on its own plan. You cannot add sources in the app or use Ask. In Setup press **I only use agents**.

A key is like a password: never share it, and never paste it into this chat. It is kept in a file on your computer that only your account can read (`.curator-config.json`), is never backed up, and goes only to its provider.

## What happens the first time I open it?

The **Setup** panel opens on the right, once, and never blocks the app. Its head says **"Setup · N left"**: only what needs you on this computer ("Setup · checking…" in the first seconds after the app starts). It shows one card, the next thing to do, and six blocks that are always in the same order (next answer). A card's button (**Connect…**, **Update…**, **Add an API key…**) shows first what will change; a second press does it and leaves a line with **Undo**. **Let my agent do it** copies a prompt instead. **Fix everything on this computer…** does several at once. After a key, a domain, a connection, a folder, a backup or a computer name, Setup, Home and the numbers on the left change at once, without a reload.

On a first day **GitHub and your computers** offers **Get it from GitHub…** ("Already using The Curator on another computer?"), **Connect Backup…** (with **Create one** for the free private repository) and **Add a GitHub token…**. **Recent changes** (Undo for 30 days) is at the foot of the panel. Close it with ×; open it again with **Setup** at the bottom of the rail, any **Fix in Setup** button, or a state word with a border (**Not connected**, **1 of 2 skills**, **Folder not set** …): such a word opens Setup at the step that fixes it.

**Wide panel** fills the window: see "How do I use the wide Setup?".

## How do I connect Claude Code, the Claude app, Codex, Antigravity, OpenCode or Cursor?

An agent harness is the app an AI agent runs in. Connecting it adds The Curator's small local program (the MCP server) to its settings, and two skills. Do it on each computer.

1. Open **Setup**. Under **Agents** press the harness's line, then **Connect…**.
2. Read what changes, then press **Connect**. The card becomes a done line with **Undo**.
3. Restart the harness (table). Ask it: "What domains does my Curator have?" When it answers with your domains, the connection works.

**The harness is not in the list?** Open it once so that it creates its settings, then look again. Or use the full list: **Your brain**, at the bottom of the sidebar, **Use your brain in AI apps** → **On this computer**: pick yours (**Another app** gives a prompt), choose **Knowledge** or **Build a project**, **Continue**, then **Connect it for me** or **Let my agent do it**.

| Harness | What is special | After connecting | Project file it reads |
|---|---|---|---|
| Claude app | It must have been opened once: with no **Connect** button and *Open the Claude app once first*, open Claude, sign in, quit it fully, press **Check again**. Quit it fully first (Mac: Command-Q; Windows: right-click its icon by the clock → **Quit**). The button reads **Connect after quitting Claude**. Then the card shows three steps: download each skill's ZIP (one press, one file), upload it in the Claude app (Customize → Skills → Upload a skill; it replaces the old one), come back and press **Check again**. An older skill is named ("Its skill my-curator is from an earlier version") | Open it again | `CLAUDE.md` (for its Code tab; none for its chat) |
| Claude Code | In Setup it is "Claude Code (terminal)"; the Code tab inside the Claude app belongs to the Claude app's line and uses the Claude app's connection. Connecting the Claude app does not connect the terminal: until it has its own connection Setup does not list it, and while the Claude app is connected a call or save named claude-code (the Code tab uses that name too) counts for the Claude app, never for the terminal. Press its line, then **Connect**: Setup runs Claude Code's own `claude mcp add` command | Start a new session | `CLAUDE.md` |
| Codex | | Restart Codex | `AGENTS.md` |
| Antigravity | | Restart Antigravity | `AGENTS.md` (also `GEMINI.md`, never `CLAUDE.md`) |
| OpenCode | | Restart OpenCode | `AGENTS.md`, else `CLAUDE.md` |
| Cursor and every other | Not one press. In the full list pick **Custom agent harness** (or "Cursor (custom)"), type its name, **Copy the prompt**, paste it into that harness; it adds the entry after you agree | As the harness says | `AGENTS.md` |

On Linux the Claude app has no official build. Verified on a real Windows PC with version 4.18.1: OpenCode, Codex, the Claude app and Antigravity each connected and saved. A website or phone app (claude.ai, chatgpt.com, the Claude or ChatGPT phone app) cannot connect this way: it cannot start a program on your computer. It can reach your brain through **Claude & ChatGPT** instead (the last line under **Agents**): it reads by default, and from 4.25.0 both can also save once you switch saving on. See "How do I use my brain from my phone?" in the Claude & ChatGPT file.

**A harness you never use** can be hidden: see "How do I hide an agent harness I don't use?".

**Most likely problem:** "Waiting for … to start it" or "Not started yet". The harness reads its settings only when it starts: quit it completely, open it, ask it something about The Curator, then **Check again**. If Setup will not write a file it says why; then use **Let my agent do it**. If an agent "didn't confirm the connection", Setup took its change back: press **Copy what happened** and send it to us.

Setup never installs hooks, never commits, never puts a key into these files, and keeps a copy of every file it changes. What each press writes: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do

## What are the six blocks of Setup?

Since 4.22.0 Setup shows the same six blocks in one order, narrow and wide. A need never moves a row: its mark stands on the row, and **What is left** names it.

| Block | What it holds |
|---|---|
| What is left | The next thing to do with its one button, the other things that need you, then **When you have time** (updates) and **Recent changes** |
| Start | API key (or **I only use agents**), first domain, knowledge folder |
| GitHub and your computers | A drawing of this computer, GitHub and your other computers (**Add another computer…** there copies the repository's address and says what to do on the other one), **Automatic backup**, **Keep your computers in step**, **GitHub access** with every token |
| Agents | Every agent harness found here, then **Claude & ChatGPT** (phone sign), then **Connect another…** (not found here, any other, and hidden ones) |
| Team | Shared Brains, Team projects with the people in them, **Join with an invitation**, **Start a Shared Brain** |
| Projects | By name; those with no folder here are one line, "9 without a folder here"; **Find a project** above 12 |

Updates are never in the number. A connected agent that has not asked anything yet reads **Waiting**: restart it, ask it "list my domains", and it turns into a tick by itself. An agent you never connected has an empty ring and is not counted.

## How do I use the wide Setup?

1. Open **Setup** (bottom of the rail) and press **Wide panel**, the two arrows pointing out beside ×. Not shown in a window narrower than 800 pixels.
2. The left side is the same six blocks.
3. Press a row: its parts appear on the right with marks (a tick when fine) and the one next step, already read. Nothing is written until you press that step's button.
4. **Open the project ›** (or **Open Agents' brain**, **Open Backup**, …) beside the name opens the page with Setup at normal width beside it, at the same step.

Keys: arrows up and down move, **Enter** opens, **Home**/**End** jump to the ends, a letter jumps to the next row starting with it. Leaving: the arrows again or the browser's **Back** return to normal width at the same step; **×** or **Esc** close Setup on the project chosen, or the page as it was. If something typed is not applied yet, Setup asks "Discard what you typed?": **Keep editing** or **Discard**.

## How do I hide an agent harness I don't use?

1. **Setup** → its line under **Agents**.
2. At the end of its page, **I don't use this one**. It is offered only when nothing is lost: no Curator settings entry, no open connection, no task, no use here in 14 days.
3. It is no longer listed or counted on this computer.

Back: **Hidden on this computer** at the end of Setup's agents → **Show again**; it also returns by itself when connected or used. Refusals: "It is connected on this computer. Remove it from The Curator first." (use **Remove from this computer…**); "It is using The Curator right now" (quit it, try again); "It has a task on one of your projects" (give the task to another agent first); "It used The Curator here in the last 14 days" (it is in use: keep it).

## How do I update an old skill, also in the Claude app?

A **skill** is a short instruction file that teaches an agent how to use The Curator: `my-curator` (how to use your brain) and `curator-continuity` (how to continue from a handoff). **Update available** with "Its skill my-curator is from an earlier version of The Curator. It still works." and one sentence on what is new means a newer one ships with this version.

- **Most harnesses:** on the card **Update…**, read what changes, **Update**. A copy you changed yourself is never replaced.
- **The Claude app** keeps skills in the Claude account, so you upload them: (1) **Download my-curator.zip** and/or **Download curator-continuity.zip** (only the old ones are offered; one press, one file); (2) in the Claude app **Customize → Skills → Upload a skill**, choose the file (it replaces the old one); (3) back in The Curator, **Check again**. If it still sees the old one: "The Claude app may need a while, or a restart, to bring the new one here. Nothing is wrong meanwhile."

## What does "The code folder of project X exists twice" mean?

The Curator found a second folder holding the same project's code (a second checkout of the same repository). On Home and on the project's page the row names both folders; the list in Setup does not. It goes by itself when one of them is gone.

1. Press **Fix in Setup** on the row (or the word **Needs you**).
2. Setup asks "Which one is ‹project›’s folder?": the folder set now (**Keep this folder**) and the other one (**Use this folder**).
3. Press the right one.

It worked: "‹project›’s folder is … The other copy stays where it is; you are not asked about it again." and Setup's count falls. Nothing is moved or deleted; The Curator only records which folder is the project's. A copy that appears later asks once more. Two spellings of one folder (`projects` and `Projects` on a Mac) are one folder, never a second one.

## How do I continue with another agent (Continue…)?

1. On a project's page press **Continue…** (also on Pro's Home beside each project, and at the foot of a handoff).
2. **What should happen?** Go on where the last agent stopped; check the last work and change nothing; or something else (one sentence of yours).
3. **With whom?** An agent on this computer.
4. **Copy for ‹agent›**, paste it into a new chat in the project's folder, and press Enter yourself. The Curator sends nothing and never starts an agent.

The words say which project, whose handoff and how old; that the last agent may have stopped without warning; after another computer, to get the newest files first; and to save after each step. "‹computer› saved something newer. Back up now" means fetch first. "The Curator has no fresh answer from GitHub…" means it cannot say whether another computer saved a newer handoff; the copied text is fine. "‹agent› is at work here now" is allowed, but two agents writing in one folder can overwrite each other. When another agent or a colleague saved in this project recently, a quiet line at the top says so (for example, *Codex on Studio Mac saved here 3 min ago* or *Ana’s Codex saved here 6 min ago*). It warns and never blocks, so you can still copy or open for any agent.

## How do I take a project to the cloud when I leave?

When you leave this computer (for example for the school pick-up), cloud agents (Claude, Antigravity, or both) can build on draft pull requests (proposed changes on GitHub) in your private personal repository while another agent checks them (the other lab, or a fresh session of the same lab when only one works in the project) and GitHub rings your phone. The Curator writes nothing to GitHub and never starts an agent; it copies the words and checks GitHub for you. Same in Simple and Pro, and also in a project without a plan.

1. Open the project's page in **Agents' brain** and press **Take it to the cloud** beside **Continue…**. You see *"Copied. Paste it to ‹agent› to start."* (your planning or last agent, else *your agent*). The copied text lists under *Cloud agents allowed* only the labs working in this project (Claude Code or Claude app → Claude; Antigravity → Antigravity; none → Claude).
2. Paste those words into your planning agent (with several agent apps open, into each) and press Enter.
3. Wait 5 to 7 minutes. Your agent finishes quick work, pauses local work (a local commit on its branch, nothing pushed), and hangs each cloud-ready task on GitHub: branch `task/T-NNN`, order file `.curator/tickets/T-NNN.md` alone in its own commit, draft pull request, and lab label (`pass-claude` or `pass-antigravity`) last. A task goes to the cloud only if not begun (or finished and only needing its check), needs nothing on this computer (simulator, signed-in app, key, file outside git), all it builds on is merged or pushed, and touches no file of a paused or other cloud task (unknown files stay).
4. Unpause Claude's scheduled task (`claude.ai/code/routines`) and Antigravity's automation (**Remote Agents › Automations**), then press **Run now** in Claude.
5. Check the line under the project's name in The Curator. Once GitHub is checked and nothing is left outside the cloud, it ends with **"You can close this computer."**

**Likely problem:** the line says *"Claude says … To check it, The Curator needs a GitHub token that may read pull requests: Setup › GitHub access."* Add **Pull requests: Read-only** to your **Your code** token (next answer). If Home's cloud row or *"sent"* vanishes after an update, quit and reopen every agent app, update skills in Setup, and update The Curator on all computers.

## How do I set up cloud agents once?

You need a private repository under your personal GitHub account (not public, not an organisation), the GitHub phone app with `@mentions` on, and Claude or Antigravity set up. **One lab is enough**: then a fresh session of the same lab, which did not build the task, checks it. With both, each checks what the other built, which is the better check. You merge in both cases. Do only the steps of the labs you use.

1. **GitHub token right:** in **Setup › GitHub access**, find the **Your code** row for that repository owner and press **Replace…** → **Create the token on GitHub** (filled in with **Contents: Read-only** and **Pull requests: Read-only**), pick the repository, **Generate token**, copy, paste, **Save**. Or on GitHub open the existing fine-grained token, add **Pull requests: Read-only**, and press **Update** (nothing to paste). The Claude & ChatGPT token stays Contents only.
2. **Kit files (`docs/the-pass/`):** copy `ring.yml` to `.github/workflows/ring.yml` on `main`, commit, and push; run the `gh label create` loop once to create the `pass-*` labels (short tags on pull requests).
3. **Claude:** open `claude.ai/code/routines` → **New scheduled task**, apply settings and prompt from `desk.md`, leave **Paused**, and turn paid extra usage **off** in Claude plan settings.
4. **Antigravity:** open **Antigravity › Remote Agents › Automations → New**, apply settings and prompt from `look.md`, hang one small test draft pull request (`task/T-902` with `pass-antigravity`), switch it **on** (**Run Now** is grey while paused), press **Run Now** once while watching to save permissions (allow removing a label by hand if missing; verify it really wrote), then **pause** it until you leave, and turn paid extra usage **off** in plan settings.

**Likely problem:** your agent refuses to send tasks because `pass-` labels are missing — run the label loop from `docs/the-pass/README.md` once.

## What do the cloud lines on a project's page and Home mean?

The Curator asks GitHub (read-only `GET`) only while you look: when the project page opens, the window returns, or an agent reports — never on the 30-second refresh alone. A check lasts 10 minutes; after that, or on any doubt, it shows the agents' word and never *"You can close this computer."* Home repeats what agents reported until GitHub was looked at; then its row and its box *In the cloud* say what that look showed, the same as the project's page (a task merged, closed or finished there no longer counts as in the cloud). With Pro on it also has GitHub looked at when you open it or come back to it, for projects with a merge or work in the cloud.

| What you see | Meaning and what to do |
|---|---|
| *Claude says 2 tasks are in the cloud.* / *… were sent to the cloud.* / *…, 1 still here.* | Agents' word before GitHub is checked (or after 10 min). Return to the window to check GitHub. |
| *2 tasks in the cloud. You can close this computer.* / *2 tasks sent to the cloud. You can close this computer.* | Checked on GitHub, nothing left outside the cloud. Safe to close (*sent* means none claimed yet). |
| *1 task in the cloud, 1 still here.* / *…, 1 not taken yet.* / *…, 2 stopped.* / *…, 1 on another computer.* / *…, 1 finished.* / *…, 1 closed without a merge.* / *2 tasks finished in the cloud.* | Checked on GitHub; *"You can close this computer."* is withheld while anything stays here or untaken. *Not taken* = no claim after 10 min (Claude) or 75 min (Antigravity). *Stopped* = `pass-stop` is on a pull request. |
| *in the cloud · taken 19:44* / *sent 19:44* / *not taken yet* / *stopped* (task grey words on the project page) | Per-task place on GitHub. On Home the task stands in the box **In the cloud**, not again on its agent's card. |
| *1 task in the cloud waits for your answer.* / *2 tasks in the cloud, 1 waits for your answer.* · *in the cloud · waits for your answer* (task grey words) · *waits for your answer* (Home, box **In the cloud**) | A cloud agent asked a question; that task stands still until you answer. *"You can close this computer."* may follow: closing stops nothing here. |
| Home and project **Needs you**: *T-004 waits for your answer* (*tea-timer · since 21:10*, **Open #14**) | One row for each open question; the menu bar icon's corner dot lights. **Open** shows the pull request on GitHub: reply with a comment that begins with `Answer:`. Then the row is quiet (*Opened 5 min ago, waiting for your answer*) until a new question or 24 hours; it goes once The Curator sees the answer, or the task is merged, closed or brought back. **Not now**: 1 day, still counted. The question's text is only on GitHub. |
| Home and project **Needs you**: *T-004 was not checked* (*No check came for 3 hours: press Run now for your cloud agent, or look yourself and merge.*) · *T-004 was not taken* (*Its order was changed after it was sent … Ask your agent to send it again.*) | The first: finished, but nobody checked it; the next scheduled start takes it over by itself. The second: an `Answer:` does not help, the task must be sent again. Home: **Review…** opens the project. **Not now**: 1 day. |
| Home and project **Needs you**: *The cloud agents are stopped* (*The label pass-stop is on pull request #25. To let them go on, take it off on GitHub and press Run now.*) | One row for the whole project. Taking the label off wakes nobody: press **Run now** afterwards. |
| Home **Needs you**: *2 tasks are in the cloud* (*since 19:44*, **Bring it back**) | Reminder from agent reports, in GitHub's words after a look (*No task in the cloud, 6 closed without a merge*). **Not now** hides it 3 days (returns if count changes). |
| Project **Needs you**: *T-004 … was not sent* / *was not taken* / *main was changed without a pull request* | Failed send (stays here), untaken past wait time, or direct commit on `main`. Only **Not now** (back after 1 day). |

## How do I bring a project back, stop everything, and what are the limits?

**Phone rings and merging:** `ring.yml` mentions you for *Ready to merge*, a question, *Stands still* (no push for 3 hours, or no check at the second try), *Order does not match*, or *This check does not count*. These rings come from the **GitHub app**, and only when it is your turn. The **Claude app** can ring too; that does not mean it is your turn, and you can switch it off on the phone (the phone's Settings › Notifications › Claude; this also silences Claude's other notifications). Reply on the pull request beginning with `Answer:` to unblock it: Claude goes on by itself after about half a minute, Antigravity at its next hourly look (or press **Run Now**). While a question of Claude's is open, GitHub shows the pull request as ready and its **Merge** button is green although the task is not finished: merge only after *Ready to merge*. Cloud agents never merge; you merge on GitHub.

**Who checks a task:** never the agent that built it. With Claude and Antigravity in the project, the other lab checks. With one lab, a fresh session of that lab checks. Example: one Claude session builds *T-004 Price list* and ends; a second Claude session reads it and writes `Checked: <commit>` and, below it, `Checker: claude <8 letters>`. The builder has its own 8 letters in its claim; GitHub's bell compares them. If they are the same or missing, the phone rings with *This check does not count*: answer `Answer: Check again.`, or read the change yourself and merge. The checker repairs nothing; what is wrong goes back to the builder's lab and is checked again, and after the third failed check you are asked. If no check comes for 3 hours, the next scheduled start (Claude 23:00, 03:00, 06:00; Antigravity every hour) takes it over, so the same lab may then check although you have both. With only Claude, **Run now** starts a waiting check at once.

**Bring it back:** press **Bring it back** on the project page or Home (**Needs you**), paste *"Copied. Paste it to ‹agent›."* into your agent. It reports each task (merged, ready for your merge, built and waits for its check, still running — finishes there unless you say *"take it now"*, then it swaps to `pass-here` and `pass-moved` and checks `left/T-NNN-k` for anything the cloud agent could not add — or stands still), fetches results, and resumes paused tasks (stops and asks on changed files). Pause Claude's scheduled task and Antigravity's automation.

**The button** says **Bring it back** as soon as at least one task is out and none failed to send; a task paused here may still be here.

**Stop everything:** add label **`pass-stop`** to any open pull request on GitHub (not to an issue: neither the agents nor The Curator look there), then pause both schedules. To go on: take it off and press **Run now**.

**Not possible and limits:** The Curator never starts, stops, or sets up agents and writes nothing to GitHub; no public repositories, and a repository of an organisation is not supported yet (nothing rings, no `Answer:` counts; The Curator says so in the line); no Codex text yet; no new work beyond tasks named before leaving; closing the lid without a word leaves everything here; `main` is not locked on a free GitHub plan; order files stay on `main` after merge; task numbers are never reused. Line limits: *sent* is promised like *taken*; a question shows at the next look at GitHub, not at once (the phone rings at once); unpushed local commits are not checked; a local merge pushed to `main` shows as *main was changed without a pull request*; a project without a plan has no *still here* count.

**Not tried with real agents:** a real token with/without the new right, an overnight run with the computer closed, Claude's scheduled rounds, Antigravity alone, a check taken over after 3 hours, a third failed check, and Codex. (Tried on 1 January 2027 on a private test repository: both labs together, Claude alone, several tasks at once, a question and its answer, a changed order, `pass-stop`, and the two copied texts with a real agent.) Your agent cannot start a cloud agent: it names the page and the button. Claude signs what it writes on GitHub (*Generated by Claude Code*, sometimes with a link to the session that only you can open).

Full guide: https://github.com/talirezun/the-curator/blob/main/docs/user-guide-cloud.md

## What is All projects?

With Pro on, the first entry of **Agents' brain**. Projects with a plan: each open task is a line with four stops (Planned, Built, Checked, Merged), who does each and on which computer; a sign stands on it: filled violet an agent has it, violet edge it waits for an agent, amber it waits for you, green merged. Under a task's current stop: **in use now**, **started 35 min ago** (a reported agent, with a cloud sign in the cloud) or **no news for 2 hr**; **has room** on a task not started only from a fresh plan figure (cloud builder) or a free room dial (computer builder); **Continue…** holds the instruction. Six open tasks show, more only when more than six wait for the person. **Handed out / It came back. The plan still says To do.**: the planner reported the agent but did not change the plan yet. Signs glide from where you last saw them (**Show again** repeats). Projects without a plan: who had it last, the next step, last save. **Last sign of life**: when each agent last read or saved. A finished plan is one line with its last merge (when known); **All N** opens its lines; it stays 14 days.

## What are the first ten minutes, and "See that it works"?

While the brain is new, **Home** shows **Your first ten minutes**: your key (**Use this key**), one article (**Choose an article…**, then **Read it** with its price; into a new domain "My notes" if there is none), its pages appear, the first question (**Put it in the box**, **Ask**). **Not now** ends it for good on this computer. After you connect an agent, **See that it works** in Setup gives a sentence to paste; the line under it says waiting, connected with nothing read yet, just read a domain, or nothing came in 10 minutes. **Prepare the folder** (Setup, the project) adds the mark file and The Curator's section to the instruction file after a preview, with Undo for 30 days, never a commit.

## How do I read a project's page?

With Pro off: one page, top to bottom: **Needs you**; **Who builds what** (with a plan); **The last handoff** (**Read it all ›**, **All handoffs ›**); **What they know at the start** (Brief, Plan, documents, domains, **Add**); **Which agent can continue here ›** and **How much they read ›**. At the top: **Continue…**, **Setup for this project**, **···**.

With Pro on: three tabs, each with its state: **Handoffs** (with a plan **Tasks and handoffs**: who builds what, handoffs over time per agent and computer, **7 days, 30 days, All**, how it travels, the last handoff), **Agents** (which agent can continue on which computer), **What they read** (a coloured bar of the start with tokens, and the tiles). A project without a plan shows first the last handoff and which agents can continue as one picture.

**Refresh a document from GitHub or a folder** when it says it changed at the source: the **documents** tile, **Mirrored documents**, **Refresh**. No screen deletes a document.

## How do I start a project that my agents continue?

1. **Agents' brain** → **+ New project**. A project lives in a domain, so make one first if you have none. Type a name, **Create project**.
2. **Setup for this project** (top of its page) → **Set the folder**: the folder on this computer that holds the project's files.
3. Setup's card for agent instructions: **Update…**, read it, **Update**. It adds a short section to `CLAUDE.md` or `AGENTS.md` and a small file `.curator-project`. In a team's repository you can choose **Keep it on this computer only**.
4. Open the harness in that folder and say "continue". Then ask it to "save where we are".
5. The save appears under **The last handoff** on the project's page, and the harness says **Can continue**.

Optional: write the **Brief** (the tile under **What they know at the start**): what the project is, its rules, its settled decisions.

## How do I start a new project by talking to my agent?

Since version 4.26.0 (**Just talk**), you can start a new project by telling one connected agent harness (the app an AI agent runs in: Claude Code, the Claude app, Codex, Antigravity, or OpenCode) what you want in one sentence. Nothing is made until you press **Yes, start** in The Curator. This works on your computer only — Claude and ChatGPT on your phone or the web cannot send a start list.

1. Make sure at least one agent harness is connected in **Setup → Agents**.
2. In your agent chat, say what you want in one sentence (for example: *"Start a new project: a booking page for my yoga class."*). The agent asks at most two questions (what it is for, and whether it goes in a new brain or one you already have), sends a **start list**, tells you to press **Yes, start** in The Curator, and stops.
3. Open The Curator. On **Home**, under **Needs you**, press **Look** on *"‹project› waits for your yes"* (or open it from the project list in **Agents' brain**). Simple and Pro show the same page.
4. Read the three sections: **What gets made** (brain, project, folder, private repository if asked, which harnesses get connected, and *The usual instructions for agents, in the folder* with **Show**), **Who builds what** (who plans, who builds, who checks, the first tasks, and **You** for merge — one agent alone may plan and build, or up to 4 builders and 0 to 4 checkers), and **Left for you** (any sign-ins, plus the four things agents are told to ask you first: *Costs extra*, *Goes public*, *Merging*, *Someone new* — an agreement, not a lock).
5. If **Needs you** asks *"Choose the folder for your projects first."*, press **Choose folder…** and pick the parent folder for your code projects. The Curator creates the new folder inside it and remembers that parent folder for next time.
6. Press **Yes, start** at the bottom. The button stays pale for 2 seconds after the page opens so an accidental click cannot start it. Watch the live steps (**The folder**, **The brain** if new, **The project**, connections, **The instructions**, **Who builds what**).
7. When it says *Started at ‹time› on ‹computer›*, check **Needs you** at the top for any **Sign in to …** rows (**Show me**, sign in, press **Done**) or any harness Setup could not connect.
8. Go back to your agent and say **"continue"**. If that agent plans, it writes the first tasks (`merge: you` on every task — you always merge, never the agent unless you say otherwise in chat) and creates a **private** GitHub repository if the list asked for one. If another agent harness plans, open that one and say **"continue"** there.

A start list can put a project into a new brain or one you already have, never into a read-only Shared Brain copy or a brain started from your phone, and never overwrites an existing brain, project or folder. Update The Curator to 4.26.0 on all your computers: an older version does not know about start lists, and agents there are not told the rule that the planner never merges. Full guide: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#5j-just-talk-start-a-new-project-by-saying-it

## What if a start list changed, stopped halfway, or I want to undo it?

| Situation | What you see | What to do |
|---|---|---|
| Want something different before starting | **Waits for your yes** | Tell your agent what to change instead of pressing **Yes, start** |
| Agent changed the list after you opened it | **Changed after you looked**, changed lines marked **New**, **Yes, start** pale | Read the change, press **I have seen it**, wait 2 seconds, then press **Yes, start** |
| Drop a waiting list | **···** menu on the list | Press **Put away**. Nothing is made; the agent can send a new list. Waiting lists expire after one day (**Ended**) |
| Two lists for the same project | **Two lists for one project** (*Neither can start. Put one away.*) | Press **Put away** on one of them; the other can then start. At most 5 lists can wait at once |
| Run stopped mid-way | **Stopped halfway** (*Nothing goes on by itself.*); Home shows *"‹project› stopped halfway"* | Press **Finish** to run only the remaining steps, or **Undo** to take back what was made. Backup, the fast lane and phone copy hold back the half-made brain or project until you do; in a brain you already had, only that project waits |
| Undo a finished start | **Undo** on the list's page (available for 30 days on the computer that started it) | Press **Undo** and confirm. The start record and orchestration turn off, Setup's changes are undone (a harness this start connected is disconnected again, unless another project has used it since: then it stays connected, with the others of the same press; the confirmation names each), and an untouched brain or project that has not been backed up, sent by the fast lane or copied to your phone goes to the Trash. The code folder, any GitHub repository, and anything already backed up always stay |
| Started on two computers with two different lists | Conflict notice on the list's page | Neither list is in force. Press **Undo** on one computer, then choose who plans in Setup |

## How do I rename or delete a project?

Every project has a small **···** menu: at the right end of its row in **Agents' brain** (shown when you point at the row, always on the open project), beside its name on its page, and in the wide Setup's map.

**Rename:** **···** → **Rename…** → type the **New name** (small letters, digits and dashes; the line under it says "It will be called “…”" or "This is its name now.") → **Rename**. Its handoffs, documents and settings come along; an agent that still uses the old name opens it too; other computers get the new name with their next backup. The code folder may still say the old name: Setup shows "still says the old name · agents still find it" (an update) and changes it only when you press; one press updates CLAUDE.md, AGENTS.md and `.curator-project` together, then "has changes to commit" stays until git says they are committed and pushed.

**Delete:** **···** → **Delete…** → one card shows what goes to the Trash (brief, documents, handoffs) and what stays (your folder and your pages); open tasks are said → **Delete** or **Keep it**. Nothing is typed (since 4.26.0). One line then says "‹project› is in the Trash", with **Undo**. With Backup on, other computers follow at the next backup; an agent that saves there before that brings back that one handoff. The code folder is never touched: The Curator's section in CLAUDE.md / AGENTS.md and `.curator-project` stay there (remove them, or **Undo** in Setup › Recent changes while offered). Back: **Settings → Trash → Restore**, its code folder with it; a new project of the same name starts with no folder.

**New:** **Agents' brain** → **+ New project** → a name ("Will be created as “…”") → the domain is filled in and only says where it is stored ("Your agents can use other domains too.") → **Create project**.

Refusals: "This is the domain’s own project. It is renamed or deleted with its domain, in Your brain."; "This is a read-only copy of a Shared Brain, so its projects are not changed here."; "This domain already has a project called “…”" (choose another name). A live Team project keeps its name, and is left or stopped first in Setup → the project → **Work with other people**.

## My agent does not see the project, or does not save. What do I check?

Ask which agent harness, and whether the agent can name your domains ("What domains does my Curator have?").

| What you find | Cause | What to do |
|---|---|---|
| It knows nothing of The Curator | Not connected here, or not restarted | Setup, the harness's line: **Connect…** or **Reconnect…**; then quit and reopen the harness |
| It has old tools or old behaviour | It still runs the program from before an update | Quit and reopen the harness, not only its window |
| It sees your domains but not this project | It was opened in another folder, or the folder has no `.curator-project` | Say it: "Continue project NAME from The Curator". Then set the folder and the instructions in **Setup for this project** |
| It reads but never saves | Nothing can force an agent to save | Say "save where we are". Check in Setup that both skills and the instruction file are there. Some small models forget |
| It saved, but the other computer does not show it | The handoff has not travelled | **Back up now** on the computer that saved, then on this one; or keep the computers in step |
| "Saves under another name" | Two harnesses share one handoff | On the project page copy the fix message and paste it into that harness |
| An instruction file is missing on this computer | It travels by the project's own git | Commit and push there, `git pull` here |
| Antigravity says "models unavailable" | An old Curator section in `AGENTS.md` or `GEMINI.md` | Setup: **Update…** |

In a terminal, `my-curator doctor` prints what is connected here (only with the browser or developer install).

## What does "New agent instructions, only here" or "Not sent yet" mean?

The Curator writes its short section into a project's CLAUDE.md or AGENTS.md when you press Update in Setup, but it never commits or pushes. Since v4.26.0, for a project whose folder has a remote, a grey card in Setup says when your other computers don't have that change. Your agents work fine meanwhile: nothing counts it, and Home, the list of projects and the project's page do not mention it. While Setup is open, The Curator first asks the project's remote (GitHub, for example) and changes nothing in your folder:

- **New agent instructions, only here**: follow the steps below.
- **GitHub has a newer ‹project›**: another computer already sent a newer text. Copy that card's request; the agent brings the text in and keeps your own work.
- No card: nothing waits, or GitHub could not be asked without a question to you.

A Team project (**Not sent yet**) and a folder without a remote (**Not saved in git yet**) are not asked about. They need you, as before: an amber row on Home, a press beside the project in the list (**Send** or **Save**), a row on its page, and the card in Setup.

1. Open Setup and find the card, or press **Send** or **Save** beside the project where it stands.
2. Copy the request on the card and paste it into an agent that can use git, such as Claude Code.
3. The agent looks on GitHub first. If another of your computers already sent the same text, it only brings the folder up to date and commits nothing. If not, it commits only the files named and pushes only the branch you are on. Your other changes stay as they are, and it tells you they are there. It never pushes work of yours: if you have commits of your own that are not pushed, it commits the section, pushes nothing and tells you (the section goes along when you push). In any unusual state it stops and tells you why: GitHub went a different way, you have your own words in the same file, you staged another version of it, or a git hook of yours adds other files to the commit (it takes that commit back).
4. The card goes by itself when the work is done; where **Check again** stands, it checks at once. If something still waits, Setup names the project and the file.

Several projects at once: Setup → **What is left** has one request for all of them. The same change on two computers is normal: each computer writes the section itself, so use the request on each one. A folder whose branch has no branch of its own on GitHub is done once committed.

## Something is red or amber, or says "Needs you". What now?

| Mark | Meaning | What to do |
|---|---|---|
| Red, "An agent can't work" | The last connection failed | Press its button in Setup; the card says what was tried |
| Amber ◆, "Needs you" | A choice or a missing piece only you can settle | Press the row's one button (**Fix in Setup**, **Back up now**, **Review…**, **Read the task…**) |
| Amber chip "◆ Set folder ›", "◆ Update ›", "◆ Connect ›", "◆ Add skills ›" | The one look of every press that fixes or updates something (4.21.0); the word is the action | Press it: Setup opens at that step. An update drawn this way is still optional and never counted |
| Amber chip "◆ Send ›" or "◆ Save ›" beside a project | The Curator changed its short section in a Team project or a folder without a remote. It is not sent or saved in git yet | See "What does 'New agent instructions, only here' or 'Not sent yet' mean?" |
| "Update available" | It still works; a newer text or skill exists | Press it when you have time |
| Grey, an empty ring: "Not set up", "Not yet", "Not checked here" (dashed), "Ready to start" | Not yet, or cannot be told from here; never "do this" | Nothing, unless you want to work there |
| A red banner "can't read its settings file" | A damaged settings file | Its own answer below |
| An error with a code | | The error file |

**"The code folder of project ‹project› exists twice"**: see "What does 'The code folder of project X exists twice' mean?".

**Home** lists everything that needs you, one row each, including an agent's question from another computer and a model that is gone or gets dearer (**Choose a model** / **Look at it**). Every warning offers its fix first and beside it a **Not now** button: on **Home** (Simple and Pro alike), press the clock button beside a closed row's fix (or open the row to press **Not now** beside the fix; **back tomorrow** for what is serious — a failed backup, a refused key, a password in the backup, an agent that can't work or waits for your answer, a model that costs more — and **back in 3 days** for the rest); put-off rows sit under **Put off** inside the fold line under the card with **Show again** (serious ones stay in the number in **Needs you**, on the rail and in the menu bar, and a red one keeps a red mark on the fold line). On other pages, **Not now** sits beside the fix and leaves a small line **◆ 1 snoozed on this computer only · back tomorrow** with **Show** to bring it back at once. Any put-off warning also comes back early when it changes or gets worse. **Not now** never means yes: nothing starts, nothing is spent; Setup and unread-error lines have no **Not now** yet. **OK** stands on what happened once (a handoff that lost words, a press that did not work): gone for good, shown again if it happens again. Both hold on this computer only, also after a restart. **Settings → General → Run the check** is free and shows every failed check. When you ask for help, send the exact words and the code, never a key or token.

## What do the states of an agent harness on a project mean?

**Can continue**: everything is in place and it has read or saved the project from this computer. **Ready to start**: connected, nothing to fix, not used on this project here yet; say "continue" in it. **Needs you**: a piece is missing here. **Not connected**: it cannot reach The Curator from this computer; press the word and Setup opens at its Connect step. **Not on this project**: it never saved the project anywhere; quiet. **Not connected here · removed from this computer**: you removed it; quiet. **1 of 2 skills**: press **Add…** in Setup. **Update available**: it still works. **Connected · entry not found**: it works, but its settings entry is not where The Curator looks. Home's "in use now" means it asked The Curator in the last 10 minutes, "open now" that its connection is open. Another computer is always shown "as of its backup".

## How do I go back, undo something, or remove The Curator?

| You want to | Do this |
|---|---|
| Undo a change Setup made | **Undo** on its line, or Setup → **Recent changes** (the foot of the panel), for 30 days, on the computer that made it |
| Disconnect one agent harness | Setup → its line under **Agents** → **Remove from this computer…** → **Remove** (or **Keep it**). Only The Curator's entry and skills come out; your files stay. The Claude app must be quit first; its uploaded skills you remove in the Claude app. For Cursor and other custom ones delete the `my-curator` entry in their MCP settings |
| Undo a Health repair or merge | The domain's **Health** tab → **Recent changes** → **Undo**, 30 days |
| Get a deleted domain, project, handoffs, idea from your phone or conversation back | **Undo** in the line after the delete, or later **Settings → Trash → Restore** |
| Undo adding a source | There is no button; only GitHub's history through Backup |
| Stop Backup | **Backup** → **···** → **Disconnect…**; files on both sides stay |
| Leave a Team project or Shared Brain | Their own answers |
| Go back to an older version | No button for it. The apps: install an older version from the releases page the way you installed the first one. Your notes, keys and settings are outside the app and stay. The browser install: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#going-back-to-an-earlier-version |
| Uninstall the Windows app | **Settings → Apps → Installed apps → The Curator → Uninstall**. Your data stays in `%LOCALAPPDATA%\TheCurator\App`; delete that folder only if you want the data gone too |
| Uninstall the Mac app | First remove it from your agent harnesses in Setup, quit it, then drag The Curator from Applications to the Trash. Your data stays in `~/Library/Application Support/The Curator/` |
| Uninstall the browser install | Copy `the-curator/domains` somewhere safe first: it is your knowledge. Then delete the `the-curator` folder and the icons |

Your pages are plain Markdown files, so you can open them in any editor with or without The Curator.

## How do I replace, test or remove an API key?

**Settings → AI model & keys**: each provider has one row with **Connected** or **Not connected** and the key's last four characters. **Change** opens the field; in it are **Save**, **Disconnect** (removes the key) and, for OpenRouter, **Test this key** (free). The browser install also reads a key from a `.env` file; a key saved in Settings wins. A key that is set only in your terminal (or Windows user variables) is not used any more: the app asks you to add it once. Local models (Ollama, LM Studio, llama.cpp) are not supported yet.

## Which model builds my wiki, and how do I change it?

**Settings › AI model & keys** has two lines: **Building your wiki** and **Answering in Ask**, each with the model and one price ("up to 5 ¢" an article or an answer; an estimate from your largest domain, high end, rounded up).

1. Press **Change**: a list opens with two or three good choices.
2. Press a model. Done.
3. **More models** shows the rest with a search; "Not tested" may answer in Ask but must pass a test before it builds (**Test**, OpenRouter only, nine plans, nothing written, price on the button).

The same list opens in Ask (**Options › Model**) and on Add (**Change**). Left out: free models, hosts that keep your text, models ending soon, older than a year, too small or failed; typing the name says why. A price above what you agreed to waits for your press. A gone model: cheaper or equal successor is taken and said; dearer asks first. Somebody with only an Anthropic key starts with Haiku 5.5. **Let The Curator choose** undoes your choice. **Spending** limits the paid duplicate search.

**Models we tested** (short test of 23 December 2026: nine plans, three articles with 49 facts, twenty questions). They may build: Gemini 3.8 Flash (47 of 49 facts), Flash Lite 3.5 (37), Haiku 5.5 (49, tested through OpenRouter), Solar Pro 4 (49), Solar Mini 4.5 (49), Qwen4 35B A3B (49), GLM 5.3 Flash (49), Mistral 5 Flash (49), Nemotron 3.5 Super VL (47). Hy4 Flash may only answer in Ask: three of its nine plans could not be used. All ten answered all twenty questions right. It is a pass, not a ranking. In the harder test of 7 November 2026 (six articles, 3,407 pages) Haiku 5.5 kept 88 of 100 facts and Flash Lite 3.5 kept 39.

## How is Claude Haiku 5.5 priced, and which Anthropic models are offered?

The low rate holds for any call whose prompt is up to 100,000 tokens; a longer prompt pays five times as much on every token of that call (prices: overview file). A question in Ask stays far below the line; the first call of adding a source to a large wiki does not. The Curator charges each call at its own rate and estimates with the higher one where a call could cross. On a 3,300-page wiki it cost under half of Haiku 4.5 per add. The Anthropic default stays Haiku 4.5. Offered: Haiku 5.5 and 4.5, Sonnet 5.5 and 5, Opus 5.5 and 5. A saved pick of a retired model moves forward to the newest of its family, with a one-time note.

## How do I start and quit the app?

| Install | Start | Closing the window or tab | Quit |
|---|---|---|---|
| Mac app | Applications or the Dock | Hides it; work goes on | Command-Q, or Dock icon → **Quit** |
| Windows app | Start menu or Desktop | Quits; with the tray icon on it hides to the tray | **File → Exit**, or **Quit The Curator** in the tray |
| Browser install | **The Curator** icon, or `node src/server.js`, then http://localhost:3333 | Keeps running | Mac: Dock icon → **Quit**. Windows: **Stop The Curator**. Terminal: Ctrl+C |

The two apps ask "Quit now?" while a source is being added; **Keep working** is the safe answer. The browser install does not ask, so do not stop it during an add. "The Curator is already running" means a window is open: look in your other Spaces, the Dock or the tray. A banner "Another Curator is running over this same knowledge folder" names it by what it is (the Windows app, the Mac app, the Linux app, an installed app or a terminal checkout) and its port; The Curator first checks that port answers as a Curator, so a leftover note from a closed copy gives no banner.

## How do I update to a new version?

**Settings → General → Software update → Check for updates**, then **Download and install**, then **Restart and finish**. The Mac app has the same in its menu (**The Curator → Check for Updates…**), the Windows app under **Help**. Your pages, keys and Backup stay, and there is no new security warning. Afterwards quit and reopen your agent harnesses, because they still run the old copy.

- **Mac app:** if a check or download fails, it says why and your current copy keeps working. "The release list did not arrive in full" means a slow connection: try again.
- **Windows app:** if the Claude app is connected, the update stops before changing anything: wait until no agent is saving, then **Close the connection and update**, or quit the Claude app and press **Restart and finish** again. If an update does not finish, run the downloaded installer again; the log is `%LOCALAPPDATA%\TheCurator\logs\update-install.log`.
- **Browser install:** the same page replaces the program files and restarts. In a terminal: `git pull && npm install` in the `the-curator` folder, then restart.
- **No install button:** an old Mac app without the updater (use the download link), a local build newer than the published one, or an update error that the page names.

## How do I find my way around the app?

A narrow rail on the left, a side panel, then the page. Under 800 px wide the panel folds behind **Sidebar**.

| Rail item | What it is for |
|---|---|
| Home | **Needs you** (red, then amber; compact card with in-place fold), a box to ask your brain, **Carry on**. With Pro on: the work of all agents over time |
| Your brain | Your domains: pages, health, adding sources |
| Team's brain | Your Shared Brains and what waits to be sent or fetched |
| Agents' brain | Your projects, one page each |
| Bottom | **Setup**, **Backup**, the **Pro** switch, light or dark, **Settings** |

Home has a box to ask in and **Add a source**; **Add**, **Pages** and **Health** are the tabs of a domain. A page opens beside or over the list; close it with Escape. "1 newer handoff waiting on GitHub" means **Back up now** brings it in.

## What is Pro mode? I can't find a control the guide describes

**Pro** is one switch at the bottom of the rail. It shows how everything is connected and what is happening, in pictures you can press. Off (the default) the pages are calm. On: **Home** shows all your agents (next answers), **Agents' brain** opens on **All projects**, a project has three tabs, and in **Ask** the model, length and project stand in the question box, with the model and time under each answer and the running thoughts while you wait; the kind colour on each cited page and the domain and age under each conversation; in **Your brain** the source written last under each domain; in **Team's brain** **Who wrote it** is a table with **Sends** and **First sent**. A warning, a cost, a refusal and a result are there with Pro on and off. Free, saved on this computer. Rarer things are in closed folds or behind **›**. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#7c-simple-and-pro

## What is on Home?

1. **Needs you** first: **An agent can't work** (red), then **Needs you** (amber). One button per row. An agent's question is shown in its own words; **Review…** opens the project at that task. When saves from **Claude & ChatGPT** wait on your server, arrive after **Back up now**, or include a plan you have not read yet, Home shows rows with **Back up now**, **Open Backup**, **Look**, **Orchestrate it**, **Open project** or **Review…** (see curator-phone-saving.md).
2. **Ask your brain**: choose the domain, type, press **Ask** (Cmd or Ctrl + Enter). The price is on the button. It starts a new conversation in Ask. **Add a source** opens that domain's Add tab. The box appears once there is an API key and a domain.
3. **Carry on**: the last conversation, the last project, the last source added.
4. **Simple and Pro share the same compact Needs you card**: three rows at rest (plus every red, refused, failed-backup, cost and Send row; in Simple also what stopped, such as the exchange with a team, the handoffs between your computers or a start halfway), a clock button to put a row off, and one fold line under the card for extra needs, **When you have time** and **Put off** (with **Show again**). The last line shows your backup's state (such as *backed up 12 min ago*, *N changes not backed up*, *backup failed · Open Backup*, *automatic backup paused*, or *only on this computer · Back up…*) beside where your knowledge lives. When something could not be read, Home names it with **Check again** and never says that nothing needs you.

## How do I read an older handoff? (4.24.1)

1. Open the project and press **All handoffs ›** (with Pro on, a circle in **Handoffs, last 7 days** or a bar on Home also opens it).
2. Press a day at the top (**7 days**, **30 days** or **All** beside them). Pink: the text is here. Grey: only the headline was kept.
3. Press a handoff at the left; its text stands at the right.
4. Or type a word in **Search all handoffs**: it searches every headline and every text that is here, over all days.

Keys: the up and down arrows go to another handoff, left and right to another day, / to the search, Esc back. **from your backup** means the text was found in Backup's history on this computer. Handoffs saved with 4.24.1 or later are all kept in full, one readable file per day in the project's folder `handoffs`; **Show in Finder** at the foot opens it (Windows: **Show in Explorer**; on Linux the foot names the folder instead), and that is where you delete what you no longer need. The switch: **Settings › General › Keep every handoff in full** (**Keep all**, or **Latest only**: only an agent's last two stay in full). For older ones without Backup, only the latest two texts of each agent on each computer are there.

## What does Pro's Home show?

Top to bottom: one sentence on who is working (with **Ask**, **Map** and **Add a source** at the top); **Who is working where**; **Handoffs** (three projects at rest, plus a day line below) paired with **Needs you** at the right (first on the page in a narrow window); **How your knowledge moves** (agents, your folder, GitHub, other computers, phone). What moved since you last looked is shown as small dots on projects and tasks and a **you stopped here** bookmark on the day line (there is no separate five-line list or legend under the picture any more).

- **Who is working where:** lines join each agent on this computer to **The Curator**, **The Curator** to **Your backup** and any team, and **Your backup** to your other computers and **Claude & ChatGPT**, or from **The Curator** straight to **In the cloud** with one computer and no backup (cloud icon, never counted as a computer; it stands when set up, and also while an idea or a save from the phone is there; handoffs shown as *Claude · in the cloud*). **Your backup** shows its state sign and words first (such as *All backed up*, *N changes waiting*, *Backup failed*, *Handoffs stopped*, or the live step while backing up; never *All backed up* when anything waits, is held back, cannot be checked, a try failed, automatic backup is paused, or handoffs stopped), two short lines under it, **Back up now** when a backup can answer it, a plain **Keep computers in step…** link when offered, and the repository and handoff details on hover/focus (or ⓘ). If the phone copy failed, the card also says *phone copy failed* beside *All backed up*, and the Backup page says why. A dashed line is not set up on this computer. A sign travels along a line only when a new reading reports a real event: `?` then a page when an agent asks, a handoff sign when it saves, a task number when a task moves, a handoff or phone sign when news arrives from elsewhere, and a moving sign on the backup line while a backup runs. Point at any place (or focus it with Tab): its lines light up and one line at the foot says what travels there and what a press opens. On this computer, pointing at an agent row or focusing it with the keyboard also opens a small panel beside the row with its 24-hour call bars (for example, *asked 14× in 24 h*, heard by a screen reader as *asked 14 times in 24 hours*). Press an agent for its project, a computer for Backup's Connection.
- **Quiet agents:** when an agent has a task in progress and The Curator has heard nothing from it for 2 hours, its row turns grey with a dashed border and reads *no news for ‹age›* (pointing says it may still be coding). On another computer (or a colleague's), it turns grey only when that computer itself was heard from within the last 2 hours and the agent's save is at least 2 hours older. Example: Studio Mac backed up 10 min ago, Codex has not saved on T-012 for 3 hr, so Codex reads *no news for 3 hr*.
- **In the cloud, computer dial, and Left of each plan (only when an agent reported a cloud worker or a plan):**
  - **In the cloud:** the leading agent reports its cloud workers to The Curator (its own row shows small letter tiles such as *leads AG CC*); The Curator starts no agent and asks no vendor. Rows show *started 35 min ago* (hover adds *last heard …*), *back 10 min ago, to check*, or *no news for 2 hr* in grey (plus *failed*, *stopped*, *‹task› merged*, *not known*). Up to 5 rows appear, then one `+N more` line. A helper that failed on a computer stands under its leading agent there (*Antigravity T-019 · failed 5 min ago*) until that agent's next handoff, at most a day. Agents nobody reported are not there. Example: Claude Code reports two cloud helpers, showing *T-019 · started 35 min ago* and *T-018 · back 10 min ago, to check*.
  - **The dial:** in each computer's header, showing room for heavy work (never amber) with three words: **free for heavy work**, **busy**, and **full** (or *not known now*), with load, cores, free memory and age on hover. Example: a busy Mac mini shows *full · load 9.4 of 10 cores · 1.2 GB free · 1 min ago*.
  - **Where In the cloud stands:** with one computer, on the right beside it (after **Your backup** when there is one); with another computer or a colleague, under this computer. A task that is out stands only in that box; the agent's card shows the task's project and its last save, and a press on it still opens the task.
  - **Left of each plan:** at the foot of **Who is working where**, showing what each app showed its agent (*5 h* and *week* fill bars for what is left of each plan, with time or *as of HH:MM*, or `?` and *not known* if unreported or past reset; up to 4 plans with `+N more`). The Curator asks no vendor. **Most room now:** names the leader only when at least two apps have fresh figures and one clearly has more room. Example: Claude at 40 % and Antigravity at 80 % shows *Most room now: Antigravity*.
- **Handoffs:** three projects stand in view at rest (in use now first, then newest handoff). The rest sit behind **`N more projects`** with their names; press it to unfold them (**Show fewer** to close). If a folded project gets a new handoff while you look, that line glows and names it. One line per project counts handoffs and plan saves apart (*changed hands* means two saves of a project after each other by another agent or on another computer). **Day** shows the 24 hours of one day; **Week** and **Month** have one box per day (a bar per two hours in Week, one bar per day in Month; stronger colour means 1 to 8+ handoffs, or 1 to 20+ in Month; an edge-only bar is a plan save alone; in a narrow window Month omits some day numbers, while every day still has its box to press). Point at a bar (the nearest answers) for when, how many, agent, computer, model and newest headlines; press it to open those handoffs over Home, **×** brings you back. Letters over a bar (*CA*, *AG*, *CA→AG* for two changes within a few hours in Week; same letters again further on usually mean another computer; letters without room drop and the newest stay) show where work changed hands; pointing always names agent and computer. Under a bar, a green check mark means a task was merged or done and an amber diamond that an agent was blocked and asked (from a plan only). At the end of a line (under it when narrow) stand the next step from the last handoff (point to read all), **Continue…**, **Open ›**, and **in use now** under an active project's name. **All agents** and **All computers** filter when there is more than one (while one is chosen, *changed hands* is not said). Inside the fold, **… projects without a handoff this week ›** opens All projects.
- **The day line, dots and bookmark:** under the handoffs card, one line shows the chosen day (**Today**, **Yesterday** or the weekday, with **‹** and **›** up to 30 days; press a day's name or its box beside a bar to pick it) as up to 7 project signs, oldest left, newest right (plus **`+N` earlier** when more saved). Point at a sign for its headlines; press a sign to unfold that project's telling headlines below, or press **`All N`** for every project of that day: for each project its last handoff, those that changed a task, and the last one before a longer pause (three together; press one to read it, **All … of the day ›** for the rest, the project name for the project). A newly arrived handoff glides into place on the right. A small dot marks projects (including folded ones) and tasks that moved since you last looked, and a **you stopped here** bookmark sits before the first sign saved after your last visit. Looking away for under a minute keeps the dots and bookmark; leaving for a minute or more moves the mark on your return so earlier dots and the old bookmark go. Example: you leave at 14:00 and return at 16:30 to see dots on newer projects and *you stopped here* before the 14:15 sign.
- **Needs you (in Pro):** three rows at rest, ordered red (**An agent can't work**), refused GitHub tokens, a failed backup, agent questions, merges, colleague tasks, then the rest. Some rows never fold, however many stand before them: every red row, every refused-token row, a failed backup, every row with a price or cost (a model that is gone or costs more), and every **Send** row (plus one question when three or more urgent rows stand on top). Press a row's sentence to unfold its full text. Numbers, prices, what a send shares, a cost and a refusal are never hidden behind a press.
  - **Merge rows:** each merge task has its own row showing its check: *‹agent› checked it: passed*, *not checked*, *changed since the check*, or *‹agent› asks for changes*. Passed means an agent approved it, not that it is right. Press **Review…** to open the task. If GitHub reports a conflict, the row reads *‹task› clashes with main* (the branch the pull request goes into, by its own name; *GitHub cannot merge it*) with **Open the project**. Pro's Home asks GitHub about open merge pull requests (up to 5 projects) once when Home opens and once when you return to the window, never in the background. Example: *T-014 waits for your merge* with *Claude checked it: passed* and **Review…** changes to *T-014 clashes with main* with **Open the project** if `main` moved. After you press **Open #n**, the row stays, grey and not counted (*Opened 2 min ago, waiting for your merge*), and the icon's dot goes out. It asks again on news (new commits, a clash, a new review report, closed without a merge) or after 24 hours. A clash, a closed pull request, or one The Curator cannot see on GitHub never turns calm. "Opened" is remembered on this computer only.
  - **A colleague's task:** in a Team project, a task a colleague asks you to do or review has its own row with a person icon, ordered after merges, with **Read the task…** to accept or decline (agents do nothing until you accept). Example: *Ana asks you to do T-009 …* with **Read the task…**.
  - One line under the needs counts any extra needs, **When you have time** items and **Put off** items, and unfolds them right inside the card. Press the clock button beside a closed row's fix, or open the row and press **Not now**, to put it off (tomorrow for serious ones, 3 days for the rest); open the fold line to find **Put off** and **Show again**. Putting a serious one off keeps its number in **Needs you**, on the rail and in the menu bar (and a red mark on the fold line if it is red), and it returns tomorrow or sooner if something changes.

Nothing moves on the first paint, in a hidden window, or with "reduce motion". It cannot show agents that do not save, or another computer's saves before its backup arrives.

## Where did it go? (changes in 4.24.0)

| Before | Now |
|---|---|
| Home's "Who is working where", its map (gone in 4.23) | Pro's Home, live |
| Handoffs time line, "How it travels" | Pro, a project's **Handoffs** tab |
| Which agent can continue, How much they read | Pro, a project's **Agents** and **What they read** tabs |
| Copy "continue" | **Continue…** |
| Settings, Knowledge folder | **Setup**, **Start** |
| "All models and spending limits" | **Change**, **More models**; and **Spending** |
| "Pages chosen by" | Gone: the app chooses |
| "Not committed yet", "Not pushed yet" | **Not sent yet** |
| Run system check | **Settings**, **General**, **Run the check** |

## What do the small dots and bars on a row mean?

A coloured **identity dot** says which domain; its colour never changes. A clock with words says how recent. A bar shows a size against a named total. The state marks are one table everywhere, always with a word beside them: a filled green tick = it holds; amber ◆ (and every amber action chip such as "◆ Update ›") = something you can do; an empty grey ring = not yet; a dashed or ? ring = cannot be told from here; a red cross = failed; a turning arc = working; a small dot = there, nothing wrong.

## What is on a domain's page?

At the top: the domain's colour dot and name, **one state line** such as "312 pages from 53 sources · last added 2 days ago" with a health mark (**◆ 3 choices wait** in amber, **○ 2 free repairs** in grey, **Healthy** with a tick, or **○ Health not checked yet**; ◆ counts choices everywhere, never every open issue), then **Goes to**: one link per Shared Brain the domain sends to (with "◆ 23 pages to send") and its projects. A read-only copy says **Comes from** its Shared Brain. Buttons: **Ask ‹domain›** and **···** with **Rename…**, **Projects…**, **New project…**, **Shared Brain…**, **Join a Shared Brain…**, **Start a new Shared Brain…** and **Delete…**. Tabs: **Add · Pages · Health**; **Pages** opens first, an empty domain opens on **Add**, and your last tab wins.

| Tab | What it shows |
|---|---|
| **Add** | The drop card, each staged file's price, one **Add N to the wiki** button with the total, Added recently. Before a file: "AI model: ‹model› · about $0.04–$0.07 for a typical article" with **Change**. Tokens and AI calls behind the ⓘ. Not on a read-only copy. |
| **Pages** | What it holds and Sources added per week (from the second week with one); **Rows** or **Table** (kept on this computer); search; filters All · Entities · Concepts · Summaries · Domain files (`CLAUDE.md`, `index.md`, `log.md`, originals, which are not backed up). Rows: kind tag, one figure, age. Table: path, links, size, **Columns**, **Wiki · Foundations · All** |
| **Health** | Health; the badge is the count from the last check. The eight checks are one line ("8 checks, 7 clear") |

Every row opens in the right-side reader; a Source's reader shows its original file (**Reveal in Finder**) or says it is not on this computer. On a large domain 150 rows are drawn at a time, with **Show more**.

## What is a domain, and how do I create one?

A domain is a focused knowledge silo: a dedicated wiki for one topic, with its own AI schema, pages, conversations and Obsidian graph cluster. Domains are siloed from each other by default.

Click **Your brain** in the rail; the panel lists your domains. **RO** marks a read-only Shared Brain copy, **◆ N** that N choices wait in Health. Above the list: **New domain**. With no domain yet the page shows three ways to begin: **New domain** (a new brain), **Use existing folder** (the brain is in a folder on this computer) and **Get it from GitHub** (it is backed up from another computer; this only downloads it, see "How do I set up a second computer?").

| Action | What happens |
|---|---|
| **New domain** | A **Name**, an optional **Description**, and a **Template**: **Generic** (the good default), **Tech**, **Business** or **Personal**. The template writes the domain's starting schema, which tells the AI how to categorise what you add; you can edit it later. Nothing is written until **Create domain**. |
| **Rename** | Changes the display name at once; pages, conversations and links are kept. A read-only Shared Brain cannot be renamed. |
| **Delete** | One card shows what goes to the Trash: pages, original files, conversations and its projects by name; a line says when original files are only on this computer. Press **Delete** or **Keep it**; nothing is typed (since 4.26.0). One line with **Undo** follows. The domain moves to The Curator's trash (`.curator-trash/domains/`), not erased: **Settings → Trash → Restore** brings it back (as `<name>-restored` if the name is taken); **Delete forever** there erases it after you type its name. The trash never backs up and never empties itself. With Backup connected, the deletion reaches GitHub and your other computers on the next Backup. |

If something else is writing to that domain (an add, a backup, an MCP write) you get "Not done — the server refused this." Wait and try again. Changes appear in the app and Obsidian at once. With Backup, run **Back up now** soon after a rename or delete.

## How do I point The Curator at wiki files I already have?

**Use existing folder** in **Your brain** while it has no domain, or **Change…** in **Setup › Start › Knowledge folder**. Both open a folder picker (on Linux via zenity, kdialog or yad). If it cannot open, paste the folder's full path into the field and press **Use this folder**.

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
| CSV | `.csv` | A sheet saved from a spreadsheet |

Other files: the app says what to do. Word or PowerPoint: save as PDF. Excel: save the sheet as CSV or PDF. A photo: copy the text out. A web page: print it to PDF. A file that is not really text (a Word file renamed `.txt`) is refused before anything is sent or charged.

PDF tables keep their columns (`Team | 12 | 500 | 650`; a raised footnote mark is written raised, `650¹`). Pages with no text (scans, pictures, blank pages) are named before the AI is called and again in the result. There is no OCR: run it first (macOS Preview → Tools, or `ocrmypdf`). A PDF with tables that an earlier version read can be read once more, with the cost shown first.

Save `.txt` and `.md` as UTF-8. A file in another encoding is still added, but letters such as č, ž, é become a replacement mark and the report names the file: re-save it as UTF-8 and add it again. UTF-16 with a byte-order mark is read correctly. The copy in `raw/` is kept exactly as uploaded.

## What is the full text of a source, and where does it go?

Since version 4.22.0 The Curator keeps the **whole text of every source you add**, beside its page, so Ask and your agents can also find a detail that no page says. It is one plain text file per source in the domain's `sources/` folder (a changed source replaces its text); Obsidian's graph, page lists and Health do not show it.

It **goes with Backup to your own private GitHub repository**. It never goes to a Shared Brain, a Team project or your phone. The original files (PDF and so on) stay on your computer.

Warn the person: every word of a document they add then stands in their private GitHub. Backup leaves out files named like a key file but does not read what is inside, so **do not add a document that holds a password or a key**.

Sources added before: open the domain's **Health** tab, press the row "134 sources have no full text kept · Keep…", leave out what you do not want, press **Keep the full text of 134 sources**. Free, no AI, undo for 30 days in **Recent changes** (GitHub's history keeps what Backup already sent). A source whose original is on another computer is done on that computer. Deleting a summary stops its text being used; deleting a domain takes the texts to the Trash with it. Full chapter: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#the-full-text-of-a-source

## How do I add a document?

1. Open **Your brain**, pick the destination domain, open its **Add** tab.
2. Drop one or more PDF, Markdown or text files on **"Drop sources here"**, or press **Choose files…**. **Remove** takes one out, **Clear** empties the list. Drop on the tab itself: a file dropped elsewhere on the page is refused.
3. Each file shows its own price (for example "≈ $0.020–$0.050"). Pricing is free: no AI call, nothing uploaded. A file already read says "$0 · no AI call".
4. Press **Add N to the wiki**, which carries the total, for example "Add 2 to the wiki ≈ $0.030–$0.080". It waits while a price is being worked out, so nothing is spent unpriced.
5. Progress runs in the file's row. Two or more files run as a batch; its spending cap and "re-read files already added" are under **Options**.
6. One line says what happened ("Added "On Computable Numbers": 9 new pages · 4 updated · 1 note."), and the run tops **Added recently**.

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
| Scanned, image-only PDFs | Will not work: run OCR first. Where only some pages are scans, the rest is read and those are named. |

A still percentage with a moving timer is normal (one AI request can take a while). A frozen timer for several minutes with no error is worth refreshing and retrying. A briefly overloaded provider shows amber: "Service busy — retrying in 9s… (attempt 2/3)".

## Is it safe to add the same file twice?

Yes. `report.pdf` always lands on `summaries/report.md`, and entity and concept pages are deduplicated, so a re-add merges. The Curator recognises the file under any name and says what a press would do before spending. A changed file, or one a different model has not read, gets a real reading that adds new pages and mostly-new sentences without changing what is written. An unchanged file on the same model has nothing to add: no button, no AI call, unless a gap remains (a stub page, no Key Takeaways), or it holds figures and was read before Key Facts existed (or is a PDF with tables read by an earlier version), which gets one more reading with the cost shown first.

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

Yes. A source whose value lies in specific data (pricing, a budget, a report, a contract, results, an architecture document, a spec, an API reference) gets a **Key Facts** section on its summary, after Key Takeaways, up to 40 bullets: each figure exactly as written, with unit, meaning, condition and period ("Q3 2025 revenue: €3.8M"). Endpoints, setting names, file names and versions stay letter for letter, in code style. Entity and concept pages keep their own figures, and Ask reads Key Facts when it picks pages, so it can answer and calculate from them. An ordinary article gets no Key Facts. A source with more than 40 table rows keeps a selection; the full tables stay in the original in `raw/`, and their text is kept in `sources/`.

Model choice matters: on one pricing document with 29 facts, Gemini 3.5 Flash Lite kept about 19 and Claude Haiku 5.5 about 26.

Nothing the AI planned is dropped silently: a page missing from its reply is asked for by itself (one small extra call, counted), at most 5 such calls a source, else saved as a marked stub (a placeholder); a page that was there before is never turned into one. See "What does pages not written mean?". Saving a chat with prices, dates or limits writes Key Facts too.

Figures compound: a later source (next year's report, a changelog) is shown what existing pages say now and adds each new or changed fact with its year or version and the earlier value ("As of v1.5: port 7113 (was 7103)"); the old line stays. On a product changelog the new value reached existing pages in 8 of 9 runs on Claude Haiku 5.5, for about $0.01 extra a follow-up. Limits: technical prose may not be recognised; large tables are summarised; Ask matches words exactly.

A domain's knowledge compounds and Ask answers across it; a project's Foundations are canonical text kept verbatim for agents. Both are valid, for different purposes.

## What does "35 pages not written" mean, and what does Write them do?

Since 4.22.0. The AI's replies for some pages could not be used, so they are placeholders and not counted as written. The source's row under **Added recently** has **Write them** (**Write it** for one) with its price. It asks the AI for those pages only, reading the original kept on this computer; no other page changes. It stops at 120% of the upper price shown, keeps what it got and says what was spent. If some still fail, the row says how many are left; another model may do better. The row stays until every page is written or deleted.

No button: the row says why. If the original is not on this computer or is another version, add the file again (same model: only the missing pages, price shown first; another model: a full new reading). A placeholder you have typed into is your page and is never changed.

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

Click a numbered page chip under an answer, or a row in a domain's **Pages**. The page opens in an overlay; close it with **Escape**, a click outside, or its cross. It shows the path, title, a type badge (`entity`, `concept`, `summary`), tags and the formatted body, then a **BACKLINKS** list: clicking one loads that page in the same overlay, so you can walk the graph. Links inside the body are not clickable in the reader yet; use backlinks or Obsidian.

A summary page names its original document, with size and **Reveal in Finder**. "The original file isn't on this computer" is normal on other computers, because sources are never backed up.

Every page is a plain markdown file, so you can open and edit it in Obsidian or any text editor.

## How do I Ask with my wiki?

Ask your pages a question; every answer shows the pages it cites and what it cost.

1. Press **Ask** on a domain's page, or type in the box on Home.
2. Pick the domain in the box under the question. Ask talks to one domain at a time.
3. **Options** (for everyone): model, answer length (Short, Balanced, Long), a project. What is not at its default stands on the button. Esc shuts it.
4. Type, then **Ask** (Command-Enter on a Mac, Control-Enter on Windows); the price is on the button. **Stop** ends a running answer.
5. Under an answer: numbered page chips (press one to open the page), a line when pages were left out for space, then **Copy**, **Ask again…**, **Show on the map**, **What it read ›** (how pages were chosen, what was read, model, time, tokens, cost) and the cost.

The list shows titles with the domain's colour; **···** beside the search field filters by domain or selects several. The line under the box appears only when something is in the way ("Add an API key to ask", or the model is not available).

The AI answers only from your wiki; on a topic you have not added it says so. A citation that resolves to no page is an **unverified mention**. A decision gets a recommendation up front, a list a de-duplicated list. "This answer was cut off" means the model hit its length limit; ask a narrower follow-up.

Ask does not send the whole wiki: within fixed budgets it reads up to 50 pages and 60,000 characters of page text, plus a catalogue of other titles up to 12,000 characters. When the budget left out a better-matching page, the answer says "A matching page did not fit this answer".

## What is new in version 4.27.0?

- **Take it to the cloud, bring it back:** one button beside **Continue…** on a project's page copies the words for your agent; cloud agents (Claude, Antigravity) go on with your tasks on your private GitHub while this computer is closed, and **Bring it back** fetches the work (see "How do I take a project to the cloud when I leave?").
- **One new right:** the **Your code** token needs **Pull requests: Read-only** for it. An older token keeps working for the rest, but then the page never says *"You can close this computer."*
- **Icon:** the small dot at the top right also lights when an agent in the cloud waits for your answer.
- **Who is working where (Pro):** with one computer the box **In the cloud** stands on its right; a task in the cloud stands only there; a card names the project of its task.
- **Lists stand still:** the project list of **Agents' brain** and **Needs you** on Home no longer change places while your pointer or keyboard is in them.
- **After the update:** update every computer, quit and reopen every agent app, update the skills in Setup (claude.ai: upload the `curator-continuity` zip again). Your server for Claude & ChatGPT did not change.

## What is new in version 4.26.2?

- **The menu bar icon is live:** the dot in the middle now lights within 1 to 2 seconds when an agent on this computer calls The Curator, and goes out 30 seconds after its last call (before: up to 30 seconds late and on for 10 minutes). Every agent counts, also a chat in the Claude app. See "What does the icon in the menu bar tell me?" below.
- **Your brain:** a press on a brain in the side list is no longer lost while the list is read again. Version 4.26.1 announced this but did not contain the repair.
- The two skills and your server for Claude & ChatGPT did not change. Some sentences about version 4.26.1 are more exact now (below).

## What is new in version 4.26.1?

- **Menu bar and tray icon:** four states, no movement, no number: empty ring (quiet), dot in the middle (an agent on this computer used The Curator), small dot at the top right (something needs you now), or both. In v4.26.1 the middle dot took up to 30 seconds to light and stayed on for 10 minutes; since v4.26.2 it lights within 1 to 2 seconds and goes out 30 seconds after the last call.
- **`CLAUDE.md` beside `AGENTS.md`:** when Claude Code or the Claude app is used on this computer (also when only installed, not connected), Setup also writes `@AGENTS.md` into `CLAUDE.md` where an `AGENTS.md` exists or another agent harness needs one; else `CLAUDE.md` holds the section itself (existing text is kept; if `AGENTS.md` cannot take the section, an existing `CLAUDE.md` gets it, or Setup asks first). If *CLAUDE.md is missing* still shows, open Setup → the project → agent instructions, preview and press **Update** (the all-projects press does not create a missing `CLAUDE.md`, it only updates an older Curator section in one that is there; **Undo** reverses it). Quiet projects (not in use on this computer) show amber *CLAUDE.md is missing* on their page and in Setup without counting on Home or in *N left*; agent harnesses under **Not used in this project** are left out.
- **Calm opened merges:** after **Open #‹n›**, a merge row stays grey, uncounted and with no dot (*Opened 2 min ago, waiting for your merge*) on this computer only, turning amber again on news (new commits, a clash, a new review report, closed without merge) or after 24 hours. Clashes, closed pull requests and merges The Curator cannot see on GitHub never turn calm.
- **Not now & duplicate folders:** **Not now** is a real button in the opened row and one press counts on Home, in the rail, on the project's page and in the menu bar or tray icon, for merges (also in All projects) and duplicate folders (older **Not now** entries on those come back once after updating). The duplicate-folder row now reads *The code folder of project ‹name› exists twice*, names both folders on Home and on the project's page (not in Setup's list) and clears when one folder is gone.
- **Small fixes:** version 4.26.1 announced that a press on Your brain's side list is no longer lost during a refresh, but the repair was not included; it comes with version 4.26.2. The skills and the phone server did not change.

## What is new in version 4.26.0?

- **Just talk:** start a new project by telling a connected agent what you want in one sentence; nothing is made until you press **Yes, start** in The Curator (see "How do I start a new project by talking to my agent?").
- **Home in Pro and Simple:** compact **Needs you** with a clock button to put warnings off and an in-place fold, **Your backup** card in **Who is working where** (and its state on Simple's foot line), **In the cloud**, computer room dials, **Left of each plan**, the day in one line with a **you stopped here** bookmark and dots (replacing the old "Since you last looked" list), and **All projects** with reported workers and real merge times.
- **One delete card & Trash:** deleting a domain, project, handoffs, an idea from your phone, or one or more conversations uses one card (**Delete** or **Keep it**, nothing typed) and moves it to **Settings → Trash** with **Undo**; typing a name stays only for **Delete forever** in Trash.
- **Warnings you can put off:** **Not now** (tomorrow for serious ones, 3 days for the rest) and **OK** for one-time notices, on this computer only.
- **An idea from your phone:** a note left from Claude or ChatGPT in a project you already have at home stands apart from handoffs until you give it to an agent or delete it (see `curator-phone-saving.md`).

## What is new in version 4.25.0?

- **Saving from Claude and ChatGPT on your phone or the web ("The cloud records"):** in **Setup → Claude & ChatGPT**, switch **May save** on for **Claude**, **ChatGPT** or both. They can then start new projects and brains, add pages to brains started from the phone or web, write or update plans for them, and leave notes in your projects. Saves wait on your own Cloudflare server until you press **Back up now** on your computer (automatic backup does not fetch them). Nothing changes if you do not switch saving on.
- **Update every computer first.** Never press **Remove…** at Claude & ChatGPT on a computer that still has v4.24.1: it takes the server away together with the saves that wait. After updating, press **Back up now** once.
- **Look:** open **Look** on Home, on a project page, or **Look at what came in** on Backup to review what came in from Claude & ChatGPT, read incoming plans (**I have read it**), bring back deleted pages, put a damaged save aside, or use the limited **Undo** on the newest page save of a brain.
- **Remove safety:** **Remove…** checks whether saves wait on your server before deleting it. Every step, screen message and limit is in the saving file (`curator-phone-saving.md`); removing the server is in `curator-phone-and-web.md`.

## What is new in version 4.24.1?

- **Map** on Home, on each domain and on each Shared Brain opens that brain's whole map at once; in Ask **Show the map** is back at the head of every conversation. See "What is the Map beside Ask" below.
- **Not used in this project**: an agent leaves one project's lists, pictures and needs (**···** beside the agent). See "How do I hide an agent I do not use in one project?".
- **The dot** on the menu bar or tray icon lights only for what waits for you now. See "How do I turn on the menu bar icon".
- **Setup › Start › API key** has **Open in Settings ›**, straight to your keys, and **‹ Back to Setup** returns.
- **All handoffs** (before: Every save): read older handoffs day by day, with a search; from now on every handoff is kept in full. See "How do I read an older handoff?".
- **The week on Pro's Home**: point at a bar to see who, where and what; press it to read those handoffs.
- **The Map's menus and buttons** were tidied; no function is gone.
- Update all your computers soon after each other, then quit every agent app once and open it again. An older version can bring back a handoff file you deleted or a word you blacked out, miss a new save in it, or lose one of two computers' **Not used in this project** changes. A password that was in a backup before you blacked it out must be changed where it is used.

## What is the Map beside Ask (Constellation)?

The Map is the 3D picture of your brain beside Ask, shipped in v4.14.0 as the Constellation release ("Map" on screen): it shows which pages an answer read and quoted and how they connect. **Show the map** at the head of every conversation (always in the same place, beside **Save**; **Hide the map** closes it) or **Show on the map** under an answer opens a 3D map beside the thread. **Map** on Home (in the ask box; with Pro on, at the top), on a domain's page beside **Ask ‹domain›**, or on a Shared Brain's page opens the whole map of that brain, large, free of cost; **Back to …**, with the name of the place it was opened from, returns (v4.24.1). *Add a source first* or *after the first Combine* on the button: there is no map yet; **Map is off**: it leads to the setting. On the map pages are dots, links are lines. The pages an answer read and quoted are lit and numbered with the same numbers as the page chips; the rest go faint, and earlier answers half-lit. The camera fits the answer once it settles; the answer's **This answer is on the map** button brings the camera back after you have moved the map. Scroll zooms, drag turns, and a dot's card has **Open** and a free **Ask about this page ›**. The question is the map's title; from the second answer on, pressing it lists the answers of the conversation, and **Back to latest** returns to the newest. **Connect two pages** opens a panel at the left with **From** and **To** (searchable page lists) and shows how the two link, step by step, free; ×, Esc in the panel or the button again goes back to the answer. **Select** (or Shift-drag) lassoes pages, and a card at the right adds more: the answer's pages, those read but not quoted, the pages they link to, or any page by a few words of its title; **Ask about 18 pages · ≈ $x** is the one priced button and reads only those pages, and a free line says what fits. **Layers** switch Summaries, Entities and Concepts; a switched-off type is faint, never removed, and Research, Everything or Custom sets them. The map follows the light or dark theme. **Save to wiki ▾**: Save to wiki (priced), Save this view and Copy as Markdown (free). When the layers are your own mix, **Back to Research** returns (before 4.22.0 it wrongly read Save to wiki). Behind an answer the rest of the brain stays faintly lit with its links, in both themes. A loop around dots too small to pick says "Zoom in to pick pages here". **Clear the map** clears the selection. Map on/off and layers are remembered on this computer; **Settings › General › Map beside Ask** is Auto · Full · Light · Off. When the map itself is slow at three moments at least 10 seconds apart, Auto steps down one level (a little less sharp, then Light, then a still drawing) and says "Running lighter on this computer"; a computer only busy with something else is not counted, and battery is no reason. After an hour the next opening tries one level higher; **Draw the full map** does it at once.

## Can Ask find an exact figure, date or name?

Yes, since 4.22.0. Besides choosing pages, Ask looks up the figures, dates, names and versions of the question **in the text of every page and in the kept full text of the sources**, and gives the lines to the answer word for word; a figure is never rewritten. Other forms count as the same: `1,000` `1.000` `1000`; `12%` `12 percent`; `2026-11-08` and `8 November 2026`; a plural. A detail found only in a source's kept text is said to come from the original. If a figure or name of the question stands nowhere, Ask says so.

Press a number in an answer or its page chip: the page opens **at that line**, marked (at its top when the sentence holds no figure, date or name).

Limits: it finds words and figures, not meaning; a question about pages selected on the Map reads only those; a very common figure such as `2025` finds lines only with other words of the question.

## How does Ask choose the pages it reads?

On a wiki too big for one answer, in two steps. Step 1: a planning model reads a short card of every page and picks the ones to read (chosen by the app; on OpenRouter your own Ask model). Step 2: those pages are read in order with a fair share of the budget each, and your chosen model writes the answer. Both calls are priced, shown as a range before you send. If planning fails, Ask falls back to keyword search and says "Pages were chosen by matching words".

"Latest" questions are dated by code: "my latest five articles" or "what did I write in October" takes the newest by publication date (or the day added), and "October" means the latest October on or before today.

For the most accurate answers, take one of the choices at the top of the list; their line says what each is good at. (Kimi K2 0905, recommended before, is no longer offered by OpenRouter; anyone who had picked it was moved to Solar Pro 4 and told once.) The default stays Flash Lite and never changes by itself. In the maintainer's test of 31 questions on a 3,500-page wiki, Gemini 3.7 Flash answered 23 fully, 8 partly and none wrong, about $0.03 and 24 seconds a question; light models got about 14 fully right.

## I picked a domain but the answer came from another one

The domain filter behind **···** above the list only filters the list; it never moves an open conversation. Where a question goes is decided by the composer's **Domain** picker (or **Ask** on a domain's page). Picking another domain while a conversation is open starts a fresh conversation there, because a conversation lives in one domain's folder. The head always names the conversation's domain: check it before you send.

## Settings says Flash Lite but Ask used another model

**Settings › AI model & keys › Ask** names the model a new conversation **starts on**, until you pick one in Ask's **Options**. That pick is remembered on this computer and Settings shows it ("your pick in Ask: Haiku 4.5"). A live fallback says "‹A› was not available — answered by ‹B›. You are billed for the model that answered." To go back, pick the start model again.

## How do I change the Ask model and answer length?

Press **Options** under the question box (with Pro on, they stand in the box). What is not at its default stands on the button.

| Control | What it does |
|---|---|
| **Length** | **Short** (the point and two or three key sources), **Balanced** (default), **Long** (more depth, never the whole domain). Remembered in this browser. |
| **Model** | The model that answers, one price per answer; the list is the one in Settings. **Try once** asks two models the same question. |
| **Project** | Adds a project's brief, latest handoff and Always-read documents to the reading, with its own budget. |

**Ask again…** (under every answer) asks the same question on a model you choose; both answers stay, each with its cost, and the composer's model is unchanged. The Ask lane is sealed off: add, Save to wiki and Health keep the Settings model.

## How do I add publication dates to my older summaries?

When a source states its date (a "Published:" line, Markdown frontmatter, or a byline), Add records it as `published:` on the summary; a month alone stays a month, and a date is never guessed. Older summaries may lack it: Health shows "N summaries state when they were published · Add…"; the drawer previews the dates and **Add N dates** writes them as one change you can undo in Recent changes for 30 days. Refused on a read-only copy.

## How do I find an old conversation?

Type in **Search conversations** beside the rail; it reads messages, not only titles. Escape clears it. A no-match that looks like a question offers **Ask this in a new conversation**, which moves your text into a new composer without sending. To delete one, press the row's trash icon; several: **···** beside the search field, then **Select**. Both open the one delete card (**Delete this conversation?** or **Delete ‹N› conversations?**) showing that pages saved from it stay: press **Delete** or **Keep it**, nothing typed. Deleted conversations go to the Trash (**Undo** in the line afterwards, or **Settings → Trash → Restore**); pages saved from them stay.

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
3. Open your knowledge folder (the one containing your domain folders; shown in **Setup › Start › Knowledge folder**, with **Copy**).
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

Each row's **›** opens the right-side drawer (each item has **Leave as is**). **Recent changes** (Undo) and **Left as is** (Bring back) are quiet rows at the end. A clean wiki reads "Nothing to look at · 8 checks · no AI". The eight checks are one line, "8 checks, 7 clear". Each button answers where you pressed it; a free repair runs without asking, anything that deletes a page asks first, and a failure stays on the row with **Try again**.

An AI action names the cost, shows a plan headed "Nothing is written yet." and writes only on **Add these links** or **Apply**. Without an API key the AI buttons stay visible and disabled. The first AI action names your provider and what leaves your computer.

**Compare all N** runs the whole domain as one job: it stops by itself at 120% of what you confirmed, keeps running if you leave, has **Pause**, **Resume** and **Stop**, and after a restart reads *Paused when The Curator closed*.

Run Health after a large batch or about monthly. A scan never touches sources or conversations. On a read-only Shared Brain no fix buttons appear: fix the personal domain you contribute from.

## What does the duplicate-page scan cost, and is it safe?

It finds pages the algorithm cannot (`rag` and `retrieval-augmented-generation`, `email` and `e-mail`). It is opt-in and cost-gated: nothing runs until you click and confirm. Typically $0.005 to $0.03 per run on Gemini Flash Lite; nothing left to check costs nothing.

Each run compares the next batch of pairs (500 by default) and remembers answers on that computer, so the next run moves on ("500 of 36,333 pairs compared"). A pair is compared again if a page's opening or the model changes. "Forget all comparisons" starts over (and costs again). Only "the same subject" counts as a match. On 100 real pairs, Gemini 2.5 Flash Lite missed 9 to 17 and Claude Haiku 5.5 missed 4. Two pages are compared only if their names share a word, look alike, are spelling variants or initials (`car` and `automobile` never are). After an add, "6 of 19 new pages have names close to other pages" means only that names look alike; those pairs go first next time.

**Review** opens the review desk: one pair at a time, side by side, with the app's fact about the names and the AI's reason quoted. **Merge into `<page>`** names the page that stays and deletes the other; it opens only after half of each page has been on screen for half a second. **Keep both** keeps the pair apart for good (with Undo); **Next**/**Previous** record nothing; **Keep this one instead** swaps which page stays; **Read full page**; **All N pairs**; **Done**. If a page changes while you read, the merge is refused. When pairs share pages the desk offers a family (*Family of 8 pages*): press the page that stays, then decide each other page one at a time ("The AI never compared these two pages." where true); **Keep all N apart** with Undo. Nothing merges in bulk, except the **Spelling variants** row's **Merge N**, which takes only high-confidence pairs whose names are the same word spelled differently.

**Settings → AI model & keys → Spending** sets the cost ceiling per scan. A scan over its ceiling refuses to start.

## Can I undo a health fix or a merge?

Yes, from **Health › Recent changes**, for 30 days. Before any Health write The Curator copies every page it will change; **Undo** puts every page back exactly, deleted pages included, or none. Limits: only on the computer that made the change; refused if any page changed since; add and Save to wiki are not covered; no undo over the MCP. For older changes, git history through Backup is the route.

A merge never loses text: the kept page is the base, bullets join same-named sections, and everything else the removed page had goes under `## Merged from <page>`, whole; tags are combined. Merges in old versions could lose the other page's prose; that is recoverable only from Backup's git history.

**Leave as is** on a row (or **Skip** on a duplicate pair) stops an issue appearing; **Bring back** from **Left as is (N)** reverses it. It lives in the wiki folder, so Backup carries it between computers.

## How do I back my wiki up to GitHub?

Backup keeps your knowledge folder in your own private GitHub repository. It is free and takes about three minutes, once.

1. **A private, empty repository.** On https://github.com/new choose a name and **Private**, tick nothing else (no README, .gitignore or license), **Create repository**, and copy its address.
2. **Connect.** In The Curator: **Backup** at the bottom of the rail → **Connect Backup…**. Setup opens beside the page.
   - **Your backup repository on GitHub**: paste the address.
   - Choose **Send this computer’s folder** (your first computer: this folder becomes the backup) or **Start from GitHub’s copy** (a computer that joins: the folder comes from the backup).
   - The token, in the same step: **Create the token on GitHub** (filled in: Contents: Read and write, one year), pick the backup repository under *Only select repositories*, **Generate token**, copy, paste. The Curator says what it opens (refusals: "How do I add or replace a GitHub token, step by step?").
   - Press **Connect Backup**. It worked when you see "Connected to your backup on GitHub."
3. Press **Back up now** when you start and when you stop working. It brings in what is new on GitHub, then sends what is new here.

**What Setup asks before anything is sent or replaced:**

| Setup says | Meaning | Choose |
|---|---|---|
| "Starting from GitHub’s copy would overwrite …" | Files here differ from GitHub's | **Merge — keep both** (deletes nothing here; files you deleted here may come back) or **Overwrite my local files** (what is here now can't be brought back) |
| "It can’t be connected that way" | GitHub already has files (a repository with history but no files is not refused: the folder is sent on top) | **Merge — keep both**: it combines both and sends the result to GitHub; if GitHub does not take it, Backup says Not backed up yet: press **Back up now** |
| "Before you connect" | Folders that are not domains would go up | **Connect**, or **Connect, and leave out** them |
| "This folder is already backed up" | Another copy of The Curator here backs up this folder to the same repository | **Connect**: joins that history, nothing changes |
| "Another copy of The Curator already backs up this folder" | …to another repository, often an older install | **Use that repository instead** or **Set that connection aside** (renamed, never deleted) |

**Most likely problems.** "Paste your backup repository’s address first." or "Paste a GitHub token first.": a field is empty. "Backup could not be connected. Nothing was changed.": read the sentence under it (error file). "Connected …, but not everything could be backed up": the Backup page names the files. Git missing on a Mac: run `xcode-select --install` in Terminal once. A failed connect leaves nothing behind.

**Automatic backup** (a row on the Backup page; per computer) sends every 15 minutes while the app is open. It only sends; **Back up now** also brings in.

**Backup asks before it deletes a lot** (more than 5 files, a whole domain, or at least 3 files over 10%): the line under the picture asks "Delete 34 pages from GitHub?", with **Cancel**, **Show the pages** and **Delete them**. Not intended? **Cancel** and check that the knowledge folder is the right one and complete. To keep pages another computer removed: Cancel, **···** → **Disconnect…**, connect again with **Merge — keep both**, then **Back up now**.

**Back up now** is grey while something else writes (*A source is being added. Back up now works again after it.*). To stop Backup: **···** → **Disconnect…**; your files and the repository stay.

## What does the Backup page show?

**Backup and your computers**: one picture (this computer, GitHub, then your other computers and Claude & ChatGPT) with one line under it that says where the backup stands. **1 to send ›** (or **N to bring in**) opens the changes panel: by domain and file, with **Send only** and **Get only**. **Back up now** stays at the top right; only after a failure (**Try again**) or a question does a button stand under the picture's line. "GitHub refused to take this backup" names the cause (a rule or check of the repository, a file too large, something like a key, a token that may not change workflow files): settle it on GitHub, then **Try again**. Press **Back up now** and the picture follows each step as it really happens; after about 8 seconds the line says what it waits for. **Your knowledge is backed up** comes as soon as GitHub has your notes; a copy for your phone is made after that, beside it, and if only that fails the backup stays green with a second line. When saves from **Claude & ChatGPT** wait on your server, Backup says so (*The automatic backup does not fetch them.*), **Back up now** brings them home, and the **Claude & ChatGPT** box in the picture has **Look at what came in** to open **Look** any time (see the Claude & ChatGPT file). A failure says why, with **Try again** or **Fix in Setup**. Lines to other computers never move; "up to 41 waiting" means changes that came to GitHub since that computer's last backup, and "1 newer handoff from it" one that computer saved that is not here yet. Rows below: the original files (○ Not in the backup · **See which files ›**), **Automatic backup** and **Connection**. An amber ◆ appears only when Backup needs you: changes older than 3 days, a failed backup, a secret in the repository, a folder with its own git history, or connected but never backed up. A grey number is only a count of waiting changes.

Each computer has a friendly name; change it with **Rename** in this computer's box. It travels with Back up now.

## What does "Another install already backs up this folder" mean?

Connect found a hidden `.knowledge-git` folder: another copy of The Curator backs up this folder to a different repository. **Use that repository instead** joins that history, files unchanged. **Set that connection aside…** renames the folder to `.knowledge-git-set-aside-<date>` (never deleted), then press Connect; to undo, disconnect and rename it back. It refuses while a backup, a git write or a page write runs.

## How do I set up a second computer?

The first computer must already use Backup and have pressed **Back up now**.

1. Install The Curator on the second computer. Click **Your brain** and press **Get it from GitHub** (it only downloads; or press **Get it from GitHub…** on Setup's **GitHub and your computers** page).
2. **Backup**: the address of the SAME repository and a GitHub token (tokens never travel; make a new one or use the same), **Connect Backup**. It starts from GitHub's copy; your domains and projects appear. Do not create a domain first.
3. It asks once "Keep your computers in step automatically?". **Keep them in step** brings handoffs and tasks to your other computers within about 2 minutes while The Curator is open on both. **Not now**: they travel with **Back up now** only. Change it later in Setup under **GitHub and your computers**. Do this on both computers.
4. **Agent harness**: connect each one here too; a connection never travels. Add your API key here too, unless you only use agents.
5. **Project folders**: get each project's code with its own git (`git clone` or `git pull`), then press **Use this folder** or choose it.

When it worked, Setup shows both computers, and an agent here that you tell "continue" names the newest handoff and the computer it came from.

| Most likely problem | What to do |
|---|---|
| An older handoff opens | **Back up now** on the first computer after its last save, then here |
| The push is refused, GitHub already has a wiki | Choose **Start from GitHub’s copy** or **Merge — keep both** |
| `CLAUDE.md`, `AGENTS.md` or `.curator-project` is missing here | They travel by the project's own git: commit and push there, `git pull` here |
| A harness has no Curator tools here | Connect it in Setup on this computer |
| The other computer shows old news | It sends only while The Curator is open there |

Keeping in step has been run between two real Macs, not on Windows or Linux.

## How does "Keep your computers in step" work, in plain words?

It is a postal service between your own computers. Switch it on once on each computer (Setup, **GitHub and your computers**); it then serves every project.

| Switch | Set | What it does |
|---|---|---|
| Keep your computers in step | Per computer | Carries handoffs and the plan, about 2 minutes |
| Orchestration | Per project | Adds one plan and task reports. Keeping in step works without it |
| Automatic backup | Per computer | Sends the knowledge folder every 15 minutes, brings nothing in |

- **Letterboxes.** In your private Backup repository each computer has its own branch, `curator-state/<computer>`, written only by that computer. Never merge them; ignore GitHub's yellow "Compare & pull request" bar for them.
- **Timing.** The app looks about every 90 seconds. An agent's save also sends at once. To receive, The Curator must be open.
- **In the letters.** `SPEC.md` (the plan), `current.md` (latest handoff), `previous.md` (one earlier handoff), `journal.jsonl` (one line per save), under `<domain>/state/<project>/<name the handoff is saved under>/<computer>/`. Not the brief, documents, wiki or the daily `handoffs/` files (those travel with **Back up now**), and not your code (your project's own git).
- **Whiteboard and diary.** The plan and the latest handoff are replaced; the history only grows. Agents read the latest ones and the last few history lines, never the daily files.
- **Three roles.** The MCP is the receptionist agents talk to (one call, `get_project_context`, joins this computer's files with what has arrived). The files are the filing cabinet. The app is the postman.
- **A new computer.** **Back up now** on it, then on the others.
- **Nobody is woken.** Say "continue".

## What is backed up, what travels by my project's git, and what stays on this computer?

| What | How it reaches your other computer | What you do |
|---|---|---|
| Wiki pages, Ask conversations, domain schemas, Health answers, and each project's brief, handoffs and foundations | Backup, through your private repository | **Back up now** before you start and after the agent's last save |
| The project's code, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.curator-project` | The project's own git | Commit and `git push`; `git pull` on the other computer |
| Each harness's connection, skills and hooks, API keys, GitHub tokens, the project's folder, app settings | Nothing: they stay here | Set them up once on each computer |
| Original source files (your PDFs and texts in `raw/`) | Nothing: they are NOT backed up | Keep your own copy of them |
| The full text kept from each source (`sources/`) | Backup, through your private repository | Nothing extra; do not add documents that hold passwords |

Files that look like secrets and folders with their own git history are left out; the Backup page names them. The optional fast lane ("kept in step") carries only handoffs and tasks, beside Backup. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#what-travels-between-your-computers-and-how

## What do I do when I switch computers?

**Before you start:** **Back up now**, then `git pull` in the project's folder. **When you stop:** let the agent save ("save where we are"), then **Back up now**, then commit and `git push` the code. On the other computer do the first line again and say "continue". The agent should name the computer the handoff came from.

If you worked on both without backing up, **Back up now** merges, usually cleanly, and since 4.20 never loses the newer text (next answer).

## Backup says it kept a copy of a file. What is a kept copy, and what do I do?

You changed the same part of one file on two computers before backing up. Backup keeps both: the other computer's text is in the file, and this computer's text is beside it as `<file>.kept-<this computer>-<time>`. The result of **Back up now** says so and names the file. The kept copy is not a page (not in the wiki, not in Obsidian's graph) and travels with the backup, so both computers have it. Backup never deletes a kept copy: if the same file conflicts again before you looked, a second copy is added beside the first, and the result says an earlier copy is still there. Delete each copy once you have taken what you need.

1. Open the file and its kept copy side by side (Obsidian or any text editor).
2. Put into the file what you want to keep.
3. Delete the kept copy.
4. **Back up now**.

What Backup settles by itself: a handoff keeps its later save whole; records (the adding record, the log, Health answers, project journals) keep both computers' entries; a file deleted on one computer and changed on the other stays with its change; a domain renamed on one computer takes the other's changes to the new place. If the same project was renamed to two different names on two computers, the backup stops and says what to do (rename it here to the other name, then **Back up now**). Kept copies exist since 4.20; before, GitHub's version of a part changed on both won. Since 4.25.0, after connecting with **Merge — keep both**, GitHub's text of a page Claude or ChatGPT had written into may lie beside yours as `<page>.kept-github-<time>`; the result says so.

A second kind of copy, since 4.22.0: a file Backup leaves out (originals in `raw/`, keys, your own ignore rules) that GitHub also holds with other content is kept beside GitHub's as `<file>.kept-here-<computer>-<time>`. It stays on this computer and is never sent; compare, keep one, delete the other. If the copy cannot be made, Backup stops before changing anything and names the file.

## Antigravity says "models unavailable" (HTTP 429, RESOURCE_EXHAUSTED) after I added The Curator's instructions. What do I do?

Update the Curator section in `AGENTS.md` or `GEMINI.md`: in Setup press **Update…** on that project. It is not a quota or billing problem. Antigravity puts those files into the model's instructions, and Google's service refused one sentence that The Curator's section had before version 4.16.0. The same section in `CLAUDE.md` is harmless.

## How do I replace the GitHub token Backup uses, or fix "GitHub rejected the token saved for Backup"?

The token expired or was deleted; nothing was lost. Press **Fix in Setup** under the message, or open **Setup → GitHub access**, row **Backup**, **Replace…**: **Create the token on GitHub**, pick the same repository, paste. The old token stays until GitHub has confirmed the new one; history and files stay. No need to disconnect. Do this on each computer that used the old token.

## What is Shared Brain, and how do I join or start one?

A Shared Brain (opt-in beta, in **Team's brain**) is one wiki a group builds together. You send AI-written summaries of one domain you choose, never your original files; an admin combines them; everyone gets a read-only copy. Solo users do not need it. For shared tasks use a Team project instead.

**Two things easy to confuse.** An **invite code** (starts with `sbi_`) comes from the admin, gives no access by itself and is safe to share in the group. A **GitHub token** is yours alone: make your own and give it to nobody.

**Which token:** the join step opens GitHub's form filled in (**Contents: Read and write** on that repository only). A guest in somebody's personal repository needs the older classic kind, which opens all their repositories: set an end date. See the GitHub tokens answer below.

**Join.** Accept GitHub's invitation. **Team's brain** → **Start or join** → **Join**, paste the invite code, **Continue to join**, paste your GitHub token, choose the domain you share, finish. A `shared-…` domain appears in **Your brain**, marked **RO** (read-only).

**Start one.** **Start or join** → **Start a new one** and follow the wizard: Setup, Your token, Invite, Domains, Save. Save the **admin code** when it is shown: it is shown once and cannot be reissued. Invite people on GitHub as well.

**Use it.** On its page: **Send** (the price is on the button, it asks first), **Get updates** (free), and for the admin **Combine what people sent** (free since 4.22.0: no AI is asked; where two people say different things the page shows both with who sent each and when, so update the app on every computer that combines) and **Invite someone**. Nothing arrives by itself: you see others' pages after the admin combined and you pressed Get updates. You cannot edit the read-only copy; change your own domain and send again.

| Problem | What to do |
|---|---|
| GitHub refuses the token | **Fix in Setup** on its page, or **Setup → GitHub access** → that Shared Brain's row → **Replace…**. You stay the same member |
| "Can't send · read only" | Your token or role can only read: ask for write access, leave, join again with a token that can write |
| You want to go | **This connection** → **Leave**. Only this computer's connection goes; pages already sent stay in the shared wiki |

Full guide: https://github.com/talirezun/the-curator/blob/main/docs/shared-brain-user-guide.md

## What is in Settings?

Preferences only; setting things up is in Setup. Three tabs, each with its state under its name; a line under the title appears only when something needs you. **General**: This app (Software update with **Check for updates**, System check with **Run the check**), text size, menu bar or tray icon and **Hide the Dock icon**, Map beside Ask (Auto, Full, Light, Off), **Default domain**, **Keep every handoff in full** (**Keep all** or **Latest only**). **AI model & keys**: the model that builds your wiki, the one that answers in Ask, your keys, spending. **Trash**: one line per deleted domain, project, handoffs, idea from your phone or conversation, with **Restore** or **Delete forever** (the one place that asks you to type the name). The knowledge folder is in **Setup › Start** (path, **Change…**, **Copy the path**, **Show in Finder**). GitHub tokens are in Setup. The theme switch is on the rail.

## Which GitHub tokens does The Curator use, and where do I set them?

A **GitHub token** is a password GitHub makes for one app, with only the rights you give it. All of them are in **Setup → GitHub access**, one row per token you use; every other page shows how its token stands and leads there. Each computer has its own tokens: Backup never carries them, so a second computer adds them again. Settings holds no token.

| Token | What for | Which repositories | Permission on GitHub |
|---|---|---|---|
| Backup | your knowledge folder, between your computers | the backup repository only | Contents: Read and write |
| Shared Brain (one each) | its pages and its Team projects | its repository only | Contents: Read and write (somebody who only reads: Read-only) |
| Your code (optional, one per GitHub owner) | documents **From GitHub** in a project's foundations; whether a task's pull request was merged; since v4.27.0 whether tasks sent to the cloud are really there | those the row names | Contents: Read-only and, since v4.27.0, Pull requests: Read-only (an older token keeps working for the rest) |
| Claude & ChatGPT (optional) | lets your own server read your brain for Claude and ChatGPT on your phone and the web | the backup repository only | Contents: Read-only |

A **GitHub owner** is the account or organization a repository belongs to (`ana-kos/website` belongs to `ana-kos`). A fine-grained token (the modern kind) works for one owner only, so code at three owners needs three **Your code** rows. A row shows its name (**Backup**, **Shared Brain · ‹name›**, **Your code · ‹owner›**), **reads and writes** or **only reads**, its repositories and the time left (*8 months left*). A token saved in Settings by an earlier version keeps working as the row **Your code**; nothing to enter again.

## How do I add or replace a GitHub token, step by step?

1. **Setup → GitHub access**. On the row press **Add**, **Replace**, or **Add ‹repository›** (when one repository is missing). A step opens, headed for example **GitHub token for Backup**.
2. **Open GitHub**: press **Create the token on GitHub**. GitHub's form opens in the browser already filled in: the name (*The Curator Backup*, *The Curator Shared Brain* or *The Curator code*), the owner, the permission, and **lasts one year**. Sign in to GitHub if asked.
3. **On GitHub, pick this repository**: under *Repository access* choose **Only select repositories** and pick the one(s) the step names. Press **Generate token** at the bottom and copy it. GitHub shows it once. It starts with `github_pat_` (the older kind `ghp_`).
4. **Paste it here** in the step's field. The Curator asks GitHub at once (*Checking with GitHub…*) and lists what it opens (*Opens website*) and until when.
5. **Save**. It is active only when the token does everything the row needs.

**It worked when** the row shows its repositories, a green mark and the time left. An old token stays in use until GitHub confirmed the new one. What was pasted goes only to GitHub and is never shown again, not even a part.

**When the step refuses** (nothing was saved; a row that had a token keeps it):

| The step says | Why | What to do |
|---|---|---|
| "That doesn't look like a whole GitHub token" | Only part was copied | Copy it again on GitHub; it starts with `github_pat_` or `ghp_` |
| "GitHub doesn't know this token" | Typing slip, or the token was deleted or ended | Copy the whole token; if it ended, **Create the token again** |
| "It cannot open ‹repository›" | Not picked on GitHub, or an organization has not approved it yet | Pick it under *Only select repositories*, or ask an organization owner to approve; then **Check again** |
| "It cannot write there" | The token only reads (Contents: Read-only); this row needs to write. The app asks GitHub the way a push does, and sends nothing | **Create the token again** (asks for Contents: Read and write), or change the token on GitHub with **Update**, then **Check again** |
| "GitHub gave no clear answer about writing there" | GitHub could not be asked whether the token may write | **Check again**; Save waits for GitHub's answer |
| "GitHub could not be reached" | No internet | **Check again** |
| "GitHub asks to wait a little" | Too many questions to GitHub | **Check again** in a few minutes |
| GitHub says "Cannot find the specified resource owner" | You are a guest in somebody's personal repository; GitHub gives guests only the older (classic) kind | Press **Then you need the older kind**. That token opens everything the account can open; The Curator uses it for that repository only. Choose an end date on GitHub |

**An organization may have to approve** a token: leave the step open and press **Check again** after the approval; closing it means pasting again.

**End date.** One year is filled in; GitHub also allows a token with no end date unless an organization sets a limit. The row then says *No end date* (*End date not known* only before GitHub has answered).

**Change a token without a new one.** A fine-grained token's repositories and permissions can be changed on GitHub (Settings → Developer settings → Personal access tokens → Fine-grained tokens → the token → **Update**). The token stays the same; open GitHub access again and the app asks GitHub what it opens now.

**A Your code token no project here uses yet** lists the repository you gave it (*all your repositories* for an older-kind token that opens them all) and says "Saved. No project on this computer uses it yet".

**Later, a row can need you:**

| The row says | What to do |
|---|---|
| **Stopped working** · "GitHub refused it" (deleted or revoked) | **Replace** |
| **Stopped working** · "It ended on ‹date›" | **Replace** |
| "Ends in 9 days" (counted from 14 days before the end) | **Replace** before that day and nothing stops |
| **Can't write there** | **Replace** with one that writes |
| **Can't open it** / **Opens none of these** | An organization owner approves, or **Replace** |
| "‹repository› is not in this token" (a project you started to plan) | **Add ‹repository›** |

While Backup's token is stopped nothing is backed up (files are safe here); a stopped Shared Brain token sends and fetches nothing; without a Your code token the app reads no documents there and does not see merges.

**Remove one:** a Your code token: **Remove the token** in its step, then **Remove the token** to confirm. Backup's goes with **Disconnect…** on the Backup page, a Shared Brain's with **Leave**. Delete it on GitHub too (GitHub → Settings → Developer settings → Personal access tokens).

## What does the red "can't read its settings file" banner mean?

`.curator-config.json` (API keys, the knowledge folder's location, other choices) or `.sharedbrain-config.json` (Shared Brain connections and tokens) is damaged: not valid JSON, the wrong shape, or not openable. Nothing is ever saved over it: each change is refused, and a byte-for-byte copy is kept as `<file>.unreadable-<12 characters>`. Either fix the file by hand, or press **Start fresh** and confirm: the damaged file is moved aside and the next save starts a new one. On the settings file that forgets the API keys and the folder's location (set them again; the pages are untouched); on the Shared Brain file it forgets every connection (join each again). If the file cannot be opened at all there is no Start fresh: fix its permissions, then quit and reopen. System check shows the same state.

## How do I check that everything is working?

**Settings → General → System check**. It is free and instant, makes no network call and never touches your wiki. It checks your version and install type, an API key, that the knowledge folder is writable, credential files locked to `0600`, that both settings files can be read, `git`, Backup status and the log file. Simple shows a summary and every failed check; Pro a table of every check (Ready, Needs you, Failed).

**Verify AI connection** (Settings → AI model & keys, beside your keys since 4.21.0) makes one tiny real request, naming the model and estimated cost first. On success it reports provider, model and response time; on failure the exact error, so you can tell a bad key from an outage. Disabled with no key.

In the Mac app the **Git** row reads "Not required by this build" and does not warn if `git` is missing, but Backup needs it. System check answers "is the app working?"; a domain's **Health** answers "is my wiki clean?".

## Why does Setup ask for the project's folder?

The instruction files and `.curator-project` live in the folder with the project's files, often at a different place on each computer. Press **Use this folder** on one Setup found, or **Choose the folder…**, or paste its path. Your user folder, the knowledge folder and folders reached through a link are refused. A project that only holds knowledge needs no folder.

## How do I set up DeepSeek Harness (dsh)?

Put The Curator's entry in `~/.dsh/cordis.patch.yml` (every profile) or `~/.dsh/profiles/<name>/cordis.patch.yml` (one profile), never in `cordis.yml`, which dsh empties on every launch. The entry is one `- insert:` item naming the `@deepseek-ai/dsh-mcp-client` plugin; merge it into the file. dsh reads both `AGENTS.md` and `CLAUDE.md`; its skills folders are `.dsh/skills`, `.agents/skills`, `~/.dsh/skills` and `~/.agents/skills`. Its hooks are unverified. Setup can tell whether the entry is there, not whether the file is well formed.

## What is "Your agent harness's share" in How much they read?

Your own estimate of what your agent harness loads into the context window for itself (system prompt, tools, files such as `CLAUDE.md`): not set, Light about 20k tokens, Typical about 50k, Heavy about 120k. The Curator cannot measure it; it only changes the picture, is labelled "your estimate", and is never added to a measured figure. It and **Window** are set per computer in **Change window or budget…**; **Window size** chips (200k, 400k, 1M) compare without saving. The brief's editor (the **Brief** tile) has Write · Preview · Side by side, an outline, a size meter and ⌘S; a brief over 32,768 bytes is refused with both numbers.

## How do I hide an agent I do not use in one project?

On the project's page open **Which agent can continue here ›** (Pro: the tab **Agents**), press **···** beside the agent, then **Not used in this project** (v4.24.1). It leaves that project's lists, pictures and needs, **Continue…**, **Orchestrate** and **All projects**, on all your computers after their next backup. Nothing is deleted and no save is ever refused. The line under the agents, *Not used in this project: … · **Use it again***, brings it back with one press. An agent that plans or has an open task cannot be put away: the page names the task, and **Open Orchestrate** leads to where you give it to another. For every project on one computer, use Setup › the agent › **I don't use this one** instead.

## How do I turn on the menu bar icon (Mac) or tray icon (Windows)?

**Settings → General → Menu bar icon** (on Windows **Tray icon**) → **Show the menu bar icon**. It is off by default and only in the Mac app and the Windows app, not in the browser install. It answers three questions without opening the window: **Needs you**, **Who is working where**, **Last heard from** (your other computers and your team). A press opens The Curator at that place. It only reads. The option to hide the Dock icon is remembered but does nothing yet.

Not visible? On a Mac it may be behind the notch, hidden by a menu bar organiser such as Bartender or Ice, or withheld under System Settings → Privacy & Security. On Windows click the **^** arrow beside the clock and drag it onto the taskbar. While it is on, closing the Windows window hides the app to the tray.

## What does the icon in the menu bar tell me?

The icon has four drawings, no movement and no number. Point at it and it says what is happening.

- **Empty ring:** quiet (nothing needs you and no agent on this computer just used The Curator).
- **Ring with a dot in the middle:** an agent on this computer just used The Curator.
- **Ring with a small dot at the top right:** something needs you.
- **Both dots:** both.

**Middle dot.** It comes on within 1 to 2 seconds of an agent's call to The Curator on this computer (it reads or saves), and goes out 30 seconds after its last call; each new call starts the 30 seconds again. So a busy agent keeps it on, and it goes out while the agent thinks or writes code for longer than 30 seconds without asking The Curator. Every agent counts, including a chat in the Claude app and one The Curator cannot name. Not counted: another computer, another person, Claude & ChatGPT on the phone or web, an agent that only started and asked nothing, a call that was refused or failed, The Curator's own test of its tools, and a save made only with the command line tool `my-curator`. "In use now" on Home and in the menu is another thing: an agent used The Curator in the last 10 minutes, and it stays 10 minutes, so the dot can be out while the menu says in use now.

**Top-right corner dot.** It lights when: an agent asks you or its task is blocked; a task waits for your merge (until you open it with **Open #n**); a person asks you to take or check a task or to plan; the last backup failed or stopped, or GitHub refuses its token; a password or key is in the backup; or changes have not been backed up for 3 days. Everything else (notes to send, updates, Health choices, a backup token that still works and ends within 14 days) stays in the menu under **Needs you**, without the corner dot. The corner dot goes out when you did it, when you opened the merge with **Open #n**, or when you press **Not now**. Your own press shows at once; other changes show with the next reading (at most every 30 seconds, some only when you open the menu or the app).

**Example.** You ask Claude Code to continue a project: 1 to 2 seconds later the middle dot stands as it reads the handoff. It then writes code for five minutes without asking The Curator: the dot goes out after 30 seconds. When it saves, the dot is back for 30 seconds. Then it waits for your merge: the small dot at the top right stands until you press **Open #n** or **Not now**, or the task is merged.

**Common questions:**

- **The dot is always on.** An agent on this computer keeps calling The Curator: each call starts the 30 seconds again. Click the icon to see who works here (a chat in the Claude app is not listed there). In a version before 4.26.2 the dot stayed for 10 minutes after each call: update The Curator.
- **The dot never comes on.** Check four things: the icon is off (**Settings → General → Menu bar icon**), the agent runs on another computer, it works without asking The Curator, or it is not connected (**Setup → Connect your AI agent**).
- **My agent works but the ring is empty.** The middle dot only shows calls to The Curator. While your agent thinks or writes code for longer than 30 seconds without reading or saving in The Curator, the dot goes out. It comes back within 1 to 2 seconds of its next call.
- **The menu says "in use now" but the dot is out.** The middle dot goes out 30 seconds after the last call. "In use now" on Home and in the menu stays for 10 minutes.
- **I see two icons.** Two copies of The Curator are running, for example an older one beside the new one. Quit one: click the icon → **Quit The Curator**.
- **Where do I switch it on?** **Settings → General → Menu bar icon** (Windows: **Tray icon**) → **Show the menu bar icon**. Off by default; only in the Mac app and the Windows app, not in the browser install.
- **Windows and Mac.** Windows uses the same drawings, white on a dark taskbar and black on a light one; it may be hidden under the **^** arrow beside the clock (drag it onto the taskbar). On a Mac it may sit behind the notch or in a menu bar organiser.

Full guide: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#what-the-icon-tells-you

## How do I orchestrate several agents on one project?

One agent plans, the others build. **Orchestrate** first asks your situation with three pictures: several agents on this computer, on several computers, or a team; you see only the steps it needs. For your own agents: two or more must already have saved on the project.

1. **Setup** → the project's line → under **Optional**, **Orchestrate this project**.
2. **Who plans**: choose one agent. **Who builds**: the others are ticked; untick one to leave it out.
3. Press **Orchestrate** with the project's name, then **Continue…** then **Copy for** the planning agent and paste it into the planning agent. It writes the first tasks; the app never does.

The project's page now has **Who builds what**, with task states To do, In progress, In review, Merged, Blocked, Canceled. A blocked task, or a merge that touches money, security or your data, shows as **Needs you**. How to read it: "How do I read Who builds what?". No agent wakes by itself: say "continue" in each one so that it reads its task. If nothing happens, check that the agent can continue the project on this computer. Turn it off on the same line (**Turn it off**); all files stay. Full chapter: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13f-orchestrate-a-project-several-agents-one-plan

## How do I read Who builds what?

With one agent planning, a project's page has every task, who has it and what waits for you. Top to bottom:

1. **Needs you**, in amber (amber always means you): an agent's question ("Waits for your answer"), a change only you merge ("You merge this one"), a task waiting for your yes. Each row has one button; for a question it copies a reply: paste it into the agent that plans and write your answer at the end.
2. **The goal** the planning agent works towards.
3. **Who builds what**: alone with at most 12 tasks, a box per agent with its task and what comes next; with several people or more than 12 tasks, one row per person (alone: per agent), one column per state, large numbers on top.

States: **To do** ("after T-004": waits for another), **In progress**, **In review** (another agent checks it), **Blocked** (only you can go on), **Merged** (done), **Canceled** (stopped on purpose). Since 4.22.0 also **Done**: the agent finished and nothing waits for a merge or review (else it stays In review, "Finished · waits for …").

| Press | You get |
|---|---|
| A task | Its pop-up: state, latest handoff, its way so far; **‹** **›** go to the next |
| A person | Everything of theirs; **Show all** lets go |
| A number such as **14 Merged** | Those tasks |
| **Find a task** | Type a number or words of the title; **Esc** clears |
| **Earlier ›** | The page as an earlier plan had it; nothing can be answered there; **Back to now** returns |

Earlier boards exist from the first plan saved with version 4.20 on ("The app keeps earlier boards from the next saved plan on."); when another person plans, this computer keeps none.

## Why does a task say "Merged on GitHub", or why doesn't it after I merged?

While a task is In review and names a pull request (a finished change waiting on GitHub), The Curator asks GitHub, read-only, whether it was merged: when the project's page opens and when you come back to the window, never in the background. Merged, the task leaves Needs you and shows **Merged on GitHub** with the time. The Curator keeps each merged task's real merge time (from GitHub or when it was marked merged in the plan) rather than the plan's last save time; when none was recorded, no merge time is shown. That says the change is in the code, not that it is live on a website. The plan file is not changed; the planning agent updates it at its next "continue".

It needs, once: the project's folder set on this computer (or a project whose documents come from that GitHub repository), and a **Your code** token for the repository's owner in Setup → GitHub access. When the app cannot see it, the row says "Merge it on GitHub, then tell ‹agent›." and why:

| Line | Fix |
|---|---|
| "The Curator has no GitHub token for this project’s repository." | **Add it in Setup** (opens the right GitHub access row) |
| "GitHub does not show this repository to the saved GitHub token." | **Fix in Setup**: add the repository, or replace the token |
| "The Curator does not know this project’s GitHub repository: the project’s folder is not set on this computer." | Set the folder in Setup |

Until fixed: after merging, **Copy the text for ‹agent›** and paste it into the planning agent. "GitHub did not answer just now" means it asks again when you come back to the window.

## Why does my task say "reviewed an earlier state" (outdated)?

The planning agent names a reviewer (an agent from another AI company) for each task. The task says what the app knows:

| The task says | Meaning | Do |
|---|---|---|
| "Codex is asked to review" | Named, not reported yet | Say "continue" in that agent |
| "Codex approved it" | Read and approved | It can be merged |
| "Codex asks for changes" | Changes wanted | The builder fixes them; its next report starts a new round |
| "Codex reviewed an earlier state" | The builder reported again after the review, so the review does not cover what is there now | Ask for a new review before merging: "continue" in the reviewer |

The reviewer names the builder's report it read; a newer report, or a newer commit on GitHub than the one approved, makes it outdated. Only the named reviewer counts, never the builder. In a Team project only the person named as reviewer, with the agent they accepted the review with; the team sees result, time and commit, never the note.

## How do I work on a project with a colleague (a Team project)?

For people who trust each other: one list of tasks, everyone with their own agents and their own copy. Both need version 4.19 or later and a GitHub account.

**You start it.**
1. You need a project on which one of your agents has saved at least once.
2. **Setup** → the project's line → under **Optional**, **Work with other people**.
3. Choose people you already share a Shared Brain with, or **New people**. For new people: **Create a repository on GitHub** (private, empty, best in a free GitHub organization) and paste its address, **Continue**; then the token step: **Create the token on GitHub**, pick that repository, **Generate token**, paste, **Check and continue**.
4. Read what the team sees, then **Start the Team project**. You see "This is now a Team project."
5. Give each person access on GitHub (the button opens the right page; in an organization they need the role **Write**). The Curator cannot do this for you.
6. **Copy the invitation** and send it. It holds no password.

**Your colleague joins.**
1. Accept GitHub's invitation (an email).
2. **Setup** → **Team** → **Join with an invitation**, paste the invite code, **Continue**.
3. The token step with their own GitHub account: **Create the token on GitHub**, pick the team's repository, paste; check the name and what is shared; **Join the project**. Their copy needs a domain; with none yet, **New domain** is offered there. Joining starts no work.

**A task.** Your agent plans the tasks. A task for your colleague shows on their Home as **Read the task…**: they read it, choose which of their agents does it and press **Accept** (or **Decline**); then they say "continue" in that agent, which works on their computer and their AI plan. You see the new state and a short handoff within minutes while The Curator is open on both. Can't go on: open the task, **Give ‹task› back**. To read exactly what was sent: Setup → the project → **Work with other people** → **Everything that was sent**.

| The team sees | The team never sees |
|---|---|
| The tasks, their goal and decisions, how far each is; a short handoff per task that your agent writes (each person can switch it off); when your agent reviews a task: the result, the time and the commit (never the reviewer's note); your name, agents and computer names | Your brief, full handoffs, wiki pages, conversations, keys and tokens |

| Most likely problem | What to do |
|---|---|
| "GitHub does not let you in yet." | Accept the email invitation; or **Copy a message to ask for access**; in an organization the owner may have to approve the token. Then **Try again** |
| "You can read the team’s folder, but not write to it" | Ask for the role **Write** |
| "waiting for GitHub to confirm" | Normal: a change counts only after GitHub names who sent it |
| "No agent has worked on this project on this computer yet" | Connect one, say "continue" in it, let it save, come back |
| "GitHub did not accept your GitHub token for the team’s folder." | Replace it: Setup → GitHub access, the Shared Brain's row |
| "The GitHub token on this computer belongs to another person than the one who joined." | Use a token of your own account |
| "Everyone on the internet could read the team’s folder, so nothing is sent." | Make the repository private on GitHub |
| "This computer needs your GitHub token" | On your second computer: **Add the GitHub token**, from the same GitHub account, or **Not on this computer** |

**Only for people you trust.** Everyone with access to the repository can read all of it and could change others' parts with other tools; The Curator keeps such a change away from your agents and tells you. In a personal GitHub account invited people need a classic token, which opens all their repositories: give it an end date. In an organization whose base permission is Write or Admin, every member can send to it.

**Leave:** Setup → the project → **Work with other people** → **Leave the project**; your copy stays. The person who started it can remove someone or **Stop the Team project**. A removed person can still read the repository until you also remove them on GitHub.

**Not tested yet:** two real people, a fine-grained GitHub token for the second person, and a member who may only read. It was tested against GitHub with two accounts, in an organization and in a personal account. Full chapter: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13g-team-projects-working-with-other-people-v4190

## Why can't the Claude app see The Curator after I connected it from the Mac app?

First quit the Claude app fully (Command-Q) and open it again. If it still sees nothing, The Curator was probably opened from Downloads: macOS then runs it from a temporary read-only place. Drag The Curator into **Applications**, quit and reopen it, connect again in Setup.

## Why does Backup say git is missing or fail with a git error?

On a Mac without developer tools: run `xcode-select --install` in Terminal once, then try again. In the Windows app its own copy of git was damaged or removed, for example by an antivirus: run the newest installer again; your notes and settings stay.

## The browser install does not start or the page does not open. What do I check?

| What you see | What to do |
|---|---|
| "command not found: page" or node not found | Node.js is missing: install the LTS from https://nodejs.org , open a new terminal |
| "No LLM API key found" | Add a key in **Settings → AI model & keys**, or go on without one if you only use agents |
| localhost:3333 "can't be reached" | The server stopped: click the icon again, or run `node src/server.js` in the `the-curator` folder |
| "Port 3333 is already in use" | Close the other program, or put `PORT=4000` in `.env`, restart, open http://localhost:4000 |
| It stopped when you closed the terminal | Normal for a server started there; start it again, or use the icon |
| Mac Dock icon: "The Curator could not start" | Node.js was moved or upgraded: `cd ~/the-curator && bash scripts/build-app.sh`, click again. Log: `~/Library/Logs/The Curator/curator.log` |
| A blank page or "could not finish loading" | Reload, then quit and reopen. Your pages are safe; if it stays, send the error shown at the bottom |

## Why does an add spin or fail?

A still percentage with a moving clock is normal: one AI request can take a while.

| What you see | What to do |
|---|---|
| 429 or "Rate limit exceeded" | The free tier's limit: wait, or set up billing at the provider |
| The key was refused, or no credit | **Settings → AI model & keys → Change**, or add credit at the provider |
| "Nothing was sent to the AI and nothing was charged" | It cannot write: the message names the file or folder to fix |
| The PDF gives no text | It is scanned or protected: run text recognition first, or paste the text into a `.txt` file |
| Nothing moves for minutes, no error | Check the internet connection, reload, try a smaller file |

