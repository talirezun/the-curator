# `working-state/1` — the on-disk format

**Status:** stable, version **1**. **Published:** v3.63.0.
**Implementations:** The Curator (reference), plus anything you write.

This is a **contract about bytes on disk**, not a tour of a product and not an API. It exists so a
tool that is not The Curator — a script, another agent harness, a build system, something in Go or
Python — can **read and write an agent's working state** without this codebase, and have The
Curator read the result back with no repair step.

Everything below is derived from the reference implementation's own constants, and
[`scripts/test-spec-working-state.js`](../../scripts/test-spec-working-state.js) executes those
constants against the tables in this file on every `npm test` run. **A number here that drifts from
the code reds the build.** That is the only promise that makes the rest of them worth anything.

> **Who should read this.** Somebody writing a *writer*. If you only want to use the format from an
> agent, the MCP tools and the `my-curator` command already speak it — see
> [`docs/working-state.md`](../working-state.md) and
> [`docs/mcp-user-guide.md`](../mcp-user-guide.md).

---

## 1. What v1 covers, and how it changes

v1 covers four kinds of file under a domain's `state/` directory:

| Tier | File | Who writes it | Semantics |
|---|---|---|---|
| 0 | `foundations/manifest.json` + `<slug>.md` | the owner, or a mirror of a repository | **replaced whole**, verbatim |
| 1 | `project.md` | the human owner (or an agent they commissioned) | **edited**, long-lived |
| 2 | `<scope>/<machine>/current.md` | one agent, on one machine | **overwritten** every save |
| 3 | `<scope>/<machine>/journal.jsonl` | the same writer | **appended**, never rewritten |

Beside them, since v3.74.0, a tier-2 folder may hold **`previous.md`**: one kept copy of the handoff
before this one (§6b; since v4.22.0 kept on every overwrite, before that only for a different tool). It is not a tier of its own, it is never a
handoff, and nothing counts it as one.

**The rule that makes the tiers different from a wiki:** state **supersedes**, knowledge
**accumulates**. A handoff is replaced, not merged — a blocker resolved on Tuesday must not be
resurrected by Wednesday's write, and a union merge cannot express *no longer true*.

**Compatibility rules for a v1 implementation:**

1. **A reader ignores fields it does not know.** Unknown keys in `manifest.json`, in a journal line,
   or in a handoff are not errors. **The same holds for files:** a file in a `<scope>/<machine>/`
   folder that is not `current.md` or `journal.jsonl` — `previous.md` (§6b), or anything a later
   version adds — is not a scope, a machine or a handoff, and a reader that lists or counts
   work-streams must ignore it. A (scope, machine) pair exists exactly when its `current.md` does.
2. **A writer that round-trips a document preserves fields it does not understand.** The manifest
   gained `skeleton` in v3.61.0 and `readFirst` in v3.62.0 without the version moving; a writer that
   re-serialises only the fields it knows silently deletes the owner's routing decisions. (The
   reference implementation keeps unknown keys from v3.68.1: unknown top-level and per-document
   manifest keys are re-emitted after the known ones, capped at 32 keys and 4 KB of JSON each, and
   every drop is named.)
3. **`manifest.json`'s `"version"` is `1` or `2`.** Additive fields do not bump it. Version 2
   (v3.69.0) exists for manifests an older reader must not rewrite — a project mixing kept and
   mirrored documents, or mirroring from more than one source. **A writer writes the lowest version
   that expresses the manifest.** A version a reader does not recognise is refused, not guessed at,
   and never removed.
4. **Booleans added this way are read with `=== true`.** Absent means `false`. A string, a `1` or a
   `"yes"` from a hand edit is **not** evidence; the fail-safe direction is chosen per field and is
   stated where it matters (§8).

---

## 2. The layout

A domain directory holds `state/`. Two shapes live in it, and the difference is one string
comparison:

```
domains/<domain>/state/                     ← the DOMAIN'S OWN project
  project.md
  project.md.from-cloud                     ← optional, §7 (since v4.25.0)
  project.md.kept-<time>                    ← optional, §7 (since v4.25.0)
  project.json
  <scope>/<machine>/current.md
  <scope>/<machine>/journal.jsonl
  <scope>/<machine>/previous.md             ← optional, §6b
  <scope>/<machine>/workers.json            ← optional, §7g (since v4.26.0)
  handoffs/<day>_<agent>_<machine>.md       ← optional, §6c
  team-answers.<machine>.jsonl              ← Team projects only, §7e
  <scope>/<machine>/task-T-009.md           ← Team projects only, §7e
  foundations/manifest.json
  foundations/<slug>.md

domains/<domain>/state/<project>/           ← a NAMED project
  project.md
  project.json
  <scope>/<machine>/current.md
  <scope>/<machine>/journal.jsonl
  <scope>/<machine>/previous.md             ← optional, §6b
  <scope>/<machine>/workers.json            ← optional, §7g (since v4.26.0)
  handoffs/<day>_<agent>_<machine>.md       ← optional, §6c
  team-answers.<machine>.jsonl              ← Team projects only, §7e
  <scope>/<machine>/task-T-009.md           ← Team projects only, §7e
  foundations/manifest.json
  foundations/<slug>.md
```

**The rule:** if `project === domain` (string equality, after both are validated as names), the
project's files live at the **state root** — never at `state/<domain>/`. Otherwise they live under
`state/<project>/`.

**This is permanent, and the reason belongs in the spec rather than in a footnote.** `state/` is
synchronised between machines. If a newer version moved the domain's own project into a
subdirectory, an older version reading the same synchronised tree would find the state root empty
and report a fresh, blank project — not an error, which is what makes it dangerous. A mixed fleet is
the normal case, so the root layout is frozen.

A directory named `foundations` is therefore **not** a project, and neither are `project.md`,
`project.json`, `current.md` or `journal.jsonl` — see the reserved names in §4.

`project.json` is **optional** and absent on most projects: a project with no metadata file is not
incomplete, it has simply chosen nothing (§7b).

---

## 3. The `<machine>` segment, and why omitting it corrupts data

```
<scope>/<hostname-slug>-<install-id>/current.md
```

The segment is **one path segment** carrying a slug of the machine's hostname, a hyphen, and a
per-installation random id (the reference implementation mints `crypto.randomBytes(3)` — 6 hex
characters; a reader accepts 4–16). Example: `mac-862f5b`.

It is **remembered, not recomputed**: the first save on a machine writes the chosen name to a local
identity file and every later save reuses it, because a hostname is a fact about the network rather
than about the computer, and re-deriving it gave one laptop two state folders on a rename.

### Why a writer must not "simplify" this

The reference implementation's synchronisation resolves with
`git pull --no-rebase -X theirs`. On a conflicting hunk that strategy **discards the local side
silently and reports success**. Worse than losing a side, it **splices**: two machines editing one
`current.md` produce a well-formed handoff that existed on neither of them, whose provenance line
attests that a named author made a decision they never made.

Per-machine paths mean **no hunk ever conflicts**. Two machines write two files; a reader sees both
and can say which is newer and where each came from. A writer that drops the segment — or reuses one
machine's segment from another machine — reintroduces the splice, and nothing will tell either user.

**The carve-out, stated honestly.** Tier 1 (`project.md`) and tier 0 (`foundations/`) have **no**
machine segment, deliberately: a standing brief and a canonical document are one thing per project,
not one per computer. So those two tiers **do** take the splice risk, and the bargain is stated
rather than hidden — they are edited rarely, by one person or from one repository, and the
repository (for a mirror) or the owner (for a brief) re-asserts the true content on the next write.
A writer that wants the guarantee gets it on tiers 2 and 3 only.

### The cloud place *(since v4.25.0)*

