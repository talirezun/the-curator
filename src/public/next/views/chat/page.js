// views/chat/page.js — the Chat page's MARKUP, drawn from the shared kit
// (phase 4, 2026-11-28; ONE version for everyone since v4.23.0).
//
// DOM-FREE: every export returns a string. views/chat.js gathers its state,
// asks views/chat/model.js what to say, and paints what this module draws.
// Classes of its own are `chp-` and LAYOUT ONLY (views/chat/chat-page.css);
// rows, notices, the segmented control and the page anatomy are the kit's.
// A warning, a cost, a refusal, a confirm and a press's outcome are always in
// sight, never behind Options, a menu or a drawer.

import { objectPage } from '../../shared/object-page.js';
import { notice } from '../../shared/notice.js';
import { segmented } from '../../shared/tabs.js';
import { fmtCount } from '../../shared/format.js';
import { STYLE_ORDER, STYLE_WORDS, ADD_KEY_WORDS } from './model.js';
import { icon } from '../../shared/icons.js';
import { pageKindTag } from '../../shared/page-kind.js';
import { linkButton, iconButton, button, infoTip } from '../../shared/button.js';
import { markerShape, stateDoor } from '../../shared/status.js';
import { MAP_WORDS, mapKicker, mapHeadline, tierLineShown } from './map-model.js';
import * as W from '../../shared/constellation/model.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/**
 * The head: the conversation's title with Ask's ⓘ right after it, Save ▾, and the
 * map's button (Show the map / Hide the map, in every conversation, always at the same place).
 * The domain is on the composer (its dot and name).
 * The head follows its COLUMN's width (`stack: 'container'`). The "↑ Q2 ·
 * ‹question›" line under it is shown only in the narrow column
 * (views/chat/chat-page.css).
 *
 *   o.title       the conversation's title ("New conversation" for none)
 *   o.infoHtml    TRUSTED: the ⓘ (shared/button.js infoTip, key 'chat.page')
 *   o.mapHtml     TRUSTED: the map button (or the Off line), or ''
 *   o.actionHtml  TRUSTED: Save ▾ and its caption, or ''
 *   o.qline       { n, text } the question the answer in view belongs to, or null
 */
export function chatHeadHtml(o) {
  const x = o || {};
  const q = x.qline && typeof x.qline === 'object' && x.qline.text ? x.qline : null;
  return '<div class="chp-head" id="chat-head" data-tip-bound>' +
    objectPage({
      title: x.title || 'New conversation',
      titleInfo: x.infoHtml || '',
      // the map's button is the last one, at the column's edge: Save comes in beside it and never moves it (owner, 5.png)
      primaryAction: (x.actionHtml || '') + (x.mapHtml || ''),
      stack: 'container',
    }) +
    qlineHtml(q) +
  '</div>';
}

/** "↑ Q2 · ‹question›": a press scrolls to that question (the narrow column only). */
export function qlineHtml(q) {
  if (!q) return '<p class="chp-qline" id="chat-qline" hidden></p>';
  const n = Number.isInteger(q.n) && q.n > 0 ? q.n : 1;
  // a kit link: it only moves the view to the question (the view routes it)
  return '<p class="chp-qline" id="chat-qline">' +
    linkButton({ label: '↑ Q' + n + ' · ' + q.text, attrs: { 'data-qline-to': String(q.index == null ? '' : q.index), 'aria-label': 'Go to question ' + n + ': ' + q.text } }) +
  '</p>';
}

/** The line under the composer (views/chat/model.js askLineText), empty when nothing stands in the way. With no key, its words are the door to Setup's API key step (v4.19.1, F47). */
export function quietLineHtml(text) {
  return '<p class="chp-quiet" id="chat-quiet-line"' + (text ? '' : ' hidden') + '>' + quietLineInner(text) + '</p>';
}
export function quietLineInner(text) {
  const t = String(text || '');
  const i = t.indexOf(ADD_KEY_WORDS);
  if (i === -1) return escapeHtml(t);
  return escapeHtml(t.slice(0, i)) + stateDoor('<span>' + escapeHtml(ADD_KEY_WORDS) + '</span>', { section: 'get-started', item: 'api-key', flow: 'api-key' }, { word: ADD_KEY_WORDS, id: 'chat-key-door' }) + escapeHtml(t.slice(i + ADD_KEY_WORDS.length));
}

