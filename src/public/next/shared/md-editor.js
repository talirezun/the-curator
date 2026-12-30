/**
 * shared/md-editor.js — THE MARKDOWN EDITOR (v4.13.0, owner N-15).
 *
 * The brief (and a written foundational document) is edited IN the right-side
 * drawer, which turns into a wide editor: a toolbar (heading, bold, italic,
 * list, numbered list, link, code), line numbers, Write · Preview · Side by
 * side, an outline of the text's headings to jump to, the size meter against
 * the store's limit, a "changes not saved" mark, ⌘S / Ctrl+S saves, and Esc
 * ASKS before it throws changes away.
 *
 * NO LIBRARY, NO BUILD STEP (N-15): a plain <textarea> with a gutter beside
 * it. The gutter's numbers follow WRAPPED lines: each logical line's height is
 * measured in an off-screen mirror with the textarea's own font and width, so
 * line 124 sits beside line 124 even when line 123 wraps.
 *
 * Two halves, like the kit's other parts:
 *   · PURE (Node-testable, no DOM): applyTool, headingsOf, sizeOf,
 *     meterWords, overSizeWords, escapeDecision, mdEditorHtml.
 *   · mountMdEditor(root, opts) — the DOM wiring, returns a controller.
 *
 * THE LIMIT IS THE CALLER'S. This file never knows the brief's cap; the
 * caller passes `limitBytes` (the brief: the store's MAX_BRIEF_BYTES, 32,768)
 * and the editor refuses to save over it, saying BOTH numbers. The route still
 * refuses on its own (`brief_too_large`); this is the first wall, not the
 * only one.
 */

import { renderMarkdown } from './markdown.js';
import { segmented } from './tabs.js';
import { button } from './button.js';
import { fmtCount } from './format.js';
import { notice } from './notice.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** The toolbar, in order (m7: H B I • 1. link; plus code). */
export const MD_TOOLS = Object.freeze([
  Object.freeze({ id: 'heading', label: 'Heading', glyph: 'H' }),
  Object.freeze({ id: 'bold', label: 'Bold', glyph: 'B' }),
  Object.freeze({ id: 'italic', label: 'Italic', glyph: 'I' }),
  Object.freeze({ id: 'bullet', label: 'Bulleted list', glyph: '•' }),
  Object.freeze({ id: 'numbered', label: 'Numbered list', glyph: '1.' }),
  Object.freeze({ id: 'link', label: 'Link', glyph: '🔗' }),
  Object.freeze({ id: 'code', label: 'Code', glyph: '`' }),
]);

/** The three views of the text (N-15). */
export const MD_MODES = Object.freeze([
  Object.freeze({ id: 'write', label: 'Write' }),
  Object.freeze({ id: 'preview', label: 'Preview' }),
  Object.freeze({ id: 'split', label: 'Side by side' }),
]);

// ═══════════════════════════════════════════════════════════════════════════
// PURE
// ═══════════════════════════════════════════════════════════════════════════

/** The [start, end) of the whole lines a selection touches. */
function lineSpan(text, start, end) {
  const s = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const nl = text.indexOf('\n', Math.max(start, end - (end > start ? 1 : 0)));
  return [s, nl === -1 ? text.length : nl];
}

/**
 * ONE TOOLBAR PRESS as a text transform: (text, selection) → (text, selection).
 * Wraps (bold, italic, code, link) toggle off when the selection is already
 * wrapped; line tools (heading, bullet, numbered) act on every touched line
 * and toggle off when every line already carries the prefix.
 */
