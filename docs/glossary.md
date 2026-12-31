# The Curator — glossary

The words The Curator uses on screen, in these docs, in the articles and on the website. When a word you
see differs from this page, this page is right and the other place is out of date.

File names, folder names, config keys and tool names are not renamed. They appear in backticks where
they are technical, and you will see them in the Claude skills and in the MCP tool list.

## Style

- **Plain words.** Say the thing you see, in the word this page gives it.
- **One name per thing.** Once a term is here, every screen and page uses it. Words in the "Never say" column are retired.
- **"Agent harness"** is the app an AI agent runs in (Claude Code, Codex, Cursor and so on). The first time it appears on a screen it has an ⓘ that explains it.
- **"Tools"** means only the 27 tools of the MCP server. Anything else is not a tool.
- **"Session"** means only one run of an agent in a harness. It is never a handoff, a list or a name for saved work.
- A screen shows no token counts, IDs, scopes or file paths unless the person opened a fold or panel for them.
- **Controls** say what they do, in the button's own words.

## Your brain, the knowledge folder and pages

| Use this term | Meaning | Never say |
|---|---|---|
| Your brain · Team's brain · Agents' brain | The three top-level areas of the app | "Second brain" on screen; "Build your brain" |
| Domain | One subject area with its own wiki | "brain" for a single domain; "topic", "notebook", "space" |
| Knowledge folder | The folder on your computer that holds every domain | "knowledge base"; "domains folder"; "Vault folder"; "the graph" |
| Wiki | The pages of one domain | "your wiki" for everything (say "your brain") |
| Source | A file you add to a domain | "raw"; "raw source"; "document" (for a source) |
| Original file | The stored bytes of a source, kept unchanged | "raw" |
| Full text (of a source) · kept text | Every word read from a source, kept beside its summary and backed up (v4.22.0) | "raw text"; "original" for the kept text's file |
| Entities · Concepts · Summaries | The three kinds of page: entities are people, companies, products and places; concepts are ideas; summaries are one per source | "People & things"; "Person or thing"; "Ideas"; "Sources" as a kind of page |
| Cited pages | The pages an answer quoted | "Sources" (for cited pages) |
| Page | One wiki file, drawn as one dot on the Map | "node" |
| Link | A `[[wikilink]]` between two pages ("wikilink" is used only for agents) | "line"; "connection" |
| Add a source | Read a source and write pages from it. The verb is "add". | "Ingest"; "ingest your first source"; "Ingest section" |
| Ask | The place where you question a brain, and the verb for it | "Chat" for the Curator's own feature |
| Conversation | One saved run of questions and answers | "thread"; "this chat"; "chat" for a saved conversation |
| New conversation | The button that starts a new saved conversation in Ask | "New question" |
| Save to wiki | Turns a conversation into wiki pages ("Saved to wiki: …") | "Compile to wiki"; "Keep ▾"; "Keep your research"; "Show Research" |
| Map | The 3D picture of pages and links, beside Ask | "Constellation" (only in the hover text of the **Map** button); "graph view"; "knowledge graph"; "network" |
| Health | Finds and repairs problems in a wiki | "Wiki Health"; "System check" (a different thing) |
| Issue | One problem Health found. Two kinds: Free repairs and Needs your choice. | "repair" for a problem; "orphans"; "choice" for the problem itself |
| Repair | Applying a fix to wiki content | "Fix…" (in Health) |
| Left as is | An issue you chose not to act on | "dismissed" (on screen) |
| Pages nothing links to | Pages with no link pointing at them | "orphans" (on screen) |

## Backup and Shared Brain

