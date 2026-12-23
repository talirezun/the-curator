// views/chat/try-once.js — "Try once" (v4.24.0): one question, two models, side by side.
//
// The answer that is there stays there; the other model answers the SAME question from the same
// place in the conversation (POST /api/chat/:domain { tryOnce: true }: nothing is saved). The
// person's setting changes only when they press "Use". The price stood on the line they pressed.
//
// Pure markup and one request; views/chat.js owns the state (state.trial) and the thread.

import { button } from '../../shared/button.js';
import { notice } from '../../shared/notice.js';
import { formatUsdHonest, moneyWords } from '../../shared/format-usd.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The last question with an answer: { index, question, pinned } or null. */
export function lastAnswered(thread) {
  const list = Array.isArray(thread) ? thread : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (!m || m.role === 'compile') continue;
    if (m.role !== 'assistant' || m.error || !m.content) return null;
    for (let k = i - 1; k >= 0; k--) if (list[k] && list[k].role === 'user') return { index: i, question: list[k].content, pinned: list[k].pinned || null };
    return null;
  }
  return null;
}

/** "0.4 ¢ · 6 s": what one answer really cost and took. */
export function costAndTime(m) {
  const p = m && m.priced;
  const out = [];
  if (p && p.free === true) out.push('free');
  else if (p && typeof p.costUsd === 'number') out.push(p.costUsd >= 0.001 && p.costUsd < 1 ? (p.costUsd * 100).toFixed(1).replace(/\.0$/, '') + ' ¢' : formatUsdHonest(p.costUsd));
  if (m && typeof m.elapsedMs === 'number') out.push(secondsWords(m.elapsedMs));
  return out.join(' · ');
}
export function secondsWords(ms) { const s = ms / 1000; return s < 10 ? s.toFixed(1).replace(/\.0$/, '') + ' s' : s < 90 ? Math.round(s) + ' s' : Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' s'; }

/** t = { question, mine: {label, message}, setting?: the label of the model Ask uses now, row, phase: 'waiting'|'done'|'error', reply?, error? }; render = Markdown → TRUSTED html */
export function trialHtml(t, render) {
  if (!t) return '';
  const one = (label, tag, cls, body, meta) => '<article class="mdl-try-one' + cls + '"><header><span>' + esc(label) + '</span> <span class="mdl-word' + (cls ? '' : ' is-quiet') + '">' + tag + '</span>' +
    (meta ? '<span class="mdl-meta">' + esc(meta) + '</span>' : '') + '</header>' + body + '</article>';
  const right = t.phase === 'waiting' ? '<div class="mdl-wait" aria-live="polite"><span class="mdl-wait-line"></span><span class="mdl-wait-line"></span><span class="mdl-wait-word">' + esc(t.row.label) + ' is reading your wiki…</span></div>'
    : t.phase === 'error' ? notice({ tone: 'error', title: 'No second answer', line: t.error }) : render(t.reply);
  const setting = t.setting || t.mine.label; // the answer that is there may be from an earlier setting
  const keep = button({ kind: 'secondary', size: 'md', label: t.phase === 'waiting' ? 'Stop' : 'Keep ' + setting, attrs: { 'data-try-keep': '1' } });
  const use = t.phase === 'done' ? button({ kind: 'primary', size: 'md', label: 'Use ' + t.row.label + ' for Ask', attrs: { 'data-try-use': '1' } }) : '';
  return '<section class="mdl-try" id="chat-trial" tabindex="-1" aria-label="Two models, one question"><p class="mdl-try-q">' + esc(t.question) + '</p>' +
    '<div class="mdl-try-two">' + one(t.mine.label, setting === t.mine.label ? 'your setting' : 'answered before', '', render(t.mine.message), costAndTime(t.mine.message)) +
      one(t.row.label, 'tried once', ' is-tried', right, t.phase === 'done' ? costAndTime(t.reply) : '') + '</div>' +
    '<div class="mdl-try-foot"><span class="mdl-meta">Your setting is still ' + esc(setting) + '. The second answer is not saved in the conversation.</span><span class="mdl-acts">' + keep + use + '</span></div></section>';
}

/** Above the box when there is no question yet: both models will answer the next one. */
export function tryNextHtml(row, mineLabel) {
  if (!row) return '';
  return '<div class="mdl-notice" aria-live="polite" data-try-next><span><b>Trying ' + esc(row.label) + ' once</b>Ask your question: ' + esc(mineLabel || 'your model') + ' answers as always, and ' + esc(row.label) + ' beside it for up to ' + esc(moneyWords(row.usd)) + ' more.</span>' +
    button({ kind: 'quiet', size: 'sm', label: 'Not now', attrs: { 'data-try-next-off': '1' } }) + '</div>';
}

export async function askOnce({ domain, conversationId, question, row, style, project, scope, pinned, signal }) {
  const res = await fetch('/api/chat/' + encodeURIComponent(domain), { method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: question, conversationId, tryOnce: true, provider: row.provider, model: row.id, responseStyle: style,
      ...(project ? { project, ...(scope ? { scope } : {}) } : {}), ...(pinned && Array.isArray(pinned.paths) ? { pinned: { pages: pinned.paths, origin: pinned.origin } } : {}) }) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || typeof data.answer !== 'string') throw new Error((data && data.error) || 'The model did not answer.');
  return { ...data, content: data.answer };
}
