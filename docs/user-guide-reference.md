# User guide: reference

The long reference parts of the [user guide](user-guide.md), moved here unchanged: the adding report (from chapter 8), Settings (16), choosing your AI model (16b), Wiki health (17) and Troubleshooting (18). Chapter numbers are kept.

---

### Understanding the adding report (what those "warnings" really mean)

When adding a source finishes, you may see a coloured banner at the top of the result panel that says something like *"Add finished — 12 notes"*. Despite the older "warning" label, **most of these entries are SUCCESSES, not problems** — they're the Curator's safeguards reporting what they caught and fixed for you. As of v3.0.1-beta.12, each entry is now categorised so you can tell at a glance what needs your attention.

There are four categories:

| Category | Icon | Colour | What it means |
|---|---|---|---|
| **Auto-fixed** | ✓ | green | The Curator detected something the LLM did wrong and **already fixed it**. Nothing for you to do — your wiki is cleaner than it would have been. |
| **For review** | ⚠ | amber | The Curator detected something it **can't auto-resolve**. Read the entry; you may want to act via Health or by re-adding. |
| **Attention** | ⚠ | red | Something material happened — usually source truncation. Read the entry; you may need to split the source or take other action. |
| **Info** | ℹ | blue | Contextual note. Usually safe to ignore. |

The banner's outer border colour matches the most-severe entry, so at a glance:

- **Green border** → everything's fine, the safeguards just did some work
- **Amber border** → one or more items need your review
- **Red border** → source truncation or similar — read the report

#### When one line represents many pages (v3.0.17)

Some issues can happen many times in a single add — for example, a dozen pages missing their `.md` extension, or several content batches that each had to be retried. Showing every occurrence as its own line would bury the few entries that actually need your attention under a wall of repeats. A real add that used to show 75 separate warning lines now shows 11.

So, any issue that happens **3 or more times** in one add is collapsed into a single summary line — e.g. *"12 page paths came back from the AI without the '.md' extension and were written correctly (a, b, c, …and 9 more)"* — instead of 12 near-identical lines. Below that (1 or 2 occurrences), you'll still see the individual entry, because at that count the specific page name is more useful to you than a summary.

**No detail is lost by grouping** — it only affects the warnings banner. Every page written during the adding, including every one folded into a grouped line, is still listed individually — with its full path and whether it was created or updated — in the change list shown above the warnings.

Two kinds of entries are deliberately **never** grouped, even when they happen many times: "Keeping both" near-duplicate notices, and a newly-injected "trunk" parent page. Both name a specific pair or page you may want to look at individually — folding them into one line would hide exactly the thing worth double-checking.

#### Full reference of ingest-report entries