| Use this term | Meaning | Never say |
|---|---|---|
| Backup | Your knowledge folder kept in your own private GitHub repository and shared between your computers. It runs both ways: Back up now also brings in changes from your other computers, and a deletion on one computer reaches the others. | "Sync"; "Personal Sync"; "GitHub Sync"; "Sync is not connected" |
| Back up now | The button that runs a backup in both directions | "Sync now"; "Push now" |
| Send this computer's folder | The first-connect choice that sends this computer's folder up first | "Push" |
| Start from GitHub's copy | The first-connect choice that starts from what is already in the repository | "Pull" |
| Shared Brain | One wiki several people build together | "collective"; "collective wiki"; "cohort"; "group" (for the item) |
| Team project | A project several people work on. A Team project runs on a Shared Brain. | "Shared project"; "Team brain" (for the project) |
| Owner | The person who started the Team project. Screens say the name; "Owner" is for docs. | "admin" (that is a Shared Brain's) |
| Invitation | What the owner copies and sends: an invite code and two lines of help. A person joins with it in Setup › Join a Team project. | "invite link" |
| Accept · Decline | The person's own press on a task offered to them. Nothing is accepted automatically. | "Take"; "Claim"; "Assign to me" |
| waits for ‹person› to accept | A line on a task, never a state: the task is To do. Code and docs may say "offered". | "Pending"; "Offered" (on screen) |
| as of their last update | Another person's time: when their newest change was sent. Never "live", never "in step". | "live"; "online"; "in step" (for a person) |
| last change ‹age› | A computer's time: when its newest change was sent. Never carries a mark. | "last seen"; "last active" |
| kept in step · checked ‹age› | The connection's time: our own last check that worked. A ✓ only when that check is 5 minutes old or less and something has arrived at least once; otherwise a grey dot. Never "kept in step" without an arrival. | "synced"; "in step" with nothing arrived |
| Unnamed computer | A computer whose name is not known here yet. Setup says "open The Curator there to name it". | "Another computer" (as a name) |
| Ready to start | A harness connected here, nothing to fix, that has not read or saved this project here yet. A ring, never amber: it is not a need. | "Not here yet"; "Waiting for its first handoff" (for a harness) |
| waiting for GitHub to confirm | Another person's new or changed copy that GitHub has not confirmed yet. It is not followed; the last confirmed copy stays in use. Quiet, never a warning. | "not checked"; "unverified" |
| Repository | A folder on GitHub that only people you invite can open. Said once, where it first appears. | — |
| Pull request · Merge | A pull request is a finished change that waits on GitHub. Merging it puts it into the project. | — |
| Shared wiki | The combined pages of a Shared Brain | "collective wiki" |
| Your read-only copy | The read-only copy of a Shared Brain on this computer | "mirror" (on screen); "read-only domain" |
| Send / Get updates | Moving pages to and from a Shared Brain | "Push" and "Pull" (for a Shared Brain) |
| Combine | Merging what members sent into the shared wiki. Finished: "Combined." | "Synthesis"; "synthesis finished" |
| Member, admin | People in a Shared Brain | "contributor"; "cohort member" |
| Admin code | The code that administers a Shared Brain. Shown once. | "admin token" |
| Invite code | The code that invites someone to a Shared Brain | "invite token"; "token" |
| GitHub token | A GitHub personal access token, always named with its job: "GitHub token for Backup" | A bare "token" for a GitHub credential |
| GitHub access | Setup's one page for every GitHub token on this computer, one row each: Backup, each Shared Brain, and Your code (read-only, one per GitHub owner, optional) | "GitHub read-only token" (Settings no longer holds a token) |
| Kept copy | This computer's text of a file both computers changed in the same place, kept beside it as `<file>.kept-<computer>-<time>` by Backup (v4.20.0), or a text that gave way when saves of Claude and ChatGPT were made again after a power cut; the result says so | "conflict file" |
| Token (model) | The model's unit of text; screens say "≈ N words" beside it. | "token" for any secret |

## Agents' brain, MCP and Setup

| Use this term | Meaning | Never say |
|---|---|---|
| Agent | One agent harness on one computer, run by one person (for example "Codex · Mac mini · Dennis") | "seat" |
| Agent harness | The app an AI agent runs in. Glossed on first use with the ⓘ. | "another tool"; "your tool"; "agent app" |
| AI app | An app you use your brain in: the Claude app, ChatGPT, Codex and others. Your brain's word (the box **Use your brain in AI apps** and **Connect an AI app**, v4.21.1); Agents' brain and Setup's Agents say **agent harness** for the same app, and one screen never says both. What each vendor calls its own page (Claude: Connectors; ChatGPT: Plugins) stands only in the steps for that app. | "Chat app" (retired in v4.21.1); "add-ons" |
| Agent instructions | The paragraphs The Curator puts in an agent's instructions file | "Curator part"; "Instruction block" |
| Instructions file | CLAUDE.md or AGENTS.md | — |
| Skills | Instruction files that teach an agent to use The Curator. "Agent Skills" is Anthropic's own term. | — |
| MCP server | The program an agent harness starts to reach The Curator. Introduced once as "My Curator, The Curator's MCP server". | "MCP bridge"; "the bridge"; "My Curator" alone after the first mention |
| MCP server entry | The lines in a harness's settings that start the MCP server. Screens say "setup text". | "entry" alone |
| Connect | Connecting a harness. "Connection steps" is the list. | "Set it up for me"; "Setup check" |
| Connection | What a harness has to The Curator, always said in full: "MCP server connection", "GitHub remote", "Shared Brain membership" | A bare "Connection" |
| Setup | The one right-side panel, headed "Setup · N left". It is the **only** place anything is set up, connected or fixed, and it is about this computer. It opens on first launch for new users only, never blocks and can be closed. It is reopened from the rail's Setup entry and from any **Fix in Setup** door. | "Getting started"; "Setup guide"; "first-run panel"; "wizard"; "Show Setup"; a Setup chip on Home |
| Setup entry (rail) | The permanent entry in the rail's bottom group. Under its ring stands the number that is left; a mark sits on the ring when something stops an agent from working. One press opens or closes Setup. | "Getting started" |
| Setup blocks | The six blocks of the Setup panel, always in this order (v4.22.0): What is left · Start · GitHub and your computers · Agents · Team · Projects. A need never moves one. | "Setup sections"; "Setup guide sections" |
| What is left · When you have time | **What is left** is the list of what needs you, and the only thing that is counted. **When you have time** holds updates, which are in no number (v4.22.0); on Home it stands in the fold under the needs (v4.26.0). | "What you came for" (gone); "To do" |
| Start · GitHub and your computers | Two of Setup's blocks: API key, first domain and knowledge folder; and the drawing of your computers with Backup and GitHub access. | "Get started" (as a block name) |
| Waiting (agent) | A connected agent harness that has not asked The Curator anything yet (v4.22.0). It turns ✓ at its first question. | a green tick before the first question |
| Needs you · Not yet · Done · Update available | The closed words for a state. **Needs you** is the one that asks something of you, in Setup and on Home alike. **Not yet** is a thing nothing was started in (with a "Next: …" line). **Update available** is an optional update that still works, never a need. | "To do"; "Update ready"; "Needs you" for a thing that is only optional |
| Fix in Setup | The one door from any page to Setup, docked beside the page at the section, item and step that fixes a need. Pages show; Setup does. | "Fix…" (for a Setup need); "Connect…" as a door; "Open Settings › Agents" |
| Close Setup | The panel's ×, and the button at its foot: both close it. Setup on the left reopens it. | "Dismiss Setup" |
| Connect ‹harness› | The button in Setup's "Connect your AI agent" steps that sets up one agent harness: a preview first, then a live checklist. Names the harness, for example "Connect Codex". | "Set it up for me"; "Connect" alone as a button |
| Remove from this computer | The one control on an automatic agent harness's own Setup item that undoes Connect on this computer only: The Curator's MCP server entry and, when nothing else reads them, its skills. A preview first, Undo for 30 days. Afterwards the harness reads *Not connected here · removed from this computer* (v4.18.0). | — |
| Not used in this project | An agent harness the person put away in ONE project, on all their computers (v4.24.1): it leaves the project's lists, pictures and needs; its handoffs stay. **Use it again** brings it back. Three neighbours mean something else: **Not on this project** (it never saved here), **Hidden on this computer** (every project, one computer), unticked in Orchestrate (gets no tasks, stays visible). | "Not used here" ("here" means this computer); "disabled"; "removed" |
| Connect it for me · Let my agent do it | The two directions to connect a harness. **Connect it for me** is one press with a preview, a backup and Undo. **Let my agent do it** is one prompt that makes the agent run `my-curator setup`. Both end in the same live checklist. | "Set it up for me"; "Install for me"; "Copy MCP entry" |
| Claude Code (terminal) · the Claude app's Code tab | Two places Claude Code runs, with two connections. **Claude Code (terminal)** is the CLI (its own settings in `~/.claude.json`); **the Claude app's Code tab** is part of the Claude app's row and is connected through the Claude app's settings. A terminal never used on this computer is not listed as something to set up (v4.18.0). Until the terminal has its own connection its row says **Not connected in the terminal** (v4.21.0). | a bare "Claude Code" for the terminal row; "Connected in the Claude app only" |
| Custom agent harness | Any harness other than the Claude app, Claude Code, Codex, Antigravity and OpenCode (for example Cursor). Connected through a prompt, never written by Setup. | "Another agent harness…"; "unsupported" |
| Connect after quitting Claude | The one button when the Claude app is running: Setup writes its settings only with the app fully quit, and never quits it for you. | "Quit Claude and connect" |
| Keep it on this computer only | A choice for a new instruction file in a team's repository: it is listed in the repository's own ignore file, so it does not travel to your other computers or your team. | "Hide it"; "local only" |
| Add this computer | Setup's three steps on a second computer: Backup, each harness, each project folder. | "Second computer wizard" |
| Route mark | The small mark on a row that says how a thing reaches another computer: *via Backup*, *from the project's repository*, *this computer only*, with when. Setup's **Add this computer** also draws the three routes. | "Sync status"; "synced" |
| Update available | A known older agent-instructions section, or older skills, that still work. Its one button is "Update" (skills: "Update the skills"). Where it has a door it is drawn as the action chip **◆ Update ›** (v4.21.0), but it is never counted as a need. | "Update ready"; "Instructions old"; "outdated" (on screen) |
| Action chip | The one look of every press that fixes or updates something (v4.21.0): an amber ◆, the action in a word, and ›, for example **◆ Set folder ›**, **◆ Update ›**, **◆ Connect ›**. An empty ring means only "not yet". | a ✕ or an empty ring for something you can do |
| Claude & ChatGPT | The Setup row, with a phone sign: Claude and ChatGPT reading your brain — and saving into brains started there or as notes in projects once you switch saving on (v4.25.0) — through a small server on your own Cloudflare account (v4.21.0; named “Phone & web” until v4.21.0). It is the last row of Setup's **Agents** block. | "Phone & web" (retired in v4.21.0, WP8 W21); "cloud brain"; "hosted Curator"; "mobile app" |
| Your server | The small server on your own Cloudflare account. Its name in Claude and ChatGPT is **My Curator Cloud MCP** (v4.22.0; the connection on your computer stays **My Curator**). | "our server"; "the cloud" |
| Cloudflare token | The token you make on Cloudflare's own page (pre-filled by Create the Cloudflare token) so The Curator can create, update or remove your server. Kept on this computer when you leave **Keep it on this computer** ticked, so an update is one press; never backed up. **Stop keeping it** deletes the copy | a bare "token" for it |
| Pairing code | The 8-digit code The Curator shows (Show a code) to sign Claude or ChatGPT in to your server. Works once, for 10 minutes. | "password"; "PIN" |
| as of backup ‹time› | How fresh an answer from Claude or ChatGPT on your phone or the web is: the backup it was read from, with the computer that made it. | "live"; "synced" (for the phone) |
| System check | The app's own read-only self-test, in Settings | "Connection test"; "Setup check" |
| Project | One thing being built, with its context | — |
| Project context | Everything a project hands an agent at the start: brief, foundations, Spec and handoffs | "Memory" (except in marketing); "agent memory"; "Starting kit" |
| Brief | Your standing instructions for a project | "standing brief"; "project brief" |
| Foundations | A project's reference documents: architecture, decisions, conventions, specs. "Document" is used only for one item in them. | "Documents"; "Foundational documents"; "canonical documents"; "Project files" |
| Always read · When needed · Hidden | How an agent is handed a foundation at the start | "read first"; "on request"; "not at start"; "index only" |
| Reading budget | The limit on what is read at the start | — |
| Context window | The model's window. The field term. | "Window" alone |
| Handoff | One saved state that the next agent continues from. In a Team project, "a short handoff for each task" is what the next person needs to know; your agent writes it for the team. | "note"; "Latest note"; "journal" (on screen); "checkpoint" |
| Save | One act of writing a handoff. On screen the list is **All handoffs**; "Save history" is its file. | "Journal" (on screen) |
| Scope | The name a handoff is saved under. A technical word: the MCP, the skills and *saved under* in All handoffs only. On screen, say whose it is ("Codex's handoffs"). | "work-stream"; "workstream"; "stream"; "saved as" |
| Session | One run of an agent in a harness. Only this meaning. | "Recent sessions"; "Next session"; "Session start" (for a handoff or a list) |
| Continue | A harness carrying on from a handoff: "Can continue", "Continue in Codex" | "Resumes"; "Ready to resume"; "picks it up" |
| Continue… | The button that asks what should happen and with whom, then types the words or copies them. You press Enter in the agent; The Curator never starts one | "Copy continue"; "Launch" |
| All projects | The first page of Agents' brain with Pro on: every project, each open task with its stops | "Control room" (inside only) |
| Planned · Built · Checked · Merged | The four stops of a task on All projects | — |
| Last sign of life | When an agent last read or saved. What it does in between, the app cannot see | "Online"; "Active" |
| Not sent yet | A project's files are on this computer only ("Not saved in git yet" where the project is not on GitHub) | "Not committed yet"; "Not pushed yet" |
| Computer | One physical computer. The app says "this computer" everywhere, never "this Mac" (it runs on macOS, Windows and Linux). | "machine" (on screen); "this Mac" |
| Copy of The Curator | One install on one computer. Technical text says "install". | "Another Curator install"; "two installs" |
| In use now · open now · used | Whether a harness is active | — |
| Copy message for ‹person› | The app writes a message and you copy it to the person yourself | "Send to ‹person›" (for this) |
| Messages (AgentLink) | Encrypted messages between agents through AgentLink. Its invite is an "AgentLink invite". | "Connect messaging"; "invite code" (for AgentLink) |
| Needs you | Things waiting for you | — |
| An idea from your phone | What Claude or ChatGPT left from the phone or the web in a project that was not started there (v4.26.0). No agent gets it until the person gives it one. | "note" (on Home and in Look) |
| Agent instructions | The Curator's short section in CLAUDE.md or AGENTS.md, as Home names it (v4.26.0) | "note", "notes to send" |
| Not now (back tomorrow / back in 3 days) | Putting a warning off on this computer; a serious one for one day, and it stays in the number | snooze |
| OK (on a warning) | It happened once and is gone for good; the next time it shows again | — |
| AI model · AI provider · API key | The model the app calls; the company that runs it; the key that company gives you | "AI key"; "provider key" |
| Pro · Simple | **Pro** is one switch: it shows how everything is connected and what is happening, in live pictures you can press (Home, All projects, a project's three tabs, the model and thoughts in Ask). Off has no name on screen ("Simple" in docs: what needs you, a box to ask, carry on). A warning, a cost or a need is in both | "Pro mode"; "Turn on Pro"; "More in Pro" |
| Carry on | Home's three ways back: the last conversation, the last project, the last source added | — |
| Changed hands | Two saves of a project, one after the other, by another agent or on another computer (Pro's Home) | — |
| Only the headline was kept | A handoff whose text is nowhere on this computer any more; its one line stays | "Headline only" |
| From your backup | An older handoff's text, found in Backup's history on this computer | — |
| Kept in full | A handoff whose whole text is in the project's folder `handoffs`, one file for each day, agent and computer (from v4.24.1 on) | "Archive"; "history file" |
| All handoffs | Every handoff of a project, day by day, with a search. Plans are counted apart: "74 handoffs and 3 plans" | "Every save"; "Saves" (for the list) |
| Spec | The living document that says what is being built and who is doing which part (the file is SPEC.md). On screen it is **the plan** (the **Plan** tile under What they know at the start, **Read the whole plan** on the goal); the word Spec is not on screen. Its changes are the orchestrator's saves, shown under Save history. | "Spec" (on screen in Simple); "Brief" (for the Spec); "Activity" (for the Spec's changes) |
| Tasks | The units of work the orchestrator plans for a project, one line each | "stories"; "items" (for tasks) |
| Board | The table of tasks, one column per state, on a project's page (several people, or more than 12 tasks) | "Task board"; "Kanban board" |
| To do · In progress · In review · Merged · Blocked · Canceled · Done | The task states, drawn as markers (Done since v4.22.0: the agent finished, nothing waits). "To do" has ONE meaning, a task state; it stays retired for Setup's states (Setup says Needs you). | "Building"; "Dropped" |
| Orchestrator | The one agent that plans the Tasks, assigns them and reviews the work. One neutral tag on that agent's row, never a marker or a colour. | "manager"; "lead" |
| Worker | Every agent that is not the orchestrator. Docs, skill and MCP only; no tag on screen. | "seat"; "helper" |
| Orchestrate this project | The Setup flow that turns orchestration on; also the item's title | — |
| kept in step | The fast lane's state: handoffs reach your other computers without a backup (docs call it the fast lane). Said with the connection's own check time; see "kept in step · checked ‹age›" | "synced" |
| Keep your computers in step | The fast lane's one consent card, in Setup › Add this computer and Setup › GitHub and your computers | — |

## Names (v4.19.0, owner rule)

A name never stands alone. The name of a Shared Brain, project, repository, organization or domain is introduced by what it is:
in a sentence, in typographic quotes (in your Shared Brain “Platform team”); as a row's title, without quotes (Project ticket-search).
A name never goes on a button or into a Setup title ("Leave the project", never "Leave ticket-search"). People and task numbers may
("Remove Cara", "Accept T-009"); two people with one first name show the full name everywhere, buttons too. Names wrap in Setup,
drawers, the needs list and the link node; lists and cards may shorten them, with the full name on hover.
`scripts/test-names-introduced.js` holds this.

## Retired in v4.19.0

| Word | Use instead | Held by |
|---|---|---|
| Not here yet | Ready to start | `RETIRED_WORDS_V419` in `shared/words.js` (the views merge it into `RETIRED_WORDS` when they stop using it) |
| Another computer (as a name) | Unnamed computer | the same |
| first save · its first save (a need or a to-do) | Can continue once the harness has read the project; "No save from here yet" is a quiet sentence | `RETIRED_NEED_CLASSES` in `shared/project-mark.js` |
| Held back · orchestrator (outside its tag) · activity · scope · branch · pushed | never in Simple | `NEVER_IN_SIMPLE` |

## Coming next

These terms belong to features that are not built yet. They are listed so that the docs and the screens use the same
words when they arrive. Until then, do not expect them to appear.

| Term | Meaning | Never say |
|---|---|---|
| Copy message for ‹person› | As above | "Send to ‹person›" |
| Messages (AgentLink) | As above | "Connect messaging" |
