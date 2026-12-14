# llm-docs/ — self-contained markdown written for language models

**This README is for the maintainer. It is not uploaded.** Only the
`curator-*.md` files in this folder go to Lumina.

This folder holds the project's documentation written specifically **for a
language model to read**, not for a person browsing GitHub — each file is
self-contained (no assumed context from the rest of the repo), compact (every
byte is paid for on every answer, see below), and answers the questions a
visitor actually types rather than describing the code. Today the one
consumer is **Lumina**, the support Ask assistant on The Curator's website
(mycurator.dev): after a release changes these files, the maintainer
re-uploads EVERY `curator-*.md` file to Lumina **by hand** (every file, not only the changed ones: a partial upload leaves Lumina answering from a mix of releases) — there is
no pipeline, webhook or auto-sync (see "Uploading to Lumina" below). The
folder was renamed from `public-knowledge/` to `llm-docs/` in v3.65.2 to name
what it is rather than one particular use of it; the on-disk shape, the
budgets and the upload procedure are unchanged.

Budget note (v4.18.0): the set was compressed to about 58k tokens (owner target about 70k):
history and repetition cut, each fact in its owning file. `curator-user-guide.md` opens with the
step-by-step coaching walk (install → Setup → key → domain and first source → connect an agent
harness → instruction file → Backup → a second computer → Orchestrate → Remove → Shared Brain →
Health → errors); `curator-reading.md` carries a digest of every article in `research/articles/`.

## The constraints that shape every file here

1. **No search.** Lumina does not retrieve; every document is sent to the model
   **in full before every answer**. A paragraph added here is not paid for once
   — it is paid for on every question every visitor ever asks.
2. **Compact is the requirement**, not a preference. Cut, do not append.
3. **Shape**: one `#` heading at the top, `##` per topic **written as the
   question a visitor would type**, nothing deeper than `##`.
4. **Plain markdown only**: tables for tabular content; no HTML, no front
   matter, no images, no emoji. (`→` is the one allowed symbol.)
5. **No marketing language, and do not invent.** If a fact is not in the
   repository, it does not go in a file here.

## Who owns which fact

A fact is stated **exactly once**, in the file that owns it. Everything is sent
on every answer, so a fact repeated in two files is a fact paid for twice.

| File | Owns |
|---|---|
| `curator-overview.md` | What The Curator is, who it is for, what it costs, licensing, security posture, and the limits — what it does *not* do |
| `curator-user-guide.md` | Installing it, and using every screen: add, Ask, domains, wiki, Health, back up, settings, Obsidian, troubleshooting |
| `curator-agent-memory.md` | Project context — foundations and the reading plan, working state, projects, briefs, the MCP memory tools, the skills, activation, Copy agent instructions, the menu bar icon. **The FILENAME deliberately did not follow v3.62.0's rename**: the set is uploaded by filename, its budget is keyed on that name below, and renaming would break the upload identity for nothing |
| `curator-links.md` | Navigation only. No facts: it says which page in the GitHub docs answers a question, and gives the URL |
| `curator-site-map.md` | Maps a visitor's question to the mycurator.xyz page section that answers it, as a `https://mycurator.xyz/#section` link the assistant can send. Owns no product facts — only the section table. **Must be kept in step by hand**: update it whenever a section id is renamed, added or removed in the website repository's `SECTIONS` / `SECTION_MAP` (`site/index.html`) — a stale id here sends a visitor to a page that scrolls nowhere |
| `curator-errors.md` | Every error message's **code**: what it means and what to do, and how to read the "Technical detail (for support)" line. Its tables are **generated** between the `error-catalogue` markers by `scripts/build-error-catalogue.mjs` (the same script writes `docs/errors.md`), so edit the hand-written "means / what to do" text in that script, never the table here; `scripts/test-error-catalogue.js` fails when they drift. `curator-user-guide.md` keeps the screens and the troubleshooting flows (Replace token included) and does not restate a code's meaning |
| `curator-reading.md` | The list of writing about The Curator (essays, the research paper) with dates, one-line summaries and links, and the reading paths. Owns no product facts |

