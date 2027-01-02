#!/usr/bin/env node
/**
 * test-pass-words.js — OFFLINE. v4.27.0 step 1: the two texts a person copies
 * to an agent to send work to the cloud and bring it back
 * (`src/public/next/shared/pass-words.js`).
 */

import { readFileSync } from 'node:fs';
import { leaveWords, backWords } from '../src/public/next/shared/pass-words.js';

let passed = 0;
let failed = 0;

function ok(cond, msg, detail) {
  if (cond) {
    passed++;
    console.log('  ✓ ' + msg);
  } else {
    failed++;
    console.log('  ✗ ' + msg);
    if (detail !== undefined) {
      console.log('      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600));
    }
  }
}

function section(title) {
  console.log('\n' + title);
}

const LOCAL_PATH_PATTERNS = ['/Users/', '/home/', 'C:\\', '~/'];
const TOKEN_CHECK_RE = /(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+|sk-[A-Za-z0-9_-]{6,}|AIza[A-Za-z0-9_-]{6,}|AKIA[0-9A-Za-z]{8,})/;
const WORKING_NAME_RE = /\b(?:the pass|plate|desk|kitchen|ticket)\b/i;

/** Check that the text carries the mandatory safety rules. */
function checkSafetyRules(text) {
  const missing = [];
  if (!/never push to main/i.test(text)) missing.push('never push to main');
  if (!/never merge/i.test(text)) missing.push('never merge');
  if (!/never force push/i.test(text)) missing.push('never force push');
  return { ok: missing.length === 0, missing };
}

/** Check that no local computer path appears in the text. */
function checkNoLocalPath(text) {
  const hits = LOCAL_PATH_PATTERNS.filter((p) => text.includes(p));
  return { ok: hits.length === 0, hits };
}

/** Check that no token shape appears in the text. */
function checkNoTokenShape(text) {
  const m = TOKEN_CHECK_RE.exec(text);
  return { ok: !m, match: m ? m[0] : null };
}

section('§1 positive controls — guards must actually fail on broken text');
{
  const leave = leaveWords({ project: 'curator', repository: 'acme/curator', labs: ['claude'], hasPlan: true });
  const back = backWords({ project: 'curator', repository: 'acme/curator', hasPlan: true });

  ok(checkSafetyRules(leave).ok, 'control: leaveWords passes checkSafetyRules');
  ok(checkSafetyRules(back).ok, 'control: backWords passes checkSafetyRules');

  const leaveBroken = leave.replace(/Never push to main\./gi, '');
  const backBroken = back.replace(/Never push to main\./gi, '');
  const leaveRes = checkSafetyRules(leaveBroken);
  const backRes = checkSafetyRules(backBroken);
  ok(!leaveRes.ok && leaveRes.missing.includes('never push to main'),
    'guard fails on leaveWords when "Never push to main." is removed', leaveRes);
  ok(!backRes.ok && backRes.missing.includes('never push to main'),
    'guard fails on backWords when "Never push to main." is removed', backRes);

  ok(!checkNoLocalPath('See /Users/alice/code').ok, 'control: checkNoLocalPath catches /Users/');
  ok(!checkNoLocalPath('See /home/bob/code').ok, 'control: checkNoLocalPath catches /home/');
  ok(!checkNoLocalPath('See C:\\Users\\alice').ok, 'control: checkNoLocalPath catches C:\\');
  ok(!checkNoLocalPath('See ~/Projects/app').ok, 'control: checkNoLocalPath catches ~/');
  ok(!checkNoTokenShape('key ghp_1234567890abcdef').ok, 'control: checkNoTokenShape catches ghp_');
  ok(!checkNoTokenShape('key sk-proj-1234567890').ok, 'control: checkNoTokenShape catches sk-');
}

section('§2 matrix: with and without plan, 1/2/3 labs');
{
  const labSets = [
    [['claude'], 'Claude'],
    [['claude', 'codex'], 'Claude and Codex'],
    [['claude', 'antigravity', 'codex'], 'Claude, Antigravity and Codex'],
  ];

  for (const hasPlan of [true, false]) {
    for (const [labs, expectedLabs] of labSets) {
      const tag = `hasPlan=${hasPlan}, labs=${labs.join(',')}`;
      const leave = leaveWords({ project: 'harbor', repository: 'acme/harbor', labs, hasPlan });
      const back = backWords({ project: 'harbor', repository: 'acme/harbor', hasPlan });

      const leaveLines = leave.split('\n');
      const backLines = back.split('\n');

      ok(leaveLines[0] === 'I have to leave. Finish what you are doing or pause at a good point, then take harbor to the cloud.',
        `leave (${tag}): exact first line`, leaveLines[0]);
      ok(backLines[0] === 'Bring harbor back.',
        `back (${tag}): exact first line`, backLines[0]);

      ok(leaveLines.length - 1 <= 12,
        `leave (${tag}): <= 12 rule lines (${leaveLines.length - 1})`);
      ok(leave.length < 1800,
        `leave (${tag}): length < 1800 (${leave.length})`);
      ok(back.length < 1800,
        `back (${tag}): length < 1800 (${back.length})`);

      ok(leave.includes(expectedLabs),
        `leave (${tag}): lists allowed cloud agents "${expectedLabs}"`);
      ok(leave.includes('acme/harbor') && back.includes('acme/harbor'),
        `both (${tag}): include valid repository`);

      const ls = checkSafetyRules(leave);
      const bs = checkSafetyRules(back);
      ok(ls.ok, `leave (${tag}): carries safety rules`, ls);
      ok(bs.ok, `back (${tag}): carries safety rules`, bs);

      ok(checkNoLocalPath(leave).ok && checkNoLocalPath(back).ok,
        `both (${tag}): no local path`);
      ok(checkNoTokenShape(leave).ok && checkNoTokenShape(back).ok,
        `both (${tag}): no token shape`);
      ok(!WORKING_NAME_RE.test(leave) && !WORKING_NAME_RE.test(back),
        `both (${tag}): no invented working names`);

      ok(leaveLines[leaveLines.length - 1].includes('N tasks in the cloud, M paused here: <why>'),
        `leave (${tag}): ends with required summary line`, leaveLines[leaveLines.length - 1]);

      if (!hasPlan) {
        ok(leave.includes('what you are working on') && back.includes('what you are working on'),
          `both (${tag}): speak of "what you are working on" when hasPlan is false`);
        ok(!leave.includes('save the plan') && !back.includes('update the plan') && !back.includes('Save the plan'),
          `both (${tag}): do not tell the agent to update/save a plan when hasPlan is false`);
      } else {
        ok(leave.includes('save the plan') && back.includes('update the plan') && back.includes('Save the plan'),
          `both (${tag}): reference the plan when hasPlan is true`);
      }
    }
  }
}

section('§3 longest inputs stay under 1,800 characters');
{
  const longProject = 'p'.repeat(120);
  const cappedProject = 'p'.repeat(80);
  const longRepo = 'o'.repeat(49) + '/' + 'r'.repeat(50); // 100 chars

  for (const hasPlan of [true, false]) {
    const leave = leaveWords({
      project: longProject,
      repository: longRepo,
      labs: ['claude', 'antigravity', 'codex'],
      hasPlan,
    });
    const back = backWords({
      project: longProject,
      repository: longRepo,
      hasPlan,
    });

    ok(leave.split('\n')[0] === `I have to leave. Finish what you are doing or pause at a good point, then take ${cappedProject} to the cloud.`,
      `leave (longest, hasPlan=${hasPlan}): project capped at 80 chars`);
    ok(back.split('\n')[0] === `Bring ${cappedProject} back.`,
      `back (longest, hasPlan=${hasPlan}): project capped at 80 chars`);
    ok(leave.includes(longRepo) && back.includes(longRepo),
      `both (longest, hasPlan=${hasPlan}): 100-char repository kept`);
    ok(leave.length < 1800,
      `leave (longest, hasPlan=${hasPlan}): length < 1800 (${leave.length})`);
    ok(back.length < 1800,
      `back (longest, hasPlan=${hasPlan}): length < 1800 (${back.length})`);
  }
}

section('§4 untrusted inputs: paths, tokens, unknown labs, newlines, defaults');
{
  const hostilePaths = [
    '/Users/alice/Projects/secret',
    '/home/bob/work/app',
    'C:\\Users\\alice\\app',
    '~/Projects/app',
    'my-app in /Users/alice/work',
  ];

  for (const p of hostilePaths) {
    const leaveP = leaveWords({ project: p, repository: 'acme/app' });
    const backP = backWords({ project: p, repository: 'acme/app' });
    const leaveR = leaveWords({ project: 'app', repository: p });
    const backR = backWords({ project: 'app', repository: p });

    ok(checkNoLocalPath(leaveP).ok && checkNoLocalPath(backP).ok,
      `local path as project stripped: ${p}`);
    ok(checkNoLocalPath(leaveR).ok && checkNoLocalPath(backR).ok,
      `local path as repository rejected: ${p}`);
    ok(leaveR.includes("this project's GitHub repository") && backR.includes("this project's GitHub repository"),
      `local path as repository falls back to generic phrase: ${p}`);
  }

  const badRepos = [
    'https://ghp_1234567890abcdef@github.com/acme/app',
    'acme/../other',
    'acme/repo..bad',
    'a'.repeat(50) + '/' + 'b'.repeat(51), // 101 chars
    'ghp_1234567890/repo',
    'owner/github_pat_11ABC_12345',
    'owner/sk-proj-12345678',
    'owner/AIzaSyD12345678',
    'owner/AKIAIOSFODNN7EXAMPLE',
  ];

  for (const r of badRepos) {
    const leave = leaveWords({ project: 'app', repository: r });
    const back = backWords({ project: 'app', repository: r });
    ok(leave.includes("this project's GitHub repository") && back.includes("this project's GitHub repository"),
      `bad repository rejected: ${r}`);
    ok(checkNoTokenShape(leave).ok && checkNoTokenShape(back).ok,
      `no token leaks from repository: ${r}`);
  }

  const hostileTokens = [
    'ghp_1234567890abcdef',
    'github_pat_11ABCDEF_0123456789',
    'sk-proj-abcdef123456',
    'sk-ant-api03-abcdef123456',
    'AIzaSyD1234567890abcdef',
    'AKIAIOSFODNN7EXAMPLE',
    'app ghp_1234567890abcdef',
  ];

  for (const tok of hostileTokens) {
    const leave = leaveWords({ project: tok, repository: 'acme/app' });
    const back = backWords({ project: tok, repository: 'acme/app' });
    ok(checkNoTokenShape(leave).ok && checkNoTokenShape(back).ok,
      `token shape stripped from project: ${tok}`);
  }

  // Unknown labs dropped, duplicates removed, empty falls back to Claude
  const unknownLabText = leaveWords({
    project: 'app',
    repository: 'acme/app',
    labs: ['evil-lab', 'codex', 'CODEX', 'unknown', null, 42],
  });
  ok(!unknownLabText.includes('evil-lab') && !unknownLabText.split('\n')[1].includes('unknown'),
    'unknown labs are dropped');
  ok(unknownLabText.includes('Cloud agents allowed: Codex.'),
    'duplicate lab collapsed and only known lab kept', unknownLabText.split('\n')[1]);

  const fallbackLabText = leaveWords({
    project: 'app',
    repository: 'acme/app',
    labs: ['not-a-lab', 'another-unknown'],
  });
  ok(fallbackLabText.includes('Cloud agents allowed: Claude.'),
    'nothing left in labs falls back to Claude', fallbackLabText.split('\n')[1]);

  // Newline and control characters in project cannot make a new line
  const newlineProject = 'alpha\nbeta\r\ngamma\t\u0000delta';
  const leaveNl = leaveWords({ project: newlineProject, repository: 'acme/app' });
  const backNl = backWords({ project: newlineProject, repository: 'acme/app' });
  const leaveClean = leaveWords({ project: 'alpha beta gamma delta', repository: 'acme/app' });
  const backClean = backWords({ project: 'alpha beta gamma delta', repository: 'acme/app' });
  ok(leaveNl === leaveClean && leaveNl.split('\n')[0] === 'I have to leave. Finish what you are doing or pause at a good point, then take alpha beta gamma delta to the cloud.',
    'newline/control chars in project cannot make a new line in leaveWords');
  ok(backNl === backClean && backNl.split('\n')[0] === 'Bring alpha beta gamma delta back.',
    'newline/control chars in project cannot make a new line in backWords');

  // Empty / missing inputs
  const leaveEmpty = leaveWords();
  const backEmpty = backWords();
  ok(leaveEmpty.split('\n')[0] === 'I have to leave. Finish what you are doing or pause at a good point, then take this project to the cloud.',
    'missing project defaults to "this project" in leaveWords');
  ok(backEmpty.split('\n')[0] === 'Bring this project back.',
    'missing project defaults to "this project" in backWords');
  ok(leaveEmpty.includes("this project's GitHub repository") && backEmpty.includes("this project's GitHub repository"),
    'missing repository defaults to "this project\'s GitHub repository"');
  ok(leaveEmpty === leaveWords({}), 'pure and deterministic: same output on repeated calls');
}

section('§9 second reading — who claims, where the kit is, and no labels means nothing is sent');
{
  // tried with two fresh agents given only these words: both asked who makes the claim and where the order's shape is
  for (const hasPlan of [true, false]) {
    const leave = leaveWords({ project: 'harbor', repository: 'acme/harbor', labs: ['claude', 'antigravity'], hasPlan });
    ok(/You neither claim nor start it: name its page and button\./.test(leave) && !/Claims use numbered branches/.test(leave),
      `leaveWords (hasPlan ${hasPlan}) says who claims: the cloud agent, never the one who hangs the task`);
    ok(leave.includes('skill `curator-continuity`') && leave.includes('The Curator\'s `docs/the-pass/`'),
      `leaveWords (hasPlan ${hasPlan}) says where the rules and the files to set up are`);
    ok(/No `pass-` labels: say so, send nothing\./.test(leave),
      `leaveWords (hasPlan ${hasPlan}): a repository without the labels gets nothing sent`);
  }
  const skill = readFileSync(new URL('../skills/curator-continuity/SKILL.md', import.meta.url), 'utf8');
  const s14 = skill.slice(skill.indexOf('## §14'));
  ok(s14.includes('hanging a task needs no claim') && s14.includes('a higher claim than yours exists')
    && s14.includes('the-curator/tree/main/docs/the-pass') && s14.includes('`T-NNN <title>`'),
    'the skill says the same: no claim when hanging, let go for a higher claim, where the kit is, the title');
  // tried with two clones: the computer takes a task back and pushes first; the cloud's last step is refused
  // and lands on `left/T-NNN-k`. Nobody was told to look there, so that step was done twice or never found.
  for (const hasPlan of [true, false]) {
    ok(/fetch again and look for a branch `left\/T-NNN-k`/.test(backWords({ project: 'harbor', repository: 'acme/harbor', hasPlan })),
      `backWords (hasPlan ${hasPlan}): after taking a task back, look for what the cloud agent left`);
  }
  ok(s14.includes('look for a branch `left/T-NNN-k`'), 'the skill says the same about `left/T-NNN-k`');
}

section('§10 who checks: the other lab, or a fresh session of the same one (owner, 31 December 2026)');
{
  for (const hasPlan of [true, false]) {
    const w = (labs) => leaveWords({ project: 'harbor', repository: 'acme/harbor', labs, hasPlan });
    ok(w(['claude', 'antigravity']).includes("`Check:` line names the other lab."), `two labs (hasPlan ${hasPlan}): the other lab checks`);
    for (const lab of ['claude', 'antigravity']) {
      ok(w([lab]).includes(`\`Check: ${lab}\`: a fresh session, never the builder.`) && !w([lab]).includes('other lab'), `only ${lab} (hasPlan ${hasPlan}): a fresh session of it checks`);
    }
    ok(w(['codex', 'claude']).includes('`Check: claude`') && !/Check: codex/.test(w(['codex', 'claude'])), `Codex has no cloud text (hasPlan ${hasPlan}): it is never named as the checker`);
    ok(/Codex has no cloud text yet: send nothing\./.test(w(['codex'])) && !/Check:/.test(w(['codex'])), `only Codex (hasPlan ${hasPlan}): nothing is sent, and no lab is named that is not there`);
    for (const labs of [['claude'], ['antigravity'], ['codex'], ['claude', 'codex'], ['claude', 'antigravity'], ['claude', 'antigravity', 'codex']]) {
      const n = leaveWords({ project: 'p'.repeat(120), repository: 'o'.repeat(49) + '/' + 'r'.repeat(50), labs, hasPlan }).length;
      ok(n < 1800, `longest inputs, ${labs.join('+')} (hasPlan ${hasPlan}): ${n} < 1800`);
    }
  }
  const skill = readFileSync(new URL('../skills/curator-continuity/SKILL.md', import.meta.url), 'utf8');
  const s14 = skill.slice(skill.indexOf('## §14'));
  ok(/\*\*other lab\*\*/.test(s14) && /\*\*same lab again\*\*, and then a fresh session checks, never the one that built it/.test(s14) && /The person merges in every case/.test(s14), 'the skill says the same');
  ok(/If this conversation built a task[^\n]*do not check it/.test(s14) && /change nothing in it/.test(s14), 'the skill: not your own work, and a checker repairs nothing');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
