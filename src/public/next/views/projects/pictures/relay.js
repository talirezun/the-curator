// views/projects/pictures/relay.js — THE SAVES ON THEIR LINES (kit v2's relay; back from v4.22.0 in v4.24.0 for
// PRO's project page, over-time.js). DOM-FREE: plain data in, an <svg aria-hidden> with real buttons over its dots and
// the same facts as text beside it out. Bad data THROWS. Sizes are drawn 1:1, so the type ramp reaches the words.

import { fmtCount, fmtAge } from '../../../shared/format.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const num = (n) => (Math.round(n * 10) / 10).toString();
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);
/** One figure: the picture (aria-hidden) and its facts as text. */
function figure(kind, label, svg, facts, opts) {
  const shown = opts && opts.showText === true;
  return '<figure class="kit-viz kit-viz-' + kind + '" data-viz="' + kind + '">' + svg +
    '<figcaption class="kit-viz-alt' + (shown ? ' is-shown' : ' visually-hidden') + '">' +
      '<span class="kit-viz-alt-title">' + escapeHtml(label) + '</span>' +
      '<ul class="kit-viz-facts">' + facts.map((f) => '<li>' + escapeHtml(f) + '</li>').join('') + '</ul>' +
    '</figcaption></figure>';
}
const svgOpen = (w, h, cls) => '<svg class="kit-viz-svg' + (cls ? ' ' + cls : '') + '" width="' + num(w) + '" height="' + num(h) +
  '" viewBox="0 0 ' + num(w) + ' ' + num(h) + '" aria-hidden="true" focusable="false">';

/**
 * relay({ label, lanes: [{ id, name, sub? }], saves: [{ lane, at, harness,
 *         harnessName, outside?, note? }], now, from?, ticks?: [{ at, label }],
 *         next?: { label }, partial?, width?, showText? })
 *   lanes    one per computer.
 *   saves    every save of the work-stream: `at` (ms or ISO), `harness` a
 *            monogram of ≤ 3 letters ("CC"), `harnessName` its name. The
 *            CHAIN is every save not `outside`, in time order; its LAST is the
 *            latest — derived here, never passed in. `outside: true` is a save
 *            that is not part of the chain (e.g. under another scope name):
 *            it sits OFF the line — on its own row under its lane's line,
 *            never under or over a node of the chain — with an amber ◆, and
 *            `note` says why (kept clear of the "next" zone and of every
 *            other caption; the text alternative always says it).
 *   next     the dashed "next" node after the latest ("next session").
 *   from     the left edge of the time line (ms or ISO). Absent = the oldest
 *            save. A save OLDER than `from` THROWS (it would be drawn off the
 *            figure, over the lane names): pass only the saves in the window,
 *            or leave `from` out.
 *   partial  true when only the newest saves were read (a journal tail):
 *            the words say "at least".
 *   The text alternative says everything drawn: each lane with its sub line
 *   and how many saves it holds (a lane with none is named), the time marks,
 *   every save, and the "next" label.
 */
/** THE RELAY'S LANE GUTTER (v4.12.0): measured to the longest lane name
 *  (≈7.2 px a character at the name's 13 px, ≈6.2 at the sub-line's 11 px),
 *  at least the old 132 px, at most 160 (104 below 560 px wide). Returns the width
 *  and how many characters of each fit. */
export const RELAY_GUTTER_MAX = 160;
export const RELAY_NAME_PX = 7.2;
export const RELAY_SUB_PX = 6.2;
export function relayGutter(lanes, w) {
  const narrow = Number.isFinite(w) && w < 560;
  const cap = narrow ? 104 : RELAY_GUTTER_MAX;
  // The floor is the gutter it always had (132; 104 on a phone): a short
  // name keeps the plot where it was, a long one widens it up to the cap.
  let want = narrow ? 104 : 132;
  for (const l of Array.isArray(lanes) ? lanes : []) {
    if (!l) continue;
    want = Math.max(want, Math.ceil(String(l.name || '').length * RELAY_NAME_PX) + 14, Math.ceil(String(l.sub || '').length * RELAY_SUB_PX) + 14);
  }
  const width = Math.min(cap, want);
  return { width, nameChars: Math.max(4, Math.floor((width - 14) / RELAY_NAME_PX)), subChars: Math.max(4, Math.floor((width - 14) / RELAY_SUB_PX)) };
}
/** A label cut to `n` characters with "…" (the full text goes in <title>). */
export function fitLabel(text, n) {
  const t = String(text == null ? '' : text);
  return t.length <= n ? t : t.slice(0, Math.max(1, n - 1)).trimEnd() + '…';
}

