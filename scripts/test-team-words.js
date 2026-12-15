#!/usr/bin/env node
/**
 * test-team-words.js — OFFLINE. v4.19.0 package W (CONTRACT-v4190 §1, §6, §10, Amendment O1).
 *
 *   §1 the approved sentences, word for word (the contract's text; only the apostrophe is typographic)
 *   §2 refusal codes: every code of S-API.md and the contract has a sentence AND a way forward; no code on screen in Simple
 *   §3 the closed marker vocabulary: the two words added, in the right kind (Ready to start is never amber)
 *   §4 docs/glossary.md carries every new word and every retired word, once
 *
 * Mutation: delete one entry of REFUSAL_WORDS (a code without a sentence) → §2 red; add a code to the list below
 * that words.js does not know → §2 red.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as W from '../src/public/next/shared/words.js';
import { MARKER_WORDS, MARKER_KINDS, setStrictVocab, marker } from '../src/public/next/shared/status.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (Array.isArray(d) ? d.join('\n      ') : d)); } }
const section = (t) => console.log('\n' + t);
const eq = (a, b, m) => ok(a === b, m, a === b ? undefined : 'got:      ' + a + '\n      expected: ' + b);

section('§1 the approved sentences');
{
  eq(W.TEAM_START.title, 'Work with other people', 'start: title');
  eq(W.TEAM_START.intro, 'This becomes a Team project: one list of tasks, and everyone works with their own agents.', 'start: intro');
  eq(W.TEAM_START.stays, 'Stays private: your brief, your full handoffs, your pages and your keys.', 'start: what stays private');
  eq(W.TEAM_START.planner('Claude Code'), 'Your agent Claude Code, on this computer, writes the tasks and gives them out. You can change this later.', 'start: the planner');
  eq(W.TEAM_START.trust(), 'Only for people you trust: everyone in this Shared Brain can read all of this, and could change it. The Curator warns you if someone changes another person’s part.', 'start: trust');
  eq(W.TEAM_START.trust({ newPeople: true }), 'Only for people you trust: everyone you invite can read all of this, and could change it. The Curator warns you if someone changes another person’s part.', 'start: trust, new people');
  eq(W.TEAM_START.trust({ warns: false }), 'Only for people you trust: everyone in this Shared Brain can read all of this, and could change it.', 'start: trust without the last sentence (the live test failed)');
  eq(W.TEAM_START.seesIdentityDetail('Ana Kos', ['MacBook Pro', 'Mac mini']), 'Ana Kos · MacBook Pro, Mac mini', 'start: your name, agents and computers');
  eq(W.TEAM_START.step1Body, 'The Curator cannot do this for you. Without it, they cannot open the team’s folder. Ask them for their GitHub username first.', 'start: step 1');
  eq(W.TEAM_START.orgNote('acme-demo'), 'Invite them as members of the organization “acme-demo”. When they have accepted, give them the role “Write” in the repository’s settings.', 'start: organization');
  eq(W.TEAM_START.personalNote('search-team'), 'Add them as collaborators of the repository “search-team”.', 'start: personal account');
  eq(W.invitationText({ owner: 'Ana Kos', project: 'ticket-search', download: 'D', code: 'sbi_x' }),
    'Ana Kos invites you to work on the project “ticket-search” with The Curator.\n1. You need The Curator 4.19 or later: D\n2. Open Setup, choose Join a Team project, and paste this invite code: sbi_x\nIf you are new to the team, GitHub also sends you an email. Accept that invitation first.', 'the invitation');
  eq(W.TEAM_PLACE.tokenWhat, 'A GitHub token is a password that GitHub makes for one app. With it, The Curator opens the team’s folder on GitHub in your name. It stays on this computer.', 'place: what a token is');
  eq(W.TEAM_PLACE.tokenChoose('acme-demo', 'search-team'), 'On GitHub, choose: the organization “acme-demo”, only the repository “search-team”, and “Contents: Read and write”.', 'place: which token');
  eq(W.TEAM_PLACE.broadBody('search-team'), 'The repository “search-team” is in a personal account. For that, GitHub has only the older kind of GitHub token (“classic”, with “repo” ticked). Give it an end date, and delete it on GitHub when you leave the team.', 'place: the broad token');
  eq(W.TEAM_PLACE.mustApprove('acme-demo'), 'The owner of the organization “acme-demo” must approve your GitHub token first. Ask them, then press Check and continue.', 'place: waits for approval');
  eq(W.TEAM_JOIN.emailNote, 'GitHub also sent you an email. Accept that invitation first. No email? Ask the person who invited you.', 'join: the email');
  eq(W.TEAM_JOIN.agentDetail('Codex', 'ThinkPad'), 'Codex on ThinkPad, and how far your tasks are', 'join: agent and computer');
  eq(W.TEAM_JOIN.noWork, 'Joining starts no work. You accept each task yourself.', 'join: no work');
  eq(W.TEAM_NO_ACCESS.head, 'GitHub does not let you in yet.', 'no access: head');
  eq(W.TEAM_NO_ACCESS.alreadyAccepted('acme-demo').detail, 'Create the GitHub token again. The organization “acme-demo” may have to approve it.', 'no access: organization only');
  eq(W.TEAM_NO_ACCESS.messageNote('ben-demo'), 'The message contains your GitHub username, ben-demo.', 'no access: the note');
  eq(W.TEAM_NO_ACCESS.noWrite, 'You can read the team’s folder, but not write to it. Ask the person who invited you for the role “Write”.', 'no access: read but not write');
  eq(W.TEAM_TASKS.plansMine('Claude Code', ['Ben', 'Cara']), 'Your Claude Code plans the tasks · Ben and Cara work with you.', 'tasks: yours');
  eq(W.TEAM_TASKS.plansTheirs('Ana', 'Claude Code', ['Cara']), 'Ana’s Claude Code plans the tasks · you and Cara work with Ana.', 'tasks: theirs');
  eq(W.TEAM_TASKS.asOfLine([{ label: 'Ben', age: '14 min ago' }, { label: 'Cara', age: '3 days ago' }]), 'As of their last update: Ben 14 min ago · Cara 3 days ago', 'tasks: as of their last update');
  eq(W.TEAM_TASKS.line('Ben', 'Codex', 'ThinkPad'), 'Ben · Codex · ThinkPad', 'tasks: person · agent harness · computer');
  eq(W.TEAM_TASKS.line('', 'Codex', 'ThinkPad'), 'Codex · ThinkPad', 'tasks: your own agents without a person');
  eq(W.TEAM_TASKS.reviewPerson('Ben Ito'), 'review: Ben Ito', 'tasks: review by a person');
  eq(W.TEAM_TASKS.reviewYours('Codex'), 'review: your Codex', 'tasks: review by your agent');
  eq(W.TEAM_TASKS.askedTitle('Ana Kos', 'T-009', 'Highlight matches'), 'Ana Kos asks you to do T-009 Highlight matches', 'tasks: asked');
  eq(W.TEAM_TASKS.askedDetail('14 min ago'), '14 min ago. Your agents do nothing until you accept.', 'tasks: asked, detail');
  eq(W.TEAM_TASKS.writtenBy('Ana', 'Claude Code', '14 min ago'), 'Written by Ana’s agent Claude Code, 14 min ago', 'tasks: drawer, written by');
  eq(W.TEAM_TASKS.acceptExplain('Ana'), 'Accept: this agent may work on the text above, and Ana sees that you took the task. If the text changes, you are asked again. Decline: the task goes back to Ana.', 'tasks: what Accept and Decline do');
  eq(W.TEAM_TASKS.reviewAsked('Ana Kos', 'T-006', 'Filter chips'), 'Ana Kos asks your agent to review T-006 Filter chips', 'tasks: a review is asked');
  eq(W.WAITS_TO_ACCEPT('Ben'), 'waits for Ben to accept', 'a line on a task: waits for ‹person› to accept');
  eq(W.TEAM_LEAVE.givenTitle('Ana'), 'Your open task goes back to Ana', 'leave: given back');
  eq(W.TEAM_LEAVE.givenDetail(['T-009']), 'T-009, with your last handoff, so someone can go on', 'leave: given back, detail');
  eq(W.TEAM_LEAVE.staysInTitle('Platform team'), 'You stay in the Shared Brain “Platform team”', 'leave: stays in the Shared Brain');
  eq(W.TEAM_LEAVE.deleteSent, 'Delete it from GitHub · others may keep copies', 'leave: delete what you sent');
  eq(W.TEAM_LEAVE.lastStep, 'Last step: delete the GitHub token.', 'leave: last step');
  eq(W.TEAM_REMOVE.title('Cara Lund'), 'Remove Cara Lund from the project', 'remove: title');
  eq(W.TEAM_REMOVE.comeBackDetail('Cara', ['T-007', 'T-008']), 'T-007 and T-008, with Cara’s last handoffs', 'remove: tasks come back');
  eq(W.TEAM_REMOVE.stillRead('Cara'), 'Cara can still read the project on GitHub.', 'remove: can still read');
  eq(W.TEAM_REMOVE.stillReadBody('Cara', 'Platform team'), 'To stop that, remove Cara on GitHub too. Cara then also loses the Shared Brain “Platform team”.', 'remove: close GitHub too');
  eq(W.TEAM_WRONG_PERSON.title('Cara Lund', 'Ben Ito'), 'Cara Lund changed something that belongs to Ben Ito', 'wrong person: title');
  eq(W.TEAM_WRONG_PERSON.detail('5 min ago', 'Ben'), '5 min ago, GitHub reports. Your agents do not use this change; they keep Ben’s own version.', 'wrong person: detail');
  eq(W.HOME_WORDS.backupOff, 'handoffs travel only when you back up', 'home: backup off');
  eq(W.HOME_WORDS.nodeOk('1 min ago'), 'kept in step · checked 1 min ago', 'home: kept in step · checked');
  eq(W.HOME_WORDS.newerSavedTitle(2), '2 computers saved newer handoffs', 'home: needs, newer handoffs');
  eq(W.HOME_WORDS.newerSavedDetail(['ticket-search', 'docs-site']), 'Projects ticket-search and docs-site · Back up now brings them here', 'home: needs, projects');
  eq(W.HOME_WORDS.waitsForMerge('T-007'), 'T-007 waits for your merge', 'home: waits for your merge');
  eq(W.HOME_WORDS.foundJoin('Ana Kos', 'ticket-search'), 'Ana Kos works on the project “ticket-search” with this team · Join…', 'home: finding a project');
  eq(W.READY_WORDS.readAgo('5 min ago'), 'read the project 5 min ago', 'ready: read');
  eq(W.READY_WORDS.readShort('5 min ago'), 'read 5 min ago', 'ready: read, short (owner C5)');
  eq(W.READY_WORDS.nothingToFix, 'Nothing to fix. Start it once on this computer.', 'ready: nothing to fix');
  eq(W.READY_WORDS.sayContinueLong, 'Say “continue” in it. Once it has read the project, it shows Can continue.', 'ready: say continue');
  eq(W.READY_WORDS.noSaveHere, 'No save from here yet. It saves when it has something to hand over.', 'ready: read but never saved');
  eq(W.WIDGET_WORDS.connection, 'Your computers are kept in step', 'widget: the connection');
  eq(W.WIDGET_WORDS.connectionDetail('1 min ago', 'Mac mini', '9 min ago'), 'checked 1 min ago · Mac mini changed 9 min ago', 'widget: checked · changed');
  eq(W.WIDGET_WORDS.peopleLine([{ name: 'Ben Ito', age: '14 min ago' }, { name: 'Cara Lund', age: '3 days ago' }]), 'Ben Ito 14 min ago · Cara Lund 3 days ago', 'widget: people');
  eq(W.WIDGET_WORDS.peopleDetail, 'your team, as of their last update', 'widget: people, detail');
  eq(W.WIDGET_WORDS.laneOffDetail('20 hr ago'), 'as of its backup 20 hr ago · keep in step…', 'widget: lane off');
  eq(W.WIDGET_WORDS.moreInHome(2), '2 more in Home', 'widget: more in Home');
  eq(W.TEAM_GLOSS.pullRequest, 'A pull request is a finished change that waits on GitHub. Merging it puts it into the project.', 'gloss: pull request, merge');
  eq(W.TEAM_GLOSS.repository, 'a folder on GitHub that only people you invite can open', 'gloss: repository');
  eq(W.WAITING_FOR_GITHUB, 'waiting for GitHub to confirm', 'Amendment O1');
  eq(W.UNNAMED_COMPUTER, 'Unnamed computer', 'Unnamed computer');
  eq(W.READY_TO_START, 'Ready to start', 'Ready to start');
}

section('§2 refusals: a sentence and a way forward, never a code in Simple');
{
  // The codes of S-API.md §3 and CONTRACT §6 (written out here on purpose: a code dropped from words.js is red).
  const codes = ['team-needs-write', 'token-waiting', 'not-owner', 'removed', 'team-newer', 'config_unreadable',
    'team-exists', 'invalid-repo', 'invalid-person', 'invalid-name', 'unknown-agent', 'own-project', 'invalid-key', 'key-in-use', 'team-off',
    'owner-cannot-leave', 'unknown-person', 'cannot-remove-yourself', 'no-change', 'not-offered', 'changed', 'invalid-answer',
    'invalid-project', 'unknown-project', 'unknown-state-project', 'readonly', 'invalid-expect', 'moved', 'stopped', 'locked',
    'backup_failed', 'io', 'unsafe-path', 'invalid-backup', 'team-project', 'team-bad-path', 'team-over-cap', 'no-team-project',
    'invalid-computer', 'machine-unavailable', 'wrong-harness', 'not-orchestrator', 'spec-newer', 'spec-unreadable', 'unexpected_fields', 'no-access', 'no-write'];
  const missing = codes.filter((c) => !Object.prototype.hasOwnProperty.call(W.REFUSAL_WORDS, c));
  ok(missing.length === 0, 'every code has a sentence (' + codes.length + ' codes)', missing);
  const extra = W.REFUSAL_CODES.filter((c) => !codes.includes(c));
  ok(extra.length === 0, 'and words.js holds no code this suite does not know', extra);
  const ctx = { owner: 'Ana Kos', person: 'Ben Ito', other: 'Codex', harness: 'Codex' };
  const bad = [];
  for (const c of codes) {
    const w = W.refusalWords(c, ctx);
    if (!w.simple || w.simple.length < 12) bad.push(c + ': no sentence');
    if (!w.act || w.act.length < 6) bad.push(c + ': no way forward');
    // a code-shaped token (kebab-case or snake_case) never reaches Simple; a one-word code is only ever shown in Pro, in brackets
    if (/\b[a-z]+[-_][a-z]+(?:[-_][a-z]+)*\b/.test((w.simple + ' ' + w.act).replace(/read-only|e\.g\./g, '')) || (w.simple + w.act).includes('(' + c + ')')) bad.push(c + ': a code on screen');
    if (!w.pro.includes('(' + c + ')')) bad.push(c + ': Pro does not name the code');
    if (/[.]{2}|undefined|null|\[object/.test(w.simple + w.act + w.pro)) bad.push(c + ': a broken sentence');
  }
  ok(bad.length === 0, 'each: a sentence, a way forward, no code in Simple, the code in Pro', bad);
  eq(W.refusalWords('team-needs-write').simple, 'This GitHub token can only read. Working in a team needs one that can also write.', 'the contract’s own words: team-needs-write');
  eq(W.refusalWords('token-waiting').simple, 'The organization’s owner must approve this GitHub token first.', 'the contract’s own words: token-waiting');
  eq(W.refusalWords('not-owner', { owner: 'Ana Kos' }).simple, 'Only Ana Kos can change that.', 'the contract’s own words: not-owner');
  eq(W.refusalWords('removed', { owner: 'Ana Kos' }).simple, 'Ana Kos removed you from this project. Your copy stays on this computer.', 'the contract’s own words: removed');
  eq(W.refusalWords('team-newer', { person: 'Ben' }).simple, 'Ben uses a newer version. Update The Curator to see their work.', 'the contract’s own words: team-newer');
  const unk = W.refusalWords('some-code-nobody-knows');
  ok(unk.simple && unk.act && !unk.simple.includes('nobody') && !unk.act.includes('nobody'), 'an unknown code gets the plain fallback, never the code, in Simple');
  ok(W.refusalWords(undefined).pro === W.refusalWords(undefined).simple, 'no code at all: nothing to add in Pro');
  ok(W.refusalWords('not-owner').simple === 'Only the owner can change that.', 'a missing name reads naturally');
}

section('§3 the marker vocabulary');
{
  setStrictVocab(true);
  ok(MARKER_WORDS.off.includes('Ready to start') && !MARKER_WORDS['needs-you'].includes('Ready to start'), '"Ready to start" is the ring (off), never ◆');
  ok(MARKER_WORDS.waiting.includes('Waiting for GitHub to confirm') && !MARKER_WORDS['needs-you'].some((w) => /GitHub/.test(w)), '"Waiting for GitHub to confirm" is the quiet grey dot, never amber');
  ok(/Ready to start/.test(marker('off', { word: 'Ready to start' })) && /Waiting for GitHub to confirm/.test(marker('waiting', { word: 'Waiting for GitHub to confirm' })), 'both draw');
  let threw = false;
  try { marker('needs-you', { word: 'Held back' }); } catch (_) { threw = true; }
  ok(threw, 'a word outside the closed list still throws ("Held back" is not a marker word)');
  ok(MARKER_KINDS.join() === 'ready,needs-you,working,off,unknown,error,waiting,update,info', 'no new kind: the nine kinds');
  setStrictVocab(null);
}

section('§4 the glossary');
{
  const g = readFileSync(path.join(ROOT, 'docs/glossary.md'), 'utf8');
  for (const t of ['Owner', 'Invitation', 'Accept · Decline', 'waits for ‹person› to accept', 'as of their last update', 'last change ‹age›', 'kept in step · checked ‹age›', 'Unnamed computer', 'Ready to start', 'waiting for GitHub to confirm', 'Repository', 'Pull request · Merge']) {
    const n = g.split('\n').filter((l) => l.startsWith('| ' + t + ' |')).length;
    ok(n === 1, 'the glossary names "' + t + '" once');
  }
  const coming = g.slice(g.indexOf('## Coming next'));
  ok(!/Team project/.test(coming), '"Team project" moved out of Coming next');
  ok(/Copy message for ‹person›/.test(coming) && /Messages \(AgentLink\)/.test(coming), 'the AgentLink entries stay in Coming next');
  const retired = g.slice(g.indexOf('## Retired in v4.19.0'), g.indexOf('## Coming next'));
  ok(W.RETIRED_WORDS_V419.filter((w) => w !== 'Shared project').every((w) => retired.includes(w) || /first/.test(w)), 'every retired word of v4.19.0 is in the glossary’s table');
  ok(g.split('\n').filter((l) => /^\| Team project \|/.test(l)).length === 1, '"Team project" is one row');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
