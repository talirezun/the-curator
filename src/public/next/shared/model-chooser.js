// shared/model-chooser.js — THE list of models (v4.24.0): the same one in Settings, Ask and Add.
//
//   openModelChooser({ app, job, token, returnFocusTo, domain?, onPick, onTry?, again? })
//     app     the shell: { openReader, closeReader, isCurrentReader } handed in, never imported
//     job     'ask' | 'build'
//     onPick  (row) => void     Ask: the pick was kept in the browser. Build: the server took it.
//     onTry   (row) => void     Ask only: "Try once" (the setting stays)
//     again   true: "Ask again": a press asks the last question once with that model
//
// The server decides everything (GET /api/models): which models fit, their words, one price each.
// This file draws it: two or three good choices, then "More models" with a search. A model that is
// not offered is found only by its name, with the reason. Prices stand on every line BEFORE any
// press; the only presses that spend are "Test" (its price on it, a confirm before it) and "Try once".
//
// Pure renderers first (tested in Node), then the drawer.

import { button, linkButton } from './button.js';
import { row as kitRow } from './row.js';
import { notice } from './notice.js';
import { segmented, wireSegmented } from './tabs.js';
import { drawerContent } from './drawer.js';
import { readAskModel, writeAskModel } from './ask-model.js';
import { modelNoticeHtml, pressModelNotice } from './model-notice.js';
import { isPro } from './pro.js';
import { modelTest, startModelTest, stopModelTest, prepareModelTest, onModelTest, clearModelTest, testPanelHtml } from './model-test.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const FIRST_ROWS = 12;
const keyOf = (r) => r.provider + '|' + r.id;

export const CHOOSER_WORDS = Object.freeze({
  ask: Object.freeze({ title: 'Model for Ask', line: 'Reads your wiki and answers your questions.', more: 'More models for Ask', unit: 'an answer', foot: 'Prices for your wiki today. Kept for every new question on this computer.' }),
  build: Object.freeze({ title: 'Model for building your wiki', line: 'Reads each source and writes the pages.', more: 'More models for building', unit: 'an article', foot: 'Prices for your wiki today. The same model does Save to wiki, Wiki health, Team\'s brain and reading plans.' }),
});

export function riseHtml(rise) {
  return rise && rise.text ? '<span class="mdl-rise"><span aria-hidden="true">↑</span> ' + esc(rise.text) + '</span>' : '';
}
export function factsHtml(r) {
  if (typeof r.facts !== 'number') return '';
  const n = Math.max(0, Math.min(100, Math.round(r.facts)));
  const secs = typeof r.seconds === 'number' ? ' · about ' + (r.seconds >= 20 ? Math.round(r.seconds / 10) * 10 : r.seconds) + ' seconds' : '';
  return '<span class="mdl-facts"><progress class="mdl-bar" max="100" value="' + n + '" aria-hidden="true"></progress><b>' + n + ' of 100 facts</b>' + secs + '</span>';
}
export function priceHtml(price, unit) {
  return '<span class="mdl-price">' + esc(price) + '<small>' + esc(unit) + '</small></span>';
}

