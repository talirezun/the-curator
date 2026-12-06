// views/chat/answer-model.js — the answer body's WORDS and COUNTS (Ask answer
// redesign, CONTRACT Amendment 6, package H; PROPOSAL rev 3 ASK-4…ASK-8,
// ASK-16). PURE: no DOM, no fetch, no state — text and records in, plain
// objects out. views/chat/answer-parts.js draws what this module decides;
// views/chat/read-drawer.js opens the "What this answer read" drawer from it.
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   readRowModel(message, readList, quoted)
//       → { total, notQuoted, leftOut: { count: n|null } | null,
//           pinned?: { titleOnly, notSent } } | null
//     message   the assistant message (its `read` record, `pinned` record)
//     readList  the pages it read (the `read` frame's list or `readPaths`),
//               or null for an answer that kept none
//     quoted    the quoted pages: an array of paths (exact) or a number
//     null when there is nothing to say (no read record and no read list).
//     `leftOut` is keyed on `read.budgetNotable` (NEVER `budgetLimited`: that
//     is nearly every answer — v4.5.0 audit M2) and is only for an UNPINNED
//     answer; its count comes from I's `read.leftOutCount` / `read.leftOut`
//     when recorded, else null (the uncounted words).
//   readRowTitle(model)   "42 more pages read, not quoted"
//   leftOutLine(model)    the calm second line, or '' when nothing was left
//                         out: "1 page that matched was left out for space",
//                         "A page that matched was left out for space"
//   readDrawerModel({ message, readList, sources, titleOf, pro })
//       → the drawer's sections as data (bars, left out, read-not-quoted,
//         cost); see the function.
//   costWords({ message, costText, modelLabel, elapsedMs, pro }) → strings

export const LEFT_OUT_UNCOUNTED = 'A page that matched was left out for space';

export function readRowModel(message, readList, quoted) {
  void message; void readList; void quoted;
  return null;
}

export function readRowTitle(model) { void model; return ''; }
export function leftOutLine(model) { void model; return ''; }
export function readDrawerModel(o) { void o; return null; }
export function costWords(o) { void o; return { cost: '', meta: '' }; }
