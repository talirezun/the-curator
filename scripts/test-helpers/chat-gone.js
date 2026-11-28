// scripts/test-helpers/chat-gone.js — THE GONE-LIST for Chat's rebuild on the
// kit (phase 4, CONTRACT-chat-v4, 2026-11-28).
//
// The view header with its meta line, the answer's eyebrow ("THE CURATOR ·
// model · cost"), the Length listbox and the two-line empty thread became the
// kit's page anatomy, an answer foot line, a Short · Balanced · Long segmented
// (Pro) and a one-sentence empty state (views/chat/{model,page}.js). Suites
// that lifted the old renderers pinned markup that no longer exists.
//
// THE RULE (carried from v4.3.0 and v4.4.0): a retired renderer is NEVER
// replaced by a '' stand-in an assertion could pass on. A suite that lifts a
// gone name gets `goneStub(name)` — a function that THROWS when it is called —
// and the sections that depended on it are RETIRED BY NAME through
// `retire(suite, id, names, why)`, which prints the reason and where the
// behaviour is pinned now, and never runs the section's assertions. A gone
// name that is not on this list, or a section retired with a name that is not
// on it, throws: nothing can quietly join the list.

/** name → why it is gone, and where what it did is pinned now. */
export const CHAT_GONE = Object.freeze({
  chatHeadMetaHtml: 'the header\'s meta line (domain · pages · questions · answers · project · started): Simple\'s head is the domain and the title; Pro\'s ONE status sentence is views/chat/model.js proHeadSentence — test-chat-page.js §1/§3',
  turnCountsText: 'moved, unchanged in words, to views/chat/model.js turnCountsText (the Pro head sentence) — test-chat-page.js §1',
  assistantEyebrowHtml: 'the answer\'s eyebrow "THE CURATOR · model · cost": the cost is on the answer\'s foot line in both modes and the model in Pro (views/chat/page.js answerFootHtml); the fallback line is drawn by renderThreadOnly in both modes — test-chat-page.js §2/§4',
  lengthListboxCfg: 'the Length listbox: Pro\'s Short · Balanced · Long kit segmented (views/chat/page.js lengthSegmentedHtml); Simple states a non-default length in the quiet line — test-chat-page.js §1/§5',
  renderLengthDropdownHtml: 'the Length listbox trigger: see lengthListboxCfg',
  emptyThreadBodyText: 'the empty thread\'s second line: ONE sentence (views/chat/page.js emptyLedeText) and an example question — test-chat-page.js §6',
});

let retiredCount = 0;

/** The source of a stand-in for a gone function: it THROWS when called. */
export function goneStub(name) {
  if (!Object.prototype.hasOwnProperty.call(CHAT_GONE, name)) {
    throw new Error('goneStub: "' + name + '" is not on the Chat gone-list (scripts/test-helpers/chat-gone.js)');
  }
  return 'function ' + name + '() { throw new Error("GONE: ' + name + ' was retired in phase 4 — see scripts/test-helpers/chat-gone.js"); }';
}

/** Is `name` on the gone-list? */
export function isGone(name) {
  return Object.prototype.hasOwnProperty.call(CHAT_GONE, name);
}

/**
 * Retire one section of a suite: prints the reason and where it is pinned now.
 * Every name must be on CHAT_GONE (a reason is never free text alone).
 * Returns true — callers write `if (!retire(...)) { …the old section… }`.
 */
export function retire(suite, id, goneNames, why) {
  const names = Array.isArray(goneNames) ? goneNames : [goneNames];
  for (const n of names) {
    if (!Object.prototype.hasOwnProperty.call(CHAT_GONE, n)) {
      throw new Error('retire(' + suite + ', ' + id + '): "' + n + '" is not on the Chat gone-list');
    }
  }
  retiredCount++;
  console.log('  ⊘ RETIRED ' + suite + ' ' + id + ' — ' + (why ? why + ' — ' : '') + names.map((n) => n + ': ' + CHAT_GONE[n]).join(' | '));
  return true;
}

export function retiredSoFar() { return retiredCount; }