/**
 * OPTIONS: one button on the composer, and the panel it opens above the
 * controls: the model, the answer length and the project of the next question.
 * What is not at its default is on the button's face, so it is never hidden.
 *   o = { open, words: optionsWords(...) }
 */
export function optionsButtonHtml(o) {
  const x = o || {};
  const words = Array.isArray(x.words) ? x.words : [];
  return button({ kind: 'secondary', size: 'sm', label: ['Options'].concat(words).join(' · '), id: 'chat-options-btn',
    attrs: { 'aria-expanded': x.open ? 'true' : 'false', 'aria-controls': 'chat-options', ...(words.length ? { 'data-options-set': String(words.length) } : {}) } });
}
/** o = { modelHtml, lengthHtml, projectHtml (TRUSTED), line } — the project's host is always drawn (its list arrives later). */
export function optionsPanelHtml(o) {
  const x = o || {};
  const opt = (label, html) => '<div class="chp-opt"><span class="chp-opt-k">' + escapeHtml(label) + '</span>' + html + '</div>';
  return (x.modelHtml ? opt('Model', x.modelHtml) : '') +
    opt('Answer length', x.lengthHtml || '') +
    '<div class="chat-project-host" id="chat-project-host">' + (x.projectHtml || '') + '</div>' +
    '<p class="chp-opt-line" id="chat-next-line">' + escapeHtml(x.line || '') + '</p>';
}
/** The project's row inside its host. */
export function optionsProjectHtml(html) {
  return html ? '<div class="chp-opt"><span class="chp-opt-k">Project</span>' + html + '</div>' : '';
}

/** The answer length: Short · Balanced · Long (a kit segmented). */
export function lengthSegmentedHtml(active) {
  return '<span class="chp-len">' + segmented({
    id: 'chat-length',
    label: 'Answer length',
    active,
    items: STYLE_ORDER.map((s) => ({ id: s, label: STYLE_WORDS[s] })),
  }) + '</span>';
}

/**
 * The empty thread: ONE sentence, and an example question that fills the
 * composer (the domain picker is the composer's own, right under it).
 *
 *   o.domainName, o.pages (number|null), o.example
 */
export function emptyLedeText(o) {
  const x = o || {};
  const pages = typeof x.pages === 'number' && x.pages >= 0 ? x.pages : null;
  return 'Ask your ' + (x.domainName || 'domain') + ' pages anything' +
    (pages === null ? '' : ' (' + fmtCount(pages) + ' page' + (pages === 1 ? '' : 's') + ')') +
    '. Each answer numbers the pages it cites: press a number to open that page.';
}

export function emptyStateHtml(o) {
  const x = o || {};
  return '<div class="chp-empty">' +
    '<p class="chp-empty-lede" id="chat-empty-lede">' + escapeHtml(emptyLedeText(x)) + '</p>' +
    (x.example
      ? '<span class="chp-example">' + button({ kind: 'secondary', size: 'sm', label: 'Try: ' + x.example, attrs: { 'data-chat-example': x.example } }) + '</span>'
      : '') +
  '</div>';
}

// ── THE MAP BESIDE ASK (Constellation, package C; CN-1 … CN-18) ─────────────
// The markup around the stage: the header's Map button, the stage's head
// band, the tier line and its ⓘ panel, and the full-screen panel of the
// answer's pages. The stage itself (canvas, numbered badges, labels, legend,
// the whole-brain inset) is shared/constellation/stage.js's. Every word comes
// from views/chat/map-model.js.

/**
 * The header's Map button: a secondary button with its pressed state
 * (`aria-pressed`, never "Map on") and, until first opened or 30 days, a
 * neutral "new" word beside the label (CN-3).
 *   o.open  the map is open   o.isNew  draw the "new" word
 */
