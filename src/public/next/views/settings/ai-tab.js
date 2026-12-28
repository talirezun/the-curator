// views/settings/ai-tab.js — Settings › AI model & keys (v4.24.0): your models, your keys, spending.
//
// The whole tab, apart from the rest of settings.js: `aiTab(h)` gets the page's parts (its state,
// its painters, the write gate) and gives back { html, wire, load, sentence }. The models come from
// ONE list, shared with Ask and Add (shared/model-chooser.js); nothing here decides which fit.

import { button } from '../../shared/button.js';
import { row as kitRow } from '../../shared/row.js';
import { marker } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { renderListboxHtml } from '../../shared/listbox.js';
import { plainError, errorFromResponse, errorDetailHtml } from '../../shared/net.js';
import { notice as kitNotice } from '../../shared/notice.js';
import { showToast } from '../../shared/toast.js';
import { openModelChooser, fetchModels } from '../../shared/model-chooser.js';
import { onModelTest } from '../../shared/model-test.js';
import { setTryOnce } from '../../shared/ask-model.js';
import { modelsCardHtml } from './models-card.js';
import { pressModelNotice } from '../../shared/model-notice.js';
import { onProChange } from '../../shared/pro.js';
import { limitWords } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const KEY_ROWS = Object.freeze([
  Object.freeze({ id: 'gemini', name: 'Google', what: 'Gemini models', field: 'geminiApiKey', has: 'hasGeminiKey', free: 'With a free key outside the EU, the UK and Switzerland, Google may use your text.' }),
  Object.freeze({ id: 'anthropic', name: 'Anthropic', what: 'Claude models', field: 'anthropicApiKey', has: 'hasAnthropicKey' }),
  Object.freeze({ id: 'openrouter', name: 'OpenRouter', what: 'many makers, one key', field: 'openrouterApiKey', has: 'hasOpenrouterKey', test: true }),
]);

// ── Spending: one line, in money ─────────────────────────────────────────────
const cents = (usd) => { const c = Math.max(1, Math.round(usd * 100)); return c < 100 ? c + ' ¢' : '$' + (c / 100).toFixed(2); };
/** The ceilings to choose from: the default and two around it, plus the person's own. [{ tokens, words }] */
export function spendingChoices(ai) {
  const d = ai && ai.defaults && Number.isInteger(ai.defaults.costCeilingTokens) ? ai.defaults.costCeilingTokens : null;
  const now = ai && Number.isInteger(ai.costCeilingTokens) ? ai.costCeilingTokens : d;
  if (!now) return [];
  const ro = ai.defaultRunsOn && typeof ai.defaultRunsOn === 'object' ? ai.defaultRunsOn : {};
  const per = d && Number.isFinite(ro.usdHigh) && ro.usdHigh > 0 ? ro.usdHigh / d : null;
  const words = (t) => (ro.free === true ? 'free, up to ' + Math.round(t / 1000) + 'k tokens' : per ? 'up to ' + cents(per * t) : 'up to ' + Math.round(t / 1000) + 'k tokens');
  return [...new Set([...(d ? [d / 2, d, d * 2, d * 4].map(Math.round) : []), now])].sort((a, b) => a - b).map((tokens) => ({ tokens, words: words(tokens) }));
}