A `<machine>` segment of the form `cloud-<6 hex>-web` (6 lowercase hex digits matching the server's
`curator-<6 hex>` name) is not a computer. Handoffs saved on the person's own server are written
under it by whichever computer brings them home. No computer can have such a name: a computer's
segment ends in `-` followed by its hex install id, so even a computer named `cloud` becomes
`cloud-<6 hex>` and never collides with `cloud-<6 hex>-web`. Each journal line written there carries
a [`cloud`](#6-journaljsonl--the-append-only-index) field (§6).

---

## 4. Names

Every path segment a caller supplies — a domain, a project, a scope, a machine — must satisfy:

| Rule | Value |
|---|---|
| Length | 1 to `64` characters |
| First character | a letter or a digit |
| Allowed characters | letters, digits, `.`, `-`, `_` |
| Never | contains `..`, or consists only of `.` |

Matching regular expression, applied after the length and `..` checks:
`^[a-z0-9][a-z0-9._-]*$` (case-insensitive).

A name that fails is **refused**, not repaired — except for a *scope*, which a writer may normalise
to a safe segment (`feature/auth` → `feature-auth`) and must then report the name it actually used,
because the caller will otherwise read back with a name that matches nothing.

**Reserved names.** A project may not be called `project.md`, `project.json`, `journal.jsonl`,
`current.md` or `foundations`, and a domain's own project is addressed by the domain's name (§2).
A **scope** (work-stream) may not be named `foundations`, `project.md` or `project.json` either: a save with such a
scope is refused with reason `reserved-scope`, because the directory it would create would collide with the
project's own file. Since v4.24.1 a **new** project or scope may not be called `handoffs` (§6c); one that exists under
that name stays readable and writable, and nothing is kept beside it.

**Foundation slugs** are narrower — see §8: `^[a-z0-9][a-z0-9-]{0,63}\.md$`.

---

## 5. `current.md` — the handoff

One file per `(project, scope, machine)`. **A save overwrites it.** There is no merge, no delta and
no append: a writer sends the complete state every time, or the previous save's content is gone.

**The default scope (v3.76.0).** A save that names a scope uses it — `main` included. A save that
names **no** scope but names a `harness` goes to that tool's own scope: the harness's normalised
tool id (the same normalisation §6b compares tools with), made a safe path segment — `Claude Code`,
`claude-code` and `Claude Code (desktop)` all resolve to `claude-code`, `Antigravity` to
`antigravity`, and an unknown tool to its own name, slugified. With no harness (or one that yields
no usable or only a reserved segment) the scope is `main`. The reason is this section's own rule:
two tools on one machine that fall back to one shared default overwrite each other. A writer's reply
should say which scope a defaulted save went to. Reads are unaffected — a read that names no scope
still opens the newest work-stream.

### The document

```markdown
# Working state — <scope>

> <headline>

_Machine: <machine> · Scope: <scope> · Saved: <iso-8601>[ · Harness: <name>][ · Model: <id>][ · Curator: <x.y.z>]_

## Where things stand

<prose>

## Firm decisions — do not re-litigate

- <item>
```

- Line 1 is `# Working state — <scope>` (an em dash, U+2014).
- The blockquote line is the **headline**: the one line a future session sees before deciding to
  open the file at all. It is **required**.
- The italic line is the **provenance**, fields joined by ` · ` (U+00B7 with a space each side), in
  this order: `Machine`, `Scope`, `Saved`, then `Harness` and `Model` **only when present**, then
  (since The Curator v3.77.0) `Curator` — the version of the writer that made the save, `X.Y.Z` —
  **only when known**. It is additive and last: a reader that looks fields up by name, as the
  reference reader does, is unaffected by a field it does not ask for, and a document without it is
  as valid as before.
- Then the sections below, **each at most once**, in **this order**, with a blank line after the
  heading and after the body.

### The sections

| # | Heading (exact) | Field | Shape | Required |
|---|---|---|---|---|
| 1 | `Where things stand` | `nowState` | prose | no |
| 2 | `Firm decisions — do not re-litigate` | `decisions` | list | no |
| 3 | `Traps and dead ends` | `traps` | list | no |
| 4 | `Next steps` | `nextSteps` | list | no |
| 5 | `Observations (point-in-time)` | `observations` | obs | no |
| 6 | `Open questions` | `openQuestions` | list | no |
| 7 | `Tasks` | `tasks` | list | no |
| 8 | `Foundations read` | `foundationsRead` | list | no |

**A section with no content is omitted entirely** — a heading with an empty body is not written.
Only the title, the headline and the provenance are unconditional.

**The order is normative, and the reason is published** rather than left as taste: `decisions` and
`traps` sit *ahead of* `nextSteps` because a model that starts executing the action list on sight
meets the dead end before it has read the warning about it. That was measured with live models, not
assumed.

**Shapes:**

- **prose** — paragraphs. Blank lines are allowed; runs of four or more newlines collapse to three.
- **list** — one item per line, each beginning `- `. An item is **one logical line**: newlines
  inside it are flattened, so a single item can never forge a second bullet or a heading break.
- **obs** — a list whose items carry a timestamp:
  `- <statement> — observed <iso-8601>[ — recheck: \`<command>\`]`.
  The separator is ` — ` (space, em dash, space). `recheck` is rendered inside a code span and any
  backtick in it is removed before rendering, so it cannot break out.

**`Foundations read`** is a list of `- <slug> · <sha256>` lines — the tier-0 documents this session
actually read (delivered whole to it, or already read earlier and unchanged), never a document that was only listed or was omitted for the reading budget, and the only section a reader parses back into structure (§11). Lines are matched
strictly: a hyphen, whitespace, a valid foundation slug, whitespace, `·`, whitespace, 64 lowercase
hex characters.

### Trimming, and the asymmetry that governs it

If the rendered document exceeds the handoff budget (§9), the writer **drops trailing items from
whichever list is currently largest**, records the drop **in the document itself**
(`- _(N more omitted — over the 48 KB state budget)_`), and saves. It does **not** refuse.

> **A handoff is trimmed because refusing it loses it; a foundation is refused because trimming it
> lies about it.**

An agent at the end of its context whose handoff is rejected has nowhere to put it. A canonical
document, by contrast, is a verbatim artefact: a truncated copy of an architecture decision record
is a document that says something its author did not.

### Reading a handoff back

The reference implementation **does not parse the handoff into fields**. It returns the whole
document and parses exactly one section (`Foundations read`). So:

- A writer must render the grammar above. A reader may treat the rest as text.
- **A heading that appears twice is a signal, not a section.** The reference writer emits each at
  most once, so a repeat means the file was hand-edited or arrived over synchronisation carrying a
  section this format did not write. It is **flagged and never removed**.
- There is no markdown → fields parser in v1, and none is promised. A tool that wants structure
  should keep its own copy of what it sent.

---

## 6. `journal.jsonl` — the append-only index

One JSON object per line, UTF-8, `\n`-terminated, opened with `O_APPEND`. **Never rewritten, never
re-ordered, never compacted.** It sits beside the `current.md` it describes, in the same
`(scope, machine)` directory.

```json
{"at":"2026-09-19T10:57:06.408Z","scope":"session-2026-09-19-spec","machine":"mac-862f5b","harness":"claude-code","model":"opus-5","curator":"3.77.0","headline":"Spec draft rendered from the live store","bytes":833,"rejections":[]}
```

| Field | Type | Meaning |
|---|---|---|
| `at` | ISO 8601 string | when the save was written, by the **writer's own clock** |
| `scope` | string | the scope directory this line belongs to |
| `machine` | string | the machine segment (§3) |
| `harness` | string or `null` | the agent harness that saved, as a label |
| `model` | string or `null` | the model, as a label |
| `curator` | string, optional | *(since v3.77.0)* the writer's own version, `X.Y.Z`; absent on older lines |
| `place` | string, optional | *(since v4.20.0)* only for a save by Claude Code, which runs in the Claude app and in a terminal under one name: `"app"` or `"terminal"`, where the writer's own process ancestry showed it. Absent when not known and on older lines; a reader then says neither, and treats any other value as absent. A label for a screen: nothing may depend on it |
| `headline` | string | the handoff's headline at that moment |
| `bytes` | integer | the size of the `current.md` that was written |
| `kept` | boolean, optional | *(since v4.24.1)* `true`: the text of this save was added to its day file (§6c); `false`: it was not (turned off, or it could not be written). Absent on a line an older writer wrote. Read with `=== true` |
| `cloud` | object, optional | *(since v4.25.0)* `{server, n}`: this handoff was saved on the person's own server and written here afterwards; `server` is that server's name, `n` the number of the save there (a whole number from 1), and `at` is the time it was saved there. It is appended when it arrives, so it MAY stand after the line of a later save. A reader puts it where its time belongs, before the later ones; of two of one server and one time the higher `n` is the later. All other lines keep their order, whatever their times say |
| `newest` | integer, optional | *(since v4.25.0)* only on a line with `cloud`: the length of this file in bytes before this line, written when no later save stood here and no line of the file ended with CR LF. Where the line still begins at exactly that byte, everything before it is older, and a reader that finds it last in its tail need not read further back. After histories of two computers were joined the number no longer fits; then, and when it is absent, a reader reads on. It never says more than that, and no other use may be made of it |
| `rejections` | array of strings | notes about what the sanitiser changed or dropped |
| `tasks` | array, optional | *(since v4.18.0)* the task reports this save carries: `[{id, state, pr?, note?}]`, at most 20; `state` is `in-progress`, `in-review`, `blocked` or `released`, and since v4.22.0 `done` (§7d). Since v4.20.0 also review results, `{id, review, of?, commit?, pr?, note?}` (§7d). Absent when the save reported none |
| `kind` | string, optional | *(since v4.18.0)* `"spec"` marks a line that records a **Spec save** (§7c), not a handoff: `{at, scope, machine, harness, model, curator?, kind: "spec", version, changed: [task ids], headline, bytes, plan?}`. A reader of handoffs MUST skip it (it is never a scope's newest save or headline); a save history MAY show it |
| `plan` | object, optional | *(since v4.20.0)* only on a `kind: "spec"` line: what the plan's tasks became, so the board can be drawn for an earlier time (§7c) |

**`rejections` is a persisted name that means *notes*.** It is kept because every line ever written
carries it, and a rename would force every reader to accept both names forever. Most entries in it
are not rejections at all — only the words *dropped*, *omitted*, *truncated*, *rejected* and *lost*
describe an actual loss of content.

**The journal is best-effort.** A failed append never fails the save: the handoff is already on
disk, and a missing index line is a cosmetic loss. A reader must therefore tolerate a `current.md`
with no journal line, and a journal with lines whose `current.md` has since been overwritten.

A malformed line is **skipped**, never fatal. Readers read a bounded tail of the file rather than
the whole thing. Only when the newest line of that tail carries `cloud` may a later save stand before the tail: a reader
that wants the newest one then reads further back, unless `newest` answers it.

---

<a id="6b-previousmd--one-kept-copy-of-another-tools-handoff-v3740"></a>

## 6b. `previous.md` — one kept copy of the handoff before this one (v3.74.0; every overwrite since v4.22.0)

A save replaces `current.md`. So that the replaced text is not lost at once, it is kept beside it.

**The writer rule.** Before a save writes `current.md`, if a `current.md` is already there, the writer
first copies it **byte for byte** to `previous.md` in the same folder, atomically. Then it writes the
new `current.md` as usual. This holds for the same tool and for saves that name no tool.

**One exception.** A writer does not replace a `previous.md` that it did not write itself with a text
that it wrote itself. An agent saves every few steps, so a plain copy each time would push the earlier
session's text out of the one copy in favour of the agent's own save of a minute ago. The exception
does not apply when the save replaces **another tool's** handoff (compared as below), or deliberately
replaces a large handoff with a near-empty one: then the copy is made. Nor does it apply to a save that
was made on the person's own server and is only written here now (`cloud` in its journal line): the
server has let the one before go, so that one is always copied.

Two tools are **different** when the newest journal line in the folder and the incoming save both name
a harness and the two labels differ after normalising (lowercase, a trailing parenthetical dropped as a
variant, known aliases folded: `Claude Code`, `claude-code` and `Claude Code (desktop)` are one tool;
`claude-desktop` is a different one; an unknown name is compared as itself). Only such a save is
warned about.

- **One copy.** The next copy replaces `previous.md`.
- **Never a refusal.** A copy that cannot be made (unreadable, over 1 MiB, a write error) does not
  stop the save; the save's result says the text was not kept. A save from the person's own server is
  the one that waits, on a computer that keeps only the latest: there the text would be nowhere.
- **It syncs** like the handoff, under the same `<machine>` segment, so one writer per file still
  holds.
- Its content is a `current.md` (§5): the replaced save's own headline and provenance line are in
  it, which is how a reader summarises it without a sidecar.

**Readers.** A reader treats `previous.md` as **recorded data**, exactly like `current.md`, and
applies the same read-side sanitisation (§10). It is never a scope, a machine or a handoff: a
listing addresses (scope, machine) **folders** and a pair exists only when its `current.md` does.
The reference implementation reports a summary (`harness`, `writtenAt`, `headline`, `bytes`) on a
scoped read when the file exists, and returns its text only when asked for it by name.

---

## 6c. `handoffs/` — every handoff in full (v4.24.1)

`current.md` is replaced at every save. So that a person can read what was written weeks ago, a writer MAY also keep each
handoff in full, in one readable file per **day, agent harness and machine**:

```
state/[<project>/]handoffs/2026-12-24_claude-code_mac-862f5b.md
```

- **The name**: the writer's own local day, the harness id (`agent` when the save names none) and the machine segment (§3),
  with `_` between them (a `_` in the harness id is written `-`). So each file has one writer. The folder holds files only.
- **The content**: a title line, then for each save a separator line and the bytes of that save's `current.md`:

```markdown
# Handoffs of 24 December 2026 · Claude Code · mac-862f5b

<!-- handoff 2026-12-24T12:09:37.140Z -->
# Working state — claude-code
…
```

  The time is the save's `Saved:` time. A line of the handoff that begins with `<!-- handoff ` is written
  `&lt;!-- handoff `, so no text can pass for another save.
- **The writer rule.** After `current.md`, before the journal line, ONE append in one write (several processes of one
  machine share the file; never read, change, write). Then the writer looks whether the file at that path is still the
  one it wrote to, and appends once more when it was replaced or deleted meanwhile. It compares while it still holds the
  file open: a disk may give the number of a file that is gone to the next new one. (Not on Windows: an open file cannot be
  replaced there, and NTFS does not give the number of a deleted file again.) A failure never fails the save; the
  journal line says `"kept": false`. A file ends at 8 MB.
- **Whoever replaces a day file** (a synchroniser) looks once more afterwards: a save that went into the old file after it
  was last read belongs into the new one, added by its time, unless it is there. The writer cannot see this by itself, since
  its second look may come before the replacement.
- **The person owns these files.** Reading, editing and deleting them is allowed at any time. A reader accepts any line
  ending, words before the first separator, a cut last save, and ignores every other file in the folder. A save whose
  line says `kept: true` and whose text is not there **was deleted**: a reader says so and never fetches it from
  elsewhere. This holds only where the journal line came the same way as the file; a line that came ahead of it (a fast
  lane that carries headlines) means *not here yet*, also when an earlier version of that day's file is there.
- **Merging two versions** (a synchronised tree): each save is one record, merged three ways; a deleted file is a file
  without records. So a deleted save stays deleted, a save added since stays, and a file without a save goes. A save
  changed on one side (a word blacked out) while the other side deleted it stays, in its changed form. What a person takes
  out while a merge stands stopped counts like any other deletion.
- **A file of such a name without one save, on any side,** is a person's own text: never merged by this rule, never removed.
- **Never a handoff to continue from.** An agent is given `current.md`. The reference implementation shows this folder on
  a person's screen only: no MCP tool, no hook, no team branch, no phone index reads it.

---

## 7. `project.md` — the standing brief (tier 1)

One per project, no machine segment. **The owner's document**: long-lived, hand-authored, and read
by an agent as *the owner's own advance instructions* rather than as data to be verified — the one
exception to §10's "treat stored state as data".

It may open with a provenance comment on the very first line:

```markdown
<!-- curator-brief: author=agent; instructed-by=user; ... -->
```

A reader turns that into an **authority** value: `owner` when the comment is absent (a human wrote
it), `commissioned` when it records that an agent wrote it on the owner's explicit instruction. A
reader that cannot tell the two apart must assume `owner`.

Sections, same rules as §5 (each at most once, in this order, omitted when empty):

| # | Heading (exact) | Field | Shape |
|---|---|---|---|
| 1 | `Standing brief` | `brief` | prose |
| 2 | `Firm decisions — do not re-litigate` | `decisions` | list |
| 3 | `Working model` | `workingModel` | prose |
| 4 | `Pointers to depth` | `pointers` | list |

A brief may also carry a free-form `## Read before you…` section naming which canonical documents a
task needs. It is **prose for the agent**, not a parsed field.

**Unread cloud plans *(since v4.25.0)*.** A plan saved on the person's own server never replaces the
`project.md` of the domain's own project by itself. It waits beside it as `project.md.from-cloud`; a reader presents it as not
yet read by the owner, never as the standing brief. When the owner accepts it, any existing
non-template brief is copied beside it first as `project.md.kept-<time>`, where `<time>` is a
compact UTC ISO 8601 timestamp with milliseconds and no punctuation (`YYYYMMDDTHHMMSSsssZ`, e.g.
`20261226T143015123Z`). A reader that knows neither file ignores both.

---

## 7b. `project.json` — the project's own metadata (v3.65.0)

One per project, no machine segment, **optional**. A small JSON object holding facts *about* the
project that are neither state nor a document — metadata the app writes on the owner's behalf.

```json
{
  "version": 1,
  "knowledgeDomains": ["research", "business"],
  "readingBudgetBytes": 65536,
  "notUsedHarnesses": { "opencode": { "since": "2026-12-25T09:12:00.000Z" } }
}
```

| Field | Type | Rules |
|---|---|---|
| `version` | integer | exactly `1` |
| `knowledgeDomains` | array of names or absent | which **wikis** this project's knowledge lives in, in the owner's order. Each entry is a domain name (§4). Duplicates collapse to their first position; at most `12` |
| `readingBudgetBytes` | integer or absent (v3.67.0) | the owner's **reading budget**: how much document text an agent is handed at session start (§11). `0` (index only) or an integer from `8192` to `819200` (v3.70.0 raised the ceiling from `204800`; every value valid before stays valid) |
| `formerNames` | array of names or absent (v4.20.0) | the names this project had before it was **renamed**, oldest first, at most `12`. A rename moves `state/<old>/` to `state/<new>/` and adds `<old>` here |
| `notUsedHarnesses` | object or absent (v4.24.1) | the agent harnesses this project **does not use**, on all the owner's computers: harness id (`a-z`, `0-9`, `-`; at most 40 characters) → `{ "since": <ISO time of the press> }`; at most `40` entries. An entry of another shape is ignored |

**A former name is only a pointer.** A reader that is asked for a project nobody has may open the
one project of that domain that lists the name; an existing project of that name always wins (a
folder with a `project.md` is a project). A name two projects list belongs to neither. After a sync,
`<scope>/<machine>/` folders another computer saved under the old name may be moved into the renamed
project; a writer that does so never drops one of two journals that went apart (the reference
implementation keeps the second as the scope `<scope>-from-<old>`).

**A harness that is not used is a wish about screens, never a permission.** A reader may leave such an
agent out of its lists and pictures; it must not hide an agent that plans or has an open task, must
keep every file of it, and must never refuse it a save, a read or a report. To the agent that plans,
the reference implementation lists it with the role `excluded`. A save newer than `since` does not
bring it back; only the owner does, by removing the entry. **Two computers' changes are merged entry
by entry:** what one side changed stands; changed on both, a missing entry (used) wins, and of two
times the later. (Versions 4.20.0 to 4.24.0 keep the field but take the other side's whole value when
both sides changed it.)

**The reading budget is a second, independent field.** A reader must parse it whether or not
`knowledgeDomains` is present — a file holding only `readingBudgetBytes` carries a budget. Absent
means *not set*: the bootstrap default of §9 applies and the project is **unplanned** (§11). A value
out of range or not an integer reads as not set, with the defect named (the reference
implementation returns `readingBudgetError`); it never refuses the read. The reference
implementation reports `readingBudgetBytes` (`null` when not set) and `readingBudgetDefaulted`
beside `knowledgeDomains` on every read of the project.

**Absent is a value, and it is not an empty list.** A reader with no file — or with a file this
reader cannot parse — reports the **containing domain** as the list *and* reports that it was
defaulted. Those are two fields, and a reader that returns only the list cannot tell "the owner
chose exactly this domain" from "nobody has chosen". The reference implementation names them
`knowledgeDomains` and `knowledgeDomainsDefaulted`, and carries both on every read of the project
(§11) rather than only on a detail read.

The containing domain is **not** forced into a chosen list: a project may point only at other
domains, and a `shared-*` read-only mirror is a legitimate entry — reading a mirror's wiki is what a
mirror is for.

**A malformed file never refuses a read.** It reads as the default with the defect *named* (the
reference implementation returns a `metaError` string), for the same reason a malformed
`foundations/manifest.json` reads as `present: false` with `manifestError`: a hand-editable file
that syncs must not be able to take a project's whole bootstrap down with it.

**Who writes it.** The owner, through the app — this file is metadata *about* the project, so it is
not tier 2/3 state and the single-writer rule ("one writer per file, with provenance that matches")
is satisfied by the app being that one writer. **An agent does not write it**: choosing where a
project's knowledge lives, and how much an agent reads at the start, are the owner's decisions, so
neither a handoff save nor the CLI's save touches this file.

**A writer must merge, not replace.** Read the file, change the one field, write it back — a field a
later version adds must survive a write by an earlier one. A file that cannot be read and holds a `team` or a
`started` record, that is not saved as UTF-8, or that does not open just now, is not replaced: the write is refused. A file left holding nothing but
`version` should be removed rather than kept as a stub.

---

## 7c. Orchestration (v4.18.0): `project.json` `orchestration` and `SPEC.md`

**`project.json` gains `orchestration`** (§7b's file; written ONLY by the app, on the owner's press
in Setup — no MCP tool and no CLI command writes it):

```json
"orchestration": {
  "v": 1, "on": true,
  "orchestrator": { "scope": "claude-code", "machine": "macbook-pro-862f5b" },
  "excluded": [ { "scope": "cursor", "machine": "macbook-pro-862f5b" } ],
  "since": "2026-12-14T09:12:00Z", "by": "macbook-pro-862f5b", "version": 3
}
```

`version` is the record's compare-and-swap counter (absent record = 0). An **agent** is
`<scope>/<machine>`, the two segments its state lives under; workers are implicit (every agent with
a save, minus the orchestrator, minus `excluded`). Turning it off sets `on: false` and keeps the
rest. A reader that cannot parse `project.json`, or the record, reads orchestration as **off** —
a role is never guessed. A `SPEC.md` alone never turns it on: until `project.json` arrives on a
computer (it travels by Backup) that computer reads **off**. When the Spec names another orchestrator
than the record, `project.json` wins and the disagreement is a warning.

**`project.json` may also hold `started` (v4.26.0)**, beside `orchestration`: the record that a person
pressed "Yes, start" on a list an agent proposed. Written ONLY by the app, on that press and on its
Undo; no MCP tool and no CLI command writes it. It travels by Backup, never by the fast lane.

```json
"started": {
  "v": 1, "version": 1, "state": "on",
  "hash": "<sha256 of the list>", "by": "macbook-pro-862f5b", "at": "2026-12-28T20:00:00.000Z",
  "run": "a1b2c3d4e5f6", "list": { "brain": "yoga-studio", "project": "yoga-booking", "plans": "claude-code" }
}
```

(`list` is shortened here; it holds the whole list.) `hash` is the sha256, in hex, of the list as JSON
without spaces, its keys sorted at every level, in UTF-8. `state` is `on`, `off` (after Undo; without
`list`) or `conflict` (`{ v, version, state, of: [ { hash, by, at, state } ] }`, at most 4 entries; made
only by a merge). **In force** means `on`, a list this version reads, the hash of exactly that list, and a
`by` that is a computer's folder name. Anything else is not in force, and nothing is guessed from it.

- While it is in force, each agent harness the list names counts as an agent of the project before its
  first save, as `<harness>/<by>` and as nothing else: not a bare name, not another computer, not a
  place in the cloud. In a Team project (§7e) it names nobody.
- **Merging two computers' records** does not ask which side is one's own. A missing key never deletes a
  record; a record that cannot be read loses to one that can; a later format (`v`) is kept whole; the
  higher `version` wins. Two different records of the same version become a `conflict` of that version,
  except two `off`, of which the later stays. When one side's record is taken and both sides changed
  `orchestration`, its higher `version` stays, on a tie the one beside the record.
- With a `conflict`, orchestration reads **off** until a record with a higher version arrives (Undo on one
  of the two computers).
- Versions 4.24 and 4.25 keep the key and do not know this rule: merging two different records, they keep
  the other side's.

**`SPEC.md`** lives in the orchestrator's own `<scope>/<machine>/` folder, beside its `current.md`,
and has ONE writer: the orchestrator, through `save_spec`. At most 64 KiB and 200 task lines,
measured without the `merged` line below; with it a file is at most 64 KiB + 4,096 bytes, which every
reader since v4.18.0 takes whole.

```markdown
---
curator-spec: 1
project: curator
version: 14
orchestrator: claude-code/macbook-pro-862f5b
agents: claude-code/macbook-pro-862f5b, codex/macbook-pro-862f5b
saved: 2026-12-14T09:40:00Z
---
# Spec: Fast ticket search

## Goal
…
## Decisions
…
## Tasks
- [x] T-001 Search index migration | status: merged | by: codex/macbook-pro-862f5b | pr: #409
- [ ] T-004 Results page | status: in-progress | by: codex/macbook-pro-862f5b | needs: T-001
## Changelog
…
```

The front matter is written by the server (`version`, `saved`, `orchestrator`, `agents`, and since
v4.26.0 optionally `merged: T-001=<ISO 8601 UTC>, T-002=…`, when each merged task was merged; the
oldest times are left out when they do not fit, and an older writer drops the line); a
higher `curator-spec` reads as written by a newer version and is never written over. A task line is
`^- \[( |x)\] (T-\d{3,}) (.+?)(?: \| (.*))?$` with ` | `-separated `key: value` pairs; known keys
`status` (`todo`, `in-progress`, `in-review`, `merged`, `blocked`, `canceled`), `by` and `review`
(`<scope>/<machine>` or `-`), `pr`, `needs` (ids), `merge` (`you`), `note` (≤ 200 chars); unknown
keys are kept and ignored. A line that cannot be read is a **warning**, never dropped; an indented
line under a task is its note; a duplicate id is a warning (the first wins); the checkbox is
derived (status wins). Task ids are never deleted or reused: a task is canceled.

**The plan at an earlier time (v4.20.0).** `SPEC.md` is overwritten, so the journal line of a Spec
save also carries `plan`:

```json
"plan": {"of": 12, "tasks": [
  {"id": "T-004", "title": "Results page", "state": "merged", "by": "codex/macbook-pro-862f5b", "review": "claude-code/macbook-pro-862f5b", "pr": "#415"},
  {"id": "T-009", "gone": true}
], "goal": "Search 40,000 tickets in under 200 ms."}
```

`of` is the number of readable task lines of that version. `tasks` holds every task in `changed`,
and every other whose record differs from what **this** journal already says: the first line with `plan` therefore holds the whole
plan, and later lines hold what changed. `id`, `title` (≤ 200 chars) and `state` (§7c's `status`) are
always there; `by`, `review` and `pr` only when the line has them. `gone` marks a task that version no
longer lists readably. Notes are not copied. A writer keeps `plan` within 6 KiB, the changed tasks
first, because a listing reads only the last 16 KiB of a journal to find the newest handoff; the next
Spec saves write what did not fit. To read the plan of a time, take the highest `version` saved by then
and fold that journal's Spec lines in order. An id in `changed` that the line's `plan` does not hold is
**not known** from there on (an older writer, or the cap) until a later line says it. The plan is whole
only when exactly `of` tasks are known and none is not known; a reader MUST say so when it is not, and
never show the older state as if it still stood.

`goal` is the Goal section of that version as plain text: one line, Markdown marks taken off, at most
600 characters, cut at a word; `goalCut: true` says that it is only the beginning. It is written when it
differs from what this journal already says (so also by the first line with `plan`), after the tasks and
within the same 6 KiB. `goal: null` means that the goal changed and had no room: it is **not known** from
there on, until a later line writes it. A line without `plan` (an older writer) makes it not known too. A
`plan` without `goal` leaves it as it was. Readers that do not know `goal` ignore it. What one save
changed on a task follows from the records: compare only two versions that follow each other, over all
journals of the project, and tell nothing where the earlier record is not known.

## 7d. Task reports on a save (v4.18.0)

A save may carry the tasks it reports on (`save_working_state` `tasks`). They are rendered in
`current.md` as a `## Tasks` section (one bullet per task, `T-004 · in-review · #415 · note`),
placed before `## Foundations read`, and recorded in the journal line's `tasks` array (§6). No new
file. A save with no tasks writes neither, so every other handoff keeps its bytes. A task's state
on screen is decided by one rule over the Spec and these reports (Merged and Canceled only from
the Spec; otherwise the ASSIGNEE's newest report newer than the Spec; another agent's report never
moves a task). `Foundations read` may also list `SPEC.md · <sha256>`, the Spec the session read.

**Done (v4.22.0).** A worker may report `done`: finished. A writer MUST write `state: in-review`
beside `done: true` (`{"id": "T-004", "state": "in-review", "done": true, "note": "…"}`), so a reader
that does not know `done` shows In review and never In progress. A reader that knows it shows the task
as finished: **Done** when it names no pull request and no review is asked (or the named reviewer
approved), otherwise In review. The plan keeps its own states; a plan saved after the report decides
again. `reports.json` (§7f) carries the same two fields.

**The result of a review (v4.20.0).** The agent the plan names as a task's `review` reports on its own
save: `{"id": "T-004", "review": "approved", "commit": "1a2b3c4", "pr": "#415", "of": "2026-12-16T11:02:09.120Z", "note": "…"}`.
`review` is `approved` or `changes-requested`; `commit` (7 to 40 hex characters) is the commit it was
read at, when known; `of` is written by the store: the `at` of the assignee's newest report on that
task at or before the time the reviewer says it read (the written time of the assignee's handoff it was
given), or `null` when there was none. A reviewer that does not say what it read is stamped with the assignee's newest report known at the save. The line's
`at` is the time of the review. An entry without `state` moves no task; a reader that does not know
`review` skips it (one with a `state` as well is read as that agent's report, which moves no task either).

A reader counts a result **only** from the agent the plan now names in `review`, and never when that is
also the task's `by`. The newest one stands. It is **outdated**, and MUST NOT be shown as covering the
task, when the assignee's newest report has another `at` than `of` (compared with each other, so two
computers' clocks never meet), when `of` is missing, when the task's pull request is another one, or
when the task is not in review or merged; never when the task is merged, canceled or given back
(`released`). A commit pushed without a report is not in these files: a
reader that knows the pull request's newest commit compares it with `commit`. How a Team project
exchanges results is in §7f.

## 7e. Team projects (v4.19.0)

Several people work on one project, each with their own copy of it. Only what this section names is
ever exchanged; no handoff, journal, brief, document or wiki page is. A folder without a `team` key
is written and read exactly as before.

**`project.json` gains `team`** (§7b's file; written ONLY by the app, on a person's press):

```json
"team": {
  "v": 1, "repo": "acme-demo/search-team", "key": "u100-7f3c9a21", "role": "owner", "name": "ticket-search",
  "me": { "id": 100, "login": "ana-demo", "name": "Ana Kos" }, "share": { "handoffs": true }, "joinedAt": "…",
  "orchestrator": { "person": 100, "agent": "claude-code", "since": 1 }, "previous": [ { "person": 100, "since": 0 } ],
  "next": { "person": 200, "offer": 8 }, "removed": [ { "person": 300, "until": { "<computer>": "<commit>" }, "at": "…" } ],
  "version": 8
}
```

A **person** is a GitHub account number. `key` starts with the number of the person who started the
project, so `role` is `owner` exactly when `me.id` is that number. `orchestrator`, `previous`, `next`
and `removed` exist only for the owner. `version` is the compare-and-swap counter and never goes
down, also not when something is undone. `since` is the version at which that person's turn to plan
began. `next` is an open offer to plan; it takes effect when that person accepts offer number
`next.offer`, and a member's record keeps their answer as `orchestrates: { "offer", "answer" }`.
`leftAt` (a member) or `stopped` (the owner) ends it here: the project is then an ordinary one.
When a sync joins two computers on which the same person changed `team`, the result is a new version
(the higher one plus 1) in which a removal, a stop and a leave of either side stand; `combined`
(`{ "version", "removed", "stopped", "plannerBack", "requestGone", "restarted" }`) says what was
settled, counts only while its `version` is the record's, and is never sent to the team.
A `team` with a higher `v` reads as *written by a newer version* and is never rewritten; one that
cannot be read reads as off.

**`team-answers.<machine>.jsonl`**, beside `project.json`: this person's own answers, appended by
the app on that computer, one file per computer. It is a record file: two computers' additions both
survive a sync.

```json
{"task":"T-009","kind":"build","answer":"accepted","text":"<sha256>","agent":"codex/thinkpad-862f5b","at":"…","key":"u100-7f3c9a21"}
```

`kind` is `build` or `review`; `answer` is `accepted`, `declined` or `given-back`; the newest per
task and kind counts. `text` is the SHA-256 of the JSON array
`["curator-team-offer", 1, key, task, "build", person, offer, title, note, goal]`, and for a review
`["curator-team-offer", 2, key, task, "review", person, offer, title, note, goal, pr]` (`pr` is `""` when
there is none): exactly what the person read. Title, note and goal are the CLEANED text: before it is shown, hashed or handed to an agent,
a reader takes out characters nobody can see (Unicode's default-ignorable ones, C1 controls, direction
controls), except a joiner after a letter or an emoji, the emoji look marker after an emoji and the
flags of England, Scotland and Wales; more than two empty lines or forty spaces in a row are cut; a
protocol marker, a URL scheme and a line-initial `#` are escaped as in §10. A writer sends the same
cleaned text. When any of it changes, the answer covers it no longer. A line
`{"kind":"computer","repo","id","at"}` says which number stands for this computer in that repository.

**`SPEC.md` in a Team project says `curator-spec: 2`**, so a reader that knows only format 1 shows it
as written by a newer version and does not write over it. `by` and `review` also take a person:
`@login`, or `@#200` (the account number). Four more front-matter lines, all written by the server:
`team` (the record's version it was saved under; one from before the present orchestrator's `since`
is not the plan), `people` (`login=number`, so a renamed login never moves a task), `offers`
(`T-009=12`: the version that gave the task to its person; `T-009r` for a review) and `earlier`
(`T-009=300`: who had the task before, whose short handoff may therefore be shown). After the Team
project is stopped the next save writes format 1 again.

**`task-T-009.md`**, in the agent's own `<scope>/<machine>/` folder: the short handoff that agent
wrote **for the team** (`save_working_state` `tasks[].handoff`, at most 4,000 characters; trimmed and
said, never refused). Front matter `curator-task-handoff: 1`, `task`, `saved`, `agent`. It is written
only in a Team project and is never part of `current.md` or the journal.

**What is sent** is composed field by field, never copied: an agent is its harness name plus the
computer's number (`codex@1a2b3c4d`), never its scope or machine name; machine names, install ids
and folder paths inside the team's texts are replaced. Received copies live in the app's user-data
folder, never under `domains/`. Who wrote a copy is decided by the branch it came from, never by a
field in it.

## 7f. The team's branch on GitHub (v4.19.0)

What a Team project's files look like on the wire. A writer or reader that is not The Curator must
follow this section and §7e together; The Curator refuses anything else.

**Where.** The Team project's repository is a private GitHub repository (the one a Shared Brain uses).
Each computer of each person owns exactly one branch, `refs/heads/curator-team/u<account number>/<computer>`:
`<account number>` is the GitHub account's numeric id (not its login), `<computer>` is 8 lowercase hex
characters, never `00000000`. Only that computer writes it, with that person's token, as a complete
commit (a full tree each time, never a diff), never forced. The repository's main branch is not read or
written, except a first README file in an empty repository (GitHub accepts no direct write there).

**The closed list of paths.** A branch may hold only these. Any other path, any link or submodule, any
file that is not plain UTF-8 text refuses the whole copy:

| Path | Whose branch | Content | Limit |
|---|---|---|---|
| `format.json` | every | `{ "v": 1, "app": "4.19.0" or null }`. A reader that sees a `v` above 1 shows the copy as written by a newer version and uses nothing from it | 64 KiB |
| `member.json` | every | `{ "name": text or null, "computer": { "id": "<8 hex>", "name": text or null } }`. Names are one line, at most 40 characters, no control or direction characters | 64 KiB |
| `projects/<key>/team.json` | the owner's | `{ "v": 1, "key", "name", "version", "orchestrator": { "person", "agent", "since" }, "previous": [ { "person", "since" } ], "next": { "person", "offer" } or null, "removed": [ { "person", "until": { "<computer>": "<commit>" }, "at" } ], "stopped": time or null }`. `key` must equal the folder's, so a record cannot be moved to another project; it is read only from a branch of the person `key` starts with | 64 KiB |
| `projects/<key>/me.json` | every | `{ "joinedAt", "leftAt", "share": { "handoffs": bool }, "agents": [ { "id", "label", "lastSaved" } ], "orchestrates": offer, "orchestratesAgent", "declined": offer }`. `lastSaved` is rounded down to ten minutes; `agents` is empty once the person has left | 64 KiB |
| `projects/<key>/SPEC.md` | the computer where the planning agent runs | The Tasks (`curator-spec: 2`), agents written `<harness>@<computer>` with no scope or machine name | 64 KiB |
| `projects/<key>/answers.jsonl` | every | One line per `(task, kind)`, the newest: `{ "task", "kind", "answer", "text", "agent", "at" }`, `text` the §7e hash, `agent` `<harness>@<computer>` for an acceptance | 64 KiB |
| `projects/<key>/reports.json` | every | An array of `{ "task", "agent", "state", "pr", "note", "at" }` for the tasks that computer's agents have. `state` is `in-progress`, `in-review`, `blocked` or `released` (a finished task is `in-review` with `done: true`, §7d); `pr` is `#n` or `https://github.com/<owner>/<repo>/pull/<n>`; `note` at most 200 characters. Since v4.20.0 also results of reviews, after the reports (below) | 64 KiB |
| `projects/<key>/tasks/T-<id>.md` | every, only with `share.handoffs` | The short handoff: `curator-task-handoff: 1`, `task`, `saved`, `agent` in front matter, then the text | 8 KiB |

**The result of a review (v4.20.0).** `reports.json` may also hold entries of exactly
`{ "task", "agent", "review", "commit", "about", "at" }`, written for the reviews that computer's agents have:
`review` is `approved` or `changes-requested`, `commit` 7 to 40 hex characters or `null`, `at` the time of the
review. They have no `state`, so a reader that does not know them (v4.19.0) steps over them; the reviewer's note
and the pull request are never in them. `about` says what was reviewed: the SHA-256 of the JSON array
`["curator-team-review", 1, key, task, reported, pr]`, where `reported` is the `at` (as it is in `reports.json`) of
the report of the agent that has the task that the reviewer read, `""` when it had not reported, and `pr` the pull
request as `#n` or `""`. `null`: the sender could not tell.

A reader MUST count an entry only when the branch was confirmed (below), the Tasks name that person, or that very
agent, as the task's `review`, a named person accepted the review with that agent no later than `at`, and the
person is not the one who builds (an orchestrator's own two agents may build and review). It is **outdated** unless
`about` equals the value the reader works out from the newest report it holds itself, the task is in review or
merged, and, while in review, the acceptance covers what is asked now; never when the task is merged, canceled
or given back. No two computers' clocks are compared. It
moves no task and accepts nothing.

A branch holds at most 200 files and 2 MiB. A reader refuses a copy that breaks a limit before it
fetches a file, checks each file against its own git hash, and refuses JSON nested deeper than 8.

**Who wrote it is where it was stored.** The author of a file is the branch it came from (`u<account>`),
never a field inside it, and a branch counts only when GitHub's own record names the account in the
branch's name as the pusher of exactly that commit: `GET /repos/{owner}/{repo}/activity?ref=<ref>`, the
newest entry, activity type `push`, `force_push` or `branch_creation` (a merge confirms nobody). Until
then the last copy that was confirmed stays in use, however long it takes. A different account is
"held"; anything else (no entry yet, no account, another commit) is "waiting". A copy is hostile input:
its text is cleaned as in §7e, bounded and labelled with whose it is, and a task becomes an agent's work
only through an answer in that person's OWN state folder (§7e), never because a branch says so.

**Ending.** A person who left writes `me.json` with `leftAt` and no agents, and no Tasks. If they also
chose to delete what they sent, or the owner stopped the project, the branch holds only `format.json`,
`member.json`, `me.json` and (the owner) `team.json`; "delete" also starts the branch again from an empty
history. A removed person is read only at the commit of each of their branches named in the owner's
`removed[].until`; nothing newer from them is used.

## 7g. `workers.json` — open workers and plan figures (v4.26.0)

Optional, per `(project, scope, machine)`:

```
domains/<domain>/state/[<project>/]<scope>/<machine>/workers.json
```

It sits beside `current.md` and is written only when `current.md` already exists. One writer per file:
this computer's own `<scope>/<machine>`, serialised across processes on the same computer with a lock
file under the user-data folder (never inside `domains/`) and replaced atomically.

```json
{
  "v": 1,
  "saved": "2026-12-29T10:00:00.000Z",
  "workers": [
    {
      "id": "w-1",
      "harness": "antigravity",
      "model": "gemini-4-neon-medium",
      "where": "here",
      "task": "T-004",
      "started": "2026-12-29T09:25:00.000Z",
      "heard": "2026-12-29T09:50:00.000Z"
    }
  ],
  "plans": [
    {
      "harness": "claude-code",
      "plan": "Max",
      "five_hour_left": 72,
      "week_left": 64,
      "read_at": "2026-12-29T10:00:00.000Z"
    }
  ],
  "room": { "cores": 10, "memGB": 32, "load": 2.4, "memFreeGB": 12.5, "platform": "darwin", "loadSource": "loadavg", "at": "2026-12-29T10:00:00.000Z" }
}
```

### Fields

- **Root:** `v` (integer `1`; a higher `v` reads as written by a newer Curator and is never overwritten),
  `saved` (ISO 8601 UTC timestamp), `workers` (array), `plans` (array), and optional `room` (object).
  A damaged or oversize file is copied once to `workers.json.unreadable` before a fresh file is written.
- **`workers[]`** (incoming `state` is `sent`, `started`, `working`, `finished`, `failed` or `stopped`):
  - `id`: required, `^[a-z0-9][a-z0-9._-]{0,39}$` (lowercased, 1 to 40 characters).
  - `harness`: optional, normalised known harness id or cleaned label (at most 40 characters).
  - `model`: optional, a **model id of 1 to 64 characters** using only `A-Z a-z 0-9 . _ : / @ - [ ]`,
    starting with a letter or digit (`^[A-Za-z0-9][A-Za-z0-9._:/@\[\]-]{0,63}$`), else dropped.
  - `where`: optional, `"here"`, `"cloud"`, or a cleaned computer name (at most 40 characters); incoming
    `sent` defaults `where` to `"cloud"` when omitted.
  - `task`: optional, a task id matching `T-001` (`^T-\d{3,}$`).
  - `link`: optional, closed allow-list only (`https://claude.ai/code/session_<alphanumeric>`, query and
    fragment stripped, no userinfo, no port, no backslash), else dropped.
  - `pass`: optional boolean (`true` when sent out on the owner's request to take it to the cloud,
    `false` once asked back), else dropped.
  - `sent`, `taken`: optional ISO 8601 timestamps (`sent` = handed over at, set by incoming `sent`;
    `taken` = first `started` or `working` update after `sent`, dropped if `sent` is absent).
  - `asks`: optional ISO 8601 timestamp: since when this cloud task waits for the owner's answer. Set by an
    entry with `asks: true` (a repeat does not move it); removed by `asks: false`, an end, a new `sent`,
    or a `where` other than `cloud`.
  - `started`, `heard`: ISO 8601 timestamps (`heard` is never before `started`; incoming `at` is accepted
    only within 7 days past and 5 minutes future, else replaced with the call time). A `working` update
    within 5 minutes of `heard` with no field changes writes nothing (except recording `taken` when
    `sent` is set and `taken` is not).
  - `ended`: optional `{ "at": <ISO 8601>, "how": "finished" | "failed" | "stopped" }`. Reporting
    `sent` or `started` for an ended `id` begins a new line. `ended.reported` (ISO 8601, optional) is the time of
    the call that told the end, written only when that is more than 60 seconds after `at`.
- **`plans[]`** (keyed by `(harness, plan)`):
  - `harness`: required known harness id.
  - `plan`: optional label (at most 40 characters).
  - `five_hour_left`, `week_left`: optional integers `0` to `100` (at least one is required).
  - `five_hour_reset`, `week_reset`: optional ISO 8601 timestamps in the future, at most 6 hours
    (`five_hour_reset`) or 8 days (`week_reset`) after `read_at`.
  - `read_at`: ISO 8601 timestamp (defaults to call time; at most 7 days past, never in the future).
- **`room`** (optional, sampled by the writer on this computer): `cores` (integer 1–4096), `memGB`
  (positive number), `at` (ISO 8601), plus optional `load`, `memFreeGB`, `platform` (`darwin`, `win32`,
  `linux`) and `loadSource` (`loadavg`, `cpus`).

### Limits and when lines vanish

- **Caps:** at most **32 KiB** per file, **40** workers and **6** plans in the file, and **20** workers
  and **6** plans per `save_working_state` call. Over the worker cap or 32 KiB, ended workers are
  dropped first (oldest end first), then the oldest open workers without news; over the plan cap,
  oldest `read_at` first.
- **When lines vanish:**
  - Ended workers vanish after **24 hours** (from `ended.at`).
  - Open workers without news vanish from Home after **24 hours**, and from the file and the leading
    agent's next session (`get_project_context` `workers`) after **7 days**.
  - Plan figures: `five_hour_left` vanishes after **5 hours** (grey after 1 hour, cleared once
    `five_hour_reset` passes); `week_left` vanishes after **7 days** (grey after 1 hour, cleared once
    `week_reset` passes).
  - `room` is fresh for **10 minutes**, aged (grey) up to **2 hours**, and stale after **2 hours**.

Every field is re-validated on read. `workers.json` travels in the owner's Backup and fast lane (folder
and lane copies are compared by `saved`), never in a Team branch, never in the phone copy, and never to
another agent or a worker. A leading agent's own `get_project_context` receives at most **10** open
workers from its own scope across computers, with no `link` and no `plans`.

## 8. `foundations/` — canonical documents (tier 0)

Documents that must be read **word for word**: an architecture note, an ADR set, conventions, a
roadmap. Unlike the wiki, which digests and accumulates, this tier stores the document itself and
**replaces it whole**.

```
foundations/
  manifest.json
  architecture.md
  decisions.md
```

- **Slug grammar:** `^[a-z0-9][a-z0-9-]{0,63}\.md$`.
- **Documents are stored verbatim.** No heading escaping, no frontmatter injection, no rewriting —
  because `sha256(stored)` must equal `sha256(source)`, and because a mirrored architecture document
  *is* headings.
- **The manifest is written LAST**, whole and atomically. A crash therefore leaves a document with
  no manifest entry (reported as an *orphan file*) and never an entry pointing at a document that
  is not there.

### `manifest.json`

```json
{
  "version": 1,
  "ownership": "repo",
  "repo": {
    "root": "/Users/me/src/lumina",
    "remote": { "owner": "acme", "repo": "lumina", "ref": "main", "path": "docs" },
    "lastRefreshAt": "2026-09-19T09:12:00.000Z",
    "lastRefreshCommit": "9f3c1a…40 hex"
  },
  "budgetBytes": 204800,
  "order": ["architecture", "decisions", "conventions", "roadmap", "api", "guide", "other"],
  "documents": [
    {
      "slug": "architecture.md",
      "role": "architecture",
      "title": "Architecture",
      "source": { "kind": "repo", "path": "docs/architecture.md" },
      "sha256": "…64 hex…",
      "bytes": 18422,
      "updatedAt": "2026-09-19T09:12:00.000Z",
      "commit": "…40 hex…",
      "authoredBy": { "kind": "human" },
      "skeleton": false,
      "readFirst": true
    },
    {
      "slug": "roadmap-2025.md",
      "role": "roadmap",
      "title": "Roadmap 2025",
      "source": { "kind": "repo", "path": "docs/roadmap-2025.md" },
      "sha256": "…64 hex…",
      "bytes": 96210,
      "updatedAt": "2026-09-19T09:12:00.000Z",
      "commit": "…40 hex…",
      "authoredBy": { "kind": "human" },
      "skeleton": false,
      "readFirst": false,
      "hidden": true
    }
  ]
}
```

| Field | Type | Rules |
|---|---|---|
| `version` | integer | `1` here; `2` for the shape in *manifest.json, version 2* below. Anything else: refuse the manifest, do not guess, and never remove it |
| `ownership` | `"repo"` \| `"curator"` \| `null` | **v1 only. Derived in v2.** In v1: `repo` when every document is mirrored from the one source in `repo`, `curator` when every document is kept here |
| `repo.root` | string or `null` | an **advisory** absolute path on the machine that last refreshed. On any other machine it is a hint, never a fact. `null` is ordinary: a mirror created from a GitHub repository (v3.65.0) has never been copied from a folder on any machine |
| `repo.remote` | object or `null` | `{owner, repo, ref, path}` — GitHub coordinates (v3.63.0). `ref` and `path` may be `null`. An unparseable value reads as `null`, which is what `null` has always meant: no mirror recorded |
| `repo.lastRefreshAt` | ISO string or `null` | |
| `repo.lastRefreshCommit` | 40 hex or `null` | the commit the last refresh read |
| `budgetBytes` | positive integer | defaults to the project budget in §9 |
| `order` | array of role names | the **reading order**. Every known role is appended if missing, so the array is total |
| `documents[]` | array | at most `200` entries |

Per document:

| Field | Type | Rules |
|---|---|---|
| `slug` | string | the slug grammar above; unique within the manifest |
| `role` | string | one of `architecture`, `decisions`, `conventions`, `roadmap`, `api`, `guide`, `other` |
| `title` | string | ≤ `120` characters; defaults to the slug without `.md` |
| `source` | object | `{kind: "repo", path}` or `{kind: "curator"}` (v2 adds `group` on a `repo` source). **`kind` must match `ownership`** — v1 only |
| `sha256` | 64 hex | of the **stored bytes**. This is the document's identity |
| `bytes` | non-negative integer | |
| `updatedAt` | ISO string or `null` | |
| `commit` | 40 hex or `null` | the source commit, when known |
| `authoredBy` | object | `{kind: "human"}` / `{kind: "agent", …}` — the provenance a human write must carry |
| `skeleton` | boolean (v3.61.0) | `true` = this document is a **prompt to be filled in**, not a fact. Absent = `false`; any save clears it |
| `readFirst` | boolean (v3.62.0) | `true` = an agent must not start work here without it. Absent = `false` |
| `hidden` | boolean (v3.67.0) | `true` = **not at start**: kept and mirrored, but absent from the session-start index. Absent = `false`. Never `true` together with `readFirst` |

**`readFirst` is tri-state on write**: omitted leaves an existing value alone, and `absent = false`
on a new document.

**Three start states, two flags (v3.67.0).** A document is *read first* (`readFirst: true`), *not
at start* (`hidden: true`), or *on request* (neither). The two flags are **mutually exclusive** and a
writer sets them in **one** manifest write; a file carrying both reads as read first — the
direction that hands an agent more, never less — and the contradiction is disclosed. A writer
should write `hidden` only when it is `true`. Like `readFirst`, `hidden` is the owner's routing, so a
save of the document's text preserves it, an explicit `readFirst: true` clears it, and a mirror
refresh preserves it **by slug**. A reader that predates `hidden` drops it on its next rewrite and
the document reappears at session start: the fail-safe direction.

**Sources are per document (v3.69.0).** Each document records its own source: it is **kept**
(`{kind: "curator"}` — written here, or copied in once, with `copiedFrom` naming the folder's
basename) or **mirrored** (`{kind: "repo", path}`) from a **source group**: one folder, or one GitHub
repository, that documents are copied FROM. One project may hold kept documents and documents from
up to **8** groups (`MAX_SOURCES_PER_PROJECT`) at once. The invariant that protects data is **one
writer per FILE**, not one source per project: a mirrored document's file is written only by a
refresh or an add from its group (the source is the author), a kept document's only by a save, and a
save to a slug whose entry is a mirror is refused. A v1 manifest expresses at most one group (its
`repo`) and one kind of document (its `ownership`); anything more is written as version 2, below.

A group records `root` (a folder on one machine), `remote` (a GitHub repository), or **both** — and
at least one of them, or there is nothing to copy from. A group **born remote**, or one **switched to
remote**, carries `root: null`, which is ordinary and **not** an error. A group can be RE-CHOSEN
(v3.65.1): switching it re-copies its documents' bytes, sets its `remote` and clears its `root`
**in the same write** — a second write would be a second failure point, able to leave a group naming a
stale folder and a fresh repository at once. A switch changes no document's kind:
`ownership` never moves in v1, and a mirrored document stays mirrored in v2. `readFirst` is preserved **by slug** across the
re-copy, for the reason §8 gives: the source owns the bytes, the owner owns the routing. A reader
holding both a `root` and a `remote` for a group prefers the folder when it is reachable on this
machine, and the network otherwise. A group whose last document is removed is removed in the same
write; a removed mirrored document is **not** brought back by a refresh, because a refresh's work
list is the manifest's documents plus files a caller names.

### `manifest.json`, version 2

Written only when v1 cannot express the manifest: kept and mirrored documents together, or ≥ 2
source groups. There is **no `ownership` and no `repo`** — both are derived on read.

```json
{
  "version": 2,
  "sources": [
    { "id": "s1", "root": "/Users/me/src/second-brain",
      "remote": { "owner": "talirezun", "repo": "second-brain", "ref": null, "path": null },
      "lastRefreshAt": "2026-09-24T10:00:00.000Z", "lastRefreshCommit": "…40 hex…" },
    { "id": "s2", "root": null,
      "remote": { "owner": "acme", "repo": "lumina", "ref": "main", "path": null },
      "lastRefreshAt": null, "lastRefreshCommit": null }
  ],
  "budgetBytes": 204800,
  "order": ["architecture", "decisions", "conventions", "roadmap", "api", "guide", "other"],
  "documents": [
    { "slug": "decisions-agents.md", "role": "decisions", "title": "Decisions",
      "source": { "kind": "repo", "path": "docs/dev/decisions-agents.md", "group": "s1" },
      "sha256": "…64 hex…", "bytes": 1, "updatedAt": "…", "commit": "…40 hex…",
      "authoredBy": { "kind": "human" }, "skeleton": false, "readFirst": true },
    { "slug": "lumina-architecture.md", "role": "architecture", "title": "Lumina architecture",
      "source": { "kind": "repo", "path": "docs/architecture.md", "group": "s2" }, "…": "…" },
    { "slug": "notes.md", "role": "other", "title": "Notes", "source": { "kind": "curator" },
      "copiedFrom": "dev", "…": "…" }
  ]
}
```

`sources[]` — at most `8` entries:

| Field | Type | Rules |
|---|---|---|
| `id` | string | `^s[1-9][0-9]?$`, unique within the manifest; a new group takes the smallest unused id. It means nothing outside this manifest |
| `root` | string or `null` | the same **advisory** absolute path as v1's `repo.root` |
| `remote` | object or `null` | `{owner, repo, ref, path}`, as v1's `repo.remote` |
| `lastRefreshAt` | ISO string or `null` | |
| `lastRefreshCommit` | 40 hex or `null` | |
| *(kind)* | derived, never stored | `root` non-null: a **folder** source (which may also be read over GitHub when `remote` is recorded); `root: null`: a **GitHub** source |

**At least one of `root` / `remote` is non-null**, or the group has nothing to refresh from; a reader
accepts such a group and reads it as *source not recorded*. A group with zero documents is allowed (a
*declared* source).

Per document, in addition to the v1 fields: a `repo` source carries **`group`**, which must name an
existing `sources[].id`; a `curator` source carries none. Within one group one path maps to one slug
and one slug to one path; the same path in two different groups is allowed. Slugs stay unique across
the manifest, and the 200-document and 200 KB caps are unchanged.

**How a v1 manifest reads as the same model.** A v1 `repo` manifest is one group `s1` (its `repo`),
and each of its documents belongs to `s1`; a v1 `curator` manifest, or `repo: null`, has no groups. A
writer that changes nothing writes nothing, and a project that stops mixing (its last GitHub
document removed, say) is written as **v1 again**, so an older reader can read it once more.

**An older reader and version 2.** A reader that knows only version 1 refuses the file by rule 3 —
it reads no documents from it and writes nothing to it, so it can never rewrite a mixed manifest
under one `repo` (which would copy one repository's `docs/README.md` over another's). The reference
implementation from v3.68.1 says so as "saved by a newer version of The Curator — update the app",
and never tells the user to fix or remove the file; v3.68.0 and earlier refuse it as unreadable.

### Freshness is computed, never remembered

No document carries a "fresh" flag. A reader compares the **stored `sha256`** against the source's
current hash when the source is reachable, and reports one of:

| Value | Meaning |
|---|---|
| `fresh` | the stored copy matches the source |
| `stale` | the source has changed since the copy was made |
| `unreachable` | the source could not be read from here — **not** a claim that it changed |

A remote mirror's freshness is **not** compared over the network on a read. A GitHub comparison
happens only inside an explicit refresh, which is an action with a button, never a read that rides
on every page load.

---

## 9. Budgets, and what happens at each one

| Limit | Value (bytes or count) | Constant | Behaviour at the limit |
|---|---|---|---|
| One handoff (`current.md`) | 49,152 (48 KB) | `MAX_STATE_BYTES` | **Trimmed and disclosed in the file** — never refused |
| One standing brief | 32,768 (32 KB) | `MAX_BRIEF_BYTES` | Truncated, and the truncation is noted |
| Items in one list | 40 | `MAX_ITEMS_PER_LIST` | Trailing items dropped, the count recorded |
| One list item | 600 | `MAX_ITEM_CHARS` | Truncated **by code point** (§10) |
| One observation recheck command | 600 | `MAX_RECHECK_CHARS` | Left out whole, never cut, and noted |
| The headline | 200 | `MAX_HEADLINE_CHARS` | as above |
| One prose field | 8,000 | `MAX_PROSE_CHARS` | as above |
| A harness or model label | 80 | `MAX_META_CHARS` | as above |
| One canonical document | 524,288 (512 KB) | `MAX_FOUNDATION_BYTES` | **Refused** — a verbatim document cannot be honestly trimmed |
| Foundations per project | 204,800 (200 KB) | `FOUNDATIONS_BUDGET_BYTES` | **Accepted and disclosed** — over budget is a reading the owner acts on |
| Documents per project | 200 | `MAX_FOUNDATIONS_PER_PROJECT` | Refused |
| A bootstrap read, when the owner has set no reading budget | 122,880 (120 KB) | `CONTEXT_MAX_BYTES_DEFAULT` | Bodies dropped in reverse reading order, omissions disclosed |
| A bootstrap read, ceiling | 819,200 (800 KB) | `CONTEXT_MAX_BYTES_CAP` | A caller may not ask for more, and an owner may not set more |
| The smallest non-zero reading budget | 8,192 (8 KB) | `READING_BUDGET_MIN_BYTES` | Below it only `0` (index only) is a reading budget; anything else reads as not set (§7b) |
| The manifest file | 1,048,576 (1 MB) | `MAX_FOUNDATIONS_MANIFEST_BYTES` | Read cap; a larger file is malformed |

A writer is not obliged to implement the trimming — but it **is** obliged not to exceed the
budgets, and if it trims it must say so in the file, because the whole product rests on a reader
being able to tell a short handoff from a cut one.

---

## 10. Sanitisation — what a writer applies, and what a reader re-applies

The file a reader opens was **not necessarily written by that reader**: it arrives over
synchronisation, it is editable in any text editor, and on a shared machine it may have been written
by another tool. So the rules run on **write, per field** and again on **read, over the whole file**.

| Rule | On write | On read | What it does |
|---|---|---|---|
| Control characters | ✔ | ✔ | strips C0 and DEL, keeping `\n` and `\t` (a literal NUL makes git treat the file as binary) |
| Zero-width / bidi | ✔ | ✔ | strips the Cf characters that hide or reorder text. **U+200C and U+200D are deliberately kept** — they are required by emoji sequences and by Persian and several Indic scripts |
| Protocol-shaped tags | ✔ | ✔ | `<system-reminder>`, `<tool_use>`, `<invoke>`, `<human>` … → `&lt;…`, so stored text cannot impersonate a channel |
| Role markers | ✔ | ✔ | a line-initial `Human:` / `Assistant:` / `System:` / `Claude:` → `…&#58;` |
| Heading escaping | ✔ tiers 1–3 | ✘ | a line-initial `# ` → `\# `, so a field cannot forge a section heading. **OFF for tier 0** |
| Defanging | ✔ | ✔ | `https://x` → `https[:]//x`; `… \| sh` → `… &#124; sh` |

**Defang never deletes.** A legitimate handoff routinely carries URLs and shell commands, and
destroying them destroys the product. Two characters are inserted, nothing is removed, and a human
reads straight through it while a terminal, a browser and an auto-linker do not. Both substitutions
are idempotent by construction, which matters because they run on every read.

**It is not a safety verdict.** Defanged text is still hostile text if it was hostile; it has been
made non-actionable to a copy-paste, not made true. A command with no URL and no pipe is untouched.

**Heading escaping is off for tier 0** because a canonical document *is* headings, and because
`sha256(stored)` must equal `sha256(source)` for freshness to mean anything. The trade is stated
rather than hidden: a tier-0 document can carry a heading that a naive reader might mistake for a
section of its own container. It is never rendered inside one.

**Truncation is by code point, never by UTF-16 code unit.** Cutting a 200-character headline that
ends in an emoji with a UTF-16 slice produces a lone surrogate, which reaches disk as U+FFFD and
crosses every JSON boundary after that. A writer in any language must count characters the way its
users do.

---

## 11. The bootstrap — what a reader assembles, and in what order

"Start a session" is one read. It assembles, in this order:

1. **The standing brief** (`project.md`), with its authority note **first** — it is the owner's
   instruction and outranks everything after it.
2. **The latest handoff** — `current.md` for the scope asked for, or the most recently written scope
   when the caller asks for the latest.
3. **A bounded journal tail** — the most recent entries, newest first.
4. **The foundations**: the **index always**, then bodies chosen by the table below, in
   `manifest.order` order, within the reading budget: the caller's, else the owner's
   `readingBudgetBytes` (§7b), else the bootstrap default (§9).

### Which bodies arrive

`anyReadFirst` means at least one manifest entry carries `readFirst: true`. A project is
**planned** when the owner has set a reading budget (§7b).

| `include` | no document flagged, unplanned | at least one flagged, or planned |
|---|---|---|
| `index` | no bodies | no bodies |
| `changed` | bodies whose `sha256` differs from the caller's `seen` map | bodies of **all** read-first documents (none, when nothing is flagged); the `seen` map is **ignored**; everything else is index only |
| `all` | every body, in reading order | every body |

**The default** is `changed` when hashes are known (passed by the caller, or recorded in the latest
handoff's `Foundations read` section), **or** when any document is flagged, **or** when the project is
planned, and `all` otherwise. A planned project whose reading budget is `0` reads as `index`.

**So an untouched project is unchanged.** With no reading budget set, nothing about which bodies
arrive differs from a reader that predates the field.

**Documents *not at start*** (`hidden: true`, §8) are absent from the index, from `all`, from the
budgeted set and from the `seen` map; the reader reports how many there are. A caller that names
one by slug still receives it — keeping a document off the start is not denying it.

**So flagging one document changes what every other document costs a session.** That is part of the
contract, not a user-interface detail.

**Why read-first bodies ignore the `seen` map**, which is the one real judgement in this section: the
hash delta is an economy for a set the agent reads once and remembers. `readFirst` is the owner
saying *do not start work here without this*, which is a **per-session** instruction — a resumed
session has the hashes and none of the text, and under a delta rule would be handed an index and no
orientation at all.

A caller may also name documents by slug; those come back **whole**, in the order given, and are
excluded from the budgeted set rather than sent twice.

**Delivery in pages (v3.70.0) is a property of a reader's transport, not of this format.** The
reference implementation's MCP door sends one bootstrap in replies of at most 81,920 bytes of
serialised JSON (≈20k tokens), because a common harness shows a tool reply of at most 25,000 tokens
and moves a larger one into a file. Documents are never cut to make a page: whole documents, in the
order above, and a document larger than one page travels alone. Page 1 carries items 1–3 and the
index exactly as an unpaged read does; each page but the last names the next in
`foundations.continuation` (`page`, `of`, `remaining`, `slugs`). A reply that fits one page carries
no paging field at all. What is selected — and therefore the `seen` map — does not depend on paging.

**Reads never write.** Nothing is marked seen by reading it. The reader returns the map of hashes it
served — documents whose text was delivered whole (`documents` and `requested`), plus entries of the
caller's own `seen` that are still unchanged; a document that was listed but omitted for the budget,
or cut at it, is not in the map, so the next session still receives it — and the **caller records it on its next save** — which is exactly what the
`Foundations read` section of `current.md` is for.

When the budget is exceeded, bodies are **omitted and named**, never cut — with one exception: when
the very first document alone exceeds the budget it is cut and flagged as truncated, because a
caller who asked for documents and received none has been told nothing. The exception does not
apply to a reading budget of `0`, which is a plan rather than a shortfall.

---

## 12. What this format deliberately does not do

- **No locking on tiers 2 and 3.** Per-`(scope, machine)` paths mean the only possible racer is two
  savers on one machine in the same scope, and the last complete write wins. Tier 0 is the exception
  and does take a lock, because it has no machine segment.
- **No merge of two machines' handoffs.** They are two files (the day files of §6c too). A reader may show both; nothing
  combines them.
- **No identity for a project beyond its folder name.** There is no id, no UUID and no registry.
- **No migration.** A legacy tree is read where it lies and written where it lies.
- **No markdown → fields parser** for the handoff (§5). Only `Foundations read` is parsed back.
- **No schema for the wiki.** The knowledge base beside `state/` is plain markdown with
  `[[wikilinks]]` and is not part of this specification.
- **No transport.** How the files reach another machine — git, rsync, a shared drive — is the
  implementer's choice. The `<machine>` segment (§3) exists so that a three-way merge never has to
  make a decision about them.

---

## 13. Conformance

A writer conforms to `working-state/1` when, for every file it writes:

1. Names satisfy §4 and the layout satisfies §2.
2. Tier 2 and tier 3 paths carry a `<machine>` segment that is unique to the writing machine (§3).
3. `current.md` renders the grammar of §5 — title, headline, provenance, sections at most once, in
   order, empty ones omitted.
4. Every bounded value is within §9.
5. The write-side rules of §10 are applied per field.
6. A journal line, if written, carries the eight fields of §6 and is appended, never rewritten.
6b. `previous.md`, if written, follows the writer rule of §6b — a byte-for-byte copy of the
   replaced `current.md`.
6c. A day file, if written, follows the writer rule of §6c.
7. A manifest, if written, is valid per §8 and is written **last**.

The reference implementation's acceptance test for this document is a writer built **only** from
this file, by someone without this repository, whose output The Curator reads back reporting
`sanitisedOnRead: false` and `headingsSuspect: false` — nothing repaired, nothing flagged.

**How this file is kept true:**
[`scripts/test-spec-working-state.js`](../../scripts/test-spec-working-state.js) parses the tables
above and compares every heading string, every section order, every budget number and every name
grammar against the live constants in `src/brain/working-state.js` and `src/brain/mcp-usage.js`. It
runs in `npm test`. A specification that drifts from the code is worse than none, because it is a
promise made to people who cannot see the code.

---

## Appendix A — the local usage log (not part of the state format)

A conforming implementation does **not** need this. It is documented here because it sits in the
same family and because a reader may encounter the file: The Curator's MCP bridge appends one
**content-free** line per tool call to a local log outside `state/`, and never synchronises it.

```json
{"ts":"2026-09-19T10:57:06.408Z","tool":"get_project_context","domain":"articles","ok":true,"refused":false,"ms":12,"sid":"9f2c1a4b7e30","project":"lumina"}
{"ts":"2026-09-19T10:57:06.400Z","ev":"session","sid":"9f2c1a4b7e30","client":"claude-code"}
```

- **Tool line:** `ts`, `tool`, `domain`, `ok`, `refused`, `ms`, `sid` always; `project`, `via` and
  `small` optional. `small: true` (v4.26.0) stands only on a successful `save_working_state` call
  that reported workers or plans and wrote **no handoff**: a reader that counts saves leaves such a
  line out. **Nothing else, ever** — no arguments, no results, no paths, no error text.
- **Session line:** written once per bridge process, `ev: "session"`, carrying the `sid` and the
  client label so the label does not ride on every line. It is written **when the client identifies
  itself**, rather than before the first tool call, so a bridge that is opened and never asked for
  a tool still records that a session happened.
- `sid` is `^[0-9a-f]{12}$` — a minted random id, once per process. One bridge process is one
  session.
- `client` is **optional** on the session line — absent when no client had identified itself — and
  is an **allow-listed label** for reporting only. The MCP specification's
  revision `2026-07-28` makes `clientInfo` optional, per-request and self-reported, and says a
  server **SHOULD NOT** change behaviour on it. Nothing does.
- Since v3.88.0 the session line also carries the bridge's own identity, each field optional and
  bounded: `pid` (the process id, at most 8 digits), `v` (the package version, `^\d{1,3}\.\d{1,3}\.\d{1,3}$`)
  and `tsig` (an 8-hex signature of the tool list it serves: the tool names and their input schemas).
  All three describe the process and the shipped code, never anything a user wrote. They let the app
  tell which open bridge serves an older tool list, by comparing `tsig`, never by file times.
- Since v4.13.0 the session line may also carry `app`: the adapter id of the first app or vendor CLI
  found above the bridge in this computer's process list (one read-only `ps` read at start), or the
  literal `other`; **absent** when it could not be determined. It is allow-listed exactly like
  `client` — an adapter id or `other`, at most 24 characters, never a process name or a path — and
  is used for display only (which agent harness is open, and which one a session belongs to).
- Every line is at most `300` bytes (`MAX_LINE_BYTES`), which is arithmetic over each field's bound
  rather than a measurement.

See [`docs/mcp-user-guide.md`](../mcp-user-guide.md) for the privacy statement and the rotation
rule.

---

## Appendix B — related reading

| Document | What it adds |
|---|---|
| [`docs/working-state.md`](../working-state.md) | the design record: why each rule exists, what is not enforced, the limits |
| [`docs/mcp-user-guide.md`](../mcp-user-guide.md) | the tools an agent calls, and the usage log |
| [`docs/api-reference.md`](../api-reference.md) | the HTTP routes the app serves over the same store |
| [`docs/sync.md`](../sync.md) | how `state/` travels between machines, and what it cannot promise |
