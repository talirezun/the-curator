# Wiki pipeline — key functions, ingest flow, LLM failures, checklists

> Moved out of the auto-loaded `CLAUDE.md` on 2026-09-23 **verbatim** — each bullet, table and code block below is the text `CLAUDE.md` carried, copied by line range; only root-relative link targets were rebased by `../../` because this file lives two folders down. Nothing was reworded or shortened. `CLAUDE.md` keeps a one-line rule per bullet that points here.

## Key Functions (files.js)

| Function | Purpose |
|---|---|
| `writePage(domain, relativePath, content)` | Normalise path → dedup passes A+B → cross-folder dedup (3b) → inject frontmatter → capture pre-write state → merge with existing → strip blanks → dedup bullets → strip folder-prefix links → normalize variant links (5c: entities + concepts + summaries, prefix-tolerant) → write → call injectSummaryBacklinks if summary → return `{canonPath, status, bytesBefore, bytesAfter, sectionsChanged, bulletsAdded}` (v2.5.0+; null on invalid input) |
| `compileConversation(domain, conversationId, onProgress, opts)` | Conversation compile: load conversation → refuse if fewer than `MIN_USER_MESSAGES` user turns (**1** since v3.0.1-beta.15, was 2) → compute deterministic summary slug `<title>-YYYY-MM-DD-<4hex>` → refuse if file already exists at slug (idempotency guard) → **3-step LLM ladder `full → concise → summary-only`** (v3.0.1-beta.27), escalating ONLY on `isOutputTokenLimit(err)` or a JSON parse failure; any other LLM error (503/429/auth/network) surfaces immediately → write all pages via the same writePage pipeline → syncSummaryEntities → programmatic ensurePagesInIndex (no LLM-driven index regen) → appendLog → return `{ok, title, pagesWritten, changes, warnings}`. `opts.generateText` is a **test-only** seam (defaults to the real one) for driving the ladder offline. |
| `ensurePagesInIndex(domain, entries, opts)` (`wiki-index.js`, v3.83.0) | The ONE index-maintenance call after every ingest, compile and MCP `compile_to_wiki` write: re-reads `index.md` NOW, derives a description (page summary, else H1 / first body line) for any touched page that lacks a row, adds rows by canonical-path coverage at their sorted position in Summaries / Entities / Concepts, and writes through `writePage`. Returns `null` (no write) when nothing was missing. Companions: `parseIndex`, `indexCoverage`, `rebuildIndexText` (used by Health's `planIndexRebuild` / `applyIndexRebuild`) |
| `syncSummaryEntities(domain, summaryPath, writtenPaths)` | Post-ingest reconciliation: files every written page under the summary section its FOLDER names (entities/ → "Entities Mentioned", concepts/ → "Concepts Introduced or Referenced", v3.84.0; before that every page went under Entities Mentioned), runs `tidySummaryLinkSections` (moves a bullet the model misfiled, drops repeated lines), then re-fires injectSummaryBacklinks with the complete list |
| `injectSummaryBacklinks(summarySlug, content, wikiDir)` | For each page in "Entities Mentioned" AND "Concepts Introduced or Referenced" (both since v3.84.0), injects `[[summaries/slug]]` into that entity's Related section; checks entities/ first, falls back to concepts/; creates the section if it doesn't exist |
| `dedupBulletsKeepingText(content)` *(v4.22.0: replaces `deduplicateBulletSections`, which is gone)* | Safety net: removes duplicate bullets from all ACCUMULATE sections using dedupKey; runs after every write and after syncSummaryEntities. Since v3.84.0 `writePage` runs it a SECOND time after its link rewrites (folder-prefix, `.md`, variants — they turn distinct lines into identical ones), and a link-only bullet keys on its target with the alias stripped (`[[x]]` = `[[x\|Alias]]`) |
| `tidySummaryLinkSections(content, {entitySlugs, conceptSlugs})` | v3.84.0. The one deterministic repair of a summary's two link sections, used by `syncSummaryEntities` (every write) and Health's `summaryLinkSections` fix (existing wikis). Moves bullets to the section their page's folder names, drops identical lines and plain `- [[x]]` lines whose target the section lists another way (aliased and prose lines are never dropped for being "the same link"). Refused by `summaryTidyGuard` unless the link-target set and every non-blank line outside the two sections are unchanged. Acts on the FIRST section with each heading only |
| `dedupRewrittenBullets(before, after)` | v3.84.0. For Health's link rewriters (`fixBrokenLink`, the AI broken-link apply, the merge repoint): after a line-for-line rewrite, drops each CHANGED bullet that is now identical to another bullet in its section. Narrower than `dedupBulletsKeepingText` on purpose |
| `mergeWikiPage(existing, incoming)` | Incoming is base, existing ACCUMULATE bullets injected, a prose section the incoming page omits preserved. **Since 2026-11-06 only for a stub page and for `reconcileGeneratedPages` (copies inside one reply).** A real page goes through `composeReusedPage` or `composeMergedPage`. |
| `composeReusedPage(keep, incoming, {keepFolder, dropped})` (`page-merge.js`) | Exact-name reuse. The page's text stays, title and opening first; wording joins below the kept text only if `isMostlyNew` passes (at least half its content words on no line of the page, or a new number); link sections go by target. Returns the kept bytes when nothing is new; what it leaves out goes in `dropped` and on to the report. With `authored` (`compile_to_wiki` only) a list item, or text in a section the page lacks, is left out only as a word-for-word repeat (`repeats`). `findLostLines` holds for every existing line in `writePage` step 5e |
| `composeMergedPage(keep, remove, {sourceLabel, keepFolder})` (`page-merge.js`) | The text of every merge that deletes a page, of its preview, and of every fold in `writePage` (a page landing on an existing one under a name the model did not choose). Kept page is the base; bullets join same-named sections; the rest goes under `## Merged from <page>` with headings one level down, fences and tables whole. `findLostLines` is the independent check that must return `[]` before a delete. Pure |
| `injectBulletsIntoSection(content, sectionName, bullets)` | Dedup-aware bullet injection: compares by link target; creates the section if it doesn't exist (uses 'im' multiline regex for existence check) |
| `stripBlanksInBulletSections(content)` | Removes blank lines inside bullet sections (LLM artifact) |
| `normalizePath(relativePath)` | Redirects non-canonical folders → entities/ or concepts/ (v4.22.0: `writePage` refuses `index.md`, `log.md`, `CLAUDE.md` unless `appFile: true`) |
| `injectFrontmatter(content, path, today)` | Extracts inline Tags/Type/Source → builds YAML frontmatter block |

## Key Functions (config.js)

| Function | Purpose |
|---|---|
| `getApiKeys()` | Read API keys from `.curator-config.json` (not `.env`) |
| `setApiKeys({ geminiApiKey, anthropicApiKey })` | Save API keys to `.curator-config.json` (partial update) |
| `getEffectiveKey(provider)` | Returns the active key for a provider: `.curator-config.json` → `.env` → null |
| `getDomainsDir()` | Resolved absolute path to the domains folder (config → env → default) |
| `getConfig()` | Returns `{ domainsPath, domainsPathSource }` for the UI |

---

## Ingest Pipeline Flow

```
POST /api/ingest
  → ingestFile(domain, filePath, originalName)
      1. Save to raw/
      2. Extract text (pdf-text.js or decodeTextBuffer) before raw/ is written; keep the whole text (source-text.js); the model reads 80k chars
      3. Load domain CLAUDE.md schema + current index.md
         (the prompt embeds it through indexForPrompt: <= 150,000 chars as-is,
          over that only the rows most related to the source - v3.83.0)
      4. Read existing entity/concept filenames → pass to LLM prompt
         (prevents LLM creating lumina.md when lumina-ai.md exists)
      5. Single-pass LLM call (< 15k chars input)
         OR multi-phase for large docs:
           Phase 1: outline → [{path, summary}]
           Phase 2: batched content (BATCH_SIZE=4 pages/call). Each reply is
           filtered by filterBatchReply (v3.84.0) to the pages THAT batch was
           asked for; pages planned for another batch, and a summary the batch
           was not asked for, are set aside as a reserve (used only if the
           owning batch returned nothing or a stub). The suffix after the cache
           breakpoint states the exact page count; the stable prefix is unchanged
           Phase 3: index update
      5.5 Deduplicate result.pages — a page can still arrive twice (e.g. an
           unplanned path); keep last occurrence per path (Map dedup). Since
           v3.84.0 the common cause (every batch answering with every planned
           page) is removed upstream by filterBatchReply
      5.6 (before Phase 2 and before writing) redirectSemanticDuplicates: a proposed
           concept whose name is a spelling variant (isSpellingVariant) of an existing
           page, or of another page in the plan, moves there and is marked as a fold.
           Any other close name keeps both, with a notice. No prompt text changes.
      5.7 planRepeatIngest: the same bytes already ingested here (manifest sha256,
           completed, summary on disk). A model that read them, no gap: return with no
           call. A gap: repeatSource (existing pages byte-identical, new pages created).
           A model that has not read them: an ordinary reading under add-only-new.
      6. writePage() for each page:
           a. normalizePath() — canonical folder enforcement
           a2. Underscore → hyphen slug normalisation — two_worlds_of_code.md → two-worlds-of-code.md
           b. Pass A: title-prefix strip — dr-tali-rezun.md → tali-rezun.md
           c. Pass B: hyphen-normalised dedup — talirezun.md → tali-rezun.md
           c2. Step 3b: cross-folder dedup — concepts/google.md → entities/google.md
               (prevents duplicate files when LLM misclassifies entity as concept)
               v3.81.0: every A/B/3b redirect emits an onWarn warning ("…redirected
               to canonical…"), aggregated at 3 ('variant-redirect', 'cross-folder')
           d. injectFrontmatter()
           e. On an existing page, over link-tidied text, with that page as the base:
              composeReusedPage() if the model named it (mostly new wording only, the
              rest reported); composeMergedPage() if the NAME moved (Pass A/B, 3b, an
              underscore, or opts.foldedFrom). Step j is refused if findLostLines finds
              a missing line of the existing page. A stub page, and only a
              stub, goes through mergeWikiPage() and is replaced
           f. stripBlanksInBulletSections()
           g. dedupBulletsKeepingText() — safety net for merge edge cases
           h. Strip [[entities/...]] and [[concepts/...]] folder-prefix links
           i. Step 5c: normalize [[variant]] links using Pass A+B+C logic
              Pass A: [[dr-tali-rezun]] → [[tali-rezun]]
              Pass B: hyphen-normalised match against entities + concepts
              Pass C: prefix-tolerant match across all wiki files (entities, concepts, summaries)
              Catches [[energy-and-water-footprint-of-generative-ai]] →
              [[summaries/the-energy-and-water-footprint-of-generative-ai]]
           j. writeFile()
           k. If summary page: injectSummaryBacklinks() (entities/ + concepts/ fallback)
           l. Return canonPath — the actual path written to disk (may differ from input)
      7. syncSummaryEntities() ← THE KEY POST-WRITE STEP
           Uses canonicalPaths (returned by writePage), NOT original LLM paths.
           This ensures redirected slugs (dr-tali-rezun → tali-rezun) appear
           correctly in the summary. Injects ALL entity AND concept slugs into
           summary's "Entities Mentioned" / "Concepts Introduced or Referenced"
           by folder (v3.84.0) → tidies and deduplicates → re-fires
           injectSummaryBacklinks() with the complete list →
           ALL entities/concepts get bidirectional backlinks
      8. ensurePagesInIndex() - a row for EVERY page this ingest touched that
         index.md lacks (created, updated or unchanged), index.md RE-READ at
         this moment, then writePage(index.md) (v3.83.0; was created-only,
         merged into the step-3 copy)
      9. appendLog()
```

---

## Known LLM Compliance Failures (and how they're handled)

The LLM produces structurally valid but consistently incomplete output. These patterns recur across every ingest regardless of model:

| Failure | Frequency | Code fix |
|---|---|---|
| "Entities Mentioned" lists 5–7 entities while 20–30 entity pages are written | Every ingest | `syncSummaryEntities()` in post-write step |
| Entity slug hyphen variation: `talirezun` vs `tali-rezun` | Common | Pass B dedup in `writePage()` (filename) + Pass B in `injectSummaryBacklinks()` |
| Title prefix ghost files: `dr-tali-rezun.md` | Occasional | Pass A strip + redirect in `writePage()` |
| `[[dr-tali-rezun]]` written as a link in page content | Occasional | Step 5c in `writePage()` normalizes all variant links at write time |
| Folder-prefix links: `[[concepts/rag]]` instead of `[[rag]]` | Common | `writePage()` step h strips `entities/` and `concepts/` prefixes |
| Multi-phase returns pages the batch was not asked for — every planned page, the summary included, in every batch (Flash-Lite 2.5: 4 of 5 batches; 33 Key Takeaways instead of ~6; a real summary held 935) | Model-dependent | `filterBatchReply` in `ingest.js` keeps each batch's own pages (v3.84.0); the `result.pages` dedup remains as a backstop |
| Summary written without a `# Title`, a source, or a Key Takeaways section (labels instead of headings) | Model-dependent | `summaryShapeWarning` reads the saved summary back and warns → "For review"; the filename is supplied as `Source:` when the model wrote none (v3.84.0) |
| Two different sources map to one summary slug (80-char cut, non-ASCII dropped) | Rare | `resolveSummaryPath` gives the second a `-<6 hex of sha256(filename)>` slug and warns "keeping both" (v3.84.0) |
| Duplicate bullets in sections (from multi-write edge cases) | Occasional | `dedupBulletsKeepingText()` on every write |
| Entity has no Related section — backlinks silently dropped | New entities | `injectBulletsIntoSection()` now creates the section if it doesn't exist |
| Summary truncated — missing "Entities Mentioned" section entirely | Occasional (large docs) | `syncSummaryEntities()` adds the section if missing |
| Blank lines between bullets in a section | Common | `stripBlanksInBulletSections()` runs on every write |
| Underscore filename from PDF name: `two_worlds_of_code.md` | Occasional | Step 1a in `writePage()` converts `_` → `-` in the filename |
| Cross-folder duplicates: `concepts/google.md` when `entities/google.md` exists | Common | Step 3b cross-folder dedup redirects to existing file |
| Slug mismatch: `[[international-energy-agency]]` but file is `iea.md` | Occasional | Prompt strengthened + Step 5c Pass C prefix-tolerant matching |
| A list-shaped source folded into one hub page that still links every item to a page nobody writes (61-80% of the ingest's links) | Model-dependent: gemini-3.1-flash-lite 18 of 30 runs; gemini-2.5-flash-lite 0 of 18 | Single-pass rule 7: link only to a page in this reply or an existing file; a consolidated sub-idea is plain text (1 of 30). Not in the batch prompt, where links to other batches' pages are legitimate |
| A page with no `# title` opens on a section heading (`## Related`) | Model-dependent | `linkifyHubPages` names a page by its `# title` or slug only, and never rewrites a heading or frontmatter; before this a hub got `## [[some-page\|Related]]` and lost its Related section |
| Missing article prefix in link: `[[energy-and-water...]]` vs `the-energy-and-water...` | Occasional | Step 5c Pass C strips `the-`/`a-`/`an-` prefixes for matching |
| A concept named for a spelling variant of an existing page: `neural-networks` beside `neural-network`, `hand-off` beside `handoff` | About 5 of 29 measured duplicates on one domain | `redirectSemanticDuplicates` folds it onto the existing page; a composed fold keeps every existing line. Anything looser keeps both pages with a notice; Wiki health compares them |
| Semantic near-duplicates in Key Facts ("25 years" vs "30 years") | Common | NOT fixed — requires LLM or manual curation |
| Concepts filed as entities (llm.md, cli.md, open-source.md) | Occasional | Caught by manual review; no automated fix |
| **Announced product omitted, or filed as a concept** — a source announcing a tool ("Trust Grader") gets feature concepts but no `entities/trust-grader.md`, or gets `concepts/trust-grader.md` (v3.81.0) | Measured 2026-09-30 without the fix: Haiku 4.5 on a seeded domain omitted it 2/9; Gemini 2.5 Flash-Lite on an empty domain filed it as a concept 5/6 short + 2/2 long | `ANNOUNCED_PRODUCT_RULE` in `ingest.js`, appended to REQUIRED COVERAGE item 2 of the outline AND single-pass prompts (not the batch prompt — coverage is decided by the outline; the batch prefix is unchanged). With it, on the real code path: Haiku 6/6 short + 2/2 long, Gemini 6/6 short + 3/3 long, all as entities. The `(e.g. entities/<product-name>.md — never concepts/)` clause is load-bearing for Gemini (3/6 without it). The generic/personal/business templates' entity wording now names tools/products (new domains only). Guarded by `test-ingest-coverage-v381.js` |

---

## Post-Ingest Quality Checklist

Run these after any ingest where results look wrong:

```bash
# 1. Ghost author links (LLM uses "talirezun" or "dr-tali-rezun")
grep -rl "\[\[talirezun\]\]\|\[\[dr-tali-rezun\]\]" domains/articles/wiki/

# 2. Folder-prefix link violations
grep -rl "\[\[concepts/\|\[\[entities/" domains/articles/wiki/ | grep -v index.md

# 3. Duplicate bullets in any section
python3 -c "
import os, re
wiki = 'domains/articles/wiki'
for root, dirs, fnames in os.walk(wiki):
    for f in fnames:
        if not f.endswith('.md'): continue
        path = os.path.join(root, f)
        c = open(path).read()
        if len(re.findall(r'^## Related\s*$', c, re.M)) > 1:
            print('DUPLICATE RELATED:', path)
"

# 4. Duplicate Related sections (created by buggy section injection)
grep -rl "^## Related" domains/articles/wiki/ | xargs python3 -c "
import sys, re
for p in sys.argv[1:]:
    c = open(p).read()
    if len(re.findall(r'^## Related\s*\$', c, re.M)) > 1: print(p)
" 2>/dev/null

# 5. Run retroactive backlink repair if needed
node scripts/inject-summary-backlinks.js --domain=articles
# or all domains:
node scripts/inject-summary-backlinks.js
```

**Fix ghost links globally:**
```bash
# NOTE: every substitution needs its own -e. The first script cannot be bare
# when a second -e follows — BSD sed then reads "-e" as a FILENAME and exits 1
# having changed nothing (silent no-op; verified).
find domains/articles/wiki -name "*.md" -print0 | xargs -0 sed -i '' \
  -e 's/\[\[talirezun\]\]/[[tali-rezun]]/g' \
  -e 's/\[\[dr-tali-rezun\]\]/[[tali-rezun]]/g'
```

---

## Wiki File Conventions

**Three canonical folders only** — the code enforces this:
- `entities/` — specific people, tools, companies, frameworks, datasets
- `concepts/` — ideas, techniques, methodologies, principles
- `summaries/` — one page per ingested source document

**Link syntax** — always `[[page-name]]` without folder prefix, EXCEPT summaries which use `[[summaries/slug]]` because they live in a subfolder Obsidian needs for routing.

**YAML frontmatter** — every page gets it injected automatically by `injectFrontmatter()`. The LLM is instructed NOT to produce frontmatter. Type tags drive Obsidian graph coloring:
- `type/entity` → Blue nodes
- `type/concept` → Green nodes
- `type/summary` → Purple nodes

**Publication date (`published:`, v4.14.0)** — the frontmatter key is written by ingest ONLY when the source states its own date: `published-date.js statedDateInSource` reads the source's frontmatter (`published`, `date`, `pubDate`…), then a labelled line near the top ("Published:", "Written on …"), then a byline. A month-only statement is stored as `YYYY-MM`; a numeric date that could be day-first or month-first is never read; a date after today is refused; the model is not asked and the ingest prompt is unchanged. Pages without one fall back to the day they were added (`chat-recency.js pageDate`), and Wiki health's "Add publication dates" fills existing summaries (`published-fill.js`, one undoable record).

**Key Facts (2026-11-14)** — a source whose value lies in specific data (a plan, budget, price list, spec sheet, contract, report, results, or a technical or architecture document) gets a `## Key Facts` section on its summary, directly after `## Key Takeaways`: each figure or identifier exactly as the source writes it, with its unit, what it means, its condition and its period or version ("Q3 2025 revenue: €3.8M", "as of v2.1, `search-api` listens on port 9310"); identifiers in backticks; a data table may stay a markdown table of at most 15 rows (allowed, but measured rarely written: 0 of 9 real runs); at most 40 bullets. Entity and concept pages keep the figures that belong to them the same way. The rule is sent only when `sourceHasHardData(text)` says the source carries hard data: at least 6 data items (a number that is not a bare year, a year range or a single digit; an inline code span; a table data row) and any of 7 or more items per 1,000 characters, 20 or more code spans at 1 or more per 1,000, or 8 or more table rows at 0.5 or more per 1,000. Tuned on 122 real sources labelled by hand (66 data or technical, 78 prose) plus the synthetic and fixture sources: 57 of 66 data sources pass (the misses are syllabi and progress reports written as prose), 10 of 78 prose sources pass (mostly campaign plans laid out in tables), no live-suite fixture passes. Below the line every prompt is the shipped one byte for byte. A source above 40 table rows gets a warning that the wiki keeps a selection of its tables and that the full tables are in `raw/` (`tableDataWarning`); a Key Facts source's single-pass reply may be 24,000 characters before a parse failure skips the strict retry (8,000 otherwise). Sent to every source, the block gave prose a Key Facts section 3 of 3 times despite telling it not to. The domain template (`generateClaudemd`) is deliberately NOT changed: the schema is the system prompt, which the gate cannot reach, and with `## Key Facts` in the summary template prose articles in a new domain got the section as well (measured). The rule is one block of text, `KEY_FACTS_RULE` in `ingest.js`, on every prompt that writes a page: single pass (the strict retry has `KEY_FACTS_RULE_STRICT`, 15 bullets), every Phase 2 batch and single page (in the cached PREFIX, so the prefix stays byte-identical across batches), and the concise retry (`KEY_FACTS_CONCISE`, in the suffix). The outline prompt is unchanged: it plans paths, it writes no page. Write-path support in `files.js`: in Key Facts every bullet dedups on its whole normalised line (`sectionDedupKey`), not its first link, so facts about one entity stay separate; `splitSwallowedHeadings` splits `## Definition A floor that…` into heading and paragraph only when the caller passes `opts.splitHeadings` (ingest's page writes: fresh model output; never a write-back from disk such as hub linkify or a mirror pull), only after a sentence opener (A, An, The, This…), only when the line ends in a full stop or an exclamation mark not after an abbreviation, never in fences or frontmatter (on the 6,006 pages of the maintainer's wikis it changes one line, the original defect); the link tidy (`linkRewriterFor`) runs `outsideCode`, so a `[[x]]` inside backticks or a fence stays as written; hub linkification skips table rows. In `page-merge.js` a reused line whose figure differs from the line it most resembles counts as new even when that figure appears on another line (`isMostlyNew`'s `pageLines`), and a Key Facts section new to a page is placed right after Key Takeaways. Proof: `scripts/test-ingest-key-facts.js`.

**Merge strategy** — nothing on an existing page is lost. An identical source re-ingested adds nothing to existing pages. Otherwise new wording joins only when it is mostly new, in any section: the test reads every sentence, list line and bullet against all the page's words. Related and the summary link sections go by link target. The page's title and opening stay. A page written under a name the model did not choose (a fold) and a Health merge that deletes a page use `composeMergedPage`, whose moved text lives under `## Merged from <page>`, a block later writes keep. A stub page is replaced.

---

## Obsidian Graph Setup

In Graph View → ⚙ → Groups:
| Group | Query | Color |
|---|---|---|
| Entities | `tag:#type/entity` | Blue |
| Concepts | `tag:#type/concept` | Green |
| Summaries | `tag:#type/summary` | Purple |

**Add `-file:index` to the Graph filter (v3.83.0).** Since Health's Rebuild index, `index.md` links to every page, so it is a hub node and Obsidian's "Orphans" toggle stops showing anything orphaned. The Curator's Wiki Health (which skips `index.md`) remains the authority on orphans.

The vault root should point to `domains/<domain>/wiki/` (or a parent folder covering multiple domains). Use the Knowledge Base Location shown in the Domains tab.

**To check connections for a specific entity** (e.g. the author):
- Filter graph for the entity name
- Enable Orphans toggle to show unconnected nodes
- Every summary the author wrote should show as a purple node connected to the entity
