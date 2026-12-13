// views/connect-chat.js — YOUR BRAIN › CONNECT A CHAT APP (v4.11, harness
// setup first release; owner decision D2, 2026-12-02; acceptance picture m5).
//
// The second of the two doors. A chat app — the Claude app's Chat — reads and
// writes your domains (or a Shared Brain) over The Curator's MCP. It needs TWO
// things and a question to try:
//   1. Connected            the app's own settings file, this computer only.
//                           Where The Curator can write it (the Claude app on
//                           macOS and Windows), the EXISTING installer does it:
//                           a preview of the exact change, a copy of the file
//                           kept, nothing written before Apply. Elsewhere,
//                           Copy the entry. NO NEW WRITE PATH.
//   2. Knows how to use     the my-curator skill. A chat app keeps skills on
//      The Curator          its account, which this app cannot read: the line
//                           says "can't be checked here", never green.
//   3. Try it               a question and what the answer should name. It is
//                           NOT a gate (D8: nothing branches on the calling
//                           client), so it never decides a state.
// It never asks about a project, an instruction file, a folder or a save.
//
// THE ONE DRAWER PATTERN (P7-13): kicker (Your brain · chat app) → title + ⓘ
// → the state line → the steps rail (Which app? · Connect · Add the skill · Try it; a preview until a pick) → grouped lines
// with their route labels, one action per line → a short note → footer.
// It opens at once on a skeleton; the pick list comes from the shared,
// cached install status (views/harness-catalogue.js).
//
// The markup is built by pure functions (chatDoorModel → chatDoorHtml) so
// scripts/test-harness-doors.js renders it in Node, in both modes.

import { drawerContent } from '../shared/drawer.js';
import { infoTip } from '../shared/button.js';
import { wireRows } from '../shared/row.js';
import { showToast } from '../shared/toast.js';
import { writeClipboard, markCopied } from '../shared/copy.js';
import { isPro } from '../shared/pro.js';
import { CHAT_DOOR, CHAT_OTHER_ID, pickListHtml, pickCountWords } from '../shared/harness-pick.js';
import { cachedCatalogue, cachedStatus, loadCatalogue } from './harness-catalogue.js';
import { requestPlan, requestApply, failureWords, copyPlanFor } from './mcp-install.js';
import { openReader, isCurrentReader, closeReader } from '../app.js';
import { chatDoorModel, chatDoorHtml, chatStateLine, TRY_QUESTION, CC_INPUT_ID } from './connect-chat-model.js';

export { chatDoorModel, chatDoorHtml, TRY_QUESTION } from './connect-chat-model.js';

const INPUT_ID = CC_INPUT_ID;

// ── A one-shot request, so another view can open this door (the agent
//    door's cross-link): set it, then navigate to Domains. Cleared on read. ──
let pending = false;
export function requestConnectChat() { pending = true; }
export function takeConnectChatRequest() { const p = pending; pending = false; return p; }

// ═══════════════════════════════════════════════════════════════════════════
// THE DRAWER (DOM)
// ═══════════════════════════════════════════════════════════════════════════

let door = null; // { token, s, epoch, opts }
let unwireRows = null;

/**
 * Open Your brain › Connect a chat app.
 *   o = { token, returnFocusTo, machineWord, domainCount, onAgentDoor() }
 */
export function openConnectChat(o = {}) {
  door = { token: o.token, opts: o, epoch: null, s: { step: 'pick', query: '', id: null, busy: null, error: null, plan: null, results: null } };
  paint();
  if (!cachedCatalogue()) {
    const mine = door;
    loadCatalogue().then(() => { if (door === mine) paint({ keepFocus: true }); });
  }
}

function modelNow() {
  const o = door.opts;
  return chatDoorModel(door.s, cachedCatalogue(), cachedStatus(), { pro: isPro(), machineWord: o.machineWord, domainCount: o.domainCount });
}

function paint(p = {}) {
  if (!door) return;
  if (door.epoch !== null && !isCurrentReader(door.epoch)) { door = null; return; }
  const m = modelNow();
  // The state line (v4.11.1, B): which chat apps are connected here.
  const sl = chatStateLine(cachedCatalogue(), { machineWord: door.opts.machineWord });
  door.epoch = openReader(drawerContent({
    kicker: 'chat app', brain: 'you', title: CHAT_DOOR,
    infoHtml: infoTip({ id: 'cc-dr-info', key: 'connect.chat-app' }),
    marker: sl ? sl.marker : undefined, line: sl ? sl.line : undefined,
    body: chatDoorHtml(m, { query: door.s.query }),
    returnFocusTo: door.opts.returnFocusTo || null,
  }), door.token);
  if (door.epoch === -1) { door = null; return; }
  wire(p);
}

function focusEl(id) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el && typeof el.focus === 'function') { el.focus(); return true; }
  return false;
}

function repaintList() {
  const list = document.getElementById(INPUT_ID + '-list');
  const cnt = document.getElementById(INPUT_ID + '-count');
  const m = modelNow();
  if (!list || m.step !== 'pick' || m.loading) return;
  list.innerHTML = pickListHtml(m.pick, { pro: m.pro, machineWord: m.machineWord });
  if (cnt) cnt.textContent = pickCountWords(m.pick);
}

