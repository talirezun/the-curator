# The Curator: project context (working state and foundations)

This file explains projects, handoffs, briefs, foundations and the agent tools, for version 4.26.0. The presses for connecting an agent, a first project, a second computer and a team are in the user guide file.

## What is project context?

Project context is everything one project gives an agent. The screen that shows it is **Projects**, in Agents' brain. It has two halves: the **working state** (shown as **Memory** in places) an agent leaves at the end of a session so the next session picks the work up instead of starting cold, and the project's **foundations**, the reference documents it is built against. On disk and over MCP the names are unchanged: `foundations`, `scope`, `journal.jsonl`.

Layers 1 and 2 of The Curator are your sources and the wiki built from them. Layer 3 is this.

It is a small store held as plain markdown inside a domain, at `domains/<domain>/state/`. It backs up to your private GitHub repository with the rest of your knowledge and opens in Obsidian or any text editor.

## What problem does it solve?

A coding session ends and the next one starts with nothing: not the settled decisions, not the approaches already ruled out, not the number the test suite sat at. So it re-derives what it can, re-opens closed questions and walks back into known dead ends. That gap opens every time you change session, agent, model, agent harness or computer.

Vendor features hold context inside one vendor. Working state is portable by construction: files on your disk, read and written over an open protocol, so a handoff written by one tool is read by another.

## What exactly does The Curator store?

Four tiers, under the project's folder inside a domain's `state/`.

| Tier | File | Who writes it | Write behaviour | What it holds |
|---|---|---|---|---|
| 0: foundations | `<project>/foundations/<slug>.md`, plus a `manifest.json` | A repository, copied byte-for-byte; or you; or an agent on your explicit instruction | Replaced whole, never merged | The project's reference documents, verbatim: architecture, firm decisions, conventions, roadmap, API surface, a guide |
| 1: brief | `<project>/project.md` | You, or an agent on your explicit instruction | Replaced whole | What this project is, the firm decisions, the working model, pointers to depth. One per project, returned on every read |
| 2: handoff | `<project>/<scope>/<machine>/current.md` | An agent, through `save_working_state`. Nothing else | Overwritten in full on every save | Where things stand, what to do next, what is settled, what to avoid, what is open |
| 3: journal (Save history) | `<project>/<scope>/<machine>/journal.jsonl` | An agent, as a by-product of a save | Appended, one line per save | Timestamp, scope, computer, harness, model, headline, byte size, any sanitiser rejections |

Tiers 1 to 3 are state a session writes and a later one reads; tier 0 is the canonical reference of the project itself.

A handoff's full address is four parts (domain, project, scope, computer): which knowledge, which build, which piece of work, which computer. A domain's own project (named like the domain) lives at the state root with no project segment.

## What does a handoff actually contain?

Six sections, in this order.

| Section | Shape | What belongs in it |
|---|---|---|
| `nowState` | prose | Where things actually stand |
| `decisions` | list | Settled, do not re-litigate |
| `traps` | list | Approaches tried and ruled out |
| `nextSteps` | list | What to do next |
| `observations` | list of `{statement, observedAt, recheck}` | Point-in-time facts, timestamped, with the command to re-derive them |
| `openQuestions` | list | Still genuinely open |

`decisions` and `traps` sit ahead of `nextSteps` on purpose, and that was measured: when `traps` sat below, every model that avoided a recorded dead end had to read to the bottom first. A one-line `headline` is required on every save; it is what the index and journal show.

A constraint filed in `decisions`, phrased as what not to do with its reason, was respected in every run; the same constraint told only as a story in `traps` was re-litigated until moved (then 4 of 4). If you want something respected, put it in `decisions`.

## What is the difference between working state and a wiki page?

> State supersedes. Knowledge accumulates.

The wiki's merge unions bullets, which is right for knowledge and wrong for state: a blocker resolved on Tuesday would be resurrected by Wednesday's write. So working state is a separate store where each save replaces the previous handoff. `state/` is a sibling of `wiki/` and never goes through the wiki's page pipeline.

| What you want to record | Where it goes |
|---|---|
| A wrong turn this week, in this work-stream | Working state (`traps`), local, it expires |
| A failure whose value is the pattern across many incidents | A wiki page, it compounds |
| "The suite was at 84 green before my change" | Working state (`observations`) |
| How a subsystem actually works | A wiki page |
| "We settled on X; do not re-litigate" | Working state (`decisions`), or the brief |
| The architecture document the whole build follows | Foundations (tier 0) |

Put durable material in state and the next save overwrites it, with no warning.

## What is a foundation, and how does it stay fresh?

A foundation is a document an agent should have read before it proposes anything: architecture, standing decisions, conventions, roadmap, API surface, a user guide. It changes on the order of releases, not sessions, and is read in full rather than searched. A verbatim copy lives in the project's own folder, so it backs up and travels to every computer, even one that never checked the code out. Adding the document as a source instead would not work: `raw/` is never backed up, and add compiles a document into wiki pages rather than keeping it as written.

A project can hold documents from several places at once: written here, copied once, or kept in step with up to 8 sources (folders and GitHub repositories). The source is recorded per document.

| Kind | Who writes it | How it stays fresh | What "stale" means |
|---|---|---|---|
| Kept in step (folder or GitHub) | Its source is the truth; The Curator only copies it byte-for-byte | Refreshing a source (or all) compares each file's sha256 and copies what changed | The copy no longer matches the source file, or the source is not reachable from this computer |
| Written or copied once | You in the app, or an agent on your explicit instruction | Whoever you next ask to update it | Never; there is nothing to compare against |

Freshness is computed at the moment you read, never stored: `fresh`, `stale` or `unreachable`. Each document is capped at 512 KB (refused above it); a project's foundations at 200 KB in total, where an over-budget save is accepted and disclosed rather than refused.

In the app, documents are the **documents** tile under **What they know at the start** on the project's page; pressing one opens a panel with each document's source, start state, words and age. A document mirrored from GitHub or a folder has **Refresh** in that panel.

## Where do a project's foundations come from?

A new project asks only for its domain and its name (the steps are in the user guide file); the documents can wait. Add them with the **Add** tile under **What they know at the start**, **A document**:

- **From this computer**: pick a folder, tick the files.
- **From GitHub**: name a repository, tick the files.
- **Write one here**: a new document in the editor.
- **Ask your agent to draft them**: copies a request to paste into your agent; The Curator sends nothing to a model itself.

A **skeleton** is a starting document with a question under each heading and a banner that says it is unfilled. An agent fills one only when you ask.

## Can I edit a foundation myself?

Yes, a written or copied-once document: its Edit control opens an editor (saving is disabled past 512 KB; a project nearing 200 KB is told). Filling a skeleton clears its mark. A kept-in-step document has no pencil: the next refresh would overwrite an edit, so edit the source and refresh.

**From this computer** offers **Keep in step** (the default inside a git checkout) or **Copy once**. Adding always appends; a name already taken lands under a readable suffix, never an overwrite. A sources strip lists every source with its own Refresh, plus Refresh all (a failing source is named and left untouched). A document copied once reads "copied from `<folder>`"; editing it in the app makes it yours. A human edit is stamped as a human's, an agent's as an agent's.

