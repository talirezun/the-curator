// views/chat/answer-actions.js — the answer body's PRESSES (CONTRACT
// Amendment 6, package H): the copy mechanics (moved out of views/chat.js)
// and ONE delegated wiring for every hook the answer body draws.
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   copyText(text) → Promise<boolean>   true when the clipboard took it; never
//                                       rejects (no Clipboard API → false)
//   markCopyOutcome(btn, ok)            the outcome ON the pressed button (its
//                                       glyph, nothing moves) and in the live
//                                       region after it; reset after 1.5 s
//   wireAnswerBody(threadEl, deps) → unbind
//     Bound once per element (a second call replaces the deps). deps:
//       copy(i, btn)        optional; default: copyText(thread()[i].content)
//                           + markCopyOutcome
//       reask(i, btn)       Ask again… (G opens its priced dialog)
//       showOnMap(i, btn)   Show this answer on the map
//       openPage(path, title, backId)   a Sources row or a drawer row
//       sourceOf(i, n)      → { path, title } | null — answer i's source n
//                           (G's answerSources + sourceByNumber)
//       flyTo(i, path)      optional: the map is open, fly to that page
//       openReader(content) → epoch   app.js openReader bound to the mount
//       thread()            → the messages
//       pro()               → Pro on
//       titleOf(path)       → a page title or ''
//       drawerOpts(i)       optional → extra openAnswerReadDrawer options
//                           ({ costText, modelLabel, sources, readList })
//     Hooks: `data-ans-copy`, `data-ans-reask`, `data-ans-map`,
//     `data-ans-read`, and a Sources row (`data-src-row="<n>"` inside a kit
//     table row; a press anywhere on the row opens it).

export const COPY_FEEDBACK_MS = 1500;

export function copyText(text) { void text; return Promise.resolve(false); }
export function markCopyOutcome(btn, ok) { void btn; void ok; }
export function wireAnswerBody(threadEl, deps) { void threadEl; void deps; return () => {}; }
