/**
 * views/projects/read-wire.js — WHAT THEY READ, live (v4.13.0, package P4).
 *
 *   mountWhatTheyRead(el, ctx) → { seed(host), open(kind), refresh(), destroy(), state() }
 *
 * The tiles of a project's page (What they know at the start) and every panel behind them, and
 * the reading figures' panel. The host (views/memory.js) owns the page and its reads; it hands
 * them in with seed() after each paint, so opening a project asks for nothing twice:
 *
 *   ctx = { domain, project, readonly?, token,
 *           openReader(payload, token) → epoch, isCurrentReader(epoch),
 *           isCurrentMount(token), showToast({key,tone,title,lines}),
 *           openPlan(tileId) — the plan's reader is the host's,
 *           onWrite?() — told after every write made here (the host re-reads the project) }
 *   seed({ read, ss, ssError, settings, receivedAt, plan, notices })
 *
 * What is written here is read again here at once; and while one of these panels is open, a
 * window that regains focus re-reads (at most once in 2 s). With no panel open the host's own
 * readings are enough, and nothing is asked.
 *
 * WRITES — all existing routes, nothing new on the server:
 *   brief            PATCH /api/memory/:d/projects/:p {brief}   (MAX_BRIEF_BYTES unchanged)
 *   a document       PUT   …/foundations/:slug {text, title?}; PATCH {atStart}
 *   add documents    POST  …/foundations/add-local | add-remote (shared/foundations-add.js)
 *   refresh          POST  …/foundations/refresh {}               (reads the mirrored ones again)
 *   fit to budget    POST  /api/reading-plan/:d/:p/suggest {arm:'free'} (proposes, never writes)
 *                    POST  …/session-start/preview {plan}           (the "if applied" figure)
 *                    then one PATCH {atStart} per change, on Apply
 *   brains           PATCH …/knowledge/domains {knowledgeDomains}
 *   budget           PATCH …/reading/budget {readingBudgetBytes}; PUT /api/config/context-window
 */

import { drawerContent } from '../../shared/drawer.js';
import { wireRows } from '../../shared/row.js';
import { wireTable } from '../../shared/table.js';
import { mountListbox, renderListboxHtml, closeAllListboxes } from '../../shared/listbox.js';
import { mountMdEditor } from '../../shared/md-editor.js';
import { composeDraftingAsk } from '../../shared/agent-instructions.js';
import {
  doorsFor, freshAddPanel, renderAddPanel, listUrl, buildAddCommit, readCommitResponse, outcomeToast,
  listBlockedReason, commitBlockedReason, countLine, budgetWarning, alreadyAdded, commitWord,
} from '../../shared/foundations-add.js';
import { sourcesOf, refreshOutcome } from '../../shared/foundations-sources.js';
import { pickFolder, failText, remoteRefusalText, slugForFilename, roleForBasename, MAX_FOUNDATION_BYTES, FOUNDATION_SLUG_RE } from '../../shared/foundations-init.js';
import { plainError } from '../../shared/net.js';
import { notice } from '../../shared/notice.js';
import { writeClipboard, markCopied } from '../../shared/copy.js';
// v4.13.0 integration: each drawer carries its explainer ⓘ (shared/explainers.js),
// as the old tab's sections did — the words come by key, never as free text.
import { infoTip } from '../../shared/button.js';
import {
  ownPartLine, pictureModel, tilesModel, docRowsModel, refreshModel, fitModel, fitFigure, addBrainModel, brainsOf, budgetOptions, docsOf,
  windowWord, sayTokens, measuredWords, BRIEF_LIMIT_BYTES, SHARE_LABEL, WINDOW_CHOICES, shareOptions,
  FOUNDATIONAL, BRAINS_ROW, ADD_A_DOCUMENT, ADD_A_BRAIN, ASK_AGENT_DRAFT,
} from './read-model.js';
import {
  tilesHtml, figuresBody, addBody, briefReadBody, editorBody, newDocFields, documentsBody, startPickerCfg,
  addDocumentBody, draftBody, brainsBody, addBrainBody, budgetBody,
} from './read-page.js';

const enc = encodeURIComponent;
const FOCUS_MIN_MS = 2000;
const BRIEF_TEMPLATE = (project) => '# ' + project + '\n\n## Brief\n\n## How I want you to work here\n\n## Read before you…\n\n## Firm decisions — do not re-litigate\n';