export function applyTool(text, start, end, tool) {
  const t = typeof text === 'string' ? text : '';
  let a = Math.max(0, Math.min(Number.isInteger(start) ? start : 0, t.length));
  let b = Math.max(a, Math.min(Number.isInteger(end) ? end : a, t.length));
  const wrap = (open, close, placeholder) => {
    const sel = t.slice(a, b);
    if (t.slice(a - open.length, a) === open && t.slice(b, b + close.length) === close) {
      return { text: t.slice(0, a - open.length) + sel + t.slice(b + close.length), start: a - open.length, end: b - open.length };
    }
    const body = sel || placeholder;
    return { text: t.slice(0, a) + open + body + close + t.slice(b), start: a + open.length, end: a + open.length + body.length };
  };
  switch (tool) {
    case 'bold': return wrap('**', '**', 'bold text');
    case 'italic': return wrap('*', '*', 'text');
    case 'code': {
      const sel = t.slice(a, b);
      if (sel.indexOf('\n') !== -1) {
        const block = '```\n' + sel + (sel.endsWith('\n') ? '' : '\n') + '```';
        return { text: t.slice(0, a) + block + t.slice(b), start: a + 4, end: a + 4 + sel.length };
      }
      return wrap('`', '`', 'code');
    }
    case 'link': {
      const sel = t.slice(a, b) || 'link text';
      const out = '[' + sel + '](https://)';
      const urlAt = a + sel.length + 3;
      return { text: t.slice(0, a) + out + t.slice(b), start: urlAt, end: urlAt + 8 };
    }
    case 'heading': case 'bullet': case 'numbered': {
      const [s, e] = lineSpan(t, a, b);
      const lines = t.slice(s, e).split('\n');
      const re = tool === 'heading' ? /^#{1,6} / : tool === 'bullet' ? /^[-*] / : /^\d+\. /;
      const all = lines.every((l) => re.test(l) || !l.trim());
      const nonEmpty = lines.some((l) => l.trim());
      let n = 0;
      const next = lines.map((l) => {
        if (!l.trim() && nonEmpty) return l;
        if (all && nonEmpty) return l.replace(re, '');
        n += 1;
        const bare = l.replace(/^#{1,6} |^[-*] |^\d+\. /, '');
        return (tool === 'heading' ? '## ' : tool === 'bullet' ? '- ' : n + '. ') + bare;
      }).join('\n');
      return { text: t.slice(0, s) + next + t.slice(e), start: s, end: s + next.length };
    }
    default: return { text: t, start: a, end: b };
  }
}

/** The text's headings (ATX, outside code fences): [{ level, title, line }] (line from 1). */
export function headingsOf(text) {
  const out = [];
  const lines = String(text || '').split('\n');
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence) continue;
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l);
    if (m) out.push({ level: m[1].length, title: m[2], line: i + 1 });
  }
  return out;
}

/** The text's size against a byte limit — the route's own measure (UTF-8). */
export function sizeOf(text, limitBytes) {
  const s = typeof text === 'string' ? text : '';
  const bytes = new TextEncoder().encode(s).length;
  const words = s.trim() ? s.trim().split(/\s+/).length : 0;
  const limit = Number.isInteger(limitBytes) && limitBytes > 0 ? limitBytes : 0;
  return { bytes, words, limit, pct: limit ? Math.round((bytes / limit) * 100) : 0, over: limit > 0 && bytes > limit };
}

const down = (n, step) => Math.floor(n / step) * step;
/** A word count said "about": to the ten from 100 up (m7: "about 3,070 words"). */
const about = (n) => (n >= 100 ? down(n, 10) : n);

/**
 * THE METER'S WORDS. Simple (principle 7, no bytes): "about 3,070 words ·
 * about 19,800 of 32,700 characters" — both figures FLOORED to the hundred,
 * so the count never reads above the limit while the text still fits (the
 * picture's "of 32,000" would read "32,500 of 32,000" for a brief that
 * saves; a byte is a character for plain text, so the limit is said as the
 * characters it holds). Pro: the exact "19,822 of 32,768 bytes".
 * The share is the same in both: "61% of the brief’s limit".
 */
export function meterWords(st, o = {}) {
  const what = typeof o.what === 'string' && o.what ? o.what : 'the limit';
  const pct = Math.min(st.pct, 999) + '% of ' + what;
  if (o.pro) {
    return { size: fmtCount(st.words) + ' words · ' + fmtCount(st.bytes) + ' of ' + fmtCount(st.limit) + ' bytes', pct };
  }
  return {
    size: 'about ' + fmtCount(about(st.words)) + ' words · about ' + fmtCount(down(st.bytes, 100)) + ' of ' + fmtCount(down(st.limit, 100)) + ' characters',
    pct,
  };
}