| Entry text | Category | What it means | What the Curator did | What you should do |
|---|---|---|---|---|
| *"Outline had N `prefix-*` pages without a parent `concepts/<prefix>.md` — injected the trunk page (granularity-inversion fix)"* | ✓ Auto-fixed | The LLM created several specific sub-concept pages (e.g. `taste-as-moat`, `taste-as-judgment`) but skipped the obvious parent `taste`. | Auto-injected the parent concept page with a clean umbrella summary. | Nothing. You can edit the parent page later in Obsidian if you want richer content. |
| *"Outline omitted originator '<author>' — injected `entities/<slug>.md`"* | ✓ Auto-fixed | The source had a clear byline ("By Dr. X") but the LLM didn't create an entity page for the author. | Detected the byline + injected the missing author entity. | Nothing. |
| *"Outline used originator slug `entities/dr-tali-rezun.md` — redirected to canonical `entities/tali-rezun.md`"* | ✓ Auto-fixed | The LLM used a honorific-prefixed slug. | Redirected to the canonical slug so honorific variants don't pile up. | Nothing. |
| *"Page 'concepts/neural-networks.md' is a spelling variant of the existing 'concepts/neural-network.md' — redirected to canonical …; its content was merged into that page."* (also *"… of 'concepts/x.md', in the same AI reply …"* and *"… planned in the same add … so it is written once."*; grouped form at 3 or more) | ✓ Auto-fixed | The AI proposed a concept whose name differs from an existing page only by hyphens, capitals or a final plural. | Wrote it into the existing page. Everything that page held stays, and the new text it did not already hold goes into matching bullet sections or under *Merged from …*. | Nothing. If the two were really different ideas (`window` and `windows`), split the page by hand. |
| *"Hub linkification: added N wikilinks across M hub-shaped concept page(s)"* | ✓ Auto-fixed | The LLM wrote a "hub" concept page (one that enumerates many sibling concepts) using plain-text item names instead of `[[wikilinks]]`. | Detected hub-shape pages, found plain-text mentions of siblings, wrapped them in `[[brackets]]`. | Nothing — your hub now connects to all its items in Obsidian's graph. |
| *"The AI invented N extra summary page(s) (...) — merged into the canonical summary '...' instead of creating duplicates"* | ℹ Info | The AI wrote its content for a second, differently-named summary page instead of the one the file name always produces for this source. | Merged the extra summary's content into the canonical one and never wrote the duplicate to disk. | Nothing. Re-adding this same source will keep updating the one canonical summary, as intended. |
| *"Page path '...' was missing the .md extension — wrote it as '...'"* | ℹ Info | The AI returned a page path with no file extension (e.g. `concepts/some-idea` instead of `concepts/some-idea.md`). | Added the extension and wrote the page normally — previously this page would have been silently dropped. | Nothing. |
| *"N page paths came back from the AI without the '.md' extension and were written correctly (a, b, c, …and N more)"* (v3.0.17, the grouped form — appears once 3 or more pages hit this in one add, see "When one line represents many pages" above) | ℹ Info | Same issue as the row above, happening on 3 or more pages in this add. | Same fix, applied to every affected page — grouped into one line instead of listing it N times. | Nothing. Every affected page is still listed individually, with its full path, in the change list above the warnings. |
| *"The AI's first attempt at '...' came back unusable, so The Curator asked for a shorter version and saved that instead. This is real content, but it is briefer than the rest — open it and re-add if it reads too thin."* (v3.0.17) | ⚠ For review | The AI's first attempt at writing this one page ran past the response length limit, or came back unparseable. | Automatically retried with a strict "be brief" instruction, and that attempt succeeded. | Open the page from the domain's **Pages** tab. It's genuine content, just shorter than the rest of the wiki — re-add the source later if it reads too thin. |
| *"N pages had to be rewritten more briefly: the AI's first attempt at each came back unusable... (examples). These are real content, but they are briefer than the rest..."* (v3.0.17, grouped form) | ⚠ For review | Same as the row above, happening on 3 or more pages in this add. | Same brevity retry, applied to each page, grouped into one line. | Same as above — check the pages named as examples, or anything in the change list that reads unusually thin. |
| *"Outline proposed `concepts/X.md` — possible semantic near-duplicate (Jaccard 0.XX) of existing `concepts/Y.md`. Keeping both."* (also *"Outline planned two near-duplicate concept slugs …"*) | ⚠ For review | A new concept's name shares at least half its words with an existing one, and is not just a different spelling of it. Same words in a different order count here (`domain-knowledge`, `knowledge-domains`), even at Jaccard 1.00. | Kept BOTH pages. The Curator never merges these on its own: the names look alike, but the ideas are often different. | Open the domain's **Health** tab and press **Compare N pairs** beside *Possible duplicates*. The AI says whether they are the same idea; if yes, merge them at the review desk. |
| *"N of M wikilinks (X%) don't resolve to an existing page. Examples: ..."* | ⚠ For review | The LLM mentioned something that has no page, and no name close enough to mean one. `[[AgentLink]]` or `[[Model Context Protocol]]` for a page that exists are not in this count: The Curator points them at the page, whatever order the pages were written in. | Wrote the pages as-is with the broken links visible. | Open the domain's **Health** tab: **Find targets** beside *links point to pages that don't exist* finds the right page or turns them into plain text. |
| *"The summary `summaries/x.md` is missing a Key Takeaways section — the AI did not follow the summary layout."* | ⚠ For review | The model wrote no `## Key Takeaways` bullets; some write labels such as "Key Takeaways:" instead of headings. A missing `# Title` or source no longer reaches you: The Curator adds both itself, at no cost. | Left the page as written. | Open it from the domain's **Pages** tab, or re-add: if the model writes the section this time it is added, and nothing already on the page changes. The same model gets one more reading for this; after that the press is free and does nothing. |
| *"Two different sources map to the same summary name … — keeping both: this source's summary was written to `summaries/<name>-<6 hex>.md`"* (v3.84.0) | ⚠ For review | Two different files produce the same short summary name (long names that differ late, or names with no Latin letters). | Gave the second one its own summary instead of merging the two. | Nothing required; rename the source if you want a cleaner name. |
| *"Stub page created: `<path>` — AI failed to write content for this page"* | ⚠ For review | The LLM failed to generate content for a planned page even after the page-by-page fallback and the v3.0.17 brevity retry above. | Wrote a clearly-marked stub with the LLM's planned summary preserved. | Press **Write them** on the source's row under **Added recently** ([how](user-guide.md#pages-that-were-not-written-v4220)), or add the source again. |
| *"Page 'entities/talirezun.md' is a spelling variant of the existing 'entities/tali-rezun.md' — redirected to canonical …; its content was merged into that page."* (v3.81.0; grouped form at 3 or more: *"N pages came back under a spelling variant of a page you already have …"*) | ✓ Auto-fixed | The AI named a page slightly differently from one you already have — a missing hyphen, different capitals, or a title such as `dr-`. | Wrote the content into the existing page instead of creating a near-copy, and everything that page held stays: new text goes into matching bullet sections or under *Merged from …*. Before v3.81.0 this happened silently. | Nothing. |
| *"Page 'entities/trust-grader.md' already exists in the other folder as 'concepts/trust-grader.md' — redirected to canonical … (the page that existed first keeps its folder); its content was merged into that page."* (v3.81.0; grouped form at 3 or more) | ✓ Auto-fixed | The AI filed a page under `entities/` while a page of the same name already sat in `concepts/` (or the other way round). | Merged it into the page that was there first, so the wiki never holds two pages with one name; everything that page held stays. Before v3.81.0 this happened silently. | Usually nothing. If the existing page is in the wrong folder — a product filed as a concept, say — move the file into the other folder by hand (in Finder or Obsidian); the next add will then merge into it there. |
| *"The AI wrote N page(s) that were not in its own plan (...). They were kept — check them"* | ℹ Info | The LLM wrote a page it never listed in its own outline — sometimes a legitimate addition, sometimes a near-duplicate under a slightly different name. | Kept the page rather than silently discarding content you paid for. | Open it from the domain's **Pages** tab. If it duplicates an existing page, delete it (or merge it manually); otherwise, nothing to do. |
| *"Page 'X' could not be merged into 'Y' without losing text, so it was not written: 'Y' is unchanged and this page's content did not reach the wiki."* | ℹ Info | A last safety check found that combining the two pages would have dropped a line. This should be very rare. | Left the existing page byte-for-byte as it was and did not write the new page. | Re-add the source to try again. |
| *"The AI returned 'X' more than once with different text. Both are kept on that page: the earlier copy is under 'Merged from X'."* | ℹ Info | A short source's reply held the same page twice, with different words. | Kept both versions on one page instead of throwing one away. | Tidy the page if you want to. |
| *"Page 'X': N passages not added, because they looked mostly like what the page already says (for example '…'). A real new point can be among them: compare the source with the page."* (grouped form at 3 or more: *"On N pages (...), some new wording was not added …"*) | ℹ Info | The AI reused a page you already have and reworded what it says. | Kept what the page held and left out wording that looked like a repeat, so adds don't pile up near-identical text. This is a word count and it can be wrong: in one live check 17 of 19 new facts survived. | Compare the source with the page if the point matters, and add anything missing by hand. |
| *"This source was already added into this domain (same content), so existing pages kept their text and took no new wording (N passages left out) …"* | ℹ Info | A reading of an unchanged file ran only to fill a gap (a stub page, a missing Key Takeaways section). | Filled the gap, left every other page exactly as it was. | Nothing. |
| *"This source's content has not changed and this model has already read it, so no AI call was made and nothing was charged."* | ℹ Info | The same file, the same model, and no gap. | Nothing, at no cost. | Pick another model if you want a second reading. |
| *"This source's content has not changed, and <model> read it before. This reading added new pages and what was mostly new to a page; no existing text changed."* | ℹ Info | You read an unchanged file with a different model. | Added what that model found. | Nothing. |
| *"Source truncated to 80,000 chars (was X chars). Content past the cap not seen by the AI."* | ⚠ Attention | The source was longer than the 80k character cap. | Truncated the input and warned you. The pages it DID write are still good. | Split the source by chapter/section and re-add each part. Or wait for a future release with chunk-and-recombine support. |
| *"Could not extract text from `<file>`"* | ⚠ Attention | The PDF is encrypted, scanned (image-only), or malformed. | Refused the adding before anything was saved, so you can add it again. | Run OCR on the PDF (macOS Preview → Tools → Adjust Text → OCR, or `ocrmypdf` on the command line). Or copy the article text into a `.md` file. |
| *"'<file>': 3 of 4 pages hold no text (scans, pictures or blank pages), and were not read (pages 2 to 4)…"* (v4.22.0; also *"could not be opened"*) | ⚠ For review | Those pages of the PDF have no text to read. Said before the AI is called, and again here. | Read the other pages. | Run text recognition (OCR) on the PDF and add it again, if something is missing. |
| *"The full text of '<file>' was not kept: … Its pages were saved."* (v4.22.0) | ⚠ For review | The [kept text](user-guide.md#the-full-text-of-a-source) could not be written. | Saved the pages. | Fix the reason it names, then keep it from the domain's **Health** tab. |
| *"Refused an unsafe/malformed page path '...' — nothing was written"* | ⚠ Attention | The AI returned a page path that can never be a valid wiki page (e.g. empty, a folder with no filename, or containing characters that aren't allowed). This is rare and is a hard safety refusal, not an auto-correction. | Refused to write that one page — every other page from the same add still wrote normally. | That one page's content was lost. Re-add the source; if it recurs on the same source, open an issue — this shouldn't normally happen. |
| *"Claude / Gemini hit the output token limit (N tokens)"* | ⚠ Attention | The LLM's response was cut off mid-write and every automatic recovery attempt for that call was exhausted. Rare — most token-limit hits now recover automatically (see the batch and page entries below, and the planning-recovery entry further down). | Reported the failure honestly — this specific case is NOT transient, retrying the exact same call hits the same wall. | Split the source into smaller parts and add each separately. You can also **pick a model with a bigger output ceiling** in **Settings › AI model & keys** (Pro) — every model row shows its ceiling. On Anthropic, `claude-sonnet-4-6`, `claude-sonnet-5`, `claude-opus-5` and `claude-opus-4-8` allow 128,000 output tokens where the default `claude-haiku-4-5` allows 64,000; every Gemini model on offer allows 65,536. Switching *provider* is also worth trying for the same reason. See [§16b](#16b-choosing-your-ai-model). |
| *"Batch N of M was too large for the AI's output limit — wrote those pages individually instead."* (v3.0.17) | ℹ Info | A group of up to 4 pages the AI was writing together didn't fit in one response. | Automatically retried the same pages one at a time instead of as a group. Nothing was lost. Different from the "hit the output token limit" entry above — that one is an unrecoverable failure; this one is a normal, successful recovery. | Nothing. This just means the adding took a little longer than usual. |
| *"N content batches were too large for the AI's output limit — those pages were written one at a time instead. Nothing was lost; the adding just took longer than usual."* (v3.0.17, grouped form) | ℹ Info | Same as the row above, happening on 3 or more batches in this add. | Same per-batch recovery, grouped into one line. | Nothing. |
| *"The AI returned a page with no path — it could not be written."* (v3.0.17) | ℹ Info | The AI's response for one planned page arrived with no file path attached, so there was nothing to write it to. | Skipped that one page. Nothing else in the adding was affected. | That page's content did not make it into the wiki. Re-add the source, and check the result for anything that seems to be missing. |
| *"N pages came back from the AI with no file path, so they could not be written. That content did not make it into the wiki..."* (v3.0.17, grouped form) | ℹ Info | Same as the row above, happening on 3 or more pages. | Same skip-and-report handling, grouped into one line. | Same as above — re-add the source and check the change list for anything missing. |
| *"While planning the page list, the AI ran past its response length limit… The Curator asked again for a shorter plan and that succeeded, so the adding completed. Note that the retry explicitly asks for FEWER, broader pages, so the page list below is coarser than a first-attempt plan would have been… Planning took N AI calls instead of 1, and your source document was sent to the AI twice."* (or the same message opening with *"The AI's first page plan came back as malformed JSON"*) (v3.0.17) | ℹ Info | On a large or unusual document, the AI's first attempt at planning which pages to write either ran past its own response limit or came back malformed. | Automatically asked again with a stricter, more concise prompt, and that succeeded — the adding completed normally. | Nothing required. But be aware: because the recovery prompt explicitly asks for fewer, broader pages, the resulting wiki is genuinely **coarser** than a first-attempt plan would have been — some detail may be grouped under one parent page instead of getting a page of its own. If a topic feels under-covered, re-add to try again (the AI's output varies from run to run), or split the source and add the parts separately. |
| *"Adding a source is in progress for `<domain>` — please wait"* | ℹ Info | You clicked Backup, Update, or Delete-domain while adding a source was running. | Refused the conflicting operation with a 409. The Update / Backup / Delete buttons auto-grey while adding a source runs, so you usually won't see this. | Wait for the progress bar to finish, then retry. |
| *"Another process is already writing to `<domain>` (file lock held)"* | ℹ Info | The MCP via Claude Desktop tried to write while an in-app add is running. | Refused the MCP write — the in-app add takes priority. | Wait for the in-app add to finish. The lock auto-clears after 30 minutes if a process crashed; you can manually delete `<domain>/.write-lock` if needed. |
| *"This domain has grown large enough that the AI request had to be trimmed: N of M entity/concept pages were left out..."* | ℹ Info | **Very rare** — only appears on an extremely large domain (thousands of pages in a single folder), where the full list of existing page names would be too big for the AI to read in one request. | Kept only the most relevant existing pages in the AI's request instead of failing the adding outright. The full, untrimmed page list is still checked separately for near-duplicates after the AI responds, so this doesn't weaken duplicate protection. | Nothing, usually. If a near-duplicate page appears anyway, let the AI compare them: *Possible duplicates* in the domain's **Health** tab. |

Below the change list and warnings, you'll also see a compact **token & cost footer** — see the next section.

#### Understanding the token & cost footer (v3.0.17)

Below the change list and any warnings, a small line reports the real API usage for this specific add — not an estimate. It looks something like:

> `gemini · gemini-3.5-flash-lite   4 calls   38,204 in / 6,112 out   24,900 cached read`

Reading it left to right:

- **Provider · model** — which AI service and model handled this add.
- **N calls** — how many separate requests were made to the AI. A short document is usually 1 call; a longer one that needs the multi-phase pipeline (see above) makes several — one for planning, plus one per batch of pages.
- **X in / Y out** — input and output tokens. Input is roughly your source document plus the AI's instructions; output is the wiki pages it wrote back.
- **cached read / cache write** (shown only when non-zero) — on longer, multi-batch adds, The Curator reuses parts of the prompt across batches instead of re-sending them every time. "Cached read" tokens are the ones it reused — reading from cache costs a small fraction of a normal input token, so a large cached-read number is where the caching saving (see [docs/ingestion-pipeline.md](ingestion-pipeline.md) §8.1 for developers) actually shows up. "Cache write" is the one-time, slightly-more-expensive cost of setting that cache up on the first batch.

You don't need to act on anything here — it's informational, useful if you're curious what adding a source actually cost, or comparing providers.

### What is Jaccard similarity? (for the "Keeping both" entries)

Those entries mention a "Jaccard 0.XX" score. It measures how many words two page names share:

```
similarity = (words both names share) / (total different words across both)
```

| Pair | Shared | Different words in all | Jaccard |
|---|---|---|---|
| `the-human-touch` and `human-touch` | 2 | 3 | **0.67** |
| `phase-2-build` and `phase-1-build` | 2 | 4 | **0.50** |
| `expert-roundup-format` and `experts-roundup-format` | 3 (a final `s` is ignored) | 3 | **1.00** |
| `domain-knowledge` and `knowledge-domains` | 2 | 2 | **1.00** |

| What it finds | What The Curator does |
|---|---|
| Under 0.50 | Keeps both, no message. |
| 0.50 or more | Keeps both and adds a "For review" entry. **A high score never merges anything:** `domain-knowledge` and `knowledge-domains` score 1.00 and are different ideas. |
| Same name apart from hyphens, capitals or a final plural (`hand-off` and `handoff`, `neural-network` and `neural-networks`) | Writes the new page into the existing one, and no text the existing page held is lost. This is the one case merged on its own, and it is a test of the spelling, not of the score. |

Digits and single letters count as words, so `phase-1` and `phase-2`, or `plan-a` and `plan-b`, are never treated as one page.

#### Entities

The plural rule covers **concept** pages only. Entities are usually proper names, where a final `s` can be a different thing (`jones`). For entities, The Curator matches a missing hyphen, different capitals, a title such as `dr-`, and a page of the same name in the other folder, then writes into that page with the same no-loss rule. The **Compare pages for duplicates** scan in Health is the AI-judged tool for anything else.

#### When the AI reuses a page by its exact name

Nothing already on the page is lost, and new wording is added only when it says something new:

| Part of the page | What a later add does |
|---|---|
| Title | Stays. |
| Opening, `## Definition` and any other section | The text there stays first. A new sentence goes directly below it only if it is **mostly new**. |
| Bullets | A bullet that is mostly new is added. One that rewords the page is not. |
| `## Related` and the summary's link lists | A link to a new page is added. A link already listed is not added again, whatever its description says. |
| A section the page does not have | Added at the end of the page, if anything in it is mostly new. |
| A stub page that holds only the placeholder | Replaced by the real page. Once you have typed anything in it, it is yours and is not replaced. |

**"Mostly new" is a word count, with no AI involved:** at least half of a sentence's meaningful words appear nowhere on the page, or it holds a number the page does not have. Measured on three real re-add rounds, about 86% of what it left out really was a rewording and about 92% of new points were kept, so **it does leave out some real new points**, more often on a long page: in one live re-add check, 17 of 19 new facts survived and two were left out. The report says so each time (*"N passages not added"*). To see what went, compare the source with the page, and add anything missing by hand.

**What an AI agent saves for you (`compile_to_wiki`) is treated differently:** you asked for that text to be kept, so every list item, and everything in a section the page does not have, is added unless the page already has it word for word. Only new sentences in a section the page already has go through the "mostly new" test. The agent's reply names what was left out.

This rule covers a different source, or a changed version of one. An unchanged file adds nothing at all (see [Re-adding a source](#re-adding-a-source-and-why-its-safe)). To correct a section, edit the file: adding a source will not replace it.

### Related: things you might also see during add

These are status messages during the adding itself (not part of the report banner):

- **"Service busy — retrying in 9s… (attempt 2/3)"** — Gemini API returned HTTP 503 (overloaded). The Curator retries automatically with exponential backoff (3s → 9s → 27s), shown in amber on the progress bar while it waits (v3.0.17 — see *Understanding the progress bar* above). Add almost always succeeds after the wait. See [§19](#19-api-keys-cost--free-tier).
- **"AI is analyzing the document…"** — The LLM call is in flight. This can take 10–60 seconds depending on document size — watch the timer next to the progress bar rather than the percentage (see *Understanding the progress bar* above). Don't refresh.
- **"Phase 2: writing content, batch N of M…"** — Multi-phase add is processing a batch. Wait for it to finish.
- **"Could not extract text from PDF"** — See the table above.

## 16. Settings

**Settings has four tabs: General · AI model & keys · Knowledge folder · Trash.** It holds preferences only. Nothing is connected here; [Setup](#5-first-run--the-setup-panel) does that.

<a id="every-section-is-the-same-shape"></a><a id="the-page-is-four-numbered-steps"></a>

### The page — one sentence and four tabs

**Settings** is the gear at the bottom of the rail (**⌘,** in the Mac app). One sentence at the top says how this install stands: *"Up to date — v4.19.0. Your knowledge builds on Flash Lite 3.5 (Gemini). 3 things in the trash."* It may also say that an update waits, that an API key is missing, or that another model answers in place of yours.

| Tab | What you find there |
|---|---|
| **General** | Updates, text size, the menu bar icon, the map, the domain your agents write to by default, the system check |
| **AI model & keys** | Your API keys, the model that builds your knowledge, what Ask costs, spending limits |
| **Knowledge folder** | Where your domains live |
| **Trash** | What you deleted, until you restore it or delete it forever |

Every tab has the same shape: a short heading for each part, and one card of rows under it. A row is a name, one line of detail, and one control at its right: a switch, a choice of a few options, a list, or a button. The **ⓘ** beside **Settings** says what the open tab is for, and an **ⓘ** beside a heading or a row explains that part. The page opens on the tab you used last; a button elsewhere that sends you here opens the right one.

**Settings is one version, the same for everyone** (the Pro switch changes Home only). The rarer things are in closed folds: **All models and spending limits** (AI model & keys) and **Every check** (General). Warnings, costs and results are always in sight.

### General — updates, appearance, Pro and the system check

| Row | What it does |
|---|---|
| **This app › Software update** | Which version runs and whether a newer one exists, with **Check for updates**. While an update waits, the row shows only its install button. Its **ⓘ** is **Going back to an earlier version**. The end of its ⓘ says this install's facts (kind, version on disk and running, where updates come from) |
| **Appearance** | **Text size**, **Map beside Ask** (**Auto · Full · Light · Off**, [§9](#how-much-the-map-draws-on-this-computer); its **ⓘ** says what each costs the computer) and **Menu bar icon** (**Tray icon** on Windows) |
| **Agents › Default domain for agents** | [Below](#default-domain-for-writes) |
| **Checks › System check** | **Run system check**, with its result under the row |

#### Appearance

- **Text size**: four steps, for the whole app. Icons and buttons keep their size.
- **Menu bar icon** *(Mac app)* or **Tray icon** *(Windows app)*: a switch, off by default. While it is on, a second switch under it hides the Dock icon. What it shows, and why a new icon sometimes does not appear, is in [§6b](#6b-the-menu-bar-icon-mac-app); a short form of that warning stands under the card while it is on. A browser install has none, and the row says so.

The light and dark theme and **Pro** are on the rail. **Rename this computer** on **Backup** or in **Setup › GitHub and your computers**.

> **If your system asks for reduced motion**, The Curator follows it. Only the progress ring of a running add keeps turning: it is the sign that a paid job is still working.

#### System check

It answers *is the app itself set up correctly?*, and when something fails, whether the cause is your setup or your AI provider.

- **Run system check** is free, uses no network and never reads your wiki. It looks at the version, which install this is, your API key, the knowledge folder, your settings files, `git`, Backup and the log. The row shows a summary and every check that failed or needs you; the fold **Every check** lists all of them.
- **Verify AI connection** is on **AI model & keys**, under your keys: it makes one tiny paid call to your provider and asks first, with the price. It then says which model answered and how fast, or the exact error. That tells a wrong key from a provider that is down.

> **Mac app:** the **Git** row says *Not required by this build* and does not warn when `git` is missing, but **Backup needs it**. If Backup fails on a computer that never had developer tools, look there first ([§18](#18-troubleshooting)).

> **System check or Health?** System check: is the app working? [Health](#17-wiki-health): is my wiki clean? Details: [system-check.md](system-check.md).

#### Version and updates

**Settings › General › Check for updates** asks GitHub for the newest release and offers what to do. How an update works depends on your install; the end of **Software update**'s ⓘ names yours. Your wiki, settings and keys are never part of an update.

##### The browser install — updates are applied in place

If a newer version exists, press the install button and confirm with **Install and restart**. The page reloads by itself when the new version runs. Don't quit until it has finished. This works on macOS, Windows and Linux. In a terminal: `cd ~/the-curator && git pull && npm install`, then restart the server.

If the copy here is *newer* than the published one (because you work on the code), no update is offered: it would throw your own version away.

*"Restart needed to finish the update"* means that the files are new but the old program still runs. Quit The Curator and start it again.

##### The Windows app — it updates itself

The same screens as the Mac app below, from **Settings › General › Software update › Check for updates** or **Help → Check for Updates…**. What happens underneath is Windows' own:

| Step | What happens |
|---|---|
| **Download and install** | The new setup program is downloaded into `%LOCALAPPDATA%\TheCurator\updates` and checked: its size and SHA-256 against what GitHub publishes for it, and its version against the one offered |
| **Restart and finish** | The app closes, the setup program runs silently, and The Curator opens again on the new version |
| If Claude Desktop is connected | The update stops before changing anything. **Close the connection and update** ends that connection and installs; or quit Claude Desktop and press **Restart and finish** again |
| If it does not finish | A message box says so, and the app says it again when it next opens. Your data is never in the program folder; [downloading the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and running it repairs the app |
| If the program files are incomplete | The app does not start: *The Curator could not start*. Nothing was read or changed; [download the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and run it, and it finds your notes |
| Avoid | Signing out of Windows, or running the installer by hand, while The Curator is saving; and **Close the connection and update** while your agent harness is saving to your wiki. Either can cut that one save short ([the known limits](windows-app.md#updating)) |

Every message is listed in [errors.md → Updating the Windows app](errors.md#updating-the-windows-app). The details, including what has not yet been measured on a real PC, are in [windows-app.md § Updating](windows-app.md#updating).

##### The Mac app — it updates itself

You download the app only once. After that it fetches a whole new copy of itself, checks it and swaps it in.

| On screen | What has happened | What you do |
|---|---|---|
| **Update available** | Nothing yet | **Download and install**, or **Open the download page** to do it by hand |
| **Downloading**, with the size and percent | The new copy is arriving beside the old one | Nothing; keep using the app |
| **Update ready to install** | It is downloaded and checked. **Nothing has been replaced** | **Restart and finish** |
| The app restarts | The swap, in a few seconds | Nothing |

- **Leaving the page does not stop it**, and there is no cancel button.
- **It waits for your work.** You cannot start adding a source while the download runs, and if something is being written when you press **Restart and finish**, the app waits.
- **There is no security warning** on an update, unlike the first install.
- **What is checked:** the size and the sha256 fingerprint that GitHub publishes for the file, the version inside it, and that the app is intact. Apple has not checked the app; the protection is the fingerprint and the encrypted connection to GitHub.
- **If it fails**, the app says why, offers **Try again** and the download page, and the copy you are running keeps working. It tries a broken download three times by itself.
- **No checksum, no install** (v4.22.0; Windows already did this). If GitHub publishes no checksum for a release, the app does not install it: it says so, and you download it from the releases page.
- **From the menu bar:** **The Curator → Check for Updates…** does the same and shows the same progress in a small window. Closing that window does not stop the update.
- A copy for Apple chips stays one, and a copy for Intel stays one.

Our automatic tests replace a test copy of the app, never a really installed one.

Since v4.22.0 the app's own menus and file dialogs are in English on every computer (the other languages were removed to make the download smaller), and the app's window can no longer use the camera, microphone or location, which it never did.

#### Going back to an earlier version

**Updates only move forward.** There is no in-app rollback for either install — going
back is a step you take yourself, and it depends on which install you have.

**If you run the app from a repository checkout** (the browser install), going back
means checking out an older tagged version by hand:

| Step | What you do |
|---|---|
| 1 | Open a terminal in the app folder — `~/the-curator` unless you installed it elsewhere |
| 2 | Find the version you want on [the tags page on GitHub](https://github.com/talirezun/the-curator/tags) |
| 3 | Run `git fetch --depth 1 origin tag VERSION`, replacing `VERSION` with the tag |
| 4 | Run `git checkout VERSION`, then `npm install` |
| 5 | Restart the server |

Two things worth knowing before you do this: the installer that first set up this
checkout clones with `--depth 1`, so most tags are not already on your disk — step 3
fetches the one you name. And not every release carries a tag, so the newest tag can
lag a few releases behind the newest commit on `main`. `git` ignores your
domains, API keys and settings, also where they lie inside that folder, so they are
never touched when you move between versions. To come back to the newest version afterward, just
check for updates again — the normal update flow takes you forward from wherever you
land.

**If you run the packaged Mac app**, going back means installing an older build instead
of running a git command — see [mac-app.md § Going back to an earlier
version](mac-app.md#going-back-to-an-earlier-version).

### AI model & keys — your keys, your model, what it costs

Warnings come first, in both layouts: another model answering in place of yours, a model that is no longer offered, a key that fails, and a note while something is being written (keys and the model cannot change then).

| On the tab | What it holds |
|---|---|
| **Your AI model** | The model, what a typical article costs on it, where the choice came from, and a live-price warning when the price went up. **Use it** takes the recommended one while the fold below is closed |
| **Ask** | *Answers on Haiku 4.5* and what an answer costs |
| **Providers** | One row for each: **Ready** or **Not connected**, the last four characters of the key, and **Add key** or **Replace key**; under them, **Verify AI connection** |
| **All models and spending limits** (a fold; one press opens all of it) | The model's figures; **Change…** and the models that can build; **Used by**; the model that chooses pages; the two spending limits; and the list of every model of every provider |

A changed spending limit is said in words above the fold.

<a id="1--connect-a-provider"></a>

#### Providers — your keys

1. Press **Add key** (or **Replace key**).
2. Paste the key and press **Save**.

The row opens in place with the key field. **Disconnect**, in the same open row, removes a key completely. **Test this key** *(OpenRouter)* asks whether the key is valid; it costs nothing and says nothing about a single model.

**The first key you save decides which provider builds your knowledge.** A second key changes nothing until you choose a model under **Your AI model**.

You can connect **Gemini**, **Anthropic** and **OpenRouter**. [§16b](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh) says what is different about OpenRouter. Models on your own computer (Ollama, LM Studio) and OpenAI directly are not supported.

> Keys stay in `.curator-config.json` on this computer, readable only by you, and go only to the provider you call. They win over keys in `.env`. The Mac app and a browser install have separate files, so each needs the key once ([why](#moving-an-existing-wiki-into-the-app)).

<a id="2--your-ai-model"></a>

#### Your AI model

Adding sources, Health and **Save to wiki** all run on **this one model**.

- The picker lists every model measured for this job, from every provider you have connected. **Picking a model of another provider moves the bill to that provider.**
- The price is a range for a typical article, the same estimate that a domain's **Add** tab shows. The fold **All models and spending limits** adds the exact rates and when they were checked.
- **Where the choice came from**:

| The page says | It means |
|---|---|
| *follows the app default* | You have not chosen; an update may move you to a newer model |
| *You chose this one* | Updates leave it alone. **Follow the app default** undoes it |
| *Set by `LLM_MODEL`* | A setting outside the app wins over what you click here |
| *not the one running* | Your choice could not be used; pick again |

- **Cheapest measured** and **Recommended for add** name a model with its reason, each with **Use it**.

<a id="3--chat"></a>

#### Ask — what an answer costs

Ask can use **any** model you have connected, because a bad answer costs only that answer. You choose it in Ask's **Options** ([§9](user-guide.md#the-composer--length-and-model-selectors)); Ask remembers it on this computer. This row says which model answers next and what an answer costs. If it is a light model, a note names a stronger one.

<a id="4--all-models"></a>

#### All models (Pro)

*The heading keeps its old name because the app links to it: the list is for everyone.* Open the fold **All models and spending limits**; the last part is one table: name, price in and out, context window, and whether it can build a wiki.

- **Filters** (All, Can build, Measured, Free, and price bands) and a search by name.
- **The arrow beside a name** opens what was measured.
- **Test on my knowledge** measures a model on your own pages: nine runs, with the price before you start. It writes nothing and you can stop it. → [How it works](#test-a-model-on-your-own-wiki)
- **Worth testing for this job**: at most five models that could be worth a test.
- **Model lists**: when each provider's list was last refreshed, with a button to refresh or check it.

Prices are exact. If OpenRouter's current price is higher than the one we noted, every estimate uses the higher one.

#### If a model gets retired underneath you

Providers retire models. If yours does not answer, the app uses the next one of a short fixed list, so everything goes on working, and **tells you**: an amber **Using fallback model** stands at the top of this tab, with both names and a line when the new one costs more. On Gemini, every fallback costs more than the default. While it runs, every estimate names the model that really answers.

Update the app ([Version and updates](#version-and-updates)); a new release names a current model. If you plan a large add, pick a model yourself first. More: [model-lifecycle.md](model-lifecycle.md).

#### When the build model is no longer offered at all

If a check of the provider's list finds that your model is gone, three places say so: this tab (**Pick another build model**), a line in Ask, and the Add tab (*The build model is gone*) instead of an ordinary error. Choose another under **Your AI model**; that fixes all of them. If the list could not be checked, the app says nothing: not knowing is not the same as gone.

<a id="health--scan-limits"></a>

#### Spending limits (Pro)

*The heading keeps its old name because the app links to it.* The two fields are in **All models and spending limits**. They limit one thing: the paid comparison of pages in [Health](#17-wiki-health). The free check has no limit.

| Setting | Default | Change it when |
|---|---|---|
| **Cost ceiling per scan** | 200,000 tokens, about $0.03 on a low-cost Gemini model | A comparison refuses to start on a large wiki |
| **Maximum candidate pairs per scan** | 500 | You want a wider look, or a cheaper first one |

A comparison estimates its cost first. **Over the ceiling it does not start, and nothing is spent.** Health then offers **Open scan limits**, which leads here. A large domain needs several runs; each goes on with pairs not checked before. Limits that cannot be changed: [ai-health.md](ai-health.md#scale-caps-baked-into-the-code).

<a id="knowledge-base-folder"></a>

### Knowledge folder — where your domains live

One row with the path, **Copy** and **Choose folder**, and how many domains and pages are in it (**Your brain** lists them, so this tab does not). Every domain is a folder of plain Markdown: open this folder in Obsidian with *Open folder as vault* and you see the graph.

**Choosing another folder only points The Curator at it.** Nothing is copied or moved; move the folder yourself in Finder or Explorer first. It works at once, without a restart.

**You cannot change it** while something is being written to your wiki, or **while Backup is connected**: Backup keeps one folder. To change it, open **Backup**, press **Disconnect**, change the folder and connect again. If the folder changed in some other way, Backup stops before it sends anything and names the folder it belongs to.

| | Where it starts |
|---|---|
| **The Mac app** | `~/Library/Application Support/The Curator/domains` |
| **The Windows app** | `%LOCALAPPDATA%\TheCurator\App\domains` |
| **The browser install** | your install folder, e.g. `~/the-curator/domains` |

- **If no folder window opens**, a field appears: paste the full path and press **Use this folder**.
- **On Windows** the folder is checked against Windows' own rules (OneDrive, Controlled folder access, long paths, reserved names, network drives). A refusal says what is wrong; what to do is in [windows-app.md](windows-app.md#choosing-a-folder) and [errors.md](errors.md#choosing-a-folder-on-windows).
- **Your brain** has the same action, **Use existing folder**, while it has no domain.

#### Pick the folder that CONTAINS your domains

A knowledge folder holds **one folder per domain**, and each of those holds a `CLAUDE.md` and a `wiki/`. Pick the parent:

```
the-curator/
└── domains/          ← ✅ PICK THIS ONE
    ├── articles/     ← ❌ not this
    │   ├── CLAUDE.md
    │   └── wiki/
    ├── business/
    └── projects/
```

If you pick `articles`, the app looks inside it for domains and shows an empty list. It cannot tell why a folder is empty (wrong level, wrong folder, a drive that is not connected), so it says where it looked and offers **Go back to the previous folder**. That button only resets the setting; no file was ever moved. If your default domain does not exist in the new folder, choose it again under **General › Default domain for agents**.

#### Two installs, one knowledge folder

The Mac app and a browser install may use the same `domains/` folder, for example while you try the app.

- **Shared:** the folder and its Backup history. If one install already backs it up and you connect the other to the *same* repository, it joins that history. A *different* repository is refused ([details](sync.md#if-another-install-already-backs-up-this-folder)).
- **Not shared:** API keys, the GitHub token, the default domain, every other setting.
- **Use one at a time.** Nothing stops both from writing at once, and that can damage an add.

When a second Curator runs over the same folder, both windows show a banner at the top that says which one and on which port, by what it is: *the Windows app*, *the Mac app*, *the Linux app*, *an installed app* or *a terminal checkout* (the browser install). Before it warns, The Curator asks that port on this computer whether a Curator really answers there; a leftover note from a crashed or closed copy, or another program on that port, gives no banner and the note is removed. If the other copy does not answer in time, nothing is said. It only informs; nothing is blocked. It is checked when the page loads, and dismissing it lasts for that window. An ordinary quit clears it.

> ⚠️ **Closing the browser tab does not stop the browser install.** Its server goes on in the background. To stop it, right-click its Dock icon → **Quit**, or press `Ctrl + C` in the terminal you started it from.

> If your agents are connected and you change the folder in the **browser install**, their connection points to the old one; Setup then says **Needs you** with **Fix in Setup**. In the Mac app this cannot happen.

<a id="mcp-bridge--connect-a-client"></a>

### Agents — moved to Setup

Connecting agents, their skills and their instruction files are in **Setup › Agents** ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).

<a id="default-domain-for-mcp-writes"></a>

#### Default domain for writes

**General › Default domain for agents** decides where an agent saves when you say *"save this to my wiki"* and name no domain. With several domains, **Ask every time** is safer: pages written into the wrong wiki are easy to miss. With one domain, choose it.

#### The tool map — what your agents used

Every call an agent makes to The Curator is noted on this computer: the tool's name, the domain, whether it worked and how long it took. Never what you asked or what came back. It is never backed up or sent. Settings no longer shows it; `my-curator doctor` reads it, and [the MCP guide](mcp-user-guide.md) says where it is.

### Trash

Deleting a domain, a project or an agent's handoffs moves them to The Curator's trash. The tab shows how many things are in it, newest first: what each is, when it was deleted, what it held and how big it is. The end of the tab's ⓘ (**Folder paths**) says the trash folder and each item's origin.

Nothing empties the trash by itself. **Not everything you delete comes here:**

| What you removed | How to get it back |
|---|---|
| A domain, a project, handoffs | **Restore**, here, on the computer where you deleted it |
| A page that Health merged away | **Health › Recent changes › Undo**, for 30 days, on that computer |
| A change that Setup made to an agent harness | **Undo** in Setup, for 30 days, on that computer |
| A conversation in Ask | Not in the app |
| A brief you replaced by saving a new one | Not in the app |

For the last two, if a backup ran before, the old version is still in the history of your GitHub repository ([how to look back](sync.md#what-if-you-forget-to-back-up)).

**Restore** puts it back where it was. It never overwrites:

| On the row | Why | What to do |
|---|---|---|
| **Restore** | Its place is free | Press it |
| **Restore as ‹name›-restored** | Something with that name exists there now | Press it to get this one beside the other |
| No **Restore**, and a line about its domain or project | That was deleted too | Restore the domain or project first |
| A line that its origin cannot be read | It was deleted by a version before v3.76.0 | Move it by hand, below |

While something is being written to that domain, wait. **The trash is on this computer only**; Backup never sees it. What you restore is in your knowledge folder again, so the next backup carries it.

**Delete forever**, the bin on a row, is the one thing in The Curator that erases data for good. It says how much goes, and you type the name to confirm. There is no button that empties the whole trash.

**Restoring by hand.** The trash is a hidden folder, `.curator-trash`, in your Curator data folder; **Folder paths** (the end of the tab's ⓘ) shows its path. (In Finder, **⇧⌘.** shows hidden folders.)

| Entry | Move it into | Rename it to |
|---|---|---|
| `domains/<folder name>--<time>/` | your knowledge folder | the folder name |
| `projects/<domain>--<project>--<time>/` | `domains/<domain>/state/` | the project name |
| `scopes/<domain>--<project>--<name>--<time>/` (handoffs) | `domains/<domain>/state/<project>/`, or `domains/<domain>/state/` for the domain's own project | the name they were saved under |

A small `<entry>.origin.json` beside it says where it came from; you can delete that file afterwards.

## 16b. Choosing your AI model

You need not choose anything: the app starts on a low-cost model of the provider whose key you saved. This chapter is for when you want something better, cheaper or different.

On screen everything here is in **Settings › AI model & keys**. The model and **Use it** are on the tab; the prices per million tokens, **All models**, **Model lists** and **Test on my knowledge** are in **All models and spending limits** ([§16](#ai-model--keys--your-keys-your-model-what-it-costs)).

> **The defaults** are `gemini-3.5-flash-lite` (Gemini), `claude-haiku-4-5` (Anthropic) and `upstage/solar-pro4` (OpenRouter). With an Anthropic key the app **recommends Haiku 5.5** for adding sources; it is never chosen for you.
>
> **If your model was retired**, your choice moved forward and a note said so: Gemini 2.5 models to Flash Lite 3.5, older Claude models to Sonnet 5.5 or Opus 5.5, Granite and the free MiniMax M3 to Solar Pro 4.

<a id="ai-jobs-and-the-one-model-v3670"></a><a id="the-principle-two-jobs-not-one-setting-with-two-halves"></a>
### Two jobs, two choices

```mermaid
flowchart TD
    Q{What is the model<br/>being asked to do?}
    Q -->|Build the wiki| B[ONE model for the whole app,<br/>chosen in Settings.<br/>Only measured models]
    Q -->|Answer a question| C[Any model your key reaches,<br/>chosen in Ask.<br/>No measurement needed]
    B --> B3[At risk: wrong pages<br/>in your wiki, for good]
    C --> C3[At risk: one answer<br/>you can ask again]
```

| | **Building** | **Asking** |
|---|---|---|
| **Covers** | Adding sources, Health, Save to wiki, Shared Brain | Your questions in Ask |
| **You choose** | In **Settings**, once | In Ask's **Options**, as often as you like |
| **Allowed** | Models measured for this work | Everything your key reaches |
| **Kept** | On this computer | In this browser, for every conversation |

- **What you pick in Ask never changes what your next add costs.** Ask's choice wins for Ask, the Settings choice for everything else.
- **There is one building model, not one per feature**, because Health must judge your pages the way they were written. **Used by** (in the fold) lists the jobs that run on it.
- **Every paid action says its price first**, on its button or in a line under it (*Runs on Flash Lite 3.5 · ≈6k tokens · ≈$0.002*), and afterwards what it really cost. Without an API key these actions stay visible but cannot be pressed.

<a id="why-a-sticky-ask-choice-is-safe--every-answer-names-the-model-that-produced-it"></a><a id="what-that-small-dollar-figure-next-to-the-model-name-means"></a>
### Every answer says who wrote it and what it cost

The name comes from the provider's own bill, not from your setting. If the model you asked for was not available, the answer says which one answered and that you pay for that one. The cost of an answer is fixed when it is written, so it stays right when prices change later; answers from before v3.72.0 show today's price and say so. If a cost is not known, nothing is shown, never $0.00.

The same question can cost a hundred times more on one model than on another. In one conversation the cheapest Gemini model answered for $0.0001 and Opus 5 for $0.01.

### Picking, pinning, and following the default

**Picking a model sets the provider too.** The list shows every model you can build with, from every key you saved.

**Picking today's default also counts as choosing it**: an update no longer moves you. **Follow the app default** undoes that. If a model you chose is withdrawn, the app builds with that provider's default and says so. The four sentences that say where a choice came from are in [§16](#your-ai-model).

### Why you can't change the model during an add

An add makes twenty calls or more. Changing the model in the middle would plan a document with one and write it with another, throw away the shared part that makes later calls cheaper, and make the cost figure wrong. So the button waits until the run is finished. Ask's own picker always works.

### The honest limits — what we have measured, and what we have not

| | How many | What that means |
|---|---|---|
| **Measured by us** | 14 in v4.19.0: 5 Gemini, 6 Claude, 3 through OpenRouter. The live list is in Settings | Nine runs each with the app's real instructions |
| **Reachable through OpenRouter** | About 200, changing daily | Price and limits come from OpenRouter. Nobody has tested how well they do this job |
| **Measured by you** | Any OpenRouter model | Your own evidence, marked as yours |

**Not measured means not measured, not bad.** There is no "best" sort, on purpose: price, size, age and maker all pointed the wrong way in our tests. One model passed every formal check, was fast, and returned nothing usable in nine of nine runs. You can sort by cheapest, dearest, newest and largest context window, because those are facts.

### Why these models — the selection criteria

Each was run against the app's real instructions with real text. Measured were the price as billed, the longest answer it can write, whether it thinks first (**thinking is billed as output**), how often its answer can be read by the app, and how many pages it plans from one document. A model that did badly is shown with the reason, not hidden; a model nobody has run for a job is not offered for that job.

### What a model row tells you

| On a row | Meaning |
|---|---|
| **measured by The Curator** | We ran it nine times for this job |
| **measured on your knowledge** | You ran it on your own pages and it came back clean |
| **not measured** | Nobody has run it here |
| **Building your knowledge** | The one model in use |
| **cheapest** | The least expensive one available |
| **out-performed** | Another model at the same price did better; the row names it |
| **failed on your knowledge** | You tested it and it did not work; kept so that you need not test it again |
| A price, or **free** | Per million tokens in and out, as billed today, with the date it was checked |

Below that is one plain line: first the reason for any warning, then how many pages it plans, then how fast it was. A warning is never hidden. Press the row for the full note.

<a id="rows-are-short-by-default-now-and-the-note-is-one-click-away"></a>
**Finding a model in a long list:** search by name or maker, sort, and filter by provider, price and whether it can build.

### Why some models are flagged

- **`gemini-3.5-flash-lite`** returned unreadable data in 2 of 9 runs in August 2026 and in none of 12 real adds in November. A rare failed add is possible.
- **`claude-haiku-5-5`** costs five times more on any call over 100,000 tokens, and the first call of an add into a large wiki is that big. The row says so, and every estimate counts it.

A model that is not fit for building cannot become your building model, whatever you click; you can still use it in Ask.

### OpenRouter — one key, two lanes, and a model list you refresh

**OpenRouter** gives you models of many companies through one key and one bill. Two things are different:

- **For building**, only the OpenRouter models that were measured are offered, by us or [by you](#test-a-model-on-your-own-wiki).
- **For Ask**, the app fetches OpenRouter's list and offers everything that passes a set of checks.

**Saving an OpenRouter key does not change what builds your knowledge.** Choose one of its models if you want that. If it is your only key, the whole app runs on it.

#### The measured models, and which to pick

| Model | Good for | Measured |
|---|---|---|
| **Solar Pro 4** (`upstage/solar-pro4`) | The OpenRouter default, best all-round | 9 of 9 runs clean, about 23 pages planned per document. $0.15 / $0.60 per 1M tokens, as billed |
| **GLM 5.3 Flash** (`z-ai/glm-5.3-flash`) | The cheapest, and the automatic backup | $0.03 / $0.24, but slow |

Fewer planned pages means a less detailed wiki from the same document. Prices come from real bills: one model was listed at a third of what it cost.

*Kimi K2 0905 is no longer offered by OpenRouter (December 2026). If you had picked it, The Curator moved you to Solar Pro 4 and told you once.*

#### What each model did on real sources (7 Nov 2026)

Three real sources on an empty domain, one run each. "Facts" are details picked by hand that a reader would want kept.

| Model | Pages, long PDF | Facts kept: long PDF · short note · text file | Cost: the same three |
|---|---|---|---|
| **Gemini 3.1 Flash Lite** | 13 | 1/12 · 2/12 · 5/11 | $0.018 · $0.0025 · $0.012 |
| **Claude Haiku 5.5** | 19 | 11/12 · 7/12 · 10/11 | $0.018 · $0.003 · $0.014 |
| **Claude Sonnet 5.5** | not run | – · 11/12 · – | – · $0.061 · – |

Runs of one model differ a lot, so read each figure as a hint.

#### Facts captured on a large wiki (7 Nov 2026)

Six real sources added to a copy of a 3,407-page wiki, two runs each. 95 facts were written down before any model ran; two models judged without knowing who wrote the text.

| Model | Facts captured (judge A) | Strict judge B | Cost per source | Time per source |
|---|---|---|---|---|
| **Claude Haiku 5.5** | 88% | 78% | $0.020 | about 87 s |
| **Gemini 3.5 Flash Lite** (the Gemini default) | 39% | 24% | $0.033 | about 13 s |
| **Gemini 3.1 Flash Lite** | 28% | 16% | $0.026 | about 16 s |

This is why Haiku 5.5 is recommended for adding sources. It is one wiki and six sources, and Haiku 5.5 was also one of the judges; the stricter judge and a plain text search gave the same order.

<a id="why-two-standards--and-why-it-is-not-fussiness"></a><a id="can-the-app-just-test-a-model-for-you-now-mostly-yes--on-your-own-wiki"></a>

#### Test a model on your own wiki

If a model can be used in Ask but not for building, you can measure it yourself: **Settings › AI model & keys › All models and spending limits › Test on my knowledge**.

1. **A free estimate.** The app builds the real instructions from your own wiki. If a domain is too small for a fair test, it refuses.
2. **You confirm the time and the cost.** Nine runs take from six minutes to an hour, usually for less than a dollar.
3. **Nine runs.** Nothing is written to your wiki. The panel names the run that is going on, with a clock. **Stop** ends it; a stopped test is not kept.
4. **The result**, in words: *Done — no defect found in 9 runs. This model can now build your knowledge*, with **Use for building**, or how many runs failed and why.

How to read it:

- **"Repaired" is not a failure.** Some models wrap their answer in a way the app unpacks.
- **Nine clean runs are a good sign, not a proof**: a model that fails one time in three can still pass.
- **A run refused because the provider was busy counts as nothing**, neither good nor bad.
- **Look at the speed.** An add is forty calls or more, so minutes per call matter.

The model can then build **on this computer**; the result does not travel with Backup. It cannot overturn a bad result of ours. A failed test is kept too. If the model disappears from OpenRouter's list, the permission ends and the result stays.

<a id="what-the-test-panel-tells-you-while-it-runs"></a><a id="whats-checked-automatically-and-what-a-human-measures"></a>

#### What is refused automatically, before anyone measures anything

Some OpenRouter models never appear: those that cannot return structured data, whose price is known only after the call, whose name moves to a newer model by itself, that cannot write or hold enough (32,768 tokens for Ask, 131,072 for building), or that retire within 30 days. A model whose price rises with the size of a call is offered for Ask only.

Passing these checks means that nothing speaks against a model. It does not mean that it works.

#### Refreshing the model list

OpenRouter's list is fetched by itself when the app starts and the last one is more than 24 hours old. To do it now: **All models › Model lists**, then the refresh button *(in **All models and spending limits**; only with an OpenRouter key saved in Settings)*. **Why models were left out** says how many each check removed. On 2 September 2026, 218 of 421 were left.

A refresh that fails leaves your list as it was. While something is being written to your wiki it has to wait. Fetched models are for Ask only, until somebody measures them.

#### Free models — real, useful, and not unlimited

- A free model is never chosen for you.
- They share one pool, so a free model can be busy although yours is the first request today.
- OpenRouter limits free requests per day; the app shows your account's own limit. One large add is 40 calls or more.
- With a negative balance, even free models refuse.

They show no price, and a spending cap does not apply to them.

#### Free models and privacy — an open question, honestly

Your questions contain parts of your notes, and OpenRouter passes them to another company. Your OpenRouter account has a setting for providers that may train on your data; the app changes nothing about it. We could not verify whether free models need that permission. **So this guide does not say that free models are private, nor that they are not.** For sensitive sources, read OpenRouter's current policy first. The app never lets OpenRouter swap the model or the provider.

<a id="where-the-key-is-stored"></a><a id="one-thing-that-no-longer-applies-the-old-interface"></a>
**The key** is kept like the others, in a file on this computer that only you can read. **Test this key** is free and says whether it works, whether the account is out of credit, or whether OpenRouter could not be asked.

### The two promotional prices

`gemini-3.7-flash` and `gemini-3.6-flash` cost **$0.75 / $3.75 per 1M tokens until 31 December 2026**, then **$1.50 / $7.50**. The app switches by itself on that day and shows the rise beside the price. **A model you chose stays chosen**, so if the low price was your reason, note the date.

### Cost, honestly

Among the Gemini and Claude models the price goes from $0.10 / $0.50 to $5 / $25 per 1M tokens. Every row carries its own.

- **The newest Claude models count more tokens.** Haiku 5.5, Sonnet 5, Sonnet 5.5, Opus 5 and Opus 5.5 made 1.33 times as many input tokens from the same text as Haiku 4.5. The rows say so; the price does not include it.
- **Haiku 5.5 has two prices**: $0.10 / $0.50 up to 100,000 tokens in one call, and $0.50 / $2.50 above. A question is far below that; the first call of an add into a wiki of 3,300 pages is above it. An ordinary add cost a fifth to a sixth of what it costs with Haiku 4.5; into the large wiki it still cost less.
- **Sonnet 5.5** costs the same as Sonnet 5 ($2 / $10) and plans more pages. **Opus 5.5** ($4 / $20) costs less than Opus 5 ($5 / $25).
- **Thinking is billed as output**, also when you do not see it.

### What isn't available

- **Models on your own computer** (Ollama, LM Studio) for the app's own work. You *can* let such a model read your wiki through the MCP ([§13](#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252)).
- **OpenAI** directly. Some of its models are reachable through OpenRouter.
- **Gemini Pro**, left out because of its price.

### If you just want a recommendation

Your documents are not the ones that were tested. With that said:

- **You have an Anthropic key:** build with **Haiku 5.5**. It kept by far the most facts, for little money, but it is slower.
- **You have only a Gemini key:** the default is cheap and fast and keeps fewer facts. Use **Gemini 3.7 Flash** for your questions in Ask.
- **You want the most detailed wiki:** **Sonnet 5.5**, or an Opus model if cost does not matter.
- **A good split:** a cheap model for building, a stronger one for the hard questions.

---

## 17. Wiki health

**Health finds and repairs problems in one wiki.** Open **Your brain**, pick a domain and press its **Health** tab. The check is free, uses no AI, runs by itself and changes nothing.

At the top, **a ring counts your pages**: how many are fine, how many a free repair would fix, and how many wait for your choice, for example *284 pages fine · 16 pages in 3 free repairs · 12 pages in 3 choices*. Its centre says the share that is fine, rounded down, so *100%* really means all. **Check again** reads the wiki once more. Under the ring is one list.

- A page with a choice waiting counts there, even if it also needs a repair.
- The sidebar shows the same: **◆ N** when choices wait, **✓** when the wiki is clean, **○** when it was not checked yet or only free repairs are open.
- **In a read-only Shared Brain** you see the findings but no buttons: a repair would be overwritten by the next update. Repair it in your own domain and send it.
- What each AI action sends and costs, in detail: [ai-health.md](ai-health.md).

### The one list

```
 ┌───────────────────────────────────────────────────────────────┐
 │ (ring)  284 pages fine                      checked 2 min ago │
 │         16 pages in 3 free repairs              [Check again] │
 │         12 pages in 3 choices                                 │
 └───────────────────────────────────────────────────────────────┘
 ✓ Free repairs 3        no AI · nothing deleted [Repair 13 pages · free]
   Pages missing a link back · 9 pages                          ›
   Links written with a folder name · 4 pages · 4 links          ›
   The page list is out of date · 3 pages … [Preview the rebuild] ›
 YOUR CHOICES ◆3   (amber: these need you)
   Two pages may be the same · 2 pages · merging deletes 1 page [Review…]
   4 pages nothing links to                 [Suggest links | ≈ $0.003] ›
   6 links point to pages that don't exist  [Find targets  | ≈ $0.004] ›
 ○ Not checked yet
   Possible duplicates · names differ · not compared yet  [Compare 40 pairs | ≈ $0.06]
 ↶ Recent changes 2 · undo for 30 days                            ›
 ◷ Left as is 3                                                   ›
```

| Part | What it promises |
|---|---|
| **Free repairs** | No AI, no cost, no page deleted. **Repair N pages · free** does them all, except the page list, which you see first |
| **Your choices ◆** | Only you can tell. A row that deletes a page says so before you press |
| **Not checked yet** | An offer: the AI can compare pages whose names differ |
| **Recent changes** | Every repair of the last 30 days on this computer, each with **Undo** |
| **Left as is** | What you decided to leave, each with **Bring back** |

A row's **›** opens its list on the right, where each item has its own action. The eight checks are one line, for example *8 checks, 7 clear* (the ⓘ names the clear ones); when something was repaired is in **Recent changes**.

**Add publication dates** is a quiet row that appears when summaries state when their source was published. Recording that lets Ask answer *"my latest five articles"* by the real date. It is free. The drawer shows each date with the line it came from, and leaves out anything unclear; **Add N dates** writes one line into each summary and nothing else. **Undo** is in Recent changes.

### What it checks

| Row | What it means | What you can do |
|---|---|---|
| **Pages missing a link back** | A summary names a page that does not link back to it | Repair, free |
| **Links written with a folder name** | `[[concepts/rag]]` instead of `[[rag]]`; Obsidian shows these as two pages | Repair, free |
| **Summaries with untidy link lists** | [Below](#summary-link-lists-v3840) | Repair, free |
| **Broken links with a known target** | The link leads nowhere, and the check knows which page was meant | Repair, free |
| **The page list is out of date** | [Below](#index-gaps-and-rebuild-index-v3830) | **Preview the rebuild**, free |
| **Two pages may be the same** | Pairs the AI found | **Review…** ([below](#semantic-duplicates-v245)) |
| **Spelling variants** | `e-mail` and `email`, found by the AI and the names agree | Merge them together, after a question |
| **Same name in two folders** | `entities/google.md` and `concepts/google.md` | Merge; the entity page stays |
| **Nearly the same name** | `tali-rezun`, `talirezun`, `dr.-tali-rezun` | Merge ([below](#hyphen-variants--when-and-how-v301-beta3)) |
| **Pages nothing links to** | Not always a fault: later sources often link them | **Suggest links** (AI), or **Leave as is** |
| **Links to pages that don't exist** | Often a typo, or a page not written yet | **Find targets** (AI), or **Leave as is** |

*(v4.22.0)* When sources were added before their full text was kept, a quiet row says *134 sources have no full text kept · Keep… · free* ([what it does](user-guide.md#the-full-text-of-a-source)).

If an older version garbled the name of an original file (*Block Labsâ€ OCC.pdf*), a quiet row says *N original file names are garbled · Repair… · free*. You see the new names first; it can be undone in **Recent changes**.

### What a press does

| You press | What happens |
|---|---|
| **Repair N pages · free** | It runs at once and says what it repaired. It never merges or deletes |
| **Merge · deletes ‹page›**, in a row's drawer | The drawer closes and a question opens under the row. Nothing is deleted until you say yes |
| **Review…** on two pages that may be the same | Both pages side by side ([the review desk](#semantic-duplicates-v245)) |
| **Leave as is** | The item stays in place with **Undo** and does not come back in later checks |
| A button with a price | A question first, with what is sent and what it costs. Then a plan (*Nothing is written yet.*), then **Add these links** or **Apply** |

The answer always appears where you pressed. Nothing above it moves. If something fails, the row says so and offers **Try again** until you act. While one repair runs on a domain, its other buttons wait; you can work on another domain meanwhile.

**Every change can be undone** in **Recent changes** for 30 days, on this computer, all or nothing. It refuses if one of the pages changed since. The copies it needs may take 256 MB; above that the oldest changes lose their **Undo** earlier. Adding sources and saving conversations are not part of this.

### The AI help lane

Three rows use AI, and each shows its price on the button:

| Row | What the AI does |
|---|---|
| **Links to pages that don't exist** | Simple mistakes are fixed without AI first. The AI then matches the rest to real pages; links that match nothing become plain text |
| **Pages nothing links to** | For each page it finds the page that should most naturally link to it and writes a short line there. Pages without a good match are left to you |
| **Possible duplicates** | It compares pages whose names differ ([below](#semantic-duplicates-v245)) |

You always see the plan before anything is written. The first time, the app tells you what leaves your computer. Without an API key these buttons stay visible but cannot be pressed; everything else works.

### Summary link lists (v3.84.0)

Every summary ends with two lists: **Entities Mentioned** and **Concepts Introduced or Referenced**. Older versions put everything into the first one and sometimes wrote a line twice. The repair keeps one of two equal lines and moves a line to the list its page belongs to. No link is removed, and nothing outside the two lists changes. New sources are filed correctly, so you need this once.

### Index gaps and Rebuild index (v3.83.0)

Every wiki has an `index.md` with one row per page. Your agents read it to see what the wiki contains, so a missing row means that they do not know the page. Before v3.83.0 many pages never got one; today a gap comes only from a deleted page or a backup that lost a row.

**Preview the rebuild** shows how many rows are added, removed and kept, and how large the file becomes. Then **Rebuild the list**, or **Discard**. It is free and uses no AI. Descriptions you have are kept word for word. If the wiki changed after the preview, it refuses and asks you to preview again. Pages whose name cannot be linked are listed, not skipped silently.

> **In Obsidian** a complete `index.md` is one big hub in the graph. Add `-file:index` to the graph's filter to hide it.

### How to use it (step by step)

1. Open the domain's **Health** tab.
2. Press **Repair N pages · free**.
3. Go through **Your choices**. Merge what is really the same; **Leave as is** what you meant.
4. If you like, let the AI help with the rest.
5. **Back up now**, so that your other computers get the result.

### When to run it

After a large batch of sources, when the graph in Obsidian looks messy, and about once a month. Health never touches your original files or your conversations.

### Hyphen variants — when and how (v3.0.1-beta.3+)

The AI sometimes writes one name in two ways: `dr.-tali-rezun` and `tali-rezun`, `talirezun` and `tali-rezun`, `the-curtain` and `curtain`. The app prevents most of this when it adds a source; the rest appears under **Nearly the same name**.

Press **Review…**, look at the list (the page that stays is named first: no title, most hyphens, shortest), then **Merge**. Each page's text moves into the one that stays, every link is pointed at it, and only then are the others deleted. The app checks that no line is lost, or refuses.

### What a merged page looks like

Every merge that deletes a page works the same way: a duplicate pair, **Spelling variants**, **Same name in two folders**, **Nearly the same name**, and an agent using `fix_wiki_issue`. **A merge never loses text.** The page you keep stays the base, however long the other page is, and whatever the removed page said that the kept page lacks is added to it.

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

| From the removed page | Where it goes |
|---|---|
| Tags | Added to the kept page's tags. `type` follows the kept page's folder. **Nothing else in the kept page's frontmatter changes, byte for byte**, whatever your vault keeps there: nested values, dates, `due date`, `review.status`, `größe`, `日本語` |
| Bullets under a heading the kept page also has | Into that section, without repeats |
| Bullets in a standard section the kept page lacks (Key Facts, Related, Examples and the like) | A new section of that name |
| Its title, opening paragraph, prose, tables, code blocks and every other section | Under `## Merged from <page>`, whole and in order |
| A line the kept page has only in another case (`# Nvidia` beside `# NVIDIA`) | Under `## Merged from <page>` too: a capital can be a name. Only a bare link (`- [[nvidia]]`) counts as the same line, because it names the same page |

```mermaid
flowchart TD
    R[The removed page] --> Q{What is this piece?}
    Q -- "tags" --> T[Added to the kept page's tags]
    Q -- "a bullet under a<br/>matching heading" --> B[Into that section,<br/>without repeats]
    Q -- "anything else<br/>the kept page lacks" --> M["Under ## Merged from page,<br/>whole and in order"]
    Q -- "already on the<br/>kept page, line for line" --> S[Left out: it adds nothing]
    T --> K[The kept page]
    B --> K
    M --> K
    K --> D[Links repointed,<br/>then the page is deleted]
```

Good to know:

- **Headings move down a level under `## Merged from`** (`## Enforcement` becomes `### Enforcement`), so a later add treats the block as one section and leaves it alone. Nothing inside a code block changes.
- **Links to a heading or a block of the deleted page still work** in almost every case: the heading is on the kept page now, one level down, and a block id (`^abc`) moves as written. When a link names a heading or block the kept page does not show, the merge's outcome says how many (*2 links name a heading or block the kept page may not have.*).
- **Merging twice repeats nothing.**
- **A bullet with its own words stays, even when its link is already listed.** `- [[alice]] left in 2005` goes under `## Merged from` if the section has `- Founded by [[alice]]`.
- **The removed page's `created` and `updated` dates are not carried.** The kept page keeps its own.
- **The text is moved, not rewritten.** `## Merged from` can read like two pages side by side, and tidying it is yours to do.
- **A later add of the same page follows the [add rules](#when-the-ai-reuses-a-page-by-its-exact-name)**: it adds what is mostly new to the kept page and does not replace its text.

#### Which links a merge repoints

Every link that names the deleted page, in every form an Obsidian vault or a plain markdown folder writes, now names the kept page. The heading, block and display text stay as you wrote them:

| Before (the deleted page is `old`) | After (the kept page is `kept`) |
|---|---|
| `[[old]]`, `[[old\|Alias]]`, `[[entities/old]]` | `[[kept]]`, `[[kept\|Alias]]`, `[[kept]]` |
| `[[old#Heading]]`, `[[old#^block-id]]`, `[[old#Heading\|Alias]]` | `[[kept#Heading]]`, `[[kept#^block-id]]`, `[[kept#Heading\|Alias]]` |
| `![[old]]`, `![[old#Heading]]` (embeds) | `![[kept]]`, `![[kept#Heading]]` |
| `[text](old.md)`, `[text](../entities/old.md#anchor)`, `[text](entities/old.md "title")` | the same link to `kept.md`, written the same way (relative stays relative) |
| `[text](My%20Old.md)`, `[text](<My Old.md>)` | encoded stays encoded, angle brackets stay |
| `[label]: ../entities/old.md` (a reference definition) | `[label]: ../entities/kept.md` |
| a property in the page's frontmatter, such as `related: "[[old]]"` | `related: "[[kept]]"`; nothing else in the frontmatter changes |
| an Obsidian canvas: a card showing `entities/old.md`, and links written in a text card | the card shows `entities/kept.md`; the text card's links follow |

Links in a table (`[[old\|Alias]]`), in another case (`[[Old]]`), without `.md` (`[text](old)`) and in a quote or callout are repointed too.

**Never changed:** a link inside a code block (fenced, or indented four spaces) or inline code (`` `[[old]]` ``), which is an example rather than a link (Health does not count those as links either, so one never shows up as broken), web addresses, a different page with a similar name, and anything in `.obsidian`, `.trash` or another dot-folder. A bare `[[old]]` that reaches a different page of the same name in another folder (Health reads `entities/` first, then `concepts/`) stays, because it never named the deleted page. Every file a merge changes, canvases included, is copied first, so **Undo** in Recent changes puts it back.

**A merge done by an old version** (before v3.91.1) kept less: the removed page's opening, prose and tables could be lost. The app cannot bring that text back. If Backup ran before the merge, git's history in your GitHub repository still has the old page.

### Semantic duplicates (v2.4.5+)

Some doubles only a reader can see: `rag` and `retrieval-augmented-generation`. The row **Possible duplicates** lets the AI compare pages whose names look alike or where one is the other's initials.

1. **Compare N pairs**, with its price, usually $0.005 to $0.03. One run takes the next 500 pairs; the answers are remembered on this computer, so the next run goes on from there and no pair is paid for twice. A large domain has thousands of pairs; on a very large one the 100,000 most alike are compared.
2. What it finds appears in **Your choices** as *Two pages may be the same*. Press **Review…**.

**The review desk** shows one pair at a time, both pages side by side:

```text
Pair 3 of 45   12 decided · 33 left                  Previous  Next  Done
(Different names)  The AI says: "Both pages describe the protection of…"
┌ Goes away ────────────────────┐ ┌ Stays ────────────────────────────┐
│ data-privacy                  │ │ privacy-and-data-protection       │
│ concepts · 4 links · 1.1 KB   │ │ concepts · 11 links · 3.4 KB      │
│ the page's text               │ │ the page's text                   │
│ Read full page                │ │ Read full page                    │
│ Keep this one instead         │ │                                   │
└───────────────────────────────┘ └───────────────────────────────────┘
[Keep both] [Merge into privacy-and-data-protection]
```

| Button | What it does |
|---|---|
| **Merge into ‹page›** | Merges, and deletes the page marked *Goes away* |
| **Keep both** | The pair does not come back. **Undo** is beside it; later it is under **Left as is** |
| **Keep this one instead** | Makes the other page the one that stays |
| **Next** · **Previous** | Moves on without deciding |
| **Done** | Back to the list. Undecided pairs wait for you |

**Why Merge opens late.** You must have had both pages on screen for a moment (half a second, two seconds on a touch screen). It also does not react to a pointer that already rested on it, and there is no keyboard shortcut. This is on purpose: 56 quick clicks on one spot once merged four pages nobody had read. If a page changed while you were reading it, the merge is refused and the new text is shown.

**When several pairs share pages**, the desk offers them as a family: first you choose the page that stays, then you decide about the others one by one. It says plainly when the AI never compared two pages: that A is like B and B like C does not mean that A is like C. **Keep all N apart** is for a family of different things that only look alike. You can stop at any time. A merge may settle other pairs at once; they are marked *settled by another merge*.

**Compare all N** does everything that is left as one job. It asks once, with pairs, price and, where we measured it, the time. **That one yes may be more than your limit for one run**, and the question says so when it is. It runs on while you work, shows what it has spent, and has **Pause**, **Resume** and **Stop**. It stops by itself at 120% of what you confirmed, also when a dearer model has to answer in place of yours (on a model without a published price, tokens are counted instead), pauses when your provider says that you are out of credit, and never starts again by itself after the app was closed. One such job runs at a time.

**Merging the spelling variants together.** Pairs like `hand-off` and `handoff`, where the AI was sure *and* the names are the same word, have their own row, **Spelling variants**. One question, then all of them.

**How good it is.** The AI is asked whether two pages are about *the same subject*, not whether they are related. On 100 real pairs, with Claude Opus 5.5 as the reference:

| Model | Called the same | Wrong, by the reference | Missed, by the reference |
|---|---|---|---|
| **Claude Haiku 5.5** | 32 | 6 | 4 |
| **Gemini 2.5 Flash Lite** (retired; the current default was not measured) | 19 to 25 | 4 to 6 | 9 to 17 |

One sample from one wiki. A light model misses more and may answer differently on another day. If that matters, choose a stronger model; every pair is then compared again and paid again.

**What it cannot find:** pages with no likeness in their names (`car` and `automobile`), and pages whose openings differ, because the AI reads only the first 500 characters of each. **Forget all comparisons**, in the row's drawer, throws the remembered answers away, so the next comparison starts over **and costs money again**. Pairs you kept apart stay apart. Pairs that could not be compared because a call failed are simply tried again in the next run.

The size of one run and its cost ceiling are in **Settings › AI model & keys › Spending limits** ([§16](#spending-limits-pro)). Over the ceiling a run does not start. All the details: [ai-health.md](ai-health.md).

### Persistent dismissals (v2.5.1+)

Not every finding is a fault. **Leave as is**, and **Keep both** at the review desk, set it aside for good: it does not appear in later checks. **Left as is**, at the end of the list, shows all of them, with **Bring back**. (**Cancel** inside a question only closes the question.)

This choice travels with Backup, so your other computers do not ask again. If one of the pages is renamed or deleted, the entry disappears by itself.

---

## 18. Troubleshooting

### Reading an error message *(v3.99.2)*

Every error The Curator shows is a plain sentence: **what happened**, **whether anything was lost or charged** (only when it knows for sure), and **the one thing to do next**, naming a button on that screen. Under many messages there is a second, smaller grey line:

```
Technical detail (for support): 401 {"type":"error","error":{"type":"authentication_error",…}} (code: ai-key-rejected)
```

| Part | What to do with it |
|---|---|
| The technical text | Nothing, unless you ask for help: then copy the whole line into your message. The Curator removes the tokens and keys it recognises, and your home folder's name, before showing it |
| `(code: …)` | Search the **[error catalogue](errors.md)** for it: every code has a row saying what it means and what to do |

The messages people meet most often:

| You see | What it means | What to do | In the catalogue |
|---|---|---|---|
| *"GitHub did not accept the GitHub token saved for Backup…"* | Backup's GitHub token expired or was deleted. Nothing was lost | Replace it in [Setup › GitHub access](#github-access); **Fix in Setup** beside the message opens the row | [`sync-token-rejected`](errors.md#backup) |
| *"GitHub didn't accept the GitHub token for this Shared Brain…"* | The GitHub token a Shared Brain connection uses expired or was deleted | Replace it in [Setup › GitHub access](#github-access); **Fix in Setup** beside the message opens the row. You stay the same member | [`github-token-rejected`](errors.md#shared-brain) |
| *"[Provider] didn't accept the API key saved in The Curator…"* | The AI provider refused your key. That request was not charged | **Settings › AI model & keys › Replace key** | [`ai-key-rejected`](errors.md#ai-providers-and-keys) |
| *"Your [provider] account has run out of credit…"* | The account has no credit left. That request was not charged | Add credit on the provider's website, or switch provider in **Settings › AI model & keys** | [`ai-no-credit`](errors.md#ai-providers-and-keys) |
| *"The Curator isn't responding…"* | The page cannot reach the app: it is restarting, was closed, or the computer slept | Wait a few seconds and try again; if it does not come back, quit The Curator and open it again | [`server-unreachable`](errors.md#the-curator-itself) |
| *"The Curator was updated, but the previous version is still running…"* | The update is on disk, but the old version is still the one running | Quit The Curator and open it again | [`server-outdated`](errors.md#the-curator-itself) |

A message with **no code** was written for that one situation and explains itself (for example adding a source refused with *"Nothing was sent to the AI and nothing was charged"*, below). If a message keeps coming back, **Settings › General › Run system check**, then send the technical detail line to support.

### Mac app

**macOS refuses to open it — *"Apple could not verify 'The Curator' is free of malware"***

Expected at the first install, and nothing is broken: [First start, screen by screen](mac-app.md#first-start-screen-by-screen).

**If instead it says *"is damaged and can't be opened"*** with no Open Anyway button at all,
that is a different and older fault — builds up to `v3.30.0` shipped a broken signature.
Download `v3.31.0` or later.

**The app opens completely empty — no domains, no wiki**

That is the expected first-launch state, not a fault. The app never goes looking for a
wiki you already have; it starts empty and waits for you to say where yours is. Go to
**Settings › Knowledge folder** and point it at your existing `domains/` folder — everything
appears at once. [§3b](#moving-an-existing-wiki-into-the-app) has the three-step path.

**"The Curator is already running" when I open it**

One copy at a time, on purpose. The existing window is brought forward — check your other
Spaces or click the Dock icon. Note that closing the window with `⌘W` or the red button
only **hides** it; the app is still running. To actually stop it, quit with `⌘Q`.

**Claude Desktop can't see the MCP tools after setting up from the app**

The most likely cause is **App Translocation**: macOS runs an unsigned app that is still
sitting where it was downloaded from a randomised read-only location, and from there the
app cannot write the small launcher that Claude Desktop needs to start the MCP server. The fix
is the ordinary one — **drag The Curator into `/Applications`** (the `.dmg` includes a
shortcut for exactly this), then quit and reopen it, then re-run the setup
(**Fix in Setup**). Running the app straight out of `~/Downloads` has the same
problem, for the same reason.

**I turned on the menu bar icon and nothing appeared**

Three separate things can swallow a new menu bar icon on a modern Mac, and macOS gives the app
no way to find out which one happened — so it cannot tell you. Check all three: it may be
**pushed off the edge** behind the notch (quit some other menu bar apps and look again), a
**menu bar organiser** such as Bartender or Ice may have filed it into a hidden section, or the
**menu bar items permission** in System Settings → Privacy & Security may be withholding it.
[§6b](#6b-the-menu-bar-icon-mac-app) has the same list.

**I chose "On, hide the Dock icon" and the Dock icon is still there**

That is current behaviour, not a fault. The setting is remembered, and the app deliberately
does the safe half of it — menu bar icon on, Dock icon left alone — because the macOS call that
hides the Dock icon has a return path that is reported broken and could not be tested. See
[§6b](#6b-the-menu-bar-icon-mac-app).

**The app is heavy, or leaves files behind** *(v4.19.0)*

The desktop app keeps no web cache: it used to store a copy of the app's own pages and of your wiki and project replies at every launch (842 MB on one Mac), none of it ever used again. The first start after the update removes that old folder quietly, in the background; sign-ins and settings are not touched. A Time Machine or other backup made earlier may still hold the old copy. A hidden window does no page work, and the two once-a-minute background looks rest until something changes. Before each release the server's idle cost (processes started, bytes written, memory) is measured against a budget ([operations](dev/operations.md)); the Electron window itself is **not** measured by that check, and the packaged app was **not tested** for it.

**Backup fails in the app with a git error**

Backup uses `git`, and the app does not bundle one. On a Mac that has never had
developer tools installed there may not be one. Run `xcode-select --install` in Terminal
once, then try Backup again. The **Git** row in System check does not warn you about this in
the app — see [§16 → System check](#system-check).

**Updates in the app**

The Mac app installs its own updates — **Settings → General → Check for updates**, or the
**The Curator → Check for Updates…** menu item. It downloads the new version, checks it, and
restarts into it, with **no security warning to click through**. Nothing of yours is touched.
[§16 → Version and updates](#version-and-updates) has the whole flow.

If the update fails, it says why in plain language and the copy you are running keeps working
— the new version is never put in place until every check on it has passed. The
[Releases page](https://github.com/talirezun/the-curator/releases) stays available as a manual
route if you would rather use it.

### Everything else

**A red banner says "The Curator can't read its settings file" (or "its Shared Brain connections file")** *(v4.1.2)*

A settings file is damaged: it is not valid JSON (often a hand edit with a missing comma), has the wrong shape, or this computer did not let the app open it. Before v4.1.2 the app treated such a file as empty and the next save erased everything in it. Now it never saves over it: every change is refused (*"…could not be read, so nothing was saved…"*) and a byte-for-byte copy is kept beside it in The Curator's data folder, named `<file>.unreadable-<12 letters and digits>`. The banner stays until the file can be read.

| File | What it holds | Start fresh forgets |
|---|---|---|
| `.curator-config.json` (settings file) | Your API keys, where your knowledge folder is, your other choices | All of those: set your keys again, and point Settings › Knowledge folder at your folder again. The folder itself and its pages are not touched |
| `.sharedbrain-config.json` (Shared Brain connections file) | Your Shared Brain connections and their tokens | Every connection: join each Shared Brain again. Your wiki pages and read-only copy domains are not touched |

Two ways out: **fix the file by hand** (open it in a text editor and correct the JSON; the banner clears when you come back to the window), or press **Start fresh** on the banner and confirm. Start fresh moves the damaged file aside (the kept copy stays) and the next save starts a new, empty one. If the banner says the app *can't open* the file, there is no Start fresh: check the file's permissions in The Curator's data folder, then quit The Curator and open it again. **System check** shows the same state in its settings-files row. In the browser install the data folder is the `the-curator` folder; for the apps see [mac-app.md](mac-app.md) and [windows-app.md](windows-app.md).

**"command not found: page" when I type `node src/server.js`**

Node.js is not installed, or the terminal can't find it. Download it from [nodejs.org](https://nodejs.org) (LTS version), install it, then close and reopen your terminal.

**"No LLM API key found" error when starting the server**

No API key is configured. Open the app in your browser and use **Settings › AI model & keys → Add key → Save** (the Setup panel links you straight there). If you prefer to use a file, check that `.env` exists in the `the-curator` folder with `GEMINI_API_KEY=your_key_here`.

**The server starts but `http://localhost:3333` shows "This site can't be reached"**

The server stopped or crashed. Go back to your terminal and run `node src/server.js` again.

**The app animates when I switch sections, and I don't want motion**

The Curator honours your operating system's **Reduce motion** setting. Turn it on (macOS: System Settings -> Accessibility -> Display -> Reduce motion) and every animation in the app stops: the section-change transition and the wizard panels. The progress ring is the one deliberate exception -- it stops rotating, but keeps a slow fade so you can still tell that a long job is running rather than stuck.

Ask's streamed text was never an animation and is unaffected: words appear as the model writes them, and there is no blinking cursor or typing effect to switch off.

You do not need to restart the app; the change applies as soon as you switch the setting.

**The interface looks completely different / I want the old one back**

You come from a version before v3.9.0. Nothing moved on disk: same domains, same wiki, same settings. Where things are now: [§7](#where-did-that-tab-go). The old interface was removed in v3.41.0.

**The app opens to a blank page, or a panel says "could not finish loading"**

Rare, but it can happen after an update if a file didn't download completely. Instead of an empty window you'll get a panel headed **"The Curator could not finish loading"**, with the technical error at the bottom.

**Your knowledge is not affected.** Every wiki page is a plain markdown file on your disk; a startup failure in the browser interface cannot touch them, and you can open your knowledge folder in Obsidian or a text editor while the app is broken.

Reload the page first — a partly-downloaded file usually fixes itself. If that keeps happening, quit The Curator and open it again — the server restarts and re-serves the app files (browser install: right-click the Dock icon → **Quit**; Mac app: `⌘Q`). If it still fails, report the error shown at the bottom of the panel.

**"Updates" says there's a new version but no install button appears**

Three different causes, and they look the same:

- **You are running the Mac app and no updater engine is attached** — an older build, or one whose shell failed to start its updater. Current builds show **Download and install**; if you only see *Open the download page*, that is the app telling you honestly that it cannot install this one for itself. Use the link.
- **Your local build is newer than the published one.** If you have pulled or committed ahead of `main`, no install button is offered on purpose — installing would run `git reset --hard origin/main` and discard your newer commit.
- **Something in the update itself failed** — a `git` or `npm` error, which the banner names. `cd` into the project folder and run `git pull && npm install` by hand to see the full message.

Otherwise **Settings → General → Check for updates** both checks and installs in either shell — in place from source in the browser install, and by replacing the application in the Mac app. Full explanation in [§16 → Version and updates](#version-and-updates).

**Claude says "returned no text content … usually transient — try again", and retrying never helps**

Update to v3.9.1 or later. This was a real bug, not a provider hiccup, and the error message was wrong about it being transient.

Claude can reply in several pieces, and one of them can be the model's own reasoning. The Curator was only ever reading the *first* piece — so if the model thought before answering, the app found no answer and reported one. Whether that happened depended on the model: it did not happen on the default `claude-haiku-4-5`, which is why most users never saw it, but it happened every time on `claude-sonnet-5` — the first model The Curator falls back to when your usual one is retired. In other words the failure was most likely to appear on the day the safety net was supposed to save you.

If you cannot update yet, switching the active provider to Gemini in **Settings › AI model & keys** is a working stopgap.

**Add spins for a very long time then fails**

- Check your internet connection (the app needs to reach Google's API)
- Check that your Gemini API key is valid at [aistudio.google.com](https://aistudio.google.com)
- Try a smaller file first (under 50 pages) to confirm the setup works

**PDF text comes out garbled or empty**

The PDF is scanned (an image of a page, not real text). Copy the text manually and save it as a `.txt` file instead.

**Pages are not showing up in Obsidian after adding a source**

Press `Cmd/Ctrl + R` in Obsidian to force a refresh, or close and reopen the vault. Obsidian does not always detect new files automatically.

**Adding finished but there is no page for something the source was about**

See [*Why didn't the adding create a page for X?*](#why-didnt-the-ingest-create-a-page-for-x) in §8: check the adding's report (also in `wiki/log.md`), look for the page under a similar name or in the other folder, run Health, then re-add or ask your agent to create it. Ask cannot tell you why — it never sees how adding a source ran.

**Adding a source is refused with "Nothing was sent to the AI and nothing was charged"**

Before its first AI call, adding a source checks that it can save what it will be paid for. A wiki built elsewhere (Obsidian, Logseq, a plain folder) sometimes has a file where The Curator needs a folder (`wiki/entities`, `wiki/concepts`, `wiki/summaries`), a folder or a symbolic link where it keeps a file (`wiki/log.md`, `wiki/index.md`, the source's summary page), or a read-only folder. The message names the path and what to change; fix it and add again. A **missing** `log.md`, `index.md` or page folder is not a problem: the adding creates it. (Before this check, a domain without `log.md` failed at the very last step, after the AI calls.)

If something changes under a running add (a backup, another app) and one page cannot be saved, the report names that page and every other page is still written. If `log.md` cannot be updated at the end, the report says so and the pages stay saved.

**"The Curator could not start" dialog appears when clicking the Dock icon**

*(Browser install, macOS Dock launcher. The Mac app does not use this launcher and cannot produce this dialog.)*

Check the log for the exact error:
```bash
cat "$HOME/Library/Logs/The Curator/curator.log"

# If the app never started at all, nothing could write that file yet —
# check the launcher's raw output instead:
cat /tmp/the-curator.log
```

The most common cause is `nohup: node: No such file or directory` — this means Node.js was upgraded or its path changed since the app was built. Rebuild the app to pick up the current path:
```bash
cd ~/the-curator
bash scripts/build-app.sh
```

Then click the Dock icon again. If the log shows a different error (e.g. a missing API key), open `http://localhost:3333` manually and the Setup panel will point you at the fix.

**"Port 3333 is already in use" error**

*(Browser install only — the Mac app picks a free address for itself each launch and cannot hit this.)*

Another process is using port 3333. Either close that process or change the port in your `.env` file:
```
PORT=4000
```
Then restart the server and go to `http://localhost:4000` instead.

**I closed the terminal — the app stopped working**

*(Browser install only. The Mac app has no terminal behind it.)*

If you are running the server manually from Terminal, the server stops when the terminal closes. To restart: open a new terminal, navigate to the project folder (`cd the-curator`), and run `node src/server.js`. If you use the Dock app instead, this is handled automatically — just double-click The Curator icon to relaunch.

**`429 RESOURCE_EXHAUSTED` or `Rate limit exceeded` errors during add**

You are on Gemini's free tier and have hit a daily/per-minute quota — see [§19](#19-api-keys-cost--free-tier). The fix is either to wait (limits reset), batch your adds across days, or enable billing in [Google AI Studio](https://aistudio.google.com/app/apikey) so you move to the paid tier (still extremely cheap — typically €1–€10/month).

---

## Links into the rest of the user guide

Links above that point outside this page land here.

- <a id="re-adding-a-source-and-why-its-safe"></a>[Re-adding a source (and why it's safe)](user-guide.md#re-adding-a-source-and-why-its-safe)
- <a id="19-api-keys-cost--free-tier"></a>[19. API keys, cost & free tier](user-guide.md#19-api-keys-cost--free-tier)
- <a id="5-first-run--the-setup-panel"></a>[5. First run — the Setup panel](user-guide.md#5-first-run--the-setup-panel)
- <a id="how-much-the-map-draws-on-this-computer"></a>[How much the map draws on this computer](user-guide.md#how-much-the-map-draws-on-this-computer)
- <a id="6b-the-menu-bar-icon-mac-app"></a>[6b. The menu bar icon (Mac app)](user-guide.md#6b-the-menu-bar-icon-mac-app)
- <a id="moving-an-existing-wiki-into-the-app"></a>[Moving an existing wiki into the app](user-guide.md#moving-an-existing-wiki-into-the-app)
- <a id="the-composer--length-and-model-selectors"></a>[The composer — Length and Model selectors](user-guide.md#the-composer--length-and-model-selectors)
- <a id="5b-connect-an-agent-harness-what-it-needs-and-what-you-do"></a>[5b. Connect an agent harness: what it needs, and what you do](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)
- <a id="option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252"></a>[Option C — My Curator MCP (frontier-model research, plus writes from v2.5.2+)](user-guide.md#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252)
- <a id="github-access"></a>[GitHub access](user-guide.md#github-access)
- <a id="where-did-that-tab-go"></a>[Where did that tab go?](user-guide.md#where-did-that-tab-go)
- <a id="why-didnt-the-ingest-create-a-page-for-x"></a>[Why didn't the adding create a page for X?](user-guide.md#why-didnt-the-ingest-create-a-page-for-x)
