# Maintenance — the clean-up dialogue and the call shapes

Read this when the user asks you to check, clean up or repair a wiki. The tier table and
the four safety rules that govern *whether* to call anything are in [SKILL.md](SKILL.md)
§6; this file is *how* to make the calls.

## The standard "clean up" dialogue

```
1. scan_wiki_health(domain)
2. Loop the auto-fixable ones via fix_wiki_issue
   — count a call as a success ONLY when it returns fixed: 1
3. List the review-only ones; ask the user one by one (or in batch)
4. For each user-approved fix → fix_wiki_issue
   — brokenLinks / folderPrefixLinks / crossFolderDupes / hyphenVariants /
     missingBacklinks / summaryLinkSections: pass the scan object through unchanged
   — an ORPHAN: type="orphanLink" with a composed
     {orphanSlug, targetSlug, description}, target agreed with the user
5. For each user dismissal → dismiss_wiki_issue (persists across scans + computers)
   — this IS where type="orphans" is the correct value
```

## `type` is the scan CATEGORY, not a field on the issue

`scan_wiki_health` returns issues grouped under `brokenLinks`, `orphans`,
`folderPrefixLinks`, `crossFolderDupes`, `hyphenVariants`, `missingBacklinks`,
`summaryLinkSections` — and the individual objects do **not** carry that name. (A `folderPrefixLinks` issue is just
`{sourceFile, linkText}`; an `orphans` issue *does* have a `type` field, but it holds the
page kind — `"entity"` / `"concept"` — which is not a fixable issue type.) Pass the key you
found the issue under, and pass the issue object through unchanged:

```
fix_wiki_issue(domain, type="folderPrefixLinks", issue=<the object>)
```

**`orphans` is NOT a `fix_wiki_issue` type.** It is a scan category and a
`dismiss_wiki_issue` type, and those are the only two places the word is accepted.
`fix_wiki_issue` takes exactly eight types — `brokenLinks`, `folderPrefixLinks`,
`crossFolderDupes`, `hyphenVariants`, `missingBacklinks`, `summaryLinkSections`,
`orphanLink`, `semanticDupe` — and passing `"orphans"` is rejected outright.

## `summaryLinkSections` — a summary's two link lists

One row per summary whose **Entities Mentioned** / **Concepts Introduced or Referenced**
lists need tidying: `{summary, duplicateLines, conceptsToMove, entitiesToMove,
sampleConcepts, sampleEntities}`. The fix is deterministic and free: a page listed twice
keeps one line, a concept page filed under Entities Mentioned moves to Concepts
Introduced or Referenced (an entity page the other way — the page's folder decides), and
nothing else on the page changes. It is auto-fixable — pass the row through unchanged:

```
fix_wiki_issue(domain, type="summaryLinkSections", issue={ summary: "summaries/foo.md", … })
```

The fix refuses to write unless every link target on the page, and every line outside the
two lists, is exactly the same afterwards (`reason: "link-guard"` — report it; it should
never happen). It cannot be dismissed, and on a `shared-*` read-only copy the scan never reports it.

## `orphanLink` is the one issue you compose rather than pass through

The scanner emits an orphan as `{path, type, slug}`, but the fixer needs
`{orphanSlug, targetSlug, description}`. Forwarding the scan object unchanged is refused,
because the scanner cannot know which page *ought* to link to the orphan — only you and the
user can.

```
scan gives you:   { path: "concepts/lonely.md", type: "concept", slug: "lonely" }
the fixer needs:  { orphanSlug: "lonely", targetSlug: "<an existing page>", description: "<one clause>" }

fix_wiki_issue(domain, type="orphanLink", issue={
  orphanSlug:  "lonely",              # the scan entry's `slug`, verbatim
  targetSlug:  "knowledge-graphs",    # an EXISTING entity or concept — never a summary, never itself
  description: "a related idea",      # short prose for the bullet
})
```

Because `targetSlug` is your judgement and not the scanner's, treat it exactly like an
invented `suggestedTarget`: **propose it to the user and get agreement before calling.** It
writes `- [[orphanSlug]] — description` into the target's Related section. If no existing
page is a genuine home, say so and leave the orphan alone — the app's bulk
**Suggest** action on "Find links for N pages nothing links to" (Domains → the domain →
Wiki health → AI help) plans
them in one batch and previews before writing.

## When there is no scanner target

A `suggestedTarget` you compose is rejected outright unless it names a page that exists —
and even then it is your guess, not the scanner's. For a broken link with no scanner
target, the right move is to say so and leave the link alone, or tell the user about the
app's bulk **Suggest** action on "Find targets for N broken links" (Domains → the domain → Wiki health → AI
maintenance), which plans the whole domain, previews it, and applies its own
version/polarity safety gate before writing.

## Reading `fixed: 0`

Never read `fixed: 0` as "already fine". It has several causes and the response tells you
which one in a `reason` field, with the prose in `report`. Only `link-not-present` and
`link-already-present` (and `already-tidy` for `summaryLinkSections`) mean the issue really
had already been resolved. Everything else — `target-not-found`, `orphan-fields-missing`,
`no-suggested-target`, `orphan-not-found`, `self-link`, `slug-shape-invalid`,
`source-file-not-found`, `summary-invalid`, `summary-not-found`, `link-guard` — means
**nothing was written and the issue is still there**; the `report` names the next action. Do not count such a
call as a success, and do not report a clean sweep to the user on the strength of it.

## `indexDrift` is app-only

`indexDrift` in a scan means index.md is missing pages, or lists pages that no longer exist.
Report the numbers (`missing`, `stale`) to the user; it is **app-only** — the user runs
**Rebuild index** in Domains › Wiki health, which previews the new index before writing.
`fix_wiki_issue` refuses it (`reason: "app-only"`) and it cannot be dismissed. Until the
user rebuilds, `get_index(domain, view="pages")` lists every page from the files on disk.

## Dismissals

`dismiss_wiki_issue` writes to a file Backup keeps on the user's computers. Items dismissed in
an MCP conversation also disappear from the app's Wiki health panel; same store. Use
`get_health_dismissed` to list previously skipped issues if the user asks, and
`undismiss_wiki_issue` when they change their mind.

## Health on read-only copies of Shared Brains

`scan_wiki_health` works fine on `shared-*` read-only copies — you can show the user the report. But
`fix_wiki_issue` is **refused** on read-only copies: fixes would not propagate to other members
and would be overwritten on the next Get updates. To resolve a Health issue in the shared brain,
the member who introduced it must fix it in their personal opted-in domain, then Send
(and an admin Combine, in Team's brain). Tell the user this explicitly when their scan request targets a `shared-*`
domain. See [shared-brain.md](shared-brain.md).

A worked clean-up dialogue is Example 4 in [examples.md](examples.md).
