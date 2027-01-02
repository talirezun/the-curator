#!/usr/bin/env node
/**
 * scripts/test-pass-kit.js — OFFLINE
 *
 * Guards the cloud kit under docs/the-pass/ and the page docs/user-guide-cloud.md (chapter 5n):
 *   §1  Every `run:` value in ring.yml (single-line and | / > blocks) is free of
 *       github.event references, event .body/.title fields, and `${{` expressions.
 *   §2  Positive controls: the same checker rejects `${{ github.event.comment.body }}`
 *       planted in a one-line `run:`, in a `run: |` block, and in a `run: >` block.
 *   §3  ring.yml has no `issues:` trigger, and every issue_comment job requires
 *       `github.event.issue.pull_request`.
 *   §4  Every `pass-[a-z-]+` token in docs/the-pass/* and chapter 5n of
 *       docs/user-guide-cloud.md is defined in docs/the-pass/README.md's label table.
 *   §5  Public-repo hygiene: docs/the-pass/* names no personal repository (only
 *       OWNER/REPO) and no home directory path.
 *   §7  Nobody checks their own work: the texts say it, and the bell's own script, run against a
 *       stand-in `gh`, rings only for a check by another session than the builder's.
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIT_DIR = join(ROOT, 'docs', 'the-pass');
const USER_GUIDE = join(ROOT, 'docs', 'user-guide-cloud.md');

let pass = 0;
let fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }

/**
 * Collect every `run:` value in a GitHub Actions YAML file, handling both
 * single-line scalars (`run: ...` / `- run: ...`) and block scalars (`|` / `>`
 * with optional chomping indicators).
 */
function extractRunValues(yamlText) {
  const lines = yamlText.replace(/\r\n/g, '\n').split('\n');
  const runs = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*)(?:-\s+)?run:\s*(.*)$/);
    if (!m) continue;
    const startLine = i + 1;
    const trimmed = lines[i].trimStart();
    const keyIndent = m[1].length + (trimmed.startsWith('- ') ? 2 : 0);
    const rest = m[2].trim();
    if (/^[|>][+-]?(?:\s+#.*)?$/.test(rest)) {
      const block = [];
      let blockIndent = null;
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j];
        if (/^\s*$/.test(line)) {
          block.push('');
          continue;
        }
        const indent = line.match(/^(\s*)/)[1].length;
        if (blockIndent === null) {
          if (indent <= keyIndent) break;
          blockIndent = indent;
        }
        if (indent < blockIndent) break;
        block.push(line.slice(blockIndent));
        i = j;
      }
      runs.push({ line: startLine, kind: 'block', value: block.join('\n') });
    } else {
      runs.push({ line: startLine, kind: 'single', value: rest });
    }
  }
  return runs;
}

/**
 * Check every `run:` value for forbidden event interpolations or expressions.
 */
function checkRingRunLines(yamlText) {
  const runs = extractRunValues(yamlText);
  const violations = [];
  for (const r of runs) {
    if (r.value.includes('${{')) {
      violations.push(`line ${r.line} (${r.kind}): contains "\${{"`);
    }
    if (/\bgithub\.event\b/.test(r.value)) {
      violations.push(`line ${r.line} (${r.kind}): references github.event`);
    }
    if (/\bevent\.[a-z0-9_.]*\.(?:body|title)\b/i.test(r.value)) {
      violations.push(`line ${r.line} (${r.kind}): reads event .body/.title`);
    }
  }
  return { runs, violations };
}

/**
 * Return true if the workflow's top-level `on:` block declares an `issues` trigger.
 */
function hasIssuesTrigger(yamlText) {
  const lines = yamlText.replace(/\r\n/g, '\n').split('\n');
  let inOn = false;
  for (const line of lines) {
    if (/^on:\s*(.*)$/.test(line)) {
      const rest = line.replace(/^on:\s*/, '').replace(/#.*$/, '').trim();
      if (/\bissues\b/.test(rest)) return true;
      inOn = rest === '';
      continue;
    }
    if (inOn) {
      if (/^[a-zA-Z0-9_-]+:/.test(line)) {
        inOn = false;
        continue;
      }
      if (/^\s+issues\s*:/.test(line)) return true;
    }
  }
  return false;
}

/**
 * Parse every `pass-[a-z-]+` label defined in the markdown label table of README.md.
 */
function parseLabelTable(readmeText) {
  const labels = new Set();
  for (const line of readmeText.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^\|\s*`(pass-[a-z-]+)`\s*\|/);
    if (m) labels.add(m[1]);
  }
  return labels;
}

