/**
 * shared/object-page.js — THE PAGE ANATOMY for one thing (kit v1, owner
 * decision D2): a project, a domain. Header → ONE status sentence → tab strip
 * → body. No numbered sections.
 *
 *   objectPage({ identityDot?, kicker?, title, statusSentence?, primaryAction?,
 *                moreMenu?, strip?, tabs?, body? }) → HTML
 *
 *   identityDot     an identity CLASS (shared/sidebar.js identitySlotClass) —
 *                   the domain's recorded slot, never a list position.
 *   kicker          plain text above the title (the kind of thing, or its
 *                   domain), escaped.
 *   title           plain text, escaped; the page's one <h1>.
 *   statusSentence  plain text, escaped: ONE sentence that says where the
 *                   thing stands ("Two agents are connected; the last note
 *                   was left 27 min ago."). Never a paragraph.
 *   statusMark      TRUSTED HTML (phase 5, Sync): a mark appended INSIDE the
 *                   status paragraph, after the sentence — the Sync page's
 *                   " — checking…" while a kept read is revalidated, so the
 *                   mark sits beside the counts it qualifies. Optional.
 *                   With a mark, the sentence is its own span
 *                   (`kit-op-status-text`), so the words stay one box whatever
 *                   the mark does (the mark is held out of the flow).
 *   primaryAction   TRUSTED HTML: one button (the kit's .btn-primary).
 *   moreMenu        TRUSTED HTML: the "···" menu (shared/listbox.js), where
 *                   rename/delete live with their confirms unchanged.
 *   strip           TRUSTED HTML: an optional figure strip between the status
 *                   sentence and the tabs (shared/overview.js renderOverview —
 *                   Projects' Pro tiles, phase 2). Readings only, never a notice.
 *   tabs            TRUSTED HTML: shared/tabs.js tabs().
 *   body            TRUSTED HTML: the selected tab's panel (wrap it with
 *                   tabPanelAttrs()).
 *
 *   ── kit v2 (phase 6, release 6.0) — the five-band page ──────────────────
 *   Each field below is optional; without them the markup is byte-identical
 *   to v1. shared/bands.js pageBands() is the one caller that sets them, and
 *   checks the bands' rules before it does.
 *   brain           'you' | 'team' | 'agents' — `data-brain` on the article
 *                   (the accent's one switch).
 *   kickerHtml      TRUSTED HTML: replaces the kicker line (the brain kicker,
 *                   shared/brains.js brainKicker).
 *   titleInfo       TRUSTED HTML: the ⓘ after the title (shared/button.js
 *                   infoTip).
 *   needs           TRUSTED HTML: the needs-you band, after the glance
 *                   (`strip`) and before the tabs.
 *   after           TRUSTED HTML: the record band and the quiet line, after
 *                   the body.
 *
 *   ── Amendment 6 (Ask, 2026-12-06) — an opt-in, byte-identical without it ──
 *   stack           'container': the head follows its CONTAINER's width (the
 *                   nearest `container-type: inline-size` ancestor), not the
 *                   window — under 640 px the actions share the kicker's row
 *                   and the title takes the full width, at most two lines;
 *                   wider, the title is one line with an ellipsis beside the
 *                   actions. `kit-op-cq` on the article (object-page.css).
 * The TRUSTED fields follow shared/section.js's contract: they are markup the
 * view composed from kit parts, never text a user or a provider typed.
 *
 * Not used by any view in kit v1 — the kit page renders it as the
 * acceptance picture; phase 2 rebuilds Context on it.
 *
 * DOM-free: returns a string.
 */

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function classList(s) {
  if (typeof s !== 'string') return '';
  return s.split(/\s+/).filter((t) => /^[A-Za-z0-9_-]+$/.test(t)).join(' ');
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

export function objectPage(o) {
  const opts = o || {};
  const title = str(opts.title);
  if (!title) throw new Error('objectPage: a title is required');
  const dot = classList(opts.identityDot || '');
  const kicker = str(opts.kicker);
  const status = str(opts.statusSentence);
  const acts = (opts.primaryAction || '') + (opts.moreMenu || '');
  const brain = opts.brain === 'you' || opts.brain === 'team' || opts.brain === 'agents' ? opts.brain : '';
  const kickerHtml = typeof opts.kickerHtml === 'string' && opts.kickerHtml ? opts.kickerHtml : '';
  const info = typeof opts.titleInfo === 'string' ? opts.titleInfo : '';
  const cq = opts.stack === 'container';
  return '<article class="kit-op' + (brain ? ' kit-op-v2' : '') + (cq ? ' kit-op-cq' : '') + '"' + (brain ? ' data-brain="' + brain + '"' : '') + '>' +
      '<header class="kit-op-head">' +
        '<div class="kit-op-titles">' +
          (kickerHtml ? kickerHtml : kicker || dot
            ? '<p class="kit-op-kicker">' +
                (dot ? '<span class="cur-sb-dot ' + dot + '" aria-hidden="true"></span>' : '') +
                (kicker ? '<span>' + escapeHtml(kicker) + '</span>' : '') +
              '</p>'
            : '') +
          // kit v2 ("Your brain", 2026-12-02): with a brain kicker the identity
          // dot has no kicker line to sit in, so it leads the title row.
          (info || (kickerHtml && dot)
            ? '<div class="kit-op-title-row">' + (kickerHtml && dot ? '<span class="cur-sb-dot ' + dot + '" aria-hidden="true"></span>' : '') +
              '<h1 class="kit-op-title"' + (cq ? ' title="' + escapeHtml(title) + '"' : '') + '>' + escapeHtml(title) + '</h1>' + info + '</div>'
            : '<h1 class="kit-op-title">' + escapeHtml(title) + '</h1>') +
        '</div>' +
        (acts ? '<div class="kit-op-acts">' + acts + '</div>' : '') +
      '</header>' +
      (status ? '<p class="kit-op-status">' + (typeof opts.statusMark === 'string' && opts.statusMark
        ? '<span class="kit-op-status-text">' + escapeHtml(status) + '</span>' + opts.statusMark
        : escapeHtml(status)) + '</p>' : '') +
      // v4.12.0: ONE quiet line under the sentence — "This computer: ‹name› ·
      // Rename" (shared/computer-name.js thisComputerLine, trusted kit markup).
      (typeof opts.subline === 'string' && opts.subline ? '<div class="kit-op-subline">' + opts.subline + '</div>' : '') +
      (opts.strip ? '<div class="kit-op-strip">' + opts.strip + '</div>' : '') +
      (typeof opts.needs === 'string' && opts.needs ? opts.needs : '') +
      (opts.tabs ? '<div class="kit-op-tabs">' + opts.tabs + '</div>' : '') +
      (opts.body ? '<div class="kit-op-body">' + opts.body + '</div>' : '') +
      (typeof opts.after === 'string' && opts.after ? opts.after : '') +
    '</article>';
}
