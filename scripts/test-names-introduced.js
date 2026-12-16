#!/usr/bin/env node
/**
 * test-names-introduced.js — OFFLINE. v4.19.0 (CONTRACT-v4190 §1.1, §16): the owner's rule for names.
 *
 * "A name never stands alone." The name of a Shared Brain, project, repository, organization or
 * domain is introduced by what it is (in quotes in a sentence; Project ticket-search as a row's
 * title). A name never goes on a button. Two people with one first name show full names.
 *
 *   §1 every named sentence of shared/words.js, rendered with a sentinel: it is introduced every time
 *   §2 hostile names: very long (never cut in a sentence), a brain named like a person, a project
 *      with its brain's name, quotes and direction characters inside a name
 *   §3 buttons carry no name (people and task numbers may)
 *   §4 two people with one first name
 *   §5 the source: no hand-quoted name outside the helpers; no word of §1.2's last line in Simple
 *
 * Mutations (restore by file copy, shasum): a bare brain name in TEAM_JOIN.found; the sentence helper
 * returning the bare name; a button that takes a project name; personLabel always the first name.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as W from '../src/public/next/shared/words.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (Array.isArray(d) ? d.join('\n      ') : d)); } }
const section = (t) => console.log('\n' + t);

const KIND = /(?:Shared Brain|project|Project|Projects|repository|organization|domain) [“]?$/;
/** Every occurrence of `name` in `text`, with whether it is introduced by what it is. */
function lonely(text, name) {
  const out = [];
  let i = -1;
  let n = 0;
  while ((i = text.indexOf(name, i + 1)) !== -1) {
    n++;
    const before = text.slice(0, i);
    // a list of projects: "Projects ticket-search and docs-site" — the second name follows the first
    const list = /^(?:Projects) /.test(text.slice(Math.max(0, before.lastIndexOf('Projects')), before.length + 1)) && /Projects [^·]*$/.test(before);
    if (!KIND.test(before) && !list) out.push(text.slice(Math.max(0, i - 25), i + name.length + 5));
  }
  return { n, out };
}
const SENT = 'Zq-Name-Sentinel';

section('§1 every named sentence introduces its name');
{
  const list = W.namedSentences({ brain: SENT, project: SENT, repo: SENT, org: SENT, domain: SENT });
  ok(list.length >= 18, 'the guard reads ' + list.length + ' named sentences');
  const bare = [];
  for (const [id, text] of list) {
    const r = lonely(text, SENT);
    if (r.n === 0) bare.push(id + ': the name is not in the sentence at all');
    for (const o of r.out) bare.push(id + ': “' + o + '”');
  }
  ok(bare.length === 0, 'every occurrence of a name is introduced by what it is', bare);
  const quoted = list.filter(([id]) => !/^(home\.(needsProject|newerSavedDetail|usedBy)|widget\.lastWorking)$/.test(id));
  ok(quoted.every(([, t]) => t.includes('“' + SENT + '”')), 'in a sentence the name is in typographic quotes (only the row titles and short lines go without)');
  const rows = W.namedSentences({ brain: SENT, project: SENT, repo: SENT, org: SENT, domain: SENT }).filter(([id]) => /needsProject|newerSavedDetail|usedBy|lastWorking/.test(id));
  ok(rows.every(([, t]) => !t.includes('“' + SENT)), 'a row’s title and a short line carry no quotes: "Project ticket-search"');
  ok(W.projectRow('ticket-search') === 'Project ticket-search' && W.projectsRow(['ticket-search', 'docs-site']) === 'Projects ticket-search and docs-site' && W.projectPlain('docs-site') === 'project docs-site', 'the row forms are the contract’s');
  ok(W.brainQ('Platform team') === 'Shared Brain “Platform team”' && W.projectQ('ticket-search') === 'project “ticket-search”' && W.repoQ('search-team') === 'repository “search-team”' && W.orgQ('acme-demo') === 'organization “acme-demo”' && W.domainQ('Code') === 'domain “Code”', 'one helper per kind, typographic quotes');
  ok(W.brainQ('') === 'Shared Brain' && W.projectQ(null) === 'project', 'no name: the kind alone, never empty quotes');
  // every approved sentence with a name, with the contract's own example names
  ok(W.TEAM_START.existingDetail('Platform team') === 'in your Shared Brain “Platform team”', 'start: in your Shared Brain “Platform team”');
  ok(W.TEAM_JOIN.found('ticket-search', 'Platform team') === '✓ Project “ticket-search”, in the Shared Brain “Platform team”', 'join: ✓ Project “ticket-search”, in the Shared Brain “Platform team”');
  ok(W.TEAM_JOIN.copyDetail('Code') === 'is kept in your domain “Code”', 'join: is kept in your domain “Code”');
  ok(W.TEAM_NO_ACCESS.message('ticket-search', 'ben-demo') === 'I cannot open the project “ticket-search” yet. Please give me access on GitHub. My GitHub username is ben-demo.', 'no access: the message to copy');
  ok(W.invitationText({ owner: 'Ana Kos', project: 'ticket-search', download: 'https://example.test/d', code: 'sbi_x' }).split('\n')[0] === 'Ana Kos invites you to work on the project “ticket-search” with The Curator.', 'the invitation’s first line');
  ok(W.HOME_WORDS.usedBy('ticket-search') === 'used by your project ticket-search', 'Team’s brain: used by your project ticket-search');
  ok(W.WIDGET_WORDS.lastWorking('Codex', 'docs-site', '3 hr ago') === 'last: Codex on project docs-site, 3 hr ago', 'widget: last: Codex on project docs-site, 3 hr ago');
}

