#!/usr/bin/env node
/**
 * test-instructions-p11.js — v4.18.0, the owner's finding P11 (DATA). OFFLINE:
 * temp folders only, no network, no real user data.
 *
 * The migration to the short section left an older section's domain note
 * ('and domain "projects" (the name exists in two domains, so always pass
 * `domain` on every call, saves included)') DANGLING after the short section:
 * the classifier did not know that rendering, read it as the person's added
 * words and kept them.
 *
 *   §1 every release's composition (KNOWN_BLOCKS, whole and first-k
 *      paragraphs) in EVERY domain rendering (both calls named, neither, the
 *      first only, the first with the note, both with the note) and several
 *      whitespace forms → "known" (never "known-edited"), and the update leaves
 *      the text outside the section byte-identical: no kept words, no note.
 *   §2 the scrubbed real-state shapes: two-domain-note-committed-claude.md
 *      (built from the emerald-shield shape), domain-note-claude.md and the
 *      real-states civic-shield CLAUDE.md → update, the note gone, the rest of
 *      the file byte for byte.
 *   §3 THE GUARD (section-write.js outsideKept): after an update the text
 *      outside the new section equals the text outside the old one plus only
 *      the kept additions the preview listed; otherwise planSection refuses
 *      `outside_changed`, with words in both layouts and no code in Simple.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures', 'instruction-sections');
const TMP = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'curator-p11-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'userdata');
process.env.CURATOR_NO_OPEN = '1';
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(path.join(TMP, 'domains'));
const AI = await import('../src/public/next/shared/agent-instructions.js');
const S = await import('../src/brain/setup-check.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { REFUSAL_WORDS } = await import('../src/brain/setup-install/words.js').catch(() => ({}));
const W = await import('../src/brain/setup-install/words.js');
const io = defaultIO();

let n = 0;
function folder(files) {
  const dir = path.join(TMP, `f${++n}`);
  mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(files)) writeFileSync(path.join(dir, k), v);
  return dir;
}
const plan = (dir, name, project, o = {}) => SW.planSection({ file: path.join(dir, name), domain: 'projects', project, io, platform: process.platform, ...o });
const NOTE_RE = /the name exists in\s+two domains/;

try {
  section('§1  every release × every domain rendering → known, the update keeps nothing but the person\'s text');
  {
    const P = 'harbor';
    const forms = {
      as: (t) => t,
      rewrapped: (t) => t.replace(/\n(?!\n)/g, ' ').replace(/(.{1,62})(\s+|$)/g, '$1\n'),
      crlf: (t) => t.replace(/\n/g, '\r\n'),
    };
    const before = '# Harbor\n\nOur rules.\n\n';
    const after = '\n## Testing\n\nRun npm test.\n';
    let count = 0;
    let renderings = 0;
    const bad = [];
    for (const e of AI.KNOWN_BLOCKS) {
      for (let k = 1; k <= e.paragraphs.length; k++) {
        const raw = e.paragraphs.slice(0, k).join('\n');
        const rs = S.domainRenderings(raw, { domain: 'projects', project: P });
        renderings = Math.max(renderings, rs.length);
        for (const r of rs) {
          for (const dn of [true, false]) {
            for (const [fname, f] of Object.entries(forms)) {
              const body = f(`${AI.HEADING}\n\n${r.text}\n`);
              const file = before.replace(/\n/g, fname === 'crlf' ? '\r\n' : '\n') + body + after.replace(/\n/g, fname === 'crlf' ? '\r\n' : '\n');
              const cls = S.classifySection(file.replace(/\r\n/g, '\n'), { domain: 'projects', project: P, domainNeeded: dn });
              const p = plan(folder({ 'CLAUDE.md': file }), 'CLAUDE.md', P, { domainNeeded: dn });
              count++;
              const next = p._next ? p._next.toString('utf8').replace(/\r\n/g, '\n') : '';
              const fn = file.replace(/\r\n/g, '\n');
              const want = fn.slice(0, cls.start) + AI.composeProjectSection({ domain: 'projects', project: P, domainNeeded: dn }).replace(/\n$/, '') + fn.slice(cls.end);
              if (!(next.startsWith(before) && next.endsWith(after))) bad.push(`${e.id} k=${k} ${fname}: the person's text moved`);
              if (cls.state !== 'known' || cls.additions.length || p.action !== 'update' || p.additions || next !== want || NOTE_RE.test(next)) {
                bad.push(`${e.id} k=${k} dn=${dn} ${fname} note=${NOTE_RE.test(r.text)}: ${cls.state} +${cls.additions.length} ${p.action} ${p.reason || ''}`);
              }
            }
          }
        }
      }
    }
    ok(renderings === 5, 'five domain renderings of a text that names the project twice (both, neither, first only, first + note, both + note)', renderings);
    ok(bad.length === 0, `all ${count} texts (${AI.KNOWN_BLOCKS.length} releases × first-k paragraphs × renderings × 2 domain rules × 3 forms): known, nothing kept, outside byte for byte`, bad.slice(0, 6));
    // knownCompositions (suites and the file reader) lists the note rendering too.
    const kc = SW.knownCompositions({ domain: 'projects', project: P, domainNeeded: true });
    ok(kc.some((c) => NOTE_RE.test(c.text)), 'knownCompositions lists the domain-note rendering');
  }

  section('§2  the scrubbed real-state shapes (emerald-shield, civic-shield)');
  {
    const cases = [
      [path.join(FIX, 'two-domain-note-committed-claude.md'), 'tidal-shield', 'v4.16.0'],
      [path.join(FIX, 'domain-note-claude.md'), 'beacon-yard', 'v3.76.1'],
      [path.join(HERE, 'fixtures', 'real-states', 'macbook', 'repos', 'civic-shield', 'CLAUDE.md'), 'civic-shield', null],
    ];
    for (const [file, project, id] of cases) {
      const text = readFileSync(file, 'utf8');
      const name = path.basename(path.dirname(file)) === 'civic-shield' ? 'civic-shield CLAUDE.md' : path.basename(file);
      const k = S.classifySection(text, { domain: 'projects', project, domainNeeded: true });
      ok(k.state === 'known' && k.additions.length === 0 && !k.domainMissing && (!id || k.id === id), `${name}: an earlier section the app knows (${k.id}), no added words`, [k.state, k.id, k.additions]);
      const p = plan(folder({ 'CLAUDE.md': text }), 'CLAUDE.md', project, { domainNeeded: true });
      const next = p._next ? p._next.toString('utf8') : '';
      ok(p.action === 'update' && !p.additions && !p.keepsWords, `${name}: update, nothing listed as kept`, [p.action, p.reason, p.additions]);
      ok(!NOTE_RE.test(next) && !/saves included\)/.test(next), `${name}: no dangling domain note after the update (P11)`, next.slice(-900));
      const old = S.classifySection(text, { domain: 'projects', project, domainNeeded: true });
      const nk = S.classifySection(next, { domain: 'projects', project, domainNeeded: true });
      ok(nk.state === 'current' && next.slice(0, nk.start) === text.slice(0, old.start) && next.slice(nk.end) === text.slice(old.end),
        `${name}: the text outside the section is byte-identical before and after`, [nk.state]);
      const again = plan(folder({ 'CLAUDE.md': next }), 'CLAUDE.md', project, { domainNeeded: true });
      ok(again.action === 'none', `${name}: once updated, nothing to do`, again.action);
    }
  }

  section('§3  THE GUARD: only the listed additions may appear outside the new section');
  {
    const P = 'harbor';
    const e = AI.KNOWN_BLOCKS.find((x) => x.id === 'v4.16.0');
    const old = `# Harbor\n\nIntro.\n\n${AI.HEADING}\n\n${AI.renderTemplate(AI.composeKnownBlock(e), { domain: 'projects', project: P })}`
      .replace('Save after every material', 'Our team note: keep handoffs short. Save after every material') + '\n## Testing\n\nRun npm test.\n';
    const dir = folder({ 'CLAUDE.md': old });
    const p = plan(dir, 'CLAUDE.md', P);
    ok(p.action === 'update' && p.additions && p.additions.some((a) => a.text === 'Our team note: keep handoffs short.'), 'an older section with the person\'s note: update, the note listed', [p.action, p.additions]);
    ok(p._next.toString('utf8').includes('Our team note: keep handoffs short.'), '…and kept (review M1)');
    const k = S.classifySection(old, { domain: 'projects', project: P });
    const args = { oldNorm: old, oldRange: [k.start, k.end], bom: false, kept: ['Our team note: keep handoffs short.'], shown: p.additions.map((a) => a.text), opts: { domain: 'projects', project: P, domainNeeded: false } };
    ok(SW.outsideKept({ ...args, next: p._next }) === true, 'the guard passes the real plan');
    const mut = (from, to) => Buffer.from(p._next.toString('utf8').replace(from, to), 'utf8');
    ok(SW.outsideKept({ ...args, next: mut('Intro.', 'Intro') }) === false, 'a word changed BEFORE the section → refused');
    ok(SW.outsideKept({ ...args, next: mut('Run npm test.', 'Run tests.') }) === false, 'a word changed AFTER the section → refused');
    ok(SW.outsideKept({ ...args, next: mut('Our team note: keep handoffs short.', 'Our team note: keep handoffs short.\n\nand domain "projects" (the name exists in two domains, so always pass `domain` on every call, saves included)') }) === false,
      'a dangling domain note the card never listed → refused (P11)');
    ok(SW.outsideKept({ ...args, shown: [] , next: p._next }) === false, 'kept words the card did not list → refused');
    ok(SW.outsideKept({ ...args, next: mut(/## Working state[\s\S]*?Make your first action/, '## Working state\n\nMake your first action') }) === false, 'a section that no longer reads as the current one → refused');
    ok(SW.outsideKept({ ...args, kept: [], shown: [], next: Buffer.from(old.replace('Our team note: keep handoffs short. ', ''), 'utf8') }) === false, 'the old section left in place → refused');

    // Through planSection: an addition past the preview's budget is kept but never listed → refused, file untouched.
    // 15 notes of ~700 characters each: the preview lists about 8,000 characters, the rest is "and N more".
    const note = (i) => `Note${i} ` + Array.from({ length: 130 }, (_, j) => `w${i}x${j}`).join(' ') + '.';
    let big = old;
    const spots = ['before acting.', 'continue or resume,', 'computer may have', 'with the', 'set to your', 'for Claude Code,', 'otherwise your', 'lowercase and hyphenated.', 'explicitly every time,', 'Save after every material', 'at least every ten', 'a save overwrites,', 'the complete state each time.', 'as that same name', 'if you know it'];
    spots.forEach((sp, i) => { big = big.replace(sp, sp + ' ' + note(i)); });
    const bp = plan(folder({ 'CLAUDE.md': big }), 'CLAUDE.md', P);
    ok(bp.action === 'refuse' && bp.reason === 'outside_changed', 'planSection: kept words beyond what the preview listed → refused outside_changed', [bp.action, bp.reason]);
    const words = (W.REFUSAL_WORDS || W.WORDS || W.default || {}).outside_changed || Object.values(W).map((v) => v && v.outside_changed).find(Boolean);
    ok(Array.isArray(words) && words.length === 2 && !/outside_changed/.test(words[0]) && /nothing was written/i.test(words[0]), 'outside_changed has plain words in Simple (no code) and a Pro line', words);
    void REFUSAL_WORDS;
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
