// views/setup/flows/remove.js — REMOVE FROM THIS COMPUTER (v4.18.0, P8b;
// owner approval 2026-12-14, design P8.md pictures 01–05).
//
// Connect's exact reverse, drawn in the SAME card as the agent's item (level
// 2): what comes out and what stays (one line each; Pro adds the command and
// the paths), the file's lines that come out (`kit-diff su-diff`: "removed",
// then "kept" for the rest of the file), the note ("This computer only …
// Undo puts it back for 30 days."), then a quiet **Keep it** beside the
// solid red **Remove** — the confirm the destructive outline opened
// (DESIGN.md's verb map, as Sync's Disconnect). The calls: POST /remove-plan
// (a preview, nothing written) → POST /remove {token} (one `remove` run) →
// the wire's outcome line with its Undo (the same /undo-plan and /undo).
// No new shape, class or word: every part is the kit's or Setup's.

import { techHtml } from '../parts.js';
import { button } from '../../../shared/button.js';
import { markerShape } from '../../../shared/status.js';
import { icon } from '../../../shared/icons.js';
import { esc, refusalHtml } from './common.js';

export const REMOVE_WORDS = Object.freeze({
  keep: 'Keep it',
  verb: 'Remove',
  busy: 'Removing…',
  fileHead: 'The Curator’s entry only',
  kept: (others) => (others.length ? others.slice(0, 3).map((n) => '"' + n + '"').join(', ') + (others.length > 3 ? ', …' : '') + ' and the rest of the file' : 'the rest of the file'),
  nothing: (n) => 'Nothing of The Curator’s is left for ' + n + ' on this computer.',
  note: 'This computer only: your other computers, your brain and your projects are not changed. Undo puts it back for 30 days.',
});

/** "/Applications/The Curator.app/Contents/Resources/node" → "…/The Curator.app/…/node" (Simple; Pro shows it whole). Pure. */
export function shortPath(line) {
  return String(line).replace(/"(\/[^"]{24,}|[A-Za-z]:\\\\[^"]{24,})"/g, (m, p) => {
    const parts = p.split(/[\\/]+/).filter(Boolean);
    const app = parts.find((x) => /\.app$/.test(x));
    const tail = parts.slice(-2).join('/');
    // A script keeps its folder ("…/mcp/server.js"); a program its app ("…/The Curator.app/…/node").
    const script = /\.[A-Za-z0-9]+$/.test(parts[parts.length - 1]);
    return '"…/' + (app && !script && !tail.includes(app) ? app + '/…/' + parts[parts.length - 1] : tail) + '"';
  });
}

const sentence = (s) => { const t = String(s || ''); const u = t.charAt(0).toUpperCase() + t.slice(1); return u && !/[.!?…:]$/.test(u) ? u + '.' : u; };
const wordsOf = (w, pro) => (w && typeof w === 'object' ? String((pro ? w.pro : w.simple) || w.simple || '') : '');

/**
 * The preview's model from POST /remove-plan. Pure.
 * → { lines: [{kind, text, path}], file: {display, removed: [..], kept}|null, canRemove, nothing }
 */
export function removeModel(plan) {
  const items = plan && Array.isArray(plan.items) ? plan.items : [];
  const lines = [];
  let file = null;
  const skillsSaid = new Set();
  for (const it of items) {
    if (!it) continue;
    if (it.part === 'mcp') {
      if (it.action === 'remove') {
        lines.push({ kind: 'off', text: sentence(wordsOf(it.words, false)), path: '', detail: it.command || it.display || '' });
        if (Array.isArray(it.others) && it.others.length) {
          const n = it.others.length;
          lines.push({ kind: 'ready', text: sentence(n === 1 ? 'Your other server there stays: ' + it.others[0] : 'Your other ' + n + ' servers there stay: ' + it.others.slice(0, 4).join(', ') + (n > 4 ? ', …' : '')), path: '' });
        }
        if (!file && it.removedText) {
          const rows = String(it.removedText).split('\n').map((l) => l.trim()).filter(Boolean);
          file = { display: it.display || '', removed: rows.map(shortPath), full: rows, kept: REMOVE_WORDS.kept(Array.isArray(it.others) ? it.others : []) };
        }
      } else if (it.action === 'refuse') {
        lines.push({ kind: 'needs-you', text: sentence(wordsOf(it.words, false)), path: '', detail: it.display || '', refused: true, pro: wordsOf(it.words, true) });
        if (it.removedText && !file) file = { display: it.display || '', removed: String(it.removedText).split('\n').filter(Boolean), kept: null, byHand: true };
      }
      continue;
    }
    if (it.part === 'skills') {
      const text = sentence(wordsOf(it.words, false));
      const key = it.action + ':' + text;
      if (skillsSaid.has(key)) { const prev = lines.find((l) => l.key === key); if (prev && it.display) prev.detail += ', ' + it.display.split(/[\\/]/).pop(); continue; }
      skillsSaid.add(key);
      lines.push({ key, kind: it.action === 'remove' ? 'off' : it.action === 'refuse' ? 'needs-you' : 'ready', text, path: '', detail: it.display || '' });
    }
  }
  // Several skill folders that come out are ONE line ("The Curator skills come out: my-curator, curator-continuity").
  const out = [];
  for (const l of lines) {
    const m = /^The Curator skills come out: (.+)\.$/.exec(l.text);
    const prev = out.find((x) => x.merge);
    if (m && prev) { prev.text = prev.text.replace(/\.$/, '') + ', ' + m[1] + '.'; if (l.detail) prev.detail += ', ' + l.detail.split(/[\\/]/).pop(); continue; }
    out.push(m ? Object.assign({}, l, { merge: true }) : l);
  }
  const canRemove = !!(plan && plan.writes && plan.token);
  return { lines: out, file, canRemove, nothing: !!plan && plan.ok !== false && !plan.writes && !items.some((i) => i && i.action === 'refuse') };
}

