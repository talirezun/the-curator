# API Reference

The server exposes a REST API at `http://localhost:3333/api`. All endpoints return JSON.

## Errors (v3.99.2)

Every error body has one shape, at any status (a `200 {ok: false, error}` included):

```json
{ "error": "<plain sentence: what happened, whether anything was lost or charged, the next step>",
  "detail": "<optional: the sanitised technical text, for support>",
  "code": "<optional: a stable kebab-case id>" }
```

- **`error`** is always present and is the field every client already reads. It is a sentence written for a person.
- **`detail`** is optional and never carries a credential: it is the original technical text (an fs errno, a provider SDK message, git's output) passed through the URL-credential strip, `scrubSecrets` and `scrubPaths`, then capped at 600 characters (Backup's own `detail` is cleaned by `sanitizeErrorDetail` and capped at 2,000). Never a stack.
- **`code`** names the message. The codes a person is shown are listed, with each exact sentence, in the [error catalogue](errors.md) (`CATALOGUE_CODES` in `src/public/next/shared/user-errors.js`). Some routes also carry older codes a client branches on (`MODEL_GONE`, `confirm_required`, `remote-not-empty`, `sync_running`, …); those are never replaced, and the app's support line shows only catalogue codes.

**How a body gets there.** `src/server.js` installs three pieces from `src/brain/user-errors.js` on `/api`:

| Piece | What it does |
|---|---|
| `userErrorBodies` | Wraps `res.json` for that request only. A body whose `error` is **raw computer text** matching an anchored signature (an fs errno in Node's exact shape, an Anthropic / Gemini / OpenRouter SDK message, `Command failed: git …`, a GitHub adapter status line, a V8 bug message) gets the catalogue sentence as `error`, the original (sanitised) as `detail`, and a `code` when it had none. **Everything else passes through as the same object**: a route's own sentence, a body that already has `detail`, an existing `code`, arrays |
| `apiNotFound` | An unknown `/api/…` path, any method: **`404 {error, detail: "<METHOD> <path>", code: "api-route-missing"}`**. Before v3.99.2 an unknown `GET` returned the app's HTML page with `200`, which a client's `res.json()` then failed to parse |
| `apiErrorHandler` | A body over the 50 MB JSON limit: **`413 {error, code: "request-too-large"}`**. Malformed JSON (and body-parser's other refusals): **`400 {error, code: "request-malformed"}`**. A thrown, recognised error: its sentence at its own status (else 500). A thrown 4xx with a message: that message, unchanged. Anything else: **`500 {error, detail, code: "internal-error"}`**. Never Express's HTML error page |

Server-sent event streams (`{type: "error", message}`) and job records polled over the wire (the batch add queue, Backup's `/job`, Health's compare-all) carry the same plain sentence, with `detail` and `code` beside it where the frame has room. The text stored on disk and the thrown `err.message` inside the server never change: code branches on them.

---

## GET /api/domains

List all available domains.

**Response**

```json
{
  "domains": ["ai-tech", "business-finance", "personal-growth", "shared-cohort"],
  "readonlyDomains": ["shared-cohort"]
}
```

`readonlyDomains` (v3.0.2+, additive) lists domains whose `CLAUDE.md`
declares `readonly: true` — Shared Brain domains. The UI excludes them
from write-target dropdowns (Add); write endpoints refuse them server-side.

---

## GET /api/domains/:domain/stats

Return statistics for a single domain.

**Path parameter**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug (e.g. `ai-tech`) |

**Example (curl)**

```bash
curl http://localhost:3333/api/domains/ai-tech/stats
```

**Success response** `200 OK`

```json
{
  "slug": "ai-tech",
  "displayName": "AI / Tech",
  "pageCount": 317,
  "conversationCount": 3,
  "lastIngestDate": "2026-04-08",
  "lastIngestKind": "ingest",
  "lastIngestTitle": "The Energy and Water Footprint of Generative AI"
}
```

The three `lastIngest*` fields all describe the **same** entry — the newest
`## [YYYY-MM-DD] <kind> | <title>` heading in that domain's `wiki/log.md` — and
they are read once, together, from one cached parse, so they cannot disagree
with each other.

| Field | Meaning |
|---|---|
| `lastIngestDate` | `YYYY-MM-DD`, or `null` if nothing has been written yet. DAY resolution only: the heading carries no time of day, and `log.md`'s mtime is rewritten by Backup, so there is no truthful clock finer than this. |
| `lastIngestKind` | `"ingest"`, `"compile"` or `null`. `appendLog` is called by conversation **compile** as well as by add, so "the last write" is not always an add. A kind the server does not recognise is reported as `null` rather than passed through — a client turns this into a user-facing verb, and inventing one for an unknown word would be a fabrication. |
| `lastIngestTitle` | The entry's title, or `null` when the heading carried none. Sanitised before it reaches the wire: control characters, `\|`, `<` and `>` are stripped and the string is capped at 120 characters with a trailing `…`. It originates in a file an LLM helped write, so treat it as text and escape it again at render. |

All three are `null` together when the domain has no log entry. A `null` means
**not known** — render it as such, never as an empty string, and never guess a
verb from the date merely existing.

**`health`** (v3.77) — this domain's last Health scan on this computer, or
`null` if it has never been scanned here. Also on every row of
`GET /api/domains/stats`.

```json
"health": { "count": 12, "choices": 3, "free": 2, "scannedAt": "2026-09-26T09:14:03.120Z", "stale": false }
```

| Field | Meaning |
|---|---|
| `count` | Open issues across the six categories the Domains view counts (broken links, pages nothing links to, cross-folder duplicates, hyphen variants, folder-prefix links, missing backlinks), after dismissals — exactly what that scan reported. |
| `choices` | *(read-only addition, fix round A of the brains redesign)* How many rows Health's **Your choices** lane draws for that scan — the Health page's own `choiceRows` (`views/domain/health-model.js`), so the figure is the same on every screen: Home, the rail badge, the sidebar row, the domain header and the Health tab all count CHOICES with ◆, never `count`. Since v4.11.1 (REAUDIT minor 4) it also counts the domain's **remembered open duplicate pairs** at scan time (`GET /api/health/:domain` reads them through `semanticRememberedPairs` over `duplicate-checks.js`, read-only, no provider call: answers that still apply, both pages still there, not dismissed) — the AI's pairs as one row, a high-confidence spelling variant also as the Spelling variants row (never on a read-only copy) — exactly as the open domain's page counts them, so every screen gives one number. `null` for an entry recorded before it was kept: shown as "not checked", never guessed from `count`. |
| `free` | *(same addition)* How many rows Health's **Free repairs** lane draws (`freeRows`). Never a need: alone it reads a neutral "N free repairs"; "Healthy" only when `choices` and `free` are both 0 and the scan is not `stale`. `null` for an older entry. |
| `scannedAt` | When that scan read the wiki (the report's own `scannedAt`). |
| `stale` | `true` when the domain's `wiki/log.md` has changed since the scan — an add, a compile or a Backup pull — so `count` describes a wiki that no longer exists. Show it as "checked before the wiki last changed", never as a current count. An edit made outside the app that does not touch `log.md` is not detected until the next scan. |

Recorded by `GET /api/health/:domain` after every scan, in `.health-summary.json`
in the app's user-data folder — outside `domains/`, never backed up. Deleting a
domain forgets its entry; renaming one moves it.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain |
| `500` | Filesystem read error |

---

## POST /api/domains

Create a new domain with a complete directory scaffold and an auto-generated CLAUDE.md schema.

**Request body** `Content-Type: application/json`

```json
{
  "displayName": "Health & Fitness",
  "description": "Nutrition, exercise, recovery, and wellness.",
  "template": "generic"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `displayName` | string | Yes | Human-readable name (e.g. `Health & Fitness`) |
| `description` | string | No | 1–2 sentence scope description written into CLAUDE.md |
| `template` | string | No | `tech`, `business`, `personal`, or `generic` (default: `generic`) |

The folder slug is derived automatically from `displayName` (lowercased, special chars replaced, max 32 chars). If a slug collision exists, a suffix (`-2` … `-9`) is appended.

**Success response** `201 Created`

```json
{
  "slug": "health-and-fitness",
  "displayName": "Health & Fitness"
}
```

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | Missing `displayName`; invalid template; domain already exists |
| `500` | Filesystem write error. **On Windows** (2026-11-20) an error Windows explains (Controlled folder access, OneDrive busy or not running, a read-only folder, an unreachable share, a path too long) is `{error, code}` with a plain sentence and a [catalogue code](errors.md#choosing-a-folder-on-windows); the same applies to `PUT /api/domains/:domain` |

On Windows a name Windows reserves (`CON`, `NUL`, `COM1` …) is treated as taken, so it becomes `con-2`; a name whose folder exists in another case gets the next suffix too.

---

## PUT /api/domains/:domain

Rename a domain — changes the folder name and updates all internal references.

**Request body** `Content-Type: application/json`

```json
{
  "displayName": "Health & Wellness"
}
```

**What changes:**
- Folder is renamed on disk (`fs.rename` — atomic on the same filesystem)
- `# Domain:` header in `CLAUDE.md` is updated
- `# Wiki Index —` header in `wiki/index.md` is updated
- `# Ingest Log —` header in `wiki/log.md` is updated
- `domain` field in every `conversations/*.json` is updated

**Success response** `200 OK`

```json
{
  "oldSlug": "health-and-fitness",
  "newSlug": "health-and-wellness",
  "displayName": "Health & Wellness",
  "syncWarning": true
}
```

`syncWarning` is `true` when GitHub back up is configured — the rename appears as a delete + add on GitHub, so the user should back up promptly.

The domain's tick for Claude & ChatGPT moves with it. When this computer's settings for that cannot be read, the rename still works, the settings file is left as it is, and the answer has `"tickNotMoved": true`.

**The new display name can slugify to the SAME folder name as the old one** — e.g. changing only capitalization or punctuation, or changing the display name back to what it was. This is not an error: the server derives `newSlug` from `displayName` and explicitly excludes the domain's own current slug from its collision check, so this is a normal, successful **display-name-only rename**. The folder is never touched (no `fs.rename` call at all in that branch) and the response looks like:

```json
{
  "oldSlug": "health-and-fitness",
  "newSlug": "health-and-fitness",
  "displayName": "Health and Fitness",
  "syncWarning": false
}
```

`syncWarning` is always `false` on this branch — nothing moved for GitHub back up to see as a delete + add. A caller should always read `newSlug` from the response rather than assume it differs from `oldSlug`; treating a display-name-only rename as a slug change will 404 on every subsequent call for a domain that in fact still exists under its old name.

**Concurrency:** refuses with `409` while this domain has an active write (per-domain `isDomainActive` check). Renaming mid-ingest is silently dangerous rather than loudly broken — an in-flight add resolves its own wiki paths per page from the slug it captured at request time, so it keeps writing under the OLD (now-renamed-away) directory name, which `writePage`'s `mkdir(recursive: true)` happily recreates; those pages become invisible to every UI surface (the v2.3.4 ghost-domain filter hides any directory with no `CLAUDE.md`) until the adding finally dies at the logging step. The guard covers a display-name-only rename too, since that still rewrites `log.md`'s header and races `appendLog`.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | Missing `displayName` |
| `404` | Domain not found |
| `409` | This domain has an active write (add, batch item, Backup, Shared Brain pull, etc.) in progress |
| `500` | Filesystem error |

---

## GET /api/domains/:domain/delete-preview

**New in v3.73.0.** What a delete of this domain would take, read fresh — the Delete confirm calls it when it opens so every figure it quotes is the one on disk at that moment. Not polled, and deliberately not folded into `/stats`: the raw-source walk and the project scan are paid once per confirm.

**Success response** `200 OK`

```json
{
  "slug": "projects",
  "displayName": "Projects",
  "readonly": false,
  "pageCount": 412,
  "conversationCount": 23,
  "rawSources": 58,
  "projects": 6,
  "projectNames": ["website", "newsletter"],
  "basis": "5b0c…(32 hex)",
  "othersFollow": true,
  "trashDir": "/path/to/user-data/.curator-trash",
  "syncConfigured": true
}
```

`rawSources` counts the files under `raw/` recursively (dot-files skipped) — the one part of a domain Backup never carries. `projects` is the working-state store's own project total (`listProjects`). A figure that could not be read is `null`, never `0`. `basis` (v4.26.0) stands for exactly what is in the folder now (names, sizes and times of its files; hidden files left out): the delete must send it back. `othersFollow` is true only when Backup is on and another computer has its file in the knowledge folder. `404` for an unknown domain.

---

## DELETE /api/domains/:domain

Delete a domain and everything in it (wiki pages, projects' working state, conversations, sources) — **with a typed confirmation, and recoverably** (both since v3.73.0).

**Request body** `Content-Type: application/json` — **required**

```json
{ "confirm": "health-and-wellness", "basis": "<the preview's>" }
```

`confirm` must equal the domain's **slug** (its folder name) exactly — case-sensitive, untrimmed, a string. Not the display name: the slug is the folder that is removed, it is unique where display names need not be, and it carries no case/whitespace/Unicode ambiguity. The confirmation is enforced **at the route** (and again in `deleteDomain()` itself), not only in the view: a confirmation that lives only in a view is a confirmation any other client skips. A request without it changes nothing on disk. The app's card sends it; since v4.26.0 nobody types it.

`basis` (v4.26.0, required) is the preview's. When anything in the domain changed since, the answer is `409` `changed` and nothing is deleted: read the preview again. A save that lands in the very moment of the move puts the folder back, too.

**Recoverable.** The folder is **moved**, never erased, to `<user data>/.curator-trash/domains/<slug>--<UTC stamp>/` (e.g. `health-and-wellness--2026-09-25T14-03-22Z`; a second delete in the same second gets `-2`). The trash lives outside the knowledge folder, so Backup never sees it and `GET /api/domains` never lists it. Nothing empties it automatically. **To restore, use [`POST /api/trash/domains/:id/restore`](#trash-apitrash) (v3.76.0; Settings › Trash)** — or, by hand, move the folder back into the knowledge folder and rename it to the slug. A restore never overwrites: if the slug is taken meanwhile it refuses with a suggested `<slug>-restored`, which the caller may pass back as `as`. If the knowledge folder is on another volume, the move is a copy followed by removal of the original, only once the copy completed.

**Concurrency:** refuses with `409` (`conflict: "write_in_progress"`) while this domain has an active write in this process (per-domain `isDomainActive`), and with `409` (`conflict: "file_lock"`) while another process — the MCP — holds the domain's file lock. The lock taken for the move does not travel into the trash.

**Example (curl)**

```bash
curl -X DELETE http://localhost:3333/api/domains/health-and-wellness \
  -H 'Content-Type: application/json' -d '{"confirm":"health-and-wellness","basis":"<from delete-preview>"}'
```

**Success response** `200 OK`

```json
{
  "deleted": true,
  "trashPath": "/path/to/user-data/.curator-trash/domains/health-and-wellness--2026-09-25T14-03-22Z",
  "trash": { "kind": "domains", "id": "health-and-wellness--2026-09-25T14-03-22Z" },
  "syncWarning": true
}
```

`syncWarning` is `true` when back up is configured — the deletion still propagates to GitHub on the next Backup, and from there to your other computers. The trash copy exists only on the computer where the delete happened.

The domain's tick for Claude & ChatGPT goes with it, so a new domain of the same name is not ticked; the last ticked one keeps it, so that the next Backup clears the copy they read. A domain restored from the Trash is ticked again by hand.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `{ ok: false, reason: "confirm_required" }` — `confirm` missing, not a string, or not exactly the slug |
| `400` | `preview_required`: no `basis` (v4.26.0) |
| `409` | `changed`: not what the preview showed any more (v4.26.0) |
| `400` | Invalid slug (path traversal attempt) |
| `404` | Domain not found |
| `409` | This domain has an active write (`write_in_progress`), or another process holds its file lock (`file_lock`) |
| `500` | Filesystem error — the original folder is left where it was |

---

## Trash (`/api/trash`)

**New in v3.76.0** — Settings › Trash. The three deletes — a domain (above), a project and a work-stream (under `/api/memory`) — MOVE
the folder to `<user data>/.curator-trash/{domains,projects,scopes}/<name>--<UTC stamp>/`; these
routes list it, put one entry back, or erase one entry for good. Source: `src/routes/trash.js` over
`src/brain/trash-items.js`.

`:kind` is `domains`, `projects` or `scopes`. `:id` is the entry's folder name in the trash, exactly
as `GET /api/trash` returned it; the store matches it against the real listing (real directories
only, never a symlink) before it builds any path, so a traversal id is a `404`.

Since v3.76.0 each delete also writes an **origin record** beside the folder,
`<id>.origin.json` — `{ version: 1, kind, domain, project, scope, deletedAt }` — because a name like
`a--b--c--<stamp>` cannot be split back unambiguously when a domain or scope name itself contains
`--`. The record is believed only when it agrees with the folder name. An entry without one (deleted
before v3.76.0) is parsed from its name, and one that can be read more than one way — with no single
reading naming a live domain — is listed with `status: "unknown-origin"` and cannot be restored here.

**The trash is never backed up** (it is outside the knowledge folder). A restore puts the folder back
inside it, and the next Backup carries it like any other change.

### GET /api/trash

```json
{
  "ok": true,
  "trashDir": "/path/to/user-data/.curator-trash",
  "syncConfigured": true,
  "entries": [
    {
      "kind": "scopes", "noun": "handoff",
      "id": "research--website--main--2026-09-25T14-03-22Z",
      "deletedAt": "2026-09-25T14:03:22.000Z",
      "name": "main", "domain": "research", "project": "website", "scope": "main",
      "isDefaultProject": false, "originFrom": "record", "displayName": null,
      "bytes": 18234, "files": 6, "approximate": false,
      "contains": { "handoffs": 2, "machines": 2 },
      "restoreTo": "domains/research/state/website/main/",
      "status": "ready", "message": null, "suggestedName": null
    }
  ]
}
```

Newest first. `contains` is per kind — a domain: `pages`, `conversations`, `rawSources`, `projects`,
`handoffs`; a project: `hasBrief`, `scopes`, `handoffs`; a scope: `machines`, `handoffs`. The walk
behind `bytes`/`files` is capped (50,000 entries); `approximate: true` says it hit the cap.

`status` is what a restore would do now: `ready`; `exists` (the name is taken — `suggestedName` is
the first free `<name>-restored[-n]`); `no-parent` (the domain, the named project, or the domains
folder itself is gone — `message` says which to restore first); `readonly` (the domain is a Shared
Brain read-only copy); `unknown-origin`.

### POST /api/trash/:kind/:id/restore

Body: `{}` or `{ "as": "<new name>" }`. Moves the entry back to where it came from — never
overwriting, never merging. Without `as`, it restores under its own name; `as` is the explicit
"restore as `<name>-restored`" alternative and is validated like any new name (a domain `as` may not
start with `shared-`). A domain restored under a new name is renamed through `renameDomain`'s
same-slug path (its conversations' `domain` field and its headers follow) and its display name gains
" (restored)".

A project or scope restore takes the domain's cross-process file lock (the one the deletes take).
The route refuses with `409` (`conflict: "write_in_progress"`) while the target domain has a write
in flight in this process, or an update is running, and registers the restore as a write while it
runs.

```json
{ "ok": true, "restored": true, "kind": "scopes", "id": "…", "name": "main",
  "domain": "research", "project": "website", "scope": "main",
  "restoredTo": "domains/research/state/website/main/", "renamed": false, "syncConfigured": true }
```

| Status | `reason` | When |
|--------|----------|------|
| `400` | `invalid_kind` · `invalid_name` · `unsafe_path` | Unknown kind; an unusable `as` |
| `403` | `readonly` | The domain is a read-only Shared Brain |
| `404` | `not_found` | No such entry in that kind's folder |
| `409` | `exists` | The destination exists now — `suggestedName` is included. Nothing on either side was touched |
| `409` | `no_parent` | The domain / project / knowledge folder is gone — restore that first |
| `409` | `unknown_origin` | The entry's origin cannot be read — restore it by hand |
| `409` | `locked` · `write_in_progress` | The domain's file lock is held, or a write is in flight |

### DELETE /api/trash/:kind/:id

**Permanent** — the only erase in the app. Body: `{ "confirm": "<name>" }`, where `<name>` is the
entry's own name (the domain slug, project or scope name; for an `unknown-origin` entry, its full
folder name) — exact, case-sensitive, untrimmed, checked at the route and in the store. Removes the
folder and its origin record: `{ ok, deleted: true, kind, id, name, files, bytes }`. A missing or
wrong `confirm` is `400 confirm_required`, with `expected` naming the word. There is deliberately no
"empty the whole trash" endpoint.

---

## POST /api/ingest

Add a file into a domain. Sends a `multipart/form-data` request.

**Request fields**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `domain` | string | Yes | Domain slug (must match a directory under `domains/`) |
| `file` | file | Yes | File to add (`.txt`, `.md`, `.pdf`, `.csv`; max 50MB) |
| `overwrite` | string | No | `"true"` to go ahead after a `409` below |
| `unwritten` | string | No | v4.22.0: `summaries/<slug>.md`, sent in place of `file`. Asks only for that source's pages not written, from the original kept here. `409` when every page is written, or the original is not here or is another version. The `done` event has `unwritten` (paths) and `onlyUnwritten` |
| `shownUsd` | number | No | With `unwritten`: the upper price the person saw; the run stops at 120% of it |

**`409`, before anything is spent.** Without `overwrite`, a file whose name is already in `raw/`, or whose bytes were already added here under any name, answers `{duplicate: true, filename, message, plan}`. `plan` says what a press can change: `sameContent` (boolean); `kind`, `null` for a changed file, otherwise `nothing` (the current model read these bytes and no gap remains), `gaps` (one more reading to fill `gaps`, an array of plain phrases), `other-model` (a real reading, adding only what is new) or `unknown` (the model cannot be told); `previous` (`filename`, `ingestedAt`, `model`, `summaryPath`); `model`, `modelLabel`, `previousModelLabel`. With `overwrite`, `kind: nothing` makes no AI call: the stream's `done` event carries `tokenUsage.calls: 0`, no pages, and a notice in `warnings`.

**Example (curl)**

```bash
curl -X POST http://localhost:3333/api/ingest \
  -F "domain=ai-tech" \
  -F "file=@/path/to/paper.pdf"
```

**Success response** `200 OK`

```json
{
  "success": true,
  "title": "Attention Is All You Need",
  "pagesWritten": [
    "summaries/attention-is-all-you-need.md",
    "concepts/transformer.md",
    "concepts/self-attention.md",
    "entities/vaswani-et-al.md",
    "entities/google-brain.md"
  ]
}
```

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | Missing `domain` or `file`; unknown domain; unsupported file type |
| `500` | LLM provider error; PDF parsing failure; filesystem write error |

```json
{ "error": "The Curator cannot read this file. Save it as PDF, then add the PDF." }
```

**SSE error frame — `MODEL_GONE` (pre-spend refusal)**

```
data: {"type":"error","code":"MODEL_GONE","message":"OpenRouter no longer offers `minimax/minimax-m3:free` — pick another model in Settings."}
```

Emitted **before the first paid call** when the provider no longer lists the model
this install is pinned to. `code` is **additive** beside the `message` every
existing client already renders, and it exists so a client can offer *"refresh the
model list"* rather than a generic retry.

The frame arrives on the **SSE stream**, not as a JSON body, because by this point
the stream is already open and a streaming client would never read a body. No
`done` frame follows, so nothing renders a success panel.

Only a **positive** absence verdict refuses. An unchecked provider answers
`null` and the adding proceeds normally — *"we could not check"* may never block
work. The batch queue applies the same gate per item, marking it `failed` with
`errorCode: "MODEL_GONE"` and charging nothing; the error is deliberately **not**
classified as transient, so it fails one item instead of pausing the job for ever.

See [docs/model-lifecycle.md § When a provider removes a model](model-lifecycle.md#when-a-provider-removes-a-model)
and [`POST /api/config/models/check`](#post-apiconfigmodelscheck).

## GET /api/ingest/recent

**Added recently** for one domain (2026-12-02, the Add tab, B-9). Read-only: no lock, no write, no model call.

```bash
curl 'http://localhost:3333/api/ingest/recent?domain=ai-tech'
```

**Response** `200 OK` — `{ "ok": true, "recent": [ … ] }`, newest first, at most 10 rows:

```json
{ "id": "r0-2026-11-30", "title": "On Computable Numbers", "date": "2026-11-30",
  "finishedAt": "2026-11-30T11:02:41.000Z", "source": "turing-1936.pdf",
  "pagesWritten": 13, "pages": ["summaries/on-computable-numbers.md", "…"],
  "created": 9, "updated": 4, "unchanged": 0,
  "changes": [{ "canonPath": "entities/alan-turing.md", "status": "created" }],
  "notes": ["…the pipeline's warnings for that run…"], "notesTotal": 1,
  "spent": { "usd": 0.031, "estimated": false, "modelLabel": "Flash Lite 3.5" },
  "tokenUsage": { "inputTokens": 41000, "outputTokens": 6000, "calls": 7 },
  "ranIn": "single", "batch": null, "fullReport": true }
```

**Pages not written (v4.22.0).** A row whose source left placeholders also carries `unwritten: { summaryPath, pages, count, source, filename, otherVersion, usdLow, usdHigh, runsOn, lastTry: { written, stopped } }`; `filename` is null when the original cannot be read on this computer. Such a row stays in the list beyond the newest 10. Read from the disk each time (`unwrittenPages`); nothing new is stored.

Each row is an `ingest` entry of the domain's `wiki/log.md` (backed up, so it includes runs from other computers): the date, the title, the pages written and its warnings (`notes`). Where this computer still knows more, the row is **enriched**: the single-file run's activity record (`ranIn: "single"`, `fullReport: true` — every change, the spend) or a batch item (`ranIn: "batch"` — its created/updated counts, and `batch: {files, spentUsd, spendIsEstimated, spendUnknown, ranOn}` for the whole batch). A record enriches only the entry with the same title on the same local day, once. A log-only row has `created`/`updated`/`changes`/`spent` `null`.

**Errors:** `400` no `domain`; `404` a domain that is not in the list; `500` an unreadable state (the body says so in words).

## GET /api/ingest/activity

What the server currently knows about **single-file** adds (`POST /api/ingest`), so a view that was not watching while one ran can still show its progress and its outcome.

The Add view deliberately never aborts its SSE fetch on navigate-away, so before v3.24.0 the `progress` and `done` events still *arrived* and were then dropped by a mount-token gate — and a reload or a second tab had no fetch to keep alive at all. This endpoint is the server remembering instead. See [src/brain/ingest-activity.js](../src/brain/ingest-activity.js) for the full rationale.

**Read-only and in-memory.** It takes no lock, touches no filesystem and mutates nothing, so it is deliberately *not* registered as a write and *not* behind `guardConcurrent`: a 409 here would fire precisely while an add is running, which is exactly the moment the caller is asking whether their file got in.

**Request** — no parameters.

```bash
curl http://localhost:3333/api/ingest/activity
```

**Success response** `200 OK`

```json
{
  "ok": true,
  "serverNow": 1756512000000,
  "activity": [
    {
      "id": "a1b2c3d4e5f6",
      "domain": "articles",
      "filename": "attention-is-all-you-need.pdf",
      "status": "done",
      "pct": 100,
      "message": "Ingest complete",
      "waiting": false,
      "startedAt": 1756511940000,
      "phaseStartedAt": 1756511995000,
      "finishedAt": 1756511999000,
      "error": null,
      "result": {
        "title": "Attention Is All You Need",
        "changes": [
          {
            "canonPath": "concepts/transformer.md",
            "status": "updated",
            "bytesBefore": 1840,
            "bytesAfter": 2210,
            "sectionsChanged": ["Key Facts", "Related"],
            "bulletsAdded": 4
          }
        ],
        "changesTotal": 22,
        "pagesWritten": ["summaries/attention-is-all-you-need.md"],
        "pagesWrittenTotal": 22,
        "warnings": [],
        "warningsTotal": 0,
        "truncated": false,
        "wasOverwrite": false,
        "tokenUsage": {
          "provider": "gemini",
          "model": "gemini-3.5-flash-lite",
          "calls": 6,
          "inputTokens": 148320,
          "outputTokens": 9114,
          "cachedReadTokens": 0,
          "cacheWriteTokens": 0
        },
        "spent": { "provider": "gemini", "model": "gemini-3.5-flash-lite", "usd": 0.021, "estimated": true }
      }
    }
  ]
}
```

`result.spent` (**new in v3.72.1**, additive) is the same `spent` shape described under "AI runs
— `runsOn` and `spent`" above, carried through so a panel restored after a reload or a second tab
shows the identical run line a client watching live would have seen — not just the raw
`tokenUsage`. `null` when the run finished without a `spent` event.

**Fields**

| Field | Type | Notes |
|-------|------|-------|
| `serverNow` | number | The server's own epoch-ms clock, sent alongside so a client derives elapsed time by **subtraction only** (`serverNow - phaseStartedAt`) and never has to reason about clock skew between the two computers |
| `activity[].status` | string | `running`, `done` or `error`. `done` and `error` are terminal |
| `activity[].waiting` | boolean | Adding is blocked behind another write in the same domain |
| `activity[].error` | string \| null | Present on `error`. Absolute paths are scrubbed before it reaches the wire |
| `activity[].result` | object \| null | Non-null only once the adding has settled successfully |
| `…Total` fields | number | The **true** count. The `changes`, `pagesWritten` and `warnings` arrays are capped (500 / 500 / 200), so a client compares each array's length against its `…Total` rather than under-reporting silently |
| `result.truncated` | boolean | Adding itself truncated the source at the 80,000-character cap — unrelated to the array caps above |

**Retention.** Records are in-memory only and do not survive a server restart. A **settled** record is swept 30 minutes after it finished; a `running` record **never expires**, because an add is legitimately allowed to take an hour. At most 200 domains are tracked.

**Error responses.** There are none by design: a read whose whole job is telling the user what happened must not fail. Any internal error degrades to `{ "ok": true, "serverNow": <n>, "activity": [] }` — the pre-v3.24.0 behaviour — rather than a 500.

**Coverage note.** `scripts/test-route-write-guards.js` audits `config.js`, `sync.js`, `domains.js` and `health.js` from a hardcoded list and does not classify `src/routes/ingest.js` at all, so its class invariants do not reach this route. That is a gap in that suite, not a licence: a **mutating** route added to this router still needs `registerWrite` and a file lock, the way `POST /api/ingest` has them.

---

## AI runs — `runsOn` and `spent` (v3.67.0)

Every AI action in the app shares one estimate shape and one actual-cost shape, built by
`src/brain/ai-run.js` (see [architecture.md](architecture.md)) and rendered by the shared frontend
run line. Both ride on top of whichever route they belong to — they are not a route of their own.

**`runsOn`** — the estimate, present on the resting state of an AI action and on every 200 body of
its estimate route, including refusals (where it carries only the model and key state):

```
{
  job, jobLabel,               // which AI_JOBS entry this is
  needsKey,                    // true when no provider key is saved — the ONLY field present then
  provider, providerLabel, model, modelLabel,
  inputTokens,                 // a point estimate, when the route can give one
  inputTokensLow, inputTokensHigh, outputTokensLow, outputTokensHigh,
  usdLow, usdHigh,             // a free model: usdLow = usdHigh = 0
  priceKnown,                  // false → no usd fields at all; costNote: 'price-not-published'
  free, costNote, medianLatencyMs,
  perCallLatencyMs, plannedCalls   // batch ingest only, v3.72.1 — see below
}
```

A figure the app does not have is **omitted, never sent as 0** — the caller must not mistake "we
don't know" for "this costs nothing."

On the batch-ingest estimate's `runsOn` specifically, `medianLatencyMs` is the **whole planned
run's** wait — the per-call median (measured for one outline call) times `estimate.calls`, the
batch's own planned call count — not one call's latency mistaken for the run's. `perCallLatencyMs`
carries the un-multiplied per-call figure and `plannedCalls` the count it was scaled by, so a
client can show both. When there is no call count to scale by, `medianLatencyMs` is dropped
entirely rather than shown as if it covered the whole run.

**`spent`** — carried on every AI run's completion event, once it actually finished:

```
{
  provider, providerLabel, model, modelLabel,   // the model that ACTUALLY billed
  inputTokens, outputTokens, cachedReadTokens, cacheWriteTokens, calls,
  usd,          // null when the billing model's price is not published
  estimated,    // true when usd is derived rather than provider-reported
  fallbackFrom  // set when a fallback-chain walk billed a different model than requested
}
```

`model`/`provider` on `spent` can differ from `runsOn`'s when a fallback chain walked to a
different model mid-run — `fallbackFrom` names what was originally requested.

---

## Batch add queue (`/api/ingest-queue`, Track 3)

A server-owned, disk-persisted, strictly sequential job for adding many files into one domain as a single resumable operation. See [docs/ingestion-pipeline.md](ingestion-pipeline.md) for the full design rationale (why sequential, why duplicates are decided at creation, why a crash never auto-resumes spend). All endpoints are mounted under `/api/ingest-queue`.

### The job object

Every endpoint below returns (or streams) a **job**. `toWire()` is the single chokepoint every job passes through before it can reach HTTP — it is an explicit allow-list of named fields, not a generic spread, so a future internal field never leaks by accident. Two things every string field goes through: **path-scrubbing** and **length-capping**. `stagedPath` (an absolute server-side path to each item's staged upload) is dropped entirely — there is no way to obtain it from this API. Any *other* string that could carry an absolute filesystem path — `item.error`, `job.pausedMessage`, `job.failReason` — has that path reduced to its basename (e.g. a raw `ENOENT: ... open '/Users/alice/Google Drive/domains/ai-tech/wiki/log.md'` becomes `ENOENT: ... open '.../log.md'`) before it ever reaches the response, so a bug report a user pastes in doesn't hand out their home directory or cloud-storage folder layout. Every string is also length-capped (long ones truncate with `… (truncated)`).

```json
{
  "jobId": "b6b5a1b0-2f3e-4b1a-9c3d-1a2b3c4d5e6f",
  "version": 1,
  "domain": "ai-tech",
  "createdAt": "2026-08-23T10:00:00.000Z",
  "updatedAt": "2026-08-23T10:04:12.000Z",
  "status": "running",
  "pausedReason": null,
  "pausedMessage": null,
  "failReason": null,
  "overwrite": false,
  "budgetUsd": 5,
  "spentUsd": 1.234567,
  "spendIsEstimated": false,
  "spendUnknown": false,
  "consecutiveFailureLimit": 3,
  "order": "largest-first",
  "estimate": { "usdLow": 2.1, "usdHigh": 4.3, "basis": "...", "calls": 6 },
  "currentIndex": 2,
  "consecutiveFailures": 0,
  "cancelRequested": false,
  "pauseRequested": false,
  "itemCount": 4,
  "itemsTruncated": false,
  "health": null,
  "items": [
    {
      "idx": 0,
      "name": "big-report.pdf",
      "bytes": 812345,
      "status": "done",
      "startedAt": "2026-08-23T10:00:01.000Z",
      "finishedAt": "2026-08-23T10:01:40.000Z",
      "attempts": 1,
      "error": null,
      "result": { "title": "...", "pagesWritten": 6, "warningCount": 0, "changeCounts": { "created": 4, "updated": 2, "unchanged": 0 } },
      "tokenUsage": { "provider": "gemini", "model": "gemini-3.5-flash-lite", "inputTokens": 180000, "outputTokens": 9000 },
      "ranOn": { "provider": "gemini", "providerLabel": "Gemini", "model": "gemini-3.5-flash-lite", "modelLabel": "Gemini 3.5 Flash Lite", "fallbackFrom": null }
    }
  ]
}
```

`itemCount` is the true total number of items in the batch; `items` itself is capped (500 entries — never reached by a normal batch, which tops out at 100 files) and `itemsTruncated` is `true` if the cap trimmed anything. `spentUsd` is tracked to 6 decimal places (not 4), so a long run of very small per-file charges can't silently round down to zero.

**New in v3.72.1, all additive:**

- `spendUnknown` (job-level, boolean) — `true` once any billed item ran on a model with
  **no published price to charge at all** (not a free model — one The Curator simply
  can't price). When `true`, `spentUsd` is a floor, not the true total; the view reads
  "at least $X (some files ran on a model with no published price)" rather than
  understating the real spend as a dollar figure.
- `consecutiveFailureLimit` — the same number the `consecutive_failures` pause reason
  above compares against (currently 3), so a client can build the pause message instead
  of hardcoding it.
- `estimate.calls` — the total planned AI-call count across the batch (sum of each
  file's `totalCalls`), present alongside `usdLow`/`usdHigh` so a free or unpriced-model
  estimate can still show "N in / M out · K AI calls" when there is no dollar figure to
  show.
- `item.ranOn` — the model that **actually** billed this item, once it is `done` or
  `failed` (`null` before then). Differs from the job's configured model when a
  fallback chain walked to a different model mid-run, in which case `fallbackFrom`
  names what was originally requested.

`cancelRequested`/`pauseRequested` are `true` only in the brief window between a `/pause` or `/cancel` call landing and the job actually settling — they are read live off in-process state at serialisation time, never persisted to the manifest, and always `false` for a job recovered after a restart (a stop request from a previous process run must never silently apply to a later one). A GET or SSE frame taken mid-cancel will show `status: "running"` with `cancelRequested: true` for that brief window; poll again (or just wait for the next SSE frame) and it resolves to `status: "cancelled"`.

**`job.status`** — one of `pending` (created, not yet started) · `running` · `paused` · `done` · `cancelled` · `failed` (a terminal state used only when the domain itself becomes unusable on start/resume — deleted, renamed, or turned into a read-only Shared Brain; see `failReason`). `done` / `cancelled` / `failed` are terminal — none of the control endpoints act on a job in those states.

**`job.pausedReason`** (only meaningful when `status === 'paused'`) — one of:

| Value | Meaning |
|---|---|
| `rate_limit` | The AI provider rate-limited a request; already retried with backoff. |
| `service_unavailable` | The AI provider was temporarily unavailable; already retried with backoff. |
| `budget` | `job.spentUsd` reached `job.budgetUsd`. |
| `consecutive_failures` | 3 items in a row failed (any reason). |
| `interrupted` | The app restarted mid-batch; recovered on boot. |
| `locked` | Another process (update/sync/MCP) holds the domain's write lock. |
| `user` | A client called `/pause`, or cancelled a not-yet-started job. |

**`item.status`** — one of `pending` · `running` · `done` · `failed` · `skipped` (decided once, at creation — see `POST /` below) · `cancelled` (terminal — the file that was actively being added when a `/cancel` request interrupted it; see `POST /:jobId/cancel` below).

**Every item always ends up in exactly one bucket.** The job is guaranteed to never report `done` while any item is still non-terminal (`pending`/`running`) — if that would ever happen (it shouldn't, but the guarantee is enforced at the one place every exit from `running` passes through, not assumed), the job settles as `paused` instead, with a message naming exactly which file(s) are unaccounted for, rather than silently reporting success over a dropped file.

---

### POST /api/ingest-queue/estimate

Free. Reads no file bytes — `files` is metadata only (`{name, size}`). Runs the real prompt-assembly functions against the domain's actual current entity/concept inventory and index, so the estimate reflects the domain's real current size, not a flat per-file rate. It also runs the same files through the same estimator against a *simulated empty* domain, purely in memory (no extra I/O), and uses the two numbers to compute a `sizeMultiplier` — how much more this specific batch costs against this domain than it would against a fresh one. That ratio is folded into `estimate.basis` as prose; it is **not** a fixed number. It depends heavily on document size relative to the fixed per-call overhead (the existing page inventory, re-sent on every call) — small documents are affected far more than large ones. Do not assume any single multiplier (e.g. "2x") generalizes across batches.

**Request body**

```json
{ "domain": "ai-tech", "files": [{ "name": "report.pdf", "size": 812345 }] }
```

**Response** `200 OK`

```json
{
  "ok": true,
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "files": {
    "count": 1,
    "totalBytes": 812345,
    "accepted": ["report.pdf"],
    "rejected": [{ "name": "notes.docx", "reason": "The Curator cannot read this file. Save it as PDF, then add the PDF." }]
  },
  "estimate": {
    "inputTokensLow": 180000, "inputTokensHigh": 180000,
    "outputTokensLow": 9000, "outputTokensHigh": 9000,
    "usdLow": 1.9, "usdHigh": 2.4,
    "basis": "Estimated for Gemini \"gemini-3.5-flash-lite\" against the \"ai-tech\" domain, currently 40 entities, 90 concepts, 12 KB index. Cost depends heavily on how large this wiki ALREADY is, not just on the files being ingested: every AI call re-sends the existing page list so the model can link to (not duplicate) what is already there. For THIS batch, that existing content works out to about 3.1x the input tokens the same files would cost against an empty domain. ... Both ends are estimates rather than limits — actual spend can land above the range, and on a measured real batch it did.",
    "basisLede": "Sized against this wiki's real page list — about 3.1x an empty domain. Actual spend can land above the range."
  },
  "domainContext": { "pageCount": 140, "indexBytes": 12288 },
  "warnings": []
}
```

`usdLow` assumes prompt caching applies (multi-call documents only); `usdHigh` assumes it does not. Both are `null` (with a `warnings[]` entry) if no AI provider is configured, or if the configured model has no published price on file — `files`/token counts are still returned in that case. **`usdHigh` is an estimate, not a ceiling** — it is the no-caching end of a range, and on a real measured live batch (see [docs/ingestion-pipeline.md §10g.8](ingestion-pipeline.md#10g8--how-the-cost-estimate-is-derived)) actual spend came in at 103.1% of `usdHigh`. Do not treat it as a spending guarantee.

`basisLede` is the **short** form of `basis` — at most 20 visible words, carrying the per-batch multiple (when one was computed) and, always, the sentence that actual spend can land above the range. The two describe the same estimate and always quote the same multiple: `basis` is the full account, `basisLede` is the one line that has to stay on screen. The Add confirm gate renders `basisLede` as the cost readout's provenance and puts `basis` behind an ⓘ; a client that shows only one of the two should show `basisLede`, never `basis` alone truncated. When the domain is small enough that the multiple would be noise (under 1.05x), both strings drop it rather than quoting "about 1.0x". Both fields also appear on a job's `estimate` object (`GET /api/ingest-queue/:id`).

A file whose size is missing or not a valid non-negative number is placed in `rejected` (not silently priced at $0) with a reason naming the problem.

**`perFile`** (2026-12-02, additive, read-only — the Add tab's per-file prices): one entry per accepted file, in the order the run will process them (largest first, like `files.accepted`):

```json
"perFile": [{ "name": "report.pdf", "bytes": 812345, "noCall": false,
              "usdLow": 1.9, "usdHigh": 2.4, "inputTokens": 180000, "outputTokens": 9000, "calls": 7 }]
```

The entries are the same per-file figures the batch total is summed from, so their `usdLow` / `usdHigh` add up to `estimate.usdLow` / `usdHigh` (to the millionth of a dollar both are rounded to). A file that will finish without an AI call (`files.noCall`) has `noCall: true`, `$0` and `calls: 0`. `usdLow`/`usdHigh` are `null` when the model has no published price or is free, exactly as the totals are.

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | Missing `domain`; unknown domain; `files` not an array; more than 100 files in one estimate request (split it and estimate each part). |

---

### POST /api/ingest-queue

Creates a batch job from a `multipart/form-data` upload. Files are staged into the queue's own durable storage (outside the knowledge folder — see ingestion-pipeline.md) before this call returns.

**Request fields**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `domain` | string | Yes | Domain slug. |
| `files` | file[] | Yes | 1–100 files, `.txt`/`.md`/`.pdf`/`.csv`, 50MB each, 2GB total per batch. |
| `overwrite` | `'true'`/`'false'` | No | Re-add files already present in `raw/` instead of skipping them. Default `false`. |
| `budgetUsd` | number | No | Optional spend cap for the whole batch. Default no cap. |

Files are reordered **largest-first** internally regardless of upload order; `job.items[]`'s array order *is* the processing order.

At creation, any file whose name already exists in the domain's `raw/` folder is immediately marked `skipped` (with an explanatory `item.error`) and never staged or uploaded to the LLM — this decision is made exactly once, at creation, against the pre-batch `raw/` state; it is never re-checked at run time (re-checking at run time would misclassify a crash-interrupted item as a duplicate — see ingestion-pipeline.md).

**Two files in the same batch sharing a name** (a case the `raw/`-based check above cannot catch, since neither exists in `raw/` yet) is handled separately: the first is staged normally; the second is marked `skipped` with an explanatory `item.error`, regardless of `overwrite`. Both would deterministically land on the same summary slug and silently merge into one page, so only the first is added.

A file that fails to stage for a reason specific to that one file (an OS-rejected filename, a read error) is marked `failed` and does **not** abort the rest of the batch — every other file in the request is still created, staged, and queued normally.

Creating a job also prunes old finished batches: only the most recent 20 terminal (`done`/`cancelled`/`failed`) job directories — and their staged files — are kept on disk; older ones are deleted automatically. `GET /` (below) is separately capped at showing 20.

**Success response** `200 OK`

```json
{ "ok": true, "jobId": "b6b5a1b0-...", "job": { "...": "the job object above, status: pending" } }
```

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | Missing `domain`; no files; unknown domain. |
| `400` | Read-only Shared Brain domain — same refusal text as `POST /api/ingest`. |
| `400` | A `budgetUsd` was supplied but the active AI provider/model has no published price on file, so the cap could not be enforced (it would run the whole batch while reporting $0.00 spent). Retry the same request without `budgetUsd`, or switch to a priced model in Settings first. |
| `409` | Another batch is already active (any non-terminal status) in this process. Body includes `activeJobId`. |
| `409` | Another `POST /` is already being processed (create requests are serialised). Retry. |
| `413` | One file over 50MB; more than 100 files; or the batch's total size exceeds 2GB. |

A batch job created but never started (`status: pending`) does not spend anything and does not count toward the "only one batch at a time" limit being exceeded by itself — but it IS the active job, so a second `POST /` while it exists still 409s.

---

### GET /api/ingest-queue

Lists recent jobs (most recently updated first, capped at 20). Finished (terminal) job directories beyond the most recent 20 are actually deleted from disk automatically (see `POST /` above), so this list rarely needs to truncate in practice.

**Response** `200 OK`

```json
{ "ok": true, "jobs": [ "...job objects..." ] }
```

---

### GET /api/ingest-queue/active

Returns the one job that is not in a terminal state (`pending`/`running`/`paused`), if any — `null` otherwise. Cheap; safe to poll on app load, or when the adding panel mounts, to resume showing an in-progress batch.

**Response** `200 OK`

```json
{ "ok": true, "job": null }
```

---

### GET /api/ingest-queue/:jobId

**Response** `200 OK` — `{ "ok": true, "job": { "..." } }`

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | `jobId` is not a valid UUID. |
| `404` | Job not found. |

---

### GET /api/ingest-queue/:jobId/stream

Server-Sent Events. Supports multiple concurrent listeners on the same job. On connect, sends one full job snapshot immediately, then streams events as they happen. The client is expected to always render from the latest full snapshot rather than deriving state incrementally.

Each event is a line `data: <json>\n\n` where the JSON has a `type`:

| `type` | Shape | Meaning |
|---|---|---|
| `job` | `{ type: 'job', job }` | A full job snapshot — sent after every state transition. |
| `item-progress` | `{ type: 'item-progress', idx, pct, message }` | Fine-grained progress for the currently-running item only (read-only copies the single-file add's own progress event). Not a full job snapshot. |
| `done` | `{ type: 'done', job }` | The job reached a terminal state (`done`/`cancelled`/`failed`) or settled into `paused`. The stream ends after this event. |

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | `jobId` is not a valid UUID. |
| `404` | Job not found. |

---

### POST /api/ingest-queue/:jobId/start

Starts a `pending` job or can continue a `paused` one. Idempotent — calling it again while the same job is already running just returns the current state, including when several `/start` requests for the **same** job land at once (a double-clicked Resume, two open tabs, a reload mid-request): exactly one worker loop is ever running for a given job, guaranteed by a synchronous claim taken before anything else happens, not by a check-then-act sequence that a second near-simultaneous request could slip through. Re-validates the domain (unknown/deleted/renamed/now-read-only) on every call, not only at creation; a domain that has become unusable while the job sat paused moves the job to `failed` with `failReason` set, rather than starting.

**Response** `200 OK` — `{ "ok": true, "job": { "...", "status": "running" } }`

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | Invalid `jobId`. |
| `404` | Job not found. |
| `409` | A *different* job is currently running in this process. |

---

### POST /api/ingest-queue/:jobId/pause

Requests a pause. If an item is currently mid-ingest, the pause takes effect once that item finishes (never mid-item); a `pending`/never-started job pauses immediately. No-op (returns the job as-is) if already in a terminal state.

**Response** `200 OK` — `{ "ok": true, "job": { "..." } }`

---

### POST /api/ingest-queue/:jobId/cancel

Requests a cancellation. **Unlike pause, cancel also aborts the item currently in flight** — it does not wait for the current file to finish. An `AbortSignal` reaches the running `ingestFile()` call and, through it, the active LLM call and provider SDK request; the adding is interrupted at the next call boundary rather than allowed to run to completion. Measured on a real multi-phase add: **74ms from cancel to fully stopped, zero further LLM calls issued** (a continuation of that same run to completion would otherwise have taken 334 seconds and made 17 more provider calls).

The item that was interrupted is marked `cancelled` (terminal), with `item.error` carrying an honest, deliberately conservative message: *"Stopped partway through — some pages may already have been written. Re-add this file to complete it."* In practice a mid-ingest cancel usually interrupts before any page has been written at all — `writePage()` only runs after the AI has finished generating content for that file — but the message doesn't promise that, because it can't guarantee it for every timing. **Nothing is deleted or rolled back.** Because the file is already recorded in `raw/`, completing it requires re-adding with `overwrite: true` (the same pre-existing duplicate-file rule that applies to any deliberate re-run — see `POST /` above).

Staged files for every item still `pending` at cancel time are deleted; items already `done` stay in the wiki — cancelling never undoes completed work. `pauseRequested`/`cancelRequested` on the job object (above) reflect the brief in-flight window between the request landing and the job actually settling to `cancelled`.

**Response** `200 OK` — `{ "ok": true, "job": { "...", "status": "cancelled" } }`

---

### DELETE /api/ingest-queue/:jobId

Deletes a job's on-disk record and any remaining staged files entirely. Works by validated job-directory path rather than by first parsing the manifest, so a job whose `manifest.json` has somehow become corrupt (and is therefore invisible to `GET /` and `GET /active`, which both skip unreadable manifests) can still be deleted and its disk space reclaimed — that is precisely the case where deleting matters most.

**Response** `200 OK` — `{ "ok": true }`

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | Invalid `jobId`. |
| `404` | Job not found. |
| `409` | The job is currently `running` — pause or cancel it first. |

---

## Save to wiki (`/api/compile`)

Ask's **Save to wiki** (named **Compile to Wiki** in the app until v4.5.0; the routes and
their payloads are unchanged). Turns a saved conversation into wiki pages, through the same
`writePage → syncSummaryEntities → appendLog` pipeline add uses.

Two endpoints, and the split is deliberate: **`GET /estimate` is free and
answers "what would this cost"; `POST /conversation` is the one that spends.**

---

### GET /api/compile/estimate

**Free. Makes no LLM call and no network request of any kind.** Added in
v3.27.0, when Compile to Wiki was the last paid action in the app that spent
money with no estimate and no confirm.

It builds the **real** prompt the compile would send — the same
`buildCompilePrompt` over the same conversation, the same domain schema and the
same entity/concept filename inventory — and measures it, so the estimate
reflects how big this wiki already is rather than a flat per-conversation rate.
The only I/O is reading the conversation, the schema and two directory
listings.

It is a **read** route: it registers no write, takes no file lock, and is not
refused while an app update is in flight. A `409` here would fire exactly when
a user is asking what the next compile costs.

**Query parameters**

| Name | Required | Description |
|---|---|---|
| `domain` | yes | Destination domain slug. Must be on the real domain list. |
| `conversationId` | yes | Server-generated UUID; regex-validated before it reaches the filesystem. |

**Response** `200 OK` — compilable

```json
{
  "ok": true,
  "compilable": true,
  "refusal": null,
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "conversation": {
    "title": "RAG vs fine-tuning",
    "userTurns": 4, "messageCount": 8, "transcriptChars": 3219,
    "summaryPath": "summaries/rag-vs-fine-tuning-2026-08-30-e2ce.md"
  },
  "domainContext": { "entityPages": 120, "conceptPages": 60, "promptChars": 12431 },
  "estimate": {
    "inputTokensLow": 2993, "inputTokensHigh": 4050,
    "outputTokensLow": 361, "outputTokensHigh": 6125,
    "usdLow": 0.000444, "usdHigh": 0.002855,
    "priceKnown": true,
    "costUnknown": null,
    "tokenizerFactor": 1,
    "basis": "Estimated for Gemini \"gemini-3.5-flash-lite\" compiling a 4-turn conversation … THE OUTPUT HALF CANNOT BE KNOWN IN ADVANCE … If gemini-3.5-flash-lite is unavailable, The Curator may fall back to gemini-3.7-flash, priced $0.75 / $3.75 per 1M input / output tokens.",
    "fallback": {
      "provider": "gemini", "model": "gemini-3.7-flash", "free": false,
      "priceKnown": true, "inPerM": 0.3, "outPerM": 2.5, "rungs": 1
    }
  },
  "warnings": []
}
```

**`estimate.fallback` names the next rung the build model would escalate to
if it is unavailable when the compile actually runs** (v3.72.0) — the same
chain `llm.js`'s `fallbackRungsFor` would walk, not a guess. It is `null`
when there is no further rung to name. A **free** head model never names a
paid rung as its fallback — the chain only ever escalates FORWARD in time,
and a free model's own rung is the end of the line for this field. `inPerM`
and `outPerM` are `null` (never `0`) when the named rung is itself free or
has no published price, so a `0` never sits where a real price belongs.
`basis` gains one added sentence naming the rung and its `$in` / `$out`
prices; the client-facing copy for the confirm dialog is built in the
Ask view, not read verbatim from `basis`.

**Response** `200 OK` — not compilable

A conversation the compile would refuse comes back `compilable: false` with the
**exact** `refusal` string `POST /conversation` would have emitted, and **no
cost fields at all**. `ok` stays `true` — a refusal is an answer, not an error:

```json
{
  "ok": true,
  "compilable": false,
  "refusal": "Conversation too short to compile (need at least 1 user messages, got 0)",
  "provider": null, "model": null,
  "conversation": null, "domainContext": null, "estimate": null,
  "warnings": []
}
```

Both sides run one shared `precheckCompile`, so the estimate can never quote a
price for something that is about to be refused for free. The four refusal
strings, verbatim:

| Condition | `refusal` |
|---|---|
| No such conversation | `Conversation not found` |
| Fewer than `MIN_USER_MESSAGES` (**1**) user turns | `Conversation too short to compile (need at least 1 user messages, got N)` |
| Already compiled at the deterministic summary slug | `Already saved to <path>. Send another message in this conversation to extend it, or delete that file in the domain's wiki to start over.` |
| Destination is a read-only Shared Brain | `Domain "<d>" is a read-only Shared Brain mirror. Compile into your personal opted-in domain instead, then press Send on that Shared Brain's page in Team's brain.` |

The read-only copy case is reported as a `refusal` rather than an HTTP error because
this endpoint is a question rather than an attempt; the POST answers `400` for
it, with a **byte-identical** message. A malformed conversation file with no
`messages` array does not throw — `messages` normalises to `[]` and it falls
through to the "too short" refusal.

**The range is a range, not a price.**

**Characters are exact; input tokens are estimated (±15%), not counted.**
`inputTokens*` is the real prompt measured character by character — that
measurement is exact — divided by the shared `CHARS_PER_TOKEN` (3.53, the same
constant the batch-ingest estimator uses) and widened by a band measured
across seven real compiles. The division is where the estimate enters: no
provider tokenizer is run, so the token figure itself carries the same ±15%
band add's own estimator does, not the certainty of the character count it
is built from.
`outputTokens*` **cannot be known before the call**: the low end is the
measured `summary-only` rung of the compile's `full → concise → summary-only`
ladder, the high end scales with transcript length and saturates. Three
byte-identical replicate compiles produced 2,456 / 2,145 / 1,977 output tokens
— about ±11% around their own mean — which is why a single figure is not
offered. If the ladder escalates, each retry re-sends the input, so a compile
that escalates can cost roughly two to three times the input half of the
quoted range. **Both ends are estimates rather than limits.**

**When the cost is unknown, `usdLow`/`usdHigh` are `null` — never `0`.**
`costUnknown` names which of three distinct facts applies:

| `costUnknown` | Meaning |
|---|---|
| `null` | A price is on file; `usdLow`/`usdHigh` are real numbers and `priceKnown` is `true`. |
| `"no-provider"` | No API key is configured. Token counts are still returned — the work is describable even when the price is not. |
| `"free-model"` | The resolved model is free. The compile will cost nothing; that is a different statement from "we cannot tell you". |
| `"no-price"` | The resolved model has no price resolvable through `getModelPrice` — neither the static `MODEL_PRICES_USD_PER_MTOK` table nor the backed up OpenRouter catalogue. Your provider will still bill it. |

Exactly one of these three also produces exactly one sentence in the top-level
`warnings[]`; on the priced path and on every refusal, `warnings` is `[]`.

`tokenizerFactor` is the model's published input-token premium, read at runtime
from the offerable-models catalogue and **already applied** to
`inputTokensLow`/`High`. It is **1.329** for `claude-haiku-5-5`,
`claude-sonnet-5-5`, `claude-sonnet-5`, `claude-opus-5-5` and `claude-opus-5`,
and **1** for `claude-haiku-4-5` — so "the Opus tier" or "the Haiku tier" is the
wrong way to describe it (it follows the tokenizer, not the family). For a
TIERED model (`claude-haiku-5-5`) `usdLow`/`usdHigh` use the rate of the tier
this one compile call could reach (`estimateCallRates`, 2026-10-08). An OpenRouter catalogue entry may carry its
own factor (`defineOfferableModel` requires `>= 1`); a configured model that is
not in `listOfferableModels(provider)` degrades to `1` rather than throwing.

> The same wrong model list appears in a code comment in
> `src/brain/compile-estimate.js`. Correcting it needs a code change.

**Errors**

| Status | Condition |
|---|---|
| `400` | Missing `domain`; missing `conversationId`; `conversationId` is not a UUID; unknown domain. Validated in that order, deliberately identical to `POST /conversation`'s. |
| `500` | `{ "error": "Failed to estimate compile cost." }` — a fixed string; the underlying error goes to `console.error` only. The frontend still shows its confirm dialog in this case, saying the cost is unknown — a broken read route must neither silently spend nor disable a working feature. |

---

### POST /api/compile/conversation

**Spends money.** Streams Server-Sent Events (same primitive as
`POST /api/ingest`). The `/next` frontend reaches this only after
`GET /estimate` and a confirm dialog naming the cost. **That gate is in the
client, not the server** — through v3.40.0 the frozen legacy frontend at `/old`
POSTed here directly with no estimate and no confirm; that frontend was deleted
in v3.41.0, so `/next` is now the only client.

**Request body**

```json
{ "domain": "ai-tech", "conversationId": "8f14e45f-ceea-467a-9d64-1f7f1b06a3e7" }
```

**Stream events**

| `type` | Payload |
|---|---|
| `progress` | `{ pct, message }` — the **only** progress-shaped event this route emits |
| `done` | `{ title, pagesWritten, changes, warnings }` — `warnings` is always an array, never absent |
| `refused` | `{ reason }` — a **normal** outcome (too short, already compiled), not an error |
| `error` | `{ message }` |

`warnings` is non-empty when the `full → concise → summary-only` ladder had to
degrade — the compile succeeded, but with fewer pages than a full extraction
would have written.

> **There is no `wait` event on this stream.** `wait` is an **add**-stream
> event (`src/brain/ingest.js` passes a third `'wait'` argument to its progress
> callback); the compile path's callback takes `{ pct, message }` only. Both
> frontends handle `wait` defensively, which is why the mistaken row survived
> in this document until v3.27.0's doc sweep. The route's own docblock in
> `src/routes/compile.js` still carries the same error and needs a code change
> to agree with this page.

**Errors** (plain JSON, before the SSE headers are sent)

| Status | Condition |
|---|---|
| `400` | Missing `domain`/`conversationId`; non-UUID `conversationId`; unknown domain; the domain is a read-only Shared Brain. |
| `409` | An app update is in progress. `conflictResponse('compile a conversation')` — `{ error, conflict: "write_in_progress", active: [{domain, count, ops[]}], updateInProgress: true }`. |

**The `409` fires on `isUpdateInProgress()` only, not on active writes** —
unlike `POST /api/config/update`, which 409s on `hasActiveWrites()`. Ordinary
write contention on this route surfaces as an in-stream `error` event instead:

> `Another process is already writing to "<domain>" (file lock held). If this seems stuck, manually delete <domains>/<domain>/.write-lock and retry.`

A file-lock failure arrives that way rather than as an HTTP status because the
SSE headers have already been flushed by that point.

---

## Ask (`/api/chat`)

Multi-turn conversation against a domain's wiki. Distinct from `POST /api/query`
below, which is single-shot and stateless.

Every route in this group validates `:domain` against the real domain list
(`assertKnownDomain`, imported from `src/brain/files.js` — the same function
`routes/health.js` uses, so the two cannot drift) **before** anything derived
from it is built. An unknown domain is a `404`. Conversation ids are
server-generated UUIDs and are regex-validated before reaching the filesystem.

---

### POST /api/chat/:domain

Send a message. Creates the conversation when `conversationId` is omitted.

**This route is content-negotiated.** Without `stream: true` in the body it
answers with a single JSON object exactly as it always has. With it, it answers
with a Server-Sent-Event stream. See [chat-streaming.md](chat-streaming.md) for
the full contract.

**Request body** `Content-Type: application/json`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `message` | string | Yes | The user's message. Missing/empty → `400`. |
| `conversationId` | string (UUID) | No | Omit to start a new conversation. |
| `responseStyle` | `concise` \| `balanced` \| `comprehensive` | No | Answer length/detail. Anything unrecognised normalises to `balanced`. Also selects the output-token budget — see `RESPONSE_STYLES` in `src/brain/chat.js`. |
| `provider` | `gemini` \| `anthropic` \| `openrouter` | No | Per-chat provider override. Honoured **only** if that provider has a key saved in Settings; otherwise the global active provider answers. |
| `model` | string | No | Per-chat model override. Allow-listed inside `getProviderInfo()`; anything not offerable on the resolved provider falls back to that provider's default rather than erroring. |
| `stream` | boolean | No | **`=== true` and nothing looser.** A string `"true"`, a `1`, or a truthy object takes the JSON path. |
| `project` | string | No | **New in v3.64.0.** A project in this domain whose brief, latest handoff, journal and read-first foundations are added to the answer's context, within a **separate 40 KB budget** (`PROJECT_CONTEXT_BUDGET_CHARS`). An unusable name is `400 invalid_project`, a reserved name `400 reserved_project`, and a project this domain does not have `400 project_not_found` — all refused **before the response stream opens**, never a silently wiki-only answer. |
| `scope` | string | No | **New in v3.64.0.** The work-stream within that project. Ignored without `project`, and passed to the store **verbatim** — the store is the only thing that knows what `latest` means, and resolving it twice is what was deleted rather than fixed twice. |

None of `responseStyle` / `provider` / `model` is validated at the route,
deliberately: the model allow-list is applied at `getProviderInfo()`, the single
producer of the string every SDK receives. A second check here would leave the
other `generateText` entry points open and create a second hand-maintained copy
of the guard.

**Success response (JSON path)** `200 OK`

```json
{
  "conversationId": "…uuid…",
  "isNew": false,
  "title": "First message truncated to 60 chars…",
  "answer": "…markdown with [source: concepts/rag.md] citation tags…",
  "citations": ["concepts/rag.md", "summaries/rag-survey.md"],
  "citationTitles": {
    "concepts/rag.md": "Retrieval-Augmented Generation",
    "summaries/rag-survey.md": "A Survey of Retrieval-Augmented Generation"
  },
  "responseStyle": "balanced",
  "persisted": true,
  "provider": null,
  "model": "claude-haiku-4-5",
  "usage": {
    "inputTokens": 998,
    "outputTokens": 247,
    "cachedReadTokens": 0,
    "cacheWriteTokens": 0
  }
}
```

- `persisted` (v3.43.0+) says whether the turn was written to
  `conversations/<uuid>.json` on disk. It is **`false` on a read-only Shared
  Brain read-only copy**, which declares `readonly: true` in its own `CLAUDE.md`. Ask
  was the last write surface not honouring that flag — it wrote a real
  conversation file into the read-only copy on the first message, which the v3.42.0
  live run found sitting in the admin instance's own read-only copy. Answering is still
  allowed, because asking the shared wiki a question is what a read-only copy is FOR;
  only the WRITE is withheld. The transcript is kept in the server's memory
  instead, so multi-turn context is unchanged — the thread simply does not
  survive a restart, and this field says so rather than leaving the user to
  discover it. It is `true` everywhere else.
- `citationTitles` (v3.46.0+) is `{ "<citation path>": "<page title>" }` — the
  display name of each cited page, so a chip can read *Retrieval-Augmented
  Generation* instead of `concepts/rag.md`. Titles come from the page's own
  frontmatter `title:` or its first `# Heading`, via the same `deriveTitle` that
  `GET /api/wiki/:domain/page` uses, resolved from the wiki `sendMessage` has
  already read — no extra file access. **It is a partial map, deliberately:** a
  cited path with no page behind it (a slug the model invented, a page since
  deleted) is **omitted** rather than guessed at, and the client humanises the
  basename for it — the label every chip had before this field existed. The
  whole field is `null` when nothing resolved; it is never `{}`. It is also
  **persisted on the assistant message**, appended after `usage`, so a reopened
  thread labels the same chip the same way; assistant messages written before
  v3.46.0 do not carry it and are not migrated. Since v3.76.0 a comma-joined
  capture of page paths is titled per path.
- `citedPages` (v3.76.0+) is the list of cited strings that ARE pages of this
  wiki — each `[source: …]` capture split by `citationParts()` (a comma splits
  it only when every part looks like a path: it names a folder or ends in
  `.md`; *"CLAUDE.md rows v3.69.0, v3.68.1"* stays one mention), and a part
  kept only when it is the exact path of a page in the wiki the turn read. The
  app's **Sources · N pages** counts only these; every other capture is shown
  apart as an *unverified mention*, never numbered or opened. `[]` is a record
  ("nothing cited was a page"). It is persisted on the assistant message,
  appended last. A message written before v3.76.0 has no key; for those,
  `GET /api/chat/:domain/:id` adds **`citedPagesNow`** on the response — its
  citations checked against the wiki on disk at read time (an existing file in
  `entities/`, `concepts/` or `summaries/`, contained by `resolveInsideWiki`;
  existence checks only) — and never writes it back into the file. Only when a
  server sends neither does the renderer fall back to shape: titled by
  `citationTitles`, or a `.md` name with no whitespace.
- `projectContext` (v3.64.0) is what the pinned project actually contributed to
  **that turn**, or `null` when no project was pinned:
  `{project, domain, scope, chars, briefPresent, briefAuthority, handoffPresent,
  journalEntries, documents, budgetChars, extraStoreCalls, notes}`. `notes` names
  everything that was omitted — a document dropped at the budget, a refused
  request, a journal slice — so the surface above can say what was left out
  rather than implying nothing was. It rides the same `done` frame on the
  streaming path.
- `provider` is what was **asked for** — `null` means "the global active
  provider was used".
- `model` is the model that **answered**, read out of the provider's own usage
  payload, not an echo of the request. It differs from `model` in the request
  whenever the allow-list refused it or a fallback rung served the call. `null`
  means "we could not tell", never "it was the default".
- `usage` carries the served model's four token counts, or `null`. A **partial**
  usage payload is refused rather than part-filled — three of four numbers
  priced as if they were four is a confident wrong answer about money. These are
  deliberately tokens, not a dollar figure: price is a property of the catalogue
  and of the date, so the arithmetic belongs where the catalogue is.
- `project` (v3.72.0) is the pinned project's name, or `null` meaning "no
  project on this turn". It is recorded on the assistant message going
  forward only — a message written before v3.72.0 has no `project` key at
  all, and nothing back-fills one.
- `priced` (v3.72.0) is the answer's own price, fixed at answer time, so a
  later catalogue change can never rewrite what an old answer is shown to
  have cost. It is **omitted** when nothing true can be recorded (an
  unpriced model, no usage payload, or the zero-usage sentinel) — never a
  `0` standing in for "unknown". Two shapes:
  - a priced model: `{"free": false, "inPerM": 0.1, "outPerM": 0.4, "costUsd": 0.000123, "at": "2026-09-25T10:00:00.000Z"}`;
  - a free model: `{"free": true, "costUsd": 0, "at": "…"}` — no rates are
    stored for a free model, so a `0` never sits where a price belongs.
  - `costUsd` is computed by `ai-run.js`'s `spentFromUsage`, which includes
    the served provider's own cache rates.
- `updatedAt` (v3.72.0, ISO string) is also written to the conversation file
  on every **completed** turn — a cancelled or failed turn leaves the file
  byte-identical. It is returned in the same JSON object and the same `done`
  frame as the fields above, and is what the conversation list (below) sorts
  and ages by.
- `read` (v4.5.0) is what the turn's ONE retrieval read, measured inside
  `buildPrompt` (its `readOut` argument) while it built the prompt — never a
  second retrieval, and the prompt is byte-identical with or without it. It is
  `null` when nothing valid was recorded, and otherwise an allow-listed object
  (`normalizeReadRecord`, applied again by the server before it stores one):
  `{intent, pages, pageChars, pageBudget, maxPages, digests, budgetLimited,
  cataloguePages, catalogueChars, catalogueBudget, catalogueCut,
  budgetNotable, historyMessages, historyChars, projectChars}`. Sizes are
  CHARACTERS. `intent` is `enumerate` \| `decision` \| `synthesis` \|
  `recent` (2026-12-07: a question about the newest sources, read by date);
  `pageBudget` / `maxPages` / `catalogueBudget` are the fixed budgets
  (60,000 / 50 / 12,000). `budgetLimited` is the raw fact that some matching
  page did not fit; `budgetNotable` (v4.5.0 fix round) is true only when a
  page left out strictly outranked a page that was read, was the best match,
  or is a pivot (the entity the question names, or a summary that entity
  links) — the app's both-modes notice keys on it, Pro's table shows the raw
  fact. `budgetNotableReason` (v4.5.0, appended last) says which: `pivot`,
  `best`, `outranked`, `other` or `recent` (a newest article of a `recent`
  ask was left out), and is `null` when `budgetNotable` is false. Since
  2026-12-07 `outranked` compares a left-out page only with pages read in rank
  order BEFORE the first page the budget turned away: smaller pages read
  after it (fillers) never make an answer notable. `historyMessages` /
  `historyChars` are the conversation sent with the question and
  `projectChars` the pinned project's block, as sent.
- `elapsedMs` (v4.5.0) is how long the model call took, in milliseconds.
- Both are **persisted on the assistant message, appended LAST and only when
  present**, after `citedPages`, so a file written by an older version — and
  an older version reading a newer file — is unaffected. A message written
  before v4.5.0 has neither key, and nothing back-fills one.

**Success response (streaming path)** `200 OK`, `Content-Type:
text/event-stream`

Bare `data:` frames, **no `event:` lines**, discriminated by a `type` key:

```
data: {"type":"reasoning","text":"…"}

data: {"type":"content","text":"…"}

data: {"type":"done","conversationId":"…","isNew":false,"title":"…","answer":"…","citations":[…],"citationTitles":{…},"responseStyle":"balanced","persisted":true,"provider":null,"model":"…","usage":{…}}

data: {"type":"error","message":"…"}
```

The `done` frame carries the **entire** JSON-path result object, spread
alongside `type` — so the two surfaces cannot disagree about what a turn
produced.

> **`done.answer` is authoritative and complete. The `content` deltas are a
> preview of it.** A consumer **replaces** its rendered draft with `done.answer`
> and never appends. Appending doubles every answer and loses the truncation
> note, which exists only in the final result. See
> [chat-streaming.md](chat-streaming.md#5-the-authoritative-return-rule).

`reasoning` frames carry the model's scratchpad and are **never** part of the
answer. In practice only OpenRouter emits them today; see
[chat-streaming.md](chat-streaming.md#8-reasoning-is-never-spliced-into-the-answer).

An unknown `type` must be **ignored**, not treated as an error, so an additive
server change does not become an outage.

**Errors**

Every refusal happens **before** the response headers are flushed, so a `400` or
`404` reaches the client as a real status code with a JSON body on **both**
paths. There is no in-band way to report a validation refusal.

| Status | Condition |
|--------|-----------|
| `400` | `message` missing or empty; invalid `conversationId` shape. |
| `404` | Unknown domain. |
| `500` | LLM provider error, or a filesystem failure. Messages are path-scrubbed. |

On the streaming path an error that occurs **after** the headers flush — a
provider failure mid-answer, or a user cancel — is delivered as an in-band
`{"type":"error","message":"…"}` frame with the status already fixed at `200`.
Its message is scrubbed with the same `scrubPaths` the JSON path uses.

**Cancellation.** Aborting the request from the client is what stops the turn. A
cancel is honoured before the retry ladder, before the 429/503 backoff (the
sleep is itself abortable) and before the fallback-chain walk, so it stops
spending immediately. A *cancelled* turn persists nothing; a turn whose client
merely stopped watching still runs to completion and **is** persisted.

---

### GET /api/chat/:domain

List a domain's conversations, newest first.

| Query param | Type | Description |
|---|---|---|
| `q` | string | Optional case-insensitive filter, matched against each conversation's title **and every message body**. Server-side because titles are just the first user message truncated, so a title-only search cannot find a phrase from a later turn. Length-bounded inside `listConversations`. Repeated `?q=a&q=b` (which Express delivers as an array) is ignored rather than erroring. |

**Response** `200 OK`

```json
{
  "conversations": [
    { "id": "…uuid…", "title": "…", "createdAt": "2026-08-30T10:00:00.000Z", "messageCount": 6,
      "domain": "articles", "updatedAt": "2026-09-25T10:00:00.000Z", "lastProject": "curator" }
  ]
}
```

`messageCount` is read before any filtering decision, so the number shown is the
conversation's real length rather than the count of matching messages.

**Row fields added in v3.72.0** (present on this route and on `GET /api/chat`
below; a row is otherwise unchanged):

- `domain` is read from the **storage path** — the folder the file was found
  in — never from the conversation file's own `domain` key, which a backed up
  or hand-edited file could disagree with.
- `updatedAt` is present only when it was recorded and parses as a valid
  date. A file written before v3.72.0 has none, and the client is expected
  to render "started … ago" from `createdAt` for that row rather than
  treat it as recently used.
- `lastProject` is read from the **last assistant message only**: a string
  means that project was pinned when it answered; `null` means "recorded:
  no project"; the key being **absent** means the message predates v3.72.0
  and nothing is shown. A name over 64 characters, or a non-string value,
  is dropped the same way.
- **Sort order**: newest first by `updatedAt ?? createdAt`, ties broken by
  `id`.

---

### GET /api/chat

**New in v3.72.0.** Lists conversations across **every** domain in one call —
what the Ask view's single, all-domains conversation list reads.

| Query param | Type | Description |
|---|---|---|
| `q` | string | Same search as `GET /api/chat/:domain`'s `q` — title and body, case-insensitive. An array value (repeated `?q=`) is treated as no filter. |
| `limit` | integer | Default `200`, clamped to a maximum of `500`. A malformed value (non-integer, negative) is refused with `400`, never silently clamped. |
| `offset` | integer | Default `0`. Same refusal rule as `limit`. |

**Response** `200 OK`

```json
{
  "conversations": [ /* rows shaped as above, one per conversation, across domains */ ],
  "total": 143,
  "offset": 0,
  "limit": 200,
  "unreadable": []
}
```

- Covers every domain **except** those flagged `readonly: true` (Shared
  Brain read-only copies) — the same predicate `isDomainReadonly` uses elsewhere, so
  this route can never disagree with the rest of the app about which
  domains are read-only copies.
- A row whose `id` is not a UUID shape is dropped before counting.
  `total` is the true count of openable rows after filtering — not the
  length of the page returned, and not a raw file count.
- `unreadable` names the domains whose `conversations/` folder could not be
  read, so the view can say so rather than silently showing them as empty.
- The per-domain route above keeps its own, older envelope
  (`{conversations}`, no `total`/`offset`/`limit`/`unreadable`) — this is an
  **additional** route, not a replacement.

---

### GET /api/chat/:domain/:id

The full conversation, including every message.

**Response** `200 OK` — the conversation JSON (see
[architecture.md → Conversation persistence](architecture.md#conversation-persistence)).

**Errors** — `400` invalid id shape · `404` unknown domain or conversation not found.

---

### GET /api/chat/:domain/:id/delete-preview

Preview a conversation before moving it to the Trash (v4.26.0).

**Response** `200 OK` — `{ "ok": true, "id", "domain", "title", "messages", "lastAt", "basis", "othersFollow" }`

**Errors** — `400` invalid id shape · `404` unknown domain or conversation not found.

---

### DELETE /api/chat/:domain/:id

Moves the conversation file into The Curator's trash (`conversations`, alongside `domains`, `projects`, `scopes` in `/api/trash`, v4.26.0).

**Request body** — `{ "basis": "<preview basis>" }` (required).

**Response** `200 OK` — `{ "ok": true, "success": true, "trash": { "kind": "conversations", "id": "<entry-id>" } }`

**Errors** — `400` invalid id shape or `basis_required` · `404` unknown domain or conversation not found · `409` `changed` (modified since preview), `busy` (`write_in_progress`: being answered or compiled right now), or app update in progress.

### POST /api/chat/:domain/plan

**Free, read-only.** The composer's "what fits" line for a selection ask (CN-24). Runs the send's own body normaliser and the same prompt builder as a send, with no model call and no write. The body is the send body and **must carry `pinned`** (`{ pages, origin }`), else `400 invalid-pinned`. A selected page no longer in the wiki is listed in `missing`, not refused.

**Response** `200` — `{ full, part, titleOnly, notSent, readPaths, titleOnlyPaths, notSentPaths, missing, promptChars, inputTokens }`. `inputTokens` is `promptChars ÷ 4`. `server.js` exempts this exact route from the mutating-request lull counter, so a plan fetched while the user types does not hold back background work.

**Errors** — `400` invalid body · `404` unknown domain.

### PUT /api/chat/:domain/:id/views

Saved views of Save to wiki (CN-26). The body is the WHOLE list, `{ views: [ … ] }`, at most 20 views, each with at most 200 selected pages; written under the conversation's lock, so a send in flight cannot overwrite it.

**Response** `200` — `{ views }` · **Errors** — `400 invalid-views` / `views-too-many` · `404` conversation not found · `409 read-only` (a Shared Brain's conversations are never written).

---

## The map (`/api/constellation`)

The map beside Ask (Map). Every route is **read-only** and answers from the layout cache that the idle background job writes; no route awaits a layout, except that a domain of up to 64 pages is arranged on the spot (milliseconds). Full contract in the header of `src/routes/constellation.js`.

| Route | Answers |
|---|---|
| `GET /api/constellation/:domain/layout` | `200 { domain, ready: true, key, version, count, state, nodes, edges, bridges }` with the ETag = the key (`304` when unchanged). `202 { ready: false, state: 'arranging' \| 'queued' \| 'failed' \| 'off', waitingFor? }` while there is no map to draw (none yet, or one of no pages for a domain that has some); `waitingFor` names what a queued one waits for (`ingest`, `backup`, `update`, `wiki-write`, `ai-comparison`, `health-scan`). `?again=1` is Try again after `failed`. A stale layout is served at once while a new one is requested. `404 unknown-domain`. |
| `GET /api/constellation/landmarks` | Every domain, Shared Brain read-only copies included, on one ring. |
| `GET /api/constellation/path?from=&to=` | Connect: the shortest link path between two pages (free, local). |
| `GET /api/constellation/status` | Per domain: `ready`, `arranging`, `queued`, `failed`, `stale` or `off`. |

Settings for the map are on this computer only (`.curator-config.json`, never backed up):

| Route | Answers |
|---|---|
| `GET /api/config/constellation` | `{ mode, mapOpen, tier, layers }`. |
| `POST /api/config/constellation` | Any of `mode` (`auto`, `full`, `light`, `off`), `mapOpen`, `tier` (`full`, `light`, `still` or `null`), `layers`. `mode: "off"` stops a running layout worker at once. `400 invalid-constellation-setting`; `409 config_unreadable` when the settings file is damaged. |

---

## Team projects (`/api/team`, v4.19.0)

Every press of a person in a Team project, and what its screens read ([user guide §13g](user-guide.md#13g-team-projects-working-with-other-people-v4190), format in the [spec §7e](spec/working-state-v1.md#7e-team-projects-v4190)). Every POST requires the app's own page as its Origin (Setup's gate) and takes exactly the named fields; any other field is refused before anything is read. Like the server's guard for every route that changes something, that refuses requests from web pages of another address, and is no protection against a program running on the same computer as the same user (see [Notes](#notes)). Every GET refuses a declared cross-site read. A reply is `{ ok: true, … }` or `{ ok: false, reason, words: { simple, act, pro }, error, … }`: show `words`, never build a sentence from `reason`. `expect` is the `version` last read; after `moved` read again. Only `src/routes/team.js` and `server.js` import `team-record.js`.

| Route | Body, and what it answers |
|---|---|
| `GET /options?domain&project` | `{ state: "none"\|"owner"\|"member", brains, planner, agents, sees, version }`: before Start. Local only |
| `POST /start` | `{ domain, project, connection, name, planner, expect, shareHandoffs? }` → `{ version, runId, invite, message }` |
| `POST /repository/check` · `POST /connect` | `{ repo }` → `{ ownerKind: "organization"\|"person", tokenKind }` (public, no token). `/connect` takes `{ repo, name, token, invite?, domain?, project? }`: checks a GitHub token (asked twice, 1.5 s apart, before saying `no-access`) and keeps it as a Shared Brain connection with nothing in it. Refusals include `no-access`, `no-write`, `team-not-private`, `token-refused`, `invalid-token`, `already-connected`, `wrong-repository`. With `domain` and `project` (a person's other computer, where Backup brought the Team project) it takes no `name` or `invite`: the token must belong to the account that takes part, else `other-account`, and nothing is stored; no join is made and no `project.json` is written |
| `POST …/apart` | "Not on this computer": this computer, which has no GitHub token for the project, stops asking for one. Kept in this computer's user data only; adding a token takes it back |
| `POST /find` | `{ connection }` → the Team projects others work on in that Shared Brain (only confirmed ones). Asked on opening Team's brain and after Get updates, never on a timer |
| `POST /join/preview` · `POST /join` | Read an invitation (`{ invite }` or `{ key, connection }`); take part (`{ invite \| key, connection, name, domain, shareHandoffs, useExisting? }`). A project of that name in that domain is refused `project-exists` until `useExisting: true` |
| `GET /:domain/:project` | How it stands: `state`, `role`, `version`, `team` (people with `confirmation: "confirmed"\|"waiting"\|"never"`, the planner, `asked` tasks (a review's with `pr: { label, url: null }`), `held` changes, `connection`) |
| `GET …/invitation` | The invitation again, only for who started it |
| `POST …/answer` | `{ task, kind: "build"\|"review", answer: "accepted"\|"declined"\|"given-back", text, agent? }`; `text` is the hash of what was on screen. A changed text answers 409 `changed` with the new offer |
| `POST …/share` · `/leave` · `/stop` · `/remove` · `/orchestrator` · `/orchestrator/answer` | The record's presses; each answers `{ version, runId }`. An offer to plan has one answer: a second one is refused `already-answered`; a no stays visible to the person who asked until they change who plans. `remove` also says what stays (the person can still read the repository on GitHub) |
| `POST …/undo` | `{ runId }`: puts a press back as a new version. Refused `moved` after a later decision, `undo-expired` after its time |
| `POST …/check` · `POST …/restart` | Try again / check now; the way out of `team-second-writer` (a new computer number; nothing deleted) |
| `GET …/sent` | What the team sees, word for word (`preview: true` before the first send) |
| `GET …/held/:id` · `POST …/held/:id` | A change GitHub reports as another person's: what changed; `{ use, commit }` decides it |

**Refusal codes and their status** (`STATUS` in `routes/team.js`; the words come from `shared/words.js`): 409 `moved`, `changed`, `config_unreadable`, `locked`, `team-exists`, `key-in-use`, `own-project`, `project-exists`, `team-newer`, `stopped`, `removed`, `team-off`, `not-offered`, `already-answered`, `no-change`, `owner-cannot-leave`, `already-connected`, `wrong-repository`, `undone`, `undo-expired`, `invalid-backup`; 403 `readonly`, `not-owner`, `team-no-access`, `no-access`, `no-write`, `team-needs-write`; 404 `unknown-project`, `unknown-state-project`, `unknown-domain`, `run-not-found`, `unknown-person`; 500 `io`, `backup_failed`, `failed`; 502 `team-offline`, `team-github-trouble`, `team-not-yet`, `github-offline`, `github-trouble`; 429 `team-rate-limited`, `github-busy`. `team-not-yet` is GitHub's short "refused" (403 or 404) that has not lasted long enough to be believed: one quiet line, nothing stops, the app tries again by itself ([why](dev/decisions-knowledge.md#v4190-team-projects-the-transport-and-who-pushed)).

Other routes gained fields: `GET /api/memory/:domain/:project/tasks` (a Team project only) carries `team`, per-task `person`, `offeredTo`, `answer` and `teamHandoff`; `GET /api/presence` carries `lane`, `people` and `others[].sentAt`; `GET /api/needs` has the kinds `offer`, `held-back`, `not-sent` and `team-stopped`; `DELETE /api/memory/:domain/:project` answers 409 `team-live` for a live Team project; every list of computers names an unnamed one `Unnamed computer` (`named: false`).

## `GET /api/glance` (v4.19.0)

The menu bar widget's one reading: Home's three answers, `{ readAt, needs, working, lastWorking, connection, heard, inStep, alone, setup: { known, computing }, missing }`. It takes no query (a query answers 400 `unexpected_fields`), writes nothing, starts no check of the projects and never asks GitHub; `setup.known: false` means Home has not been open since the app started. A part that could not be read is named in `missing`. The desktop shell calls the same function in process.

## Publication dates (`/api/published-dates`)

"Add publication dates" (Health). Deterministic and free: no model is asked. Full rules in [decisions-knowledge.md](dev/decisions-knowledge.md).

- **`GET /api/published-dates/preview?domain=<slug>`** → `200 { domain, items: [{ path, date, text, from }], skipped: [{ path, reason }], count, fixable, basis }`. `date` is `YYYY-MM-DD` or `YYYY-MM`. Nothing is written.
- **`POST /api/published-dates/fix`** `{ domain, basis, skip? }` → `200 { ok, added, undo }`. `basis` must be the preview's own `basis` (`pd-` plus 40 hex), else `409 basis-stale`; `skip` lists pages the person un-ticked (at most 5,000). The write is one Health undo record, undoable from Recent changes for 30 days. Refusals: `404 unknown-domain`, `409 read-only` (a read-only copy), `409 domain-busy`, `409 sync-busy`, `507 undo-copy-failed` (nothing written).

---

## POST /api/query

Ask a question against a domain's wiki.

**Request body** `Content-Type: application/json`

```json
{
  "domain": "ai-tech",
  "question": "What is retrieval-augmented generation and why does it matter?"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `domain` | string | Yes | Domain slug |
| `question` | string | Yes | Natural language question |

**Example (curl)**

```bash
curl -X POST http://localhost:3333/api/query \
  -H "Content-Type: application/json" \
  -d '{"domain":"ai-tech","question":"What is RAG?"}'
```

**Success response** `200 OK`

```json
{
  "answer": "Retrieval-Augmented Generation (RAG) is a technique that combines a retrieval step with a language model generation step [source: concepts/rag.md]. Rather than relying solely on the model's parametric knowledge, RAG fetches relevant documents from an external store first and conditions the generation on them [source: summaries/rag-survey.md].\n\n## Sources\n- concepts/rag.md\n- summaries/rag-survey.md",
  "citations": [
    "concepts/rag.md",
    "summaries/rag-survey.md"
  ]
}
```

If the wiki is empty:

```json
{
  "answer": "This domain's wiki is empty. Ingest some sources first.",
  "citations": []
}
```

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | Missing `domain` or `question`; unknown domain |
| `500` | LLM provider error |

---

## GET /api/wiki/:domain

Return all wiki pages for a domain.

**Path parameter**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug |

**Example (curl)**

```bash
curl http://localhost:3333/api/wiki/ai-tech
```

**Success response** `200 OK`

```json
{
  "domain": "ai-tech",
  "pages": [
    {
      "path": "index.md",
      "content": "# Wiki Index — AI / Tech\n..."
    },
    {
      "path": "concepts/rag.md",
      "content": "# RAG\n..."
    },
    {
      "path": "summaries/attention-paper.md",
      "content": "# Attention Is All You Need\n..."
    }
  ]
}
```

Pages are returned in filesystem traversal order (depth-first). The `path` field is relative to `domains/<domain>/wiki/`.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain |
| `500` | Filesystem read error |

---

## GET /api/wiki/:domain/page

Return exactly **one** page — frontmatter, title, type, raw body — plus every page in the domain that links to it (backlinks). Built for the citation-chip reader panel, which needs to open a single page without paying for the whole domain the way `GET /api/wiki/:domain` above does (14 MB on the real `articles` domain). Reads are served from `src/brain/wiki-read.js`, independent of `mcp/graph.js` (the MCP server is a stdio child process; see that module's docblock for why the two readers are deliberately not coupled).

Reads are allowed on read-only Shared Brain domains — this route never writes.

**Path / query parameters**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug (path parameter) |
| `path` | Page path relative to `domains/<domain>/wiki/`, e.g. `entities/tali-rezun.md` (query parameter; the same string used elsewhere in the app — Ask citations, `readWikiPages()`'s `path` field) |

**Success response** `200 OK`

```json
{
  "domain": "ai-tech",
  "path": "entities/tali-rezun.md",
  "folder": "entities",
  "slug": "tali-rezun",
  "title": "Tali Rezun",
  "type": "entity",
  "frontmatter": { "tags": ["type/entity"], "...": "..." },
  "body": "## Summary\n...",
  "backlinks": [
    { "path": "summaries/attention-paper.md", "folder": "summaries", "slug": "attention-paper", "title": "Attention Is All You Need", "readable": true }
  ],
  "resolvableTarget": true,
  "readonly": false
}
```

`backlinks` uses **exactly** the same "does this `[[link]]` point at that page" rule `health.js`'s `scanWiki()` uses to decide whether a link is broken, so the reader can never disagree with the Health panel about whether a link resolves — a bare `[[slug]]` resolves only against `entities/`/`concepts/` (never `summaries/`, which always needs its prefix), and `[[folder/slug]]` needs an exact folder+slug match.

`resolvableTarget` is `false` for a page nested below the canonical folder's first level (e.g. `entities/companies/nested-corp.md` — `writePage` never produces these, but a hand-edited or migrated wiki can have them). Such a page is still readable and its `backlinks` array is truthfully empty: *nothing in this wiki can resolve a link to it*, not merely "nothing does".

`readonly` read-only copies the domain's Shared Brain status (`isDomainReadonly`), additive to what `getWikiPage()` itself returns.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain, or the page doesn't exist on disk |
| `400` | Missing/invalid `path`, path outside `entities/`/`concepts/`/`summaries/`, or the path is a symlink (or sits under a symlinked folder) that escapes the wiki folder (`code: "WIKI_PATH_ESCAPES"`) |

---

## GET /api/wiki/:domain/list

A cheap, **readdir-only** inventory of every page in the domain's wiki — the third sibling next to `GET /:domain` above (full content of every page — 14 MB on the real `articles` domain, the wrong shape for "what pages exist") and `GET /:domain/page` (open exactly one already-known page, the wrong shape for "list what I could open"). This endpoint reads no file content at all — it does not open a single page body, only directory listings — so its cost scales with page *count*, not wiki size. On a real domain with 3,363 pages it returns roughly 462 KB in about 25 ms cold / 8 ms warm, versus the multi-megabyte, multi-hundred-millisecond cost of reading every page's content.

Built on `listWikiInventory()` in `src/brain/wiki-read.js`, which itself is built on `health.js`'s gated `listMd()` — the same directory listing `scanWiki()` uses — rather than a second, independently-written `readdir`. This matters because a naive readdir can surface entries `GET /:domain/page` would then refuse to open (a directory literally named `x.md`, a symlink escaping the wiki, a dangling symlinked leaf); reusing `listMd` means this endpoint can never list a page the page-reader can't actually open — the same class of drift the v3.2.0 audit fixed elsewhere in this file's sibling routes.

Reads are allowed on read-only Shared Brain domains, matching `/page` — this route never writes.

**Path parameter**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug |

**Query parameter**

| Parameter | Description |
|-----------|-------------|
| `include` | Comma-separated. Three values are recognised: `memory` (v3.50.0), which since v3.64.0 also carries the projects' **foundations** in the same inventory, `stats` (v4.4.0, below) and `activity` ("Your brain", below). Anything else is ignored. |

**`include=stats` (v4.4.0).** The Domain page's Pro **Pages** table asks for it. Each entry gains four
fields: `bytes` (the file's size), `changedAt` (its modification time, ISO 8601), `linksIn` (how many
OTHER pages link to it — a page's link to itself is not counted) and `linksOut` (how many distinct
pages it links to). They come from the reader's own cached link index (`wikiPageStats` in
`src/brain/wiki-read.js`), so `linksIn` equals the number of backlinks `GET /:domain/page` reports
for the same page minus itself. Opt-in because it reads every page once; without it the entry keeps
exactly its four shipped fields.

*"Your brain" (2026-12-02)* adds two more, from the same cached index: `sourcesIn` (how many of the
pages that link to it are **summaries** — one summary per source, so the Pages row's *"from N
sources"*) and, on a summary only, `source` — its declared original file, the `source:` frontmatter
as display text (control characters become spaces, at most 200 characters; absent when none is
declared). It is LLM-authored and hand-editable, so it is never a link and never fetched; the
reader's RAW bar resolves the file itself (`GET /:domain/source`). The domain page now asks for
`include=memory,stats,activity` in its ONE list read, in both modes — the Pages rows and picture use
these figures in Simple too, and Pro's table no longer makes a second full read.

**`include=activity` ("Your brain", 2026-12-02).** The Pages picture's *Sources added · 12 weeks*.
The response gains `activity: { since, days, ingestDays: [{ date, n }] }`: the number of
`## [YYYY-MM-DD] ingest | …` headings in the domain's `wiki/log.md` per local calendar day over the
last `days` (84) days, oldest first; a day with none is absent; `since` is the first day counted.
One add writes exactly one such heading (`src/brain/ingest.js`), so it counts sources added;
compile, repair and Shared Brain pull entries are not counted. No `log.md` → an empty list. Read-only,
cached on the log's own mtime + size (`ingestActivity` in `src/brain/wiki-read.js`); pinned by
`scripts/test-your-brain-domain.js` §8.

**Success response** `200 OK`

```json
{
  "domain": "ai-tech",
  "entries": [
    { "slug": "tali-rezun", "folder": "entities", "path": "entities/tali-rezun.md", "title": "Tali Rezun" },
    { "slug": "rag", "folder": "concepts", "path": "concepts/rag.md", "title": "Rag" },
    { "slug": "attention-paper", "folder": "summaries", "path": "summaries/attention-paper.md", "title": "Attention Paper" }
  ],
  "count": 3,
  "total": 3,
  "truncated": false
}
```

Entries are sorted by `path` and drawn only from the three canonical folders (`entities/`, `concepts/`, `summaries/`). `path` is the exact string `GET /:domain/page`'s `path` query parameter expects.

**`title` is the page's own title** (v3.77) — an explicit `title:` in frontmatter, else the first `# Heading`, else the humanised slug (`tali-rezun` → `Tali Rezun`) — the same rule `GET /:domain/page` and Ask citations use, so the list and the reader never disagree. It is read from the first 8 KB of each page (the whole file only when that head holds no title) and cached in memory by the file's path, nanosecond mtime and size, so a repeat list reads nothing and an add re-reads only the pages it changed (measured on a 3,452-page domain: ~130 ms cold, ~25 ms warm). A page that cannot be read is still listed, under its humanised slug.

Capped at 20,000 entries (`truncated: true` beyond that; `count` is the number actually returned). `total` always reports the real, uncapped count — it costs nothing extra, since every filename is enumerated before the cap is applied.

### `?include=memory` — the domain's memory pages (v3.50.0; foundations since v3.64.0)

A domain's `state/` tree is markdown too: each project's **brief** and each work-stream's **handoff** (`current.md`). With `?include=memory` the response gains four additive fields:

```json
{
  "domain": "ai-tech",
  "entries": [ … ],
  "count": 3, "total": 3, "truncated": false,

  "memory": [
    { "kind": "brief",   "project": "ai-tech", "isDefaultProject": true,  "scope": null,
      "machine": null,   "path": "state/project.md",
      "title": "ai-tech · Standing brief", "savedAt": "2026-09-08T11:02:00.000Z",
      "savedAtFrom": "written", "bytes": 4180 },
    { "kind": "handoff", "project": "lumina", "isDefaultProject": false, "scope": "design",
      "machine": "studio-9f2a1c",           "path": "state/lumina/design/studio-9f2a1c/current.md",
      "title": "lumina · design · studio-9f2a1c", "savedAt": "2026-09-09T18:41:00.000Z",
      "savedAtFrom": "written", "bytes": 9022 },
    { "kind": "foundation", "project": "lumina", "isDefaultProject": false, "scope": null,
      "machine": null,   "slug": "architecture.md", "role": "architecture",
      "path": "state/lumina/foundations/architecture.md",
      "title": "lumina · Architecture", "savedAt": "2026-09-19T08:12:00.000Z", "bytes": 14203,
      "freshness": "fresh", "skeleton": false }
  ],
  "memoryCount": 2,
  "memoryTotal": 2,
  "memoryTruncated": false
}
```

**`savedAt` on a brief or a handoff is the WRITER's own clock** (since v3.76.0 for a brief): a brief's own written stamp (its provenance stamp or `Updated:` line) and a handoff's journal time. Only when there is none is it the file's time on this disk — which a pull, a restore or a hand edit moves — and `savedAtFrom` says which: `"written"`, `"file"`, or `null` with a `null` `savedAt` when there is no usable clock at all.

**It is a separate array, never folded into `entries`, and `count`/`total` keep meaning wiki pages.** The Domains view renders a fifth **Memory** facet from it beside Entities / Concepts / Summaries, and the "All" facet keeps counting wiki pages only — a facet that disagreed with the PAGES figure directly above it would be a self-contradicting readout.

**Since v3.64.0 the same array also carries each project's FOUNDATIONS** — its foundations
— beside its brief and its work-stream handoffs. A foundation row carries
the nine fields a brief or a handoff carries (all but `savedAtFrom`, which a foundation row does not carry) plus four of its own — `kind: "foundation"`, its
`slug`, its `role`, and the `freshness` and `skeleton` readings the store computed. **The wire
shape is an allow-list, not a spread**: the store's tier-0 rows also carry `sha256`, `authoredBy`,
`commit` and `source`, and none of it belongs in a page listing. `memoryCount` / `memoryTotal` count them; the wiki `count` and `total` are **unchanged**,
so the figure above the page list cannot contradict it — the same rule the `memory` array has
followed since v3.50.0.

**A foundation's `path` is not openable through `GET /:domain/page`.** It is read through
`GET /api/memory/:domain/:project/foundations/:slug`, addressed **by slug**, not by path. That is
the one row in this array whose `path` is a location rather than a handle, and a caller that treats
every row alike will 404 on it.

**One row per `(scope, machine)` pair.** The `<machine>` segment is load-bearing in the working-state store (two computers saving under one work-stream are two files, and Backup keeps them apart precisely so no hunk ever conflicts), so collapsing them would hide a file that is on disk.

**The domain's own project lives at the state root**, so its brief is `state/project.md` and its handoffs are `state/<scope>/<machine>/current.md` — never `state/<domain>/…`. Named projects sit one level deeper.

**No file bodies, ever**, and the wire shape is an allow-list of exactly the fields above — nine for a brief or a handoff, thirteen for a foundation. The store's rows also carry journal-derived facts — the headline an agent wrote, the harness and model that wrote it — and none of them reach this listing. To read a memory page's content, use `GET /api/memory/:domain/:project` (add `?scope=&machine=` for a handoff); `GET /api/wiki/:domain/page` **cannot** open one and answers `400` — it gates on the three canonical wiki folders, and `state/` is `wiki/`'s sibling.

**Why it is opt-in.** The wiki half is one `readdir` per canonical folder. The memory half walks the project list and reads one journal tail per `(scope, machine)` pair — bounded, but not free. Without the flag the response is byte-for-byte what it always was, so nothing that does not want memory pages pays for them. `memory` is capped at 2,000 entries with `memoryTruncated` saying so; a domain with no `state/` folder gets `"memory": []` and `memoryCount: 0`, which is an answer rather than an error.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain |
| `500` | Filesystem read error |

---

## GET /api/wiki/:domain/files

*New in v4.4.0.* The Domain page's **Files** tab (Pro): every file in the domain that is not a wiki
page, as a **read-only** listing (`listDomainFiles` in `src/brain/domain-files.js`). It never writes
and never returns an absolute path.

```json
{
  "ok": true,
  "schema": [{ "area": "schema", "name": "CLAUDE.md", "bytes": 1240, "changedAt": "2026-11-20T10:02:11.000Z" }],
  "wiki":   [{ "area": "wiki", "name": "index.md", "bytes": 3311, "changedAt": "…" },
             { "area": "wiki", "name": "log.md", "bytes": 902, "changedAt": "…" }],
  "raw":    [{ "area": "raw", "name": "on-early-machines.md", "bytes": 52, "changedAt": "…" }],
  "other":  [{ "area": "other", "name": "notes/deep/n.md", "bytes": 12, "changedAt": "…" }],
  "rawTruncated": false,
  "otherTruncated": false
}
```

| Area | What it lists |
|---|---|
| `schema` | `CLAUDE.md`, the domain's schema |
| `wiki` | `wiki/index.md` and `wiki/log.md` |
| `raw` | Regular files directly inside `raw/` (capped at 5,000; `rawTruncated` says when more exist). `raw/` is never backed up, so another computer's list can be shorter |
| `other` | Any other `.md` under `wiki/` that is not a page the Pages list holds (capped at 500; `otherTruncated`) |

**Never listed:** dot-files (`.raw-manifest.jsonl`, `.DS_Store`, `.write-lock`), a symlinked file,
anything inside a symlinked folder, and everything under a `raw/` or `wiki/` that is itself a link.

**Errors:** `404` for an unknown domain. Reads are allowed on a read-only Shared Brain.

## GET /api/wiki/:domain/file

*New in v4.4.0.* One listed file's **text**, for the reader.

| Query | Description |
|---|---|
| `area` | `raw`, `wiki`, `schema` or `other` |
| `name` | A name exactly as `GET /:domain/files` lists it in that area |

The name is checked against a fresh listing on every call, so a request can only **pick** a listed
file, never compose a path: traversal, an absolute path, a dot-file, a symlink or an unlisted name
is `404` with `reason: "not-listed"`. A source is read through `raw-store.js` (a PDF's text
layer); any other file is read as UTF-8 and cut at **200 KB** on a character boundary.

```json
{ "ok": true, "area": "wiki", "name": "index.md", "text": "# Index\n…", "truncated": false, "bytes": 3311 }
```

**Errors:** `404` unknown domain or `reason: "not-listed"`; `422` with `reason: "binary"` (a file
that is not text is refused, never sent) or `reason: "unreadable"`. Never a write.

## GET /api/wiki/:domain/source

Track 7 Part II. "Which original document was this summary built from, and is it still on this computer?" Every resolution goes through `resolveRawSource()` in `src/brain/raw-store.js` — the single chokepoint for turning an untrusted `source:` frontmatter value into a path on disk; see [docs/ingestion-pipeline.md](ingestion-pipeline.md) for the full security design.

**Query parameters**

| Parameter | Required | Description |
|-----------|----------|--------------|
| `path` | Yes | Summary page path, e.g. `summaries/attention-paper.md`. |
| `hash` | No | `1` or `true` to also compute and return a `sha256` of the file (streamed; can take seconds on a very large PDF). Omit for a fast response — hashing never runs by default. |

**`found: true` response** `200 OK`

```json
{
  "ok": true,
  "found": true,
  "page": "summaries/attention-paper.md",
  "filename": "attention-is-all-you-need.pdf",
  "bytes": 2411520,
  "mtime": "2026-03-12T09:14:02.000Z",
  "sha256": null
}
```

**`found: false` response** `200 OK` — this is the NORMAL response on any computer that only pulled the wiki via back up, and is not an error. `raw/` is gitignored and never backs up, so most summaries on a second computer report `reason: "missing"`.

```json
{ "ok": true, "found": false, "page": "summaries/attention-paper.md", "reason": "missing", "declaredSource": "attention-is-all-you-need.pdf", "manifest": { "filename": "attention-is-all-you-need.pdf", "bytes": 2411520, "sha256": "...", "ingestedAt": "2026-03-12T09:14:02.000Z" }, "message": "..." }
```

`reason` is one of:

| `reason` | Meaning |
|---|---|
| `missing` | Recorded, but the file isn't in this domain's `raw/` folder on this computer. `manifest` is populated when a backed up `.raw-manifest.jsonl` record exists for it (filename, size, sha256, add date) — `null` otherwise. |
| `external-source` | The summary's `source:` names a web page (e.g. `medium.com/@author`), not a local file. `url`/`declaredSource` carry the value verbatim. **Never fetched** — see the security note below. |
| `unsafe` | The recorded value isn't resolvable to a real file The Curator will open — an untrusted or malformed name, or a path that resolves outside `raw/` (a symlink escape, most likely from a backed up or restored wiki). |
| `not-a-file` | The name exists in `raw/` but isn't a regular file — a directory, or (deliberately, even if it resolves back inside `raw/`) any symlink. |
| `not-a-summary` | The requested page is an entity or concept, not a summary — those are synthesised from many sources and never have a single original. |
| `no-source-recorded` | A summary with no `source:` field — written before the field existed, or compiled from a conversation rather than added from a file. |

**Never returns an absolute filesystem path** — only a filename, byte count, and timestamp. The response never contains anything the client could use to reconstruct a path on the server.

**Security note on `external-source`:** the value is classified, never fetched. `source:` is LLM-written, lives in a file the user can hand-edit, and arrives over Backup and Shared Brain pulls — from other computers and other people. Turning that string into an outbound HTTP request would make it an SSRF primitive. Neither this route nor `raw-store.js` imports any HTTP client.

**Errors**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain, or (propagated from the page reader) an unknown page path. |
| `400` | Malformed `path`. |

---

## POST /api/wiki/:domain/source/reveal

Track 7 Part II. Opens the original document's location in Finder (`open -R`, revealing and highlighting the file). **macOS only.**

**Request body**

```json
{ "path": "summaries/attention-paper.md" }
```

**Success response** `200 OK` — `{ "ok": true, "filename": "attention-is-all-you-need.pdf" }`

**Errors**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain; or the source could not be found/resolved (body carries `{ ok: false, reason, error }` using the same `reason` values as `GET .../source` above). |
| `501` | Not macOS. `error` explains that revealing in a file manager is macOS-only and suggests opening the domain's `raw/` folder manually. |

Why `POST`, not `GET`: this endpoint has a side effect on the user's desktop (it opens Finder), so it must be behind the app's cross-origin guard, which looks at changing requests only. An `<img src>` or a bare link on a malicious page can send a `GET`, and nothing would stop its side effect; it cannot send this `POST` without its own `Origin`, which is refused. The server resolves the path itself via `resolveRawSource()`, then hands it to `execFile('open', ['-R', absPath])` — never a shell — so no filename, however unusual, can be word-split or reinterpreted. If containment can't be proven, the route refuses outright; it never falls back to opening a parent directory.

---

## GET /api/health

Server ping. Used by the UI to detect whether the server is running.

**Success response** `200 OK`

```json
{ "ok": true, "version": "2.2.0" }
```

---

## GET /api/health/:domain

Scan a domain's wiki for structural issues. Pure — no writes.

**Path parameter**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug |

**Example (curl)**

```bash
curl http://localhost:3333/api/health/ai-tech
```

**Success response** `200 OK`

```json
{
  "domain": "ai-tech",
  "scannedAt": "2026-04-20T11:03:13.937Z",
  "checkedAt": "2026-04-20T11:40:02.100Z",
  "counts": { "entities": 42, "concepts": 28, "summaries": 15, "indexRows": 83 },
  "brokenLinks": [
    { "sourceFile": "summaries/foo.md", "linkText": "missing-page", "suggestedTarget": null }
  ],
  "orphans": [
    { "path": "concepts/orphan.md", "type": "concept", "slug": "orphan" }
  ],
  "folderPrefixLinks": [
    { "sourceFile": "summaries/foo.md", "linkText": "concepts/rag" }
  ],
  "crossFolderDupes": [
    { "keep": "entities/google.md", "remove": "concepts/google.md" }
  ],
  "hyphenVariants": [
    { "files": ["tali-rezun", "talirezun"], "suggestedSlug": "tali-rezun" }
  ],
  "missingBacklinks": [
    { "summary": "summaries/foo.md", "entity": "entities/bar.md", "summarySlug": "foo" }
  ],
  "summaryLinkSections": [
    {
      "summary": "summaries/foo.md",
      "duplicateLines": 3, "conceptsToMove": 12, "entitiesToMove": 1,
      "sampleConcepts": ["rag", "fine-tuning"], "sampleEntities": ["openai"]
    }
  ],
  "indexDrift": [
    {
      "missing": 2,
      "missingByFolder": { "entities": 1, "concepts": 1, "summaries": 0 },
      "stale": 1, "duplicates": 0, "repointable": 0,
      "unlinkable": 0, "unaddressable": 0,
      "indexExists": true, "indexBytes": 9120,
      "sampleMissing": ["entities/bar.md", "concepts/baz.md"],
      "sampleStale": ["[[gone-page]]"]
    }
  ],
  "dismissedRecords": 6
}
```

`dismissedRecords` is **new in v3.72.1**: the number of dismissal records on disk for this
domain, including semantic-duplicate-pair Skips — not just the issues currently hidden by
one. It is additive and omitted (rather than sent as `0`) if the dismissal file can't be
read.

**Issue types**

| Type | Auto-fixable | Description |
|------|:-:|-------------|
| `brokenLinks` | ✓¹ | `[[wikilink]]` that points to a non-existent page, one row per link per page on this route (the MCP lists each occurrence). Includes a `suggestedTarget` when a prefix-tolerant match exists, and `occurrences` when the page writes the same link more than once. |
| `orphans` | — | Entity or concept pages with zero incoming links. |
| `folderPrefixLinks` | ✓ | Links like `[[concepts/rag]]` that should be `[[rag]]`. |
| `crossFolderDupes` | ✓ | Same page exists in both `entities/` and `concepts/`. |
| `hyphenVariants` | ✓ | Entity files differing only in hyphenation (e.g. `tali-rezun` + `talirezun`). |
| `missingBacklinks` | ✓ | Summary lists a page under "Entities Mentioned" **or** "Concepts Introduced or Referenced" (both since v3.84.0; before, only the first) but that page's Related section doesn't link back. One row per (summary, page). |
| `summaryLinkSections` | ✓ | **New in v3.84.0.** One row per summary whose two link lists are untidy: `duplicateLines` bullet lines repeat another line in the same section (identical, or a plain `- [[x]]` whose target the section already lists), `conceptsToMove` bullets under "Entities Mentioned" link only to `concepts/` pages, `entitiesToMove` the reverse. `sampleConcepts` / `sampleEntities` hold up to 5 slugs each. Always an array (`[]` when clean and on read-only `shared-*` read-only copies); counts in the persisted per-domain health mark. Fix body `{ "type": "summaryLinkSections", "issue": { "summary": "summaries/foo.md" } }`; free, deterministic, idempotent, not dismissible, runs last in `fix-all-safe` (`byType.summaryLinkSections`). Hard guard: nothing is written unless the page's set of link targets and every line outside the two sections are unchanged. Single-issue refusals (`fixed: 0` + `reason`): `summary-invalid`, `summary-not-found`, `already-tidy`, `link-guard` (a bug if it ever fires). **Upgrade note:** because `missingBacklinks` now also reads the concepts section, an existing wiki can show many more missing backlinks right after updating (measured: 4 → 338 and 0 → 512); they are auto-fixable. |
| `indexDrift` | — | **New in v3.83.0.** `index.md` lacks a row for some pages on disk (`missing`), has rows whose target does not exist (`stale`), duplicate rows, or rows that can be repointed. Either `[]` or exactly **one** row — one issue however large the numbers. **Not auto-fixable and not dismissible**: `POST …/fix` and `…/fix-all` refuse it, and "Fix all safe" never touches it; the repair is `POST …/index/plan` then `…/index/apply` below. Matching is by canonical path (a bare `[[x]]` resolves to `entities/` then `concepts/`). `unlinkable` counts pages whose file name cannot be linked (leading/trailing space, or `\| [ ] #`); `unaddressable` counts concepts shadowed by an entity of the same name. `[]` on a read-only `shared-*` read-only copy, where `counts.indexCheck` is `"mirror"` and `counts.indexRows` is omitted (`"unreadable"` if `index.md` is a symlink out of the wiki). |

¹ `brokenLinks` are auto-fixable **only when `suggestedTarget` is non-null** — the fix rewrites the link in the source file to point at the suggestion. Broken links without a suggestion are review-only; `fix-all` silently skips them and `total` reflects the count of fixable (suggested) issues, not the total broken-link count.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain |
| `500` | Filesystem read error |

---

`sourceTexts` (v4.22.0) is `{ keep, remove }` or `null` on a read-only domain: how many sources have no full text kept, and how many kept texts have no summary any more.

## Full text of sources (`/api/source-texts`)

**New in v4.22.0.** Keeps the full text of sources added before (`src/brain/source-text.js`). No AI, no cost.

- **`GET /api/source-texts/preview?domain=<slug>`** → `{ ok, domain, items: [{ path, source, bytes }], skipped: [{ path, source, reason }], gone: [{ name, path }], bytes, basis }`. `reason` is `not-on-this-computer`, `no-text` or `too-large` (over 20 MB). It reads every original on this computer.
- **`POST /api/source-texts/keep`** `{ domain, basis, skip? }` → `{ ok, kept, removed, undo }`. One change of Wiki health, undone as a whole. Refusals as for published dates (`basis-stale` among them); a `shared-*` or read-only domain is refused.

## POST /api/health/:domain/fix

Apply a single fix for a specific issue.

**Request body** `Content-Type: application/json`

```json
{
  "type": "crossFolderDupes",
  "issue": { "keep": "entities/google.md", "remove": "concepts/google.md" }
}
```

`type` must be one of the auto-fixable types. `issue` must be an exact issue object returned by `GET /api/health/:domain`.

**`crossFolderDupes` and `hyphenVariants` check the claim.** They delete pages with no preview, so the server applies the scan's own rule to what you send: one `entities` page and one `concepts` page with the same name (hyphens and case aside), or a group whose every name is a variant of `suggestedSlug`. Anything else answers **409** `{ "code": "merge-not-related", "error": "…", "fixed": 0 }`, and no file changes.

A `hyphenVariants` group where only some pages could merge answers `{ "fixed": 0, "total": 1, "partial": true, "merged": [slug…], "refused": [{ "slug", "reason" }…], "reason" }`: the pages in `merged` are gone, those in `refused` are untouched. In the type-only form, `partial` counts such groups. `reason: "merge-page-missing"` means a page in the request no longer exists.

**Read-only read-only copies (v3.0.2+):** every mutating Health endpoint returns **400** when `:domain` is a read-only Shared Brain (`readonly: true` in the domain's `CLAUDE.md`) — a write to a read-only copy would be overwritten on the next Pull. The full list is `/fix`, `/fix-all`, `/fix-all-safe`, `/broken-links/apply`, `/orphans/apply`, `/semantic-dupes/merge-batch`, and `/dismiss` and `/undismiss`.

Those last two were missing the refusal until v3.6.2, while their MCP twins (`dismiss_wiki_issue`, `undismiss_wiki_issue`) had carried it since v3.0.0-beta.1. The store they write, `<domain>/wiki/.health-dismissed.jsonl`, lives *inside* the git-tracked `wiki/` folder and therefore backs up, so a dismissal recorded on a read-only copy was silently discarded by the next Pull exactly like a "fix" would be.

Scanning (`GET /api/health/:domain`), reading dismissals (`GET /api/health/:domain/dismissed`), and the read-only planning endpoints (`/ai-suggest`, `/semantic-dupes/scan`, `/semantic-dupes/preview`, `/broken-links/plan`, `/orphans/plan`) all still work on read-only copies (`/index/plan` does not — it refuses a read-only copy, whose `index.md` is not checked) — reads are deliberately allowed so users can inspect a read-only copy and spot conflict markers.

This list is enumerated mechanically rather than maintained by hand: `scripts/test-route-write-guards.js` derives the writability class from `src/routes/health.js` itself and fails if any route in it lacks the guard, if the behavioural sweep leaves one undriven, or if a new mutating route appears without being classified.

**Success response** `200 OK`

```json
{ "ok": true, "fixed": 1, "total": 1 }
```

**Concurrency:** registered as a write-op with a per-domain file lock (this branch — it used to be unguarded on the theory that a single fix is sub-second, which turned out to be wrong: an omitted `issue` runs the same bulk path as `/fix-all` below, and even the single-issue `semanticDupe` path walks every file in the domain). A concurrent sync/update/delete, or an update already in progress, is refused with `409`.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | Missing `type`; type is review-only (`orphans`), or `brokenLinks` issue has no `suggestedTarget` |
| `404` | Unknown domain |
| `409` | A write/update is already in progress for this domain (write-registry conflict), or the per-domain file lock is held by another process |

---

## POST /api/health/:domain/fix-all

Apply every fix of a given type in one call. Re-scans the wiki, then applies each fix in turn. Registered as a write-op with a per-domain file lock; a concurrent sync/update/delete, or an update already in progress, is refused with `409`.

**Request body** `Content-Type: application/json`

```json
{ "type": "missingBacklinks" }
```

**Success response** `200 OK`

```json
{ "ok": true, "fixed": 7, "total": 7 }
```

`fixed` may be less than `total` if any individual fix fails (each failure is logged to the server console but does not abort the batch).

**Error responses** — same as `/fix`, including `409`.

---

## POST /api/health/:domain/index/plan

**New in v3.83.0.** Preview a rebuild of the domain's `index.md`. **Read-only and free: no AI, no writes, no lock.** The rebuild is deterministic — existing descriptions are kept byte-for-byte, a missing page gets a description derived from its first `# ` heading or first body line, rows are sorted by code unit into `## Summaries`, `## Entities` and `## Concepts`, stale rows are removed, duplicates merged and repointable rows repointed. No request body.

```bash
curl -X POST http://localhost:3333/api/health/articles/index/plan
```

**Success response** `200 OK`

```json
{
  "ok": true,
  "basis": "9f2c…64 hex characters…",
  "nothingToDo": false,
  "summary": {
    "indexExists": true, "rowsBefore": 806, "rowsAfter": 3472,
    "bytesBefore": 145844, "bytesAfter": 614210,
    "add": 2705, "addByFolder": { "entities": 440, "concepts": 2224, "summaries": 41 },
    "removeStale": 39, "mergeDuplicates": 0, "repoint": 0,
    "aliasesDropped": 0, "typeCellsCorrected": 0,
    "keepDescriptions": 767, "deriveDescriptions": 2705, "emptyDescriptions": 0,
    "unlinkable": 0, "unaddressable": 0, "preservedProseLines": 0
  },
  "samples": {
    "add": [{ "path": "concepts/rag.md", "description": "…" }],
    "removeStale": [{ "target": "gone-page", "description": "…" }],
    "unlinkable": [], "unaddressable": []
  }
}
```

`basis` is a SHA-256 hash of the current index text together with the rebuilt text (with its *Last updated* date blanked, so a preview at 23:59 applied at 00:01 is not stale). Pass it to `/index/apply`. `nothingToDo: true` means the index already lists every page. `samples` holds at most 10 entries per list.

| Status | Condition |
|--------|-----------|
| `400` | Read-only Shared Brain (the same refusal as every other write-class route) |
| `409` | `code: "INDEX_UNREADABLE"` — `index.md` is a symlink that leaves the wiki, or not a readable file; nothing was read or written |
| `404` | Unknown domain |

---

## POST /api/health/:domain/index/apply

**New in v3.83.0.** Write the rebuild previewed by `/index/plan`. **Body: `{ "basis": "<64 hex characters from /index/plan>" }` and nothing else — the server never accepts index text from the client.** It re-plans from the files on disk and writes `index.md` atomically only if the fresh plan's `basis` equals the one supplied; any page or index change since the preview makes them differ. Write-op: refused on a read-only copy, refused with `409` during an app update, registered as `index-rebuild-apply`, and taken under the per-domain file lock.

```bash
curl -X POST http://localhost:3333/api/health/articles/index/apply \
  -H 'Content-Type: application/json' -d '{"basis":"9f2c…"}'
```

**Success response** `200 OK` — `{ "ok": true, "written": true, "summary": { …same shape as /index/plan… } }`. `written: false` means the index already listed every page; nothing was touched.

| Status | Condition |
|--------|-----------|
| `400` | Missing or non-hex `basis` (checked after the read-only copy refusal) |
| `409` | `code: "INDEX_PLAN_STALE"` — the wiki changed after the preview; nothing was written. Also `INDEX_UNREADABLE`; an update in progress; or `conflict: "file_lock"` when another process holds the domain |

The scan cache includes `index.md` in its signature, so the next `GET /api/health/:domain` reflects the rebuild immediately.

---

## GET /api/health/ai-available

Probe for whether the **✨ Ask AI** feature (v2.4.3+) is available — i.e. whether a usable LLM API key is configured. The frontend calls this on each Health scan to decide whether to render the Ask AI button.

**Success response** `200 OK` — key configured

```json
{ "available": true, "provider": "gemini", "model": "gemini-3.5-flash-lite" }
```

**Success response** `200 OK` — no key configured

```json
{ "available": false, "reason": "No LLM API key found. Add one in Settings, or set GEMINI_API_KEY / ANTHROPIC_API_KEY in .env." }
```

This endpoint never returns a non-200 status — availability is a soft signal, not an error.

---

## GET /api/diagnostics/spawns

v4.17.1. The git children this app has started since it started, for field diagnosis ("the app keeps the computer busy"). Read-only and **content-free**: a call site is `file.js:function subcommand` — never a path, an argument or an output.

**Success response** `200 OK`

```json
{
  "ok": true,
  "total": 81,
  "active": 0,
  "queued": 0,
  "limit": 3,
  "maxActive": 3,
  "slow": false,
  "lastSlowMs": null,
  "bySite": [{ "site": "sync.js:readUp rev-parse", "n": 4 }]
}
```

`limit` is the most git children that ever run at once (`src/brain/git-limit.js`; the rest wait their turn). `slow` is the slow-machine brake: a local git read took longer than 1 s within the last minute, so kept answers are served instead of asking git again (`lastSlowMs` is that read's time).

---

## GET /api/diagnostics/memory

v4.20.0 (F67). What this long-running process holds, for field diagnosis ("the app uses a lot of memory"). Read-only, no timer, no write, and **content-free**: the runtime's own figures in bytes and each named cache's entry count — never a page, a path or a name of the person's data.

**Success response** `200 OK`

```json
{
  "ok": true,
  "process": { "rss": 120000000, "heapTotal": 52000000, "heapUsed": 41000000, "external": 2500000, "arrayBuffers": 90000 },
  "uptimeSeconds": 3600,
  "releaseAfterMs": 900000,
  "caches": [{ "name": "health-scan", "entries": 3, "unusedForMs": 42000, "released": 1 }]
}
```

`caches` lists the wiki-sized caches of `src/brain/idle-caches.js` (`chat-cards`, `health-scan`, `map-connect`, `map-graphs`, `wiki-links`): each is cleared after `releaseAfterMs` without a use (`released` counts how often), and rebuilt on the next read. `rss` counts pages shared with other processes; judge `heapUsed`.

---

## GET /api/diagnostics/quick

Run the **free, local** self-diagnostics behind the Settings → General → System check panel (v3.0.1-beta.23+). No network call, no API cost; never touches wiki content (the folder-writable probe writes a self-deleting temp file).

**Success response** `200 OK`

```json
{
  "checks": [
    { "id": "version",      "label": "Installed version",            "status": "info", "detail": "The Curator v3.25.0" },
    { "id": "install-mode", "label": "Install mode",                 "status": "info", "detail": "Source install (git checkout) (repo). Updates in place from GitHub." },
    { "id": "provider",     "label": "AI provider key",              "status": "ok",   "detail": "Configured: gemini · gemini-3.5-flash-lite" },
    { "id": "domains",      "label": "Knowledge folder",             "status": "ok",   "detail": "Readable and writable: /…/domains" },
    { "id": "credentials",  "label": "Credential file permissions",  "status": "ok",   "detail": "All 4 credential file(s) are owner-only (0600)." },
    { "id": "git",          "label": "Git",                          "status": "ok",   "detail": "git version 2.48.1" },
    { "id": "sync",         "label": "GitHub sync",                  "status": "ok",   "detail": "Configured: github.com/you/your-brain" }
  ],
  "summary": { "ok": 5, "warn": 0, "fail": 0, "info": 2 }
}
```

`status` is one of `ok` | `warn` | `fail` | `info`. Both frontends iterate the array, so a new row needs no frontend change.

The `install-mode` row is always `info` — neither mode is an error, and the row exists so a support conversation starts from the right mental model. The `git` row runs a local `git --version` (free, no network); it reports `fail` when git is absent, because **both** Backup and the updater need it, and it is skipped entirely on a build whose capabilities need neither.

---

## GET /api/version

Which version is running, which is on disk, and what this install is allowed to do to itself.

**Success response** `200 OK`

```json
{
  "version": "3.27.0",
  "onDiskVersion": "3.27.0",
  "restartRequired": false,
  "installMode": "repo",
  "installModeLabel": "Source install (git checkout)",
  "capabilities": {
    "canSelfUpdateViaGit": true,
    "canRunNpmInstall": true,
    "canRebuildAppleScriptApp": true,
    "canWriteBesideCode": true,
    "mcpLaunchStyle": "node-script",
    "restartStyle": "respawn-node"
  }
}
```

`restartRequired` is true when `package.json` on disk is newer than the version the running process booted with — files updated, process not restarted. The `installMode` / `capabilities` fields are **additive**; the three original fields are unchanged. See [architecture § Install modes](architecture.md#install-modes-srcbraininstall-modejs).

---

## GET /api/write-status

Is it safe to quit right now? Reads the in-memory write registry that has guarded conflicting routes since v3.0.1-beta.8, which until now could only be *consulted by a refusal* and never asked directly.

Deliberately a **read** route, and deliberately **not** behind `guardConcurrent`: a 409 would fire precisely when a write is in progress, which is exactly when someone is asking whether a write is in progress. It also registers no write of its own, which would make it report itself.

**Success response** `200 OK`

```json
{
  "ok": true,
  "safeToQuit": false,
  "activeWrites": true,
  "updateInProgress": false,
  "operations": [
    { "domain": "articles", "count": 1, "ops": ["ingest"] }
  ],
  "operationsTotal": 1
}
```

| Field | Meaning |
|---|---|
| `safeToQuit` | `!activeWrites && !updateInProgress`. An update in flight is mid `git reset --hard` + `npm install`, which is at least as bad to interrupt as an add. |
| `operations` | Capped at `MAX_LISTED_OPERATIONS` (**50**) entries, each an explicit `{domain, count, ops}` allow-list — never a spread of registry internals. `domain` is a string (`''` if the registry held a non-string), `count` a number (`0` if non-finite), `ops` an array of strings. Every string is capped at `MAX_WIRE_STRING` (2000 chars). |
| `operationsTotal` | The **true** total, measured **before** the 50-cap is applied, so a cap is never mistaken for a measurement. |

> **A second, inner cap has no true total beside it.** Each entry's `ops` array
> is sliced to **20**. Unlike `operations`, nothing reports how many were
> dropped, so `operationsTotal`'s guarantee does not extend to it. Stated
> because assuming otherwise is the easy mistake.

`ops` values come from a fixed internal vocabulary — enumerable from the
`registerWrite` call sites, currently `ingest`, `batch-ingest`, `compile`,
`health-fix`, `health-fix-all`, `health-fix-all-safe`, `broken-links-apply`,
`orphan-rescue-apply`, `index-rebuild-apply`, `semantic-dupes-merge-batch`, `sharedbrain-push`,
`sharedbrain-pull`, `sharedbrain-synthesize`, `sharedbrain-revoke`, plus the
default `write`. Shared Brain combine and revoke register against a
`shared-<slug>` domain.

If the registry itself throws, the endpoint answers `200` with **exactly three
keys** — `{ "ok": false, "safeToQuit": null, "error": "…" }`, no
`activeWrites`, `updateInProgress`, `operations` or `operationsTotal` — rather
than a 500. A quit handler that cannot get an answer should be told so
explicitly, not handed an exception it will read as "busy".

Only `GET` is exposed. **Nothing in repo mode consumes this endpoint yet**: it
exists for the packaged build's `before-quit` handler, which is the reason it
was built one release ahead of its caller.

---

## POST /api/diagnostics/live

**Opt-in** AI connectivity test. Makes ONE tiny LLM call (a few tokens, ≈ $0.0001) to confirm the configured key works and the provider is responding. POST so the cross-origin guard applies and the frontend can gate it behind an explicit cost confirmation. Never throws — failures return `ok: false` with the error.

**Success response** `200 OK` — provider responded

```json
{ "ok": true, "provider": "gemini", "model": "gemini-3.5-flash-lite", "latencyMs": 773, "sample": "OK", "fallback": null }
```

**Success response** `200 OK` — call failed (still HTTP 200; check `ok`)

```json
{ "ok": false, "provider": "gemini", "model": "gemini-3.5-flash-lite", "latencyMs": 41203, "error": "⚠ Gemini infrastructure is temporarily overloaded (HTTP 503). …" }
```

---

## POST /api/health/:domain/ai-suggest

Ask the LLM to propose a target for an issue that the algorithmic scanner could not resolve. **Read-only — does not modify the wiki.** To apply the suggestion, call `POST /api/health/:domain/fix` with the returned target patched into `issue.suggestedTarget`.

**Supported types:**

- `type: 'brokenLinks'` (v2.4.3+) — propose a target for a broken wikilink.
- `type: 'orphans'` (v2.4.4+) — propose up to 5 pages that should link to an orphan.
- Semantic near-duplicates are **not** handled here. They shipped in v2.4.5 as their own opt-in, cost-gated flow — see the `/semantic-dupes/estimate`, `/scan`, `/preview` and `/merge-batch` endpoints documented below.

### Broken-link suggestion

**Request body** `Content-Type: application/json`

```json
{
  "type": "brokenLinks",
  "issue": {
    "sourceFile": "concepts/aerospace-and-ai.md",
    "linkText": "transportation",
    "suggestedTarget": null
  }
}
```

**Success response** `200 OK`

```json
{
  "ok": true,
  "target": "ai-in-transportation-systems",
  "rationale": "The source page discusses AI in aerospace, which is a sub-field of transportation.",
  "confidence": "medium"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `target` | string \| null | A slug that exists on disk, or `null` if no suitable target was found. Hallucinated slugs are rejected server-side (coerced to `null`). For summary targets the value is prefixed, e.g. `"summaries/the-paper-title"`. |
| `rationale` | string | One-sentence explanation of why this target was chosen (or why none fits). |
| `confidence` | string | `"high"`, `"medium"`, or `"low"`. The frontend hides **Apply** when `target` is `null` or `confidence` is `"low"`. |

### Orphan rescue suggestion

**Request body** `Content-Type: application/json`

```json
{
  "type": "orphans",
  "issue": {
    "path": "entities/acl-findings.md",
    "type": "entity",
    "slug": "acl-findings"
  }
}
```

**Success response** `200 OK`

```json
{
  "ok": true,
  "candidates": [
    {
      "target": "artificial-intelligence-research",
      "description": "ACL Findings is a venue publishing AI research.",
      "confidence": "high",
      "rationale": "ACL Findings is a benchmark specifically for AI research."
    }
  ]
}
```

| Field | Type | Description |
|-------|------|-------------|
| `candidates` | array | Up to 5 validated candidates. May be empty if nothing plausible was found. |
| `candidates[].target` | string | A slug that exists on disk in `entities/` or `concepts/`. Never a summary. |
| `candidates[].description` | string | AI-written bullet text (trimmed to 140 chars). |
| `candidates[].confidence` | string | `"high"`, `"medium"`, or `"low"`. Frontend shows the Apply button only when confidence ≥ medium. |
| `candidates[].rationale` | string | One-sentence explanation of why this target was chosen. |

To apply a candidate, call `POST /api/health/:domain/fix` with `type: 'orphanLink'` (see below).

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | Missing `type`/`issue`, unsupported `type`, or no API key configured. |
| `404` | Unknown domain. |
| `500` | LLM call failed after the fallback chain was exhausted, or the response could not be parsed as JSON. |

Privacy note: this endpoint sends up to ~4 KB of the source/orphan page content plus the relevant slug inventory to the configured LLM provider. See [ai-health.md](ai-health.md) for the full disclosure.

---

## POST /api/health/:domain/fix — `orphanLink` variant

The existing `/fix` endpoint gains a new pseudo-type `orphanLink` in v2.4.4 to apply an AI orphan-rescue suggestion. This type is **never emitted by the scanner**; it exists only as a routing key so AI-driven orphan applies go through the same `fixIssue()` chokepoint as every other write.

**Request body**

```json
{
  "type": "orphanLink",
  "issue": {
    "orphanSlug": "acl-findings",
    "targetSlug": "artificial-intelligence-research",
    "description": "ACL Findings is a venue publishing AI research."
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `orphanSlug` | string | Bare slug (no folder prefix) of the orphan entity or concept. |
| `targetSlug` | string | Bare slug of the entity or concept to link from. Summaries are rejected. |
| `description` | string | Prose after the em-dash in the bullet. May be empty; in that case a bare `- [[orphanSlug]]` is written. |

**Success response** `200 OK`

```json
{ "ok": true, "fixed": 1, "total": 1 }
```

`fixed: 0` indicates a defence rejected the request (unknown slug, bad format, self-link, or summary target). No error status is returned in this case — it is a silent no-op to keep client code simple.

Writes `- [[orphanSlug]] — description` into the target's `## Related` section. Dedup-safe: a bullet with the same link target is not duplicated.

**`fix-all` is a no-op for `orphanLink`** — since the scanner never emits it, there is nothing to batch.

---

## GET /api/health/ai-settings

Returns the user's AI Health limits. Persisted in `.curator-config.json` under the `aiHealth` key.

**Response** `200 OK`

```json
{
  "costCeilingTokens": 200000,
  "semanticDupeMaxPairs": 500,
  "defaults": { "costCeilingTokens": 200000, "semanticDupeMaxPairs": 500 },
  "defaultRunsOn": { "provider": "gemini", "model": "gemini-3.5-flash-lite", "estimatedUsd": 0.03 }
}
```

The **default** cost ceiling is **200,000 tokens** (raised from 50,000 in v3.72.1) — enough
for a full scan at the default 500-pair cap, so the two defaults no longer contradict each
other. `defaults` and `defaultRunsOn` are **new in v3.72.1** and additive:

- `defaults` — the built-in defaults (`DEFAULT_AI_HEALTH`), regardless of what the user has
  saved.
- `defaultRunsOn` — what a scan at the default ceiling is priced to cost, on the model that
  builds the wiki (`null` if pricing can't be determined). Settings shows this next to the
  "Cost ceiling per scan" field so the hint's dollar figure is never a stale literal.

## POST /api/health/ai-settings

Partial update of the same fields. Non-numeric or non-positive values are ignored server-side.

**Request body**

```json
{ "costCeilingTokens": 200000, "semanticDupeMaxPairs": 1000 }
```

**Response** — echoes the effective settings after the update (same shape as GET).

---

## GET /api/health/:domain/semantic-dupes/estimate

Phase 3 (v2.4.5+). Runs the local candidate-pair pre-filter only. Makes **no LLM calls**. The UI uses this to render the confirm dialog before the real scan.

**Response** `200 OK`

```json
{
  "ok": true,
  "pageCount": 2434,
  "candidatePairs": 500,
  "totalCandidates": 18152,
  "truncated": true,
  "estimatedTokens": 200000,
  "estimatedUsd": 0.033,
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "costCeilingTokens": 200000,
  "maxPairs": 500
}
```

`candidatePairs` is what the scan will really **send**: the top N, after ranking, of the pairs with no remembered answer. `estimatedTokens` and the cost cover only those; `estimatedTokens` is 400 a pair, the budget the ceiling reads, and `estimatedUsd` is priced as `/compare-all/estimate` prices a pair. `totalCandidates` is every live, non-dismissed pair. `truncated: true` means more pairs are waiting than your cap sends in one run. Coverage is additive: `totalPairs` (live, non-dismissed), `checkedPairs` (with an answer that still applies), `leftPairs`, `nextPairs` (what the next run sends) and `rememberedPairs` (found earlier, listed again free). `checkedPairs + leftPairs === totalPairs`. `maxPairs` (**new in v3.72.1**, additive) echoes the user's own candidate-pair cap, so the confirm dialog can name it without a second lookup. If `estimatedTokens` would exceed `costCeilingTokens`, the scan is refused before it starts (see `POST /api/health/:domain/semantic-dupes/scan` below) — nothing is spent.

`recentNewPages` is `{pages, pairs}`: how many recently added pages still have an unanswered pair, and how many such pairs there are. Those pairs are sent first. It is `{pages: 0, pairs: 0}` when there are none or the record is lost. The same field is on `GET .../semantic-dupes/status` (when `hasChecks` is true), `GET .../semantic-dupes/compare-all/estimate` and the scan's `start` event, and is `recent_new_pages` in the MCP tool `scan_semantic_duplicates`'s estimate.

An add's `done` event, its `result` in `GET /api/ingest/activity` and each batch item's `result` carry `newPagesToCompare`: `{newPages, comparable, pairs}`. When no page was created or no comparison could run on the domain, it is absent from the `done` event and `null` in the other two. `comparable` is how many of the created pages have an unanswered candidate pair. The result shows a line only when it is above 0.

**Errors**

| Status | Condition |
|--------|-----------|
| `400` | No API key configured; or `code: 'DOMAIN_TOO_LARGE'` if the domain exceeds 20,000 pages. |
| `404` | Unknown domain. |

---

## GET /api/health/:domain/semantic-dupes/status

What this computer already knows, for the panel to open with after a reload. **No LLM call and no wiki read beyond page openings.** With nothing remembered it answers `{ok: true, hasChecks: false}` at once, without deriving the candidate list. Otherwise `{ok: true, hasChecks: true, pairs, totalPairs, checkedPairs, leftPairs, nextPairs, rememberedPairs}`, where `pairs` are the remembered, undecided duplicates (same shape as the scan's). It also answers `hasChecks: false` when no provider is configured, because whether an answer applies depends on the model.

With `?quick=1` it returns `{ok: true, hasChecks, pairs}` with **no candidate pass**, so the panel can show the pairs at once on a large domain and fetch the figures with a second, plain call. When a scan or a count has left figures for this provider and model it adds them: `totalPairs`, `checkedPairs`, `leftPairs`, `nextPairs`, `figuresFrom: "last-count"`, `quote` (the next run's `candidatePairs`, `estimatedTokens`, `estimatedUsd`, `priceKnown`, `costNote`) and `allQuote` (the same for every pair left, as `/compare-all/estimate` prices them). They are the last count, not a fresh one: a button may wear them, a confirm reads fresh ones.

**After a merge the figures stay exact without a full pass.** When pages have only gone since the last count, the pairs touching them are filtered out of the kept list, which equals a full pass, order included: a pair's candidacy and score depend on its two names alone (`scripts/test-duplicate-job.js` checks it at 500 pages). `figuresFrom` is `full-pass` or `memo-filtered`, and `estimated` is `false` on both (the same two fields are on `/estimate`). `checkedPairs` can fall by more than the deleted page's pairs: a merge usually changes the kept page's opening, and answers bound to the old opening no longer apply. That part is read from disk every time. A new page or a rename goes through a full pass. With `?reconcile=1`, for when the panel opens, the full pass runs once if the list on hand was filtered; otherwise it costs nothing.

---

## GET /api/health/:domain/semantic-dupes/progress

**New 2026-11-14.** How far the pass over the page names is while one runs (the free, slow part of Find duplicates: about 12 s on 18,600 pages): `{ok: true, counting: true, done, total, percent}`, where `done` and `total` count pairs of names considered and `percent` stops at 99; `{ok: true, counting: false}` when no pass runs for this domain. It starts nothing and reads nothing from disk. The view polls it once a second while the row reads "Working out the cost…".

**Past 100,000 candidate pairs** (a domain where a few words are in thousands of names) the pass keeps the 100,000 most alike, by the same ranking, and `/estimate` and `/status` carry `capped: true` and `foundPairs` (how many it found). Below that the list is exactly what it always was.

---

## GET /api/health/:domain/semantic-dupes/families

READ-ONLY, no LLM call, no candidate pass. The open pairs (remembered `yes`, still applying, not dismissed) grouped by the pages they share. **A~B and B~C say nothing about A~C**, so each page states what is known about that exact pair with the page that stays.

`?stay=<folder>/<slug>` chooses the page that stays in the family containing it; otherwise `suggestedStay` is used (most open pairs, then most often the AI's keeper, then by name). It decides nothing.

```json
{
  "ok": true,
  "openPairs": 2,
  "families": [
    {
      "size": 3,
      "openPairs": 2,
      "suggestedStay": "concepts/claude-opus-5",
      "stays": "concepts/claude-opus",
      "pages": [
        { "page": "concepts/claude-opus", "folder": "concepts", "slug": "claude-opus", "opening": "...", "stays": true },
        { "page": "concepts/claude-opus-5", "folder": "concepts", "slug": "claude-opus-5", "opening": "...", "compared": "same", "confidence": "high", "rationale": "...", "nameRelation": "version-differs" },
        { "page": "concepts/claude-opus-4", "folder": "concepts", "slug": "claude-opus-4", "opening": "...", "compared": "never", "nameRelation": "version-differs" }
      ]
    }
  ]
}
```

`compared` is `same` or `different` (the AI compared these two, and that answer still applies), `stale` (it answered about other openings or on another model), `kept-both` (the user dismissed this pair) or `never`. Families are returned largest first, and a two-page family is included.

---

## POST /api/health/:domain/semantic-dupes/family

READ-ONLY, no LLM call, no candidate pass, one read of the wiki's files. What a family walk at the review desk states, for pages the view names. A POST only because a long family's names do not fit a URL. Body `{pages: ["concepts/x", …], textOf?: "concepts/x"}`, at most 2,000 pages; anything but a page in `entities/` or `concepts/` is a 400.

```json
{
  "ok": true,
  "pages": [{ "page": "concepts/a", "folder": "concepts", "slug": "a", "exists": true, "opening": "...", "length": 1100, "links": 11 }],
  "answers": [{ "a": "concepts/a", "b": "concepts/b", "compared": "same", "rationale": "..." }],
  "kept": [["concepts/a", "concepts/c"]],
  "keptText": { "text": "...", "truncated": false }
}
```

`answers` holds only pairs the AI really answered: `same`, `different` (both still applying) or `stale` (about other openings or on another model; no reason is given). **A pair absent from it was never compared**, and nothing joins A~B and B~C. `links` counts links in from other pages, as the comparison does. `kept` is the pairs the user kept apart. `keptText` is present with `textOf`, for the page that stays.

The view reads this once when a family opens and keeps it: a merge closes the pairs naming the page it deleted, and neither that nor anything else may change what the screen says about a comparison that happened. A `different` answer has a `rationale` only if it was compared since family groups shipped; older ones kept no reason.

---

## GET /api/health/:domain/semantic-dupes/compare-all/estimate

The confirm for **Compare all remaining**: every pair not yet answered. No LLM call and no write. Besides coverage it returns `pairs`, `batches`, `estimatedTokens`, `estimatedUsd`, `priceKnown`, `costNote`, `estimatedSeconds`, `rateBasis`, `timeBasis`, `provider`, `model`, `fallbackNote`, `costCeilingTokens`, `overCeiling`, `stopMargin` (1.2), `runsOn` and `job` (as `/status`).

- `rateBasis`: `measured` (Flash Lite: $0.046 per 1,000 pairs at v3.91.0), `measured-tokens` (`claude-haiku-5-5`: tokens measured, price not) or `assumed` (any other model: about 450 tokens per pair). `timeBasis`: `measured` on Flash Lite (165 ms per pair), otherwise `assumed`.
- A tiered model is priced at the tier its batch prompt falls in. A free model has `estimatedUsd: null, priceKnown: true`; an unpriced one `estimatedUsd: null, priceKnown: false`. Those two are confirmed in tokens.
- **The figure is for the configured model.** If it is unavailable a newer, usually dearer model may answer; `fallbackNote` says so, and the job prices each call at the model that really answered.
- `overCeiling: true` says the pass is larger than the per-run ceiling in Settings. That ceiling applies to one press of **Compare the next N** and is not applied here: the limit that binds is the amount confirmed at start.

## POST /api/health/:domain/semantic-dupes/compare-all/start

**Request body:** `{ "confirmedModel": "gemini-3.5-flash-lite", "confirmedUsd": 1.67 }`, or `confirmedTokens` for a free or unpriced model. Answers at once with `{ok: true, job}`; the job keeps running if the client leaves. It stops by itself before the call that would pass 120% of the confirmed amount. Refused on a read-only copy (400).

## POST /api/health/:domain/semantic-dupes/compare-all/pause

Stops the job before its next provider call. The call in flight finishes and is saved. `{ok: true, job}` with `state: "pausing"`, then `paused`. Saying it twice is the same as once.

## POST /api/health/:domain/semantic-dupes/compare-all/resume

Runs a paused job again on the amount already confirmed, with what it spent still counted, sending only pairs without an answer. Pressed while a pause is still waiting on its call, the run simply carries on.

## POST /api/health/:domain/semantic-dupes/compare-all/stop

Closes a **paused** job: `state: "stopped"`, `stopReason: "user"`, `reason: null`. What it compared stays remembered, and it cannot be resumed (a new start needs a new confirm). `JOB_RUNNING` 409 while it runs: pause it first. `JOB_NOT_PAUSED` 409 with nothing paused.

## GET /api/health/:domain/semantic-dupes/compare-all/status

Read-only: reads one small file, writes nothing, safe to poll. `{ok: true, job}`. `job.state` is `none`, `running`, `pausing`, `paused`, `stopped`, `done` or `failed`. A record that says running with no run in this process (the app restarted) **reads as paused**, `pauseReason: "restart"`, `recovered: true`. Nothing auto-starts spend.

`job` holds `model`, `provider`, `limit {kind: "usd"|"tokens", confirmed, stopAt}`, `spent {usd, calls, inputTokens, outputTokens, cachedReadTokens, cacheWriteTokens}`, `answeredBy {<model>: {calls, usd}}`, `fallbackAnswered`, `progress {pairsThisRun, processed, totalPairs, checkedPairs, rememberedPairs, found, failedBatches, failedPairs}`, `secondsLeft`, `pauseReason` (`user`, `restart`, `provider-errors`: out of credits on the first refusal, anything else after 3 failed batches in a row), `stopReason` (`spend-limit`, `price-unknown`, `fallback-not-confirmed`, `domain-missing`, `failed`, `user`), `reason` (a plain sentence, never the provider's JSON), `lastError` (the provider's error as it came). `spent` counts every completed provider call, split retries and fallback rungs included. After a crash it can read one call low, and `recovered` says a crash happened. `runningElsewhere` names another domain's running job.

**Error codes** (`{error, code}`): `JOB_CONFIRM_REQUIRED` 400, `JOB_ESTIMATE_STALE` 409 (the confirm was for another model), `JOB_RUNNING` 409 with `running: {domain, state}` (one at a time across domains), `SCAN_RUNNING` 409, `JOB_NOT_RUNNING` 409, `JOB_NOT_PAUSED` 409, `JOB_MODEL_CHANGED` 409, `NO_PROVIDER` 400.

While a job runs in a domain, `POST /scan` and `POST /forget` there answer 409 `COMPARE_ALL_RUNNING`. The job writes nothing under `domains/`: its record is one JSON file per domain in the user-data dir (`.duplicate-jobs/`).

---

## POST /api/health/:domain/semantic-dupes/forget

Forgets which pairs were checked in this domain: removes `<user data>/.duplicate-checks/<domain>.json` and its last figures. The wiki and the dismissals are untouched, and the next scan starts over and costs money again. Allowed on a read-only copy, because the file is this computer's and not the read-only copy's. Returns `{ok: true}`.

---

## POST /api/health/:domain/semantic-dupes/scan

Phase 3. Streams the real scan over **Server-Sent Events (SSE)**. A pair already answered for the same two page openings, by the same provider and model and under the same instructions, is not sent again; answers are saved after each batch, outside `domains/`. Nothing left to send means no provider call. Each result names a `relation` (`same`, `part`, `version`, `overlap` or `different`). Only `same` becomes a pair, unless its confidence is `low`; any other valid relation is remembered as not a duplicate; an unknown one is not remembered. A `canonicalSlug` naming neither side falls back to the page with the longer opening, then the longer slug, then side A. Output limit: 6,000 tokens per batch. A batch that hits it, or returns an unusable reply, is split and retried up to two levels deep, and only pairs that still fail reach `batch-error` and `failedPairs`.

Each event is emitted as `event: <type>\ndata: <json>\n\n`.

| Event | Shape | Meaning |
|-------|-------|---------|
| `start` | `{candidatePairs, batches, totalPairs, checkedPairs, leftPairs, nextPairs, rememberedPairs}` | Scan is starting. `candidatePairs` is what will be sent. |
| `progress` | `{processed, total, found}` | After each batch. |
| `pair` | `{pair: {keepSlug, keepFolder, removeSlug, removeFolder, confidence, rationale, spellingVariant, remembered}}` | One duplicate. `remembered: true` means an earlier scan found it and it cost nothing now. `spellingVariant` is the server's test of the names, one half of batch eligibility. |
| `batch-error` | `{batch, error}` | One batch failed, or its reply had no `results` array (scan continues). Nothing is remembered for it. |
| `done` | `{pairs, cost: {provider, model, inputTokens, outputTokens, estimatedUsd}, spent, failedPairs, totalPairs, checkedPairs, leftPairs, nextPairs, rememberedPairs}` | Final summary. `pairs` includes remembered ones. |
| `error` | `{error, code?}` | Unrecoverable error — e.g. `code: 'OVER_COST_CEILING'`. |

The request body is empty (the scan uses the user's persisted settings).

---

## POST /api/health/:domain/semantic-dupes/preview

Phase 3. READ-ONLY. Returns a structured preview of what a specific merge would do. Called before the **Merge** button is enabled.

**The comparison (additive).** The response also carries `basis` (the sha-256 of both pages' current text, the direction included, which a merge must present: see `/fix` below), `nameRelation` (`spelling-variant`, `version-differs` or `different-names`, computed by the app), `originals.keep` and `originals.remove` (each `{slug, folder, text, length, truncated, linksIn: {files, links, from}}`, with `text` cut at 60,000 characters and `from` at 20 paths; a page's link to itself is not counted) and `mergeOutcome` (`{lostLines: 0, movedUnder, mergedPreviewTruncated}`). `lostLines` is always 0, because a merge that would lose a line is refused here with 409 `merge-would-lose-text`, by the check the merge itself runs. `movedUnder` is the `## Merged from …` heading the removed page's other text moves under, or null when there was none. The removed page's `created` and `updated` dates do not move. They belong to the deleted file. The MCP's preview has `basis` and `nameRelation` but no page text.

**Request body**

```json
{
  "issue": {
    "keepSlug": "email",
    "keepFolder": "concepts",
    "removeSlug": "e-mail",
    "removeFolder": "concepts"
  }
}
```

**Response** `200 OK`

```json
{
  "ok": true,
  "keepPath": "concepts/email.md",
  "removePath": "concepts/e-mail.md",
  "mergedPreview": "...",
  "mergedLength": 1836,
  "mergedPreviewCap": 4000,
  "affectedFiles": [
    { "path": "concepts/cryptographic-algorithms.md", "linkCount": 1 },
    { "path": "summaries/beyond-encryption-block-labs-occ-tech.md", "linkCount": 1 }
  ],
  "affectedCount": 3,
  "totalLinksRewritten": 3
}
```

`affectedFiles` is capped at 50 entries; `affectedCount` is the full count. `mergedPreview` is
truncated to the first `mergedPreviewCap` characters (**field is new in v3.72.1**;
`mergedPreview` itself is unchanged — 4,000 characters, unrounded by multibyte content) when
`mergedLength` is greater than `mergedPreview.length`.

`mergedPreview` is the start of the exact text the merge writes to the kept page, and `mergedLength`
is that text's full length: the same composer and the same link rewrite, so links to the removed
page already point at the kept page. The kept page is the base and the removed page's remaining text
sits at the foot, so on a long page it can fall past the cap. See
[ai-health.md § What a merged page looks like](ai-health.md#what-a-merged-page-looks-like).
The response shape is unchanged.

---

## GET /api/health/:domain/broken-links/estimate

v3.0.1-beta.16. No LLM calls. Returns the breakdown used by the bulk-fix confirm dialog.

**Response** `200 OK`

```json
{
  "ok": true,
  "totalOccurrences": 1033,
  "uniqueTargets": 620,
  "resolveFree": 115,
  "needAi": 505,
  "inventorySize": 3308,
  "estimatedTokens": 149388,
  "estimatedUsd": 0.0162,
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite"
}
```

---

## POST /api/health/:domain/broken-links/plan

v3.0.1-beta.16. READ-ONLY (makes LLM calls, writes nothing). SSE stream. Runs the deterministic pre-pass then the batched AI pass, gated by the lexical-variant check, and returns the full plan.

**SSE events**

| Event | Payload |
|---|---|
| `start` | `{ uniqueTargets, needAi, batches }` |
| `progress` | `{ processed, total }` |
| `batch-error` | `{ batch, error }` (one batch failed; planning continues) |
| `done` | `{ plan, summary, cost }` |
| `error` | `{ error, code }` |

Each `plan` entry: `{ linkText, action: 'retarget'|'strip', target: slug|null, occurrences, sourceFiles, confidence, source: 'deterministic'|'ai' }`. `summary` carries `{ retarget, strip, retargetOccurrences, stripOccurrences, deterministic, ai }`.

---

## POST /api/health/:domain/broken-links/apply

v3.0.1-beta.16. DESTRUCTIVE. SSE stream. Applies a plan (from `/plan`) to disk. Write-op + per-domain file lock; a concurrent sync/update/delete is refused with `409`. Every retarget target is re-validated against the on-disk inventory; `index.md`/`log.md` are skipped (matching the scanner). Capped at 20000 plan entries.

**Request body**

```json
{ "plan": [ { "linkText": "rezun-tali", "action": "retarget", "target": "tali-rezun" }, { "linkText": "transportation", "action": "strip" } ] }
```

**SSE events**: `start { actions }`, `progress { done, total }`, `done { retargeted, stripped, downgraded, filesChanged, occurrencesReplaced, totalActions }`, `error { error }`.

Retargets preserve alias text (`[[X|Label]]` → `[[target|Label]]`); strips keep the readable text (`[[X|Label]]` → `Label`, `[[X]]` → `X`). Every Health write saves a copy of each file first, so it can be undone from Health › Recent changes for 30 days, on the computer that made it, while none of its pages has changed since. See [ai-health.md § How to actually undo a Health fix](ai-health.md#how-to-actually-undo-a-health-fix). The Backup routes still have no revert or discard endpoint.

---

## GET /api/health/:domain/orphans/estimate

v3.0.1-beta.17. No LLM. Returns `{ ok, orphanCount, inventorySize, estimatedTokens, estimatedUsd, provider, model }` for the orphan-rescue confirm dialog.

---

## POST /api/health/:domain/orphans/plan

v3.0.1-beta.17. READ-ONLY (LLM calls, no writes). SSE stream. For each orphan the AI picks the best existing "home" page to link from.

**SSE events**: `start { orphans, batches }`, `progress { processed, total }`, `batch-error { batch, error }`, `done { plan, summary, cost }`, `error`. Each plan entry: `{ orphanSlug, orphanPath, orphanType, target, description, confidence }`. `summary` = `{ rescuable, noHome, orphans }`. Pages nothing links to with no confident home are omitted from the plan.

---

## POST /api/health/:domain/orphans/apply

v3.0.1-beta.17. DESTRUCTIVE (additive). SSE stream. Injects `- [[orphanSlug]] — description` into each plan entry's target *Related* section. Write-op + file lock (409 on conflict). **Every entry is re-validated**: `orphanSlug` and `target` must both exist on disk and pass the slug regex; the description is stripped of `[[ ]]`; self-links and duplicates are skipped.

**Request body**: `{ "plan": [ { "orphanSlug": "backpropagation", "target": "gradient-descent", "description": "..." } ] }`

**SSE events**: `start { actions }`, `progress { done, total }`, `done { rescued, skipped, total }`, `error`.

---

## POST /api/health/:domain/fix-all-safe

v3.0.1-beta.17. DESTRUCTIVE. Runs every deterministic auto-fix type (`crossFolderDupes`, `hyphenVariants`, `folderPrefixLinks`, `missingBacklinks`, `brokenLinks` with a suggested target, and — v3.84.0 — `summaryLinkSections`) in a single locked pass. No LLM, no body. Domain is validated before the lock is acquired.

**Response** `200 OK`: `{ ok: true, fixed, total, byType: { <type>: { fixed, total } } }`. `409` if a write/update is already in progress.

---

## POST /api/health/:domain/semantic-dupes/merge-batch

v3.0.1-beta.15. DESTRUCTIVE. SSE stream. Merges a caller-supplied list of semantic-duplicate pairs in one pass — powers the **Merge N spelling variants** button. Each pair runs through the same `fixSemanticDuplicate` path as the single `/fix` endpoint (slug-regex + folder allowlist + existence checks), sequentially (never parallel). Registered as a write-op with a per-domain file lock; a concurrent sync/update/delete is refused with `409`.

**Request body**

```json
{
  "pairs": [
    { "keepSlug": "opacity-objection", "keepFolder": "concepts", "removeSlug": "opacity-objection-ai", "removeFolder": "concepts" }
  ]
}
```

`pairs` is required and capped at 2000 entries. **The server decides what may run, before the first merge.** A pair runs only if its names are spelling variants and this computer remembers a high-confidence `yes` about the two page openings on disk now. A `confidence` field in the request is ignored. Anything else is reported as `ineligible` with a `reason` (`names-differ`, `not-high-confidence`, `page-changed`) and never touched. Either direction is accepted, so a Flip is honoured. A pair that cannot be resolved, or whose page is gone, keeps its own outcome (`skipped`, `stale`).

**SSE events**

| Event | Payload |
|---|---|
| `start` | `{ total }` |
| `progress` | `{ done, total, pair, status }` — `status` ∈ `merged` \| `stale` \| `skipped` \| `ineligible` \| `error`. A pair whose file was already consumed by an earlier merge in the same batch is `stale`. |
| `done` | `{ merged, stale, skipped, ineligible, errors, total, results }` — the five counts sum to `total`; `results` is `[{keepSlug, removeSlug, status, reason?}]`. |
| `error` | `{ error }` |

A regretted batch is ONE change in Health › Recent changes, undone all at once. Every Health write saves a copy of each file first, so it can be undone from Health › Recent changes for 30 days, on the computer that made it, while none of its pages has changed since. See [ai-health.md § How to actually undo a Health fix](ai-health.md#how-to-actually-undo-a-health-fix). The Backup routes still have no revert or discard endpoint.

---

## POST /api/health/:domain/fix — `semanticDupe` variant

The existing `/fix` endpoint accepts a new pseudo-type `semanticDupe` in v2.4.5. DESTRUCTIVE: merges two pages, rewrites every link to the removed slug across the domain, then deletes the removed file.

**Request body**

```json
{
  "type": "semanticDupe",
  "issue": {
    "keepSlug": "email",
    "keepFolder": "concepts",
    "removeSlug": "e-mail",
    "removeFolder": "concepts"
  },
  "basis": "<the basis from the preview>"
}
```

**Response** `200 OK`

```json
{ "ok": true, "fixed": 1, "total": 1 }
```

**The merge gate.** This route requires a comparison of the pages as they are now, and the caller must send its `basis` (`MERGE_BASIS_CLIENT_REQUIRED` is `true`: the app's review desk sends it on every merge). Refused with `409 {error, code, fixed: 0}`, deleting nothing: `MERGE_BASIS_MISSING` (no basis and no matching comparison) and `MERGE_BASIS_STALE` (a basis that does not match: either page changed, even far below its opening, or it was for the other direction). Compare again and use the new basis. The check runs under the file lock. An invalid pair or a page already gone has no basis and keeps the answers below. During the landing of the view that sends it, a merge with no `basis` still passes if this server issued that same basis in a preview (`MERGE_BASIS_CLIENT_REQUIRED` in `src/routes/health.js`).

`merge-batch` takes no basis: nobody previews a batch, and its own server rule requires a spelling variant and a remembered high-confidence answer about the openings on disk now. The MCP's `fix_wiki_issue` keeps its session preview, now bound to the direction and text that preview returned (`reason: "preview-stale"`).

`fixed: 0` indicates a defence rejected the request (slug regex, same-slug-same-folder, summary folder, missing file). No error status is returned — it is a silent no-op. Two refusals carry a `reason` and leave both pages untouched, here and on the `crossFolderDupes` and `hyphenVariants` fixes: `merge-would-lose-text` (a line of either page would be missing from the merged text) and `merge-same-file` (both names reach one file, so a delete would remove the only copy).

**Defences applied (all return `fixed: 0` on failure):**
- `keepSlug` and `removeSlug` must pass `isMergeableSlug` (nothing that can leave the folder or that a wikilink cannot carry).
- `keepFolder` and `removeFolder` must be `entities` or `concepts` (never `summaries`).
- Both files must exist on disk.
- The pair must not be `{same slug, same folder}`.

**`fix-all` is a no-op for `semanticDupe`** — per-pair only, deliberately.

---

### Recent changes and Undo (`/api/health/:domain/changes`)

Before a Health action writes, `src/brain/health-undo.js` copies every file it will change, outside `domains/`, never backed up. A copy that cannot be saved stops the action.

| Route | What it does |
|---|---|
| `GET /api/health/:domain/changes` | `{ ok, changes, keepDays: 30, thisComputerOnly: true }`. Each change: `{ id, at, kind, title, status: 'ready'\|'undone'\|'stuck', pages, pageList, deleted, index, interrupted? }`, newest first, last 30 days. Read-only. |
| `GET /api/health/:domain/changes/:id` | Can it be undone now? `{ ok, change, conflicts: [{page, why, laterChange?}], message? }`. Read-only. |
| `POST /api/health/:domain/changes/:id/undo` | Puts every file back exactly, or none. `409 { code: 'undo-conflict', conflicts }` when any file changed since; `404` for an unknown or expired change; `400` on a read-only copy. Takes the domain's write lock. |

`GET /api/health/:domain` also returns `recentChanges` (how many the list shows). Every write route's reply gains `undo: { id, title, pages, … }` when it changed files. There is no undo over the MCP.

## Backup endpoints (`/api/sync`)

Mounted at `/api/sync/` (`src/routes/sync.js`). Thirteen routes, and **that is the whole
surface** — there is deliberately no revert, discard or history endpoint. Every mutating
route sits behind `guardConcurrent`, so a wiki write in flight yields a `409`
`conflictResponse` rather than letting a git command race it.

**The reads never write** (Backup fix round). `GET /status`, `/pending` and `/remote-status`
run their git reads with `--no-optional-locks`, and the one work-tree diff they make
(`git diff … HEAD`) runs against a temporary **copy** of the index (`GIT_INDEX_FILE`):
measured on git 2.48.1, porcelain `git diff` rewrites the index under `index.lock` when a
file is stat-dirty and `--no-optional-locks` does not stop it, so a page's read used to
make a Back up now pressed at that moment fail `sync-index-locked`. `/remote-status`'s fetch
still writes the remote-tracking ref (`origin/main`); nothing else is written.

| Route | Guarded | Writes the work tree? |
|---|---|---|
| `GET /status` | no | no (never the index either) |
| `GET /remote-status` | no | no (network; 5-minute server-side TTL cache; the fetch updates `origin/main` only) |
| `GET /backup-report` | no | no (local; walks the folder, so it is not part of `/status`) |
| `GET /pending` (phase 5) | no | no (local git reads only; never fetches, never the index) |
| `POST /preflight` | yes | **no — measures only** |
| `POST /set-aside-foreign` (Backup fix round) | yes, and inside the Backup job's gate | no — renames the OTHER install's `.knowledge-git` beside the knowledge folder; never deletes |
| `POST /setup` | yes | depends on `mode`; see below |
| `POST /push` | yes | commits + pushes |
| `POST /pull` | yes | merges (`-X theirs`) |
| `POST /sync` | yes | pull then push |
| `DELETE /disconnect` | yes | no — removes this install's credential file (and, unless the git dir was adopted, its back up history folder) |
| `POST /token` (v3.99.2) | yes | no — replaces the token only, after GitHub accepts it |
| `GET /job` | no | no |

**Every failure answers `{error, detail?, code?}`** (v3.99.2, `describeSyncError()` in
`src/brain/sync.js`): `error` a plain sentence, `detail` git's text with credentials
stripped and the home folder shown as `~`, `code` one of the `sync-*` codes in the
[error catalogue](errors.md#backup) (`sync-token-rejected`, `sync-token-no-access`,
`sync-repo-not-found`, `sync-offline`, `sync-remote-ahead`, `sync-merge-conflict`,
`sync-busy-retry`, `sync-held-back-collision`, `sync-nested-repo`, `sync-git-missing`,
`sync-index-locked` (v4.1.2: git left `.knowledge-git/index.lock` behind; never removed
automatically), or `sync-failed` for a failure it does not recognise).

**v4.1.2 (argv-only git, the folder guard).** Every git command runs through `execFile`
with an argument array; nothing reaches a shell, so a folder, URL or token is always one
argument whatever it contains. `POST /push`, `/pull` and `/sync` refuse with code
**`folder-changed`** (`{error, code, details: {field: "domainsPath", syncedFolder?}}`), before anything is
sent or received, when the knowledge folder is not the one this install backs up (recorded
in the Backup repository's own git config as `curator.workTree`, read with `--local` and
compared exactly: no trim; only `..`, a trailing separator, links and, on Windows, letter
case are folded; a repository with no record yet is checked by what it tracks). With a
record, the sentence names that folder (`syncedFolder`) and says to set it back in Settings
(the folder routes accept exactly that folder while connected), or to Disconnect and connect
again; when that recorded folder is gone or a link now stands at it (`details.syncedFolderGone`,
v4.2.1), it says so and names only making it available or Disconnect. With no record, it names
no folder and says Settings accepts one that still holds every file Backup backs up (v4.2.1; the
record is written only by a backup that got past the deletion guard). Before, an unrecognised failure
answered with git's own text, home path and all. `GET /remote-status` is polled in the
background, so it carries `remoteError` (the sentence) and `remoteErrorCode`, and never
a `detail`.

`GET /remote-status` answers `{configured, remoteChecked, behindFiles, behindCommits,
files, checkedAt, remoteError, remoteErrorCode, byDomain, cached}`: `files` is the first 20
incoming paths; **`byDomain`** (phase 5, additive) counts the incoming files per top folder
from the FULL list, not the preview (read with `-z`, so a folder name git would quote is
counted under its own name). **Every** incoming file is counted, a credential-shaped name
included — it arrives with the pull — so the domains add up to `behindFiles` (Backup fix
round; before, `byDomain` left such a name out while `behindFiles` counted it). A failed
check is `behindFiles: null` and `byDomain: {}` — never 0.

### GET /api/sync/status

Cheap enough to sit on the 60-second badge path: a handful of local `git` calls
(no subprocess beyond git, no network).

```json
{
  "configured": true,
  "changesCount": 33,
  "uncommittedCount": 30,
  "unpushedCommits": 1,
  "lastSync": "2026-08-31T12:02:11.000Z",
  "repoUrl": "https://github.com/you/your-brain.git",
  "splitSyncRepo": false,
  "adoptedSyncRepo": false,
  "workTree": "/Users/you/Knowledge",
  "workTreeShown": "~/Knowledge",
  "heldBack": 0
}
```

Unconfigured installs get `{"configured": false}`; a failure gets
`{"configured": true, "error": "…"}`. `repoUrl` always has the token stripped.

- `changesCount` — files whose current version has not reached GitHub: the union of
  uncommitted files and the files of any commits made here that `origin/main` (as last
  fetched — this path never fetches) does not have, **less the files Backup never sends**
  (Backup fix round: a credential-shaped name, an Obsidian plugin settings file holding a
  key — the staging guard's own test). This is the number the rail badge and the Backup
  page show, and it equals `GET /pending`'s `up.total`.
- `heldBack` — (Backup fix round, appended last) how many changed files Backup never sends,
  and so are not in `changesCount`; a number, never a name. The page says it on the Up row.
- `uncommittedCount` — of `changesCount`, the files that are uncommitted (not yet in a
  local commit at all).
- `unpushedCommits` — commits made here that `origin/main` does not have; `null` when
  there is no `origin/main` yet (never backed up).
- `lastSync` — **v3.72.1.** An ISO timestamp, or `null`. This is the time this install
  last **recorded** a successful exchange with GitHub — a push that reached it, a pull,
  or a connect that completed — not the newest commit's date. It used to be read from
  `git log`'s commit date, which was wrong after a fast-forward pull (that is the OTHER
  computer's commit time) or a failed push (a commit that never reached GitHub). `null`
  means no back up has been recorded yet; an install connected before v3.72.1 shows `null`
  until its next back up and is never back-filled from a commit date.

**`splitSyncRepo` and `adoptedSyncRepo` are new in v3.32.0** and are additive — every
field above them keeps its name, type and meaning.

- `adoptedSyncRepo` — this install is driving a backup repository it **adopted** rather
  than one it created (see `POST /setup` below).
- `splitSyncRepo` — a *second* backup repository exists beside the knowledge folder and this
  install is not using it, i.e. two independent histories over one set of files. It is
  deliberately only two `existsSync` calls: it reports **that a foreign repo is
  present**, *not* that it points at the same remote, because confirming the remote
  needs a subprocess and this field is on the badge's hot path. The split is **not**
  self-healed — the Backup view renders the two-click remedy (Disconnect, then Connect)
  instead, because silently switching a working install onto a different repository
  would orphan its commits.

**`workTree` and `workTreeShown` are new with the Backup page on the kit (phase 5)** and
additive, appended after every earlier field. `workTree` is the folder this backup is
bound to, exactly as recorded in the Backup repository's own git config
(`curator.workTree`, read with `--local`); `workTreeShown` is the same path with the home
folder written `~`, for the screen (the Backup page's Pro **Connection** tab). Both are
`null` when nothing is recorded yet (an install connected before v4.1.2 until its next
back up, or a connection that has never backed up) or the record cannot be read; never a guess.

The **path** of an adopted git dir is not returned here. It is returned exactly once, by
`POST /setup`'s adopt branch.

### GET /api/sync/pending

**Phase 5 (the Backup page's Pro Changes tab).** What the next back up sends (`up`) and
brings in (`down`), by domain and by file. LOCAL and read-only: git reads only, argv-only
through `git()` with `--no-optional-locks` (`diff`, `ls-files`, `rev-parse`, `rev-list`,
`merge-base`; the work-tree diff against a temporary copy of the index), never a fetch
and never a write — it does not touch the work tree, a ref, the index (not even git's
stat-cache refresh, so it never holds `index.lock`) or the repository config. Not connected: **`409 {error, code: "sync-not-configured"}`**; a
failure: `500 {error, detail?, code?}` like every route here.

```json
{
  "configured": true,
  "cap": 200,
  "up": {
    "total": 22,
    "byDomain": { "articles": 14, "work": 6, "lectures": 2 },
    "files": [{ "path": "articles/wiki/concepts/retry-storm.md", "change": "changed", "committed": false, "domain": "articles" }],
    "truncated": false
  },
  "down": {
    "total": 3, "commits": 1,
    "byDomain": { "work": 3 },
    "files": [{ "path": "work/wiki/concepts/from-studio.md", "change": "new", "domain": "work" }],
    "truncated": false,
    "unnamed": 0
  },
  "heldBack": 0
}
```

`up` also carries `heldBack` (the same number as the top-level field).

- `up` — `GET /status`'s three sets (uncommitted files, untracked files one by one, and the
  files of commits `origin/main` does not have, or every tracked file before the first
  push), each with its `change` (`new` · `changed` · `deleted` · `renamed`; a rename names
  its new path, as `--name-only` does) and `committed` (`true` for a file only in a commit
  not yet pushed). `up.total` equals `GET /status`'s `changesCount`: one rule
  (`makeHeldUp`) for both.
- `down` — `HEAD..origin/main` **as last fetched**: this route never fetches, so it is
  current after `GET /remote-status` (or a push or pull) has updated `origin/main`.
  `down.total` is `null`, never 0, when there is no `origin/main` to compare with yet.
- `domain` — the path's top folder (a domain); `""` for a file at the top of the knowledge
  folder. Every path is relative to the knowledge folder; one that is absolute, has an
  empty, `.` or `..` segment, or resolves outside the folder is dropped.
- **The hygiene filter.** Up: a credential-shaped name (`isCredentialPath`, the staging
  guard's own test) and an Obsidian plugin settings file that holds a key are never
  listed and never counted — Backup does not send them; `heldBack` is how many there were,
  a number, never a name. Down: a credential-shaped name on GitHub DOES arrive with the
  next pull, so it is counted in `total` and `byDomain` (as `/remote-status` counts it)
  and only its name is withheld: `down.unnamed` is how many.
- **The cap.** Each `files` list holds at most `cap` (200) entries, in path order;
  `truncated` is `true` when the cap cut the list, and `total` and `byDomain` are always
  the true counts (`files.length + unnamed === total` when it is `false`).

### GET /api/sync/backup-report

What is and is not in the backup, with no network and no write. Unconfigured: `{ "configured": false }`. Otherwise `nestedRepos` and `brokenLinks` (arrays of paths), `credentialsLeftOut`, `credentialsInRepo`, `rawSources`, `obsidianFiles` and `ownRules` (each `{ count, files }`, at most 25 names), `housekeepingCount`, `backedUpFiles`, and `nonDomain` (`[{ name, files, isFolder }]`; `name` is `null` for loose files at the top). It reports names only, never a value. `POST /preflight` returns the same shape as `backup` (or `null`), and `POST /push`, `/pull` and `/setup` return it as `backup` beside `partial`, `warning`, `repairedLinks` and `heldBack`.

### POST /api/sync/preflight

**v3.32.0.** Measure what connecting would do, before anything is written. This is the
endpoint that exists because a refusal which leaves only the destructive path open is
worse than no refusal.

**Request** — `{ "repoUrl": "…", "token": "…" }`. Both required; a missing one is a
`400`. **v4.1.2:** both are checked by field before anything is written: `400
{ok: false, error, code, details: {field}}` with `code` **`invalid-repo-url`** (not an
`https://` address, `git@github.com:owner/repo` or `file://`; spaces or control
characters) or **`invalid-token`** (not a shape GitHub issues). A trailing slash and a
pasted GitHub page address (`…/owner/repo/tree/main`) are reduced to the repository.
`/setup` applies the same check. It is a `POST` rather than a `GET` **because it carries a PAT**, which has no
business in a URL.

**Response** `200 OK`

```json
{
  "ok": true,
  "remoteHasMain": true,
  "localHasContent": true,
  "overwriteCount": 4,
  "overwriteSample": ["articles/wiki/index.md", "articles/state/main/…/current.md"],
  "createCount": 812,
  "foreignSyncRepo": { "originUrl": "https://github.com/you/your-brain.git", "repoUrl": "https://github.com/you/your-brain", "folder": "~/the-curator/.knowledge-git", "matchesRequestedRepo": true },
  "recommendedMode": "adopt"
}
```

| Field | Meaning |
|---|---|
| `remoteHasMain` | The repository has a `main` branch. `false` means empty — not an error |
| `localHasContent` | The knowledge folder holds at least one domain |
| `overwriteCount` / `overwriteSample` | Files that exist **on both sides with different content**, i.e. what a checkout would replace, and (v4.1.2) any local file, link or folder **in the way** of the repository's (a file `alpha` where the repository has `alpha/…`), listed by its local path. Sample is the first 10, sorted |
| `createCount` | Files the checkout would merely create |
| `foreignSyncRepo` | Another install's backup repository governing this same folder, or `null`. `originUrl` has credentials stripped; `repoUrl` (Backup fix round) is that address as the connect form takes it — no credential, no `.git`, `null` when unreadable — for **Use that repository instead**; `folder` is where that connection lives, `~`-relative, display only |
| `recommendedMode` | `adopt` \| `push` \| `merge` \| `pull` — a **UI hint**. Note `adopt` is *not* a valid `mode` for `POST /setup`; adoption is detected there, not requested |

**It writes nothing outside a temporary directory.** The remote is fetched into a
throwaway probe git dir under `os.tmpdir()`, and the comparison runs against a scratch
index (`GIT_INDEX_FILE`) — the work tree is read and never written, and is fingerprinted
and asserted unchanged by the suite. `getSyncGitDir()` is deliberately **not** created,
so a previewed-then-cancelled connect leaves `isConfigured()` false.

**Disclosed cost:** the fetch is a real network round trip that downloads the remote's
objects into that tempdir and then discards them, so a connect that proceeds pays the
download twice.

`500` `{ok: false, error}` on failure.

### POST /api/sync/set-aside-foreign

Backup fix round, Amendment 1: the way out of `foreign-sync-repo` that does not adopt.
**Renames** the other install's connection, `<parent of the knowledge folder>/.knowledge-git`,
to `.knowledge-git-set-aside-<YYYY-MM-DD>` (then `-2`, `-3`… if taken) in the same folder.
**Never deletes**, never touches the knowledge folder, runs git only to read the old
`origin` (argv-only). Afterwards it re-checks: the old name gone, the new one a whole git
dir, and no foreign repository detected.

**Request** — `{ folder }`, **required**: the folder the confirm named, as shown
(`~`-relative) or absolute. No body, no `folder`, an empty or a non-string one:
**`400 {error, code: "set-aside-folder-missing"}`**, nothing moved. A folder that is not the
one found now is refused `set-aside-changed`.

**One at a time.** The rename runs inside the Backup job's one-at-a-time gate
(`runSyncJob(…, {record: false})`: it holds the gate but never replaces the last back up
run's record). A back up, a connect or a second set-aside while it runs is refused
`sync_running`; two presses at once move the folder once.

**Response** — `{ ok: true, already: false, from, to, toName, originUrl, undo }` (`from`/`to`
`~`-relative; `undo` the sentence the page shows). A second press after the folder has gone:
`{ ok: true, already: true, from, to, toName, undo }` naming the newest set-aside copy (or nulls).

A folder that vanishes between the checks and the rename (`ENOENT`) answers `already: true`,
never an error.

**Refusals** — `409 {error, code, details}`, nothing moved: `set-aside-connected` (this install is
connected), `sync_running` (a backup job, or another set-aside, is running), `set-aside-busy` (ANY
`*.lock` file anywhere under that folder — `index.lock`, `refs/heads/<b>.lock`,
`refs/remotes/origin/HEAD.lock`, `objects/maintenance.lock`, … — or `gc.pid`, listed in
`details.locks`; or a folder under it that cannot be read, `details.unreadable` — it cannot tell; or a walk past 20,000 entries; or a domain's write lock held by a live PID), `set-aside-not-a-folder`
(a link or a file), `set-aside-not-a-connection`, `set-aside-not-contained` (never this
install's own git dir), `set-aside-changed`, `set-aside-target-link` (the new name is taken by
a link, even a dangling one: never renamed onto), `set-aside-failed` (the system refused the
rename; `details.errno`), `set-aside-nothing`, `set-aside-no-name`, `set-aside-unverified`
(renamed, but the re-check disagreed). `400 set-aside-folder-missing` as above. Also `409` from
the concurrent-write guard while a page write is in flight. Tests: `scripts/test-sync-set-aside.js`.

### POST /api/sync/setup

**Request** — `{ repoUrl, token, mode, confirmOverwrite? }`.

`mode` is one of **`push`**, **`merge`**, **`pull`**. Anything else is refused with
`invalid-mode`.

| `mode` | What it does to the folder on this computer |
|---|---|
| `push` | **Nothing.** Commits and pushes the folder up. Refuses with `remote-not-empty` if the repository already holds a wiki |
| `merge` (v3.32.0) | **Commits the local folder FIRST**, then merges the remote in with `--allow-unrelated-histories -X ours`. That ordering is the entire recoverability property: the pre-merge bytes stay reachable from the merge commit's first parent |
| `pull` | **Replaces** files that differ. See the confirmation gate below |

**`confirmOverwrite` gates the only destructive path**, and is compared with strict
`=== true` at both gates — never coerced, because `Boolean('false')` is `true`. Omit it
and `pull` refuses with `pull-would-overwrite`, carrying the count and the file list.
The consequence is deliberate: a curl script, or any older client that does not
send the field, **cannot** reach the overwriting path (this protected the pre-redesign
shell at `/old` too, before that shell was deleted in v3.41.0).

There are **two** distinct `pull-would-overwrite` refusals, tagged by
`details.source`: `measured` (the preflight assessment said so) and `checkout-refused`
(git itself refused the checkout). Before v3.32.0 the second of those was swallowed by
the catch-ladder and escalated to `git reset --hard` — the defect that destroyed a
morning's working state. There is now **no silent escalation**: only
`confirmOverwrite === true` reaches the reset.

**Repo adoption.** Before doing anything, `setup()` looks for a sibling backup repository
at `dirname(domainsDir)/.knowledge-git` — the layout a pre-app install necessarily has,
because in repo mode the user-data dir *is* the checkout. If one is there:

- **Same remote** → it is **adopted**. The path is stored as `gitDir` in
  `.sync-config.json` (the field is *omitted*, not null, when there is no adoption, so a
  non-adopted config is byte-identical to pre-v3.32.0), its `config` file is chmod'd to
  `0600`, and **not one byte of the work tree is written** — no checkout, no reset, no
  merge. Response carries `{adopted: true, gitDir}`.
- **Different remote** → refused by name with `foreign-sync-repo`, rather than creating
  two independent histories over one folder. `details`: `otherOriginUrl` (sanitised),
  `otherRepoUrl` (connectable, no credential, or `null`) and `otherFolder` (`~`-relative).
  The two ways on are `POST /setup` with `otherRepoUrl` (adopts) or
  `POST /set-aside-foreign` below.

The candidate path is deliberately **singular**. A relocated `domainsPath` is not
covered — stated as a limit rather than papered over with a directory walk. And
`disconnect` never deletes an adopted git dir; it removes only this install's own
credential file.

**Refusals** are `409` with a `code` and a `details` object:
`invalid-mode`, `foreign-sync-repo`, `remote-not-empty`, `remote-empty`,
`pull-would-overwrite`, and (v4.1.2) **`already-connected`**: `POST /setup` on an install
that is already connected refuses rather than re-pointing it at another repository
(Disconnect first; Setup › GitHub access changes only the token).

**A connect that does not finish leaves the install as it found it (v4.1.2).** Whatever
stops it (a refused push, a rejected token, an unreachable host, a refusal above): a backup
git dir THIS call created is removed; one that already existed keeps everything and only
its `origin` address is put back (none at all if the install was not connected, so no
token stays behind); the `.gitignore` it wrote into the folder is taken back out. The
git config is chmod `0600` as soon as it holds a token. **Second computer:** after a
refused `push` (`remote-not-empty`), `merge` and `pull` work; a commit an unfinished
connect from an earlier version left behind is kept on its own branch
`curator-before-connect-<stamp>` (never pushed), and untracked files identical to the
remote's no longer block a `pull`. A repository created by `/setup` pins
`core.autocrlf=false`; an existing one is not changed.

> **A policy that applies to every one of these strings:** they name an **action and a
> screen**, never a button label. Naming *"Merge — keep both"* would have reproduced the
> v3.32.0 defect on `/old` (which, through v3.40.0, was frozen and had no merge control;
> that shell was deleted in v3.41.0).

### POST /api/sync/push · /pull · /sync · DELETE /disconnect

Unchanged behaviour, except the v4.1.2 `folder-changed` refusal above. `pull()` resolves with `git pull --no-rebase -X theirs` — the
steady-state rule, where origin is shared truth and this computer is expected to have
pushed already. That is **not** the same as `merge`'s `-X ours` on a first connect,
where the local side has by construction never been pushed anywhere, so preferring
origin would prefer a revision that provably lacks the user's newest work.
`pull()` was not touched by v3.32.0.

**One back up at a time (v3.89.2).** `/push`, `/pull`, `/sync`, `/setup` and `/disconnect`
run through a single-flight gate (`src/brain/sync-job.js`). A second start while one runs
is refused with **409** `{error, code: "sync_running", running: {id, kind, startedAt}}` —
never queued and never run beside the first (two concurrent backs up race each other's refs,
and the loser used to report "Another back up check was running at the same time"). A
request whose client goes away mid-sync is not cancelled: the server finishes it.

**Cloud records (v4.25.0).** When there is something to report about saves from the person's own server, `POST /pull` includes a top-level `cloud` object and `POST /sync` (which answers `{ pullResult, pushResult }`) includes it at `pullResult.cloud` (`afterMerge` in `src/brain/cloud-backup.js`): `took` (saves fetched from the server, including any already on disk), `unmade` (fetched saves not made yet), `more` (boolean, whether more saves remain), `held` (`null`, or `{ by, since, count, last }` when another computer holds waiting saves), `made` (array of `{ n, tool, domain, project, leftOut }`), `left` (array of `{ n, why }` for saves kept whole: those that could not be made, those whose pages were deleted before GitHub had them, and those taken back with Undo), `waits` (array of `{ n, why }` for saves waiting for a later press), `dropped` (handoffs skipped by the keep-only-latest setting), and `stopped` (`null`, or the reason code that stopped the press, with `where` beside it when a specific file or folder caused it). `cloud` is omitted when there is nothing to report: nothing taken, made, left, waiting, dropped or held, nothing more to come, and `stopped` would be `null`.

### POST /api/sync/token

**v3.99.2.** Replace the GitHub token of a **connected** Backup without disconnecting
(`replaceToken()` in `src/brain/sync.js`). Before this the only route was Disconnect,
which deletes this install's back up history folder.

**Request** — `{ "token": "<new token>" }`. A `POST`, so the cross-origin guard applies,
and the token travels in the body, never in a URL. Behind `guardConcurrent` and the
single-flight back up gate (`409 sync_running` while a backup runs).

**What it does.**
1. Checks the token's shape (`[A-Za-z0-9_-]{20,255}`), refusing anything else before it
   can reach a git argument.
2. **Checks the token, writing nothing.** On **github.com** (an `https://github.com/owner/repo`
   or `git@github.com:owner/repo` address): one `GET /repos/{owner}/{repo}` on the GitHub
   API (token in the `Authorization` header only, redirects refused, 30-second timeout),
   and the token must have `permissions.push === true`: Backup pushes, so a token that can
   only read is refused (`sync-new-token-read-only`). For **any other host** (and
   `file://`): `git ls-remote --heads` against the configured repository with the new
   address (`GIT_TERMINAL_PROMPT=0`, 30-second timeout), which proves only that the token
   can **read**; a token that cannot write passes it there, and the next push fails with
   `sync-token-no-access`.
3. Only when the check passes, rewrites both places the token lives, together: the Backup git
   dir's `origin` address (`config` chmod `0600`) and `.sync-config.json`'s `token`
   (every other key kept, atomic, `0600`). If the second write fails, the first is put
   back (the old address, or no `origin` if there was none). An adopted git dir keeps its
   `gitDir`.

**Known limit (unmeasured).** For a fine-grained token, GitHub's `permissions` field may
reflect the **user's** role on the repository rather than the token's own Contents scope,
so a Contents: Read token held by a user with Write could pass the github.com check.

**Response** `200 OK` — `{ success: true, replaced: true, repoUrl, …status }`, where
`repoUrl` has no token and the rest is `GET /status`'s payload. The token is in no
response, no error and no log line.

**Refusals** — `{error, code[, detail]}` (sentences: `REPLACE_TOKEN_MESSAGES` in
`src/brain/sync.js`, published in the [error catalogue](errors.md)). On every one of them
**except `sync-token-save-partial`** both places are byte-identical to before:

| Status | `code` | When |
|---|---|---|
| 400 | `sync-token-missing` | No `token`, or only whitespace |
| 400 | `sync-token-invalid` | Not token-shaped |
| 400 | `sync-config-unreadable` | `.sync-config.json` unreadable or has no `repoUrl` |
| 400 | `sync-new-token-rejected` | GitHub refused the token (API 401, or git's authentication failure) |
| 400 | `sync-new-token-no-access` | Token valid, repository not visible to it (404) |
| 400 | `sync-new-token-org-blocked` | github.com only: a 403 that is not a rate limit, e.g. the organisation requires single sign-on authorisation or an owner must approve a fine-grained token |
| 400 | `sync-new-token-read-only` | github.com only: GitHub accepted it but `permissions.push` is not `true` |
| 400 | `sync-token-check-rate-limited` | github.com only: 429, or a 403 with `x-ratelimit-remaining: 0` or "rate limit" |
| 400 | `sync-token-check-offline` | GitHub unreachable |
| 400 | `sync-token-check-redirected` | github.com only: GitHub redirected the check to another host, gave no usable address, or redirected more than 3 times; the token is never sent to another host (a redirect within api.github.com, as for a renamed repository, is followed) |
| 400 | `sync-token-check-failed` | Any other check failure; GitHub's answer or git's text is in `detail` |
| 400 | `sync-token-save-failed` | The check passed, a write failed; any partial write was undone (the git address put back), so nothing changed; `detail` says why |
| 400 | `sync-token-save-partial` | The check passed, the git address was rewritten, the settings file could not be, **and** putting the old address back failed too. The one refusal after which the two places may differ; `detail` carries both errors. Use Replace token again with the same token |
| 409 | `sync-not-configured` | Backup is not connected on this install |
| 409 | `sync_running` / write conflict | A back up or a wiki write is running |

Anything unexpected is **500** with `describeSyncError`'s body.

### GET /api/sync/job

`{running, last, phone}` (v4.22.0). A job has `steps: [{ id, state: "doing"|"done"|"failed", startedAt, finishedAt, n?, of? }]` (ids `look · ask · in · join · send`; only steps that began, at most one `doing`; `auto: true` on an automatic backup). `phone` is the job that renews the phone's copy (`kind: "phone"`, steps `phone (n of domains) · phone-send`, `result` or `line` + `code`), process memory only. A backup's result holds `phoneStarted: true` in place of the old `cloudIndex`. `running` is the running job (`{id, kind, startedAt}`) or `null`, and the last
finished one (`{id, kind, startedAt, finishedAt, state: "done"|"failed", result?, error?}`,
where `result` is what the POST returned) or `null`. Process-local and instant; no git
call. The Backup page reads it on entry and polls it while it follows a run it did not
start (a reload mid-sync, the Context page's Backup button), so the run and its result show
whatever page the user was on when it started.

---

## Shared Brain endpoints (`v3.0.0-beta+`)

Mounted at `/api/sharedbrain/`. All routes except `/feature-flag`, `/enable-flag` and `GET /list` require `sharedBrainEnabled: true` in `.curator-config.json`; otherwise they return **404** with `error: "Shared Brain is not enabled..."`. The flag is `false` by default for v2.x-installed users; flipping it requires an explicit POST to `/enable-flag` or clicking the "Enable Shared Brain (beta)" button in the **Shared Brain** view, reached since v3.64.0 from the SHARED BRAIN section of any domain's page rather than from a rail entry of its own (through v3.40.0 it lived in Settings in the pre-redesign `/old` frontend, where it had moved from the Backup tab in v3.0.2; that frontend was deleted in v3.41.0).

Endpoints marked **SSE** stream `text/event-stream` progress events (`{type, message, ...meta}`) ending in `{type: "done", result: {...}}` or `{type: "error", message}`.

### Feature flag

| Path | Description |
|---|---|
| `GET /api/sharedbrain/feature-flag` | `{enabled: boolean}`. Unauthenticated, ungated. |
| `POST /api/sharedbrain/enable-flag` | Flips the flag to `true`. Idempotent. |

### Connection management

| Path | Description |
|---|---|
| `GET /api/sharedbrain/list` | `{enabled, connections: [...]}` with tokens masked. v4.19.0: with the flag off it answers `200 {enabled: false, connections: []}`, because Home reads it on every load. v3.43.0+: each connection also carries an explicit boolean `has_admin_token` — true exactly for the connections `/admin-token/rotate` will not refuse with `no_admin_token`. It exists because `admin_token` is MASKED in this listing, and a client deciding whether to offer the admin affordances must not have to reason about how a credential happens to be redacted. v3.0.4+: each connection carries an additive `pending_pages` count — pages changed since `last_push_at` (∪ `pending_retry`, minus `permanent_skip`) across its contributing domains; cheap mtime scan only. Read-only connections always report 0. `pending_pages` and `pending_retry_pages` are each `null` (not `0`) when they could not be counted (an unreadable watermark or a domain scan that threw) — a client should read that as "unknown", never as "nothing pending". `pending_retry_pages` (**new in v3.72.1**, additive) is how many of `pending_pages` are automatic retries of a page that failed a previous push and still exists locally. It is read by the Shared Brain panel; the shell's Backup badge deliberately does NOT fold it in (`src/public/next/app.js`), and the navbar that once carried it went with the old shell in v3.41.0. `last_contribution_at` (**new in v3.72.1**) is set only once a push has actually sent a contribution — a push that finds nothing to send never moves it; a connection whose only recorded time predates v3.72.1 shows that older watermark instead, labelled as such by the client. **2026-12-02 (Team's brain):** the connections are counted in parallel, and each carries an additive `estimate` — the same local object `GET /api/sharedbrain/estimate?pages=<its pending_pages>` returns (model, `push` range, `resolve` per-difference price; no network, no LLM), or `null` when it could not be made.  |
| `GET /api/sharedbrain/estimate?pages=N` | **New in v4.7.0** (P5-D9), read-only and local: no network, no LLM call. `pages` is one whole number from 0 to 100,000 (the pending count the client already shows; absent means 0). Returns `{needsKey, model, modelLabel, free, costNote, push: {pages, perPageLow, perPageHigh, usdLow, usdHigh} \| null, assumption: {pushPage}}`. Each pushed page is one delta call priced through `priceUsageUsd` with `calls: 1` (tier-aware) at the stated low and high usage (`src/brain/sharedbrain-estimate.js`); Combine asks no model (v4.22.0), so it has no price. `push` is `null`, never `$0`, when the model's price is not published. 400 for any other `pages` — a sign, a fraction, an exponent, a repeated `pages`, `pages[]`, or a count above 100,000 (v4.7.0 fix round: never priced as something else); behind the feature-flag gate like every Shared Brain route. |
| `POST /api/sharedbrain/save` | Body: `{connection: {...}}`. Validated server-side. UUIDs assigned if missing. Rejects with 400 if `github_pat` looks like a masked display value (defense against round-trip overwrites). v3.0.4+: optional boolean `read_only` field (defaults `false`) — set by the wizard when the PAT verdict is valid-but-no-write-access; read-only connections may have zero `local_domains`. v3.0.5+: optional `admin_token` (single-line string 16-200 chars or null; masked-ellipsis values refused) and `data_handling_terms` (`contributor_retains` \| `organisational`, persisted for invite re-display). **v4.1.2 (audit B3), on an EXISTING id:** `fellow_id` is kept (a different one → 400 `sharedbrain-fellow-id-fixed`); an update that omits `admin_token` keeps the stored one; adding one to a connection that has none → 403 `no_admin_token` (an admin code is set only when a connection is created); a different one → 403 `admin_token_mismatch` (rotate changes it). The admin code is a check on this computer only; what a person can change on GitHub is decided by their own GitHub token's permissions. **v4.1.2 (B4):** a `label`/brain name must be a single line of at most 200 characters. |
| `DELETE /api/sharedbrain/:id` | Removes the connection from this computer. The remote shared repo is unaffected. **v4.1.2 (B8):** `409` (the write-conflict body) while THIS connection's push, pull, combine, revoke or token replace runs; an unrelated add does not block it. |
| `POST /api/sharedbrain/:id/unskip` | v3.0.4+. Body: `{pages?: string[]}` — clears the listed pages from `permanent_skip` (omit `pages` to clear all) and resets their `pending_retry` strike counters, so they're re-attempted on the next push. Paths not actually skipped are ignored. Returns `{ok, unskipped, permanent_skip}`. Local config change only; not SSE. |
| `GET /api/sharedbrain/:id/members` | v3.0.5+. Member directory: everyone who has ever contributed to this brain. Returns `{members: [{fellow_id, short_id, submissions, pages, page_updates, first_contributed_at, last_contributed_at, display_name}], self_fellow_id}`. Identity is storage-path-derived (same trust rule as combine); display names are informational. Reads every contribution payload — fine at group scale. Powers the revoke UI's fellow picker. `pages` (**meaning fixed in v3.72.1**) is the count of **distinct** page paths this fellow has ever sent a delta for — it used to sum every delta, over-counting a page touched by several submissions; that raw sum is now the separate `page_updates` field. `last_contributed_at` is the member's own app's clock, not a server- or GitHub-observed time — shown as "as reported". **2026-12-02:** `?cached=1` answers from a per-connection memory cache (nothing written) while the connection's `last_push_at`/`last_pull_at`/`last_synthesis_at`/`last_contribution_at` are the ones it was read under, adding `cached_at` (when GitHub was read); a push, pull or combine moves a timestamp, so the next cached read re-reads; a revoke or a Leave forgets the entry. **Fix round A:** an entry also expires after `MEMBERS_CACHE_TTL_MS` (10 minutes) — another member's send moves none of this computer's timestamps — and Team's brain asks again on every visit (the kept reading first, dated, then a background re-read); a reading older than that, or taken before this computer's own last send, never says "Nothing new to combine". `?surface=admin` is never answered from the cache, and a plain `GET` (no `cached`) reads storage every time, as before, and refreshes the entry. **v4.11.1 (V-3 a): the token verdict rides the same read.** For a GitHub-backed connection every answer (200, and the 502/500 refusals) also carries `token: {verdict, checked_at}` — `works` (v4.11.2: the read succeeded AND `GET /repos/:owner/:repo` — asked once in the same burst, kept with the cached entry, never on a cache hit — says `permissions.push: true`; before v4.11.2 it meant a record was read), `read-only` (v4.11.2: GitHub answers `permissions.push: false` — the token can read, not send), `inconclusive` (it succeeded but found none, so it cannot tell a working token from one that lost access; never shown as works), `rejected` (GitHub refused the token: 401/403, or the `github-token-rejected` code; v4.11.2: also a 404 / `github-not-found`, which is what a token sees for a private repository it lost access to), `unreachable` (the check could not run: offline, rate limit, a server error). `checked_at` is when GitHub was asked; a cached answer keeps the time of the read it came from, under the same 10-minute TTL. Nothing about the token itself is in it, and nothing is written. A local-folder connection's answer has no `token`. **v4.11.2 (audit A3):** a failed read (the 502 and 500 paths) FORGETS the connection's cached entry, so a later `?cached=1` re-reads instead of answering "works" from a reading older than the failure; the page never lets a verdict with an older `checked_at` replace a newer one. Team's brain draws it on This connection ("✓ GitHub token works · checked just now", "○ Can't check now"). **v4.11.2 fix round (audit M1, M2):** a `GET /repos` that GitHub declines for a RATE LIMIT (429, `x-ratelimit-remaining: 0`, or a 403 whose message names a rate limit, the secondary limit included) is `unreachable` ("Can't check now"), never `rejected` — the same reading as `POST /validate-pat`; the members stay cached, and a cached read asks the repository alone again until GitHub answers (a 401/403/404 refusal still forgets the entry). A **read-only member's** connection (`read_only: true`) never sends, so `permissions.push: false` reads `works` for it — no notice. |
| `POST /api/sharedbrain/:id/admin-token/rotate` | v3.0.5+. **v3.43.0 — PROOF OF POSSESSION IS NOW REQUIRED.** Body: `{admin_token}` — the connection's CURRENT `sbat_…` token, compared constant-time through the same gate the revoke route uses. On success it generates a fresh token, stores it (single audited credential write path) and returns it **once**: `{ok, admin_token, rotated}`. Three **403** shapes, each carrying a machine-readable `code` beside the prose `error`: `no_admin_token` (this connection stores none — it is a plain member's, and this route will never mint one), `admin_token_required` (no usable token in the body), `admin_token_mismatch` (a token was supplied and it is the wrong one). **Until v3.43.0 this route took NO body and authenticated nothing**, so any connection on the computer could mint an admin code — and with it read every `fellow_id` from `/:id/members` and pass `/:id/revoke`, letting a plain member GDPR-erase the group admin. The provisioning use this row used to describe ("used to provision pre-v3.0.5 connections") is therefore **gone and cannot come back**: nothing on this computer can tell a legacy admin from a member. **Since v4.1.2 there is no way to get one either:** re-running the brain-setup wizard for a brain this computer is connected to is refused by `connectionClash`, and `/save` never adds an admin code to an existing connection. A pre-v3.0.5 admin, or one who lost the token, manages members on GitHub (the repository's Settings › Collaborators), which is the real gate. |

### POST /api/sharedbrain/:id/token

**v3.99.2.** Replace the GitHub token (PAT) of one existing **GitHub-backed** connection,
in place (`replaceSharedBrainToken()` in `src/brain/sharedbrain-token.js`, the write
`replaceSharedBrainPat()` in `sharedbrain-config.js`). Before this there was no way:
joining the same brain again is refused while connected (`connectionClash`), and leaving
first mints a new `fellow_id`.

**Request** — `{ "token": "<new token>" }`. A `POST` behind the feature-flag gate and the
cross-origin guard (a foreign `Origin` is **403** before GitHub is asked); the token is in
the body, never a URL. `:id` must be a UUID (**400** `{error: "id must be a UUID"}`); an
unknown id is **404** `{error: "connection not found"}`. Refused with **409**
(`conflict: "write_in_progress"`, the write-registry body) while an app update or any wiki
write (add, push, pull, combine, revoke…) is running. From that check until it answers,
the replace is itself a registered write (`sharedbrain-token-replace` on `shared-<slug>`), so
an update, a restart, Backup or another token replace answers **409**; and `push`, `pull`,
`synthesize` and `revoke` on **this** connection answer **409** (the same body) until it ends,
so no action starts on the old token while the new one is being checked and saved.

**What it does.**
1. Refuses a connection that is not `storage_type: "github"`, an empty token and anything
   not token-shaped (`[A-Za-z0-9_-]{20,400}` after trimming, so a masked display value is
   refused).
2. **Checks the token, writing nothing:** one `GET /repos/{owner}/{repo}` against the
   connection's OWN repository (the same call `/validate-pat` makes), 30-second timeout.
3. **The answer must be a repository**: a `200` whose body is not a JSON object with a
   numeric `id` and an `owner/name` `full_name` (an HTML page, an empty object) is
   `sharedbrain-token-check-failed`, and nothing is saved. **The role rule.** A read-only
   member's connection (`read_only: true`) only Pulls, so a token GitHub accepts for
   reading is enough. Every other connection — a member,
   and an admin (combine and revoke write to the repository) — needs
   `permissions.push === true`; a read-only token is refused rather than saved.
4. Only then writes the token alone: the file is re-read at write time, and a connection
   that is gone, no longer GitHub-backed, or now names a different brain is refused.
   Atomic, `0600`. Unchanged: `id`, `fellow_id`, `admin_token` (the `sbat_…` credential),
   `read_only`, contributing domains, queues, every other connection. **It does not
   promote a read-only member**: a write token saved here keeps `read_only: true` (see
   `POST /:id/push` below for what such a member does instead).

**Response** `200 OK` — `{ ok: true, replaced: true, repo: "owner/name" }`. The token is in
no response, no error, no detail (an echo of it is replaced with `***`) and no log line.

**Refusals** — `{error, code[, detail]}`; `detail` is GitHub's own answer
(`GitHub GET repos/owner/name → 401: Bad credentials`), sanitised and capped at 600
characters. On every one of them `.sharedbrain-config.json` is byte-identical to before.
The sentences are `SHAREDBRAIN_TOKEN_MESSAGES` (published in the
[error catalogue](errors.md#shared-brain-replacing-the-github-token)).

| Status | `code` | When |
|---|---|---|
| 400 | `sharedbrain-token-missing` | No `token`, or only whitespace (an unknown id is 404 first) |
| 400 | `sharedbrain-token-invalid` | Not token-shaped |
| 409 | `sharedbrain-token-not-github` | The brain is kept in a folder (`storage_type: "local"`) |
| 400 | `sharedbrain-new-token-rejected` | GitHub answered 401 |
| 400 | `sharedbrain-new-token-no-access` | GitHub answered 403 (not a rate limit) or 404; the sentence names the repository |
| 400 | `sharedbrain-new-token-read-only` | GitHub accepted it, `permissions.push` is not `true`, and the connection is not read-only |
| 503 | `sharedbrain-token-check-rate-limited` | 429, `x-ratelimit-remaining: 0`, or a 403 saying "rate limit" |
| 502 | `sharedbrain-token-check-offline` | GitHub could not be reached (network error, timeout) |
| 502 | `sharedbrain-token-check-failed` | Any other GitHub answer (e.g. 5xx), or a 200 that is not a repository (no numeric `id` and `owner/name` `full_name`) |
| 500 | `sharedbrain-token-check-failed` | An unexpected error in the handler (its message is never sent: it could carry the token) |
| 500 | `sharedbrain-token-save-failed` | GitHub accepted it, the write failed (atomic: the old file is still the file); `detail` says why |

**Known limit (unmeasured).** For a fine-grained token, GitHub's `permissions` field on
`GET /repos/{owner}/{repo}` may reflect the **user's** role on the repository rather than
the token's own Contents scope. If so, a Contents: Read token held by a user with Write
would pass the role rule, and the next Push would be refused by GitHub. This has not
been measured against GitHub.

### Push, pull, synthesize, revoke (SSE)

A push whose limits cut something from a fact or a list says so (v4.22.0): the result carries `cut: [string]`, one line per page, and the summary names the first three.


| Path | Description |
|---|---|
| `POST /api/sharedbrain/:id/push` | Body: `{local_domain?: string}`. With `local_domain` set, pushes just that domain; without it, pushes **every** domain in `connection.local_domains` sequentially (v3.0.2+ — previously only `local_domains[0]`). For each domain: finds pages changed since `last_push_at`, runs local-LLM Delta combine, uploads contribution payloads. Per-domain `ok:false` results are emitted as `error` events; a final `done` event carries an aggregate `message` + `results[]`. v3.0.4+: returns **400** for `read_only: true` connections, before GitHub is asked (no `code`). Since v3.99.2 its sentence gives the step that works: a token with Contents: Read and write, then **Open Shared Brain** and **Leave this Shared Brain** on the brain's card (the domain page's read-only copy strip has no Leave), then join again with the same invite, as a new member (new `fellow_id`); and it says a new token can't change read-only. It used to say "re-run the Join wizard", which `/save` refuses while connected (`connectionClash`); `read_only` is fixed at join and `/:id/token` keeps it. GitHub rate-limit pressure is emitted as a `warn` event in the stream. SSE. |
| `POST /api/sharedbrain/:id/pull` | Pulls the synthesised shared wiki into the local `domains/shared-<slug>/` read-only copy via the existing `writePage` pipeline. Registers in the write-registry and takes the read-only copy domain's `.write-lock` (v3.0.2+), so update/restart/sync/ingest return 409 while it runs. v3.0.3+: replace semantics — the union merge is bypassed for read-only copies and pages deleted from the shared wiki are pruned locally (result gains a `pruned` count; pruning is skipped when any page failed to process, to be safe). v3.0.4+: also reads `state.last-synthesis` and returns/persists `last_synthesis_at` (shown on the connection card), and surfaces rate-limit `warn` events. SSE. |
| `POST /api/sharedbrain/:id/synthesize` | Runs the combine pipeline locally (admin operation). Aggregates contributions since the last combine, applies merge rules 1-5 from the design doc (no model since v4.22.0; two facts that disagree are both shown with who sent each and when; the result counts `conflicts` and `facts_cut`), writes synthesised pages back to shared storage. A malformed contribution now degrades to a per-page warning (`pages_failed` in the result) instead of aborting the run (v3.0.2+). v3.0.4+: returns **400** for `read_only: true` connections (since v3.99.2 with the same way to contribute as the push refusal); the result gains an additive `conflict_pages: string[]` naming pages with unresolved-contradiction markers this run. Registers in the write-registry. SSE. |
| `POST /api/sharedbrain/:id/revoke` | Admin-only — GDPR Article 17. Body: `{admin_token, fellow_id, confirmation: "REVOKE-<fellow_id>"}`. Deletes the fellow's contributions + digest, scrubs Provenance-tainted shared pages (exact-token matching, v3.0.3), re-runs combine from scratch, appends to `state/revocations.jsonl`. v3.0.3+: writes a `state/revocation-in-progress` marker (ordinary combine refuses while it's active) and returns `ok:false, partial:true` with recovery guidance if the rebuild combine fails — re-running the revoke is idempotent and completes it. Admin-token comparison is constant-time. v3.0.5+: driven by the connection card's **Revoke a member…** panel (member picker + typed confirmation); the API contract is unchanged. SSE. |

### Invite-token utilities (no credentials)

| Path | Description |
|---|---|
| `POST /api/sharedbrain/parse-invite` | Body: `{token: "sbi_..."}`. Decodes and validates the invite code (no network calls). v4.1.2: a brain name that is not a single line of at most 200 characters is refused here ("Ask your admin for a new invite"), not at save; `generate-invite` refuses to mint one. |
| `POST /api/sharedbrain/generate-invite` | Body: `{repo, name, shared_domain, branch?, storage_type?, data_handling_terms?}`. **`storage_type` must be `"github"` or omitted** — since v3.6.1 the codec refuses to MINT (400) or PARSE any other value, because a non-GitHub brain cannot be joined by the invite flow at all (it works by accepting a repo invitation and creating a PAT). Previously such a token minted and parsed fine, and the member was only refused at save — after creating a real PAT. Encodes metadata into an `sbi_...` token (deterministic — same metadata reproduces the same token, which is how the card's "Show invite code" works). v3.0.5+: the response also carries a freshly generated `admin_token` for the admin wizard; it is NOT embedded in the invite code, is not persisted by this call, and should be ignored by non-wizard callers.  It never reads or writes a stored credential: the config file stays byte-identical over any number of calls (pinned, B-22, `test-sharedbrain-safety-v412.js` §8). |

### Live PAT validator (server-proxy)

| Path | Description |
|---|---|
| `POST /api/sharedbrain/validate-pat` | Body: `{repo: "owner/name", pat: "github_pat_..."}`. Curator backend makes one GitHub API call with the supplied PAT, returns `{valid, hasWriteAccess, repoFullName, isPrivate, defaultBranch, message}`. The PAT never leaves the user's computer via the browser. PAT length capped at 400 chars (DoS defense). v3.0.4+: a `valid: true, hasWriteAccess: false` verdict is no longer a dead end — the wizard lets the user continue as a read-only member (Join only: since v4.1.2 Create refuses a read-only token); 401/403/404 error copy explicitly points at the unaccepted-collaborator-invitation case. **v4.1.2 (B5/B7):** a shape check (`sharedbrain-pat-invalid`, `sharedbrain-pat-repo-invalid`), a 30-second timeout (`sharedbrain-pat-check-timeout`), offline (`sharedbrain-pat-check-offline`), a rate-limited 403 reported as such (`sharedbrain-pat-rate-limited`, not as a rejected token), `sharedbrain-pat-rejected`, `sharedbrain-pat-no-access`, `sharedbrain-pat-check-failed`; the token is never echoed or logged. Fetches through the `CURATOR_TEST_GITHUB_API` seam. |

---

## My Curator MCP endpoints (`/api/mcp`)

These back **Settings › Agents**. The routes in this table inspect the MCP server and the Claude
Desktop config; **none of them writes another application's file**, with one exception that lives in
its own section below — the [one-click install routes](#one-click-install-routes-apimcpinstall-v3850-windows-claude-desktop-v3860),
which add, update or remove only the `my-curator` entry. `CLAUDE_CONFIG_PATH` is a module constant in
`src/routes/mcp.js` with no override seam.

> **Retired wizard (v3.85.0; routes removed v4.1.2).** The three-step MCP setup wizard is gone from
> the app. `GET /api/mcp/claude-config` (the entry-only snippet) is no longer called by the app and is
> kept for compatibility. **`GET /api/mcp/claude-full-config` and `POST /api/mcp/write-config` were
> REMOVED in v4.1.2** (audit M7): still mounted with none of the install rules, the GET returned
> other servers' secrets from Claude Desktop's file and the POST rewrote that file with no Origin,
> plan token or preview. Both now answer the API's JSON 404. The one-click install routes are the only
> writer of another application's file.

The config entry these endpoints describe is always:

```json
{ "mcpServers": { "my-curator": { "command": "<process.execPath>",
                                  "args": ["<app>/mcp/server.js", "--domains-path", "<domainsDir>"] } } }
```

⚠️ **`--domains-path` governs MCP writes as well as reads only from v3.17.0.** Reads have honoured
it since v3.1.0 (`mcp/storage/local.js` ranks it second in its own resolver), but writes go through
`writePage`/`domainPath` in `src/brain/files.js`, which resolve via `getDomainsDir()` — and that
function had **no rung for the argument at all**. One MCP process could therefore resolve two
different trees: measured before the fix, `compile_to_wiki` returned `ok: true` with a
`summary_path`, wrote the page under one tree, wrote `.mcp-write-log.jsonl` under another (the
audit log goes through the read adapter), and a follow-up `get_node` on the path just returned
reported **not found** — a success report over a write the next call could not see.
`mcp/server.js` now calls `setCliDomainsDir(domainsPath)` before building the adapter, which
installs the argument into `getDomainsDir()` directly below the test seams and directly above the
stored setting — byte-for-byte where the read adapter already puts it. The web app never imports
that setter, so its own resolution is unchanged. See
[architecture.md § Precedence](architecture.md#precedence-getdomainsdir-srcbrainconfigjs).

| Path | Description |
|---|---|
| `GET /api/mcp/config` | Install status. `{ok, mcp_server_path, mcp_server_exists, mcp_server_name, domains_dir, domains_dir_exists, node_binary, claude_config_path, claude_config_exists, claude_config_parse_error, installed, stale}`. `ok` is `mcp_server_exists && domains_dir_exists`. `installed` is true when the config already has an `mcpServers["my-curator"]` entry; `stale` is true when that entry's `command`/`args` differ from what this install would generate (the usual cause is a moved knowledge folder). Both are forced `false` when `claude_config_parse_error` is true — an unreadable file cannot be inspected. |
| `GET /api/mcp/claude-config` | *(Legacy — no longer called by the app; kept for compatibility.)* The entry-only snippet, nothing else. Always valid, in every state. |
| `POST /api/mcp/self-test` | Spawns `mcp/server.js` locally over stdio — since v3.6.1 with **the same `--domains-path` the wizard prescribes**, so a wrong knowledge folder can no longer produce a green pass — and runs `initialize` → `tools/list` → `tools/call list_domains`. ⚠️ **This endpoint never returns a non-200 status. Branch on `data.ok`, not `res.ok`** — every failure path, including a spawn error, is delivered as a 200 with `ok: false`. |
| `GET /api/mcp/config` *(`bridge_processes`, v3.64.0; reshaped v3.88.0)* | `bridge_processes: {checked, reason, running, stale, codeChangedAt, serverPath, current, bridges}` and `bridge_stale_remedy` (unchanged). A **read-only** reading from `ps` over a fixed argv with no shell (Windows: PowerShell `Get-CimInstance`; both unmeasured on real computers). **`checked: false` means the reading was not taken** and carries `reason`; it must never be rendered as "no stale bridge". **v3.88.0: `stale` keeps its shape (`[{pid, startedAt, ageMs}]`) but now lists ONLY bridges whose tool list is proven different** (`tools: "different"`); it used to list every bridge started before the files' mtime. `current` is `{version, toolsHash, toolCount}`. Each `bridges[]` entry: `{pid, startedAt, ageMs, app:{id, label, via, checked, bundle?}, client, version, toolsHash, tools, olderThanCode, notice, remedy}`. `app.id` is a harness id or `null`; `via` is `"app"`, `"cli"` or `"self-test"`; `checked:false` gives label "an app". `tools` is `"same"`, `"different"` or `"unknown"` (a bridge started before v3.88.0 has no hash), decided from the tool-list hash, never mtimes. `notice` is decided by the backend: `"warn"` (different), `"soft"` (unknown and started before the code changed), `"quiet"` (same tools, other version), `"none"`. `remedy` (from `staleRemedyFor`) names the quit step — macOS "Quit {App} (⌘Q — closing the window is not enough) and reopen it." (Claude Desktop adds that this ends Claude Code sessions in its Code tab); a CLI parent gets "End that Claude Code session…"; it is `null` for `quiet` and `none`. Each bridge writes `pid`, `version` and `toolsHash` on its content-free session line. |
| `GET /api/mcp/config` *(three additive fields, v3.30.0)* | `mcp_launch_style` (`'node-script'` in a source install, `'launcher-script'` in a packaged app), `launcher_path` and `launcher_exists`. They let the app tell whether the live Claude Desktop entry is its own flavour — a source install and a packaged app write structurally different entries, not merely different paths. |
| `POST /api/mcp/reveal-config` | Opens `claude_desktop_config.json` in Finder (or its parent directory when the file does not exist yet). macOS only; uses `execFile('open', …)` with no shell. Returns `{ok, revealed}`, or **500** `{ok: false, error}` if `open` fails — the one endpoint here that does use a non-200. |
| `GET /api/mcp/usage` *(v3.60.0)* | Backs **Settings › Agents › The tool map** (Pro). Reads the local, content-free call log at `getMcpUsageLogPath()` (`<user-data>/.mcp-usage.jsonl`, never under `domains/`) and returns per-tool aggregates plus two session-level readings. Cheap by construction — the log is capped at ~1 MB before it rotates, so a full parse on every call stays inexpensive; the route additionally caches its result by the log file's mtime + size. See the response shape below. |

| `POST /api/mcp/exercise` *(v3.61.0)* | Backs the **Test all N tools** button on the tool map. Runs `exerciseAllTools()` (`src/brain/mcp-exercise.js`): seeds a throwaway fixture domain under an OS temp dir, starts `mcp/server.js` through the SAME launch-line builder `POST /self-test` uses, calls every tool in `mcp/tools/catalogue.js` once in a fixed order with deterministic arguments, and removes the fixture in `finally`. The child is pinned to the fixture (`--domains-path` for reads, `CURATOR_TEST_DOMAINS_DIR` for writes), so the user's `domains/` is neither read nor written; provider and GitHub credentials are stripped from its environment. Lines land in the **real** `getMcpUsageLogPath()` with `via: "self-test"`. No tool is driven on an arm that makes an LLM or network call, so a run costs nothing and needs no key. **At most one run at a time** — a concurrent request is refused `409 {ok:false, reason:"busy"}` — and a 60 s route wall clock over the driver's own 50 s answers `504 {reason:"timeout"}`. Guarded by the global cross-origin middleware like every mutating route. |

### One-click install routes (`/api/mcp/install`, v3.85.0; Windows Claude Desktop, v3.86.0)

Back **Settings › Agents › Agent harnesses** (Pro; the tab was *MCP server* before v4.6.0, the page was five blocks before v3.88.0, and the section was *Connect your agent apps*, then *Your AI apps*, before v4.2.0). They add, update or remove the `my-curator`
entry in a tool's own user-level MCP file, and nothing else (the rule is in
[decisions-app.md](dev/decisions-app.md#security-credentials-and-user-data-paths)). Install-capable
tools: `claude-desktop`, `cursor`, `antigravity` — the fixed allow-list; every other tool is
copy-only. **macOS and Windows only**: on Windows (v3.86.0) the install-capable set is
`claude-desktop` alone (any other id is refused per item with `platform_unsupported`, the plan
still answering 200), and on Linux the POSTs answer 409 `platform_unsupported` and every status row
is `manual`. [The Windows additions](#windows-claude-desktop-v3860) are below. Source: `src/routes/mcp-install.js`, `src/brain/mcp-install.js`,
`src/brain/harness-detect.js`.

| Route | What it does |
|---|---|
| `GET /api/mcp/install/status` | Read-only; no `Origin` needed; writes nothing. Called when the section loads and on **Check again**, never on a poll. |
| `POST /api/mcp/install/plan` | **Retired in v4.17.0:** answers **410** `{ ok: false, reason: "retired", words }`. Setup › Connect your AI agent (`POST /api/setup/connect/plan`, `/apply`) is the one installer. |
| `POST /api/mcp/install/apply` | **Retired in v4.17.0:** answers **410** `retired`, as `/plan`. |
| `POST /api/mcp/install/check-entry` | Writes nothing. Starts the `my-curator` command one app's own file names — only if it is The Curator's own bridge (v3.89.0). |

**The gate on `check-entry`** (the two retired routes have none, they only answer 410). An `Origin` header
is **required** and must be the app's own loopback origin (`http://127.0.0.1:<port>` or
`http://localhost:<port>`): missing → **403** `origin_required` (unlike the app-wide check, a request with
no `Origin` is refused here); any other → **403** from the app-wide check, which comes first and answers
`{ error }` without a `reason` ([Notes](#notes)). Neither macOS nor Windows → **409** `platform_unsupported`. Nothing is ever read from a client path.

#### `GET /api/mcp/install/status`

```jsonc
{
  "platform": "darwin", "writable": true,
  "launch": { "style": "node-script" /* or "launcher-script" */, "command": "…", "argsCount": 3 },
  "tools": [{
    "id": "cursor", "label": "Cursor",
    "status": "connected" | "needs-update" | "not-installed" | "cant-read" | "manual",
    "installer": "file" | "cli" | "manual",
    "detected": { "by": "app" | "cli" | "config" | null, "path": "~/…" | null },
    "running":  { "checked": true, "running": false },   // checked:false is "unknown", not "not running"
    "files": [{ "file": "/abs/path", "display": "~/.cursor/mcp.json",
                "role": "documented" | "observed",
                "action": "add" | "update" | "none",
                "state": "missing" | "no-entry" | "connected" | "differs" | "cant-read",
                "reason": "<code>" | null }],
    "reason": { "code": "…", "message": "…" } | null,
    // v3.88.1: an entry whose absolute command or `…/mcp/server.js` argument is not on disk is
    // never "connected": the file is "differs", the row "needs-update", and the reason is
    // { "code": "launch_file_missing", "message": "Its entry points at <path>, which is no longer
    //   on this PC.", "missing": ["<path>", …] } (a can't-read reason, or launcher_missing, wins)
    "note": "…" | null, "usedAt": "<ISO>" | null,   // usedAt labels a row; it never changes a status
    "restartHint": "…" | null,
    "restorable": true | false,                      // a backup exists and the file is still what we wrote
    // added in v3.88.0 (all additive):
    "verdict": "connected" | "to-fix" | "not-connected", "toFix": 1,
    "bridges": { "count": 2, "notice": "warn|soft|quiet|none", "oldestStartedAt": "<ISO>", "version": "3.86.0",
                 "tools": "same|different|unknown", "remedy": "…" | null, "toolCount": 24 } | null,
    "skill": { "reason": "outdated", "skills": ["my-curator"], "folder": "/abs", "folderDisplay": "~/…",
               "text": "…", "detail": "…", "differs": ["SKILL.md"],
               "fixes": [{ "kind": "download-skill" | "reveal", "label": "…", "href"?: "…", "path"?: "…" }] } | null,
    "connectedVia": { "id": "claude-desktop", "label": "the Claude app", "display": "~/…", "only": true, "text": "Not connected here; the Claude app has its own connection." } | null,
    "namedOwn": true,                                  // v4.11.1: a file of THIS row's own names my-curator (as the Setup check read it)
    "usedWithoutEntry": { "usedAt": "<ISO>", "text": "…" } | null,
    "setupFix": { "word": "…" } | null, "hooksFix": { "word": "…" } | null
  }],
  "notFound": [{ "id": "…", "label": "…" }],          // agent harnesses not detected on this computer
  "manualSnippets": { "<id>": "<text to copy>" },
  // top level, added in v3.88.0:
  "counts": { "connected": 3, "toFix": 1, "notConnected": 2 },
  "install": { "available": 0, "disabledReason": null | "nothing_to_install" | "not_writable" | "platform_unsupported",
               "disabledText": "Nothing to install" | "Can't install here" | "Copy-only on this computer" },
  "bridgeCheck": { "checked": true, "reason": null, "current": { "version": "3.88.0", "toolsHash": "…", "toolCount": 24 } },
  "otherBridges": []                                  // bridge objects (as in GET /api/mcp/config) whose app is not a row; self-test excluded
}
```

**v4.11 (harness setup, owner D1 · D2 · D10) — additive, read-only.** The status also carries
`catalogue`: the two Connect drawers' pick list, ONE entry per agent harness (plus the extra
picks that have their own setup), built by `statusCatalogue(tools, surfaces)` from the adapter
table's `harnessCatalogue()`:

```jsonc
"catalogue": [{
  "id": "codex", "label": "Codex",
  "useCases": ["project", "knowledge"],        // which door lists it: Agents' brain · Your brain
  "surfaces": [{ "id": "terminal", "label": "Terminal", "kind": "terminal",
                 "verified": true, "source": "docs",
                 "detected": true | false | null }],   // Mac only; null = can't tell (never "absent")
  "outOfReach": ["Codex cloud tasks run on OpenAI’s servers and cannot reach The Curator on this computer."],
  "pickAliases": ["codex", "chatgpt app", "…"],
  "oneSetup": "The Codex command, the ChatGPT app and the IDE extension read the same settings file (~/.codex/config.toml).",
  "transition": { "date": "2026-06-18", "text": "…" },   // Gemini CLI only (D9)
  "adapter": true,                              // false: an extra pick with its own setup, never checked
  "ownSetup": "…", "sameAs": "gemini-cli",      // extra picks only
  "found": true,                                // the row's own detection (app, command or config file)
  "connected": false,                           // v4.11.1: from the entry's OWN file only (status connected/needs-update, or namedOwn)
  "needsFix": null,                             // v4.11.2: { word } when this entry's OWN file names my-curator but cannot work (not valid JSON to a non-JSONC app, a missing launch file, another knowledge folder); `connected` is then false and the doors say "Needs you"
  "appOnly": false                              // v4.11.1: named only in ANOTHER product's file (Claude Code in the Claude app's): "Not connected in the terminal" (v4.21.0; was "Connected in the Claude app only")
}]
```

**v4.11.1 (owner bug, 2026-12-03): the Claude app and the Claude Code CLI are two products.** The
Claude app's entry (`claude-desktop`) holds the surfaces `chat` and `code-tab` (its Code tab loads
the same `claude_desktop_config.json`); Claude Code's are `terminal`, `vscode`, `jetbrains`.
`connected` never counts another product's file: a Claude Code named only in the Claude app's file is
`connected: false, appOnly: true`, its install row's `verdict` is `not-connected`, and `counts` no
longer count `connectedVia`. A row whose own file names my-curator but which the installer will not
rewrite (status `cant-read`: a number that would change, a duplicate key) is `connected: true` —
a read, not a write; the installer still refuses to write it.

`detected` comes from `detectSurfaces()` (`src/brain/harness-detect.js`): an app bundle's folder,
a command on the login-shell PATH (the SAME one shell the rows' detection uses — the status now
asks it once for both), or a VS Code extension's FOLDER NAME under `~/.vscode/extensions`. Names
only, never a file's contents; only signals whose names were verified are seeded. Off a Mac every
surface is `null`. Each install `results[]` item also carries `appName` (v4.11): the APP to quit and
reopen — "the Claude app" for the row labelled "Claude app (chat)".

**v3.88.0 notes.** `counts` is the source for the overview line and counts a row as `connected` (status `connected` or `connectedVia`) even when it is also to-fix; a row's own `verdict` stays exclusive. `toFix` covers needs-update, can't-read, a `skill` fix, a `setupFix`, a `hooksFix` and `bridges.notice === "warn"`; "can be added", `soft` and `quiet` are not fixes. `connectedVia` is set only when the row's own status is neither `connected` nor `needs-update` (today: Claude Code through Claude Desktop's file). `skill.fixes` Reveal goes through `POST /api/setup/reveal`, which opens only paths `GET /api/setup/machine` listed. The Setup fix label is now "Open Settings › MCP server".

`manual` rows (a CLI or manual tool, or any platform where the app does not write) carry `files: []`.

#### `POST /api/mcp/install/plan` (retired in v4.17.0)

> **Retired.** Since v4.17.0 this route and `/apply` answer **410** with
> `{ "ok": false, "reason": "retired", "words": { "simple", "pro" }, "error" }` and write nothing.
> Connecting a harness is Setup's (`POST /api/setup/connect/plan`, `/apply`, `/undo-plan`, `/undo`).
> The shapes below are kept as the record of what v4.16 answered.

Body, exactly: `{"action": "install" | "remove" | "restore", "ids": ["cursor", …]}`. Any other key,
a path, an entry, an id outside the allow-list, or an empty `ids` → **400** `bad_request`.

```jsonc
{ "ok": true, "token": "<48 hex>", "expiresAt": "<ISO, now + 10 min>", "action": "install",
  "items": [{
    "id": "cursor", "label": "Cursor", "file": "~/.cursor/mcp.json", "display": "~/.cursor/mcp.json",
    "action": "add" | "update" | "remove" | "restore" | "none",
    "basis": "<sha256 of the file now>" | "absent" | null,
    "entryText": "<JSON of OUR entry only>" | null,
    "preserved": ["other-server-name"],   // names only, never another server's values
    "kept": ["env"],                      // keys carried over from our old entry; values not echoed
    "backupWillBe": "~/.cursor/mcp.json.curator-backup-<UTC time of apply>" | null,
    "refused": { "reason": "<code>", "message": "…" },            // only on a refused item
    "restoreFrom": "~/…", "restoreFromAt": "<ISO>"                // restore items only
  }] }
```

A tool whose files all need nothing comes back as one item with `action: "none"`. The real backup
name is on the apply result; `backupWillBe` is a pattern, because apply re-plans from disk a moment
later.

#### `POST /api/mcp/install/apply` (retired in v4.17.0 — answers 410, see above)

Body, exactly: `{"token": "<from plan>"}`. The token is single-use (consumed whatever happens next),
lives 10 minutes, is held in memory, and is bound to the file hashes that were planned. Apply
re-plans from disk and writes nothing for an item whose file changed.

```jsonc
{ "ok": true, "action": "install",
  "results": [{
    "id": "cursor", "label": "Cursor", "file": "~/.cursor/mcp.json", "action": "add",
    "outcome": "written" | "created" | "unchanged" | "refused",
    "reason": "<code>",                    // refused only
    "message": "Cursor — added to ~/.cursor/mcp.json · original kept",
    "backup": "~/.cursor/mcp.json.curator-backup-20261031T095800Z",   // when a copy was made
    "restart": "Quit and reopen Cursor" | null } ] }
```

Errors are **per item** — one bad file never turns the whole call into a 500.

**Route-level errors**

| Status | `reason` | Meaning |
|---|---|---|
| 400 | `bad_request` | Body is not exactly the documented shape, or an id is not on the allow-list |
| 403 | `origin_required`, or none | Missing `Origin` header; a foreign one is refused by the app-wide check, without a `reason` |
| 409 | `platform_unsupported` | Neither macOS nor Windows (message: available on macOS and Windows only) |
| 409 | `busy` | An install is already running (one apply at a time) |
| 409 | `token_invalid` · `token_expired` | Unknown or already-used token · older than 10 minutes — plan again |
| 500 | `plan_failed` · `apply_failed` | Unexpected only |

**Per-item refusal codes** (`refused.reason` on a plan item, `reason` on a result)

| Code | Why the file is left alone |
|---|---|
| `symlink` · `not_regular` · `unopenable` · `too_large` (over 4 MB) | The file cannot be safely read as a plain file |
| `corrupt` · `jsonc` | Not valid JSON, or it has comments (JSONC) that a rewrite would lose |
| `not_object` · `servers_not_object` | The document, or its server list, is not a JSON object |
| `duplicate_key` · `lossy_number` | A repeated key, or a number whose value a double cannot hold (an integer beyond 2^53, `0.30000000000000001`, `1e400`), would be silently changed by a rewrite. v4.11.2: a number written exactly as `JSON.stringify` writes it (the Claude app's 17-significant-digit floats, such as `0.30000000000000004`) is rewritten byte for byte and is NOT refused |
| `launcher_missing` | A packaged app's launcher script is not there |
| `not_detected` · `not_installable` | The tool is not on this Mac, or has no install-capable file |
| `no_home` · `outside_home` | No safe home folder, or a target resolved outside it (on Windows the comparison is case-insensitive) |
| `read_only` | Windows: the file's write bit is off, checked at plan and again before each rename attempt |
| `file_locked` | Windows: the rename-over still failed with EPERM, EACCES or EBUSY after the last retry (about 2.75 s in all, the plan's hash re-checked before each attempt); "quit Claude Desktop and try again", and a leftover `.tmp-…` file beside it is safe to delete |
| `app_running` | Windows, `claude-desktop` only: the running probe looked (`checked: true`) and Claude Desktop is running, so every write (install, update, remove, restore) is refused: "Quit Claude Desktop fully (system tray → Quit), then press Install for me". Read at plan AND at apply (apply re-plans; a start between the two reports `app_running`, not `plan_changed`). macOS only warns |
| `platform_unsupported` | Windows: any tool id but `claude-desktop` (a plan item, not a route error) |
| `structure_changed` | The structural check found something other than `my-curator` would change |
| `config_changed` · `plan_changed` | The file (or what would be written) changed after the preview. A file that became unreadable reports its own reason (`corrupt`, `symlink`, `read_only`, …) instead |
| `backup_failed` · `write_failed` | The backup could not be made (nothing replaced) · the write failed |
| `changed_since` | Restore only: the file was edited after our write — Remove the entry instead |
| `no_backup` · `backup_missing` · `backup_mismatch` | Restore only: no usable backup |

#### `POST /api/mcp/install/check-entry` (v3.89.0)

Body: exactly `{ "id": "<claude-desktop | cursor | antigravity>" }` — a path, a command, an entry or any
other key is **400** `bad_request`. The gate above (`Origin` required, macOS and Windows
only), one check at a time (**409** `busy`). The server resolves the app's own config file(s), reads
`mcpServers["my-curator"]` from each (no other server in the file is touched), and starts it with
`initialize` + `tools/list` — but only when the command is The Curator's own launcher with no arguments,
or an absolute `node` / `node.exe` whose arguments are exactly THIS install's `mcp/server.js` and,
optionally, `--domains-path <absolute path>` (that `node` shape is refused in the Windows app, as
`not_allowed`). **In the Windows app only** (2026-11-20, its own launch
line is `app-binary`) a third shape is accepted, and it is the only one there: `{command: <this app's own The Curator.exe>, args:
[<this install's mcp\server.js>], env: {"ELECTRON_RUN_AS_NODE": "1"}}`, both paths in their canonical
drive-letter spelling, the same files as this process's own (case ignored, file identity checked), no
other argument and exactly that `env`. Another install's exe, a copy, a renamed one or any other `env`
is refused (`other_install` / `not_allowed`). Anything else is refused in words without starting
anything. The entry's own `env` is never used; the child runs with an allow-listed environment and
`CURATOR_MCP_VIA=self-test` (plus `ELECTRON_RUN_AS_NODE=1`, set by the checker itself, for shape (c)
only), a timeout of 8 s, capped output, and is killed as soon as it answers. `shape` in a result is
`"launcher"`, `"node"` or `"app-binary"`.

```json
{ "ok": true, "id": "claude-desktop", "label": "Claude Desktop", "checkedAt": "2026-11-01T16:44:20.000Z",
  "results": [ { "file": "~/Library/Application Support/Claude/claude_desktop_config.json", "ran": true,
    "starts": true, "toolCount": 24, "serverVersion": "1.0.0", "durationMs": 132, "message": null,
    "stderr": null, "shape": "node" } ] }
```

A refusal is `{ "ran": false, "starts": false, "code": "not_allowed" | "other_install" | "launch_file_missing", "message": "…" }` (since v3.90.0 a `launch_file_missing` refusal also carries `path`, the missing file);
a start that fails is `{ "ran": true, "starts": false, "message": "It stopped before it answered (exit code 1). It said: …", "stderr": "…" }`.
The status rows gain two labels for the same section: `lastStartedAt` (the newest session START of that
app in the usage log) and `entryWrittenAt` (when The Curator last wrote that app's entry, from the
install manifest), plus `checkEntry: true` where this route can check.

#### Windows: Claude Desktop (v3.86.0)

On `platform: "win32"` the status carries `writable: true` when the user-profile and AppData roots
resolve, and the `claude-desktop` row gains the fields below. Every other tool is `manual` with
reason `platform_unsupported` and `files: []`, and has no `candidates`. Paths are shown as
`%LOCALAPPDATA%\…`, `%APPDATA%\…` or `%USERPROFILE%\…` (not `~`); `files[].file` stays absolute. The
entry is `{command: <absolute node>, args: [mcp/server.js, --domains-path, <folder>]}` with no `env`
(a user's own extra keys are ignored when deciding `connected`). **In the Windows app** (2026-11-20)
the entry is `{command: <…\The Curator.exe>, args: [<…\resources\app\mcp\server.js>], env:
{ELECTRON_RUN_AS_NODE: "1"}}`, and an entry without that `env` is not `connected` (it would open a
second copy of the app). The plan is refused like a missing launcher (`launcherState`) when the exe
runs from Downloads or a temporary folder, or a launch file is missing.

```jsonc
// on the claude-desktop row, win32 only
"candidates": [{                     // all seven, in order, on every win32 claude-desktop row
  "n": 1,                            // 1–7
  "file": "C:\\Users\\…\\claude_desktop_config.json",   // absolute
  "display": "%LOCALAPPDATA%\\Claude-Data\\…",
  "exists": true, "live": true,
  "stale": "marker" | "copying" | null,  // a .user-data-left.* marker in the file's folder; a ~copying.* sibling
  "uncertain": false,                // the folder could not be listed (counts as live)
  "write": true,                     // false = read only as evidence, never a write target
  "source": "docs" | "unverified"
}],
"restartHint": "Quit Claude Desktop fully (system tray → Quit), reopen it, then press Check again",
"detected": { "by": "app" | "config" | null, "path": "…" },   // app: Appx package, Update.exe or the MSIX folder
"running":  { "checked": true, "running": false }             // checked:false on any doubt
```

A candidate is **live** when its file exists, its own folder holds no `.user-data-left.*` marker,
and no `~copying.*` entry sits beside it. Exactly one live, writable candidate that passes the checks
below is the target (`files` has that one file; `status` as on macOS). Otherwise the row is
`manual`, `files: []`, `reason: {code, message}` (the message names the files), and the plan returns
one item `{file: null, action: "none", refused: {reason, message}}`. With no file at all, the app
creates `%APPDATA%\Claude\claude_desktop_config.json` only for a confirmed legacy `.exe` install; with
nothing detected the tool is listed under `notFound`.

| `reason.code` | Meaning |
|---|---|
| `config_not_found` | No settings file exists: "Open Claude Desktop once, then press Check again" |
| `config_ambiguous` | More than one live file; the app cannot tell which Claude Desktop reads |
| `config_unverified` | The only live file is a `write: false` candidate |
| `config_unconfirmed` | The only live file is `%APPDATA%\Claude\…`, but an MSIX/Store package is present or could not be ruled out |
| `config_moving` | A `~copying.*` entry is in `%LOCALAPPDATA%\Claude-Data`, or that folder exists but cannot be listed; the whole row waits |
| `appdata_unknown` | `%LOCALAPPDATA%` or `%APPDATA%` is missing or not absolute; the row is shown with this reason, never listed under `notFound` |
| `outside_home` | The live file is outside the user folder (for example redirected AppData), or the home folder is a drive root |

The apply result's `restart` is the Windows line above and `backup` uses the `%VAR%\…` form. A
UTF-8 byte-order mark and CRLF line endings are kept when the file is rewritten (on macOS as well:
a BOM file used to be refused as `corrupt`). Rename-over retries a locked file, then refuses
`file_locked`. `POST /api/setup/reveal` is unchanged and still macOS-only; the UI shows no Reveal on
Windows.

Every install, update, remove and restore is logged in `<user data>/.mcp-installs.json`
(`{at, harness, file, action, shaBefore, shaAfter, backup}`, newest 200 rows, never under `domains/`).

### `GET /api/mcp/usage` response

```json
{
  "present": true,
  "logStartedAt": "2026-08-30T09:12:04.000Z",
  "logBytes": 184320,
  "tools": [
    {
      "name": "get_project_context",
      "group": "read",
      "mutates": false,
      "purpose": "One-call session bootstrap: brief, handoff, foundations",
      "lastUsedAt": "2026-09-18T07:41:02.000Z",
      "lastOk": true,
      "count7d": 12,
      "countTotal": 41,
      "refusedTotal": 0,
      "lastVia": null,
      "selfTestTotal": 0,
      "count7dAgent": 11
    },
    {
      "name": "save_working_state",
      "group": "write",
      "mutates": true,
      "purpose": "Write this session's handoff so the next one can resume",
      "lastUsedAt": "2026-09-18T08:03:47.000Z",
      "lastOk": true,
      "count7d": 9,
      "countTotal": 30,
      "refusedTotal": 1,
      "lastVia": "self-test",
      "selfTestTotal": 1
    }
  ],
  "sessions": {
    "lastBootstrapAt": "2026-09-18T07:41:02.000Z",
    "lastSaveAt": "2026-09-18T08:03:47.000Z"
  }
}
```

`present: false` (with `logStartedAt: null`, `logBytes: 0`, every `tools[].lastUsedAt` etc. `null`
and `sessions` both fields `null`) is not an error — it is the honest answer for an install whose
bridge has never been called, and it is what the empty-state copy in the block reads off. `tools`
always lists **every** tool the MCP server exposes, in the same order `tools/list` returns them
(`mcp/tools/catalogue.js` is the one place `name`/`group`/`mutates`/`purpose` are defined, and its
`name`s are asserted to match `mcp/tools/index.js`'s `tools` array in order) — a tool with no
calls at all still appears, with every count field `0` and `lastUsedAt: null`, which is what the
app's "not used since this log began" tile reads. `sessions.lastBootstrapAt` is the newest
timestamp across every logged `get_project_context` **or** `get_working_state` call;
`sessions.lastSaveAt` is the newest logged `save_working_state` call — neither is a promise that
the two calls belonged to the same session, only the most recent instance of each.

**`count7dAgent` (v3.66.0).** Calls in the same 7-day window as `count7d`, with the app's own "Test
all tools" lines (`via: "self-test"`) excluded — the figure the "busiest tools" comparison
draws its bars from. `count7d` itself is unchanged, and still includes self-test calls.

**`lastAgentAt`, `lastExercise` (v3.88.0).** Each `tools[]` row gains `lastAgentAt` (newest non-self-test call, or `null`); the top level gains `lastExercise` — `{at, total, answered, refused, durationMs, failed, refusals:[{tool, note:null}]}` read back from the newest self-test run, or `null`.

**`countWindowDays` (v3.76.0).** The window `count7d` and `count7dAgent` count over, in days (`7`),
sent so the view does not type it. When `logStartedAt` falls inside that window, the app states the
shorter span the log really covers ("last 5 days — the log begins 20 Sep") rather than "7 days".

**`?include=projects` (v3.66.0; window facts and per-tool breakdown added v3.74.0).** Add the query
parameter to also receive `byProject`, `byProjectWindow` and `savePulse`, built by `acrossProjects()`
in `src/routes/mcp.js`:

```json
{
  "byProject": [
    { "domain": "projects", "project": "curator", "projectLabel": "Curator",
      "inStore": true, "sessions": 6, "sessionsRead": 4, "sessionsSaved": 4,
      "lastSessionAt": "2026-09-24T11:03:00.000Z", "domainMismatch": false, "sharedName": false }
  ],
  "byProjectWindow": {
    "since": "2026-08-26T09:00:00.000Z",
    "windowDays": 30,
    "logStartsAt": "2026-08-15T04:12:00.000Z",
    "windowStartsAt": "2026-08-26T09:00:00.000Z",
    "windowDaysCovered": 30,
    "windowCovered": true,
    "unit": "mcp-bridge-process",
    "logPresent": true,
    "logFiles": 1,
    "busiestSaved": 6,
    "totals": { "sessions": 22, "sessionsSaved": 15 },
    "legacyLines": 0,
    "selfTestLines": 24,
    "storeProjects": 9,
    "storeTruncated": false,
    "error": null
  },
  "savePulse": {
    "events": 41,
    "windowSeconds": 604800,
    "lowerBound": false,
    "coversWholeWindow": true,
    "oldestEventAt": "2026-09-18T02:00:00.000Z",
    "byTool": [
      { "id": "claude-code", "label": "Claude Code", "events": 30, "lastSeenAt": "2026-09-24T11:03:00.000Z" },
      { "id": "claude-desktop", "label": "Claude Desktop", "events": 9, "lastSeenAt": "2026-09-22T08:40:00.000Z" }
    ],
    "byToolFloor": false,
    "byToolNote": null,
    "eventsWithoutTool": 2
  }
}
```

`byProject[]` is one row per project — every project the **store** knows about, joined against the
**union of every usage log on this computer** (a checkout and the installed app can each keep their
own — see [working-state.md](working-state.md)), plus a trailing row for any project the log names
that the store does not hold (deleted, renamed, or living on another computer's store, `inStore:
false`). `sessions`/`sessionsRead`/`sessionsSaved`/`lastSessionAt` are counted over the window named
in `byProjectWindow` (30 days by default; the connections only, handoff `saves` use the 7-day window below). `sessionsSaved` is `null` when there is no usage log at
all, and a measured `0` when there is a log and genuinely no session — the same "no log" vs "a
measured zero" distinction the menubar widget and the Context capture meter both make.
`domainMismatch` and `sharedName` flag a project name the log cannot uniquely attribute (the log is
keyed by project name, so two store projects that share a name share one reading).

**`byProjectWindow`** carries the reading's own facts. `since`/`windowDays` are the window **asked**
for (30 days); `logStartsAt`/`windowStartsAt`/`windowDaysCovered`/`windowCovered` are the window the
log **actually** covers — the same `captureWindowFacts()` derivation the per-project capture route
and the menubar widget use (see [`GET …/capture`](#get-apimemorydomainprojectcapture) above for what
each of those four means), so all three never disagree about how far back the log goes. `unit` is
always the literal `"mcp-bridge-process"`, naming what a counted "session" is. `busiestSaved` is the
denominator every project row's depth bar is measured against — `null` when no log was read, since a
denominator of an untaken reading is not `0`. `totals` is `{sessions, sessionsSaved}` summed across
every project in the window, or `null` without a log. `storeProjects`/`storeTruncated` report how many
store projects were walked and whether that walk was capped; `error` carries a short message when the
usage log itself could not be read, `null` otherwise.

**Per-project saves (v3.88.0).** Each `byProject[]` row gains `saves` (handoff saves in the project's journals within the last 7 days, the pulse's window, stated by `byProjectWindow.savesWindowDays` (`7`) and `savesSince`, the same window as `savePulse`; the connection fields above keep their 30-day window; read from the working-state store and never the usage log; `null` when the store was not read, `0` when read with none; rows with `inStore: false` carry `null`), `lastSaveAt` (newest save of any age, or `null`) and `savesCapped` (`true` when a journal was read only from its newest 16 KB, so `saves` is a floor — render "12+"). `savePulse` gains `capped`, the same boolean as `lowerBound`; render the "+" from the flag, not from the prose.

**`savePulse`** is the widget pulse strip's own facts — saves in the last 7 days (`windowSeconds`
`604800`), `null` when nothing could be read. `lowerBound` is `true` when any work-stream's journal
was read only from its tail, meaning `events` (and every `byTool[].events`) is a floor, not an exact
count. `coversWholeWindow` is `true` only when something was saved at or before the window opened —
i.e. the store demonstrably existed for the whole 7 days. `oldestEventAt` (v3.72.1) is where the
record begins, so a store younger than the window can say so instead of reading as a whole observed
week. **`byTool[]`** (v3.74.0) is the per-tool pulse (the menu bar widget drew it until v4.18.1)
that the per-project capture route's `savesByTool.tools[]` uses: newest-seen first, each entry
`{id, label, events, lastSeenAt}` exactly as documented under
[`GET …/capture`](#get-apimemorydomainprojectcapture) above. `byToolFloor` is `lowerBound` restated
for the per-tool breakdown specifically, and `byToolNote` is the data layer's own sentence for why,
when it applies (`null` otherwise). `eventsWithoutTool` counts saves in the window that named no tool
at all. The parameter is opt-in because this half walks the whole working-state store, which the
plain per-tool aggregation above does not need to do.

**`lastVia` and `selfTestTotal` (v3.61.0).** `lastVia` is `"self-test"` when the tool's **newest**
logged call was written by `POST /api/mcp/exercise`, and `null` otherwise. Null means *an MCP
client* and nothing more specific — the log cannot tell which client called, so no other value
exists. `selfTestTotal` counts how many of that tool's logged calls carry the marker.
`sessions.lastBootstrapAt` / `lastSaveAt` **ignore marked lines entirely**: a self-test is not a
session start and wrote nobody's handoff, so a run against a fresh log leaves both `null` while
every `tools[]` row has a real `lastUsedAt`. The app paints `lastVia` (as the word `self-test`
before a tile's age) and does **not** paint `selfTestTotal`, which is carried for consumers.

### `POST /api/mcp/exercise` response *(v3.61.0)*

```json
{
  "ok": true,
  "ranAt": "2026-09-18T14:53:10.400Z",
  "durationMs": 344,
  "results": [
    { "tool": "list_domains", "ok": true, "refused": false, "ms": 2, "note": null },
    { "tool": "scan_semantic_duplicates", "ok": false, "refused": true, "ms": 1,
      "note": "Estimate failed: No LLM API key found." }
  ],
  "covered": ["list_domains", "get_index", "…"],
  "missing": [],
  "error": null
}
```

`results` carries exactly one row per catalogue tool, in the order the driver called them, and
exactly the five fields shown. `ok` on a ROW means the tool answered; `refused: true` means it
answered with the `{ok:false, error}` envelope, which is a legitimate answer — the tool ran its
guard and wrote its log line (the ten older read tools answer a bad argument with a plain string
instead, so a string-shaped refusal is recorded as `ok`, the same named limit the usage log has).
`note` is a short, bounded reason on anything that did not plainly answer, and `null` otherwise.

`missing` is the driver's honesty field: catalogue tools it has no case for. It must be empty,
and `scripts/test-mcp-all-tools.js` pins it — a 25th tool reds that suite until a case exists. The
envelope-level `ok` is `true` only when there was no fatal, `missing` is empty, and every row
answered. `error` is a sentence when the MCP server could not be started at all (the same outcome
`POST /self-test` gives on a computer with no usable Node on `PATH`), `null` otherwise.

The response deliberately carries **no** launch line and no transport diagnostics: the child's
stdout/stderr are the child's, and `scripts/test-mcp-all-tools.js` reads those from the driver's
return value rather than from the route.

### `POST /api/mcp/self-test` response

```json
{
  "ok": true,
  "server_info": { "name": "my-curator", "version": "…" },
  "tool_count": 24,
  "tool_names": ["list_domains", "get_index", "…"],
  "domains": ["articles", "business"],
  "domains_status": "ok",
  "domains_message": null,
  "domains_error": null,
  "domains_dir": "/Users/you/second-brain/domains",
  "domains_dir_exists": true,
  "spawn_command": "/usr/local/bin/node",
  "spawn_args": ["/…/mcp/server.js", "--domains-path", "/…/domains"],
  "stderr": null
}
```

**`ok` means "the MCP server speaks MCP"** — `initialize` and `tools/list` both returned a result. It
deliberately does **not** include the `list_domains` outcome: a brand-new user with zero domains is
a healthy install, and failing them would be as harmful as the false green being fixed.

The `list_domains` outcome is reported separately and honestly in `domains_status` (v3.6.1+):

| `domains_status` | Meaning |
|---|---|
| `ok` | Domains found; `domains` is a non-empty array. |
| `empty` | The folder exists and is genuinely empty. Normal for a new install. |
| `missing_folder` | The configured knowledge folder **does not exist**. Decided by the parent's own `existsSync`, not by matching the child's wording — trustworthy only because the child is now spawned with the same `--domains-path`. Previously this collapsed into a cheerful "no domains yet". |
| `error` | `list_domains` returned a JSON-RPC error or a tool error; see `domains_error`. |
| `unreadable` | A response arrived but no usable text/array could be read from it. |
| `no_response` | The child never answered (also the value on every failure path). |

`domains` keeps its original meaning and type — an array, or `null` when no list could be read — so
pre-v3.6.1 consumers are unaffected. `domains_message` carries the child's own sentence (truncated
at 500 chars) when it sent one.

---

## Connection steps (`/api/setup`) *(v3.77.0)*

Backs **Projects › Agents** and **Settings › Agents › Agent harnesses**. The
GETs read this computer's agent-tool config files (only whether each names `my-curator`, plus our
own entry's command and `--domains-path` — never file text, another server's name or an `env`
value), the project's repository folder (its `.curator-project`, instruction files, and read-only
`git` with no fetch), the store's scope index and the app's last remote check. Nothing here writes a
harness config, a skill folder, a repository file or a git ref; the two PUTs write this install's own
`.curator-config.json` (never backed up). (The one-click MCP installer, which does write a harness config, is separate and click-only: `/api/mcp/install/*`.)

| Method & path | What it does |
|---|---|
| `GET /api/setup/machine` | Per tool with something on this computer (or added): `files[]` (`file`, `display`, `via: own\|readAlso`, `present`, `named`, `at`, `jsonc`, `parseError`, `commandMissing`, `otherFolder`), `bridge`, `skills` (`installed[]` compared by sha256 with the copy this app carries), `hooks` (`files[]`, `format`, `evidence` from the hook activity log). Plus `version`, `install`, `skillsShipped`, `machine.{ids,split}`, `bridgeProcesses`, `copyEntries` (each tool's entry in its own format), `addable`, and (v3.90.0, Settings › MCP server › Skills) `skills[]`: per skill `{skill, apps[{id, label, kind: folder\|account, state: current\|outdated\|not-installed\|unknown, dir, dirDisplay}], checkable, upToDate}` — Claude Desktop and Claude Code with no local copy are one `account` line, `claude` |
| `GET /api/setup/projects/:domain/:project` | `tools[]` × `saved` (from the project's handoffs, every computer) · `bridge` · `skills` · `block` · `hooks`; `repo` (`path`, `exists`, `marker` with `git.{repo,tracked,uncommitted,unpushed,upstream}`); `computers[]` (`machine`, `thisMachine`, `tools`, `newestAt`, `curator`, `waiting`); `sync`; `toFix[]` (`kind`, `text`, `detail`, `fix`); `repoSuggestions`; `otherCopies` (Agents setup: with a folder set, other folders on this computer whose `.curator-project` names this project or whose origin is its repository — `path`, `display`, `why` (`same-origin` when found by the set folder's own origin), `whyText`, `behind` = commits behind its own upstream counted over local refs, as of its last fetch, never a fetch; `null` when unknown; the set folder and a linked git worktree of the same repository are never listed); a `wrong-scope` item carries `thisMachine` (false: the save was made on another computer) and `simpleText` naming that computer by its short name; a `block-missing` item carries `absent: true` when the file is not in the folder; `markerLine`; `addedTools`. **v4.11 (harness setup, D1/D10):** each `tools[]` row carries `surfaces` (where it runs: `[{id, label, kind, verified, source}]`, static facts from the adapter table, never a check — no `detected` here), `oneSetup` and `outOfReach`; `addable[]` entries carry `surfaces` and `useCases`; a Claude Code bridge found only in the Claude app's file is `state: 'none'`, `word: 'not connected in the terminal'` (v4.21.0; was 'connected in the Claude app only'), `via: 'readAlso'`, `appOnly: true` (v4.11.1; was `ok` with `surfacesOnly: ['code-tab']`). **v4.10.1:** `domainNeeded` (boolean: this project's NAME is in more than one domain, so an MCP call without `domain` is refused as `project_ambiguous` — the store's own rule, `ambiguousProjectNames()`) and, when true, `nameInDomains` (the domains it is in, sorted, ≤ 20); each `tools[].block.files[]` entry with a block carries `blockState` (`current` · `edited` = current, with your edits: every word of the current paragraph there, in order, plus additions · `older` = a word of it missing, or the needed domain not named · `wrong-project`), `edited`, and `diff` when not byte-current — `{added: [{text, after, negation?}], missing: [{text, after}], changed: [{from, to}], addedRuns, addedWords, missingRuns, missingWords, changedWords, omittedRuns, omittedWords, truncated, domainMissing}` (paragraph 1 only; EVERY added run up to 8,000 characters in all, ≤ 600 a run, `omittedRuns`/`omittedWords` counting what that left out, a run saying not / never / skip… always listed with `negation: true`; `missing` and `changed` ≤ 12 runs with their true counts; bidi controls shown as `⟨U+202E⟩`; the block's own words only); a `block-outdated` item carries `missing` (the missing runs) and `reason: 'domain-missing'` when the domain is all that is missing. 400 bad name · 404 unknown domain. **Round 3 side effect:** after answering, the route keeps that reading (best effort; a failure never changes the answer) in `<user data>/.setup-readings/<first 32 hex of sha256(domain + "\n" + project)>.json`, written 0600 and atomically, outside `domains/`, never backed up, with every `diff` field stripped. No setup payload field was added **v4.20.0 (F63):** `otherCopies[]` holds only the copies that are still a question; `knownCopies[]` (same fields, `known: true`, `behind: null`) those that were there when the person chose the folder (`PUT …/repo`, also with the same path), a fact and never a need. **v4.21.0:** 404 `project_not_found` for a project that is not here (deleted, in the Trash, never made), as for every per-project Setup route (`…/last`, `…/repo`, `…/recheck`, `POST /api/setup/connect/{plan,instructions/scan,instructions/plan}` and the CLI's `my-curator setup`); nothing is read, kept or recorded for it, and `POST /api/setup/instructions-all/plan` skips such a folder record. A section or `.curator-project` naming the project's own earlier name is an optional update (`updates[]` kind `block-old-name` / `marker-old-name`, `oldName`), never `block-wrong` / `marker-wrong`; one naming a project gone from this computer is `block-wrong` / `marker-wrong` with `gone: true`, and Setup's previewed step may replace it. |
| `GET /api/setup/projects/:domain/:project/last` | **Projects round 3 (P7-12).** The last setup reading this computer kept for the project, drawn at once after a relaunch while the check runs. `{ ok: true, keptAt, reading }` — `reading` is the last payload the check above answered, **without any `diff` or `evidence` field, and without a to-fix item's `missing` words** (none of the owner's file text is kept; `setup-readings.js contentFree`) — or `{ ok: false, reason: 'no-reading' }` (HTTP **200**: no reading yet is not an error; also when the kept reading is older than 30 days). Kept 0600 in `<user data>/.setup-readings/` (outside `domains/`, never backed up); **deleted when its project is deleted** (`DELETE /api/memory/:domain/projects/:project` calls `forgetSetupReading`), and readings older than 30 days are pruned at most once an hour while projects are checked. Since v4.19.0 the file is written only when the result changed; `keptAt` is still the newest check (after a relaunch at most 15 minutes older than it). Read-only. 400 bad name · 404 unknown domain, as the check |
| `GET /api/setup/projects/:domain/:project/file?name=` | One repository file's text for the reader (`.curator-project` or an instruction file a listed harness reads). `block` = `{start, end, state, pill, namesProject, …}`, `state` ∈ `current` · `edited` (v4.10.1, pill `ok`) · `outdated` · `wrong-project` · `past-cap`; v4.10.1 adds `block.diff` (the same bounded shape as above) when the block is edited or outdated. 409 folder not set · 403 not allowed |
| `PUT /api/setup/projects/:domain/:project/repo` | `{path}` (absolute, an existing folder; `~/` expanded) or `{path: null}` to clear. 400 relative/junk · 409 no such folder · **v4.21.0:** 409 `folder_in_use` (`usedBy`, `words`) when another project here already has that folder; the same `{path, shared: true}` records it anyway |
| `POST /api/setup/projects/:domain/:project/recheck` | **v4.21.0.** Checks the project again now in the one needs summary (at most 3 s): what **They're committed** presses, so "has changes to commit" goes as soon as git says the files are committed and pushed (v4.21.1; committed is enough where the branch has no branch of its own on a remote). Reads only. `{ok: true}` |
| `PUT /api/setup/tools` | `{ids: [...]}` — the "Connect an agent harness" choice (called "+ Add a tool" before v4.2.0); ids must be known harnesses |
| `POST /api/setup/reveal` | `{path}` — opens Finder at a path a check has LISTED (or its folder if it does not exist yet); 400 otherwise. macOS only (v4.1.2): refused on every other platform, and step 5 draws no Reveal there |
| `GET /api/setup/skills/:name.zip` | `my-curator.zip` / `curator-continuity.zip` of this app's own `skills/` folder, built in-process on every platform (`src/brain/setup-skill-zip.js`; until v4.20.0 macOS used `ditto`, which packed hidden `._` files); 404 unknown name or no copy shipped |

---

## Orchestration (v4.18.0)

One person, one or several computers. The owner turns orchestration on for a project in **Setup › Orchestrate this project**; one agent (`<scope>/<machine>`) becomes the **orchestrator** and plans **Tasks** in `SPEC.md` (written only by the MCP tool `save_spec`); every other agent is a worker and reports with `tasks` on `save_working_state`. Files: `docs/spec/working-state-v1.md` §7c–§7d. Full contract: CONTRACT-v4180 §6 and its amendment.

**`GET /api/memory/:domain/:project/tasks`** — read-only.

- On: `{ ok, on: true, orchestration: { orchestrator: {agent, name, here}, agents: [{agent, name, harness, computer, here, role, lab, presence, lastSaved}], version, source, notice?, warnings }, spec: { present, version, saved, by, route: {route, via, from, at}, title, goal, decisions, warnings: [{line, text, reason}], sha256, newer? }, tasks: [{ id, title, state, needsYou, by, byAgent, pr: {label, url}|null, review, reviewAgent, needs, after, note, merge, since, source, givenBackBy?, reportNote?, reviewed?: {result: approved|changes-requested, agent, by, at, outdated, commit?, note?}, otherReports, handoff: {saved, headline, agent, name, route}|null }], counts: {todo, in-progress, in-review, merged, blocked, canceled, done}, needsYou: [ids] }`.
- **Done (v4.22.0).** A task whose assignee reported `done` carries `done: true` (absent when false). Its `state` is `done` with no pull request and no review asked, or once the named reviewer approved; otherwise `in-review` (`needsYou: 'merge'` only with `merge: you` and an unmerged pull request). `saves[].tasks[].state`, live events and `presence.task` may also say `done`.
- Off: `{ ok, on: false, eligible, agents, version }` (`eligible`: 2 or more agents; `version` is the record's, 0 when never set — Setup sends it back as `expect`). A task's `handoff.agent` (`<scope>/<machine>`) and `saved` open its full text through `GET /api/memory/:domain/:project/handoff?stream=<scope>&computer=<machine>&at=<saved>`. An unreadable `project.json` adds `error: 'meta-unreadable'` and a `notice`: orchestration reads off, a role is never guessed. Two different starts of one project that met in a Backup add `error: 'start-conflict'` and a `notice` (v4.26.0): off until one of them is undone.
- A task's `state` is decided by one rule (`taskBoard`, `src/brain/spec.js`): the Spec is the base; Merged and Canceled come only from it; otherwise the assignee's newest report newer than the Spec wins (`released` reads To do, `givenBackBy`); another agent's report never moves a task (`otherReports`, for Pro); Blocked and In review with `merge: you` set `needsYou` (`blocked` / `merge`); a task waiting on another is To do with `after`.
- `reviewed` (v4.20.0) is there only when the agent the plan names as reviewer **reported** a result (`save_working_state` `tasks: [{id, review, of, commit?}]`); without it the review was only asked for. `outdated: true`: it does not cover what is there now (the assignee reported after the report the reviewer read, or after the review when it named none, the pull request changed, or the task went back to work; never on a merged, canceled or given-back task). It never moves the task. In a Team project another person's result has the same form with `from` (`{person, name, agent, computer, asOf}`), `by` is that person's name and there is no `note`.
- `presence`: `in-use-now` (a save within 10 minutes), `used` (within 14 days) or null.
- **Who saved the plan (v4.26.0).** `planSaved: { at, harness, scope, computer, changed: [ids] }`: the save that made this version of the plan. `harness` is the id the save named itself with (null when it named none), which may differ from `scope`, the name it was saved under; `computer` is the computer's name; `changed` are the tasks that save added or changed. Absent when that save is not in the history here, or when another person plans.
- **Named, not here yet (v4.26.0).** `agents[].named: true` with `lastSaved: null`: the list a person started names this agent, and it has not saved yet. It may already plan, build or review. Absent otherwise.
- **Who only checks (v4.26.0).** `agents[].checks: true`: the started list has this agent check, or the plan names it as a reviewer, and no task of the plan is its own. The page says "one checks" instead of counting it as building. Absent otherwise, and in a Team project.
- **What GitHub said (v4.20.0).** A task may carry `github: { state, seenAt, mergedAt?, closedAt? }`, the answer kept on this computer; `state` is `merged`, `open`, `closed` (without a merge), `no-access`, `no-token`, `no-repo` or `unreachable`, and only `merged` ever means merged. An In review task whose pull request is merged reads `state: 'merged'`, `source: 'github'`, `needsYou: null`, `since` = GitHub's time; the plan file is unchanged. The top level carries `github: { ask: true }` only while the route below has something to ask. This GET never asks GitHub.
- **Is it in the cloud? (v4.27.0).** `pass: { state: 'unknown'|'checked', checkedAt, tasks, mainChanged, why? }`, the answer of the last look, kept in memory only; absent when there is nothing to say (`none`). `checked` stands only when GitHub answered every question; it is `unknown` (`why: 'old'`) again after ten minutes. `why` is `no-repo`, `no-token`, `no-right` (the token may not list pull requests), `refused`, `not-found`, `limited`, `unreachable`, `late`, `partial`, `malformed` or `old`; `unknown` carries no task and `mainChanged: null`, and `ended: [task]` when the last look saw tasks merged, closed or finished that nobody sent again since. A task is `{ id, place, lab, since, pr }`: `place` is `cloud` (with `taken`: true only when GitHub shows an agent's claim branch that still holds (not under `pass-moved`, `pass-answered` or `pass-changes`), `since` then being the claim's time or null; false when only the sender's label is there, `since` then being the time it was sent; and `asks: true` when it waits for the person's answer), `here` (extra `onThis: false` when the plan gives it to another computer), `not-sent`, `not-taken` (no claim after 10 minutes for Claude, 75 for Antigravity, which looks once an hour; `order: true` when the order was changed; `stopped: true` under `pass-stop`, also on a task that waits for an answer) or `back` (extra `merged`; `closed: true` when it was closed without a merge). `github.ask` is also there while this has something to ask.

**`GET /api/memory/:domain/:project/plan`** (v4.21.1) — the whole plan, to read. Same guards as `GET …/tasks`; the store finds the file, and nothing else of the request is used. Off: `{ ok, on: false }`. Nothing written yet: `{ ok, on: true, present: false, by, here, from }`. On: `{ ok, on: true, present: true, version, saved, by, here, inherited?, from, whole, bytes, text }`, with `cut: true` when the file is over the store's limit (agents get the same part) and `error: 'unreadable'|'newer'` when it is not a plan this version reads (the text is still there). `whole: false`: another person plans this Team project, so `text` is only the goal, the decisions and the tasks that reached this computer, `from` says whose they are, and `removed` lists what the store's cleaning took out.

**`POST /api/memory/:domain/:project/tasks/github`** (v4.20.0) — asks GitHub, read-only, about the pull requests of this project's tasks in review. No body. → `{ ok: true, asked, changed }`: `asked` is the number of requests made, `changed` says that `GET …/tasks` now answers differently. Only a checked number (`#12`, or the own repository's address) in the repository this computer knows: the project folder's git origin, else the one repository its foundations come from. At most 20 a call, one request at a time for a pull request, 5 seconds between two, silence for as long as GitHub asks. Trouble with GitHub is a state on the task, never an error here and never GitHub's text. **Since v4.27.0** the answer also carries `pass` (above, with `state: 'none'` when nothing was sent), and the body may be `{ pass: true }`: the page was just pressed to take work to the cloud, so GitHub is asked even when no agent reported anything yet. With two tasks in the cloud a look costs 7 requests (5, and one for each task); one more for a task that was open at the last look and is not now, and one when a reported task is not there at all; 1 when no task branch is there; none when nothing was reported or pressed.

**`POST /api/memory/:domain/:project/orchestration/ticket`** (v4.26.0) — Setup only, writes nothing. Body `{on, orchestrator?, excluded?, expect}`; `expect` is the `orchestration.version` you read (0 when never set). → `{ ok: true, ticket, readyAt, expiresAt, before: {on, orchestrator, excluded, version}, after: {on, orchestrator, excluded} }`. The server keeps that choice for the press. Refusals: `moved` (409, carries `current: {version, on, orchestrator}`), `config_unreadable` (409), `invalid-on`, `invalid-expect`, `unknown-agent` (400, the choice has the wrong shape), `readonly` (403), `unexpected_fields` (400).

**`POST /api/memory/:domain/:project/orchestration`** — Setup only. Body exactly `{ticket}` (v4.26.0; anything else is 400 `unexpected_fields`): what the ticket was given for is what is written, on that project only. → `{ ok: true, version, runId }`. `runId` is a Setup run (`kind: 'apply'`, one item `part: 'orchestration'`): Setup's Undo puts `project.json` back by compare-and-swap for 30 days on this computer; the previous bytes are copied first, and a failed copy stops the write. Refusals: the ticket's (below), `moved` (409, carries `current: {version, on, orchestrator}`: it changed after the ticket), `config_unreadable` (409 — an unreadable `project.json` is never overwritten), `unknown-agent` (400 — not an agent with a save on this project, or the orchestrator listed as excluded), `readonly` (403), `unexpected_fields` (400). Turning it off keeps every file.

<a id="the-press-ticket"></a>
**The press ticket** (v4.26.0, `src/routes/press-gate.js`). Both routes above need the Origin of the app's own page and refuse a declared cross-site request (403 `origin_required` or `origin_refused`). A ticket is good for one try within 10 minutes, for its own kind of press; a newer one for the same project voids it, at most 32 are kept, and a restart forgets them all. It proves that the app's own page was pressed on this computer for this content. It does **not** prove that a person did it or read it: a program that runs as that person can do the same, so nothing with a key, money, a deletion or another person hangs on it alone.

| `reason` | Status | `error` |
|---|---|---|
| `ticket_missing` | 400 | This press carries no ticket. Open the page again. |
| `ticket_unknown` | 409 | This press was already used, or The Curator was started again. Look again. |
| `ticket_old` | 409 | This page has been open for more than 10 minutes. Look again. |
| `ticket_early` | 409 | Take a moment to read it first. |

**`POST /api/memory/:domain/:project/not-used`** (v4.24.1) — the project page's *Not used in this project* and *Use it again*. Body exactly `{harness, notUsed}` → `{ok, notUsed: [ids]}`. `409 plans` or `has-task` (with `tasks`) while the harness plans or has an open task; bringing one back is never refused. Writes `project.json` `notUsedHarnesses` and nothing else. `GET /api/setup/projects/:domain/:project` then answers without it, with `notUsed: [{id, name, savedAt}]`; `GET …/tasks` lists its save names in `notUsed`.

**`GET /api/needs`** — the ◆ rows orchestration adds to Home's Needs you: `{ ok: true, rows: [{ kind: 'tasks', level: 'amber', title, detail: '1 needs your review · 1 blocked', domain, project, ids, tasks: [{id, why: 'merge'|'blocked'}], fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task, domain, project } } }] }`. Can be put off (`/api/needs/snooze`, v4.26.0).

**`GET /api/needs`** and **`GET /api/presence`** carry `mark` (v4.27.0): one word for the handoffs and reports the answer knows, taken before its reading begins. Two different marks: one of the two answers is older, and Home reads the rows again.

**`GET /api/presence`** gains: on every chip (`here`, `hereIdle`) and every other computer's save, `agent` (`<scope>/<machine>` of its newest save, or null), `role` (`'orchestrator'`|null) and `task` (`{project, id, title, state, as: 'build'|'review'}`|null); per other computer `route` (`'backup'`, or `'lane'` once the fast lane carries it) and `laneAt`; at the top `events: [{kind: 'task-moved'|'arrived', at, from, to, id}]` — `from`/`to` are agent ids, and each event is sent ONCE (a report or Spec change seen for the first time); a cached answer carries `events: []`. `route` is `'lane'` with `laneAt` (when that computer's copy last arrived here) while the fast lane is on here and carries one of its machine ids. `arrived` is a report or a new Spec version a fast-lane copy brought, timed by the lane's receive (`to` is the reviewer or the orchestrator; null with no `id` for a Spec version); a lane report fires `arrived` only, never also `task-moved`.

`taskOn: { domain, project, lastSavedAt?, lastReadAt? }` (v4.27.0) stands beside `task` on a chip or another computer's save ONLY when the task is of another project than the one the row names (`project`): where the task is, and when this row last saved and read that project. Home names that project on the card, so that a card never shows one project beside a task of another.

**`GET /api/setup/connect/travel`** gains `lane: {on, state}` and, per other computer, `via` (`'lane'`|`'backup'`) and `laneAt` (`lane` is GET /api/sync/lane's `on`/`state`, `'off'` included; `laneAt` is that computer's newest lane arrival here, matched by its name).

**`GET /api/setup/connect/overview`**: the `orchestrate` section lists one item per project with 2 or more agents, `orchestrate:<domain>/<project>`, state `off`|`ready`, summary "4 agents use this project" ("4 agents use this project, on 2 computers" when they are on more than one: an agent is a harness on a computer, so every computer's count here, where the project page's Agent harnesses are this computer's) or "Claude Code plans · 3 agents build". Optional: never counted, never a Home row.

**v4.19.0: words and proof.** In `GET /api/setup/connect/overview`, `/item` and `/checklist`, no `words.simple` or `words.pro` carries a raw timestamp (ages come from `shared/format.js`; machine fields such as `route.at` and `checkedAt` stay ISO), and Pro words never repeat a row's name or a harness id. A harness counts as having reached The Curator here when its client label, its parent app or **a save from this computer** says so (`in-use.js proofHereOf`), in the list, its own item and the checklist alike. A harness item's `skills` may be `"not-checked"`: the Claude app, when this computer holds no copy of its account's skills ("Not checked here").

**v4.23.0:** the `connect` section carries `own`: the names of agent harnesses a person once added by hand (`[]` when none). Setup lists them under **Named by you**; **Remove** is `PUT /api/setup/tools`.

### Remove from this computer (v4.18.0)

Connect's reverse, through the same installer (Setup › Agents › the harness › **Remove from this computer…**). It takes out only The Curator's `my-curator` entry from that harness's own settings, and The Curator's two skill folders when no other connected harness on this computer reads them and every file is a known shipped version. It never touches other servers, the rest of the file, instruction files, the brain or working state, and it changes this computer only. Both routes sit under `/api/setup/connect`, take a same-site `Origin` (`403 origin_required` / `origin_refused` otherwise), and work as `/plan` and `/apply` do: a preview with a token, then the write with the token.

**`POST /api/setup/connect/remove-plan`** — body exactly `{harness}`, one of `claude-desktop`, `claude-code`, `antigravity`, `codex`, `opencode` (a custom harness has no writer: 400). Writes nothing. → `{ ok: true, token, expiresAt, platform, harness, label, items: [...], refusals: [item ids], writes: boolean, note }`. `token` is `null` when nothing would be written. Anything else in the body, or an unlisted harness: 400.

**`POST /api/setup/connect/remove`** — body exactly `{token}`. Re-plans from disk under the installer's lock and refuses a changed plan. → `{ ok: true, runId, results, writtenAt, recorded, removed, done, undoWords, noUndoWords }`. The run is a Setup run of the new kind `remove`: every file is copied first, compare-and-swap, read back; **Undo** (`POST /api/setup/connect/undo-plan`, `/undo`, unchanged) puts the entry and the skill folders back for 30 days on this computer. Refusals: 409 `token_invalid`, `token_expired`, `plan_changed`, `busy`, `apply_failed`; 500 `plan_failed`. Afterwards `GET /api/setup/connect/overview` reads that harness as quiet "Not connected here · removed from this computer" (not counted, no notices) until Undo or a new Connect.

**`POST /api/setup/connect/hide`** *(v4.20.0, F35)* — body exactly `{harness, hidden}` (`hidden` a boolean), through the installer's `gate` (Origin required). Hides an agent harness the person does not use, on this computer only (`hiddenHarnesses` in `.curator-config.json`, never backed up), or shows it again. Hiding is refused 409 while something is hidden with it: `hide_connected` (it has a settings entry here: remove it first), `hide_open` (its connection is open), `hide_assigned` (a plan names it), `hide_used` (a credited call or save here in the last 14 days); `words` say it plainly. → `{ ok: true, harness, hidden }`. 400 for any other body or an unknown harness; 409 `config_unreadable`. A hidden harness is no item in `GET /api/setup/connect/overview`; only `connect.hidden` names it, for **Show again**. It shows again by itself when it is connected or used here.

## Working state — Project context (`/api/memory`)

Working state (`domains/<domain>/state/`, v3.17.0; **projects inside a domain since v3.48.0**) is
the store behind the `/next` shell's **Projects** page (called *Agent memory* through
v3.61.1 and *Project context* through v4.2.x — the view's visible name changed in v3.62.0 and v4.3.0, **the path did not**) and the Domains view's
**Projects** sub-section: a brief per project, a per-`(work-stream, machine)` handoff, and an
append-only journal of saves. Served from `src/routes/memory.js` over
`src/brain/working-state.js`.

**A DOMAIN is where knowledge lives (the wiki). A PROJECT is a thing you build.** A project lives
in exactly one domain; a domain can host many. Until v3.48.0 this route used the word "project"
for what was actually a domain — `GET /api/memory` returned one row per domain and called it a
project — which is why the deprecated alias below exists and why index rows now carry **both** a
`domain` and a `project`.

### The route table, and why its order is a correctness property

**The order below is the router's actual registration order** — read it top to bottom rather than
by HTTP verb or resource grouping, because that order is what decides which literal wins a
collision (see below the table).

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/memory` | Every project in every domain, newest first |
| `GET` | `/api/memory/repo-scan?root=<abs>` | **New in v3.61.0**, candidates gain `modifiedAt` **in v3.61.1**. Read-only candidate scan of a checkout — `scanRepoForFoundations` over HTTP; see below. **`?source=remote` (v3.65.0)** scans a GitHub repository instead, with no checkout on this computer. **`?all=1` (v3.68.0)** lists **every** `.md`/`.txt` file found — capped at 200 rows, 4 levels deep, sorted by path — instead of the four-canonical-role heuristic; the two doors' checklist panel always asks for `all=1`, so what you see to tick is everything, not a guess at what matters |
| `GET` | `/api/memory/:domain/projects` | One domain's projects — **unless `?as=project`** (v3.62.0), which makes this handler decline so the detail route below can answer about a project literally called `projects` |
| `POST` | `/api/memory/:domain/projects` | Create a project — `{project, brief?}` |
| `PATCH` | `/api/memory/:domain/projects/:project` | Rename and/or replace the brief — `{rename?, brief?}` |
| `GET` | `/api/memory/:domain/projects/:project/delete-preview` | **v4.26.0.** What deleting a project takes: `{ basis, hasBrief, documents, handoffs, keptTexts, openTasks, hasFolder, othersFollow, team? }`. Read-only |
| `DELETE` | `/api/memory/:domain/projects/:project` | Delete a project — `{confirm, basis}` (`basis` from the preview; `400 preview_required`, `409 changed`). Answers `trash: {kind, id}` for the restore |
| `GET` | `/api/memory/:domain/:project/scopes/:scope/delete-preview` | **New in v3.75.0.** What deleting one work-stream would take — every computer's saved copy, read fresh. Read-only |
| `DELETE` | `/api/memory/:domain/:project/scopes/:scope` | **New in v3.75.0.** Delete one work-stream (every computer's saved copy) to the trash — `{confirm, basis}` |
| `GET` | `/api/memory/:domain/:project/tasks` | **New in v4.18.0.** The Tasks tab and Setup's Orchestrate flow: orchestration, the Spec's head and its tasks with each one's state by the rule (see *Orchestration* below). Read-only |
| `GET` | `/api/memory/:domain/:project/plan` | **New in v4.21.1.** The plan's whole text (`SPEC.md` without its front matter), to read (see *Orchestration* below). Read-only |
| `POST` | `/api/memory/:domain/:project/tasks/github` | **New in v4.20.0.** Asks GitHub, read-only, whether the pull requests of tasks in review were merged — `{ok, asked, changed}` |
| `POST` | `/api/memory/:domain/:project/orchestration/ticket` | **New in v4.26.0.** What that press will do and its ticket: `{on, orchestrator?, excluded?, expect}` → `{ok, ticket, readyAt, expiresAt, before, after}`. Writes nothing |
| `POST` | `/api/memory/:domain/:project/orchestration` | **New in v4.18.0.** Setup › Orchestrate this project only: turn orchestration on or off, `{ticket}` → `{ok, version, runId}`; undoable 30 days on this computer |
| `POST` | `/api/memory/:domain/:project/not-used` | **New in v4.24.1.** `{harness, notUsed}`: the project does not use this agent harness, or uses it again; `409 plans` · `has-task` |
| `PATCH` | `/api/memory/:domain/:project/knowledge/domains` | **New in v3.65.0.** Which wikis this project's knowledge lives in — `{knowledgeDomains}`, a list or `null` |
| `GET` | `/api/memory/:domain/:project/foundations/:slug` | One foundation, verbatim (v3.59.0; gains `?raw=1` in v3.61.0) |
| `PUT` | `/api/memory/:domain/:project/foundations/:slug` | **New in v3.61.0.** Create or replace one kept (written/copied) document, whole — refused **per document** on a copied slug (`ownership-mismatch`, naming the read-only copy's source) **since v3.69.0**, rather than per project; a new slug always succeeds. Gains an optional, **tri-state** `readFirst` in v3.62.0 |
| `PATCH` | `/api/memory/:domain/:project/foundations/:slug` | **New in v3.62.0.** The reading plan and nothing else — `{readFirst}` — on **any** document, kept or copied |
| `DELETE` | `/api/memory/:domain/:project/foundations/:slug` | **New in v3.61.0**, works on any document **since v3.61.1**. Remove one document, behind a name confirmation — on a read-only copy this stops mirroring it, the source file untouched; **since v3.69.0** also reports `group`/`groupRemoved` (below) |
| `POST` | `/api/memory/:domain/:project/foundations/init` | **New in v3.61.0.** Sets a project's **first** foundations manifest, optionally seeding or mirroring in the same call — this governs only a project's initial write, not a lasting restriction (**since v3.69.0** more sources can be added afterward through `add-local`/`add-remote`/`source`). **v3.65.0** adds a `remote`/`tokenSource` arm — a read-only copy born from GitHub with no checkout on this computer — and makes the body strict. **v3.68.0** adds `rechooseEmpty: true` — lets the Add from GitHub door re-choose the source of a project whose manifest already lists 0 documents, but only when the folder (if any) holds no unlisted document either |
| `POST` | `/api/memory/:domain/:project/foundations/add-local` | **New in v3.68.0**, `mode` added **v3.69.0**. *"Add from this computer"* — `{root, files, mode?: 'copy'\|'mirror'}`. `addFoundationsFromFolder` copies (`mode: 'copy'`) or read-only copies (`mode: 'mirror'`) the ticked `.md`/`.txt` files, appended to what is already there; `mode` defaults to `mirror` when the folder is already inside an existing folder source, else `copy`. Refused `too-many-sources` past `MAX_SOURCES_PER_PROJECT = 8` |
| `POST` | `/api/memory/:domain/:project/foundations/add-remote` | **New in v3.69.0.** *"Add from GitHub"* — `{remote, ref?, tokenSource?, files}`. `addFoundationsFromRemote` read-only copies the ticked files, joining an existing GitHub source with the same owner/repo and ref, or opening a new one. Response below |
| `POST` | `/api/memory/:domain/:project/foundations/refresh` | Re-mirror from a checkout (v3.59.0; gains a `files` body in v3.61.0) — **or, in v3.63.0, from the GitHub repository itself** when the checkout is not on this computer. **v3.69.0**: `{group}` refreshes one source, `{}` refreshes every source under one lock (a failing one named and left untouched); body and response below |
| `POST` | `/api/memory/:domain/:project/foundations/source` | **New in v3.65.1**, semantics changed **v3.69.0**. Adds or points a GitHub source: joins an existing GitHub source with the same owner/repo and ref, or opens a new one — it no longer clears a project's only folder source, since a project can hold both. Takes `group` once a project has 2+ sources |
| `GET` | `/api/memory/:domain/:project/capture` | **New in v3.63.0.** The honesty meter, shown on screen as **Agent connections** since v3.74.0 (*Agent sessions* v3.70.0–v3.73.x; the route and the store's `captureFacts` keep the old name) — how many bridge connections ran for this project, how many read, how many saved. A connection is one MCP server process, not a conversation |
| `GET` | `/api/memory/:domain/:project` | One project's brief plus its state |
| `GET` | `/api/memory/:project` | **Deprecated** alias for that domain's default project |

A domain slug and a project slug are drawn from the same alphabet, so `/api/memory/lumina` is
genuinely ambiguous on its face. Express matches by **segment count**, which is what makes the
disambiguation structural rather than a heuristic. Two literals collide with a legal project slug:
`projects` itself, which would shadow `GET /:domain/:project` for a project of that name, and — new
in v3.61.0 — `repo-scan`, which has the same one-segment-past-`/api/memory/` shape as the deprecated
`GET /:project` alias. **Both are refused as a project name by this router's own
`RESERVED_PROJECT_NAMES`** (`projects`, `repo-scan`, `project.md`, `journal.jsonl`, `foundations`)
— a set this file, not the store, maintains, precisely because `projects` and `repo-scan` are
collisions this ROUTER's URL shape creates and the store has no reason to know about. **The store
keeps its own, narrower set** (`project.md`, `journal.jsonl`, `current.md`, `foundations`, and —
new in v3.65.0 — `project.json`: the names of its own on-disk entries), so a project directory literally named `repo-scan` created out
of band (by an agent writing state directly, say) is refused by the router's create/rename routes
but not by the store's `initFoundations` — it would still be listed and still readable by every MCP
tool. Since v3.62.0 its detail URL is reachable too: `repo-scan` has always had a two-segment detail
URL that the one-segment alias never shadowed, and `projects` is now reachable through `?as=project`
(below). What reserving the name still buys is that this app never *mints* such a project.

#### `?as=project` — one path, two resources, and the caller names which (v3.62.0)

The second segment `projects` is genuinely ambiguous, and reserving a name could never fix the one
case that mattered. A domain's **own** project is not minted — it exists because the domain does,
and its slug **is the domain name** — so a domain called `projects` has a project called `projects`,
and `/api/memory/projects/projects` is one URL naming two live resources: the Domains view needs the
list, the Project-context view needs the detail. v3.57.0 recorded it and v3.61.0 recorded it again,
each time imprecisely as *"a project literally named after its domain is unreachable on the
2-segment read"*. **That was wider than the truth.** `/alpha/alpha` has always resolved, because the
literal in the route is `projects`, not `alpha`; the unreachable set was exactly *any project named
`projects`* — which, for the domain's own project, means the domain called `projects`, the
maintainer's own.

| Request | Answers |
|---|---|
| `GET /articles/projects` | the list — **unchanged** |
| `GET /projects/projects` | the list — **unchanged** |
| `GET /projects/projects?as=project` | the **detail read** of the project called `projects` |
| `GET /articles/projects?as=project` | the detail read of a project called `projects` in `articles`; **404 `project_not_found`** when there is none |
| `GET /articles/projects?as=list` | the list, said explicitly |
| `GET /articles/projects?as=projct` | **400 `invalid_as`** |

`as=project` makes the list handler call `next()` and Express continues to
`GET /:domain/:project`, which re-parses its own params. **The default is byte-identical to what
shipped**, on every domain, so no existing caller can now be answered differently; the only way to
reach the other resource is to ask for it by name.

**An unrecognised value is a 400 rather than an ignored field**, deliberately unlike `?open=newest`,
which this router *does* ignore when it does not recognise it. The difference is what a mistake
costs: `open` picks how much of one resource to send, while `as` picks **which resource** — so
silently serving the list to somebody who typed `as=projct` is the exact failure this parameter
exists to remove. The two accepted values are exported as `AS_LIST` / `AS_PROJECT`
(`src/routes/memory.js:1386`) so a suite pins the literal rather than re-typing it.

A new path (`…/project/…`) was refused instead: it would be a second public shape for a read that
already has one, on a router already carrying one deprecated alias it is trying to retire. `as` is
additive — no existing URL changes meaning.

### Which tiers the app may write

**Tiers 2 and 3 — the per-`(work-stream, machine)` `current.md` and its `journal.jsonl` — have
exactly one writer: an agent, through the MCP's `save_working_state`.** That single-writer
property is what makes the per-machine layout safe: two computers never write the same file, so
Backup's `git pull --no-rebase -X theirs` never has a conflicting hunk to resolve away
silently. Nothing in this router writes them, and nothing here can — the store functions it calls
do not reach them. A handoff is worth something because an *agent* observed it, and a human edit
arriving under the last agent's harness/model provenance line would take that away.

**Tier 1 — `<project>/project.md`, the brief — is the human's, and always was.**
[working-state.md](working-state.md) has said since v3.17.0 that a human edits it by opening it in
Obsidian; editing it in the app is the same edit through a nicer door, stamped
`authoredBy.kind: 'human'`. So the write surface here is: create / rename / delete a project, and
replace a project's brief. Four operations, all tier 1.

**Tier 0's curator-owned documents joined the human's write surface in v3.61.0 — `init`, `PUT` and
`DELETE` under `…/foundations/`** — for exactly the same reason and under exactly the same stamp:
one ownership per project, enforced by the store before any write reaches disk (so an app edit is
*structurally* incapable of landing on a repo-owned read-only copy's *content*), and a write from here
always carries `authoredBy.kind: 'human'`, never an agent's harness and model. `PUT` still refuses
a read-only copy outright — editing its content would make two writers of one file, exactly the property
the ownership gate exists to protect.

**`DELETE` is the one asymmetry, since v3.61.1: it works on either ownership.** Removing a
manifest entry is not a claim about a document's content, it is the decision to stop mirroring or
keep it — a different thing from writing content, and the gate for it is the manifest existing at
all (`requireManifest`), not who owns it. `POST …/foundations/refresh` is the older exception and
stays one for the same reason: it is a **byte copy** driven by comparing sha256 against a file on a
named checkout, never a second author composing content, which is the distinction the read-only rule
everywhere else in this file protects — see
[working-state.md's human-edit-surface argument](working-state.md#the-human-edit-surface-a-second-reader-and-writer-and-why-it-is-still-one-writer-per-file)
for the full four-part statement of why none of this reopens a second writer.

**The one property this costs, stated rather than implied away:** `project.md` has no `<machine>`
segment, so it is the one file in the store where two computers *can* produce a conflicting hunk
under Backup. That was already true before v3.48.0 (working-state.md § 2 carves it out);
a second, easier writer makes it easier to reach. Curator-owned foundations share the exact same
property, for the exact same reason (no `<machine>` segment either) — see
[sync.md](sync.md#foundations-and-the-no-machine-segment-bargain-again).

Consequences, all deliberate: the GET routes carry no `guardConcurrent` and register no write
(there is nothing to refuse), while a **rename or delete** — which moves or removes a directory —
is refused with `409` while that domain has a write in flight, using the same `isDomainActive`
predicate as `PUT /api/domains/:domain`. **Reads are allowed on read-only `shared-*` Shared Brain
read-only copies**, exactly as `GET /api/wiki/:domain/page` is; every **write** on a read-only copy is refused with
`403`. The detail read echoes `readonly` so a caller can say so out loud — inside a read-only copy the
state can have been written by another *person* (see the THREAT MODEL block in
`working-state.js`).

### Reading the counts: `scopeCount` means two different things

**`scopeCount` is the number of distinct work-streams on `GET /api/memory` and the number of
`(scope, machine)` pairs on `GET /api/memory/:project`.** One field name, two quantities, inside
one API. Seeded with 2 distinct scopes across 3 pairs, the two routes answer `2` and `3` to the
same field name.

This is not an asymmetry with a reason behind it — unlike the journal limits below, where an
agent pays a context tax per byte and a browser does not, this one is a plain naming collision
with no upside. It is also pre-existing, and it is **not** fixed by redefining either route: the
list route's meaning is pinned by `test-next-memory-view.js` (which asserts
`scopeCount !== savedCopies` there) and the store's meaning, which the detail route spreads
verbatim, is pinned by `test-mcp-working-state.js` §D7. Changing either breaks a guard that is
load-bearing somewhere else.

So **both routes now carry two names that mean one thing each, on either route**:

| Field | Meaning | Where |
|---|---|---|
| `savedCopies` | `(scope, machine)` **pairs** | both routes |
| `distinctScopeCount` | distinct **work-streams** | both routes |
| `scopeCount` | *ambiguous* — pairs or work-streams depending on the route | both routes, **legacy** |

Read `savedCopies` and `distinctScopeCount` and it stops mattering which route answered.
`scopeCount` is kept for compatibility and is the name to stop reading.

**A "showing N of M" note must compare against `savedCopies`.** The index cap and
`scopesTruncated` apply to pairs, so pitting a shown pair count against a work-stream count can
render as *"showing 3 of 2"*.

Both counts are taken **before** the cap, from the store's uncapped pair list, so either may
legitimately exceed `MAX_INDEX_ENTRIES`. Deriving a distinct count from the returned rows
instead reports the *cap* as though it were a measurement — a project with 65 scopes rendering
as `60`, with no truncation marker on that number and five work-streams a picker built from it
could not reach. Truncation describes the **list**; it never describes a count.

Every byte is capped at the source rather than re-capped here: `readWorkingState` reads
`current.md` through `MAX_STATE_BYTES` (48 KB), the brief through `MAX_BRIEF_BYTES` (32 KB), and
the journal through `MAX_JOURNAL_TAIL_BYTES` with an entry cap of `MAX_JOURNAL_ENTRIES` (50);
`listWorkingScopes` caps at `MAX_INDEX_ENTRIES` (60) pairs. This route adds exactly one bound of
its own — `MAX_PROJECTS` on the index — because a second set of limits maintained here would
drift from the store's.

### GET /api/memory

"Which of my projects have context saved, and how fresh is it?" No parameters.

**One row per PROJECT, across every domain, newest first** (v3.48.0; it was one row per domain).

**A domain's own project is omitted when it has neither a brief nor a save.** That is the
store's decision, not this route's, and the route defers to it rather than keeping a second opinion:
one description of "which projects exist" is shared by this route, the Domains view's Projects list
and the menu-bar widget, and a row describing an empty tree is noise on a screen whose job is
"which project". A project someone *created* is always a row — `createProject` always writes a
`project.md`, so it always has a brief. Up to v3.47 this route emitted a row per domain
unconditionally; that changed in v3.48.0.

The cost is that an empty `projects` array is ambiguous — no domains, or domains with no working
state yet — so **`domainsScanned`** rides along and says how many domains were looked at. A view
that told a user with four domains they had none would send them to create a fifth.

Each row is an **allow-list**, not a spread of the store's object: a field the store grows next —
including anything a fellow's backed up file put there — does not reach the wire until it is named
here. Absent facts come back as `null`/`0`/`[]` rather than `undefined`, so a caller can tell
"the store looked and there was nothing" from "this server does not have that field".

**Success response** `200 OK`

```json
{
  "ok": true,
  "projects": [
    {
      "domain": "second-brain",
      "project": "lumina",
      "isDefaultProject": false,
      "hasBrief": true,
      "briefBytes": 4120,
      "briefUpdatedAt": "2026-08-20T09:12:44.000Z",
      "briefWrittenAt": "2026-08-20T09:12:43.871Z",
      "briefAuthoredBy": { "kind": "human" },
      "layoutWarning": null,
      "scopeCount": 2,
      "distinctScopeCount": 2,
      "savedCopies": 3,
      "scopesTruncated": false,
      "unlistedEntries": 0,
      "unlistedReason": null,
      "lastWriteAt": "2026-08-27T18:03:11.000Z",
      "ageSeconds": 5421,
      "headline": "Docs pass — nine false claims corrected, tests green",
      "harness": "claude-code",
      "model": "claude-opus-5",
      "lastSaveKind": "complete",
      "newestScope": "main",
      "newestMachine": "alices-macbook-pro-9f3c1a20",
      "harnessId": "claude-code",
      "harnessLabel": "Claude Code",
      "tools": [
        {
          "id": "claude-code",
          "label": "Claude Code",
          "raw": "claude-code",
          "writtenAt": "2026-08-27T18:03:11.000Z",
          "writtenAgeSeconds": 5421,
          "lastWriteAt": "2026-08-27T18:03:11.000Z",
          "ageSeconds": 5421
        }
      ],
      "harnessShared": false,
      "harnessSharedScopes": [],
      "harnessScanned": 3
    }
  ],
  "total": 6,
  "truncated": false,
  "layoutWarning": null,
  "domainsScanned": 4
}
```

Elided from the sample for length, and on every row: `writtenAt` / `writtenAgeSeconds` (the
agent's own clock, `null` where the journal carries none — see below) and `lastSaveNotes`.

`harnessShared` / `harnessSharedScopes` / `harnessScanned` report **two different tools writing
into one `(scope, machine)` folder**, where each save overwrites the other's work. The store's
project row cannot see it — it reads one journal tail, the newest pair's, and this is a property
of a work-stream's whole journal — so this route pays for it with one work-stream index per
returned row. `harnessScanned` is the number of pairs that verdict actually opened, named
separately so a cap can never read as a census.

**On this route `scopeCount` counts distinct work-streams**, so it equals `distinctScopeCount`
and differs from `savedCopies` whenever a scope is saved on more than one computer — one
work-stream backed up from a laptop and a build box is one work-stream and two copies. It means
something else on the detail route: see
[Reading the counts](#reading-the-counts-scopecount-means-two-different-things) above, and
prefer `savedCopies`/`distinctScopeCount`. (The route keeps a fallback that derives the
distinct count from the returned rows if the store field is absent; it degrades to the old
undercount rather than to a crash.)

`unlistedEntries` counts directory entries under `state/` whose **names** the store cannot
address (see [working-state.md § 3](working-state.md#what-the-read-discloses-about-itself) for
the rule), and `unlistedReason` is the actionable sentence naming the fix, `null` when there is
nothing to report. Without them a screen can say *"nothing saved for this project yet"* over a
real handoff sitting on disk unread, and the advice that follows a false negative is to save,
which writes to the slugged path and pages nothing links to the original. `0` means "we looked and every entry
here is addressable" — never "we did not look".

`newestScope`/`newestMachine` exist so a caller can open the freshest handoff in one further
request instead of a round-trip to discover the scope and a second to read it. (`scope=latest` on
the detail route does the same job server-side.)

**`harnessId`/`harnessLabel`** (v3.74.0) sit beside `harness` — `harness` keeps the agent's own,
unnormalised spelling (whatever string it passed), while `harnessId`/`harnessLabel` are that same
speaker's tool run through `normaliseHarness()`, so `Claude Code` and `claude-code` collapse to one
id/label pair and `claude-desktop` stays a distinct tool from `claude-code`. Both are `null` when
the newest pair named no tool.

**`briefWrittenAt`** (v3.76.0) is the brief's **own** stamp — its provenance comment's `on=`, or
the structured door's `_Updated: <ISO>_` header line — and `null` for a brief typed by hand with
neither. `briefUpdatedAt` is unchanged: the **file's** mtime, which a hand edit, a `git pull` or a
restore all move. The Context view leads with `briefWrittenAt` and adds the file's time only when
the two differ by more than two minutes. The same fact is `brief.writtenAt` on the detail read
(`GET /api/memory/:domain/:project`), beside `brief.updatedAt`, and `briefWrittenAt` on the MCP's
`list_projects` rows.

**`tools[]`** (v3.74.0) is every NORMALISED tool that has saved into this project, newest first,
capped at 6 entries (`PROJECT_TOOLS_MAX`) — built by `toolsOf()` in `src/routes/memory.js` over the
same work-stream index `harnessShared`/`harnessScanned` already pay for, so it costs nothing extra.
A pair that named no tool is left out. **Since v3.76.0 it reads each pair's JOURNAL as well as its
current copy** (`listWorkingScopes(…, {withSaveTimes: true})` — the same tail, no extra read): a
handoff is one file per (scope, computer), so when a second tool saves into a pair the first tool's
copy is replaced, and a list built from current copies alone dropped that tool while it had saved
minutes earlier. Every journal save is offered with its own tool and its own `at`, so each tool's
entry carries its newest save anywhere in the project, and the Context sidebar's 24-hour Active
test reads those stamps. Each entry:

| Field | Type | Meaning |
|-------|------|---------|
| `id` | string | The normalised tool id (`normaliseHarness().id`) |
| `label` | string | The normalised display label |
| `raw` | string | The agent's own unnormalised spelling for this pair |
| `writtenAt` | string \| `null` | The agent's own declared save clock (ISO) |
| `writtenAgeSeconds` | number \| `null` | Age off that same clock |
| `lastWriteAt` | string \| `null` | The file's mtime clock (ISO), the fallback when `writtenAt` is absent |
| `ageSeconds` | number \| `null` | Age off the file's mtime clock |

Ordering picks the newest reading on a single clock per tool (the agent's stamp first, falling back
through `writtenAgeSeconds`, `lastWriteAt`, `ageSeconds` in that order) — never a mix of two tools
compared on two different clocks.

`lastWriteAt`, `ageSeconds` and `headline` are **`null` when nothing has ever been saved** — never
`0` and never an epoch date. A fact and its absence stay distinguishable.

`isDefaultProject` marks **the domain's own project**, whose slug *is* the domain name and whose
tree is the state root itself — `state/<scope>/<machine>/…`, with no project folder. That is where
it lives permanently, for a tree written today as much as for one written before v3.48.0: the
store's `projectPrefix` is a pure string comparison and no reader or writer probes the disk to
decide a layout, so there is no migration, no half-migrated window, and a legacy tree keeps working
with older app versions on other computers.

It is also **the one project that can be neither renamed nor deleted** — its directory holds every
named project too, so renaming it would move them all and deleting it would take them all. Both
refuse with `reason: "default-project"`, and the Domains view renders neither control on that row.

(The field was called `isLegacyDefault` on the route contract this shipped against. That name
asserted a migration that does not exist, and it was corrected before release — no shipped version
ever emitted it.)

`briefAuthoredBy` is `null` when the store cannot say who wrote the brief (every pre-v3.48.0
brief, which predates provenance entirely). It is **not** guessed as `owner`: not knowing and
knowing it is the owner's are two different facts.

Capped at `MAX_PROJECTS` (200) rows; `total` reports the real count and `truncated` says whether
the cap bit.

**Error responses**

| Status | Condition |
|--------|-----------|
| `500` | Domain listing or filesystem read error (`{ok: false, error}`) |

### GET /api/memory/:domain/projects

One domain's projects — the endpoint the Domains view's **Projects** sub-section renders from.
Rows are exactly the shape above, minus the redundant per-row `domain`.

**`domainNeeded` (v4.10.1), on this list and on `GET /api/memory`'s rows:** present and `true` only
on a row whose project NAME is in more than one domain (the store's `project_ambiguous` rule), absent
otherwise. **Copy agent instructions** composes the block with the domain named at both calls when it
is set.

**Success response** `200 OK`

```json
{
  "ok": true,
  "domain": "second-brain",
  "projects": [ "…as above…" ],
  "total": 3,
  "truncated": false,
  "unlistedEntries": 0,
  "layoutWarning": null,
  "readonly": false,
  "canWrite": true
}
```

**`canWrite` answers the question a view actually has** — *may I write here?* — in one field
rather than one the view would have to derive. Today it is `false` exactly when the domain is a
read-only Shared Brain, whose write routes answer `403`; rendering a full set of controls
whose every button answers `403` is worse than rendering none. It is kept as its own field rather
than collapsed into `!readonly` at the view because it answers the view's question, and the two
stop being the same question the moment another refusal is added.

`total` is the **store's** count, taken before its own cap, so a truncated list still says how many
there are. `unlistedEntries` and `layoutWarning` describe what the store would not address in this
domain's `state/` tree, counted rather than silently skipped.

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain (`{ok: false, reason: "unknown_domain"}`) |
| `500` | Filesystem read error |

### POST /api/memory/:domain/projects

Create a project. Body: `{ project, brief?, foundations? }`. Tier 1 only by default — it creates
the project's directory and, if a brief was supplied, its `project.md`. It never touches a
work-stream or a journal.

**Success response** `201 Created`

```json
{ "ok": true, "domain": "acme", "project": "lumina", "created": true,
  "markerLine": "acme/lumina",
  "foundations": { "…": "…the wire shape (`foundationsWire()`), or null…" },
  "refresh": { "…": "…the mirror step's own report (`refreshWire()`), or null…" },
  "foundationsError": null }
```

`markerLine` is what goes into a `.curator-project` file at the project's root folder so an agent
knows which project to resume — always present, even when `foundations` was never requested, and
composed by the store with a `"<domain>/<project>"` fallback so an older store can never make the
field absent. `foundations` is `null` unless the `foundations` body field was sent AND the tier-0
step succeeded; `refresh` is the read-only copy step's own report (only present when `foundations.files` was
non-empty on the `repo` arm), `null` otherwise; `foundationsError` is `{reason, message}` when the
tier-0 step was requested and failed — see below.

| Status | Condition |
|--------|-----------|
| `400` | `invalid_project` (fails the store's own `isSafeSegment`: lowercase letters, digits, `.` `_` `-`, up to 64 characters, no `..`), or `reserved_project`, or `brief_too_large` |
| `403` | `readonly` — a Shared Brain |
| `404` | Unknown domain |
| `409` | The project already exists |

Every one of those refusals happens **before the store is called**. An omitted or empty `brief` is
sent as *absent*, not as an empty string — an empty string is a brief the user wrote nothing in.
The store then seeds `project.md` from a four-heading template that says it is not a schema, so a
new project is never invisible to its own store.

The write is stamped **`authoredBy.kind: "human"`** whether the brief was typed or seeded, which is
what the store's brief-authority reading looks for: a brief that reads as the owner's carries their
standing instructions, one an agent wrote reads as `commissioned`.

The store adds refusals of its own, forwarded with their `reason` intact and their prose on both
`message` (the store's key) and `error` (this router's, and the one the shell renders): a name that
is already a work-stream of the domain's own project, or the domain's own name, is
`reserved-project`; an existing name is `project-exists`; a write lock held by something else is
`locked` and answers `409`.

**New in v3.61.0: `foundations`** — `{ ownership, repoRoot?, files?, seed? }`, run **after** the
brief write succeeds. This is the start-a-project ownership choice ([user-guide.md](user-guide.md#start-a-project)),
folded into project creation as one gesture rather than a second request. **The project always
exists after this call, even when `foundations` fails** — a foundations-tier problem (an
unreachable checkout, say) is disclosed in `foundationsError: { reason, message }`, never a `5xx`
and never a rollback of the project that was just created; `foundations` is `null` in that case, and
both the project's brief and its existence are unaffected. When `foundations` is omitted entirely,
both response fields are `null` and nothing about tier 0 is touched — a caller that does not opt in
sees no new behaviour at all.

### GET /api/memory/repo-scan?root=`<abs>`

**New in v3.61.0.** Read-only. `scanRepoForFoundations(root)` over HTTP — proposes candidate
foundation documents from a checkout (or a plain folder; it does not need to be a git repository),
it never decides anything. Backs the **Find documents** picker on both the create form and an
existing project's Foundations block.

**Query parameters**

| Parameter | Description |
|-----------|-------------|
| `root` | Absolute path to the checkout or folder to scan. Resolved and validated **before** any directory is read — a relative path, or one that does not exist, is refused rather than resolved against the server's own working directory |
| `domain`, `project` | **New in v3.69.0, optional — both or neither** (`400 project_required` if only one is sent). When named, each candidate is annotated against that project's actual documents: `alreadyAdded`, `alreadyAs`, `landsAs` (below) |
| `mode` | **New in v3.69.0.** `copy` or `mirror` — required together with `domain`/`project` (`400 invalid_mode` otherwise); changes what "already added" and `landsAs` mean, since a copy and a read-only copy land differently |
| `all` | **v3.68.0.** `1` lists every `.md`/`.txt` file found (capped at 200, 4 levels deep, sorted by path) instead of the four-canonical-role heuristic; the checklist panel always sends it |

**Success response** `200 OK`

```json
{
  "ok": true,
  "root": "/Users/you/code/your-project",
  "candidates": [
    { "path": "docs/architecture.md", "bytes": 8120, "suggestedRole": "architecture",
      "suggestedSlug": "architecture.md", "tooLarge": false, "matchedBy": "docs-folder",
      "firstHeading": "Architecture", "modifiedAt": "2026-09-01T14:22:03.000Z" }
  ],
  "truncated": false,
  "cap": 200,
  "maxDepth": 4,
  "maxDocumentBytes": 524288
}
```

Candidates are found under three rules, unioned: **(a)** every `.md`/`.txt` under a `docs/` or
`doc/` folder, three levels deep; **(b)** every `.md`/`.txt` anywhere in the tree, four levels deep,
whose basename matches the same role words the suggestion heuristic uses; **(c)** every `.md`
inside a folder literally named `adr`, `adrs`, `decisions`, `architecture` or `rfcs`, four levels
deep. `.git`, `node_modules`, `vendor`, `dist`, `build`, `target` and dotfolders are skipped
throughout, symlinks are not followed **out of** the named root, and the list is capped at 200
entries (`truncated: true` beyond that) sorted by suggested-role rank then path. `path` is always
**relative to `root`**, forward-slash, never an absolute path a client could round-trip into
reading somewhere else. `firstHeading` is the file's first `# ` line (≤ 120 characters, read from
the first 4 KB only) so a picker can show a title beside a path; a file with no such line omits it
rather than inventing one. `tooLarge: true` marks a candidate over the 512 KB per-document cap —
still listed, so the person choosing sees *why* it is unavailable rather than wondering where it
went, but disabled at the picker.

**`modifiedAt` — new in v3.61.1.** The source file's own `mtime`, as an ISO string, read off the
same `stat` call the scan already makes for `bytes` — no second syscall. `null` when the timestamp
is missing or is not a real date, computed the same way whether or not the row is `tooLarge`, so the
field means one thing on every row rather than "absent = refused" on some and "absent = unknown" on
others. It answers the one question a size and a suggested role cannot: is this document still
maintained. The picker renders it as an age on the app's one freshness scale; it never reorders the
list — the sort stays role rank then path.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `invalid_root` — `root` is missing, empty, not a string, contains a NUL byte, or is not an absolute path. `project_required` — `domain` sent without `project` or vice versa. `invalid_mode` — `mode` sent as something other than `copy`/`mirror` |
| `409` | `repo_unreachable` — the path does not exist, or is not readable, from this computer |

**With `domain`, `project` and `mode` named (v3.69.0)**, each candidate also carries `alreadyAdded`
(boolean — true if this exact path, under this mode, is already part of the project),
`alreadyAs` (the slug it is already added as, or `null`), and `landsAs` (the slug it would land
as if ticked now — a name already taken by another source gets a readable suffix, e.g.
`architecture-lumina.md`, rather than colliding). The top-level response also carries
`inGitCheckout` (boolean — whether `root` is itself inside a git checkout, which the app's local
Add panel uses to default the Keep in step / Copy once radio) and `group` (`{id, label, created}`
— which source group this scan would land in, or a new one).

#### `?source=remote` — the same picker for a computer with no checkout

```
GET /api/memory/repo-scan?source=remote&remote=owner/repo[&ref=][&path=][&tokenSource=]
```

**New in v3.65.0.** The sibling arm of the same route — `scanRemoteForFoundations` over HTTP —
lists what a **GitHub repository** has that could become a foundation, for the computer that has no
checkout to point `?root=` at. It stays a `GET` because it writes nothing, and it costs exactly
**two requests to GitHub whatever the repository's size** (the ref, then one recursive tree) —
**no blob is fetched**, which is the whole reason this is offered at all rather than a form that
asks the owner to type paths by hand. It is still an action with a button, never a poll: it touches
a rate limit and a credential file, the same rule [`…/foundations/refresh`](#post-apimemorydomainprojectfoundationsrefresh)
states.

**Query parameters**

| Parameter | Description |
|-----------|-------------|
| `remote` | The repository, as `owner/repo`, or the `https://` or `git@` URL git prints for the remote |
| `ref` | Optional branch, tag or commit. Sent **beside** `remote`, never inside it — git prints neither a branch nor a folder in a remote URL, so a caller holding the repository as a string has nowhere else to put it |
| `path` | Optional folder inside the repository to scan, same reasoning as `ref` |
| `tokenSource` | `'config'` (default) or `'sync'` — **which file on this computer** to read the GitHub read token from. Never a token itself: no token crosses this route, exactly as on the init and refresh routes below |

**Success response** `200 OK`

```json
{
  "ok": true,
  "root": null,
  "source": "remote",
  "remote": { "owner": "you", "repo": "your-project", "ref": "main", "path": null },
  "commit": "9623343f…",
  "tokenSource": "config",
  "candidates": [
    { "path": "docs/architecture.md", "bytes": 8120, "suggestedRole": "architecture",
      "suggestedSlug": "architecture.md", "tooLarge": false, "matchedBy": "docs-folder",
      "firstHeading": null, "modifiedAt": null }
  ],
  "truncated": false,
  "cap": 200,
  "maxDepth": 4,
  "maxDocumentBytes": 524288,
  "requests": 2
}
```

`root` is always `null` on this arm — no folder on this computer was read. The same three rules
admit a candidate as the local scan (a `docs`/`doc` folder, a role-matching basename, an
`adr`/`adrs`/`decisions`/`architecture`/`rfcs` folder), applied to the path **below** `remote.path`,
so naming `docs/` as the folder does not make every file in the repository match the `docs-folder`
rule. `path` is repository-relative, exactly the shape the picker will send back in `files` to
[`…/foundations/init`](#post-apimemorydomainprojectfoundationsinit) or
[`…/foundations/refresh`](#post-apimemorydomainprojectfoundationsrefresh).

**`firstHeading` and `modifiedAt` are always `null` on this arm — deliberately, and this is "not
read", not "missing".** A git tree entry carries neither a heading preview nor a timestamp the way
a local file read does; reading either would cost a blob fetch per candidate, which is exactly the
per-file network cost this route exists to avoid. The local form (`?root=`) is **unchanged** and
still reports both.

**Error responses** — the same table [`…/foundations/refresh`](#post-apimemorydomainprojectfoundationsrefresh)
uses for its own remote arm, because one client reads both doors through one vocabulary: `403`
`unauthorised`, `404` `remote-not-found`, `409` `no-token`, `429` `rate-limited`, `502`
`remote-tree-truncated` / `remote-http` / `remote-unreachable` / `remote-too-large`, `500`
`remote-unavailable`, `400` `invalid-remote` — a `remote` that is not a usable owner/repo, URL, or
branch/folder pair.

### POST /api/memory/:domain/:project/foundations/init

**New in v3.61.0.** Sets a project's foundations **ownership**, once — `initFoundations` over HTTP.
The setter behind both halves of [Start a project](user-guide.md#start-a-project): the create
form's ownership choice, and the same choice re-offered from an existing, ownerless project's
Foundations block.

**Body**

```json
{ "ownership": "curator", "seed": true }
```
```json
{ "ownership": "repo", "repoRoot": "/Users/you/code/your-project", "files": [{ "path": "docs/architecture.md", "role": "architecture" }] }
```

**A read-only copy born remote — new in v3.65.0**, no checkout on this computer at all:

```json
{ "ownership": "repo", "remote": "owner/your-project", "files": [{ "path": "docs/architecture.md", "role": "architecture" }] }
```

| Field | Meaning |
|---|---|
| `ownership` | `'repo'` or `'curator'` — no third value, and no default: an omitted or unrecognised value is refused rather than guessed |
| `repoRoot` | **`repo` only**, and mutually exclusive with `remote`. The checkout (or plain folder) to read-only copy from. Refused on the `curator` arm — `root_not_allowed` — because a curator-owned project has no checkout to name |
| `files` | **`repo` only.** Candidates to read-only copy in the same call, typically the ticked rows from a `repo-scan` response — `[{ path, role? }]`. May be empty; the manifest is still written (see below) |
| `seed` | **`curator` only**, default `true`. `false` sets ownership without writing the four skeleton documents — an empty curator-owned project, ready for **Add from this computer**, **Write a document** or **Choose a file…** instead |
| `remote` | **New in v3.65.0. `repo` only**, and mutually exclusive with `repoRoot` — a read-only copy has one source, and choosing it is the decision this call records. Names a **GitHub repository with no checkout on this computer**: `{owner, repo, ref?, path?}`, or a string — `owner/repo`, an `https://` URL, or a `git@` URL. Refused on the `curator` arm (`remote_not_allowed`), and refused together with `repoRoot` (`root_and_remote`) |
| `tokenSource` | **New in v3.65.0.** `'config'` (default) or `'sync'` — **which file on this computer** to read the GitHub read token from, never the token itself: `'config'` is the read-only `githubReadToken` in Settings, `'sync'` is Backup's own PAT, offered because a classic back up token can read every repository the user owns and was granted for something else. Anything else is `400 invalid_token_source` |
| `rechooseEmpty` | **New in v3.68.0.** Only the literal `true` is honoured; anything else is treated as omitted. Lets this call re-choose the source of a project whose manifest **already** lists 0 documents (the Add from GitHub door's `init` mode on an existing-but-empty project). Still refused `ownership_set` — the source stays whatever it already was — when the project's folder holds any document the manifest doesn't list yet (`hasUnlistedDocument`), so a rescan can't silently orphan a file |

**The body is strict, as of v3.65.0** — exactly `ownership, repoRoot, files, seed, remote,
tokenSource, rechooseEmpty` (v3.68.0) and nothing else; any other field is `400 unexpected_fields`, naming what was sent.
**A `token` field is refused by name, specifically**, rather than falling into the generic
`unexpected_fields` list unremarked: no token ever crosses this route, so a `token` key in the body
must never look accepted, and the refusal spells out that `tokenSource` names which file on this
computer to read it from instead.

**On the remote arm, with `files` named, the repository is read *before* anything is written.**
The ref and the full tree are fetched first; if that read fails outright — the wrong owner, repo or
branch, no usable token, a rate limit, a truncated tree — nothing is written at all, the project's
ownership is still unchosen, and you can correct the mistake and call again. Once the tree is in
hand, each named file is fetched and written **independently**: a file that doesn't resolve inside
the repository, isn't `.md`/`.txt`, or is over the size cap is skipped and reported in the read-only copy
step's own `refused[]` while every other named file is still written and the ownership is still
recorded. **With no `files` at all, the ownership is recorded with zero network calls** — the
manifest carries the remote and nothing else, and the first "Refresh from repo" then copies the
documents.

**Success response** `201 Created`

```json
{
  "ok": true, "domain": "acme", "project": "lumina",
  "ownership": "curator",
  "foundations": { "…": "…the wire shape…" },
  "remote": null,
  "tokenSource": null,
  "seeded": ["architecture.md", "decisions.md", "conventions.md", "roadmap.md"],
  "refresh": null,
  "notes": []
}
```

`ownership` echoes back the decision just recorded (`'repo'` or `'curator'`) — the one field a
caller needs to confirm without re-reading the index. `notes` is the store's own disclosure array
(for example, a budget already exceeded by the seeded skeletons) and is always an array, never
omitted.

**`remote` and `tokenSource` are new in v3.65.0.** `remote` is `{owner, repo, ref, path}` when this
project was born as a remote read-only copy, `null` on every other arm — **where it read-only copies from**, never
a checkout path, since there may be none. `tokenSource` names **which file** the read token came
from, `null` when no token was needed. Neither ever carries a token.

`seeded` lists the skeleton slugs actually written (empty on the `repo` arm, or on `curator` with
`seed: false`). `refresh` carries the read-only copy step's own result (`{ refreshed, added, missing,
refused }`, the same shape `…/foundations/refresh` returns below) when `files` was non-empty on
either `repo` arm — local or remote — `null` otherwise. **A `repo`-ownership call always writes the
manifest, even with an empty `files` list** — naming a project repo-owned with nothing to read-only copy
yet still records the choice; the pre-v3.61.0 refresh route's "empty work list is a no-op"
behaviour is right for a *refresh* and would be wrong here, so `init` does not inherit it. **The one
exception is the remote arm with `files` empty**, where the manifest is written directly rather than
through the refresh step (there is nothing to fetch), and `refresh` stays `null`.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `invalid_ownership` (missing or unrecognised value), `ownership_set` (a manifest already exists for this project — **even one with zero documents in it** — ownership is decided once; **unless `rechooseEmpty: true` (v3.68.0) and the project's manifest lists 0 documents AND its folder, if any, holds no unlisted document**), `root_not_allowed` (`repoRoot` supplied on the `curator` arm), `manifest_unreadable` (a manifest exists but this store cannot parse it — fix or remove `foundations/manifest.json` first), `remote_not_allowed` (`remote` supplied on the `curator` arm), `root_and_remote` (both `repoRoot` and `remote` named — one source, chosen once), `invalid_token_source`, `unexpected_fields` (a field outside `ownership, repoRoot, files, seed, remote, tokenSource, rechooseEmpty` was sent), and, from the remote arm's own read, `invalid-remote` (a repository/ref/path that is not a usable form) |
| `403` | `readonly` — a Shared Brain; or, from the remote arm's own read, `unauthorised` — the stored credential cannot read that repository |
| `404` | Unknown domain or project, or — from the remote arm's own read, in the store's own hyphenated spelling, exactly as `…/foundations/refresh` reports it below — `remote-not-found` |
| `409` | `repo_unreachable` — neither `repoRoot` nor a reachable checkout can be read from this computer (the local arm); `no-token` — no token in the named file (the remote arm) |
| `429` | `rate-limited` — GitHub's own limit, not this app's |
| `502` | `remote-tree-truncated`, `remote-http`, `remote-unreachable`, `remote-too-large` — upstream conditions; nothing here is malformed and nothing is broken locally |
| `500` | `remote-unavailable` |

**The remote arm's own read refusals — `unauthorised`, `rate-limited`, `remote-tree-truncated`,
`remote-http`, `remote-unreachable`, `remote-too-large`, `remote-not-found`, `invalid-remote`,
`no-token`, `remote-unavailable` — cross the wire in the *store's own hyphenated spelling*, not this
route's underscored one**, and share the exact same status table
[`…/foundations/refresh`](#post-apimemorydomainprojectfoundationsrefresh) uses for its own remote
arm below — deliberately, so one client branch reads a refusal from either door alike. Only this
route's own three refusals (`remote_not_allowed`, `root_and_remote`, `invalid_token_source`) are
translated to underscored form, the same as every other tier-0 refusal this file documents.

### POST /api/memory/:domain/:project/foundations/add-local

**New in v3.68.0.** *"Add from this computer"* — the local door's commit, when it isn't better
served by `…/foundations/init` (an empty project) or `…/foundations/refresh` (adding more inside an
existing folder read-only copy by naming its recorded remote — the UI picks the right one via
`buildAddCommit()` in `shared/foundations-add.js`). `addFoundationsFromFolder`
over HTTP: copies the ticked files from a folder into an empty or curator-kept project (**appended,
never replacing** an existing document), or read-only copies them into a folder read-only copy from **inside that
read-only copy's own folder only** — a path outside it is refused, never silently rebased.

**Body**

```json
{ "root": "/Users/you/notes", "files": [{ "path": "architecture.md" }, { "path": "decisions.md" }] }
```

The body is strict — exactly `root, files` — any other field is `400 unexpected_fields`. Every path
rule the store already enforces for a read-only copy applies here too: `root` must be absolute, resolved
through `realpath`; each file must resolve **inside** `root`, lexically and through symlinks; only
`.md`/`.txt`; a regular file; capped at 512 KB.

**Success response** `200 OK`

```json
{
  "ok": true, "domain": "acme", "project": "lumina",
  "mode": "copy",
  "added": ["architecture.md", "decisions.md"],
  "refused": [],
  "rechosen": false,
  "addedBytes": 4021, "totalBytes": 4021, "budgetBytes": 204800, "budgetExceeded": false,
  "documentCount": 2,
  "foundations": { "…": "…the wire shape…" },
  "notes": []
}
```

`mode` is `'copy'` (an empty or curator-kept project) or `'mirror'` (inside an existing folder
read-only copy). `refused` lists each ticked file that didn't make it, with a reason, `path`, and — over
the size cap — `bytes`/`cap`; a partial add still returns `200`, because *some* documents arrived.
`budgetExceeded` disclosed, never refused — the same "a rejected save loses the document outright"
rule every foundations write follows.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `invalid_project`, `unexpected_fields` |
| `403` | `readonly` — a Shared Brain |
| `404` | Unknown domain or project |
| `409` | `source-is-github` (this project read-only copies a GitHub repository — this door is disabled for it), `outside-mirrored-folder` (a ticked file resolves outside the folder this project already read-only copies), `orphans-present` |
| `422` | `nothing-added` — every ticked file was refused |

### PUT /api/memory/:domain/:project/foundations/:slug

**New in v3.61.0.** Create or replace **one kept (written or copied) document, whole** —
`saveFoundation` over HTTP, `authoredBy.kind: 'human'` always (never an agent's provenance; that is
what `save_foundation` over MCP is for). Backs the Foundations block's editor — **Edit** on an
existing row, or **Write a document** (empty editor or **Choose a file…**) for a new one. **As of
v3.69.0** the gate is checked **per document** (the slug's own `source.kind`), not once for the
whole project — a project that read-only copies can still take a `PUT` for a **new** slug; only a save to an
**existing copied slug** is refused.

**Body**

```json
{ "text": "# Architecture\n…", "title": "Architecture", "role": "architecture", "readFirst": true }
```

**`readFirst` (v3.62.0) is optional and TRI-STATE, and the omitted case is the important one.**
Omit it and the document's current reading plan is left exactly where it is; send `true` or `false`
and it moves. A normalised `false` on every omitted field would silently un-route a document each
time its text was edited, and the owner would watch their reading plan empty itself one save at a
time with nothing to see — so the route allow-lists the field and forwards an absent key as an
absent key. Anything that is not a boolean is `400 invalid_read_first`. The response echoes
`readFirst` and `wasReadFirst`, because a save that *preserved* a flag and a save that *moved* one
are different facts. To change only the flag — including on a **read-only copy**, where this route is
refused — use [`PATCH`](#patch-apimemorydomainprojectfoundationsslug) below.

**`title` and `role` are both optional, on creation as well as on replacement** — the store
(`saveFoundation`) derives whatever is omitted rather than refusing, and it does so **unconditionally
from this call's own input, never from the manifest's existing row**: an omitted `title` is read
from the NEW text's first `# ` heading (falling back to the slug if there is none), and an omitted
`role` defaults to `'other'` regardless of what the document was previously filed under. Sending
either overrides the derived value. This is a consequence of the save being a whole-document
**replace**, not a partial update — there is no "existing value" the store reads back to fill a gap.
The route passes `replace: true` to the store — the store's own 10% destructive-shrink guard is waived
here for the same reason it is waived on the standing-brief route: the editor is seeded with the
document's current text, so a shrink is something a person did to text on their own screen, and the
guard's own remedy ("repeat the call with `replace: true`") is advice a person in a browser cannot
act on.

**Success response** `200 OK`

```json
{
  "ok": true, "domain": "acme", "project": "lumina", "created": false,
  "document": { "slug": "architecture.md", "role": "architecture", "title": "Architecture",
    "bytes": 41200, "sha256": "…", "skeleton": false, "…": "…" },
  "totalBytes": 148230, "budgetBytes": 200000, "budgetExceeded": false,
  "wasSkeleton": true, "readFirst": true, "wasReadFirst": false, "notes": []
}
```

Saving a document that was a skeleton **clears its `skeleton` mark** — reflected in `document`
above and in the very next `GET` of the same document or of the project's Foundations index; a
skeleton is only ever *filled*, never quietly re-marked. `wasSkeleton` is the one-shot fact this
save FILLED a skeleton (computed from the pre-write manifest, not from `document.skeleton` which is
already `false` by the time the response is built) — the field a banner needs to say "Architecture
is written now" rather than just "saved", and `false` on every ordinary re-save of an already-filled
document.

| Status | Condition |
|--------|-----------|
| `400` | `repo_owned` — checked **per document, since v3.69.0** (the slug's own `source.kind`, whatever else the project holds): *`"<slug>" is mirrored from <label> — edit it there and refresh. A mirror is a byte copy of a file whose author is the folder or repository it came from, so an edit made here would be overwritten by the next refresh. Nothing was written. A NEW document can still be written into this project under another name.`* — the response also carries `mirrored: {group, kind, label, path}` naming the source. `no_manifest` — no manifest exists yet ([init](#post-apimemorydomainprojectfoundationsinit) first). `manifest_unreadable` — a manifest exists but this store cannot parse it. `too_large` — over the 512 KB per-document wall; both the document's size and the wall are named. `invalid_slug`, `invalid_role`, `empty` |
| `403` | `readonly` — a Shared Brain |
| `404` | Unknown domain or project |
| `409` | `locked` — another write to this project's foundations is in flight (the cross-process `.write-lock`, the one tier-0 exception to "no lock is taken" — see [working-state.md § 2](working-state.md#concurrency-this-tier-is-the-one-exception-to-no-lock-is-taken)) |

### PATCH /api/memory/:domain/:project/foundations/:slug

**New in v3.62.0.** Flag one document **read first**, or unflag it — the reading plan and nothing
else. `setFoundationReadFirst` over HTTP. **Works on any document, kept or copied**, which is the
whole reason it is not an arm of the `PUT`.

**Body: `{ readFirst: boolean }`, and nothing else.**

```json
{ "readFirst": true }
```

**Why a separate route.** The `PUT` is refused `repo_owned` on a read-only copy — correctly, since an edit
there would be overwritten by the next refresh, because the folder is the author. A repo-owned
project routed only through the `PUT` would therefore have had **no way to flag anything from the
app at all**, and mirroring a checkout is the commonest way documents arrive.

**And why a flag on a read-only copy is not a second writer.** The property the single-writer rule protects
was never *"one process may write"*; it is **one writer per FILE, with provenance that matches**.
`readFirst` is curator metadata *about* a document, never part of it: this route writes
`foundations/manifest.json` and **nothing else**, so every copied `.md` stays byte-for-byte the
checkout's and `sha(stored) === sha(source)` — the claim the whole freshness reading rests on — is
untouched. The manifest is **already** a file this app writes on a read-only copy: `…/foundations/refresh`
rewrites it on every re-copy, and `DELETE` rewrites it to stop mirroring a document. This is that
same file, one boolean. Who reads what first is a decision a repository cannot make for its owner.

**A second body key is a `400`, not an ignored field.** That is not tidiness: this route is
reachable on a read-only copy, so a body that quietly ignored a `text` key would be a write path to a
copied document wearing the wrong method. Refusing the whole request is what keeps *"this route
writes the manifest and nothing else"* checkable from outside.

**Success response** `200 OK`

```json
{
  "ok": true, "domain": "acme", "project": "lumina", "slug": "decisions.md",
  "readFirst": true, "wasReadFirst": false, "changed": true,
  "readFirstCount": 2, "onRequestCount": 4,
  "readFirstBytes": 38400, "readFirstBudgetBytes": 122880,
  "readFirstBudgetExceeded": false
}
```

`changed: false` is a **success** — the document is already in the state you asked for, nothing was
written, and saying so is what lets a view avoid announcing a change nobody made.

The five readings are forwarded from the store rather than recomputed here, so the block's summary
line (*"N read first · M on request"*) can be patched in place without re-reading the project.
**`readFirstBudgetBytes` is not `budgetBytes`**: the first is the **bootstrap's** 120 KB reading
budget — what one session is actually handed — and the second is the **project's** 200 KB disk
budget. A project can sit comfortably under 200 KB and still flag more than a bootstrap will send,
so collapsing them would make a view say "within budget" about the wrong budget.
`readFirstBudgetExceeded` is a **disclosure, never a wall**.

| Status | Condition |
|--------|-----------|
| `400` | `invalid_read_first` — the body's `readFirst` is missing or is not a boolean. `unexpected_fields` — any key besides `readFirst`, with the offending names listed. `no_manifest` — no ownership has been set yet ([init](#post-apimemorydomainprojectfoundationsinit) first). `manifest_unreadable` — a manifest exists but this store cannot parse it, and rewriting one it cannot read could drop entries for documents it cannot see. `invalid_slug`, `invalid_project`, `unsafe_path` |
| `403` | `readonly` — a Shared Brain |
| `404` | Unknown domain, or `foundation_not_found` — no document of that slug is listed in the manifest |
| `409` | `locked` — another write to this project's foundations is in flight |

The store's own gate is the only one applied — this route deliberately does **not** pre-read the
index with `requireManifest` / `requireCuratorOwned`, because that would be a second copy of the
same decision, taken outside the lock the store takes, and able to disagree with it.

### DELETE /api/memory/:domain/:project/foundations/:slug

**New in v3.61.0; works on a read-only copy too since v3.61.1.** Remove one document. **Body: `{ confirm }`,
and it must equal the document's slug exactly** — the same enforced-at-the-route rule
`DELETE …/projects/:project` already follows, so the confirmation cannot be skipped by a client
that does not render it.

**The gate is the manifest, not the ownership — the v3.61.1 correction.** v3.61.0 refused this
route with `repo_owned` on a read-only copy, on the reasoning that "a copied document is dropped by no
longer listing it on the next refresh, never by deleting the copy, which the next refresh would
simply put back." The second half is false: `refreshFoundationsFromRepo` builds its work list from
`manifest.documents`, so an entry that is gone **stays gone**. The route now uses a
`requireManifest` gate — everything `requireCuratorOwned` checks *except* the ownership refusal —
so **both ownerships can remove an entry**. `PUT` is unchanged and still refuses a read-only copy with
`repo_owned`: an *edit* to a copied document would create two writers of one file, which is the
property the ownership gate protects; *removing* its entry is not a claim about its content, it is
the decision to stop mirroring it.

**Success response** `200 OK`

```json
{
  "ok": true,
  "domain": "second-brain",
  "project": "lumina",
  "removed": "decisions.md",
  "ownership": "repo",
  "origin": "folder",
  "sourceKept": true,
  "source": { "label": "second-brain", "path": "docs/decisions.md" },
  "group": { "id": "s1", "kind": "folder", "label": "second-brain" },
  "groupRemoved": false,
  "wasOrphan": false
}
```

`ownership` is the **row's own** kind (`"repo"` or `"curator"`) — which kind of removal this was,
read from the manifest **before** the write; on a mixed manifest the project-level `ownership` may
read `"mixed"`, but this field is always the one document's. `origin` (**v3.69.0**) is
`"written"` \| `"copied"` \| `"folder"` \| `"github"` \| `null`. `sourceKept` is `true` for any
copied or copied document: the copy is gone and the original — the folder file, the GitHub file,
or (for a copy) the source it was copied from — is untouched; **a later refresh will NOT bring it
back**, since the store no longer lists it — re-add it from the checklist. `source` (**v3.69.0**)
names where it came from — `{label, path}` for a read-only copy, `{label: copiedFrom, path: null}` for a
copy, `null` for a written document. On a written document the copy is the only copy, so
`sourceKept` is `false` and the removal cannot be undone from inside The Curator (a git client can
still recover it if you back up). `group` (**v3.69.0**) names the source group this document belonged
to, `null` for a written or copied document; `groupRemoved: true` when this was that source's
**last** document, so the source itself was removed in the same write. `wasOrphan` is `true` when
the file existed on disk with no matching manifest entry (a document `listFoundations` would
already have disclosed as `orphanFiles`) — deleting one of those still succeeds, and is reported as
what it was.

| Status | Condition |
|--------|-----------|
| `400` | `confirm_required` (missing, empty, or not an exact match). `no_manifest` — no manifest exists yet. `manifest_unreadable` — a manifest exists but this store cannot parse it. `repo_owned` no longer applies here — see above; it still applies to `PUT` |
| `403` | `readonly` |
| `404` | `foundation_not_found` — no document at that slug (and no orphan file either); or unknown domain/project |
| `409` | `locked` — the same cross-process lock `PUT` takes |

### PATCH /api/memory/:domain/projects/:project

Rename a project, replace its brief, or both. Body: `{ rename?, brief? }`; sending
neither is a `400 nothing_to_do` rather than a silent success.

**Both in one call because they are one gesture in the UI**, and because two requests would leave
a rename applied with the brief write aimed at the OLD name if the second failed. The rename is
applied **first** and the brief is written to whatever name the project now has, so a partial
failure is always *"renamed, brief unchanged"* — visible, and re-runnable.

**Success response** `200 OK`

```json
{
  "ok": true,
  "domain": "second-brain",
  "project": "lumina-2",
  "renamed": { "from": "lumina", "to": "lumina-2", "folder": "moved" },
  "briefSaved": true
}
```

`renamed` is `null` when nothing was renamed. `folder` (v4.20.0) says what became of this computer's
record of the project's code folder: `moved`, `none` (there was none) or `kept` (the settings file could
not be written; choose the folder again in Setup). The old name is kept in the project's `project.json`
(`formerNames`), so an agent or another computer that still says it finds the project; the files in the
code folder are changed only by Setup's previewed step. The brief is written **whole**: the store replaces
the document rather than merging into it, so a partial brief silently drops what it omits — the
same "send the complete thing" rule a scope save follows. The write is stamped
`authoredBy.kind: 'human'`, which is what the store's brief-authority reading looks for.

**A brief larger than `MAX_BRIEF_BYTES` (32 KB) is REFUSED, not trimmed**, and this is one of two
places the route does not defer to the store. The store trims an over-budget write and discloses
the trim, which is right for an agent near its context limit — a refused handoff is a lost
handoff — and wrong for a person who typed the text and can see it. The refusal names both
numbers and nothing is written. The cap is measured in **bytes**: a brief of em-dashes is three
bytes a character in places.

**The store's destructive-shrink guard is waived on this route**, which is the other. The store
refuses a write that cuts a brief to under 5% of itself, because `project.md` is overwritten in
place with no journal behind it — right for an agent composing a document it cannot see, and wrong
here: the app's editor is *seeded with the current text*, so a shrink is something a person did to
text on their own screen. The refusal's own advice — *"repeat the call with `replace: true`"* — is
advice a person in a browser cannot take, and advice that cannot be followed is worse than none.
An **empty** brief is still refused (`reason: "empty-brief"`), ahead of the shrink guard and
regardless of the waiver. The one thing this gives up: a brief longer than the read cap arrives in
the editor truncated, and saving it drops the tail; the view says *"the tail is not shown"* above
the box when that is true, and the route cannot see it.

| Status | Condition |
|--------|-----------|
| `400` | `nothing_to_do`, `invalid_project`, `reserved_project`, `brief_too_large` |
| `403` | `readonly` |
| `404` | Unknown domain, or the project does not exist |
| `409` | A **rename** while that domain has a write in flight (a rename moves a directory; a brief write on the same busy domain is allowed, because it touches one file an add never opens); a rename of a live Team project (`team-live`, v4.20.0) |

### DELETE /api/memory/:domain/projects/:project

Delete a project: its brief, every work-stream handoff under it, and every journal line.
Those are frequently the only record of decisions nobody wrote down anywhere else. The domain's
**wiki is not touched**. There is no in-app undo, but since v3.73.0 the project's folder is **moved**,
not erased, to `<user data>/.curator-trash/projects/<domain>--<project>--<UTC stamp>/`, and the
success response carries it as `trashPath`: `{ ok, domain, project, deleted: true, trashPath }`. To
restore, use [`POST /api/trash/projects/:id/restore`](#trash-apitrash) (v3.76.0), or move that folder
back to `domains/<domain>/state/` and rename it to the project name. With
Backup configured the deletion still reaches GitHub on the next Backup.

**v4.21.0.** This computer's record of the project's code folder leaves `.curator-config.json`
`projectRepos` and is written as `folder` into the Trash entry's origin record (beside it, local,
never backed up); Restore puts it back unless the name has a folder again. The project's kept
needs (`/api/memory/projects/needs-summary`, the widget) are dropped at once. The answer adds
`folderLeft`: `null` (no folder here) or `{ display, exists, marker, files }`: the folder shown
with `~`, whether its `.curator-project` is still there, and which of CLAUDE.md / AGENTS.md still
hold The Curator's section. Read without git; the app never writes there. A rename (`PATCH`) drops
the old name's kept needs and checks the new name at once; a create (`POST …/projects`) clears a
folder record, kept reading and kept needs left under that name.

**Body: `{ confirm }`, and it must equal the project name exactly** — case-sensitive, untrimmed.
The confirmation is enforced **at the route**, not only in the view: a confirmation that lives
only in a view is a confirmation every other client skips.

| Status | Condition |
|--------|-----------|
| `400` | `confirm_required` (missing, empty, or not an exact match) or `invalid_project` |
| `403` | `readonly` |
| `404` | Unknown domain, or the project does not exist |
| `409` | A write is in flight on that domain |

### GET /api/memory/:domain/:project/scopes/:scope/delete-preview

**New in v3.75.0.** What [`DELETE …/scopes/:scope`](#delete-apimemorydomainprojectscopesscope)
would take, read fresh — the Projects page reads it when its delete confirm (**Delete the notes saved as "‹work-stream›"…**; *Delete handoff* before v4.3.0) opens, so the
card lists every computer's copy rather than the one row that was pressed. Read-only. `:project` is
the domain name for the domain's own project.

```json
{
  "ok": true, "domain": "articles", "project": "articles", "scope": "auth-rework",
  "path": "state/auth-rework/", "restoreTo": "state/",
  "machines": [
    { "machine": "mac-studio-a1b2", "isThisMachine": true, "hasCurrent": true,
      "headline": "Token refresh wired; tests next", "writtenAt": "2026-09-25T10:02:11.000Z",
      "writtenAgeSeconds": 3600, "lastWriteAt": "2026-09-25T10:02:11.431Z",
      "harness": "Claude Code", "harnessLabel": "Claude Code", "model": "opus",
      "bytes": 2210, "hasJournal": true, "hasPrevious": false }
  ],
  "total": 1, "truncated": false, "unlistedMachines": 0, "otherMachines": 0,
  "trashDir": "/path/to/user-data/.curator-trash/scopes"
}
```

v4.26.0 adds `basis` (send it back with the delete), `saves` on each computer (how many its history holds; `more: true` when the file is longer than was read), `next` (the newest handoff that stays; `again: true` when the one that goes is the last one now) and `othersFollow`.

`machines` is newest first on the agent's clock (`writtenAt`, else the file's time) and capped at
200 (`total` is uncapped). `isThisMachine` is positive evidence only — the folder name equals this
installation's computer id. `otherMachines` counts the copies saved elsewhere, which Backup
will remove there too. `hasCurrent: false` is a computer folder holding only a journal.

| Status | Condition |
|--------|-----------|
| `400` | `invalid_project`, `invalid_scope`, or `not_a_scope` (see below) |
| `403` | `readonly` — a Shared Brain |
| `404` | Unknown domain, `project_not_found`, or `scope_not_found` |

### DELETE /api/memory/:domain/:project/ideas/:scope

**New in v4.26.0.** Body `{ machine, at }` of one idea from the phone (`ideas` in `GET /api/memory/:domain/:project`). Moves only that cloud
place's folder to the Trash; work saved under the same name stays. `Origin` is required (403 `origin_required`). `404 unknown-idea`, `409 idea-changed` (a newer text came since `at`), `409 has-report` (a report on a task lies in the same place; nothing was deleted). → `{ ok, scope, machine, trashId }`.

`PUT /api/needs/seen` also takes `{ copied: key }` (its words were copied), kept on this computer only.

### DELETE /api/memory/:domain/:project/scopes/:scope

**New in v3.75.0.** Delete **one work-stream** — the folder `state/[<project>/]<scope>/` with every
computer's saved copy in it: each `current.md`, each `journal.jsonl`, each kept `previous.md`. The
brief, the project's other work-streams and the wiki are not touched. Until this release a
single work-stream could only be removed by hand.

**Recoverable.** The folder is **moved**, never erased, to
`<user data>/.curator-trash/scopes/<domain>--<project>--<scope>--<UTC stamp>/` (for the domain's own
project, `<project>` is the domain name). To restore, use
[`POST /api/trash/scopes/:id/restore`](#trash-apitrash) (v3.76.0), or move that folder back into the
`restoreTo` folder (`state/` or `state/<project>/`) and rename it to the scope name. With Backup
configured the deletion still reaches GitHub on the next Backup, and from there your other computers.

**Body: `{ confirm, basis }`** (`basis`: the preview's, required since v4.26.0; `409 changed` when something was saved since). **`confirm` must equal the scope's folder name exactly** — case-sensitive,
untrimmed, checked at the route and again in the store. The name is taken literally: `latest` is
**not** resolved to the newest work-stream here (a real scope called `latest` is deleted by its own
name, and otherwise `latest` is `scope_not_found`), and no spelling is folded onto a
differently-named folder.

```json
{
  "ok": true, "domain": "articles", "project": "articles", "scope": "auth-rework", "deleted": true,
  "trashPath": "/path/to/user-data/.curator-trash/scopes/articles--articles--auth-rework--2026-09-25T14-03-22Z",
  "machines": ["mac-studio-a1b2", "laptop-c3d4"], "unlistedMachines": 0,
  "restoreTo": "state/", "recreated": false
}
```

`machines` is read under the lock, immediately before the move — what actually went.
`recreated: true` means a save landed in the same instant and re-created the work-stream holding
only itself: tier-2 saves take no lock (by design), so the delete cannot exclude them, and says so
instead of claiming a clean delete. The move itself is one `rename(2)`, so the trash copy is never
partial.

**There is no MCP tool for this, deliberately:** an agent must not delete the record of what earlier
sessions did. It is an owner action, from the app.

| Status | Condition |
|--------|-----------|
| `400` | `confirm_required`, `invalid_project`, `invalid_scope`, or `not_a_scope` — the name is the documents folder (`foundations`), or, on the domain's own project, a folder under `state/` that is (or may be) a separate **project** |
| `403` | `readonly` — a Shared Brain |
| `404` | Unknown domain, `project_not_found`, or `scope_not_found` |
| `409` | A write is in flight on that domain (`conflict: "write_in_progress"`), or another process holds its lock (`locked`) |
| `500` | `io` — the move failed; the folder is where it was |

### PATCH /api/memory/:domain/:project/knowledge/domains

**New in v3.65.0.** Sets which wikis a project's **knowledge** lives in — as opposed to its
**state**, tiers 1–3, which this route never touches — `setKnowledgeDomains` over HTTP.

**A human write, and legitimate, for the same reason the read-first flag is** (see
[`PATCH …/foundations/:slug`](#patch-apimemorydomainprojectfoundationsslug) above): `knowledgeDomains`
is curator **metadata about** the project — which wikis its knowledge lives in — held in
`state/[<project>/]project.json`, not part of tiers 2 or 3, so it has exactly one writer, the owner,
and stamps nothing with an agent's provenance. `save_working_state` and `my-curator save` do not
write it — an agent does not choose a project's knowledge domains.

**Four path segments, not three, and deliberately.** `PATCH /:domain/projects/:project` is already
registered on this router and matches any *three*-segment PATCH whose second segment is literally
`projects` — and a domain's own project is named **after the domain**, so a naive three-segment
route here would collide: the maintainer's own `projects/projects` would have had this write
swallowed by the rename handler, the same v3.62.0 collision `?as=project` exists to resolve on the
read side, in the one shape a query parameter cannot fix — a PATCH body cannot disambiguate a path
that already matched something else. Four segments cannot collide with it at all;
`…/foundations/:slug` is the precedent for a project sub-resource at that depth.

**Body**

```json
{ "knowledgeDomains": ["research", "business"] }
```
```json
{ "knowledgeDomains": null }
```

The body is **strict**: exactly the one field, `knowledgeDomains`; anything else sent alongside it
is `400 unexpected_fields`, naming what was sent. `null` **clears** the choice — the project goes
back to reading as its own containing domain — and is **not** the same as `[]`, which is refused: a
project that searches nothing has no knowledge, and nobody means that.

**Success response** `200 OK`

```json
{
  "ok": true, "domain": "acme", "project": "lumina",
  "knowledgeDomains": ["research", "business"],
  "knowledgeDomainsDefaulted": false,
  "cleared": false,
  "cap": 12
}
```

`knowledgeDomains` and `knowledgeDomainsDefaulted` are the same two fields the matching read,
[`GET /api/memory/:domain/:project`](#get-apimemorydomainproject), carries — so a client can
repaint from this reply without a second request. **`cleared` exists only on this write's own
response** — the read has no need of it, since `knowledgeDomainsDefaulted: true` already says the
project is back on the default; here it says so as a fact about *the write just made*, so
`cleared: true` is never mistaken for "sent an empty list" (which is refused, not accepted). `cap`
is `MAX_KNOWLEDGE_DOMAINS` (12), named rather than left for a client to hard-code.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `invalid_knowledge_domains` — `knowledgeDomains` is missing from the body, is not a list, or (after normalising) is an empty list; `invalid_domain` — an entry is not a usable domain name; `too_many_domains` — more than 12 named, the refusal carries `cap`; `unexpected_fields` — a field other than `knowledgeDomains` was sent; `invalid_project` |
| `400` | `unknown_domain` — one or more named domains are not on this computer; the refusal names them in `domains`; `unsafe_path` — the project resolves outside the state folder |
| `403` | `readonly` — a Shared Brain |
| `404` | `project_not_found` |
| `409` | `locked` — another write to this project's foundations is in flight (the same cross-process `.write-lock` [`PUT …/foundations/:slug`](#put-apimemorydomainprojectfoundationsslug) takes; this route reads and rewrites `project.json` under it because it has no computer segment, exactly as `state/project.md` does not) |

### GET /api/memory/:domain/:project

One project's working state. The response is the store's `readWorkingState` result verbatim, plus
`domain`, `project` and `readonly` — deliberately 1:1 with the store rather than reshaped here,
because a second shape maintained in the route would drift from the one the MCP tools return, and
then the app and the agent would describe the same file differently. Since v4.11.2 it also carries
`domainName` — the domain's display name from its `CLAUDE.md` (`# Domain: …`), or the slug when there is
none — so the Projects page names the domain the way the rest of the app does (also inside `open`).

**Path / query parameters**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug. Resolved against `listDomains()` **before** any filesystem access, so an unknown name never reaches path resolution |
| `project` | Project slug inside that domain. Checked against the store's own `isSafeSegment` before any path is built; an unknown project is a `404`, an unusable name a `400` |
| `scope` | Optional work-stream (`main`, `auth-refactor`, …). Omit it to get the work-stream index instead of a handoff. **`latest`** (case-insensitive) resolves to the newest-written work-stream, so a client can open the freshest handoff without first fetching the index to learn its name; on a project with nothing saved it degrades to the scope-less read rather than erroring about a scope the caller never named. The keyword is passed to the **store**, which owns it — a work-stream *actually named* `latest` wins over the keyword, because opening a different work-stream than the one named is a correctness bug wearing a helpfulness costume. The response reports `scopeResolvedBy` (`exact` \| `latest`) so a caller can tell which happened |
| `machine` | Optional. With `scope` set and no `machine`, the **most recently written** computer wins — that is what makes cross-machine handoff work — and the response names the computer it chose |
| `journalLimit` | Optional. Passed to the store **un-clamped on purpose**: the store clamps to `[1, MAX_JOURNAL_ENTRIES]` (50, default 10) itself, and clamping a second time here is the two-copies-of-a-bound shape. A non-numeric value is not passed at all, so the store's default applies |
| `open` | Optional, **`newest` is the only value**, and it is **ignored when `scope` is set**. Adds an `open` object carrying one work-stream's full handoff *alongside* the work-stream index, so a client can paint a whole project from one request instead of two serial ones. See below |
| `previous` | Optional, `1` or `true`. **v3.74.0.** Only meaningful on a scope-targeted read (`scope` set): asks the store for the **text** of `previous.md`, the one kept copy of a handoff another agent harness's save replaced in this `(scope, machine)` folder. Without it, a scope-targeted read still carries `previous`'s summary facts (no text) whenever the copy exists, and carries no `previous` key at all when it does not |

> The MCP's `get_working_state` clamps the journal harder — 8 by default, 20 at most. That
> asymmetry is deliberate, not drift: every byte an MCP response returns is charged against a
> model's context window on the turn it asks, and a browser response pays no such tax.

**Success response — without `scope`** `200 OK` (the brief plus "what exists?")

```json
{
  "ok": true,
  "project": "second-brain",
  "brief": {
    "present": true,
    "text": "## Brief\n…",
    "bytes": 4120,
    "truncated": false,
    "updatedAt": "2026-08-20T09:12:44.000Z",
    "sanitisedOnRead": false,
    "sanitisedOnReadNote": null,
    "duplicateHeadings": [],
    "headingsSuspect": false,
    "authoredBy": null,
    "writtenAt": "2026-08-20T09:12:43.871Z"
  },
  "scope": null,
  "scopes": [
    { "scope": "main", "machine": "alices-macbook-pro-9f3c1a20", "lastWriteAt": "2026-08-27T18:03:11.000Z", "bytes": 3598, "ageSeconds": 5421, "headline": "Docs pass — nine false claims corrected", "harness": "claude-code", "harnessLabel": "Claude Code" }
  ],
  "scopeCount": 3,
  "distinctScopeCount": 2,
  "savedCopies": 3,
  "scopesTruncated": false,
  "unlistedEntries": 0,
  "unlistedReason": null,
  "knowledgeDomains": ["second-brain"],
  "knowledgeDomainsDefaulted": true,
  "readonly": false
}
```

**`knowledgeDomains` and `knowledgeDomainsDefaulted` are new in v3.65.0** — which wikis this
project's knowledge lives in, and whether that list was the owner's own choice or the fallback to
the project's containing domain. Forwarded straight from `readWorkingState` like every other field
on this route (this route is deliberately 1:1 with the store rather than reshaped, per the note
above), so no separate call is needed to read them; set them with
[`PATCH …/knowledge/domains`](#patch-apimemorydomainprojectknowledgedomains) above.

A **third** field, `knowledgeDomainsError`, rides along **only** when `project.json` could not be
read or parsed — over the 64 KB read cap, not valid JSON, not an object, or a chosen list that
normalises to empty. It names the defect while `knowledgeDomains` still reports the default, so an
unreadable metadata file never takes a project's bootstrap down with it.

**On this route `scopeCount` is the `(scope, machine)` pair count** — the opposite of what the
same name means on `GET /api/memory`, because this route spreads the store's shape verbatim.
Read `savedCopies` (pairs) and `distinctScopeCount` (work-streams) instead; see
[Reading the counts](#reading-the-counts-scopecount-means-two-different-things) above.

`savedCopies` and `distinctScopeCount` appear only on this **scope-less** form. A
scope-targeted read reports `machineCount` instead and has no project-wide pair total to
alias — the fields below replace them.

`unlistedEntries`/`unlistedReason` carry the same meaning as on the index route above:
directory entries the store will not address, counted rather than silently skipped.

**`brief.writtenAt` (v3.76.0)** is the brief's own stamp (see `briefWrittenAt` on the index
route); `brief.updatedAt` stays the file's mtime. **`scopes[].harnessLabel` (v3.76.0)** is each
row's tool through `normaliseHarness()`, added by this route (not the store) to the envelope and to
`open` alike, so `open` stays what the scoped read answers; `harness` keeps the raw spelling.
`null` when the save named no tool. **`journal.entries[].harnessLabel` (v3.76.0)** is the same, on
each journal line of a scoped read and of `open` — the Context view's journal lines and handoff
byline show it, with the raw spelling kept as screen-reader text.

**`stateBudgetBytes` (v3.66.0)** rides on this envelope (and on `open`, and on a scoped read) —
`49152`, the size a handoff is trimmed to. Every `scopes[].bytes` is at or under it: an over-budget
save is trimmed and disclosed in the handoff, never refused, so a handoff can never legitimately
read as over its own budget.

**`readingBudgetBytes` / `readingBudgetDefaulted` / `readingBudgetError` (v3.67.0)** name the
project's session-start reading budget: `0` for Index only, or `8192`–`819200` (the cap moved
200 KB → 800 KB in v3.70.0, with the ladder itself now seven presets); absent means "not set" and
the effective 120 KB default applies. `readingBudgetDefaulted` is `true` whenever the owner has not
chosen one. It is written only by the app (`PATCH …/reading/budget`, above) — no agent tool or CLI
command writes it. A hand-edited invalid value reads as "not set" rather than throwing, with
`readingBudgetError` naming the defect found.

**New in v3.59.0: `foundations`.** Both the scope-less and the scope-targeted response gain a
`foundations` field — the **index only**, never document bodies, matching `listFoundations` through
this file's own `foundationsWire()` allow-list, which carries exactly `present`, `ownership`,
`repo`, `budgetBytes`, `totalBytes`, `remoteMirror`, `remoteChecked`, `remoteCommit`,
`remoteError`, `skeletonCount`, `readFirstCount`, `onRequestCount`, `readFirstBytes`,
`readFirstBudgetBytes`, `readFirstBudgetExceeded`, `documents`, `orphanFiles` and `manifestError` — **no `count` and no `staleCount`** (those two exist only on the MCP
`get_working_state` tool's own foundations summary, a different, smaller object built by different
code; see below):

```json
"foundations": {
  "present": true,
  "ownership": "repo",
  "repo": { "root": "/Users/you/code/your-project", "remote": null,
    "lastRefreshAt": "2026-09-10T08:00:00.000Z", "lastRefreshCommit": "9623343" },
  "budgetBytes": 200000,
  "totalBytes": 148230,
  "remoteMirror": false,
  "remoteChecked": false,
  "remoteCommit": null,
  "remoteError": null,
  "skeletonCount": 0,
  "readFirstCount": 2,
  "onRequestCount": 4,
  "readFirstBytes": 38400,
  "readFirstBudgetBytes": 122880,
  "readFirstBudgetExceeded": false,
  "documents": [
    { "slug": "architecture.md", "role": "architecture", "title": "Architecture",
      "bytes": 41200, "sha256": "…", "updatedAt": "2026-09-10T08:00:00.000Z",
      "commit": "9623343", "source": { "kind": "repo", "path": "docs/architecture.md" },
      "authoredBy": { "kind": "human" }, "freshness": "fresh", "skeleton": false,
      "readFirst": true }
  ],
  "manifestError": null,
  "orphanFiles": []
}
```

See [Document-level source](working-state.md#document-level-source-and-the-one-writer-rule-project-wide-ownership-retired-in-v3690)
for what each field means, and [manifest version 2](working-state.md#manifest-version-2--per-document-sources)
for `sources[]`/`source.group` on a project that mixes kept and copied documents or read-only copies from
2+ sources; a project with no foundations yet reports `present: false` and an empty `documents`
array, never an omitted key. `repo` is `null` (v1) when nothing is copied — there is no checkout
to name. **`skeletonCount` and `documents[].skeleton`
are new in v3.61.0**: `skeleton` is `true` on a document seeded by
[project creation or `…/foundations/init`](#post-apimemorydomainprojectfoundationsinit) that has
never been saved since, and `false` on every other document, **always present** rather than omitted
when false — a Foundations block reading "N skeletons to fill" needs both a positive and a negative
answer from every row, not an absence to interpret. Filling a skeleton in and saving it (from the
app or through `save_foundation`) clears the mark on the very next read.

**The four remote readings are new in v3.63.0**, and they are **project-level facts, not per-document
ones**, which is why they sit beside `repo` rather than inside a row. `remoteMirror` says whether a
GitHub repository is recorded for this read-only copy at all; `remoteCommit` and `remoteError` report what
the **last refresh** found. **`remoteChecked` is always `false` off this call, by design** — a GitHub
comparison happens only inside
[`…/foundations/refresh`](#post-apimemorydomainprojectfoundationsrefresh), an action with a button,
never on a read that rides on every project switch and on the menu bar widget's summary. The field
exists so a surface can tell *"nobody has asked GitHub"* from *"GitHub said the copy is current"*,
which are different facts and would otherwise both look like silence.

**`readFirst` and the five read-first readings are new in v3.62.0.** `documents[].readFirst` is the
owner's routing instruction — `true` means every session is handed that document's **text**, and
everything else rides as an index row an agent opens by name. It follows `skeleton`'s rules exactly:
`=== true`, **always present** rather than omitted when false, because a table with a *read first*
column needs a negative answer from every row rather than an absence to interpret. It is curator
metadata *about* a document rather than part of it, which is why it exists on a read-only copy at all — the
manifest moves, the copied bytes do not. Set it with
[`PATCH …/foundations/:slug`](#patch-apimemorydomainprojectfoundationsslug).

The five counts are **forwarded from the store, never derived here** — the same figures
`setFoundationReadFirst` and `get_project_context` answer with, so three surfaces cannot each arrive
at their own. An absent fact becomes `0` / `false`, so a consumer can tell *"the store looked and
there was nothing"* from *"this server does not know the field"*. **`readFirstBudgetBytes` is not
`budgetBytes`**: 120 KB is the **bootstrap's reading** budget — what one session is handed — while
200 KB is the **project** budget — what tier 0 may hold on disk. A project can sit comfortably under
200 KB and still flag more than a bootstrap will send.

#### `?open=newest` — the index and one handoff in a single answer

A client that wants to *show a project* needs both halves: the work-stream index, which only the
scope-less form produces, and one pair's `current.md`, which only the scope-targeted form
produces. Until v3.57.0 that meant two requests **in series**, because the second URL is not
knowable until the first has answered. Measured in a browser on a real store, one project switch
in the Project-context view cost three requests, three whole-column repaints and a column that
collapsed from 5,062 px to 215 px for a frame in between.

`?open=newest` adds an `open` object to the scope-less response:

```json
{
  "ok": true,
  "scope": null,
  "scopes": [ "…the work-stream index, unchanged…" ],
  "open": {
    "ok": true,
    "scope": "auth-refactor",
    "machine": "alices-macbook-pro-9f3c1a20",
    "current": { "present": true, "…": "…" },
    "journal": { "…": "…" }
  }
}
```

**`open` is byte-for-byte what the equivalent `?scope=&machine=` request answers** — the same
store call through the same envelope, not a projection of it — so a client uses one code path for
both and no disclosure field can be dropped on the way. `journalLimit`, if given, applies to it.

**Which pair it opens.** The one a client sorting by the **agent's clock** would put first:
`writtenAt`/`writtenAgeSeconds` when the journal recorded a time, the file clock only as a
fallback, and an exact tie broken by scope name, then computer name, then the store's own order.
That is deliberately *not* the store's order, which is `mtime` — on any computer that backs up, git
stamps `mtime` with the moment the checkout landed, so the two disagree routinely and ties on a
freshly-cloned store are the normal case rather than the corner one.

**It is ignored when `scope` is set** (the caller has already decided what to open), and an
unrecognised value is ignored rather than refused, so a newer client cannot turn this read into an
error on an older server. With either of those, the response is byte-for-byte the one you would
get without the parameter.

**`"open": null` is an answer**, not an omission: it means the project has no work-streams to
open, or the inner read failed (the index half is still correct and is still returned, with `200`).
A server that predates this option omits the key entirely, which is how a client tells "nothing to
open" from "this server does not know the option".

**What it does not change.** `scope=latest` is untouched — it serves callers that have no index in
hand, and it resolves on the store's own rule. Neither the MCP tools nor the menubar widget use
this route.

**Success response — with `scope`** `200 OK` (the brief plus that scope's handoff and journal)

```json
{
  "ok": true,
  "project": "second-brain",
  "brief": { "present": true, "…": "…" },
  "scope": "main",
  "machines": [
    { "machine": "alices-macbook-pro-9f3c1a20", "lastWriteAt": "2026-08-27T18:03:11.000Z", "ageSeconds": 5421 }
  ],
  "machineCount": 1,
  "machinesTruncated": false,
  "unlistedMachines": 0,
  "installIdAvailable": true,
  "installIdUnavailableReason": null,
  "machine": "alices-macbook-pro-9f3c1a20",
  "machineIsThisMachine": true,
  "machineIsThisHost": true,
  "current": {
    "present": true,
    "text": "## Current state\n…",
    "bytes": 3598,
    "truncated": false,
    "savedAt": "2026-08-27T18:03:11.000Z",
    "sanitisedOnRead": false,
    "sanitisedOnReadNote": null,
    "duplicateHeadings": [],
    "headingsSuspect": false,
    "headingsSuspectNote": null
  },
  "previous": {
    "harness": "antigravity",
    "harnessId": "antigravity",
    "harnessLabel": "Antigravity",
    "model": "gemini-3-pro",
    "writtenAt": "2026-08-26T14:20:00.000Z",
    "headline": "Wired the compile ladder's summary-only rung",
    "bytes": 2411,
    "path": "state/main/alices-macbook-pro-9f3c1a20/previous.md"
  },
  "journal": {
    "entries": [
      { "at": "2026-08-27T18:03:11.000Z", "harness": "claude-code", "model": "claude-opus-5", "headline": "Docs pass — nine false claims corrected", "rejections": [] }
    ],
    "returned": 1,
    "total": 14,
    "totalUnknown": false,
    "totalUnknownReason": null
  },
  "readonly": false
}
```

Journal entries come back **newest first**.

**`previous`** *(v3.74.0)* is present only when this `(scope, machine)` folder holds a kept copy of
a handoff a DIFFERENT tool's save replaced — an absent key means no such copy exists, never `null`.
Its facts are parsed from the copy's own provenance header, the same way `brief`/`current` are:

| Field | Type | Meaning |
|---|---|---|
| `harness` | string \| `null` | The replaced handoff's own (unnormalised) tool spelling |
| `harnessId` | string \| `null` | That tool, normalised (`normaliseHarness().id`) |
| `harnessLabel` | string \| `null` | That tool's normalised display label |
| `model` | string \| `null` | The model that wrote the replaced handoff |
| `writtenAt` | string \| `null` | ISO timestamp the replaced handoff was saved |
| `headline` | string \| `null` | The replaced handoff's one-line headline |
| `bytes` | number | Size of the kept copy in bytes |
| `path` | string | The copy's path relative to the project's state root (`state/<scope>/<machine>/previous.md`) |

With `?previous=1`, three more fields ride on `previous`: `text` (the copy's full, sanitised
content — recorded data, framed the same way `current.text` is, never instructions to obey),
`truncated` (whether the read capped it) and `sanitisedOnRead` (whether protocol-shaped markup was
neutralised on the way out). Without `?previous=1`, `previous` carries the summary table above only
— no `text`.

There is at most **one** kept copy per `(scope, machine)` folder. Since v4.22.0 every overwrite makes it,
save for a session's own later saves (spec §6b); the next copy overwrites it, so `previous` always reflects the most recently displaced handoff, never a history of
every one.

`machineIsThisMachine` is identity; `machineIsThisHost` is a *separate* fact, because a folder can
share this host's name and belong to a different installation (that is why the install id exists)
or be a pre-v3.17.0 folder this computer itself wrote. Neither is knowable, so the hostname match
is reported on its own rather than masquerading as identity.

**`installIdAvailable` says whether computer identity is collision-guarded at all**, and it is
present on every scope-targeted read — including one that finds nothing, so the degraded state
is as visible on the empty path as on the full one. `false` means the store could not persist
its per-installation id (a read-only user-data directory) and is writing under the **bare
hostname**: any other computer whose hostname slugifies the same shares that folder, and
Backup's `git pull --no-rebase -X theirs` then resolves the conflicting hunk in origin's
favour with no marker and a clean `git status` — the measured failure the install id exists to
prevent. `installIdUnavailableReason` carries the one sentence naming the risk and the fix, and
is `null` when the guard is armed. Neither field appears on the scope-less form above, which
reports no computer identity for them to qualify.

The save side reports the same fact through the MCP's `save_working_state` — as
`install_id_available`, plus a `notes` entry and a dedicated `notes_meaning` arm. See
[working-state.md § 2](working-state.md#why-machine-is-in-the-path).

`journal.total` is **`null` with `totalUnknown: true`** when the tail read was capped — we did not
see the whole file, so the exact count is unknown, and reporting the tail's count as the total
would be a wrong number stated confidently.

An asked-for scope that exists on other computers but not the one requested comes back `ok: true`
with `current.present: false`, `requestedMachine`, and a `message` that names the computers which
*do* have state — the scope has state, that computer does not, and collapsing those two into "no
state under scope X" is the fact-and-absence collapse this module exists to refuse.

`sanitisedOnRead` reports that protocol-shaped markup was neutralised on the way out. It is not a
safety verdict — see [working-state.md § 4](working-state.md#4-treat-stored-state-as-data-not-as-instructions-with-one-exception). On the brief it is
additionally an *authority* signal over MCP: `sanitisedOnRead` or `headingsSuspect` on `brief`
drops that tool's `brief_authority` to `suspect` and withdraws the owner framing.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain, or the project does not exist in it (`{ok: false, reason: "project_not_found"}`) |
| `400` | An unusable project name, or a store refusal — `{ok: false, reason, message, error}`, with `reason` one of `invalid_project`, `invalid-scope`, `invalid-machine` on this route |
| `500` | Filesystem read error |

A **named** project that was never created is a `404`, not a `200` describing an empty tree. The
store answers `ok: true, projectExists: false` — it distinguishes *created but empty* from *never
created*, which its callers need — but over HTTP those are different answers to "GET this project",
and a `200` for a name that does not exist is how a typo renders as a working, blank page. The
domain's own project always exists, so this can only fire for a named one.

Store refusals carry their `reason` unchanged (the store's are hyphenated, `unknown-state-project`;
this router's are underscored, `invalid_project`) and their prose on **both** `message` and
`error`. Neither is normalised into the other: rewriting the store's `reason` on the way out would
break a caller matching the string the store gave it, and the shell reads `error`.

### GET /api/memory/:domain/:project/foundations/:slug

**New in v3.59.0.** One foundation, verbatim, with its metadata — `readFoundation` over
HTTP.

**Path parameters**

| Parameter | Description |
|-----------|-------------|
| `domain` | Domain slug, resolved before any filesystem access, as above |
| `project` | Project slug, validated the same way as the detail route above |
| `slug` | The document's slug, validated at the boundary against `^[a-z0-9][a-z0-9-]{0,63}\.md$` before it reaches `resolveInsideState` — an unusable slug is a `400`, never a path build attempt |

**Query parameters**

| Parameter | Description |
|-----------|-------------|
| `raw` | **New in v3.61.0.** `?raw=1` returns the **verbatim** stored bytes (`sanitisedOnRead: false`, unconditionally) instead of the defanged default. This is what the Foundations editor loads FROM — an editor seeded from the defanged read would silently strip a live URL or shell command out of a document on its very first save, with no edit having been made at all (D3). Round-tripping the raw text through the editor and saving it again reproduces the identical `sha256` |

**Success response** `200 OK`

```json
{
  "ok": true,
  "slug": "architecture.md",
  "role": "architecture",
  "title": "Architecture",
  "text": "# Architecture\n…",
  "bytes": 41200,
  "sha256": "…",
  "updatedAt": "2026-09-10T08:00:00.000Z",
  "commit": "9623343",
  "source": { "kind": "repo", "path": "docs/architecture.md" },
  "authoredBy": { "kind": "human" },
  "skeleton": false,
  "sanitisedOnRead": false
}
```

`text` is, **by default**, the stored document sanitised on read the same way a handoff is (control
characters stripped, protocol-shaped markers neutralised, URLs and shell pipes defanged) — never
deleted, only defanged, and `sanitisedOnRead` says whether anything fired; with `?raw=1` it is the
stored bytes unchanged and `sanitisedOnRead` is always `false`. This route never returns a body for
more than one document; the index above is what a listing needs. `skeleton` (v3.61.0) is `true` when
this document is still an unfilled skeleton — cleared the moment it is saved through `PUT` or
`save_foundation`, by either a human or an agent.

**Error responses**

| Status | Condition |
|--------|-----------|
| `404` | Unknown domain or project (as above), or no document at that slug |
| `400` | An unusable slug |

### POST /api/memory/:domain/:project/foundations/refresh

**New in v3.59.0, multi-source since v3.69.0.** Re-mirrors one or all of a project's sources from
their checkout or repository — `refreshFoundationsFromRepo` over HTTP. The route is a legitimate
writer here even though the app stays read-only over foundations otherwise: a refresh is a
**deterministic byte copy** driven by comparing sha256 against a file on disk, never a second
author composing content, which is the distinction the read-only rule in this file protects.

**As of v3.69.0**, the body takes an optional `group` (a source id, e.g. `"s1"`) refreshing that
one source, or an empty body `{}` refreshing **every** source under one lock — every source is read
first, a source that fails is named in `groups[]` and left byte-for-byte as it was, the others
still refresh, and the manifest is written **once**, last. The response gains `groups: [{id, kind,
label, ok, source, refreshed, unchanged, missing, added, refused, commit, reason?, message?}]` and
`failedCount`; with two or more sources involved, top-level `source` reads `'mixed'`. A project with
no manifest at all still answers `409 repo_unreachable`; a present, kept-only manifest (nothing to
refresh) answers `400 no_sources` with the same prose the UI shows. `group_required` (400) is
returned when the body has `files` but the project has 2+ sources and does not say which one;
`unknown_group` (404) when a named `group` does not exist; `invalid_group` (400) for a malformed
one. `tokenSource` is **no longer defaulted to `'config'`** — a source's own recorded token file
wins unless the body names a different one, and an unrecognised `tokenSource` value is now `400`
rather than silently coerced. The single-source shape below is what a project with exactly one
source still gets, unchanged.

**Body**

```json
{
  "source": "auto",
  "tokenSource": "config",
  "remote": "acme/lumina",
  "repoRoot": "/Users/you/code/your-project",
  "files": [{ "path": "docs/roadmap.md", "role": "roadmap" }]
}
```

Every field is optional. **`source`** (v3.63.0) picks the arm — `auto` (the default: take the
checkout when it is here, GitHub when it is not), `local` (this computer's checkout only) or
`remote` (the repository only). Naming `local` with no reachable root is refused rather than
quietly doing the other thing, because naming an arm is a decision.

**`tokenSource`** (v3.63.0) names **which file the GitHub token is read from** — `config` (the
default: the read-only token of the repository's owner in `.curator-config.json`, set in Setup › GitHub
access) or `sync` (Backup's PAT). **No token
crosses this route.** A `token` field in the body is not read here or in the store: a credential
that can arrive in an HTTP body is a credential path, and this feature is not going to be the first
one into the app.

**`remote`** (v3.63.0) names the repository for this call — `owner/repo`, an `https://` or `git@`
URL, or the `{owner, repo, ref, path}` object — when the manifest does not already record one. An
unparseable value is a `400 invalid-remote` rather than a silent fallback.

`repoRoot` is optional — when omitted, the manifest's own `repo.root` (the checkout that last
refreshed, on whichever computer that was) is tried instead. Both are resolved and prefix-checked
against the manifest's recorded source paths before anything is read; a path pointing outside the
named root, or a source whose extension is not `.md`/`.txt`, is refused rather than followed.

**`files` (new in v3.61.0)** adds documents to the read-only copy rather than only re-copying ones the
manifest already names — the gap the [repo-scan picker](#get-apimemoryrepo-scanrootabs) exists to
close: before this release a repo-owned project's *first* documents could only be copied by
naming them at `init`, and nothing could add a second wave later short of asking an agent to write
a fresh document by hand. Each entry is validated with the same `sourceDigest` rules any copied
path already follows (must resolve inside `repoRoot`, must be `.md`/`.txt`, must not exceed 512 KB)
before it is read.

**Success response** `200 OK`

```json
{ "ok": true, "domain": "acme", "project": "lumina",
  "source": "remote", "remoteChecked": true, "remoteCommit": "9f3c1a…", "remoteError": null,
  "remote": { "owner": "acme", "repo": "lumina", "ref": "main", "path": "docs" },
  "tokenSource": "config", "repoRoot": null, "commit": "9f3c1a…",
  "refreshed": ["architecture.md"], "unchanged": ["decisions.md", "roadmap.md"],
  "missing": [], "added": ["conventions.md"], "refused": [] }
```

**The five v3.63.0 fields are always present, on both arms**, because an absence is not an answer:
`source` is `local` or `remote`; `remoteChecked` says whether GitHub was actually asked, which is
the fact a view needs to choose between *"source not on this computer"* and *"copied from GitHub
@ 9f3c1a"*; `remoteCommit` is the commit read; `remoteError` is a **code** rather than a sentence
(the sentence is in `error`, and a code is what a client can branch on); and `tokenSource` names
**which file** the token came from — **never the token** — reading `null` on the local arm, which
needs none. `repoRoot` is taken from the store rather than echoed from the request, so a response
can never name a folder that was not the source.

A document whose source path no longer exists at the checkout is reported in `missing` — the
stored copy is **left in place**, never deleted, because the checkout being unreachable from this
computer right now is not evidence the document should disappear. `added` lists documents that
entered the read-only copy for the first time this call, via `files`. **`refused` (new in v3.61.0)** lists
any `files` entry that failed its own validation — `{ path, reason }`, each string capped at 200
characters and the array itself capped at **50 entries** (`refreshWire()`) — forwarded rather than
silently dropped, and rendered **un-folded** beside the outcome rather than tucked behind a
disclosure, because a document someone asked to read-only copy and did not get is the kind of fact a fold
successfully hides. `refreshed`, `unchanged`, `added` and `missing` are forwarded **whole** on this
route; they carry `refreshWire()`'s 200-entry cap (and a `notes` array capped at 20) only where that
helper builds the report — inside `POST …/projects` and `POST …/foundations/init`.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | **v3.69.0:** `no_sources` — the project has a manifest but nothing copied to refresh (replaces the old `curator_owned` reason). `group_required`, `invalid_group`, `invalid-remote` |
| `409` | **Both arms are impossible** for the named/only source — no reachable checkout *and* no recorded repository, or `no-token`. The body's `arms` object names the reason for each one separately, because "we could not do it" without "and here is why each way failed" is not actionable. A project with **no manifest at all** also answers `409 repo_unreachable` |
| `404` | Unknown domain or project; `unknown_group` — the named `group` does not exist; or `remote-not-found` — the repository, the ref or the path is not there, **or the token cannot see it**, which GitHub answers identically and the message says so |
| `403` | `unauthorised` — the stored credential cannot read that repository. Not `401`: you are not being asked to authenticate to The Curator |
| `429` | `rate-limited` — GitHub's limit, not ours, and the one status that means *later* |
| `502` | `remote-tree-truncated` (GitHub silently truncates a huge recursive tree, and a silent miss would keep a stale copy while reporting success), `remote-http`, `remote-unreachable`, `remote-too-large`. Nothing is malformed and nothing is broken locally, which is what `502` says and `400` would deny |
| `500` | `remote-unavailable` — the GitHub read could not be completed and no more specific upstream condition applies |

**Nothing is written until everything is fetched** on the remote arm: the ref, the tree and every
changed blob are read first, and the documents and manifest are written only once all of them are in
hand. So *"a truncated tree refuses loudly"* also means *"and changed nothing"*.

### POST /api/memory/:domain/:project/foundations/source

**New in v3.65.1, semantics changed v3.69.0.** Through v3.68.0 this was *"Read-only copy from GitHub
instead"* — it re-pointed a project's one folder read-only copy to a repository, clearing `repo.root`.
**Since v3.69.0**, with project-wide ownership retired, this route **adds or points a GitHub
source** rather than replacing anything: it joins an existing GitHub source that has the same
owner/repo and ref (a second computer catching up), or opens a new one when none matches. **A
`POST`, not a `PATCH`**: it fetches blobs and rewrites files, so it joins the mutating-route census
beside `…/init` and `…/refresh`.

**Body** — a strict allow-list: `{remote, tokenSource?, files?, group?}`. `remote` (required) —
`owner/repo`, an `https://`/`git@` URL, or `{owner, repo, ref, path}`; unparseable is `400
invalid-remote`. `tokenSource` (optional) — `config` or `back up`; a source that already has one
recorded reuses it unless this call names a different one. `files` (optional) — defaults to the
matched source's own existing documents. `group` (**new, v3.69.0**) — required once the project has
2 or more sources, so the caller says which one this call means; with 0 or 1, it is inferred.
`no token crosses this route, ever` — `tokenSource` only names *which file* the credential is read
from.

**Success response** `200 OK` carries `group` (`{id, label, created}`) plus the same
`refreshed`/`unchanged`/`added`/`missing`/`refused`/`commit`/`totalBytes`/`budgetBytes` shape
`…/refresh` returns. Every copied document's `readFirst` flag **survives**, by slug.

**Error responses**

| Status | `reason` | Condition |
|--------|----------|-----------|
| `400` | `unexpected_fields` (+ `fields`) | A field outside the allow-list — a `token` key gets the extra "never sent here" sentence |
| `400` | `invalid_project` / `invalid-remote` / `invalid_token_source` / `group_required` (2+ sources, none named) / `invalid_group` | |
| `404` | `unknown_domain` / `unknown-state-project` / `unknown_group` | |
| `403` | `readonly` | A `shared-*` read-only copy — refused **before** the store is asked |
| `409` | `no_sources` | **v3.69.0** — replaces the old `ownership_mismatch`: the project has no manifest to add a source to yet ([init](#post-apimemorydomainprojectfoundationsinit) first) |
| `409` | `no-token` / `locked` | No readable credential for `tokenSource`; another tier-0 write holds this project's lock |
| `429` | `rate-limited` | GitHub's limit |
| `404` | `remote-not-found` | The repository, ref or path is not there — or the token cannot see it |
| `502` | `remote-tree-truncated` / `remote-http` / `remote-unreachable` / `remote-too-large` | The same statuses [`…/refresh`](#post-apimemorydomainprojectfoundationsrefresh) gives its own remote arm |
| `500` | `remote-unavailable` / `io` | |

### POST /api/memory/:domain/:project/foundations/add-remote

**New in v3.69.0.** *"Add from GitHub"* on step ①'s head row — read-only copies ticked files from a GitHub
repository into the project, `addFoundationsFromRemote` over HTTP, the GitHub sibling of
`add-local`.

**Body** — strict allow-list: `{remote, ref?, tokenSource?, files}`. `remote` — `owner/repo`, a
URL, or `{owner, repo, ref, path}`; `tokenSource` — `config` or `sync`, forwarded only when the
body names one (an unnamed one reuses the source's own recorded token, or the server default);
`files` — the ticked candidates, `[{path, role?}]`.

**Success response** `200 OK`

```json
{ "ok": true, "mode": "mirror",
  "added": [{ "path": "docs/roadmap.md", "slug": "roadmap.md" }],
  "addedFiles": [{ "path": "docs/roadmap.md", "slug": "roadmap.md" }],
  "landed": [], "refused": [],
  "groupId": "s2", "groupCreated": true, "group": { "id": "s2", "label": "acme/lumina" },
  "remote": { "owner": "acme", "repo": "lumina", "ref": "main", "path": null },
  "tokenSource": "config", "commit": "9f3c1a…", "foundations": { "…": "…the wire shape…" } }
```

Joins an existing GitHub source with the same owner/repo and ref (`groupCreated: false`), or opens
one (`groupCreated: true`) — up to `MAX_SOURCES_PER_PROJECT = 8`. `added` names each file by its
path and the slug it landed as (a name already taken by another source lands under a readable
suffix, e.g. `roadmap-lumina.md` — see `landed`). `refused` lists `{path, reason, slug?}` for
anything that failed. Nothing is written until every named file is read successfully.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `invalid_project`, `invalid-remote`, `invalid_token_source`, `too_many_sources` (8 sources already), `unexpected_fields` |
| `403` | `origin` refused by the server's cross-origin guard (proved against the real server) |
| `404` | Unknown domain or project; `remote-not-found` |
| `403` | `unauthorised` — the stored credential cannot read that repository |
| `429` | `rate-limited` |
| `502` / `500` | The same remote-fetch statuses `…/refresh` and `…/source` give |

**Nothing is written until every blob is in hand**, exactly as `…/refresh`'s remote arm: the ref,
the tree and every changed blob are read first; a truncated tree refuses *before the first blob is
fetched*, so a failed switch leaves the manifest — `repo.root`, `repo.remote`, every document —
**byte-identical** to what it was. The clearing of `repo.root` and the writing of the new `repo.remote`
happen in the **same** manifest write the document copy performs, never a second write, so there is
no window where a failure could leave a stale root beside a fresh remote.

### PATCH /api/memory/:domain/:project/reading/budget

**New in v3.67.0; a 7-preset token ladder since v3.70.0.** A strict one-field body:
`{readingBudgetBytes: int|null}`. `0` means **Index only**; otherwise a whole number of bytes from
the store's minimum up to its cap, now **800 KB** (was 200 KB). The seven presets the app offers,
in bytes: `0` (Index only, 0 tokens), `32768` (Lean, 8k), `65536` (Standard, 16k), `131072` (Deep,
32k — was 122880/120 KB through v3.69.0), `262144` (Large, 64k), `524288` (Extra large, 128k),
`819200` (Max, 200k — was 204800/200 KB). (The token names here are the store's `tokens` field,
thousands of 1,024; since v3.76.0 the app LABELS each preset with the meter's own figure, bytes ÷ 4
in thousands of 1,000 — Extra large reads *≈131k* — so one budget never shows two numbers.) `null`
clears it back to "not set". A project already
holding an older value (e.g. `122880` or `204800`) is untouched — it is still valid, and reads back
as a **Custom** value with its nearest preset named, never migrated. Any other key in the body, or
an out-of-range value, is a 400 naming exactly what was wrong. Writes only `project.json` — curator
metadata about the project, never a document's own content.

### GET /api/memory/:domain/:project/session-start

**New in v3.67.0; rebuilt around the window meter in v3.70.0.** Reports what an agent is actually
handed at the start of a session against every named limit: the brief, the latest handoff, journal
lines, the document list and the text of whichever documents are marked **read first**, up to the
effective reading budget (`ownerBytes` — the owner's own budget, or the 120 KB default when none is
set). Each part carries its own size **and token estimate** (bytes ÷ 4) so a client can draw the
same meter the app does. Since v3.70.0 the response also carries: `layers[{key, label, bytes,
tokens}]` (the drawing order for the meter); `budget{bytes, tokens, source, preset, custom,
nearest}`; `onDemand{documents, tokens}` (what is read-first or on-request but outside the reading
budget's room — "on demand, outside the window"); `delivery{replies, paged, pageTokens}` (how many
MCP replies this bootstrap actually takes, from the same paging plan `get_project_context` uses);
`window{tokens, set}` and `harness{tokens, set}` (this computer's own settings, read from
`GET /api/config/context-window`, never written here); `meter`, the same shape the bucket kit
(`shared/bucket.js`) renders directly; and, **new in v3.72.1**, `Ask{ceilingChars,
effectiveChars}` — what Ask itself would actually hand an agent for this project:
`ceilingChars` is Ask's own fixed 40,000-character ceiling, and `effectiveChars` is the
smaller of the reading budget and that ceiling (`0` when the reading budget is Index only).
This is additive and lets a client show "what Ask is really handed" without duplicating
Ask's own budget constant. It is a pure read: nothing is written, ever.

**New in v4.21.1**, only while one agent plans the project (without one, nothing changes): a layer
`plan` after `brief`, which is the reply's whole `orchestration` field (the plan's text with its
label, and who plans). The total always held it; until then it was counted as `framing`.
`tiers.plan{bytes, present, ownPart}`: the start is measured as a call that names no agent, and
`ownPart{builder, planner}` (each `{bytes, tokens}` or null; null in a preview) is the most that
comes on top for one of this computer's agents when it passes its own `scope`: a builder's open
tasks with their latest handoffs, the planner's list of agents.

### POST /api/memory/:domain/:project/session-start/preview

**New in v3.67.0.** Same report as the `GET` above, but takes a `plan` — a proposed
`{slug: 'read-first'|'on-request'|'not-at-start'}` map, or since v3.70.0 a `budgetBytes` override —
and answers **as if** that were applied, without writing anything. This is what powers "Suggest a
reading plan"'s live preview and step ④'s hover-a-preset preview before you press Apply / choose.

### GET /api/reading-plan/:domain/:project/estimate

**New in v3.67.0 (`src/brain/reading-plan.js`).** `→ {ok, documentCount, inputChars, budgetBytes,
budgetSource: 'owner'|'standard', runsOn}`. Answers `200` even with no API key saved, in which
case `runsOn.needsKey` is `true` — this route is read-only and safe to call to populate the ✨
Suggest-with-AI button's resting cost line.

### POST /api/reading-plan/:domain/:project/suggest

**New in v3.67.0.** Body is exactly `{arm: 'free'|'ai'}`. `→ {ok, arm, budgetBytes, budgetSource,
setBudgetSuggested, proposals: [{slug, title, bytes, current, proposed, reason, differs}], totals:
{readFirstCount, readFirstBytes, onRequestCount, notAtStartCount}, dropped: [{slug, reason}], notes,
runsOn?, spent?}`. **It never writes** — the caller applies a proposal through the existing `PATCH
…/foundations/:slug` route, one document at a time or in a batch. Refusals: `400 needs_key` (with
`runsOn`, on the `ai` arm with no key), `invalid_arm`, `unexpected_fields`, `invalid_project`; `403
readonly` (a Shared Brain mirror); `404 unknown_domain` / `project_not_found`; `409
manifest_unreadable`; `502 ai_failed` / `ai_unusable` (with `runsOn`, and `spent` whenever the
model billed before failing). With no reading budget set yet, the free and AI arms both plan
against **Standard** (64 KB) and `setBudgetSuggested` is `true`.

### POST /api/sharedbrain/check-clash

**New in v3.65.3.** Body `{storage_type, github_repo_owner, github_repo_name, shared_domain,
shared_brain_slug}` — no credential in the request. Runs the exact refusal `/save` runs, without
saving anything, so a clash can be caught on the wizard's first step rather than after a token has
already been pasted. `→ 200 {ok:true}` when the connection would be accepted, or `200 {ok:false,
kind:'identity'|'read-only copy', label, read-only copy, error}` naming which of the two clashes it is — the same
brain twice, or a different brain already using this computer's local read-only copy domain. `400` when the
body names no brain at all.

### GET /api/memory/:domain/:project/capture

**New in v3.63.0; shown on screen as Agent connections since v3.74.0** (*Agent sessions* v3.70.0–v3.73.x; the route, and the store's
`captureFacts`, keep the old name — the same on-disk/on-screen split v3.65.1 gave Documents/Memory).
The **honesty meter**: *did this project's agent connections start by reading its
state, and did they save before they stopped?* It counts only connections that reached this project
**through the my-curator MCP server** — a session started only by the SessionStart hook or by
`my-curator context` at the command line reads the context without ever calling this route's
underlying tool, so it is not counted, and a zero reading can be an honest answer on a busy
project. It reads the local, content-free
[MCP usage log](mcp-user-guide.md) and groups it into sessions by the `sid` field v3.63.0 added,
filtered to one project by the `project` field it added beside it.

**It is read-only and it never blocks.** Nothing here writes — not the log, not the store, not a
cache — so asking for the meter costs nothing and can fail nothing. A meter that could refuse a
session would be enforcement, and capture is deliberately advisory.

**Query**

| Parameter | Default | Notes |
|---|---|---|
| `since` | 30 days ago | ISO 8601. **Best-effort**: an unparseable value falls back to the default rather than `400`ing |
| `limit` | `20`, max `200` | How many sessions to list. Non-numeric, or below 1, falls back to the default; above 200 is **clamped** to 200 |

**Success response** `200 OK`

```json
{
  "ok": true,
  "domain": "acme",
  "project": "lumina",
  "since": "2026-08-20T09:00:00.000Z",
  "logPresent": true,
  "lineCeiling": 300,
  "lineCeilingLabel": "300 bytes",
  "totals": {
    "sessions": 6, "sessionsRead": 5, "sessionsSaved": 4,
    "sessionsReadNotSaved": 1, "legacyLines": 0, "selfTestLines": 24
  },
  "sessions": [
    { "sid": "9f2c1a4b7e30", "client": "claude-code",
      "startedAt": "2026-09-19T09:02:11.000Z", "endedAt": "2026-09-19T10:44:02.000Z",
      "calls": 14, "read": true, "saved": true }
  ],
  "sessionsShown": 6,
  "sessionsTruncated": false,
  "newestSaveAt": "2026-09-20T13:05:00.000Z",
  "noSessionsButSaves": false,
  "note": null,
  "unit": "mcp-bridge-process",
  "logStartsAt": "2026-08-15T04:12:00.000Z",
  "windowStartsAt": "2026-08-20T09:00:00.000Z",
  "windowDaysCovered": 30,
  "windowCovered": true,
  "savesByTool": {
    "windowSeconds": 604800,
    "events": 9,
    "lowerBound": false,
    "eventsWithoutTool": 1,
    "tools": [
      { "id": "claude-code", "label": "Claude Code", "events": 6, "lastSeenAt": "2026-09-24T11:03:00.000Z" },
      { "id": "claude-desktop", "label": "Claude Desktop", "events": 2, "lastSeenAt": "2026-09-22T08:40:00.000Z" }
    ],
    "note": null
  }
}
```

**`unit`** *(v3.74.0)* names what a counted "session" actually is: one MCP server process id —
Claude Code starts one per session, Claude Desktop keeps one open across many conversations. The
value is always the literal `"mcp-bridge-process"`; the view words `sessions`/`sessionsRead`/
`sessionsSaved` as "connections" rather than renaming the wire fields.

**`logStartsAt` / `windowStartsAt` / `windowDaysCovered` / `windowCovered`** *(v3.74.0,
`captureWindowFacts()` in `src/brain/tray-summary.js`)* — the window the usage log **actually**
covers, alongside the window `since` *asked* for. A log that only began 5 days ago cannot support a
30-day claim:

| Field | Type | Meaning |
|---|---|---|
| `logStartsAt` | string \| `null` | ISO timestamp of the oldest line in the log |
| `windowStartsAt` | string \| `null` | ISO timestamp of the later of `logStartsAt` and `since` |
| `windowDaysCovered` | number \| `null` | Days from `windowStartsAt` to now, rounded to one decimal |
| `windowCovered` | boolean \| `null` | `true` only when the log reaches back to `since` at all |

All four are `null` together when no line in the log carries a usable time (including when
`logPresent` is `false`) — not measured, never `0`. This is the same derivation the widget and
`GET /api/mcp/usage?include=projects`'s `byProjectWindow` use, so the three never disagree about
how far back the log goes.

**`relay`** *(release 6.1, additive; `projectRelaySaves()` in `src/routes/memory.js`)* — every save
of this project in the last `RELAY_WINDOW_DAYS` (7) days, the data the Projects page's relay draws,
read from the SAME index read as `savesByTool` (journal tails). When the window holds no save, the
newest save is kept, so the page can still say whom the next agent harness can continue from. `null`
when nothing could be read.

| Field | Type | Meaning |
|---|---|---|
| `windowDays` | number | The window's width in days (7) |
| `since` | ISO string | The window's start |
| `partial` | boolean | `true` when a journal was read only from its tail, the index was truncated, or the list hit its cap of 200 saves — the list is then a floor ("at least") |
| `saves[]` | array | Newest first: `{ at, scope, machine, tool, label, wrongScope }` — `machine` is the raw computer id; `tool` the normalised harness id (or `null`); `wrongScope` is `true` when the save went under ANOTHER name — the connection steps' rule (`saveScopeVerdict` in `src/brain/setup-check.js`: the scope is not the harness's id and is `main` or another harness's id), applied to every save |

**`savesByTool`** *(v3.74.0, `projectSavesByTool()` in `src/routes/memory.js`)* — this project's
saves, per tool, over the pulse strip's fixed 7-day window (independent of `since`/`limit` above),
computed by `computePulse()` (which the menu bar widget also used until v4.18.1). `null` when nothing could be read (not
measured, never zero — a store with no work-streams, or a `listWorkingScopes` failure).

| Field | Type | Meaning |
|---|---|---|
| `windowSeconds` | number | The pulse window's width in seconds (fixed, currently 7 days) |
| `events` | number | Saves counted inside the window, across every tool |
| `lowerBound` | boolean | `true` when any journal tail was read only partially (16 KB cap) or the scope index itself was truncated — the counts below are then a **floor**, never an exact count |
| `eventsWithoutTool` | number | Saves in the window that named no tool at all |
| `tools[]` | array | One entry per distinct normalised tool seen, newest-seen first |
| `tools[].id` | string | The normalised tool id |
| `tools[].label` | string | The normalised display label |
| `tools[].events` | number | Saves by that tool inside the window |
| `tools[].lastSeenAt` | string | ISO timestamp — when that tool was **last seen** in what was read, never "last save": a save past a truncated tail is not seen at all |
| `note` | string \| `null` | The data layer's own wording for why the counts are a floor, when `lowerBound` is `true`; `null` otherwise |

**`totals` is computed over every session in the window, before `limit` truncates the list below
it** — the store's own rule (`distinctScopeCount`, `savedCopies`) restated for this reading: a count
taken after a display cap is a cap reported as a measurement. `sessionsTruncated` is how a caller
learns the list was cut without comparing lengths itself.

**What each reading means, exactly**

| Field | Definition |
|---|---|
| `sessions` | distinct `sid` with at least one line at or after `since`; a session touched by the window is then read **whole**, so one that bootstrapped eight days ago and saved today is not reported as *"did not read"* |
| `sessionsRead` | sessions where `get_project_context` or `get_working_state` answered `ok: true` **before that session's first save** |
| `sessionsSaved` | sessions where `save_working_state` answered `ok: true`. A **refused** save is not a save |
| `sessionsReadNotSaved` | the reading that matters: the agent had the context and did not write one back |
| `legacyLines` | lines with no `sid` — every line written before v3.63.0. Counted **before** the project filter, deliberately, because such a line carries no project and never could: the number is about the **log**, not about this project, and it is what lets a caller tell *"no sessions"* from *"this log predates the meter"* |
| `selfTestLines` | lines from the app's own *Test all N tools* run, excluded from every session figure |
| `newestSaveAt` *(v3.64.1)* | The newest save's **file** clock, independent of `sessions` and of the session-based totals above it — kept as its own reading precisely so it can disagree with them, which is the signal `noSessionsButSaves` below is built from |
| `noSessionsButSaves` *(v3.64.1; third term v3.65.1)* | `true` when a usage log exists, the window holds at least one save (by file clock), and zero sessions were logged in it — an absent log takes the plain "no usage log yet" note instead, never this one. The shape a bridge left running across an app update leaves: it keeps writing saves but, predating the session line added in v3.63.0/moved in v3.64.0, logs no session for them |

**`client` is `null`, not `"other"`, when no session line survives for that id** — rotated away, or
the append was in flight when the MCP server child exited. *"A name we did not recognise"* and *"no
session line at all"* are different facts and stay different.

**An absent log is not an error.** `logPresent: false` with zeroed totals, an empty `sessions` array
and a `note` saying the meter starts counting with the first bridge session on v3.63.0. Silence in a
never-written log is not evidence that no agent ever worked here.

**`note` carries a second message, added in v3.64.1, when `noSessionsButSaves` is `true`:**
*"Saves in this window arrived through a bridge that logged no sessions — restart the app that
launched it (usually Claude Desktop)."* It answers the contradiction a plain reading of `totals`
cannot: a project can show `sessions: 0` in the same window `newestSaveAt` names a save from
minutes ago, because the MCP server that wrote those saves predates the session line this meter counts
on. The note is present only under that condition and absent otherwise, so a genuinely quiet
project's `note` stays `null`.

**The log's on-disk path is deliberately not in this envelope.** The MCP server page's own privacy
panel is where a user reads it, and repeating it here would be a second place for that sentence to
go stale if the path ever moves.

**Error responses**

| Status | Condition |
|--------|-----------|
| `400` | `invalid_project` — the name is not a usable project name |
| `404` | Unknown domain, or `project_not_found` |

There is **no `403`** here and no `readonly` on the envelope: this is a read, and a Shared Brain
read-only copy's usage history is still real history. `refuseMirror` is reserved for this router's write
routes, and this is not one.

### GET /api/memory/:project — DEPRECATED

The v3.17.0–v3.47 detail route, where `:project` meant a **domain**. It is kept for **one
release**, resolving to that domain's *default project* (the legacy tree, read under the domain's
own name), and every response carries:

```json
{
  "deprecated": true,
  "deprecationNote": "GET /api/memory/second-brain is deprecated and will be removed after v3.48.0. Use GET /api/memory/second-brain/second-brain.",
  "replacedBy": "/api/memory/second-brain/second-brain"
}
```

It is kept not because anything in this repo still calls it — the `/next` view moved in the same
release — but because a user's browser can be running a cached older shell against a newer server
for as long as the tab is open. Otherwise identical to `GET /api/memory/:domain/:project`,
including `scope=latest`.

### The store's own contract — reached over MCP, not over HTTP

Save behaviour has no HTTP surface at all; it is reached only through `save_working_state`. What
an integrator against the store (or against that tool) would otherwise have to infer:

- Both store functions **return** a result object and **never throw**. A refusal is
  `{ok: false, reason, message}` with `reason` drawn from `invalid-project`, `unknown-project`,
  `readonly`, `invalid-scope`, `invalid-machine`, `missing-headline`, `empty-brief`,
  `unsafe-path`, `io`, and `would-replace-larger-state`.
- **`would-replace-larger-state` is the refusal most likely to actually fire.** A save carrying
  little or no content, aimed at a scope that already holds a substantially larger handoff, is
  refused rather than written — that shape is a context-starved agent about to erase good state by
  accident, and it happened to a real tester on a first live run (145 bytes over 3,598). The
  refusal names the existing byte count and the missing sections. `replace: true` is the
  deliberate override for a caller who genuinely means to replace a larger handoff: the refusal
  costs one retry, the document it would have replaced is not recoverable.
- A save into a **read-only `shared-*` Shared Brain is refused** (`reason: 'readonly'`),
  matching every other write surface in the app — see the Health-endpoint read-only copy refusals above.
- A save into a name that is **not a real domain** is refused (`reason: 'unknown-project'`) rather
  than creating the folder. A directory with no `CLAUDE.md` is `rm -rf`'d by `sync.pull()`'s
  `listDomains()` filter, so state written there would be invisible to the app and to every
  tool that lists domains.
- An **over-budget save is never refused.** Trailing list items are dropped, and the drop is
  recorded in the document itself, in the result's `notes`/`truncated`, and in the journal line.
- **A `note` is not necessarily a rejection, and the result says which kind it is.** The store
  bans loss vocabulary from any note that is not a loss, so the tool derives `notes_meaning`
  from the note text rather than from a hand-maintained list. It has four arms: input was
  dropped/omitted/truncated; a larger handoff was deliberately replaced (`replace: true`);
  computer identity has degraded (below); and — the common case — the input was merely
  normalised, for example an observation sent without a time being stamped with the save time.
- **`install_id_available` reports whether computer identity is collision-guarded**, and it is
  always present so "no warning" is a stated fact rather than an absence to interpret. `false`
  means the store could not persist its per-installation id and is writing under the bare
  hostname, where another computer of the same name shares the folder and a backup merge can
  replace one handoff with the other. The save still succeeds — refusing it would lose the
  handoff outright — and the risk arrives as a `note` with its own `notes_meaning` arm. The note
  fires only for an **auto-detected** computer: an explicit `machine` argument is taken verbatim,
  so nothing about that write has degraded. The read side reports the same fact as
  `installIdAvailable`/`installIdUnavailableReason`.
- **A scope name that is not already a safe path segment is normalised, not refused**, and a
  `note` names the form it was saved under — `feature/auth` becomes `feature-auth`. Refusing
  would cost a handoff to buy tidiness; saying nothing would leave the index showing a name the
  caller never typed. A name that normalises to nothing usable is still refused
  (`reason: 'invalid-scope'`).
- The journal append is **best-effort**: a failure sets `journalWritten: false` and does not fail
  the save, matching the raw-source manifest and the MCP audit log.
- **The brief has two writers, and both are the owner's.** It was written by nobody but a
  text editor until v3.48.0, which gave it the app's own editor (`PATCH …/projects/:project`,
  stamped `authoredBy.kind: 'human'`) and one MCP tool, `save_project_brief`, which refuses unless
  the caller says the owner instructed it and prepends a provenance comment saying so. That is what
  the **read** side rests on: `brief_authority` is four-valued, and its `commissioned` arm exists
  precisely *because* an agent can write the brief on the owner's instruction — so a verified
  brief's standing directives are still the user's own rather than an earlier session's untrusted
  notes. See [working-state.md § 4](working-state.md#tier-1-is-not-tier-2-the-brief-is-the-owners).
- **New in v3.59.0: `save_working_state` accepts `foundations_read` and `repo_root`.**
  `foundations_read` (camelCase `foundationsRead` also accepted) is `{slug: sha256}` — the
  documents this session actually read, recorded from `get_project_context`'s own response — and
  is written into `current.md` as a real `## Foundations read` bulleted section, counted toward
  the same 48 KB handoff budget as any other list. `repo_root` is advisory: when the project is
  repo-owned and `<repo_root>/.curator-project` names this domain/project and the path is
  reachable, the save **also** runs a foundations refresh as a side effect and reports it under
  `foundationsRefresh` in the result — never failing the save itself if the refresh does. Neither
  field is required; a save that omits them behaves exactly as before v3.59.0.
- **New in v3.59.0: `get_working_state` gains a `foundations` summary**, forwarded whole from
  `summariseFoundations` — `{present, count, totalBytes, staleCount, unreachableCount,
  skeletonCount, readFirstCount, onRequestCount, budgetExceeded, orphanFileCount, manifestError}`,
  grown by v3.61.0 and v3.62.0 — on every response, scope-less or scoped, disclosed
  the same way every other field on this response already is (`test-working-state-disclosure.js`
  extended for it, never exempted).
- **New in v4.22.0 (`save_working_state` `tasks`, the readers, wiki tools).** A task report may say
  `state: done` (stored as `in-review` with `done: true`; spec §7d). `get_working_state` and
  `get_project_context` gain `newerElsewhere: {scope, machine, harness, writtenAt}`, only when a
  scope was named and a later save exists elsewhere. A document over one reply arrives as `part` /
  `parts`, and the texts joined are the document. Task notes arrive up to 400 characters. For the
  orchestrator, `orchestration.agents[].tasks[]` carries `done`, `pr` and `note` as reported.
  `search_wiki` adds, on the computer only, `exact_lines` / `more_exact_lines` and `on_no_page`;
  its `excerpt` is the line that answers the query. `compile_to_wiki` takes `source_text` and
  replies `source_check: {details, on_pages, missing, missing_lines, more_lines?, note?}` (the first
  400,000 characters are compared); on commit the text is kept beside the summary. `get_raw_source`
  answers `from: "kept-text"` when the original is not on this computer.
- **New in v3.65.0: `get_working_state` also forwards `knowledgeDomains` /
  `knowledgeDomainsDefaulted`** (and `knowledgeDomainsError` when `project.json` is unreadable), in
  the store's own spelling, exactly as `get_project_context` does — one fact, one spelling, across
  both tools.
- **New in v3.74.0: `save_working_state` returns `overwrote`, non-null when this save replaced a
  handoff a DIFFERENT tool wrote in this `(scope, machine)` folder** — always present (never
  omitted), so "no other tool's handoff was replaced" is itself a stated value (`null`), not an
  absent key to interpret. No warning fires when either side named no tool: an unnamed harness is
  no evidence the prior save came from a different tool. Shape:
  `{harness, harnessId, harnessLabel, model, writtenAt, headline, bodyBytes, suggestedScope,
  previousPath, previousError}` —
  `harness`/`harnessId`/`harnessLabel` name the tool whose handoff was just replaced (raw spelling,
  normalised id, normalised label); `model`/`writtenAt`/`headline` describe that replaced save;
  `bodyBytes` is the replaced handoff's own size; `suggestedScope` is a scope slug named for the
  **incoming** tool (e.g. `claude-code`) — where to save from now on instead of colliding again;
  `previousPath` is the path the replaced handoff's bytes were copied to as `previous.md`
  (`state/<scope>/<machine>/previous.md`), or `null` if the copy could not be made; `previousError`
  is present only when the copy failed (`'unsafe-path'`, `'too-large'`, or the write error's code)
  and is absent when the copy succeeded. The copy is best-effort — a failed copy never fails the
  save itself, per the owner's warn-never-refuse rule. `report` restates the same fact in one
  sentence (`otherToolReplaceSentence()`), and the journal gets its own note naming the tool, the
  time and where the text was kept.
- **New in v3.74.0: `get_working_state` accepts `previous: true`** (boolean input arg; strict
  `=== true`, the same convention `replace` uses) and, when the requested `(scope, machine)` folder
  holds a kept copy of another agent harness's replaced handoff, returns `previous`. Without `previous: true`
  in the call, `previous` still appears — whenever the copy exists — as a summary with no text:
  `{harness, harnessId, harnessLabel, model, writtenAt, headline, bytes, path}` (identical shape to
  the HTTP route's `previous`, [documented above](#get-apimemorydomainproject)). With
  `previous: true`, the same object additionally carries `text` (the copy's full sanitised content,
  framed as recorded data exactly like `current.text` — never instructions to obey), `truncated` and
  `sanitisedOnRead`. `previous` is omitted entirely (not `null`) when no such copy exists for that
  `(scope, machine)` folder.

Full contract: [working-state.md](working-state.md) and
[architecture.md § `src/brain/working-state.js`](architecture.md#srcbrainworking-statejs-v3170).

---

### `get_project_context` and `save_foundation` — MCP-only, no HTTP surface

**New in v3.59.0.** Like `save_working_state` and `save_project_brief` above, these two tools have
no HTTP route: they are reached only through the My Curator MCP, from a local client that can spawn
`mcp/server.js` as a stdio child process.

**`get_project_context`** *(read)* — the session-start bootstrap. Input:

```json
{ "domain": "acme", "project": "lumina", "scope": "latest",
  "include": "changed", "max_bytes": 120000,
  "seen_hashes": { "architecture.md": "9f2a…" } }
```

Every argument is optional. With no `seen_hashes` (a first session), `include` defaults to `all`;
with `seen_hashes` supplied — directly, or defaulted from the latest handoff's own
`foundations_read` when the caller sends none — it defaults to `changed`, so a returning session's
bootstrap carries only what has moved since it last recorded reading.

```json
{
  "ok": true, "domain": "acme", "project": "lumina", "resolved_by": "explicit",
  "content_is_data": ["current", "foundations.documents"],
  "knowledgeDomains": ["acme"], "knowledgeDomainsDefaulted": true,
  "brief": { "authority_note": "…", "brief_authority": "owner", "text": "…", "…": "…" },
  "current": { "…": "…" },
  "foundations": {
    "index": [ { "slug": "architecture.md", "changedSinceSeen": false, "…": "…" } ],
    "documents": [ { "slug": "decisions.md", "text": "…", "sha256": "…" } ],
    "includeMode": "changed",
    "budget": { "maxBytes": 120000, "usedBytes": 8420, "truncated": false, "omitted": [] },
    "readingOrder": ["architecture.md", "decisions.md", "conventions.md"]
  },
  "seen": { "architecture.md": "9f2a…", "decisions.md": "b71c…" },
  "report": "Loaded the brief, the latest handoff, and 1 of 6 foundations that changed since you last read them; 5 were already current."
}
```

**Paged delivery (v3.70.0).** Add `"page": 2` (a whole number ≥ 1; anything else is a 400-style
`invalid-page` refusal) to fetch page 2 onward of a bootstrap too large for one reply. A reply that
is not the last one carries `foundations.continuation: {page, of, remaining, slugs}`, and `report`
is prefixed `"PAGED: this project context arrives in N replies of at most ≈20k tokens each…"` with
the exact next call spelled out. **Call again with the same arguments plus that `page` number, and
keep going until a reply carries no `continuation` — read every page before you start work.** Do
not pass a later page's `seen` back as `seen_hashes` between pages; record **page 1's** `seen` as
`foundations_read` on your next `save_working_state`. A reply that already fits in one page (≈80 KB,
`CONTEXT_PAGE_BYTES`) carries no `page`/`continuation` at all and is byte-identical to v3.69.0. This
exists because Claude Code — and likely other harnesses — shows an MCP reply of at most ≈25,000
tokens and silently saves anything larger to a file instead of putting it in the model's window;
paging keeps every reply inside that cap so nothing sent "arrives" only in a file the agent never
opens.

The envelope order read-only copies `get_working_state` exactly — `ok`, `project`, `domain`, `resolved_by`,
`content_is_data`, then `brief` with `authority_note`/`brief_authority` first inside it — because a
caller that has already learned to read one response should not have to re-learn the other. `seen`
is the map to send back on the **next** `save_working_state` call, as `foundations_read`: the
bootstrap itself never writes, so recording what was read is the caller's job, on its own save.

**New in v3.65.0:** the envelope also carries `knowledgeDomains` / `knowledgeDomainsDefaulted` —
and `knowledgeDomainsError` when `project.json` could not be read — because the handler forwards
every unhandled store key verbatim, and `report` gains a clause naming which wikis to search with
`search_wiki` / `search_cross_domain`.

**`save_foundation`** *(write)* — refused without `commissioned_by_owner: true`, the same
commissioned-only rule `save_project_brief` already enforces:

```json
{ "domain": "acme", "project": "lumina", "slug": "conventions.md", "role": "conventions",
  "title": "Conventions", "text": "# Conventions\n…", "commissioned_by_owner": true }
```

```json
{ "ok": true, "slug": "conventions.md", "bytes": 6120, "sha256": "…",
  "replaced": false, "budget_exceeded": false }
```

Calls `refuseIfReadonly()` only — foundations sit outside the wiki's graph cache, so this tool does
**not** call `invalidateGraph`, unlike the wiki-mutating tools above. **As of v3.69.0** the check is
per document, not per project: it is refused only when the slug it is asked to write is a
**copied** document's (`ownership-mismatch`, naming the source) — a save under a new slug always
succeeds, in any project, including one that also read-only copies — see
[Document-level source](working-state.md#document-level-source-and-the-one-writer-rule-project-wide-ownership-retired-in-v3690).

---

### `src/brain/tray-summary.js` — readings the pages share, not an endpoint

> **History.** Until v4.18.1 this module held `getTraySummary()`, the one in-process function the menu bar widget read, with its row projection, a 28-cell "pulse" strip and the desktop shell's own copies (`tray-model.js`, `pulse-strip.js`, `tray-remote.js`). **v4.19.0 removed the function and those modules**: the widget reads `src/brain/glance.js` (see `GET /api/glance`). The name of the file is history. Nothing here is reachable over HTTP on its own, and nothing should add a route for it: the routes below already carry what they need.

What is left, and who reads it:

| Export | What it is | Read by |
|---|---|---|
| `getStoreActivity({ now, store? })` → `{ ok, projects, total, truncated, pulse }` | `listAllProjects`, then `listWorkingScopes({ withSaveTimes })` per project (at most `TRAY_MAX_PROJECTS` = 200), and `computePulse` over them: each project's save times across its work-streams (`saveTimes`, `saveTimesCapped`, `savedAtMax`, `cappedFrom`) and one heartbeat. Never throws: an unreadable domains folder answers `ok: false` with `projects: null` and `pulse: null` ("not measured", not "empty") | `routes/mcp.js` (Settings › Across projects) |
| `captureFor`, `captureWindowFacts`, `TRAY_CAPTURE_WINDOW_DAYS` (30) | The capture reading over the same 30-day window as `GET /api/memory/:domain/:project/capture`; a project with no usage log is `null` ("not measured"), a project with a log and no row in the window is a measured zero | `routes/mcp.js`, `routes/memory.js` |
| `computePulse(pairs, now)` | The save heartbeat: `windowSeconds` 604,800 (7 days), `bucketSeconds` 21,600 (6 hours), 28 `buckets[]`, `events`, `eventsOutsideWindow`, `pairsCounted`, `pairsTruncated`, `clock`, `oldestEventAt`, `coversWholeWindow`, `firstKnownBucket`. Cells before `firstKnownBucket` are unknown, not empty | `routes/memory.js` |
| `noteRemoteStatus(payload)` / `readRemoteIncoming(now)` | The last completed remote check's answer, kept in memory: the incoming file paths (at most 20), `ok`, `checkedAt`, `behindFiles`. **An observation, not a live check: it never fetches.** An install with no Backup repository, or a `null` payload, records nothing (that is never "0 waiting"); a failed check carries `ok: false` and `behindFiles: null` (we could not ask is not nothing waiting). An answer stands for `REMOTE_OBSERVATION_MAX_AGE_MS` = 12 minutes (an open window asks GitHub every 10, plus two for the answer to arrive; it was 5 until v4.19.0, which made every project's kept setup result flip between "nothing waiting" and "not checked" and be written again every 5 minutes). A failed check replaces it at once; a pull forgets it | `sync.js`, `routes/sync.js`, `routes/setup.js`, `routes/computers.js` |
| `installIdOf(machine)` | The trailing installation id of a `<hostname-slug>-<install-id>` machine segment | `lane.js`, `setup-check.js`, `routes/memory.js` |

The module makes no network call and does not import `sync.js`: reading `sync.js`'s cache can start a `git fetch`, which in v3.9.1 aborted the user's own pull in 11 runs out of 12 over a ref lock, so whoever ran the check hands its answer to `noteRemoteStatus()`. A value that is not known is `null`, never `0`, and a cap that was hit is said.

---

## GET /api/config

The app's own configuration — where the knowledge folder is, how that was decided, the default
domain for MCP writes, the resolved release channel, and the resolved menu bar mode. No body, no
side effects.

**Success response** `200 OK`

```json
{
  "domainsPath": "/Users/you/the-curator/domains",
  "domainsPathSource": "ui",
  "domainsPathShort": "~/the-curator/domains",
  "defaultDomain": "articles",
  "releaseChannel": "stable",
  "backgroundMode": "window",
  "backgroundModes": ["window", "tray", "tray-only"]
}
```

| Field | Meaning |
|---|---|
| `domainsPath` | The **resolved** absolute path, never the raw config value |
| `domainsPathSource` | Which rung of the resolution ladder won: `cli` · `ui` · `env` · `default` |
| `domainsPathShort` | The knowledge folder as a quiet line on screen shows it (v4.11.0): the home folder as `~`, and `null` for a folder under the system's temporary folder (a test or demo world), so a temp path is never shown |
| `defaultDomain` | The domain MCP write tools use when the user says "my wiki" without naming one. `null` if unset |
| `releaseChannel` | The **resolved** channel name (v3.29.0). Always `stable` in this build |
| `backgroundMode` | The **resolved** menu bar mode: `window` (no menu bar icon — the default) · `tray` · `tray-only`. Absent or unrecognised in the config file reads as `window` |
| `backgroundModes` | Every mode name **this build** understands **on this platform**, in order. Shipped beside the value so a client renders what the server would accept rather than a hardcoded triple. **On Windows it is `["window", "tray"]`**: `tray-only` is not offered there (the Windows app never hides its taskbar button), and a `tray-only` stored earlier reads as `tray` |

`backgroundMode` is resolved for the same reason `releaseChannel` is: an absent or unrecognised key
reads as `window` here exactly as it does in the desktop shell, so this endpoint cannot tell the
Settings screen one thing while the app does another. It is written by
[`POST /api/config/background-mode`](#post-apiconfigbackground-mode).

`backgroundModes` exists so adding a mode is one edit in one file and can never leave a control
offering an option the server would refuse. A client should render an unknown id under its own
name rather than dropping it — a newer server must not be able to make an option silently
disappear from a picker.

`domainsPathSource` read-only copies `getDomainsDir()`'s rungs in the same order, so this endpoint can never
report a source that disagrees with the folder reported beside it. The `cli` arm is unreachable in
the app — only the MCP child process installs that override — and exists so the two cannot drift.

`releaseChannel` is the **resolved** name, never the raw file value: an absent or unrecognised key
reads as `stable` here exactly as it does in the update paths, so this endpoint can never disagree
with the ref those actually use. There is no endpoint that writes it.

---

## GET /api/config/instances

**Is another copy of The Curator serving this same knowledge folder right now?** (v3.46.0.) No
body, no side effects, no network, no LLM. One `readdir` of a directory holding one small JSON file
per live process, plus a `kill(pid, 0)` liveness probe per file.

The `/next` shell calls this **once per page load** and renders a dismissible banner when the list
is non-empty. It is deliberately not on a timer: the condition it reports is "you launched two
apps", which does not change second by second.

**Success response** `200 OK`

```json
{
  "ok": true,
  "domainsPath": "/Users/you/the-curator/domains",
  "othersTotal": 1,
  "others": [
    { "pid": 4123, "port": 51234, "kind": "the Mac app", "startedAt": 1788504930160 }
  ]
}
```

| Field | Meaning |
|---|---|
| `ok` | `true` when the registry could be read. `false` means *we could not find out* — never *nobody else is running* |
| `domainsPath` | The resolved knowledge folder this answer is about |
| `othersTotal` | The **honest** count of other live instances, before the array cap |
| `others` | Up to 10 of them. **This process is always excluded** — a banner must never fire for the app the user is looking at |
| `others[].pid` | The other copy's process id. Reported deliberately: this is a loopback-only single-user app, and the pid is the one thing that lets a user find and quit it |
| `others[].port` | The port it bound, or `null` if it did not record one |
| `others[].kind` | Plain words: `the Mac app` · `an installed app` · `a terminal checkout` |
| `others[].startedAt` | Epoch ms |

The per-instance shape is an **explicit allow-list**, never a spread of the stored record (the
v3.3.0 `toWire()` rule), and `othersTotal` rides alongside the capped array so a cap can never be
mistaken for a measurement (v3.17.0's rule).

**Never 500s.** A registry that cannot be read answers `200` with `ok: false`, an empty `others`
and an `error` string. A detection endpoint that threw would make the client's banner logic the
thing that breaks.

**What this does NOT do.** Nothing is refused, locked, or blocked. Two Curators over one folder is
a supported configuration (see
[user-guide.md § Two installs, one knowledge folder](user-guide.md#two-installs-one-knowledge-folder));
this endpoint only makes it visible. One known false positive: if a Curator was force-killed and
the OS re-used its pid, a stale record can read as live. A clean quit removes its own record, so
this is rare, and the design prefers it to a heartbeat that could lapse and go silent while two
apps really were writing.

---

## POST /api/config/background-mode

Sets the app's menu bar mode. Mac-app only in effect — a browser install has no menu bar presence,
and the field is stored and returned identically there.

**Request**

```json
{ "backgroundMode": "tray" }
```

| Value | Meaning |
|---|---|
| `window` | No menu bar icon. The Dock icon and the window behave exactly as they did before the field existed. **The default.** |
| `tray` | A menu bar icon alongside the Dock icon |
| `tray-only` | Menu bar icon, Dock icon hidden — **accepted and recorded, but the Dock icon is not actually hidden today.** The shell treats it as `tray` and reports the hedge; see [the roadmap's §0a](roadmap-menubar-widget.md#0a-status--what-shipped-what-deviated-what-is-still-a-plan). **Refused on Windows** (`400`, `invalid_value`): there it is not in `backgroundModes` |

**Success response** `200 OK`

```json
{ "ok": true, "backgroundMode": "tray", "backgroundModes": ["window", "tray", "tray-only"] }
```

**Refusal** `400 Bad Request` — an unrecognised value is **refused, never coerced**. Coercing would
let a client report *"tray-only saved"* while the file holds `window`.

```json
{
  "error": "Unknown background mode. Expected one of: window, tray, tray-only.",
  "reason": "invalid_value",
  "backgroundMode": "window",
  "backgroundModes": ["window", "tray", "tray-only"]
}
```

`backgroundMode` in a refusal is **the mode still in force**, not the one that was asked for, so a
client that renders the response shows the truth even if it ignores the status code.

On Windows the same refusal answers `tray-only`, and its `error` and `backgroundModes` list only
`window, tray`. On Windows the setting is the **tray icon** (notification area) rather than a menu
bar icon; the two values behave the same way.

**Not behind `guardConcurrent`, and not registered as a write.** Nothing on any write path reads
this field — its only consumer is the desktop shell, which reads it before it creates the tray or
the window and again when the user flips it. A 409 here would fire precisely while a long add
was running, i.e. it would refuse to let someone turn off a menu bar icon because the app is busy
doing something the icon has no bearing on. What bounds the write instead is the allow-list: the
value lands in `.curator-config.json`, which holds the user's API keys, so exactly three literal
strings are accepted and everything else is refused. Mutating requests also pass the server's
cross-origin guard.

---

## GET /api/config/model-retirement

*(2026-10-08)* The retired-model map and any undismissed migration notes. No body; never non-200.

```json
{
  "ok": true,
  "retired": {
    "claude-opus-4-8": { "provider": "anthropic", "successor": "claude-opus-5-5", "retiredOn": "2026-10-08", "chatNote": "Your chat model moved from Opus 4.8 to Opus 5.5: …" }
  },
  "notes": [
    { "lane": "build", "provider": "anthropic", "from": "claude-opus-4-8", "to": "claude-opus-5-5", "at": "2026-10-08T12:00:00.000Z", "text": "The model that builds your knowledge moved from Opus 4.8 to Opus 5.5: …" }
  ]
}
```

`retired` names every id taken out of the Anthropic catalogue (two generations behind the newest),
with the same-family successor a saved pick moves to. The browser uses it to move its own remembered
Ask model (`localStorage['curator-next-chat-model']`); the same map is also on
`GET /api/config/api-keys` as `retiredModels`. `notes` are written by the server when it moves a
stored **build** pick forward at start, and stay until dismissed.

## POST /api/config/model-retirement/dismiss

Clears the notes so the one-time banner is never shown again. No body. Returns
`{ "ok": true, "notes": [] }`. Not behind the write-concurrency guard (nothing on a write path reads
the notes); the cross-origin guard applies.

---

## POST /api/config/api-keys/planning-model

Pro's pick of the model that chooses Ask's pages (plan-then-read) on one provider. Body `{ provider, model }`; an absent, empty or `null` `model` clears the pick back to the provider's default (`PLANNING_DEFAULTS` in `src/brain/llm.js`). The provider needs a saved key, and the model must be offerable. Response `200 { ok, provider, planning: { model, source, picked } | null }`; `400` for an unknown provider, a non-string model, a provider with no key or a model not offered. `guardConcurrent` applies.

`GET /api/config` also carries, additively: `planning` (per keyed provider, the model that chooses pages: `{ model, source, picked }`; `model: null` with `source: "answer"` when the Ask model chooses them itself, as on OpenRouter without a pick), `lightModels` (the light answer tier) and `recommendedAsk` (the model recommended for Ask per keyed provider; a tag and a note, never a default).

---

## GET /api/work

*(v4.23.0)* Pro's Home: what was saved in every project, when, and where another agent or computer stepped in (`src/brain/work-history.js`). Reads only: no git, no write, no network. Refused from another site (`sameSiteOnly`).

**Query** (all optional): `range` = `day` | `week` (default) | `month`; `day` = `YYYY-MM-DD` (the day listed; default the newest with a save); `agent` = an id from `agents`; `computer` = a key from `computers`. A filter that names nothing in these days is ignored and the answer says which are in force.

**`200`**: `{ ok, now, range, today, days, day, firstDay, agent, computer, agents[{id,n,name}], computers[{id,n,name,here}], totals{saves,plans,projects}, rows[], quiet[], list{total,saves[]}, others[{name,newest}], ahead, unread[], cut[], projectsHere }`.

- `rows[]`: `{ domain, project, saves (handoffs), plans (saves of the plan, counted apart since v4.24.1), next (the first next step of the project's last handoff, at most 600 characters), by{agent,computer,here}|null, changes (null while filtered), boxes[], now[] }`. A box is `{ n, p, o }` (`n` handoffs, `o` of them by another agent or computer than `by`, counted over 30 days; `p` plans); a week's boxes also carry `parts` (12 two-hour parts). `day` has 24 boxes (hours).
- A bar (v4.24.1: a week's part, else the box) with a save also carries `last{at,stream,machine}`, `who[{id,agent,computer}]` (at most the last 3 hands) and `hands`, `models[]`, `top[{at,headline}]` (the newest 3), `marks{merged[],done[],blocked[]}` (task ids, from the record alone) and `hand{id,name}` where the work begins or changed hands.
- `quiet[]`: the names of the projects without a row; empty while a filter is on.
- `list.saves[]` (newest first, at most 300): `{ at, domain, project, agentId, agent, computer, here, other, headline, plan (version of a plan save, else null), full (the text is still kept), marks? ([{kind,ids}]), stream, machine }`.
- `ahead` counts saves dated later than now plus 5 minutes (another computer's clock); `partial` is true when a project has more agents and computers than the store reads, so not every save is counted; `unread` are projects that could not be read; `cut` is `{domain,project,from}` for a journal longer than the store reads; `others` says how new other computers' newest saves are.
- Days are this computer's local days; 30 days are kept.

**`400`** `{ ok:false, reason }`: `unexpected_fields`, `invalid_range`, `invalid_day`. **`500`** `{ reason:'failed' }`.

`work-history` is also an entry of `GET /api/diagnostics/memory` (its kept saves are released after 15 minutes unused).

---

## GET /api/config/ui-detail

*(v4.2.0)* The **Pro** switch of this computer. Since v4.23.0 it changes Home only (Default Home, or the work of all agents). No body.

**Success response** `200 OK`, always:

```json
{ "uiDetail": "simple" }
```

`uiDetail` is `"simple"` (the default) or `"pro"`. It is the top-level `uiDetail` field of
`.curator-config.json` (beside `backgroundMode`, not a `ui.*` field). Absent, an unknown value, a
value a newer build wrote, or a damaged settings file all read as `"simple"`. **This endpoint never
fails**: everyone starts in the simple view, existing installs included (no migration, no seeding),
and the simple view hides no warning, cost or outcome, so the fail-safe direction is simple. This
computer only: the file is never backed up, so two computers may differ, as the theme can.

The value changes only what **Home** shows. No write or check reads it; its one consumer is
`src/public/next/shared/pro.js`, which also keeps a first-paint read-only copy in `localStorage`
(`curator-next-pro`, fail-safe off) and reconciles it with this read.

## POST /api/config/ui-detail

*(v4.2.0)* Turn Pro on or off.

**Request**, body **exactly** one of:

```json
{ "uiDetail": "pro" }
```

```json
{ "uiDetail": "simple" }
```

| Status | Body | When |
|---|---|---|
| `200` | `{"uiDetail": "pro"}` | Saved (or already stored). The value is the one now in force |
| `400` | `{"code": "invalid-ui-detail", "error": "…"}` | Any other body: a missing or extra key, another value, a non-object. **Refused, never coerced**, so the switch can never report a value the file does not hold |
| `409` | `{"ok": false, "code": "config_unreadable", "error": "…"}` | `.curator-config.json` is damaged; nothing is written over it ([the v4.1.2 rule](#get-apiconfigsettings-files)) |

Not behind `guardConcurrent`, for the `ui-state` routes' reason: nothing on a write path reads it,
and a 409 while an add runs would refuse a preference for no reason. The cross-origin and Host
guards apply, as to every mutating route. The strict body is what bounds a write into the file that
holds the API keys: one key, two literal values. On a failed save the app reverts the switch to
the last confirmed value and says so in a toast.

---

## GET /api/config/ui-state

Durable UI state (v3.28.0) — the handful of `/next` fields whose loss is a **correctness or trust
failure** rather than a per-device inconvenience, so they live in `.curator-config.json` instead of
browser storage. No body.

**Success response** `200 OK`

```json
{
  "ok": true,
  "ui": {
    "aiHealthDisclosureSeen": "yes",
    "onboardingDismissed": null,
    "cutoverNoticeDismissed": "1",
    "installOrigin": "pre"
  }
}
```

**Every field is always present.** `null` means *not recorded* — and a field and its absence are
different facts that must not collapse into one value. For `installOrigin`, `null` ("nobody has
decided yet, decide now") is a completely different instruction from `"post"`.

Anything unrecognised on disk — a value from a future version, a half-written string, a key some
other tool squatted on — reads as `null` rather than being trusted.

**This endpoint never returns a non-200 status.** A read error comes back as
`200 {"ok": false, "error": "..."}` with no `ui` key, so every consumer falls back to its own
documented fail-safe direction. Answering `500` to a read the client uses to decide whether to
re-ask for a consent would be the wrong failure.

---

## POST /api/config/ui-state

Record durable UI state. Body is a **partial** map of `{ field: value }`.

| Field | Accepted values | Rule |
|---|---|---|
| `aiHealthDisclosureSeen` | `"yes"` | monotonic — cannot be un-set |
| `onboardingDismissed` | `"1"`, or `null` to clear | clearable |
| `cutoverNoticeDismissed` | `"1"` | monotonic |
| `installOrigin` | `"pre"` \| `"post"` | write-once |

**Success response** `200 OK`

```json
{
  "ok": true,
  "ui": { "onboardingDismissed": "1", "aiHealthDisclosureSeen": "yes", "cutoverNoticeDismissed": null, "installOrigin": "pre" },
  "refused": [{ "field": "aiHealthDisclosureSeen", "reason": "not_clearable" }]
}
```

`refused` names **every field that was asked for and not written**, with a reason:
`unknown_field` · `not_clearable` · `invalid_value` · `already_recorded` · `monotonic`. A refusal
that is merely un-written is invisible to the caller, and this project has a specific record of that
shape, so it is reported instead.

Values are stored as the same strings the browser held (`'yes'`, `'1'`, `'pre'`), not as booleans —
which makes the client adapter an identity map, with no encoding to get wrong.

⚠️ **Only `onboardingDismissed` is clearable, and that is a real distinction rather than a
relaxation.** An un-*dismiss* is a thing the product offers (Settings → "Show setup guide"); an
un-*consent* is not. A `null` aimed at a consent field is refused **by name** rather than silently
no-op'd.

> Both `ui-state` routes are deliberately **not** behind `guardConcurrent` and are **not** registered
> with the write registry. Nothing on any write path reads these fields — they exist only so the app
> can remember what the user has already been told. A `409` here would fire precisely when the user
> is mid-ingest and the app is trying to record that they dismissed a panel, re-creating the "the
> app forgot me" symptom the endpoint exists to prevent.

---

## POST /api/config/domains-path

Point The Curator at a different knowledge folder. This is what makes an existing wiki appear in a
fresh install — the wiki is plain markdown on disk, so naming the folder *is* the migration.

**Body**

| Parameter | Description |
|---|---|
| `path` | Absolute path to an **existing**, readable folder. Required, non-empty. One pair of surrounding quotes is removed (File Explorer's *Copy as path*) |

**Success response** `200 OK`

```json
{ "ok": true, "domainsPath": "/Users/you/Documents/curator-domains" }
```

The path is normalised (`..` resolved) and the **normalised** path is what is applied and returned.

**Backup connected (v4.1.2)** — while Backup is connected the folder cannot change: `400
{ok: false, reason: "sync-connected", error}`, the sentence saying to open Backup, choose Disconnect,
change the folder, then connect again. Two paths are accepted while connected: the folder already
set (nothing changes), and the folder Backup recorded (`curator.workTree`), which is how an install in
the `folder-changed` state gets back; in that state the sentence says only that folder is accepted.
With no record yet (a connection that has not backed up since v4.1.2), a folder that holds every file
Backup backs up is accepted, and the refusal says so (v4.2.1). Before v4.1.2 the next Backup after a folder change committed the
new folder as the whole wiki and removed every other domain from GitHub.

**Error response** `400` — `{"error": "path is required"}`, or, since v3.87.1 (when this became the
typed-path fallback beside the folder picker), `{"ok": false, "reason", "error"}` with `reason` one of
`empty` · `invalid` (a NUL byte) · `not-absolute` (on Windows: no drive letter or UNC prefix) ·
`missing` (`"Folder does not exist: /nope"`, the original sentence) · `not-a-folder` · `unreadable` ·
`inside-app` (the app's own checkout or anything in it, judged on the real path, except the checkout's
own `domains` folder). The folder must already exist; this route does not create one.

**On Windows** (2026-11-20, the browser install and the Windows app alike) more refusals, each
carrying a `code` from the published catalogue ([errors.md → Choosing a folder on Windows](errors.md#choosing-a-folder-on-windows)):
`invalid` + `folder-device-path` (`\\?\…`, `\\.\…`) · `drive-root` + `folder-drive-root` ·
`reserved-name` + `folder-reserved-name` (CON … LPT9, or a name ending in a dot or space, anywhere in
the path) · `too-long` + `folder-path-too-long` (over 247 characters) · `missing` +
`folder-network-unreachable` (an unreachable share) · `inside-app` + `folder-inside-app` (in the
Windows app: its whole program folder, no `domains` exception, AND its working folders:
`%LOCALAPPDATA%\TheCurator` outside `App\`, `App\` itself and its dot-folders, and
`%APPDATA%\The Curator`; compared on every spelling: the real path of both sides, so a short 8.3
name, a junction or a link into them is caught, and a local admin share such as `\\localhost\C$\…`
as its drive) · `not-writable` +
`folder-protected-by-windows` | `folder-not-writable` | `folder-cloud-busy` | `folder-busy` |
`folder-cloud-unavailable` (a test file could not be written) · `unreadable` with one of those codes.
A path over 120 characters is accepted with `"warnings": [{"code": "folder-path-long", "message": "…"}]`
beside `ok` and `domainsPath`. A folder typed in another case is applied (and returned) under its real
name. macOS and Linux bodies are unchanged and never carry `code` or `warnings`.

**A folder that is ALREADY set** (2026-11-20, the Windows app only) is held to the same
`folder-inside-app` rule wherever it came from (Settings, `DOMAINS_PATH`, `--domains-path`), and a
value that is not a full path (`knowledge-folder-not-absolute`) is refused rather than resolved
against whatever folder the app was started from. The app then reads and writes nothing in it: the
server still starts (so the Domains page can say why and offer another folder), and the MCP server
writes one plain line to stderr and exits `1`, so the agent harness reports a server that did not start.
Nothing is moved or deleted.

**Refusal response** `409` — behind `guardConcurrent('change the knowledge folder')`, so it refuses
while an add, back up or update is in flight. Moving the knowledge folder out from under a running
write is exactly the case that guard exists for.

---

## POST /api/config/pick-folder

Open a native folder picker and, if the user chooses a folder, persist it. macOS: `osascript`
(the Mac app: Electron's own dialog). **Windows (v3.87.1):** `System.Windows.Forms.FolderBrowserDialog`
through `powershell.exe` by absolute path (`-NoProfile -NonInteractive -STA -ExecutionPolicy Bypass
-EncodedCommand`, no shell), owned by an invisible TopMost form so it opens in front of the browser,
with a 10-minute timeout (read as a cancel). If PowerShell cannot start: `501 {ok:false, reason:'no-dialog', error, hint}`;
if the dialog reports an error: `500 {ok:false, reason:'failed', error, hint}`. **Linux (v3.89.1):** the
first of `zenity`, `kdialog` or `yad` found on `PATH` (absolute `PATH` entries only, run by absolute path, no
shell) opens a folder chooser, with a 10-minute timeout read as a cancel. With none installed, or with no
`DISPLAY`/`WAYLAND_DISPLAY`, the answer is `501 {ok:false, reason:'no-dialog'}`; use
[`POST /api/config/domains-path`](#post-apiconfigdomains-path) with a typed path — the app offers that
field beside every picker refusal. No body.

**Success response** `200 OK` — a folder was chosen

```json
{ "ok": true, "path": "/Users/you/Documents/curator-domains" }
```

**Success response** `200 OK` — the user pressed Cancel

```json
{ "cancelled": true }
```

**Error response** `400` — `{"error": "Folder does not exist: ..."}`, or (v4.1.2, every platform)
the typed path's own refusals (`reason` as for [`domains-path`](#post-apiconfigdomains-path): until
v4.1.2 only Windows validated a picked folder, so macOS and Linux applied the app's own code folder) ·
`400 {ok: false, reason: "sync-connected", error}` while Backup is connected, answered **before** the
dialog opens (except in the `folder-changed` state, when the dialog opens and only the folder Backup
recorded is accepted) · **Refusal response** `409` — an in-flight write.

**On Windows** (2026-11-20; the PowerShell dialog of the browser install and the Electron dialog of
the Windows app) a picked folder goes through the same Windows rules as a typed one (see
[`domains-path`](#post-apiconfigdomains-path)): a refusal is `400 {ok: false, reason, error, code}`
(never `cancelled`), and a long path is accepted as `{ok: true, path, warnings: [{code: "folder-path-long", message}]}`.
Elsewhere the bodies are unchanged.

⚠️ **This route is a mutation, not a path-returning helper.** It calls `setDomainsDir()` itself; it
does not hand a path back for the client to submit to `/domains-path`.

⚠️ **Integration hazard — check `cancelled` before `res.ok`.** The dialog blocks for up to 60
seconds, so `hasActiveWrites()` is re-checked **after** it closes: the middleware only proved the
state at the moment the dialog opened, which is long enough for the batch queue to start its next
item. That means a `409` refusal is possible on a request that was accepted at entry — and because
the shipping frontend tests `data.cancelled` before `res.ok`, a refusal must never carry that field.
The two outcomes are deliberately kept distinct.

---

## POST /api/config/pick-path

**New in v3.61.1.** Open a native folder picker and say what was picked. **Unlike `pick-folder`
above, this route mutates nothing** — it calls no setter, takes no write lock and needs no
`guardConcurrent`, because there is nothing for a concurrent write to conflict with. It exists for
the Foundations chooser, which needs a folder *name* to put in a text field with the brain
left exactly where it is — folding that into `pick-folder` behind a flag would put "and sometimes
it does not repoint your whole brain" inside a route every existing caller depends on for
the opposite behaviour.

**Body**

| Parameter | Description |
|---|---|
| `prompt` | Optional. A **key** into a frozen table of dialog-title literals (`foundations` → *"Choose the folder that holds this project's documents:"*, anything else, including omitted, → the generic *"Choose a folder:"*). Never interpolated into the dialog title directly — the repo arm builds an `osascript` command string, so a client-supplied prompt would be shell-interpolated, which this app refuses everywhere. An unknown key takes the default rather than being refused |

**Success response** `200 OK` — a folder was chosen

```json
{ "ok": true, "path": "/Users/you/code/your-project" }
```

**Success response** `200 OK` — the user dismissed the dialog

```json
{ "ok": false, "reason": "cancelled" }
```

On Windows (v3.87.1) the picker is Windows' own folder dialog, run exactly as `pick-folder` above
runs it; `no-dialog` there means PowerShell itself could not start. On Linux (v3.89.1) it is zenity,
kdialog or yad as `pick-folder` runs them; `no-dialog` there means none is installed or no display is set.

**Refusal response** `501 Not Implemented` — this build/platform has no picker at all

```json
{
  "ok": false, "reason": "no-dialog",
  "message": "This build cannot open a folder picker (no folder picker on this system).",
  "hint": "Type or paste the full path to the folder instead."
}
```

**Error response** `500` — a picker that should work did not — `{ "ok": false, "reason": "failed", "message": "…", "hint": "…" }`.

⚠️ **The client keys on `reason` alone**, and `no-dialog` is a **fact**, not a failure: the
Foundations chooser withholds its "Choose folder…" button and prints the reason rather than
offering a control that can only ever refuse. Same repo-arm/`native-dialog`-arm fork as
`pick-folder` (macOS `osascript`, or the desktop shell's `pickFolder` hook under Electron), and the
same `-128`-is-cancel / bare-exit-1-is-cancel classification — but every other post-pick decision
`pick-folder` makes (existence check, `setDomainsDir()`, the concurrency re-check) is absent here on
purpose.

---

## GET /api/github-access

**New in v4.20.0.** Every GitHub token of this computer as the rows of Setup › GitHub access. Files and
kept answers only: this call asks GitHub nothing. It replaces `/api/config/github-read-token` (v3.65.2 to
v4.19.0: GET, PUT, DELETE and `/test`), which is gone.

```json
{ "ok": true, "rows": [{
  "id": "code:acme-demo", "kind": "code", "name": "Your code", "owner": "acme-demo", "can": "r",
  "state": "missing", "level": "grey", "stopped": false,
  "repos": [{ "repo": "acme-demo/docs-site", "name": "docs-site", "opens": true },
            { "repo": "acme-demo/support-bot", "name": "support-bot", "opens": false }],
  "saved": true, "removable": true, "endsAt": "2027-12-16T12:00:00.000Z",
  "checkedAt": "2026-12-16T10:00:00.000Z", "refusedAt": null, "account": "ana-demo",
  "tokenKind": "fine-grained", "own": false, "ownerKind": "organization", "knowsAccount": true }] }
```

| Field | Values |
|---|---|
| `id` | `backup` · `sb:<connection id>` · `code:<owner>` · `code` (the one token of v4.19.0 and earlier) · `phone` (v4.21.0: Claude & ChatGPT's read token, the Backup repository only, `can: "r"`) |
| `state` | `none` · `unchecked` · `ok` · `unused` · `missing` (a repository is not in the token) · `ends` (within 14 days) · `ended` · `refused` · `no-access` · `read-only` |
| `level` | `null` · `grey` (when you have time) · `amber` (needs you). `stopped`: nothing works with it |
| `opens` | `true` · `false` · `null` (no answer yet, never read as "opens") |

## POST /api/github-access/refresh

Body `{ row?, repo? }`. Asks GitHub about tokens nobody has asked about, whose answer is a day old, or whose row says
that something is wrong (at most once a minute). Called when a person opens the page or a row; there is no timer.
`repo` (`owner/name`) adds a repository that is only being chosen. → `{ ok, rows, reached }`.

## POST /api/github-access/check

Body `{ row, token, repo? }`. What a pasted token opens. **Writes nothing.** →

```json
{ "ok": true, "kind": "fine-grained", "known": true, "account": "ana-demo", "reached": true, "limited": false,
  "endsAt": "2027-12-16T12:00:00.000Z", "writes": false, "enough": true,
  "repos": [{ "repo": "acme-demo/docs-site", "name": "docs-site", "opens": true, "push": false }] }
```

`enough`: this token may take the old one's place. `false` whenever an answer is missing. `POST /api/github-access/look`
(`{ use: "backup" | "sharedbrain", repo, token }`) is the same look for a first connection, whose repository is no row yet.

## PUT /api/github-access/:row

Body `{ token, repo? }`. Looks again, then saves through the writer that exists: Backup's (`POST /api/sync/token`), a
Shared Brain's (`POST /api/sharedbrain/:id/token`) or the code token's. → the rows. The old token stays on every refusal.

## DELETE /api/github-access/:row

`code`, `code:<owner>` and `phone` (v4.21.0; refused `not-removable` while Claude & ChatGPT is on). Removes the token from this computer, not from GitHub. → the rows.

A `PUT /api/github-access/phone` saves through `config.js setPhoneToken`; while Claude & ChatGPT is on it then sends the token to the server (`sendReadToken()`), and the answer carries `server: { ok, words, fix }`.

| `reason` | Status | When |
|---|---|---|
| `bad_request` | 400 | an unknown field, row or repository |
| `shape` | 400 | not a whole GitHub token; GitHub was not asked |
| `gone` | 404 | no such row |
| `not-enough` | 409 | GitHub did not confirm what the token must do; `see` holds what the check said |
| `not-removable` | 409 | Backup's and a Shared Brain's token go with their connection |
| `refused-by-writer` | the writer's | the writer's own sentence and `code` |
| `config_unreadable` | 409 | the settings file cannot be read, so nothing is written over it |

Every request that does something needs the Origin of the app's own page (403 otherwise); PUT and DELETE wait for a
running write (409). **A token arrives in a body and never leaves the server**: no answer, address, log line or error
holds one or a part of one. It is sent to `api.github.com` only; a Backup on another host is checked by git there.

---

## /api/cloud (Claude & ChatGPT)

**New in v4.21.0** (`src/routes/cloud.js`). The person's own Cloudflare Worker that lets Claude and ChatGPT on a phone
and the web read the brain ([architecture](architecture.md#claude--chatgpt-the-cloud-connector-v4210)). Every POST and PUT needs
the Origin of the app's own page (Setup's `gate`, 403 otherwise); both GETs are same-site only. A body with any other
key is 400 `bad_request`. Deploy, update and remove wait for a running write or app update (409). A refusal is
`{ ok: false, code, words, fix }` with the status in the table below; `words` and `fix` are `CF_WORDS` sentences and
never hold a token or Cloudflare's own text.

| Route | Body | Answer |
|---|---|---|
| `GET /status` | — | Files only, asks nobody. Not set up: `{ setUp: false, tokenLink, signUpLink, permissions }`. Set up: `{ setUp: true, address, worker, domains, deployedAt, deployedVersion, updateAvailable, appOlder (the server is newer than this copy: `POST /update` is then refused `app-older`), adminHere, setUpOn, tokenLink, permissions, running }` (`running.steps` while a job runs: the progress line). Always `before: { backup, onGitHub, backedUp, lastBackupAt }`, `readToken` (yes/no), `domainsHere` (no `shared-*`) |
| `POST /deploy` | `{ token, keep?, domains: [..], account? }` | Creates the Worker, its KV and secrets, opens its workers.dev address, checks it and sends the index. `{ ok, address, steps }` (a step has `tries`, `asking` and, while the old server still answers, `switching`; `pending: true` with `words` and `fix`: sent, not switched over after 4 minutes, no error; a failure carries `clean` or `left` and `worker`). With `keep: true` the Cloudflare token is kept on this computer (`.cloud-token.json`, 0600); else it is used once |
| `POST /update` | `{ token?, keep? }` | Sends this copy's Worker; the secrets stay (`keep_bindings`), `ADMIN_KEY` is set, and this computer's GitHub token is sent only when GitHub refuses the server's. `pending` as for `/deploy` |
| `POST /remove` | `{ token?, lose? }` | Switches recording off, asks how many saves wait, and only then deletes the Worker, its KV, the `curator-cloud` branch and this computer's `refs/curator-cloud/*`, and forgets locally. While saves wait: 409 `saves-wait` with `waiting` and nothing is deleted; when nobody can say how many: `saves-no-key` or `saves-silent`. `lose` is the person's second press: a whole number (so many saves may be lost) or `'unknown'` (nobody can say how many); `store-asleep` stops Remove either way. A partial removal is **207** `remove-partial` with `effects: [{ id, done }]` |
| `GET /saves` | `?fresh=1` | How many saves of Claude and ChatGPT wait on the server: `{ ok, waiting, bytes, oldest, recording: { claude, chatgpt }, limitToday, heldBy, heldByName?, askedAt }`. Kept ten minutes; `fresh=1` asks anew. Same-site only. A refusal never holds a guessed number |
| `PUT /recording` | `{ claude?, chatgpt? }` (true or false, at least one) | May this app record. The server is told first; `{ ok, recording, cloudIndex }` is what the server answered |
| `POST /check` | `{}` | Asks the server (`/admin/status`): `{ ok, version, switching (the version sent within the hour is not the one that answered; no update is offered), asOf, lastAskedAt, updateAvailable, signInsClosed, apps (null: an older server), codeActive, … }` (`signInsClosed`: the server's 30 new sign-ins a day are used up; a pairing code opens them again). Called when the person opens the row; there is no timer |
| `POST /pairing-code` | `{ timeZone? }` (an IANA zone, else 400) | `{ ok, code: "8 digits", expiresAt }`; the zone sets the server's "as of backup HH:MM" |
| `POST /sign-out-all` | `{}` | `{ ok, signedOut }`: every grant revoked |
| `POST /read-token` | `{}` | Sends the Claude & ChatGPT token saved in GitHub access to the server |
| `PUT /domains` | `{ domains: [..] }` | Changes the ticked domains and sends the index at once |
| `POST /forget-token` | `{}` | Deletes the kept Cloudflare token from this computer |

| `code` | Status |
|---|---|
| `bad_request`, `cf-shape`, `no-domains` | 400 |
| `config_unreadable`, `busy`, `already-set-up`, `not-set-up`, `no-backup`, `no-read-token`, `read-token-unreadable`, `no-admin`, `backup-running`, `cf-choose-account` (with `accounts: [{ id, name }]`), `cf-no-subdomain`, `cf-no-account`, `cf-other-account`, `app-older`, `chatgpt-not-yet`, `cf-none-kept`, `cf-record-moved` | 409 |
| `cf-paste-needed` | 403 |
| `cf-token-refused`, `cf-token-inactive`, `cf-permission`, `cf-too-large`, `cf-limit` | 422 |
| `saves-no-key`, `saves-older`, `saves-names`, `saves-wait` (with `waiting`, `heldBy`, `heldByName`) | 409 |
| `remove-partial` | 207 |
| `cf-down`, `offline`, `admin-failed`, `admin-refused`, `cf-refused` | 502 |
| `cf-busy`, `switching` (v4.23.0: a key just sent is not known to the server that still answers), `store-asleep` (the day's free limit is used up; `wakesAt`) | 503 |
| `saves-silent` (`waiting`: the last known number or null) | 504 |
| `not-answering` | 504 (the server was sent and kept; a set-up's answer carries its `address`) |
| `no-bundle`, `failed` | 500 |

---

## /api/cloud-saves (Look)

**New in v4.25.0** (`src/routes/cloud-saves.js`, over `src/brain/cloud-look.js`). Reads what came from Claude and ChatGPT, what became of each save, and acts on unread plans, deleted pages and damaged records. `GET` routes are `sameSiteOnly`; `POST` routes need the app's Origin (`gate`, 403 otherwise) and register as an active write (`409` with `why: "busy"` while another write or app update runs).

| Route | Keys | Answer | What it does |
|---|---|---|---|
| `GET /` | — | `{ ok, saves, more, plans, damaged, trouble }` (`saves` up to 200, newest first: `{ server, n, at, made, title, app, brain, domain, state, why, files, leftOut, undone, undo, undoNo, back, backNo }`, with `twice: true` when two folders carry the id of its brain, and `beside: [file name]` when the person's own text was laid beside a page of it after a cut; `plans`: `{ domain, sha, text, app, briefSha, brief }`) | Lists cloud saves, unread plans, unreadable files (`damaged`) and blocking unsent records (`trouble`). |
| `GET /one` | `?server=&n=` | `{ ok, lines, whole, unread }` (`lines`: kept `{ field, line, text }` entries; `whole`: what the save sent, as an object, when all of it was kept, else `null`; `unread`: `true` when some kept lines of this save are missing and a file of kept texts could not be read) | Reads the kept text of one save. |
| `POST /plan-read` | `{ domain, sha, briefSha }` (`briefSha` is 64 hex or `null`) | `{ ok, domain }` | Replaces `project.md` with the unread cloud plan when both hashes match, copying an existing non-template brief beside it first. |
| `POST /bring-back` | `{ server, n }` | `{ ok, domain }` | Recreates deleted wiki pages of a `left` (`page-gone`) save from its kept text. |
| `POST /set-aside` | `{ server, n }` or `{ server, name }` | `{ ok }` | Renames a damaged unsent record or stray folder to a hidden `.damaged-…` copy so backups can continue. |

Requests must send exactly these keys, else `400` (`{ ok: false, why: "bad-request" }`). A missing save, plan or record returns `404` (`why: "not-there"`). Any other refusal returns `409` with `why` (such as `locked`, `moved`, `not-possible`, `not-damaged`, `brain-gone`, `brain-unreadable`, `there-already`, `busy`). An internal error's own text is never sent (`500 { ok: false, why: "failed" }`). While a backup runs, nothing is changed (`409` `{ ok: false, why: "locked", error }`). Undo is not here: it uses Wiki health's `POST /api/health/:domain/changes/:id/undo` (`src/routes/health.js`), which shares the backup lock for cloud saves and marks them undone so they are not made again.

---

## GET /api/config/settings-files

**v4.1.2.** Whether The Curator's two settings files can be read. Read-only: it writes nothing.

```json
{ "ok": true, "files": [
  { "file": ".curator-config.json", "state": "damaged", "reason": "parse", "backup": ".curator-config.json.unreadable-3f9a0c1e2b4d" },
  { "file": ".sharedbrain-config.json", "state": "missing" } ] }
```

`state` is `missing` (absent, or empty: first run), `ok`, or `damaged`, with `reason` `read` (the file
could not be opened: permissions, a folder in its place), `parse` (not JSON) or `shape` (JSON of the
wrong shape). `backup` is the BASENAME of the 0600 byte-for-byte copy kept beside it in the user-data
folder, `<file>.unreadable-<sha256:12>`, or absent when none could be kept (`read`). Basenames only, never
a path.

**The rule behind it.** A damaged settings file is never overwritten: reads answer "nothing configured",
and every write to it is refused with **`409 {…, code: "config_unreadable"}`**, whatever route attempted
it (an API key, the knowledge folder, a setup-guide dismissal, a Shared Brain save). The sentence names the
file and the kept copy. Before v4.1.2 the next ordinary write replaced the file, erasing every key and
connection in it. The app shows a persistent banner for each damaged file.

## POST /api/config/settings-files/set-aside

**v4.1.2.** The banner's **Start fresh**. Body exactly `{ "file": ".curator-config.json" }` or
`{ "file": ".sharedbrain-config.json" }` (any other shape: `400 {ok: false, reason: "unknown_file"}`).
Behind the write guards (`409` while a write is in flight). Copies the damaged bytes first, verifies the
copy, then removes the live file so the next save starts a new one.

`200 {ok: true, file, backup}`. `409 {ok: false, reason, error}` with `reason` `not_damaged` (the file can
be read: a stale banner can never remove a good file), `missing`, `unreadable_bytes` (no copy could be
read, so nothing was set aside) or `copy_failed`.

Setting `.curator-config.json` aside forgets everything in it: API keys, the knowledge folder's LOCATION
(the folder itself is untouched) and every other choice. Setting `.sharedbrain-config.json` aside forgets
every Shared Brain connection; wiki pages and read-only copy domains stay.

---

## GET /api/config/api-keys

Returns masked API key status, the active provider, and the model-picker catalogue. No body.

```json
{
  "geminiApiKey": "••••••••ab12",
  "anthropicApiKey": "",
  "openrouterApiKey": "",
  "hasGeminiKey": true,
  "hasAnthropicKey": false,
  "hasOpenrouterKey": false,
  "connected": { "gemini": true, "anthropic": false, "openrouter": false },
  "activeProvider": "gemini",
  "activeModel": "gemini-3.5-flash-lite",
  "build": {
    "model": "gemini-3.5-flash-lite",
    "provider": "gemini",
    "source": "default",
    "requestedModel": null,
    "recommendedIngest": null,
    "facts": {
      "contextLength": 1048576,
      "priceIn": 0.30,
      "priceOut": 2.50,
      "measured": true,
      "thinks": false,
      "outlineNote": "plans 12–16 pages per source"
    },
    "cheapestMeasured": {
      "model": "gemini-3.1-flash-lite",
      "provider": "gemini",
      "priceIn": 0.25,
      "priceOut": 1.50,
      "same": false
    },
    "liveMissing": false,
    "liveListing": { "checkedAt": "2026-09-16T13:38:55.201Z", "source": "network", "count": 41 }
  },
  "catalogueCounts": { "total": 7, "canBuild": 6, "measured": 7, "free": 0, "batchHidden": null },
  "chat": { "startsOn": { "model": "gemini-3.5-flash-lite", "provider": "gemini" }, "count": 7 },
  "models": {
    "gemini": "gemini-3.5-flash-lite",
    "anthropic": "claude-haiku-4-5",
    "openrouter": "upstage/solar-pro4"
  },
  "selectedModels": {
    "gemini": null,
    "anthropic": null,
    "openrouter": null
  },
  "fallback": null,
  "offerable": {
    "gemini": [
      {
        "id": "gemini-3.5-flash-lite",
        "provider": "gemini",
        "label": "Flash Lite 3.5",
        "maxOutput": 65536,
        "thinks": false,
        "jsonRaw": true,
        "tokenizerFactor": 1.0,
        "suitability": "general",
        "note": "The default, and the cheapest model on either provider. Measured 3/3 clean raw JSON …",
        "standardInput": 0.10,
        "standardOutput": 0.40,
        "promotionUntilIso": null,
        "standardPriceFromIso": null,
        "dominated": false,
        "input": 0.10,
        "output": 0.40
      }
    ],
    "anthropic": [],
    "openrouter": []
  },
  "openrouterCatalogue": { "syncedAt": "2026-08-28T09:14:02.117Z", "source": "network", "count": 189 },
  "qualifications": [
    {
      "modelId": "moonshotai/kimi-k2.6",
      "domain": "articles",
      "measuredAt": "2026-08-28T10:31:44.902Z",
      "sourceName": "the-energy-and-water-footprint.pdf",
      "runsCompleted": 9,
      "counts": { "raw": 9, "repaired": 0, "unrepairable": 0, "unusable": 0, "notMeasured": 0, "failed": 0 },
      "pages": { "median": 25, "min": 18, "max": 33, "n": 9 },
      "latencyMs": { "mean": 41200, "min": 33100, "max": 58800, "n": 9 },
      "spendUsd": 0.005, "spendComplete": true, "spendIsLowerBound": false,
      "outcome": "NO_DEFECT_FOUND",
      "qualifies": true,
      "stillOffered": true
    }
  ],
  "minRunsToQualify": 9
}
```

`build.model` is the model that **answers**: while the fallback chain is walking away from the configured model, it is the rung, `source` is `"fallback"`, and `requestedModel` names the model that did not answer (null otherwise). `recommendedIngest` (since 2026-11-07) is null unless an Anthropic key is saved; then it is `{ provider: "anthropic", model: "claude-haiku-5-5", label, why, same }`, where `why` is the one-line measured reason and `same` says it is already the build model.

- `geminiApiKey` / `anthropicApiKey` / `openrouterApiKey` — masked (`••••••••` + last 4 chars), or
  `""` if unset. The raw key is never sent back over this endpoint.
- `hasGeminiKey` / `hasAnthropicKey` / `hasOpenrouterKey` — **config-scoped only** (from
  `getApiKeys()` / `.curator-config.json`, never `.env`/`getEffectiveKey()`). A key that exists only
  in `.env` reports `false` here — this is deliberate (v3.0.13): the per-chat model selector and the
  onboarding first-run check both key off these fields, and a provider the user has **Disconnected**
  in Settings must not read as configured just because a developer `.env` fallback still has a key.
- `activeProvider` / `activeModel` — the provider/model an LLM call would actually use right now
  (`null` if no usable key at all). Can differ from `hasXKey` when a key is `.env`-only.
- `models` — **stays a map of plain STRINGS (or `null`), one per provider.** This is
  load-bearing, not incidental: through v3.40.0 the pre-redesign shell's Ask model-selector
  dropdown (`src/public/app.js`, deleted in v3.41.0) rendered `escHtml(models[p] || '')`, and
  `escHtml` begins with `String(str)` — so if a value here were ever an object or array instead
  of a string, that dropdown would have rendered the literal text `[object Object]` for every
  user still on the pre-cutover UI. `/next`'s own consumers (`views/chat.js`, `views/settings.js`)
  index `models[provider]` the same way, so the string-only contract still stands even with `/old`
  gone. Do not fold `offerable` into this field or otherwise change its shape; add new
  data as a new key instead (which is exactly what `offerable` below does).
  - **A `null` value is legitimate** and means *this provider has no resolvable default model*.
    **No provider is `null` in the shipping configuration** — `openrouter` resolved to `null` until
    a model was measured for its build lane, and since this release it carries
    `upstage/solar-pro4`. The `null` case is documented because it is still reachable for any
    provider wired up before its models are measured, and because consumers must keep handling it.
    Through v3.40.0 this was safe for `/old` in both directions, and both halves were checked rather
    than assumed: `/old` never enumerated this map (it built its own provider list from the two
    original `hasXKey` fields and only indexed `models[p]` for those), and the `|| ''` rendered a
    `null` as empty rather than as `[object Object]`. The invariant this protects is *never an
    object or array* — not *never null*. **`/old` therefore never offered OpenRouter at all**,
    which was the documented limit for that shell before it was deleted in v3.41.0.
- `selectedModels` — the user's **explicit stored pick** per provider, or `null` where they have
  chosen nothing. Deliberately separate from `models`: `models` is what the app will actually *use*
  (and already reflects a stored pick), while this distinguishes *the user chose the default* from
  *the user chose nothing* — which a picker needs in order to render a selected state honestly.
  Strings or `null` only; same shape discipline as `models`. Gated config-only, exactly like
  `offerable` and the `hasXKey` fields: a Disconnected provider reports `null` here because the
  engine will not honour its stored selection either. **The UI must never show a selection the
  engine has stopped obeying.**
- `fallback` — `null` when the primary model is working; populated when the model-lifecycle
  fallback chain kicked in (see `docs/model-lifecycle.md`).
- `offerable` — the full pickable-model catalogue per provider, driving the model picker. Each
  array is ordered **cheapest-first** by standard `input` price. Sourced from
  `listOfferableModels(provider)` in `src/brain/llm.js` — **not** the frozen `OFFERABLE_MODELS`
  table directly, which for a provider whose catalogue is fetched at runtime is only a partial
  view. Gated the *same config-scoped way* as the `hasXKey` fields: a provider with no **saved
  Settings key** reports `offerable.<provider>: []`, even if `.env` has a key for it — a
  Disconnected provider must not appear pickable. `offerable.<provider>` is always an array
  (possibly empty); the endpoint never throws or omits the field if a provider has no entries.
  - **`offerable.openrouter` grows after a catalogue back up.** It holds the two hand-measured entries
    until [`POST /api/config/openrouter/sync`](#post-apiconfigopenroutersync) has run, and those plus
    every admitted catalogue entry afterwards (189 on one measured run). Every fetched entry is
    `suitability: "chat-only"` with `jsonRaw: null` — *never measured here* — and the merged array is
    re-sorted cheapest-first, because concatenating two ordered lists does not produce an ordered one.
  - `id` / `label` — model id and a short display label.
  - `input` / `output` — current USD price per 1M tokens (reflects an active promotion if any).
  - `standardInput` / `standardOutput` — the price once any promotion ends (equal to `input`/
    `output` when there is no promotion); `promotionUntilIso` / `standardPriceFromIso` carry the
    promotion window as ISO dates, or `null`.
  - `maxOutput` — hard output-token ceiling for this model.
  - `thinks` — measured: whether the model spends hidden reasoning tokens (billed as output).
  - `jsonRaw` — measured: whether the adding outline's JSON parses raw, without the `jsonrepair`
    fallback. **`null` on a `chat-only` entry**, meaning *not measured* — it describes JSON-mode
    add behaviour and is meaningless for Ask, which is text mode. It is never `false` in that
    case, which would read as *measured bad*.
  - `tokenizerFactor` — measured input-token multiplier vs. that provider's baseline tokenizer.
  - `suitability` — `'general' | 'chat-only' | 'caution'`. **`'chat-only'` is enforced**, not
    decorative: such a model is refused by `POST /api/config/api-keys/model` and is not honoured
    as a build model even if already stored. See that endpoint below.
  - `note` — the measured reason behind `suitability`, written to be shown to the user verbatim.
  - `dominated` — `true` when a same-priced sibling measured strictly better.

Every API key in these three maps (`models`, `selectedModels`, `offerable`) is present for
each provider the app knows how to talk to. Adding a provider **appends** a key; it never
re-orders or removes one.

- `openrouterCatalogue` — provenance for the OpenRouter half of `offerable`: `{syncedAt, source,
  count}`, or `null`. **Additive** (through v3.40.0, `/old` read `models` and the `hasXKey`
  booleans and ignored unknown fields; that shell was deleted in v3.41.0). Key-gated exactly like
  `offerable`, so it is `null` without a saved OpenRouter
  key. `source` is `"network"` after a backup in this process, `"disk"` after a boot restore, and
  `null` when nothing has been loaded; `syncedAt` may be `null` on a restore from a file written
  without one. It answers *how fresh is that list* and nothing else — the models themselves stay in
  `offerable`. See [POST /api/config/openrouter/sync](#post-apiconfigopenroutersync).

- `qualifications` — the user's **own** measurements (the record shown above is illustrative), from
  [POST /api/config/openrouter/qualify](#post-apiconfigopenrouterqualify), keyed by model id so the
  picker can join them onto `offerable` without a second request. **A separate field, never a
  mutation of `offerable`**: a locally-qualified model keeps reporting `suitability: "chat-only"` on
  the wire, so a UI can badge *you measured this* apart from *we measured this*. Folding it into
  `suitability` would collapse two different epistemic claims into one badge.
  - `qualifies` — whether this record **currently** grants the build lane. Computed **server-side**
    from the same predicate the pin route enforces, and recomputed on every read rather than stored,
    because it depends on the live catalogue: a model that leaves the eligible list stops qualifying
    the instant it leaves. A client-side re-derivation from the counts would be a second copy of a
    money-relevant rule and could offer a button guaranteed to `400`.
  - `stillOffered` — whether the id is still in the catalogue. A record whose model has gone is
    **kept and shown as void**, not deleted: the measurement cost real money and up to an hour.
  - Key-gated exactly like `offerable` (`[]` without a saved OpenRouter key) and **additive**.
- `minRunsToQualify` — the floor for promotion (**9**). Fewer completed runs are measured and stored
  honestly, with the run count, and qualify nothing.

### The Providers-page fields (v3.45.0)

All additive; every existing field above is unchanged. Every one is computed **on the server**,
because each is a derived money fact and a client re-deriving it would be a second opinion about
what the user is paying.

- `connected` — `{ gemini, anthropic, openrouter }` booleans. The **same expression** as the
  `hasXKey` fields beside them, in a shape a client can iterate a provider list over. The older
  names are pinned by an earlier contract and cannot be removed; both are derived once, in one
  place, so they cannot disagree.
- `build` — what actually builds the wiki right now, `null` when no provider resolves.
  - `source` — `'default'` | `'selected'` | `'env'` | `'fallback'`. `'fallback'` ranks first: it is
    the one case where the model in force is not the model anybody chose, and it describes what is
    actually being billed. `'env'` means `LLM_MODEL` is overriding everything.
  - `facts` — read off the catalogue entry, never re-typed. **Every field is `null` when the entry
    does not carry it**: absent means UNPUBLISHED or UNMEASURED, and a zero would state a
    measurement nobody took. `outlineNote` is a composed one-liner (`"plans about 23 pages per
    source · about 48s per call"`), built from the promoted measurement *fields* rather than by
    regexing a number back out of the model's `note` prose; a clause whose field is absent is
    omitted, and `null` means nothing was measured at all.
  - `liveMissing` — **three-valued: `true` | `false` | `null`.** Has the provider removed the model
    this user is pinned to? `null` is a VALUE, not an omission: it means *nobody has checked in this
    process, the last check failed, or the provider was never connected*. Render it as **unknown**,
    never as `false` — *"we could not check"* must never be served as *"it is present"*. Populated
    by [`POST /api/config/models/check`](#post-apiconfigmodelscheck), and for OpenRouter also at
    boot from the persisted catalogue sidecar (no network, no key).
    ⚠ **A `true` here does not change what runs.** `activeModel` and `build.model` above are still
    the model the engine resolves; this field drives a message and a pre-spend refusal, never a
    silent re-pin (v3.45.0's Option B — moving the build lane, and the bill, is the user's act).
  - `liveListing` — what the verdict was taken against: `{checkedAt, source, count}` or `null`. A
    verdict with no denominator is not reviewable, so the size and provenance of the list travel
    with it. `source` is `'network'` or `'disk'`.
  - `cheapestMeasured` — the cheapest model, across the providers the user has **connected**, that
    is both build-lane and measured, or `null`. Derived from the **whole, unfiltered,
    price-ordered** population — never index 0 of a display list, which is precisely the defect the
    router audit found in the client's old `cheapest` badge (under *most expensive first* it badged
    the dearest row). `same: true` means it IS the model already in force. ⚠ `priceIn`/`priceOut`
    are `null` for a **free** model — free is a price we know exactly and has no per-token figure;
    render it as free, never as *unpriced* and never as `$0.00`.
- `catalogueCounts` — `{ total, canBuild, measured, free, batchHidden }`, counted over the same
  key-gated population `offerable` serialises, with no sort, filter or cap applied first (reporting
  a CAP as a MEASUREMENT is a defect this project has shipped twice). `batchHidden` is **not** a
  count of that population — those `:batch` ids were rejected before admission — it comes from the
  last catalogue back up's own funnel and is **`null` when unknown** (a catalogue persisted by an older
  build carries no funnel). Null must render as unknown: `0` would assert that no batch-only id was
  found, which was false for 60 of them on the 2026-09-02 catalogue.
- `chat` — `{ startsOn: { model, provider } | null, count }`. `startsOn` is a **readout** of the
  engine's own resolution (the pair that answers if the user sends a message without touching the
  composer's picker), not a second derivation of the precedence ladder. `count` is the whole
  connected population: Ask has no build-lane gate, deliberately.

## POST /api/config/api-keys

Save API keys (partial update — only overwrites provided fields).

**Since v3.45.0 a key save sets `activeProvider` ONLY when nothing is active yet** — the first key
you connect takes the build lane; every later save leaves it where it is. `POST
/api-keys/build-model` is the only writer afterwards. The policy is one constant,
`ACTIVE_PROVIDER_DERIVED` in `src/brain/config.js`; `false` restores v2.4.2 *last-saved-wins*
exactly, with no field or storage change. See
[model-lifecycle.md](model-lifecycle.md#saving-a-key-does-not-change-which-model-builds-your-wiki-v3450).

```json
// Request
{ "geminiApiKey": "AIza…", "anthropicApiKey": "" }
```

```json
// Response
{
  "ok": true,
  "activeProvider": "gemini",
  "activeModel": "gemini-3.5-flash-lite",
  "skippedActivation": [],
  "activationDeferred": [{ "provider": "anthropic", "activeProvider": "gemini" }],
  "activationPolicy": "derived"
}
```

- `activationPolicy` — `"derived"` (v3.45.0+) or `"last-saved-wins"`. Reported on **every** save,
  never only when interesting: a client that must distinguish a deferring build from an older
  always-switching one cannot do it from an absent field, and inferring the policy from behaviour is
  how a client ends up asserting a rule the server does not have.
- `activationDeferred` — an array of `{ provider, activeProvider }`. An entry means the key **was
  saved**, that provider **could** have taken the build lane, and deliberately did not because one
  is already set. It is a successful policy, not a failure, and is kept **out of**
  `skippedActivation` for that reason — that array means *could not be activated* and renders under
  a warning icon; announcing a working policy as a warning on every second key save trains users to
  ignore the array that carries the real failure.

- `skippedActivation` — an array of `{ provider, reason }`. An entry means the key
  **was saved** but that provider did **not** become active, because it has no model available for
  the build lane (`reason: "no_build_model"`). The save genuinely succeeded, so this is not an
  error — it is the signal a UI needs in order to explain why the active provider did not move.
  Without it the user sees a successful save and an unchanged active provider with no reason given,
  which reads as the app ignoring the click.
  - ⚠ **It is empty for every provider that ships today.** All three — `gemini`, `anthropic` and
    `openrouter` — have a build-lane model, so none of them is refused for that reason. Treat this
    array as a channel that may legitimately never carry anything. It is **not** the signal that a
    save left the build lane alone — that is `activationDeferred` above, and the two mean different
    things: *could not* versus *deliberately did not*.

  It exists because activating a provider that cannot build silently breaks add, Health and
  Compile. See
  [model-lifecycle.md → OpenRouter](model-lifecycle.md#the-state-of-the-build-lane-in-this-release).

## POST /api/config/api-keys/disconnect

Clear one provider's stored key. Body: `{ "provider": "<provider>" }`. Config keys only — a
lingering `.env` key does not hold a provider active after the user disconnected it (the v3.0.13
rule).

**If the cleared key was the active one, the build lane moves — and since v3.45.0 it moves by
PRICE rather than by position in a hardcoded array.** The destination is the cheapest provider still
connected that has a **measured build-lane model**, falling back to provider order when there is
nothing to order. The response says so, because silently changing what a user is billed for and then
not mentioning it is the surprise this release exists to remove, not to relocate:

```json
{
  "ok": true,
  "activeProvider": "openrouter",
  "activeModel": "upstage/solar-pro4",
  "buildLaneMoved": true,
  "previousActive": "gemini",
  "reason": "cheapest_measured"
}
```

- `reason` — `"cheapest_measured"` (price ordering ran and governed), `"first_connected"` (there was
  nothing to order, or the ordering could not be trusted), `"all_refused"` (candidates existed and
  every one was refused the build lane), `"none_left"` (no candidate at all), or `"not_active"` (the
  disconnected provider was not the one building, so nothing moved).
- `buildLaneMoved` is `false` whenever the disconnected provider was not the active one.

## POST /api/config/models/check

Ask ONE provider for its current model list and record it, so the app can answer
*"has the provider removed the model I am pinned to?"*.

**Body**

```json
{ "provider": "openrouter" }
```

`provider` is one of `gemini` | `anthropic` | `openrouter`. Anything else is a
**400**. A provider with no key **saved in Settings** is a **400** — config-scoped,
never `.env` (the v3.0.13 rule): a provider the user Disconnected must not be
polled with a lingering developer key.

**Response — 200**

```json
{
  "provider": "openrouter",
  "checkedAt": "2026-09-16T13:38:55.201Z",
  "source": "network",
  "chosen": "minimax/minimax-m3:free",
  "liveMissing": true,
  "listedCount": 443
}
```

- `chosen` — the model the verdict is **about**, resolved through the engine's own
  `getDefaultModel()`, so the answer cannot be about a different model from the one
  that would spend.
- `liveMissing` — `true` | `false` | `null`, with the same three-valued meaning as
  on `GET /api-keys` above.
- `listedCount` — how many ids the provider published, so the verdict has a
  denominator. `null` when nothing was recorded.

**Response — 200 on FAILURE**

```json
{
  "provider": "openrouter",
  "checkedAt": "2026-09-16T13:41:02.884Z",
  "source": "network",
  "chosen": "minimax/minimax-m3:free",
  "liveMissing": null,
  "listedCount": null,
  "error": "openrouter could not be reached, so nothing was checked: …"
}
```

A failure is a **200 with a verdict**, not an HTTP error — the same posture as
[`POST /api/config/api-keys/validate`](#post-apiconfigapi-keysvalidate), and for
the same reason: a 502 here lands in the client's generic network-error path and
the actionable detail is discarded. `liveMissing` is `null`, **never `false`** — a
failed check learned nothing. **Nothing is recorded**, so a previously recorded
listing and the persisted catalogue are left byte-identical; one transient DNS
blip can never read as *every model you own has been removed*.

**Cost: free.** All three are list endpoints — no tokens, no generation, no charge.

**It may never admit a model.** This route stores a set of strings. It does not
call `defineOfferableModel` or `setOpenRouterCatalogue`, and an offline suite
asserts `listOfferableModels(provider)` is byte-identical across a *successful*
check that fetched an id the app has never offered. The standing rule is that a
model may not be offered for a feature it has never been measured against, and an
availability check is exactly the mechanism that would erode it.

**Concurrency:** carries `guardConcurrent`, so it **409**s while a write is in
flight. That is deliberate and is the opposite of `/api-keys/validate`, which is
exempt: this route records process-wide state that the adding pre-spend gate
reads, so a check landing mid-batch could change what the next item is allowed to
do. The axis is *"does an in-flight write observe this"*, not *"does it touch the
disk"*.

⚠ **Anthropic lists dated ids** (`claude-haiku-4-5-20251001`) while the app pins
undated aliases (`claude-haiku-4-5`). A `false` for such an alias is resolved
through an explicit dated-suffix rule; see
[docs/model-lifecycle.md § When a provider removes a model](model-lifecycle.md#when-a-provider-removes-a-model).

---

## GET /api/config/models/new

**Free.** What your connected providers list that this app has no record of. Every endpoint behind
it is a *list* endpoint: no tokens, no generation, no charge. Cached for 24 hours in a sidecar;
`?force=1` bypasses the cache.

**It never offers anything.** The result is a list of ids and the date each was first seen. Nothing
writes to the offer table, and there is deliberately no companion `POST` that would: adding a model
requires a measurement, which is a human act. "Not offered" means **unmeasured** — never better, and
never worse.

```json
{
  "ok": true,
  "checkedAt": "2026-09-02T13:00:00.000Z",
  "cached": false,
  "ageMs": 0,
  "maxAgeMs": 86400000,
  "providers": {
    "anthropic": {
      "connected": true,
      "checked": true,
      "error": null,
      "listed": 11,
      "rejectedUnoffered": null,
      "suppressed": { "movingAlias": 0, "belowChatFloor": 0 },
      "models": [
        { "id": "claude-fable-5-1", "label": "Claude Fable 5.1",
          "contextLength": 1000000, "created": "2026-08-28T00:00:00Z",
          "firstSeen": "2026-09-02T13:00:00.000Z" }
      ]
    },
    "gemini": { "connected": true, "checked": true, "error": null, "listed": 38, "rejectedUnoffered": null, "models": [] },
    "openrouter": { "connected": false, "checked": false, "error": null, "listed": null, "rejectedUnoffered": null, "models": [] }
  }
}
```

- **`connected` and `checked` must BOTH be read.** `checked: false` with an empty `models` means
  *we could not ask* — which is not the same fact as *nothing new* and must never render as one.
  A failing provider carries `error`; a disconnected one carries `connected: false` and no error.
- `firstSeen` is **sticky**: an id already known keeps the date it was first observed across
  refreshes. Restamping everything with today's date would make every id look new forever.
- `suppressed` — `{ movingAlias, belowChatFloor }`, ids dropped because the app would refuse them
  anyway: a `*-latest` moving alias (the offer factory refuses those by name) or a window under the
  32,768-token admission floor. **Counted, never silently dropped** — `listed − models.length`
  is fully accounted for by these two numbers plus what the app already has a record of. Measured
  live on 2026-09-02: Gemini listed 38, of which 31 were unrecorded and 6 of those unactionable
  (3 aliases, 3 text-to-speech models at 8,192 tokens). An **unknown** context length never
  suppresses: unknown is not small, and over-reporting is the safe direction.
- **Anthropic and Gemini** report any listed id the app has no record of, where "record" means
  `OFFERABLE_MODELS` ∪ `AWAITING_MEASUREMENT` ∪ the provider default ∪ its fallback chain — so a
  model somebody already looked at and deliberately deferred is not re-raised every day.
- **OpenRouter asks a narrower question**, because its catalogue is backed up wholesale: it reports
  only ids that **pass** the eligibility filter and are still not offered, i.e. the backed up catalogue
  is stale. The rejected-and-unoffered population is reported as the count `rejectedUnoffered` so the
  arithmetic adds up without listing ~200 correctly-rejected ids.
- **Known false positive, kept deliberately:** Anthropic lists dated ids
  (`claude-haiku-4-5-20251001`) while the app stores the undated alias, so the dated form is
  reported as unknown. Stripping a trailing `-YYYYMMDD` would be a guess about another vendor's id
  scheme, and a wrong strip would *suppress* a genuinely new model — the one thing this check exists
  to catch. Over-reporting is the safe direction.

## POST /api/config/api-keys/active

Switch the active provider **without** re-saving its key. Body: `{ "provider": "<provider>" }`.

Refuses with `400` in two cases:

| Condition | Response |
|---|---|
| The provider has no stored key | `{ "error": "No <provider> key is configured — …" }` |
| The provider has no build-lane model | `{ "error": "…cannot be made active — ingest, Health and Compile would stop working. Your current provider is unchanged.", "reason": "no_build_model" }` |

The second refusal is **loud on purpose**. Succeeding here would leave add, Health and Compile
throwing on the next call with nothing on screen saying so; a silent no-op would look like a broken
control. The storage layer refuses this independently as a backstop for any other caller.

**No provider currently triggers that second refusal.** All three have a build-lane model as of
this release, so `Set active` succeeds for any of them that has a stored key. The branch is
documented because it stays reachable for a provider wired up before its models are measured, and
because the storage-layer backstop still enforces it for every caller.

## POST /api/config/api-keys/build-model

**The atomic build-model write.** Sets the provider **and** the model together, so a choice can
never land inert. This is what the single cross-provider model list in Settings posts to.

`POST /api/config/api-keys/model` (below) still exists and is still the **only** way to *clear* a
selection — this route has no clearing arm by design, because "build with nothing" is not a state.

```json
// Request — both fields required; there is no clearing arm
{ "provider": "openrouter", "model": "upstage/solar-pro4" }
```

Refused with `400` when: the provider is unknown; `model` is not a non-empty string; the provider's
key is **not saved in Settings** (config-scoped — a key living only in `.env` does not count, the
v3.0.13 rule); the model is not offerable; or the model is not build-lane eligible
(`reason: "not_build_lane"`).

Writes are ordered **model first, then provider**. A crash between them leaves the pre-existing
inert-pin state rather than silently moving the user onto a different provider's default.

Response carries `ok`, `provider`, `selectedModel`, `effectiveModel`, `activeProvider`,
`activeModel`, `providerSwitched`, `inert`, and `inertReason`
(`'provider-not-active' | 'model-overridden' | null`).

> **Known gap, recorded rather than implied away:** no shipping surface reads `inertReason` yet —
> the `/next` Settings view branches on `inert` alone, so its message attributes the cause to the
> provider even when the real cause is an `LLM_MODEL` environment override.

Guarded by `guardConcurrent`, so it refuses with `409` while a write to the wiki is in flight.

---

## POST /api/config/api-keys/model

Persist the user's model choice for one provider, **without** changing which provider is active.
This pins the **build model** — the one that runs add, Health and Compile.

> Prefer [`POST /api/config/api-keys/build-model`](#post-apiconfigapi-keysbuild-model) for *setting*
> a model: it sets provider and model atomically. This route remains the way to **clear** a
> selection, and it is how the "follow the app default" control works. Because it does not touch
> `activeProvider`, it is also the route that can still produce a pin under a non-active provider —
> a state Settings now surfaces explicitly rather than hiding.

```json
// Request — an empty/null/absent model CLEARS the selection (back to the provider default)
{ "provider": "anthropic", "model": "claude-sonnet-5" }
```

```json
// Response
{
  "ok": true,
  "provider": "anthropic",
  "selectedModel": "claude-sonnet-5",
  "effectiveModel": "claude-sonnet-5",
  "activeProvider": "gemini",
  "activeModel": "gemini-3.5-flash-lite"
}
```

- `selectedModel` — what is now stored (`null` after a clear).
- `effectiveModel` — what the app will **actually use** for that provider now, so a UI renders the
  resolved truth rather than assuming the write took effect verbatim.
- `activeProvider` / `activeModel` — unchanged by this call; returned for convenience. Note they
  can name a *different* provider: a pin is per provider, and only the active provider's pin is live.

Refuses with `400`:

| Condition | Note |
|---|---|
| Unknown provider | — |
| `model` present but not a string | — |
| The provider has no key **saved in Settings** | Config-scoped (`getApiKeys()`), never `.env`. Both ends of the contract agree — you can only store a selection for a provider you have connected, and it is only honoured while that key stays connected, so a Disconnect cannot leave a live orphaned selection. |
| The model is not in that provider's catalogue | The refusal deliberately **does not echo the submitted string** — this repo has a recorded log-forgery finding from echoing an attacker-controlled value into a user-facing message. |
| The model is not allowed in the build lane | Refused as a build model, naming the model and stating that it remains selectable per-conversation in Ask. Safe to name here because this branch is only reached after the id has been confirmed to be one of our own catalogue ids. For an OpenRouter model with **no** local record, the message also names the way out — measure it on your own wiki — because without that sentence the refusal reads as a dead end on the exact screen the user opened in order to change their model. |
| — | The gate is `isBuildLaneModel`, which has **two** independent clauses: hand-measured (`suitability !== 'chat-only'`) **or** [locally qualified](#post-apiconfigopenrouterqualify). So a `chat-only` model the user has measured on their own wiki is accepted here, and one they have not is refused. |

Also returns **`409`** while any write is in progress (`guardConcurrent`). That is not symmetry with
its `/active` sibling — the stored selection is consulted **fresh on every LLM call**, and a
multi-phase add makes 20+ calls over several minutes, so an unguarded click mid-ingest would plan
the outline on one model and write later batches on another, invalidate Anthropic's prompt cache
(a different model is a different cache namespace, so every cached read becomes a write at 1.25×),
and make the queue's per-item spend arithmetic wrong.

Write-time validation exists to give the user an actionable `400`. It is deliberately **not** the
only gate: the model layer re-checks on read, because a stored id can stop being offerable — or be
re-classified `chat-only` — *after* it was validly written.

## POST /api/config/openrouter/sync

Refresh the live OpenRouter **Ask** catalogue: fetch the provider's public model list, run it
through the eligibility filter, admit what survives, persist it, and report the funnel that explains
every loss. No body.

This is the only route that populates the chat-lane overlay. Until it is called, an OpenRouter user
is offered the two hand-measured models and nothing else.

**Requires an OpenRouter key saved in Settings.** The gate is config-scoped (`getApiKeys()`, never
`getEffectiveKey()`), so a key that exists only in `.env` does not satisfy it — the v3.0.13 rule.
The key is read for **truthiness only and is never sent anywhere**: OpenRouter's `/models` endpoint
is public and unauthenticated, so no credential enters this code path at all.

**Carries `guardConcurrent`**, so it returns **409** while any write is running (an add, a Wiki
Health fix, a compile). That refusal is correct rather than defensive: a successful back up replaces the
catalogue and rebuilds the dynamic price and free registries, which mid-run changes what
`getProviderInfo` resolves for the next call and what the batch queue prices the last one at.

### Success — 200

```json
{
  "ok": true,
  "syncedAt": "2026-08-28T09:14:02.117Z",
  "total": 387,
  "eligible": 193,
  "admitted": 189,
  "refused": 2,
  "superseded": 2,
  "persisted": true,
  "funnel": [
    { "rule": "json_mode",        "before": 387, "after": 329 },
    { "rule": "knowable_price",   "before": 329, "after": 327 },
    { "rule": "not_moving_alias", "before": 327, "after": 314 },
    { "rule": "output_ceiling",   "before": 314, "after": 253 },
    { "rule": "context_window",   "before": 253, "after": 194 },
    { "rule": "not_expiring",     "before": 194, "after": 193 },
    { "rule": "text_output",      "before": 193, "after": 193 }
  ]
}
```

The figures above are **one measured run (28 August 2026)**, not a fixed shape to assert against:
OpenRouter's catalogue moved by seven records inside five hours on the day it was recorded.

- `total` — records OpenRouter listed.
- `eligible` — records where **nothing in the published metadata disqualifies the model**. It does
  **not** mean the model works; metadata can say a model *accepts* structured output and cannot say
  the output *parses*. Every admitted entry is `suitability: "chat-only"` for exactly this reason.
- `admitted` — entries that became offers, i.e. what `offerable.openrouter` gained.
- `refused` — of the models that passed eligibility, how many failed to become an offer, at the
  mapper or at admission. Losses attributed to a rule are already in `funnel` and are deliberately
  **not** double-counted here.
- `superseded` — models the provider lists that The Curator has already hand-measured, so the
  fetched copy was dropped in favour of the measured one. Not a refusal and not a loss.
- `persisted` — `false` means the Backup succeeded over the network but could not be written to disk:
  the models work for this session and are lost on restart. Absent is treated as `true`.
- `funnel` — `{rule, before, after}` per rule, in the fixed evaluation order. Each rejected model is
  attributed to the **first** rule it fails, so the cascade is reproducible.

### Errors

| Status | When | Body |
|---|---|---|
| **400** | No OpenRouter key saved in Settings | `{ "error": "No OpenRouter key is saved in Settings — connect one before syncing the model list." }` |
| **409** | A write is in progress (`guardConcurrent`) | The standard concurrency refusal |
| **502** | `OPENROUTER_EMPTY_CATALOGUE`, `OPENROUTER_NO_ELIGIBILITY`, or an upstream HTTP failure | `{ error, unchanged: true, catalogue }` |
| **500** | The Backup export is missing from the build, or config could not be read | `{ error }` |

**Every failure leaves the previous catalogue intact**, and the error body says so:
`unchanged: true`, plus `catalogue` carrying the `{syncedAt, source, count}` still loaded — so a
client never has to guess whether a failed refresh cost the user their models. `setOpenRouterCatalogue`
is reached only after fetch *and* build have both succeeded.

Two failure modes are worth naming because they look like successes:

- **Zero records is refused, not accepted.** The fetcher returns `[]` rather than throwing when the
  response body is not the shape it expects. An empty array flowing into admission would wipe a
  working catalogue on an HTTP 200 with a changed body shape, with every layer reporting success.
- **An unevaluated expiry check is refused.** The eligibility module is pure and cannot read a clock;
  the route injects one and then verifies the module reports it *landed*. If it did not, nothing is
  changed — *"we could not check"* must never be served as *"we checked"*.

---

## GET /api/config/openrouter/qualify/estimate

What a qualification run would cost, **before anything is spent**. Free: no network, no LLM call.
It assembles the real add outline prompt from the user's own wiki, read-only, and reports the
time and money a run would take.

**Query parameters**

| Parameter | Required | Description |
|---|---|---|
| `model` | yes | The OpenRouter model id to measure. |
| `domain` | no | Which wiki to measure against. Omitted, the server picks the domain with the **largest `index.md`** — the cheapest proxy for *most realistic prompt*. (Since v3.83.0 the index embedded in that prompt is capped at 150,000 characters, and a Health **Rebuild index** can make a different domain the largest.) Deliberately **not** the MCP default domain, which answers a different question and is often a small scratch domain. |

```json
{
  "ok": true,
  "modelId": "moonshotai/kimi-k2.6",
  "domain": "articles",
  "runs": 9,
  "minRunsToQualify": 9,
  "promptChars": 341005,
  "inputTokensPerRun": 85251,
  "totalInputTokens": 767259,
  "cost": { "kind": "priced", "usd": 0.383, "note": "Input only. Output is what we are measuring …" },
  "time": { "fastestSeconds": 342, "slowestSeconds": 3438, "note": "We cannot predict how slow …" },
  "sourceName": "the-energy-and-water-footprint.pdf",
  "indexChars": 127666,
  "entityCount": 607,
  "conceptCount": 2685,
  "existing": null
}
```

Figures above are illustrative: every one of them is derived from the caller's own wiki and the
model's own published price, so no two installs see the same payload.

- `cost.kind` is **tri-state and never coerced**: `"free"` (`usd: 0` — the one case where zero is the
  truth), `"priced"` (a real figure, **input only**, explicitly a floor because output tokens are
  what the run is measuring), or `"unknown"` (`usd: null` — no published price; **never** rendered as
  `$0.00`). Freeness is asked *before* price, because `getModelPrice()` returns `null` for a free
  model by design and reading them in the other order reports every free model as *cost unknown*.
- `time` leads the confirm deliberately: measured per-call latency across candidates ranged from
  **38 s to 382 s**, so nine runs is roughly 6 minutes to an hour, at well under a dollar a run. It is a
  **range across models already measured** (`QUALIFY_OBSERVED_CALL_SECONDS`), not a prediction for
  this one — later measurement recorded a single call at 491 s, above the top of the frozen range.
- `existing` — the record this run would **replace**, or `null`, so a confirm can say *you already
  measured this on 28 Aug* rather than letting a user pay twice.
- **Not** `guardConcurrent`-guarded, deliberately: it is read-only, and refusing it mid-ingest would
  deny the user the one screen that says what a run would cost.

Refuses with `400`: no `model`; no OpenRouter key **saved in Settings** (config-scoped, never
`.env`); the model is not currently offerable; the model is already a build-lane model (nothing to
measure); no domains exist; `QUALIFY_NO_SOURCE` (no readable source document in the domain's
`raw/`); or `QUALIFY_DOMAIN_TOO_THIN` (the assembled prompt is below the realistic-prompt floor).
The last two are **refusals by design** — they are how the module keeps its promise that the probe
uses a real prompt — and carry a `code` alongside the message. Unknown domain returns `404`.

---

## POST /api/config/openrouter/qualify

Measure one OpenRouter model against the user's own wiki, `runs` times, and store the result.
Server-Sent Events.

```json
// Request
{ "model": "moonshotai/kimi-k2.6", "domain": "articles", "runs": 9 }
```

`domain` and `runs` are optional; `runs` is clamped to 1–9 and defaults to 9. **Fewer than 9
completed runs is measured and stored honestly but qualifies nothing** — `minRunsToQualify` is the
floor, not a suggestion.

**Events**

| Event | Payload |
|---|---|
| `start` | `{modelId, domain, runs, promptChars, sourceName, minRunsToQualify}` |
| `run` | `{run, of, outcome, parseClass, usable, pageCount, latencyMs, budgetBurn, errorClass, etaMs}` — `etaMs` is a **real projection from real measurements**, replacing the pre-run range as soon as there is anything to project from. |
| `done` | `{record, qualifies}` |
| `stored` | `{record, stored, qualifies}` — `qualifies` is recomputed through the **same predicate the pin route uses**, so the button the user sees next cannot disagree with the server. |
| `error` | `{error, code}` |

**The record**

- `outcome` — `NO_DEFECT_FOUND` | `DEFECT_OBSERVED` | `NOT_MEASURED` | `CANCELLED`. The vocabulary is
  deliberate: **`NO_DEFECT_FOUND` is the strongest thing that may be emitted, and it is weaker than
  "passed"**. By the rule of three, 9 clean runs are consistent with a true failure rate up to ~33%
  at 95% confidence. The word *verified* is never used.
- `counts` — `{raw, repaired, unrepairable, unusable, notMeasured, failed}`. **`repaired` is not a
  defect** (`claude-haiku-4-5`, the shipping Anthropic default, fences its JSON 3 of 3 and depends
  entirely on the repair path); `unrepairable` and `unusable` are, and they are kept apart because
  they are different failures with different causes.
- `pages` / `latencyMs` — `{median|mean, min, max, n}`. **Latency is recorded and shown, never
  auto-rejected**: a transient upstream slowdown must not permanently disqualify a good model, but a
  user pinning a model that takes minutes per call should see that first.
- `spendUsd` with `spendComplete` and `spendIsLowerBound` — the same tri-state discipline as
  everywhere else. Identical prompts across runs can hit an upstream cache a real add will not, so
  measured spend is flagged as a floor rather than quoted as the cost of adding.
- `domain`, `sourceName`, `promptSha256`, `measuredAt` — **which wiki, which document, and when**. An
  aggregator id routes over upstream hosts that change, so a record is a statement about a moment,
  never a global claim about a model.
- A **rate-limited** run is `NOT_MEASURED` — neither a defect nor a pass.

**Cancellation is closing the connection.** There is no cancel endpoint and no run id: `req.on('close')`
aborts the in-flight call. A cancelled run settles as `CANCELLED` and is **not stored**, so it can
never overwrite an earlier real measurement with a stub, and it is never recorded as a model defect.

**Guarded by `guardConcurrent`** (`409` while any write is in progress), because a completed run can
change what the build lane resolves for every subsequent add, Health scan and Compile. It does
**not** `registerWrite`: it writes no wiki page, and holding the process-wide write gate for up to an
hour would block Backup, Update and Delete. The named consequence is that a
[catalogue refresh](#post-apiconfigopenroutersync) started *during* a running qualification is not
refused.

Refusals are the same set as the estimate endpoint above, with the same status codes.

---

## POST /api/config/api-keys/validate

Check a API key **without spending anything**. Body:
`{ "provider": "openrouter", "apiKey": "<key>" }`.

Omit or empty `apiKey` to validate the key already resolved for that provider (config, then
`.env`), which doubles as an *is my saved key still good?* probe. Supplying one lets a caller verify
a key **before** saving it: the key travels browser → localhost → provider once and is never
persisted by this route. Length is bounded to 20–400 characters — a format check would reject
legitimate future keys, since the upstream endpoint is the format authority; the bound exists only
to stop a megabyte of junk becoming an outbound header.

> **Note on the shipping UI:** the Settings key-test control sends `{ provider }` only, i.e. it
> checks the **already-saved** key. The pre-save form of this route is supported and tested but is
> not currently used by the frontend.

**Only OpenRouter is supported**, and the asymmetry is deliberate rather than an omission: OpenRouter
publishes an authenticated endpoint that reports a key's own tier, limit and usage and **costs zero
tokens**. Gemini and Anthropic have no equivalent, which is why those are verified instead by
[System Check](system-check.md)'s explicitly cost-confirmed one-call test. The other providers are
refused **by name**, pointing at that surface, rather than silently doing nothing.

```json
// Response — a working key
{
  "ok": true, "provider": "openrouter", "valid": true,
  "isFreeTier": false, "limit": null, "limitRemaining": null, "usage": 0
}
```

- **The verdict is a `200` body, not an HTTP error.** A rejected key means this route *worked* and
  the answer is *no*. Returning `401` would be a lie about our own API and would land in the
  frontend's generic network-error path, where the actionable detail is discarded.
- **`valid` is tri-state: `true` / `false` / `null`.** `null` means *we could not find out*
  (rate-limited, upstream broken, unreachable, unreadable) — a different fact from *this key is
  bad*, and it must not be rendered as one.
- **A `402` reports `valid: true` with a warning.** The key authenticated; the *account* is out of
  credit. Telling the user their key is wrong would send them to regenerate a perfectly good one.
  Worth knowing: a negative balance produces errors **including on free models**.
- `limit` / `limitRemaining` / `usage` / `isFreeTier` — passed through **in the provider's own
  units, with no conversion applied by this app**, and normalised to **`null`, never `0`**, when
  absent or unreadable. Upstream reports `limit: null` to mean *no cap on this key*, and rendering
  that as `0` would tell the user their key is exhausted. Reported or absent, never inferred.
- **No key bytes and no upstream text can reach the response.** Every message is a fixed literal
  chosen by HTTP status; the upstream error body is never read, let alone echoed. Classification is
  structural (on the numeric status) and never a substring match on a message.
- **Deliberately not `guardConcurrent`'d** — do not "fix" this by symmetry with its siblings. That
  guard exists to stop a *config mutation* landing mid-write; this route mutates nothing. Guarding
  it would be actively harmful, since a `409` would fire precisely when a long add is running,
  i.e. exactly when a user is asking *is my key the problem?* `POST` (not `GET`) is still
  load-bearing: the server's cross-origin guard only inspects mutating verbs.

---

## GET /api/config/update-check

Ask whether a newer version exists. Network read only; changes nothing.

**Forked on `updateStyle` first, then on `canSelfUpdateViaGit`** — see
[architecture § Install modes](architecture.md#install-modes-srcbraininstall-modejs). The two forks
answer different questions and are checked in that order:

| `updateStyle` | `canSelfUpdateViaGit` | Arm |
|---|---|---|
| `git-pull` (a checkout) | `true` | reads `package.json` on the tracked branch + the branch head SHA — **unchanged, byte for byte, from every prior version** |
| `download-installer` (a packaged app) | `false` | reads GitHub's public **release list** and reports the newest release carrying an installer |
| anything else | `false` | `501` — this build has no update route at all |

`updateStyle` is checked first because it is the question that has an answer for every install form;
`canSelfUpdateViaGit` only says what one of them cannot do. **No field was added to the git arm's
response**, so an absent `updateStyle` on the wire means the git flow — which is what every existing
client already assumes. The install's real capability is separately observable on
[`GET /api/version`](#get-apiversion) as `capabilities.updateStyle`.

### Arm 1 — `git-pull`

**Success response** `200 OK` (a build that can self-update)

```json
{
  "current": "3.27.0",
  "latest": "3.28.0",
  "localCommit": "a1b2c3d",
  "remoteCommit": "e4f5a6b",
  "updateAvailable": true,
  "localAhead": false,
  "channel": "stable",
  "branch": "main"
}
```

`channel` and `branch` (v3.29.0) are **additive** — every field above them keeps its name, type and
meaning, so a client written before that release reads the payload it always did. They report the
**resolved** release channel and the git ref this install tracks, so the channel is inspectable
rather than inferred: given a support report, seeing the resolved value beside the raw config file
is the only way to tell *"resolved to `stable` because the key is absent"* from *"resolved to
`stable` because the key holds something this build has never heard of"*.

`stable` is the only channel this build defines, and `branch` is therefore always `main`. There is
deliberately no control that writes the channel, and adding a second one is not a config change —
see [`GET /api/config`](#get-apiconfig) and
[desktop-app-decisions.md § D10](desktop-app-decisions.md#d10--releasechannel-ships-with-stable-as-its-only-valid-value)
for the measurement that stops it.

`updateAvailable` is **not** a plain version inequality. It used to be — `latest !== current`, which is
true in *both* directions, so a checkout whose local version was **ahead** of the published one (a
release committed but not yet pushed) reported an update whose button runs `git reset --hard
origin/main`: a downgrade, offered as an update. The verdict is now:

| Local vs remote version | `commitsDiffer` | `updateAvailable` |
|---|---|---|
| remote newer | any | `true` |
| identical strings | yes | `true` — the legitimate "new commits on main" case, unchanged |
| identical strings | no | `false` |
| not comparable (e.g. one side unparseable, or cores equal but strings differ) | any | falls back to the **original string inequality**, i.e. `true` — unchanged |
| **local ahead** | any | **`false`**, and `localAhead: true` |

The commit comparison is subordinated rather than dropped: a local-ahead checkout has differing
commits *by construction*, so leaving `|| commitsDiffer` unconditional would have left the defect
fully intact in the exact state that triggers it.

The uncomparable row is not a detail. A first draft treated *equal* and *uncomparable* alike (both
are `0` from the comparator), and a 24-cell A/B against the pre-change expression showed **12** cells
moving instead of the intended 6: `nightly` vs `3.25.0`, and `3.0.1-beta.27` vs `3.0.1`, with
matching or unknown commits, went from *update offered* to *no update* — hiding a real update behind
a version string the comparator could not parse. With the string fallback in place the A/B changes
**exactly the six local-ahead cells and nothing else**, and `scripts/test-install-mode.js` §7b runs
that comparison every time rather than leaving it as a claim.

**Effect on the two frontends (historical — `/old` was deleted in v3.41.0).** `/next` computes its
own local-ahead guard in `classifyUpdate()` *before* it reads `updateAvailable`, so its rendering is
unchanged in every case. Through v3.40.0, `/old` (`src/public/app.js`) read `data.updateAvailable`
with no guard at all — so in the local-ahead state it previously showed "Update available" with a
button that would downgrade the checkout, and after this fix correctly showed nothing. That was the
one user-visible difference in this endpoint between the two frontends while both existed; `/next`
is now the only client.

`localAhead` is returned because `updateAvailable: false` now covers two different situations —
*you are current* and *you are ahead of what is published* — and a client that cannot tell them
apart would report the second as the first.

**Error response** `500` — `{ "error": "…" }`. Reachable on the common failure
(`Could not reach GitHub`) and on an unparseable local `package.json`.

### Arm 2 — `download-installer`

One unauthenticated `GET https://api.github.com/repos/talirezun/the-curator/releases?per_page=10`,
with a fixed `User-Agent` and two budgets (v4.2.2): 8 seconds for GitHub to answer, then a fresh
15 seconds to read the body. The page was 30 releases until v4.2.2; every release now carries 35
assets, and a page of 10 still holds the newest installable release (a rehearsal tag publishes
nothing, and a draft is invisible to this call). The desktop updater reads the list through the
same function (`fetchReleaseList`), so the two never classify a failure differently. **No credential, no query parameter
other than the page size, and nothing derived from the user or the computer ever leaves the process.**
No subprocess runs on this arm — `git` is never invoked.

The packaged app cannot replace its own files *from source*, so this arm reads GitHub's release list
rather than a git branch. **Since v3.33.0 its verdict is no longer the end of the road:** the client
can hand it to [`POST /api/config/update`'s installer arm](#arm-2--the-in-app-updater-updatestyle-download-installer),
which downloads, verifies and stages that same release. The link this arm carries
(`releaseUrl` / `releasesPageUrl`) remains the fallback for a build with no updater engine attached.
See [`docs/mac-app.md` § Updating the packaged app](mac-app.md#updating-the-packaged-app).

**Success response** `200 OK`

```json
{
  "current": "3.30.0",
  "latest": "3.31.0",
  "updateAvailable": true,
  "localAhead": false,
  "comparable": true,
  "noInstallableRelease": false,
  "updateStyle": "download-installer",
  "channel": "stable",
  "releaseUrl": "https://github.com/talirezun/the-curator/releases/tag/v3.31.0",
  "releasesPageUrl": "https://github.com/talirezun/the-curator/releases",
  "releaseName": "v3.31.0 — …",
  "releaseTag": "v3.31.0",
  "prerelease": true,
  "publishedAt": "2026-09-14T08:45:24Z",
  "localCommit": null,
  "remoteCommit": null
}
```

**Which release is `latest`.** Not `/releases/latest` — that endpoint means *newest non-draft,
non-pre-release*, and measured against this repository on 2026-08-31 it answers `v3.9.0`, whose asset
list is **empty**, while the only release carrying a `.dmg` is `v3.30.0`, flagged `prerelease: true`.
Filtering pre-releases out would therefore have reported every packaged user as *ahead of the
published version*, permanently. The rule is **the newest non-draft release carrying an installer
asset** (`.dmg` today), selected by semver over the page rather than by trusting its order, with
`prerelease` reported so the UI can disclose it.

**The four non-update outcomes, which never share wording.** `updateAvailable: false` alone is
ambiguous, so each carries its own flag:

| Situation | Fields |
|---|---|
| you are on the newest installable build | `updateAvailable: false`, `localAhead: false`, `comparable: true` |
| you are newer than anything published | `localAhead: true` |
| the published tag is not a comparable version | `comparable: false`, `latest` = the raw tag |
| nothing installable has been published at all | `noInstallableRelease: true`, `latest: null` |

**Failure responses** `502 Bad Gateway` — an upstream problem, never a local one. Every failure body
carries an `error` string and a `reason` code, and **carries no `updateAvailable` field at all**, so
nothing downstream can read a failed check as a reassuring "you are up to date".

| `reason` | Cause |
|---|---|
| `unreachable` | the fetch threw, or GitHub did not answer within 8 s. The raw transport error is never echoed. |
| `rate-limited` | `403`/`429` **with** `x-ratelimit-remaining: 0`. The header is what separates it from an ordinary refusal. |
| `http-error` | any other non-`2xx` |
| `download-interrupted` | **v4.2.2.** GitHub answered `2xx` but the body did not arrive in full: the 15 s body budget ran out, the connection dropped, or what arrived does not parse as JSON. The sentence says to try again. Before v4.2.2 this was reported as `unexpected-response`. |
| `unexpected-response` | the body parsed as JSON and is not an array |

`500` with `reason: "local-version-unreadable"` is the one local failure: this install's own
`package.json` could not be read.

### Arm 3 — refusal

`501 Not Implemented`, for a build that has neither update route.

```json
{
  "error": "Cannot check for updates in this build of The Curator (Packaged app). This install does not have the \"canSelfUpdateViaGit\" capability.",
  "refused": "capability_unavailable",
  "capability": "canSelfUpdateViaGit",
  "installMode": "bundle",
  "updateAvailable": false,
  "hint": "Packaged builds update through the app's own updater, not this checkout-only git flow."
}
```

Note this is **no longer what a packaged macOS build answers** — it takes arm 2. Until this release
it was, and a user who installed the DMG saw that `error` string rendered as a red *"Couldn't check
for updates"* box naming an internal capability identifier. The arm survives for an install form that
is neither: a git-less tarball drop, a package-manager cask.

---

## POST /api/config/update

**Forked on `updateStyle`**, exactly as `GET /update-check` is. Arm 1 (`git-pull`, every browser
install and every git checkout) is documented immediately below and is unchanged. Arm 2
(`download-installer`) is the in-app updater and is documented further down.

### Arm 1 — `git-pull`

Fetch the latest code, hard-sync to `origin/main`, install dependencies, rebuild the `.app`. The
frontend follows a success with `POST /api/restart`.

Refused with `409` (via the shared `conflictResponse`) while any wiki write is in flight — the
update ends in a process restart, which can truncate an in-flight write.

**Forked on `canSelfUpdateViaGit`.** The repo arm runs, in order:

1. `git --version` — a preflight added so a computer with no git gets a message naming
   `xcode-select --install` rather than the shell's own `git: command not found`. (The same class was
   worse in Backup, where `friendlyError`'s bare `not found` substring rendered it as
   *"Repository not found. Check the URL"* — a confidently wrong diagnosis, fixed at source.)
2. `git fetch origin main`
3. `git rev-parse HEAD`
4. `git reset --hard origin/main`
5. `git rev-parse HEAD`
6. `npm install --silent --no-audit --no-fund`
7. `bash scripts/build-app.sh` (non-fatal)

Steps 2–7 are unchanged from every prior version; step 1 is the one addition.
`scripts/test-install-mode.js` §6 pins all seven as literals transcribed into the suite.

```json
{ "ok": true, "restarting": true, "from": "a1b2c3d", "to": "e4f5a6b" }
```

`partial: true` plus a `warning` means git succeeded and `npm install` did not — restart anyway.
It fires **only** for the `npm: command not found` / `npm: not found` case; every other `npm`
failure throws into the `500` arm.

```json
{
  "ok": true, "restarting": true, "partial": true,
  "from": "a1b2c3d", "to": "e4f5a6b",
  "warning": "Files updated a1b2c3d → e4f5a6b. npm couldn't be found under the running app's PATH — …"
}
```

**Refusal response** `501 Not Implemented` (a build that cannot self-update via git). **Zero
subprocesses run**: every step above is impossible or actively destructive in a signed bundle, and
`scripts/build-app.sh` ends in an ad-hoc `codesign --force --deep --sign -` that would destroy a
Developer ID signature.

```json
{
  "error": "Cannot update the app in this build of The Curator (Packaged app). This install does not have the \"canSelfUpdateViaGit\" capability.",
  "refused": "capability_unavailable",
  "capability": "canSelfUpdateViaGit",
  "installMode": "bundle",
  "hint": "Packaged builds are replaced by the installer, not by pulling this checkout."
}
```

Note the two differences from `GET /update-check`'s 501: this body carries **no
`updateAvailable` field**, and the `hint` string is different. Note also the
**order**: the capability check runs **before** the `409` write-registry check,
so a packaged build answers `501` even while a write is in flight — *this build
cannot do that at all* beats *not right now*.

**Other error responses**

| Status | Body |
|---|---|
| `409` | `conflictResponse('update the app')` — fires on `hasActiveWrites()` (unlike `POST /api/compile/conversation`, which 409s only on an update in progress). |
| `500` | `{ error, from, to }` — `from`/`to` are the short SHAs, **or `null`** depending on how far the sequence got. `error` may be a classified, actionable `npm` message rather than the raw one, or the git-missing message from step 1. |

---

### Arm 2 — the in-app updater (`updateStyle: 'download-installer'`)

**Server-Sent Events.** Downloads the newest installable build, verifies it, and stages it beside
the running app. It does **not** replace anything — [`POST /api/config/update/apply`](#post-apiconfigupdateapply)
is the step that does.

This replaces v3.31.0's check-and-tell behaviour, which found the newest release carrying an
installer and opened its download page. That path is still the fallback and is still reachable: see
the `no-updater` refusal below.

**The work is not done here.** Download, verification, staging, the bundle swap and the relaunch all
live in the desktop shell and reach this process through the hook registry in
`src/brain/desktop-host.js`:

| Hook | Shape |
|---|---|
| `prepareUpdate({onProgress, signal})` | Resolves, downloads, verifies, stages. Replaces nothing. Resolves `{ok:true, token, version, current, bytes, verifiedDigest, prerelease, warning}` or `{ok:false, reason, message}`. **A failure is a resolved value, not a rejection** — a rejection is still handled, as a contract violation rather than an expected outcome. |
| `installUpdate({token, onProgress})` | Swaps the staged bundle in and relaunches. Not expected to return. |

**`installUpdate` takes an opaque token and never a path, and that is a security property.** This
route's caller is a renderer; a hook accepting `{stagedPath, targetPath}` would be a
*replace-any-directory-with-any-other* primitive reachable from a page. The token is stored on the
job, passed straight back unread, and is **absent from `GET /update-progress`'s allow-list**. No
filesystem path is constructed, logged or rendered on any of these paths.

`signal` is a real `AbortSignal` and **this route never fires it** — see the no-cancel note below. It
is passed so the engine's own guards see a well-formed object, not as a half-wired cancel.

The route owns the capability fork, the refusals, and the translation of the engine's progress into a
stream. It does **not** own the engine's copy: `prepareUpdate` carries **36** named reasons and a
user-facing `message` for each, and that sentence is **relayed verbatim**. A second sentence per
reason here would be a second copy of one fact, free to drift.

**Events** — this table is exhaustive in both directions; `scripts/test-update-in-app.js` §4 drives
the real route and compares the events it emitted against this table, and this table against them.

| Event | Payload |
|---|---|
| `progress` | `{type, phase, receivedBytes, totalBytes, percent}` — `phase` is one of `resolving`, `downloading`, `verifying`, `staging`, `installing`. `percent` is **derived from the two byte counts** when both are present, and is **`null`** when the total is unknown (no `content-length`) — never `0`, which would render as a bar stuck at the far left, i.e. indistinguishable from a hang. |
| `staged` | `{type, version, prerelease, warning}` — downloaded, verified and staged. **Nothing has been replaced.** Carries **no token, no path and no digest**: the client has no use for any of them and each is a handle it should not hold. `warning` is `string\|null` on the wire — a sentence when the app is not running from `/Applications`, otherwise `null`. See the note below. |
| `error` | `{type, reason, error, hint}` — `error` is the engine's own `message` when there is one. `reason` is a short slug **for branching and for logs only**; the Settings UI deliberately does not render it, because an internal identifier shown to a person is the v3.31.0 defect this release undoes. |

**There is no `done` event, deliberately.** "Staged" is not "done": the bundle is sitting beside the
running app and the swap has not happened. Calling it `done` would collapse two different facts into
one word.

> **`warning` carries the not-in-Applications case, and its sentence is the engine's own.** When the
> running app is somewhere other than `/Applications` — still in `~/Downloads`, or App-Translocated —
> `staged.warning` carries a sentence saying so. It is written by `updateWarning()` in
> `desktop/lib/update-plan.js`, the same shape as `updateFailure()`, and the route relays it verbatim
> rather than composing its own: one fact, one sentence, one place.
>
> **It did not always work, and the reason is worth keeping.** Until v3.34.0 the engine returned an
> object where the route accepted only a string, so `warning` was unconditionally `null`. Neither
> suite saw it — one fed the route a string, the other asserted the object, and nothing drove the
> seam between them. The fix went into the ENGINE rather than the route, and that choice matters:
> the object's `message` was `classifyLaunchOrigin`'s sentence, written for the MCP shim, which
> talks about the Claude Desktop launcher. Relaying it would have replaced `null` with something
> false in front of someone updating an app. The two features share a *reason*; each says its own
> consequence.

**No raw exception text ever reaches the wire.** A `{ok:false, message}` is the engine's own
user-facing sentence and is relayed. A **rejection** is different: `reasonFromError()` reads
`err.reason` and never `err.message`, because a rejection can be an ordinary `TypeError` whose
message carries an absolute path. An unnamed rejection is reported as `reason: "unknown"` with a
generic-but-actionable sentence, never as the raw text.

**A result that is not `{ok:true}` is a failure.** Checked for `ok === true`, not for truthiness: an
engine resolving `undefined`, `{}` or `{version}` is a contract violation, and reporting a staged
update that does not exist would send the user to a swap of nothing.

**What is verified is INTEGRITY, not Apple's blessing.** The engine checks sha256 against the
`digest` GitHub publishes for the asset, plus byte length, the staged bundle's version, and
`codesign --verify`. Authenticity rests on that digest and on TLS to GitHub. Nothing in the UI claims
Apple vouched for the build.

**The route's own failure table holds two entries**, not 34: `no-updater` and `nothing-staged` — the
refusals the engine never reached. Everything else is the engine's. The mapper is **total**: an
unrecognised slug is echoed back and still produces a usable sentence.

**Closing the connection does NOT cancel the download**, and this is the opposite position from
[`POST /api/config/openrouter/qualify`](#post-apiconfigopenrouterqualify), which treats a hang-up as
the cancel. There the run costs money per call and produces nothing until it finishes; here the
bytes are already paid for and the user asked for them. The stream is a **view** of the job, not the
job — navigating away or reloading the page leaves it running, and
[`GET /api/config/update-progress`](#get-apiconfigupdate-progress) is how a client finds it again.
The consequence is stated rather than hidden: **there is no cancel.**

**Refusals** — all plain JSON, all sent **before any SSE header**, so the status code is still
meaningful and a refusal can never arrive inside a stream the client has already accepted.

| Status | Body | When |
|---|---|---|
| `409` | `conflictResponse('update the app')` + `reason: "write-in-flight"` | a wiki write is in flight |
| `409` | `conflictResponse('update the app')` + `reason: "already-running"` | an update is already in progress |
| `501` | `{error, hint, reason: "no-updater", refused: "updater_unavailable", releasesPageUrl}` | **no updater engine is attached** — this is every build whose shell registered no `prepareUpdate` hook, and every git checkout is unaffected because it never reaches this arm. The hint points at the release page: v3.31.0's behaviour, kept as the way out. |

While the stream is open the update flag is set (`beginUpdate()`), so `POST /api/ingest` and the
batch queue refuse with a clear `409` rather than starting work against a process about to be
replaced. It is cleared on every exit path.

---

## GET /api/config/update-progress

What the in-app updater is doing. **Read-only, in-memory, no lock, no filesystem, no network.**
Deliberately **not** guarded — a `409` here would fire precisely when a write is in progress, which
is exactly the moment someone is asking whether their update is still going. No body.

```json
{
  "ok": true,
  "updaterAttached": true,
  "job": {
    "state": "downloading-or-staged-etc",
    "phase": "downloading",
    "receivedBytes": 61000000,
    "totalBytes": 143165576,
    "percent": 42.6,
    "version": "3.33.0",
    "prerelease": false,
    "warning": null,
    "startedAt": 1756600000000,
    "reason": null,
    "error": null,
    "hint": null
  }
}
```

`job` is **`null`** when nothing has run — an absence, not an empty object. `state` is one of
`running`, `staged`, `applying`, `failed`. The shape is an explicit allow-list, never a spread — and
**the opaque token `prepareUpdate` returned is not in it.** Do not add it: its absence is what keeps
a handle on the staged bundle out of reach of a page.

`updaterAttached` is not decoration: it is the only way the Settings UI can know whether to offer a
button that installs or the link that opens the download page. Without it the app would have to show
a button, POST, and learn from a `501` that this build has no engine — advertising an action it
cannot perform. It reports a boolean and never the hook itself, and it is derived live, because a
shell may register after the server has started.

The job is **process-local and never persisted.** A staged bundle that survived a restart would be
a claim this route cannot verify.

---

## POST /api/config/update/apply

Swap the staged bundle in and relaunch. No body, except in the Windows app: `{"stopConnections": true}`
(strictly the boolean `true`) means the person agreed, on the screen that offered **Close the
connection and update**, to let the updater stop Claude Desktop's MCP server, which keeps a copy of
`The Curator.exe` running and so stops the installer replacing it. Any other body, or none, calls the
hook exactly as before.

**Why this is a second request.** The download takes minutes; an add started *during* it would be
truncated by a relaunch authorised before it began. `hasActiveWrites()` is therefore re-checked
**here**, against the state that exists at the moment of the swap — the same reasoning
`POST /api/config/pick-folder` records for re-checking after its 60-second dialog. It is also why
the engine contract splits staging from swapping at all.

**Why it does not respond first.** `POST /api/restart` can answer before acting, because respawning
a Node process cannot really fail in a way the user needs told about. Replacing an application
bundle can — a read-only volume, a translocated copy, a revoked permission. So the hook is
**awaited**. On success it does not return: the process is gone and the client's `fetch` rejects,
which the restart poller already treats as normal. On failure there **is** a response, and the old
app is still running.

**Success response** `200 OK` — only reached if the shell chose not to end the process.

```json
{ "ok": true, "relaunching": true, "version": "3.33.0" }
```

| Status | Body | When |
|---|---|---|
| `501` | `capabilityRefusal('updateStyle', …)` with a hint naming **Check for updates** | a git checkout, which finishes an update through `POST /api/restart` and always has |
| `409` | `conflictResponse('restart to finish the update')` | a wiki write is in flight — `guardConcurrent` on the registration *and* a re-check inside the handler |
| `412` | `{error, reason: "nothing-staged"}` | there is no staged update. **`412` and not `409`**: every `409` in this app means *somebody else is using this, try later*, and waiting will never make this one true. It carries no `conflict` field, so it cannot be mistaken for a queue to wait in. |
| `501` | `{error, hint, reason: "no-updater", refused: "updater_unavailable"}` | no `installUpdate` hook is attached |
| `500` | `{error, hint, reason, releasesPageUrl}` | the swap failed. The job goes back to **`staged`**, not `failed` — the verified bundle is still on disk, so *downloaded, not yet installed* is the true state and the finish button is still the right offer. In the Windows app, `reason: "in-use-by-ai-app"` also carries `connections` (an integer, 1–1000) and `canStopConnections: true` when the updater can stop those connections itself; that is what makes the screen offer **Close the connection and update**. Only that count and flag are relayed, never a process id or a path. The Windows sentences are in [errors.md → Updating the Windows app](errors.md#updating-the-windows-app). |

---


## v4.12.0 "computers" routes

### GET /api/computers
This computer (`name`, `nameSource`, `osName` — local only, `defaultName`,
`installIds`, `machineIds`, `publishable`, `published.state` current | waiting
| off | unavailable, `lastBackupAt`) and `others[]` (`key`, `name`,
`nameSource`, `platform`, `installIds`, `machineIds`, `named`, `lastBackupAt`,
`lastBackupKnown`, `waitingForIt` — the changes on GitHub that computer's
newest backup commit does not hold, one per file, `null` when not known —
and `savesWaiting[] {domain, project, scope, machine}` — its saves on GitHub
that are not here yet, one per project · scope), `backupsCheckedAt`,
`syncConfigured`. Local refs only, no network.

### PUT /api/computers/this
Body `{ name }` or `{ name: null }`. 200 `{ ok, thisComputer, published }`
(published at once only when Backup is configured and idle and the folder holds at least one domain); 400 `invalid-name`;
409 `config_unreadable`.

### GET /api/presence
Cached 60 s. `here[]` (harnesses in use and a conversation app as `kind: "chat-app"`),
`hereIdle[]`, `others[]` (saves only, `asOf` from the backup trailer else the
newest save, `savesWaiting` — a count), `activity` (24 hourly buckets), `logCovers.full14d`.

### GET /api/memory/:domain/:project/sessions?group=recent|past&offset&limit
Read-only. `totals {sessions, saves, computers}`, `buckets {recent7, d8to30,
d31to90, older}`, `rows[]` (`scope`, `computer`, `computerKey`, `headline`,
`harnessId`, `harnessLabel`, `savedAt`, `saves`, `ageGroup`). Recent is
uncapped; past pages with `limit` ≤ 200.

### GET /api/health/background
`{ ok, running, waiting, lastAt, paused: "busy" | "recent-activity" | null }`.
`GET /api/health/:domain` gains `garbledSourceNames` (int | null).

### GET /api/raw-names/preview?domain= · POST /api/raw-names/fix
Preview: `items[]` (`domain`, `from`, `to`, `bytes`, `summaries`,
`mentionedInText`, `skip`), `count`, `fixable`, `basis`. Fix: body
`{ basis[, domain] }` — a preview limited to one `domain` must send that
`domain` with its basis (the Health door does); 200 `{ fixed, skipped,
undo[], failed? }`; 400 `invalid-basis`; 409 `rename-basis-stale` |
`sync-busy` | `domain-busy`. Each domain is all-or-nothing on its own: a
domain that fails is put back (its empty undo record dropped) and named in
`failed[] {domain, name, code, error, putBack}` while the others stay fixed;
when every domain fails the answer is 500 `raw-names-failed` (507
`undo-copy-failed`) with `failed`. Skip codes: `target-exists`, `read-only`, `raw-is-link`,
`not-a-file`, `name-has-edge-space`, `domain-busy`. A summary's `source:`
line with trailing spaces is updated too (the spaces kept).

### GET /api/sync/overview · GET /api/sync/originals · POST /api/sync/originals/reveal
Overview: `headline` (`wikiBackedUp` is true only with nothing pending, no
need and nothing held back; the page never says "backed up" otherwise),
`thisComputer` (pending; `pendingDomains[] {domain, name, count}` — `name` is
the display name, `''` is "files at the top of the folder", the app's own
`.curator` folder is never a row; `oldestPendingAt`, from the later of each
file's mtime and ctime so a file copied with an old date is not an old
change), `remote`, `token`, `lastRun`, `report`, `needs`, `primary`,
`others`; 409 `sync-not-configured`. Originals: `count`, `bytes`, `domains[]`
(`name`, `revealable`), `list` (≤ 2,000 relative paths), `listTruncated`, `garbled`,
`timeMachine` (no-disk | included | excluded | null), `platform`. Reveal:
body `{ domain }` only; 404 `no-originals`; 501 `reveal-unsupported`.
The overview's `others[]` carry `waitingForIt` (int | null) and
`savesWaiting` (int). `POST /api/sync/folder/reveal` (no body read) opens the
knowledge folder itself in Finder / Explorer; 404 `no-folder`; 501
`reveal-unsupported`.
`GET /api/sync/status` gains `needs[]` and `needsCount` (additive). v4.22.0 also adds `phone` (the same object as in `GET /api/sync/job`), so a copy made after an automatic backup is seen, and the error code `sync-push-refused`. v4.22.0 adds `job` (the running job) and `lastHandoff` `{ at, direction: "in"|"out", from }`; the overview adds `phone` `{ asOf, state: "same"|"older"|"sent-from-here"|"none", domains, line }` or null.

### GET /api/setup/projects/:domain/:project (additive)
`tools[i].use = { inUse, why, inUseNow, lastUsedAt, lastSavedAt }`;
`toFix[i].inUse`. The kept reading (`/last`) carries them.
Computers (C-1 · C-2): `physical[]` groups gain `key` (`install:<id>`),
`name` and `named` (false = a tidied host part, no computer file), and each
`computers[]` row its group's `computerName`. Sibling installs that a
computer file declares are ONE physical group (when both installs have a
computer file, both must declare each other; one file cannot pull another
computer in), so
`counts.computers` counts computers. A `sync-incoming` item is one per
computer (`waiting` added over its installs) and carries `computer` and
`computerName`; its words and a `wrong-scope` item's `simpleText` name the
computer by that name (`machine` keeps the raw id). The names are data:
another computer's `name` reaches a page only through the views' escaping.

## Static files

The server serves the web UI from `src/public/` via `express.static(..., { index: false })`, plus
a small number of explicit routes in `src/server.js`.

| Path | Description |
|------|-------------|
| `GET /` | Single-page app (`src/public/next/index.html`) — served by the catch-all, not the static mount, because `index: false` stops `express.static` from answering `/` itself |
| `GET /next`, `GET /next/` | Same shell as `/`, kept as an alias |
| `GET /old`, `GET /old/` | 302-redirects to `/` (v3.41.0) — the pre-redesign shell that used to live here (`index.html`, `app.js`, `styles.css`, `markdown.js`) was deleted |
| `GET /next/app.js` | Frontend JavaScript (the shell) |
| `GET /next/shell.css`, `GET /next/tokens/*`, `GET /next/views/*.css` | Stylesheets |
| `GET /*` | Falls back to `src/public/next/index.html` for client-side routing |

---

## Notes

- The server binds to `127.0.0.1` (loopback) only (v3.0.1-beta.20+), so endpoints are not reachable from the LAN. Four checks refuse a request, each with **403**, before a route's own code runs:
  - **Host, every request that reaches a route** (v3.0.2+): `Host` must be `localhost`, `127.0.0.1` or `[::1]`, with the app's own port or with none. This closes DNS rebinding, where a foreign page could read the answers under a name of its own. A request without a `Host` passes (no browser sends one). The app's own files (scripts, styles) are answered before this check; they hold nothing of yours. Body: `{ error }`.
  - **Origin, every POST, PUT, DELETE and PATCH**: an `Origin` that is there must be exactly `http://localhost:PORT` or `http://127.0.0.1:PORT`. Another port of this computer, `https` and `null` are refused like a foreign site. A request **without** an `Origin` passes this check (curl, scripts), whatever its `Referer` says. Body: `{ error }`, no `reason`.
  - **Sec-Fetch-Site, every POST, PUT, DELETE and PATCH** (v4.26.0): when it is there it must be `same-origin` or `none`. So another site is refused also when it sent no `Origin`, and a page at `127.0.0.1` cannot ask `localhost` either. A request without it passes. The body is the same as for `Origin`.
  - **A gate of their own**, stricter, on the routes that say so: `Origin` **required** (a changing request without one is refused, `reason: "origin_required"`), or `sameSiteOnly` (refused when `Sec-Fetch-Site` is there and is neither `same-origin` nor `none`, `reason: "origin_refused"`). Every other GET is answered whatever its `Origin`; a foreign page still cannot read the answer, because the app never sends `Access-Control-Allow-Origin`.
- **What that does not stop.** There is no per-request authentication. These checks are against web pages and other computers, not against a program that already runs under your own user on this computer: [What a press proves](architecture.md#what-a-press-proves).
- Adding endpoint blocks until the configured LLM provider (Gemini by default; whichever provider the user made active in Settings) returns a response. For large PDFs (50k+ words) this may take 60+ seconds. The 50MB file size limit is a rough guard — what actually matters is the text length extracted from the file (capped at 80,000 characters sent to the model).
- `POST /api/query` (above) is a simple, single-shot Q&A endpoint — separate from the Ask view's `POST /api/chat/:domain` — and it still sends up to 90,000 characters of concatenated wiki content to the LLM in one call, in arbitrary file order (`src/brain/query.js`). On a wiki bigger than ~90 KB of raw page content, later pages are silently left out of that request. **The Curator's own web UI never calls this endpoint** — there is no reference to it anywhere in `src/public/`, so the only way to reach it is a direct HTTP call to the loopback server (curl, a script, another agent harness). The Ask view does **not** have this limitation: since v3.0.1-beta.11 it uses query-driven page selection (score pages by relevance to the question, load up to ~60 KB of full content plus a ~12 KB slug catalogue — see [docs/ingestion-pipeline.md §10b](ingestion-pipeline.md#10b-the-ask-read-side-v301-beta11-refined-in-v301-beta13)), so it scales to much larger wikis. If you're calling `/api/query` directly against a large wiki (150+ pages), prefer `/api/chat/:domain` instead, or expect its answers to reflect only whatever page content the alphabetical/readdir order happened to include.
- **Known limitation — `POST /api/ingest-queue` and a filename containing a raw double-quote character.** The multipart parser (upstream of the batch-ingest queue's own code, in `busboy`) mis-parses a `Content-Disposition` header whose filename contains an unescaped `"`: the request still returns `200`/`ok: true`, but that one file is silently absent from `items` — no `rejected` entry, no warning of any kind. A NUL byte in a filename fails the parse outright instead, and is reported as a plain `400`. Neither is reachable from a browser — the WHATWG form-serialisation spec escapes `"` to `%22` before the request is ever built, and NUL is not a legal filename byte on any mainstream filesystem — but a hand-built multipart request from a script or another agent harness can trigger the quote case silently. If you are integrating against this endpoint programmatically, avoid unescaped `"` in filenames sent this way.
- **A domain missing `wiki/log.md` or `wiki/index.md` adds normally** (both `POST /api/ingest` and `POST /api/ingest-queue`): `appendLog` creates `log.md` with the new-domain heading, and `ensurePagesInIndex` creates `index.md`. What the adding could NOT write is refused **before the first model call** by `assertIngestCanWrite` (`src/brain/ingest-preflight.js`): the error has `code: 'INGEST_CANNOT_WRITE'`, starts "Nothing was sent to the AI and nothing was charged", names each path (a page folder that is a file, `log.md` / `index.md` / the summary page as a folder or symbolic link, a read-only folder), and leaves no copy in `raw/`. After the calls, a page that cannot be saved becomes a warning and the rest are written; a failing `log.md` append or index update is a warning; only when not one page could be saved does the adding fail, saying the calls were charged. (Until this release a missing `log.md` failed a completed, paid add at the very last step.)

## v4.13.0 — who is working, handoffs, automatic backup, snooze (additive)

### GET /api/presence (v4.13.0, additive)
`here[i]` and `hereIdle[i]` gain `state` (`in-use-now` › `open-now` › `used` ›
`set-up-later`), `openNow`, `openSince`, `place` (`"Code tab"` for the Claude
app row, else null) and `chat: { lastUsedAt } | null` (the Claude app's chat, a
sub-line of that row — the `kind: "chat-app"` row is gone; a conversation alone lists
the Claude app row in `hereIdle` carrying it). A harness whose bridge is open
on this computer is in `here` (never `hereIdle`). `others[i]` gain `open:
[{ harnessId, label }]` and `autoBackup` (boolean | null) from that computer's
own file; `asOf` = the newer of its backup trailer and its file's `seenAt`,
`asOfKind: "backup" | "saves"`. Never "live" for another computer.

### GET /api/setup/projects/:domain/:project (v4.13.0, additive)
`tools[i].use` gains `openNow`, `openSince`, `state`. A **Claude app** row
(`id: "claude-desktop"`, `label: "Claude app"`, `place: "Code tab"`) when its
own settings file names my-curator or it was used / is open here: Connected =
its own file; skills `state: "cant-check"`, `info: "claude-app-skills"`;
agent instructions read from `CLAUDE.md` as for Claude Code; its saves are the
Claude Code saves credited to it (a save under `claude-code` is its own name).
The Claude Code row and the Claude app row carry `shownBecause` (`found` |
`used` | `saved` | `added`); Claude Code is listed only when found, used here,
holding credited saves or added. Every cell (`saved`, `bridge`, `skills`,
`block`, `hooks`) carries `marker` and `info` (a key from `CELL_INFO_KEYS`, or
null) instead of a prose `note`; a note that named a file moves to `file`. The
sentences stay in `evidence`.

### GET /api/memory/:domain/:project/plan-at?at=ISO

**New in v4.20.0.** The plan's tasks at an earlier time, from the save history. Read-only, local.

`{ ok, domain, project, at, known, reason, from, complete, version, savedAt, orchestrator, goal, goalCut, tasks, unknown, missing }`

- `known: false`: no plan can be told for that time, and `reason` says why: `no-plan-yet`, `no-plan`, `before-history` (saved before v4.20.0), `other-person` (another person of the Team project plans since), `spec-unreadable` (v4.25.0: the plan is there and cannot be read right now), `not-orchestrated`. `tasks` is then empty.
- `complete: false` (`reason: "incomplete"`): `tasks` holds what is known, `missing` counts the rest and `unknown` names those that are known by id.
- `from`: the first moment for which the whole plan is known, or `null`.
- `goal`: the goal as that plan had it, plain text of at most 600 characters (`goalCut: true`: only its beginning), `""` when none was written, `null` when the history does not hold it.
- Each task: `{ id, title, state, source: "spec"|"report", by, review, pr, since, planState }`. `state` applies the workers' reports saved by then; `since` is when that state began (for `merged`: when the plan first said it), `null` when that is older than the history. `reviewed` as in `GET …/tasks` (without `by`), as it stood then.

400 `invalid-at`.

### GET /api/memory/:domain/:project/saves?days=7|30|all&offset&limit
Read-only. `{ ok, now, window: { days, from }, totals: { saves, windowSaves,
kept, latest, older, replaced, computers, windowComputers, savesAll,
computersAll, harnesses }, perDay: [{ date, count }], saves: [{ at, stream,
computer, computerKey, harnessId, rowId, label, headline, bytes, kept: "full" |
"headline" }], offset, limit, total, streams: [{ stream, computer, computerKey,
harnessId, latestAt, headline, saves, role: "latest" | "older" }], partial }`.
**One window for every total** (v4.14.1): `saves` (= `windowSaves`), `kept`,
`latest`, `older`, `replaced` and `computers` (= `windowComputers`) are those of
the window the timeline draws; `savesAll` and `computersAll` are the whole
history. `kept` = the saves in the window that can be opened in full (a pair's
current save, or its `previous.md` copy); `latest` = the newest stream of each
harness on each computer; `older = kept − latest`; `replaced = saves − kept`.
In an orchestrated project a save also has `tasks: [{ id, state } | { id, review }]`
(what it reports, or the result of a review) and a save of the plan has
`kind: "spec"`, `version` and the `tasks` it changed (v4.20.0), each with `change` where the
history knows it: `{ new: true, state, by?, review?, pr? }` for a new task, else the new value of
what changed (`state`, `by`, `review`, `pr`; `null`: taken out; `title: true`).
`computers` counts **physical** computers (the `/api/computers` rule: one disk
is one computer), not install ids. `rowId` only for a save made on this
computer. `limit` ≤ 500. 400 `invalid_project` | `invalid_days`; 404
`project_not_found`.

### GET /api/memory/:domain/:project/handoff-days?day=YYYY-MM-DD (v4.24.1)
The day view, for a person's screen only (`src/brain/handoff-days.js`). Read-only; refused from another
site. `{ ok, domain, project, day, today, days: [{ date, n, text, plans }], rows: [{ at, stream, machine,
agentId, agent, computer, here, model, headline, plan, from, tasks?, latest? }], total, backup:
"off" | "ok" | "failed", partial }`. `days` are this computer's local days, the oldest first; `rows` are
the chosen day's saves, the newest first (no `day`, or one without a save: the newest day). `from` says
where the text is: `latest`, `previous`, `backup` (Backup's history on this computer, or what the fast
lane sent and received), `headline` (nowhere), `plan`. Two git processes that only read, kept while
nothing changed. 400 `invalid_day` | `unexpected_fields`.

Since keeping (v4.24.1) `from` is also `kept` (in the project's `handoffs/` folder), `deleted` or `coming`, and the
answer carries `folder` (is there one), `keptSince`, `before` (was there an earlier save whose text was not kept), `oldWay` (agents here that still save the old way), `oldComputers`.
`GET …/saves` has the same facts as `keeping { on, keptSince, before, oldWay, oldComputers }` (`on`: kept on this computer now).

### POST /api/memory/:domain/:project/handoffs/reveal (v4.24.1)
Opens the project's `handoffs/` folder in Finder or Explorer. Body `{}` or `{ day }`: on a Mac that day's file is
marked. The folder is built by the server. 400 `invalid_day`; 404 `no_folder`; 501 `reveal_unsupported` (Linux).

### GET · POST /api/config/keep-handoffs (v4.24.1)
`{ keep: true | false | null }` (`null`: the settings file cannot be read, and nothing is kept). POST `{ keep: true |
false }`. This computer only; on by default. 400 `invalid-body`; 409 `config_unreadable`.

### GET /api/memory/:domain/:project/handoff-text?stream&computer&at (v4.24.1)
One handoff's text: `{ ok, row, text | null, next: row | null }` (`next`: the one that replaced it).
Cleaned like every other read. 400 `invalid_stream` | `invalid_computer` | `invalid_at`; 404 `save_not_found`.

### GET /api/memory/:domain/:project/handoff-search?q (v4.24.1)
2 to 100 characters, over every headline and every text that is here: `{ ok, q, total, days, rows }`,
the newest 60; a row found in its text carries `snippet { before, hit, after }`. 400 `invalid_search`.

### GET /api/memory/projects/needs-summary (v4.14.1)
Read-only. `{ ok, computing, projects: [{ slug, domain, needs: [{ key,
snoozeKey, title, tool, reason, kind, computerName, live, use }], checkedAt }]
}`. Home's Agents' brain needs without opening each project: the same setup
check the project page runs, computed in the background for the 12 newest
projects, at most once per 5 minutes, and never awaited by this request. The
first call returns `projects: []` with `computing: true`; ask again. A check
that fails keeps that project's last answer. Each run keeps the setup reading
under the user-data folder (never `domains/`).

### GET /api/presence, `projects[]` (v4.14.1, additive)
Top level `projects: [{ domain | null, project, inUseNow, lastUsedAt,
harnesses: [{ id, lastUsedAt, inUseNow }] }]`, newest first: "in use" **per
project** from the sessions on this computer that named it (a call on project B
does not make a harness used on project A). `here[].project` is the project the
harness last named.

### GET /api/memory/:domain/:project/handoff?stream&computer&at
Read-only. `{ ok, stream, computer, computerKey, harnessId, label, at,
headline, bytes, kept, text?, previous? (true: the `previous.md` copy, v4.22.0), replacedBy?: { at, headline } }`. `text` only
while the save is kept: its pair's current save, or the `previous.md` copy
whose stamp equals `at`. An older save has its headline and the save that
replaced it, never another stream's text. 400 `invalid_stream` |
`invalid_computer` | `invalid_at`; 404 `save_not_found` (also a pair whose
folder leaves `state/` through a link).

### GET /api/sync/auto · PUT /api/sync/auto
`{ ok, enabled, intervalMin: 15, last: { at, outcome } | null, nextAt | null,
paused }`. `outcome`: `sent` | `nothing` | `failed` | `skipped-busy` |
`needs-you-deletions` | `waiting-for-back-up-now`; `paused` names the outcome
that paused it (or null). PUT body `{ enabled: boolean }` only: 400
`invalid-body`; 409 `sync-not-configured` (turning it on while not connected);
409 `config_unreadable`. Off by default; this computer only.
`GET /api/sync/status` gains `auto: { enabled, lastAt, lastOutcome, paused }`
(additive, last key).

### GET /api/sync/lane · POST /api/sync/lane (v4.18.0, the fast lane)
`{ ok, on, state, lastSent, lastReceived, words: { simple, pro }, detail }`.
`state`: `off` | `ok` | `paused` | `identity-conflict` | `git-too-old` | `refused`.
`detail` (additive) is the full status: `{ enabled, state, reason, why, intervalSec,
lastCheckedAt, lastSentAt, lastReceivedAt, nextAt, lastOutcome, lastError,
backoffUntil, computers: [{ machine, name, sentAt, receivedAt, pairs }], notSent }` —
codes and times only, never a URL, token or path. POST body `{ on: boolean }` only:
400 `invalid-body`; 409 `sync-not-configured` (turning it on while not connected);
409 `config_unreadable`. Off by default (config `laneOn`); this computer only;
Disconnect turns it off. See docs/multi-harness-architecture.md §7.

### GET · POST /api/sync/lane/restart (v4.18.0 audit M5)
Only while the lane is stopped as `identity-conflict`. GET previews `{ ok, tip, safe }`
(`safe`: GitHub's copy of this computer's branch holds nothing this computer lacks;
else `code: 'lane-identity-conflict'` with a sentence). POST `{ confirm: <tip|null> }`
adopts that tip as the lane's new start under the lane's lock and answers GET
/api/sync/lane's body; 409 `lane-restart-moved` (the tip changed), `lane-identity-conflict`
(a real second writer; nothing changed), `lane-not-in-conflict`, `lane-busy`; 400 `invalid-body`.

### GET · PUT · DELETE /api/needs/snooze
What this person put away, on this computer only (`<user data>/needs-snooze.json`). v4.26.0: every need, and OK.
GET `{ ok, now, items: [{ key, until, fingerprint, snoozedAt, n? }], oks: [{ key, fingerprint, ok: true, at }] }`
(expired entries pruned on read; a hand-edited `until` is held to the rule). PUT `{ key, fingerprint, n? }` → `{ ok, item }`:
Not now, one day for a serious key, three for another (`n`: how many there were; more than twice as many, and ten more,
is a new matter). PUT `{ key, fingerprint, ok: true }`: OK, for that very happening, for good. DELETE `{ key }` → `{ ok }`.
Keys: `you:<domain>:health-choices`, `agents:<domain>/<project>:<harnessId>:<reasonId>`, `<space>[:<id>]` with a space of
`NEED_SPACES`, and for OK only `ok:<matter>:<id>` with a matter of `OK_MATTERS` (`shared/needs-snooze-rule.js`). 400
`not-snoozable` (any other key), `never-for-good` (an OK on anything else), `invalid-body`; 409 `too-many` (200 live entries).

### PUT /api/needs/opened
v4.26.1: the person pressed **Open #n** on a merge message. Body exactly `{ domain, project, task }` (names only, no address);
the task is looked up on the board. → `{ ok: true, noted }` (`false` when the task does not wait for a merge). Kept in
`<user data>/pull-requests-opened.json`, this computer only: the message is calm until news or 24 hours. 400 `invalid-body`, 500 `opened-failed`.

## v4.24.0 routes

These reads refuse a declared cross-site request (`sameSiteOnly`), except `GET /api/presence/marks`, `GET /api/models` and `GET /api/memory/:domain/:project/tasks`; no answer holds a key or token.

| Route | What |
|---|---|
| `GET /api/all-projects?since=<ISO>` | All projects (Pro): projects, tasks, who has them, last sign of life; `missing` names what could not be read. Only `since` is accepted |
| `GET /api/presence/marks` | `{ ok, asks, writes, job, who, state, stateAgo, running, sentAt }`: words to compare, never to read; `stateAgo` (v4.27.0): ms since `state` last changed, or null |
| `GET /api/work` | gains `since=<ISO>` and answers `since: { from, rows (at most 5, one per project), more }` |
| `GET /api/models?domain=&ask=<provider>\|<id>` | The one list of models for Settings, Ask and Add. Reads only |
| `POST /api/models/agree-price` | `{ id, input, output }` (dollars per million); 409 when the price moved again. `POST /api/config/api-keys/planning-model` is gone |
| `GET /api/continue/:domain/:project` | The "Continue…" panel's facts and a ticket (15 minutes) |
| `POST /api/continue/:domain/:project/open` | `{ agent, what, own?, ticket }`, own Origin required; no link, folder or text is accepted |
| `GET /api/agent-proof?harness=<id>&since=<ISO>` | Did this agent read the brain since then |
| `GET /api/cloud/status` | gains `tokenKept: { since } \| null`, `updatesOn`, `updatesOnName` |
| `POST /api/cloud/deploy`, `/update`, `/remove` | `/update` and `/remove` without `token` use the kept one (409 `cf-none-kept`); `keep` (deploy, update) says whether to keep a pasted one; answers gain `tokenKept`, a refusal of the kept token `keptEnded: true`; Remove may answer 403 `cf-paste-needed`, 409 `cf-record-moved` |
| `POST /api/cloud/forget-token` | `{}`: deletes the kept token |
| `GET /api/setup/connect/overview` | gains `places` (window or terminal per agent) |
| `GET /api/memory/:domain/:project/tasks` | `agents` is one row per agent and computer, with `names`; on: `orchestration.excluded` takes any existing `<scope>/<machine>`, up to 512 |

---

## v4.26.0: /api/start (a list an agent sent, and the person's press)

An agent sends one list ("make this brain, this project, this folder, these agents build it"). The Curator makes nothing until the person has read it on its own page and pressed **Yes, start**. The code is `src/routes/start.js`; what the page is told comes from `src/brain/start-page.js`.

Every `GET` refuses another site and writes nothing. Every `POST` and `PUT` needs the Origin of the app's own page, takes exactly the fields named here (else `400 unexpected_fields`), and answers a refusal as `{ok: false, reason, error}`. `:id` is a list's id (12 small hex digits), or a run's id when its list is gone. No MCP tool and no command reaches these routes.

| Route | What it does |
|---|---|
| `GET /api/start` | `{ok, lists: [{id, state, project, brain?, sentAs: {id, name}, savedAt, line?, error?}], halfway: [{id, brain, project, at}], elsewhere: [{brain, project, version, computer, at}]}`. Started lists stay here for 30 days with `state: 'started'`, under the project's name of today. `elsewhere`: started on another computer and not opened here yet |
| `GET /api/start/:id` | The page, below. `404 list-unknown` |
| `POST /api/start/:id/ticket` | `{what: 'start'\|'finish'\|'undo', basis?, seen?}` → `{ok, ticket, readyAt, expiresAt, undo?}`. Good after 2 seconds and for 10 minutes ([the press ticket](#the-press-ticket)). For `start`, `basis` must be the one of today's page: else `409 list_changed` with the new page in `page`. Something new since he last looked: `409 not_seen` until `seen: true`. A list that is not ready: `409 not_ready`; one with a problem: that problem. This is where "shown" is noted, also while a problem stands (never while `busy`), so the page asks once for that too: a list that changes before the problem is gone is marked as new. For `undo`, `undo.apps` names the agent apps that get disconnected and those that stay, as sentences |
| `POST /api/start/:id/press` | `{ticket}` → `{ok, runId, what}` as soon as the run is noted; the steps go on, and `GET /api/start/:id` says how far. For `undo` the answer comes when it is over, with `undone: {what, goes, why, brain, project, apps?}`. The ticket holds what the card said: when Undo would do something else now, `409 undo-changed` and nothing is done |
| `POST /api/start/:id/put-away` | `{}` → `{ok}`. Only a list that still waits, else `409 list-over` |
| `GET`, `PUT /api/start/parent` | `{path}` → `{ok, path, display}`: the folder on this computer in which new projects get theirs (`startParent` in the settings file). A list he had seen as it stood is not "changed" by his own choice |
| `POST /api/start/seen` | `{brain, project, version}` → `{ok}`: the row "Started on ..." goes until that record has a newer version |

**The page:** `{ok, id, state, basis, sentAs, savedAt, computer, problems: [{reason, error}], makes: {brain: {name, isNew, onPhone}, project, folder: {name, in, display}, repository}, connect, instructions: {file, text, marker, also?: [{file, text}]}, goal, plans, builds, checks, atOnce, plannerMayStart, tasks: [{title, by}], leftForYou, note, changes, run, record, work?}`. A list that cannot be read has no `makes` and no `goal`, but `error` and mostly `line`. `instructions.also`: a file that only leads to `file` for an agent that does not read that one (`CLAUDE.md` with `@AGENTS.md`, for Claude Code and the Claude app's Code tab), never a second copy. `run.instructionsThere`: do all of these files stand in the folder now. `work.word`: `merged` or `done`, the word the project's page uses.

- `state`: `ready`, `changed`, `draft`, `two-lists`, `unreadable`, `started`, `refused` (put away or undone), `ended` (older than a day).
- `changes`: `[{where, what: 'new'\|'changed'\|'gone', old?, now?}]` against the list he saw last. Empty with `state: 'changed'` when only this computer's part is new, for example another agent harness to connect.
- `run`: `null` or `{runId, state: 'running'\|'halfway'\|'done'\|'undoing'\|'undone', at, computer, steps: [{name, state}], canFinish, canUndo, place: {brain, project}\|null, connect: [{id, name, seen}], undone?}`. `place` is where the project is now, `null` when it is not here. `seen`: the harness's settings name The Curator; it does not say that anybody signed in. `undone` is what the Undo did, not what was expected before it; `why` is `null`, `sent`, `more-in-it`, `gone` or `nothing-made` (the start stopped before the brain or the project was there; `folder` says whether the folder was). `undone.apps`: the agent apps that were disconnected and those that stay connected because another project has used one of them since. An undone start whose record is in force again (restored from the Trash, brought by a connect) is written "off" by the app after every connect, backup and restore; until then it is `halfway` with `canUndo`.
- `work`, once the run is done: `{source: 'list'\|'plan', done, total, tasks: [{title, by, state}], agents: [{id, saved}]}`, read from the project itself. Without a plan it counts the list's tasks, none of them done.

The refusals of a press are those of the checks (`brain-exists`, `project-exists`, `folder-exists`, `no-parent`, `busy`, `halfway`, ...; sentences in `src/brain/start-check.js`), of a stopped start (`project-missing`, `project-changed`, `run-unknown`, `run-unreadable`, `run-over`, `run-done`) and of the ticket.

### The press ticket

Shared by `/api/start/:id/ticket` → `/press` and `/api/memory/:domain/:project/orchestration/ticket` → `/orchestration` (`src/routes/press-gate.js`). Both steps require `ownPage` (`sameSiteOnly` + same-origin `Origin`). The ticket step stores a frozen copy of what the page showed in memory (up to 32 tickets; a restart voids all tickets; good for 10 minutes; `/api/start` also requires `READ_MS` = 2 s before use). The press sends `{ ticket }` and nothing else; any try uses the ticket up except `409 ticket_early` ("Take a moment to read it first."). Refusals: `400 ticket_missing`, `409 ticket_unknown`, `409 ticket_old`, `409 ticket_early`.

## v4.26.0: changed and added routes

| Route | Change |
|---|---|
| `GET /api/presence` | When at least one `workers.json` exists, adds `workers: { items, counts, emptyLabel }`, `plans[]` (merged plan figures with `harnessLabel`) and `room: { here, others }` (live CPU/memory for this computer, aged snapshots for others); untouched when no `workers.json` exists. `cloud` gains `ideas[]` whenever phone ideas exist on disk (also when `setUp: false`). |
| `GET /api/all-projects?since=<ISO>` | Gains `who`: the kept presence fields (`now`, `thisComputer`, `here`, `hereIdle`, `others`, `people`, `lane`, `workers`, `plans`, `room`). |
| `GET /api/memory/:domain/projects/:project/delete-preview` | New. Read-only preview for the one delete card: counts, `basis`, `othersFollow`, `backupOn`, and `team` (role) when live. |
| `DELETE /api/memory/:domain/projects/:project` | Now requires `basis` from `delete-preview` beside `confirm` (`400 preview_required`, `409 changed`); response gains `trash: { kind: "projects", id }`. |
| `GET /api/memory/:domain/:project/scopes/:scope/delete-preview` | Gains `basis`, `othersFollow`, and `next` (which handoff stays or becomes last again). |
| `DELETE /api/memory/:domain/:project/scopes/:scope` | Now requires `basis` from `delete-preview` beside `confirm` (`400 preview_required`, `409 changed`); response gains `trash: { kind: "scopes", id }`. |
| `GET /api/memory/:domain/:project` | Gains `ideas[]` (phone ideas for this project with `app`, `unseen`, `copied`, `othersFollow`) when any exist on a non-readonly domain. |
| `DELETE /api/memory/:domain/:project/ideas/:scope` | New (`gate`, Origin required). Moves one phone idea to the Trash; body `{ machine, at }` (`at` is the idea the person saw). Refusals: `400 invalid_body`, `404 unknown-idea`, `409 idea-changed` \| `has-report`. |
| `POST /api/memory/:domain/:project/orchestration/ticket` | New (`ownPage`). Body `{ on, orchestrator?, excluded?, expect }` → `{ ok, ticket, readyAt, expiresAt, before, after }`. Writes nothing; refuses `409 moved` \| `start-conflict` \| `config_unreadable`. |
| `POST /api/memory/:domain/:project/orchestration` | Now `ownPage`-gated and takes `{ ticket }` only (issued by `…/orchestration/ticket`), acting on what the ticket held. |
| `GET /api/setup/connect/sent` | New (`sameSiteOnly`, no query parameters). Checks each candidate project's remote default branch for instruction files via `src/brain/remote-instructions.js` (stops if the client closes) → `{ ok: true, projects }`. |
