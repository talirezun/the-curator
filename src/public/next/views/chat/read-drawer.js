// views/chat/read-drawer.js — "What this answer read" (CONTRACT Amendment 6,
// package H; PROPOSAL ASK-6, mockup m4). The ONE drawer (shared/drawer.js
// drawerContent, opened through app.js openReader): three labelled bars
// (pages read · titles listed · conversation so far, each saying the limit it
// hit), the pages left out for space when recorded, the pages read but not
// quoted one row each ("Show all N"), and the cost (Pro adds tokens and the
// rates priced when answered).
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   openAnswerReadDrawer({ message, index, question, questionNo, pro, titleOf,
//       openReader, openPage, returnFocusTo, sources, readList, costText,
//       modelLabel }) → epoch | -1
//     message     the assistant message
//     question    its question's text; questionNo its number (Q2)
//     openReader  app.js openReader bound to the view's mount token
//     openPage    (path, title, backId) — a row in the drawer opens its page
//     returnFocusTo  the id of the control that opened it (Esc returns there)
//     sources     optional: the answer's Sources (shared/answer.js); else
//                 recomputed from the message
//     readList    optional: the pages read; else `message.readPaths`
//     costText    optional: the cost figure as G says it ("$0.0048")
//     modelLabel  optional: the model that answered
//   readDrawerContent(sameOpts, { showAll }) → the drawer payload (PURE)

export function readDrawerContent(o, state) { void o; void state; return null; }
export function openAnswerReadDrawer(o) { void o; return -1; }
