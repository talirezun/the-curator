# Backup across computers

Keep your The Curator in step across multiple computers — for free, with no subscription, using a private GitHub repository that only you can access.

---

## What back up does and why it's useful

By default, your brain managed by The Curator lives only on one computer. If you use a laptop at home and a desktop at university, your knowledge stays stuck on whichever computer you last used it on.

The Backup feature solves this. It uses a **free, private GitHub repository** as a middleman: you push your knowledge up to GitHub, then pull it down on your other computer. Your notes never leave GitHub's servers (which only you can access — the repository is private), and you never need to pay for a backup subscription.

Compared to alternatives:
- No Obsidian Backup subscription ($10–$25/month)
- No Dropbox or iCloud complications
- No manual copying of folders
- Everything is version-controlled — if you accidentally delete pages, you can recover them

---

## What gets backed up (and what doesn't)

| Item | Synced? | Reason |
|------|---------|--------|
| Wiki pages (`wiki/`) | Yes | This is your knowledge — the whole point |
| Ask conversations (`conversations/`) | Yes | So you can continue threads on any computer |
| Domain schemas (`CLAUDE.md`) | Yes | So the AI behaves consistently everywhere |
| Working state (`state/`) | Yes | Deliberate, not an oversight — the whole point of a session handoff is that it follows you to your next computer, harness, or model. See below for the one thing to know about how it stays safe from a silent overwrite |
| The full text of each source (`sources/`, v4.22.0) | Yes | So Ask and your agents find a detail on any computer. It is every word of your documents, in your private repository: [what it is](user-guide.md#the-full-text-of-a-source) |
| Sources (`raw/`) | No | These can be large; re-add from the original file if needed. A per-domain manifest of what was added (filename, size, add date) DOES back up inside `wiki/`, so on a second computer a summary page can still tell you what its source was called and when it arrived, even though the file itself isn't there — see the reader overlay's "Reveal in Finder" bar or [mcp-user-guide.md](mcp-user-guide.md)'s `get_raw_source` section |
| AI provider API keys (`.curator-config.json`, or `.env` if you use the developer fallback) | No | Never backed up — they stay on each computer only, for every provider. Add your key again on each computer |
| App code (`src/`, `package.json`, etc.) | No | The app is installed separately on each computer |
| Backup config (`.sync-config.json`) | No | Contains your PAT — stays local only |
| Write locks (`.write-lock`) | No | Machine-local state, not knowledge. Syncing one meant a crash on computer A could block writes on computer B for up to 30 minutes (fixed in v3.0.15) |
| Finder metadata (`.DS_Store`) | No | macOS drops these into any folder Finder browses. They carry zero wiki content but, if already committed from before this rule existed, would re-sync to every computer on every push/pull and inflate the "pending changes" badge for nothing (fixed in v3.0.16) |
| MCP write log (`.mcp-write-log.jsonl`) | No, unless an old backup already carries it | A per-domain record of what Claude wrote through the MCP, meant to stay on its computer. A backup that took it in before this rule existed goes on carrying it, because git ignores no file it already follows; there, both computers' lines are merged (see Record files below) |
| Batch-ingest queue (`.ingest-queue/`) | No | Mid-batch operational state plus staged source files. It normally lives outside your knowledge folder entirely; the rule is a safety net |
| Obsidian workspace state (`.obsidian/workspace.json`) | No | Obsidian rewrites it on essentially every pane move or tab switch, so tracking it makes the Backup badge tick constantly. Deliberately narrow — the rest of `.obsidian/` (appearance, graph and plugin settings) **does** back up, since whether those follow you between computers is your preference, not ours (v3.5.1) |
| Obsidian Bases and Untitled notes (`*.base`, `Untitled.md`, `Untitled 1.md`) | No | Added for the empty stubs Obsidian creates when a wikilink resolves to nothing (v3.5.1). A `.base` file you made yourself is skipped too, so keep your own copy. The Backup page lists them |
| Files that look like secrets (`.env*`, `*.pem`, `*.key`, `id_rsa`, `credentials.json`, `secrets.yaml`, `.npmrc`, `.ssh/` and similar) | No | Refused by name, in any folder, however the folder was chosen. See "Secrets" below |
| Obsidian plugin settings that hold a key (`.obsidian/plugins/*/data.json`) | No | AI plugins keep your API key there in plain text. Only a settings file that actually holds a key value stays behind; other plugin settings still back up |
| A folder with its own git history (a `.git` inside it) | No | Backup cannot copy it. See "A folder with its own git history" below |
| Other folders and files that are not domains | **Yes** | See "Folders that are not domains" below |

> The authoritative list is `DOMAINS_GITIGNORE_RULES` in [`src/brain/sync.js`](../src/brain/sync.js), with the secret patterns in [`src/brain/sync-safety.js`](../src/brain/sync-safety.js). The app adds any missing rule to `domains/.gitignore` on every push and pull, and keeps your own lines.

**You can see all of this.** The Backup page has a section called "What Backup does not back up", which names the files in each group above. Connecting shows the same list first when there is something to decide.

### Secrets

A file that looks like a secret stays on your computer, and the Backup page names it. This goes by the file's **name**. A key pasted into a note is not detected, and a page called `credentials.md` is treated as an ordinary page. A Keynote deck also ends in `.key`, so it is left out too; rename it or export a PDF if you want it backed up.

**If a secret is already in your repository**, because an earlier version sent it, the Backup page warns you. Backup no longer sends changes to that file, but The Curator never rewrites history, so:

1. Replace the key or password with a new one. The old one stays in the repository's history.
2. Move the file out of your knowledge folder, Backup once, and move it back. It then stays on this computer only. Your other computers lose their copy on their next Backup, so copy it first.
3. To remove the history as well, make a new empty private repository, Disconnect, connect to the new one with **Send this computer’s folder**, then delete the old repository on GitHub.

### Folders that are not domains

A folder without a `CLAUDE.md`, and any loose file at the top of your knowledge folder, **is backed up**. That is deliberate: this folder is often an Obsidian vault, and pasted images live in an attachments folder there. Stopping the backup of a folder that is already in the repository would also delete it from your other computers on their next Backup.

Before the first push you are shown these folders and can choose **Connect, and leave out those folders**. Later on, add a line such as `/Private Journal/` to the `.gitignore` file in your knowledge folder before that folder's first back up. A line added after that does not remove what is already in the repository.

### A folder with its own git history

Backup cannot copy a folder that has its own `.git`. It leaves that folder out, backs up everything else, and says so on the Backup page and in every result. Nothing in that folder is touched. Your options:

- Keep it as it is, if its own repository pushes somewhere.
- Choose that folder itself as your knowledge folder (Domains, **Use existing folder**). A `.git` at the top of the knowledge folder is fine.
- Delete its `.git` folder if you do not need its history, then Backup. The files are then backed up like any others.

If that folder is the only thing there, connecting is refused, because nothing could be backed up.

**If an earlier version already connected such a folder**, your repository holds an empty link in its place and every Backup failed with a long git message. The next Backup removes the link. Nothing is lost, because the link held no content, and the files in the folder are not changed. They are still not on GitHub until you choose one of the options above.

### Working state and why its path has a computer name in it

Backup resolves any conflicting hunk with `git pull --no-rebase -X theirs` — on a genuine content conflict it keeps the incoming (origin) version and discards your local edit **silently**: no conflict markers, no warning, nothing to resolve by hand. That's fine for a wiki page, where the usual failure is two computers editing the *same* page, which is rare. It would be a real problem for working state, whose entire job is to be overwritten on every save — if two computers both wrote a handoff to the same file between backs up, one computer's session context would vanish without a trace.

That's why the handoff and its journal live at `state/[<project>/]<scope>/<machine>/current.md` and `…/journal.jsonl` — a real path segment for the computer, not decoration. Two computers never write the same file, so there's never a conflicting hunk to silently resolve away, and each computer's handoff survives independently.

**Since v4.20.0 both of the outcomes below are closed for a handoff** (the later save stands whole, see [When both computers changed the same file](#when-both-computers-changed-the-same-file-v4200)); they are kept here because they explain why the computer segment exists. **And losing an edit is the *milder* of the two things that can happen — which is worth knowing before you decide to hand-edit a state file on two computers.** `-X theirs` isn't "take their whole file"; it's a preference that only applies where both sides changed the *same lines*. Where one side left a section untouched, the other side's edit merges in cleanly. So instead of one version winning, you can get a **splice** — a single tidy file containing one computer's heading and timestamp with another computer's section dropped into it. Git reports a clean, successful merge, because as far as git is concerned it was one. The result reads as a perfectly normal document that neither computer actually wrote, and nothing in The Curator flags it, because the checks that exist look for a *malformed* file and a spliced one isn't malformed.

**The one exception:** `state/project.md`, the standing project brief, has *no* computer segment — one file per project, because the brief belongs to the project rather than to any one computer. Edit it from two computers between backs up and you're back in the conflicting-hunk case above (since v4.20.0 the losing computer's text is kept beside it as `project.md.kept-…` and the backup says so). In practice this is a small risk — the brief changes on the order of weeks — but it is a real one rather than a theoretical one, and it grew in v3.48.0: the brief gained the app's own editor and the `save_project_brief` MCP tool beside hand-editing, so three routes now reach one file with no computer segment. If you edit it in the app or in Obsidian, back up soon after — the same advice this guide already gives for any wiki page.

**Foundations (v3.59.0) share the same carve-out, and for a project's foundations the
mitigation that covers the brief — "it changes rarely, and only one function writes it" — doesn't
hold quite as cleanly.** `state/<project>/foundations/` has no computer segment either, by design:
a repo-owned read-only copy is meant to be identical bytes on every computer, so there is normally nothing
for two copies to disagree about. But a read-only copy *can* be refreshed independently on several
computers at different commits of the same repository, and when that happens on two computers
between backs up, it is the same conflicting-hunk case as the brief — the loser's refresh is dropped
silently. The rule this release ships is to treat that as acceptable rather than to add a second
mechanism: a repo-owned read-only copy **converges to whichever computer saved last**, and that is a safe
place to land *because the repository, not the read-only copy, is the source of truth*. Any computer can
re-assert its own checkout's state on its next save (passing `repo_root` to `save_working_state`,
or pressing **Refresh from repo** in the app) — the refresh is a cheap, idempotent byte comparison,
so "just refresh again" is a real fix rather than a workaround. The Foundations block shows the
stored commit beside your local checkout's `HEAD` when it's reachable, so a read-only copy that has drifted
behind is visible rather than silent. Curator-owned foundations — written for you by an agent, or
(v3.61.0) by you directly, in the app's own editor — are lower-traffic still, and share the brief's
carve-out exactly: edit rarely, back up soon after.

#### Foundations, and the no-machine-segment bargain, again

**v3.61.0 gave a curator-owned foundation a second, human writer** — the Foundations block's own
editor, described in [working-state.md](working-state.md#the-human-edit-surface-a-second-reader-and-writer-and-why-it-is-still-one-writer-per-file)
— and it is worth stating plainly that this does **not** change anything about the paragraph above.
The bargain was never "only one *process* may touch this file" — a browser and an MCP-connected
agent are always two processes, and were before this release too. It was "one **ownership** per
project, and whichever writer touches a document stamps it with the truth about who wrote it": a
human edit through the app is stamped `authoredBy: {kind: 'human'}`, an agent's through
`save_foundation` stamped with its own harness and model, and neither can land on a repo-owned
read-only copy at all — that ownership check happens in the store, before any write reaches disk, the same
gate that already refused a mismatched `save_foundation` call. What is genuinely new is only that
you, personally, are now one more source of edits sharing this file's no-machine-segment risk: edit
a curator-owned foundation on your laptop, edit the *same* one on your desktop before backing up either,
and you are in the ordinary conflicting-hunk case two paragraphs up — the loser's edit dropped with
no warning. The advice does not change either: edit it, then back up soon after.

#### Mirroring from GitHub, and the token that does *not* get reused (v3.63.0)

A read-only copy can now be refreshed from the **repository** as well as from a checkout on this disk, so
*"source not on this computer"* is no longer a permanent state on every computer but one. Two things
about it belong in *this* guide rather than only in the technical one, because both are about a
credential you created for something else.

**Your Backup token is not reused for it.** Code is read with a token of its own, one per GitHub owner, that can only read (**Contents: Read-only**). You set it in [Setup › GitHub access](user-guide.md#github-access), and that chapter says what each token is for. A source that an earlier version was told to read with Backup's token keeps doing so until its owner has a token of its own.

**A refresh only ever reads.** The client the read-only copy uses can issue no HTTP verb but `GET` — there
is no `PUT`, no `DELETE` and no path to one — so a read-only copy refresh cannot write to the repository it
is mirroring, whatever token it is holding. The token itself is never written to a log, never put in
a URL, and never included in an error message; when something goes wrong the message names **which
file** the token came from, which is the part you can act on.

**What it does not change.** Everything in the two sections above still holds: foundations have no
computer segment, a read-only copy refreshed on two computers between backs up still converges to whichever saved
last, and the repository is still the source of truth. The remote arm makes *"refresh from the
source"* possible from any computer — it does not make two computers agree without one.

Because `state/` backs up, an agent saving working state adds to your pending-changes count exactly like an add or a conversation message does. If you see the Backup badge tick up between sessions with no add to explain it, a saved handoff is a normal cause, not a bug — see [`working-state.md`](working-state.md) for what's actually being written.

---

## Prerequisites

Before you start, you need:

1. **A free GitHub account** — sign up at [github.com](https://github.com) if you don't have one
2. **The The Curator app installed** on at least one computer (see the [User Guide](user-guide.md) for installation steps)
3. **An internet connection** when you back up (not required for normal use)

That's it. No developer tools, no command line, no extra software.

---

## First-time setup (about 3 minutes)

Backup is connected in **Setup**. It asks for a repository, a GitHub token and where to start; the steps below are how to get them.

> 🤖 **Using a coding agent?** If you have Claude Code, Cursor, opencode, Aider, or a similar agent wired to your computer and GitHub, you can skip the manual steps entirely — paste one prompt and it does all of this for you. See **[sync-via-coding-agent.md](sync-via-coding-agent.md)**.

### Step 1 — Open Backup

Click **Backup** at the bottom of the rail, then **Connect Backup…**. Setup opens beside the page with three things to fill in. Steps 2 to 5 are how to fill them.

### Step 2 — Create a private GitHub repository

Before you can fill that in, you need to create a repository on GitHub to store your knowledge. Do this now:

1. Go to [github.com/new](https://github.com/new)
2. Give it a name — something like `my-curator-brain` or `curator-knowledge`
3. Set visibility to **Private** (this is important — keeps your notes private)
4. Leave "Initialize this repository" unchecked (The Curator will do this)
5. Click **Create repository**
6. Copy the repository URL — it looks like `https://github.com/yourusername/my-curator-brain.git`

Now go back to The Curator.

### Step 3 — Enter the repository URL

Paste the URL you just copied into **Your backup repository on GitHub**.

<a id="step-4--create-and-enter-a-personal-access-token"></a>
### Step 4 — Create and enter a GitHub token

GitHub needs to verify that you have permission to read and write your repository. It does this using a **GitHub token** (GitHub calls it a personal access token) — think of it as a password specifically for this app.

Press **Create the token on GitHub** in Setup. GitHub's form opens with the name, the owner, the permission (**Contents: Read and write**) and an end date in one year filled in. Pick your backup repository under *Only select repositories*, press **Generate token**, copy it, and paste it into the **GitHub token** field. The Curator asks GitHub what it opens before you can connect.

What the token may do, its end date, the older (classic) kind and an organization's approval are explained in one place: [Setup › GitHub access](user-guide.md#github-access).

> Your token is stored in a file called `.sync-config.json` in your project folder, and in the Backup history's own settings. Both are gitignored — the token never leaves your computer. To change it later, open [Setup › GitHub access](user-guide.md#github-access); you do not need to disconnect.

### Step 5 — Choose your starting direction

Pick **Send this computer’s folder** or **Start from GitHub’s copy**. Setup offers the third way, **Merge — keep both**, when both sides have files:

| Option | Use it when | What it does to the folder on this computer |
|---|---|---|
| **Send this computer’s folder** | This is the first computer you're setting up, and the repository is empty (or has history but no files: the folder goes on top of that history, v4.21.0) | **Nothing.** It sends this folder up to GitHub |
| **Merge — keep both** | Both sides have content — a second computer that has already been used, or a folder another install has been backing up | **Adds** what's in the repository. Nothing here is deleted. Since v4.21.0 it also sends the combined folder to GitHub in the same press; if GitHub does not take it, Backup is connected and says *Not backed up yet* until **Back up now**. If sending it would delete many files from GitHub (a Backup git folder left from an earlier connect, with pages deleted here since), nothing is sent: **Back up now** shows the list and asks first |
| **Start from GitHub’s copy** | This computer is new or empty and you want to download an existing wiki | **Replaces** files that exist on both sides with the repository's version |

Click **Connect Backup**.

Before it changes anything, The Curator checks the repository against your folder
and tells you what it found. If **Start from GitHub’s copy** would replace files that are here with a
different version, it stops and says **how many, and which ones**, and offers
**Merge — keep both** instead. You can still choose to overwrite — it is your
folder — but you will see the count first, and you have to say so.

> **Why this exists.** Before v3.32.0 there was no third option and no count. A
> user connected a second install to a folder that already had a morning's work
> in it, was correctly told that "Send this computer’s folder" could not proceed, and the only
> other control on the screen checked the repository out over his folder. Four
> working-state handoffs and an append-only journal were destroyed. The count and
> the Merge option are the fix.

**If a connect does not finish (v4.1.2), nothing is left behind.** A wrong token, a mistyped address,
no network, or a refused push: the half-made back up history folder is removed (or, if one was there
before, put back as it was), the token is not left in it, and the `.gitignore` the connect wrote into
your folder is taken out again. Fix what the message says and press **Connect** again. The address and
the token are checked before anything is written, and the message names which one is wrong.

**One thing Merge does that is worth knowing:** because the two sides have no
shared history yet, every file in the repository looks new to it. So a page you
**deleted** on this computer since its last push **comes back**. That is the
direction chosen on purpose — a page reappearing is visible and one click to
remove, a page vanishing is not. Delete it again after the first back up.

### If another install already backs up this folder

If you point a second install of The Curator — say the Mac app — at a domains
folder that another install is already backing up, The Curator notices, and **joins
the existing back up history instead of starting a second one**. Nothing in your
folder is changed, and you'll see a note saying so before you click Connect.

This matters more than it sounds. Two back up setups over one folder means two
independent histories over the same files: each one's changes reach the other as
a *merge*, and merges can silently replace an edited page. One folder should have
exactly one back up history.

If the other install is connected to a **different** repository, The Curator
does not connect a second one. Instead Setup shows *"Another install
already backs up this folder"*, and says **where** the other connection is and
**which repository** it backs up to. The other connection is a hidden folder
named `.knowledge-git` next to your knowledge folder — for example
`~/the-curator/.knowledge-git`, left by an older copy of The Curator that was run
from `~/the-curator`. You do not need to find or start that other copy. Choose one
of two ways on, in Simple and in Pro:

- **Use that repository instead.** The address field takes that repository (its
  clean address, never the token) and The Curator checks again, then offers
  **Connect**: this computer joins that history. Your files stay as they are.
  The card says the address you had typed, and **Cancel** puts it back.
- **Set that connection aside…** A confirm names the folder. **Set it aside**
  renames it to `.knowledge-git-set-aside-<date>` in the same place — nothing is
  deleted, and your knowledge folder is not touched — then checks again and
  leaves **Connect** ready for the repository you typed. The note under the form
  says where the folder went and how to undo it, and stays there — across
  **Connect** presses, a decision card and a visit to another page — until this
  computer connects. **To undo**, rename it back to `.knowledge-git` while this
  computer's Backup is disconnected. The other copy of The Curator stops backing up
  this folder until you do.

Set aside waits, and moves nothing, while a backup is running in this app (it runs
inside the same one-at-a-time gate as a backup, so two presses at once move the
folder once and the second is told a run is going), while git is writing in that
folder (**any** `*.lock` file anywhere inside it, such as `index.lock`,
`refs/heads/main.lock` or `objects/maintenance.lock`, or `gc.pid` — the other
copy may be backing up, or git left a lock behind), while a page write holds a
domain's write lock, or when the new name is already taken by a link (even a
broken one). Each refusal says what to do; [Error messages](errors.md#connecting-backup-another-copy-of-the-curator-already-backs-up-this-folder)
lists them. Pressing it again after the folder has gone — or the folder going
away just before the rename — answers that it was already set aside. It is
`POST /api/sync/set-aside-foreign` with the folder the confirm named; a request
that names no folder is refused and moves nothing ([API reference](api-reference.md)).

**If you are already in that state** — you connected both before v3.32.0 — the
Backup view shows a banner headed *"Two back up histories over one folder"*. The fix is
two clicks: **Disconnect**, then **Connect** again with the same repository. The
reconnect joins the existing history, and nothing in your folder is touched. It is
deliberately not done for you: silently switching a working install onto a
different repository would orphan its commits, which is the same class of
unrequested decision that caused the data loss in the first place.

> ⚠️ **Backup is now safe to share; *writing* is not.** Joining one history stops the
> two installs building conflicting versions of your wiki. It does **not**
> coordinate them while they run — two servers writing one folder at the same
> moment is not a case either of them guards against. **Run one at a time.**
>
> **And the part people get caught by: closing the browser tab does not stop the
> browser install's server.** It keeps running in the background at near-zero CPU
> — that is deliberate, and it is why clicking the Dock icon reopens instantly —
> so closing the tab and then opening the Mac app leaves **both** running. To
> actually stop it: right-click its Dock icon → **Quit**, or `Ctrl + C` in the
> terminal you started it from.

---

## Setting up on a second computer

Once back up is working on your first computer, adding a second one takes about 2 minutes.

1. Install The Curator on the second computer ([install](install.md))
2. Open it, go to **Your brain** and press **Get it from GitHub** (v4.21.1; do not create a domain first). It opens Setup › **Add this computer**, which starts from GitHub's copy
3. Paste the same repository's address and a GitHub token for this computer, then press **Connect Backup**

**Nothing is sent to GitHub by this.** The check and the connect only read; the repository stays byte for byte as it was (`scripts/test-sync-connect-safety.js`, 12b). If this computer already has files that differ, Setup names them first and offers **Merge — keep both**, which keeps both and does send this computer's files.

With a domain here already, use **Backup › Connect Backup…** and choose **Start from GitHub’s copy** or merge.

Once it connects, all your wiki pages and conversations will appear on the new computer.

**Then connect your agent harnesses here, too.** Backup brings the knowledge folder, projects, briefs, foundations and handoffs. It never brings a harness's connection, its skills or your API key: those are per computer. Setup's **Add this computer** walks the rest in three steps (Backup, each agent harness, each project's folder); what travels by which route is one table in [One project, several AI agents](multi-harness-guide.md#what-travels-between-your-computers). A project's `CLAUDE.md` or `AGENTS.md` comes with the project's own git, not with Backup: `git pull` in the project's folder.

**If you left Step 5 on Send this computer’s folder** (the default), the push is refused because GitHub already holds
a wiki, and Setup offers **Merge — keep both**. **Cancel** takes you back to the form, where you can choose **Start from GitHub’s copy** instead. Both
work. Before v4.1.2 they did not: Merge then failed every time ("a branch named 'main' already
exists") and starting from GitHub’s copy said it "would overwrite 0 files", so only **Overwrite my local files** got through.
If an older version left such a half-finished connect behind, the next Merge or start from GitHub’s copy keeps that
commit on a branch of its own (`curator-before-connect-…`, never pushed) and goes ahead.

## Changing the knowledge folder while Backup is connected

**You can't, and that is on purpose (v4.1.2).** Backup backs up exactly one folder. Before v4.1.2,
choosing another folder in Settings while connected made the next Backup treat the new folder as your
whole wiki: it removed every domain the old folder held from GitHub, and every other computer would
have removed them on its next pull. Now:

| You do | What happens |
|---|---|
| Setup › Start › Knowledge folder › **Choose folder**, a pasted path, or Your brain › **Use existing folder** | Refused before anything changes: *"Disconnect Backup before you change the folder"* |
| The folder changes another way (an edited settings file, **Start fresh** on a damaged settings file, `--domains-path`, an older version) | **Back up now**, **Send only** and **Get only** stop before sending or receiving anything: *"Your knowledge folder is not the one Backup backs up on this computer…"*, naming the folder Backup backs up |
| Then you choose that folder again in Settings (or paste its path) | Accepted while Backup is connected: it is the way back. Any other folder is still refused |

To move to another folder: open **Backup › ··· › Disconnect…**, change the folder, then connect Backup again.
Connecting shows what it would change before it changes anything. To keep backing up the folder you had,
set it back in Settings: the message names it. The folder Backup backs up is recorded on this computer
only, inside its back up history, exactly as written (a name ending in a space included); it is never
pushed. An install connected before v4.1.2 records it on its first back up; until then, if the folder
holds none of the domains Backup backs up, the message names only Disconnect, because there is no
recorded folder to go back to.

---

## Daily workflow

Once back up is set up, the habit is simple — one button, both directions:

**Click **Back up now** at the start and end of every work session.**

That's it. It pulls remote changes from GitHub first, then pushes your local changes — so both computers reconcile in one click.

### The Backup page

The rail calls it **Backup**; the page is **Backup and your computers**. It answers one question: *is everything safe, on every computer?*

**The picture** *(live since v4.22.0)* stands at the top: **This computer**, **GitHub**, then each of your other computers and, when it is set up, **Claude & ChatGPT**. *N to send* and *N to bring in* stand on the line between this computer and GitHub; **N to send ›** opens the changes by domain. An incoming count is as of the app's last check of GitHub; when GitHub could not be checked it says so, never 0. **One line under the picture** says where the backup stands, for example *1 change here is not backed up · 21 changes from MacBook Pro wait on GitHub.* It never says *Everything is backed up* while original files are only on this computer.

**It moves while it works.** After **Back up now** each step lights up as The Curator really does it (look for changes, ask GitHub, bring in, join, send), with a parcel showing the number. After about 8 seconds on one step the line says what it waits for and since when. **Your knowledge is backed up** comes as soon as GitHub has your notes. The copy your phone reads is made after that, as its own job (*domain 3 of 8*), so it never holds up the backup; you can leave the page, press **Back up now** again or close the app, and what was not finished is done by the next press. If only that copy fails, the backup stays green and a second line says which copy the phone still reads. A failed run stops at its place, says why, what came in and what is still only here, with **Try again** or **Fix in Setup** (a refused token).

**Another computer's box** says when it last backed up and *up to N waiting* or *nothing waiting*: N changes came to GitHub since its last backup, and a computer that only fetched leaves no trace, so it may have some already. *not checked* or *not known here* when that cannot be counted. A line to another computer never moves: we cannot see it work. When another computer has saved a note that is on GitHub but not here yet, its box says *1 newer handoff from it · Back up now brings it in*. If the app cannot read what needs you, it says *Can't check the backup now*, never a green *Backed up*.

**Which computer backed up.** Every backup is a git commit, and since v4.12.0 each one carries a short last line naming the install that made it. After a check of GitHub, your other computers read that line, so each page can say when that computer last backed up. A computer whose backups were made before v4.12.0 says *Last backup not known here* until it backs up again — never *never*.

**Needs you** (◆, amber) appears only when something is really unsafe, each with ONE fix:

| When | It says | Fix |
|---|---|---|
| Changes here have not reached GitHub for 3 days or more | *14 changes not backed up · the oldest is 4 days old* | **Back up now** |
| The last backup failed (token refused, push refused, a merge that stopped) | *The last backup failed* / *GitHub refused the token* / *A backup stopped halfway* | **Back up now** or **Fix in Setup** |
| A key or password is in the repository | *A key or password is in the backup* | **See which file** |
| A folder has its own git history, so it is not backed up | *A folder is not backed up* | **See which folder** |
| Connected but never backed up | *Not backed up yet* | **Back up now** |

**How old a change is.** The oldest change counts from the later of each file's *modified* and *changed* times (the file's ctime). That way a file copied in with an old date (a 2019 PDF, a restored folder) is not mistaken for a change made days ago. The trade-off: anything that touches only a file's metadata — its permissions, a move, a restore — makes it read as freshly changed, so a need can come a little later than the content's real age. If the page cannot read the needs at all, it says *can't check now*, never that nothing needs you.

These are **not** needs, only states: changes waiting to come in from another computer, another computer that has not backed up for a while (its own page shows it, ○), and original files (by design). **The rail's Backup icon (v4.12.1, the owner's F1; replaces v4.12.0's "no badge, however many changes are waiting"):** **◆ N** in amber for these needs and their count; a **grey N** — the neutral waiting mark, never amber — while changes wait and nothing is wrong; **nothing** when nothing waits. Hover or focus the icon for the sentence (*14 changes not backed up yet*). Home shows the same count in a chip beside its header line (*● 14 changes not backed up · Back up now*). **One count:** the rail, Home and this page all read one status reading (`GET /api/sync/status`, through `shared/sync-status.js`; a 60-second poll, and again after every write and every Back up now), so their figures always agree. Each figure says its unit: with a need the rail's ◆ counts the **needs** (*◆ 1*) and its tooltip and Home's chip the **changes** (*15 changes not backed up*). After a successful pull the app also forgets the last remote check's list of incoming files, so nothing keeps asking for Back up now for notes that are already here (v4.12.1 fix round).

**Back up now** is the page's one button, at the top right: at rest, when changes are old (the line is amber) and while it works (**Backing up…**). It is the primary (filled) button only when there is something to send or a need. After a failure or a question the button stands under the picture's line instead (**Try again**; **Cancel**, **Show the pages**, **Delete them**). **Rename** is in this computer's box.

**The rows:**

- **Original files** — *97 original files are only on this computer*, marked ○ **Not in the backup**, with **See which files ›** (see below). The full text kept from them does go to GitHub.
- **Automatic backup** — *Every 15 min, this computer only*, with its switch in the row (below).
- **Connection** — the repository and the token's state (*GitHub token works*); it opens the connection drawer: the repository, the folder (*your knowledge folder*, with **Show in Finder** — or **Show in Explorer** on Windows; it can't change while connected; with the repository and the branch and the number of files on GitHub), the token with **Open GitHub access**, and **Disconnect…** (it asks first). The drawer also says *The Curator can't undo a backup*: every backup is a git commit, so a git client pointed at your knowledge folder can undo one.

**The changes panel.** Press **N to send ›** in the picture (when nothing waits to be sent, **N to bring in**). It holds **Send only**, **Get only**, a **By domain** table and a **Files** table with a filter (first 50 files, **Show all** for the rest, stops at 200; the counts are always complete). The same page for everyone; there are no tabs.

**Nothing that asks you something or tells you what happened is behind a panel.** The deletion question, every error with its technical detail, the door to Setup after a token error, *Two back up histories over one folder*, *A source is being added. Back up now works again after it.* and the result of a run stand on the page, in or above the picture. When **Send only** or **Get only** is refused, the reason is there with **Send only or Get only ›**.

**One counting rule.** A file Backup never sends — a credential-shaped name, or an Obsidian plugin's settings file that holds a key — is in no count; the picture says how many there are (*N files look like keys or passwords, so Backup never sends them*).

**Checking.** Coming back to Backup shows what the page read last time at once and reads again; if that takes more than a moment the sentence and the picture's counts say *checking…*. The rail's count stays still while nothing changed; when it cannot be read, the last number stays and its tooltip says *can't check now*. If the status cannot be read at all, the page says *The Backup status could not be read.* with **Try again** — never *Not connected* and never the connect form.

### Original files (what stays on this computer)

The files you add (PDFs, notes, text) are kept in each domain's `raw/` folder. **They are not in the backup**: they can be large, and GitHub refuses a file over 100 MB. The wiki pages made from them **are** backed up. **See which files ›** opens a drawer:

- **By domain** — the number of files and their size per domain, each with **Show in Finder** (macOS) or **Show in Explorer** (Windows), which opens that domain's `raw/` folder. It only opens the folder; it moves or copies nothing.
- **Copy the list** — puts every original file's path on the clipboard, one per line (the first 2,000).
- **Ways to keep a copy** — copy the files to a cloud folder or an external disk. On a Mac the drawer adds one honest line about Time Machine: *Time Machine: no backup disk is set up on this Mac*, *Time Machine includes this folder*, or *Time Machine leaves this folder out*. When the app can't tell (Windows, Linux, or macOS not answering in time), it says nothing about Time Machine.

**Garbled file names.** Before v4.11.2, an upload could store a name with accents or curly quotes wrongly (*Block Labsâ€™ OCC.pdf* instead of *Block Labs’ OCC.pdf*). When the app finds such names, a quiet row under the domain's Health list (*N original file names are garbled · Fix… · free*) offers **Fix N garbled file names…** (since v4.12.0 it is no longer in this drawer). It shows a preview first: each new name and what it was, and any file it will leave as it is (for example, when a file with the right name is already there). Only **Fix N garbled file names** in that preview renames them; it also updates each summary's source line and the list of originals. It is free, it never runs by itself, and you can undo it for 30 days in the domain's **Health › Recent changes** — until a later change in that domain touches the same files (a new upload counts), when the undo is refused rather than overwrite it. Each domain is fixed all or nothing: if one domain cannot be fixed, its names are put back and the outcome names it beside what was fixed. If putting them back fails too, the outcome never says nothing was renamed: it says some names there may be half-renamed, and to check again before fixing them. A name that starts or ends with a space is left for you to rename by hand. It fixes the names on this computer; your other computers fix their own.

### Your computers' names

**This computer: Mac mini · Rename** opens a drawer with one field. The suggested name comes from this computer's own name without the owner's name (*Sam's Mac mini* becomes *Mac mini*); if that name has no owner in it, the app suggests just *Mac*, *Windows PC* or *Linux computer* until you choose one. The computer's own name is shown only on this computer. **Save the name** keeps it on this computer; your other computers see it after this computer's next backup (it travels in a small file in the backup, `.curator/computers/`). Renaming never moves your notes. Below the field, **Your other computers** lists their names, as each one named itself.

### Back up now (pull + push, the everyday button)

The **Back up now** button is what you use 95% of the time. It pulls anything new from GitHub, then pushes anything new from this computer. You don't have to remember which computer is "ahead" — the button handles both directions.

A back up keeps running until it finishes when you leave the Backup page (since v3.89.2): the Backup icon in the rail spins while it runs, and the Backup page shows the result when you come back. Only one back up runs at a time — a second click while one runs starts nothing.

### Back up automatically (opt-in, v4.13.0)

**Back up automatically while The Curator is open · every 15 min · sends only** is a switch in the Backup page's **Automatic backup** row. It is **off** until you turn it on, it is a setting of this computer only, and it can be turned on only while your backup on GitHub is connected.

What it does, and every limit of it:

- **It only sends.** Every 15 minutes while the app is open it runs the *send* half of Back up now (the same push as **Send only**). It never brings another computer's changes in, so it never merges anything and never changes a file on this computer. To bring changes in, press **Back up now**.
- **The same guards as Back up now.** It never starts while a backup is already running, while an add, compile, Health fix or other write is in progress, while the app is updating, or while an AI comparison runs; that turn is simply skipped. Only one backup ever runs at a time.
- **It never answers a question for you.** If the send would delete files from GitHub (see [When Backup asks before deleting](#when-backup-asks-before-deleting)), if GitHub holds changes this computer does not have, or if GitHub refuses the token, it stops and waits: the Backup page and its drawer say *Automatic backup paused · Back up now to decide*. It starts again after you press **Back up now** yourself (or turn the switch off and on). A paused automatic backup is a quiet state, not a "needs you" mark of its own; the usual rules still apply — for example, changes not backed up for 3 days.
- Its own runs are not "your last run": the Backup page's outcome and its deletion question come only from what you pressed.
- **A backup that stopped part-way pauses it too.** If a merge in the backup's own folder stopped before it finished (the *A backup stopped part-way* need), the automatic backup sends nothing and commits nothing — finishing that merge is your decision, through **Back up now**. The same holds when the power went while saves from Claude & ChatGPT were being made into pages: the app says *A backup stopped part-way. Press Back up now to finish it.*, and only **Back up now** finishes them. The same holds for any other git operation left unfinished in that folder by hand — a cherry-pick, a revert, a rebase, a bisect, or a HEAD that is not on `main` (a detached HEAD, or a branch made by hand while `main` exists): the automatic backup pauses — the Backup page says why, in the same sentence Back up now would use — and **Back up now** itself refuses with a plain sentence (*Nothing was backed up: … Finish it or abort it in a terminal* — or, for a branch, *Check out main in a terminal* — *then press Back up now.*) rather than commit its conflict markers or commit onto a branch no backup ever sends. The same holds when a changed file still holds the clash marks a merge done by hand leaves (a block of lines starting `<<<<<<<`, `=======` and `>>>>>>>`): the sentence names up to three files — open them, keep the right text, remove the marker lines, then press Back up now. Only files changed since the last backup are checked, a lone `=======` line (a Markdown heading underline) never counts, and neither does a block inside a fenced code block (```` ``` ```` or `~~~`) of a Markdown page — a page that documents a conflict is sent as it is. If a merge stopped part-way left the marks, the sentence says so rather than "by hand". A merge's own text is always checked strictly — a file git could not merge, or (while a merge is stopped) a file whose content matches neither side — so a fence there does not hide new marks (a fenced example that either side already had stays the page's own text), and during a merge the sentence also names the way out (*git merge --abort* in a terminal); a page that simply arrived from the other side keeps the fence rule, so a stopped merge that only needs finishing is never stuck. Every changed file is read, however many changed. An install connected with a Pull before v3.96.1 may sit on a branch called `master` with no `main` (its backups could not be sent): the first **Back up now** renames the branch it is ON (the current one) to `main` once, says so in its outcome (*Your backup's branch was renamed to main so it can send again.*) — also when something else then stops that backup — and backs up as usual; the automatic backup never renames it, it waits for that press. If that folder has more than one branch and none is called `main`, or git refuses the rename (another program holds it), Back up now says so in its own sentence and renames nothing: which branch holds your backups is your call. A pause the folder itself caused ends by itself once you have fixed the cause in a terminal, and the Backup page shows the pause's reason in full (a very long one ends with …). The app never starts any of these itself. The pause ends the moment a **Back up now** finishes (the page stops saying *paused* at once, not at the next turn), it is remembered across a restart of the app, and a push that keeps failing (for example offline) adds at most one small "this computer's status" record while it waits. **Disconnect turns the switch off**: connecting again later, even to another repository, never can continue sending until you turn it on.

Your other computers learn that this computer backs up automatically from its small computer file (below), at its next backup.

### What your computers say about themselves (v4.13.0)

Each computer's file in the backup (`.curator/computers/<install id>.json`) now also says, at the moment of a backup that sends something: **when** it backed up (`seenAt`), **which agent harnesses were open** on it then (`open`), and whether it **backs up automatically** (`autoBackup`). That is how Home can say *Mac mini · as of its backup 12 min ago · Antigravity open* — never "live": another computer is only ever as fresh as its last backup and your own last fetch.

These three are written only when the backup sends something else, so they never make a backup of their own. The file keeps `"v": 1`; computers still on v4.12 read it and ignore the new keys.

**They are not counted as your changes.** A backup that only refreshes this time-and-open record is app bookkeeping, like the app's own `.gitignore`: it is left out of *Backed up — sent N changes*, out of the commit's change count, and — when another computer's file changed only in these two keys — out of *N changes waiting on GitHub* and *brought in N*. The file still travels; only the count leaves it out. A change of its name or of the automatic-backup setting counts like any other change.


### Advanced — one-way operations

**Send only** and **Get only** are in the changes panel behind **N to send**. **Back up now** does both, and the deletion question still asks before either deletes anything. Use them only when you're certain about direction:

- **Send only** — uploads your local changes to GitHub without pulling first. Use when you're sure no other computer has new changes. If GitHub has changes this computer does not have, GitHub refuses the push and the page says so in full; press **Get only** or **Back up now** first.
- **Get only** — downloads remote changes to this computer without pushing yours. Use when you're sure this computer has nothing new to share.

For everyday use, prefer **Back up now**.

> **Where these buttons sit has changed three times.** In v2.5.x the Backup tab had three coequal buttons labelled *Backup Up*, *Backup Down* and *Backup*. v2.6.0 renamed them to **Back up now** / **Send only** / **Get only** and tucked the two one-way buttons into a collapsible **Advanced** section. From the v3.9.0 cutover all three were inline, with **Back up now** as the primary. Since the Backup page was rebuilt on the shared kit, **Back up now** is the page's one button and since v4.23.0 the two one-way buttons are in the changes panel behind **N to send**. The underlying behaviour has never changed.

> **There is no revert or discard control.** Every back up is a real git commit, so your history exists on disk — but listing or reverting individual commits from the app is not built, and the Connection panel says so. To undo local changes before pushing, use git directly; [ai-health.md § How to actually undo a Health fix](ai-health.md#how-to-actually-undo-a-health-fix) has the exact commands, and they apply to any local change, not just Health fixes.

![The Backup page on invented demo data: this computer, GitHub and one other computer in one picture, with 15 to send and 5 to bring in, the Back up now button, and the rows Automatic backup and Connection.](images/curator-sync.png)

*The Backup page, on invented demo data.*

---

## The fast lane: handoffs and Tasks in about two minutes (v4.18.0)

With two computers in use, **Back up now** has to run on both before a handoff reaches the other one, because receiving is a decision (it merges). The **fast lane** is a second, small carrier beside Backup that removes that wait for the working files agents leave for each other. It is off until you turn it on.

**What it carries.** Only each agent's own files in `state/<project>/<scope>/<computer>/`: `current.md`, `previous.md`, `journal.jsonl` and, when [one agent plans for the others](multi-harness-guide.md#let-one-agent-plan-orchestrate) is on, the orchestrator's `SPEC.md`. Task reports ride inside the agents' saves, so no new file travels. A pair over 16 MB per file, a file that looks like a secret, a symlink, a subfolder and anything Backup's own ignore rules leave out are never sent.

**When it runs.** Only while The Curator is open on that computer, on a tick of about 90 seconds, plus one send right after an agent's save through the MCP. A save therefore reaches another computer that is also open within about 2 minutes. It skips a tick while a Backup is running and is never started by a Backup. No other computer is told anything; each one fetches on its own tick.

**The one consent, and where to find it.** After Backup is connected, the same card is reached three ways: **Home** (the Backup box carries **Keep computers in step…** while the lane is off and you have another computer), **Setup › GitHub and your computers** (**Keep your computers in step**) and **Setup › Add this computer**, step 1. It asks once: **Keep your computers in step automatically?** (**Keep them in step** or **Not now**). It is per computer and stored as `laneOn` in that computer's `.curator-config.json`, never `.env`. **Undo** on that card turns it off. **Disconnect** on the Backup page turns it off too and clears what it received. Nothing turns it on by itself. The route is `GET`/`POST /api/sync/lane` ([api-reference.md](api-reference.md)).

**What it never touches.** Your wiki pages, the brief and foundations, conversations, source files, your project's code, your `main` branch, your working copy and Backup's index. It does not change what **Back up now** does. On GitHub it adds one branch per computer, `curator-state/<computer>`, in the same private repository, holding only that computer's own files; on this computer it keeps what it received in a read-only cache **outside** your knowledge folder (`<user data>/.state-lane/cache`), never inside the git folder whose settings hold the GitHub token. It reads only computers that are listed in the backup's `.curator/computers/` records, within caps (64 computers, 5,000 files and 64 MB per branch).

**How it is shown.** A handoff or task that arrived this way carries the route mark **kept in step · 2 min ago** (the fast lane). A computer's own saves are always read from its own files first; another computer's copy is used when this computer's own copy does not extend it, and is never written into your knowledge folder.

**When it pauses, and says why.** GitHub refused the token (until a Back up now works); you are offline (it retries with a longer wait); this disk was copied from another computer (it never sends under another computer's name, and stays stopped until you turn it off and on); git older than 2.29 (it does not run); the sync folder is not the one Backup was connected with. A pause never changes Backup, and receiving continues where it can.

**What it is not.** Not a replacement: wiki pages, the brief and foundations still travel only by **Back up now** (or the opt-in automatic send). It has been tested against local test repositories and run once between two real Macs (2026-12-15); it has not been run on Windows or Linux.

---

## When Backup asks before deleting

*(Since v4.2.1.)* Backup backs up the whole knowledge folder, so a page that is missing from the folder is a page deleted from your GitHub backup at the next push, and a pull deletes the pages another computer removed. That is right when you deleted pages on purpose. It is a disaster when a drive was not mounted, a cloud folder had not finished downloading, or a shortcut now points somewhere else. So before a push or a pull, Backup counts what it would delete, and when the number is large it stops and asks. **Nothing is changed while it asks.**

| What the Backup would delete | Does Backup ask? |
|---|---|
| One or two pages | No. Ordinary editing never sees the question. |
| 3, 4 or 5 files, under 10% of everything Backup tracks | No. |
| 3 to 5 files that are over 10% of everything Backup tracks (a small wiki losing a big share of itself) | Yes. |
| More than 5 files | Yes. |
| A whole domain: every file it has goes and none stays on the other side | Yes, even if it is a handful of files. |
| Housekeeping files such as `.DS_Store` or `.write-lock` | Never counted. |

It checks both directions: **push** (what your GitHub backup would lose) and **pull** (what this computer would lose because the backup no longer has it).

The question reads, for example: "This back up would delete 41 pages from your GitHub backup (articles 38 · research 3)." with three buttons:

- **Cancel** changes nothing. Your pages and your GitHub backup stay exactly as they are. When the question was about pages on **this computer** (another computer removed them from GitHub, and you want them kept), every later back up asks again until GitHub has them back. To put them back: choose **Disconnect…** in the **···** menu, then connect to the same repository again and choose **Merge — keep both**, then press **Back up now**, which sends them up without asking. The Backup page says so after Cancel.
- **Show the pages** lists the files that would be deleted, so you can tell a clean-up you meant from a loss.
- **Delete them** carries out the Backup, deleting exactly that list. If the list has changed since you looked (another page went, or a page's content changed), Backup asks again instead of acting on the old answer.

**Examples.** You delete 40 old pages on purpose and press Back up now: it asks once, you look at the list and press Delete them. You move the knowledge folder to a drive that is not plugged in and press Back up now: the folder is empty, so it would delete everything from GitHub; you press Cancel, plug the drive in and nothing was lost. Another computer reorganised a domain and removed 12 pages: your pull asks before deleting them here.

**What passes without a question.** The count is per back up. Five deletions at a time, back up after back up, never ask, and a small domain emptied while another file stays in its folder is counted as files, not as a whole domain. Moving pages counts as deleting them: moving 4 pages from `concepts/` to `entities/` in a small wiki, or renaming a domain, asks once ("would delete 13 files"), and the same pages arrive under their new names when you press Delete them. A change of letter case only (`Page.md` to `page.md`) is not seen by git on a Mac at all, so GitHub keeps the old spelling.

A back up you start away from the Backup page (for example the Backup button on the Projects page, or something that calls Backup automatically) is stopped with the same sentence and changes nothing; open the **Backup** page and the same question is waiting there with the three buttons.

Backup also records where the knowledge folder really is on disk, links followed, and refuses to run when that is a different place from the one it was connected with. A shortcut that has been re-pointed at another folder is refused rather than backed up as if it were your wiki. If the folder Backup recorded is no longer there at all (it was moved or removed, or a link now stands in its place, as when a cloud provider moves its folder), Backup says so and stops; when the drive or cloud folder is only unavailable, make it available and back up again, and when you moved it yourself, Disconnect and connect again. The folder is recorded only after a backup has gone through, so a backup that was stopped records nothing. A connection made before v4.1.2 that has never backed up since has no record yet; while it is connected the knowledge folder can be set back to any folder that still holds every file Backup backs up.

Both checks read what GitHub has at that moment, fetched for the purpose, not git's remembered copy of it, so a git folder set up by hand (one whose `origin` does not keep a remembered copy of `main`) is checked the same way. A pull merges exactly the version it counted, not a newer one that arrived in between, and the push half of the same Backup checks that same version.

---

## Replacing the token

Open the row **Backup** in [Setup › GitHub access](user-guide.md#github-access) and press **Replace…**: the chapter there shows the three steps. When GitHub refuses the saved token, the Backup page and Home have a **Fix in Setup** that opens this row. You never need to disconnect: your back up history, your repository and your files stay as they are.

**What Save does**

- **It checks the new token with GitHub first.** For a repository on github.com, The Curator asks GitHub what the new token may do on the repository Backup already uses, and goes on only if the token can **read and write** it. (Asking git alone would not be enough: GitHub lets anyone read a public repository, so even a mistyped token would pass.) If the repository was renamed or moved to another owner, The Curator follows GitHub's own API to the new address, and sends the token nowhere else. For a repository on another host, it asks git to list the repository with the new token, which proves that the token can read it. If the check fails for any reason, nothing is changed and Backup keeps the token it had.
- **It saves the token in both places Backup keeps it**, together: the Backup history's own settings (what Back up now uses) and `.sync-config.json`. If the second write fails, the first is put back, and the message says nothing was changed. In the rare case that putting it back fails too, the message says so instead (*"…could save it in only one of the two places…"*): save the same new token once more.
- **It keeps your back up history.** Nothing is deleted, nothing is pulled or pushed. The next **Back up now** uses the new token.
- It does not run while a backup or another change to your wiki is running. Wait for that to finish, then press it again.

**When it refuses**

Every refusal says what to do, and all but one (*"…could save it in only one of the two places…"*) change nothing. The codes are in the [error catalogue](errors.md#backup-replacing-the-github-token).

| What you see starts with | What it means |
|---|---|
| *"Paste the new token from GitHub first."* | The field was empty |
| *"That doesn't look like a GitHub token."* | What was pasted is not shaped like a token (for example only part of it was copied) |
| *"GitHub didn't accept the new token."* | GitHub refused it: wrong, incomplete or already expired |
| *"GitHub accepted the token, but it cannot open the repository Backup uses…"* | The token is valid but has no access to this repository. Give it the repository with Contents: Read and write, or tick `repo` |
| *"GitHub accepted the token, but the organisation that owns the repository Backup uses… doesn't let it in yet"* | github.com only: the repository belongs to an organisation whose rules keep the token out. If the organisation uses single sign-on (SAML), open your token settings on GitHub, press **Configure SSO** next to the token and authorise it for that organisation. A fine-grained token may first need an organisation owner's approval |
| *"GitHub didn't answer the check of the new token itself…"* | github.com only: GitHub answered with a redirect to an address outside its own API (or one redirect after another), which The Curator does not follow, so the token was not sent there. Check that the repository still exists on GitHub; if it keeps happening, the Technical detail line is for support |
| *"GitHub accepted this token, but it can only read this repository…"* | github.com only: the token can read the repository but not write to it, so Backup could not push with it. Create one with Contents: Read and write (or the `repo` scope) |
| *"GitHub is limiting requests right now…"* | GitHub did not answer the check because of its request limit. Wait a few minutes and try again |
| *"The Curator couldn't reach GitHub to check the new token…"* | No connection to GitHub (no network, the name could not be looked up, the connection was refused or timed out). Check the internet and try again |
| *"The new token couldn't be checked…"* | The check failed for another reason. The Technical detail line under it is for support |
| *"The new token works, but The Curator couldn't save it…"* | GitHub accepted it, but writing it to this computer failed. Try again |
| *"The Curator couldn't read which repository Backup uses…"* | Backup's own settings file is unreadable. This is the one case where you need **Disconnect…** (in the **···** menu) and **Connect** again with the new token (your wiki files stay as they are) |
| *"The new token works, but The Curator could save it in only one of the two places…"* | The settings file could not be written AND putting the Backup history's address back failed, so the two places may disagree and Backup may fail until they match. Save the same new token once more in Setup › GitHub access; if that fails too, send the Technical detail line to support |
| *"Backup is not connected on this computer…"* | There is no Backup connection yet. Connect one first |

> **For a repository on another host, a token that can only READ passes the check.** There the check asks git to *read* the repository, so a token that can only read it is accepted and saved. (On github.com it is refused with *"…it can only read this repository…"*, above.) The next push is then refused with *"GitHub did not accept the GitHub token. For a fine-grained token, make sure it has "Contents: Read and write"…"*, and **Fix in Setup** leads back to the token: create one with **Read and write**. Nothing is lost in between; your changes wait on this computer.

> **Before v3.99.2** the only way to change Backup's token was to edit `.sync-config.json` by hand, or to **Disconnect** and connect again. Disconnecting deletes this computer's back up history folder (unless it joined another install's), so it is no longer the way to change a token.

---

## What if you forget to back up?

If you forget to **Back up now** on one computer and then do new work on another computer, you'll have changes in two places. The app handles this gracefully:

- When you click **Back up now**, the app automatically commits any uncommitted local changes first (as an *"Auto-save before back up"* commit), then **merges** the GitHub version in, then pushes
- In most cases this works cleanly — edits from both computers land in the same file, because they touched different parts of it

### Files Backup leaves out are never replaced without a copy (v4.22.0)

Backup leaves some files out: your original documents (`raw/`), keys and passwords (`.env`, `*.key` and the like) and anything your own ignore rules name. Git treats such files as expendable, so when GitHub held a file of the same name (a brain built with another tool, or a file pushed by hand), **Get updates** and **Merge — keep both** replaced yours without a word. Now GitHub's file comes in and **yours is kept beside it** as `<file>.kept-here-<computer>-<time>`, and Backup says so.

- A `.kept-here-` copy **never leaves this computer**. A `.kept-` copy (both computers changed a page, below) does travel.
- Same content on both sides: nothing is kept or said.
- A copy that cannot be made (disk full, the file open elsewhere) stops the backup before anything changes and names the file.
- A file on GitHub where you have a folder of originals (or the reverse) stops the backup and names it.
- A backup stopped part-way loses none of these files; the next press finishes and says what was kept.

**The full text of sources** (`sources/`): when you add a changed source again, its text replaces the one before, and Backup does not ask about that. If both computers added a new version of the same source, the one added last is kept and the result says so; the other stays in your backup's history on GitHub. A `sources` folder of your own (a brain built with another tool) is yours: its files get the same care as any other file.

**Update every computer to 4.22.0.** One on an older version still asks about replaced texts, and can put older Claude & ChatGPT settings back.

### When both computers changed the same file (v4.20.0)

The merge prefers the GitHub (remote) version where both computers changed the same lines (`-X theirs`, [`src/brain/sync.js`](../src/brain/sync.js), `pull()`). Since v4.20.0 one **settle step** runs right after every merge, before anything else is committed, so that preference never loses a newer text without a word:

- **Record files keep both computers' records.** The adding record (`wiki/.raw-manifest.jsonl`), Health dismissals, `wiki/log.md`, working-state journals and a person's answers in a Team project are merged record by record: something added on either computer is kept, and something removed on either computer (an undismissed Health row) stays removed. In a Team project what you decided on two computers is joined the same way (a person removed on either stays removed). `project.json` is merged setting by setting: a reading budget set on one computer and the knowledge domains on the other are both kept, and so are two agents set to *Not used in this project* on two computers (v4.24.1; a computer still on an older version may keep only the other's, so update every computer).
- **The MCP write log** (`<domain>/.mcp-write-log.jsonl`), where an old backup still carries it (v4.26.0): both computers' lines are merged into one file, by time, instead of a whole copy being put beside it at every meeting. Copies that lie there already (`.mcp-write-log.jsonl.kept-…`) are joined in, and each is removed only after every line of it was read back from the file, at most two with one press. A line you had deleted comes back once if such a copy still held it. An older version on the other computer goes on making copies until it is updated; the next backup here joins them in. If it has not backed up while three or more presses here removed copies, it may stop once and ask about the deleted `….kept-…` files: their lines are in the merged file, so the answer can be yes. Updating it first avoids the question. A write log that is a symbolic link is left as it is and holds nothing up.
- **A handoff keeps its later save.** A handoff file (`state/…/<scope>/<machine>/current.md`, and a task's short handoff beside it) has one writer, so the save with the later time in the file stands, whole, whichever side git preferred. This covers the same project renamed on both computers, a work stream put back from the Trash on the other computer, and a copied install. If another computer backs up under this computer's name (it was copied from this one, for example by Migration Assistant), the result says so.
- **Any other file both computers changed in the same place** (the brief, a foundation document, a wiki page, `index.md`): the other computer's text is in place, and **this computer's text is kept beside it** as `<file>.kept-<this computer>-<time>`. The ending is not `.md`, so the copy is never a page in your wiki or in Obsidian's graph; it travels with the backup, so both computers have it. The backup's result says so in one sentence. Compare the two, keep what you want in the file, and delete the copy.
- **Connecting with “Merge — keep both”, after Claude or ChatGPT saved** (v4.25.0): where GitHub's text of a page one of them had written into is not all in yours, yours stays in place and GitHub's lies beside it as `<page>.kept-github-<time>`; the result says so.
- **The day files of kept handoffs** (`state/…/handoffs/<day>_<agent>_<computer>.md`, v4.24.1) are merged save by save, also when one computer deleted the file and the other wrote on: the deleted handoffs stay deleted, the ones saved since stay, and a file with none left goes. Both computers come to the same bytes. A text you changed on one computer (a word blacked out) while you deleted its file on the other stays, in its changed form: delete it once more. A save an agent makes while Backup is writing its files is kept too (not on Windows when the knowledge folder is on a disk without links, such as an exFAT stick: there it can be missing from the day file; on another system, with such a disk or with the knowledge folder on another disk than the app's data, only if the app also stops in that moment). Notes of your own that you named like a day file are treated like any other file. An older version does not know this rule. When it is the one that merges, a deleted file comes back whole, a word blacked out there stands in the file again (your version lies beside it as `.kept-…`), and a save the new version makes on that computer in that moment can be missing from the file. Update all your computers soon after each other. A password that was in a backup before you blacked it out is still in the history on GitHub: change it where it is used.
- **Any other file deleted on one computer and changed on the other** stays, with its change: a change is never dropped. Backup finishes in the same press (before v4.20.0 it stopped, and the next press lost this computer's log entries and source records).
- **A file moved on one computer and changed on the other**: git follows the move, so a domain renamed on one computer brings the other computer's page changes, new pages, log entries, source records and handoffs into the renamed domain; the change is settled at its new place like any file both changed. One move git guesses wrongly for this app is put back: when one computer deleted a project and made a new one whose document reads the same, a change made on the other computer to the old project's document stays in the old project, never in the new one, and the result says so.
- **Kept copies are never removed by Backup.** A second conflict on the same file adds a second copy beside the first, and the result says an earlier copy is still there: a text you have not looked at is never thrown away. Delete a copy when you have taken what you need from it.
- **A computer whose Git converts line endings** (`core.autocrlf`, common on Windows) is settled the same way: what changed is decided by git, not by comparing bytes.
- **The same project renamed to two different names** on two computers: the backup stops before changing anything and says what happened and what to do ("rename it here to the other name, then press Back up now"). A brief changed under the old name on the other computer is kept in the renamed project as `project-from-<old>.md`; handoffs and foundation documents saved under the old name join the renamed project (a document it already has with other text is kept as `<name>-from-<old>.md`).
- **Anything else git cannot merge** (a file on one computer and a folder of the same name on the other): the merge is put back, so the folder is exactly as it was and nothing is sent, and Backup says which file to rename or move. "A backup stopped part-way. Press Back up now to finish it." now appears only for a merge that has nothing left to settle; a merge an older version left stopped is settled by the next press (a handoff saved into it since the stop is kept, and counts as the newest when it is), or put back and merged again (never when a handoff or page of that merge was saved into since the stop); when it cannot be put back because work was saved since, it is finished with the folder as it stands, settled, and the result says which file to look at. It is never refused for ever.
- **Your local version is in history as well.** The auto-save commit runs *before* the merge, so the pre-merge content is in the local git history:

  ```bash
  # macOS default location; adjust the work-tree if you moved your knowledge folder
  GITDIR="$HOME/Library/Application Support/The Curator/.knowledge-git"
  git --git-dir="$GITDIR" --work-tree="<your domains folder>" log --oneline -- "<domain>/wiki/<path>.md"
  git --git-dir="$GITDIR" --work-tree="<your domains folder>" show <sha>:"<domain>/wiki/<path>.md"
  ```

  In repo-mode installs (running from a git checkout rather than an installed `.app`) `.knowledge-git` sits in the project folder instead.

**Not covered:** git stopped by a crash or a power loss while it writes the files of a merge (no merge left to finish, a half-written folder). That is rare and not repaired in v4.20.0.

This behaviour is deliberate — an unattended local app cannot leave a half-merged wiki with conflict markers sitting in your Obsidian vault — but it means **the safe habit is to Back up now at the start *and* end of every session**, so the same page is never edited in two places between backs up.

---

## Troubleshooting

Every Backup message is a plain sentence, and under it a smaller **Technical detail (for support)** line keeps git's own text for support. The full list of messages, with what each means and what to do, is the [error catalogue](errors.md#backup). The sections below are the common ones in more depth.

<a id="github-rejected-the-token-saved-for-backup-or-on-older-versions-403-forbidden--authentication-failed"></a>
### "GitHub did not accept the GitHub token saved for Backup" (or, on older versions, "403 Forbidden" / "authentication failed")

GitHub no longer accepts the token: it has expired, or it was deleted or revoked. Nothing is lost; your changes stay on this computer. Replace it in [Setup › GitHub access](user-guide.md#github-access); **Fix in Setup** on the Backup page opens it.

If the message is *"GitHub did not accept the GitHub token. For a fine-grained token, make sure it has "Contents: Read and write"…"*, the token is valid but may not write here. This is the most common setup mistake:

- **Fine-grained token**: make sure **Contents** is set to **Read and write** (not Read-only), and that the token's **Repository access** actually includes this repository. Re-create the token if either is wrong.
- **Classic token**: make sure you ticked the top-level **`repo`** scope when creating the token.
- **A repository owned by an organisation that uses single sign-on (SAML)**: the scopes can be right and GitHub still refuses until the token is authorised for that organisation. On your token settings page on GitHub, press **Configure SSO** next to the token and authorise it. A fine-grained token for an organisation may also need an owner's approval.
- Then put the new token in, in [Setup › GitHub access](user-guide.md#github-access). Fine-grained tokens are managed at [github.com/settings/personal-access-tokens](https://github.com/settings/personal-access-tokens); classic tokens at [github.com/settings/tokens](https://github.com/settings/tokens).

While you connect, the same refusal reads *"GitHub rejected this token. Check that you copied all of it and that it has not expired, then press Connect again."*: there is nothing to replace yet, so fix the token and press **Connect** again.

### "Git is not available to The Curator, so backing up cannot run"

Backup drives the real `git` command, so it needs git on the computer
**and** on the PATH the app was launched with. The message tells you what to do:

- **macOS** — open Terminal and run `xcode-select --install`, then try again.
- **Git installed somewhere unusual?** Launch The Curator from a terminal
  (`npm start`) instead of the Dock icon, so it picks up your shell's PATH.

The same missing `git` also stops **Settings → Check for updates**, where it says
*"Git is not available to The Curator, so it cannot update itself…"* — a separate
sentence for a separate action, with the same remedy. Seeing one and then the
other is expected, not a second fault.

> **If you're on a version older than v3.26.0, this same fault reported itself
> as "Repository not found. Check the URL — it must be a private repo you own."**
> That was a confidently wrong diagnosis: the URL was fine, git was missing. If
> you have been chasing a repository URL that you are sure is correct, update
> the app and try again — you will get the message above instead.

### "Repository not found" (or "404 Not Found")

The repository URL is wrong, the repository doesn't exist yet, or the token cannot see it.

- Check the URL in `.sync-config.json` — it should end in `.git`
- Make sure the repository exists on GitHub (visit the URL in your browser)
- Make sure the repository is not owned by an organisation that blocks PAT access

### "Cannot reach GitHub" (or "Network error" / "could not resolve host")

The app can't reach GitHub. Check your internet connection. If you're on a university network, try a different connection or hotspot — some networks block git operations.

### Setup says "Something went wrong" / "Failed to fetch" with no other detail

This means the browser couldn't get a reply from The Curator — almost always because **the server process stopped or crashed during setup**, not because of GitHub.

1. Check that The Curator is still running. The window/terminal that launched it (on Windows, the PowerShell window running `node src/server.js`; on Mac, the Dock app) should still be open. If it closed or shows an error, that's the cause.
2. Restart The Curator, reload `http://localhost:3333`, and try connecting again.
3. If it keeps happening, start the server in a visible terminal so you can read the crash:
   - **Windows:** `cd` into the project folder, then `node src/server.js` — watch the window when setup fails; the real error prints there.
   - **Mac/Linux:** `node src/server.js` in Terminal.

### Setup keeps failing at the commit step — "Command failed: git … commit -m 'Initial The Curator back up'"

If you're on **The Curator v3.0.1-beta.19 or newer**, this is already fixed — update via Settings → Check for Updates.

On **older versions**, this happens when a previous setup attempt committed your files locally but its push to GitHub failed (e.g. the repo had a README, or a token problem). Every retry then trips over an already-committed repo. Reset the local back up state and start clean:

```bash
# from inside the project folder
# macOS / Linux:
rm -rf .knowledge-git .sync-config.json
# Windows PowerShell:
Remove-Item -Recurse -Force .knowledge-git
Remove-Item -Force .sync-config.json -ErrorAction SilentlyContinue
```

> This is safe — it only removes back up bookkeeping. Your actual notes live in the `domains/` folder and are untouched.

Then create a **fresh, empty** private repo (no README/.gitignore/license) and connect again with **Send this computer’s folder** as the starting direction.

### Windows: a GitHub sign-in window pops up, or back up hangs forever

**Since the Windows app release (2026-11-20) this should not happen in a current version.** On Windows
The Curator now runs every one of its own git commands with the credential helper switched off
(`-c credential.helper= -c core.askPass=`, `GCM_INTERACTIVE=never`), in the Windows app and in the
browser install alike, because its token already travels with the request. A rejected token is then
the plain *"GitHub did not accept the GitHub token saved for Backup"* message with **Fix in Setup**, not a window.
The Windows app also brings its own git (MinGit), so it needs no Git for Windows at all
([windows-app.md § Backup works out of the box](windows-app.md#backup-works-out-of-the-box)). If you still
see a sign-in window (an older version, or a git started outside The Curator), the advice below applies.

Git for Windows ships with **Git Credential Manager**, which can intercept the push and pop up a GitHub login window — if you don't notice it, the whole operation stalls until it times out (which then shows as "Failed to fetch").

- Watch for a **GitHub sign-in popup** during back up and complete or close it.
- Clear any **stale saved credential** that may be conflicting with the token The Curator uses:
  ```powershell
  cmdkey /list | findstr github
  # if you see a github entry:
  cmdkey /delete:git:https://github.com
  ```
- Then retry. With no stale credential, Git for Windows uses the token The Curator already embeds — no popup.

> **Is back up a "Windows problem"?** No. The underlying behaviour is identical on Mac and Windows. The cases above are triggered by *state* (a failed first push, a non-empty repo, a stale Windows credential), not by the operating system — a Mac in the same state behaves the same way.

### Connect messages added in v4.1.2

| Message | What it means | What to do |
|---|---|---|
| *"That repository address is not one Backup can use…"* | Not a repository address, or spaces in it | Paste the repository's own address, such as `https://github.com/your-name/your-wiki` |
| *"That token is not in a shape GitHub issues…"* | Part of a token, or spaces | Copy the whole token again (`ghp_…` or `github_pat_…`) |
| *"Backup is already connected on this computer…"* | Connect on an install that is connected | **Disconnect** first to use another repository; [Setup › GitHub access](user-guide.md#github-access) to change only the token |
| *"Your knowledge folder is not the one Backup backs up…"* | The folder changed after connecting | See [Changing the knowledge folder while Backup is connected](#changing-the-knowledge-folder-while-backup-is-connected) |
| *"Backup could not start because git left a lock file behind…"* | A git command was stopped part-way, so `index.lock` stayed | Quit every Curator window, delete `index.lock` inside `.knowledge-git`, back up again. The app never deletes it itself: another program may be using it |

Before v4.1.2 a malformed address or token read *"Cannot reach GitHub"* or *"Repository not found"*,
and a stale lock file read like a temporary error. The lock-file message is in [errors.md → Backup](errors.md#backup) as `sync-index-locked`, with every older Backup message; the other four are complete sentences with no catalogue code.

### "GitHub refused to take this backup" (v4.22.0)

GitHub received the changes and said no, so nothing was lost and nothing was sent. The sentence names the cause: a rule of the repository, a check, a file larger than GitHub takes, something that looks like a key or password, or a token that may not change the repository's workflow files. Settle it on GitHub, then press **Try again**. Automatic backup pauses on it. Its code is `sync-push-refused` ([error catalogue](errors.md#backup)).

### "Push rejected" or "non-fast-forward update"

Someone pushed new changes to GitHub (from another computer) that you haven't pulled yet. The fix is just one click:

- Click **Back up now** — it pulls remote changes first, then pushes yours.

(If you previously used *Send only* and got this error, that's why. **Back up now** handles both directions and avoids the problem entirely.)

### "That repository already has a wiki in it" — while connecting

You chose **Send this computer’s folder**, but the repository is not empty. That is not an
error in your setup; it just means the repository already holds a wiki, so
sending this folder up on top of it would throw that wiki away.

- If both sides have content you want, choose **Merge — keep both**.
- If this computer is the one you want to start from, choose **Start from GitHub’s copy**
  wiki** — and read the count it shows you first.

### "This back up would delete N pages" (or "...on this computer that are no longer in your GitHub backup")

*(Since v4.2.1.)* Backup stopped before changing anything because it would delete a lot: more than 5 files, a whole domain, or at least 3 files that are over 10% of what it tracks. Open **Backup**: the line under the picture asks, for example, *Delete 34 pages from GitHub?* Choose **Show the pages**, and read the list. If you removed those pages on purpose, press **Delete them**. If you did not, press **Cancel**: check that the knowledge folder is the right one and fully present (a drive plugged in, a cloud folder finished downloading), then back up again. If the pages are on this computer and another computer removed them from GitHub, press **Cancel**, then **Disconnect…** in the **···** menu and connect again with **Merge — keep both** to put them back on GitHub. See [When Backup asks before deleting](#when-backup-asks-before-deleting).

### "Pulling would overwrite N files in your knowledge folder"

Exactly what it says: those files are here with different content from the
repository's version, and Pull replaces them. The versions currently on this
computer are **not recoverable** afterwards — they have never been committed
anywhere.

- **Merge — keep both** is almost always what you want. It combines the two
  sides and commits this folder first, so nothing is lost either way.
- **Overwrite my local files** is there if you genuinely mean it — for example
  this computer's folder is a stale copy you want to discard.

### "Another back up check was running at the same time, so this one stopped early"

Two things reached git at once. **Nothing was changed** — wait a moment and click Backup again.

The Curator serialises its *own* fetches, so this is normally another **process** on the same computer: the MCP server your AI client spawned, or a second copy of the app. It is a normal outcome, not damage.

### "Pull found local files that would be overwritten by incoming changes"

Stop and read this one. It means a file that exists on your disk but is **not tracked by back up** would be destroyed by the incoming version, and at least one of them does not look like a routine back up file — so The Curator refused the pull rather than guessing.

- Nothing has been changed yet.
- **Back up your knowledge folder** (copy it somewhere safe) before doing anything else.
- Then ask for help. This needs a look at which files are involved, and there is no safe one-click answer.

Note this message never uses the word *conflict* — it is a different fault from the one below, and searching for "conflict" will not find it.

### Merge conflict — "Pull hit a real content conflict that couldn't be resolved automatically"

If two computers edited the same wiki page in incompatible ways, git cannot automatically merge them. The app's message is the sentence in the heading; the same advice applies — back up your knowledge folder first.

This is uncommon but can happen. To fix it:
1. Open a terminal in your project folder
2. Run `git --git-dir=.knowledge-git --work-tree=domains status` to see which files are conflicted
3. Open the conflicted file — it will contain markers like `<<<<<<< HEAD` and `>>>>>>> origin/main`
4. Edit the file to keep the version you want, removing the conflict markers
5. Run the command shown to complete the merge

If this feels complicated, the easiest recovery is to decide which computer has the "correct" version, and overwrite the other computer by using **Get only** — inline beside **Back up now** — after discarding local changes.

### "This backup stopped before changing anything: … changed on both computers in a way The Curator cannot settle on its own" (v4.20.0)

Git could not merge one path (for example a file on this computer and a folder of the same name on the other). The merge was put back: your folder is exactly as it was and nothing was sent. Rename or move the path the sentence names on this computer, then press **Back up now**. Its code is `sync-merge-refused` ([error catalogue](errors.md#backup)). The same code comes with the rarer *A backup stopped part-way and could not be put back*: then ask for help before you back up again.

### "This backup stopped before changing anything: the project … was renamed to … on another computer and to … on this one" (v4.20.0)

The same project got two new names. Nothing was changed. Rename it on this computer to the name the other computer gave it, then press **Back up now**: one project, with every handoff. Its code is `sync-rename-clash` ([error catalogue](errors.md#backup)).

### Stale `.write-lock` or `.DS_Store` files showing up in your changes

`.write-lock` and `.DS_Store` are machine-local bookkeeping files, not knowledge, and are excluded from back up (see the table above). If either was already committed before those exclusion rules existed, it would otherwise keep re-appearing in every back up forever. Since v3.0.16, both **Send only/Back up now** and **Get only** automatically clean these up before doing anything else: any already-committed `.write-lock` or `.DS_Store` is untracked from git (removed from what's backed up, left alone on your own disk), and any `.write-lock` file on your own computer that's genuinely dead (older than 30 minutes, or left behind by a process that's no longer running) is deleted outright. This is automatic — you don't need to do anything. If you notice one of these files disappear from your "pending changes" count after an update, that's this cleanup running, not something going wrong.

---

## Privacy note

Your repository is **private**. GitHub employees do not read private repository contents. Only you (and anyone you explicitly invite as a collaborator) can see your knowledge.

Your Personal Access Token is stored only on this computer, in `.sync-config.json` and in the Backup history's own settings (`.knowledge-git/config`), both readable by your user account only. Neither is ever uploaded. When Backup shows a Technical detail line, the token is removed from it first.

Files that look like secrets inside your knowledge folder are refused as well (see "Secrets" above). Your AI provider API keys are also never backed up — whichever providers you use. They live in `.curator-config.json` when you save them in Settings (or in `.env` if you use the developer fallback), both of which are gitignored and stay on the computer you entered them on.

---

## Token expiry

GitHub fills in one year when you create the token from Setup. The row **Backup** in [Setup › GitHub access](user-guide.md#github-access) shows how long it still works, and needs you from 14 days before the end. A token can also have no end date, unless an organization forbids it. If it ends, Backup stops with *"GitHub did not accept the GitHub token saved for Backup…"*; nothing is lost in the meantime.