/** One model. The whole line chooses it (a radio); its second press, if any, stands beside or under it. */
export function modelRowHtml(r, o) {
  const x = o || {};
  const w = CHOOSER_WORDS[x.job];
  const usable = x.job === 'ask' || r.state === 'can-build';
  const word = r.word ? '<span class="mdl-word">' + esc(r.word) + '</span>'
    : x.more && r.state === 'not-tested' ? '<span class="mdl-word is-quiet">Not tested</span>'
      : x.more && x.job === 'build' ? '<span class="mdl-word is-quiet">Can build</span>' : '';
  const meta = [r.by, x.more && /^(answers not compared yet|not tested for building|facts not counted yet)$/.test(r.note || '') ? '' : r.note].filter(Boolean).map(esc).join(' · ');
  const inner = '<span class="mdl-dot" aria-hidden="true"></span>' +
    '<span class="mdl-text"><span class="mdl-name">' + esc(r.label) + ' ' + word + '</span>' + factsHtml(r) +
      '<span class="mdl-meta">' + meta + '</span>' + idHtml(r.id) + riseHtml(r.rise) + '</span>' +
    (usable ? priceHtml(r.price, w.unit) : '');
  const main = usable
    ? '<button type="button" class="mdl-pick" role="radio" aria-checked="' + (x.on ? 'true' : 'false') + '" data-mdl-use="' + esc(keyOf(r)) + '"' + (x.busy ? ' disabled' : '') + '>' + inner + '</button>'
    : '<div class="mdl-pick is-still">' + inner + '</div>';
  let act = '';
  if (x.on) act = '';
  else if (x.job === 'ask' && x.canTry) act = button({ kind: 'secondary', size: 'sm', label: 'Try once', attrs: { 'data-mdl-try': keyOf(r), 'aria-label': 'Try ' + r.label + ' once, ' + r.price + ' an answer' } });
  else if (x.job === 'build' && !usable && r.testPrice) act = button({ kind: 'secondary', size: 'sm', label: 'Test · ' + r.testPrice, attrs: { 'data-mdl-test': keyOf(r), 'aria-label': 'Test ' + r.label + ' on your wiki, ' + r.testPrice } });
  return '<li class="mdl-item' + (x.on ? ' is-on' : '') + '" data-mdl-item="' + esc(keyOf(r)) + '">' + main + (act ? '<span class="mdl-act">' + act + '</span>' : '') + '</li>';
}

function listHtml(rows, o) {
  return '<ul class="mdl-list" role="radiogroup" aria-label="' + esc(CHOOSER_WORDS[o.job].title) + '">' + rows.map((r) => modelRowHtml(r, { ...o, on: r.id === o.current.id && r.provider === o.current.provider })).join('') + '</ul>';
}
const isCurrent = (r, c) => !!c && r.id === c.id && r.provider === c.provider;

/** The way back to the app's own choice, for somebody who chose; its price stands on it. */
function autoHtml(a, job) {
  if (!a) return '';
  return '<p class="mdl-all">' + linkButton({ label: (job === 'ask' ? 'Use the model that builds your wiki: ' : 'Let The Curator choose: ') + a.label + ', ' + a.price + ' ' + CHOOSER_WORDS[job].unit, attrs: { 'data-mdl-auto': '1' } }) + '</p>';
}
function footText(d, job) {
  const c = d[job];
  const round = c.round;
  const n = round && (round.articles ? round.articles + ' articles' : round.questions ? round.questions + ' questions' : '');
  const lead = round ? (job === 'build' ? 'Facts and time: our test of ' : 'Our test: ') + (round.day || round.date) + (n ? ', ' + n : '') + '. ' : '';
  const o = d.openrouterList;
  const old = o && o.stale && o.readAt ? ' OpenRouter’s list is of ' + new Date(o.readAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ': a newer one could not be read.' : '';
  return lead + CHOOSER_WORDS[job].foot + old;
}

/** First sight: the good choices, the one in use always among them, and the door to the rest. */
export function firstSightHtml(d, s) {
  const c = d[s.job];
  const cur = (c.line && { provider: c.line.provider, id: c.line.id }) || {};
  const rows = c.picks.slice();
  if (c.line && !c.line.gone && !rows.some((r) => isCurrent(r, cur))) rows.unshift({ ...c.line, word: c.line.word || '' });
  const o = { job: s.job, current: cur, canTry: s.canTry, busy: s.busy };
  const sub = s.job === 'ask' ? c.count + ' checked and fit for Ask'
    : Math.max(0, c.count - c.picks.length) + ' more can build' + (c.testable ? ' · ' + c.testable + ' can be tested' : '');
  return noticeHtml(c.line) +
    (rows.length ? listHtml(rows, o) : '<p class="mdl-empty">No model fits yet. Add a key in Settings › AI model & keys.</p>'.replace('& keys', '&amp; keys')) +
    '<div class="mdl-list">' + kitRow({ id: 'mdl-more', title: 'More models', meta: sub, opens: true, openAttrs: { 'data-mdl-more': '1' } }) + '</div>' + (s.again ? '' : autoHtml(c.auto, s.job)) +
    '<p class="mdl-foot">' + esc(footText(d, s.job)) + '</p>';
}
export function noticeHtml(line) {
  return line && line.notice ? modelNoticeHtml(line.notice) : '';
}
/** The exact technical name, in Pro (owner, decision 29). */
export function idHtml(id) {
  return id && isPro() ? '<code class="mdl-id">' + esc(id) + '</code>' : '';
}

const words = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9.]+/g, ' ').trim().split(' ').filter(Boolean);
export function searchRows(rows, q) {
  const w = words(q);
  if (!w.length) return rows;
  return rows.filter((r) => { const hay = words([r.label, r.by, r.id, r.maker].join(' ')).join(' '); return w.every((x) => hay.includes(x)); });
}