export function mapButtonHtml(o) {
  const x = o || {};
  // Off: one quiet line where the button was — the
  // map is still a feature of this app, and Settings is where it comes back.
  if (x.off) {
    return '<span class="chp-map-offline"' + (x.inSources ? '' : ' id="chat-map-off"') + ' data-never-pro>' + escapeHtml(W.OFF_LINE) +
      '<span aria-hidden="true"> · </span>' + linkButton({ label: W.OFF_ACTION, attrs: { 'data-map-turn-on': '' } }) + '</span>';
  }
  // ASK-18: the head's button opens and closes the whole map — "Show the map"
  // / pressed "Hide the map" (a phone opens it full screen: "Map ⤢"). A kit
  // secondary button with the map glyph; the "new" word sits beside it (CN-3).
  // On a phone's column only the glyph is drawn (chat-page.css); the word stays
  // the button's name for a screen reader, and the title says what it is.
  const label = x.phone ? MAP_WORDS.phone : x.open ? MAP_WORDS.hide : MAP_WORDS.show;
  return '<span class="chp-map-entry">' + (x.isNew ? '<span class="chp-map-new">' + escapeHtml(MAP_WORDS.newTag) + '</span>' : '') + button({
    kind: 'secondary', size: 'md', icon: 'you', label, id: 'chat-map-btn', title: MAP_WORDS.buttonTip,
    attrs: { 'aria-pressed': x.open ? 'true' : 'false', 'aria-controls': 'chat-map' },
  }) + '</span>';
}

/**
 * The stage's head band (the ONE head over the map: the stage draws none of
 * its own in Ask, `head: false`): the kicker, the head line "50 pages read, 8
 * quoted · in ● Fermentation" (an answer from a selection: "18 selected · all
 * 18 read in full · 8 quoted", CN-24.10; plus, in both modes, "· 18 selected"
 * and a Layers view that is not the Research view, CN-25.2), the grey tier
 * line when the map draws lighter than the setting chose (CN-17: the
 * off/unknown ○, never amber) with its ⓘ, and the buttons — Keep ▾ (CN-26,
 * its menu under it), Connect two notes, Clear the map, Full screen (or Leave
 * full screen · Esc), Close. The old chips moved into the stage's Layers panel
 * (CN-25.1). v4.24.1: the question the map's answer answers is the title and,
 * from two answers on, the list of them; Connect's switch and its two page
 * pickers stand in Connect's own panel (mapConnectPanelHtml), so the band keeps
 * its height and never pushes the tool bar under a panel.
 *   o = { view: 'answer'|'connect', streaming, hasAnswer, read, quoted,
 *         domainName, dotClass, tier, tierReason, mode, full, fullScreen,
 *         tipOpen, selectedSaid, stateSaid, selHeadline, keep, keepOpen,
 *         keepMenuHtml (TRUSTED), question, historyHtml (TRUSTED: the title as the list of answers), latestHtml (TRUSTED) }
 * Every word is shared/constellation/model.js's (or keep-model.js's). Nothing
 * in the band is behind a mode.
 */
