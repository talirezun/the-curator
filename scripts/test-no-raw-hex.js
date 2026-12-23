#!/usr/bin/env node
/**
 * test-no-raw-hex.js — OFFLINE. What was not about models in test-next-provider-colors-and-badge.js
 * (that suite went with the old model lists, v4.24.0): no raw hex colour as a value in shell.css or
 * chat.css, and .rail-badge built from tokens (both themes, the type ramp).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NEXT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/public/next');
let passed = 0, failed = 0;
const ok = (c, label) => { if (c) { passed++; return; } failed++; console.log(`  ✗ ${label}`); };
const section = (t) => console.log(t);

/**
 * Strip /* … *\/ comments before any scan below runs.
 *
 * LOAD-BEARING, not hygiene — CLAUDE.md's v3.24.2 row records this project's
 * own scanner hiding three of five button-chrome bugs because a prose
 * comment naming a class sat directly above a real rule and the naive
 * selector/body split treated the comment as part of the selector. §3's own
 * control below proves this strip is doing real work rather than being
 * vestigial.
 */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

const shellCssRaw = readFileSync(path.join(NEXT, 'shell.css'), 'utf8');
const shellCss = stripComments(shellCssRaw);
const chatCss = stripComments(readFileSync(path.join(NEXT, 'views/chat.css'), 'utf8'));

// ═════════════════════════════════════════════════════════════════════════
// §3 — no raw hex colour value in a CSS declaration in shell.css / chat.css
// ═════════════════════════════════════════════════════════════════════════
section('§3 — no raw hex colour survives in shell.css / chat.css declarations');

// Matches a hex colour used AS A DECLARATION VALUE: preceded by `:` (the
// property/value separator) and optional whitespace, so an id-like selector
// (`#abc123 {`) — which is never preceded by a colon — cannot false-positive.
const HEX_VALUE_RE = /:\s*#[0-9A-Fa-f]{3,8}\b/g;

function hexHits(strippedText) {
  const hits = strippedText.match(HEX_VALUE_RE) || [];
  return hits;
}

const shellHits = hexHits(shellCss);
const chatHits = hexHits(chatCss);
ok(shellHits.length === 0,
  `shell.css has 0 raw hex colour declarations (found ${shellHits.length}${shellHits.length ? ': ' + shellHits.join(', ') : ''})`);
ok(chatHits.length === 0,
  `chat.css has 0 raw hex colour declarations (found ${chatHits.length}${chatHits.length ? ': ' + chatHits.join(', ') : ''})`);

// THE COMMENT-SATISFIES-A-SCAN CONTROL, mirrored from test-next-button-
// chrome.js §4 for this file's own hex scan. Proves the comment strip is
// load-bearing rather than vestigial: the same raw hex, once inside a
// comment and once as a real declaration.
{
  const fixture = `
    /* a stray note: background: #ABCDEF was the old value, now tokenised */
    .zzz-real-rule { color: #123456; }
  `;
  const strippedHits = hexHits(stripComments(fixture));
  ok(strippedHits.length === 1 && strippedHits[0].includes('#123456'),
    'control: comment-only hex is NOT flagged; the real declaration IS (strip is load-bearing)');

  const unstrippedHits = hexHits(fixture);
  ok(unstrippedHits.length === 2,
    'control: WITHOUT stripping, the same fixture reports 2 hits — proves stripping changes the outcome, not just tidies it');
}

// ═════════════════════════════════════════════════════════════════════════
// §4 — .rail-badge specifically: tokens present, literals gone
// ═════════════════════════════════════════════════════════════════════════
section('§4 — .rail-badge is tokenised (theme parity + type-ramp conformance)');

const railBadgeMatch = shellCssRaw.match(/\.rail-badge\s*\{([\s\S]*?)\}/);
ok(!!railBadgeMatch, '.rail-badge rule found in shell.css');
const railBody = railBadgeMatch ? stripComments(railBadgeMatch[1]) : '';

ok(!/#[0-9A-Fa-f]{3,8}\b/.test(railBody), '.rail-badge body contains no raw hex literal');
ok(!/\b999px\b/.test(railBody), '.rail-badge does not hardcode 999px (uses --radius-full instead)');
ok(/--radius-full/.test(railBody), '.rail-badge uses var(--radius-full)');
ok(!/\b9px\b/.test(railBody), '.rail-badge does not hardcode the below-ramp 9px literal');
ok(/--text-2xs/.test(railBody), '.rail-badge font-size is on the ramp (--text-2xs)');
ok(/--attention\b/.test(railBody), '.rail-badge background reads the themed --attention token');
ok(/--violet-950/.test(railBody), '.rail-badge text colour reads --violet-950 (stable across themes)');
ok(/height:\s*15px/.test(railBody) && /15px\s*var\(--font-mono\)/.test(railBody),
  '.rail-badge keeps a fixed 15px box height paired with a 15px line-height (vertical centring at any --font-scale)');

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ All raw-hex / rail-badge assertions green');
