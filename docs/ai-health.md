# AI Health

*Available from v2.4.3. Orphan rescue added in v2.4.4. Semantic duplicates added in v2.4.5.*

Health has always scanned your wiki for structural issues — broken links, pages nothing links to, duplicates, missing backlinks — and offered one-click fixes where the algorithm can solve them deterministically. Some issue types, however, need semantic judgement: *"which existing page did I mean when I wrote `[[ecdhe]]`?"*

**AI Health** adds an opt-in, pay-as-you-go AI assist layer for exactly those judgement calls. It is strictly additive: nothing that worked before changes, and no AI call happens unless you click a button.

---

## What AI adds today

| Phase | Issue type | What AI does | Version |
|---|---|---|---|
| 1 | Broken links (no algorithmic suggestion) | Reads page context + your slug inventory → proposes the most likely intended target, or says "no good target exists". | **v2.4.3** ✅ |
| 2 | Pages nothing links to | Proposes up to 5 existing pages that should link to the orphan, each with an AI-written bullet description. | **v2.4.4** ✅ |
| 3 | Semantic near-duplicates | Detects pages like `email.md` + `e-mail.md`, `rag.md` + `retrieval-augmented-generation.md`, `neural-network.md` + `neural-networks.md` that are the same concept under different slugs. | **v2.4.5** ✅ |