export function mapHeadHtml(o) {
  const x = o || {};
  const connect = x.view === 'connect';
  const kicker = mapKicker({ streaming: !!x.streaming, hasAnswer: !!x.hasAnswer, tier: x.tier, view: x.view, backTo: x.backTo, fullScreen: x.full && x.fullScreen ? x.fullScreen : null });
  const line = (typeof x.selHeadline === 'string' && x.selHeadline && !x.streaming) ? x.selHeadline
    : mapHeadline({ streaming: !!x.streaming, hasAnswer: !!x.hasAnswer, read: x.read, quoted: x.quoted, titleOnly: x.titleOnly, atLeast: x.atLeast, answers: x.answers, backTo: x.backTo, pages: x.pages });
  const where = (x.hasAnswer || x.streaming || x.backTo) && x.domainName
    ? '<span class="chp-map-in">' + (x.historyHtml || x.question ? '<span aria-hidden="true">·</span> in ' : 'in ') +
      (x.dotClass ? '<span class="cur-sb-dot ' + escapeHtml(x.dotClass) + '" aria-hidden="true"></span>' : '') +
      '<span>' + escapeHtml(x.domainName) + '</span></span>'
    : '';
  // CN-24/CN-25: the selection's size and a non-default Layers view are said
  // in the head line always (the old chips moved into Layers, drawn by
  // the stage, shown in both modes)
  // a selection answer's own head already opens with "N selected" (selHeadline):
  // the same words are not said twice on one band (integration, s3)
  const saidSel = typeof x.selectedSaid === 'string' && x.selectedSaid && !(line === x.selHeadline && x.selHeadline.indexOf(x.selectedSaid) === 0) ? x.selectedSaid : '';
  const saidWords = [saidSel, x.stateSaid].filter((t) => typeof t === 'string' && t);
  const saidHtml = saidWords.map((t) => '<span class="chp-map-said" data-never-pro><span aria-hidden="true">·</span> ' + escapeHtml(t) + '</span>').join('') +
    (Number.isInteger(x.notOnMap) && x.notOnMap > 0 ? '<span class="chp-map-said" data-never-pro><span aria-hidden="true">·</span> ' + escapeHtml(W.notOnMapYet(x.notOnMap)) + '</span>' : '');
  // v4.19.0 (F23): `waiting` = what of the map is still missing, in one line (model.js waitLine);
  // '' while the stage's own card says it
  const waitState = x.arranging ? { state: 'arranging' } : x.waiting;
  const arranging = waitState ? '<p class="chp-map-tier" data-never-pro>' + markerShape('unknown', 14) + '<span>' + escapeHtml(W.waitLine(x.backTo ? { ...waitState, noAnswer: true } : waitState)) + '</span>' +
    (waitState.state === 'failed' ? button({ kind: 'secondary', size: 'sm', label: W.TRY_AGAIN, attrs: { 'data-map-again': '' } }) : '') + '</p>' : '';
  const ex = W.tierExplain({ tier: x.tier, reason: x.tierReason });
  const tier = tierLineShown(x.mode, x.tier)
    ? '<p class="chp-map-tier" data-never-pro>' + markerShape('off', 14) + '<span>' + escapeHtml(MAP_WORDS.tierLine + (x.tier === 'still' ? ' · still drawing' : '')) + '</span>' +
        '<button type="button" class="chp-map-info" id="chat-map-tier-info" aria-expanded="' + (x.tipOpen ? 'true' : 'false') + '"' +
        ' aria-controls="chat-map-tier-panel" aria-label="' + escapeHtml(MAP_WORDS.tierInfo) + '">' + icon('info', { size: 14 }) + '</button>' +
        // v4.22.0 (P16): the way back stands on the line itself, never only in Settings.
        (x.mode === 'auto' && x.tierReason !== 'no-webgl' ? button({ kind: 'secondary', size: 'sm', label: MAP_WORDS.fullMap, id: 'chat-map-full-tier' }) : '') + '</p>' +
      '<div class="chp-map-tip" id="chat-map-tier-panel" role="note"' + (x.tipOpen ? '' : ' hidden') + '>' +
        '<p class="chp-map-tip-title">' + escapeHtml(ex.title) + '</p>' +
        '<p>' + escapeHtml(ex.body[0]) + '</p>' +
        '<p class="chp-map-tip-quiet">' + escapeHtml(ex.body[1]) + '</p>' +
        // the kit's button (pre-release consistency pass: it was a hand-built face with a 13 px icon)
        button({ kind: 'secondary', size: 'sm', icon: 'gear', label: ex.action, id: 'chat-map-open-settings' }) +
      '</div>'
    : '';
  // Amendment 6: every control on the band is the kit's; Keep left the band (Save ▾ in Ask's head is the one door, ASK-2);
  // "Leave full screen" carries its key as a key hint. v4.24.1: they are quiet buttons (no frame over the moving map),
  // "Connect two pages" is pressed while its panel is there; hover words as before (title and aria-description). No primary.
  const connectBtn = button({ kind: 'quiet', size: 'sm', icon: 'link', label: MAP_WORDS.connect, title: MAP_WORDS.connectTip, id: 'chat-map-connect', attrs: { 'aria-pressed': connect ? 'true' : 'false' } });
  const clearBtn = button({ kind: 'quiet', size: 'sm', label: MAP_WORDS.clearMap, title: MAP_WORDS.clearTip, id: 'chat-map-clear' });
  const leave = button({ kind: 'quiet', size: 'sm', label: String(MAP_WORDS.leaveFull).replace(/\s*·\s*Esc$/, ''), id: 'chat-map-full', attrs: { 'aria-keyshortcuts': 'Escape' } })
    .replace(/<\/button>$/, '<kbd class="chp-kbd" aria-hidden="true">Esc</kbd></button>');
  const fullIcon = iconButton({ icon: 'full', size: 'sm', label: MAP_WORDS.fullScreen, id: 'chat-map-full' });
  // the words that stood small over the title ("Map · the answer's pages", "Full screen · Opened from Ask · … · All 8 domains") are its hover text
  const hover = kicker;
  // The question is the title (v4.24.1), and from two answers on it opens the list of them; the line under it says what the map shows
  const title = x.historyHtml ? '<div class="chp-map-history-bar">' + x.historyHtml + '</div>'
    : x.question ? '<p class="chp-map-q" title="' + escapeHtml(x.full ? hover + ' · ' + x.question : x.question) + '">' + escapeHtml(x.question) + '</p>' : '';
  return '<header class="chp-map-head">' +
      '<div class="chp-map-band-top">' +
        '<div class="chp-map-titles">' +
          (title || '<p class="chp-map-q" title="' + escapeHtml(hover) + '">' + escapeHtml(line) + '</p>') +
          '<p class="chp-map-line chp-map-under">' + (title ? '<span>' + escapeHtml(line) + '</span>' : '') + where + saidHtml + (x.latestHtml ? '<span class="chp-map-latest"><span aria-hidden="true">· </span>' + x.latestHtml + '</span>' : '') + '</p>' +
          arranging + tier +
        '</div>' +
        '<div class="chp-map-acts">' +
          connectBtn + (x.nothingShown === true ? '' : clearBtn) +
          '<span class="chp-map-sep" aria-hidden="true"></span>' +
          // Opened from another page (shared/map-door.js): one way back, by its name; on a narrow window it is the only way out
          (x.full ? (x.backTo && x.narrow ? '' : leave) : fullIcon) +
          (x.backTo ? button({ kind: 'secondary', size: 'sm', label: x.backTo, title: x.backTitle || undefined, id: 'chat-map-close' }) : x.full ? '' : iconButton({ icon: 'x', size: 'sm', label: MAP_WORDS.close, id: 'chat-map-close', attrs: { 'data-map-close': '' } })) +
        '</div>' +
      '</div>' +
    '</header>';
}