/** Everything else: search, one order, one filter, a short list that grows only when asked. */
export function moreHtml(d, s) {
  const c = d[s.job];
  const cur = (c.line && { provider: c.line.provider, id: c.line.id }) || {};
  let rows = searchRows(c.picks.concat(c.more).map((r) => ({ ...r, word: r.word === 'Cheapest' ? '' : r.word })), s.q);
  if (s.tested) rows = rows.filter((r) => r.state !== 'not-tested');
  const order = s.sort === 'name' ? (a, b) => a.label.localeCompare(b.label) : (a, b) => (a.usd === null ? Infinity : a.usd) - (b.usd === null ? Infinity : b.usd);
  rows = rows.slice().sort((a, b) => (s.job === 'build' ? (a.state === 'can-build' ? 0 : 1) - (b.state === 'can-build' ? 0 : 1) : 0) || order(a, b));
  const shown = s.all || s.q ? rows : rows.slice(0, FIRST_ROWS);
  const asked = words(s.q).join('').length >= 3;
  const out = asked && !s.tested ? searchRows(c.hidden, s.q).slice(0, 8) : [];
  const o = { job: s.job, current: cur, canTry: s.canTry, busy: s.busy, more: true };
  return (shown.length ? listHtml(shown, o) : '') +
    (out.length ? '<ul class="mdl-list is-out" aria-label="Not offered">' + out.map((r) => '<li class="mdl-item"><div class="mdl-pick is-still"><span class="mdl-dot" aria-hidden="true"></span><span class="mdl-text"><span class="mdl-name">' + esc(r.label) +
      ' <span class="mdl-word is-quiet">Not offered</span></span><span class="mdl-meta">' + esc(r.by + ' · ' + r.why) + '</span></span></div></li>').join('') + '</ul>' : '') +
    (!shown.length && !out.length ? '<p class="mdl-empty">' + (s.q ? 'No model with this name.' : 'Nothing here yet.') + '</p>' : '') +
    (shown.length < rows.length ? '<p class="mdl-all">' + linkButton({ label: 'All ' + rows.length, attrs: { 'data-mdl-all': '1' } }) + '</p>' : '') +
    '<p class="mdl-foot">' + (s.job === 'ask'
      ? '<b>Free models are not in this list.</b> Their hosts may use your text to train, and without bought credit OpenRouter allows 50 questions a day.'
      : 'Broken pages would stay in your wiki. So a model builds only after a test, ours or yours.') + ' A model that is not offered is found by its name, with the reason.</p>';
}
export function moreHeadHtml(d, s) {
  const c = d[s.job];
  return '<p class="mdl-back">' + button({ kind: 'quiet', size: 'sm', label: '‹ Good choices', attrs: { 'data-mdl-back': '1', 'aria-label': 'Back to the good choices' } }) + '</p>' +
    '<p class="mdl-lead">' + (s.job === 'ask' ? c.count + ' models fit. We checked size, price and privacy; most answers are not tested.'
      : c.count + ' can build now.' + (c.testable ? ' ' + c.testable + ' more fit on paper and can be tested on your wiki.' : '')) + '</p>' +
    '<div class="mdl-tools"><input type="search" class="mdl-q" id="mdl-q" placeholder="Name or maker" aria-label="Search a model by name or maker" autocomplete="off" spellcheck="false" value="' + esc(s.q) + '">' +
      button({ kind: 'secondary', size: 'md', label: s.sort === 'name' ? 'By name' : 'Cheapest first', attrs: { 'data-mdl-sort': '1', 'aria-label': 'Order: ' + (s.sort === 'name' ? 'by name' : 'cheapest first') + '. Press to change' } }) + '</div>' +
    '<div data-mdl-filter>' + segmented({ id: 'mdl-tested', label: 'Which models', active: s.tested ? 'tested' : 'all', items: [{ id: 'all', label: 'All' }, { id: 'tested', label: s.job === 'build' ? 'Can build' : 'Tested by us' }] }) + '</div>';
}
export function waitingHtml() {
  return '<div class="mdl-wait" aria-live="polite"><span class="mdl-wait-line"></span><span class="mdl-wait-line"></span><span class="mdl-wait-line"></span><span class="mdl-wait-word">Reading the models and their prices…</span></div>';
}