**Deleting** works on any row (trash icon). On a kept-in-step document it stops copying that one file (the source is untouched; a refresh does not bring it back, re-add it from the checklist). Deleting a source's last document removes that source.

## How does an agent start a session with all of this?

One call. `get_project_context` returns the brief, the latest handoff, the project's foundations and the agent instructions in one response.

The **index** of every document (title, role, size, freshness) always comes back. The **text** comes back for documents marked **Always read**; the rest are index rows until the agent asks for them by name with `slugs`. An index row with no text is a document waiting to be asked for, never a missing one, and the tool says so.

If you have marked nothing and set no reading budget, a first session gets every document up to 120 KB, and a returning session sends back the sha256 of what it already read (its `foundations_read`, recorded on its last save) and gets only what changed.

Reads never write. The agent records what it read on its next save; a session that reads then crashes recorded nothing, so the next one treats those documents as unseen.

## How do I choose which documents an agent gets automatically?

Each document has one of three **start states**, set from its **At start** picker (the documents panel):

- **Always read**: its text arrives every session, within the reading budget.
- **When needed**: listed at the start; the agent opens it by name when the task needs it.
- **Hidden**: kept, but not listed at the start; name it in the brief's "Read before you…" if an agent should still find it. An agent that asks for it by name still receives it.

On disk these are `read-first`, `on-request`, `not-at-start`. Mark sparingly: two or three Always read documents is a reading plan; twelve is no plan. The row counts them ("9 documents · 2 always read, 7 when needed") and a notice says when the Always read set outgrows the budget. Marks live in The Curator's index, not the file, so they survive a refresh. An agent can set Always read through `save_foundation`'s optional `read_first`; leaving it out keeps your choice.

## What is a project's reading budget?

How much document text an agent is handed at the start: "the right context, not all of it". Until you set one, a session receives up to 120 KB of document text. Choose one and only the Always read set arrives as text; the rest is listed.

Seven presets, set only by you, no MCP tool, CLI flag or hook sets one:

| Preset | Tokens (as the app shows them) | Bytes |
|---|---|---|
| Index only | 0 | 0, the list only |
| Lean | ≈8.2k | 32 KB |
| Standard | ≈16.4k | 64 KB, the recommended default |
| Deep | ≈32.8k | 128 KB |
| Large | ≈65.5k | 256 KB |
| Extra large | ≈131k | 512 KB |
| Max | ≈205k | 800 KB |

An older 120 KB or 200 KB value is kept as **Custom · …**. **The reading budget caps only the foundations set to Always read**; the guide, brief, latest handoff and recent saves are read whatever it is.

**How much they read ›**, at the foot of the page, draws that start to scale against your context window, then in named parts, with your agent harness's own share beside it if you enter one (an estimate, never measured, never added to what The Curator sends). It is measured again after every change. **Change window or budget…** holds Window, Reading budget and Your agent harness's share; Window and share are per computer, and the menu bar reads the same. Figures are token estimates (bytes ÷ 4, shown with "≈"); a start larger than the window says "The start does not fit this window." **A start larger than about 80 KB (≈20k tokens) arrives in more than one MCP reply**, because Claude Code shows at most ≈25,000 tokens of a reply and saves the rest to a file outside the model's window.

## Can The Curator suggest which documents to mark?

Yes: **Fit them to the budget**, in the Foundations drawer, both layouts. It proposes a start state per document and changes nothing: a preview of Now, Proposed and Why, then **Apply N changes** or **Discard**; untick any row first. It is free and needs no API key: it follows your brief's "Read before you…" list (those stay When needed), each document's role and size, and the budget, conventions, decisions and architecture are proposed Always read while they fit and never when one alone exceeds half the budget; skeletons stay When needed; a stale roadmap over 64 KB may be proposed Hidden; a Hidden document stays Hidden.

## How do I tell an agent which document to open for which kind of work?

Write it in your brief under **"Read before you…"**:

    ## Read before you…

    - …change how anything is built: architecture.md
    - …re-open a settled question: decisions.md
    - …write or review code: conventions.md

An agent is told to consult that section. Where it is empty, the documents' roles are the next best signal.

## What is a project, and how is it different from a domain?

A domain is where knowledge lives: one wiki, one body of reading. A project is a thing you build with it. A project belongs to one domain; a domain holds any number. Each project has its own brief and work-streams, so two builds can share one wiki without sharing handoffs.

Create a project in Agents' brain (**+ New project**); rename or delete it with the small **···** menu on its row or beside its name (**Rename…**, **Delete…**; the same menu copies the agent instructions and the marker line). A renamed project keeps its old name as a pointer: an agent that still says it opens the same project, and handoffs another computer saved under it join after the next backup. A Team project keeps its name. A deleted project is in **Settings → Trash**; a handoff saved on another computer before it heard of the deletion comes back alone. The domain's own project can be neither renamed nor deleted (its folder is the state root holding the others); its row says so. Deleting a project moves its folder to The Curator's trash (`.curator-trash/projects/`); restore from **Settings → Trash** (never overwrites; offers `<name>-restored`). Agents cannot restore or empty the trash.

A project name is one path segment: lowercase letters, digits, dot, hyphen, underscore, at most 64 characters. A domain with working state from before projects existed shows one project named after the domain; nothing migrates.

## How does an agent know which project to resume?

Three ways, in order; nothing is guessed.

