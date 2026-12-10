// views/connect-chat-model.js — the PURE half of Your brain › Connect a chat
// app (v4.11, owner decision D2; acceptance picture m5): the model and the
// markup, DOM-free, so scripts/test-harness-doors.js renders the drawer's body
// in Node, in both modes. The drawer itself (the reader, the presses, the
// installer calls) is views/connect-chat.js.

import { drawerGroup } from '../shared/drawer.js';
import { stepsRail } from '../shared/viz.js';
import { linkButton } from '../shared/button.js';
import { notice } from '../shared/notice.js';
import {
  CHAT_DOOR, crossLineHtml, changeLineHtml, pickModel, pickListHtml, pickStepHtml, pickSkeletonHtml, pickCountWords,
  chosenHeadHtml, chosenNoteHtml, CHAT_OTHER_ID,
} from '../shared/harness-pick.js';
import { renderPlanCard, renderResults, isInstallable, skillDownloadLink } from './mcp-install.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

/** The question to try, and the drawer's ids. */
export const TRY_QUESTION = 'What domains are in my Curator?';
export const CHAT_DOOR_ID = 'dm-connect-chat';
export const CC_INPUT_ID = 'cc-pick-q';
const INPUT_ID = CC_INPUT_ID;

/** What the answer to the try-it question should name. */
export function tryAnswerWords(domainCount) {
  if (!Number.isInteger(domainCount) || domainCount < 0) return 'the answer should name your domains';
  if (domainCount === 0) return 'the answer should say there are no domains yet';
  return 'the answer should name your ' + (domainCount === 1 ? 'one domain' : domainCount + ' domains');
}

/** The chat door's four steps (picture c1). */
export const CHAT_STEPS = Object.freeze(['Which app?', 'Connect', 'Add the skill', 'Try it']);

/**
 * The drawer's STATE LINE (v4.11.1, B; picture c1): which chat apps are
 * connected on this computer, from the same catalogue the list draws.
 */
/** The chat apps connected on this computer (labels), or null before the reading. One rule for the drawer and the sidebar foot. */
export function connectedChatApps(catalogue) {
  if (!Array.isArray(catalogue)) return null;
  const apps = catalogue.filter((e) => e && Array.isArray(e.useCases) && e.useCases.length === 1 && e.useCases[0] === 'knowledge' && e.adapter !== false);
  return apps.filter((e) => e.connected === true).map((e) => e.label);
}

/**
 * The sidebar foot's line (v4.11.2, E11): "None yet on this Mac" or "Claude
 * app connected"; null before the reading (the foot then says what it is for).
 */
export function chatFootLine(catalogue, o = {}) {
  const word = isStr(o.machineWord) ? o.machineWord : 'computer';
  const on = connectedChatApps(catalogue);
  if (!on) return null;
  if (!on.length) return 'None yet on this ' + word;
  return on.map((l) => String(l).replace(/\s*\(chat\)$/i, '')).join(', ') + ' connected';
}

export function chatStateLine(catalogue, o = {}) {
  const word = isStr(o.machineWord) ? o.machineWord : 'computer';
  const on = connectedChatApps(catalogue);
  if (!on) return null;
  if (!on.length) return { marker: { kind: 'off', word: 'Not set up' }, line: 'No chat app connected on this ' + word };
  return { marker: { kind: 'ready', word: 'Ready' }, line: on.join(', ') + ' on this ' + word };
}

/**
 * THE MODEL (pure).
 *   s = { step: 'pick'|'app', id, query, busy, error, plan, results }
 *   catalogue  the install status's catalogue, or null while it loads
 *   status     the full install status (tools, platform, manualSnippets), or null
 *   o = { pro, machineWord, domainCount }
 */