/**
 * Connect's panel (c4; CN-6): "How they link in your notes", "7 steps · 8 pages
 * · 2 domains", every step numbered in its domain's colour (a button that
 * opens the page), "same name in two domains" where the path changes domain,
 * "Free · worked out from your links on this computer" with its ⓘ, and the
 * ONE paid follow-up "Ask about this link" with its price ON the button (an
 * ordinary Ask; `askHtml` is the kit's paid button, built by the caller).
 *   o = { state: 'pick'|'same'|'working'|'found'|'none'|'not-ready'|'failed',
 *         steps: [{ title, domainLabel, kind, dotClass, bridge }], domains,
 *         pickersHtml (TRUSTED: From and To), hasAnswer, askHtml }
 * Every state says something in words.
 */
export function mapConnectPanelHtml(o) {
  const x = o || {};
  const C = W.CONNECT;
  // v4.24.1: ONE panel under the bar: its name, × back to the answer, the two pages, the way
  const top = '<div class="chp-map-ch"><p class="chp-map-ct">' + escapeHtml(C.connect) + '</p>' +
      iconButton({ icon: 'x', size: 'sm', label: x.hasAnswer === false ? C.close : C.back, id: 'chat-map-connect-close' }) + '</div>' +
    (x.pickersHtml ? '<div class="chp-map-fields">' + x.pickersHtml + '</div>' : '');
  const open = '<aside class="chp-map-panel chp-map-connect" aria-label="' + escapeHtml(C.panelKicker) + '">' + top;
  const head = '<p class="chp-map-kicker">' + escapeHtml(C.panelKicker) + '</p>';
  const say = (t) => open + head + '<p class="chp-map-connect-say" data-never-pro>' + escapeHtml(t) + '</p></aside>';
  if (x.state === 'pick' || !x.state) return say(C.pickBoth);
  if (x.state === 'same') return say(C.same);
  if (x.state === 'working') return say(C.working);
  if (x.state === 'none') return say(C.noPath);
  if (x.state === 'not-ready') return say(C.notReady);
  if (x.state === 'failed') return say(C.failed);
  const steps = Array.isArray(x.steps) ? x.steps : [];
  const hl = W.headline({ view: 'connect', pages: steps.length, domains: x.domains || 1 }).text;
  let list = '';
  steps.forEach((s, i) => {
    // ONE mark for a crossing, the legend's own
    if (s.bridge) list += '<li class="chp-map-step-bridge" data-never-pro><i class="chp-map-bridge-mark" aria-hidden="true"></i><span>' + escapeHtml(C.sameName) + '</span></li>';
    // its accessible name is the map badge's own ("Step n: title") + where it is
    list += '<li><button type="button" class="chp-map-step" data-map-step="' + i + '" aria-label="' +
        escapeHtml(W.badgeName(i + 1, s.title, { step: true }) + ', ' + W.stepMeta(s.domainLabel, s.kind)) + '">' +
      '<span class="chp-map-step-n ' + escapeHtml(s.dotClass || '') + '" aria-hidden="true">' + (i + 1) + '</span>' +
      '<span class="chp-map-step-text"><span class="chp-map-step-title">' + escapeHtml(s.title) + '</span>' +
      '<span class="chp-map-step-meta">' + escapeHtml(String(s.domainLabel || '')) + '</span></span>' + pageKindTag(s.kind) + '</button></li>';
  });
  return open + head +
    '<p class="chp-map-connect-hl" data-never-pro>' + escapeHtml(hl) + '</p>' +
    '<ol class="chp-map-steps">' + list + '</ol>' +
    // the kit's ⓘ (pre-release consistency pass: it was a hand-built ⓘ whose panel pushed the list down)
    '<p class="chp-map-free" data-never-pro><span>' + escapeHtml(C.free) + '</span>' + infoTip({ id: 'chat-map-free-tip', key: 'map.connect-free' }) + '</p>' +
    (x.askHtml || '') +
  '</aside>';
}