When a fact straddles two files, the owning file states it and the other file
says nothing at all rather than summarising it. `curator-links.md` never
explains anything — it points.

## Budgets

Estimated tokens = **characters ÷ 4**.

| File | Budget (tokens) |
|---|---|
| `curator-overview.md` | 12,000 |
| `curator-user-guide.md` | 45,000 |
| `curator-agent-memory.md` | 30,000 |
| `curator-links.md` | 8,000 |
| `curator-site-map.md` | 1,200 |
| `curator-reading.md` | 1,600 |
| `curator-errors.md` | 4,500 |
| **Hard ceiling over the set** | **200,000** |

The target for the whole set is roughly **95,000** tokens. The 200,000 ceiling
is the number that must never be crossed; the target is the number to design
against, because the gap is the room later releases need.

## How to measure

```bash
node scripts/test-public-knowledge.js
```

It prints the budget table — file, characters, estimated tokens, budget,
percentage used — on **every** run, passing or failing, so the meter is visible
before a budget is breached rather than after. It also fails on:

- a missing or duplicated `#` title, or a title that is not the first line
- any heading deeper than `##` outside a code fence
- front matter, HTML tags, emoji
- any absolute home path (`/Users/`, `/home/`, `C:\Users`) — **this repository
  is public**
- any file over its budget, or the set over the ceiling
- any `https://github.com/talirezun/the-curator/blob/main/…` link whose file
  does not exist, or whose `#anchor` is not a real heading in that file

A file that is not on disk is skipped with a printed note and the rest of the
set still passes. If none of them is present the suite fails.

The suite runs as part of `npm test` (it is registered in the `OFFLINE` array in
`scripts/run-tests.js`).

## Maintenance rule

The project brief's rule is that **documentation is current in the same release
as the behaviour change**. This folder is part of that. The wording for the
release checklist:

> Update `llm-docs/` when a user-visible behaviour, price, default
> model, label or URL changes — **and then re-upload the changed files to
> Lumina by hand.**

**Outstanding for v4.4.0**: the Domain page on tabs. `curator-user-guide.md` ("What is on a domain's page?" rewritten as one table of the six tabs in Simple and Pro, the Files tab, the Wiki · Foundations · All lens; "What is Pro mode?" names the domain page; the Add, Health and Shared Brain mentions say tabs) and `curator-agent-memory.md` (the Projects tab, the Foundations lens). Re-upload the whole set to Lumina, then remove this note.

**Outstanding for v4.2.0**: the Pro switch (`curator-user-guide.md` gained "What is Pro mode?" with the rule that Lumina asks whether Pro is on before guiding someone; Pro-only controls are marked "(Pro)"), the simple Context steps 4 and 5, and the "agent harness" vocabulary in `curator-user-guide.md`, `curator-agent-memory.md`, `curator-overview.md`, `curator-links.md` (new 7c and 13e rows), `curator-site-map.md` and `curator-errors.md` (regenerated). `curator-agent-memory.md` was restructured from 100% to 93% (the Project context answer, scopes, computer names and the Antigravity paragraph compressed; "Five presets" corrected to seven). Re-upload the whole set to Lumina, then remove this note.

**Outstanding for v4.1.2**: `curator-user-guide.md` changed (the first-run key step, the folder that can't change while Backup is connected, failed connects, the second computer's Merge/Pull, the damaged-settings banner and Start fresh, Shared Brain admin code, Leave, the invite-name rule, the Windows System check); `curator-errors.md` gained `sync-index-locked`. `curator-errors.md` (99%) is at its budget: restructure before adding to it. Re-upload the whole set to Lumina, then remove this note.

