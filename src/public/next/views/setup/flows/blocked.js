// views/setup/flows/blocked.js — WHY THERE IS NO CONNECT BUTTON, WHERE THE BUTTON WOULD BE (v4.21.1, P14).
//
// The Claude app is connected by its settings file, and the planner (setup-install/plan.js) refuses that
// file in a closed list of cases. Until v4.21.1 the refusal was one grey row above "Let my agent do it",
// which a chat app cannot do, and beside two skill downloads, which looked like the whole job.
//
// This is the one table: every code → what to do, in plain words, and the one control that goes on. The
// server's own sentence for the code (setup-install/words.js) is the reason; it is never replaced, except
// where the steps already say all of it (`why`). scripts/test-setup-blocked.js reads the codes out of the
// planner's source: a new code without an entry here turns it red. A code this app does not know still
// gets the server's sentence, the by-hand steps and a control (REST).
//
// Nothing here decides what may be written: that stays the planner's. PURE: no DOM, no fetch.

import { button } from '../../../shared/button.js';
import { liveLine } from '../page.js';
import { techText } from '../parts.js';
import { SETUP_WORDS } from '../model.js';
import { esc, words, mainActs, TELL } from './common.js';

const CLAUDE = 'claude-desktop';
/** How the Claude app is quit fully, per system. */
export const QUIT = Object.freeze({
  win32: 'Quit it fully: right-click its icon in the tray, beside the clock, and press <b>Quit</b>. Closing its window is not enough.',
  darwin: 'Quit it fully: press <b>⌘Q</b>. Closing its window is not enough.',
  other: 'Quit it fully, not just its window.',
});
const quitOn = (os) => QUIT[os] || QUIT.other;
const AGAIN = 'Come back here and press <b>' + SETUP_WORDS.checkAgain + '</b>.';
const CONFIG = '<b>Settings › Developer › Edit Config</b>';

const again = (title, steps, why) => Object.freeze({ next: 'again', title, steps, why });
const quit = Object.freeze({ next: 'quit', title: 'Quit the Claude app first', steps: (os) => [quitOn(os), 'Come back here and press the button below.'], why: 'The Claude app reads its settings only when it starts, so The Curator waits until it has quit.' });
const hand = Object.freeze({ next: 'hand', title: 'Add The Curator to the Claude app yourself',
  steps: (os) => ['Press <b>Copy the entry</b>.', 'In the Claude app, open ' + CONFIG + ', add the entry to that file and save it.', quitOn(os) + ' Then open it again.'] });
const correct = again('The Claude app’s settings file needs a correction', (os) => ['In the Claude app, open ' + CONFIG + ', correct that file and save it.', quitOn(os), AGAIN]);

/** Every code that can withhold Connect for the Claude app → its next step. */
export const BLOCKED = Object.freeze({
  config_not_found: again('Open the Claude app once first', (os) => ['Open the Claude app and sign in.', quitOn(os), AGAIN], 'The Claude app makes its settings file when it is first opened, and there is none on this computer yet.'),
  app_running: quit,
  claude_app_running: quit,
  config_moving: again('The Claude app is not ready yet', () => ['Open the Claude app and wait a minute.', AGAIN]),
  not_detected: again('Install the Claude app first', (os) => ['Install the Claude app on this computer, open it and sign in.', quitOn(os), AGAIN]),
  launcher_missing: again('Reopen The Curator first', () => ['Quit The Curator. If it runs from your Downloads folder, move it to Applications.', 'Open The Curator again and press <b>' + SETUP_WORDS.checkAgain + '</b>.']),
  no_home: again('Reopen The Curator first', () => ['Quit The Curator and open it again.', 'Press <b>' + SETUP_WORDS.checkAgain + '</b>.']),
  read_only: again('The Claude app’s settings file is locked', (os) => ['In the Claude app, open ' + CONFIG + ' to find the file, and take off its <b>Read-only</b> mark.', quitOn(os), AGAIN]),
  unopenable: again('The Claude app’s settings file can’t be opened', (os) => ['Close any other program that has the file open.', quitOn(os), AGAIN]),
  invalid_json: correct, not_object: correct, servers_not_object: correct, duplicate_key: correct,
  config_ambiguous: hand, config_unverified: hand, config_unconfirmed: hand, appdata_unknown: hand,
  outside_home: hand, location_unverified: hand, no_writer: hand, symlink: hand, not_regular: hand,
  too_large: hand, jsonc: hand, number_precision: hand, structure_changed: hand,
});
const REST = hand;
/** These stop every agent harness alike, and no prompt can help. */
const EVERY_HARNESS = Object.freeze(['launcher_missing', 'no_home']);