/** JSON fetch that never throws: { ok, status, data, error }. */
async function getJson(url, init) {
  let status = 0;
  try {
    const res = await fetch(url, init);
    status = res.status;
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    const ok = res.ok && !!data && data.ok !== false;
    return { ok, status, data, error: ok ? null : failText(data, status, 'The request did not succeed.') };
  } catch (err) {
    return { ok: false, status, data: null, error: plainError(err) };
  }
}
const send = (method, url, body) => getJson(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/**
 * EVERY WRITE RE-READS (N-14): the one door every mutating request of this
 * tab goes through. `after(reply)` (the re-read of the project and the
 * picture) runs after each write, refused or not — a refusal can still have
 * changed something, and a picture is never left older than the last press.
 * `defer: true` is for a batch (Fit them to the budget's Apply), which calls
 * `after` once itself at the end.
 */
export function makeWriter(sendFn, after) {
  return async function write(method, url, body, o) {
    const r = await sendFn(method, url, body);
    if (!(o && o.defer)) await after(r);
    return r;
  };
}

/** Re-read on focus? Only when visible, not under typing, and not within FOCUS_MIN_MS of the last read. */
export function shouldReread(o) {
  const x = o || {};
  if (x.visible === false || x.editing) return false;
  return !(Number.isFinite(x.last) && Number.isFinite(x.now) && x.now - x.last < FOCUS_MIN_MS);
}

export function mountWhatTheyRead(el, ctx) {
  const c = ctx || {};
  const domain = String(c.domain || '');
  const project = String(c.project || '');
  const base = '/api/memory/' + enc(domain) + '/' + enc(project);
  const doc = el.ownerDocument || document;
  const win = doc.defaultView;
  const live = () => typeof c.isCurrentMount !== 'function' || c.isCurrentMount(c.token);
  const toast = (o) => { if (typeof c.showToast === 'function') c.showToast(o); };

  const S = {
    read: null, readError: null,
    plan: null,              // the host's: { tasks, version } while one agent plans
    notices: [],             // the host's words for the figures' panel
    ss: null, ssError: null, receivedAt: null,
    settings: null,
    domains: [], readonlyDomains: [], stats: {},
    chosenWindow: null,
    selected: null,          // the row whose drawer is open
    drawer: null,            // { kind, ... } the drawer on screen
    destroyed: false,
  };
  let editor = null;
  let lastFocusRead = 0;
  let lastRead = 0;                 // when the project was last read, here or by the host
  /** The measured age counts on only while the figures are on screen. */
  let tick = 0;
  const stopTick = () => { if (tick) { doc.defaultView.clearInterval(tick); tick = 0; } };

  const readonly = () => !!c.readonly || !!(S.read && S.read.readonly);

  // ── READS ────────────────────────────────────────────────────────────────
  async function loadRead() {
    const r = await getJson(base);
    if (S.destroyed) return;
    lastRead = Date.now();
    if (r.ok) { S.read = r.data; S.readError = null; } else S.readError = r.error;
  }
  async function loadPicture() {
    const r = await getJson(base + '/session-start');
    if (S.destroyed) return;
    if (r.ok) { S.ss = r.data; S.ssError = null; S.receivedAt = Date.now(); } else S.ssError = r.error;
  }
  async function loadDomains() {
    const r = await getJson('/api/domains');
    if (S.destroyed || !r.ok) return;
    S.domains = Array.isArray(r.data.domains) ? r.data.domains.filter((d) => typeof d === 'string') : [];
    S.readonlyDomains = Array.isArray(r.data.readonlyDomains) ? r.data.readonlyDomains : [];
  }
  async function loadStats(list) {
    const want = [...new Set(list)].filter((d) => d && !S.stats[d]);
    await Promise.all(want.map(async (d) => {
      const r = await getJson('/api/domains/' + enc(d) + '/stats');
      if (!S.destroyed && r.data && r.data.slug === d) S.stats[d] = r.data;
    }));
  }
  /** Re-read the project and the picture (after a write; on focus while a panel is open). */
  async function reread() {
    await Promise.all([loadRead(), loadPicture()]);
    if (S.destroyed || !live()) return;
    await loadStats(brainsOf(S.read, S).map((b) => b.slug));
    if (S.destroyed || !live()) return;
    paint();
    repaintDrawer();
  }
  async function afterWrite() {
    if (typeof c.onWrite === 'function') { try { c.onWrite(); } catch { /* the host's own business */ } }
    await reread();
  }
  const write = makeWriter(send, () => afterWrite());

  // ── THE TILES ────────────────────────────────────────────────────────────
  const tiles = () => tilesModel({ read: S.read || {}, plan: S.plan, stats: S.stats, readonlyDomains: S.readonlyDomains, selected: S.selected, readonly: readonly() });
  const picture = () => pictureModel({ ss: S.ss, settings: S.settings, chosen: S.chosenWindow, receivedAt: S.receivedAt, now: Date.now() });
  let drawn = '';
  function paint() {
    if (S.destroyed) return;
    const html = S.read ? tilesHtml(tiles()) : S.readError ? notice({ tone: 'error', title: 'Could not read this project.', line: S.readError }) : '<div class="rd-skel" aria-busy="true"></div>';
    if (html === drawn) return;                       // an unchanged reading moves nothing
    const had = doc.activeElement && el.contains(doc.activeElement) ? doc.activeElement.id : null;
    drawn = html;
    el.innerHTML = html;
    if (had) { const back = doc.getElementById(had); if (back && el.contains(back)) try { back.focus({ preventScroll: true }); } catch { /* fine */ } }
  }
  function select(id) { S.selected = id; paint(); }
  const onPageClick = (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-rd-tile]') : null;
    if (!b || !el.contains(b)) return;
    const id = b.getAttribute('data-rd-tile');
    if (id === 'brief') openBrief({});
    else if (id === 'plan') { if (typeof c.openPlan === 'function') c.openPlan('rd-row-plan'); }
    else if (id === 'documents') openDocuments();
    else if (id === 'brains') openBrains();
    else if (id === 'add') openAdd();
  };
  el.addEventListener('click', onPageClick);

  // ── THE DRAWER ───────────────────────────────────────────────────────────
  const scrim = () => doc.querySelector('#reader-root .reader-scrim:not(.reader-closing)');
  function show(payload, kind, extra) {
    if (S.destroyed || !live()) return;
    // A panel that opens shows what is stored NOW (another window or an agent may have written it): one re-read, after it is drawn.
    const first = !S.drawer && S.read && Date.now() - lastRead > FOCUS_MIN_MS;
    const p = { ...payload, afterDismiss: () => { onDrawerGone(); return false; } };
    if (editor) { editor.destroy(); editor = null; }
    S.drawer = { kind, ...(extra || {}) };
    c.openReader(p, c.token);
    wireDrawer();
    if (first) reread();
  }
  function onDrawerGone() {
    stopTick();
    S.outcome = null;
    if (editor) { editor.destroy(); editor = null; }
    S.drawer = null;
    S.selected = null;
    if (!S.destroyed) paint();
  }
  /** A drawer for the row `row`, kept selected while it is open. */
  function drawer(rowId, o) {
    if (rowId !== S.selected) select(rowId);
    // An OUTCOME is said in the drawer's own state line (never a toast that
    // would sit over its footer), until the next press in the drawer.
    const out = S.outcome ? { marker: { kind: S.outcome.kind }, line: S.outcome.line } : {};
    return drawerContent({ brain: 'agents', returnFocusTo: rowId ? 'rd-row-' + rowId : undefined, ...o, ...out });
  }
  function said(kind, line) { S.outcome = { kind, line }; }
  function repaintDrawer() {
    const d = S.drawer;
    if (!d || !scrim()) return;
    if (d.kind === 'documents') openDocuments(true);
    else if (d.kind === 'brains') openBrains();
    else if (d.kind === 'brain-add') openAddBrain();
    else if (d.kind === 'brief' && !editor) openBrief({});
    else if (d.kind === 'figures') openFigures();
  }

  // How much they read ────────────────────────────────────────────────────
  function openFigures() {
    if (S.selected) select(null);
    show(drawerContent({ brain: 'agents', kicker: 'reading', title: 'How much they read', returnFocusTo: 'prj-open-reading', infoHtml: infoTip({ id: 'rd-start-info', key: 'context.session-start' }),
      line: 'What an agent harness is handed when it starts work on ' + project + '.',
      body: figuresBody(picture(), { error: S.ssError, notices: S.notices, quiet: ownPartLine(S.ss) }) }), 'figures');
    if (!tick) tick = win.setInterval(() => { const m = doc.querySelector('#reader-root [data-rd-measured]'); if (m && S.receivedAt && !doc.hidden) m.textContent = measuredWords(S.receivedAt, Date.now()); }, 20000);
    if (!S.ss && !S.ssError) loadPicture().then(() => { if (S.drawer && S.drawer.kind === 'figures') openFigures(); });
  }

  // Add: a document or a brain ───────────────────────────────────────────
  function openAdd() {
    show(drawer('add', { kicker: 'what they know', title: 'Add', line: 'What an agent harness should know on ' + project + '.', body: addBody() }), 'add');
  }

  // Brief ────────────────────────────────────────────────────────────────
  function briefText() { return S.read && S.read.brief && S.read.brief.present ? String(S.read.brief.text || '') : ''; }
  function openBrief(o) {
    const text = briefText();
    const ro = readonly();
    if (o.edit && !ro) return openBriefEditor({ text: text || BRIEF_TEMPLATE(project), loaded: text || BRIEF_TEMPLATE(project) });
    show(drawer('brief', {
      kicker: 'brief', title: 'Brief',
      line: 'Every agent harness reads it first, each time it starts work on ' + project + '.',
      body: briefReadBody(text),
      footer: { end: ro ? [] : [{ kind: 'primary', label: text ? 'Edit' : 'Write the brief', attrs: { 'data-rd-dr': 'brief-edit' } }] },
    }), 'brief');
  }
  function openBriefEditor(o) {
    if (S.read && S.read.brief && S.read.brief.truncated) {
      toast({ key: 'rd-brief-trunc', tone: 'neutral', title: 'This brief is too long to edit here', lines: ['Only part of it could be read, so saving would lose the rest.'] });
      return;
    }
    const mode = o.mode || 'write';
    show(drawer('brief', {
      kicker: 'brief', title: 'Edit the brief',
      line: 'Every agent harness reads it first, each time it starts work on ' + project + '.',
      body: editorBody({ id: 'rd-ed', text: o.text, mode, error: o.error, dirty: o.text !== o.loaded }),
      footer: { end: [{ kind: 'quiet', label: 'Cancel', attrs: { 'data-drawer-close': '1', 'data-rd-dr': 'cancel' } },
        { kind: 'primary', label: 'Save brief', attrs: { 'data-rd-dr': 'save' } }] },
    }), 'brief', { editing: true });
    editor = mountMdEditor(scrim() || doc, {
      id: 'rd-ed', loaded: o.loaded, limitBytes: BRIEF_LIMIT_BYTES, what: 'the brief’s limit', noun: 'This brief',
      onSave: saveBrief,
      onSaveKey: () => saveFromEditor(),
      onDiscard: () => openBrief({}),
    });
    const ta = doc.getElementById('rd-ed-text');
    if (ta) { try { ta.focus({ preventScroll: true }); } catch { ta.focus(); } }
  }
  async function saveBrief(text) {
    const r = await write('PATCH', '/api/memory/' + enc(domain) + '/projects/' + enc(project), { brief: text });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, text };
  }
  async function saveFromEditor() {
    if (!editor) return;
    const kind = S.drawer && S.drawer.kind;
    const saveBtn = scrim() && scrim().querySelector('[data-rd-dr="save"]');
    if (saveBtn) { saveBtn.disabled = true; const s = saveBtn.querySelector('span'); if (s) s.textContent = 'Saving…'; }
    const out = await editor.save();
    if (S.destroyed) return;
    if (saveBtn && saveBtn.isConnected) { saveBtn.disabled = false; const s = saveBtn.querySelector('span'); if (s) s.textContent = kind === 'doc-edit' ? 'Save document' : 'Save brief'; }
    if (out && out.ok) {
      if (kind === 'brief') {
        said('ready', 'Brief saved. Every agent harness reads it the next time it starts work here.');
        openBrief({});
      } else if (kind === 'doc-edit') {
        const slug = S.drawer.slug;
        said('ready', 'Document saved.');
        openDocument(slug);
      }
    } else if (out && out.error) {
      const ed = scrim() && scrim().querySelector('.md-ed');
      if (ed) {
        let box = doc.getElementById('rd-ed-error');
        if (!box) { box = doc.createElement('div'); box.className = 'md-ed-error'; box.id = 'rd-ed-error'; ed.appendChild(box); }
        box.innerHTML = notice({ tone: 'error', title: 'Not saved.', line: String(out.error), ok: { matter: 'not-done', done: () => {} } });
      }
    }
  }

  // Foundational documents ────────────────────────────────────────────────
  function docState() { return S.drawer && S.drawer.kind === 'documents' ? S.drawer : {}; }
  function openDocuments(keep) {
    const prev = keep ? docState() : {};
    const rows = docRowsModel(S.read, { now: Date.now() });
    const st = { fit: prev.fit || null, fitBusy: false, fitError: prev.fitError || null, applyBusy: false, applyError: prev.applyError || null, busySlug: null,
      refreshBusy: !!prev.refreshBusy, refreshFailed: prev.refreshFailed || null };
    const f = S.read && S.read.foundations;
    show(drawer('documents', {
      kicker: 'foundations', title: FOUNDATIONAL,
      infoHtml: infoTip({ id: 'rd-docs-info', key: 'context.documents' }),
      line: rows.length ? rows.length + (rows.length === 1 ? ' document' : ' documents') + ' · Always read ones are counted in the picture; the rest are read only when an agent asks' : 'None yet',
      body: documentsBody({ rows, refresh: refreshModel(S.read, { now: Date.now() }), readonly: readonly(), ...st,
        // OK on one of its cards: the panel's own memory of that press goes (st is what the next drawing starts from).
        forget: (k, line) => { const c = docState(); c[k] = line && Array.isArray(c[k]) && c[k].length > 1 ? c[k].filter((x) => x !== line) : null; }, manifestError: f && f.manifestError ? String(f.manifestError.message || f.manifestError) : null }),
      footer: { end: readonly() ? [] : [{ kind: 'secondary', label: ADD_A_DOCUMENT, attrs: { 'data-rd-dr': 'doc-add' } }] },
    }), 'documents', st);
    for (const d of rows) {
      const cfg = startPickerCfg(d, false);
      mountListbox({ ...cfg, onChange: (v) => setStart(d.slug, v) });
    }
  }
  async function setStart(slug, atStart) {
    const r = await write('PATCH', base + '/foundations/' + enc(slug), { atStart });
    if (!r.ok) { said('error', 'Not changed: ' + r.error); openDocuments(true); }
  }
  /** Read every mirrored document again from its source. A source that fails is left as it was, and is named. */
  async function refreshMirrors() {
    if (docState().refreshBusy) return;
    docState().refreshBusy = true; docState().refreshFailed = null;
    openDocuments(true);
    const r = await write('POST', base + '/foundations/refresh', {}, { defer: true });
    const out = r.ok ? refreshOutcome(r.data, sourcesOf(S.read && S.read.foundations)) : { said: [], failed: [r.error] };
    // The panel was closed meanwhile: the outcome is said where the person is now.
    if (S.destroyed || !docState().kind) {
      toast(out.failed.length ? { key: 'rd-refresh', tone: 'attention', title: 'Not refreshed', lines: out.failed.map(String).concat(out.said.length ? ['Refreshed: ' + out.said.join(', ') + '.'] : []) }
        : { key: 'rd-refresh', tone: 'success', title: 'The documents are refreshed', lines: out.said.length ? [out.said.join(', ') + '.'] : [] });
    }
    if (S.destroyed) return;
    if (docState().kind) {
      docState().refreshBusy = false;
      docState().refreshFailed = out.failed.length ? out.failed : null;
      if (out.said.length) said('ready', 'Refreshed: ' + out.said.join(', ') + '.');
    }
    await afterWrite();
    // The button waited, so the browser let go of the focus: it goes back to it.
    const again = doc.getElementById('rd-refresh');
    if (again && docState().kind && (!doc.activeElement || doc.activeElement === doc.body)) again.focus({ preventScroll: true });
  }
  async function fitPropose() {
    const st = docState();
    st.fitBusy = true; st.fitError = null;
    const b = scrim() && scrim().querySelector('#rd-fit');
    if (b) { b.disabled = true; const s = b.querySelector('span'); if (s) s.textContent = 'Proposing…'; }
    const r = await send('POST', '/api/reading-plan/' + enc(domain) + '/' + enc(project) + '/suggest', { arm: 'free' });
    // The answer belongs to the documents drawer, whichever repaint of it is on screen now.
    if (S.destroyed || !docState().kind) return;
    if (!r.ok) { docState().fitError = r.error; return openDocuments(true); }
    const fm = fitModel(r.data);
    if (fm.count) {
      const plan = {};
      for (const ch of fm.changes) plan[ch.slug] = ch.atStart;
      const pv = await send('POST', base + '/session-start/preview', { plan });
      if (S.destroyed || !docState().kind) return;
      if (pv.ok) fm.figure = fitFigure(S.ss, pv.data);
    }
    docState().fit = fm;
    openDocuments(true);
  }
  async function fitApply() {
    const st = docState();
    if (!st.fit || !st.fit.count) return;
    const errs = [];
    const b = scrim() && scrim().querySelector('#rd-fit-apply');
    if (b) { b.disabled = true; const s = b.querySelector('span'); if (s) s.textContent = 'Applying…'; }
    for (const ch of st.fit.changes) {
      const r = await write('PATCH', base + '/foundations/' + enc(ch.slug), { atStart: ch.atStart }, { defer: true });
      if (!r.ok) errs.push(ch.slug + ': ' + r.error);
      if (S.destroyed) return;
    }
    const n = st.fit.count - errs.length;
    const cur = docState();
    cur.fit = null;
    cur.applyError = errs.length ? errs.join(' · ') : null;
    if (n > 0) said('ready', n + (n === 1 ? ' document changed' : ' documents changed') + '. The picture is measured again.');
    await afterWrite();
    if (S.drawer && S.drawer.kind === 'documents') openDocuments(true);
  }
  function openDocument(slug) {
    const d = docsOf(S.read).find((x) => x.slug === slug);
    if (!d) return;
    const editable = !readonly() && (!d.source || !d.source.kind || d.source.kind === 'curator');
    show(drawer('documents', { kicker: 'foundational document', title: d.title || slug, body: '<div class="rd-skel" aria-busy="true"></div><div class="rd-skel rd-skel-2"></div>' }), 'doc', { slug });
    getJson(base + '/foundations/' + enc(slug)).then((r) => {
      if (S.destroyed || !S.drawer || S.drawer.slug !== slug || S.drawer.kind !== 'doc') return;
      show(drawer('documents', {
        kicker: 'foundational document', title: d.title || slug,
        line: (d.source && d.source.kind && d.source.kind !== 'curator') ? 'Mirrored — edit it where it comes from' : 'Written here',
        body: r.ok ? briefReadBody(String(r.data.text || '')) : notice({ tone: 'error', title: 'This document could not be read.', line: String(r.error) }),
        footer: { end: [{ kind: 'secondary', label: 'Back to the list', attrs: { 'data-rd-dr': 'documents' } }]
          .concat(editable && r.ok ? [{ kind: 'primary', label: 'Edit', attrs: { 'data-rd-dr': 'doc-edit', 'data-rd-slug': slug } }] : []) },
      }), 'doc', { slug });
    });
  }
  async function openDocEditor(slug, isNew) {
    let text = '';
    if (!isNew) {
      const r = await getJson(base + '/foundations/' + enc(slug) + '?raw=1');
      if (S.destroyed) return;
      if (!r.ok) { toast({ key: 'rd-doc-read', tone: 'error', title: 'That document could not be read', lines: [r.error] }); return; }
      text = String(r.data.text || '');
    }
    const d = docsOf(S.read).find((x) => x.slug === slug);
    show(drawer('documents', {
      kicker: 'foundational document', title: isNew ? 'Write a document' : 'Edit ' + ((d && d.title) || slug),
      line: isNew ? 'A new foundational document for every agent harness on ' + project + '.' : 'Saving replaces the whole document.',
      body: (isNew ? newDocFields({}) : '') + editorBody({ id: 'rd-ed', text, limitBytes: MAX_FOUNDATION_BYTES, what: 'a document’s limit', noun: 'This document', label: 'The document (Markdown)' }),
      footer: { end: [{ kind: 'quiet', label: 'Cancel', attrs: { 'data-drawer-close': '1', 'data-rd-dr': 'cancel' } },
        { kind: 'primary', label: 'Save document', attrs: { 'data-rd-dr': 'save' } }] },
    }), 'doc-edit', { slug, isNew: !!isNew });
    editor = mountMdEditor(scrim() || doc, {
      id: 'rd-ed', loaded: text, limitBytes: MAX_FOUNDATION_BYTES, what: 'a document’s limit', noun: 'This document',
      onSave: (t) => saveDoc(t),
      onSaveKey: () => saveFromEditor(),
      onDiscard: () => (isNew ? openAddDocument() : openDocument(slug)),
    });
    const first = doc.getElementById(isNew ? 'rd-new-title' : 'rd-ed-text');
    if (first) first.focus();
  }
  async function saveDoc(text) {
    const d = S.drawer || {};
    let slug = d.slug;
    let title;
    if (d.isNew) {
      const ti = doc.getElementById('rd-new-title');
      title = ti ? ti.value.trim() : '';
      if (!title) return { ok: false, error: 'Give the document a title first.' };
      slug = slugForFilename(title + '.md');
      if (!slug || !FOUNDATION_SLUG_RE.test(slug)) return { ok: false, error: 'That title cannot be a document name. Use letters and digits.' };
      if (docsOf(S.read).some((x) => x.slug === slug)) return { ok: false, error: 'A document named ' + slug + ' already exists. Choose another title.' };
      S.drawer.slug = slug;
    }
    const body = { text };
    if (title) { body.title = title; const role = roleForBasename(slug); if (role) body.role = role; }
    const r = await write('PUT', base + '/foundations/' + enc(slug), body);
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, text };
  }

  // Add a document (the one door → the choice) ──────────────────────────────
  function openAddDocument() {
    show(drawer('documents', {
      kicker: 'foundations', title: 'Add a document',
      line: 'Choose where it comes from.',
      body: addDocumentBody(),
      footer: { end: [{ kind: 'secondary', label: 'Back to the list', attrs: { 'data-rd-dr': 'documents' } }] },
    }), 'doc-add');
  }
  function facts() {
    const f = (S.read && S.read.foundations) || {};
    return { bytes: Number.isFinite(f.totalBytes) ? f.totalBytes : 0, count: docsOf(S.read).length,
      budgetBytes: Number.isInteger(f.budgetBytes) ? f.budgetBytes : undefined, manifestError: f.manifestError || null };
  }
  function openAddFrom(door) {
    const fx = facts();
    const doors = doorsFor(fx, { readonly: readonly() });
    if (!doors[door] || !doors[door].available) {
      toast({ key: 'rd-door', tone: 'neutral', title: 'Not available for this project', lines: [doors[door] ? doors[door].why : ''] });
      return;
    }
    const rec = Object.assign(freshAddPanel(door, doors[door], fx), { domain, project });
    S.addRec = rec;
    paintAdd();
  }
  function paintAdd() {
    const rec = S.addRec;
    if (!rec) return;
    const fx = facts();
    const doors = doorsFor(fx, { readonly: readonly() });
    const keepScroll = (doc.getElementById('fadd-cands') || {}).scrollTop || 0;
    show(drawer('documents', {
      kicker: 'foundations', title: rec.door === 'github' ? 'From GitHub' : 'From this computer',
      body: renderAddPanel(rec, fx, doors[rec.door]).replace(/<button type="button" class="btn btn-ghost btn-xs" id="fadd-cancel"[^>]*>Cancel<\/button>/, ''),
      footer: { end: [{ kind: 'secondary', label: 'Back', attrs: { 'data-rd-dr': 'doc-add' } }] },
    }), 'doc-from', { door: rec.door });
    const cands = doc.getElementById('fadd-cands');
    if (cands) cands.scrollTop = keepScroll;
    wireAdd(rec);
  }
  function wireAdd(rec) {
    const $ = (id) => doc.getElementById(id);
    const fx = facts();
    const patch = () => {
      const blocked = Array.isArray(rec.candidates) ? commitBlockedReason(rec, fx) : listBlockedReason(rec);
      const go = $('fadd-go'); if (go) { go.disabled = rec.busy || !!blocked; go.textContent = commitWord(rec, fx); }
      const list = $('fadd-list'); if (list) list.disabled = rec.busy || rec.scanning || !!listBlockedReason(rec);
      const why = $('fadd-why'); if (why) { const s = why.querySelector('span'); if (s) s.textContent = blocked || ''; why.hidden = !blocked; }
      const n = $('fadd-count'); if (n && Array.isArray(rec.candidates)) n.textContent = countLine(rec, fx);
      const bw = $('fadd-budget'); if (bw) { const w = budgetWarning(rec, fx); const s = bw.querySelector('span'); if (s) s.textContent = w; bw.hidden = !w; }
      const all = $('fadd-all');
      if (all && Array.isArray(rec.candidates)) { const done = alreadyAdded(rec, fx); const sel = rec.candidates.filter((x) => x && !x.tooLarge && !done.has(x.path)); all.checked = sel.length > 0 && sel.every((x) => rec.picks[x.path] === true); }
    };
    const text = (id, field) => { const i = $(id); if (!i) return; i.addEventListener('input', () => { rec[field] = i.value; patch(); }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !listBlockedReason(rec)) listAdd(rec); }); };
    text('fadd-root', 'root'); text('fadd-remote', 'remote'); text('fadd-ref', 'ref'); text('fadd-path', 'path');
    const sc = scrim();
    if (!sc) return;
    sc.querySelectorAll('[data-fadd-mode]').forEach((r) => r.addEventListener('change', () => {
      const m = r.getAttribute('data-fadd-mode') === 'mirror' ? 'mirror' : 'copy';
      rec.modeChosen = true;
      if (rec.mode === m) return;
      rec.mode = m;
      if (Array.isArray(rec.candidates) && !listBlockedReason(rec)) listAdd(rec); else paintAdd();
    }));
    const pick = $('fadd-pick');
    if (pick) pick.addEventListener('click', async () => {
      rec.picking = true; rec.pickError = null; paintAdd();
      const got = await pickFolder();
      if (S.addRec !== rec) return;
      rec.picking = false;
      if (got.ok) { rec.root = got.path; paintAdd(); listAdd(rec); return; }
      if (got.reason === 'no-dialog') rec.pickUnavailable = got.message || 'There is no folder picker here — type the folder’s full path instead.';
      else if (got.reason !== 'cancelled') rec.pickError = 'The folder picker failed: ' + (got.message || 'no answer');
      paintAdd();
    });
    const list = $('fadd-list'); if (list) list.addEventListener('click', () => listAdd(rec));
    sc.querySelectorAll('[data-fadd-pick]').forEach((cb) => cb.addEventListener('change', () => {
      const p = cb.getAttribute('data-fadd-pick');
      if (cb.checked) rec.picks[p] = true; else delete rec.picks[p];
      patch();
    }));
    const all = $('fadd-all');
    if (all) all.addEventListener('change', () => {
      const done = alreadyAdded(rec, fx);
      for (const x of rec.candidates || []) { if (!x || x.tooLarge || done.has(x.path)) continue; if (all.checked) rec.picks[x.path] = true; else delete rec.picks[x.path]; }
      sc.querySelectorAll('[data-fadd-pick]').forEach((cb) => { cb.checked = rec.picks[cb.getAttribute('data-fadd-pick')] === true; });
      patch();
    });
    const go = $('fadd-go'); if (go) go.addEventListener('click', () => commitAddRec(rec));
  }
  async function listAdd(rec) {
    if (rec.scanning || rec.busy) return;
    if (listBlockedReason(rec)) return paintAdd();
    rec.scanning = true; rec.scanError = null; rec.error = null; rec.refused = [];
    paintAdd();
    const r = await getJson(listUrl(rec));
    if (S.addRec !== rec || S.destroyed) return;
    rec.scanning = false;
    if (!r.ok) {
      rec.scanCode = r.data && typeof r.data.reason === 'string' ? r.data.reason : null;
      rec.scanError = (rec.door === 'github' ? remoteRefusalText(rec.scanCode, rec) : null) || r.error; rec.candidates = null;
    } else {
      const before = rec.picks || {};
      rec.candidates = Array.isArray(r.data.candidates) ? r.data.candidates : [];
      rec.truncated = r.data.truncated === true;
      rec.listedRoot = typeof r.data.root === 'string' ? r.data.root : null;
      rec.picks = {};
      for (const x of rec.candidates) if (x && before[x.path] === true) rec.picks[x.path] = true;
      if (rec.door === 'local') {
        rec.inGitCheckout = r.data.inGitCheckout === true;
        const want = rec.inGitCheckout ? 'mirror' : 'copy';
        if (!rec.modeChosen && rec.mode !== want) { rec.mode = want; return listAdd(rec); }
      }
    }
    paintAdd();
  }
  async function commitAddRec(rec) {
    const fx = facts();
    if (rec.busy || commitBlockedReason(rec, fx)) return;
    const req = buildAddCommit(rec, fx, domain, project);
    rec.busy = true; rec.error = null; rec.refused = [];
    paintAdd();
    const r = await write('POST', req.url, req.body);
    if (S.addRec !== rec || S.destroyed) return;
    const out = readCommitResponse(r.status, r.data, rec);
    rec.busy = false; rec.refused = out.refused;
    if (!out.ok) rec.error = out.error;
    if (out.added.length || out.refreshed.length) {
      const t = outcomeToast(rec, out);
      said('ready', [t.title].concat(t.lines || []).join('. ') + '.');
      if (!out.refused.length && out.ok) { S.addRec = null; return openDocuments(); }
      rec.candidates = null; rec.picks = {};
    }
    paintAdd();
  }
  function openDraft() {
    const skeletons = docsOf(S.read).filter((d) => d.skeleton === true).map((d) => ({ slug: d.slug, role: d.role, title: d.title }));
    const text = composeDraftingAsk({ domain, project, documents: skeletons });
    show(drawer('documents', {
      kicker: 'foundations', title: ASK_AGENT_DRAFT,
      infoHtml: infoTip({ id: 'rd-draft-info', key: 'context.drafting-request' }),
      body: draftBody({ text }),
      footer: { end: [{ kind: 'secondary', label: 'Back', attrs: { 'data-rd-dr': 'doc-add' } }, { kind: 'primary', label: 'Copy the request', attrs: { 'data-rd-dr': 'draft-copy' } }] },
    }), 'doc-draft', { text });
  }
  async function copyDraft() {
    const t = S.drawer && S.drawer.text;
    if (!t) return;
    // D10: the helper answers on the pressed control; the page says what to do next.
    const copied = await writeClipboard(t);
    if (copied) said('ready', 'Copied. Paste it into your agent harness; The Curator sent nothing.');
    else said('error', 'Could not copy. Select the request and copy it yourself.');
    openDraft();
    // The drawer repainted: answer on the Copy button now on screen.
    try { const b = doc.querySelector('[data-rd-dr="draft-copy"]'); if (b) markCopied(b, copied); } catch { /* nothing to answer on */ }
  }

  // Your brain and Team’s brain ────────────────────────────────────────────
  function openBrains(o = {}) {
    const brains = brainsOf(S.read, S);
    show(drawer('brains', {
      kicker: 'brains', title: BRAINS_ROW,
      infoHtml: infoTip({ id: 'rd-brains-info', key: 'context.knowledge' }),
      line: brains.length + (brains.length === 1 ? ' brain' : ' brains') + ' searched when needed',
      body: brainsBody({ brains, readonly: readonly(), busy: o.busy, error: o.error, defaulted: !!(S.read && S.read.knowledgeDomainsDefaulted) }),
      footer: { end: readonly() ? [] : [{ kind: 'secondary', label: ADD_A_BRAIN, attrs: { 'data-rd-dr': 'brain-add' } }] },
    }), 'brains');
  }
  async function openAddBrain(o = {}) {
    if (!S.domains.length) await loadDomains();
    await loadStats(S.domains);
    if (S.destroyed) return;
    const m = addBrainModel({ read: S.read, domains: S.domains, readonlyDomains: S.readonlyDomains, stats: S.stats });
    show(drawer('brains', {
      kicker: 'brains', title: 'Add a brain',
      line: 'An agent harness on ' + project + ' may then search it when a task needs it.',
      body: addBrainBody({ ...m, busy: o.busy, error: o.error, readonly: readonly() }),
      footer: { end: [{ kind: 'secondary', label: 'Back', attrs: { 'data-rd-dr': 'brains' } }] },
    }), 'brain-add');
  }
  async function setBrains(list, kind, slug) {
    const r = await write('PATCH', base + '/knowledge/domains', { knowledgeDomains: list });
    if (!r.ok) return kind === 'add' || kind === 'remove-add' ? openAddBrain({ error: r.error }) : openBrains({ error: r.error });
    said('ready', kind === 'add' ? 'Added. An agent harness may now search it when a task needs it.' : 'Removed.');
    if (slug && kind === 'add') openBrains();
    else if (kind === 'remove-add') openAddBrain();
  }

  // Change window or budget… ─────────────────────────────────────────────
  function openBudget() {
    if (S.selected) select(null);
    const owner = S.read && Number.isInteger(S.read.readingBudgetBytes) ? S.read.readingBudgetBytes : null;
    const bo = budgetOptions(S.ss, owner);
    const winNow = S.settings && Number.isInteger(S.settings.contextWindowTokens) ? S.settings.contextWindowTokens : 200000;
    const winSet = !!(S.settings && S.settings.contextWindowSet);
    const choices = [...new Set(WINDOW_CHOICES.concat([winNow]))].sort((a, b) => a - b);
    const share = S.settings && Number.isInteger(S.settings.harnessEstimateTokens) ? S.settings.harnessEstimateTokens : null;
    const ro = readonly();
    const winCfg = { id: 'rd-win-lb', value: winSet ? String(winNow) : null, triggerText: windowWord(winNow) + (winSet ? '' : ' · default'),
      ariaLabel: 'Context window: ' + windowWord(winNow), minWidth: 220,
      options: choices.map((t) => ({ value: String(t), label: windowWord(t) })), onChange: (v) => putSetting({ contextWindowTokens: Number(v) }) };
    const budCfg = { id: 'rd-bud-lb', value: bo.value, triggerText: bo.trigger, ariaLabel: 'Reading budget: ' + bo.trigger, minWidth: 300, disabled: ro || !bo.options.length,
      options: bo.options.map((x) => ({ value: x.value, label: x.label })), onChange: (v) => { const p = bo.options.find((x) => x.value === v); if (p) setBudget(p.bytes); } };
    const shareCfg = { id: 'rd-share-lb', value: share === null ? 'none' : String(share), triggerText: share === null ? 'Not set' : sayTokens(share) + ' · your estimate',
      ariaLabel: SHARE_LABEL + ': ' + (share === null ? 'not set' : sayTokens(share)), minWidth: 260,
      options: shareOptions(share),
      onChange: (v) => putSetting({ harnessEstimateTokens: v === 'none' ? null : Number(v) }) };
    // Esc gives focus back to the link that opens it (never body; integration, e2e-projects R7j).
    show(drawerContent({ brain: 'agents', kicker: 'reading', title: 'Change window or budget', returnFocusTo: 'prj-open-reading', infoHtml: infoTip({ id: 'rd-budget-info', key: 'projects.budget' }),
      line: 'They change the picture; only the reading budget changes what an agent harness reads.',
      body: budgetBody({ notices: S.budgetNotice ? [S.budgetNotice] : [], windowHtml: renderListboxHtml(winCfg), budgetHtml: ro ? bo.trigger : renderListboxHtml(budCfg), shareHtml: renderListboxHtml(shareCfg), shareLabel: SHARE_LABEL }),
      footer: { end: [{ kind: 'secondary', label: 'Back', attrs: { 'data-rd-dr': 'figures' } }] },
    }), 'budget');
    S.budgetNotice = null;
    mountListbox(winCfg); if (!ro) mountListbox(budCfg); mountListbox(shareCfg);
  }
  async function putSetting(body) {
    const r = await write('PUT', '/api/config/context-window', body, { defer: true });
    if (r.ok && r.data.settings) { S.settings = r.data.settings; S.chosenWindow = null; if (typeof c.onSettings === 'function') c.onSettings(S.settings); }
    else S.budgetNotice = { tone: 'error', title: 'This computer’s setting was not saved.', line: r.error };
    await afterWrite();
    if (S.drawer && S.drawer.kind === 'budget') openBudget();
  }
  async function setBudget(bytes) {
    const r = await write('PATCH', base + '/reading/budget', { readingBudgetBytes: bytes }, { defer: true });
    if (!r.ok) S.budgetNotice = { tone: 'error', title: 'The reading budget was not changed.', line: r.error };
    await afterWrite();
    if (S.drawer && S.drawer.kind === 'budget') openBudget();
  }

  // ── DRAWER WIRING (delegated; the drawer's DOM is the shell's reader) ───────
  function wireDrawer() {
    const sc = scrim();
    if (!sc) return;
    const body = sc.querySelector('.kit-drawer');
    if (!body || body.dataset.rdWired === '1') return;
    body.dataset.rdWired = '1';
    wireTable(body, { onOpen: (rowId) => { if (rowId && rowId.indexOf('doc:') === 0) openDocument(rowId.slice(4)); } });
    wireRows(body, (id) => {
      if (id === 'doc-add') openAddDocument();
      else if (id === 'brain-add') openAddBrain();
      else if (id === 'door:local' || id === 'door:github') openAddFrom(id.slice(5));
      else if (id === 'door:write') openDocEditor('', true);
      else if (id === 'door:draft') openDraft();
    });
  }
  const onDrawerClick = (e) => {
    const sc = scrim();
    const t = e.target && e.target.closest ? e.target : null;
    if (!sc || !t || !sc.contains(t) || !S.drawer) return;
    if (t.closest('button, a, [role="option"]')) S.outcome = null;
    const dr = t.closest('[data-rd-dr]');
    if (dr) {
      const a = dr.getAttribute('data-rd-dr');
      if (a === 'cancel') return;                 // the capture guard below owns it
      if (a === 'brief-edit') return openBriefEditor({ text: briefText() || BRIEF_TEMPLATE(project), loaded: briefText() || BRIEF_TEMPLATE(project) });
      if (a === 'save') return saveFromEditor();
      if (a === 'doc-add') return openAddDocument();
      if (a === 'documents') { S.addRec = null; return openDocuments(); }
      if (a === 'doc-edit') return openDocEditor(dr.getAttribute('data-rd-slug'), false);
      if (a === 'draft-copy') return copyDraft();
      if (a === 'brain-add') return openAddBrain();
      if (a === 'brains') return openBrains();
      if (a === 'budget') return openBudget();
      if (a === 'figures') return openFigures();
      return undefined;
    }
    const chip = t.closest('[data-kit-filter^="rdwin-"]');
    if (chip) {
      const id = chip.getAttribute('data-kit-filter');
      const n = Number(id.slice(6));
      if (Number.isInteger(n) && n > 0) { S.chosenWindow = n; openFigures(); const again = scrim() && scrim().querySelector('[data-kit-filter="' + id + '"]'); if (again) again.focus(); }
      return undefined;
    }
    const act = t.closest('[data-rd-act]');
    if (act) {
      const a = act.getAttribute('data-rd-act');
      if (a === 'refresh') return refreshMirrors();
      if (a === 'fit') return fitPropose();
      if (a === 'fit-apply') return fitApply();
      if (a === 'fit-discard') { const st = docState(); st.fit = null; st.applyError = null; return openDocuments(true); }
    }
    const add = t.closest('[data-rd-brain-add]');
    if (add) {
      const slug = add.getAttribute('data-rd-brain-add');
      add.disabled = true;
      const now = brainsOf(S.read, S).map((b) => b.slug);
      return setBrains(now.concat([slug]), 'add', slug);
    }
    const rm = t.closest('[data-rd-brain-remove]');
    if (rm) {
      const slug = rm.getAttribute('data-rd-brain-remove');
      rm.disabled = true;
      const left = brainsOf(S.read, S).map((b) => b.slug).filter((s) => s !== slug);
      if (left.length) return setBrains(left, rm.getAttribute('data-rd-from') === 'add' ? 'remove-add' : 'remove', slug);
    }
    return undefined;
  };
  /**
   * THE UNSAVED GUARD for the two ways out the shell owns (✕, and a footer
   * button carrying data-drawer-close): a press while the editor holds
   * changes ASKS; Cancel with nothing changed goes back to reading. Capture
   * phase, so it runs before the shell's own listener on the button.
   */
  const onCapture = (e) => {
    if (!editor) return;
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const close = t.closest('#reader-close-btn');
    const cancel = t.closest('[data-rd-dr="cancel"]');
    if (!close && !cancel) return;
    if (editor.dirty()) {
      e.preventDefault(); e.stopPropagation();
      editor.askDiscard();
      return;
    }
    if (cancel) {
      e.preventDefault(); e.stopPropagation();
      const k = S.drawer && S.drawer.kind;
      if (k === 'brief') openBrief({});
      else if (k === 'doc-edit') (S.drawer.isNew ? openAddDocument() : openDocument(S.drawer.slug));
    }
  };
  /** Esc pressed OUTSIDE the editor's own box (on the footer's Save, the ✕)
   *  while it holds changes asks too — the box's own Esc never sees it. */
  const onKeyCapture = (e) => {
    if (!editor || e.key !== 'Escape' || e.defaultPrevented) return;
    const box = doc.getElementById('rd-ed');
    if (box && box.contains(e.target)) return;          // the editor answers it itself
    if (!editor.dirty()) return;
    e.preventDefault(); e.stopPropagation();
    editor.askDiscard();
  };
  doc.addEventListener('click', onDrawerClick);
  doc.addEventListener('click', onCapture, true);
  doc.addEventListener('keydown', onKeyCapture, true);

  // ── LIVE: focus re-read, the measured age ───────────────────────────────
  const onFocus = () => {
    if (S.destroyed || !S.drawer) return;
    // Never repaint under typing; at most once in FOCUS_MIN_MS.
    if (!shouldReread({ visible: !doc.visibilityState || doc.visibilityState === 'visible', editing: !!editor, now: Date.now(), last: lastFocusRead })) return;
    lastFocusRead = Date.now();
    reread();
  };
  win.addEventListener('focus', onFocus);
  doc.addEventListener('visibilitychange', onFocus);

  // ── FROM THE HOST: its readings, handed in after each paint ─────────────
  let hostRead = null; let hostSs = null; let hostSettings = null;
  /** A reading is taken only when it is a new one, so what was read here after a write is never replaced by an older copy. */
  function seed(h) {
    if (S.destroyed || !h) return;
    if (h.read && h.read !== hostRead) { hostRead = h.read; lastRead = Date.now(); S.read = h.read; S.readError = null; loadStats(brainsOf(S.read, S).map((b) => b.slug)).then(() => { if (!S.destroyed && live()) paint(); }); }
    if (h.ss && h.ss !== hostSs) { hostSs = h.ss; S.ss = h.ss; S.ssError = null; S.receivedAt = h.receivedAt || Date.now(); if (S.drawer && S.drawer.kind === 'figures') openFigures(); }
    else if (!S.ss && h.ssError) S.ssError = h.ssError;
    if (h.settings && h.settings !== hostSettings) { hostSettings = h.settings; S.settings = h.settings; }
    S.plan = h.plan || null;
    S.notices = Array.isArray(h.notices) ? h.notices : [];
    paint();
  }
  paint();

  return {
    seed,
    refresh: reread,
    /**
     * Open one of these panels from outside (the host's needs-you rows, its foot line:
     * "the always-read documents are over their budget" → 'documents';
     * "the start does not fit" → 'budget'). kind ∈ brief · brief-edit ·
     * documents · doc-add · brains · brain-add · budget · figures.
     */
    open(kind) {
      if (kind === 'brief') openBrief({});
      else if (kind === 'figures') openFigures();
      else if (kind === 'brief-edit') openBrief({ edit: true });
      else if (kind === 'documents') openDocuments();
      else if (kind === 'doc-add') openAddDocument();
      else if (kind === 'brains') openBrains();
      else if (kind === 'brain-add') openAddBrain();
      else if (kind === 'budget') openBudget();
    },
    /** Test and host seam: the state a suite or the e2e reads. */
    state: () => ({ selected: S.selected, drawer: S.drawer ? S.drawer.kind : null, receivedAt: S.receivedAt, editing: !!editor }),
    destroy() {
      S.destroyed = true;
      if (editor) { editor.destroy(); editor = null; }
      el.removeEventListener('click', onPageClick);
      doc.removeEventListener('click', onDrawerClick);
      doc.removeEventListener('click', onCapture, true);
      doc.removeEventListener('keydown', onKeyCapture, true);
      win.removeEventListener('focus', onFocus);
      doc.removeEventListener('visibilitychange', onFocus);
      stopTick();
      try { closeAllListboxes(); } catch { /* none open */ }
    },
  };
}
