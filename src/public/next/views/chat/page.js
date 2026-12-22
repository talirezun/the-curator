// views/chat/page.js — the Chat page's MARKUP, drawn from the shared kit
// (phase 4 of the Simple/Pro redesign, CONTRACT-chat-v4, 2026-11-28).
//
// DOM-FREE: every export returns a string. views/chat.js gathers its state,
// asks views/chat/model.js what to say, and paints what this module draws;
// scripts/test-chat-page.js renders the SAME functions in both modes for the
// never-hide parity guard. Classes of its own are `chp-` and LAYOUT ONLY
// (views/chat/chat-page.css); rows, notices, tables, the segmented control and
// the page anatomy are the kit's.
//
// ── NEVER-HIDE (D1) ─────────────────────────────────────────────────────────
// A warning, a cost, a refusal, a confirm and a press's outcome are drawn in
// BOTH modes. What Pro adds here is data: the model and token figures of an
// answer, each source's type and path, the "What was read" table, the head's
// counts. Every cost element carries `data-never-pro`, so the parity guard
// (scripts/test-helpers/pro-guard.js) checks its words reach Simple.

import { objectPage } from '../../shared/object-page.js';
import { table } from '../../shared/table.js';
import { notice } from '../../shared/notice.js';
import { segmented } from '../../shared/tabs.js';
import { fmtCount } from '../../shared/format.js';
import { readRows, readLimitedSentence, READ_LIMITED_TITLE, STYLE_ORDER, STYLE_WORDS, ADD_KEY_WORDS } from './model.js';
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
 * The head (Amendment 6, ASK-1/ASK-11/ASK-14/ASK-15): the kit's page anatomy —
 * the domain (identity dot + name) as the kicker, the conversation's title
 * with Ask's ⓘ right after it (the kit toggletip, "More about Ask ›" into the
 * drawer), then two kit secondary buttons: Show the map / Hide the map and
 * Save ▾. No primary here: the composer's Ask is the view's one primary.
 * Pro adds ONE meta line (views/chat/model.js proHeadLine). The head is a
 * container-query stack (`stack: 'container'`): under 640 px of COLUMN width
 * the buttons share the kicker's row and the title takes the full width, at
 * most two lines. The "↑ Q2 · ‹question›" line under it is drawn here and
 * shown only in the narrow column (views/chat/chat-page.css).
 *
 *   o.title       the conversation's title ("New chat" for none)
 *   o.dotClass    the domain's identity class (its RECORDED slot)
 *   o.domainName  the domain's name
 *   o.sentence    Pro's meta line ('' in Simple)
 *   o.infoHtml    TRUSTED: the ⓘ (shared/button.js infoTip, key 'chat.page')
 *   o.mapHtml     TRUSTED: the map button (or the Off line), or ''
 *   o.actionHtml  TRUSTED: Save ▾ and its caption, or ''
 *   o.qline       { n, text } the question the answer in view belongs to, or null
 */