**Outstanding for the Windows app** (2026-11-20): `curator-user-guide.md` (install choice per platform, the Windows app, SmartScreen, updates, the tray icon, Claude Desktop in the app, uninstalling, coexisting with the browser install), `curator-overview.md` (platforms), `curator-links.md` and `curator-site-map.md` (the Windows app links) changed; `curator-errors.md` gained the Windows sentences. If the website's install section changes its ids or wording, update `curator-site-map.md`'s Quick start row to match. Re-upload the whole set to Lumina, then remove this note.

**Outstanding for v3.99.2**: every error is a plain sentence with a published code. `curator-errors.md` is
NEW (upload it as a new document); `curator-user-guide.md` (Replace token, the three starting directions)
and `curator-links.md` (the error catalogue, Replace token) changed. Re-upload the whole set to Lumina,
then remove this note.

**Outstanding for v3.98.0**: add keeps a source's hard data (Key Facts, the one-time
re-reading, the table warning, model choice, the limits, domain versus Foundations).
`curator-user-guide.md`, `curator-overview.md` and `curator-links.md` changed; re-upload the whole
set to Lumina, then remove this note.

**Outstanding for v3.69.0** (supersedes the v3.68.0 note below — this documentation back up covers
v3.68.1 and v3.69.0 together): project-wide foundations "ownership" is **retired** — a project may
now hold documents written here, copied in, and copied from up to 8 folders and/or GitHub
repositories at once, checked per document rather than once per project; both Add doors stay
enabled on every project; Add from this computer offers **Keep in step** or **Copy once**; a name
collision lands under a readable suffix rather than overwriting; every row carries a delete icon
(copied rows lose the pencil); deleting a copied document never comes back on a refresh, and
deleting a source's last document removes that source. A v3.68.1+ app reads a project saved by a
newer version **read-only**, "update The Curator," never suggesting a fix. `curator-agent-memory.md`
and `curator-overview.md` changed — see the budget table below for the current token figures — and
need re-uploading; `curator-user-guide.md` and `curator-links.md` are unchanged in substance for
this release. The website repository's copies (`site/lumina-knowledge/*.md`, `site/llms.txt`) still
need updating to match, and **Lumina's own live brain still needs the manual upload**
described below; remove this note once it is done, and a stale note left here is how this file
stops being read.

*Prior note, v3.68.0* (Context → Documents' step ① head row's two doors, replacing the old
three-control row; the curator-owned editor's button renamed **Write a document**; one app-wide
toast for action confirmations; a document copied from GitHub reading **"GitHub · not
checked"**, v3.67.2) — folded into the v3.69.0 note above rather than tracked twice.

**Editing a file here changes nothing on the website.** There is no pipeline, no
webhook and no back up: Lumina serves the copy it was given, so a release that
edits these files and stops there leaves the assistant answering from the
previous version. Re-uploading is a manual step the maintainer performs, per
changed file, using the procedure below. Treat it as part of the release, not
as follow-up.

The failure mode is specific and worth naming: the GitHub docs get updated in
the release, this folder does not, and the website assistant then answers with
last release's price, last release's default model, or a menu label that no
longer exists — confidently, to a stranger, with no way for anyone to notice.
Renamed doc headings are caught by the test; wrong facts are not.

## Uploading to Lumina

In Lumina, go to **Knowledge & sources → Add Document → Upload File** and upload
**one `.md` at a time**. Do not upload this README.

Two notes on the numbers:

- Lumina's own meter, shown after a document is uploaded, is the authority.
  The `chars ÷ 4` figure from the test suite is an estimate to design against,
  and it can be out by a noticeable margin on a table-heavy file.
- Uploading the same filename again does not necessarily replace what is there.
  To update a document, **edit it in place** in Lumina, or **delete it and
  re-add it**. Two copies of one file is the most expensive mistake available
  here: it doubles that file's cost on every single answer, and nothing warns
  you.

After any upload, ask the assistant two or three questions whose answers live in
the file you changed, and check the links it gives back are the ones in
`curator-links.md`.