/** A save's press key (v4.13.0): the page's own short id, never user text. */
export const RELAY_KEY_RE = /^[A-Za-z0-9_:.-]{1,64}$/;

export function relay(o) {
  const opts = o || {};
  const lanes = Array.isArray(opts.lanes) ? opts.lanes : [];
  const saves = Array.isArray(opts.saves) ? opts.saves : [];
  if (!lanes.length) throw new Error('relay: at least one lane (computer)');
  const laneAt = new Map(lanes.map((l, i) => {
    if (!l || !str(l.id) || !str(l.name)) throw new Error('relay: every lane needs an id and a name');
    return [l.id, i];
  }));
  const ms = (t) => (typeof t === 'number' ? t : Date.parse(t));
  const now = ms(opts.now);
  if (!Number.isFinite(now)) throw new Error('relay: `now` is required (ms or ISO)');
  const list = saves.map((s) => {
    if (!s || !laneAt.has(s.lane)) throw new Error('relay: a save on an unknown lane "' + (s && s.lane) + '"');
    const at = ms(s.at);
    if (!Number.isFinite(at)) throw new Error('relay: a save needs a time');
    if (!/^[A-Za-z0-9]{1,3}$/.test(String(s.harness || ''))) throw new Error('relay: a harness monogram is 1–3 letters');
    if (!str(s.harnessName)) throw new Error('relay: a save needs its harness name');
    // v4.13.0 (F6, L-1): a PRESS TARGET is data only — `key` names the save
    // for the page that handles the press; the relay stays a pure function.
    if (s.key !== undefined && !RELAY_KEY_RE.test(String(s.key))) throw new Error('relay: a save key is 1–64 letters, digits, _ : . -');
    if (opts.press === true && s.key === undefined) throw new Error('relay: with `press`, every save needs its key');
    return { ...s, at, li: laneAt.get(s.lane) };
  });
  const chain = list.filter((s) => !s.outside).sort((a, b) => a.at - b.at);
  const latest = chain[chain.length - 1] || null;
  const from = Number.isFinite(ms(opts.from)) ? ms(opts.from) : Math.min(now, ...list.map((s) => s.at));
  for (const s of list) {
    if (s.at < from) throw new Error('relay: a save older than `from` would be drawn off the figure — pass only the saves in the window, or leave `from` out');
  }
  const w = Number.isFinite(opts.width) ? opts.width : 720;
  // A narrow figure (a phone) gives the lane names less room.
  // v4.12.0 (n2): the gutter is MEASURED to the longest lane name (and its
  // sub-line), capped at 160 px (104 on a phone); a name past it is cut
  // with "…" and the full name rides in the label's <title>.
  const gut = relayGutter(lanes, w);
  const L = gut.width, top = 30, pw = w - L - 110;
  // A save OUTSIDE the chain is drawn OFF its lane's line (S1, audit
  // 2026-12-01): on its own row under the line, so it can never sit under —
  // or cover — a node of the chain, whatever its time. Lanes grow to hold it.
  const hasOut = list.some((s) => s.outside);
  const lh = hasOut ? 88 : 54;
  const OFF = 32;
  const h = top + lanes.length * lh + 14;
  // A save dated after `now` (another computer's clock ahead of this one) is
  // drawn AT now, never right of it over the "next" node (m11).
  // `pad` stays 0 unless the latest sits so near the lane's start that the
  // count node of its cluster has no room left of it (R1): then the time
  // line starts a node's width in, and the layout runs again.
  let pad = 0;
  const X = (t) => L + pad + (now > from ? ((Math.min(t, now) - from) / (now - from)) * (pw - pad) : pw - pad);
  const Y = (i) => top + i * lh + (hasOut ? 26 : lh / 2);
  // Every caption's box, to keep words from printing over each other (an
  // estimate from the type ramp: the drawn words are --text-xs / --text-2xs).
  const boxes = [];
  const boxOf = (x, y, text, anchor, cw) => {
    const tw = String(text).length * (cw || 6.4);
    const x0 = anchor === 'end' ? x - tw : anchor === 'start' ? x : x - tw / 2;
    return { x0, x1: x0 + tw, y0: y - 10, y1: y + 3 };
  };
  const hits = (b) => boxes.some((o) => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1);
  let g = '';
  lanes.forEach((ln, i) => {
    g += '<line class="kit-relay-lane" x1="' + L + '" x2="' + (w - 8) + '" y1="' + Y(i) + '" y2="' + Y(i) + '" stroke-dasharray="2 4"/>';
    const nm = fitLabel(ln.name, gut.nameChars);
    g += '<text class="kit-viz-t-name" x="0" y="' + (Y(i) - 2) + '" data-full="' + escapeHtml(ln.name) + '">' + (nm !== ln.name ? '<title>' + escapeHtml(ln.name) + '</title>' : '') + escapeHtml(nm) + '</text>';
    if (str(ln.sub)) { const sb = fitLabel(ln.sub, gut.subChars); g += '<text class="kit-viz-t-cap" x="0" y="' + (Y(i) + 14) + '">' + (sb !== ln.sub ? '<title>' + escapeHtml(ln.sub) + '</title>' : '') + escapeHtml(sb) + '</text>'; }
  });
  // The nodes: the chain on its lane's line, an outside save on its own row
  // (R1, re-audit 2026-12-02). Each row is walked NEWEST FIRST with a running
  // left edge: a node that would touch the one placed before it (on its
  // right) moves just left of it, so no node ever covers another and x order
  // is time order. The latest never moves. When a cluster would be pushed past
  // the lane's start, or a save would sit more than about a day (and more
  // than one node's width) left of its time, the cluster's older saves are
  // drawn as ONE count node ("×5"); the text alternative names its count and
  // span, and still lists every save.
  const COUNT_R = 12;
  const gapOf = (a, b) => a.r + b.r + 2 + (b.out ? 8 : 0);
  const layout = () => {
    const placedAll = [];
    const dayPx = now > from ? (86400e3 * (pw - pad)) / (now - from) : Infinity;
    const limit = Math.max(dayPx, 40);
    const rows = new Map();
    for (const s of list) {
      const y = s.outside ? Y(s.li) + OFF : Y(s.li);
      if (!rows.has(y)) rows.set(y, []);
      const isLatest = s === latest;
      rows.get(y).push({ s, isLatest, out: !!s.outside, y, nat: X(s.at), r: isLatest ? 15 : s.outside ? 9 : 11 });
    }
    for (const row of rows.values()) {
      row.sort((a, b) => (b.isLatest - a.isLatest) || (b.s.at - a.s.at));
      const placed = [];
      let head = -1; // the current cluster's head: the newest node drawn at its own time
      for (let i = 0; i < row.length; i++) {
        const n = row[i];
        const prev = placed[placed.length - 1];
        const want = prev ? Math.min(n.nat, prev.x - gapOf(prev, n)) : n.nat;
        if (want === n.nat) { placed.push({ ...n, x: n.nat, saves: [n.s] }); head = placed.length - 1; continue; }
        if (want >= L && n.nat - want <= limit) { placed.push({ ...n, x: want, saves: [n.s] }); continue; }
        // The cluster overflows: its displaced nodes and this one become one
        // count node just left of the node on its right.
        const group = placed.splice(head + 1).flatMap((p) => p.saves).concat([n.s]);
        const count = { s: n.s, isLatest: false, out: n.out, y: n.y, r: COUNT_R, count: true };
        let x;
        for (;;) {
          const b = placed[placed.length - 1];
          if (!b) { x = Math.max(L, ...group.map((q) => X(q.at))); break; }
          x = b.x - gapOf(b, count);
          if (x >= L) break;
          if (b.isLatest) return null; // no room left of the latest: pad and lay out again
          placed.pop();
          group.push(...b.saves);
        }
        // Every older save that would touch the count node joins it.
        while (i + 1 < row.length && row[i + 1].nat > x - gapOf(count, row[i + 1])) { i++; group.push(row[i].s); }
        group.sort((a, b) => a.at - b.at);
        placed.push({ ...count, s: group[group.length - 1], x, saves: group });
        head = placed.length - 1;
      }
      placedAll.push(...placed);
    }
    return placedAll;
  };
  let nodes = layout();
  if (!nodes) { pad = 30; nodes = layout(); }
  const at = new Map();
  for (const n of nodes) for (const q of n.saves) at.set(q, n);

  // P7-6 / gate #5 (owner 2026-12-02): `chainLine: false` draws the saves as
  // dots on STRAIGHT lanes — no curve meandering between computers, whose
  // shape meant nothing; the host gives a one-line legend.
  if (chain.length > 1 && opts.chainLine !== false) {
    let d = '';
    chain.forEach((s, i) => {
      const { x, y } = at.get(s);
      if (!i) { d = 'M' + num(x) + ' ' + y; return; }
      const p = at.get(chain[i - 1]);
      if (p === at.get(s)) return; // two saves held by one count node
      const mx = (p.x + x) / 2;
      d += ' C' + num(mx) + ' ' + p.y + ' ' + num(mx) + ' ' + y + ' ' + num(x) + ' ' + y;
    });
    g += '<path class="kit-relay-line" d="' + d + '" fill="none" stroke-width="2"/>';
  }
  const nextWords = latest && opts.next && str(opts.next.label) ? str(opts.next.label) : '';
  const x2 = w - 40;
  if (nextWords) {
    const ln = at.get(latest), x1 = ln.x, y = ln.y;
    g += '<path class="kit-relay-next" d="M' + num(x1 + 16) + ' ' + y + ' H' + (x2 - 18) + '" stroke-width="2" stroke-dasharray="4 4" fill="none"/>' +
      '<path class="kit-relay-next" d="M' + (x2 - 24) + ' ' + (y - 5) + ' l6 5 -6 5" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle class="kit-relay-next" cx="' + x2 + '" cy="' + y + '" r="15" fill="none" stroke-width="1.6" stroke-dasharray="3 3"/>' +
      '<text class="kit-viz-t-mono kit-relay-next-t" x="' + x2 + '" y="' + (y + 4) + '" text-anchor="middle">next</text>' +
      '<text class="kit-viz-t-cap kit-relay-next-cap" x="' + x2 + '" y="' + (y + 32) + '" text-anchor="middle">' + escapeHtml(nextWords) + '</text>';
    boxes.push(boxOf(x2, y + 32, nextWords, 'middle'));
    // The "next" zone: no note prints into it.
    boxes.push({ x0: x2 - 18, x1: x2 + 18, y0: y - 18, y1: y + 18 });
  }
  if (latest) {
    const ln = at.get(latest);
    const words = (str(opts.latestWord) || 'latest') + ' · ' + (fmtAge(latest.at, now) || '');
    // v4.20.0: `latestWord: false` — the ring alone says "latest", so no task number is pushed out by these words.
    if (opts.latestWord !== false) { g += '<text class="kit-viz-t-cap is-latest kit-relay-latest-cap" x="' + num(ln.x) + '" y="' + (ln.y - 21) + '" text-anchor="middle">' + escapeHtml(words) + '</text>';
    boxes.push(boxOf(ln.x, ln.y - 21, words, 'middle')); }
  }
  // Time marks: "now" always; any other whose words would touch a kept one is left out.
  const tickWords = [];
  const tickList = (Array.isArray(opts.ticks) ? opts.ticks : [])
    .map((t) => ({ at: t ? ms(t.at) : NaN, label: t ? str(t.label) : '' }))
    .filter((t) => Number.isFinite(t.at) && t.at >= from && t.at <= now && t.label);
  const tickBoxes = [];
  // v4.20.0: AN EARLIER MOMENT. `moment` { at, label } = the line the page stands at (what is later steps back);
  // `keptFrom` (ms) = where the board's history begins (hatched before it).
  const mom = opts.moment && Number.isFinite(ms(opts.moment.at)) ? { at: Math.min(now, Math.max(from, ms(opts.moment.at))), label: str(opts.moment.label) } : null;
  const kept = Number.isFinite(ms(opts.keptFrom)) ? Math.min(now, ms(opts.keptFrom)) : null;
  if (mom) tickBoxes.push(boxOf(X(mom.at), 11, mom.label, 'middle', 7.4));
  if (kept !== null && kept > from) {
    g = '<defs><pattern id="kit-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="kit-relay-hatch" x1="0" y1="0" x2="0" y2="7"/></pattern></defs>'
      + '<rect class="kit-relay-none" fill="url(#kit-hatch)" x="' + L + '" y="22" width="' + num(X(kept) - L) + '" height="' + (h - 30) + '"/>' + g;
  }
  const nowTick = tickList.filter((t) => t.at === now).slice(-1)[0] || null;
  if (nowTick) tickBoxes.push(boxOf(X(nowTick.at), 11, nowTick.label, 'middle', 6.6));
  for (const t of tickList) {
    if (t === nowTick) continue;
    const b = boxOf(X(t.at), 11, t.label, 'middle', 6.6);
    b.x0 -= 4; b.x1 += 4;
    if (tickBoxes.some((o) => b.x0 < o.x1 && o.x0 < b.x1)) continue;
    tickBoxes.push(b);
    g += '<text class="kit-viz-t-tick" x="' + num(X(t.at)) + '" y="11" text-anchor="middle">' + escapeHtml(t.label) + '</text>';
    tickWords.push(t.label);
  }
  if (nowTick) {
    g += '<text class="kit-viz-t-tick" x="' + num(X(nowTick.at)) + '" y="11" text-anchor="middle">' + escapeHtml(nowTick.label) + '</text>';
    tickWords.push(nowTick.label);
  }
  // v4.13.0 (m3): a dashed "now" line down the figure.
  if (opts.nowLine === true) {
    const xn = X(now);
    g += '<line class="kit-relay-now" x1="' + num(xn) + '" x2="' + num(xn) + '" y1="16" y2="' + (h - 4) + '" stroke-dasharray="3 3"/>';
  }
  const later = (n) => (mom && n.s.at > mom.at ? ' is-after' : '');
  if (mom) {
    const xm = X(mom.at);
    g += '<line class="kit-relay-moment" x1="' + num(xm) + '" x2="' + num(xm) + '" y1="18" y2="' + (h - 4) + '"/><text class="kit-relay-moment-t" x="' + num(xm) + '" y="11" text-anchor="middle">' + escapeHtml(mom.label) + '</text>';
  }
  // v4.13.0 (m3): a bundle's caption ("6 saves") under its node, left out
  // when it would print over words already drawn (the text alternative says it).
  for (const n of nodes) {
    if (n.count || !str(n.s.caption)) continue;
    const cy = n.y + n.r + 13;
    const b = boxOf(n.x, cy, n.s.caption, 'middle', opts.latestWord === false ? 7.4 : 6.2);   // the panel's numbers are in the mono face, which is wider
    if (hits(b)) continue;
    boxes.push(b);
    g += '<text class="kit-viz-t-cap kit-relay-cap' + later(n) + '" x="' + num(n.x) + '" y="' + cy + '" text-anchor="middle">' + escapeHtml(n.s.caption) + '</text>';
  }
  // v4.13.0 (F6, L-1): ONE press target per drawn node, as data — a real
  // <button> over the node (the SVG itself is aria-hidden). A count node's
  // key is its saves' keys joined by "+"; the PAGE opens the drawer.
  const press = [];
  if (opts.press === true) {
    for (const n of nodes) {
      const keys = n.saves.map((q) => q.key);
      const label = n.count
        ? plural(n.saves.length, 'save', 'saves') + ' on ' + lanes[n.s.li].name + ', ' + (fmtAge(n.saves[0].at, now) || '') + ' to ' + (fmtAge(n.saves[n.saves.length - 1].at, now) || '')
        : (str(n.s.title) || n.s.harnessName) + ' — ' + n.s.harnessName + ' on ' + lanes[n.s.li].name + ', ' + (fmtAge(n.s.at, now) || '') + (str(n.s.caption) ? ' (' + n.s.caption + ')' : '');
      const r = n.isLatest ? 17 : n.r + 3;
      const pid = str(opts.pressIdPrefix) && /^[A-Za-z][A-Za-z0-9_-]*$/.test(opts.pressIdPrefix) ? ' id="' + opts.pressIdPrefix + escapeHtml(keys[0]).replace(/[^A-Za-z0-9_-]/g, '-') + '"' : '';
      press.push('<button type="button" class="kit-relay-hit' + (n.isLatest ? ' is-latest' : '') + '"' + pid + ' data-save-key="' + escapeHtml(keys.join('+')) + '"'
        + ' style="left:' + num(n.x - r) + 'px;top:' + num(n.y - r) + 'px;width:' + (2 * r) + 'px;height:' + (2 * r) + 'px"'
        + ' aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '"></button>');
    }
  }
  for (const n of nodes) {
    const { s, isLatest, x, y, r } = n;
    if (n.count) {
      // A count node: the cluster's older saves, said by their number.
      const k = n.saves.length;
      g += '<circle class="kit-relay-save kit-relay-count' + later(n) + (s.outside ? ' kit-viz-need' : '') + '" cx="' + num(x) + '" cy="' + y + '" r="' + r + '" stroke-width="1.4"' + (s.outside ? ' stroke-dasharray="3 2.5"' : '') + ' data-count="' + k + '"/>';
      g += '<text class="kit-viz-t-mono kit-relay-count-t' + later(n) + '" x="' + num(x) + '" y="' + (y + 3.5) + '" text-anchor="middle">' + (k > 99 ? '99+' : '×' + k) + '</text>';
      if (s.outside) g += '<rect class="kit-viz-need-fill" x="' + num(x + r + 1) + '" y="' + (y - 4) + '" width="8" height="8" rx="1.5" transform="rotate(45 ' + num(x + r + 5) + ' ' + y + ')"/>';
      continue;
    }
    // v4.20.0: `done` — not a save but a merge GitHub reports: the finished mark in its ring.
    const dn = s.done === true; const af = later(n);
    if (isLatest) g += '<circle class="kit-relay-halo' + af + '" cx="' + num(x) + '" cy="' + y + '" r="22"/>';
    g += '<circle class="kit-relay-save' + af + (dn ? ' is-done' : '') + (isLatest ? ' is-latest' : '') + (s.outside ? ' kit-viz-need' : '') + '" cx="' + num(x) + '" cy="' + y + '" r="' + r + '" stroke-width="' + (isLatest ? 2 : 1.4) + '"' + (s.outside ? ' stroke-dasharray="3 2.5"' : '') + '/>';
    if (dn) g += '<path class="kit-relay-check' + af + '" d="M' + num(x - r * 0.4) + ' ' + num(y + 0.5) + 'l' + num(r * 0.28) + ' ' + num(r * 0.3) + ' ' + num(r * 0.54) + ' -' + num(r * 0.58) + '"/>';
    else g += '<text class="kit-viz-t-mono' + af + (isLatest ? ' is-latest' : '') + '" x="' + num(x) + '" y="' + (y + 3.5) + '" text-anchor="middle">' + escapeHtml(String(s.harness).toUpperCase()) + '</text>';
    if (s.outside) {
      // The ◆ sits at the node's right, at its height — clear of the line
      // above and of the latest node's halo.
      g += '<rect class="kit-viz-need-fill" x="' + num(x + r + 1) + '" y="' + (y - 4) + '" width="8" height="8" rx="1.5" transform="rotate(45 ' + num(x + r + 5) + ' ' + y + ')"/>';
      if (str(s.note)) {
        // The note sits under its node, on the off-chain row — below the
        // lane's line, the latest's caption and the "next" node and its
        // caption, so it cannot print into the "next" zone; a note that would
        // touch any caption already drawn (another note in a crowd) is left
        // out (the text alternative says it either way).
        let anchor = 'middle'; let nx = x;
        let b = boxOf(nx, y + 23, s.note, anchor);
        if (b.x1 > w) { anchor = 'end'; nx = x + r; b = boxOf(nx, y + 23, s.note, anchor); }
        if (b.x0 < 0) { anchor = 'start'; nx = Math.max(0, x - r); b = boxOf(nx, y + 23, s.note, anchor); }
        if (!hits(b)) {
          boxes.push(b);
          g += '<text class="kit-viz-t-cap kit-viz-need-text" x="' + num(nx) + '" y="' + (y + 23) + '" text-anchor="' + anchor + '">' + escapeHtml(s.note) + '</text>';
        }
      }
    }
  }
  const laneName = (s) => lanes[s.li].name;
  const when = (s) => fmtAge(s.at, now) || 'at an unreadable time';
  const facts = [];
  if (latest && latest.done === true) facts.push('Latest: ' + (str(latest.caption) || 'a task') + ' merged on GitHub, ' + when(latest) + '.');
  else if (latest) facts.push('Latest save: ' + latest.harnessName + ' on ' + laneName(latest) + ', ' + when(latest) + ' — the handoff the next agent continues from.');
  else facts.push('No save in the chain yet — the next agent starts fresh.');
  // Audit m2: a dot may stand for several saves (`saveCount`, the page's bundle:
  // one lane × day × harness). The words count SAVES; the dots are named as points.
  const nSaves = (s) => (s.done === true ? 0 : Number.isInteger(s.saveCount) && s.saveCount > 1 ? s.saveCount : 1);
  const total = (arr) => arr.reduce((a, s) => a + nSaves(s), 0);
  const points = chain.filter((s) => s.done !== true).length === total(chain) ? '' : ' (' + plural(chain.filter((s) => s.done !== true).length, 'point', 'points') + ' on the line)';
  facts.push((opts.partial === true ? 'At least ' : '') + plural(total(chain), 'save', 'saves') + ' in the chain' + points + ', oldest first:');
  for (const s of chain) facts.push(s.done === true ? (str(s.caption) || 'A task') + ' merged on GitHub, ' + when(s) + '.' : (nSaves(s) > 1 ? plural(nSaves(s), 'save', 'saves') + ' by ' : '') + s.harnessName + ' on ' + laneName(s) + ', ' + when(s) + '.');
  for (const n of nodes.filter((q) => q.count)) {
    const k = n.saves.length;
    const by = new Map();
    for (const q of n.saves) by.set(q.harnessName, (by.get(q.harnessName) || 0) + 1);
    facts.push('Drawn as one node marked “' + (k > 99 ? '99+' : '×' + k) + '”: ' + plural(k, 'save', 'saves') + (n.s.outside ? ' outside the chain' : '') +
      ' on ' + laneName(n.s) + ', from ' + when(n.saves[0]) + ' to ' + when(n.saves[k - 1]) + ' (' +
      [...by].map(([nm, c]) => nm + ' ' + fmtCount(c)).join(', ') + ').');
  }
  for (const s of list.filter((x) => x.outside)) {
    facts.push('Needs you: ' + s.harnessName + ' on ' + laneName(s) + ' saved outside the chain, ' + when(s) + (str(s.note) ? ' (' + s.note + ')' : '') + '.');
  }
  if (nextWords) facts.push('Next: ' + nextWords + '.');
  lanes.forEach((ln, i) => {
    const k = total(list.filter((s) => s.li === i));
    facts.push('Lane ' + str(ln.name) + (str(ln.sub) ? ' (' + str(ln.sub) + ')' : '') + ': ' + (k ? plural(k, 'save', 'saves') : 'no save') + '.');
  });
  if (tickWords.length) facts.push('Time marks: ' + tickWords.join(', ') + '.');
  const svg = svgOpen(w, h, 'kit-relay' + (opts.latestWord === false ? ' is-mono' : '')) + g + '</svg>';
  return figure('relay', str(opts.label) || 'Handoffs across computers',
    press.length ? '<div class="kit-relay-box" style="width:' + num(w) + 'px;height:' + num(h) + 'px">' + svg + '<div class="kit-relay-hits">' + press.join('') + '</div></div>' : svg, facts, opts);
}