/** The over-size refusal: BOTH numbers, exact, in both modes (never-hide). */
export function overSizeWords(st, o = {}) {
  const noun = typeof o.noun === 'string' && o.noun ? o.noun : 'This text';
  return {
    title: 'Too long to save',
    line: noun + ' is ' + fmtCount(st.bytes) + ' bytes and the limit is ' + fmtCount(st.limit) + '. Nothing is saved until it is ' + fmtCount(st.bytes - st.limit) + ' bytes shorter.',
  };
}

/** What Esc does, as a value: 'close' (nothing to lose), 'ask' (changes), 'stay' (busy). */
export function escapeDecision(o) {
  const x = o || {};
  if (x.busy) return 'stay';
  if (x.asking) return 'keep';
  return x.dirty ? 'ask' : 'close';
}

/** Is the text changed from what was loaded? (byte-exact). */
export function isDirty(text, loaded) {
  return String(text == null ? '' : text) !== String(loaded == null ? '' : loaded);
}

/**
 * THE MARKUP. o = { id, text, mode, limitBytes, pro, what, label, saving,
 * error, asking, previewHtml? }. `id` prefixes every element id.
 */
export function mdEditorHtml(o) {
  const x = o || {};
  const id = /^[A-Za-z][A-Za-z0-9_-]*$/.test(String(x.id || '')) ? x.id : 'mded';
  const text = typeof x.text === 'string' ? x.text : '';
  const mode = MD_MODES.some((m) => m.id === x.mode) ? x.mode : 'write';
  const st = sizeOf(text, x.limitBytes);
  const mw = meterWords(st, { pro: !!x.pro, what: x.what });
  const heads = headingsOf(text);
  const tools = MD_TOOLS.map((t) => '<button type="button" class="md-ed-tool" data-md-tool="' + t.id + '" title="' + esc(t.label) + '" aria-label="' + esc(t.label) + '">'
    + (t.id === 'link' ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>'
      : '<span aria-hidden="true">' + esc(t.glyph) + '</span>') + '</button>').join('');
  const outline = '<nav class="md-ed-outline" aria-label="Outline" id="' + id + '-outline"><p class="md-ed-outline-h">Outline</p>'
    + (heads.length ? '<ul>' + heads.map((h) => '<li class="md-ed-ol-l' + Math.min(h.level, 4) + '"><button type="button" class="md-ed-ol" data-md-line="' + h.line + '">' + esc(h.title) + '</button></li>').join('') + '</ul>'
      : '<p class="md-ed-outline-empty">No headings yet</p>') + '</nav>';
  const preview = '<div class="md-ed-preview" id="' + id + '-preview" aria-label="Preview"' + (mode === 'write' ? ' hidden' : '') + '>'
    + (typeof x.previewHtml === 'string' ? x.previewHtml : renderMarkdown(text)) + '</div>';
  const write = '<div class="md-ed-write"' + (mode === 'preview' ? ' hidden' : '') + '>'
    + '<div class="md-ed-gutter" id="' + id + '-gutter" aria-hidden="true"></div>'
    + '<textarea class="md-ed-text" id="' + id + '-text" spellcheck="true" aria-label="' + esc(x.label || 'Text (Markdown)') + '"'
    + (x.saving ? ' readonly' : '') + '>' + esc(text) + '</textarea></div>';
  const ask = x.asking
    ? '<div class="md-ed-ask" role="alertdialog" aria-label="Unsaved changes" id="' + id + '-ask"><span>Discard your changes?</span>'
      + button({ kind: 'secondary', size: 'sm', label: 'Keep editing', id: id + '-keep' })
      + button({ kind: 'quiet', size: 'sm', label: 'Discard', id: id + '-discard' }) + '</div>'
    : '';
  const over = st.over ? overSizeWords(st, { noun: x.noun }) : null;
  const barW = Math.max(0, Math.min(100, st.limit ? (st.bytes / st.limit) * 100 : 0));
  return '<div class="md-ed' + (mode === 'split' ? ' is-split' : '') + '" id="' + id + '" data-md-mode="' + mode + '">'
    + '<div class="md-ed-bar"><div class="md-ed-tools" role="toolbar" aria-label="Format">' + tools + '</div>'
    + segmented({ id: id + '-mode', label: 'Show', items: MD_MODES.map((m) => ({ id: m.id, label: m.label })), active: mode }) + '</div>'
    + '<div class="md-ed-main">' + outline + '<div class="md-ed-panes">' + write + preview + '</div></div>'
    + '<div class="md-ed-meter" id="' + id + '-meter"><span class="md-ed-size" id="' + id + '-size">' + esc(mw.size) + '</span>'
    + '<span class="md-ed-gauge' + (st.over ? ' is-over' : '') + '" aria-hidden="true"><span style="width:' + barW.toFixed(1) + '%"></span></span>'
    + '<span class="md-ed-pct" id="' + id + '-pct">' + esc(mw.pct) + '</span>'
    + '<span class="md-ed-dirty" id="' + id + '-dirty"' + (x.dirty ? '' : ' hidden') + '><span class="md-ed-dot" aria-hidden="true"></span>changes not saved</span></div>'
    + '<div class="md-ed-over" id="' + id + '-over"' + (over ? '' : ' hidden') + '>'
    + (over ? notice({ tone: 'error', title: over.title, line: over.line }) : '') + '</div>'
    + (x.error ? '<div class="md-ed-error" id="' + id + '-error">' + notice({ tone: 'error', title: 'Not saved.', line: x.error, ok: { matter: 'not-done', done: () => { x.error = ''; } } }) + '</div>' : '')
    + ask + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// DOM
// ═══════════════════════════════════════════════════════════════════════════

/**
 * mountMdEditor(root, opts) — wire the markup mdEditorHtml drew under `root`.
 *   opts = { id, loaded, limitBytes, pro, what, noun,
 *            onSave(text) → Promise<{ok, error?}>,   (⌘S and the caller's Save)
 *            onDiscard(),                           (Esc → Discard, or Esc clean)
 *            onDirty(bool) }
 * Returns { text(), dirty(), save(), askDiscard(), setLoaded(text), destroy() }.
 */
export function mountMdEditor(root, opts) {
  const o = opts || {};
  const id = o.id || 'mded';
  const doc = root.ownerDocument || document;
  const $ = (s) => doc.getElementById(id + s);
  const box = $('');
  const ta = $('-text');
  if (!box || !ta) return null;
  let loaded = typeof o.loaded === 'string' ? o.loaded : ta.value;
  let busy = false;
  let asking = false;
  let mode = box.getAttribute('data-md-mode') || 'write';
  const gutter = $('-gutter');
  const preview = $('-preview');
  let mirror = null;
  let raf = 0;

  const dirty = () => isDirty(ta.value, loaded);
  const lineHeights = () => {
    // The mirror: same width, font and padding as the textarea, one div per
    // logical line, so a wrapped line's height is read rather than guessed.
    const cs = doc.defaultView.getComputedStyle(ta);
    if (!mirror) {
      mirror = doc.createElement('div');
      mirror.setAttribute('aria-hidden', 'true');
      mirror.className = 'md-ed-mirror';
      doc.body.appendChild(mirror);
    }
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    mirror.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;'
      + 'width:' + Math.max(0, ta.clientWidth - padX) + 'px;font:' + cs.font + ';line-height:' + cs.lineHeight + ';tab-size:' + (cs.tabSize || 8) + ';letter-spacing:' + cs.letterSpacing + ';';
    const lines = ta.value.split('\n');
    mirror.innerHTML = lines.map((l) => '<div>' + (l ? esc(l) : '&#8203;') + '</div>').join('');
    const kids = mirror.children;
    const hs = [];
    for (let i = 0; i < kids.length; i++) hs.push(kids[i].getBoundingClientRect().height);
    return { hs, padTop: parseFloat(cs.paddingTop) };
  };
  const paintGutter = () => {
    raf = 0;
    if (!gutter || ta.offsetParent === null) return;
    const { hs, padTop } = lineHeights();
    gutter.innerHTML = '<div class="md-ed-gnums" style="padding-top:' + padTop + 'px">'
      + hs.map((h, i) => '<div style="height:' + h + 'px">' + (i + 1) + '</div>').join('') + '</div>';
    gutter.scrollTop = ta.scrollTop;
    gutter._hs = hs;
    gutter._pad = padTop;
  };
  const schedule = () => { if (!raf) raf = (doc.defaultView.requestAnimationFrame || setTimeout)(paintGutter); };
  const meter = () => {
    const st = sizeOf(ta.value, o.limitBytes);
    const mw = meterWords(st, { pro: !!o.pro, what: o.what });
    const size = $('-size'); if (size) size.textContent = mw.size;
    const pct = $('-pct'); if (pct) pct.textContent = mw.pct;
    const g = box.querySelector('.md-ed-gauge');
    if (g) { g.classList.toggle('is-over', st.over); const f = g.firstElementChild; if (f) f.style.width = Math.min(100, st.limit ? (st.bytes / st.limit) * 100 : 0).toFixed(1) + '%'; }
    const ov = $('-over');
    if (ov) {
      ov.hidden = !st.over;
      if (st.over) { const w = overSizeWords(st, { noun: o.noun }); ov.innerHTML = notice({ tone: 'error', title: w.title, line: w.line }); } else ov.innerHTML = '';
    }
    const d = $('-dirty'); if (d) d.hidden = !dirty();
    if (typeof o.onDirty === 'function') o.onDirty(dirty(), st);
    return st;
  };
  const outline = () => {
    const nav = $('-outline');
    if (!nav) return;
    const heads = headingsOf(ta.value);
    const caretLine = ta.value.slice(0, ta.selectionStart).split('\n').length;
    let cur = null;
    for (const h of heads) if (h.line <= caretLine) cur = h.line;
    nav.innerHTML = '<p class="md-ed-outline-h">Outline</p>' + (heads.length ? '<ul>' + heads.map((h) => '<li class="md-ed-ol-l' + Math.min(h.level, 4) + '"><button type="button" class="md-ed-ol' + (h.line === cur ? ' is-here' : '') + '" data-md-line="' + h.line + '"' + (h.line === cur ? ' aria-current="true"' : '') + '>' + esc(h.title) + '</button></li>').join('') + '</ul>' : '<p class="md-ed-outline-empty">No headings yet</p>');
  };
  const paintPreview = () => { if (preview && mode !== 'write') preview.innerHTML = renderMarkdown(ta.value); };
  const changed = () => { meter(); outline(); paintPreview(); schedule(); };

  const jumpTo = (line) => {
    const lines = ta.value.split('\n');
    let pos = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    if (mode === 'preview') setMode('split');
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(pos, pos);
    const hs = (gutter && gutter._hs) || null;
    if (hs) ta.scrollTop = hs.slice(0, line - 1).reduce((a, h) => a + h, 0);
    if (gutter) gutter.scrollTop = ta.scrollTop;
    outline();
  };
  const setMode = (m) => {
    mode = MD_MODES.some((x) => x.id === m) ? m : 'write';
    box.setAttribute('data-md-mode', mode);
    box.classList.toggle('is-split', mode === 'split');
    const w = box.querySelector('.md-ed-write');
    if (w) w.hidden = mode === 'preview';
    if (preview) preview.hidden = mode === 'write';
    box.querySelectorAll('[data-kit-seg]').forEach((b) => {
      const on = b.getAttribute('data-kit-seg') === mode;
      b.classList.toggle('is-active', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1;
    });
    paintPreview(); schedule();
  };
  const save = async () => {
    if (busy || asking) return { ok: false };
    const st = meter();
    if (st.over) { const ov = $('-over'); if (ov && typeof ov.focus === 'function') { ov.tabIndex = -1; ov.focus(); } return { ok: false, refused: 'over' }; }
    if (typeof o.onSave !== 'function') return { ok: false };
    busy = true;
    ta.readOnly = true;
    let out;
    try { out = await o.onSave(ta.value); } catch (err) { out = { ok: false, error: String((err && err.message) || err) }; }
    busy = false;
    ta.readOnly = false;
    // The saved text is the field's new default, so the shell's "typed text" guard sees nothing unsaved.
    if (out && out.ok) { loaded = typeof out.text === 'string' ? out.text : ta.value; try { ta.defaultValue = ta.value; } catch { /* fine */ } meter(); }
    return out || { ok: false };
  };
  const closeAsk = () => { asking = false; const a = $('-ask'); if (a) a.remove(); ta.focus(); };
  const askDiscard = () => {
    if (asking) return;
    asking = true;
    const wrap = doc.createElement('div');
    wrap.innerHTML = '<div class="md-ed-ask" role="alertdialog" aria-label="Unsaved changes" id="' + id + '-ask"><span>Discard your changes?</span>'
      + button({ kind: 'secondary', size: 'sm', label: 'Keep editing', id: id + '-keep' })
      + button({ kind: 'quiet', size: 'sm', label: 'Discard', id: id + '-discard' }) + '</div>';
    const el = wrap.firstChild;
    box.appendChild(el);
    $('-keep').addEventListener('click', closeAsk);
    $('-discard').addEventListener('click', () => { asking = false; el.remove(); loaded = ta.value; if (typeof o.onDiscard === 'function') o.onDiscard(); });
    $('-keep').focus();
  };

  const onKey = (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && String(e.key).toLowerCase() === 's') {
      e.preventDefault(); e.stopPropagation();
      if (typeof o.onSaveKey === 'function') o.onSaveKey(); else save();
      return;
    }
    if (e.key === 'Escape') {
      const d = escapeDecision({ busy, asking, dirty: dirty() });
      if (d === 'close') return;            // nothing to lose: the drawer closes
      e.preventDefault(); e.stopPropagation();
      if (d === 'ask') askDiscard();
      else if (d === 'keep') closeAsk();
    }
  };
  const onTool = (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-md-tool]') : null;
    if (!b || busy) return;
    const r = applyTool(ta.value, ta.selectionStart, ta.selectionEnd, b.getAttribute('data-md-tool'));
    ta.focus();
    // Only the changed middle is replaced, through insertText where the
    // browser has it, so ⌘Z undoes a toolbar press like typing.
    const was = ta.value;
    let p = 0;
    while (p < was.length && p < r.text.length && was[p] === r.text[p]) p++;
    let q = 0;
    while (q < was.length - p && q < r.text.length - p && was[was.length - 1 - q] === r.text[r.text.length - 1 - q]) q++;
    ta.setSelectionRange(p, was.length - q);
    const mid = r.text.slice(p, r.text.length - q);
    let done = false;
    try { done = typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, mid) && ta.value === r.text; } catch { done = false; }
    if (!done) ta.value = r.text;
    ta.setSelectionRange(r.start, r.end);
    changed();
  };
  const onOutline = (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-md-line]') : null;
    if (b) jumpTo(Number(b.getAttribute('data-md-line')));
  };
  const onSeg = (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-kit-seg]') : null;
    if (b && box.contains(b)) setMode(b.getAttribute('data-kit-seg'));
  };
  const onScroll = () => { if (gutter) gutter.scrollTop = ta.scrollTop; };
  const onCaret = () => outline();

  box.addEventListener('keydown', onKey);
  box.addEventListener('click', onTool);
  box.addEventListener('click', onOutline);
  box.addEventListener('click', onSeg);
  ta.addEventListener('input', changed);
  ta.addEventListener('scroll', onScroll, { passive: true });
  ta.addEventListener('keyup', onCaret);
  ta.addEventListener('click', onCaret);
  const ro = typeof doc.defaultView.ResizeObserver === 'function' ? new doc.defaultView.ResizeObserver(schedule) : null;
  if (ro) ro.observe(ta);
  meter(); outline(); schedule();

  return {
    text: () => ta.value,
    dirty,
    busy: () => busy,
    save,
    askDiscard,
    setMode,
    jumpTo,
    setLoaded: (t) => { loaded = String(t == null ? '' : t); meter(); },
    destroy: () => {
      box.removeEventListener('keydown', onKey); box.removeEventListener('click', onTool);
      box.removeEventListener('click', onOutline); box.removeEventListener('click', onSeg);
      if (ro) ro.disconnect();
      if (mirror && mirror.parentNode) mirror.parentNode.removeChild(mirror);
      mirror = null;
    },
  };
}
