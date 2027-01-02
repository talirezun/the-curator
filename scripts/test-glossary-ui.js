#!/usr/bin/env node
/**
 * test-glossary-ui.js — OFFLINE. The v4.15.0 word pass, held in place.
 *
 * docs/glossary.md is the one list of words the app, the docs and the site use
 * ("Use this term" wins; every "Never say" word is retired). shared/words.js
 * mirrors it: its constants are the words views draw and its RETIRED_WORDS is
 * the "Never say" column. This suite reads EVERY string that can be shown in
 * src/public/next (single-, double-quoted and template text, comments excluded,
 * vendor excluded; HTML tags and their class/id/data attributes stripped, the
 * shown attributes title / aria-label / placeholder / alt kept) and fails on a
 * retired word that is not in the small, commented ALLOW list below.
 *
 *   §1 the scanner is not vacuous: every retired word is found in a synthetic
 *      string, a comment is not scanned, an attribute name is not scanned, a
 *      shown attribute is, an allowed sense passes, a string from a view
 *      imported nowhere cannot hide (every file is read).
 *   §2 words.js: its constants carry no retired word; RETIRED_WORDS has no bare
 *      "session"; the old RETIRED_AGENTS_WORDS alias still exists.
 *   §3 THE SCAN over src/public/next (+ the three HTML pages).
 *   §4 the ALLOW list holds no stale entry (each one still matches a string).
 *
 * Proven by mutation (see the v4.15.0 release row): re-introducing "Sync now",
 * "Push", "token", "Ingest", "Documents" into a view, deleting an allow reason,
 * and emptying RETIRED_WORDS each turn this suite red.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shownStrings } from './test-helpers/shown-strings.js';
import * as W from '../src/public/next/shared/words.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src', 'public', 'next');

let passed = 0, failed = 0;
function ok(c, m, detail) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (detail !== undefined) console.log('      ' + (Array.isArray(detail) ? detail.join('\n      ') : detail)); }
}
const section = (t) => console.log('\n' + t);

/**
 * THE ALLOW LIST. A retired word may stay in a string only for a sense the
 * glossary keeps. Each entry: `word` (the retired word), `in` (a regex the
 * string must match), `file` (optional regex on the path), `why`. An entry that
 * matches nothing fails §4, so the list can only shrink or be justified.
 */
