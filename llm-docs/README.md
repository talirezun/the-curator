# llm-docs/ — self-contained markdown written for language models

**This README is for the maintainer. It is not uploaded.** Only the
`curator-*.md` files in this folder go to Lumina.

This folder holds the project's documentation written specifically **for a
language model to read**, not for a person browsing GitHub — each file is
self-contained (no assumed context from the rest of the repo), compact (every
byte is paid for on every answer, see below), and answers the questions a
visitor actually types rather than describing the code. Today the one
consumer is **Lumina**, the support Ask assistant on The Curator's website
(mycurator.xyz): after a release changes these files, the maintainer
re-uploads EVERY `curator-*.md` file to Lumina **by hand** (every file, not only the changed ones: a partial upload leaves Lumina answering from a mix of releases) — there is
no pipeline, webhook or auto-sync (see "Uploading to Lumina" below). The
folder was renamed from `public-knowledge/` to `llm-docs/` in v3.65.2 to name
what it is rather than one particular use of it; the on-disk shape, the
budgets and the upload procedure are unchanged.

Budget note (v4.19.0): about 54k tokens (owner target about 70k). `curator-user-guide.md` is written for
guiding: one press at a time, what the person sees, the next step, the likely problem;
`curator-reading.md` carries a digest of every article in `research/articles/`.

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
| `curator-overview.md` | What The Curator is, who it is for, what it costs, licensing, privacy (who gets what), and the limits |
| `curator-user-guide.md` | How the assistant guides; installing (with the security warnings); every press in the app: Setup, connecting agents, a first project, a second computer, Team projects, orchestrating, Shared Brain, add, Ask, domains, Health, Backup, settings, undo and removal, troubleshooting |
| `curator-agent-memory.md` | How project context works: tiers, handoffs, scopes, briefs, foundations, the reading budget, the MCP memory tools, the skills, the instruction text, the measurements. The presses are in the user guide file. **The FILENAME deliberately did not follow v3.62.0's rename**: the set is uploaded by filename, its budget is keyed on that name below, and renaming would break the upload identity for nothing |
| `curator-links.md` | Navigation only. No facts: it says which page in the GitHub docs answers a question, and gives the URL |
| `curator-site-map.md` | Maps a visitor's question to the mycurator.xyz page section that answers it, as a `https://mycurator.xyz/#section` link the assistant can send. Owns no product facts — only the section table. **Must be kept in step by hand**: update it whenever a section id is renamed, added or removed in the website repository's `SECTIONS` / `SECTION_MAP` (`site/index.html`) — a stale id here sends a visitor to a page that scrolls nowhere |
| `curator-errors.md` | Every error message's **code**: what it means and what to do, and how to read the "Technical detail (for support)" line. Its tables are **generated** between the `error-catalogue` markers by `scripts/build-error-catalogue.mjs` (the same script writes `docs/errors.md`), so edit the hand-written "means / what to do" text in that script, never the table here; `scripts/test-error-catalogue.js` fails when they drift. `curator-user-guide.md` keeps the screens and the troubleshooting flows (Replace token included) and does not restate a code's meaning |
| `curator-phone-and-web.md` | Claude & ChatGPT (4.21.0): Claude and ChatGPT on a phone and the web reaching the brain through the person's own Cloudflare server; every step, the two tokens, adding it on claude.ai and chatgpt.com, the pairing code, what it can and cannot do, refusals, Update, Remove, privacy. The other files only point here |
| `curator-phone-saving.md` | Saving from Claude and ChatGPT (4.25.0): switching **May save** on, **Back up now**, Home, **Look** and its limited Undo, unread plans, brains started from the phone, Remove while saves wait. Setting up and removing the server stay in `curator-phone-and-web.md` |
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
| `curator-phone-and-web.md` | 7,000 |
| `curator-phone-saving.md` | 4,000 |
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
> model, label or URL changes, **and then re-upload every file to
> Lumina by hand.**

**Outstanding for v4.27.0**: `curator-user-guide.md`, `curator-agent-memory.md` and `curator-links.md` changed (take it to the cloud). Upload EVERY file again. The skill `curator-continuity` changed too (§14): a new zip for claude.ai.

**Outstanding for v4.25.0**: a NEW file, `curator-phone-saving.md`, must be uploaded to Lumina; `curator-phone-and-web.md`, `curator-overview.md`, `curator-user-guide.md`, `curator-agent-memory.md` and `curator-links.md` changed. Upload EVERY file again.

**Outstanding for v4.21.0**: a NEW file, `curator-phone-and-web.md`, must be uploaded to Lumina; `curator-user-guide.md`, `curator-overview.md`, `curator-agent-memory.md` and `curator-links.md` changed. Upload EVERY file again.

**Outstanding for v4.19.0** (covers every earlier note): all `curator-*.md` files changed except
`curator-errors.md`; upload EVERY file again, delete the old copies in Lumina, then remove this note.
`curator-user-guide.md` was rebuilt as the setup helper's script: rules for guiding, the first install
screen by screen (browser warning, system warning, no "Run anyway"), one step per press with what the
person sees and the most likely problem. The measured tables in `curator-agent-memory.md` and its two
copied blocks are pinned by `scripts/test-agent-instructions.js`.

**Editing a file here changes nothing on the website.** There is no pipeline, no
webhook and no back up: Lumina serves the copy it was given, so a release that
edits these files and stops there leaves the assistant answering from the
previous version. Re-uploading is a manual step the maintainer performs, for
every file, using the procedure below. Treat it as part of the release, not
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
