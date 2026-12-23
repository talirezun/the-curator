// scripts/test-helpers/domain-gone.js — THE GONE-LIST for the Domain page's
// rebuild on the kit (phase 3, CONTRACT-domain-v3, 2026-11-28).
//
// The five-section scroll (① Ingest ② Pages ③ Projects ④ Shared Brain
// ⑤ Wiki health, the OVERVIEW stat cards, the lens chips, the browse rows)
// became one object page with tabs (views/domain/{model,page}.js). The
// suites that lifted the old renderers pinned markup that no longer exists.
//
// THE RULE (the v4.3.0 vacuity rule, carried over): a retired renderer is
// NEVER replaced by a '' stand-in an assertion could pass on. A suite that
// lifts a gone name gets `goneStub(name)` — a function that THROWS when it is
// called — and the sections that depended on it are RETIRED BY NAME through
// `retire(suite, id)`, which prints the reason and where the behaviour is
// pinned now, and never runs the section's assertions. A gone name that is
// not on this list, or a section retired with a name that is not on it,
// throws: nothing can quietly join the list. (v4.4.0 fix round, audit minor 3:
// an empty `RETIRED` map that nothing checked was removed — `retire()` checks
// every section's names against DOMAIN_GONE, which is the check it promised.)

/** name → why it is gone, and where what it did is pinned now. */
export const DOMAIN_GONE = Object.freeze({
  renderStatCards: 'the OVERVIEW stat cards and jump tiles: the header’s ONE state line (the strip left with "Your brain", P7-5) and the Pages picture — test-domain-page.js §2/§3, test-your-brain-domain.js §3',
  bindStatCardListeners: 'the stat cards were controls (facet and jump tiles); tabs replace both — test-domain-page.js §1, e2e-domain.mjs',
  renderBrowsePanel: 'the ② Pages section: now the Pages TAB (views/domain/page.js pagesPanel) — test-domain-page.js §4, e2e-domain.mjs §3/§9',
  browseRowHtml: 'the browse row: now a kit Row, or a kit Table row when Pages is shown as a table — test-domain-page.js §4',
  memoryRowHtml: 'the memory browse row: the table\'s "Foundations" lens rows (tableProjectFileRow) — test-domain-page.js §4, e2e-domain.mjs §9',
  browseMoreHtml: 'the "Show 150 more" footer row: pagesPanel draws "Showing N of M · Show 150 more" — test-domain-page.js §4',
  browseNoteHtml: 'the "Showing N of M" note: model.js showingLine — test-domain-page.js §4',
  showMoreBrowseRows: 'paging by APPENDING rows: the Pages panel re-renders a wider window (the column patch keeps every other child) — e2e-domain.mjs',
  bindBrowseListeners: 'the browse panel binders: wireDomainPage (views/domains.js) wires the Pages tab — e2e-domain.mjs §3',
  bindBrowseRowClicks: 'row clicks: kit wireRows/wireTable open the reader — e2e-domain.mjs §3/§9',
  selectBrowseFacet: 'the facet chips and tiles: the type Segmented (All · Entities · Concepts · Summaries) and the table\'s lens — test-domain-page.js §4',
  browseMatches: 'the lens/facet match set: views/domains.js pagesRowsNow over model.js filterPages / filterProjectFiles — test-domain-page.js §4',
  filterBrowseEntries: 'model.js filterPages — test-domain-page.js §4',
  filterMemoryEntries: 'model.js filterProjectFiles — test-domain-page.js §4',
  renderProjectsPanel: 'the ③ Projects section: the Projects TAB (views/domain/page.js projectsPanel, kit Rows; a press opens the project in Agents’ brain) — test-domain-page.js §8',
  renderProjectRow: 'the old project row with two copy buttons, two ⓘ and Rename/Delete inline: a kit Row — test-domain-page.js §8; the rest is the ··· menu, test-project-menu.js',
  projInfoId: 'per-row ⓘ ids: gone with the copy buttons',
  openSectionFold: 'landing on ① / ④ from a jump tile: the tab is selected (switchDomainTab) — e2e-domain.mjs',
  landOnSection: 'the onboarding deep link now selects the Add tab and focuses it (mountHostedSections → switchDomainTab)',
  scrollSectionIntoView: 'no section to scroll to: the tab panel is shown in place',
  sharedJumpReading: 'the SHARED jump tile: the Shared Brain TAB appears when the domain is in one (domainInShared) — test-domain-page.js §1',
  sectionFoldEl: 'no fold elements: the two hosts are tab panels',
  bindSectionFolds: 'no fold toggles: the two hosts are tab panels',
  sectionPrefsFor: 'per-section open/closed preferences: none (tabs); the lens preference is still state.sectionPrefs.lens',
  projectManageHtml: 'the Manage strip: the project’s one ··· menu (shared/project-actions.js) — test-project-menu.js',
  renderProjectLifecycleCard: 'the rename and delete card: the two drawers of shared/project-actions.js — test-project-menu.js',
  renderCopyOutcome: 'the refused copy’s text: a toast (shared/project-actions.js) — test-project-menu.js',
});

let retiredCount = 0;

/** The source of a stand-in for a gone function: it THROWS when called. */
export function goneStub(name) {
  if (!Object.prototype.hasOwnProperty.call(DOMAIN_GONE, name)) {
    throw new Error('goneStub: "' + name + '" is not on the Domain page gone-list (scripts/test-helpers/domain-gone.js)');
  }
  return 'function ' + name + '() { throw new Error("GONE: ' + name + ' was retired in phase 3 — see scripts/test-helpers/domain-gone.js"); }';
}

/** Lift `name` with the suite's own extractor; a gone name becomes goneStub(name). */
export function liftOrGone(extract, src, name) {
  let body = null;
  try { body = extract(src, name); } catch { body = null; }
  if (body) return body;
  return goneStub(name);
}

/**
 * Retire one section of a suite: prints the reason and where it is pinned now.
 * `reasons` is the suite's own map, every key of which must name gone
 * functions from DOMAIN_GONE (so a reason is never free text alone).
 * Returns true — callers write `if (!retire(...)) { …the old section… }`.
 */
export function retire(suite, id, goneNames, why) {
  const names = Array.isArray(goneNames) ? goneNames : [goneNames];
  for (const n of names) {
    if (!Object.prototype.hasOwnProperty.call(DOMAIN_GONE, n)) {
      throw new Error('retire(' + suite + ', ' + id + '): "' + n + '" is not on the gone-list');
    }
  }
  retiredCount++;
  console.log('  ⊘ RETIRED ' + suite + ' ' + id + ' — ' + (why ? why + ' — ' : '') + names.map((n) => n + ': ' + DOMAIN_GONE[n]).join(' | '));
  return true;
}

export function retiredSectionCount() { return retiredCount; }