function wire(p) {
  const root = typeof document !== 'undefined' ? document.getElementById('reader-root') : null;
  if (!root) return;
  const input = document.getElementById(INPUT_ID);
  if (input) {
    input.addEventListener('input', () => { if (door) { door.s.query = input.value; repaintList(); } });
  }
  // #reader-root outlives every paint: ONE delegated row listener at a time.
  if (unwireRows) unwireRows();
  unwireRows = wireRows(root, (id) => {
    const sid = String(id || '');
    if (!door || !isCurrentReader(door.epoch) || !sid.startsWith('pick:')) return;
    const pid = sid.slice(5);
    if (pid === CHAT_OTHER_ID) {
      door.s = { ...door.s, step: 'app', id: pid, error: null, plan: null, results: null };
      paint();
      focusEl('kit-drawer-title');
      return;
    }
    const e = (cachedCatalogue() || []).find((x) => x && x.id === pid);
    if (!e) return;
    const knowledgeOnly = Array.isArray(e.useCases) && e.useCases.length === 1 && e.useCases[0] === 'knowledge';
    if (!knowledgeOnly) { goAgentDoor(); return; }
    door.s = { ...door.s, step: 'app', id: pid, error: null, plan: null, results: null };
    paint();
    focusEl('kit-drawer-title');
  });
  // The door's own presses, and the installer's plan and results cards
  // (views/mcp-install.js renderPlanCard / renderResults: data-mcpi-act).
  root.querySelectorAll('[data-cc-act], [data-mcpi-act]').forEach((b) => {
    b.addEventListener('click', () => act(b.getAttribute('data-cc-act') || b.getAttribute('data-mcpi-act'), b));
  });
  if (p.keepFocus) return;
  if (door.s.step === 'pick') focusEl(INPUT_ID);
}

function goAgentDoor() {
  const fn = door && door.opts && door.opts.onAgentDoor;
  door = null;
  closeReader();
  if (typeof fn === 'function') fn();
}

async function copyText(text, btn) {
  // D10: the pressed control answers ("Copied ✓"); only a refusal is a toast.
  const ok = await writeClipboard(text);
  if (btn) markCopied(btn, ok);
  if (!ok) {
    showToast({ key: 'cc-copy', tone: 'danger', title: 'Could not copy', lines: ['Select it by hand:', text] });
  }
}

async function act(a, btn) {
  if (!door) return;
  const s = door.s;
  if (a === 'agent-door') { goAgentDoor(); return; }
  if (a === 'change') {
    door.s = { ...s, step: 'pick', id: null, busy: null, error: null, plan: null, results: null };
    paint();
    return;
  }
  if (a === 'copy-try') { await copyText(TRY_QUESTION, btn); return; }
  if (a === 'copy-other') {
    const snippets = (cachedStatus() || {}).manualSnippets || {};
    const text = typeof snippets['claude-desktop'] === 'string' ? snippets['claude-desktop'] : '';
    if (!text) { showToast({ key: 'cc-copy', tone: 'danger', title: 'No setup text to copy', lines: ['Close this and open it again.'] }); return; }
    await copyText(text, btn);
    return;
  }
  if (a === 'copy-entry') {
    const plan = copyPlanFor(s.id, cachedStatus(), null);
    if (!plan) { showToast({ key: 'cc-copy', tone: 'danger', title: 'No setup text to copy', lines: ['Close this and open it again.'] }); return; }
    await copyText(plan.text, btn);
    return;
  }
  if (a === 'plan') {
    if (s.busy) return;
    s.busy = 'plan'; s.error = null; paint({ keepFocus: true });
    const r = await requestPlan('install', [s.id]);
    if (!door || door.s !== s) return;
    s.busy = null;
    if (r.ok) s.plan = { action: 'install', token: r.data.token, expiresAt: r.data.expiresAt, items: r.data.items };
    else s.error = failureWords(r);
    paint({ keepFocus: true });
    return;
  }
  if (a === 'cancel') { s.plan = null; paint({ keepFocus: true }); return; }
  if (a === 'apply') {
    if (s.busy || !s.plan || !s.plan.token) return;
    s.busy = 'apply'; paint({ keepFocus: true });
    const r = await requestApply(s.plan.token);
    if (!door || door.s !== s) return;
    s.busy = null;
    if (r.ok) {
      s.results = { action: s.plan.action, planItems: s.plan.items, items: r.data.results };
      s.plan = null;
      await loadCatalogue({ fresh: true });
    } else {
      s.error = failureWords(r) + ' Preview again to continue.';
      s.plan = null;
    }
    paint({ keepFocus: true });
    return;
  }
  if (a === 'dismiss') { s.results = null; paint({ keepFocus: true }); return; }
  if (a === 'check-again') { s.results = null; await loadCatalogue({ fresh: true }); if (door && door.s === s) paint({ keepFocus: true }); return; }
  if (a === 'copy' || a === 'copy-myself') { await act('copy-entry', btn); }
}