/**
 * Full screen covers the thread, so the answer's pages float on the stage
 * (never visual-only, ASK-13): the SAME Sources block the thread draws under
 * the answer (H's shared/answer.js sourcesHtml with `map.panel`, trusted) —
 * its head ends in a quiet "Hide list" (hideListButtonHtml, leaving a tab
 * "Sources · 8" that brings it back) and its foot says the answer's cost in
 * BOTH modes (panelFootHtml, `data-never-pro`).
 *   o = { sourcesHtml (TRUSTED), count, hidden }
 * A bare string is the old call (the block only).
 */
export function mapPanelHtml(o) {
  const x = typeof o === 'string' ? { sourcesHtml: o } : (o || {});
  if (!x.sourcesHtml) return '';
  const n = Number.isInteger(x.count) && x.count >= 0 ? x.count : null;
  if (x.hidden) {
    return '<aside class="chp-map-panel chp-map-panel-min" aria-label="' + escapeHtml(MAP_WORDS.panelTitle) + '">' +
      button({ kind: 'secondary', size: 'sm', label: 'Cited pages' + (n !== null ? ' · ' + n : ''), id: 'chat-map-list-show', attrs: { 'aria-expanded': 'false' } }) +
    '</aside>';
  }
  return '<aside class="chp-map-panel" aria-label="' + escapeHtml(MAP_WORDS.panelTitle) + '">' + x.sourcesHtml + '</aside>';
}

