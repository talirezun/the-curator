// shared/model-test.js — testing one model on the person's own wiki, before it may build (v4.24.0).
//
// The test itself is the one of v3.43 (openrouter-qualify.js): the plan of one source of the wiki,
// nine times, looking for replies the app could not use. Nothing is written to the wiki. This file
// holds its ONE running state (it goes on when the drawer closes, Settings then shows its line) and
// draws it. The press that spends is "Test · about N ¢", after a confirm that carries the price.

import { button } from './button.js';
import { formatUsdHonest } from './format-usd.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// phase: 'asking' (price being worked out) · 'ask' (confirm) · 'running' · 'passed' · 'failed' · 'stopped' · 'error'
let t = null;
let abort = null;
const subs = new Set();
const tell = () => { for (const f of [...subs]) { try { f(t); } catch { /* one listener never stops another */ } } };
export function modelTest() { return t; }
export function onModelTest(fn) { subs.add(fn); return () => subs.delete(fn); }
export function clearModelTest() { if (abort) abort.abort(); abort = null; t = null; tell(); }
export function modelTestRunning() { return !!t && t.phase === 'running'; }

export async function prepareModelTest(row, domain) {
  if (modelTestRunning()) { tell(); return; }
  t = { row, phase: 'asking', domain: domain || null, runs: [], of: 9 };
  tell();
  const mine = t;
  try {
    const q = new URLSearchParams({ model: row.id, ...(domain ? { domain } : {}) });
    const res = await fetch('/api/config/openrouter/qualify/estimate?' + q);
    const d = await res.json().catch(() => null);
    if (t !== mine) return;
    if (!res.ok || !d || d.ok !== true) throw new Error((d && d.error) || 'The test could not be prepared.');
    t = { ...mine, phase: 'ask', domain: d.domain, of: d.runs, price: d.priceWords, before: d.existing && typeof d.existing.measuredAt === 'string' ? d.existing.measuredAt : null, fast: d.time && d.time.fastestSeconds, slow: d.time && d.time.slowestSeconds };
  } catch (err) { if (t === mine) t = { ...mine, phase: 'error', error: err.message }; }
  tell();
}

export async function startModelTest() {
  if (!t || t.phase !== 'ask') return;
  t = { ...t, phase: 'running', runs: [], startedAt: Date.now() };
  abort = new AbortController();
  tell();
  const end = (o) => { if (t && t.phase === 'running') { t = { ...t, ...o }; abort = null; tell(); } };
  try {
    const res = await fetch('/api/config/openrouter/qualify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
      body: JSON.stringify({ model: t.row.id, domain: t.domain }) });
    if (!res.ok) { const d = await res.json().catch(() => null); return end({ phase: 'error', error: (d && d.error) || 'The test did not start. Nothing was spent.' }); }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, cut).split('\n').find((l) => l.startsWith('data: '));
        buf = buf.slice(cut + 2);
        if (line) frame(JSON.parse(line.slice(6)), end);
      }
    }
    end({ phase: 'error', error: 'The connection ended before the test did. No result was kept.' });
  } catch (err) {
    end(err && err.name === 'AbortError' ? { phase: 'stopped' } : { phase: 'error', error: 'The test broke off: ' + String((err && err.message) || err) });
  }
  return undefined;
}
function frame(f, end) {
  if (!t || t.phase !== 'running') return;
  if (f.type === 'run') { t = { ...t, runs: [...t.runs, f], of: f.of, etaMs: f.etaMs }; tell(); }
  else if (f.type === 'stored') end({ phase: f.qualifies ? 'passed' : 'failed', record: f.record });
  else if (f.type === 'error') end({ phase: 'error', error: f.error });
}
export function stopModelTest() { if (abort) abort.abort(); }