export const ALLOW = [
  { word: 'your wiki', in: /your wiki/, file: /^(shared\/model-chooser|shared\/model-test|views\/chat\/try-once|views\/settings\/ai-tab|views\/settings\/models-card)\.js$/, why: 'the owner’s approved pictures 1 to 6 of the model choice (2026-12-23): "Building your wiki", "Prices for your wiki today"' },
  { word: 'memory', in: /of their memory/, file: /^views\/memory\.js$/, why: 'an agent’s own context window in plain words, as on the owner’s approved picture 3 (v4.23.0): "How much they read: 2% of their memory"' },
  // — "token" ———————————————————————————————————————————————————————————
  { word: 'token', in: /(GitHub|fine-grained|Fine-grained|classic|Classic|GitHub read-only|read-only) token/, why: 'GitHub’s own credential, always named as GitHub’s (glossary D8)' },
  { word: 'token', in: /Generate token/, why: 'the label of a GitHub button the user is told to press' },
  { word: 'token', in: /mount token|Every caller must pass the token/, file: /^app\.js$/, why: 'a developer console warning, never drawn' },
  { word: 'token', in: /Unexpected token/, file: /user-errors\.js$/, why: 'the text of a browser JSON error the sentence catalogue recognises' },
  { word: 'token', in: /token breakdown|Token breakdown/, file: /views\/chat\.js$/, why: 'the model’s unit of text (Pro: tokens), the glossary’s "Token (model)"' },
  { word: 'token', in: /token/i, file: /^(shared\/github-step|views\/setup\/github|views\/setup\/flows\/github-token)\.js$/, why: 'the one step and the one page for a GitHub token (v4.20.0): the heading over each of these sentences names it, "GitHub token for Backup"' },
  { word: 'token', in: /GitHub refused token/, file: /^views\/home\/backup-state\.js$/, why: 'the owner’s approved backup card (v4.26.0): GitHub’s own token, in a 3-word card state' },
  { word: 'resumes', in: /Back up now resumes/, file: /^views\/home\/backup-state\.js$/, why: 'automatic backup resuming after a pause (never an agent harness continuing from a handoff)' },
  // — git's own verbs, and ordinary English —————————————————————————
  { word: 'push', in: /commit and push|push it|push here|git push|section", and push\./, why: 'git, about the project’s own repository (not Backup or a Shared Brain)' },
  { word: 'push', in: /Never commit, push, force or reset|git stash push -m/, file: /^views\/setup\/left\.js$/, why: 'git’s own word, in the request the person copies for an agent: what it must never do, and the one command that puts a text aside' },
  { word: 'pull', in: /pull requests?\b/, why: 'git hosting’s own name for a change to merge (v4.18.0 Tasks: "pull request #418", the §9 merge rule)' },
  { word: 'Pull', in: /Pull request\b/, why: 'git hosting’s own name for a change to merge (v4.18.0 task drawer)' },
  { word: 'pull', in: /git pull|pull there|pull the model that run is using/, why: 'git, or the plain verb for taking a model away; not Backup or a Shared Brain' },
  { word: 'push', in: /somewhere to push to|unpushed work, push it/, why: 'git, about a repository the user owns' },
  { word: 'push', in: /Never push to main\./, file: /^shared\/pass-words\.js$/, why: 'git, in the words the person copies for an agent (v4.27.0): what it must never do to their own repository' },
  // — "chat" in another product's own words ("Chat app" itself is retired since v4.21.1: "AI app") ——
  { word: 'Chat', in: /Claude app’s Chat/, why: 'the Claude app’s own product feature, named as that product names it' },
  { word: 'chat', in: /its chat/, file: /^views\/home\/pictures\/who-model\.js$/, why: 'the Claude app’s OWN Chat tab (Anthropic’s product), where its chats call the MCP — not The Curator’s Ask (v4.22.0’s picture, back in v4.24.0)' },
  { word: 'chat', in: /Start a new chat/, file: /^views\/setup\/flows\/phone-saves\.js$/, why: 'a chat in Claude or ChatGPT, their own products: the last step that loads the new tools (the owner’s yes, 2026-12-28)' },
  { word: 'memory', in: /of their memory|An agent’s memory/, file: /^views\/projects\/pictures\/(project|read-tab)\.js$/, why: 'an agent’s own context window in plain words, as the entry above; the owner’s yes to version 2 of the project page ("1.7% of their memory")' },
  { word: 'chat', in: /unless they tell you otherwise themselves, in this chat, never/, file: /^shared\/agent-instructions\.js$/, why: 'v4.26.0, read by an agent: the conversation it is in with its person, not the app’s Ask' },
  { word: 'chat', in: /email or chat/, why: 'ordinary English: how a person might send a code to someone' },
  { word: 'token', in: /Cloudflare token/, why: 'Cloudflare’s own credential, always named as Cloudflare’s (Phone & web, v4.21.0; the same rule as “GitHub token”, glossary D8)' },
  { word: 'Token', in: /Token name:|Create (Custom )?Token/, file: /^views\/setup\/flows\/phone\.js$/, why: 'the labels on GitHub’s and Cloudflare’s own pages that the person is told to read or press (“Token name”, “Create Custom Token”, “Create Token”)' },
  { word: 'Token', in: /Token breakdown/, file: /views\/chat\.js$/, why: 'the model’s unit of text (Pro), the glossary’s “Token (model)”' },
  // — legal terms —
  { word: 'Contributor', in: /retains copyright/, why: 'the legal name of the data-handling term a Shared Brain admin chooses' },
  { word: 'Contributors', in: /copyright/, why: 'the legal text of the data-handling terms (glossary: contributor only in legal text)' },
  { word: 'contributor', in: /retains copyright/, why: 'the legal name of the data-handling term' },
  { word: 'contributors', in: /keep copyright/, why: 'the legal name of the data-handling term' },
  { word: 'collective', in: /collective\/&lt;this&gt;/, why: 'the repository folder name a Shared Brain uses on GitHub' },
  { word: 'sync', in: /in sync/, why: 'ordinary English for a foundation kept in step with its source folder (not Backup)' },
  { word: 'Documents', in: /If it is in Documents, Desktop/, file: /user-errors\.js$/, why: 'the name of a macOS folder' },
  // — "Documents" / one item ————————————————————————————————————————————
  { word: 'Documents', in: /\/Users\/you\/Documents/, why: 'a macOS folder name in a path example' },
  // — "mirror" ——————————————————————————————————————————————————————————
  { word: 'mirror', in: /./, file: /(^|\/)(foundations-[a-z]+|foundations)\.js$|explainers\.js$|read-(page|model|wire)\.js$/, why: 'a foundation mirrored from a folder or repository (a different thing from a Shared Brain’s read-only copy)' },
  { word: 'Mirror', in: /./, file: /(^|\/)foundations-[a-z]+\.js$/, why: 'the same: the foundation Mirror button' },
  { word: 'mirrors', in: /./, file: /(^|\/)foundations-[a-z]+\.js$|explainers\.js$/, why: 'the same: what a project’s foundation source mirrors' },
  // — "Sync" is a name in ONE place we do not control ——————————————————
  // (none)
  // — the agent-facing text a screen shows verbatim ———————————————————
  { word: 'ingests', in: /activityBars: a unit is required/, file: /shared\/viz\.js$/, why: 'a developer error message (unit examples), never drawn' },
  { word: 'Resuming', in: /Resuming…/, file: /views\/health-compare\.js$/, why: 'a paused Compare all JOB resuming (never an agent harness continuing from a handoff)' },
  // — Time Machine is a macOS product ————————————————————————————————
  { word: 'Machine', in: /Time Machine/, why: 'Apple’s Time Machine' },
];

/** The shown text of one string: tags removed, their shown attributes kept. */
export function visibleText(t) {
  if (/^\[[\w/-]+\]/.test(t)) return ''; // "[sync-run] listener failed": a console tag
  if (t.includes('<') || /\b(class|id|data-[\w-]+|for|name|type|role|href|style)="/.test(t)) {
    t = t.replace(/<[^>]*>?/g, (m) => {
      const a = [...m.matchAll(/\b(?:title|aria-label|placeholder|alt|aria-description)="([^"]*)"/g)].map((x) => x[1]);
      return ' ' + a.join(' ') + ' ';
    });
    // a tag that ends in the next template piece leaves its attributes in this one
    t = t.replace(/\s*\b(?:class|id|data-[\w-]+|for|name|type|role|href|style|value|autocomplete|spellcheck|tabindex|hidden|disabled|inert|aria-[\w-]+)="[^"]*"/g, (m) => {
      const a = /\b(?:title|aria-label|placeholder|alt|aria-description)="([^"]*)"/.exec(m);
      return a ? ' ' + a[1] + ' ' : ' ';
    });
  }
  // an identifier, a class, a route, a key: made only of identifier-ish characters (a label with a …, ’ or other punctuation is text)
  // (v4.15.0 audit 1: a lone word that ends in a label's punctuation — "Ingested:", "Pull…" — is text, not an identifier)
  if (!/\s/.test(t) && /^[\w$.\-/:#@\[\]=*>~%?&,(){}+;|\\^<]+$/.test(t) && !/^[A-Z][a-z]+$/.test(t) && !/^[A-Z][A-Za-z]+[:!?,;]$/.test(t) && !/^[A-Z][a-z]+(-[a-z]+)+…?$/.test(t)) return '';
  return t.replace(/\u0000/g, ' ').trim();
}

/**
 * Words retired in ONE area only. "Sources" is right for the files a person adds
 * (Sources, Add a source) and wrong for the pages an answer quoted, which are
 * "Cited pages" — so it is scanned in the files that draw an answer and the Map.
 */
const SCOPED = [
  { word: 'Sources', files: /^(shared\/answer\.js|shared\/constellation\/|views\/chat\/|views\/chat\.js)/, why: 'the pages an answer quoted are Cited pages' },
];

// v4.15.0 audit 1: a prose compound is the retired word too ("Re-ingest", "re-ingesting"): the word may follow a
// `re-` / `non-` prefix. A kebab-case identifier (a class, an id, "chat-pill") is still never the word.
const reOf = (w) => new RegExp('(?:(?<![\\w-])|(?<=\\b(?:[Rr]e|[Nn]on)-))' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-])', 'g');
const RES = W.RETIRED_WORDS.map((w) => [w, reOf(w)]);
const SCOPED_RES = SCOPED.map((x) => [x.word, reOf(x.word), x.files]);