/** What withholds Connect in this plan → { code, next, title, why, steps } | null. Pure. */
export function blockedOf(plan) {
  const items = plan && Array.isArray(plan.items) ? plan.items : [];
  const it = items.find((i) => i && i.part === 'mcp' && i.action === 'refuse');
  // Something else can still be written here (another harness's skills): that preview keeps its own Connect and its reasons.
  if (!it || items.some((i) => i && (i.action === 'add' || i.action === 'update'))) return null;
  const code = String(it.reason || '');
  if ((it.harness || String(it.id || '').slice(4)) !== CLAUDE && EVERY_HARNESS.indexOf(code) === -1) return null;
  const b = Object.prototype.hasOwnProperty.call(BLOCKED, code) ? BLOCKED[code] : REST;
  return { code, next: b.next, title: b.title, why: b.why || words(it.words, false) || 'The Curator can’t write the Claude app’s settings here.', pro: words(it.words, true), steps: b.steps(plan.platform) };
}

/**
 * The reason, the steps and the one control. `o` = { busy, same (the last Check again found the same),
 * card (drawn inside an agent's card, which has its own frame) }.
 */
export function blockedHtml(b, o) {
  const x = o || {};
  const go = b.next === 'quit' ? { label: 'Connect after quitting Claude', id: x.card ? 'su-card-do' : 'su-connect-quit', attrs: { 'data-su-act': 'continue' } }
    : b.next === 'hand' ? { label: 'Copy the entry', icon: 'copy', id: 'su-copy-entry', attrs: { 'data-su-act': 'copy', 'data-su-copy': 'entry' } }
      : { label: SETUP_WORDS.checkAgain, id: 'su-check-again', attrs: { 'data-su-act': 'continue' } };
  if (x.busy && b.next !== 'hand') { go.label = 'Checking…'; go.disabled = true; }
  const rest = b.next !== 'hand' ? []
    : [x.card ? { kind: 'secondary', label: SETUP_WORDS.checkAgain, id: 'su-check-again', disabled: !!x.busy, attrs: { 'data-su-act': 'continue' } } : { kind: 'secondary', label: 'Check it now', id: 'su-check', attrs: { 'data-su-act': 'check' } }];
  const body = '<p class="su-card-t" id="su-blocked-t" tabindex="-1">' + esc(b.title) + '</p>' +
    '<p class="su-card-s">' + esc(b.why) + '</p>' + techText(b.pro && b.pro !== b.why ? b.pro : '') +
    '<ol class="su-num">' + b.steps.map((t) => '<li>' + t + '</li>').join('') + '</ol>' +
    (x.same && !x.busy ? liveLine('su-line', 'Checked just now: it is still the same.', 'status', ' data-never-pro' + TELL) : '');
  return x.card ? '<div class="su-blocked" data-su-blocked="' + esc(b.code) + '" data-never-pro>' + body + '<div class="su-card-acts">' + button(Object.assign({ kind: 'primary' }, go)) + rest.map(button).join('') + '</div></div>'
    : '<section class="su-nextcard su-blocked" data-su-blocked="' + esc(b.code) + '" aria-labelledby="su-blocked-t" data-never-pro>' + body + mainActs(go, null, rest) + '</section>';
}
