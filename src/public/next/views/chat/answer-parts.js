// views/chat/answer-parts.js — the answer body's MARKUP beyond the Sources
// block (CONTRACT Amendment 6, package H). DOM-FREE: every export returns a
// string, drawn ONLY from kit parts (shared/button.js, row.js, viz.js,
// drawer.js). Classes of its own are `answer-*`, layout only.
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   readRowHtml(model, { index, panel }) → TRUSTED markup for
//       shared/answer.js sourcesHtml's `map.readRow`: the "+ 42 more pages
//       read, not quoted ›" row (both modes) and, only when true, its calm
//       second line (never-hide, `data-never-pro`). '' for a null model.
//       Hook: `data-ans-read="<index>"`; the press target's id is
//       `ans-read-<index>` (`ans-read-p-<index>` in the full-screen panel).
//   answerActionsHtml({ index, copy, reask, map, mapFull, costHtml,
//       answeredBy, pro, modelLabel, elapsedMs, failed }) → the per-answer
//       action row: [Copy] [Ask again…] [Show this answer on the map] and the
//       cost at the right (Simple "Cost $x"; Pro "‹model› · 1.9 s · $x").
//       copy / reask  booleans: draw that button
//       map      'off' (no button) | 'show' | 'on' (pressed: "This answer is on
//                the map ✓", aria-pressed="true")
//       mapFull  true: the button opens the map full screen ("… ⤢", phone)
//       costHtml TRUSTED: the cost figure (G's), '' when none
//       answeredBy Simple: the answering model when it is not the quiet
//                line's ("answered by …"), else ''
//       failed   true: a failed turn — Ask again only, no cost
//       Hooks: `data-ans-copy`, `data-ans-reask`, `data-ans-map` = index.
//   readDrawerBodyHtml(model, { showAll, pro }) → the drawer's body.

export function readRowHtml(model, o) { void model; void o; return ''; }
export function answerActionsHtml(o) { void o; return ''; }
export function readDrawerBodyHtml(model, o) { void model; void o; return ''; }