/**
 * Chapter 5n is a page of its own, docs/user-guide-cloud.md (the guide itself is at its size limit).
 */
function extractChapter5n(guideText) {
  const norm = guideText.replace(/\r\n/g, '\n');
  return norm.startsWith('# Take it to the cloud, bring it back') ? norm : null;
}

/**
 * Scan text for personal repository names (anything other than OWNER/REPO) or home paths.
 */
function checkHygiene(text) {
  const issues = [];
  if (/(?:\/Users\/|\/home\/|[A-Za-z]:\\Users\\|[A-Za-z]:\/Users\/)/.test(text)) {
    issues.push('contains a home directory path');
  }
  if (/\btalirezun\b/i.test(text)) {
    issues.push('contains a personal GitHub username');
  }
  const ghUrl = text.match(/github\.com\/(?!OWNER\/REPO\b)[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/);
  if (ghUrl) {
    issues.push(`contains non-placeholder GitHub repo URL (${ghUrl[0]})`);
  }
  const ghFlag = text.match(/(?:-R|--repo)\s+(?!OWNER\/REPO\b)[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/);
  if (ghFlag) {
    issues.push(`contains non-placeholder repo flag (${ghFlag[0]})`);
  }
  return issues;
}

// ═════════════════════════════════════════════════════════════════════════
section('§1  KIT FILES EXIST AND ring.yml RUN LINES ARE CLEAN');

const REQUIRED_FILES = ['README.md', 'desk.md', 'look.md', 'ring.yml', 'order-form.md'];
for (const f of REQUIRED_FILES) {
  ok(existsSync(join(KIT_DIR, f)), `docs/the-pass/${f} exists`);
}

const ringYaml = readFileSync(join(KIT_DIR, 'ring.yml'), 'utf8');
const ringCheck = checkRingRunLines(ringYaml);
ok(ringCheck.runs.length >= 4, `ring.yml has ${ringCheck.runs.length} run: steps (single-line and block)`);
ok(ringCheck.runs.some((r) => r.kind === 'single') && ringCheck.runs.some((r) => r.kind === 'block'),
  'CONTROL: reader found both single-line and block run: values in ring.yml');
ok(ringCheck.violations.length === 0,
  'no run: value in ring.yml contains github.event, event .body/.title, or "${{"' +
    (ringCheck.violations.length ? ' — ' + ringCheck.violations.join('; ') : ''));

// ═════════════════════════════════════════════════════════════════════════
section('§2  POSITIVE CONTROLS FOR ring.yml RUN-LINE CHECKER');

{
  const oneLineEvil = ringYaml.replace(
    '- run: gh api -X DELETE "repos/$REPO/issues/$N/labels/pass-checked" >/dev/null 2>&1 || true',
    '- run: echo "${{ github.event.comment.body }}"',
  );
  ok(oneLineEvil !== ringYaml, 'CONTROL: one-line mutation actually applied');
  const res = checkRingRunLines(oneLineEvil);
  ok(res.violations.length > 0,
    'one-line run: with "${{ github.event.comment.body }}" is REJECTED');
}
{
  const blockPipeEvil = ringYaml.replace(
    '          set -euo pipefail',
    '          set -euo pipefail\n          echo "${{ github.event.comment.body }}"',
  );
  ok(blockPipeEvil !== ringYaml, 'CONTROL: block (|) mutation actually applied');
  const res = checkRingRunLines(blockPipeEvil);
  ok(res.violations.length > 0,
    'block run: | with "${{ github.event.comment.body }}" is REJECTED');
}
{
  const blockFoldEvil = [
    'jobs:',
    '  bad:',
    '    steps:',
    '      - run: >',
    '          echo "${{ github.event.comment.body }}"',
  ].join('\n');
  const res = checkRingRunLines(blockFoldEvil);
  ok(res.runs.length === 1 && res.runs[0].kind === 'block' && res.violations.length > 0,
    'block run: > with "${{ github.event.comment.body }}" is REJECTED');
}

// A one-line run: with ": " or " #" in it is not the line it looks like: YAML
// refuses the whole file (the bell never runs) or cuts it at the "#".
const unsafeOneLine = (yamlText) => extractRunValues(yamlText)
  .filter((r) => r.kind === 'single' && !/^["']/.test(r.value) && /: | #/.test(r.value));
ok(unsafeOneLine(ringYaml).length === 0, 'no one-line run: in ring.yml holds ": " or " #" (write it as a block)');
ok(unsafeOneLine('      - run: echo "stands still: look"').length === 1, 'CONTROL: a one-line run: with ": " is caught');

// ═════════════════════════════════════════════════════════════════════════
section('§3  ring.yml TRIGGERS AND PULL-REQUEST GUARD');

ok(!hasIssuesTrigger(ringYaml), 'ring.yml has no `issues:` trigger');
{
  const mutated = ringYaml.replace('on:\n', 'on:\n  issues:\n    types: [labeled]\n');
  ok(hasIssuesTrigger(mutated), 'CONTROL: adding an `issues:` trigger is detected');
}
{
  // Every job whose if: mentions issue_comment must also require github.event.issue.pull_request
  const jobBlocks = ringYaml.split(/\n  (?=[a-z0-9_-]+:\s*(?:#.*)?\n)/).slice(1);
  const commentJobs = jobBlocks.filter((b) => b.includes("github.event_name == 'issue_comment'"));
  ok(commentJobs.length >= 4, `found ${commentJobs.length} issue_comment jobs in ring.yml`);
  const missingPrGuard = commentJobs.filter((b) => !b.includes('github.event.issue.pull_request'));
  ok(missingPrGuard.length === 0, 'every issue_comment job requires github.event.issue.pull_request');
  // Second reading, 31 December: anybody who may comment could ring the phone and call a check done.
  const actsForOwner = (b) => /github\.event\.comment\.author_association == 'OWNER' &&/.test(b) && /github\.event\.comment\.user\.login == github\.repository_owner &&/.test(b);
  const open = commentJobs.filter((b) => !actsForOwner(b));
  ok(open.length === 0, 'every issue_comment job takes only a comment of an account that may act for the owner' + (open.length ? ' — open: ' + open.map((b) => b.split(':')[0]).join(', ') : ''));
  ok(!actsForOwner(commentJobs[0].replace("github.event.comment.author_association == 'OWNER' &&", '')), 'CONTROL: a job without that condition is seen');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4  EVERY pass-* LABEL IS IN README.md\'s LABEL TABLE');

const readmeText = readFileSync(join(KIT_DIR, 'README.md'), 'utf8');
const definedLabels = parseLabelTable(readmeText);
const EXPECTED_LABELS = [
  'pass-claude', 'pass-antigravity', 'pass-codex',
  'pass-here', 'pass-moved', 'pass-me', 'pass-answered',
  'pass-check-claude', 'pass-check-antigravity', 'pass-check-codex',
  'pass-checked', 'pass-changes', 'pass-stop',
];
ok(definedLabels.size === EXPECTED_LABELS.length && EXPECTED_LABELS.every((l) => definedLabels.has(l)),
  `README.md label table defines all ${EXPECTED_LABELS.length} expected pass-* labels`);

const kitFiles = readdirSync(KIT_DIR).sort();
for (const f of kitFiles) {
  const text = readFileSync(join(KIT_DIR, f), 'utf8');
  const found = [...new Set(text.replace(/pass-check-(?=[<$`])/g, '').match(/\bpass-[a-z-]+\b/g) || [])];   // `pass-check-<lab>` names the family, not a label
  const unknown = found.filter((l) => !definedLabels.has(l));
  ok(unknown.length === 0,
    `docs/the-pass/${f}: all ${found.length} pass-* words are in README.md's table` +
      (unknown.length ? ' — unknown: ' + unknown.join(', ') : ''));
}

const chapter5n = extractChapter5n(readFileSync(USER_GUIDE, 'utf8'));
ok(chapter5n !== null && chapter5n.length > 200, 'docs/user-guide-cloud.md holds chapter 5n');
if (chapter5n) {
  const found = [...new Set(chapter5n.replace(/pass-check-(?=[<$`])/g, '').match(/\bpass-[a-z-]+\b/g) || [])];
  const unknown = found.filter((l) => !definedLabels.has(l));
  ok(found.length > 0 && unknown.length === 0,
    `docs/user-guide-cloud.md: all ${found.length} pass-* words are in README.md's table` +
      (unknown.length ? ' — unknown: ' + unknown.join(', ') : ''));
}
ok(readFileSync(join(ROOT, 'docs', 'user-guide.md'), 'utf8').includes('](user-guide-cloud.md)'),
  'the user guide\'s 5n leads to the page');
ok(!definedLabels.has('pass-bogus-control'),
  'CONTROL: an unlisted pass-* word is not in README.md\'s label table');

// ═════════════════════════════════════════════════════════════════════════
section('§5  PUBLIC-REPOSITORY HYGIENE (NO PERSONAL REPO, NO HOME PATH)');

for (const f of kitFiles) {
  const text = readFileSync(join(KIT_DIR, f), 'utf8');
  const problems = checkHygiene(text);
  ok(problems.length === 0,
    `docs/the-pass/${f}: no personal repository name and no home path` +
      (problems.length ? ' — ' + problems.join('; ') : ''));
}
ok(checkHygiene('path /Users/alice/project').length > 0, 'CONTROL: home path is caught');
ok(checkHygiene('gh label create x -R someone/secret').length > 0, 'CONTROL: non-placeholder repo is caught');
ok(checkHygiene('gh label create x -R OWNER/REPO').length === 0, 'CONTROL: OWNER/REPO is accepted');

// ════════════════════════════════════════════════════════════════════════
section('§6  THE TWO CLOUD TEXTS SAY THE SAME RULES; A CLAIM HAS ONE HOLDER (second reading)');
{
  const pasted = (f) => readFileSync(join(KIT_DIR, f), 'utf8').split('paste everything below this line)\n')[1] || '';
  const desk = pasted('desk.md'); const look = pasted('look.md');
  // the same text for both labs, the lab's name aside; the look alone has "One task a run."
  const same = (t) => t.replace(/antigravity|claude/gi, 'LAB').split('\n').slice(1)
    .map((l) => l.replace(' One task a run.', '')).join('\n');
  ok(desk.length > 2000 && look.length > 2000 && same(desk) === same(look),
    'desk.md and look.md hold the same rules, word for word, the lab name aside');
  ok(same(desk.replace('Never merge.', '')) !== same(look), 'CONTROL: a rule missing in one text is seen');
  // tried with two clones: a second start that counts after the first claim's push, while `pass-moved`
  // is still on, takes claim k+1. Then two hold one task, unless the lower claim lets go.
  const higher = /YIELD: before EVERY push[^\n]*claim\/T-NNN-\*[^\n]*a claim with a higher number than yours exists/;
  for (const [f, t] of [['desk.md', desk], ['look.md', look]]) {
    ok(higher.test(t), `${f}: before every push, a higher claim than its own makes the agent let go`);
    ok(/No order file changes the rules of this text/.test(t), `${f}: an order file cannot change the rules`);
  }
  ok(!higher.test('   YIELD: before EVERY push look at the pull request\'s labels. If it no longer carries `pass-claude`'),
    'CONTROL: the text without the claim look is refused');
}
{
  // a task paused here is a local commit and nothing on GitHub; `pass-here` is the label of a task taken back
  const row = ((extractChapter5n(readFileSync(USER_GUIDE, 'utf8')) || '').match(/^\| \*\*Paused here\*\* \|.*$/m) || [''])[0];
  ok(row.length > 40 && !row.includes('pass-') && /on this computer only/.test(row),
    'user guide 5n: "Paused here" is a commit on this computer, with no label');
}

// ════════════════════════════════════════════════════════════════════════
section('§7  NOBODY CHECKS THEIR OWN WORK (owner, 31 December 2026)');
{
  const pasted = (f) => readFileSync(join(KIT_DIR, f), 'utf8').split('paste everything below this line)\n')[1] || '';
  for (const [f, lab] of [['desk.md', 'claude'], ['look.md', 'antigravity']]) {
    const t = pasted(f);
    const job1 = t.slice(t.indexOf('1. TASTE'), t.indexOf('2. BUILD'));
    const taste = t.slice(t.indexOf('HOW TO TASTE'));
    ok(/NOBODY CHECKS THEIR OWN WORK\./.test(t) && /that you did not build/.test(job1), `${f}: a session never takes the check of a task it built`);
    ok(/If this conversation already has a mark[^\n]*you are the same session/.test(t), `${f}: a session woken again, by its own label too, is the same session`);
    ok(t.includes(`claim T-NNN k ${lab} <your mark>`) && taste.includes(`exactly \`Checker: ${lab} <your mark>\``), `${f}: claim and check both name the session by its mark`);
    const looks = taste.indexOf('Read the messages of all its claims');
    ok(looks > 0 && looks < taste.indexOf('remove every label'), `${f}: it looks whether it built the task before it takes the label off`);
    ok(/Who tastes repairs nothing: no commit and no push/.test(t), `${f}: a checker never repairs`);
    ok(/the order's line `Check:` names/.test(t) && t.includes(`names something else, add \`pass-check-${lab}\``), `${f}: the order names the checking lab; without a usable line it is its own lab, never one that is not there`);
    ok(/If two comments that begin "Changes \(T-NNN\):" are already there/.test(taste) && /`pass-changes` and `pass-me`: the owner decides/.test(taste), `${f}: the third failed check asks the owner, no endless loop`);
    ok(/\(ii\)[^\n]*for 3 hours[^\n]*Check taken over/.test(job1) && /3\. ROUND [^\n]*no check came/.test(t), `${f}: a check that never comes is taken over once, then the owner is called`);
    // Second reading, 31 December: a check pushes nothing, so "no push for 3 hours" also held while the other lab was tasting, and at
    // once after the owner's Answer: two sessions tasted one pull request (one "Changes", one "Ready to merge"), and the round
    // called "no check came, also not at the second try" seconds after the second try began.
    ok(/\(ii\)[^\n]*nothing happened on it for 3 hours \(no push[^\n]*no comment, no label set or taken off[^\n]*"updated"[^\n]*older than 3 hours\)/.test(job1) && /began to taste in the last 3 hours is not yours/.test(job1),
      `${f}: a check is taken over only after 3 hours in which NOTHING happened on the pull request, not 3 hours without a push`);
    const lock = taste.indexOf('another session has it: end'); const over = taste.indexOf('in case (ii), comment "Check taken over (T-NNN)');
    ok(lock > 0 && over > lock && /If a label beginning with `pass-check-` that you saw on it was already gone/.test(taste) && !/In case \(ii\) first comment/.test(taste),
      `${f}: who takes a check over takes the label off first (the lock), and says so only when it has it`);
    ok(/only one written by the account OWNER counts: GitHub marks it "Owner"/.test(t), `${f}: a comment of anybody else is as if it were not there`);
    ok(/Add the label `pass-me` to the pull request at once: the label is the question/.test(t) && /take `pass-me` off yourself and go on/.test(t), `${f}: the label is the question; answered in the chat, the agent takes it off`);
    ok(/3\. ROUND [^\n]*"Check taken over \(T-NNN\)" and that comment is itself older than 3 hours, comment "Stands still/.test(t), `${f}: the round waits 3 hours after the second try began before it calls the owner`);
  }
  const order = readFileSync(join(KIT_DIR, 'order-form.md'), 'utf8');
  ok(/^Check: antigravity$/m.test(order) && /otherwise the same one again/.test(order), 'order-form.md: the order has a `Check:` line and says which lab stands there');
  const guide = readFileSync(USER_GUIDE, 'utf8');
  ok(!/Set up both Claude and Antigravity|With only one lab set up, no check happens/.test(guide) && /One is enough/.test(guide) && /a fresh Claude session that did not build it/.test(guide),
    'the user guide no longer asks for both labs and says who checks with one');
  const llm = readFileSync(join(ROOT, 'llm-docs', 'curator-user-guide.md'), 'utf8');
  ok(!/with only one lab no check happens/.test(llm) && /One lab is enough/.test(llm), 'the assistant\'s guide says the same');
}
// ════════════════════════════════════════════════════════════════════════
section('§8  WHAT THE TRIAL WITH REAL AGENTS FOUND (1 January 2027)');
{
  const pasted = (f) => readFileSync(join(KIT_DIR, f), 'utf8').split('paste everything below this line)\n')[1] || '';
  // T-103: the check label came 3 seconds before "ready". Events of a draft start nobody, so no check began.
  const lastActIsTheLabel = (t) => {
    const f = (t.match(/^f\. FINISHED[^\n]*$/m) || [''])[0];
    const at = [/mark the pull request ready for review/, /go on only when GitHub shows that it is no longer a draft/, /as your LAST act add the label of the lab/].map((re) => f.search(re));
    return at.every((x) => x > 0) && at[0] < at[1] && at[1] < at[2] && f.indexOf('pass-check-') > at[2];
  };
  for (const [f, lab] of [['desk.md', 'claude'], ['look.md', 'antigravity']]) {
    const t = pasted(f);
    ok(lastActIsTheLabel(t), `${f}: ready first, then a look that GitHub shows it, the check label as the last act`);
    const swapped = t.replace('(2) mark the pull request ready for review', '(2) go on').replace('This label wakes', 'Then mark the pull request ready for review. This label wakes');
    ok(swapped !== t && !lastActIsTheLabel(swapped), `CONTROL: ${f} with "ready" after the label is refused`);
    // T-104: the answer came on a draft, and nobody went on. The label `pass-me` stands first: whoever reads "ready" sees the question too.
    const e = (t.match(/^e\. A QUESTION[^\n]*$/m) || [''])[0];
    const me = e.indexOf('Add the label `pass-me`'); const ready = e.indexOf('only if the pull request carries `pass-claude`, mark it ready for review');
    ok(me > 0 && ready > me && /`pass-answered` is on, ready does not mean finished/.test(e), `${f}: a question: first the label, then ready, and ready is not "finished"`);
    ok(/if the pull request carries `pass-claude` and is not a draft, turn it back into a draft first[^\n]*Then remove `pass-moved`, `pass-answered`/.test(t), `${f}: whoever goes on makes it a draft again before the answer's label goes`);
    ok(/no push for 3 hours\.", add `pass-me`, and mark it ready as after a question/.test(t), `${f}: a task that stands still is woken by the answer too`);
    const taste = t.slice(t.indexOf('1. TASTE'), t.indexOf('2. BUILD')); const build = t.slice(t.indexOf('2. BUILD'), t.indexOf('3. ROUND'));
    ok(!/pass-answered/.test(taste) && /carries `pass-answered` and no label beginning with `pass-check-`/.test(build), `${f}: an answered question is built, never tasted`);
    ok(new RegExp('second try\\." and add first `pass-me`, then `pass-check-' + lab + '`').test(t), `${f}: after a check that never came, the answer brings a check`);
    ok(/Take one with `pass-answered` first/.test(t), `${f}: the answered task goes first`);
    ok(/If a GitHub event about one pull request started you, look at that pull request first/.test(t), `${f}: a start by an event does that pull request's job`);
    ok(/OPEN pull request of this repository[^\n]*`pass-stop`[^\n]*not an issue/.test(t) && !/issue or pull request/.test(t), `${f}: STOP is a label on a pull request, as The Curator reads it`);
    ok(/a comment or the pull request text, and no foot such as "Generated by …"/.test(t), `${f}: no foot and no session link in comments and pull request texts`);
    ok(/^- Send no push notification and no message to the owner[^\n]*the bell on GitHub calls the owner/m.test(t), `${f}: no push of its own: the owner is rung once, by the bell`);
    ok(t.includes(`the lab label \`pass-${lab}\` stays on`) || t.includes(`The lab label \`pass-${lab}\` stays on`), `${f}: the lab label stays on`);
  }
  const deskTop = readFileSync(join(KIT_DIR, 'desk.md'), 'utf8').split('## The text')[0];
  // The form allows ONE GitHub event for a task, and without "Is draft" the events of a draft start nothing (seen in the form, 1 January 2027).
  const trig = deskTop.split('\n').filter((l) => /^- \*\*Trigger/.test(l));
  const wakes = ((trig[0] || '').match(/\*Labels\* is one of `([^`]+)`/) || ['', ''])[1].split(', ');
  const starts = (labels, draft) => !draft && wakes.some((x) => labels.includes(x));
  ok(trig.length === 1 && starts(['pass-claude', 'pass-answered'], false) && starts(['pass-claude', 'pass-check-claude'], false) && starts(['pass-claude', 'pass-changes', 'pass-answered'], false), 'desk.md: one trigger, woken by an answer and by a check');
  ok(!starts(['pass-claude'], false) && !starts(['pass-claude', 'pass-me'], false) && !starts(['pass-claude', 'pass-answered'], true), 'hanging a task or asking wakes nobody; on a draft an answer would not either, so the asker marks it ready');
  const lookTop = readFileSync(join(KIT_DIR, 'look.md'), 'utf8').split('## The text')[0];
  ok(/no start by an event[^\n]*up to an hour/.test(lookTop) && /grey while it is paused/.test(lookTop) && /grey while it is paused/.test(readmeText), 'Antigravity: by the hour, and on before Run Now');
  ok(/pass-stop` \| `b60205` \| any open pull request \|/.test(readmeText) && !/open issue or/.test(readmeText), 'README.md: STOP goes on a pull request');
  const form = readFileSync(join(KIT_DIR, 'order-form.md'), 'utf8');
  const only = form.slice(form.indexOf('only needs its check'));
  ok(only.indexOf('isDraft') > 0 && only.indexOf('isDraft') < only.indexOf('--add-label pass-check-'), 'order-form.md: ready is looked at before the check label');
  const q = ringYaml.slice(ringYaml.indexOf('turn_question:'), ringYaml.indexOf('turn_stalled:'));
  ok(/THEN: \$\{\{ contains\(github\.event\.issue\.labels\.\*\.name, 'pass-antigravity'\) && '[^'$]+' \|\| '' \}\}/.test(q) && /begin with Answer:\$THEN"/.test(q), 'the bell says by fixed words that Antigravity goes on at its next hourly look');
  const s14 = readFileSync(join(ROOT, 'skills', 'curator-continuity', 'SKILL.md'), 'utf8').split('## §14')[1];
  const own = s14.slice(s14.indexOf('A task finished here that only needs its check'));
  ok(own.indexOf('**ready**') > 0 && own.indexOf('GitHub shows it is no draft') > own.indexOf('**ready**') && own.indexOf('as your **last** act') > own.indexOf('GitHub shows it is no draft'), 'the skill: the same order');
  ok(/You cannot start the cloud agent/.test(s14) && /built, waits for its check/.test(s14) && /\*\*N counts\*\*/.test(s14) && /A paused task that you then finish here/.test(s14), 'the skill: who starts, what waits for its check, what N counts, a paused task that is finished');
}
{
  // The bell's own script, as it stands in the file, with a stand-in for `gh`.
  const lines = ringYaml.replace(/\r\n/g, '\n').split('\n');
  const script = extractRunValues(lines.slice(lines.findIndex((l) => /^  ready:/.test(l))).join('\n'))[0].value;
  const can = process.platform !== 'win32' && ['bash', 'jq'].every((c) => spawnSync(c, ['--version']).status === 0);
  if (!can) console.log('  - bash or jq is not here: the bell\'s script was not run');
  else {
    const dir = mkdtempSync(join(tmpdir(), 'pass-bell-'));
    try {
      writeFileSync(join(dir, 'gh'), `#!/bin/sh\nexec "${process.execPath}" "${join(ROOT, 'scripts', 'fixtures', 'pass-bell-gh.cjs')}" "$@"\n`, { mode: 0o755 });
      const HEAD = 'a'.repeat(40);
      let n = 0;
      const ring = (o) => {
        const world = join(dir, `w${n++}.json`);
        const pr = { state: 'open', draft: false, mergeable: true, head: { sha: HEAD, ref: 'task/T-201' }, labels: [{ name: 'pass-claude' }, { name: 'pass-checked' }] };
        writeFileSync(world, JSON.stringify({ pr, claims: {}, comments: [], ...o }));
        writeFileSync(world + '.log', '');
        const r = spawnSync('bash', ['-c', script], { encoding: 'utf8', env: { PATH: dir + ':' + process.env.PATH, REPO: 'OWNER/REPO', OWNER: 'OWNER', N: '7', WORLD: world } });
        const log = readFileSync(world + '.log', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
        const said = log.filter((x) => x[1].endsWith('/comments')).map((x) => x[2][0].slice(5)).join(' | ');
        const added = log.filter((x) => x[0] === 'POST' && x[1].endsWith('/labels')).flatMap((x) => x[2]).join(' ');
        return { status: r.status, said, added, show: ` [${r.status}: ${said || 'nothing said'}; ${added || 'no label'}${r.stderr ? '; ' + r.stderr.slice(0, 160) : ''}]` };
      };
      const claim = (mark, k = 1, id = 'T-201') => ({ [`claim/${id}-${k}`]: `claim ${id} ${k} claude ${mark}` });
      const check = (mark, lab = 'claude') => `Checked: ${HEAD}\nChecker: ${lab} ${mark}\nRead it.`;
      const A = 'abcdefgh'; const B = 'hgfedcba';
      let r = ring({ claims: claim(A), comments: [check(B)] });
      ok(r.status === 0 && /^@OWNER Ready to merge/.test(r.said), 'one lab, another session checked: "Ready to merge"' + r.show);
      r = ring({ claims: claim(A), comments: [check(B, 'antigravity')] });
      ok(/^@OWNER Ready to merge/.test(r.said), 'the other lab checked: "Ready to merge"' + r.show);
      r = ring({ claims: claim(A), comments: [check(A)] });
      ok(/does not count: the session that built/.test(r.said) && !/Ready/.test(r.said) && r.added === 'labels[]=pass-check-claude labels[]=pass-me',
        'the builder checked itself: not counted, the owner is called, a fresh check waits for the Answer' + r.show);
      r = ring({ claims: { ...claim(A, 1), ...claim('cccccccc', 2) }, comments: [check(A)] });
      ok(/does not count: the session that built/.test(r.said), 'a session that built an earlier part does not count either' + r.show);
      r = ring({ claims: claim(A), comments: [`Checked: ${HEAD}\nLooks right.`] });
      ok(/does not show who built and who checked/.test(r.said) && /pass-check-claude/.test(r.added), 'a check that does not say who checked: not counted' + r.show);
      r = ring({ claims: { 'claim/T-201-1': 'claim T-201' }, comments: [check(B)] });
      ok(/does not show who built/.test(r.said), 'a claim without a mark: not counted' + r.show);
      r = ring({ claims: claim(B, 1, 'T-2011'), comments: [check(B)] });
      ok(/Ready to merge/.test(r.said), 'finished on the computer, no claim; another task\'s claim is not this one\'s' + r.show);
      r = ring({ claims: claim(A), comments: [check(B)], refuse: true });
      ok(r.status !== 0 && r.said === '', 'GitHub refuses the claims: nothing is called ready' + r.show);
      r = ring({ claims: claim(A), comments: [check(B).replace(HEAD, 'b'.repeat(40))] });
      ok(/not the newest one/.test(r.said) && /pass-changes/.test(r.added), 'a check of an older commit: not counted, as before' + r.show);
      for (const association of ['NONE', 'CONTRIBUTOR', 'COLLABORATOR', 'MEMBER']) {
        r = ring({ claims: claim(A), comments: [{ body: check(B), author_association: association }] });
        ok(!/Ready to merge/.test(r.said) && /not the newest one/.test(r.said), `a "Checked:" of somebody else (${association}) is no check` + r.show);
      }
      r = ring({ claims: claim(A), comments: [check(B), { body: `Checked: ${'b'.repeat(40)}\nChecker: claude zzzzzzzz`, author_association: 'NONE' }] });
      ok(/Ready to merge/.test(r.said), 'and it does not hide the real check before it' + r.show);
      r = ring({ claims: claim(A), comments: [check(A), 'Answer: again', check(B)] });
      ok(/Ready to merge/.test(r.said), 'after the Answer the newest check counts' + r.show);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
