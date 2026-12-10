/**
 * test-next-chat-scopebar.js — OFFLINE suite for Chat's SCOPE: where a
 * conversation's domain, project and Compile live (src/public/next/views/chat.js).
 *
 * ── v3.72.0 (P3): THE SCOPE BAR IS GONE, AND THIS SUITE FOLLOWED IT ─────
 * Through v3.71 this file pinned a sticky, wrapping scope bar: domain chips,
 * a page count, a PROJECT eyebrow + picker + ⓘ, and Compile with a caption.
 * The maintainer's verdict on it (2026-09-25): domains and projects "forced
 * together", and an ⓘ that "pushes/collapses the whole top section". His
 * decision M2 moved the scope:
 *   · a real VIEW HEADER (the one heading rule every other view follows):
 *     eyebrow, the conversation's title, the page ⓘ, Compile in the action
 *     slot, and ONE meta line of live facts;
 *   · the per-question controls on the COMPOSER: the domain (fixed once a
 *     conversation exists), the project, then Length and Model;
 *   · "the ⓘ never pushes the thread".
 * The original defect this suite was written for — a page count read as the
 * Compile button's caption — is still guarded (§2), structurally, against the
 * new markup.
 *
 * No network, no API key, no server, no browser, no LLM call. The REAL
 * `renderMain` is extracted by brace-matching and EXECUTED, with the REAL
 * shared/text.js header; the composer's picker cfgs are built by the REAL
 * builders; the live ages are advanced by the REAL shared/age-ticker.js.
 *
 *   §0  Harness self-check.
 *   §1  The header: eyebrow, title, the page ⓘ, Compile, the meta line.
 *   §2  THE DOM PATH: the page count can never be read as Compile's caption.
 *   §3  Compile's caption states the real counts (and is its description).
 *   §3b …and the header's facts TICK with the thread, without a repaint.
 *   §4  The caption does NOT restate the cost gate.
 *   §5  F1 — a compile's fresh page count reaches every place it is printed.
 *   §6  M2 — the ⓘ never pushes the thread.
 *   §7  The composer's DOMAIN pill: fixed once the conversation exists.
 *   §8  The PROJECT control's three states, and its dropped handle.
 *   §9  F3 — every project age is LIVE.
 *   §10 F3 — the projects are re-read after an answer, quietly.
 *   §11 The pinned project's footer, and its republish guard.
 *   §12 The project ⓘ is retired; its points live in the page ⓘ.
 *   §14 No accent edge on a conversation row.
 *   §15 The pinned project's knowledge domains, in words.
 *   §20 P4 — documents read vs the 40,000-character project budget.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderViewHeader, renderReadoutGroup } from '../src/public/next/shared/text.js';
import { identitySlotClass } from '../src/public/next/shared/sidebar.js';
import { renderDepthCell } from '../src/public/next/shared/depth-bar.js';
import { explainerHtml } from '../src/public/next/shared/explainer.js';
import { EXPLAINERS } from '../src/public/next/shared/explainers.js';
import { formatAge, freshnessTier } from '../src/public/next/shared/age.js';
import { ageWordsFor, tickAges } from '../src/public/next/shared/age-ticker.js';
// v4.5.0 (CONTRACT-chat-v4): the head is the kit's page anatomy, drawn by
// views/chat/page.js from views/chat/model.js; the old meta line is gone.
import * as CHATPAGE from '../src/public/next/views/chat/page.js';
import * as BTN_A6 from '../src/public/next/shared/button.js';
import * as SAVE_A6 from '../src/public/next/views/chat/save-menu.js';
import * as CHATMODEL from '../src/public/next/views/chat/model.js';
import { fmtTokens } from '../src/public/next/shared/format.js';
import { isGone } from './test-helpers/chat-gone.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAT_JS = path.join(ROOT, 'src/public/next/views/chat.js');
const chatSrc = readFileSync(CHAT_JS, 'utf8');
const chatCss = readFileSync(path.join(ROOT, 'src/public/next/views/chat.css'), 'utf8');
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(a, b, label) {
  ok(a === b, `${label} (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`);
}
function section(t) { console.log(`\n${t}`); }

// ── Extraction (brace-matched; a desync fails LOUDLY, never silently) ─────
function extractFunction(src, name) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in Ask.js`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start);
  let parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p);
  if (i === -1) throw new Error(`extractFunction: "${name}" has no body`);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const extracted = src.slice(start, i).replace(/^export\s+/, '');
  if (!/\n\}$/.test(extracted)) throw new Error(`extractFunction: "${name}" extraction desynced`);
  return extracted;
}
/* v3.66.0 P4 — the three helpers `projectFootHtml` now calls. Lifted
   wherever the footer is, so every sandbox builds the REAL footer; a new
   helper missing here fails as a ReferenceError naming it, never silently. */
function FOOT_HELPERS() {
  return ['formatCharsShort', 'projectDocumentOmissions', 'projectDocumentsReadout']
    .map((n) => extractFunction(chatSrc, n)).join('\n') + '\n';
}
function extractConst(src, name) {
  const re = new RegExp(`(?:^|\\n)const ${name} = [^\\n]*\\n`);
  const m = re.exec(src);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  return m[0].trim();
}

/* The real shell escaper's contract, reproduced rather than imported (app.js is
   an ES module full of browser globals). §3's hostile-value control proves an
   unescaped caption would be observable, so this is not a pass-through. */
function escapeHtmlStub(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ─────────────────────────────────────────────────────────────────────────
// A small element-tree parser. It models exactly what these assertions need:
// which node contains which, in what order. Attribute values cannot contain
// `>` (the renderer escapes it — §0 proves the parser sees a hostile value as
// TEXT, not as structure), so the tag bound is safe.
// ─────────────────────────────────────────────────────────────────────────
const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link']);

function parseTree(html) {
  const root = { tag: '#root', attrs: {}, classes: [], children: [], parent: null, text: '' };
  let cur = root;
  const re = /<\/([a-z][a-z0-9]*)\s*>|<([a-z][a-z0-9]*)((?:"[^"]*"|[^>])*?)(\/?)>|([^<]+)/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[5] !== undefined) { cur.text += m[5]; continue; }
    if (m[1] !== undefined) {                    // closing tag
      if (cur.parent) cur = cur.parent;
      continue;
    }
    const tag = m[2].toLowerCase();
    const attrs = {};
    const aRe = /([a-z-]+)="([^"]*)"/gi;
    let a;
    while ((a = aRe.exec(m[3]))) attrs[a[1].toLowerCase()] = a[2];
    const node = {
      tag, attrs,
      classes: (attrs.class || '').split(/\s+/).filter(Boolean),
      children: [], parent: cur, text: '',
    };
    cur.children.push(node);
    if (!m[4] && !VOID_TAGS.has(tag)) cur = node;
  }
  return root;
}
function walk(node, fn) { fn(node); node.children.forEach((c) => walk(c, fn)); }
function findByClass(root, cls) {
  let hit = null;
  walk(root, (n) => { if (!hit && n.classes.includes(cls)) hit = n; });
  return hit;
}
/** The chain of class names from a node up to (and excluding) the root. */
function classPath(node) {
  const out = [];
  for (let n = node; n && n.parent; n = n.parent) out.unshift(n.classes.join('.') || n.tag);
  return out;
}
/** v3.71.1: the project ⓘ's rendered panel, wrapper included, as markup. */
function projectInfoPanelOf(html) {
  const i = html.indexOf('<div class="chat-project-panel">');
  if (i === -1) return '';
  let depth = 0; const re = /<div\b|<\/div>/g; re.lastIndex = i; let m;
  while ((m = re.exec(html))) { depth += m[0] === '</div>' ? -1 : 1; if (depth === 0) return html.slice(i, re.lastIndex); }
  return '';
}
function ancestorClasses(node) {
  const out = [];
  for (let n = node.parent; n && n.parent; n = n.parent) out.push(...n.classes);
  return out;
}
function nearestCommonAncestor(a, b) {
  const chain = new Set();
  for (let n = a; n; n = n.parent) chain.add(n);
  for (let n = b; n; n = n.parent) if (chain.has(n)) return n;
  return null;
}
function siblingClasses(node) {
  if (!node.parent) return [];
  return node.parent.children.filter((c) => c !== node).flatMap((c) => c.classes);
}