export function chatHeadHtml(o) {
  const x = o || {};
  const q = x.qline && typeof x.qline === 'object' && x.qline.text ? x.qline : null;
  return '<div class="chp-head" id="chat-head" data-tip-bound data-chat-mode="' + (x.pro ? 'pro' : 'simple') + '">' +
    objectPage({
      identityDot: x.dotClass || '',
      kicker: x.domainName || '',
      title: x.title || 'New conversation',
      titleInfo: x.infoHtml || '',
      statusSentence: x.pro ? (x.sentence || '') : '',
      primaryAction: (x.mapHtml || '') + (x.actionHtml || ''),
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

/**
 * One answer's foot line.
 *   Simple: "Cost $0.002 · Copy · Ask again"
 *   Pro:    "$0.0021 · Flash Lite 3.5 · in 14,280 · out 310 · cached 9,900 · 3.8 s · Copy · Ask again"
 *
 *   o.costHtml   TRUSTED: the cost disclosure (views/chat.js costMarkHtml), or ''
 *   o.answeredBy Simple: the answering model's name when it is not the one
 *                the quiet line names ("answered by Flash 3.7"), or ''
 *   o.pro        Pro on
 *   o.modelLabel the model that answered (Pro)
 *   o.usage      { inputTokens, outputTokens, cachedReadTokens } or null (Pro)
 *   o.elapsedMs  how long the model call took, or null (Pro)
 *   o.copyHtml   TRUSTED: the Copy control
 *   o.reaskHtml  TRUSTED: the Ask again control, or ''
 */
export function answerFootHtml(o) {
  const x = o || {};
  const items = [];
  if (x.costHtml) {
    items.push('<span class="chp-foot-item" data-never-pro>' + (x.pro ? '' : 'Cost ') + x.costHtml + '</span>');
  }
  // Simple: the model, only when it is not the one the quiet line names
  // (views/chat.js answerMetaHtml decides; Pro names it on every answer).
  if (!x.pro && x.answeredBy) {
    items.push('<span class="chp-foot-item">answered by ' + escapeHtml(x.answeredBy) + '</span>');
  }
  if (x.pro) {
    if (x.modelLabel) items.push('<span class="chp-foot-item">' + escapeHtml(x.modelLabel) + '</span>');
    const u = x.usage && typeof x.usage === 'object' ? x.usage : null;
    if (u) {
      const tok = (label, v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0
        ? '<span class="chp-foot-item chp-fig">' + label + ' ' + escapeHtml(fmtCount(v)) + '</span>' : '');
      items.push(tok('in', u.inputTokens), tok('out', u.outputTokens));
      if (u.cachedReadTokens) items.push(tok('cached', u.cachedReadTokens));
    }
    if (typeof x.elapsedMs === 'number' && Number.isFinite(x.elapsedMs) && x.elapsedMs >= 0) {
      items.push('<span class="chp-foot-item chp-fig">' + escapeHtml(secondsText(x.elapsedMs)) + '</span>');
    }
  }
  if (x.copyHtml) items.push('<span class="chp-foot-item">' + x.copyHtml + '</span>');
  if (x.reaskHtml) items.push('<span class="chp-foot-item">' + x.reaskHtml + '</span>');
  const list = items.filter(Boolean);
  if (!list.length) return '';
  return '<div class="chp-foot">' + list.join('<span class="chp-sep" aria-hidden="true">·</span>') + '</div>';
}

/** "3.8 s", "42 s", "6m 22s" — an answer's time, said as a person reads it. */
export function secondsText(ms) {
  const s = Math.max(0, ms) / 1000;
  if (s < 10) return (Math.round(s * 10) / 10).toFixed(1) + ' s';
  if (s < 60) return Math.round(s) + ' s';
  const m = Math.floor(s / 60);
  return m + 'm ' + Math.round(s - m * 60) + 's';
}

/**
 * "What was read for this answer" — Pro only, a kit table: read as (intent) ·
 * pages · characters · of budget, page text against its 60,000-character
 * budget and the catalogue against its 12,000. '' in Simple, and '' for an
 * answer written before the record existed (nothing is invented for it).
 */
export function readTableHtml(read, index, pro) {
  if (!pro) return '';
  const rows = readRows(read);
  if (!rows) return '';
  return '<div class="chp-read">' + table({
    id: 'chat-read-' + (Number.isInteger(index) && index >= 0 ? index : 0),
    pro: true,
    columns: [
      { id: 'what', label: 'What was read for this answer' },
      { id: 'pages', label: 'Pages', numeric: true },
      { id: 'chars', label: 'Characters', numeric: true },
      { id: 'budget', label: 'Of budget', align: 'right' },
    ],
    rows: rows.map((r) => ({ id: r.id, cells: { what: r.what, pages: r.pages, chars: r.chars, budget: r.ofBudget } })),
  }) + '</div>';
}

/** A budget that cost this answer a page, said in BOTH modes (a kit notice), or ''. */
export function readNoticeHtml(read) {
  const line = readLimitedSentence(read);
  if (!line) return '';
  return notice({ tone: 'info', title: READ_LIMITED_TITLE, line });
}

/** The quiet line under the composer (views/chat/model.js quietLineText). With no key, its words are the door to Setup's API key step (v4.19.1, F47). */
export function quietLineHtml(text) {
  return '<p class="chp-quiet" id="chat-quiet-line">' + quietLineInner(text) + '</p>';
}
export function quietLineInner(text) {
  const t = String(text || '');
  const i = t.indexOf(ADD_KEY_WORDS);
  if (i === -1) return escapeHtml(t);
  return escapeHtml(t.slice(0, i)) + stateDoor('<span>' + escapeHtml(ADD_KEY_WORDS) + '</span>', { section: 'get-started', item: 'api-key', flow: 'api-key' }, { word: ADD_KEY_WORDS, id: 'chat-key-door' }) + escapeHtml(t.slice(i + ADD_KEY_WORDS.length));
}

/** Pro's answer length: Short · Balanced · Long (a kit segmented). */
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
  const label = x.phone ? MAP_WORDS.phone : x.open ? MAP_WORDS.hide : MAP_WORDS.show;
  return '<span class="chp-map-entry">' + button({
    kind: 'secondary', size: 'md', icon: 'you', label, id: 'chat-map-btn',
    attrs: { 'aria-pressed': x.open ? 'true' : 'false', 'aria-controls': 'chat-map' },
  }) + (x.isNew ? '<span class="chp-map-new">' + escapeHtml(MAP_WORDS.newTag) + '</span>' : '') + '</span>';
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
 * full screen · Esc), Close. Pro's chips moved into the stage's Layers panel
 * (CN-25.1). In Connect the switch "The answer's pages · Connect two notes"
 * and the two page pickers (the kit's listbox, `pickersHtml`) take the head
 * line's place (c4).
 *   o = { view: 'answer'|'connect', streaming, hasAnswer, read, quoted,
 *         domainName, dotClass, tier, tierReason, mode, full, fullScreen,
 *         tipOpen, pro, selectedSaid, stateSaid, selHeadline, keep, keepOpen,
 *         keepMenuHtml (TRUSTED), pickersHtml }
 * Every word is shared/constellation/model.js's (or keep-model.js's). Nothing
 * in the band is Pro-only.
 */
export function mapHeadHtml(o) {
  const x = o || {};
  const connect = x.view === 'connect';
  const kicker = mapKicker({ streaming: !!x.streaming, hasAnswer: !!x.hasAnswer, tier: x.tier, view: x.view, fullScreen: x.full && x.fullScreen ? x.fullScreen : null });
  const line = (typeof x.selHeadline === 'string' && x.selHeadline && !x.streaming) ? x.selHeadline
    : mapHeadline({ streaming: !!x.streaming, hasAnswer: !!x.hasAnswer, read: x.read, quoted: x.quoted, titleOnly: x.titleOnly, atLeast: x.atLeast, answers: x.answers });
  const where = (x.hasAnswer || x.streaming) && x.domainName
    ? '<span class="chp-map-in"><span aria-hidden="true">·</span> in ' +
      (x.dotClass ? '<span class="cur-sb-dot ' + escapeHtml(x.dotClass) + '" aria-hidden="true"></span>' : '') +
      '<span>' + escapeHtml(x.domainName) + '</span></span>'
    : '';
  // CN-24/CN-25: the selection's size and a non-default Layers view are said
  // in the head line in BOTH modes (Pro's chips moved into Layers, drawn by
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
  const arranging = waitState ? '<p class="chp-map-tier" data-never-pro>' + markerShape('unknown', 14) + '<span>' + escapeHtml(W.waitLine(waitState)) + '</span>' +
    (waitState.state === 'failed' ? button({ kind: 'secondary', size: 'sm', label: W.TRY_AGAIN, attrs: { 'data-map-again': '' } }) : '') + '</p>' : '';
  const ex = W.tierExplain({ tier: x.tier, reason: x.tierReason });
  const tier = tierLineShown(x.mode, x.tier)
    ? '<p class="chp-map-tier" data-never-pro>' + markerShape('off', 14) + '<span>' + escapeHtml(MAP_WORDS.tierLine) + '</span>' +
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
  const sw = connect
    ? '<div class="chp-map-connect-bar">' +
        segmented({ id: 'chat-map-view', label: W.CONNECT.switchLabel, active: 'connect',
          items: [{ id: 'answer', label: W.CONNECT.answerPages }, { id: 'connect', label: W.CONNECT.connect }] }) +
        (x.pickersHtml || '') +
      '</div>'
    : '';
  // Amendment 6: every control on the band is the kit's; Keep left the band
  // (Save ▾ in Ask's head is the one door, ASK-2); "Leave full screen" carries
  // its key as a key hint.
  // Amendment 7 (MAP-13): the owner's words "Connect two notes" and "Clear the map"
  // are TEXT buttons (no icon) with a tooltip — `title` for the pointer,
  // `aria-description` for everyone (a title does not show on keyboard focus);
  // a divider; Full screen and Close are icon buttons. No primary.
  const textBtn = (id, label, tip) => button({ kind: 'secondary', size: 'sm', label, id, attrs: { 'aria-description': tip } }).replace(/^<(\w+) /, '<$1 title="' + escapeHtml(tip) + '" ');
  const leave = button({ kind: 'secondary', size: 'sm', label: String(MAP_WORDS.leaveFull).replace(/\s*·\s*Esc$/, ''), id: 'chat-map-full', attrs: { 'aria-keyshortcuts': 'Escape' } })
    .replace(/<\/button>$/, '<kbd class="chp-kbd" aria-hidden="true">Esc</kbd></button>');
  const fullIcon = iconButton({ icon: 'ext', size: 'sm', label: MAP_WORDS.fullScreen }).replace(/^<(\w+) /, '<$1 id="chat-map-full" ');
  // The band is three rows (ASK, map chrome): the kicker and headline with the
  // buttons, then the question picker; the stage's tool bar is the third.
  return '<header class="chp-map-head">' +
      '<div class="chp-map-band-top">' +
        '<div class="chp-map-titles">' +
          '<p class="chp-map-kicker">' + escapeHtml(kicker) + '</p>' +
          (connect ? sw : '<p class="chp-map-line"><span>' + escapeHtml(line) + '</span>' + where + saidHtml + '</p>') +
          arranging + tier +
        '</div>' +
        '<div class="chp-map-acts">' +
          (connect ? '' : textBtn('chat-map-connect', MAP_WORDS.connect, MAP_WORDS.connectTip)) +
          (x.nothingShown === true ? '' : textBtn('chat-map-clear', MAP_WORDS.clearMap, MAP_WORDS.clearTip)) +
          '<span class="chp-map-sep" aria-hidden="true"></span>' +
          (x.full ? leave : fullIcon) +
          (x.full ? '' : iconButton({ icon: 'x', size: 'sm', label: MAP_WORDS.close, attrs: { 'data-map-close': '' } }).replace('<button ', '<button id="chat-map-close" ')) +
        '</div>' +
      '</div>' +
      (x.historyHtml ? '<div class="chp-map-history-bar">' + x.historyHtml + '</div>' : '') +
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
 *         askHtml }
 * Every state says something in words; nothing here is Pro-only.
 */
export function mapConnectPanelHtml(o) {
  const x = o || {};
  const C = W.CONNECT;
  const head = '<p class="chp-map-kicker">' + escapeHtml(C.panelKicker) + '</p>';
  const say = (t) => '<aside class="chp-map-panel chp-map-connect" aria-label="' + escapeHtml(C.panelKicker) + '">' + head +
    '<p class="chp-map-connect-say" data-never-pro>' + escapeHtml(t) + '</p></aside>';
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
      '<span class="chp-map-step-meta"><span>' + escapeHtml(String(s.domainLabel || '')) + '</span>' + pageKindTag(s.kind) + '</span></span></button></li>';
  });
  return '<aside class="chp-map-panel chp-map-connect" aria-label="' + escapeHtml(C.panelKicker) + '">' + head +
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

/** The panel's cost foot (H's `map.foot`), never Pro-only. */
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
// and an outcome carry `data-never-pro`: nothing here is Pro-only except the
// research page's file path (contract §4).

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
 * map. The file path only in Pro.
 *   o = { words, headline, title, links, notLinked: [string], path, pro, key }
 */
export function keepOutcomeHtml(o) {
  const x = o || {};
  const w = x.words || {};
  return '<div class="chp-keep-done" data-keep-card="' + escapeHtml(x.key || '') + '">' +
      '<p class="chp-keep-done-head" data-never-pro><span aria-hidden="true">✓ </span>' + escapeHtml(x.headline || '') + '</p>' +
      (x.title ? '<p class="chp-keep-done-title">' + escapeHtml(x.title) + '</p>' : '') +
      (x.links ? '<p class="chp-keep-done-links" data-keep-links data-never-pro>' + escapeHtml(x.links) + '</p>' : '') +
      (Array.isArray(x.notLinked) && x.notLinked.length ? '<ul class="chp-keep-done-notlinked" data-never-pro>' + x.notLinked.map((t) => '<li>' + escapeHtml(t) + '</li>').join('') + '</ul>' : '') +
      (x.pro && x.path ? '<p class="chp-keep-done-file"><code>' + escapeHtml(x.path) + '</code></p>' : '') +
      (x.path ? '<div class="chp-keep-done-acts">' +
        button({ kind: 'secondary', size: 'sm', label: w.open || 'Open', attrs: { 'data-keep-open': x.path } }) +
        button({ kind: 'secondary', size: 'sm', label: w.showOnMap || 'Show on the map', attrs: { 'data-keep-show': x.path } }) +
      '</div>' : '') +
    '</div>';
}