Issues that the algorithm solves perfectly (missing backlinks, folder-prefix links, hyphen variants, cross-folder duplicates) are **not** AI-assisted — determinism wins there. For the structural-scan checks and step-by-step fix walk-throughs (especially **Hyphen variants** with honorific-aware grouping in v3.0.1-beta.3+), see [docs/user-guide.md §17 Health](user-guide.md#17-wiki-health).

---

## How it works (Phase 1 — broken links)

> **Interface note — the per-row ✨ Ask AI button was retired along with the pre-redesign interface.** Phases 1 and 2 below describe a button that used to appear on an individual broken-link or orphan row in the pre-redesign shell (`/old`, deleted in v3.41.0). That control was never ported to the redesigned interface, which since the v3.9.0 cutover is what you get at `/`. There, the LLM-backed actions are the three **✨** buttons in the **Quick maintenance** bar — *Fix broken links*, *Rescue pages nothing links to*, *Find duplicate pages* — which do the same work in a reviewed batch with a preview, and are described in the bulk sections further down. Read Phases 1 and 2 for what the AI is asked and what leaves your computer; that part is identical.

When Health finds a broken link it could not match algorithmically, the row is tagged **Review** and — in the now-deleted pre-redesign interface — a **✨ Ask AI** button used to appear (only if you have an API key configured in Settings).

Clicking **✨ Ask AI**:

1. Sends a short excerpt (~4 KB of text) around the broken link, plus a list of your wiki's page names, to your configured LLM provider.
2. The model returns `{ target, rationale, confidence }`:
   - `target` must be a real slug from your wiki, or `null` if nothing fits. The server rejects hallucinated slugs before you see them.
   - `confidence` is `high` / `medium` / `low`, set by the model.
3. You see the proposal inline — rationale and confidence visible before you act.
4. **Apply** rewrites `[[old]]` → `[[suggested]]` using the same fix endpoint that already handles algorithmic suggestions. Nothing new writes to disk.
5. **Skip** dismisses the suggestion without changes.

If the model answers `target: null` or `confidence: low`, no **Apply** button is shown — the UI suggests creating a new page or removing the link instead.

---

## How it works (Phase 2 — orphan rescue)

An **orphan** is an entity or concept page with zero incoming `[[wikilinks]]` — content you captured that the graph doesn't yet know about. The Health scan has always listed pages nothing links to as review-only. From v2.4.4 through v3.40.0, each orphan row in the pre-redesign interface got a **✨ Ask AI** button (when an API key is configured); that interface was deleted in v3.41.0, and the current interface offers the batch **✨ Rescue pages nothing links to** action instead.

Clicking **✨ Ask AI** on an orphan:

1. Sends the orphan's content (up to ~4 KB) and the domain's list of entity + concept slugs to your configured LLM provider. **Summaries are intentionally excluded** from the candidate inventory — see the design note below.
2. The model returns up to 5 candidates, each `{ target, description, confidence, rationale }`:
   - `target` must be a real slug in your wiki's entities/ or concepts/. The server rejects hallucinated slugs before you see them.
   - `description` is an AI-written one-liner (max 140 chars, trimmed server-side) that will become the bullet text.
   - `confidence` is `high` / `medium` / `low`.
3. Each candidate renders as its own mini-card with its own **Apply** / **Skip** buttons. You can apply one, skip the rest, or apply several one-by-one.
4. **Apply** writes `- [[orphanSlug]] — <description>` into the target page's `## Related` section (dedup-safe — re-applying does nothing if the bullet already exists). After a successful apply, Health auto-re-scans; a truly rescued orphan drops off the orphan list because it now has an incoming link.
5. Low-confidence candidates show a "review manually" tag instead of an Apply button — the AI flagged its own uncertainty.

### Why summaries are never candidate targets

The wiki convention in The Curator is that **summaries reference entities during add**, not the other way around. A summary page lists its `Entities Mentioned` at the time the source document is processed; retroactively adding `- [[some-orphan]]` to a summary's Related section would be backwards causality.

Entities and concepts, by contrast, accumulate relationships over time — a new summary or another entity may naturally extend their Related sections. That's the direction orphan rescue flows.

---

## Bulk broken-link fix (v3.0.1-beta.16)

The per-link **✨ Ask AI** button (Phase 1) is perfect for a handful of broken links, but a mature domain can accumulate **hundreds or thousands** — clicking each one is impractical. The **✨ Fix broken links** button (in the **Quick maintenance** bar of a domain's Health panel, when AI is configured and the domain actually has broken links) resolves them in bulk.

It's a two-tier resolver with a preview-then-confirm flow, so you always see the plan before anything is written:

1. **Estimate (free).** Click the button and a dialog shows the totals: how many broken links, how many resolve **for free** by formatting rules, how many need the AI, and the estimated AI cost.
2. **Free pass.** Pure formatting fixes run with no LLM cost — slugifying spaces (`[[artificial intelligence]]` → `[[artificial-intelligence]]`), stripping `.md` (`[[tali-rezun.md]]` → `[[tali-rezun]]`), removing folder prefixes, hyphen-normalising — matched against your real page names.
3. **AI pass.** The remaining unique targets go to the LLM in batches with your full page-name inventory. For each, it picks the existing page the writer meant, or says "no real match."
4. **The lexical-variant gate (the safety net).** An AI suggestion is only accepted as a **retarget** when the broken link and the target genuinely share words — a spelling/ordering variant, an acronym, or one containing the other (`rezun-tali` → `tali-rezun`, `mcp` → `model-context-protocol-mcp`, `iot` → `iot-and-ai`). When the AI reaches for a merely *related* page (`context-window` → `agent-memory`, `big-data` → `ai-and-weather-forecasting`, `healthcare` → `ai-in-medicine`), that's a different concept — it would be a **wrong** graph connection — so it falls through to **strip** instead. This keeps the AI from inventing false links.

   **Versions and negations are refused outright (v3.9.1).** The gate counts *how many* words differ, not *which* ones — and for slugs of three or more words, "differs by exactly one word" was accepted whatever that word was. Two classes of word flip the meaning rather than shading it, and both used to sail through:

   | Broken link | AI's target | Was | Now |
   |---|---|---|---|
   | `[[claude-sonnet-4.5]]` | `claude-sonnet-3.5` | accepted | **refused** |
   | `[[q1-2025-results]]` | `q1-2024-results` | accepted | **refused** |
   | `[[data-retained]]` | `data-not-retained` | accepted | **refused** |

   In a wiki *about* AI models that first row is not a cosmetic slip — it silently rewrites every mention of one model into a different model. So the gate now refuses any pair whose differing words include a **digit** (a version, a year, a quarter, a model number) or a **negation** (`not`/`non`/`no`/`never`/`without`/`anti`, morphological forms like `secure`/`insecure`, or a listed opposite pair such as `input`/`output`, `enabled`/`disabled`, `retained`/`deleted`). The two error directions are not symmetric — a wrong retarget writes a false fact into every page that referenced it, while a wrongly-refused one merely strips the brackets and leaves the words readable — so the gate leans hard towards refusing.

   Also fixed in the same release: a related pair where one slug's words are entirely contained in the other's is now **decided** by that relationship rather than falling through to the word-overlap score when it was rejected. That fall-through had made the "too generic to be a variant" guard (added in v3.0.1-beta.17 to stop `ai` and `ml` swallowing links) ineffective for eight releases — `[[whisper-ai]]` → `ai` was being accepted.

   **What this does *not* fix, stated plainly.** The dominant real-world failure is a **specific** concept retargeted onto its **generic parent** — `[[agent-memory]]` → `memory`, `[[human-amplification]]` → `human`, `[[pilot-light-model]]` → `model`. Measured across six real domains, **33 of 57 gate-approved retargets were of that shape, and they still pass**. They are structurally identical to `iot` ⊂ `iot-and-ai`, which is a legitimate fix, so separating them is a change to what the gate *means* rather than a bug fix, and it is deliberately left for its own release. So v3.9.1 narrows this problem; it does not close it — more than half of what the gate lets through is still the generic-parent shape. If you are reviewing a plan, the preview's "repointed to a real page" column is still where your attention is best spent, and a retarget onto a noticeably broader page is the pattern to look for.

   One more honest limitation: the *correct* repair of a punctuation variant — `[[claude-sonnet-4.5]]` → `claude-sonnet-4-5` — is refused too. The slug normaliser deletes the dot, so the version reads as `45` on one side and `4`,`5` on the other, and the digit rule cannot tell a rewrite from a change. That link is stripped rather than repaired. Safe, but not fixed.
5. **Preview.** When planning finishes you see two columns — **repointed to a real page** and **brackets removed (no real page)** — with sample lists and counts. Nothing has been written yet.
6. **Apply.** Click **Apply** and the plan is written: retargeted links point to the real page (alias display text preserved); stripped links lose only their brackets, keeping the readable words (a `[[big-data|Big Data]]` becomes plain `Big Data`). Health then auto-re-scans so you can confirm the count dropped.

   **The gate runs again on the server at this point (v3.9.1).** It used to run only while planning, but the plan you approve is held in the browser and arrives back as a request body — so a plan that never met the gate, or met an older and weaker one, was applied verbatim. Any retarget the gate refuses is now **downgraded to a strip** rather than applied, and rather than being dropped (dropping it would leave a broken link the report claimed it had handled). Deterministic fixes from step 2 are exempt and still apply: repairs like `[[e-mail]]` → `email` share no whole word with their target and the gate alone would refuse every one of them. The exemption is re-derived server-side from the same resolver, so a plan cannot claim it.

**Removing the brackets vs. leaving a broken link.** A link to a page that doesn't exist isn't helping you — it's a dead end in the graph. Removing the brackets keeps the words readable in your notes while clearing the broken-link clutter. (If you'd rather a missing concept *became* a page, write it up and re-link — the bulk fixer never invents pages.)

**Safety.** Like every Health fix, this is git-tracked, so a batch result that looks wrong is recoverable — see the box at the end of this section for how, because it is not a button in the app. The apply is registered as a write operation, so a concurrent sync/update/delete is refused with a clear message until it finishes. The planning step is strictly read-only — it makes the AI calls but writes nothing; only **Apply** touches your files.

**Cost.** The dominant cost is re-sending your page-name inventory in each batch, so large batches (100 targets/call) keep it low. On a real 3,300-page domain with 1,000+ broken links the full plan cost about **$0.014** on Gemini Flash Lite. You see the estimate before confirming.

**Both interfaces now report this.** The apply result counts how many retargets the
server-side gate refused and downgraded to strips, and as of v3.9.1 both frontends say
so: *"N links had a proposed target that did not pass the safety check, so the brackets
were removed instead of pointing at the wrong page."* The sentence appears only when the
count is non-zero. Note what the number measures: `downgraded` counts **links**, while
`retargeted` and `stripped` count **occurrences** — and a downgraded link's occurrences
are already inside the strip total, so it is a qualifier on that total and never a third
number to add. Before v3.9.1 the count reached the browser and nothing rendered it, so a
link the app declined to trust was indistinguishable from one that never had a candidate.

---

## Bulk orphan rescue (v3.0.1-beta.17)

The per-orphan **✨ Ask AI** button is fine for a few pages nothing links to, but a mature domain can have hundreds (one real articles domain had **604**). **Find links for N pages nothing links to** (it was **Find links for N pages nothing links to**** button in the Quick maintenance bar handles them in one reviewed batch.

For each orphan, the AI picks the ONE existing page that should most naturally link *to* it, and writes a short relationship description. Applying injects `- [[orphan]] — description` into that page's *Related* section — giving the orphan an incoming link so it drops off the orphan list. The flow is the familiar one: estimate → confirm → plan (with progress) → **preview** → Apply → auto re-scan.

**Conservative by design.** The AI is told to return *no home* unless there's a genuine conceptual relationship — a loose topical association isn't enough. On the 604-orphan run, 391 got a confident home (e.g. `breaches` ← `data-leaks`, `hewlett-packard` ← `dell-technologies`, `coindesk` ← `blockchain-technology`) and **213 were deliberately left for manual review** rather than forced into a weak link. A removed orphan with a wrong link is worse than an orphan you decide on yourself.

**Summaries are never homes.** Per the wiki convention, summaries reference entities at add time, not retroactively — so only entity and concept pages are candidate homes (the same rule as the per-orphan Phase 2 rescue).

**Safety.** Read-only planning; the apply is write-locked and git-tracked (recoverable — see *How to actually undo a Health fix* below). Every plan entry is re-validated on apply: the orphan slug and the target must both exist on disk, the description is stripped of any `[[ ]]` so it can't fabricate links, and a malformed/crafted entry is skipped rather than written.

---

## Free repairs, and Repair all (v3.0.1-beta.17; the lanes since the Health redesign)

The **Free repairs** lane holds every *deterministic* fix that deletes nothing: links written with a folder name, pages missing a link back, summaries with untidy link lists, and broken links the check already matched to a target. These are mechanical and unambiguous, so there's no AI, no cost, and no preview step. **Repair N** runs one row on the press, with its result on the row; **Repair all N** runs them one after another in the order the server's own fix-all uses, and says how far it has got. The two kinds that delete a page, **Same name in two folders** and **Nearly the same name**, are never in this lane: they are in **Your decision**, say on the row how many pages they delete, and ask first. The `fix-all-safe` route still exists, and still does all six, for its other callers; the app's screen no longer calls it. Agents use `fix_wiki_issue` as before.

---

## How it works (Phase 3 — semantic near-duplicates)

Some duplicates can't be caught by string matching. `email.md` + `e-mail.md` look different to a hyphen-collapse algorithm. `rag.md` + `retrieval-augmented-generation.md` share no characters. These pages **fragment the knowledge graph** — queries return partial results, Obsidian shows separate pages for the same idea.

Phase 3 adds a dedicated scan for these cases. Unlike Phases 1 and 2, this scan is **opt-in** and runs only when you launch it. **To launch it:** open **Domains**, pick a domain, and in its **Health** panel press **Compare the next N** on the *Compare pages for duplicates* row in the **AI help** lane. The button wears its cost; it reads the estimate when the row comes on screen, because the estimate needs a pass over every page name, and what the question then says is read again at the press. A merge's moved text under `## Merged from` is not part of a page's opening, so a merge does not re-bill the kept page's answers on its own; bullets moved into a section inside the first 500 characters can still change the opening, and then those pairs are asked again. (In the pre-redesign interface, deleted in v3.41.0, the same flow started from the top-level **Health** tab.) (Before v3.0.1-beta.17 this was a standalone "Scan for semantic duplicates" card; it now lives in the maintenance bar. The button appears whenever an API key is configured — including on a wiki that's otherwise structurally clean, since semantic duplicates are independent of broken links/orphans; this clean-wiki case was fixed in v3.0.1-beta.22.) It's gated by a cost preview and a cost ceiling.

### The pipeline

1. **Local pre-filter** (no LLM). An inverted token index finds slug pairs that share ≥1 non-stopword token or have high character-level similarity (Jaro-Winkler ≥ 0.85), and two linear passes add spelling variants (`hand-off` / `handoff`, `neural-network` / `neural-networks`) and acronyms (`rag` / `retrieval-augmented-generation`). Those two rank above everything else; the rest by a combined score.
2. **Remembered answers are set aside.** A pair answered before, by the same model, about the same two page openings, is not sent again. A remembered duplicate is listed again for free. The top of what is left, up to your configured maximum (default 500 pairs), is what this run sends. See [What a scan remembers](#what-a-scan-remembers).
3. **Cost estimate** is shown in a confirm dialog: how many pairs will really be sent, estimated tokens, estimated USD cost on your current model, and whether it exceeds your cost ceiling.
4. **You click Scan now**. The server streams progress over SSE (batches of 20 pairs per LLM call), and accepted pairs appear in the UI as they arrive. The LLM names the difference in subject and classifies each pair as `same`, `part`, `version`, `overlap` or `different`; for `same` it also picks the more canonical slug and a confidence.
5. **Only `same`, at `medium` or `high` confidence, surfaces** in the UI. Everything else is remembered as not a duplicate. The counts and the batch cover all of them.
6. **You decide at the review desk.** **Review** swaps the card for one decision at a time: a family when pairs share pages (see *Families*, below), otherwise one pair: both pages side by side at a fixed height, the app's own fact about the names, the AI's reason quoted as the AI's, and what the merge will do. The comparison is always on screen, so there is no Preview to press. **Merge into `<page>`** opens when the comparison **for this exact direction** has loaded **and** at least half of each page has been visible for 500 ms (2 seconds by touch); scrolled out of sight, the time does not run, and a line says why Merge is shut. **Keep this one instead** swaps which side is kept (if the AI picked the wrong canonical), and **Keep both** keeps the pair apart, with Undo.
7. **When you press Merge**, the server first checks the comparison's `basis`: if either page changed, or the direction is not the one compared, it refuses, writes nothing, and the desk reads the comparison again and says so. Otherwise it: composes the merged page with the **kept page as the base** (see *What a merged page looks like*), writes it to the kept file, rewrites every `[[removeSlug]]` and `[[folder/removeSlug]]` link across every .md file in the domain (including summaries), and **deletes the duplicate file**. If a final check finds any line of either page missing from the merged text, the merge is refused and nothing is written or deleted.

### Families: when pairs share pages

Pairs that share a page are offered as one decision, a family, in `views/health-family.js` and the review desk. A family is not a claim that its pages are one thing: **a match between A and B and one between B and C say nothing about A and C**, and in real families the AI compared few of the possible pairs (9 of 28 in an 8-page example).

So you press the page that stays, which deletes nothing, and the others come up one at a time in the same side-by-side, the strongest first. Each page states what the AI knows about **it and the page that stays**, read once when the family opens from `POST …/semantic-dupes/family`, and nothing else: *compared, same*, *compared, not the same*, *leaned same but was not sure*, an answer that no longer applies (saying why: another model, older text, or the app asking differently), or *never compared*, with the page it was matched with named. A page never compared stays in the walk when its match is merged, and is still called never compared.

Each press is **one ordinary merge**, through the same gate as a pair: the comparison for this direction seen for 500 ms, the `basis` check, a pointer that must leave Merge and come back. Nothing is ticked and nothing runs in a batch: the kept page changes with each merge, so a queue would show you a page that no longer exists when its turn comes. You can stop at any point; the summary says what stayed, how it grew, and which pages were merged without an AI comparison. Pages left over that still match one another come back as a smaller family, and two pages as an ordinary pair; if they fall into several groups the button counts the first, and the rest follow. **Keep all N apart** records every pair the AI matched there, and takes them all back if one cannot be saved; pairs it never compared may still come up later.

Which page stays and which pages still wait are remembered on this computer, so a reload brings back what is left of the walk, including a page no open pair names any more. Clearing the app's stored data forgets that; what was merged or kept is on disk either way. Proved on a real server with generated pages, not yet in a person's hands on a real family: watch for a rhythm of pressing Merge.

### Compare all remaining

**Compare all N** (`src/brain/duplicate-job.js`, drawn by `views/health-compare.js`) answers every pair still unanswered as one job on the server. A full pass on a 3,407-page domain is about 36,000 pairs and 100 minutes, which is no use tied to an open page or to 70 presses.

- **One at a time, across domains**, and it keeps running with the page closed. A short scan or Forget in the same domain is refused while it runs. It is offered once a run has been made and more is left than one run sends, and never on a read-only copy.
- **Nothing auto-starts spend.** A record that says running with no run in this process reads as paused. Only Resume runs it, on the amount already confirmed.
- **The confirm shows the total**, so it may exceed the per-run ceiling and says so (owner's decision). The limit that binds is what you confirmed: the job prices each call at the model that answered and stops before the call that would pass 120%. A dearer fallback rung, a call with no usage reported, or an unpriced model's answer each end it, and it says which.
- **A provider failure pauses.** An out-of-credits answer (status 402, or `isOutOfCredits` on the words: Anthropic's arrives as a 400) pauses on the first refusal, because no later batch can succeed. Anything else pauses after 3 failed batches in a row. The reason is a sentence, not the provider's JSON (`plainProviderError`); the raw error stays in `lastError`. A run whose last batch failed that way pauses too, rather than reading as done.
- **The screen does not move.** A poll every 2 s writes into the row's own text pages with no paint, one poll outstanding, and stops when the domain leaves the screen. A paint happens only on a change of state or when pairs arrive. Pairs arriving are appended, so the desk's place holds, and an arrival is unseen like any other, so the merge gate is untouched. With no Possible duplicates or Spelling variants row on screen, a first pair would put a row above the one being watched, so those are held and counted on the Compare row until Review or the next reading of the panel.
- **What is not measured.** The time is measured on Flash Lite only and is not given on any other model. Tokens per pair are measured on Flash Lite and Haiku 5.5 and stated as assumed elsewhere. A real provider's 402 was reproduced by its documented shape, not by emptying an account.

### How careful it is, measured

A yes-or-no question gave far too many cards on real data: Flash Lite accepted 217 of 500 pairs, then 765 of 2,000. The scan now asks for the relation and for the difference first. On 100 sampled real pairs:

| Asked on 100 real pairs | Called the same | Not the same, by the reference | Missed, by the reference | Changed between two runs |
|---|---|---|---|---|
| **Now**, Gemini 2.5 Flash Lite | 19–25 | 4–6 | 9–17 | 20 of 100 |
| **Now**, Claude Haiku 5.5 | 32 | 6 | 4 | not measured |
| **Before** (a yes-or-no question), Flash Lite | 61–68 | 31–38 | 0 | 13 of 100 |

The reference is Claude Opus 5.5, which called 30 of the 100 the same. It is a stronger reader to compare against, not the truth, and this is one sample from one wiki.

So it is much more careful and it misses more, and Flash Lite misses more and flips more than Haiku. No model is hidden and nothing on screen steers the choice: **Change model** is the route. The output limit for a batch is 6,000 tokens, because Haiku overflowed the earlier 2,048 on a batch of 20, which fails the whole batch.

The **token** figure stays at 400 per pair, because it is the budget the cost ceiling refuses on. The **price** of the next N no longer comes from it: it uses the same tokens per pair as Compare all, on the tier that batch's prompt falls in. From 400 at 60/40, 100 pairs on Haiku 5.5 read about $0.05, the same as 444 pairs really cost ($0.0415 against the $0.0484 Compare all estimates). It is an estimate, not a measurement of every model.

### What a scan remembers

**New pages go first.** After an add, the pairs touching the pages it created are compared ahead of older pairs, so a new duplicate does not wait behind tens of thousands of old pairs. Within each side the order is unchanged, so spelling variants still lead among the new pairs. Those pairs stop going first as soon as they are answered, and the scan moves on to the old ones. The record is one JSON file per domain in the user-data directory, outside `domains/` (`src/brain/recent-new-pages.js`): names only, at most 2,000, oldest out first, never backed up. A missing or corrupt file gives the old order. Add makes no extra model call for this and writes nothing else to the wiki. It runs after `findSemanticCandidatePairs`, whose output does not change. Pages created by Compile or `compile_to_wiki` are not recorded.

On a large domain one run reaches only a small part of the possible pairs (measured: 36,333 on a 3,407-page domain, against a default of 500 per run). So each answer is kept, in one JSON file per domain at `<user data>/.duplicate-checks/<domain>.json`, written atomically after each batch.

- **It is a cache, on this computer only.** It sits outside `domains/`, so a scan still writes nothing into the wiki and Backup never carries it. A missing or corrupt file behaves as a first scan. Losing it costs money, never data.
- **An answer applies** while both pages exist, the provider and model are the same, the instructions to the model are the same, and the sha256 of the two openings the model read (500 characters each) is the same. Folders are part of a pair's identity: `entities/x` and `concepts/x` are different pages.
- **Only an explicit answer is remembered**: not a duplicate, low confidence, or an accepted pair, for a valid index. A valid index with a valid relation always remembers something. A `same` whose canonical slug names neither side keeps the page with the longer opening, then the longer slug, then side A, and Preview shows it; a `same` with no usable confidence is listed as medium. What stays unchecked: a failed call, an index missing from the reply, or a relation that is not one of the five. A batch that hits the output limit or returns an unusable reply is split in half and retried, at most two levels deep, and those calls are in what the run spent; only pairs that still fail count as failed. An auth, quota, rate-limit or network error does not split.
- **Page names.** Any name a wikilink can carry can be previewed and merged, including dots and underscores (`claude-opus-4.6`, `foo_bar`). `isMergeableSlug` refuses a slash, a backslash, `..`, a leading dot, a control character, `| [ ] #` and a space at either end. The candidate list uses the same test, so a pair never shows a Merge it cannot perform, and the path is still resolved inside the wiki afterwards.
- **Coming back.** `status?quick=1` returns the remembered pairs with no candidate pass, and the last counted figures with what they would cost (`<user data>/.duplicate-checks/figures/<domain>.json`, written by a scan and a count, bound to the provider and model, gone with Forget). So the row can be pressed at once and reads *About 400 of 900 pairs compared* until a second call brings the true figures; a confirm always reads fresh ones at the press. A wiki last scanned on an older version has no figures, and waits on its first count once. Two readers during a count share one pass. A merge or a Skip re-counts the same way.
- **Limits, stated.** There is one answer per pair, so switching model and back re-checks. Two scans saving in the same instant can lose one batch (a re-check, nothing worse). The model recorded is the one configured, not a fallback that may have answered for it. Domain rename leaves the old file behind, so a renamed domain starts over.

### What a merged page looks like

This applies to every merge that deletes a page: a merged pair, **Spelling variants**, **Same name in two folders**, **Nearly the same name** and the MCP's `fix_wiki_issue`. A merge never loses text. Whatever either page said is on the kept page afterwards.

```markdown
---
type: concept
tags: [type/concept, gdpr, law]            <- both pages' tags
---
# Data Privacy                             <- the kept page's title and opening

The kept page's opening paragraph.

## Key Facts
- A fact from the kept page
- A fact from the removed page             <- bullets join the same-named section

## Merged from privacy-and-data-protection <- everything else the kept page lacked

### Privacy and Data Protection

The removed page's opening paragraph.

### Enforcement

| Who | What |
|---|---|
| EU  | GDPR |
```

| Part of the removed page | Where it goes |
|---|---|
| Frontmatter `tags` | Added to the kept page's tags |
| Frontmatter `type` | Dropped: `type` follows the kept page's folder |
| Frontmatter `created`, `updated` | Dropped: they are dates of the deleted file, and the kept page keeps its own |
| Any other frontmatter key | Added if the kept page lacks it. If the kept page has a different value, the removed page's value is kept as text under `### Frontmatter` |
| A `- ` bullet directly under `## X` | Into the kept page's `## X`. Related, Key Facts, Key Ideas, Key Points, Key Takeaways, Entities Mentioned, Concepts Introduced or Referenced, Applications, Examples, Definition and How It Works are created if missing |
| A bullet the kept section already has | Left out, because it adds nothing. That means the same words, or a bare `- [[x]]` when `[[x]]` is already there |
| A bullet with its own words whose first link matches a different bullet | Under `## Merged from`, so both survive. `- [[alice]] left in 2005` is not a repeat of `- Founded by [[alice]]` |
| Title, opening paragraph, prose, tables, code blocks, numbered lists, quotes, sections with no match | Under `## Merged from <page>`, whole and in order. A table or code block is never split |
| Anything the kept page already holds, line for line | Left out, so merging twice repeats nothing |

**One thing changes in moved text: heading levels.** Under `## Merged from`, `# Title` and `## Section` become `###`, and deeper headings drop one level. They have to: a later add treats a `## X` as a section its own `## X` can replace, and a stray `# Title` would end the block early. Under one heading the moved text outlives later adds. Lines inside a code block are never changed. Links to the deleted page are repointed everywhere, moved text included, in every form: `[[x#Heading]]`, `[[x#^block]]`, embeds, markdown links to the page's file (relative, from the root, encoded) and Obsidian canvas cards, never inside code (see the user guide's *Which links a merge repoints*).

**Which page stays decides the text.** The kept page's title, frontmatter and opening stay at the top, however long the other page is. **Keep this one instead** gives you the other page at the top with this one's text below it.

**Three limits, stated plainly.** The moved text is not rewritten, so `## Merged from` can read as two pages, and tidying it is yours to do. Near-identical paragraphs both stay, because nothing here judges meaning. And a later add still follows the adding rules: it can replace the kept page's opening and its own prose sections, and `deduplicateBulletSections` keeps only the first bullet per first link in the accumulating sections.

**Merges done on earlier versions.** Before this fix a merge used the longer page as the base and carried over only the other page's bullets from eleven named sections. The other page's opening paragraph, its prose, tables, code blocks and any other section were not kept. If the page you chose to delete was the longer one, the page you kept lost its own title, frontmatter and prose, and the surviving file held the deleted page's text under the kept name. That text is not in your wiki any more and the app cannot bring it back. It can be recovered only from git history, and only if you use Backup and a backup committed the pages before the merge: a git client pointed at your brain folder can show the earlier version of each file. Undo in Recent changes covers only changes made after it shipped, not these.

### One merge can resolve several pairs (v3.53.0)

The scan **pairs every candidate**, so it does not group a family of pages into one cluster — it emits every two-page combination that scores above the threshold. Eight versions of the same page produce **28 pairs**, and each of those eight pages appears in seven of them.

That means merging one pair deletes a page that other pairs still name. Those pairs are not broken and they are not yours to decide any more: they are **already resolved**. The app says so directly — as soon as a page is deleted, every remaining pair naming it (on either side) is settled: the desk steps over it, says how many *"other pairs settled"*, and **All N pairs** lists it as *settled by another merge*.

This is a local, free change to the list you already paid for. The scan is **not** re-run and the pairs you have not reached are untouched, including the medium- and low-confidence ones.

It works the same way from the batch merge, which is where it matters most — a batch deletes many pages in one pass, so within one family most of its own later pairs resolve part-way through the run.

**If it happens outside the app** — you delete a page in Obsidian, or an agent merges one over the MCP, while a scan is open on screen — the comparison for that pair notices when the desk reaches it, and says *"This pair is settled: `<page>` no longer exists. Moving on."*

Before v3.53.0 none of this was reported. A sibling pair stayed on screen as an ordinary action card whose **Preview diff** failed with *"Could not build a preview — Both pages must exist to preview a merge"* and whose **Merge** button stayed disabled behind *"Preview required before Merge"* — a dead end whose only exit was re-running a paid scan. A community bug report on v3.52.0 is what surfaced it.

> **A cluster-level scan is a possible future change, not a built one.** Grouping a version family into one N-page decision (instead of N·(N−1)/2 pairwise ones) would be the more direct fix, and it would change the scan's prompt, its cost model and its UI. Nothing in the code today does it — the pairwise emission is still how candidates are produced.

### What the review desk guards against

Showing the comparison by default makes one new risk: a rhythm of pressing Merge at the same spot. So: **no single-key shortcut** for Merge or Keep both, ever; after a decision focus goes to the pair's title, never a button, so a held Enter does nothing; Merge re-arms for 500 ms on every new pair, which also covers a double click; a mouse still resting on Merge when the next pair arrives must leave it and come back (measured without this: 56 clicks in 6 s merged 4 pages unread); it is the red button and names its result, so the label changes every time; and neither choice is violet. Whether this is enough cannot be measured offline.

The confidence badge is gone from the screen: it was the model's opinion of itself, and measured wrong. `confidence` stays in the data, where it sets the order (high first) and is half of the batch rule.

### Merge N spelling variants (the batch)

When a scan returns a long list, reviewing each pair by hand is impractical, so a **Merge N spelling variants** bar appears above the results. High confidence alone used to qualify a pair, and measured runs labelled `transaction-costs-of-ai` / `transportation-sector-ai` and `gemini` / `gemini-3.1-flash-lite` high. So eligibility is now a deterministic check, made on the server in `fixSemanticDuplicatesBatch` before the first merge: **the names must be spelling variants** (equal after removing separators and lower-casing, optionally differing by a final plural `s` / `es`) **and this computer must remember a high-confidence answer about the two openings on disk now**. The client's list is not trusted for either. A pair that fails is reported as `ineligible`, never run. A separator between two digits counts as part of the name, so `gpt-4-1` / `gpt-41` is not a variant; nor are `new` / `news` or `iphone-14` / `iphone-14s`. `window` / `windows` passes the name test, so for that shape the AI's answer about the pages' text is the only guard. Every other pair, including a high-confidence one, keeps the manual Preview → Merge gate.

Clicking it shows a confirm step naming exactly how many pages will be deleted, then merges them one after another with a live progress bar. Merges run sequentially server-side, so a pair whose page was already consumed by an earlier merge in the same run cannot error.

Beyond `ineligible`, each pair ends in one of three states, and since v3.53.0 they are **named separately** because they are different events: **merged**, **resolved by an earlier merge** (a page of the pair was already gone — see above), and **skipped** (the pair failed validation for some other reason, which is also the word used when *you* press Skip on a pair). Through v3.52.0 the first and third of those were both reported as "skipped", so a merge that never ran was shown back to you as a decision you had made.

**Undo:** the entire wiki is git-tracked, so a batch merge you regret is recoverable — but **not from inside the app**. See *How to actually undo a Health fix* below.

### Scale caps (baked into the code)

| Cap | Default | Configurable in |
|---|---|---|
| Max pages for a scan to run at all | 20,000 | hard-coded (contact maintainer to raise) |
| Max candidate pairs sent to the LLM, per run | 500 | Settings › AI model & keys › Spending limits (Pro) → Maximum candidate pairs per scan |
| Cost ceiling per scan (tokens) | 200,000 (raised from 50,000 in v3.72.1 — the old default could refuse a scan the 500-pair cap alone would have allowed) | Settings › AI model & keys › Spending limits (Pro) → Cost ceiling per scan |
| Batch merge | Spelling variants with a remembered high-confidence answer, confirm-gated | everything else is decided at the review desk, one merge per press |
| Max pairs per batch merge | 2,000 | hard-coded |

The batch merge is restricted to spelling variants with a remembered high-confidence answer and guarded by an explicit confirm step; every other pair keeps the per-pair gate at the review desk. Because the wiki is git-tracked, any batch merge is recoverable from a terminal (see *How to actually undo a Health fix* below) — that, plus the confirm step, is what makes a bulk operation acceptable here. Note the recovery is a git command, not an in-app button.

### Cost

Using the defaults on Gemini Flash Lite:

- A scan of 500 candidate pairs ≈ 200k tokens ≈ **$0.044**.
- A scan of 50 candidate pairs ≈ 20k tokens ≈ **$0.0044**.

On Claude Haiku 4.5 the cost is roughly **12×** higher — about **$0.52** for a default 500-pair scan.

All AI Health cost estimates (this scan, the broken-link fixer, and the orphan rescuer) are priced from the SAME table the rest of the app uses — `MODEL_PRICES_USD_PER_MTOK` in [`src/brain/llm.js`](../src/brain/llm.js), reached through its exported `getModelPrice(modelId)` accessor. A model with a TIERED price (`claude-haiku-5-5`) is estimated at its upper tier, because a scan's estimate has no per-call prompt sizes; what a finished scan reports as spent is priced call by call. There is no separate copy in `health-ai.js` to drift out of back up (there used to be — a 2026-04-dated table that had gone ~25% stale on the Gemini default and had no entry at all for any automatic-fallback model or for `claude-sonnet-4-5`; a scan running on any of those returned no price at all). The figures above are for the *default* model only — the actual estimate you see always reflects the model the app is currently configured to use.

If the active model has no published price, `estimateUsdCost` returns `null` and the estimate/plan payload additionally carries `priceKnown: false` and a `costNote` explaining why, rather than silently substituting a wrong number. `/next`'s `costReadout` (in [`src/public/next/views/domains.js`](../src/public/next/views/domains.js)) renders `costNote` verbatim in that case, falling through to the server-supplied sentence whenever `estimatedUsd` is null. (Through v3.40.0 the pre-redesign shell's `formatHealthCost` in `src/public/app.js` did the same thing — both frontends read `costNote` the same way; that shell was deleted in v3.41.0, leaving `costReadout` as the only renderer.) This covers every pre-run confirm dialog (semantic-duplicate scan, broken-link fix, orphan rescue) **and** every post-run readout — the broken-link and orphan-rescue plan previews ("Planning cost: …") and the semantic-dupe scan's "Done" summary all read `costNote` the same way, so an unpriced model shows the real sentence there too, not a blank string. There are THREE states here, not two, because a FREE model's price is **known** and it is zero. A free model returns `estimatedUsd: null` with `priceKnown: true` and a note saying it is free — deliberately not `estimatedUsd: 0`, because a numeric zero made the now-deleted `formatHealthCost` print `$0.0000`, the exact string this project's currency formatter exists to prevent (a rule `costReadout` still honours, for the same reason). An unpriced model returns `priceKnown: false`, which still means *we were not told*. The one deliberate exception is `/next`'s per-domain quick-action button badge: a full sentence would break that pill's layout, so `costReadout(est, { compact: true })` renders a short **"free"** or **"cost unknown"** according to `priceKnown`, instead of the server's longer note. `/next` does not currently display an actual post-run cost figure anywhere (the scan result stores `cost` but no view renders it) — a pre-existing gap in that frontend, unrelated to pricing coverage, not tracked here.

Two different situations reach that `null`, and they are not the same fact:

- **A model whose price we don't know.** For example an `LLM_MODEL` override in `.env` pointing at a model id `llm.js` doesn't recognise. Normal fallback-chain models and every offered model are covered, so this is rare. (A model retired from the catalogue — e.g. `claude-sonnet-4-5` since 2026-10-08 — is unpriced again; a saved pick of one is moved forward to its successor instead.)
- **A model that is genuinely free.** OpenRouter offers free models, and a free model is recorded as free by *membership*, never by being priced at zero — `getModelPrice()` deliberately keeps returning `null` for it. That is not an oversight: a `{input: 0, output: 0}` entry would be a truthy price, and a truthy zero price silently disables the batch-ingest budget cap that multiplies it. So a free model shows no dollar estimate rather than `$0.00`.

The estimate payload does not currently distinguish the two: the note a free model produces says the price is unpublished rather than saying the model is free. The scan still runs, and it still costs nothing. (The batch-ingest queue *does* distinguish them, and says so — the two surfaces are not yet consistent on this point.)

`priceKnown` itself has no reader in either frontend today — every consumer above checks `costNote`'s truthiness, which is sufficient. It's kept as a structured true/false alternative for a future consumer (a script, an API client, a UI that wants an icon rather than a sentence) that would rather not parse prose.

### What Phase 3 will NOT do

- Merge pairs that are related-but-distinct (e.g. `gpt-4` vs `gpt-4-turbo`). The LLM is instructed to err toward non-dupe when ambiguous.
- Touch `summaries/` as a merge target. A summary can never be the kept or removed page in a merge; link rewrites still go through summary pages (because summaries may link to the old slug and need to point to the new one), but the summary itself is never deleted or structurally modified.
- Batch-merge anything but a spelling variant with a remembered high-confidence answer. Everything else is one pair at a time, at the review desk, however many are found. A batch has an explicit confirm step, is capped at 2,000 pairs per run, and is recoverable via git — see *How to actually undo a Health fix*.
- Compare pages whose names neither share a word, look alike, are spelling variants, nor match as initials (`car` / `automobile`), or read past the first 500 characters of a page.
- Run without your explicit click. This is the only AI Health feature with a cost preview + cost ceiling, because it's the only one that scans the whole domain.

---

## Persistent dismissals (v2.5.1+)

Some flagged issues are not real problems — two pages the LLM thinks are duplicates that you intentionally keep separate, an orphan page you're planning to develop later, a broken link in a draft you haven't finished. Before v2.5.1, clicking **Skip** removed the issue from view but the next scan would re-surface it, forcing you to re-decide on every run.

In v2.5.1, dismissals persist.

### What you can dismiss

A **Leave as is** button appears on every review-only Health row:

- **Pages nothing links to** — pages with no incoming links (with or without ✨ Ask AI suggestions).
- **Broken links** that have no auto-fix suggestion — anything where AI couldn't propose a target, or you didn't accept the proposal.
- **Semantic-duplicate pairs** — **Keep both** at the review desk persists (this is the change that motivated the feature). Until the Health redesign, one across `entities/` and `concepts/` was deleted the next time the file was read, because its `folder: "mixed"` was looked up as a folder, so the pair came back. It holds now; a Keep both lost that way is gone from the file and has to be pressed once more.

Auto-fixable issues (broken links *with* a suggested target, folder-prefix violations, cross-folder duplicates, hyphen variants, missing backlinks) deliberately do **not** have a Leave as is button — the right action there is **Repair** or **Merge**, not skip. Until the next **Check again**, a row left as is stays in place and offers **Undo**.

### How it persists

Dismissals are stored in `domains/<your-domain>/wiki/.health-dismissed.jsonl` — one JSON line per dismissal. The file lives inside the wiki folder, which is already git-tracked, so dismissals **back up between your computers automatically** via the existing GitHub back up. Skip a pair on your laptop, run back up, the same pair stays skipped on your desktop.

The format is line-oriented and append-only, so concurrent dismissals on different computers merge cleanly through git's standard 3-way merge.

### The Left as is row

At the end of the **Your decision** lane, a **Left as is** row with a count pill lists every previously-dismissed item. Each row has **Bring back**, which restores an item to the active check. Hidden entirely if nothing is set aside.

The monitor inside **Scan details** carries a `left as is` line telling you how many issues are being filtered.

### Stale records

When you rename a slug or merge two pages, dismissals that referenced the old names become stale. The Curator silently prunes them on every Health scan — if a dismissal record points at a file or slug that no longer exists, it's dropped without bothering you. The `.health-dismissed.jsonl` file stays clean over time.

### Why this matters

A 2000-page domain typically produces 70–500 semantic-duplicate candidate pairs. Reviewing them once is reasonable; reviewing the same false positives every month is not. Persistent dismissals turn the Health panel into a true to-do list — once you've dispositioned an issue, it stops competing for your attention.

---

## Privacy — what leaves your computer

When you click **✨ Ask AI**, The Curator sends the following to whichever provider is active in Settings — Google Gemini, Anthropic, or OpenRouter:

- For **broken links**: a ~4 KB excerpt from the wiki page containing the broken link, plus a list of your wiki's page names (entities, concepts, and summaries — slugs only, not contents).
- For **orphan rescue**: up to ~4 KB of the orphan page's content, plus a list of entity and concept slugs (summaries are omitted). A 2000-page domain adds ~15 KB of slugs.
- For **semantic duplicates**: for each candidate pair, the slug + first paragraph (~500 chars) of each of the two pages. At 500 pairs that's roughly 500 KB of text across all batches, spread over ~25 separate LLM calls.

It does **not** send:

- The full text of any page
- Any other domain's content
- Your API key to anyone but the provider you configured
- Sources from the `raw/` folder

The provider's privacy policy applies to the excerpt and slug list you send. See:

- [Google Gemini API Terms](https://ai.google.dev/terms)
- [Anthropic Usage Policies](https://www.anthropic.com/legal/usage-policy)
- [OpenRouter Terms](https://openrouter.ai/terms) and [Privacy Policy](https://openrouter.ai/privacy)

OpenRouter is an aggregator, so a third party serves the request behind it. The Curator sends routing preferences that forbid OpenRouter from substituting a different upstream provider for the one the model you picked belongs to, so the request is served by the provider that model comes from. It does **not** send a data-collection preference of its own; whether an upstream may train on your requests is governed by your OpenRouter account settings and by that upstream's own policy. If your wiki content is sensitive, settle that against OpenRouter's current policy before pointing an AI Health action at it.

A one-time disclosure modal summarises this the first time you launch an ✨ AI action in a browser (a button in the AI help lane in the current interface; through v3.40.0 the pre-redesign shell's per-row **Ask AI** button read the same acknowledgement key, so a user was never asked twice regardless of which interface they used). Accepting it stores the acknowledgement in `localStorage` under the key `curator-ai-health-disclosure-seen-v1`.

---

## Cost

Broken-link suggestion is a small call:

- System prompt + excerpt + slug inventory ≈ **3–10k input tokens** (the bulk is slugs; scales with wiki size).
- Response ≈ **200 output tokens**.

Orphan rescue is slightly larger because it asks for up to 5 candidates with descriptions:

- Input tokens ≈ the same shape as broken-link (orphan page content + entity/concept inventory).
- Response ≈ **600–1000 output tokens** (5 × candidate block).

On the low-cost models each provider defaults to (Gemini 2.5 Flash Lite, Claude Haiku 4.5, or OpenRouter's Solar Pro 4 — priced close to Flash Lite at $0.09/$0.36 per 1M tokens), each per-row Ask AI click costs roughly **$0.0001–0.0005** — approximately one-thousandth of a cent to one-half of a cent. On one of OpenRouter's free models it costs nothing, and no dollar figure is shown at all — see the unpriced-model paragraph in the Phase 3 **Cost** section above.

The Curator does not aggregate or cache suggestions — each click is an independent call.

## How to actually undo a Health fix

**Health › Recent changes** (since 2026-11-07). Before any Health action changes a page — a merge (one pair, a batch of spelling variants, a family walk, same name in two folders, nearly the same name), a link repair, the AI broken-link or orphan fixes, a page-list rebuild, or a fix an agent made with `fix_wiki_issue` — The Curator saves a copy of every file it is about to change: both pages of a merge, every page whose links it repoints, and `index.md` when it is touched. If that copy cannot be saved, the action does not run.

At the end of Health, **Recent changes** lists what changed in the last 30 days: what it was, how many pages, and when. Each has an **Undo** button. Undo asks first, naming the pages, then puts every one of them back exactly as it was (byte for byte), and a deleted page comes back.

What Undo does **not** do, said plainly:

- **It works only on the computer that made the change.** The copies are kept on that computer, outside your knowledge folder, and never backed up. If Backup already carried the merge to another computer, that computer gets the pages back after both computers back up again.
- **It refuses if any of the pages changed since** — an edit, a later add, a backup from another computer, or a later Health change. It names the page and changes nothing: Undo puts back every page or none, and never overwrites a newer change. If a later Health change touched the same page, undo that one first.
- **It covers Health only.** Add, compile and an agent's `compile_to_wiki` writes are not recorded. There is no undo over the MCP; an agent can only tell you where the button is.
- **Copies expire after 30 days**, and the oldest go first if they pass 256 MB per domain (the newest is always kept).

If the app stops part-way through an undo, it finishes the undo the next time it starts, so the pages end as they were before the change.

**Older changes, or another computer.** Your wiki is also a git working tree if you set up Backup, and a git client pointed at your knowledge folder can browse that history. The Backup view itself has no revert control (`src/routes/sync.js` has none).

---

## How to disable

There is no global toggle. AI Health is gated purely on whether an API key is configured:

- **Remove every API key** in Settings → Disconnect. The ✨ AI actions disappear from the Health panel on the next scan. Any one key left in place is enough to keep them available.
- **Remove the `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` / `OPENROUTER_API_KEY`** values from `.env` if you only use the developer fallback.

The existing algorithmic Health fixes continue to work without any API key.

---

## Architecture notes (for developers)

### Chokepoint: one module, one invariant

All AI Health logic lives in [src/brain/health-ai.js](../src/brain/health-ai.js). The module has one non-negotiable invariant:

> **AI Health is READ-ONLY. It proposes fixes, it never writes to the wiki.**

Every mutation still flows through the existing `fixIssue()` in [src/brain/health.js](../src/brain/health.js) via `POST /api/health/:domain/fix`. The AI layer is a pure suggestion generator.

### Validation against hallucination

Before returning a suggestion to the UI, `suggestBrokenLinkTarget()`:

1. Parses the model's JSON response (with `jsonrepair` fallback for common LLM mistakes).
2. Checks `target` against the set of slugs actually present on disk (`entities/`, `concepts/`, `summaries/`).
3. If the model invented a slug that doesn't exist, it is coerced to `target: null` with `confidence: 'low'`, and the rationale is annotated to record the rejection.

This defence sits ABOVE the existing v2.4.0 model fallback chain, so a confused fallback model cannot leak a bad suggestion into the UI.

### The write path validates independently (v3.9.1)

The check above runs in the *suggestion* layer. Two write paths do not go through it, and both are now guarded in `health.js` itself:

- **`fixIssue(domain, 'brokenLinks', issue)`** — reached by the per-issue Fix button and by the MCP `fix_wiki_issue` tool. Until v3.9.1 its only test was `if (!issue.suggestedTarget)`, a plain truthiness check. The MCP path hands this function an object composed by a language model, so a model could retarget a link across the whole domain to a page that does not exist — manufacturing the very defect the tool exists to repair. `suggestedTarget` must now name a page that is actually on disk (a bare entity/concept slug, or `summaries/<slug>`); anything else is a no-op. The inventory is built once per fix-all run rather than per issue.

  It deliberately does **not** run the lexical-variant gate. A scan-emitted `suggestedTarget` comes from the scanner's own hyphen and prefix normalisation, which legitimately produces pairs the gate refuses — `[[e-mail]]` → `email` shares no whole word with its target. The gate exists to judge the AI planner's free-form guesses, not deterministic repairs.

- **`applyBrokenLinkFixes(domain, plan)`** — the bulk apply. Re-runs the lexical gate server-side; see the bulk section above.

`health.js` **imports** `isLexicalVariant` from `health-ai.js` rather than keeping a second copy. Two hand-maintained copies of one safety guard is what produced the v3.2.0 CRITICAL, so the gate has exactly one implementation reached from both sides. The READ-ONLY invariant above is unaffected — the import direction is `health.js` → `health-ai.js` for a pure predicate; `health-ai.js` still writes nothing.

### Provider-agnostic

`health-ai.js` calls `generateText()` from [src/brain/llm.js](../src/brain/llm.js), which dispatches to whichever provider the user has activated — Gemini, Anthropic or OpenRouter — with the full v2.4.0 fallback safety net. Swapping providers in Settings is picked up on the next AI action — no special code. Health runs on the **active** provider, which is also what add and Compile use; it is not separately configurable, and it does not follow the per-message model chosen in the Ask composer.

Because the provider is resolved through the same single chokepoint, adding OpenRouter required no change here at all. The one behavioural consequence worth knowing about is on cost, not on function: an OpenRouter free model has no published price, so the cost estimate is absent rather than zero — see the unpriced-model paragraph in the Phase 3 **Cost** section.

### Endpoint surface

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health/ai-available` | Frontend probe. Returns `{available, provider, model}` or `{available: false, reason}`. |
| `GET` | `/api/health/ai-settings` | Returns the user's `{costCeilingTokens, semanticDupeMaxPairs}`. |
| `POST` | `/api/health/ai-settings` | Partial update of the same fields. Values are clamped to sane ranges. |
| `POST` | `/api/health/:domain/ai-suggest` | Body: `{type, issue}`. Accepts `type: 'brokenLinks'` (v2.4.3+) or `type: 'orphans'` (v2.4.4+). |
| `GET` | `/api/health/:domain/semantic-dupes/estimate` | Phase 3 — runs pre-filter only, returns `{pageCount, candidatePairs, estimatedTokens, estimatedUsd, costCeilingTokens, ...}`. No LLM calls. |
| `POST` | `/api/health/:domain/semantic-dupes/scan` | Phase 3 — SSE stream. Events: `start`, `progress`, `pair`, `batch-error`, `done`, `error`. |
| `GET` | `/api/health/:domain/semantic-dupes/status` | Coverage and remembered pairs. No LLM call. |
| `POST` | `/api/health/:domain/semantic-dupes/forget` | Forgets this domain's remembered answers. Dismissals stay. |
| `POST` | `/api/health/:domain/semantic-dupes/preview` | Phase 3 — returns `{keepPath, removePath, mergedPreview, mergedLength, affectedFiles, affectedCount, totalLinksRewritten}`. `mergedPreview` is the start of the bytes Merge writes, links already repointed. READ-ONLY. |
| `POST` | `/api/health/:domain/semantic-dupes/merge-batch` | beta.15 — SSE stream. Body `{pairs:[...]}` (≤2000). Events: `start`, `progress` (`{done,total,pair,status}`), `done` (`{merged,skipped,errors,total,results}`), `error`. Registered as a write-op + file lock; concurrent sync/update/delete get 409. |
| `GET` | `/api/health/:domain/broken-links/estimate` | beta.16 — counts (unique / free / AI) + cost. No LLM. |
| `POST` | `/api/health/:domain/broken-links/plan` | beta.16 — SSE, READ-ONLY (makes LLM calls). Returns the retarget/strip plan. |
| `POST` | `/api/health/:domain/broken-links/apply` | beta.16 — SSE, DESTRUCTIVE. Body `{plan:[...]}` (≤20000). Write-op + file lock. |
| `GET` | `/api/health/:domain/orphans/estimate` | beta.17 — orphan count + cost. No LLM. |
| `POST` | `/api/health/:domain/orphans/plan` | beta.17 — SSE, READ-ONLY. Returns `[{orphanSlug, target, description, confidence}]`. |
| `POST` | `/api/health/:domain/orphans/apply` | beta.17 — SSE, DESTRUCTIVE. Body `{plan:[...]}`. Injects Related links; re-validates every slug on apply. |
| `POST` | `/api/health/:domain/fix-all-safe` | beta.17 — runs all deterministic fix types in one locked pass. Returns `{fixed, total, byType}`. No LLM. |
| `POST` | `/api/health/:domain/fix` | Existing endpoint. Applies any AI-suggested fix. New types: `orphanLink` (v2.4.4), `semanticDupe` (v2.4.5). |

No existing endpoint was modified. The `orphanLink` and `semanticDupe` fix types are pseudo-types — the scanner never emits them; they exist only as routing keys so AI-applied operations go through the same `fixIssue()` chokepoint as every other write.

## Health on Shared Brain read-only copy domains (`v3.0.0-beta+`)

If you've joined a Shared Brain (see [`docs/shared-brain.md`](shared-brain.md)), the shared wiki appears on your computer as a `shared-<slug>` domain. Health **scanning** works normally on these read-only copies — you can run a scan, see broken links / pages nothing links to / duplicates, and review them.

**Health fixing does NOT work on read-only copy domains.** Direct fixes via `POST /api/health/:domain/fix` would not propagate to other members and would be overwritten on the next pull. To resolve a health issue in the shared wiki, fix it upstream in your **personal opted-in domain**, then press **Send** on that Shared Brain's page in Team's brain. The fix gets pushed as a Delta and incorporated into the next combine.

This is the same read/write contract that the MCP write tools enforce — see [`docs/mcp-user-guide.md`](mcp-user-guide.md).
