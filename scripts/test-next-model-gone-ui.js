#!/usr/bin/env node
/**
 * test-next-model-gone-ui.js — OFFLINE. A model that is gone, said where a source is added: a block with
 * what happened and the door to the model, never the red wall (v3.53.0). The rest of this suite tested the
 * old model page; a gone model on Settings' line and in Ask is test-settings-behaviour.js §B,
 * test-model-chooser.js §5 and test-model-choice.js §2 (v4.24.0).
 */

import './test-helpers/ask-model-globals.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderStatus } from '../src/public/next/shared/text.js';
import './test-helpers/net-globals.js'; // v3.99.2: the real net.js helpers, visible to lifted view functions

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const ingestSrc = read('src/public/next/views/ingest.js');

let passed = 0;
let failed = 0;
const failures = [];
function section(t) { console.log(`\n${t}`); }
function ok(cond, msg) {
  if (cond) { passed++; console.log(`  \u2713 ${msg}`); }
  else { failed++; failures.push(msg); console.log(`  \u2717 ${msg}`); }
}
// Identity, never `==`: the verdicts asserted below are `true | false | null`
// and a loose compare makes `null` and `false` the same assertion, which is the
// exact collapse those verdicts exist to prevent. The failure message carries
// BOTH values, because "expected null" with no "got" cannot be diagnosed.
function eq(actual, expected, msg) {
  const same = Object.is(actual, expected);
  ok(same, same ? msg : `${msg} (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`);
}

// ══════════════════════════════════════════════════════════════════════════
section('\u00a70  Extraction — brace-matched, and it must END at a closing brace');
// ══════════════════════════════════════════════════════════════════════════
// A desync that silently keeps half a function is worse than a crash: every
// assertion about the half it kept still passes. The trailing-brace check makes
// it loud.
function extractFunction(src, name, where) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in ${where}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start);
  let parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const extracted = src.slice(start, i).replace(/^export\s+/, '');
  if (!/\n\}$/.test(extracted)) {
    throw new Error(`extractFunction: "${name}" does not end at a top-level closing brace`);
  }
  return extracted;
}

function escapeHtmlStub(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

section('\u00a710  MODEL_GONE IN INGEST — headed and actionable, not the red wall');
// ══════════════════════════════════════════════════════════════════════════
{
  const I = new Function('escapeHtml', 'icon', 'renderStatus',
    extractFunction(ingestSrc, 'renderIngestFailure', 'ingest.js') + '\n' +
    'return { renderIngestFailure };')(
    escapeHtmlStub,
    (name, size) => `<svg data-icon="${name}" width="${size}"></svg>`,
    renderStatus);

  const goneHtml = I.renderIngestFailure('claude-haiku-4-5 is no longer offered by Anthropic.', 'MODEL_GONE');
  ok(goneHtml.includes('The build model is gone'),
    'MODEL_GONE renders a HEADED block naming what happened');
  ok(goneHtml.includes('id="ing-model-gone-settings"'),
    '\u2026with a button to Settings \u2192 Providers & keys');
  ok(goneHtml.includes('claude-haiku-4-5 is no longer offered by Anthropic.'),
    '\u2026carrying the server\u2019s own sentence, unchanged');
  ok(/retrying will fail the same way/.test(goneHtml),
    '\u2026and saying why retrying is not the answer');
  ok(!/Adding the source failed/.test(goneHtml),
    'the GENERIC red wall does not render for this code');
  ok(goneHtml.includes('data-ingest-error-code="MODEL_GONE"'),
    'the block is addressable by the code that produced it');

  const generic = I.renderIngestFailure('The provider returned 503.', null);
  ok(/Adding the source failed/.test(generic),
    'CONTROL: an uncoded failure still renders the generic danger block');
  ok(!generic.includes('The build model is gone'),
    '\u2026and never borrows the MODEL_GONE heading');
  const other = I.renderIngestFailure('Something else.', 'SOME_OTHER_CODE');
  ok(/Adding the source failed/.test(other) && !other.includes('The build model is gone'),
    'an UNKNOWN code falls through to the generic block \u2014 dispatch is on the code, never on the text');
  ok(I.renderIngestFailure('', 'MODEL_GONE') === '',
    'no message \u2192 no block at all');

  // THE CODE HAS TO SURVIVE THE THROW. Asserted as a SOURCE guard and labelled
  // as one: the stream consumer is 100 lines of fetch plumbing and lifting it
  // would prove less than saying plainly what is being relied on.
  ok(/e\.curatorCode = ev\.code/.test(ingestSrc),
    'SOURCE GUARD: the SSE frame\u2019s code is carried on the Error rather than thrown away');
  ok(/state\.errorCode = \(err && typeof err\.curatorCode === 'string'\)/.test(ingestSrc),
    'SOURCE GUARD: \u2026and read back in the catch, where both are still in scope');
  ok(/item\.errorCode === 'MODEL_GONE'/.test(ingestSrc),
    'SOURCE GUARD: the batch row dispatches on the same code, never on the message text');
}

if (failed) {
  console.log('\nFailures:');
  for (const f of failures) console.log(`  \u2717 ${f}`);
  console.log('\u274c model-gone / providers-restructure assertions FAILED');
  process.exit(1);
}
console.log('\u2705 a gone model, said where a source is added');