section('§2 hostile names');
{
  const long = 'Platform team of the northern warehouse and the whole shipping department '.repeat(6).trim();
  const r = W.namedSentences({ brain: long, project: long, repo: long, org: long, domain: long });
  ok(r.every(([id, t]) => t.includes(W.cleanName(long))), 'a very long name is never cut in a sentence (' + W.cleanName(long).length + ' characters, every sentence whole)');
  ok(W.namedSentences({ brain: long, project: long, repo: long, org: long, domain: long }).every(([id, t]) => lonely(t, W.cleanName(long)).out.length === 0), 'and still introduced');
  const c = W.clipName(long, 28);
  ok(c.clipped && c.full === W.cleanName(long) && Array.from(c.text).length === 28 && c.text.endsWith('…'), 'lists and cards may clip: the full name stays beside it, for hover');
  ok(W.clipName('Short', 28).text === 'Short' && !W.clipName('Short', 28).clipped, 'a short name is not clipped');
  // a brain named like a person
  const person = W.namedSentences({ brain: 'Ana Kos', project: 'ticket-search', repo: 'r', org: 'o', domain: 'd' });
  ok(person.filter(([id]) => /staysIn|teamBox|existingDetail|join\.found/.test(id)).every(([, t]) => /Shared Brain “Ana Kos”/.test(t)), 'a Shared Brain named like a person is "Shared Brain “Ana Kos”", never bare Ana Kos');
  ok(W.TEAM_REMOVE.stillReadBody('Cara', 'Cara Lund') === 'To stop that, remove Cara on GitHub too. Cara then also loses the Shared Brain “Cara Lund”.', 'a brain named like the person removed: the person is a name, the brain is introduced');
  // a project with its brain's name
  const same = W.TEAM_JOIN.found('Platform team', 'Platform team');
  ok(same === '✓ Project “Platform team”, in the Shared Brain “Platform team”', 'a project with its brain’s name: each introduced by its own kind');
  ok(lonely(W.HOME_WORDS.foundJoin('Ana Kos', 'Platform team') + ' ' + W.HOME_WORDS.teamBoxTitle('Platform team'), 'Platform team').out.length === 0, 'and in Home');
  // characters that would break the quoting or the line
  ok(W.cleanName('Say “hi”‮\n now') === 'Say ’hi’ now', 'quotes, direction and line characters inside a name cannot break the quoting');
  ok(W.projectQ('a"b') === 'project “a’b”', 'a straight quote in a name is made safe');
}