// ── The drawer ───────────────────────────────────────────────────────────────

export async function fetchModels(o) {
  const x = o || {};
  const q = new URLSearchParams();
  if (x.job) q.set('job', x.job);
  if (x.domain) q.set('domain', x.domain);
  const ask = x.ask === undefined ? readAskModel() : x.ask;
  if (ask) q.set('ask', ask.provider + '|' + ask.id);
  const res = await fetch('/api/models' + (String(q) ? '?' + q : ''));
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok !== true) throw new Error((data && data.error) || 'The models could not be read.');
  return data;
}

/** Choose the model that builds. Resolves only when it really builds now; every refusal is a sentence. */
export async function saveBuildModel(row, auto) {
  const send = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const res = auto ? await send('/api/config/api-keys/model', { provider: row.provider, model: null })
    : await send('/api/config/api-keys/build-model', { provider: row.provider, model: row.id });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.ok !== true) throw new Error((body && body.error) || 'The model could not be saved. Nothing was changed.');
  if (body.inert === true) throw new Error('Saved, but it does not build yet: another setting decides (' + (body.effectiveModel || 'LLM_MODEL') + '), or its key is not connected any more. Look at the line in Settings.');
}

export async function openModelChooser(o) {
  const opts = o || {};
  const app = opts.app;
  const s = { job: opts.job === 'build' ? 'build' : 'ask', view: 'first', q: '', sort: 'price', tested: false, all: false, busy: false, error: '', data: null, again: opts.again === true, canTry: opts.job !== 'build' && typeof opts.onTry === 'function' && opts.again !== true };
  const W = CHOOSER_WORDS[s.job];
  const epoch = app.openReader(drawerContent({
    title: opts.again ? 'Ask again' : W.title,
    line: opts.again ? 'Press a model: it answers your question once more and may see the answer above. Your setting stays.' : W.line,
    body: '<div class="mdl" data-mdl-host>' + waitingHtml() + '</div>',
    returnFocusTo: opts.returnFocusTo,
  }), opts.token);
  if (epoch === -1) return;
  const live = () => app.isCurrentReader(epoch);
  const host = document.querySelector('#reader-root [data-mdl-host]');
  if (!host) return;
  const title = (t) => { const h = document.getElementById('kit-drawer-title'); if (h) h.textContent = t; };
  const find = (key) => { const c = s.data[s.job]; return [...c.picks, ...c.more, c.line].find((r) => r && keyOf(r) === key) || null; };
  const errorHtml = () => (s.error ? notice({ tone: 'error', title: 'Nothing was changed', line: s.error, ok: { matter: 'not-done', done: () => { s.error = ''; } } }) : '');
  const paintList = () => { const l = host.querySelector('[data-mdl-more-list]'); if (l) l.innerHTML = moreHtml(s.data, s); };
  function paint(focus) {
    if (!live()) return;
    if (s.view === 'test') { host.innerHTML = errorHtml() + testPanelHtml(modelTest()); }
    else if (s.view === 'more') { title(W.more); host.innerHTML = '<div class="mdl-view">' + errorHtml() + moreHeadHtml(s.data, s) + '<div data-mdl-more-list>' + moreHtml(s.data, s) + '</div></div>'; }
    else { title(opts.again ? 'Ask again' : W.title); host.innerHTML = '<div class="mdl-view">' + errorHtml() + firstSightHtml(s.data, s) + '</div>'; }
    const el = focus && host.querySelector(focus);
    if (el) el.focus({ preventScroll: true });
  }
  async function use(row) {
    if (s.busy || !row) return;
    if (opts.again) { app.closeReader(); opts.onPick(row); return; }
    s.error = '';
    if (s.job === 'ask') { writeAskModel({ provider: row.provider, id: row.id }); done(row); return; }
    s.busy = true;
    try {
      await saveBuildModel(row);
      done(row);
    } catch (err) { s.busy = false; s.error = err.message; paint('[data-mdl-use="' + keyOf(row) + '"]'); }
  }
  function done(row) {
    s.busy = false;
    if (live()) { app.closeReader(); const b = opts.returnFocusTo && document.getElementById(opts.returnFocusTo); if (b) b.focus({ preventScroll: true }); }
    if (typeof opts.onPick === 'function') opts.onPick(row);
  }
  wireSegmented(host, (id) => { s.tested = id === 'tested'; paintList(); });
  let timer = null;
  host.addEventListener('input', (e) => {
    if (e.target.id !== 'mdl-q') return;
    s.q = e.target.value;
    clearTimeout(timer); timer = setTimeout(() => { if (live()) paintList(); }, 90);
  });
  host.addEventListener('keydown', (e) => {
    const at = e.target.closest && e.target.closest('[role="radio"]');
    if (!at || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const all = [...host.querySelectorAll('[role="radio"]')];
    const n = all[all.indexOf(at) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (n) { e.preventDefault(); n.focus(); } // moves only; Enter or Space chooses: a pick can change what is spent
  });
  host.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !live()) return;
    const a = (n) => b.getAttribute(n);
    const said = pressModelNotice(b);
    if (said) {
      said.then((how) => { if (how !== 'keep' && typeof opts.onPick === 'function' && how === 'use') { const [p, id] = a('data-mdl-tested').split('|'); done(find(p + '|' + id) || { provider: p, id, label: id, price: '' }); return; } s.data = null; load(); },
        (err) => { s.error = err.message; if (live()) paint(); });
      return;
    }
    if (b.hasAttribute('data-mdl-more')) { s.view = 'more'; s.error = ''; paint('#mdl-q'); }
    else if (b.hasAttribute('data-mdl-back')) { s.view = 'first'; s.q = ''; paint('[data-mdl-more]'); }
    else if (b.hasAttribute('data-mdl-all')) { s.all = true; paintList(); }
    else if (b.hasAttribute('data-mdl-sort')) { s.sort = s.sort === 'name' ? 'price' : 'name'; paint('[data-mdl-sort]'); }
    else if (a('data-mdl-use')) use(find(a('data-mdl-use')));
    else if (b.hasAttribute('data-mdl-auto')) {
      const r = s.data[s.job].auto;
      if (s.job === 'ask') { writeAskModel(null); done({ ...r, auto: true }); }
      else if (!s.busy) { s.busy = true; try { await saveBuildModel(r, true); done(r); } catch (err) { s.busy = false; s.error = err.message; paint('[data-mdl-auto]'); } }
    } else if (a('data-mdl-try')) { const r = find(a('data-mdl-try')); app.closeReader(); opts.onTry(r); }
    else if (a('data-mdl-test')) { const r = find(a('data-mdl-test')); s.view = 'test'; title('Test ' + r.label); await prepareModelTest(r, opts.domain); }
    else if (b.hasAttribute('data-mt-go')) startModelTest();
    else if (b.hasAttribute('data-mt-stop')) stopModelTest();
    else if (b.hasAttribute('data-mt-use')) { const r = modelTest().row; clearModelTest(); use(r); }
    else if (b.hasAttribute('data-mt-back')) { clearModelTest(); s.view = 'more'; s.data = null; host.innerHTML = waitingHtml(); load(); }
  });
  const off = onModelTest(() => { if (!live()) { off(); return; } if (s.view === 'test') paint(); });
  async function load() {
    try {
      s.data = await fetchModels({ job: s.job, domain: opts.domain, ...(opts.ask !== undefined ? { ask: opts.ask } : {}) });
      if (!live()) return;
      const t = modelTest();
      if (s.job === 'build' && t && t.phase !== 'ask') { s.view = 'test'; title('Test ' + t.row.label); }
      paint(s.view === 'first' ? '[aria-checked="true"]' : null);
    } catch (err) {
      if (live()) host.innerHTML = notice({ tone: 'error', title: 'The models could not be read', line: err.message });
    }
  }
  await load();
}