export function chatDoorModel(s, catalogue, status, o = {}) {
  const word = isStr(o.machineWord) ? o.machineWord : 'computer';
  const st = s || { step: 'pick' };
  const m = { step: st.step === 'app' ? 'app' : 'pick', pro: o.pro === true, machineWord: word, loading: !Array.isArray(catalogue) };
  // v4.11.1 (B, picture c1): "Teach it" → "Add the skill".
  const steps = CHAT_STEPS;
  if (m.step === 'pick') {
    m.rail = steps.map((label) => ({ label, state: 'todo' }));
    m.pick = m.loading ? null : pickModel(catalogue, { door: 'knowledge', query: st.query, pro: m.pro });
    return m;
  }
  // v4.11.2 (E4): "Another app that can use add-ons (MCP)" — nothing to
  // install here; the setup text to paste (the standard mcpServers entry, the
  // one the Claude app's file takes), then the skill and the question.
  if (st.id === CHAT_OTHER_ID) {
    m.other = true;
    const snippets = status && status.manualSnippets && typeof status.manualSnippets === 'object' ? status.manualSnippets : {};
    m.otherText = isStr(snippets['claude-desktop']) ? snippets['claude-desktop'] : '';
    m.rail = steps.map((label, i) => ({ label, state: i < 1 ? 'done' : i === 1 ? 'now' : 'todo', sub: i === 0 ? 'Another app' : undefined }));
    m.error = isStr(st.error) ? st.error : null;
    m.connect = {
      kind: 'off', title: 'Connected to The Curator',
      sub: 'paste this into the app’s add-on (MCP) settings · this ' + word + ' only · then restart the app',
      action: m.otherText ? { kind: 'primary', label: 'Copy the setup text', attrs: { 'data-cc-act': 'copy-other' } } : null,
      extraHtml: m.otherText ? '<div class="kit-pick-copy"><pre data-part="other-setup">' + esc(m.otherText) + '</pre></div>' : '',
    };
    if (!m.otherText) m.connect.sub = 'the setup text is not here yet · close this and open it again';
    m.plan = null; m.results = null; m.busy = null; m.noteHtml = '';
    m.skill = { kind: 'unknown', unseen: true, title: 'Knows how to use The Curator',
      sub: 'the my-curator skill · if the app takes skills, add it there · it can’t be checked here' };
    m.tryIt = { title: 'Try it', sub: 'Ask this in a new conversation; ' + tryAnswerWords(o.domainCount) + '.', question: TRY_QUESTION };
    return m;
  }
  const e = m.other ? null : (catalogue || []).find((x) => x && x.id === st.id) || null;
  m.entry = e;
  const row = status && Array.isArray(status.tools) ? status.tools.find((t) => t && t.id === st.id) : null;
  const connected = !!(e && e.connected);
  const platform = status && status.platform;
  // V-1 (a): after the pick, the step you are on is `now` (a ring), never ◆.
  const at = connected ? 2 : 1;
  m.rail = steps.map((label, i) => ({ label, state: i < at ? 'done' : i === at ? 'now' : 'todo',
    sub: i === 0 && e ? e.label : undefined }));
  m.error = isStr(st.error) ? st.error : null;
  // 1 · CONNECTED — today's installer where it can write, else the entry to copy.
  const installable = !!(row && isInstallable(row, platform));
  const needsUpdate = !!(row && row.status === 'needs-update');
  m.connect = {
    kind: connected && !needsUpdate ? 'ready' : needsUpdate ? 'needs-you' : 'off',
    title: 'Connected to The Curator',
    sub: (e ? e.label.replace(/\s*\(chat\)$/i, '') + '’s settings file' : 'the app’s settings file') + ' · this ' + word + ' only',
    action: connected && !needsUpdate ? null
      : installable ? { kind: 'primary', label: needsUpdate ? 'Update it' : 'Connect', attrs: { 'data-cc-act': 'plan' } }
        : row ? { kind: connected ? 'secondary' : 'primary', label: 'Copy the entry', attrs: { 'data-cc-act': 'copy-entry' } } : null,
    after: installable && !connected ? 'You see what changes first, and a copy of the file is kept. Then quit and reopen the app.' : '',
  };
  m.plan = st.plan || null;
  m.results = st.results || null;
  m.busy = st.busy || null;
  // 2 · KNOWS HOW TO USE THE CURATOR — the skill on the app's account: unseeable here.
  m.skill = {
    kind: 'unknown', unseen: true,
    title: 'Knows how to use The Curator',
    sub: 'the my-curator skill · kept on your Claude account, so it can’t be checked here · upload it in Claude: Customize → Skills',
  };
  // 3 · TRY IT — a question, never a gate.
  m.tryIt = { title: 'Try it', sub: 'Ask this in a new conversation; ' + tryAnswerWords(o.domainCount) + '.', question: TRY_QUESTION };
  m.noteHtml = e ? chosenNoteHtml(e) : '';
  return m;
}

/** THE MARKUP (pure). `infoHtml` TRUSTED. */
export function chatDoorHtml(m, o = {}) {
  // Before a pick the rail is a PREVIEW: numbers only, nothing marked (V-1 a).
  const rail = stepsRail({ label: CHAT_DOOR, kind: m.step === 'pick' ? 'preview' : 'todo', steps: m.rail });
  // ONE quiet line to the other door (B; picture c1).
  const cross = crossLineHtml('knowledge');
  if (m.step === 'pick') {
    const list = m.loading ? pickSkeletonHtml() : pickListHtml(m.pick, { pro: m.pro, machineWord: m.machineWord });
    // ONE layout with the agent door: rail → question, search, list → cross.
    // R1 (v4.11.2 fix round, c1): one section gap between the rail, the
    // question and the line to the other door — the agent door's rhythm.
    return '<div class="cc-door kit-pick-door" data-door="knowledge">' + rail
      + pickStepHtml({ door: 'knowledge', inputId: INPUT_ID, query: o.query || '', listHtml: list, countWords: m.loading ? '' : pickCountWords(m.pick) })
      + cross + '</div>';
  }
  const e = m.entry;
  const planHtml = m.results ? renderResults(m.results, [], null)
    : m.plan ? renderPlanCard(m.plan, [], m.busy) : '';
  const groups = drawerGroup({
    label: 'Connect and add the skill', route: 'this ' + m.machineWord,
    rows: [
      { kind: m.connect.kind, title: m.connect.title, sub: [m.connect.sub, m.connect.after].filter(Boolean).join(' · '),
        action: m.plan || m.results ? null : m.connect.action, extraHtml: planHtml || m.connect.extraHtml || '' },
      { kind: m.skill.kind, unseen: m.skill.unseen, title: m.skill.title, sub: m.skill.sub,
        extraHtml: skillDownloadLink('my-curator', 'Download the skill') },
    ],
  }) + drawerGroup({
    label: 'Try it', route: 'a question, not a check',
    rows: [{ kind: 'off', title: m.tryIt.title, sub: m.tryIt.sub, action: { kind: 'secondary', label: 'Copy', attrs: { 'data-cc-act': 'copy-try' } },
      extraHtml: '<div class="kit-pick-copy"><pre data-part="try-question">' + esc(m.tryIt.question) + '</pre></div>' }],
  });
  // After a pick: step 1 ✓ with the app's name, and Change goes back (B).
  const change = changeLineHtml('knowledge');
  return '<div class="cc-door" data-door="knowledge">' + rail + change
    + (e ? chosenHeadHtml(e, { pro: m.pro }) : '')
    + (m.error ? notice({ tone: 'error', title: 'That did not finish.', line: m.error }) : '')
    + groups + m.noteHtml + cross + '</div>';
}