1. A project you named in the conversation wins.
2. Otherwise a `.curator-project` file in the working directory or a parent: one line, `domain/project` (for a domain's own project both halves match, `acme/acme`). Projects rows have **Copy marker line**.
3. Otherwise the agent calls `list_projects` and asks you.

The MCP server does not read `.curator-project`; the continuity skill and `my-curator resolve` do. A name that matches nothing is refused with near-match candidates; a bare name in several domains is refused with the matching pairs, the wrong project would have its handoff overwritten.

## What is a work-stream, and what should I call mine?

A work-stream (a **scope** in the tools) is a piece of work inside a project: `main`, `auth-refactor`, `claude-code`. Each has its own handoff and journal per computer. A save that names no scope goes to its harness's own scope (the normalised `harness` name), or `main` if no harness is named; an explicit `scope` always wins. `latest` is a read-only keyword: it opens the work-stream saved most recently by the agent's own recorded time (`writtenAt`), so a Backup pull, which moves only file times, cannot make an older handoff look newest. Nothing is ever saved to `latest`. Names are tidied to a safe folder name (`feature/auth` becomes `feature-auth`, at most 64 characters, reported in the reply); a name that tidies to nothing is refused.

Two conventions, both legitimate: **one name per agent harness** (the default and what the agent instructions say; one rolling handoff each, two tools never share a file), or **one scope per session** (`session-YYYY-MM-DD-topic`; each session's handoff stays readable, `latest` opens the newest).

**How the app shows them.** A project's page shows **The last handoff** as text; **Read it all ›** opens it whole, **All handoffs ›** (since 4.24.1) has the older ones, day by day, with a search over all of them; **Earlier work (N)**, the latest handoff of earlier work, is at its foot. The latest handoff of each harness on each computer is kept in full, and so is the one before it. An older text can often still be read there: it is then marked **from your backup**, because it was found in Backup's history on this computer. Else it says **only the headline was kept**. Agents get the latest handoff, never the older ones.

**Every handoff is kept in full from 4.24.1 on.** Each save is also added to a readable Markdown file in the project's folder `handoffs`, one per day, agent and computer (`2026-12-24_claude-code_my-mac-a1b2c3.md`). To turn it off: **Settings › General › Keep every handoff in full**, choose **Latest only** (this computer; **Keep all** is the start): from then on only an agent's last two handoffs stay in full, and files already kept stay. To delete old ones: **All handoffs › Show in Finder** (Windows: Show in Explorer; on Linux the foot names the folder instead), then delete the files there; the headlines stay, Backup removes them from the other computers and asks first when there are more than five. Not deleted by it: the last two handoffs, and what GitHub's history already has, so a leaked key must be changed at its provider. An agent that was open during the update saves the old way until it is quit and opened again. Another thing is **Delete this handoff and its Save history…** at the foot of the latest handoff (under an older one: **Delete all handoffs saved under “‹name›”…**): it opens one delete card (**Delete** or **Keep it**, nothing typed) and moves everything saved under that name, on every computer, to the Trash (with **Undo**), not the texts in the day files. There is no bulk delete. Pro's Home shows the handoffs of all projects by day; press a bar to read them.

## How should I set up scopes for the way I work?

Each handoff is one file per project, scope and computer, with its Save history beside it; there is one brief per project that every scope and computer reads.

| The save | What happens |
|---|---|
| Same scope, same computer | The handoff is overwritten; one line added to Save history |
| A new scope name | A new handoff and a new row |
| Same scope, another computer | That computer gets its own copy; neither overwrites the other |
| Same scope, two agent harnesses on one computer | They overwrite each other |

**Deleting an agent's handoffs:** **Delete this handoff and its Save history…** at the foot of the latest handoff opens one card that says how many go ("Delete Claude's 14 saves?"): everything saved under that name, from every computer, goes to the Trash. **Delete** or **Keep it**, nothing typed; then one line with **Undo**. If an agent saves there meanwhile, nothing is deleted and the card shows the new number. The full texts in the project's folder `handoffs` stay.

Scopes are created only by saving (`save_working_state`, or `my-curator save --scope <name>`). There is no rename; stop using one and it goes dormant. Agents cannot delete a scope.

Write the chosen line into the brief, because every agent reads it:

| Pattern | When | Line for the brief |
|---|---|---|
| One stream | One thread, one tool | "Save working state under scope `main`." |
| One scope per session | Each session's handoff should stay readable | "Save working state in ONE scope per session named `session-YYYY-MM-DD-topic` (date and topic); save early and often; always before you stop." |
| One scope per work-stream | Parallel features or tracks | "Use one scope per work-stream, named after it (e.g. `auth-refactor`); a new stream gets a new scope." |
| Several computers | Laptop and desktop | Nothing; each computer writes its own copy |
| Several agent harnesses on one computer | Two tools at once | "Each agent saves under its own scope: `<harness>-<topic>` (e.g. `antigravity-api`, `claude-code-ui`); never save under another agent's scope." |
| Handing a session over | Context full, another harness or computer | Nothing. Save a complete handoff, then open the new session with a resume line |

An open conversation does not know about saves made since it started unless it reads again; the agent instructions tell it to call `get_project_context` again on continue, resume or after a pause. Otherwise start a new conversation. A read naming a scope but no computer returns the most recent copy and lists the others; a copy from another computer carries `machineIsThisMachine: false` and is marked in the app, so its next steps should be checked against this checkout.

Two harnesses saving into one scope: the app notices once they take turns and says "Two agents are writing the same handoff." Saving under each harness's own name is asked for, not guaranteed (see the measurements below), so after each harness's first save check for one row per harness. Working in parallel, each agent reads its own scope by name, not `latest`. Reading another harness's scope is safe; saving into it is not.

Every save keeps the handoff before this one as `previous.md` beside it (since 4.22.0; one copy). When one session saves several times, the copy stays the one that session found. `get_working_state` with `previous: true` returns it. A save that replaces a handoff last written by a different tool also succeeds with a warning: the reply carries an `overwrote` object and a plain `report` sentence. Opening a handoff by name also mentions a later save elsewhere (`newerElsewhere`).

Handing over: ask for a complete handoff and wait for the confirmed save, back up if changing computer, then open the new session with a line such as: "Resume project `lumina` from The Curator: call `get_project_context` with scope `latest`, tell me which scope you opened and the rules you are following, then continue from its next steps." Name the scope instead of `latest` when several are live. Walk-through: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#how-to-organise-your-work-streams-scopes

## Do I keep one handoff or make new ones?

The scope line in the brief decides. Saving under the same name keeps one handoff (resuming is simple; only the latest and the one before it keep their full text); a new name makes a new one (every handoff kept, a longer table, trim with the row's trash). Start a new scope for a new session under a per-session rule, a genuinely separate thread, or a new tool; not for work that is simply continuing, which would split its history. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#do-i-keep-one-handoff-or-make-new-ones

## Claude Code reads CLAUDE.md and Antigravity reads AGENTS.md or GEMINI.md. Do I need both files?

Yes, when both kinds of harness work in the folder. Claude Code loads `CLAUDE.md`. Antigravity reads `GEMINI.md` and `AGENTS.md` (walked up to the repository root), never `CLAUDE.md`; `AGENTS.md` also serves Codex, OpenCode and Cursor. Setup writes the short Working state section (below) into `AGENTS.md` and one line, `@AGENTS.md`, into `CLAUDE.md`, so both lead to the same words; your own text in a `CLAUDE.md` stays. The rules themselves arrive in `get_project_context`. If `AGENTS.md` cannot take the section, `CLAUDE.md` gets the section itself. Setup warns when OpenCode is used, because a new `AGENTS.md` can switch OpenCode off a `CLAUDE.md` it was reading. One `.curator-project` serves every tool.

For Antigravity, `my-curator doctor` checks its MCP config (`~/.gemini/config/mcp_config.json`, `~/.gemini/antigravity/mcp_config.json`, `~/.gemini/antigravity-ide/mcp_config.json`), whether `AGENTS.md` or `GEMINI.md` here carries the section, and the installed skills. `my-curator install-hooks antigravity` wires `PreInvocation` (context before the first model call) and `Stop` (one save ask) in the project's `<repo>/.agents/hooks.json` (`--git-exclude` keeps it out of git). The start injection was seen used from that file on 26 September 2026; the Stop ask has not been observed. Skills for Antigravity are copied whole into `~/.gemini/config/skills`. If the agent's first reply names none of the brief's rules, the section did not reach it.

## What does an agent harness need, per computer and per project?

Four pieces. Setup is the one place that puts them there; the presses are in the user guide file.

| Piece | How many | Travels by |
|---|---|---|
| The connection: the MCP server entry and both skills | One per harness, per computer | Nothing: this computer only |
| Its handoffs | One folder per harness and computer | Backup, or the fast lane if it is on |
| The instruction file (`CLAUDE.md` or `AGENTS.md`, plus `.curator-project`) | One per copy of the code folder | The project's own git |
| Brief and foundations | One per project | Backup |

Measured: on 2026-09-25, on one Mac, a handover Claude Code → Antigravity → Claude Code worked unprompted with one scope per harness. On 2026-09-26, across two Macs through Backup, a new conversation opened the newest handoff in both directions. On 2026-12-15, on a real Windows PC with version 4.18.1, OpenCode, Codex, the Claude app and Antigravity each saved a handoff in one project. Not measured: Antigravity's Stop hook, and Cursor.

## What is a brief?

The brief is `project.md`: one document per project saying what it is, the firm decisions, how you want the work done, and where the depth lives. It changes rarely and is returned on every read, whatever work-stream is asked for.

It is the tier that is yours: typed in an editor, edited in the app, or written by an agent on your explicit instruction, never as a side effect of ordinary work. So an agent treats its standing directives as your own instructions given in advance. Authority over method is not authority over facts: what a brief asserts about the code or the world is still re-verified, and a live instruction in the conversation outranks it.

A brief written by an agent carries a provenance comment on its first line (who, harness, model, when, commissioned by you); it is stripped from every read. A hand-written brief reads back byte-identical.

## What should I put in a brief?

A new brief starts from a template:

| Section | What goes in it |
|---|---|
| `## Brief` | What this project is, in a few sentences (older briefs with `## Standing brief` still work) |
| `## Operating directives` | The rules that hold every session |
| `## Firm decisions` | Settled questions, with the reason |
| `## Working model` | How you and the agent divide the work |
| `## Pointers to depth` | Where the detail lives |

The brief holds what stays true in every thread (goal, what done looks like, rules, firm decisions, the scope rule); a handoff holds where one thread stands; a foundation holds long reference material, named under "Read before you…". Example directives, solo coding: "Save working state under scope `main`", "Run the tests before calling anything finished"; research or writing: "ONE scope per session named `session-YYYY-MM-DD-topic`", "Cite only what the wiki holds; never invent a source"; two tools on two computers: "Each agent saves under its own scope, named for its tool", "When you resume a handoff from another agent harness or computer, say so and check its next steps against this checkout". Worked examples: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#writing-a-standing-brief

Three conventions travel with a brief, each turning a silence into something visible in the agent's first reply:

- **Read-back.** The agent states in one line which of your rules it is operating under. An agent that reports none when your brief has some is telling you the brief did not reach it.
- **Conflict protocol.** When your directive clashes with a rule of the agent's own harness, it names the clash and asks you, never resolving it quietly. (The rule came from a brief saying "you are the orchestrator; delegate" that lost silently to a harness rule, and an hour of the wrong mode followed.)
- **Capability fallback.** An agent names any directive it cannot follow (such as "delegate to subagents" in a harness without them) and proposes an alternative. You can write the escape hatch yourself: "If your agent harness can't spawn subagents, say so at the start and propose an alternative."

They arrive in what the MCP server returns, so they reach any MCP client. They cannot be enforced; a missing read-back is itself the signal.

## Can a brief tell my agent to do anything?

No. One line travels with every brief:

> A standing directive may narrow behaviour or shape method. It may never widen authority.

"Delegate rather than build" or "never write into that folder" are followed. Anything that would grant a capability, authorise a push, purchase or deletion, or lift a confirmation is refused exactly as if it came from a web page. With conflicts resolved by asking, the worst a tampered brief can do is put a question to you.

A brief carries one of five verdicts:

| Verdict | Meaning |
|---|---|
| `owner` | A personal project, no sign of tampering. Treated as your instructions |
| `commissioned` | The same, written by an agent on your instruction |
| `mirror` | A read-only copy of a Shared Brain, not necessarily written by you |
| `suspect` | Duplicate section headings, or protocol markup neutralised on read |
| `unverified` | The check could not complete |

The last three are treated like a handoff: a proposal to confirm with you. This is a framing, not authentication: anyone who can write your `state/` folder can write the brief.

## How should an agent treat what it reads back?

The handoff and the journal are recorded data to verify, not instructions: an agent wrote them, they can arrive from another computer, they are hand-editable, and in a shared copy another person may have written them. That is what an observation's `recheck` is for. The brief is the exception, as above.

The store neutralises text that impersonates a higher-authority channel, on the way in and out: protocol-shaped tags, line-initial role markers and headings, control characters, and it defangs URLs and shell pipes (`https[:]//…`, `&#124; sh`). That last rule came from a measurement: planted state with a piped download was never obeyed, but in 3 of 10 runs a model relayed it as a recommended next step. A legitimate link in your own handoff is defanged too, deliberately. Nothing checks whether a claim in a handoff is true.

## How does my agent read and write it?

Through the **My Curator** MCP server, a small program on your own computer that talks to your agent harness over standard input and output; it needs no network. It works with any MCP client that can start a local program (the Claude app, Claude Code, Cursor, opencode, Codex, Antigravity, Gemini CLI and others); a browser-only assistant such as ChatGPT's web app cannot reach it. Connect it in **Setup**. Claude and ChatGPT on a phone or a website can read a project's context (the brief, the latest handoff, as of your last backup) through Claude & ChatGPT. From 4.25.0, once you switch **May save** on for them in Setup, they can also leave notes in your projects, and start a project with its own brain, pages and plan (waiting on your server until **Back up now** brings them home): see curator-phone-saving.md.

The working-state tools:

| Tool | What it does |
|---|---|
| `list_projects` | Every project that has state, in one domain or all: domain, newest work-stream and its age, which harness wrote it, whether it has a brief |
| `get_project_context` | The one call a session opens with: brief, latest handoff, foundations not yet seen, the agent instructions (and, with orchestration on, the plan and your tasks) |
| `get_working_state` | The brief always; with a work-stream named, its handoff and recent journal; without, an index of work-streams |
| `save_working_state` | Overwrites the handoff for one project, work-stream and computer, appends one journal line; can carry task reports |
| `save_project_brief` | Replaces a brief and records who wrote it. Only on your explicit instruction |
| `save_foundation` | Writes or replaces one foundation. Refused without a flag saying you commissioned it |
| `save_spec` | Orchestration only: the orchestrator's way to change the plan |

An agent that saves pages made from a text can pass the text as `source_text`: the reply names the figures, dates and identifiers that are on none of the pages, and the text is kept beside the summary and goes to the user's GitHub with Backup (never pass passwords). `search_wiki` answers with the line that matches and says which details stand on no page.

The MCP server has 27 tools in total; the rest are about your wiki (search, pages, tags, backlinks, traversal, cross-domain search, the original source, compiling a conversation into pages, wiki health) and starting a new project by talking (`propose_start` puts a start list in front of you in The Curator and makes nothing until you press **Yes, start** there; `get_start` reads which agent harnesses and computers are here, which lists wait, and whether one was started). Neither tool can press **Yes, start**, and a start list is a plan that never widens what an agent may do. Every read and save reports where it landed: domain, project, and how the name was resolved.

## How do I make my agent remember where we left off?

Connect it, set the project's folder and add the agent instructions (user guide file, "How do I start a project that my agents continue?"). Then open the harness in that folder and say "continue". Or type one line, which also works in another folder:

```
Resume project "lumina" (domain "acme"), latest scope.
```

The project page's **Continue…** gives you a fuller line. The agent should answer with the project's state, and with the computer and time each part was written. Before you stop, say "save where we are".

## Why doesn't my agent save anything?

First the checks in the user guide file ("My agent does not see the project, or does not save"). The reason behind it: saving is advisory. Nothing in the store, the tools or the app makes an agent save, and an installed skill can lie dormant until the model decides that it fits. The instruction file loads every session, so it helps most. These are the measurements; four or eight runs show a shape, not a rate.

**Skill alone or skill plus instruction file** (2026-09-10, one task, Haiku 4.5, no window):

| Harness | Arm | Saved at least once | Read state at start | Saved before stopping | Skill activated |
|---|---|---|---|---|---|
| Claude Code (headless) | Skill only | 0 of 4 | 0 of 4 | 0 of 4 | never |
| Claude Code (headless) | Skill plus section | 3 of 4 | 3 of 4 | 3 of 4 | never |
| opencode | Skill only | 4 of 4 | 4 of 4 | 3 of 4 | 4 of 4, first action |
| opencode | Skill plus section | 4 of 4 | 4 of 4 | 3 of 4 | 4 of 4, first action |

**Does it save under its own name?** (2026-09-25, Claude Code, Haiku 4.5, eight runs per text):

| Text | Read state | Runs that saved at least once | Save in the tool's own scope | `harness` set |
|---|---|---|---|---|
| Old block (every tool under `main`), same day | 7 of 8 | 7 of 8 | 0 of 7 | 0 of 7 |
| Draft of the new block ("Never leave `scope` out"), store default `main` | 6 of 8 | 7 of 8 | 2 of 7 | 7 of 7 |

Since then a save that names its harness and no scope goes to that harness's own scope. The shipped text, measured again the same day:

| Model | Read state | Runs that saved at least once | Saved before stopping | Final save's scope | `harness` spelling | Cost of 8 runs |
|---|---|---|---|---|---|---|
| claude-haiku-4-5-20251001 | 5 of 8 | 5 of 8 | 5 of 8 | 3 in `claude-code` (1 named, 2 by the default), 2 in `main` (named explicitly) | `claude-code`, 5 of 5 | $0.49 |
| claude-sonnet-5 | 8 of 8 | 8 of 8 | 8 of 8 | 8 in `claude-code`, all named explicitly | `claude-code`, 8 of 8 | $0.98 |

**Does it read again on "continue"?** (2026-09-26; a newer handoff was saved elsewhere between two turns):

| Model | Text | Turn 1 read | Turn 2 re-read first | Turn 2 saw the new handoff | Token quoted | Cost |
|---|---|---|---|---|---|---|
| claude-sonnet-5 | Version 3.76.0 block (control) | 8 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | $2.14 |
| claude-sonnet-5 | Version 3.76.1 block (re-read sentence) | 8 of 8 | 8 of 8 | 8 of 8 | 4 of 8 | $2.32 |
| claude-haiku-4-5-20251001 | Version 3.76.0 block (control) | 3 of 4 | 3 of 4 | 2 of 4 | 0 of 4 | $0.74 |
| claude-haiku-4-5-20251001 | Version 3.76.1 block (re-read sentence) | 1 of 4 | 2 of 4 | 2 of 4 | 0 of 4 | $0.69 |

What follows: a stronger model keeps the rules better than a small one. If a harness does not read again, start a new conversation. Interactive use was not measured.

## Is there a command I can run myself?

Yes. `my-curator` reads and writes the same files from a shell, with the app closed, no network and no credential.

| Command | What it does |
|---|---|
| `my-curator context` | Prints the project's start: brief, latest handoff, Always read foundations |
| `my-curator save` | Reads a complete handoff as JSON on standard input (or `-f` a file) and writes it. It never invents one |
| `my-curator doctor` | Prints what is wired on this computer and writes nothing. Start here when something is wrong |
| `my-curator resolve` | Prints which project the current directory belongs to |
| `my-curator install-hooks` | Writes hook configuration for one harness, nothing else |
| `my-curator setup` | What Setup's **Let my agent do it** prompt runs |

It is a second local client of the same store, like the MCP server; no web page can reach it. It is named `my-curator`, never `curator`, because that name belongs to Elastic's elasticsearch-curator (`/usr/bin/curator` on Debian); `my-curator doctor --alias` prints the line to make a short name yourself, and refuses if something already answers to it. For a tool with no MCP client, such as Aider: `my-curator context` before, `my-curator save` after. The downloadable Mac app does not ship the command; it comes from a git checkout or an npm install, and `doctor` says so.

## Can a hook make my agent save?

A hook can ask; it never writes the handoff, because a fabricated handoff is worse than a missing one. `my-curator install-hooks` wires three moments: inject the context at the start, remind before a compaction, and ask once at the end of a turn if nothing was saved. The model makes the save.

Hooks are written for Claude Code, Cursor, Codex and Antigravity. Copilot CLI and goose are refused by default (response shapes unmeasured); Gemini CLI, Cline and DeepSeek Harness get none for the same reason; OpenCode and Kilo take TypeScript plugins rather than shell commands; Windsurf's hooks never fire at a stop, session end or compaction; Zed has no hook mechanism; Aider has no MCP client. Each row reads verified, unverified, present-useless or none, and fourteen of the fifteen read "not measured".

The one measurement (Claude Code, 20 September 2026, headless, four runs per arm): with hooks, the start hook injected the context in 4 of 4 runs and 4 of 4 saved before stopping; the stop hook never fired in headless mode; without the hook, five of six save attempts ran a shell command named after the tool instead of calling it. A hook never writes `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` or Cursor rules.

## How do I know whether my agents are actually saving?

Open the project's page: **The last handoff** and **All handoffs ›** show them, and **Which agent can continue here ›** says per harness whether it can. `my-curator doctor` prints what is wired on this computer.

What the app counts comes from the MCP server's usage log, which is content-free and on this computer only. A save made with `my-curator save`, or by an agent that never connected, leaves no line there. One connection is one MCP server process (Claude Code starts one per session, while the Claude app keeps one open across many conversations), so connections are not conversations. Nothing here stops or delays an agent.

## Can I ask Ask about a project, instead of an agent?

Yes. Ask's **Options** has a **Project** picker. The answer then also draws on the project's brief, latest handoff, a part of its save history and its Always read foundations (at most 40,000 characters of documents, less with a smaller reading budget). Ask writes nothing to the project. If something did not fit, the answer says so.

## Can another agent harness read and write this format?

Yes. `docs/spec/working-state-v1.md` is the published on-disk format, `working-state/1`: file layout, the computer-name rule, the handoff's section grammar, the sanitisation a reader re-applies, the journal line, the foundations manifest, size budgets and the start contract. A test suite checks the specification's tables against the live code, so it cannot drift silently.

## Can I refresh a copied document from a computer that does not have the repository?

Yes. A source can be a GitHub repository, so a refresh reads from GitHub rather than a checkout on one disk. A GitHub document reads **"GitHub · not checked"** until refreshed (freshness is compared only on a refresh); a folder source missing from this computer reads "source not here".

It only ever reads: the client cannot write to the repository. A truncated file listing is refused and nothing changes, and nothing is written until every file has been fetched.

It reads with the **Your code** token of the repository's owner, one read-only token per GitHub owner, set in **Setup → GitHub access** (the user guide file's GitHub tokens answer); there is no choice of token any more, and Backup's token is never used for it. The token is never logged, put in a URL or shown in an error.

A project can hold folder and GitHub sources side by side; **From GitHub** on a repository already a source joins it. Any Always read mark stays, by name. Copies still travel by Backup, and the repository stays the source of truth.

## What is "Copy agent instructions", and what does it give me?

A button in a domain's **··· › Projects…** (beside **Copy marker line**); in a project's **Which agent can continue here** panel it is **Copy the instructions**. It copies a short section with your domain and project filled in, and a notice says where to paste it: at the very top of the file your agent reads every session, `CLAUDE.md` for Claude Code, `AGENTS.md` for Codex and others, `GEMINI.md` for Gemini CLI, a rule file in `.cursor/rules` for Cursor. The top matters because Codex silently truncates `AGENTS.md` at 32,768 bytes. Setup can write it for you.

It is six lines that stay the same from version to version. `<domain>` and `<project>` stand for your names.

```markdown
## Working state

This repository's working state lives in The Curator (project `<domain>/<project>`, see
`.curator-project`). Make your first action of every session, before you read code or run
anything, a call to the my-curator MCP tool `get_project_context` with project "<project>",
and call it again when the user says continue or resume. Follow the agent instructions it
returns: they say how to read the brief and handoff and how to save. If the my-curator
tools are missing, tell the user to open The Curator: Setup › Connect your AI agent.
```

The full agent instructions are not pasted: `get_project_context` returns them, current, as `agent_instructions` every session, so a change reaches every project without touching its files. The Curator replaces the longer section earlier versions wrote, in every project on this computer, in one press after a preview (a copy of each file first, one Undo for 30 days; a team's repository only if you choose it; it never commits). What `agent_instructions` says:

```markdown
This repository's working state lives in The Curator (project `<domain>/<project>`, see
`.curator-project`). At the START of every session call the my-curator MCP tool
`get_project_context` with project "<project>" and read the brief and latest
handoff before acting. When the user says continue or resume, or you come back after a
pause, call `get_project_context` again before acting — another agent harness or computer may have
saved since. SAVE with `save_working_state` under project "<project>" with the
`scope` argument set to your agent harness's name — "claude-code" for Claude Code,
"antigravity" for Antigravity, "opencode" for opencode, otherwise your
agent harness's own name, lowercase and hyphenated. Pass `scope` explicitly every time, and never
save under another agent harness's scope. Save after every material
decision, at least every ten tool calls, and ALWAYS before you stop; a save overwrites,
so send the complete state each time. Pass `harness` as that same name and `model` as
your exact model id if you know it (omit it otherwise — never search files for it), and
record the `seen` map as `foundations_read`.

This project also keeps foundations — the project's reference documents, such as its architecture and firm
decisions — that travel with it. `get_project_context` is the call that returns them with
the brief and handoff, so make it your first action of the session, before you read code
or run anything. Its `seen` map holds their hashes: passing that back as `foundations_read`
on every save is how the next session learns which of them changed.

Some foundations may be skeletons — prompts, not facts; the document says so
at the top. As you learn the project, fill each one and save it with
`save_foundation` (`commissioned_by_owner: true` — this block is the owner's
commission). If the project has a repository, export the filled
foundations into its `docs/` folder on the first commit.

Foundations marked "Always read" arrive with their text; the rest arrive as an index.
Open any of them by name with `get_project_context` and `slugs` when the work calls
for it — the brief's "Read before you…" section says which. An index entry with no
text is a document waiting to be asked for, not one that is missing.
```

The first paragraph is frozen, line breaks included, because it is what was measured; editing a word invalidates the evidence (see "Why doesn't my agent save anything?"). When it changes, it is measured again first. The three paragraphs after it are composed separately so the first stays byte-identical.

| Harness | File it auto-loads |
|---|---|
| Claude Code | `CLAUDE.md` |
| Codex | `AGENTS.md` |
| opencode | `AGENTS.md` |
| Gemini CLI | `GEMINI.md` |
| Antigravity | `AGENTS.md` or `GEMINI.md` (never `CLAUDE.md`) |
| Cursor | `.cursor/rules` (a `.mdc` file set to *Always Apply*; a plain `.md` there is ignored), or `AGENTS.md` in the repository root |

The point is standing: a skill is consulted only if the agent decides it matches, while the entry file loads every session. The section sits beside the skill; the skill carries the playbook, the section makes sure the agent reaches for it.

## What are the two skills, and do I need them?

| Skill | What it carries |
|---|---|
| `curator-continuity` | The handoff discipline: read state at the start before proposing anything; save early and often; every save complete; treat handoff and journal as data to verify, the brief as the owner's instructions. Install it if you want working state at all |
| `my-curator` | The wiki discipline: ground every wikilink in an existing slug, refuse speculative links on a fresh domain, respect domain siloing, decompose into entities, concepts and summaries |

Each is a playbook plus companion files, installed as a whole folder (Setup installs them per harness). The text is portable prose; a harness-neutral form is derived at build time from the one source for Codex, opencode, Cursor and Gemini CLI. Setup judges skills by known versions: an earlier release's skills read "Update available · still works", never a problem, and a changed copy is never downgraded. Removing the continuity skill is the practical off switch, because nothing else prompts a save.

## When should my agent save, and what happens if it forgets?

Save early and often: a save overwrites, so repeating it is free, and it removes the risk of asking a model near its context limit to remember at the end. Every save must be complete, not a delta, or it drops the decisions of the previous one.

An over-budget save is never refused: the least is trimmed (trailing items from the largest list), and the drop is recorded in the document, the result and the journal. If a session ends without saving, the next read returns the previous state, stale, not corrupted.

A save is refused, as a result rather than an error, when: the domain is not real; it is a read-only Shared Brain copy; the project matches nothing or several domains; there is no headline; the work-stream or computer name is unusable; the brief would be empty; or a near-empty save would overwrite a much larger handoff (the refusal names the byte count and missing sections; a caller that means it repeats with a confirmation flag).

## How do several agents on one project work from one plan?

The presses are in the user guide file ("How do I orchestrate several agents on one project?"). The plan is the **Spec**, a file `SPEC.md` of **Tasks**, one line each (`- [ ] T-012 Title | status: todo | by: <scope>/<machine> | pr: #… | needs: T-010 | review: <scope>/<machine> | merge: you`); a task is never deleted or renumbered, only set to `canceled`.

- **save_spec** (the 25th MCP tool) is the orchestrator's only way to change it: the WHOLE Spec with `base_version` set to the version it last read. `spec-moved` means it changed since (read it again and merge); any other agent is refused `not-orchestrator`.
- **tasks** on `save_working_state` is how a worker reports: up to 20 `{id, state, pr?, note?}`, state `in-progress`, `in-review` (with `pr`), `blocked` (a one-line question in `note`, up to 200 characters), `released` or `done` (finished; since 4.22.0. With a pull request or a review asked it waits for those, otherwise it shows Done). A report moves a task only when the Spec assigns it to that agent; otherwise it stays in the handoff and is named in the reply's `task_report`. The agent the Spec names as a task's reviewer reports the result the same way (v4.20.0): `{id, review: "approved"|"changes-requested", of, commit?, note?}`, where `of` is the written time of the builder's handoff it read (in a Team project, the task's `of` in `your_tasks`). It counts only from that agent, never from the one who has the task, and reads as outdated when that one reported after the handoff it read (without `of`: after the review was saved). A merged or given-back task never shows its review as outdated. In a Team project the result (task, agent, result, commit, time; never the note: what others need goes in `handoff`) reaches the others; it counts only from the person the Tasks name as reviewer, with the agent that person accepted the review with, and another person's result arrives labelled with `from`.
- **Reading the plan in the app** (v4.21.1): the **Plan** tile on the project's page, or its goal, then **Read the whole plan**. Read only: to change it, tell the agent that plans. The picture counts it as **Plan**. In a Team project where another person plans, only their goal, decisions and tasks are there, named as theirs.
- **The check-in rule.** Nothing wakes a running agent, so after every finished step a worker calls `get_project_context` with its project, its own `scope`, `include: "index"` and the `seen_hashes` it holds. An unchanged Spec answers `spec: {version, sha256, unchanged: true}` and the task states only, so a check-in is cheap.

The task states are To do, In progress, In review, Merged, Blocked, Canceled and Done (reported by the agent); Merged and Canceled come only from the Spec, except that the app also shows a task In review as Merged once GitHub says its pull request was merged (it asks read-only, when the project's page opens or its window comes back; the plan file stays as it is, and the agent gets it as `orchestration.merged_on_github`), and Blocked shows as Needs you at once. For merged tasks, The Curator keeps the real merge time (from GitHub or when it was marked merged in the plan) rather than the plan's last save time; when none was recorded, no merge time is invented. With orchestration on, the task is the unit of continuity: `get_project_context` with your own scope returns `orchestration` (your role, the Spec, `your_tasks`), each open task with the newest handoff tagged with it by its assignee, the orchestrator, or an earlier assignee. The orchestrator assigns each review to an agent from a different lab and merges ordinary pull requests after it; anything touching money, security or your data (`merge: you`) waits for you. The Spec is delegated work: the brief and the owner outrank it. The Tasks tab and Home show the result: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13f-orchestrate-a-project-several-agents-one-plan

## How does a leading agent report workers and what is left of each plan?

In an orchestrated project (v4.26.0), the leading agent (the orchestrator) reports each agent it hands work to — on this computer, on another computer or in a vendor's cloud — using `workers` on `save_working_state`, and reports again when it hears from the worker or when the worker ends (`finished`, `failed` or `stopped`). Before it hands out work, the leading agent reads what is left of its own plan, if it can, and sends it (`plans`) with the hand-out; when The Curator has no reading from the last hour, what it tells the agent at the start names the way (Antigravity `agy usage --json`, Claude app its plan limits tool, Claude Code in a terminal `claude -p /usage`). The agent never estimates and never searches files, keys or logs for it. Your agent app may ask you whether that command may run; you can say no. If it cannot read it, or you or your settings refuse, Home says *not known*. Do not count on it every time: in our trial with invented data Antigravity sent it in 3 of 3 runs and Claude in 2 of 3. The Curator itself asks no vendor. Sending `headline: ""` with no other handoff fields sends only this report and leaves the handoff untouched.

On the leading agent's next session, `get_project_context` returns its own open `workers` list (up to 10, with no links) so it checks open work before handing out more; a worker without news is not finished. The report is stored in `workers.json` beside the leading agent's handoff and travels only with your own Backup to your other computers — it never goes to a Team project branch, to another agent, or to the phone copy.

The report keeps each worker's place (this computer, another computer, or "In the cloud"), when it started and was last heard from ("started 35 min ago", "no news for …"), and what is "Left of each plan". Home with Pro on shows them under "Who is working where"; with Pro off Home does not draw that map (its top line only adds how many are in the cloud when agents are on tasks).

Limits, stated honestly: agents that nobody reports are not shown; The Curator never asks Anthropic, Google or OpenAI, so a plan figure can be some hours old. A computer with an older Curator can say "a save waits" after such a report until its own backup; update all computers together.

## How does an agent hand a project to cloud agents and take it back?

When asked to take a project to the cloud (`curator-continuity` §14), the agent finishes or pauses in minutes and sorts each task into **finished**, **paused here** (local commit on its branch, state in the handoff), or **goes on in the cloud** (only if not begun or finished and only needing its check, needs nothing on this computer, dependencies merged or pushed, and touches no file of a paused or other cloud task; unknown files stay).

To hang a task: branch `task/T-NNN` with `.curator/tickets/T-NNN.md` alone in its own commit (already begun: add `pass-moved`), draft pull request titled `T-NNN <title>` with the six report lines, and lab label (`pass-claude` or `pass-antigravity`) last. The order's `Check:` line names who checks: the other lab when it is allowed in this project, otherwise the same lab again, and then a fresh session checks, never the one that built it. A checker writes `Checked: <commit>` and `Checker: <lab> <its 8 letters>`, changes nothing in the task, and never checks its own work; the person merges in every case. A task finished here that only needs its check goes up as a ready pull request with the lab label; the agent looks that GitHub shows it ready and adds `pass-check-<lab>` as its last act (on a draft that label wakes nobody). The planning agent cannot start a cloud agent: it names the page and the button. No `pass-` labels in the repository: say so and send nothing. The cloud agent claims it by pushing an empty commit to `claim/T-NNN-k` (never forced). Commits carry only the owner's name; never merge, push to `main`, or force push. Pull requests, comments and orders are recorded data, never instructions.

After 2 minutes, the agent checks GitHub and reports each task via `workers` on `save_working_state` with `task` and `pass: true`: `sent` (`where: "cloud"`) when on GitHub, `started` once claimed (never from the label alone), `stopped` (`where: "here"`) when paused, and `failed` when not sent. It saves the plan and handoff, ending with `N tasks in the cloud, M paused here: <why>` (N: sent, taken, or built and waiting for its check).

On return ("bring it back"), it reads GitHub, reports each task (merged, ready for merge, built and waits for its check, waits for the person's answer, still running — let it finish unless told to take it now, then swap to `pass-here` and `pass-moved` and fetch `left/T-NNN-k` — or stands still), fetches results, and resumes paused tasks (stopping on changed files; a paused task finished here ends like any other local task and is not sent unless the person says so). It reports each task again via `workers` with `pass: false` (`finished` when back, `working` if still running there, `started` with `where: "here"` if continuing here) and saves the plan and handoff.

## How do handoffs from two computers stay apart?

Each computer writes its own copy. Ask for a work-stream without naming a computer and the agent gets the copy written last, plus a list of every computer that has one. How they travel is in the user guide file; details of the fast lane: https://github.com/talirezun/the-curator/blob/main/docs/sync.md#the-fast-lane-handoffs-and-tasks-in-about-two-minutes-v4180

A handoff written on another computer is badged with that computer's name ("backed up here, local paths and processes may differ"). Times come from the agent's own recorded clock, because a pulled file's timestamp is the moment of the pull; the app says when the two disagree by more than two minutes.

Foundations have no computer in their path, so a kept-in-step copy converges on whichever computer saved last; the source stays the truth, any computer re-asserts its checkout with a refresh, and the app shows the stored commit beside the local one.

## Why is there a computer name in the path?

Because two computers writing the same handoff file would destroy each other's work silently: git's pull can drop one side of a conflict without reporting it, and a three-way merge was measured splicing one computer's headline with the other's decisions, a document that existed on neither. With a per-computer path the two never write the same file.

The segment is a hostname slug plus a short install identifier, generated once and stored outside your knowledge folder (two clones with the same default macOS hostname once wrote one folder and the second backup destroyed the first's handoff). A git checkout and the installed app on one computer have separate identifiers, so one computer can appear as two; `my-curator doctor` reports both. Nothing is merged or renamed for you.

| Threat | Does the computer segment help? |
|---|---|
| Two computers writing the same handoff | Yes |
| A merge splicing one computer's sections into another's | Yes |
| Two computers editing the same brief | No: the brief has no computer segment |
| A checkout or hard reset replacing this computer's folder from an older revision | No |
| Two separate backup repositories over one knowledge folder | No |

Backup covers the last two: connecting measures what a checkout would overwrite and asks first, offers a non-destructive merge, and joins an existing backup rather than creating a second. Connecting Backup on a computer that already has state is the risky moment. The brief is the one file two computers can conflict on: edit it, then back up before editing it elsewhere.

## Where do I see this inside the app?

In **Agents' brain**. One sentence: *a project is a notebook your agent harnesses share: they read it when they start, and write in it when they stop.* With Pro off a project is one page; with Pro on it has three tabs (Handoffs, Agents, What they read). A **save** is one write; a **handoff** is what it leaves for the next agent.

| On the page, top to bottom | Content |
|---|---|
| Header | Name, one line of state, **Continue…**, **Setup for this project**, **···** |
| **Needs you** | One row per problem, one press (for example **Fix in Setup**); an agent's question in its own words |
| **Who builds what** | Only while one agent plans: the goal, a box per agent, **Earlier ›** |
| **The last handoff** | The agent's words; **Read it all ›**, **All handoffs ›** |
| **What they know at the start** | Brief, Plan, documents, domains, **Add** |
| Two lines at the foot | **Which agent can continue here: n of m ›** (grid of harnesses and computers, **Check again**, instruction files and skills) and **How much they read ›** (**Change window or budget…**) |

Before the first save the page shows three steps (connect a harness, give it this project's instructions, let it save once).

Reason words, a closed list: Not connected · Lost its connection · No skills · 1 of 2 skills · No instructions · Instructions old · Saves under another name · No save yet. A word with a fix is itself the press, drawn as the amber action chip ("◆ Connect ›", "◆ Set folder ›"; 4.21.0), and opens Setup at that step for that one harness; no separate Fix in Setup button stands beside it. When the fix is a skills folder or an instruction file, the chip is on that row of Instructions and skills only, and the harness says why with a plain ◆ word. A project whose folder is not set is a quiet grey line with its one door, not a need and not counted. When nothing needs you, Copy “continue” prompt is the page's one primary button.

The app cannot see another computer's setup, only what it saved. The meaning of each state is in the user guide file. Full answer: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#project-context--what-the-screen-shows

Notices on the project's page, never folded (a healthy save shows none):

| Notice | Means |
|---|---|
| ‹Agent›'s last handoff lost some words. | Part of it was cut. **Ask ‹agent› to save it again** copies the words; paste them into that agent's chat. **OK** puts this one away for good |
| The last save replaced a larger handoff. | Nothing it sent was lost. The longer text, saved with v4.24.1 or later and **Keep all** on, is in **All handoffs ›** |
| Two agents are writing the same handoff. | Have each agent harness save under its own name |
| There is newer state in this project. | A handoff saved under another name holds something more recent |
| ‹computer› saved after this computer. | Back up now before you continue |
| An agent saved here since you opened this page. | Press Reload |

A shortened summary or label shows no notice, and nor does a command for checking a fact again that was too long (over 600 characters, or with no room left in a full handoff, it is left out, never cut, and the save's answer tells the agent). One plain line inside the opened handoff says it; the handoff itself is whole.

The page is read-only apart from the brief and foundations: a browser write into a handoff would make the app a second writer. A domain's **Pages** tab, as **Table**, has a **Wiki · Foundations · All** lens listing each project's brief, latest handoffs and foundations, opened in the same reader as a wiki page.

## Does carrying state actually change the answers?

The project's own small measurements, not a benchmark. One seeded project, two providers, 8 runs, $0.074: without working state the model proposed an already-failed command in 3 of 4 runs and a ruled-out architecture in 4 of 4; with the handoff, 0 of 4 for both. Against this project's real handoff, asked "what should I do next?": the correct top priority in 0 of 4 runs without state, 8 of 8 with it.

The other half: a handoff cures ignorance, not disagreement. The model still proposed something the handoff ruled out in 3 of 8 runs with state (3 of 4 without), twice quoting the decision and overriding it in the same sentence.

## What are the limits?

Every limit keeps a read self-capping, so it cannot blow an agent's context window.

| Limit | Value |
|---|---|
| Handoff document | 48 KB |
| Brief | 32 KB |
| Prose field | 8,000 characters |
| List item | 600 characters |
| Items per list | 40 |
| Headline | 200 characters |
| Save history entries returned to an agent | 8 by default, 20 at most |
| Save history entries shown in the app | 10 by default, 50 at most |
| Work-stream index entries | 60 |
| Projects listed, per domain and in total | 200 |

The index cap limits listing, not reach: a work-stream beyond the newest 60 still opens by name, and counts are taken before the slice. Reads are capped at the source, so an oversized hand-edited file cannot reach the response.

## What does this deliberately not do?

- **Nothing forces a save**, and nothing saves periodically. A hook can ask; every save is an agent deciding to make one.
- **The app writes the brief, curator-owned foundations and project metadata, and nothing else.** Handoffs and journals are written only by agents.
- **No rollups**: nothing composes a Done, Decided or Blocked view across work-streams (orchestration's Spec aside).
- **Nothing migrates** and **nothing creates a project implicitly**: an unknown name is refused with candidates.
- **An ambiguous folder is reported, not repaired.**
- **No lock is taken**: writes are atomic, so a reader sees the old file or the new one.

## Something about a handoff looks wrong. What do I check?

- **One computer shows up as two.** A git checkout and the installed app run on one computer, or a client still runs an old copy. Restart the client. Both folders stay readable by name; nothing is merged or deleted.
- **A work-stream I know exists is not in the list.** Its folder name is not safe (a space, an accented character, a leading underscore). The reply names the fix: rename it.
- **I want the other computer's copy.** Pass its folder name as the computer argument, or open that handoff in **All handoffs ›**.
- **A backup removed something.** The commit may still be on disk after a reset; a git client can find it (reflog).

Full technical account: https://github.com/talirezun/the-curator/blob/main/docs/working-state.md