// ─────────────────────────────────────────────────────────────────────────
// SANDBOX 1: the REAL renderMain, the REAL head model and compile builders,
// the REAL kit head (views/chat/page.js chatHeadHtml) — stubs only at the
// edges. v4.5.0 (CONTRACT-chat-v4): the view header with its meta line became
// the kit's page anatomy; `pro` picks the mode it renders in.
// ─────────────────────────────────────────────────────────────────────────
function render(over = {}, pro = false) {
  const state = Object.assign({
    booted: true,
    loadError: null,
    domains: [{ slug: 'articles', displayName: 'Articles', pageCount: 1406, identitySlot: 7 }],
    activeDomain: 'articles',
    activeConversationId: 'conv-1',
    conversations: [{ id: 'conv-1', domain: 'articles', title: 'Give me 10 quotes', createdAt: '2026-09-25T08:00:00.000Z', messageCount: 2 }],
    thread: [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a' }],
    compileBusy: false,
    compilePct: 0,
    compileKeyAttrs: '',
    compileKeyLineHtml: '',
  }, over);
  const captured = { html: null };
  const src =
    'let myMountToken = 1;\n' +
    extractConst(chatSrc, 'COMPILE_MIN_USER_MESSAGES') + '\n' +
    extractConst(chatSrc, 'CHAT_INFO') + '\n' +
    extractConst(chatSrc, 'PROMPT_HISTORY_MESSAGES') + '\n' +
    extractFunction(chatSrc, 'renderCompileButtonHtml') + '\n' +
    extractFunction(chatSrc, 'compileTurnCounts') + '\n' +
    extractFunction(chatSrc, 'compileCaptionText') + '\n' +
    extractFunction(chatSrc, 'compileControlHtml') + '\n' +
    extractFunction(chatSrc, 'activeConversationRow') + '\n' +
    extractFunction(chatSrc, 'chatHeadTitle') + '\n' +
    extractFunction(chatSrc, 'lastAnswerProject') + '\n' +
    extractFunction(chatSrc, 'chatHeadSentence') + '\n' +
    extractFunction(chatSrc, 'questionLineFor') + '\n' +
    extractFunction(chatSrc, 'chatHeadModel') + '\n' +
    extractFunction(chatSrc, 'renderMain') + '\n' +
    'return { renderMain, compileControlHtml, compileCaptionText, chatHeadModel, chatHeadTitle, chatHeadSentence };';
  const api = new Function(
    'document', 'state', 'isCurrentMount', 'setMain', 'escapeHtml', 'icon',
    'renderViewHeader', 'gatedLoader', 'bootGate', 'emptyCard', 'navigate',
    'renderComposerHtml', 'wireComposer', 'renderThreadOnly', 'tickAgesNow',
    'startCompile', 'reportAsyncActionFailure', 'onThreadCitationClick',
    'identitySlotClass', 'ageWordsFor', 'explainerHtml',
    'isPro', 'chatHeadHtml', 'proHeadSentence', 'fmtTokens',
    'proHeadLine', 'infoTip', 'saveTriggerHtml', 'saveMenu', 'split', 'measureAskParts',
    src,
  )(
    { getElementById: () => null, querySelectorAll: () => [] },
    state, () => true,
    (html) => { captured.html = html; },
    escapeHtmlStub, () => '<span class="icon-stub"></span>',
    renderViewHeader,
    () => '<div class="loader-stub"></div>', null,
    () => '<div class="empty-card-stub"></div>', () => {},
    () => '<div class="composer-stub"></div>', () => {}, () => {}, () => 0,
    () => {}, () => {}, () => {},
    identitySlotClass, ageWordsFor, explainerHtml,
    () => pro, CHATPAGE.chatHeadHtml, CHATMODEL.proHeadSentence, fmtTokens,
    CHATMODEL.proHeadLine, BTN_A6.infoTip, SAVE_A6.saveTriggerHtml, null, null, () => {},
  );
  api.renderMain(1);
  return { state, api, html: captured.html, tree: parseTree(captured.html || '') };
}

// ─────────────────────────────────────────────────────────────────────────
// SANDBOX 2: the composer's pickers — the REAL domain and project builders,
// the REAL footer, the REAL readout kit, depth bar, age vocabulary and ticker.
// ─────────────────────────────────────────────────────────────────────────
const FOOT_FNS = ['activeProjectRow', 'projectFigureText', 'projectKnowledgeReadout', 'formatCharsShort',
  'projectDocumentOmissions', 'projectDocumentsReadout', 'projectAgeSeconds', 'projectSavedAtIso', 'projectFootHtml'];
function picker(over = {}) {
  const state = Object.assign({
    domains: [
      { slug: 'articles', displayName: 'Articles', pageCount: 1406, identitySlot: 3 },
      { slug: 'projects', displayName: 'Projects', pageCount: 30, identitySlot: 12 },
      { slug: 'mirror', displayName: 'Team', pageCount: 9, readonly: true, identitySlot: 1 },
    ],
    activeDomain: 'articles',
    activeConversationId: 'conv-1',
    projectRows: [{ project: 'curator', ageSeconds: 600 }, { project: 'lumina', ageSeconds: null }],
    projectsFetchedAt: Date.parse('2026-09-25T10:00:00.000Z'),
    projectsState: 'ready',
    activeProject: null,
    projectLastUsed: null,
    projectKnowledge: null,
  }, over);
  const calls = { switchDomain: [], selectProject: [] };
  const src =
    'const pendingListboxes = [];\nlet projectLbCfg = null;\nlet domainLbCfg = null;\n' +
    FOOT_FNS.map((n) => extractFunction(chatSrc, n)).join('\n') + '\n' +
    extractFunction(chatSrc, 'projectListboxCfg') + '\n' +
    extractFunction(chatSrc, 'projectPickerHtml') + '\n' +
    extractFunction(chatSrc, 'domainPickerCfg') + '\n' +
    'return { projectListboxCfg, projectPickerHtml, domainPickerCfg, projectFootHtml, projectAgeSeconds, projectSavedAtIso, ' +
    'pending: pendingListboxes, peekProjectLbCfg: () => projectLbCfg };';
  const api = new Function(
    'state', 'escapeHtml', 'formatAge', 'freshnessTier', 'renderReadoutGroup', 'renderDepthCell',
    'identitySlotClass', 'ageWordsFor', 'renderListboxHtml', 'selectChatProject', 'switchDomain',
    src,
  )(state, escapeHtmlStub, formatAge, freshnessTier, renderReadoutGroup, renderDepthCell,
    identitySlotClass, ageWordsFor,
    (cfg) => '<span class="lb" data-lb-root="' + cfg.id + '"><button class="lb-btn" id="' + cfg.id + '"></button></span>',
    (v) => { calls.selectProject.push(v); }, (v) => { calls.switchDomain.push(v); });
  return { state, api, calls };
}

/** Amendment 6: Save ▾ is the kit's button, found by its id. */
function findById(t, id) {
  if (!t) return null;
  if (t.attrs && t.attrs.id === id) return t;
  for (const c of t.children || []) { const f = findById(c, id); if (f) return f; }
  return null;
}

// ═════════════════════════════════════════════════════════════════════════
section('§0 — Harness self-check');
// ═════════════════════════════════════════════════════════════════════════
{
  let sawFail = false;
  const realOk = ok;
  // eslint-disable-next-line no-func-assign
  ok = (c) => { if (!c) sawFail = true; };
  ok(false, 'probe');
  // eslint-disable-next-line no-func-assign
  ok = realOk;
  ok(sawFail, 'control: ok() can fail — the assertions below are not decorative');
  const t = parseTree('<div class="a"><span class="b">x</span><span class="c"></span></div>');
  ok(!!findByClass(t, 'b') && ancestorClasses(findByClass(t, 'b')).includes('a'), 'the parser finds a nested node and its ancestor');
  ok(findByClass(t, 'nope') === null, 'control: an absent class returns null');
  const r = render();
  ok(typeof r.html === 'string' && r.html.length > 0, 'the REAL renderMain produced markup through setMain');
  ok(!!findByClass(r.tree, 'chp-head') && !!findByClass(r.tree, 'kit-op'), '…and it contains the kit\'s page anatomy as the head');
  // THE GONE-LIST (scripts/test-helpers/chat-gone.js): the old meta line's
  // builders are gone, and lifting one THROWS rather than standing in as ''.
  for (const n of ['chatHeadMetaHtml', 'turnCountsText']) {
    let threw = false;
    try { extractFunction(chatSrc, n); } catch { threw = true; }
    ok(threw && isGone(n), `"${n}" is gone from chat.js and named on the gone-list`);
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§1 — The head on the kit: the domain, the title, Save to wiki; Pro\'s ONE sentence');
// ═════════════════════════════════════════════════════════════════════════
{
  const r = render();
  const head = findByClass(r.tree, 'chp-head');
  const h1 = findByClass(head, 'kit-op-title');
  eq(h1 && h1.tag, 'h1', 'the title is the page <h1>');
  eq(h1 && h1.text, 'Give me 10 quotes', '★ …and it is the CONVERSATION\'s title, as the list names it');
  const kickerHtml = r.html.slice(r.html.indexOf('class="kit-op-kicker"'), r.html.indexOf('class="kit-op-title"'));
  ok(r.html.includes('class="kit-op-kicker"') && /cur-sb-dot cur-sb-dot-7"/.test(kickerHtml) && /Articles/.test(kickerHtml),
    '★ the domain is named in words beside its identity dot (its RECORDED slot, 7)');
  const btn = findById(r.tree, 'chat-compile-btn');
  // Amendment 6 (ASK-2): retired by name — "…and it says "Save to wiki"
  // (v4.5.0; was "Compile to Wiki")" and the two `chat-compile-pill` pins: the
  // head's Save is "Save ▾", a kit secondary that opens views/chat/save-menu.js.
  ok(!!btn && ancestorClasses(btn).includes('kit-op-acts') && btn.attrs['data-kit-btn'] === 'secondary', '★ Save ▾ is in the head\'s actions, a kit secondary button');
  ok(/<span id="chat-compile-btn-label">Save<\/span><\/button>/.test(r.html) && /aria-haspopup="true"/.test(r.html) && !/chat-compile-pill|btn-ai/.test(r.html), '…and it says "Save" and opens its menu (no .btn-ai pill)');
  ok(!findByClass(head, 'kit-op-status'), '★ Simple: no status sentence — the title and the domain say where you are');
  // The page ⓘ's panel (hidden until pressed; v4.5.0 fix round, audit minor 5)
  // explains Chat in general words — it is left out of this check.
  ok(!/question|started|conversation conv/.test(r.html.slice(r.html.indexOf('chp-head'), r.html.indexOf('chat-thread'))
    .replace(/<span class="chat-compile-caption visually-hidden"[^>]*>[^<]*<\/span>/, '')
    .replace(/<div class="tx-vh-panel" id="chat-page-info"[\s\S]*?<\/div><\/span>/, '')
    .replace(/<p class="chp-qline"[\s\S]*?<\/p>/, '')),
    '…so no counts, no age, no id in Simple\'s head');

  const p = render({}, true);
  const status = findByClass(p.tree, 'kit-op-status');
  ok(!!status, '★ Pro: ONE status sentence under the title');
  // Amendment 6 (ASK-14): Pro's ONE meta line in plain words. Retired by name:
  // "it carries the thread's real counts (in a sentence…)", "…and the
  // conversation's short id" (the id is the drawer's) and "the pages the last
  // answer READ are said" (the read row and the map say it).
  ok(/^1 question · /.test(status.text), 'it carries the thread\'s real question count', status.text);
  ok(/started /.test(status.text), '…when the conversation STARTED (never read as last use)');
  ok(!/\(id |conv…/.test(status.text), '…and no conversation id');
  ok(/about [^·]+ tokens of this conversation go with your next question$/.test(status.text), '…and the token estimate of what the next question carries');
  const withProj = render({ thread: [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a', project: 'curator' }] }, true);
  ok(/project curator/.test(findByClass(withProj.tree, 'kit-op-status').text), '★ the LAST answer\'s recorded project is named');
  const oldMsg = render({ thread: [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a' }], activeProject: 'curator' }, true);
  ok(!/project curator/.test(findByClass(oldMsg.tree, 'kit-op-status').text), '★ an answer from before v3.72 (no `project` key) names none — never guessed from the pin');
  const readMsg = render({ thread: [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a', read: { pages: 23 } }] }, true);
  ok(!/23 pages|last answer read/.test(findByClass(readMsg.tree, 'kit-op-status').text), 'the head no longer repeats the pages the last answer read (the read row says it)');

  const fresh = render({ activeConversationId: null, thread: [] });
  eq(findByClass(fresh.tree, 'kit-op-title').text, 'New conversation', 'a new conversation is titled "New conversation"');
  ok(!findById(fresh.tree, 'chat-compile-btn'), '…with no Save to wiki (nothing to save yet)');
  ok(!findByClass(render({ activeConversationId: null, thread: [] }, true).tree, 'kit-op-status'), '…and Pro has no sentence for an empty new conversation');

  const unlisted = render({ conversations: [], thread: [{ role: 'user', content: 'x'.repeat(70) }] });
  eq(findByClass(unlisted.tree, 'kit-op-title').text, 'x'.repeat(57) + '…',
    'a conversation not in the list (a read-only copy\'s is never written) is titled by the server\'s own 57-character rule');
  const hostile = render({ conversations: [{ id: 'conv-1', domain: 'articles', title: '<img src=x onerror=1>' }] });
  ok(!/<img/.test(hostile.html), 'a hostile title is escaped');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 — THE DOM PATH: no count can be read as Save to wiki\'s caption');
// ═════════════════════════════════════════════════════════════════════════
// The report this suite was born for: `[Compile to Wiki] 1,406 pages in
// scope` read as ONE phrase. The head's action slot holds the button and its
// hidden caption, and nothing else — in both modes.
{
  for (const pro of [false, true]) {
    const r = render({}, pro);
    const btn = findById(r.tree, 'chat-compile-btn');
    const acts = findByClass(r.tree, 'kit-op-acts');
    const sibs = siblingClasses(btn);
    ok(sibs.every((c) => c === 'chat-compile-caption' || c === 'visually-hidden'),
      `${pro ? 'Pro' : 'Simple'}: ★ the button's only sibling is its own (hidden) caption`);
    ok(!/pages/.test(acts.children.map((c) => c.text).join(' ')), `${pro ? 'Pro' : 'Simple'}: no page count in the action slot`);
  }
  const pre = parseTree('<div class="bar"><div class="spacer"></div><button class="chat-compile-pill">Compile</button><span class="chat-head-pages">1,406 pages in scope</span></div>');
  ok(siblingClasses(findByClass(pre, 'chat-compile-pill')).includes('chat-head-pages'),
    'CONTROL: the pre-fix arrangement IS caught by the sibling predicate');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 — Save to wiki\'s caption: the real counts, and the button\'s description');
// ═════════════════════════════════════════════════════════════════════════
{
  const r = render({ thread: [
    { role: 'user', content: 'a' }, { role: 'assistant', content: 'b' },
    { role: 'user', content: 'c' }, { role: 'assistant', content: 'd' },
    { role: 'compile', html: '<p>x</p>' },
    { role: 'user', content: 'e' },
  ] });
  eq(r.api.compileCaptionText(), 'Saves this conversation — 3 questions and 2 answers — as wiki pages',
    '★ questions and answers counted off the thread; a compile card is not a message');
  const cap = findByClass(r.tree, 'chat-compile-caption');
  ok(!!cap && cap.classes.includes('visually-hidden') && cap.attrs.id === 'chat-compile-caption',
    'the caption is visually hidden…');
  ok(/aria-describedby="chat-compile-caption"/.test(r.html), '★ …and it IS the button\'s description, so it is not lost — in Simple too');
  // Amendment 6 (ASK-2): retired by name — "with no key, the button is
  // described by the no-key line instead" and "★ the no-key run line is under
  // the head in Simple". Save ▾ stays pressable with no key (Copy as Markdown
  // is free); the key line is said INSIDE its menu, in both modes
  // (scripts/test-ask-save-menu.js).
  const noKey = render({ compileKeyAttrs: ' disabled aria-disabled="true" aria-describedby="chat-compile-runline"', compileKeyLineHtml: '<p class="ai-run" id="chat-compile-runline">No key</p>' });
  ok(/aria-describedby="chat-compile-caption"/.test(noKey.html) && !/id="chat-compile-btn"[^>]*\sdisabled/.test(noKey.html) && !/chat-compile-runline">No key/.test(noKey.html),
    'with no key, Save ▾ is still pressable and described by its caption; the key line waits in its menu');
  const none = render({ thread: [{ role: 'user', content: 'a' }] });
  ok(/no answers yet/.test(none.api.compileCaptionText()), '"0 answers" reads "no answers yet"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3b — the head\'s facts TICK with the thread, and nothing repaints');
// ═════════════════════════════════════════════════════════════════════════
{
  const state = {
    domains: [{ slug: 'articles', displayName: 'Articles', pageCount: 12 }],
    activeDomain: 'articles', activeConversationId: 'conv-1',
    conversations: [{ id: 'conv-1', domain: 'articles', title: 'T', createdAt: '2026-09-25T08:00:00.000Z' }],
    thread: [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a' }],
  };
  const title = { textContent: 'T', setAttribute() {} };
  const status = { textContent: 'OLD', removed: 0, remove() { this.removed++; } };
  const cap = { textContent: 'OLD' };
  const head = { querySelector: (sel) => (sel === '.kit-op-title' ? title : sel === '.kit-op-status' ? status : sel === '.kit-op-head' ? {} : null) };
  let renders = 0;
  let pro = true;
  const doc = { getElementById: (id) => (id === 'chat-head' ? head : id === 'chat-compile-caption' ? cap : null) };
  const api = new Function('document', 'state', 'escapeHtml', 'identitySlotClass', 'ageWordsFor', 'renderMain',
    'isPro', 'proHeadSentence', 'fmtTokens', 'PROMPT_HISTORY_MESSAGES', 'COMPILE_MIN_USER_MESSAGES', 'icon',
    'proHeadLine', 'infoTip', 'saveTriggerHtml', 'saveMenu', 'qlineHtml',
    ['activeConversationRow', 'chatHeadTitle', 'lastAnswerProject', 'chatHeadSentence', 'questionLineFor', 'chatHeadModel', 'renderCompileButtonHtml',
      'compileControlHtml', 'compileTurnCounts', 'compileCaptionText', 'refreshCompileCaption', 'patchQline', 'patchChatHead']
      .map((n) => extractFunction(chatSrc, n)).join('\n') + '\nreturn { patchChatHead };',
  )(doc, Object.assign(state, { compileKeyAttrs: '' }), escapeHtmlStub, identitySlotClass, ageWordsFor, () => { renders++; },
    () => pro, CHATMODEL.proHeadSentence, fmtTokens, 20, 1, () => '',
    CHATMODEL.proHeadLine, BTN_A6.infoTip, SAVE_A6.saveTriggerHtml, null, CHATPAGE.qlineHtml);
  state.thread.push({ role: 'user', content: 'q2' }, { role: 'assistant', content: 'a2', project: 'curator' });
  api.patchChatHead();
  ok(/^2 questions · /.test(status.textContent), '★ Pro: the meta line states the new count', status.textContent);
  ok(/project curator/.test(status.textContent), '…and the project the new answer recorded');
  ok(/2 questions and 2 answers/.test(cap.textContent), '…and the caption agrees with it');
  eq(renders, 0, '★ by targeted writes — the head (and Save to wiki\'s focus) is never repainted');
  state.conversations[0].title = 'Renamed';
  api.patchChatHead();
  eq(title.textContent, 'Renamed', 'the title follows the list\'s name for the thread');
  pro = false;
  api.patchChatHead();
  eq(status.removed, 1, '★ with Pro off, the sentence is REMOVED in place (Simple has none)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 — Neither the caption nor the Pro sentence restates the cost gate');
// ═════════════════════════════════════════════════════════════════════════
{
  const r = render({}, true);
  ok(!/\$|cost|price|free/i.test(r.api.compileCaptionText()),
    'no money in the caption — the confirm dialog is the cost gate (v3.27.0), and a price here would be un-estimated');
  ok(!/\$\d/.test(findByClass(r.tree, 'kit-op-status').text), 'nor a figure in the Pro sentence');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 — F1: a compile\'s fresh page count reaches every place it is printed');
// ═════════════════════════════════════════════════════════════════════════
// After a compile writes pages, the empty thread's sentence and the
// composer's domain menu say the new count — patched in place, never by
// renderMain. (The head names no page count since v4.5.0.)
{
  const state = {
    domains: [{ slug: 'articles', displayName: 'Articles', pageCount: 1406 }],
    activeDomain: 'articles', activeConversationId: null, conversations: [], thread: [],
  };
  const lede = { textContent: 'Ask your Articles pages anything (1,406 pages). OLD' };
  const setOptionsCalls = [];
  const lbCfg = { options: [] };
  const doc = {
    getElementById: (id) => (id === 'chat-empty-lede' ? lede : null),
    querySelector: () => null,
  };
  let renders = 0;
  const api = new Function('document', 'state', 'escapeHtml', 'identitySlotClass', 'ageWordsFor', 'renderMain',
    'domainLbCfg', 'domainLbApi', 'switchDomain', 'emptyLedeText', 'exampleQuestion', 'refreshCompileCaption',
    ['patchChatHead', 'emptyStateModel', 'domainPickerCfg', 'patchScopeCount']
      .map((n) => extractFunction(chatSrc, n)).join('\n') + '\nreturn { patchScopeCount };',
  )(doc, state, escapeHtmlStub, identitySlotClass, ageWordsFor, () => { renders++; },
    lbCfg, { setOptions: (o) => setOptionsCalls.push(o) }, () => {}, CHATPAGE.emptyLedeText, CHATMODEL.exampleQuestion, () => {});
  state.domains = [{ slug: 'articles', displayName: 'Articles', pageCount: 1411 }];
  api.patchScopeCount();
  ok(/\(1,411 pages\)/.test(lede.textContent), '★ the empty thread\'s sentence shows the NEW count');
  ok(setOptionsCalls.length === 1 && /1,411 pages/.test(setOptionsCalls[0][0].detail),
    '★ …and the composer\'s domain menu, through the kit\'s own setOptions');
  eq(renders, 0, 'no renderMain — the composer and its draft are untouched');
  const compileSrc = stripJs(extractFunction(chatSrc, 'runCompile'));
  ok(/state\.domains = domainsData\.domains;[\s\S]{0,400}patchScopeCount\(\)/.test(compileSrc),
    'and runCompile calls it right after the post-compile stats read');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 — the populated head has its ⓘ, laid OVER the thread (never pushing it); the boot and empty headers keep theirs');
// ═════════════════════════════════════════════════════════════════════════
{
  // v4.5.0 fix round (audit minor 5): the normal page had no ⓘ at all. It is
  // back, in the kit head, and its panel is positioned over the thread by id
  // (views/chat/chat-page.css #chat-page-info) — the old M2 rule, kept.
  const r = render();
  const headHtml = r.html.slice(r.html.indexOf('chp-head'), r.html.indexOf('chat-thread'));
  ok(/id="chat-page-info-btn"[^>]*aria-controls="chat-page-info"/.test(headHtml) && /class="tx-vh-panel" id="chat-page-info"[^>]*hidden/.test(headHtml),
    '★ the kit head draws the page ⓘ and its (hidden) panel, in Simple too');
  // Amendment 6 (ASK-15): retired by name — the `chat-page-info` panel pin
  // ("★ …and the panel is laid over the thread…" by an id rule in
  // chat-page.css). The ⓘ is the kit toggletip now: its panel floats in its
  // kit-tip anchor (shared/button.css), kept in the column by
  // shared/text.js bindTipToBox (`data-tip-bound` on the head).
  ok(/<span class="kit-tip"><button[^>]*id="chat-page-info-btn"/.test(headHtml) && /class="chp-head"[^>]*data-tip-bound/.test(r.html),
    '★ …and the panel floats in the kit toggletip, kept inside the column (data-tip-bound), so opening it sends nothing (M2)');
  const boot = render({ booted: false, domains: [] });
  ok(/id="tx-vh-info-chat-boot"/.test(boot.html), 'CONTROL: the loading header keeps the page ⓘ');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 — The composer\'s DOMAIN pill: the conversation\'s container');
// ═════════════════════════════════════════════════════════════════════════
{
  const fixed = picker().api.domainPickerCfg();
  ok(/\bis-fixed\b/.test(fixed.triggerClass), '★ once a conversation exists the pill is drawn FIXED');
  ok(/This conversation is in <strong>Articles<\/strong>\. Another domain starts a new conversation there\./.test(fixed.footHtml),
    '★ …its menu says which domain the conversation is in, and what another choice does');
  const opts = fixed.options;
  eq(opts.map((o) => o.value).join(), 'articles,projects,mirror', 'every domain is offered, in the install\'s order');
  ok(/^1,406 pages$/.test(opts[0].detail) && /^new conversation · 30 pages$/.test(opts[1].detail),
    '★ the current domain shows its pages; every other reads "new conversation" — it can never look like a filter over the thread');
  ok(/read-only/.test(opts[2].detail), 'a read-only copy of a Shared Brain says it is read-only');
  ok([3, 12, 1].every((slot, i) => opts[i].html.includes('cur-sb-dot ' + identitySlotClass(slot) + '"')),
    '★ each option carries its domain\'s identity dot — the RECORDED slot (v3.76.0), not its position');
  ok(/Domain: Articles\. This conversation is in Articles/.test(fixed.ariaLabel), 'the fixed state is in the accessible name too');
  const open = picker({ activeConversationId: null }).api.domainPickerCfg();
  ok(!/is-fixed/.test(open.triggerClass) && open.footHtml === '', 'a NEW chat\'s pill is a plain choice, with no foot');
  ok(!/new conversation ·/.test(open.options.map((o) => o.detail).join()), '…and no option claims to start a new conversation');
  const p = picker();
  p.api.domainPickerCfg().onChange('projects');
  eq(p.calls.switchDomain.join(), 'projects', 'choosing a domain goes through switchDomain (a new conversation there)');
  const sw = stripJs(extractFunction(chatSrc, 'switchDomain'));
  ok(/state\.activeConversationId = null/.test(sw) && /state\.thread = \[\]/.test(sw), 'switchDomain lands on an empty new conversation');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 — The PROJECT control\'s three states, and its dropped handle');
// ═════════════════════════════════════════════════════════════════════════
{
  const html = (over) => picker(over).api.projectPickerHtml();
  ok(/Reading projects…/.test(html({ projectsState: 'loading', projectRows: [] })), 'NOT ASKED YET: "Reading projects…"');
  // Amendment 6 (ASK-10, owner Q5): retired by name — "NONE: said as a fact".
  // With no projects, the composer draws no project control at all.
  ok(html({ projectsState: 'ready', projectRows: [] }) === '', 'NONE: no "No projects yet" pill — nothing to choose');
  ok(/Projects could not be read\./.test(html({ projectsState: 'error', projectRows: [] })), 'FAILED: said as a failure, never as "none"');
  const p = picker();
  const ready = p.api.projectPickerHtml();
  ok(/data-lb-root="chat-project-lb"/.test(ready) && p.api.pending.length === 1, 'READY: the picker, queued for mounting');
  ok(!!p.api.peekProjectLbCfg(), 'CONTROL: a handle exists while a picker is on screen');
  p.state.projectsState = 'error';
  p.api.projectPickerHtml();
  eq(p.api.peekProjectLbCfg(), null, '★ a picker that WAS mounted and is not any more leaves no handle to republish onto');
  eq(p.api.projectListboxCfg().ariaLabel, 'Project for your next question', 'the project is per QUESTION (M2)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§9 — F3: every project age is LIVE');
// ═════════════════════════════════════════════════════════════════════════
// The truth audit: "saved 4 min ago" read the same an hour later — the rows'
// `ageSeconds` was measured at fetch and never moved. Now the fetch instant
// is kept beside the rows, and the shared ticker advances the words.
{
  const FETCHED = Date.parse('2026-09-25T10:00:00.000Z');
  const p = picker({ projectsFetchedAt: FETCHED, activeProject: 'curator' });
  eq(Math.round(p.api.projectAgeSeconds({ ageSeconds: 600 }, FETCHED + 3000 * 1000)), 3600,
    '★ an age is the server\'s reading PLUS the time since the fetch (600s + 3000s = 1 hr)');
  eq(p.api.projectAgeSeconds({ ageSeconds: null }, FETCHED), null, 'no saves stays null — never a guessed age');
  eq(p.api.projectSavedAtIso({ ageSeconds: 600 }), '2026-09-25T09:50:00.000Z', 'the save instant = fetch − ageSeconds');
  const cfg = p.api.projectListboxCfg();
  const cur = cfg.options.find((o) => o.value === 'curator');
  ok(/data-age-at="2026-09-25T09:50:00.000Z" data-age-text/.test(cur.html), '★ each option\'s age carries the instant the ticker reads');
  ok(!/data-age-at/.test(cfg.options.find((o) => o.value === 'lumina').html), 'a never-saved project carries none — "no saves"');
  ok(/class="chat-project-foot" data-age-at="2026-09-25T09:50:00.000Z" data-age-prefix="saved"/.test(cfg.footHtml),
    '★ the footer\'s "saved …" is a ticking age too');
  // THE REAL TICKER over the real markup: 50 minutes later the words move.
  const el = (html) => {
    const at = /data-age-at="([^"]+)"/.exec(html)[1];
    const prefix = (/data-age-prefix="([^"]+)"/.exec(html) || [])[1] || null;
    const target = { textContent: 'saved 10 min ago' };
    const node = {
      getAttribute: (a) => (a === 'data-age-at' ? at : a === 'data-age-prefix' ? prefix : null),
      hasAttribute: () => false,
      querySelector: (sel) => (sel === '.tx-readout-value' ? target : null),
    };
    return { node, target };
  };
  const f = el(cfg.footHtml);
  const n = tickAges({ querySelectorAll: () => [f.node] }, Date.parse('2026-09-25T10:50:00.000Z'));
  eq(f.target.textContent, 'saved 1 hr ago', '★ the REAL ticker rewrites the footer\'s words an hour after the save');
  eq(n, 1, '…as one text write, never a repaint');
}

// ═════════════════════════════════════════════════════════════════════════
section('§10 — F3: the projects are re-read after an answer, quietly');
// ═════════════════════════════════════════════════════════════════════════
{
  const mk = (over, payload) => {
    const state = Object.assign({
      activeDomain: 'projects', activeProject: 'curator', activeProjectScope: null, projectLastUsed: null,
      projectRows: [{ project: 'curator', ageSeconds: 600 }], projectsState: 'ready', projectsFetchedAt: 1, projectKnowledge: null,
    }, over);
    const calls = { patch: 0, setOptions: [], unpin: [] };
    const mounted = { options: [], footHtml: 'OLD' };
    const api = new Function('state', 'fetch', 'isCurrentMount', 'patchProjectPicker', 'writePinnedProject',
      'escapeHtml', 'formatAge', 'freshnessTier', 'renderReadoutGroup', 'renderDepthCell', 'ageWordsFor', 'selectChatProject',
      '__mounted', '__api',
      'let projectLbCfg = __mounted;\nlet projectLbApi = __api;\n' +
      FOOT_FNS.map((n) => extractFunction(chatSrc, n)).join('\n') + '\n' +
      extractFunction(chatSrc, 'projectListboxCfg') + '\n' +
      extractFunction(chatSrc, 'refreshProjectsQuietly') + '\nreturn { refreshProjectsQuietly, peek: () => projectLbCfg };',
    );
    return { state, calls, mounted, fn: (d) => api(state,
      async () => ({ ok: true, json: async () => payload }), () => true,
      () => { calls.patch++; }, (d2, p) => calls.unpin.push([d2, p]),
      escapeHtmlStub, formatAge, freshnessTier, renderReadoutGroup, renderDepthCell, ageWordsFor, () => {},
      mounted, { setOptions: (o) => calls.setOptions.push(o) }).refreshProjectsQuietly(d, 1) };
  };
  {
    const h = mk({}, { projects: [{ project: 'curator', ageSeconds: 5 }, { project: 'new-one', ageSeconds: 30 }] });
    await h.fn('projects');
    eq(h.state.projectRows.length, 2, '★ a project an agent created meanwhile is now in the list');
    ok(h.state.projectsFetchedAt > 1, '…with a fresh fetch instant, so the ages restart from the truth');
    eq(h.calls.patch, 0, '★ the picker is NOT repainted (an open menu stays open)…');
    ok(h.calls.setOptions.length === 1 && h.calls.setOptions[0].length === 3, '…its options go in through the kit\'s setOptions');
    ok(h.mounted.footHtml !== 'OLD', '…and the footer onto the SAME cfg object the next menu build reads');
  }
  {
    const h = mk({}, { projects: [{ project: 'other', ageSeconds: 5 }] });
    await h.fn('projects');
    eq(h.state.activeProject, null, '★ a pinned project that has gone is UNPINNED — never sent to a route that would refuse it');
    eq(h.calls.unpin.join(), 'projects,', '…and forgotten for that domain');
    eq(h.calls.patch, 1, '…and that one case repaints, because the pill would otherwise name it');
  }
  {
    const h = mk({ activeDomain: 'articles' }, { projects: [] });
    await h.fn('projects');
    eq(h.state.projectRows.length, 1, 'an answer for a domain the view has left changes nothing');
  }
  const send = stripJs(extractFunction(chatSrc, 'sendCurrentMessage'));
  ok(/refreshProjectsQuietly\(domainAtSend, here\(\)\)/.test(send), 'and a completed turn asks for it, for the domain it was sent in');
}

// ═════════════════════════════════════════════════════════════════════════
section('§11 — the pinned project\'s footer, and its republish guard');
// ═════════════════════════════════════════════════════════════════════════
{
  const pinned = picker({ activeProject: 'curator' }).api.projectListboxCfg();
  ok(/tx-readout/.test(pinned.footHtml) && /saved/.test(pinned.footHtml) && />curator</.test(pinned.footHtml),
    'PINNED: the footer is a readout naming the project and its age in words');
  ok(/fresh-dot fresh-(live|recent|today|week|dormant|unknown)/.test(pinned.footHtml), '…with the app-wide freshness tier');
  eq(picker().api.projectListboxCfg().footHtml, '', 'UNPINNED: no footer at all');
  ok(/no saves yet/.test(picker({ activeProject: 'lumina' }).api.projectListboxCfg().footHtml),
    'a never-saved project reads "no saves yet"');
  ok(/whole block 12\.3k characters read last turn/.test(
    picker({ activeProject: 'curator', projectLastUsed: { chars: 12288 } }).api.projectListboxCfg().footHtml),
    'after a turn, the footer states what the project context contributed');
  const rows = pinned.options.filter((o) => o.value);
  ok(rows.every((o) => o.detail), 'every option row carries its OWN age');
}
{
  // ── §11d — THE GUARD, DRIVEN: the real patchProjectFooter, both arms ───
  const state = {
    activeDomain: 'articles', activeProject: 'curator', projectLastUsed: null,
    projectsState: 'ready', projectRows: [{ project: 'curator', ageSeconds: 600 }], projectsFetchedAt: Date.now(),
  };
  const src = FOOT_FNS.map((n) => extractFunction(chatSrc, n)).join('\n') + '\n' +
    extractFunction(chatSrc, 'patchProjectFooter') + '\nreturn { patchProjectFooter };';
  const make = (doc, cfgHandle) => new Function(
    'document', 'state', 'projectLbCfg', 'formatAge', 'freshnessTier', 'renderReadoutGroup', 'renderDepthCell', 'escapeHtml', src,
  )(doc, state, cfgHandle, formatAge, freshnessTier, renderReadoutGroup, renderDepthCell, escapeHtmlStub);
  let touched = 0;
  let threw = null;
  try { make({ getElementById: () => { touched++; return null; } }, null).patchProjectFooter(); } catch (e) { threw = e; }
  ok(threw === null && touched === 0, 'NO PICKER MOUNTED: the update returns before looking for anything');
  const cfgShut = { footHtml: 'STALE' };
  state.projectLastUsed = { chars: 12288 };
  make({ getElementById: () => null }, cfgShut).patchProjectFooter();
  ok(/whole block 12\.3k characters read last turn/.test(cfgShut.footHtml), '★ MENU SHUT: the cfg is republished anyway — the next open shows it');
  const foot = { innerHTML: 'STALE' };
  const menu = { querySelector: (sel) => (sel === '.lb-foot' ? foot : null) };
  const cfgOpen = { footHtml: 'STALE' };
  make({ getElementById: (id) => (id === 'chat-project-lb-menu' ? menu : null) }, cfgOpen).patchProjectFooter();
  ok(foot.innerHTML === cfgOpen.footHtml && /12\.3k/.test(foot.innerHTML), '★ MENU OPEN: the live footer gets the SAME string');
}

// ═════════════════════════════════════════════════════════════════════════
section('§12 — the project ⓘ is retired; its points live in the page ⓘ');
// ═════════════════════════════════════════════════════════════════════════
{
  const code = stripJs(chatSrc);
  ok(!/chat-project-info|CHAT_PROJECT_INFO|explainerMark\(/.test(code),
    '★ chat.js renders no project ⓘ — the mark that took the thread\'s height inside the sticky bar is gone');
  ok(!Object.prototype.hasOwnProperty.call(EXPLAINERS, 'chat.project'), 'and the `chat.project` explainer entry is retired');
  const page = EXPLAINERS['chat.page'];
  ok(page.points.some((p) => /pinned project/.test(p.text) && /never changed/.test(p.text)),
    '★ its substance moved into `chat.page`: a pinned project is read, never written');
  ok(!page.points.some((p) => /domain chips|which wikis/i.test(p.text)),
    '★ and C2 is fixed: nothing claims the chips choose "wikis" — a conversation reads ONE domain');
}

// ═════════════════════════════════════════════════════════════════════════
section('§14 — no accent edge on a conversation row (R10), and rows are the kit\'s');
// ═════════════════════════════════════════════════════════════════════════
{
  const listCss = stripCss(readFileSync(path.join(ROOT, 'src/public/next/views/chat-list.css'), 'utf8'));
  ok(!/::before/.test(listCss), '★ chat-list.css draws no ::before on anything — no left line can come back through it');
  ok(!/\.chat-conv-row\b/.test(stripCss(chatCss)), 'and chat.css paints no row state of its own — the row is `.cur-sb-row`');
  ok(!/\.cur-sb-row(\.active|:hover)\s*\{/.test(listCss), '…nor does chat-list.css re-paint the kit\'s hover or active');
}

// ═════════════════════════════════════════════════════════════════════════
section('§15 — the pinned project\'s knowledge domains, said in words');
// ═════════════════════════════════════════════════════════════════════════
// v3.72.0: the scope-bar chips that were MARKED as "in this project's
// knowledge" are gone with the bar. The fact survives where it was always
// also said: the project picker's footer.
{
  const KN = (over) => Object.assign({ project: 'curator', domains: ['articles'], defaulted: true, missing: [], error: false }, over);
  const foot = (over) => picker(Object.assign({ activeProject: 'curator' }, over)).api.projectListboxCfg().footHtml;
  ok(/the default/.test(foot({ projectKnowledge: KN() })) && /nobody has chosen/.test(foot({ projectKnowledge: KN() })),
    'a DEFAULTED list says so — "nobody has chosen" is not dressed up as a choice');
  const chosen = foot({ projectKnowledge: KN({ domains: ['research', 'business'], defaulted: false }) });
  ok(/chosen for this project/.test(chosen) && /research · business/.test(chosen), 'a CHOSEN list names its domains');
  ok(/its knowledge lives in another domain — this conversation reads only articles/.test(chosen),
    '★ …and says what this conversation actually reads, because the two can differ');
  ok(/gone is not on this computer/.test(foot({ projectKnowledge: KN({ domains: ['research', 'gone'], defaulted: false, missing: ['gone'] }) })),
    'a named domain that is not on this computer is said');
  ok(/could not be read/.test(foot({ projectKnowledge: { project: 'curator', domains: ['research'], defaulted: false, missing: [], error: true } })),
    '★ a failed read says so — `error` is tested before the list it may be carrying');
  ok(!/Knowledge|domains/.test(foot({ projectKnowledge: null })), 'NOT ASKED YET: no knowledge row — "not told" is not "none"');
  ok(!/research/.test(picker({ activeProject: 'lumina', projectKnowledge: KN({ domains: ['research'], defaulted: false }) }).api.projectListboxCfg().footHtml),
    '★ a record for ANOTHER project is never shown beside this one');
}

// ════════════════════════════════════════════════════════════════════════
section('§15e — THE READ: once per project per mount, and never for "No project"');
// ════════════════════════════════════════════════════════════════════════
{
  const mkState = () => ({
    activeDomain: 'projects', activeProject: 'curator', projectKnowledge: null,
    domains: [{ slug: 'projects' }, { slug: 'research' }],
  });
  const make = (state, payloads) => {
    const fetches = [];
    const patched = { group: 0, marks: 0 };
    const api = new Function(
      'state', 'fetch', 'isCurrentMount', 'patchProjectPicker', 'patchScopePillMarks_unused',
      'projectKnowledgeCache', 'MAX_PROJECT_KNOWLEDGE_CACHE',
      extractFunction(chatSrc, 'ensureProjectKnowledge') + '\nreturn { ensureProjectKnowledge };',
    )(
      state,
      async (url) => { fetches.push(url); const p = payloads.shift();
        if (p === 'boom') throw new Error('network');
        return { ok: p.status !== 400, json: async () => p }; },
      () => true,
      () => { patched.group++; }, () => { patched.marks++; },
      new Map(), 24,
    );
    return { api, fetches, patched };
  };

  {
    const st = mkState();
    const h = make(st, [
      { ok: true, knowledgeDomains: ['research', 'business'], knowledgeDomainsDefaulted: false },
    ]);
    await h.api.ensureProjectKnowledge('projects', 'curator', 1);
    eq(h.fetches.length, 1, 'ONE request for a newly pinned project');
    eq(h.fetches[0], '/api/memory/projects/curator', '…to the project\'s own detail route');
    ok(st.projectKnowledge && st.projectKnowledge.domains.join() === 'research,business',
      '…and the list lands on the state');
    eq(st.projectKnowledge.missing.join(), 'business',
      '★ a named domain this install does not have is computed HERE, with no second request');
    /* THE FLAG IS READ FROM THE SERVER, NOT ASSUMED. The orchestrator's audit
       found `defaulted: data.knowledgeDomainsDefaulted === true` could be
       replaced by `defaulted: true` with this file still green: every section
       that renders a record BUILT one by hand, and this section drove the
       loader without ever reading the field. Two halves each covered, the
       SEAM between them not. §15g drives the whole chain; this is the
       cheap half, naming the field at the point it is derived. */
    eq(st.projectKnowledge.defaulted, false,
      '★ `knowledgeDomainsDefaulted: false` from the server lands as `defaulted: false`');
    ok(h.patched.group === 1 && h.patched.marks === 0,
      '…and the ONE targeted patch runs — the project picker, for its footer (v3.72.0: no chips to mark)');
    await h.api.ensureProjectKnowledge('projects', 'curator', 1);
    eq(h.fetches.length, 1, '★ the SECOND read of the same project on the same mount is a cache HIT');
    await h.api.ensureProjectKnowledge('projects', 'curator', 2);
    eq(h.fetches.length, 2,
      '★ …but a NEW MOUNT misses, so knowledge edited in Context is fresh when the user comes back');
  }
  {
    // THE OTHER VALUE of the same field, through the same path — so the
    // assertion above is a measurement and not a coincidence.
    const st = mkState();
    const h = make(st, [{ ok: true, knowledgeDomains: ['projects'], knowledgeDomainsDefaulted: true }]);
    await h.api.ensureProjectKnowledge('projects', 'curator', 1);
    eq(st.projectKnowledge.defaulted, true,
      '★ …and `true` lands as `true`, so the two answers are told apart rather than collapsed');
  }
  {
    const st = mkState();
    const h = make(st, []);
    await h.api.ensureProjectKnowledge('projects', null, 1);
    eq(h.fetches.length, 0, '"No project" makes NO request — there is nothing it could answer');
    eq(st.projectKnowledge, null, '…and clears any record left by the previous pin');
  }
  {
    const st = mkState();
    const h = make(st, ['boom']);
    await h.api.ensureProjectKnowledge('projects', 'curator', 1);
    ok(st.projectKnowledge && st.projectKnowledge.error === true,
      'A FAILED READ records the failure rather than an empty list');
    ok(st.projectKnowledge.domains.length === 0, '…and invents no domains');
  }
  {
    // AN OLDER SERVER, or any answer without the field: "not told" must not
    // become "none". This is the store's own recorded defect class, from the
    // other end — a consumer inventing a value for a field it was not sent.
    const st = mkState();
    const h = make(st, [{ ok: true }]);
    await h.api.ensureProjectKnowledge('projects', 'curator', 1);
    eq(st.projectKnowledge, null,
      '★ an answer with NO knowledgeDomains leaves the record null — not an empty list');
  }
  {
    // The pin moved while the request was in flight.
    const st = mkState();
    const h = make(st, [{ ok: true, knowledgeDomains: ['research'], knowledgeDomainsDefaulted: false }]);
    const p = h.api.ensureProjectKnowledge('projects', 'curator', 1);
    st.activeProject = 'lumina';
    await p;
    eq(st.projectKnowledge, null,
      '★ an answer that arrives after the pin changed is DISCARDED — never attached to the project it is not about');
  }
}


section('§20 — P4 (v3.66.0): documents read vs the 40,000-character project budget');
// The footer's documents reading, EXECUTED through the real footer builder,
// the real readout kit and the real depth bar. What a user is served is the
// cfg's footHtml string (§11a's reason), so that is what every line reads.
{
  const foot = (used) => picker({ activeProject: 'curator', projectLastUsed: used }).api.projectListboxCfg().footHtml;
  // The ONE readout labelled "Documents", cut out of the footer string.
  const docReadout = (html) => {
    const m = html.match(/<div class="tx-readout"><span class="tx-readout-label">Foundations<\/span>[\s\S]*?<\/div>/);
    return m ? m[0] : null;
  };
  const width = (html) => { const m = /cur-depth-bar[^"]*" style="width:([\d.]+)%"/.exec(html || ''); return m ? Number(m[1]) : null; };

  // ── THE NUMERATOR IS documentChars, NOT chars ────────────────────────
  // 31,234 characters of WHOLE block, 18,400 of them documents: a bar built
  // from `chars` would read 78.1%; the honest one reads 46%.
  const html = foot({ chars: 31234, documentChars: 18400, budgetChars: 40000, notes: [] });
  const d = docReadout(html);
  ok(!!d, 'AFTER A TURN with documentChars: the footer carries a "Foundations" readout');
  eq(width(d), 46, '★ the bar is documentChars ÷ budgetChars (18,400 ÷ 40,000 = 46%), never chars ÷ budgetChars (78.1%)');
  ok(/class="cur-depth-value">18\.4k</.test(d), '…the figure on the bar is 18.4k');
  ok(/of 40k characters/.test(d), '…and the denominator is NAMED in words beside it — "of 40k characters"');
  ok(/visually-hidden"> 18,400 of 40,000 characters of documents</.test(d),
    '…and a screen reader hears the whole sentence, exact figures');
  ok(/whole block 31\.2k characters read last turn/.test(html),
    '★ the WHOLE-block figure stays, separate and labelled as the whole block, in characters');
  ok(!/whole block/.test(d), 'CONTROL: …and it is not inside the Foundations readout (two facts, two readouts)');
  ok(!/cur-depth/.test(html.replace(d, '')), '…and the whole-block figure carries NO bar — it has no denominator');

  // ── NEVER DANGER ─────────────────────────────────────────────────────
  const full = docReadout(foot({ chars: 60000, documentChars: 40000, budgetChars: 40000, notes: [] }));
  eq(width(full), 100, 'a budget-filling read draws a full bar');
  ok(!/cur-depth-danger/.test(full), '★ …and is NOT danger: the server enforces the budget by omission, so full is not over');

  // ── ABSENT IS NOT ZERO ───────────────────────────────────────────────
  /* THE REAL OLDER SERVER: v3.65.x sends `budgetChars` but no
     `documentChars`. A fixture without budgetChars could not tell "absent"
     from "no denominator" — mutation M2' (absent read as a measured 0) stayed
     green against it, which is why this one carries the budget. */
  const old = foot({ chars: 12288, budgetChars: 40000, documents: 2, notes: [] });
  eq(docReadout(old), null, '★ a reading WITHOUT documentChars (a v3.65.x server, budgetChars present) renders NO Foundations readout — never a "0"');
  ok(!/cur-depth/.test(old), '…and no bar anywhere');
  eq(docReadout(foot({ chars: 900, documentChars: 5000 })), null,
    '…nor without budgetChars: no denominator, no bar and no half-reading');
  const zero = docReadout(foot({ chars: 900, documentChars: 0, budgetChars: 40000, notes: [] }));
  ok(!!zero && /class="cur-depth-value">0</.test(zero), 'a MEASURED zero (read, held no documents) renders "0"');
  eq(width(zero), 0, '…with a zero-length bar');
  eq(docReadout(foot(null) || ''), null, 'no turn yet: no Foundations readout');

  // ── WHAT WAS LEFT OUT, IN WORDS ──────────────────────────────────────
  const one = docReadout(foot({ chars: 45000, documentChars: 39000, budgetChars: 40000,
    notes: ['1 foundation(s) did not fit the reading budget and were omitted: decisions.'] }));
  ok(/tx-readout-prov">1 document left out</.test(one), '★ one omitted document is said in words: "1 document left out"');
  const two = docReadout(foot({ chars: 45000, documentChars: 39000, budgetChars: 40000,
    notes: ['2 foundation(s) did not fit the reading budget and were omitted: a, b.',
            'A foundation was cut at the reading budget.'] }));
  ok(/2 documents left out · 1 document cut short/.test(two), '…plurals, and a cut document, each in words');
  const unrelated = docReadout(foot({ chars: 45000, documentChars: 39000, budgetChars: 40000,
    notes: ['The handoff was cut at the store\'s size cap.', '3 foundation(s) are STALE against the repository'] }));
  ok(!!unrelated && !/tx-readout-prov/.test(unrelated),
    'CONTROL: notes about OTHER things (a trimmed handoff, stale read-only copies) put nothing on the documents readout');
}
{
  // THE FORMATTER, EXECUTED: thousands of CHARACTERS, one decimal, no ".0".
  const f = new Function(extractFunction(chatSrc, 'formatCharsShort') + '\nreturn formatCharsShort;')();
  for (const [n, want] of [[0, '0'], [999, '999'], [1000, '1k'], [12288, '12.3k'], [18400, '18.4k'], [40000, '40k'], [31234, '31.2k']]) {
    eq(f(n), want, `formatCharsShort(${n})`);
  }
  eq(f(NaN), null, 'no number, no figure');
  eq(f(-1), null, 'a negative count is not a figure');
}


console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ All chat scope assertions green');