export function aiTab(h) {
  const S = () => h.state();
  const own = { data: null, error: '', key: '', seq: 0 };

  // ── Markup ────────────────────────────────────────────────────────────────
  const connected = (p, k) => k && k[p.has] === true;
  function keyOpenHtml(p, k, cross) {
    const s = S();
    const busy = s.keysBusy === p.id;
    const off = busy || cross;
    const title = cross && !busy ? h.crossTitle('wait for it to finish before changing keys — it may be mid-call.') : '';
    const has = connected(p, k);
    const b = (o) => button({ size: 'sm', disabled: o.off === undefined ? off : o.off, title, ...o });
    return '<div class="stg-key-open" data-stg-key-open="' + p.id + '">' +
      '<label class="mdl-line-job" for="replace-input-' + p.id + '">' + (has ? 'New ' + p.name + ' key' : p.name + ' key') + '</label>' +
      (has ? '<span class="mdl-meta">Now: key ending in ' + esc(String(k[p.field] || '').slice(-4)) + '. It stays until the new one is saved.</span>' : '') +
      '<span class="stg-key-field"><input type="password" class="mdl-q mono" id="replace-input-' + p.id + '" placeholder="Paste the key" autocomplete="off" spellcheck="false">' +
        b({ kind: 'primary', label: busy ? 'Saving…' : 'Save', attrs: { 'data-save-key': p.id } }) + b({ kind: 'quiet', label: 'Cancel', off: busy, attrs: { 'data-cancel-replace': p.id } }) + '</span>' +
      (has ? '<span class="mdl-acts">' + (p.test ? b({ kind: 'secondary', label: s.keyTestBusy === p.id ? 'Testing…' : 'Test this key', off: s.keyTestBusy === p.id, attrs: { 'data-test-key': p.id } }) : '') +
        b({ kind: 'destructive', label: 'Disconnect', attrs: { 'data-disconnect': p.id } }) + '</span>' : '') + keyTestHtml(p) + '</div>';
  }
  function keyTestHtml(p) {
    const tr = S().keyTest && S().keyTest[p.id];
    if (!tr) return '';
    const usd = (v) => '$' + (Math.round(v * 10000) / 10000);
    const n = (v) => typeof v === 'number' && Number.isFinite(v);
    const facts = [n(tr.usage) ? 'used ' + usd(tr.usage) : '', n(tr.limit) ? 'limit ' + usd(tr.limit) : tr.valid === true && tr.reason !== 'no_credits' ? 'no spending limit on this key' : '', n(tr.limitRemaining) ? usd(tr.limitRemaining) + ' left' : ''].filter(Boolean).join(' · ');
    const say = tr.valid === true && tr.reason === 'no_credits' ? ['attention', 'The key works, but it cannot spend', tr.warning]
      : tr.valid === true ? ['info', 'The key works', facts] : tr.valid === false ? ['error', 'OpenRouter does not accept this key', tr.error]
        : ['attention', 'The key could not be checked', (tr.error ? tr.error + ' ' : '') + 'This says nothing about the key itself.'];
    return '<div data-keytest="' + p.id + '">' + kitNotice({ tone: say[0], title: say[1], ...(say[2] ? { line: String(say[2]) } : {}) }) + '</div>';
  }
  function keyRowHtml(p, k) {
    const on = connected(p, k);
    const tail = on ? String(k[p.field] || '').slice(-4) : '';
    return kitRow({ title: p.name, meta: [p.what, tail ? 'key ending in ' + tail : '', p.free || ''].filter(Boolean).join(' · '), wrapMeta: true,
      status: on ? marker('ready', { word: 'Connected' }) : marker('off', { word: 'Not connected' }),
      action: { label: on ? 'Change' : 'Add key', attrs: { 'data-stg-change': 'key:' + p.id, 'aria-label': (on ? 'Change the ' : 'Add a ') + p.name + ' key' } } });
  }
  /** Only after Setup's door to the keys: the way back to Setup › Start (v4.24.1). */
  const backLine = () => (S().fromSetup ? '<p class="mdl-back">' + button({ kind: 'quiet', size: 'sm', label: '‹ Back to Setup', attrs: { 'data-stg-back-setup': '1', 'aria-label': 'Back to Setup' } }) + '</p>' : '');
  const errorLine = (e) => (e ? kitNotice({ tone: 'error', title: 'That did not work', line: String(e) }) + errorDetailHtml(e) : '');
  /** A saved key that did not start building is said, never swallowed. */
  function activationHtml() {
    const v = S().keysActivationNotice;
    return v ? kitNotice({ tone: 'attention', title: 'Your key was saved', line: 'Building goes on with the model shown above' + (v.kind === 'skipped' ? ': this key has no model that builds yet.' : '.') }) : '';
  }
  function fallbackHtml(fb) {
    if (!fb || !fb.usingModel) return '';
    return kitNotice({ tone: 'attention', title: 'Another model stands in',
      line: (fb.requestedModel || 'Your model') + ' does not answer, so ' + fb.usingModel + ' does its work. It costs ' + (fb.costTier === 'similar' ? 'the same or less.' : 'more, or its price is not known here.') + ' It goes back by itself when yours answers again. Check for updates in General.' });
  }
  function spendingHtml() {
    const s = S();
    if (s.aiHealthError) return errorLine(s.aiHealthError);
    const list = spendingChoices(s.aiHealth);
    if (!list.length) return '';
    const cfg = { id: 'stg-ceiling', ariaLabel: 'A search for duplicate pages stops before it costs more than', value: String(s.aiHealth.costCeilingTokens), disabled: !!s.aiHealthSaving, minWidth: 150,
      options: list.map((x) => ({ value: String(x.tokens), label: x.words })), onChange: (v) => saveCeiling(Number(v)) };
    h.listbox(cfg);
    const pairs = limitWords(s.aiHealth).find((w) => /pairs/.test(w));
    return '<div class="stg-card" id="stg-limits">' + kitRow({ title: 'Search for duplicate pages', meta: 'Stops before it costs more than this', control: renderListboxHtml(cfg) }) +
      (pairs ? kitRow({ title: pairs, meta: 'Set in an older version', action: { label: 'Back to normal', attrs: { 'data-stg-pairs': '1' } } }) : '') + '</div>' + errorLine(s.scanLimitsValidationError);
  }

  function html() {
    const s = S();
    if (s.keysError) return errorLine(s.keysError);
    if (!s.keys) return h.loader('Reading your keys and models…');
    const k = s.keys;
    const cross = h.crossBusy();
    const lock = h.windows() ? 'Keys stay in a file in your user folder on this computer, and go only to the provider you call.'
      : 'Keys stay in a file only you can read on this computer, and go only to the provider you call.';
    const group = (id, title, body) => '<section class="stg-ai-group stg-anchor" id="' + id + '" tabindex="-1" aria-label="' + title + '">' + (id === 'stg-keys' ? backLine() : '') + '<h2 class="stg-ai-h">' + title + '</h2>' + body + '</section>';
    const spending = spendingHtml();
    return h.crossBanner('wait for it to finish before changing keys or the model that builds your knowledge — it may be mid-call.') +
      errorLine(s.keysActionError) + fallbackHtml(k.fallback) +
      group('stg-model', 'Your models', modelsCardHtml(own)) +
      group('stg-keys', 'Your keys', activationHtml() + '<div class="stg-card" data-stg-providers>' +
        KEY_ROWS.map((p) => (s.stgKeyOpen === p.id || s.keysBusy === p.id ? keyOpenHtml(p, k, cross) : keyRowHtml(p, k))).join('') + '</div>' +
        '<p class="mdl-foot mdl-lock">' + icon('lock', { size: 14 }) + ' ' + esc(lock) + '</p>' + h.verifyHtml()) +
      (spending ? group('stg-spending', 'Spending', spending) : '');
  }

  // ── Readings ──────────────────────────────────────────────────────────────
  /** The two lines, read again when the keys, the build model or Ask's pick changed. */
  async function load(force) {
    const s = S();
    if (!s.keys) return;
    const key = JSON.stringify([s.keys.connected, s.keys.activeProvider, s.keys.activeModel, h.askPick()]);
    if (!force && own.key === key && !(own.failedAt && Date.now() - own.failedAt > 30000)) return;
    own.key = key;
    own.failedAt = 0;
    const seq = ++own.seq;
    const token = h.token();
    try { const d = await fetchModels({}); if (seq !== own.seq) return; own.data = d; own.error = ''; } catch (err) { if (seq !== own.seq) return; own.error = plainError(err); own.failedAt = Date.now(); }   // the key stays, or the repaint below asks again at once, for ever
    if (h.current(token)) h.paintIdle(token);
  }

  // ── Presses ───────────────────────────────────────────────────────────────
  async function send(path, body, fallback) {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw errorFromResponse(res, data, fallback);
    return data;
  }
  function openKey(id) {
    const s = S();
    s.stgKeyOpen = id; s.replacing = id; s.replaceValue = '';
    h.paint(h.token());
    const el = document.getElementById('replace-input-' + id);
    if (el) el.focus();
  }
  function closeKey(id) {
    const s = S();
    s.stgKeyOpen = null; s.replacing = null; s.replaceValue = '';
    if (s.keyTest) delete s.keyTest[id];
    s.stgFocusNext = '[data-stg-change="key:' + id + '"]';
  }
  /** One key action: busy, the call, the reading, and a refusal beside the keys. */
  async function keyAction(id, run) {
    const s = S(); const token = h.token();
    s.keysBusy = id; s.keysActionError = null; s.keysActivationNotice = null;
    h.paint(token);
    try {
      await run(s);
      h.keysChanged();
      if (!h.current(token)) return;
      s.keysBusy = null; closeKey(id);
      await h.loadKeys(token);
      s.stgFocusNext = '[data-stg-change="key:' + id + '"]'; // the two lines are read again and drawn: focus stays on this key's row
      await load(true);
    } catch (err) {
      if (!h.current(token)) return;
      s.keysBusy = null; s.keysActionError = plainError(err);
      h.paint(token);
    }
  }
  const saveKey = (p) => {
    const s = S();
    const input = document.getElementById('replace-input-' + p.id);
    const value = String((input ? input.value : s.replaceValue) || '').trim();
    s.replaceValue = value; // a refused save keeps what was pasted; a good one clears it (closeKey)
    if (!value) { if (input) input.focus(); return; }
    keyAction(p.id, async (st) => { const d = await send('/api/config/api-keys', { [p.field]: value }, 'Save failed.'); st.keysActivationNotice = d && Array.isArray(d.skippedActivation) && d.skippedActivation.length ? { kind: 'skipped' } : null; });
  };
  async function testKey(id) {
    const s = S(); const token = h.token();
    s.keyTestBusy = id; s.keyTest = { ...s.keyTest, [id]: null };
    h.paint(token);
    let out;
    try { const res = await fetch('/api/config/api-keys/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: id }) });
      const d = await res.json().catch(() => null);
      out = d && (res.ok || d.valid !== undefined) ? d : { valid: null, error: plainError(d, { status: res.status, fallback: 'The answer could not be read.' }) };
    } catch { out = { valid: null, error: 'The Curator’s own server did not answer.' }; }
    if (!h.current(token)) return;
    s.keyTestBusy = null; s.keyTest = { ...s.keyTest, [id]: out };
    h.paint(token);
  }
  async function saveCeiling(tokens, pairs) {
    const s = S(); const token = h.token();
    s.aiHealthSaving = true; s.scanLimitsValidationError = null;
    try { const d = await send('/api/health/ai-settings', { costCeilingTokens: tokens, semanticDupeMaxPairs: pairs || s.aiHealth.semanticDupeMaxPairs }, 'The limit could not be saved.'); if (h.current(token)) s.aiHealth = d; }
    catch (err) { if (h.current(token)) s.scanLimitsValidationError = plainError(err); }
    if (h.current(token)) { s.aiHealthSaving = false; h.paint(token); }
  }
  function choose(job, opener) {
    openModelChooser({ app: h.app, job, token: h.token(), returnFocusTo: opener,
      onPick: async (row) => {
        const token = h.token();
        try { showToast({ key: 'model-picked', tone: 'success', title: row.label + (job === 'ask' ? ' answers in Ask' : ' builds your wiki'), lines: [row.price + (job === 'ask' ? ' an answer' : ' an article')] }); } catch { /* no toast region */ }
        h.keysChanged();
        if (job === 'build') await h.loadKeys(token);
        await load(true);
      },
      onTry: (row) => { setTryOnce(row); h.app.navigate('chat'); } });
  }

  function wire(root) {
    const on = (sel, fn) => root.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => fn(el)));
    const by = (id) => KEY_ROWS.find((p) => p.id === id);
    on('[data-stg-change]', (el) => { const what = el.getAttribute('data-stg-change'); if (what.startsWith('key:')) openKey(what.slice(4)); else choose(what, el.id); }); // one kind of press on every row: Change
    on('[data-stg-back-setup]', () => h.backToSetup());
    on('[data-stg-suggest]', async (el) => {
      const [provider, model] = el.getAttribute('data-stg-suggest').split('|');
      const token = h.token(); el.disabled = true;
      try { await send('/api/config/api-keys/build-model', { provider, model }, 'The model could not be saved.'); h.keysChanged(); await h.loadKeys(token); await load(true); }
      catch (err) { if (h.current(token)) { S().keysActionError = plainError(err); h.paint(token); } }
    });
    on('[data-mdl-agree], [data-mdl-tested], [data-mdl-keep]', async (el) => {
      const token = h.token();
      try { const how = await pressModelNotice(el); if (how !== 'keep') { h.keysChanged(); await h.loadKeys(token); } await load(true); }
      catch (err) { if (h.current(token)) { S().keysActionError = plainError(err); h.paint(token); } }
    });
    on('[data-cancel-replace]', (el) => { closeKey(el.getAttribute('data-cancel-replace')); h.paint(h.token()); });
    on('[data-save-key]', (el) => saveKey(by(el.getAttribute('data-save-key'))));
    on('[data-disconnect]', (el) => { const id = el.getAttribute('data-disconnect'); keyAction(id, () => send('/api/config/api-keys/disconnect', { provider: id }, 'Disconnect failed.')); });
    on('[data-test-key]', (el) => testKey(el.getAttribute('data-test-key')));
    on('[data-stg-pairs]', () => { const a = S().aiHealth; saveCeiling(a.costCeilingTokens, a.defaults.semanticDupeMaxPairs); });
    const open = S().stgKeyOpen;
    const input = open && root.querySelector('#replace-input-' + open);
    if (input) {
      input.value = S().replaceValue || '';
      input.addEventListener('input', () => { S().replaceValue = input.value; });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveKey(by(open)); } });
    }
    load().catch(() => {});
  }
  const offTest = onModelTest(() => { if (S().section === 'providers' && h.current(h.token())) h.paintIdle(h.token()); });
  const offPro = onProChange(() => { if (S().section === 'providers' && h.current(h.token())) h.paintIdle(h.token()); }); // the technical names
  return { html, wire, load, reading: own, stop: () => { offTest(); if (typeof offPro === 'function') offPro(); } };
}
