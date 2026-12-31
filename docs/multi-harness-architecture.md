# Agents, computers and people: what lives where, how it travels, and why

This page is for developers, people who change the code, and people who run The Curator on several computers or with
several agent harnesses. It explains where each piece of a project is stored, which channel carries it to
another computer, who may write it, and why the design is shaped that way. For the version for
everybody, with steps and examples, read [One project, several AI agents](multi-harness-guide.md); for connecting, the user guide's chapter [Connect an agent harness: what it needs, and what you do](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)
and the [Setup panel](user-guide.md#5-first-run--the-setup-panel). This page does not repeat those steps.
Words follow [the glossary](glossary.md).

Every section opens with a status line:

| Status | Meaning |
|---|---|
| **Shipped in vX.Y.Z** | In the app today, from that version |
| **Built, not on** | The code exists and its tests pass, but it is switched off until a proof is done |
| **Designed, not built** | Approved or proposed in writing; no code yet |
| **Planned** | On the roadmap; the design is still open |

---

## 1. The goal

**Status: Shipped for one person in v4.18.0 (several harnesses, several computers, orchestration and the fast lane); teams in v4.19.0. Each part is marked below.**

One person often has several frontier subscriptions, from different labs, and more than one computer. The
goal is to let that person point all of them at ONE project: an agent harness on the main computer plans
and reviews, another on a second computer builds or runs heavy jobs, a third writes the docs, and every
one of them starts from the same project context and leaves a handoff the next can continue from. Work is
routed to the model that fits it, and code can be reviewed by a model that did not write it. The
same model extends to teams: different people, each with their own agents, working on one Team project.
The bar is simplicity: if connecting a second computer or a second agent harness is complex, nobody will
do it.

---

## 2. The pieces of a project and their channels

**Status: Shipped (v4.16.0; the route marks on screen from v4.17.0). The Spec, the task reports and the fast lane: Shipped in v4.18.0.**

A project is made of pieces that travel by **three different channels**, and the channels never mix.
Most multi-computer mistakes come from expecting one channel to carry a piece that travels by another (for
example expecting **Back up now** to bring a `CLAUDE.md`).

| Piece | How many | Single writer | Channel | Latency to another computer | Conflict behaviour |
|---|---|---|---|---|---|
| **Brief** (`project.md`) and **Foundations** (`foundations/`) | One per project, the same for every agent harness on every computer | The owner, or an agent the owner commissions (`save_foundation` needs `commissioned_by_owner`) | **Backup** (your private GitHub repository) | Until both computers have run a backup in each direction (today: **Back up now**; the opt-in automatic backup only sends) | No `<machine>` segment, by design: they take the splice risk (git's merge with `-X theirs`). Edited rarely, by one person; foundations take a lock on one computer |
| **Handoffs and save history** (`current.md`, `journal.jsonl`, optional `previous.md`) | One folder per agent harness × computer: `state/<project>/<scope>/<machine>/` | Only that agent harness on that computer | **Backup**, and the **fast lane** (§7, v4.18.0, once turned on) | Today as for the brief. With the fast lane: about one send tick plus one receive tick, while the app is open on both computers | None possible: two computers never write the same file. `journal.jsonl` is a record file, re-merged three-way after git's merge (`sync-records.js`) |
| **Instructions files** (`CLAUDE.md`, `AGENTS.md`) and `.curator-project` | One per copy of the code folder (each computer's clone has its own) | Setup's installer writes The Curator's section; the person (or their agent) commits it | **The project's own git** (`git commit`, `git push`, `git pull`), never Backup | Whenever the change is committed, sent and fetched | Git's own merge in the project repository. Setup replaces its section only when it matches a known earlier version; a section you edited is never overwritten ("Copy the new text") |
| **Per-computer setup**: the MCP server entry, skills, the project folder setting, API keys, app settings, GitHub tokens | Per computer | Setup, on this computer | **Never travels** | — | Every Setup write is previewed, backed up, compare-and-swap, and undoable for 30 days on that computer |
| **Spec** (`SPEC.md`) and **task reports** | One Spec per project; one report file per worker | The orchestrator writes the Spec; each worker writes only its own reports | The fast lane, like handoffs | As handoffs with the fast lane | None possible: one writer each, each in its own folder |

```mermaid
flowchart LR
    subgraph C1["COMPUTER 1"]
        K1["Knowledge folder<br/>brief · foundations · handoffs<br/>wiki · .curator/computers/"]
        R1["Project folder (git clone)<br/>code · CLAUDE.md · AGENTS.md<br/>.curator-project"]
        L1["This computer only<br/>MCP server entry · skills<br/>project folder setting<br/>API keys · GitHub tokens"]
    end
    subgraph GH["GITHUB"]
        B["① Backup<br/>your private repository"]
        P["② The project's own repository"]
    end
    subgraph C2["COMPUTER 2"]
        K2["Knowledge folder"]
        R2["Project folder (git clone)"]
        L2["Set up again here"]
    end
    K1 <-->|"Back up now<br/>(fast lane: handoffs, v4.18.0)"| B
    B <-->|"Back up now"| K2
    R1 <-->|"project git"| P
    P <-->|"project git"| R2
    L1 -.-|"③ nothing travels"| L2
```

**What a session needs on a computer.** An agent harness can continue a project on a computer when all of
these hold there: its MCP server entry and skills are installed (③), the project's folder is known and its
instructions file holds a current agent instructions section (②), and the brief, foundations and newest
handoffs have arrived (①). Setup checks each of them per computer.

---

## 3. One writer per file

**Status: Shipped (the `<machine>` segment since v3.23.x; the on-disk format is
[`working-state/1`](spec/working-state-v1.md)).**

The rule: **every file under `state/` has exactly one writer**, and the writer is named by the path.

```
domains/<domain>/state/<project>/
  project.md                       ← tier 1, the brief (no <machine>)
  project.json                     ← optional metadata
  foundations/manifest.json        ← tier 0 (no <machine>)
  foundations/<slug>.md
  <scope>/<machine>/current.md     ← tier 2, overwritten every save
  <scope>/<machine>/journal.jsonl  ← tier 3, appended, never rewritten
  <scope>/<machine>/previous.md    ← optional, one kept copy (v3.74.0)
```

A domain's own project lives at the state root (`domains/<domain>/state/`), never at
`state/<domain>/`. That layout is frozen: an older copy of The Curator reading a moved tree would see a
blank project, not an error.

**Why it matters.**

- **Backup safety.** Backup's merge for ordinary files is `git merge -X theirs` (`sync.js`). On a
  conflicting hunk that keeps the other side silently, and where only some lines conflict it **splices**:
  a well-formed handoff that neither computer wrote, with a provenance line attributing it to someone who
  never made that decision. Per-computer paths mean no hunk ever conflicts.
- **State supersedes, knowledge accumulates.** A handoff replaces the last one ("a blocker resolved on
  Tuesday must not come back on Wednesday"); a union merge cannot say "no longer true". So `state/` never
  goes through the wiki's write path (`writePage`), and a save is always complete.
- **The `<machine>` segment** is `<hostname-slug>-<install-id>` (for example `mac-862f5b`). It is
  remembered in `.curator-machine-id` in the user-data folder, not recomputed, because renaming a computer
  once gave one laptop two state folders. Dropping it, or reusing another computer's segment,
  reintroduces the splice silently.
- **Record files are re-merged as records (2026-11-14).** `journal.jsonl`, `.raw-manifest.jsonl`,
  `.health-dismissed.jsonl` and `log.md` are recomputed after git's merge as a three-way set of records
  (`reconcileRecordFiles`, `sync-records.js`), never `-X theirs` and never `merge=union`. Wiki pages,
  `index.md`, `project.md` and `current.md` are not record files.
- **One settle step after every merge (v4.20.0).** Right after git's merge, before anything is
  committed on top (`settleMerge`, `sync.js`): record files as above; a pair file (`current.md`, a
  task's short handoff) keeps its LATER save whole, so a rename on both computers, a Trash restore or a
  copied install never puts an older handoff over a newer one; any other file both computers changed in
  the same lines keeps git's text and this computer's beside it (`<file>.kept-<machine>-<time>`), said
  in the backup's result; `project.json` is merged key by key. git's own rename
  detection stands (a renamed domain carries the other computer's work along); only a rename git
  guessed between two projects of one domain's `state/` is put back. A stopped merge is
  settled (a change beats a deletion) or put back (`git merge --abort`) and refused in one sentence.
- **The honest carve-out.** The brief and foundations have no `<machine>` segment, because they are one
  thing per project. They take the splice risk on purpose: one person edits them, rarely. Since v4.20.0
  the losing computer's text is kept beside the file and the backup says so.
- **One agent harness on two computers is two writers**, so two folders: `codex/<computer-1>/` and
  `codex/<computer-2>/`. Two agent harnesses that fall back to one shared scope on the same computer would
  overwrite each other; that is why the agent instructions name each harness's own scope.

---

## 4. A session, from start to save

**Status: Shipped (turn-taking). Task-based continuity: Shipped in v4.18.0, only while orchestration is on (§9).**

```mermaid
sequenceDiagram
    participant H as Agent harness
    participant F as Instructions file<br/>(CLAUDE.md / AGENTS.md)
    participant M as MCP server<br/>(this computer)
    participant S as state/ in the knowledge folder
    participant O as Other computers
    H->>F: reads it when the session starts
    F-->>H: agent instructions: call get_project_context first
    H->>M: get_project_context(project)
    M->>S: read brief, foundations, newest handoffs, save history
    S-->>M: local files (+ files that arrived from other computers)
    M-->>H: brief · foundations (Always read in full) · newest handoff · seen map
    Note over H: works on the project
    H->>M: save_working_state(scope = its own harness, foundations_read = seen)
    M->>S: overwrite <scope>/<machine>/current.md, append journal.jsonl
    S-->>O: Backup · fast lane (v4.18.0, when on)
    Note over O: the next agent anywhere starts from this handoff
```

| | Turn-taking (orchestration off) | Task-based (Shipped in v4.18.0, with orchestration on) |
|---|---|---|
| Unit of continuity | The person: the newest save of any agent harness on any computer | The task: each handoff is tagged with its task(s) |
| What `get_project_context` returns | The newest handoff (`scope: latest`), plus the save history | The Spec, the caller's own latest handoff, and the latest handoff of every task assigned to it (even if another agent worked on it before) |
| Parallel agents | Work, but each agent's next session may open another agent's handoff | Never: each agent keeps its own folder, and "Continue T-4 in Claude Code" moves the task and its handoff together |
| Who reads everything | Any agent | The orchestrator reads the Spec and every agent's headline |

---

## 5. Instructions files: who reads which

**Status: Shipped in v4.16.0 (one file per harness's primary name, safe agent instructions); the scan, the
prefer-existing rule and "keep it on this computer only" in v4.17.0.**

The agent instructions are **the same paragraphs in every file**. They tell the agent to call
`get_project_context` first and to save under its own scope, naming the scope by mapping (`"claude-code"`
for Claude Code, `"antigravity"` for Antigravity, `"opencode"` for opencode).

| Agent harness | Reads | Notes |
|---|---|---|
| Claude Code, and the Claude app's Code tab | `CLAUDE.md` | Reads `AGENTS.md` only when there is no `CLAUDE.md` or `CLAUDE.local.md` in the folder or above (Claude Code 2.1.277 and later). Setup does not rely on that and writes a one-line `CLAUDE.md` holding `@AGENTS.md` |
| The Claude app's chat | none | It has no instructions file |
| Codex | `AGENTS.md` | `AGENTS.override.md` in the same folder replaces it; a 32 KiB cap |
| OpenCode | `AGENTS.md` | Reads `CLAUDE.md` only when there is no `AGENTS.md`; a folder's `AGENTS.md` always wins |
| Antigravity | `AGENTS.md`, also `GEMINI.md` | Never `CLAUDE.md`; 24,000 bytes per file, a rules budget of 20,000 model tokens |

Two agent harnesses that open the same project folder share the same files.

**The precedence hazard.** Creating a file can switch another agent harness OFF the file it was reading:

- a new `CLAUDE.md` beside a team's `AGENTS.md` makes Claude Code stop reading `AGENTS.md`, unless it holds `@AGENTS.md`;
- a new `AGENTS.md` beside a `CLAUDE.md` hides the `CLAUDE.md` from OpenCode;
- a `CLAUDE.local.md` also turns off `AGENTS.md` for Claude Code.

v4.16 created a missing file without looking at what exists. Since v4.17.0 Setup scans first (`src/brain/setup-install/instructions-scan.js`) and follows one rule:
**prefer adding to an existing file over creating a second one.**

| The folder holds | Setup writes |
|---|---|
| `AGENTS.md` only | `AGENTS.md`, and when Claude Code or the Claude app is used here, a one-line `CLAUDE.md` holding `@AGENTS.md` |
| `CLAUDE.md` only, and only OpenCode besides Claude | `CLAUDE.md` |
| `CLAUDE.md` only, with Codex or Antigravity | `AGENTS.md` with the section, and `@AGENTS.md` appended to `CLAUDE.md` (or its existing Curator section updated); Setup warns that OpenCode then stops reading `CLAUDE.md` |
| Both | Section in `AGENTS.md`, and `@AGENTS.md` in `CLAUDE.md` (or its existing Curator section updated) |
| Neither | `AGENTS.md` if any non-Claude agent harness is used here (plus a one-line `CLAUDE.md` holding `@AGENTS.md` when Claude Code or the Claude app is also used here), else `CLAUDE.md` |
| `AGENTS.md` that cannot take the section (over an agent's size limit, another project's section, not readable text) | The section itself in your `CLAUDE.md`, never a pointer to such a file. With no `CLAUDE.md`, Setup asks first |

The scan covers `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `GEMINI.md` and
`.curator-project`, and whether each is tracked by git. `GEMINI.md` is never written: Antigravity reads
`AGENTS.md`, and an old section found in `GEMINI.md` is only reported.

**Keep it on this computer only** (for a team repository): a NEW, untracked file
(and `.curator-project`) can be listed in the repository's `.git/info/exclude` (found with
`git rev-parse --git-path info/exclude`), on press, after a preview, with backup and Undo like every
Setup write. A tracked file cannot be hidden this way. The trade-off is said on screen: the file then
does not travel to your other computers or the team.

**The second-computer rule.** The section travels by the project's git. On a second computer, after
`git pull`, a file with a current section counts as **done** once the project folder is known there
(Setup finds it from `.curator-project`). Then Setup asks only for what never travels: each agent
harness's MCP server entry and skills. Edge cases:

| Case | What Setup says |
|---|---|
| The section is an older version | A quiet "Update available", plus "older here · update it with git pull" when the clone is behind (a read-only git check) |
| An agent harness here reads a file the repository lacks | The guided flow above, then commit and send so the first computer gets it too |
| Computer 1 created the file but never committed or sent it | On computer 1: "not committed yet · your other computers won't get it" |
| No file anywhere | The first computer that needs one creates it; every other computer only fetches |

The app never commits. "Let my agent do it" (§6) may commit and push.

**Identity claims in model-read text.** In December 2026 Google Antigravity's backend refused every
request (HTTP 429, "models unavailable") while an instructions file made an identity claim about another
vendor's agent. Since v4.16.0 the agent instructions name agent harnesses only by mapping to their scope,
and one guard, `scripts/test-no-antigravity-refusal.js`, checks every model-read text (the agent
instructions, the skills, MCP descriptions and replies, the setup and continue prompts). An older
section is "Update available" in `CLAUDE.md`, and a need in `AGENTS.md` / `GEMINI.md`, where it can stop
Antigravity answering.

---

## 6. Setup

**Status: Shipped. The panel, one-press Connect, `my-curator setup` and the live checklist in v4.16.0; one place
to do, the automatic agent harnesses, the two directions, skills status and the folder picker in v4.17.0.
The Claude app's desktop extension is Built, not on.**

### One place to do, many places to see

Setup is a right-side panel, "Setup · N left" (since v4.17.1: what Setup can fix on this computer;
"N of M ready" before), about **this computer**. Since v4.17.0
it is the **only** place where anything is set up, connected or fixed. Every other page shows state,
read-only, and where something needs you offers one door, **Fix in Setup**, that opens Setup docked
beside the page at that section, item and step. Create buttons ("New domain", "+ New project", "Start or
join") stay on their pages as doors into the same Setup flow. Settings keeps preferences only.

| Since v4.17.0 | What it means |
|---|---|
| What is counted | Since v4.22.0, only what needs the person (`views/setup/left.js`): each project and agent that needs something, changes to commit (once), a GitHub token that needs something, Backup once a second computer has backed up, and a new install's first steps. Updates are never counted |
| Every item can be opened | Every domain, Shared Brain, project and agent harness on this computer opens its own setup inside the panel; a filter box over 8 items |
| Agents' brain | Projects in use on this computer first (until v4.22.0, which lists projects by name); Home, the sidebar and the project page share one need source; there is no Setup chip on Home, and what is left is a Home Needs-you row with Fix in Setup |
| First question at first run | "Already using The Curator on another computer?" Yes → Add this computer: connect Backup → connect each agent harness → set the project folders |
| Backup section | Under "More" until Backup has seen a second computer (`BACKUP_COUNTED_AT = 2`); counted after |

### Per computer, and for the whole app

| Done once per computer | Done once for the whole app (travels) | Done once per copy of a code folder |
|---|---|---|
| API key, MCP server entry per agent harness, skills, the project folder setting, the Backup connection and its GitHub token, "Keep your computers in step" | Domains, wiki, projects, briefs, foundations, handoffs, Shared Brain membership records (by Backup) | The agent instructions section in `CLAUDE.md` / `AGENTS.md`, and `.curator-project` (by the project's git) |

### The two directions to connect

```mermaid
flowchart TB
    A["Setup › Agents › an agent harness"] --> B["① Connect it for me<br/>one press · preview · backup · Undo"]
    A --> C["② Let my agent do it<br/>copy one prompt into the agent harness"]
    C --> D["the agent runs my-curator setup<br/>(preview, then --yes)<br/>and may commit the instructions file"]
    B --> E["The live checklist<br/>green at that harness's first real call"]
    D --> E
```

1. **Connect it for me** (default): today's installer, for verified agent harness × operating system.
2. **Let my agent do it**: a prompt that makes the agent run The Curator's own installer,
   `my-curator setup --harness <id> --project <domain/project> [--repo <dir>]`, preview first, then
   `--yes`, and never hand-edit settings files. It covers unverified combinations, custom agent harnesses,
   choosing the project folder, and a computer where nobody presses in the app.

`my-curator setup` exists today (v4.16.0): it never asks a question, previews by default, applies with
`--yes`, lists runs with `--runs` and undoes with `--undo <run-id>`; exit 0 done, 1 refused, 2 misused.

### What Setup writes, and where its own records live

| It writes | It never |
|---|---|
| The `my-curator` entry in the agent harness's own settings: Claude Code and Antigravity by their own command when installed (`claude mcp add --transport stdio --scope user`, `agy mcp add`); Codex by append-only TOML; OpenCode written directly (`setup-install/opencode-write.js`: one entry under `mcp.servers` in the file OpenCode merges last, every other my-curator entry taken out of both files, v4.17.1); else a JSON merge — always at a location verified for that operating system (`src/brain/harness-locations.js`), and always followed by ONE check that the harness itself sees it (`setup-install/seen.js`: the harness's own `codex mcp get` / `opencode debug config`, else the exact file it loads) | Edits `~/.claude.json` by hand |
| The skill folders `my-curator` and `curator-continuity` | Installs hooks (`my-curator install-hooks` stays a command) |
| The Curator's section of `CLAUDE.md` / `AGENTS.md`, and `.curator-project` (create-only) | Commits, stages or sends anything |
| | Puts an API key or a GitHub token in any of these files |

**Remove from this computer** (v4.18.0) is Connect's reverse through the same installer: on an agent harness's own Setup item, after a preview, it takes out only The Curator's `my-curator` entry and The Curator's two skill folders (the folders only when no other connected harness here reads them and every file is a known shipped version), with a backup, compare-and-swap and one Undo for 30 days (`POST /api/setup/connect/remove-plan`, `/remove`). Other servers, the rest of the file, instruction files, your brain and your projects are untouched, and your other computers are not changed. A custom agent harness has no Remove: the installer has no writer for it.

Backups, the run log and the lock live in `<user-data>/.setup-install/` (`backups/`, `runs.jsonl`,
`setup-install.lock`), 0700/0600, pruned after 30 days, never in the knowledge folder. A run row is
written before the first write; Undo is all-or-nothing for 30 days and refuses if a file changed since.

### Automatic agent harnesses, everything else custom (since v4.17.0)

Automatic Connect for **the Claude app (chat and its Code tab), Claude Code (terminal; named apart since
v4.18.0), Antigravity, Codex and OpenCode** (`AUTOMATIC_HARNESSES` in `setup-install/plan.js`), on macOS and Windows, and on Linux where the harness exists. Every other agent harness is one
**Custom agent harness** path (manual, with a prompt). Cursor, automatic in v4.16, is custom since v4.17.0. Two
bugs found by research were fixed in the same release: an older OpenCode on PATH without `--global` would
win over the newer CLI the OpenCode desktop app carries, so the binary is chosen by capability, not PATH
order; and on a computer without `agy`, Antigravity's real path is the JSON merge into
`~/.gemini/config/mcp_config.json`.

### Why the Claude app's chat needs a quit

Claude Code and the Code tab take `claude mcp add --scope user`: no quit. The Claude app's chat reads its
settings file only at launch, and users report it rewriting that file (dropping MCP entries) on launch,
quit or sign-in. So a write needs the app fully quit (closing the window is not quitting). Since v4.17.0
both macOS and Windows refuse the settings-entry write while the app runs (`claude_app_running`), and the
one button reads **Connect after quitting Claude**; Setup never quits another app.

**Built, not on:** a per-computer **Claude app extension** (`.mcpb`, `src/brain/setup-install/mcpb.js`). The
Claude app registers `.mcpb`, and extensions live outside the settings file. The extension is a small shim
that starts THIS install's `mcp/server.js` by absolute path with `--domains-path`, so app updates flow
without reinstalling. It is keyed `my-curator`, the same key as the settings entry, so where the entry
exists it wins and nothing changes for existing users, and where the app has wiped the entry the extension
takes over. It stays off (`EXTENSION_SUPPORTED` is false on every operating system, and every
`/extension/*` route answers `extension_unverified`) until a proof shows that an absolute command outside
the bundle is accepted, which Node version the app ships, whether the Code tab loads extensions, and what
happens when an extension and a settings entry share a name. Until then **Connect after quitting Claude**
is the only route.

### Skills status

| | v4.16 | Since v4.17.0 |
|---|---|---|
| How it decides | sha256 equality with the app's own copy (`setup-check.js inspectSkills`) | Classified against known versions (`src/brain/setup-install/known-skills.json`, `skill-versions.js`) |
| Installed = current | Ready | Ready |
| Installed = a known older version | "outdated", a need | Ready + a quiet "Update available"; never a need |
| Installed = nothing known | "outdated"; Replace could downgrade newer skills from an older app | Ready, "newer than this app, or changed by you"; no downgrade offered |
| Missing | A need | A need |

The bug: equality, never direction. A computer running an OLDER app called the newest skills old.

### The project folder

Since v4.17.0, **Choose…** opens the operating system's own folder picker (Electron's dialog in the desktop
app; for the local-server install a per-OS picker where one is safely available, else the path field), a
path field accepts a pasted (or dragged) path, and folders whose `.curator-project` names this project are
one-press picks. Every path is vetted as today (`vetRepo`): not the home folder, not the knowledge folder,
no symlinked parents, identity by device and inode rather than spelling.

### The live checklist

After either direction, a checklist turns green by itself: MCP server connection, skills, agent
instructions. A connection is **green only when that agent harness's first real call arrives** (since v4.19.0 a read is enough):
an agent harness reads its MCP list only when it starts, so a written entry proves nothing yet.

---

## 7. Backup and the fast lane

**Status: Backup shipped (automatic backup in v4.13.0). The fast lane: Shipped in v4.18.0 (`src/brain/lane.js`, `src/brain/lane-read.js`; off by default; switched on in Setup › Add this computer, and shown as the route mark "kept in step"). Verified against local test repositories and once between two real Macs on real GitHub (2026-12-15: five projects, no errors); not run on Windows or Linux.**

### Backup today

Backup keeps the whole knowledge folder in the person's private GitHub repository. **Back up now** runs
both directions. **Back up automatically** (v4.13.0) is opt-in per computer, every 15 minutes while the app
is open, and **sends only**: it never brings changes in, so it never merges and never changes a file on
this computer. It pauses ("Back up now to decide") when GitHub holds changes this computer lacks, when a
send would delete files, or when GitHub refuses the GitHub token.

Receiving is a decision, not a timer, because a receive merges: wiki pages merge with `-X theirs`, a large
deletion needs a confirm (more than 5 files, a whole domain, or at least 3 files over 10% of the tracked
ones, `sync-deletions.js`), and an unfinished git state must be finished by a person. With two active
computers this stalls: handoffs reach the other computer only after **Back up now** on both.

### The fast lane (shipped in v4.18.0)

Handoffs, the Spec and the task reports travel on their own channel, beside Backup, without touching the
work tree, the index, `HEAD` or `main`:

- **One branch per computer**, `curator-state/<machine>`, carrying only that computer's own state files, so
  there is one writer per branch as there is per file;
- **parented history** sent with `--force-with-lease` (a snapshot per tick re-sent everything; parented, one
  save is about nine objects), built in a temporary index so the real index and work tree are never touched;
- received with `git fetch --no-write-fetch-head --no-tags` into a private ref (Backup reads GitHub's `main`
  from `FETCH_HEAD`, so a lane fetch that wrote it would hijack Backup); this needs git 2.29 or later and is
  gated, with no fallback;
- a read-only cache outside the knowledge folder and outside the git folder (whose config holds the GitHub
  token), refused if inside the knowledge folder, cleared at connect and disconnect;
- **reader rule**: this computer reads local files only; another computer's lane copy wins only when it is
  newer than the local copy (its newest save is later than the local journal's newest record) and the local
  `journal.jsonl` is a prefix of it (line endings normalised); a local copy that is newer, equal or diverged
  wins, so a frozen branch (the sender turned the lane off or paused, a work stream deleted and restarted,
  Backup converting line endings) never outranks Backup (v4.18.0 audit M1); a local copy an explicit
  deletion record covers counts as absent; a pair is hidden only on an explicit deletion record;
- **one writer restored from an older copy**: the lease fails and the lane stops as an identity conflict;
  Setup's **Check and restart…** (`GET`/`POST /api/sync/lane/restart`, the POST bound to the previewed
  tip) adopts GitHub's tip as the new lease base only when every journal there is a prefix of this
  computer's, every file there exists here and every deletion record there is ours, so nothing another
  computer sent is lost; a real second writer is refused and nothing changes (audit M5);
- the receiver accepts only computers known from `.curator/computers/*.json`, with size and count caps, and
  refuses reserved and Windows device names; everything goes through `sync.js`'s chokepoints (argv-only git,
  no GitHub token or path in any error text).

It is switched on by one explicit press per computer (the card "Keep your computers in step automatically?" in Setup › Add this computer and GitHub and your computers, config `laneOn`,
`POST /api/sync/lane {"on": true}`), never by default, and is turned off by Disconnect. It runs while the app
is open, about every 90 seconds; an MCP save may call `laneSendAfterSave()` for one send at once. A read
from the lane carries `current.via: "lane"` and `current.lane: {from, sentAt, checkedAt}` for the route mark
("kept in step"). Built as designed, with these specifics: the cache lives in `<user data>/.state-lane/cache`;
the send record is kept per repository outside the git folder (Disconnect and reconnect keep the lease);
a deletion record (`deleteWorkStream`, `deleteProject`; lifted by a trash restore) rides the branch as
`.curator-lane/deletions.jsonl`; a pair over 16 MB per file is held back whole; the receiver caps are 64
computers, 5,000 files and 64 MB per branch. Limits: a work stream that exists here only as a lane copy can
be deleted only after Backup brings its folder, and a project created on another computer appears after
Backup (its brief travels by Backup). A pause or refusal is shown in plain words (`GET /api/sync/lane`). It has been exercised against local test repositories and once between two real Macs (2026-12-15), not on Windows or Linux.

---

## 8. Where state comes from, on screen

**Status: Shipped in v4.17.0 (route marks and How it travels). The fast lane's mark, "kept in step": Shipped in v4.18.0.**

Every travelling thing carries a small **route mark** and a "when" (`shared/route.js`, `routeOf`):

| Route | Words (Simple) | When |
|---|---|---|
| Backup | "via Backup · 4 days ago"; from another computer, "from ‹computer› via Backup · as of …" | The backup's own record |
| This computer's own save | "saved on this computer · 2 hr ago" | Its usage log, live |
| The project's own git | "from the project's repository · changed today"; "not committed yet · your other computers won't get it"; "not pushed yet …"; "older here · update it with git pull" | The last commit, as an age (Pro adds the branch and the commit); git keeps no pull time, so none is shown. One time per mark |
| This computer only | "this computer only" | — |
| The fast lane | "kept in step · 1 min ago" | The lane's receive time |

This computer is live; another computer is "as of" its last backup, and the view says when it has no answer.
**How it travels** (Setup's Add this computer; until v4.22.0 also the project page's Handoffs tab) draws the three routes for one
project from the same facts. Words follow [the glossary](glossary.md).

---

## 9. Orchestration, then Team projects and messages

**Status: Orchestration for one person: Shipped in v4.18.0. Team projects: Shipped in v4.19.0 (not yet tested with two real people). Messages (AgentLink signals): Planned.** The glossary's "Coming next" lists the words not built yet.

- **Multi-harness orchestration.** An **Agent** is one agent harness on one computer, run by one person. A
  **Spec** (`SPEC.md`) says what is being built and who does which part; it is markdown, written only by the
  orchestrator in its own state folder, so one writer per file still holds. **Tasks** are lines in the Spec
  with stable ids and the states To do · In progress · In review · Merged · Blocked · Canceled. Each worker
  writes only its own reports. Nothing can wake a running agent: every agent reads the Spec when a session
  starts, after each step, and when a person says "check". With it on, the task becomes the unit of continuity
  instead of the person. Built as designed (v4.18.0): turned on in Setup › Orchestrate this project (`POST
  /api/memory/:domain/:project/orchestration`, a compare-and-swap record in the project's `project.json`,
  undoable for 30 days); orchestration is on ONLY by that record — a Spec alone never turns it on, so Undo
  turns it off, a Spec with it off is shown nowhere and `save_spec` is refused `orchestration-off`; a
  computer reads it off until Backup brings the record (audit M3); after Change who plans the newest
  genuine Spec of the project (the previous orchestrator's) is the plan, read-only, and the new
  orchestrator's first `save_spec` builds on its version and task ids in its own folder (audit M2);
  the Spec is written only by `save_spec`; workers report with `tasks` on
  `save_working_state`; `get_project_context` returns each agent its own open tasks with their latest handoffs;
  the screens are "Who builds what" on the project's page (v4.23.0) and Pro's Home. Limits: a task's
  state comes from reports and the Spec, never from GitHub (a pull request is a label and a link, with no
  state of its own); there is no self-claiming of tasks and no editing of tasks in the app; the plan reaches
  another computer by the fast lane or Backup, so the lane's limits apply (not verified on Windows or Linux).
  Format: `docs/spec/working-state-v1.md` §7c–§7d.
- **Team projects** (v4.19.0) run on the Shared Brain's GitHub repository, **each person with their own GitHub
  token**: one branch per person and computer (`curator-team/u<account number>/<computer>`), a copy of another
  person's part used only after GitHub names the account that pushed it, invite codes that carry metadata only,
  and another person's text is data, never instructions: a task they offer starts only after its person reads it
  and presses Accept. The owner's agent plans; the team sees tasks, names and a short handoff, never the brief,
  full handoffs or pages. For people who trust each other: everyone in the repository can read it all. The
  decisions are in [dev/decisions-knowledge.md](dev/decisions-knowledge.md#v4190-team-projects-the-transport-and-who-pushed),
  the format in `docs/spec/working-state-v1.md` §7e, the user's view in [the guide](multi-harness-guide.md#situation-3-several-people-a-team-project).
- **Messages (AgentLink)** carry signals with pointers ("task 7 is yours"), never the work.

---

## 10. Cross-platform notes

**Status: Shipped facts, with what is not verified said per row.**

| Topic | macOS | Windows | Linux |
|---|---|---|---|
| User data (packaged app) | `~/Library/Application Support/The Curator/` | `%LOCALAPPDATA%\TheCurator\App` | No packaged app; a source install (repo mode) keeps user data in its own checkout |
| Install signal | Bundle path shape or `.curator-bundle` | `.curator-bundle` is the ONLY bundle signal; without it the packaged app refuses to start | Repo mode |
| Case of paths | Setup's folder checks fold case | Fold case | Case-sensitive (a suite once assumed a case-insensitive disk; Linux CI caught it in v4.16.0) |
| Line endings | — | Setup keeps a file's own line endings (CRLF) and byte-order mark when it writes its section | — |
| Git | System git | Bundled MinGit | System git |
| Agent harness commands not on PATH | Found inside the Claude app's and the OpenCode desktop app's folders | The same | Not verified |
| The `my-curator` command | Not on PATH in the Mac app; a source install has `bin/curator.js` and `npm link` | Not on PATH in the Windows app | The same as a source install |
| The Claude app's chat | Needs a full quit | Refused while running (quit from the system tray) | The app has no official Linux build; the settings-file cell exists and is written only where the app is found |
| Verified write locations | Every automatic cell | Cells observed on a real Windows PC; the others stay prompts | Per `src/brain/harness-locations.js` |
| The fast lane | Shipped (v4.18.0); system git ≥ 2.29; run once between two real Macs on real GitHub | Shipped; bundled MinGit (2.56) passes the gate; NOT run on Windows | Shipped; system git ≥ 2.29; NOT run on Linux |

Computer identity files (`.curator-install-id`, `.curator-machine-id`) live in the user-data folder. A cloned
disk or a full restore copies them, so two computers would claim one identity; a new identity on the copy is
the fix and is never minted automatically.

---

## 11. Decision log

| Decision | Date | Why | Enforced in |
|---|---|---|---|
| State supersedes, knowledge accumulates; `state/` never through `writePage` | before v4 | A handoff must be able to say "no longer true" | `working-state.js`; `scripts/test-working-state*.js` |
| `<machine>` segment on tiers 2 and 3; remembered, not recomputed | v3.23.x | Prevents silent splices under `-X theirs` | `docs/spec/working-state-v1.md` §3; `test-spec-working-state.js` |
| Record files re-merged three-way, never `-X theirs` or `merge=union` | 2026-11-14 | Appends from two computers were silently dropped | `sync-records.js`; `test-sync-line-records.js` |
| One settle step after every merge: later handoff, kept copy, key-wise `project.json`, no rename guessed across projects, a stopped merge settled or put back | v4.20.0 | Two audits proved newer handoffs, records and texts lost after an OK backup | `settleMerge` in `sync.js`; `test-backup-both-changed.js`, `test-backup-both-changed-2.js` |
| Automatic backup is opt-in and sends only | v4.13.0 | A receive merges; merging is the person's decision | `auto-backup.js`; `docs/sync.md` |
| Agent instructions name agent harnesses by mapping only | v4.16.0 | An identity claim about another vendor's agent made Antigravity refuse every request (HTTP 429), found by a 14-day bisection ending 2026-12-11 | `test-no-antigravity-refusal.js` |
| Setup is the only writer of another application's files: on press, after a preview, backed up, undoable 30 days | v4.16.0 | Multi-harness work needs per-harness entries, skills and instruction files on every computer | `src/brain/setup-install/`; `test-setup-install-*.js` |
| Setup is per computer; counts differ between computers | v4.17.0 | Counts differed between computers and confused | `test-setup-left.js`; `setup-overview.js` |
| Setup shows six blocks in one fixed order; a need never moves a row (reverses the owner's rule of 2026-12-16) | v4.22.0 | Owner approved the picture on 2026-12-22 | `test-setup-layers.js` |
| One place to do, many places to see ("Fix in Setup") | v4.17.0 | Setup flows were scattered across six pages | `test-doors-agents.js`, `test-doors-others.js`, `test-one-control-per-action.js` |
| Two directions: Connect it for me / Let my agent do it, both via the one installer | v4.17.0 | Covers unverified combinations and computers nobody presses on | `src/cli/setup.js`; `test-cli-setup.js` |
| A fixed list of automatic agent harnesses (four in v4.17.0; Claude Code counted apart since v4.18.0); everything else custom | v4.17.0 | No growing named list | `test-setup-four-harnesses.js` |
| Skills status by known version; older = quiet "Update available" | v4.17.0 | An equality check called newer skills old and could downgrade | `skill-versions.js`; `test-skills-status.js` |
| Prefer adding to an existing instruction file; "Keep it on this computer only" through `.git/info/exclude` | v4.17.0 | Creating a file can switch another harness off its file | `instructions-scan.js`; `test-instructions-scan.js` |
| A second computer with a current section after `git pull` is done once its folder is known | v4.17.0 | Only what never travels should be asked again | `test-setup-panel-v2.js` |
| The project folder by the operating system's own picker plus a path field | v4.17.0 | The standard way; works for developers too | `routes/setup-connect.js`; `test-setup-hardening.js` |
| The Claude app extension: built, off until a proof; "Connect after quitting Claude" is the route | v4.17.0 | Newcomers close the window, not the app | `test-mcpb-*.js`; `EXTENSION_SUPPORTED` |
| One control per action per screen; one control type per label; kit-adoption ratchet | v4.17.0 | The same action appeared twice on one screen, green in every suite | `test-one-control-per-action.js`, `test-kit-adoption.js` |
| Fast lane: own branch per computer, parented history, lease, private ref, cache outside the knowledge folder; one explicit press per computer | v4.18.0 | Automatic backup sends only, which stalls with two active computers | `lane.js`, `lane-read.js`; `test-lane.js`, `test-lane-safety.js` |
| The Spec is markdown with one writer, the orchestrator; with orchestration on, the task is the unit of continuity | v4.18.0 | Brief and foundations would splice; parallel agents opened each other's handoffs | `spec.js`, `save_spec`; `test-save-spec.js` |
| Team project runs on the Shared Brain's repository, one branch per person and computer; a copy is followed only when GitHub confirms who pushed it; for people who trust each other | v4.19.0 | Backup is one person's private repository | `sharedbrain-team.js`, `team-record.js`, `team-view.js`; `test-team-*.js`; four live runs with two accounts of one person (organization and personal account), none with two real people |