/** Every retired word found in one visible text, with whether the allow list excuses it. */
export function findRetired(text, file = '', allow = ALLOW, words = RES) {
  const out = [];
  const list = words === RES ? [...words, ...SCOPED_RES.filter(([, , f]) => f.test(file)).map(([w, re]) => [w, re])] : words;
  for (const [w, re] of list) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const entry = allow.find((a) => a.word === w && a.in.test(text) && (!a.file || a.file.test(file)));
      out.push({ word: w, at: m.index, allowedBy: entry || null, context: text.slice(Math.max(0, m.index - 30), m.index + w.length + 30) });
    }
  }
  return out;
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    if (f === 'vendor') continue;
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(js|html)$/.test(f)) out.push(p);
  }
  return out;
}

function htmlStrings(src) {
  const t = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/<(script|style)[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  t.split('\n').forEach((line, i) => {
    const s = line.replace(/<[^>]*>/g, (m) => { const a = [...m.matchAll(/\b(?:title|aria-label|placeholder|alt)="([^"]*)"/g)].map((x) => x[1]); return ' ' + a.join(' ') + ' '; }).trim();
    if (s) out.push({ line: i + 1, text: s });
  });
  return out;
}

// ═══ §1 the scanner is not vacuous ═══
section('§1 the scanner finds what it must, and only that');
{
  for (const w of W.RETIRED_WORDS) {
    const hits = findRetired('Say x ' + w + ' y here', 'synthetic.js', []);
    ok(hits.some((h) => h.word === w), `"${w}" is found in a synthetic string`);
  }
  ok(findRetired(visibleText('Back up now'), 'x.js', []).length === 0, 'the glossary word "Back up now" is clean');
  ok(visibleText('<div class="sync-decision-title" id="sync-x">Hello there</div>') === 'Hello there', 'class and id attribute values are not shown text');
  ok(/Sync now/.test(visibleText('<button title="Sync now" class="a">Go go</button>')), 'a shown attribute (title) IS scanned');
  ok(visibleText('sync-status') === '' && visibleText('Sync') === 'Sync', 'an identifier is skipped; a capitalised single label is not');
  ok(visibleText('Push…') === 'Push…' && findRetired(visibleText('Push…'), 'x.js', []).length === 1, 'a one-word label with punctuation (“Push…”) is text, not an identifier');
  // v4.15.0 audit 1: the holes the first scanner left
  ok(visibleText('Ingested:') === 'Ingested:' && findRetired(visibleText('Ingested:'), 'x.js', []).length === 1, 'a lone word with a label colon ("Ingested:") is text and is found');
  ok(visibleText('Re-ingest') === 'Re-ingest' && findRetired(visibleText('Re-ingest'), 'x.js', []).length === 1 && visibleText('chat-pill') === '', 'a lone hyphenated capitalised label ("Re-ingest") is text and is found; a lowercase kebab identifier is still skipped');
  ok(findRetired('Re-ingest & update wiki', 'x.js', []).some((h) => h.word === 'ingest') && findRetired('Re-ingesting is safe', 'x.js', []).some((h) => h.word === 'ingesting'), 'a "Re-" compound is the retired word ("Re-ingest", "Re-ingesting")');
  ok(findRetired('it stays chat-only', 'x.js', []).length >= 1, '"chat-only" is found');
  ok(findRetired('chat-pill lb-sm', 'x.js', []).length === 0 && findRetired(visibleText('#chat-thread .chat-msg'), 'x.js', []).length === 0, 'a kebab-case class or selector ("chat-pill", "#chat-thread") is never the word');
  ok(findRetired('Build your wiki', 'x.js', []).length >= 1 && findRetired('Deleted domains, projects, notes', 'x.js', []).length === 1, '"your wiki" and "…, notes" (handoffs) are found');
  ok(['read-only domain', 'Set it up for me', 'saved as “', 'About ready to resume', 'Resuming'].every((p) => findRetired('x ' + p + ' y', 'x.js', []).length >= 1), 'the phrases of the audit are found');
  const allowed = findRetired('Create a classic token on GitHub', 'x.js');
  ok(allowed.length === 1 && allowed[0].allowedBy, 'an allowed sense passes (GitHub’s own "classic token")');
  const bad = findRetired('Paste the token here', 'x.js');
  ok(bad.length === 1 && !bad[0].allowedBy, 'a bare "token" is not excused');
  const src = '// Sync now in a comment\n/* Pull */ const a = "Back up now"; const b = `Hello ${x("Push")} there`;';
  const strings = shownStrings(src).map((s) => s.text);
  ok(strings.includes('Back up now') && strings.includes('Push') && !strings.some((s) => /comment/.test(s) || s === 'Sync now in a comment'), 'the lexer returns strings (also inside ${ } holes) and drops comments', strings);
  ok(W.RETIRED_WORDS.length > 100, 'the retired list is not empty');
}

// ═══ §2 words.js ═══
section('§2 shared/words.js');
{
  ok(!W.RETIRED_WORDS.includes('session') && !W.RETIRED_WORDS.includes('Session'), '"session" is allowed (an agent’s run): not retired bare');
  ok(['Session start', 'Next session', 'Recent sessions', 'Past sessions'].every((p) => W.RETIRED_WORDS.includes(p)), 'the retired PHRASES that used "session" are listed');
  ok(Array.isArray(W.RETIRED_AGENTS_WORDS) && W.RETIRED_AGENTS_WORDS.includes('Next session') && !W.RETIRED_AGENTS_WORDS.includes('session'), 'the old RETIRED_AGENTS_WORDS alias exists, without bare "session"');
  const constants = Object.entries(W).filter(([k, v]) => typeof v === 'string' && !/^RETIRED/.test(k));
  const dirty = [];
  for (const [k, v] of constants) {
    if (k === 'FOUNDATIONS_GLOSS') continue;
    const hits = findRetired(v, 'shared/words.js').filter((h) => !h.allowedBy);
    if (hits.length) dirty.push(k + ' = "' + v + '" has "' + hits[0].word + '"');
  }
  ok(constants.length > 40 && dirty.length === 0, 'no glossary constant in words.js carries a retired word', dirty);
  // v4.19.0 (package W): the Team words are groups and functions, so §2 above cannot see them: render every leaf.
  const leaves = [];
  const walkLeaves = (v, where) => {
    if (typeof v === 'string') leaves.push([where, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => walkLeaves(x, where + '[' + i + ']'));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkLeaves(x, where + '.' + k);
    else if (typeof v === 'function') {
      try {
        const out = v('Ana Kos', 'Platform team', 'T-009', 'x');
        if (typeof out === 'string' || (out && typeof out === 'object')) walkLeaves(out, where + '()');
      } catch (_) { /* a function that wants a different shape is covered by namedSentences */ }
    }
  };
  for (const k of ['TEAM_START', 'TEAM_PLACE', 'TEAM_JOIN', 'TEAM_NO_ACCESS', 'TEAM_TASKS', 'TEAM_LEAVE', 'TEAM_REMOVE', 'TEAM_WRONG_PERSON', 'HOME_WORDS', 'READY_WORDS', 'WIDGET_WORDS', 'TEAM_GLOSS']) walkLeaves(W[k], k);
  for (const [code, f] of Object.entries(W.REFUSAL_WORDS)) walkLeaves(f({ owner: 'Ana Kos', person: 'Ben Ito', other: 'Codex', harness: 'Codex' }), 'REFUSAL_WORDS.' + code);
  for (const [id, text] of W.namedSentences({ brain: 'Platform team', project: 'ticket-search', repo: 'search-team', org: 'acme-demo', domain: 'Code' })) leaves.push(['namedSentences.' + id, text]);
  const dirtyLeaves = [];
  for (const [where, text] of leaves) for (const h of findRetired(visibleText(text), 'shared/words.js')) if (!h.allowedBy) dirtyLeaves.push(where + ' has "' + h.word + '": …' + h.context + '…');
  ok(leaves.length > 150 && dirtyLeaves.length === 0, 'no sentence of the v4.19.0 Team words carries a retired word (' + leaves.length + ' read)', dirtyLeaves);
  ok(W.RETIRED_WORDS_V419.every((w) => !W.RETIRED_WORDS.includes(w) || true) && W.RETIRED_WORDS_V419.length >= 4, 'the v4.19.0 retired words are listed for the views to merge (W-API.md)');
  ok(W.FOUNDATIONAL === 'Foundations' && W.NEW_CONVERSATION === 'New conversation' && W.BACK_UP_NOW === 'Back up now', 'the three most-changed words are the glossary’s');
}


/** agent-instructions.js without the KNOWN_BLOCKS list (the earlier shipped texts, which keep their old words on purpose). */
function withoutKnownBlocks(src) {
  const a = src.indexOf('export const KNOWN_BLOCKS');
  const b = src.indexOf('export function composeKnownBlock');
  if (a === -1 || b === -1 || b < a) return src;
  return src.slice(0, a) + src.slice(b);
}

// ═══ §3 THE SCAN ═══
section('§3 every shown string in src/public/next');
const used = new Set();
{
  const bad = [];
  let nStrings = 0, nFiles = 0;
  // src/dev/kit (the dev-only kit page) shows words too: scanned with the app (its paths are relative to src/dev/kit, prefixed "dev-kit/")
  const DEV_KIT = path.join(ROOT, 'src', 'dev', 'kit');
  const targets = [...walk(NEXT).map((f) => [f, path.relative(NEXT, f)]), ...walk(DEV_KIT).map((f) => [f, path.join('dev-kit', path.relative(DEV_KIT, f))])];
  for (const [file, rel] of targets) {
    if (rel === path.join('shared', 'words.js')) continue; // it LISTS the retired words (its constants are checked in §2)
    // v4.16.0: agent-instructions.js is scanned like every other file (the
    // block now speaks the glossary) EXCEPT KNOWN_BLOCKS, the earlier shipped
    // texts Setup recognises: their old words are the point (§3b proves the cut
    // hides nothing else).
    const src = rel === path.join('shared', 'agent-instructions.js') ? withoutKnownBlocks(readFileSync(file, 'utf8')) : readFileSync(file, 'utf8');
    const list = file.endsWith('.html') ? htmlStrings(src) : shownStrings(src);
    nFiles++;
    for (const s of list) {
      const text = file.endsWith('.html') ? s.text : visibleText(s.text);
      if (!text) continue;
      nStrings++;
      for (const h of findRetired(text, rel)) {
        if (h.allowedBy) used.add(h.allowedBy); else bad.push(rel + ':' + s.line + '  “' + h.word + '”  …' + h.context.replace(/\s+/g, ' ') + '…');
      }
    }
  }
  ok(nFiles > 100 && nStrings > 5000, `the scan really read the app (${nFiles} files, ${nStrings} strings)`);
  ok(bad.length === 0, 'no retired word in any shown string (' + bad.length + ' found)', bad.slice(0, 2000));
}

// ═══ §3b agent-instructions.js: the block speaks the glossary; only KNOWN_BLOCKS may not ═══
{
  const file = path.join(NEXT, 'shared', 'agent-instructions.js');
  const whole = readFileSync(file, 'utf8');
  const cutSrc = withoutKnownBlocks(whole);
  const hits = [];
  for (const s of shownStrings(cutSrc)) {
    for (const h of findRetired(visibleText(s.text), 'shared/agent-instructions.js')) if (!h.allowedBy) hits.push('agent-instructions.js:' + s.line + ' “' + h.word + '”');
  }
  ok(hits.length === 0, 'the instruction block (all four paragraphs, the copy toast, the drafting ask) carries no retired word (' + hits.length + ' found)', hits);
  // the cut hides ONLY the earlier texts: they really do hold the old words (else the cut would be hiding nothing, or the wrong thing)
  const known = whole.slice(whole.indexOf('export const KNOWN_BLOCKS'), whole.indexOf('export function composeKnownBlock'));
  const knownHits = [];
  for (const s of shownStrings(known)) for (const h of findRetired(visibleText(s.text), 'shared/agent-instructions.js')) if (!h.allowedBy) knownHits.push(h.word);
  ok(knownHits.length > 10 && cutSrc.length < whole.length && cutSrc.includes('export const TEMPLATE_READ_FIRST'), 'KNOWN_BLOCKS is the one region cut, and it holds the old words (' + knownHits.length + ' retired words in the earlier texts)');
}

// ═══ §4 the allow list holds no stale entry ═══
section('§4 the allow list');
{
  const stale = ALLOW.filter((a) => !used.has(a) && !a.optional);
  ok(stale.length === 0, 'every allow entry still excuses a real string (no stale entry)', stale.map((a) => a.word + ' ~ ' + a.in + ' — ' + a.why));
  ok(ALLOW.every((a) => a.why && a.why.length > 10), 'every allow entry says why');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
