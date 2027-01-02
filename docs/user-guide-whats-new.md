# User guide: what is new, step by step

Chapters 5c to 5o of the [user guide](user-guide.md) (5j, *Just talk*, stands in the user guide itself, and 5n, *Take it to the cloud, bring it back*, has [its own page](user-guide-cloud.md)). The newest is **5o** ([what changed in v4.27.0](#5o-step-by-step-what-is-new-in-v4270)).

**The older chapters describe the screens as they were in their version.** Since v4.23.0, where they name a tab of a project (**Handoffs**, **Tasks**, **Agent harnesses**, **What they read**), a Pro control, or Home's map and cards, look in [Where did it go?](#where-did-it-go).

---

## 5o. Step by step: what is new in v4.27.0

**In one line:** before you leave, one press takes your open tasks to cloud agents on GitHub, and one press brings the work back.

**An example.** You build `tea-timer` with Claude Code and you have to go in ten minutes. You press **Take it to the cloud** and paste the copied words to your agent. It finishes or pauses what it is doing and puts the tasks that can go on elsewhere on your private GitHub. You close the computer. On your phone GitHub rings: *Ready to merge*. In the evening you press **Bring it back**.

### Take it to the cloud, bring it back

- **One button beside Continue…** on a project's page, the same with Pro on and off. It only copies words for your agent. The Curator starts no agent and writes nothing to GitHub.
- **One line under the project's name** says where the work is. *"You can close this computer."* stands there only after The Curator has asked GitHub and no task is left outside the cloud.
- **Where a task is** stands in its grey words: *in the cloud · taken 19:44*.
- **Needs you** has a row when a task in the cloud waits for your answer, was not sent, not taken or not checked, when `main` was changed without a pull request, or when you stopped the cloud agents. On Home a row reminds you of work that is out, with **Bring it back**.
- **Nobody checks their own work.** The other lab checks, or a fresh session of the same lab. You merge in every case.

Everything step by step, with the one-time set-up of about seven steps: [Take it to the cloud, bring it back](user-guide-cloud.md).

### One new right for your GitHub token

To see whether your tasks are really in the cloud, The Curator needs a **Your code** token with **Pull requests: Read-only** beside **Contents: Read-only**. Your present token goes on working for everything else. Without the new right the page repeats what your agent says and **never** says *"You can close this computer."* [How to add it](user-guide-cloud.md#1-give-the-curators-github-token-the-new-right-pull-requests-read-only).

### The icon in the menu bar

The small dot at the top right now also lights when an agent **in the cloud** waits for your answer, or stopped because its order was changed and must be sent again. It goes out when you press **Open #n** or **Not now**, or when The Curator sees that it is settled.

### Who is working where (Home, with Pro on)

- **With one computer** the box **In the cloud** stands beside it on the right, no longer under it, and the cards are no longer as wide as the page. With a second computer or a colleague nothing moved.
- **A task in the cloud stands once**, in that box. The card of its agent on this computer shows the project and the last save instead of the task; a press on the card still opens the task.
- **A card names one project.** When an agent used one project last and has its task in another, the card now names the project of the task.
- When nobody uses The Curator now but *+2 more, used earlier* stands below, the box says *No agent harness is in use here now.* It no longer says that nobody used it for 14 days.

### Lists stand still under your hand

The projects that need you come first in the list of **Agents' brain**. The answers that decide this arrive just after the page opens, and the rows could change places while you were pressing one, so the neighbour opened. Now the order waits while your pointer or keyboard is in the list. **Needs you** on Home does the same. What you press yourself shows at once.

### What you do

1. **Update every computer on the same day.** An older version shows a task that was only sent as *started*.
2. **Quit and reopen every agent app** (the Claude app, Claude Code, Codex, Antigravity, OpenCode). One that stayed open over the update drops the new parts of its reports.
3. **Setup** offers the newer skills: press **Update**. In the Claude app or on claude.ai, upload the zip of `curator-continuity` again.
4. If you want to use the cloud: the new right for the token, and the one-time set-up.

Your server for Claude & ChatGPT did not change.

### What to know before you use it

- **While a question of Claude's is open, GitHub shows a green Merge button** on a task that is not finished. Merge only after *Ready to merge*.
- **The Claude app on your phone may ring too.** Only GitHub's ring means that it is your turn.
- **Claude signs its comments** with *Generated by Claude Code*.
- **Antigravity looks once an hour**; **Run Now** makes it faster.
- **Repositories of an organisation are not supported yet**, and there is no cloud text for Codex yet.
- **Not tried yet:** a whole night with the computer closed, and the rounds at 23:00, 03:00 and 06:00.

---

## 5m. Step by step: what is new in v4.26.2

**In one line:** the menu bar icon is now live, a press on Your brain's side list is no longer lost, and a few sentences about v4.26.1 are corrected.

### The menu bar icon is live

The dot in the middle of the menu bar or tray icon now comes on within 1 to 2 seconds when an agent on this computer calls The Curator, and goes out 30 seconds after its last call. Before, it could be up to 30 seconds late and stayed on for 10 minutes. Every agent counts, also a chat in the Claude app. See [what the icon tells you](user-guide.md#what-the-icon-tells-you).

### A press on Your brain's side list is not lost

You can press a brain in the list on the left while the page is still loading, and it opens. Before, a press could be lost when the list was drawn anew at that very moment. Version 4.26.1 announced this repair but did not include it; it comes with this version.

### What you do

Nothing. Update every computer as usual. If you want the menu bar or tray icon, switch it on in **Settings › General › Menu bar icon** (Windows: **Tray icon**). The two skills and your server for Claude & ChatGPT did not change.

### Said more exactly than in v4.26.1

(In these three points the app did not change.)

- **`CLAUDE.md`** gets the one line `@AGENTS.md` where an `AGENTS.md` exists or another agent harness needs one. A project where only Claude is used gets a `CLAUDE.md` with the section itself and no `AGENTS.md`.
- **The press for all projects at once** does not create a missing `CLAUDE.md`, but it does update an older Curator section in one that is there.
- **"The code folder of project ‹name› exists twice"** names both folders on Home and on the project's page. The list in Setup says it without the folders.

---

## 5l. Step by step: what is new in v4.26.1

**In one line:** the menu bar or tray icon shows when an agent on this computer is at work, Setup writes `CLAUDE.md` beside `AGENTS.md` for Claude, an opened merge turns calm until news arrives, **Not now** is a real button that counts everywhere, and the duplicate-folder row names both folders.

### The menu bar or tray icon: four states

The icon does not move and has no number. It has four states: an **empty ring** means quiet; a **dot in the middle** means an agent on this computer used The Curator; a **small dot at the top right** means something waits for you now; **both** can show at once. In v4.26.1 the middle dot took up to 30 seconds to light and stayed on for 10 minutes; since v4.26.2 it lights within 1 to 2 seconds and goes out 30 seconds after the last call ([what the icon tells you](user-guide.md#what-the-icon-tells-you)).

### `CLAUDE.md` beside `AGENTS.md` in Setup

When Claude Code or the Claude app is used on this computer (also when it is only installed, not connected), Setup also writes `CLAUDE.md` with one line, `@AGENTS.md`, beside an `AGENTS.md` that holds the Curator section. Where there is no `AGENTS.md` and no other agent harness needs one, `CLAUDE.md` holds the section itself. An existing `CLAUDE.md` keeps its text and gets that line. If `AGENTS.md` cannot take the section (too big, another project's section, or unreadable), an existing `CLAUDE.md` gets the section itself; with no `CLAUDE.md`, Setup asks first.

**Steps** (if a project still shows amber *CLAUDE.md is missing*):
1. Open **Setup**, choose the project, and open its agent instructions card.
2. Read the preview, then press **Update**.

**What you see when it worked:** *CLAUDE.md is missing* clears, and **Undo** takes the write back if needed.

**Good to know:** the press for all projects at once does not create a missing `CLAUDE.md` (it only updates an older Curator section in one that is there), so each such project needs its own press. A quiet project (not in use on this computer) also shows amber *CLAUDE.md is missing* on its page and in Setup's list, but is not counted on Home or in *N left*. An agent harness put away with **Not used in this project** is left out.

### Opened merges turn calm until news arrives

After you press **Open #‹n›** on a merge message, the row stays on screen, grey, not counted and with no dot: *Opened 2 min ago, waiting for your merge*. It turns amber again on news (new commits, a clash, a new review report, or closed without merge) or after 24 hours.

**Good to know:** *Opened* is kept on this computer only. A merge whose reviewer asks for changes turns calm too when you have opened it. Clashes, closed pull requests, and merges The Curator cannot see on GitHub never turn calm.

### Not now, duplicate code folders, and small fixes

- **Not now** is now a real button inside the opened row. For a merge and for the duplicate-folder row, one press counts on Home, in the rail, on the project's page and in the menu bar or tray icon (a merge also in All projects).
- **Duplicate code folder:** on Home and on the project's page the row now reads *The code folder of project ‹name› exists twice* and names both folders (Setup's list says it without them). It goes away by itself when one folder is gone. A folder on a disk that is only not connected does not count as gone.
- **Your brain:** version 4.26.1 announced that a press on Your brain's side list is no longer lost while the list is read again, but the repair was not included. It comes with [version 4.26.2](#5m-step-by-step-what-is-new-in-v4262).

**Good to know:** an older **Not now** on a merge or the duplicate-folder row comes back once after the update. The skills and the phone server did not change.

---

## 5k. Step by step: what is new in v4.26.0

**In one line:** start a new project by talking to your agent, see cloud agents, computer dials and what is left of each plan on a tighter Home, track who works where on All projects with real merge times, delete anything with one card and one Undo, put warnings off, and keep ideas from your phone apart from agent work.

1. **Just talk: start a new project by saying it.** Tell a connected agent on your computer what you want to build (for example, *"Start a new project: a booking page for my yoga class"*). It sends a start list to The Curator; nothing is made until you press **Yes, start**. [Full walkthrough (5j)](user-guide.md#5j-just-talk-start-a-new-project-by-saying-it).
2. **Home in Pro and Simple, compact and folded.** Both Simple and Pro now use the same compact **Needs you** card (three rows at rest, with red, refused-token, failed-backup, cost and Send rows never folded, and one fold line under the card for extra needs, **When you have time** and **Put off** — **See all** is gone). In Pro:
   - **Who is working where** adds **In the cloud** (up to 5 cloud workers reported by a leading agent, plus **Claude & ChatGPT** rows), a room dial (*free for heavy work* / *busy* / *full*) on each computer, and **Left of each plan** (*5 h* and *week* meters, known only when agents report them).
   - **Handoffs** shows three projects at rest behind a fold, with the day in one line of signs below (press a sign or **All ‹N›** to unfold headlines). **Since you last looked** is now small dots on moved items and a **you stopped here** bookmark on the day line.
   - Each merge task has its own row with its check (*‹agent› checked it: passed*, *not checked*, *changed since the check*, *‹agent› asks for changes*) or *‹task› clashes with main* when GitHub reports a conflict. An in-progress agent silent for 2 hours turns grey (*no news for ‹age›*). On a narrow window (under 1,000 px), **Needs you** moves to the top. [Pro's Home](user-guide.md#7c-simple-and-pro).
3. **The "Your backup" card.** On Pro's Home, **Your backup** is a fixed-size card showing its state sign, two short lines, **Back up now** when it answers the state, and details on hover, focus, or **ⓘ**. Simple's last line uses the same reading. [Every state and what to do](user-guide.md#the-your-backup-card-on-pros-home).
4. **All projects, and real merge times.** Under each task stop (**Planned → Built → Checked → Merged**), All projects shows who works on it, where (computer or **in the cloud**), and since when. Merged tasks show the real merge time GitHub reported, and a finished plan folds to one **Plan finished** line with *last merge ‹age›* and **All ‹N›** to unfold in place. [All projects](user-guide.md#all-projects-every-project-at-once).
5. **One delete card, one Undo line, Trash.** Deleting a conversation, handoffs, a project, a domain or a phone idea opens one card showing what goes to the Trash and what stays, with **Keep it** and **Delete** (nothing is typed), followed by one line with **Undo**. Typing a confirmation word stays only at **Settings › Trash › Delete forever**. [Trash](user-guide-reference.md#trash).
6. **Putting warnings off, or OK.** Press the clock button (or **Not now**) on a warning to put it off (*back tomorrow* for serious ones while keeping their count; *back in 3 days* for the rest), or **OK** on one-off notices. [Putting a warning away](user-guide.md#put-away).
7. **An idea from your phone.** A note left from Claude or ChatGPT in a project you already have at home stands on the project's page under **An idea from your phone** (no agent sees it) with **Give it to my agent** and **Delete**. [Step by step](user-guide-phone.md#an-idea-from-your-phone-v4260).

---

## 5i. Step by step: what is new in v4.25.0

**In one line:** Claude and ChatGPT on your phone or the web can now save, and **Back up now** on your computer brings it home.

It is off until you switch it on. You need Claude & ChatGPT set up first ([your brain on your phone](user-guide-phone.md)).

For example, you are on the train and tell Claude: *"Start a project called Wedding season and keep these notes."* In the evening you open The Curator, press **Back up now**, and the new brain is there.

**Before you start:**

- **Update The Curator on all your computers on the same day.** Until a computer is updated, never press **Remove…** or **Show codes here instead** there: on v4.24.1 the first takes the server away together with the saves that wait, and the second puts the older server back, which cannot save.
- **Update your server.** In Setup › Claude & ChatGPT a card says **Your server has a newer version**. Press **Update my server** (with no Cloudflare token kept, it asks you to paste one). Then press **Back up now** once: the copy your phone reads is made anew, without what other people wrote in Team projects and without names of brains you did not tick. [Update your server](user-guide-phone.md#once-it-is-set-up-the-row-in-setup).

1. **Switch saving on.** Setup › Claude & ChatGPT › **May save** › **Claude**, **ChatGPT**, or both. [Step by step](user-guide-phone.md#2-switch-saving-on-in-setup). If the app then still says “read-only”, press **Show me how** in the row **Read-only?** there.
2. **Ask Claude or ChatGPT to save.** [What you can ask, and the limits](user-guide-phone.md#3-saving-from-the-phone).
3. **Bring it home.** Press **Back up now** on the computer that shows the pairing codes. The automatic backup does not fetch saves. After a power cut The Curator may say *A backup stopped part-way. Press Back up now to finish it.* [Back up now](user-guide-phone.md#4-back-up-now) and [what Home shows](user-guide-phone.md#5-what-home-shows).
4. **See what came in.** Press **Look**. [Look and Undo](user-guide-phone.md#6-look-and-its-limited-undo).
5. **Read a plan**, then turn it into work: [read it](user-guide-phone.md#7-a-plan-that-waits-to-be-read), [Orchestrate it](user-guide-phone.md#8-orchestrate-it-from-a-plan-to-work).
6. **A brain from your phone** is an ordinary brain with a line under its name. [More](user-guide-phone.md#9-a-brain-started-from-the-phone).
7. **Removing the server** now stops while saves wait, so nothing is lost by mistake. [Remove while saves wait](user-guide-phone.md#10-remove-while-saves-wait).

---

## 5h. Step by step: what is new in v4.24.1

**In one line:** the Map is one press away from every place that has a brain on it; older handoffs can be read, day by day; an agent you do not use can leave one project; the icon in the menu bar or tray lights its dot only when something really waits for you.

### Open the Map from anywhere

The Map (its old name *Constellation* is in the hover text) draws your pages as dots and the links between them.

1. Press **Map** at one of these places:
   - **Home**: in the ask box beside **Add a source** (once you have an API key); with Pro on, at the top beside **Ask**.
   - **Your brain › a domain**: at the head, beside **Ask ‹domain›**.
   - **Team's brain › a Shared Brain**: at its head. It shows your read-only copy.
2. The whole map of **that** brain opens, large. Nothing is asked and nothing is paid. Point at a dot, press it, or ask about pages as before.
3. **Back to Home** (or the name of the domain or Shared Brain) returns to where you came from. A conversation you had open in Ask is there again.

When there is no map yet the button says why: *add a source first*, *after the first Combine*, *after Get updates*. Switched off in Settings it reads **Map is off** and leads to the setting. In a narrow window the button is its sign alone.

### Read an older handoff

1. Open a project and press **All handoffs ›** (its old name was *Every save*).
2. Press a day at the top. Pink means the text is here, grey that only the headline was kept.
3. Press a handoff at the left and read it at the right. ↑ ↓ go through the day, ← → through the days.
4. Or type a word in **Search all handoffs**: it looks through every headline and every text of the project.

From now on **every handoff is kept in full**, one readable file for each day, agent and computer, in the project's folder `handoffs`. **Show in Finder** at the foot opens it (Windows: **Show in Explorer**; on Linux the foot names the folder); that is where you delete what you no longer need. The switch is **Settings › General › Keep every handoff in full**: **Keep all** or **Latest only**.

> **Quit every agent app once and open it again.** One that was open during the update saves the old way; the project's page names it. **And update all your computers soon after each other.** While one still has an older version, a day file you deleted or a word you blacked out there can come back, and a handoff saved there in that moment can be missing from its day file (the latest one still stands on the page).

*From your backup* beside a handoff means its text was found in your backup's history on this computer. [All of it](user-guide.md#all-handoffs).

### The week of handoffs on Pro's Home

1. Point at a bar: it says when, which agent, on which computer, with which model, and the newest headlines. **Press it** and those handoffs open.
2. The letters over a bar say who begins there, so you see where the work changed hands (*CA* Claude app, *AG* Antigravity, *CA→AG* both within a few hours). A green ✓ under a bar: a task was merged or done. An amber ◆: an agent was blocked.
3. At the end of a line (in a narrow window: under it) stand the project's next step, **Continue…** and **Open ›**.
4. Under the week, the chosen day tells its story in a few headlines. **All … of the day ›** opens the rest.

[Step by step](user-guide.md#7c-simple-and-pro).

### Show the map, Hide the map: always in the same place

In Ask, **Show the map** stands at the head of **every** conversation again, in Simple and Pro: before the first question, while an answer runs, and after it. **Save ▾** comes in beside it and never takes its place. **Show on the map** under an answer is still there, for the map of that one answer.

### The Map's own menus and buttons, tidied up

No function is gone; everything has the look of the rest of the app and stands on a solid ground, so the map no longer shines through the words.

1. **The question is the title.** From the second answer on, press it to choose another answer of the conversation.
2. **One bar** under it: **Move**, **Select**, **Layers**, **− +**, and where you are. The chosen one lies on the same gliding plate as the tabs of the app.
3. **Layers** opens under the bar. In the large map the list of cited pages used to lie over its switches; now one waits for the other. **L** opens and closes it, and **V**, **S** and **⌘Z** work while it is open.
4. **Select** some pages: the card at the right has one row for each way to add more, with the number at its end. **Add pages…** and Connect's page lists have a search field: type a few words of the title.
5. **Connect two pages** is one panel: **From**, **To**, and the way between them. **✕**, or the button again, takes you back to the answer; the switch that said the same is gone.
6. **Each thing is said once.** *10 selected* stands on the card at the right, with **Undo** and **Clear**, no longer in the bar and the head too. The small line over the title (*Map · the answer's pages*) is gone; in the large map its words appear when you point at the title.

[Everything about the Map](user-guide.md#the-map-beside-ask-map).

### Put away an agent you do not use in one project

1. Open the project. Press **Which agent can continue here ›** at the foot (with Pro on: the tab **Agents**).
2. Press **···** beside the agent, then **Not used in this project**.
3. A quiet line stays under the agents: *Not used in this project: OpenCode · **Use it again***. One press brings it back.

It leaves this project's lists, pictures and needs, on all your computers after their next backup. Its handoffs stay, and no save of it is ever refused. An agent that plans or has an open task cannot be put away; the page says which task. [All of it](user-guide.md#not-used-in-this-project).

> **Update every computer.** A computer that still runs an older version can lose one of two such changes when both were made between two backups.

### The dot on the menu bar or tray icon

It was on nearly all the time. Now it lights only for what waits for **you now**: an agent asks or is blocked, a task waits for your merge, a person asks you for something, a backup failed, a password is in your backup, or changes have not been backed up for 3 days. Point at the icon and it says which. Everything else stays in the menu under **Needs you**. [The whole list](user-guide.md#the-icon-itself). Since v4.26.1 this dot sits at the top right, and a dot in the middle means an agent on this computer is at work ([5l](#5l-step-by-step-what-is-new-in-v4261)).

### From Setup straight to your keys

**Setup › Start**, row **API key**: **Open in Settings ›** goes to the keys themselves. **‹ Back to Setup** above them returns to Start.

### A small one

**Settings › General** has two sliders as its sign. It was a sun, which means the light theme.

---

## 5g. Step by step: what is new in v4.24.0

**In one line:** with Pro on you get live pictures of all your agents, on Home, on a new **All projects** page and on each project; "continue" became a button that asks two questions; the model chooser is one short list; and updating your phone server is one press.

### Pro's Home: see it move

1. Turn **Pro** on (bottom of the rail).
2. Read from the top: one sentence says who is working; **Who is working where** shows your computers and the agents on each, and your backup between them; then the saves (**Day · Week · Month**), one line per project; then **How your knowledge moves**, a map from your agents to your brain, GitHub, your other computers and your phone.
3. Press an agent: its project opens. Press a computer: Backup's **Connection**. Press a place on the map: the thing itself. Point at a place first and a line says what travels there.
4. While changes wait, **Back up now** stands in the box **Your backup**, and you watch the backup run there.
5. **Since you last looked** listed at most five lines of what changed. *(In v4.26.0 this became small dots on moved items and a **you stopped here** bookmark on the day line; see [5k](#5k-step-by-step-what-is-new-in-v4260).)*

Home also lists what needs you: an agent's question (also one asked on another computer, a few seconds after it arrives) and a model that is gone or gets dearer (**Choose a model** / **Look at it**).

Things move only while something really happens, and they stand still with "reduce motion". Details: [Pro](user-guide.md#7c-simple-and-pro).

### All projects

With Pro on, **Agents' brain** opens on **All projects**, the first entry. Each open task of a project with a plan is one line with four stops: **Planned · Built · Checked · Merged**. A project without a plan is one row: who had it last, the next step, the last save. [Read the whole page](user-guide.md#all-projects-every-project-at-once).

### A project in Pro: three tabs

A project's page in Pro has three tabs (the folder of its files stands at the foot), each saying its state under its name: **Handoffs** (with a plan, **Tasks and handoffs**), **Agents**, **What they read**. With Pro off it stays one page.

### Continue… instead of Copy "continue"

1. On a project's page press **Continue…** (also on Pro's Home beside each project, and at the foot of a handoff).
2. Choose **what should happen**: *Go on where ‹agent› stopped*, *Check the last work, change nothing*, or *Something else…*.
3. Choose **with whom**, an agent on this computer.
4. Press **Copy for ‹agent›** and paste it into a new chat in the project's folder. You press Enter.

The Curator never sends anything and never starts an agent. Details: [continue](multi-harness-guide.md#continue-pick-up-where-an-agent-stopped).

### Orchestrate starts with your situation

**Orchestrate** first shows three pictures: several agents on **this computer**, on **several computers**, or in a **team**. Pick yours and you see only the steps it needs.

### The first ten minutes, and a proof after connecting

While your brain is new, **Home** walks you through your key, one article (with its price), its pages and your first question. After you connect an agent, **See that it works** gives you a sentence to paste and shows what The Curator saw: waiting, connected but nothing read yet, or just read your domain.

### Also in Pro

- **Your brain:** under each domain in the list, the source written last.
- **Ask:** the colour of its kind on each cited page; the domain and age under each conversation (*Projects · 2 weeks ago*).
- **Team's brain:** **Who wrote it** is a table with **Sends** and **First sent**.

### Choosing a model: one short list

**Settings › AI model & keys** has two lines, **Building your wiki** and **Answering in Ask**, each with one price (per article, per answer). **Change** opens the same short list wherever you meet it (Settings, Ask, Add); **More models** has the rest with a search, and **Test** measures one on OpenRouter before it may build. The Curator asks before a dearer model takes over, and says when one is gone. Somebody new with only an Anthropic key starts with Haiku 5.5. [Step by step](user-guide-reference.md#16b-choosing-your-ai-model).

### Settings and Setup

- **Settings** has three tabs: **General**, **AI model & keys**, **Trash**. Each tab says its state under its name.
- **The knowledge folder** is in **Setup › Start** only: its path, **Change…**, **Copy the path** and **Show in Finder** (or **Show in Explorer**).
- **Setup › GitHub and your computers** shows one line for your computers once Backup is connected; the picture of them is on Backup and Pro's Home.
- **Orchestrate** and **Which agent can continue** draw one row per real agent and computer, however many names it saved under.
- **"Not sent yet"** is now the word for a project whose changes your other computers do not have.

### Shorter lists

**Settings › Trash** and Setup's **Recent changes** show the newest few, with equal ones as one line and their number. **All ‹n› ›** opens the whole list, with a search.

### Phone and web: one press to update

Keep the Cloudflare token on this computer (ticked when you paste it) and the next server update is one press: **Update my server**. [Step 3](user-guide-phone.md#step-3-your-free-cloudflare-account).

### Where things are now

| Before | Now |
|---|---|
| Home's "Who is working where" and the map (gone in 4.23) | Pro's Home, live |
| Time line of handoffs, "How it travels" | Pro, a project's **Handoffs** tab |
| Which agent can continue, how much they read (panels) | Pro, the **Agents** and **What they read** tabs |
| Copy "continue" | **Continue…** |
| Settings › Knowledge folder | **Setup › Start** |
| Settings › "All models and spending limits" | **Change › More models**, and **Spending** |
| "Pages chosen by" | Gone: the app chooses |
| "Not committed yet" · "Not pushed yet" | **Not sent yet** |
| Run system check | **Settings › General** › **Run the check** |

---

## 5c. Step by step: what is new in v4.20.0

This chapter teaches each new thing of version 4.20.0 from the start. Every part has the same shape: **what it is** in one sentence, **when you need it**, the **steps** with the exact words on the buttons, **what you see when it worked**, and **what to do when it did not**. You can read one part alone.

Four words come back often:

| Word | What it means |
|---|---|
| **Setup** | The panel on the right side of the window where everything is set up. Open it with **Setup** at the bottom of the rail (the column of icons on the left). |
| **Agent harness** | The app an AI agent runs in: Claude Code, the Claude app, Codex, Antigravity, OpenCode, Cursor. |
| **GitHub token** | A password that GitHub makes for one app, with only the rights you give it. You make it on GitHub and paste it into The Curator. |
| **Repository** | A folder on GitHub, with its history. Your backup is one; a Shared Brain is one; your code is often one. |

In this chapter:
[The wide Setup](#the-wide-setup-a-map-of-everything) ·
[GitHub access: your GitHub tokens](#github-access-step-by-step) ·
[Connect Backup](#connect-backup-step-by-step) ·
[When both computers changed the same file](#when-both-computers-changed-the-same-file-a-kept-copy) ·
[The Tasks page](#the-tasks-page-step-by-step) ·
[Merged on GitHub](#merged-on-github-how-the-app-sees-your-merge) ·
[Reviews, and "reviewed an earlier state"](#reviews-asked-approved-and-reviewed-an-earlier-state) ·
[New, rename and delete a project](#new-rename-and-delete-a-project) ·
[Hide an agent harness](#hide-an-agent-harness-you-dont-use-step-by-step) ·
[Another copy of a project](#another-copy-of-a-project-step-by-step) ·
[Which skill is old](#which-skill-is-old-and-how-to-update-it) ·
[A Team project, from the first day](#a-team-project-from-the-first-day)

### The wide Setup: a map of everything

**What it is.** Setup can fill the whole window. Then it shows a map of everything on this computer on the left, and the setup of the one thing you chose on the right.

**When you need it.** When you want to see all your projects and agents at once, or go through several of them one after another.

**Steps**

1. Open **Setup** (bottom of the rail).
2. Press **Wide panel**: the button with two arrows pointing out, beside the × at the top right. Your window must be at least 800 pixels wide, otherwise the button is not shown.
3. The left side is [six blocks, always in this order](user-guide.md#six-blocks-always-in-this-order-v4220) (since v4.22.0): **What is left**, **Start**, **GitHub and your computers**, **Agents**, **Team**, **Projects**. Above 12 projects a field **Find a project** appears: type part of a name.
4. Press a row. Its setup appears on the right: each part with a mark (✓ when it is fine), then the **one next step**. Nothing is written until you press that step's button.
5. To look at the page itself, press **Open the project ›** beside the name (for other lines it says **Open Agents' brain**, **Open Backup** and so on). The page opens, and Setup stays beside it at its normal width, at the same step.

**Keys.** Arrow up and down move through the list. **Enter** opens a line. **Home** and **End** jump to the first and the last line. A letter jumps to the next line that starts with it.

**Leaving it.**

| You press | What happens |
|---|---|
| The two arrows again (pointing in) | Setup goes back to its normal width, at the same place and the same step. What you typed stays |
| The browser's or the mouse's **Back** | The same: back to the normal width |
| **×** or **Esc** | Setup closes. You land on the project you chose, or on the page you were on before |
| Another place on the rail | Setup keeps its place for when you open it again |

**When it did not work.**

| You see | Why | What to do |
|---|---|---|
| No **Wide panel** button | The window is narrower than 800 pixels | Make the window wider |
| **Discard what you typed?** with **Keep editing** and **Discard** | You typed something in a step and did not apply it yet | **Keep editing** to finish it; **Discard** to leave without it |
| Your project is not in the list | The list shows every project; above 12, type its name in **Find a project** | If it is still missing, it is in a domain that is not on this computer |

### GitHub access, step by step

**What it is.** **Setup › GitHub access** is the one page for every GitHub token on this computer. One row per token. Every other page that uses a token shows how it stands and leads here.

**When you need it.** When you connect Backup, join or start a Shared Brain or a Team project, want The Curator to see when you merged a change on GitHub, or when a row says that a token stopped working or ends soon.

**The three kinds of token**

| Token | What it is for | Which repositories | What it may do on GitHub |
|---|---|---|---|
| **Backup** | your knowledge folder, between your computers | your backup repository only | **Contents: Read and write** |
| **Shared Brain** (one per Shared Brain) | its pages, and its Team projects | its repository only | **Contents: Read and write**; somebody who only reads: **Contents: Read-only** |
| **Your code** (optional, one per GitHub owner) | documents copied from GitHub into a project, and whether a task's change was merged | the ones its row names | **Contents: Read-only** |

A **GitHub owner** is the account or the organization a repository belongs to: `ana-kos/website` belongs to `ana-kos`. A modern token (GitHub calls it *fine-grained*) works for one owner only. So if your code is at three owners, **Your code** has three rows.

**What a row shows.** Its name (**Backup**, **Shared Brain · Platform team**, **Your code · acme-demo**), whether it **reads and writes** or **only reads**, the repositories it opens, and how long it still works (*8 months left*, or *No end date*). A row that needs you says why in one sentence. A **Your code** token that no project on this computer uses yet still lists the repository you gave it (*all your repositories* for an older-kind token that opens them all) and says *Saved. No project on this computer uses it yet*.

**Add or replace a token: the three steps**

1. On the row, press **Add**, **Replace**, or **Add ‹repository›** (when only one repository is missing). The step opens, headed for example **GitHub token for Backup**.
2. **Open GitHub.** Press **Create the token on GitHub**. GitHub's own page opens in your browser, already filled in: the name (*The Curator Backup*), the owner, what it may do, and **lasts one year**. Sign in to GitHub if it asks.
3. **On GitHub, pick this repository.** Under *Repository access* choose **Only select repositories** and pick the one the step names. Press **Generate token** at the bottom, then copy the token. GitHub shows it only once. It starts with `github_pat_` (or `ghp_` for the older kind).
4. **Paste it here**, in the field of the step. The Curator asks GitHub right away (*Checking with GitHub…*) and shows, one line each, what the token opens: *Opens website*, and how long it works.
5. Press **Save**. The button is only active when the token does everything this row needs.

**What you see when it worked.** The row shows the token's repositories, a green mark and its time left. The old token, if there was one, stayed in use until GitHub had confirmed the new one. What you pasted goes only to GitHub and is never shown again, not even a part of it.

**When it did not work.** In every case below nothing was saved, and a row that had a token keeps it.

| The step says | Why | What to do |
|---|---|---|
| *That doesn't look like a whole GitHub token.* | Only a part was copied | Copy it again on GitHub. It starts with `github_pat_` or `ghp_` |
| **GitHub doesn't know this token** | A typing slip, or the token was deleted or has ended | Copy the whole token again. If it ended, press **Create the token again** |
| **It cannot open ‹repository›** | The repository was not picked on GitHub, or an organization has not approved the token yet | Pick it on GitHub under *Only select repositories*, or ask an owner of the organization to approve; then press **Check again** |
| **It cannot write there** | The token may only read (on GitHub, *Contents: Read-only*), and this row needs to write. The Curator asks GitHub the way a backup does before it sends, and sends nothing | Press **Create the token again**: the form asks for **Contents: Read and write**. Or change the token on GitHub (**Update**, see above), then **Check again** |
| **GitHub gave no clear answer about writing there** | GitHub could not be asked whether this token may write | **Check again** in a moment; **Save** waits until GitHub has answered |
| **GitHub could not be reached** | No internet, or GitHub is down | Check the connection, then **Check again** |
| **GitHub asks to wait a little** | Too many questions to GitHub in a short time | **Check again** in a few minutes |
| *GitHub says "Cannot find the specified resource owner"?* | You are a guest in somebody's personal repository. GitHub gives guests only the older kind of token | Press **Then you need the older kind**. Read the warning: that token opens everything your account can open. The Curator uses it for that one repository. Choose an end date on GitHub |

**An organization may have to approve.** If the repository belongs to an organization, an owner of it may have to approve your token first. Leave the step open, and press **Check again** after the approval. If you close the step, you paste the token again.

**When a row needs you later.**

| The row says | What it means | What to do |
|---|---|---|
| **Stopped working** · *GitHub refused it* | The token was deleted, or GitHub no longer accepts it | **Replace** |
| **Stopped working** · *It ended on 16 Aug 2027* | Its end date has passed | **Replace** |
| *Ends in 9 days* | From 14 days before the end, Setup counts it | **Replace** before that day, and nothing stops |
| **Can't write there** | The token may only read | **Replace** with one that may write |
| **Can't open it** | GitHub does not let it in; an organization may have to approve | Approve, or **Replace** |
| *‹repository› is not in this token* | You started to plan a project whose repository the token does not include | **Add ‹repository›** |

**Remove a token.** A **Your code** token: its step has **Remove the token**, then **Remove the token** again to confirm. Backup's token goes when you **Disconnect…** on the Backup page; a Shared Brain's when you **Leave** it. The token still exists on GitHub: delete it there too (GitHub › Settings › Developer settings › Personal access tokens).

**Good to know.** Each computer has its own tokens; Backup never carries them. On a second computer you add them again. A token you saved in an earlier version under Settings › Knowledge folder is still there, as the row **Your code**: you enter nothing again.

### Connect Backup, step by step

**What it is.** Backup keeps your knowledge folder (your wiki, conversations and your projects' handoffs) in your own private GitHub repository, and brings it to your other computers.

**Before you start** you need a GitHub account and an empty private repository: on GitHub press **New**, give it a name, choose **Private**, tick nothing else, **Create repository**, and copy its address.

**Steps**

1. Press **Backup** at the bottom of the rail, then **Connect Backup…**. Setup opens beside the page.
2. **Your backup repository on GitHub**: paste the address.
3. Choose one:
   - **Send this computer's folder**: for your first computer. This folder becomes the backup.
   - **Start from GitHub's copy**: for a computer that joins. Your knowledge folder comes from your backup.
4. Make the token right in the step: **Create the token on GitHub**, pick your backup repository under *Only select repositories*, **Generate token**, copy, paste. The Curator says what the token opens ([the token steps](#github-access-step-by-step)).
5. Press **Connect Backup**.

**What you see when it worked.** *Connected to your backup on GitHub.* From now on, press **Back up now** on the Backup page when you start and when you stop working: it brings in what is new on GitHub, then sends what is new here.

**What Setup asks first.** Nothing is sent or replaced before you answer.

| Setup asks | What it means | Your choice |
|---|---|---|
| **Starting from GitHub's copy would overwrite …** | Some files here differ from GitHub's | **Merge — keep both** combines them and deletes nothing here (files you deleted here may come back). **Overwrite my local files** replaces them; what is here now can't be brought back |
| **It can't be connected that way** | GitHub already has files, so sending this folder would overwrite them | **Merge — keep both** |
| **Before you connect** | Folders that are not domains would go up too | **Connect**, or **Connect, and leave out** those folders |
| **This folder is already backed up** | Another copy of The Curator on this computer backs up the same folder to the same repository | **Connect**: this copy joins that history; nothing in your folder changes |
| **Another copy of The Curator already backs up this folder** | …to a different repository, often an older install | **Use that repository instead**, or **Set that connection aside** (its folder is renamed, never deleted) |

**When it did not work.**

| You see | What to do |
|---|---|
| *Paste your backup repository's address first.* | Paste the address from GitHub |
| *Paste a GitHub token first.* | Make and paste the token (step 4) |
| *Backup could not be connected. Nothing was changed.* | Read the sentence under it; the [error list](errors.md#backup) says each one |
| *Connected …, but not everything could be backed up: Backup shows what.* | Open the Backup page: it names the files and why |

**The second computer.** Install The Curator there, then the same steps with the **same repository**, a token for this computer, and **Start from GitHub's copy**. Do not create a domain first: press **Get it from GitHub** in the empty **Your brain** ([every step](#your-brain-is-empty-three-ways-to-begin)). Your domains and projects appear.

### When both computers changed the same file: a kept copy

**What it is.** If you changed the same part of one file on two computers before backing up, Backup keeps both texts: the other computer's in the file, and this computer's beside it in a **kept copy** named `<file>.kept-<this computer>-<time>`.

**What you see.** The result of **Back up now** says so in one sentence and names the file. The kept copy is not a page: it does not show in your wiki or in Obsidian's graph. It travels with the backup, so both computers have it.

**What to do.**

1. Open the file and its kept copy side by side (in Obsidian, or any text editor).
2. Put into the file what you want to keep.
3. Delete the kept copy.
4. Press **Back up now**.

Backup never deletes a kept copy: if the same file conflicts again before you looked, a second copy is added beside the first and the result says an earlier copy is still there. A handoff never needs this: the later save stands whole. Records (the adding record, the log, Health answers) keep both computers' entries by themselves. Details: [Backup](sync.md#when-both-computers-changed-the-same-file-v4200).

### The Tasks page, step by step

**What it is.** When one agent plans the work for the others ([Let one agent plan](multi-harness-guide.md#let-one-agent-plan-orchestrate)), the project's first tab is called **Tasks**. It is one page that shows every task, who has it, and what waits for you.

**How to read it, top to bottom**

1. **Needs you**, in amber. Amber always means *you*: a question from an agent (**Waits for your answer**), a change only you merge (**You merge this one**), a task that waits for your yes. Each row has one button.
2. **The goal**: what the agent that plans works towards.
3. **Who builds what.**
   - You alone, with at most 12 tasks: a box per agent with the task it is on and what comes after.
   - Several people, or more than 12 tasks: one row per person (alone: per agent), one column per state, and large numbers on top.

**The six states**

| State | What it means |
|---|---|
| **To do** | Not started. *after T-004* means it waits for another task |
| **In progress** | An agent is on it |
| **In review** | The work is there and another agent checks it |
| **Blocked** | Only you can go on: an agent asks you something |
| **Merged** | Done: the change is part of the project |
| **Canceled** | Stopped on purpose |

**Finding your way**

| You press | You get |
|---|---|
| A task, anywhere | Its pop-up: its state, its latest handoff and its way so far. **‹** and **›** go to the next task |
| A person | Everything of theirs; the rest folds to one line. **Show all** lets go |
| A large number, such as **14 Merged** | Those tasks |
| The goal | The goal and the decisions. **Read the whole plan** opens all of it ([below](#read-the-whole-plan)) |
| **Find a task** | Type a number (*17*) or words of the title. **Esc** clears it |
| **Earlier** | The whole page as an earlier plan had it. Nothing can be answered there. **Back to now** returns |

**What Earlier can show.** The app keeps each plan from the first plan saved with version 4.20 on. Before that there is no board, and the page says so (*The app keeps earlier boards from the next saved plan on.*). When another person plans, your computer has no earlier boards (*Another person plans this project, …*).

<a id="read-the-whole-plan"></a>**Read the whole plan.** The plan is one text, and the page shows only its goal and tasks. To read all of it, with the decisions, the notes for a review and what changed:

1. Press the goal, then **Read the whole plan**. In Pro, press **SPEC.md · version N** beside *Who builds what*.
2. It opens at the right, for reading. The top says who wrote it and when.
3. **Esc** closes it. The same text opens from [What they read › Plan](#what-they-read--what-every-agent-reads-first).

You cannot edit it here: only the agent that plans changes it. To change something, tell that agent. While you look at **Earlier**, the plan is not offered, because the file is always the plan of now.

**Answering a blocked task.** Its row in **Needs you** says the agent's question. Press its button: it copies a reply for the agent that plans. Paste it into that agent and write your answer at the end.

### Merged on GitHub: how the app sees your merge

**What it is.** When a task is in review and names a pull request (a finished change waiting on GitHub), The Curator asks GitHub whether you merged it. It only reads; it never changes anything on GitHub.

**When it asks.** When you open the project's page, and when you come back to the window. Never in the background.

**What you need, once.**

1. The project's folder set on this computer (Setup › the project › folder), or a project whose documents come from that GitHub repository.
2. A **Your code** token for the repository's owner in [GitHub access](#github-access-step-by-step).

**What you see when it worked.** After you merge on GitHub and come back to the window, the task leaves **Needs you** and shows **Merged on GitHub** with the time. It says nothing about whether the change is already on your website or in your app. The plan file is not changed: the agent that plans updates it at its next `continue`, and is told what the app saw.

**When it cannot see it.** The row says *Merge it on GitHub, then tell ‹agent›.* and one line why:

| The line says | What to do |
|---|---|
| *The Curator has no GitHub token for this project's repository.* | **Add it in Setup**: it opens the right row of GitHub access |
| *GitHub does not show this repository to the saved GitHub token.* | **Fix in Setup**: add the repository to the token, or replace it |
| *The Curator does not know this project's GitHub repository: the project's folder is not set on this computer.* | Set the project's folder in Setup |

Until then, after you merged press **Copy the text for ‹agent›** and paste it into the agent that plans. *GitHub did not answer just now* means it asks again when you come back to the window.

### Reviews: asked, approved, and "reviewed an earlier state"

**What it is.** The agent that plans gives each task a reviewer, an agent from another AI company. The task says what the app really knows about that review.

| The task says | What it means | What you do |
|---|---|---|
| *Codex is asked to review* | A reviewer is named, but has not reported yet | Say `continue` in that agent |
| *Codex approved it* | The reviewer read the work and approved it | The change can be merged |
| *Codex asks for changes* | The reviewer wants changes | The builder fixes them; its next report starts a new round |
| *Codex reviewed an earlier state* | The builder reported again after the review: the review does not cover what is there now | Ask for a new review before a merge: say `continue` in the reviewer |

**Why a review can be outdated.** The reviewer names the builder's report it read. If the builder saves a newer report after that, the review is about an older state. A review that names a commit is also outdated when GitHub shows a newer commit.

**Who counts.** Only the agent the plan names as reviewer, never the agent that built the task. In a Team project only the person named as reviewer, with the agent that person accepted the review with. The team sees the result, the time and the commit, never the reviewer's note.

### New, rename and delete a project

**What it is.** A **project** is a notebook your agents share. It lives in a **domain** (a wiki), but your agents can read other domains too.

**Make a new one**

1. **Agents' brain** on the rail → **+ New project** at the top of the list.
2. Type a name (small letters, digits and dashes). The line under it says *Will be created as "…"*.
3. The domain under it is filled in. It only says where the project is stored.
4. Press **Create project**. You land on its page; the brief and the documents can wait.

**Rename one**

1. Find the small **···** menu: at the right end of the project's row in Agents' brain (it shows when you point at the row, and always on the open project), beside the name on its page, or in the wide Setup's map.
2. **Rename…**. Type the **New name**. The line under it helps: *It will be called "…"*, or *This is its name now.*
3. Press **Rename**.

**What happens:** its handoffs, documents and settings come along. An agent that still uses the old name opens it too, and your other computers get the new name with their next backup. The project's code folder may still say the old name: Setup shows that under the project as *still says the old name · agents still find it* (an update, never "another project"), with what it would change, and changes it only when you press. One press updates CLAUDE.md, AGENTS.md and the `.curator-project` file together, and Setup then shows **‹project› has changes to commit** with one request for your agent that names all three. The row goes by itself once git says they are committed and pushed (**They're committed** asks git again at once).

**Delete one**

1. **···** → **Delete…**.
2. One card shows what goes to the Trash (its brief, documents and handoffs) and what stays (your folder and your pages). If tasks are still open in it, the card says how many. With Backup on, your other computers follow at the next backup.
3. Press **Delete**. Nothing is typed (v4.26.0). One line says *‹project› is in the Trash*, with **Undo**.
4. Its code folder is not touched: The Curator's section in CLAUDE.md and AGENTS.md and the `.curator-project` file stay there. Remove them there, or use **Undo** in **Setup › Recent changes** while it is offered. Setup and Home say nothing more about a deleted project, and Setup never writes in its folder.

**Bring it back:** **Settings › Trash › Restore**. Its folder on this computer comes back with it. A new project made later under the same name starts with no folder: choose it in Setup.

**Two projects, one folder.** Choosing a folder another project already uses says so first (*‹project› already uses this folder…*); choose it again to use it for both. If that other project is deleted on this computer later, Setup can mark the folder as this one with one press, after a preview.

**When it did not work.**

| You see | Why |
|---|---|
| *This is the domain's own project. It is renamed or deleted with its domain, in Your brain.* | Each domain has one project of its own name |
| *This is a read-only copy of a Shared Brain, so its projects are not changed here.* | Change it where it comes from |
| *This domain already has a project called "…"* | Choose another name |
| A Team project asks you to leave or stop it first | A live Team project keeps its name; Setup › the project › **Work with other people** |

### Hide an agent harness you don't use, step by step

**What it is.** The Curator lists every agent harness it finds on this computer. One you never use can be hidden here.

**Steps**

1. Open **Setup**, then the agent's line under **Agents**.
2. At the end of its page press **I don't use this one**. The button is there only when nothing would be lost: it has no settings entry of The Curator's, no open connection, no task, and no use here in the last 14 days.
3. It is no longer listed or counted on this computer.

**Get it back.** The line **Hidden on this computer**, at the end of Setup's agents, lists the hidden ones, each with **Show again**. One also shows again by itself when you connect it or use it here.

**When it did not work.**

| You see | What to do |
|---|---|
| *It is connected on this computer. Remove it from The Curator first.* | **Remove from this computer…** on its page ([§5b](#remove-from-this-computer-v4180)) |
| *It is using The Curator right now, so it stays in the list.* | Quit that harness, then try again |
| *It has a task on one of your projects, so it stays in the list.* | Give the task to another agent first |
| *It used The Curator here in the last 14 days, so it stays in the list.* | It is in use: keep it |

### Another copy of a project, step by step

**What it is.** *The code folder of project ‹project› exists twice* means The Curator found a second folder holding the same project's code (a second checkout of the same repository). Up to v4.26.0 the row said *Another copy of ‹project› is on this computer*.

**Steps**

1. Press **Fix in Setup** on the row (or the word **Needs you**).
2. Setup asks **Which one is ‹project›'s folder?** and shows both: the one set now (**Keep this folder**) and the other one (**Use this folder**).
3. Press the button of the right one.

**What you see when it worked.** *‹project›'s folder is … The other copy stays where it is; you are not asked about it again.* The count in Setup falls by one. If the other copy is gone by then: *There is no other copy of ‹project› on this computer any more.*

**Good to know.** Nothing is moved or deleted; The Curator only records which folder is the project's. A copy that appears later asks once more. Two spellings of the same folder (for example `projects` and `Projects` on a Mac, which does not tell capitals apart) are one folder, never a second one.

### Which skill is old, and how to update it

**What it is.** A **skill** is a short instruction file that teaches an agent how to use The Curator. There are two: `my-curator` (how to use your brain) and `curator-continuity` (how to continue from a handoff). Each version of The Curator ships its own.

**What you see.** **Update available** beside an agent, and on its card: *Its skill my-curator is from an earlier version of The Curator. It still works.*, followed by one sentence on what is new.

**Most agent harnesses:** press **Update…** on the card, read what changes, press **Update**. A copy that you changed yourself is never replaced.

**The Claude app** keeps its skills in your Claude account, so you upload them yourself. The card shows three steps:

1. Press **Download my-curator.zip** (and/or **Download curator-continuity.zip**: only the old ones are offered). One press, one file.
2. In the Claude app open **Customize › Skills › Upload a skill** and choose the file. It replaces the one that is there.
3. Come back and press **Check again**.

When this computer still sees the old one: *The Claude app may need a while, or a restart, to bring the new one here. Nothing is wrong meanwhile.*

### A Team project, from the first day

**What it is.** A **Team project** is one list of tasks for several people who trust each other, each with their own agents, on their own computers and their own AI plans. It runs through a private GitHub repository.

**What you need.** Each person: The Curator 4.19 or later, a GitHub account, and at least one connected agent. The person who starts it: a project on which one of their agents has saved once.

**Start it (the owner)**

1. **Setup** → the project → under **Optional**, **Work with other people**.
2. Choose people you already share a Shared Brain with, or **New people**.
3. For new people: **Create a repository on GitHub** (private, empty; best in a free GitHub organization), paste its address, **Continue**. Then the token step: **Create the token on GitHub**, pick that repository, paste, **Check and continue**.
4. Read what the team sees, then **Start the Team project**.
5. Give each person access on GitHub (the button opens the right page; in an organization they need the role **Write**).
6. **Copy the invitation** and send it. It holds no password.

**Join it (everybody else)**

1. Accept GitHub's invitation (an email from GitHub).
2. **Setup** → **Team** → **Join with an invitation**. Paste the invitation, **Continue**.
3. The token step: **Create the token on GitHub**, pick the team's repository, paste.
4. Check the name and what is shared, then **Join the project**. Joining starts no work.

**A task, from offer to done**

1. The agent that plans gives a task to you. Home and the project show **Read the task…**.
2. Read it, choose which of your agents does it, press **Accept**, or **Decline**.
3. Say `continue` in that agent. It works on your computer, on your AI plan.
4. The others see the new state and a short handoff within a few minutes while The Curator is open on both sides.
5. Can't go on? Open the task and **Give ‹task› back**.

**What the team sees and never sees**

| The team sees | Stays with you |
|---|---|
| The goal, decisions and tasks; who does each, its note, its pull request, how far it is; a short handoff per task (you can switch it off); a review's result, time and commit; your name, GitHub account, agents and computer names | Your brief, full handoffs, wiki pages, conversations, keys and tokens |

**Read it yourself:** Setup › the project › **Work with other people** › **Everything that was sent**.

**When it did not work.**

| You see | What to do |
|---|---|
| *GitHub does not let you into the team's folder.* | Accept the email invitation; or **Copy a message to ask for access**. In an organization an owner may have to approve the token. Then **Try again** |
| *GitHub did not accept your GitHub token for the team's folder.* | Replace it in [GitHub access](#github-access-step-by-step) |
| *The GitHub token on this computer belongs to another person than the one who joined.* | Use a token of your own GitHub account |
| *This computer needs your GitHub token to take part in the …* | On your second computer: **Add the GitHub token** of the same account, or **Not on this computer** |
| *Everyone on the internet could read the team's folder, so nothing is sent.* | Make the repository private on GitHub |

More: [Several people, a Team project](multi-harness-guide.md#situation-3-several-people-a-team-project).

---

## 5d. Step by step: what is new in v4.21.0

This chapter lists each new thing of version 4.21.0, with the steps or the place where they are taught in full. You can read one part alone.

In this chapter:
[Your brain on your phone](#your-brain-on-your-phone-and-on-the-web) ·
[Claude Code in the terminal](#claude-code-in-the-terminal-is-its-own-agent-harness) ·
[Rename or delete a project with a code folder](#rename-or-delete-a-project-that-has-a-code-folder) ·
[Home's new order and its map](#homes-new-order-and-its-map) ·
[The Agent harnesses tab](#the-agent-harnesses-tab-two-sections) ·
[One look for everything you can do](#one-look-for-everything-you-can-do-the-action-chip) ·
[Settings, simpler](#settings-simpler)

### Your brain on your phone and on the web

**What it is.** Claude and ChatGPT on your phone, on claude.ai and on chatgpt.com can now **read** your brain and your projects, through a small server of your own on a free Cloudflare account. **Where:** Setup › **Claude & ChatGPT** (the last row under **Agents**). **You need:** Backup connected and backed up once, a free Cloudflare account, about 10 minutes. Every step, with pictures: [§15c Your brain on your phone](#15c-your-brain-on-your-phone-claude--chatgpt).

### Claude Code in the terminal is its own agent harness

**What it is.** Claude Code runs in two places, and each has its own connection to The Curator:
- **the Claude app's Code tab**, part of the Claude app's row; it uses the Claude app's settings;
- **Claude Code (terminal)**, the command-line `claude` (also in VS Code and JetBrains); it keeps its own settings in `~/.claude.json`.

Connecting the Claude app does **not** connect the terminal. Until v4.21.0 the terminal's row said *Connected in the Claude app only*, which read like "connected". It now says plainly **Not connected in the terminal**, with *the Claude app has its own connection, and the terminal needs its own*.

**Steps to connect the terminal:**
1. Open **Setup › Agents** and press **Claude Code (terminal)** (or **Connect another…**). (Setup's list shows the terminal only once it has a connection of its own.)
2. Press **Connect** on its card (or **Connect it for me**). After a preview, Setup runs Claude Code's own command for you (`claude mcp add … --scope user`).
3. Start a new Claude Code session in the terminal and ask it something about The Curator.

**What you see when it worked:** the row says **Connected**, and `claude mcp list` in a terminal lists `my-curator`. The Claude app's settings file is not touched.

**A call named "Claude Code" while the terminal is not connected.** The Claude app's Code tab calls and saves under the same name, *claude-code*. So while the terminal has no connection of its own and the Claude app has one, such a call or save is the Claude app's, not the terminal's: Setup does not list the terminal for it, never says *Connected · entry not found* or *lost its connection* for it, and a project never reads it as ready. Its card shows the call quietly, without a ✓: *A call named Claude Code, 4 days ago*. Pro adds why.

### Rename or delete a project that has a code folder

**What it is.** Renaming or deleting a project now leaves nothing confusing behind in Setup or on Home.
- **Rename:** the project's code folder may still say the old name. Setup shows it as an update, *still says the old name · agents still find it*, and one press updates CLAUDE.md, AGENTS.md and `.curator-project` together. Then **‹project› has changes to commit** stays only until git says those files are committed and pushed.
- **Delete:** a deleted project has no Setup, no Home row and no *has changes to commit* any more. The Curator never writes in its folder again. What The Curator's files left there you can remove (or **Undo** in Setup › Recent changes while it is offered). **Restore** in Settings › Trash brings the folder back with the project; a new project of the same name starts with no folder.

The steps: [New, rename and delete a project](#new-rename-and-delete-a-project).

### Home's new order and its map

**What it is.** Home now reads from the top: **Needs you** (red, then amber), **Who is working where**, **Activity** (Pro), a new map **How your knowledge moves**, the three brain cards, and **When you have time**.

The map shows where your knowledge goes, in three places: **this computer** (your agent harnesses reach your brain through My Curator), **your GitHub** (Backup and your Shared Brains) and **elsewhere** (your other computers, your team, Claude & ChatGPT). Each place is a door: press it to go there, or to the Setup step that sets it up. Who is working where shows at most four agent harnesses and two other computers, and names the rest on one line. Every detail: [§7d Home](#home--what-needs-me-anywhere).

### The Agent harnesses tab: two sections

**What it is.** **Agents' brain › a project › Agent harnesses** now says each fact once, in two sections:
1. **Which agent harness can pick this project up**: one row per harness (Simple: a grid; Pro: a table with *Connected*, *Last read or save*, a column per other computer and *Can continue here*).
2. **Instructions and skills**, in both layouts: each instruction file and each skills folder on this computer once, with who reads it and one state (**Up to date**, **Update available**, **Instructions old**, **Not checked here**).

When a harness needs its skills or its instructions, the press lives on that file or folder row only; the harness row says why with a ◆ word and no second button. Every detail: [§13e](#13e-connecting-an-agent-harness-in-the-app).

### One look for everything you can do: the action chip

**What it is.** Everything you can press to fix or update something now looks the same on every screen: an amber **◆**, the action in a word, and **›**, for example **◆ Set folder ›**, **◆ Update ›**, **◆ Connect ›**, **◆ Add skills ›**. An empty ring now means only *not yet*, never *do this*. An optional update keeps its place: it is drawn as the chip where it has a door, but it is never counted as something that needs you. The **Setup for this project** button wears Setup's own mark from the rail (the gear belongs to Settings). The table of marks and colours: [Buttons and marks — what the look tells you](#buttons--what-the-look-tells-you).

Versions are said as one fact line: *v4.19.0 here · v4.20.0 available*.

### Settings, simpler

**What it is.** Settings keeps its four tabs (**General · AI model & keys · Knowledge folder · Trash**), with less on each: a heading and one card of rows per part, and each tab's explanation behind an ⓘ beside its title. **Verify AI connection** moved to **AI model & keys**, beside your keys. The knowledge folder is one row (path, counts, **Copy**, **Choose folder**). Every row: [§16 Settings](#16-settings).

---

## 5e. Step by step: what is new in v4.22.0

v4.22.0 is about exactness: what you put in comes out the same, or you are told.

| What is new | Read |
|---|---|
| Setup is six blocks in one fixed order, and keeps up with what you do | [Setup in six blocks](#setup-in-six-blocks) |
| The Backup page is a live picture, and a backup is finished when your notes are on GitHub | [Watching a backup](#watching-a-backup) |
| Claude & ChatGPT: **update your server once**, and it is now called **My Curator Cloud MCP** | [Claude & ChatGPT: update your server once](#claude--chatgpt-update-your-server-once) |
| Pages of a long source that could not be written are said on its row, with **Write them** and its price | [Pages that were not written](user-guide.md#pages-that-were-not-written-v4220) |
| A PDF's tables keep their columns, and pages with no text are named | [Supported file types](user-guide.md#supported-file-types) |
| The full text of every source is kept, and goes to your own private GitHub with Backup. **Read the warning**. Sources added before only after a press | [The full text of a source](user-guide.md#the-full-text-of-a-source) |
| Ask and your agents look up exact figures, dates and names, and a cited source opens at its line | [Exact figures, dates and names](user-guide.md#exact-figures-dates-and-names) |
| The handoff before this one is kept | [Working state](user-guide.md#13b-working-state--carrying-context-between-sessions) |
| A task an agent finished shows **Done** | [Let one agent plan](multi-harness-guide.md#let-one-agent-plan-orchestrate) |
| Team's brain shows both of two facts that disagree; **every computer that presses Combine must be on 4.22.0** | [Home and Team's brain](user-guide.md#7d-home-and-teams-brain) |
| Backup keeps your copy of a file it leaves out, before GitHub's of the same name comes in | [Files Backup leaves out](user-guide.md#files-backup-leaves-out-are-never-replaced-without-a-copy-v4220) |
| The Map steps down only when it is the map that is slow, and tries again after an hour | [The Map](user-guide.md#how-much-the-map-draws-on-this-computer) |
| Estimates and costs count a model's hidden thinking | [Ask your brain](user-guide.md#9-ask-your-brain) |

### Setup in six blocks

**What it is.** Setup shows everything on this computer in one order that never changes: **What is left**, **Start**, **GitHub and your computers**, **Agents**, **Team**, **Projects**.

1. Open **Setup** (bottom of the rail). The head says **Setup · N left**: only what needs you is counted.
2. Read the card on top and press its one button (**Connect…**, **Update…**, **Add an API key** and so on). You see every change before anything is written.
3. The row that needs you has a mark **where it is**. Press it to open it; **Back** returns.
4. A connected agent that has not asked anything yet reads **Waiting**: restart it, ask it *list my domains*, and it turns ✓ by itself.
5. Updates stand under **When you have time**. They are never in the number.
6. After you save a key, make a domain, connect an agent or set a folder, everything on screen changes at once. No reload.

More: [Setup, the panel](user-guide.md#what-setup-is).

### Watching a backup

1. Open **Backup**. The picture shows this computer, GitHub, your other computers and (if set up) Claude & ChatGPT, with one line under it.
2. Press **Back up now** and watch each step happen. The line says what is going on.
3. **Your knowledge is backed up** means GitHub has your notes. If you use Claude & ChatGPT, their copy is made after that; you can leave the page.
4. A failure stops at its place with one button: **Try again** or **Fix in Setup**.

More: [The Backup page](user-guide.md#the-backup-page-v4120-live-since-v4220).

### Claude & ChatGPT: update your server once

1. Update The Curator on **every** computer first.
2. **Setup** → the **Agents** block → **Claude & ChatGPT**. The page says **Update available**: press **Update**.
3. Press **Create the Cloudflare token**, create the token on Cloudflare, paste it, press **Update my server**. Your address and sign-ins stay.
4. The server is now called **My Curator Cloud MCP**. An app you added before keeps its old label and works the same.

A new set-up is four steps and two live pictures: [Your brain on your phone](user-guide-phone.md#15c-your-brain-on-your-phone-claude--chatgpt).

---

## Links into the rest of the user guide

Links above that point outside this page land here.

- <a id="your-brain-is-empty-three-ways-to-begin"></a>[Your brain is empty: three ways to begin](user-guide.md#your-brain-is-empty-three-ways-to-begin)
- <a id="what-they-read--what-every-agent-reads-first"></a>[What they read — what every agent reads first](user-guide.md#what-they-read--what-every-agent-reads-first)
- <a id="remove-from-this-computer-v4180"></a>[Remove from this computer (v4.18.0)](user-guide.md#remove-from-this-computer-v4180)
- <a id="15c-your-brain-on-your-phone-claude--chatgpt"></a>[15c. Your brain on your phone (Claude & ChatGPT)](user-guide-phone.md#15c-your-brain-on-your-phone-claude--chatgpt)
- <a id="home--what-needs-me-anywhere"></a>[Home — what needs me, anywhere?](user-guide.md#home--what-needs-me-anywhere)
- <a id="13e-connecting-an-agent-harness-in-the-app"></a>[13e. Connecting an agent harness in the app](user-guide.md#13e-connecting-an-agent-harness-in-the-app)
- <a id="buttons--what-the-look-tells-you"></a>[Buttons — what the look tells you](user-guide.md#buttons--what-the-look-tells-you)
- <a id="16-settings"></a>[16. Settings](user-guide-reference.md#16-settings)

---

## 5f. Step by step: what is new in v4.23.0

**In one sentence:** The Curator has two levels now. **Pro off** shows your knowledge and the next thing to do. **Pro on** shows the work of all your agents over time, on one page: Home. Every other page is one version, complete for everyone.

Read the walk-through for what you use:

| What changed | Walk-through |
|---|---|
| **Home**: what needs you, an ask box, **Carry on** | [Home](user-guide.md#7d-home-and-teams-brain) |
| **Pro's Home**: one line per project, one box per day | [Pro](user-guide.md#7c-simple-and-pro) |
| **A project is one page** (no tabs) | [The project page](user-guide.md#project-context--what-the-screen-shows) |
| **Ask** has **Options** for the model, length and project | [Ask, step by step](user-guide.md#ask-step-by-step) |
| **Pages** as **Rows** or **Table** | [Pages](user-guide.md#rows-or-table) |
| **Backup**: one page, a changes panel | [The changes panel](user-guide.md#the-changes-panel) |
| **Refresh** of a document linked to GitHub or a folder is back | [Refresh a linked document](user-guide.md#refresh-a-linked-document) |
| **Rename** this computer | **Backup** (under this computer in the picture) or **Setup › GitHub and your computers** |

<a id="where-did-it-go"></a>

### Where did it go?

| Before | Now |
|---|---|
| Home: **Who is working where** | Pro's Home (the work of all agents); Setup › **Agents**; the menu bar icon |
| Home: **How your knowledge moves** (the map) | Gone. Team's brain, Backup and Setup show each way |
| Home: the three brain cards | **Carry on** and the rail |
| Home: this computer's name, **Rename** | **Backup** or **Setup › GitHub and your computers** |
| Home: "changes since your last backup" line | **Backup**; the number on the rail |
| Home: activity of the last 24 hours (Pro) | Pro's Home |
| Project tabs **Handoffs**, **Agent harnesses**, **What they read** | One page; panels at its foot |
| The time line of handoffs, **How it travels** | **All handoffs ›** (until v4.24.0: *Every save*); Pro's Home. A broken way is still said on the page |
| The page **Agent harnesses, this computer** | **Setup › Agents** |
| Ask: model, length and project (Pro) | **Options** under the box, for everyone |
| Ask: the cited pages' table (type, links) | Numbered chips; press one to open the page |
| Ask: model, time, tokens and rates (Pro) | **What it read ›** |
| Ask's head: **Show the map** | Back at the same place since v4.24.1; **Show on the map** under each answer stays |
| Pages table, **Columns**, **Wiki · Foundations · All** (Pro) | Choose **Table** on the Pages tab |
| **Domain files** (Pro) | A filter on the Pages tab, for everyone |
| Health: the table of checks with **Last repair** (Pro) | *8 checks, 7 clear*; repairs in **Recent changes** |
| Backup's tabs **Changes** and **Connection** | **N to send ›** and the **Connection** row |
| Settings' rates, **All models**, spending limits (Pro) | The fold **All models and spending limits** |
| Settings: the full table of system checks (Pro) | The fold **Every check** |
| Team's brain: facts and tables (Pro) | The person's or connection's panel |
| **More in Pro** lines and **Turn on Pro** buttons | Gone |