/** The panel's quiet "Hide list" (the Sources head's end, H's `map.headEnd`). */
export function hideListButtonHtml() {
  return button({ kind: 'quiet', size: 'sm', label: MAP_WORDS.hideList, id: 'chat-map-list-hide', attrs: { 'aria-expanded': 'true' } });
}

/** The panel's cost foot (H's `map.foot`). */
export function panelFootHtml(costLineHtml) {
  return costLineHtml ? '<span class="chp-map-panel-foot" data-never-pro>' + costLineHtml + '</span>' : '';
}

/** The map could not load here: said in both modes; Ask is unaffected. */
export function mapFailedHtml() {
  return '<div class="chp-map-failed">' + notice({ tone: 'info', title: MAP_WORDS.loadFailed, line: MAP_WORDS.loadFailedLine,
    actions: [{ label: W.TRY_AGAIN, attrs: { 'data-map-reload': '' } }] }) + '</div>';
}

// ── SELECT AND ASK (CN-24) · KEEP YOUR RESEARCH (CN-26) ─────────────────────
// The composer's chip (s2), the thread's chip on a question asked about a
// selection (s3), the map's Keep ▾ menu (k1) and the research page's outcome
// card (k2). Every word is views/chat/selection-model.js's or
// views/chat/keep-model.js's (or shared/constellation/model.js's); every
// price is the kit's AI-paid button (shared/button.js). A refusal, a price
// and an outcome carry `data-never-pro`.

/**
 * The chip above the instruction: "● 18 pages from the map ✕", the truth line
 * "✓ All 18 read in full · Edit ›", the selection outside this domain with
 * "Ask in ‹domain› ›", the over-200 refusal, and (Edit open) the list.
 *   o = { count, dotClass, truth, checking, failed, over, overText, outside: [{ domain, label, count, dotClass }],
 *         editOpen, list: [{ path, title, status }], words }
 */
export function selectionTopHtml(o) {
  const x = o || {};
  const w = x.words || {};
  const outside = Array.isArray(x.outside) ? x.outside : [];
  const truth = x.truth
    ? '<span data-never-pro><span class="chp-sel-ok" aria-hidden="true">✓ </span><span id="chat-sel-fits-text">' + escapeHtml(x.truth) + '</span></span>'
    : x.failed ? '<span data-never-pro>' + escapeHtml(w.planFailed || '') + '</span>'
      : x.checking ? '<span data-never-pro>' + escapeHtml(w.checking || '') + '</span>' : '';
  const edit = x.count > 0
    ? linkButton({ label: w.edit || 'Edit', attrs: { 'data-sel-edit': '', 'aria-expanded': x.editOpen ? 'true' : 'false', 'aria-controls': 'chat-sel-list' } }) : '';
  const list = x.editOpen && Array.isArray(x.list)
    ? '<ul class="chp-sel-list" id="chat-sel-list" aria-label="' + escapeHtml(w.listLabel || '') + '">' + x.list.map((p, i) =>
      '<li><span class="chp-sel-list-title">' + escapeHtml(p.title || p.path) + '</span>' +
        (p.status ? '<span class="chp-sel-list-how">' + escapeHtml(p.status) + '</span>' : '') +
        iconButton({ icon: 'x', size: 'sm', label: (w.removeOne || '') + ': ' + (p.title || p.path), attrs: { 'data-sel-remove': String(i) } }) + '</li>').join('') +
      '</ul>'
    : '';
  return '<div class="chp-sel" id="chat-sel">' +
      '<div class="chp-sel-top">' +
        '<span class="chp-sel-head" id="chat-sel-head" data-never-pro>' + (x.dotClass ? '<span class="cur-sb-dot ' + escapeHtml(x.dotClass) + '" aria-hidden="true"></span>' : '') +
          '<span class="chp-sel-head-text">' + escapeHtml(x.chipText || '') + '</span>' +
          iconButton({ icon: 'x', size: 'sm', label: w.remove || '', attrs: { 'data-sel-clear': '' } }) +
        '</span>' +
      '</div>' +
      ((truth || edit) ? '<p class="chp-sel-fits" id="chat-sel-fits">' + truth + (truth && edit ? '<span aria-hidden="true"> · </span>' : '') + edit + '</p>' : '') +
      outside.map((r) => '<p class="chp-sel-outside">' + (r.dotClass ? '<span class="cur-sb-dot ' + escapeHtml(r.dotClass) + '" aria-hidden="true"></span>' : '') +
        '<span data-never-pro>' + escapeHtml(r.text) + '</span><span aria-hidden="true"> · </span>' +
        linkButton({ label: r.askIn, attrs: { 'data-sel-ask-in': r.domain } }) + '</p>').join('') +
      (x.over ? '<div data-never-pro>' + notice({ tone: 'info', title: x.overTitle || '', line: x.overText }) + '</div>' : '') +
      list +
    '</div>';
}