const good = (r) => r.outcome === 'COMPLETED' && r.usable === true;
/** Why it did not pass, in one sentence. */
export function failWords(x) {
  const rec = x.record || {};
  const bad = x.runs.filter((r) => !good(r)).length;
  if (rec.outcome === 'NOT_MEASURED' || (typeof rec.aborted === 'string' && rec.aborted.startsWith('NOT_MEASURED'))) return 'The test could not be finished: ' + (/RATE/.test(rec.aborted || '') || x.runs.some((r) => r.errorClass === 'RATE_LIMITED') ? 'OpenRouter asked to wait too often.' : 'the model or its host did not answer every time.') + ' No result was kept.';
  if (rec.aborted) return 'It used up its whole room for thinking and never got to the answer.';
  return bad + ' of ' + x.runs.length + ' replies could not be used. Such replies become broken or missing pages, so it does not build.';
}
export function testBarHtml(x) {
  const cells = [];
  for (let i = 0; i < x.of; i++) { const r = x.runs[i]; cells.push('<i class="' + (r ? (good(r) ? 'is-good' : r.outcome === 'NOT_MEASURED' ? '' : 'is-bad') : (i === x.runs.length && x.phase === 'running' ? 'is-now' : '')) + '"></i>'); }
  return '<span class="mdl-runs" role="img" aria-label="' + x.runs.filter(good).length + ' of ' + x.runs.length + ' replies usable, ' + x.of + ' in all">' + cells.join('') + '</span>';
}
/** What the test really cost, as the provider said it; a floor when not every reply carried a figure. */
export function spentWords(x) {
  const r = x.record;
  if (!r || typeof r.spendUsd !== 'number' || !Number.isFinite(r.spendUsd)) return '';
  if (r.spendUsd === 0) return r.spendComplete === false ? '' : 'It cost nothing.';
  return 'It cost ' + (r.spendIsLowerBound || r.spendComplete === false ? 'at least ' : '') + formatUsdHonest(r.spendUsd) + '.';
}
const mins = (s) => (s < 90 ? 'a minute' : Math.round(s / 60) + ' minutes');

export function testPanelHtml(x) {
  if (!x) return '';
  const n = esc(x.row.label);
  const back = button({ kind: 'quiet', size: 'sm', label: 'Back to the list', attrs: { 'data-mt-back': '1' } });
  if (x.phase === 'asking') return '<div class="mdl-test"><p>Working out the price for your wiki…</p>' + '<div class="mdl-wait"><span class="mdl-wait-line"></span></div></div>';
  if (x.phase === 'ask') {
    return '<div class="mdl-test"><p>The plan of one of your sources, ' + x.of + ' times. Every reply must be one the app can use. <b>Nothing is written to your wiki.</b></p>' +
      '<p class="mdl-meta">It takes between ' + mins(x.fast || 340) + ' and an hour; you can close this and go on working. The test does not count facts.' + (x.before ? ' You tested it on ' + esc(new Date(x.before).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })) + ': a new result replaces that one.' : '') + '</p>' +
      '<div class="mdl-acts">' + button({ kind: 'primary', size: 'md', label: x.price ? 'Test · ' + x.price : 'Test · price not known', attrs: { 'data-mt-go': '1' } }) + back + '</div></div>';
  }
  if (x.phase === 'running') {
    return '<div class="mdl-test" aria-live="polite"><p><b>' + x.runs.length + ' of ' + x.of + '</b> done' + (x.etaMs ? ', about ' + mins(x.etaMs / 1000) + ' to go' : '') + '</p>' + testBarHtml(x) +
      '<p class="mdl-meta">You can close this panel: the test goes on while The Curator is open.</p><div class="mdl-acts">' + button({ kind: 'secondary', size: 'md', label: 'Stop the test', attrs: { 'data-mt-stop': '1' } }) + '</div></div>';
  }
  const paid = spentWords(x);
  const bar = (x.runs.length ? testBarHtml(x) : '') + (paid ? '<p class="mdl-meta">' + esc(paid) + '</p>' : '');
  if (x.phase === 'passed') return '<div class="mdl-test" aria-live="polite"><p><b>' + n + ' passed.</b> All ' + x.of + ' replies can be used' + (x.domain ? ', on “' + esc(x.domain) + '”' : '') + '.</p>' + bar + '<p class="mdl-meta">A screen, not a guarantee: ' + x.of + ' clean replies still allow about ' + Math.round(300 / Math.max(1, x.of)) + '% to fail.</p>' + '<div class="mdl-acts">' + button({ kind: 'primary', size: 'md', label: 'Use ' + x.row.label + ' for building', attrs: { 'data-mt-use': '1' } }) + back + '</div></div>';
  const head = x.phase === 'failed' ? '<b>' + n + ((x.record || {}).outcome === 'NOT_MEASURED' ? ' was not measured' : ' did not pass') + '.</b> ' + esc(failWords(x)) : x.phase === 'stopped' ? '<b>Stopped.</b> No result was kept; what ran so far was billed.' : '<b>The test did not finish.</b> ' + esc(x.error);
  return '<div class="mdl-test" aria-live="polite"><p>' + head + '</p>' + bar + '<div class="mdl-acts">' + back + '</div></div>';
}
export const __testing = { set: (v) => { t = v; } };