/** The card's body (inside `su-card-flow`). Pure. */
export function removeBody(st, ctx) {
  if (st.planError) return refusalHtml(st.planError);
  if (!st.plan) return '<p class="su-card-s" aria-busy="true">Reading what changes…</p>';
  const m = removeModel(st.plan);
  const list = m.lines.length ? '<ul class="su-steps su-card-what">' + m.lines.map((l) => '<li>' + markerShape(l.kind, 14) + '<span>' + esc(l.text) +
    (l.path ? ' <code class="su-card-path">' + esc(l.path) + '</code>' : '') + '</span></li>').join('') + '</ul>' : '';
  const f = m.file;
  const diff = f ? '<div class="su-group"><p class="su-card-file">' + icon('page', { size: 14 }) + '<code>' + esc(f.display) + '</code> · ' + esc(REMOVE_WORDS.fileHead) + '</p>' +
    '<div class="kit-diff su-diff">' + f.removed.map((l, i) => '<div class="kit-diff-l"><span class="kit-diff-who">' + (i === 0 ? 'removed' : '') + '</span><span class="kit-diff-text">' + esc(l) + '</span></div>').join('') +
    (f.kept ? '<div class="kit-diff-l is-gap"><span class="kit-diff-who">kept</span><span class="kit-diff-text">' + esc(f.kept) + '</span></div>' : '') + '</div></div>' : '';
  // The full paths, after what is read first; the file named above is not said again.
  const exact = m.lines.filter((l) => l.detail && !(f && l.detail === f.display));
  const tech = techHtml(exact.map((l) => '<p class="su-pro-detail">' + esc(l.text) + ' <code class="su-card-path">' + esc(l.detail) + '</code></p>').join('') +
    (f && f.full && f.full.join() !== f.removed.join() ? '<pre class="su-pre">' + esc(f.full.join('\n')) + '</pre>' : ''), 'What exactly, and where');
  const nothing = m.nothing ? '<p class="su-card-s" data-never-pro>' + esc(REMOVE_WORDS.nothing(st.label || 'it')) + '</p>' : '';
  const go = m.canRemove ? button({ kind: 'destructive', solid: true, inConfirm: true, label: st.busy ? REMOVE_WORDS.busy : REMOVE_WORDS.verb, id: 'su-rm-go', disabled: !!st.busy, attrs: { 'data-su-act': 'remove-apply' } }) : '';
  const keep = button({ kind: 'quiet', label: REMOVE_WORDS.keep, id: 'su-rm-keep', attrs: { 'data-su-act': 'remove-keep' } });
  const total = '<div class="su-total"><p data-never-pro>' + esc(m.canRemove ? REMOVE_WORDS.note : '') + '</p>' + keep + go + '</div>';
  return list + diff + tech + nothing + (st.applyError ? refusalHtml(st.applyError) : '') + total;
}

export const flow = {
  id: 'remove',
  steps: null,
  init(t) {
    const a = (t && t.args) || {};
    return { harness: a.harness || null, label: a.label || a.harness || 'it', plan: null, planError: null, applyError: null, busy: false, runId: null, result: null };
  },
  async load(st, api) {
    if (!st.harness) { st.planError = { simple: 'Nothing to remove here.' }; api.render(); return; }
    const j = await api.post('/api/setup/connect/remove-plan', { harness: st.harness }).catch(() => null);
    if (j && j.ok !== false) { st.plan = j; if (j.label) st.label = st.label || j.label; } else st.planError = (j && j.words) || { simple: 'The Curator could not work out what to remove, so it changed nothing.' };
    api.render();
    api.focus('su-rm-keep');
  },
  html(st, ctx) { return removeBody(st, ctx); },
  async press(act, el, st, api) {
    if (act === 'remove-keep') { api.close(); return; }
    if (act === 'remove-apply') {
      if (!st.plan || !st.plan.token || st.busy) return;
      st.busy = true; st.applyError = null; api.render();
      const j = await api.post('/api/setup/connect/remove', { token: st.plan.token }).catch(() => null);
      st.busy = false;
      if (!j || j.ok === false) { st.applyError = (j && j.words) || { simple: 'Nothing was removed. Try again.' }; api.render(); return; }
      st.result = j;
      st.runId = j.runId || null;
      if (!j.removed) {
        const first = (j.results || []).find((r) => r && r.outcome === 'refused');
        st.applyError = first && first.words ? first.words : { simple: 'Nothing was removed.' };
        if (!st.runId) { api.render(); return; }
      }
      // The wire turns the run into ONE outcome line with its Undo, on this same item page.
      api.changed({ section: 'connect', item: 'harness:' + st.harness, flow: 'remove' });
    }
  },
};