/** The one-press alternatives under the instruction: each REPLACES the text and sends nothing. */
export function selectionSuggestHtml(o) {
  const x = o || {};
  const list = Array.isArray(x.alternatives) ? x.alternatives : [];
  if (!list.length) return '';
  return '<div class="chp-sel-sugg" id="chat-sel-sugg" role="group" aria-label="' + escapeHtml(x.label || '') + '">' +
    list.map((t) => button({ kind: 'secondary', size: 'sm', label: t, attrs: { 'data-sel-suggest': t } })).join('') +
  '</div>';
}

/** The composer's line under a selection (CN-24.11), in both modes. */
export function selectionLineHtml(text) {
  return '<p class="chp-quiet chp-sel-line" id="chat-sel-line" data-never-pro>' + escapeHtml(text || '') + '</p>';
}

/** The chip on a question that was asked about a selection (s3): "● 18 pages from the map". */
export function userChipHtml(o) {
  const x = o || {};
  return '<span class="chp-sel-head chp-sel-asked" data-never-pro>' + (x.dotClass ? '<span class="cur-sb-dot ' + escapeHtml(x.dotClass) + '" aria-hidden="true"></span>' : '') +
    '<span>' + escapeHtml(x.text || '') + '</span></span>';
}

/**
 * The research page's outcome card in the thread (k2): what was saved, where
 * and what it cost; its title; what it links ("Links the 8 quoted pages ·
 * added to the index · joins the map in a moment", then "on the map now");
 * every quoted page it could not link, by name and why; Open and Show on the
 * map (its file path is in the reader).
 *   o = { words, headline, title, links, notLinked: [string], key }
 */
export function keepOutcomeHtml(o) {
  const x = o || {};
  const w = x.words || {};
  return '<div class="chp-keep-done" data-keep-card="' + escapeHtml(x.key || '') + '">' +
      '<p class="chp-keep-done-head" data-never-pro><span aria-hidden="true">✓ </span>' + escapeHtml(x.headline || '') + '</p>' +
      (x.title ? '<p class="chp-keep-done-title">' + escapeHtml(x.title) + '</p>' : '') +
      (x.links ? '<p class="chp-keep-done-links" data-keep-links data-never-pro>' + escapeHtml(x.links) + '</p>' : '') +
      (Array.isArray(x.notLinked) && x.notLinked.length ? '<ul class="chp-keep-done-notlinked" data-never-pro>' + x.notLinked.map((t) => '<li>' + escapeHtml(t) + '</li>').join('') + '</ul>' : '') +
      (x.path ? '<div class="chp-keep-done-acts">' +
        button({ kind: 'secondary', size: 'sm', label: w.open || 'Open', attrs: { 'data-keep-open': x.path } }) +
        button({ kind: 'secondary', size: 'sm', label: w.showOnMap || 'Show on the map', attrs: { 'data-keep-show': x.path } }) +
      '</div>' : '') +
    '</div>';
}
