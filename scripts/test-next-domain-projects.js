#!/usr/bin/env node
/**
 * test-next-domain-projects.js — OFFLINE suite. No network, no API key, no LLM.
 *
 * The LIST of a domain's projects in Your brain (views/domains.js): it is
 * slug-stamped, so a list read for one domain is never drawn under another's
 * name, and a late, failed or malformed answer is never mistaken for one.
 * What the panel says: test-domain-page.js §8. Creating, renaming, deleting and
 * copying a project's lines left this view (v4.17.0, v4.20.0):
 * test-project-menu.js, test-project-rename.js.
 *
 * The functions are lifted from live source by brace-matching and EXECUTED.
 */

import './test-helpers/net-globals.js'; // v3.99.2: lifted Domains functions call shared/net.js
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');

let passed = 0;
let failed = 0;
function ok(label, cond, detail) {
  if (cond) { passed++; console.log('  ok ' + label); }
  else { failed++; console.log('  FAIL ' + label + (detail ? ' -- ' + detail : '')); }
}
function eq(label, actual, expected) {
  ok(label, Object.is(actual, expected), 'got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}
function section(t) { console.log('\n' + t); }

// ── Extraction ───────────────────────────────────────────────────────────
// Brace-matched, parameter-list-aware, and it THROWS on a missing name or a
// desynced match rather than handing the sandbox something that fails later
// as a bare SyntaxError.
function extractFunction(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extractFunction: "${name}" not found in domains.js`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start);
  let parenDepth = 0;
  for (; p < source.length; p++) {
    if (source[p] === '(') parenDepth++;
    else if (source[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = source.indexOf('{', p);
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const extracted = source.slice(start, i);
  if (extracted.includes('\n') && !/\n\}$/.test(extracted)) {
    throw new Error(`extractFunction: "${name}" desynced`);
  }
  return extracted;
}

const FNS = ['activeProjects', 'loadProjects'];

// The collaborators, injected and recorded.
const PREAMBLE = `
let state = {};
const calls = { render: 0, fetch: [] };
let mounted = true;
let fetchResponder = () => ({ ok: true });
function render() { calls.render++; }
function isCurrentMount() { return mounted; }
async function fetchJSON(url, opts) {
  calls.fetch.push({ url, opts });
  const r = fetchResponder(url, opts);
  if (r && r.throwStatus) { const e = new Error(r.message || 'boom'); e.status = r.throwStatus; if (r.body) e.body = r.body; throw e; }
  if (r && r.throwPlain) { throw new Error(r.message || 'network down'); }
  return r;
}
`;
const { activeProjects, loadProjects, __state, __setState, __calls, __reset, __setFetch, __setMounted } = new Function(
  PREAMBLE + FNS.map((n) => extractFunction(SRC, n)).join('\n\n') + `
return { ${FNS.join(', ')},
  __state: () => state, __setState: (s) => { state = s; }, __calls: () => calls,
  __reset: () => { calls.render = 0; calls.fetch.length = 0; },
  __setFetch: (fn) => { fetchResponder = fn; }, __setMounted: (v) => { mounted = v; } };`)();

const ROW = (over) => ({
  domain: 'alpha', project: 'lumina', isDefaultProject: false, hasBrief: true,
  lastWriteAt: '2026-09-06T12:00:00.000Z', writtenAt: '2026-09-06T12:00:00.000Z',
  newestScope: 'main', ...over,
});

function freshState(over) {
  return {
    activeSlug: 'alpha',
    projects: { slug: 'alpha', loading: false, error: null, rows: [ROW()], truncated: false, canWrite: true, readonly: false },
    banner: null,
    ...over,
  };
}

// ═════════════════════════════════════════════════════════════════════════
section('S1 -- The list is SLUG-STAMPED (layer 2 of the domain-scoping guard)');
// ═════════════════════════════════════════════════════════════════════════
//
// `state` in this view is module-scoped and survives leaving the view, so an
// unstamped list can be rendered under a DIFFERENT domain's heading. This one
// carries a Delete button, so the consequence is not cosmetic.

{
  __setState(freshState());
  ok('a matching stamp is readable', activeProjects() !== null);
  __setState(freshState({ activeSlug: 'beta' }));
  eq('a list loaded for ANOTHER domain is refused, not rendered under this one', activeProjects(), null);
  __setState(freshState({ projects: null }));
  eq('nothing loaded reads as null, never as an empty list', activeProjects(), null);
  __setState(freshState({ activeSlug: null }));
  eq('no active domain reads as null', activeProjects(), null);
}

// ═════════════════════════════════════════════════════════════════════════
section('S2 -- loadProjects');
// ═════════════════════════════════════════════════════════════════════════

{
  __setState(freshState({ projects: null }));
  __reset();
  __setFetch(() => ({ ok: true, projects: [ROW(), ROW({ project: 'two' })], truncated: true, canWrite: true, readonly: false }));
  await loadProjects('alpha', 1);
  const st = __state();
  eq('the list endpoint is asked for exactly this domain', __calls().fetch[0].url, '/api/memory/alpha/projects');
  ok('...as a plain GET, with no request init at all', __calls().fetch[0].opts === undefined);
  eq('the rows land', st.projects.rows.length, 2);
  eq('...stamped with the domain they were loaded for', st.projects.slug, 'alpha');
  eq('...carrying the server truncation flag', st.projects.truncated, true);
  eq('...and the server capability, not a guess', st.projects.canWrite, true);
  ok('the pane painted twice: the skeleton, then the result', __calls().render >= 2);
}
{
  // A FAILED LOAD IS A STATE, NOT A BLANK. The section still renders, saying
  // what went wrong -- a section that vanishes on failure is indistinguishable
  // from a domain with no projects.
  __setState(freshState({ projects: null }));
  __setFetch(() => ({ throwStatus: 500, message: 'the disk went away' }));
  await loadProjects('alpha', 1);
  eq('a failure is recorded as an error, not as an empty list', __state().projects.error, 'the disk went away');
  eq('...and never as rows', __state().projects.rows.length, 0);
  eq('...and never as a write capability', __state().projects.canWrite, false);
}
{
  // A RESPONSE THAT LANDS AFTER THE USER SWITCHED DOMAIN IS DROPPED.
  //
  // ASSERTED ON `loading`, AND THAT IS THE WHOLE ASSERTION. The first draft
  // checked `state.projects.slug !== 'beta'` -- which is TRUE either way,
  // because the write it was trying to catch stamps the row with the slug the
  // load was STARTED for. The mutation that removes the slug half of the
  // post-await guard survived it, fully green. What actually distinguishes
  // the two is whether the loading placeholder loadProjects set at entry was
  // REPLACED: with the guard it is untouched, without it the stale rows land.
  __setState(freshState({ projects: null }));
  __setFetch(() => { __state().activeSlug = 'beta'; return { ok: true, projects: [ROW()] }; });
  await loadProjects('alpha', 1);
  ok('a reply for the previous domain leaves the pane exactly as it was',
    __state().projects && __state().projects.loading === true,
    JSON.stringify(__state().projects));
  ok('...so the previous domain rows never land', !__state().projects.rows.length);
}
{
  // THE SAME, ON THE FAILURE PATH. An error message is a write too, and one
  // belonging to a domain nobody is looking at any more.
  __setState(freshState({ projects: null }));
  __setFetch(() => { __state().activeSlug = 'beta'; return { throwStatus: 500, message: 'stale error' }; });
  await loadProjects('alpha', 1);
  ok('a FAILURE for the previous domain does not paint its error under the new one',
    __state().projects && __state().projects.loading === true && __state().projects.error === null,
    JSON.stringify(__state().projects));
}
{
  // ...and so is a reply that lands after the view was unmounted.
  __setState(freshState({ projects: null }));
  __setMounted(false);
  __setFetch(() => ({ ok: true, projects: [ROW()] }));
  await loadProjects('alpha', 1);
  ok('a reply that lands after a teardown is not applied',
    __state().projects && __state().projects.loading === true,
    JSON.stringify(__state().projects));
  __setMounted(true);
}
{
  // A MALFORMED BODY DEGRADES, never throws: this endpoint's shape is a
  // contract with a server that may be older than this view.
  __setState(freshState({ projects: null }));
  __setFetch(() => ({ ok: true }));
  await loadProjects('alpha', 1);
  eq('a body with no projects array reads as no projects', __state().projects.rows.length, 0);
  eq('...and not as an error', __state().projects.error, null);
}

section('S3 -- A domain switch clears the list');
{
  // The list is cleared on a domain switch, both layers. Layer 1 is the reset
  // in selectDomain; layer 2 is the stamp asserted in S1. Each is checked
  // separately, because two guards that mask each other are two guards nobody
  // is testing.
  const selectDomain = extractFunction(SRC, 'selectDomain');
  ok('LAYER 1: a domain switch clears the project list', /state\.projects = null/.test(selectDomain), selectDomain);
  ok('...and re-asks for the new domain projects', /loadProjects\(/.test(selectDomain));
}
console.log('\n' + '-'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed === 0) console.log('All Domains-view project assertions green');
else console.log(failed + ' Domains-view project assertion(s) failed');
process.exit(failed === 0 ? 0 : 1);