section('§3 a name never goes on a button');
{
  const buttons = [W.TEAM_START.button, W.TEAM_START.copyInvitation, W.TEAM_START.orgButton, W.TEAM_START.personalButton, W.TEAM_JOIN.button, W.TEAM_JOIN.change, W.TEAM_LEAVE.button,
    W.TEAM_PLACE.createRepo, W.TEAM_PLACE.createToken, W.TEAM_PLACE.checkContinue, W.TEAM_NO_ACCESS.tryAgain, W.TEAM_NO_ACCESS.copyMessage, W.TEAM_WRONG_PERSON.see, W.TEAM_WRONG_PERSON.use, W.TEAM_WRONG_PERSON.keep,
    W.TEAM_TASKS.decline, W.TEAM_REMOVE.openList, W.TEAM_START.inviteMore, W.HOME_WORDS.door];
  ok(buttons.every((b) => typeof b === 'string' && b && !/[“”]/.test(b)), 'no button label holds a quoted name (' + buttons.length + ' buttons)');
  ok(W.TEAM_JOIN.button === 'Join the project' && W.TEAM_LEAVE.button === 'Leave the project' && W.TEAM_START.button === 'Start the Team project', '"Join the project", "Leave the project", "Start the Team project"');
  ok(W.TEAM_TASKS.accept('T-009') === 'Accept T-009' && W.TEAM_TASKS.acceptAll(3) === 'Accept all 3', 'a task number may be on a button');
  ok(W.TEAM_REMOVE.button('Cara Lund', ['Ana Kos', 'Ben Ito', 'Cara Lund']) === 'Remove Cara', 'a person may be on a button: "Remove Cara"');
  ok(W.TEAM_REMOVE.title('Cara Lund') === 'Remove Cara Lund from the project', 'and the title says the full name');
}

section('§4 two people with the same first name');
{
  const people = ['Ana Kos', 'Ben Ito', 'Ben Ray', 'Cara Lund'];
  ok(W.personLabel('Ben Ito', people) === 'Ben Ito' && W.personLabel('Ben Ray', people) === 'Ben Ray', 'two Bens: full names');
  ok(W.personLabel('Cara Lund', people) === 'Cara' && W.personLabel('Ana Kos', people) === 'Ana', 'the others stay first names');
  ok(W.personLabel('ben ito', ['Ben Ito', 'BEN RAY']) === 'ben ito', 'the first name is compared without case');
  ok(W.TEAM_REMOVE.button('Ben Ray', people) === 'Remove Ben Ray', 'the button too: "Remove Ben Ray"');
  ok(W.TEAM_TASKS.plansMine('Claude Code', ['Ben Ito', 'Ben Ray']) === 'Your Claude Code plans the tasks · Ben Ito and Ben Ray work with you.', 'the Tasks line');
  ok(W.TEAM_TASKS.plansTheirs('Ana', 'Claude Code', ['Cara']) === 'Ana’s Claude Code plans the tasks · you and Cara work with Ana.', 'the contract’s Tasks line for a member');
  ok(W.personLabel('ben-demo', ['ben-demo', 'ben-demo']) === 'ben-demo', 'two equal names: the caller passes the GitHub login and it shows whole');
  ok(W.personLabel('Solo', ['Solo']) === 'Solo' && W.personLabel('', []) === '', 'one person, no person: total');
}

section('§5 the source');
{
  const src = readFileSync(path.join(ROOT, 'src/public/next/shared/words.js'), 'utf8');
  const sec = src.slice(src.indexOf('PACKAGE W · THE WORDS OF TEAM PROJECTS')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const quotes = [...sec.matchAll(/“([^”]*)”/g)].map((m) => m[1]);
  const allowed = new Set(['', 'Write', 'continue', 'classic', 'repo', 'Contents: Read and write', "' + cleanName(name) + '", 'Platform team', 'Ana Kos', 'ticket-search', 'acme-demo']);
  const stray = quotes.filter((x) => !allowed.has(x));
  ok(stray.length === 0, 'no name is quoted by hand: every “…” in the Team words is a helper or a fixed word', stray);
  const dirty = W.NEVER_IN_SIMPLE.filter((w) => {
    const leaves = [];
    const walk = (v) => { if (typeof v === 'string') leaves.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); else if (typeof v === 'function') { try { walk(v('Ana Kos', 'Platform team', 'T-009', 'x')); } catch (_) { /* shape */ } } };
    for (const k of ['TEAM_START', 'TEAM_PLACE', 'TEAM_JOIN', 'TEAM_NO_ACCESS', 'TEAM_TASKS', 'TEAM_LEAVE', 'TEAM_REMOVE', 'TEAM_WRONG_PERSON', 'HOME_WORDS', 'READY_WORDS', 'WIDGET_WORDS']) walk(W[k]);
    for (const f of Object.values(W.REFUSAL_WORDS)) { const o = f({ owner: 'Ana Kos', person: 'Ben Ito' }); walk(o.simple); walk(o.act); }
    return leaves.some((t) => new RegExp('(^|[^A-Za-z])' + w + '([^A-Za-z]|$)').test(t));
  });
  ok(dirty.length === 0, '"Held back", "orchestrator", "activity", "scope", "branch", "pushed" appear in no Team sentence', dirty);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
