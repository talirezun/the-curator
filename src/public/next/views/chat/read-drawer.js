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
//   readDrawerContent(sameOpts, { showAll }) → { payload, model } (PURE)

import { drawerContent } from '../../shared/drawer.js';
import { infoTip } from '../../shared/button.js';
import { EXPLAINERS } from '../../shared/explainers.js';
import { renderAnswer } from '../../shared/answer.js';
import { readDrawerModel } from './answer-model.js';
import { readDrawerBodyHtml } from './answer-parts.js';

const QUESTION_MAX = 90;

/** The answer's Sources, recomputed by the same rule views/chat.js uses. */
function sourcesOfMessage(m) {
  if (!m || typeof m.content !== 'string') return [];
  try {
    return renderAnswer(m.content, {
      titles: m.citationTitles && typeof m.citationTitles === 'object' ? m.citationTitles : null,
      citations: Array.isArray(m.citations) ? m.citations : [],
      pages: Array.isArray(m.citedPages) ? m.citedPages : (Array.isArray(m.citedPagesNow) ? m.citedPagesNow : undefined),
      read: Array.isArray(m.readPaths) ? m.readPaths : undefined,
      via: m.citedVia && typeof m.citedVia === 'object' ? m.citedVia : undefined,
    }).sources;
  } catch { return []; }
}

/** "Q2 · which mattered most — the stored-program idea or the shift…" */
function questionLine(o) {
  const q = typeof o.question === 'string' ? o.question.replace(/\s+/g, ' ').trim() : '';
  if (!q) return '';
  const cut = q.length > QUESTION_MAX ? q.slice(0, QUESTION_MAX - 1).replace(/\s+\S*$/, '') + '…' : q;
  return (Number.isInteger(o.questionNo) && o.questionNo > 0 ? 'Q' + o.questionNo + ' · ' : '') + cut;
}

export function readDrawerContent(o, st) {
  const x = o || {};
  const s = st || {};
  const sources = Array.isArray(x.sources) ? x.sources : sourcesOfMessage(x.message);
  const model = readDrawerModel({
    message: x.message, readList: x.readList, sources, titleOf: x.titleOf, pro: !!x.pro,
    costText: x.costText, modelLabel: x.modelLabel, elapsedMs: x.elapsedMs,
    modelLabelOf: x.modelLabelOf,
  });
  // The ⓘ says what the AI was given and why a page can be left out (G
  // writes the 'ask.read' explainer; until it exists the drawer has no ⓘ).
  const info = Object.prototype.hasOwnProperty.call(EXPLAINERS, 'ask.read')
    ? infoTip({ id: 'answer-rd-info', key: 'ask.read' }) : '';
  const payload = drawerContent({
    title: 'What this answer read',
    kicker: 'Ask',
    brain: 'you',
    infoHtml: info,
    line: questionLine(x),
    body: readDrawerBodyHtml(model, { showAll: s.showAll === true, pro: !!x.pro }),
    returnFocusTo: x.returnFocusTo,
    slug: 'answer-read-' + (Number.isInteger(x.index) ? x.index : 0),
  });
  return { payload, model };
}

/**
 * Open the drawer through the shell's reader and wire its presses: a page row
 * opens that page (focus comes back to the row that opened the drawer when
 * the reader closes), "Show all N" repaints the list in full and keeps focus
 * on the list. Returns the reader's epoch, or -1 when it could not open.
 */
export function openAnswerReadDrawer(o) {
  const x = o || {};
  if (typeof x.openReader !== 'function' || !x.message) return -1;
  const st = { showAll: false };
  let epoch = -1;
  const paint = (focusSel) => {
    const { payload, model } = readDrawerContent(x, st);
    epoch = x.openReader(payload);
    if (epoch === -1 || typeof document === 'undefined') return;
    const root = document.getElementById('reader-root');
    if (!root) return;
    const body = root.querySelector('[data-kit-drawer]') || root;
    body.querySelectorAll('[data-kit-row-open]').forEach((btn) => {
      const key = btn.getAttribute('data-kit-row-open') || '';
      const mm = /^rd-(lo|nq|pl)-(\d+)$/.exec(key);
      if (!mm) return;
      const list = mm[1] === 'lo' ? (model.leftOut ? model.leftOut.rows : [])
        : (mm[1] === 'pl' ? (model.howChosen ? model.howChosen.rows : []) : model.notQuoted);
      const r = list[Number(mm[2])];
      if (!r) return;
      btn.addEventListener('click', (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof x.openPage === 'function') x.openPage(r.path, r.title, x.returnFocusTo);
      });
    });
    const all = body.querySelector('[data-rd-all]');
    if (all) {
      all.addEventListener('click', () => {
        st.showAll = true;
        paint('#answer-rd-read [data-kit-row-open]');
      });
    }
    if (focusSel) {
      const rows = body.querySelectorAll(focusSel);
      const f = rows.length > 6 ? rows[6] : rows[0];
      if (f && typeof f.focus === 'function') f.focus();
    }
  };
  paint();
  return epoch;
}
