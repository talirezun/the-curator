#!/usr/bin/env node
/**
 * test-page-writer-code.js — OFFLINE, isolated, no model. A person's code and inner lists
 * pass the page writer as they were sent (piece P1).
 *
 * THE FAULT (up to v4.24.1). In Key Facts, Key Takeaways, Related and the other list sections
 * writePage took the empty line before `- b` out of a CODE BLOCK, and a code line that repeats
 * a bullet went altogether. The code then no longer looked like the text sent, so every
 * further save of the same text added the block once more. Of two bullets with the same words
 * one went, and its inner list hung under the other.
 *
 *   §1 the first save keeps every line where it stands; the 2nd, 3rd and 4th change no byte
 *   §2 through the real compile_to_wiki, the example of the report
 *   §3 a page an older version doubled stays as it is, and so does the code of a page that is only mentioned
 *   §4 what is new is still added: the rules of §3 never swallow another text
 *   §5 300 random pages with code and inner lists, beside a plain model of the rules
 *   §6 240 random pages without either: byte for byte what the writer gave before (marks built in below)
 *   §7 a page made to be hard is written in time
 *   §8 below code that nobody closed a page does not grow, and no line of it goes
 *
 * `node scripts/test-page-writer-code.js --marks` prints the marks of §6: they were made with the
 * writer of v4.24.1. A red §6 is a change of ordinary pages, never a reason to print them again.
 * All text is invented.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); } };
const section = (t) => console.log('\n' + t);

const ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-writer-code-'));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_INSTANCE_DIR = path.join(ROOT, 'instances');

// The marks of pages 108 and 167 hold a fault of their own: Windows line ends, and one link line that came once more at every save. Piece P8
// repairs it, so these pages may also have the second mark (the same page, that line once). Every other page has one mark only.
const ALSO = { 108: 'bd1b', 167: 'f630' };
const MARKS = 'e5582ccc213ecdb2e832878b1071a271d741eeea1b100dcf31c6dcd3287ff0288ce95219ebd032bc1d91ee896e9967876377c85a99b781ad76a6605d8864a745ae3ab39698592f982cd0d59db372355f6c662ccee558beda1f2c4b37d0023549a455e83b55a8f7b3b545870840af187c06c3f94cf7344b6ee19233db32d9165529df6fb3ec47b3cf2fb23c291401f0100d03590898a92f100ff297d60bcaaf9a56db1ae928b7f99f5ce10f945cc5cdf5de4dea36d81bb8cc1bd995d4bb35810b379e918212bf61f346cd6ca9a24176d8d5cb8b2352f37d91d093f6de25660b4b2deb1f0b76e6e79ee5237b34a6f41fa75a53cd02243ecda2c56d4175ffb1f12cdf6f69c6b854d94b3f35f52f866641ee3e806a280b3ff81f24975b133dc97218805e9cc284dd81015c7863a4f12cf0e5d8414792211309b88610f6204af1274832721afc6b8ed7520245280f632938a674293aff07d6f18cba3954ac8602b7567f80f6b55761aa1e0d662b1d6b9dc5d1020856f383cbb72bea82b9c7d424428ecc8d1d136acbde1cc15d9866e25af34b831636beb4790e29dbd91133c54388708097038423b28b852e3ea4aa2dc72755e91d3107a64ec9ec47e83dfce744b894ad5530cb091032b6fee3f84159ee8022ce3ab96d8feeaffab65de946adf42eac';

let n = 0;
/** A brain of its own with, if given, one page on disk. */
function brain(text, rel = 'concepts/page.md') {
  const name = 'd' + (++n);
  const wiki = path.join(DOMAINS, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), '# D\n');
  writeFileSync(path.join(wiki, 'index.md'), '# Index\n');
  const file = path.join(wiki, rel);
  if (text !== undefined) writeFileSync(file, text);
  return { name, wiki, file, read: () => readFileSync(file, 'utf8') };
}
const HEAD = '---\ntype: concept\ntags: [type/concept]\ncreated: 2026-01-01\nupdated: 2026-01-01\n---\n';
const TOP = '# Page\n\nA page about the workshop.\n\n';
const F = '```';
/** A small seeded chance: the same pages on every computer. */
function chance(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { int: (k) => Math.floor(next() * k), pick: (l) => l[Math.floor(next() * l.length)] };
}

const real = { warn: console.warn, error: console.error };
console.warn = () => {}; console.error = () => {};
try {
  const { __setDomainsDirOverride } = await import('../src/brain/config.js');
  __setDomainsDirOverride(DOMAINS);
  const files = await import('../src/brain/files.js');
  const { writePage } = files;

  // ── §1 ──────────────────────────────────────────────────────────────────
  // [name, what stands under the heading, what the page must then hold there (none: the same)]
  const CASES = [
    ['an empty line before "- " in code', [F, 'a', '', '- b', F]],
    ['the same with ~~~', ['~~~yaml', 'steps:', '', '- run', '', '- stop', '~~~']],
    ['a longer fence with a short one inside', ['````', F, 'a', '', '- b', F, '', '- c', '````']],
    ['a fence moved in by three signs', ['   ' + F, 'a', '', '- b', '   ' + F]],
    ['several empty lines in code', [F, 'a', '', '', '', '- b', F]],
    ['code lines that repeat each other', [F, '- b', '- b', '', '- b', F]],
    ['a code line that repeats a bullet above', ['- b', '', F, '- b', F]],
    ['a code line that a bullet below repeats', [F, '- b', F, '', 'More words.', '', '- b', '- c'], [F, '- b', F, '', 'More words.', '- b', '- c']],
    ['a bare link in code, and the same as a bullet', [F, '- [[lathe]]', F, '', 'More words.', '', '- [[lathe]]'], [F, '- [[lathe]]', F, '', 'More words.', '- [[lathe]]']],
    ['a bare link as a bullet, words about it in code', ['- [[lathe]]', '', F, '- [[lathe]] turns wood', F]],
    ['a heading in code, bullets after it', [F, '## Definition', '- b', F, '', '- after', '- after']
      , [F, '## Definition', '- b', F, '- after']],
    ['a list section’s heading in code', [F, '## Related', '', '- b', '', '- b', F]],
    ['code nobody closed', ['- q', '', F, 'a', '', '- b', '', '- b']],
    ['two different blocks', [F, 'a', '', '- b', F, '', F, 'a', '- b', F]],
    ['the second block, not only the first', [F, 'x', F, '', 'Words.', '', F, 'a', '', '- b', F]],
    ['code moved in by four', ['Words.', '', '    a', '', '    - b', '', '    - b']],
    ['code inside a bullet', ['- item', '', '  ' + F, '  a', '', '  - b', '  ' + F, '- z']],
    ['two bullets with the same words, each with its own list', ['- Setup', '  - one', '- Setup', '  - two']],
    ['the same, both lists the same', ['- Setup', '  - one', '- Setup', '  - one']],
    ['three levels deep', ['- Setup', '  - one', '    - deep', '- Other', '  - one', '- Setup', '  - one', '    - deeper']],
    ['moved in with a tab', ['- Setup', '\t- one', '- Setup', '\t- two']],
    ['a further paragraph of its own', ['- Setup', '', '  first words', '- Setup', '', '  second words']],
    ['a sentence that goes on in the next line', ['- Setup', 'goes on here', '- Setup', 'goes on there']],
    ['a bare link with a list of its own', ['- [[lathe]]', '  - oil it', '- [[saw]]', '- [[lathe]] turns wood']],
    ['words about a link, then the bare link with a list', ['- [[lathe]] turns wood', '- [[saw]]', '- [[lathe]]', '  - oil it']],
    ['a bare link, then the same bare link with a list of its own', ['- [[lathe]]', '- [[saw]]', '- [[lathe]]', '  - oil it']],
    ['the plain bullet again is still a repeat', ['- Setup', '  - one', '- Other', '- Setup'], ['- Setup', '  - one', '- Other']],
    ['a sub-heading right below is no line of the bullet', ['- one', '- one', '### More', 'words'], ['- one', '### More', 'words']],
    ['empty lines between bullets still go', ['- one', '', '- two', '', '', '- three'], ['- one', '- two', '- three']],
    ['and after code too', [F, 'a', F, '', '- one', '', '- two'], [F, 'a', F, '- one', '- two']],
  ];
  const saveTwice = async (dom, text, opts, rel = 'concepts/page.md') => {
    const outs = [];
    for (let i = 0; i < 4; i++) { await writePage(dom.name, rel, text, opts); outs.push(dom.read()); }
    return outs;
  };
  const bodyOf = (t) => t.replace(/\r/g, '').replace(/^---\n[\s\S]*?\n---\n/, '');
  section('§1 as sent at the first save, unchanged at the 2nd, 3rd and 4th');
  for (const [name, lines, want] of CASES) {
    const bad = [];
    for (const head of ['Key Facts', 'Key Takeaways', 'Related']) {
      for (const [how, opts] of [['compile_to_wiki', { authored: true }], ['ingest', {}]]) {
        for (const crlf of [false, true]) {
          const sent = `${HEAD}${TOP}## ${head}\n${lines.join('\n')}\n`;
          const outs = await saveTwice(brain(), crlf ? sent.replace(/\n/g, '\r\n') : sent, opts);
          const at = `${head}, ${how}${crlf ? ', Windows line ends' : ''}`;
          // Windows pages are not tidied at all, before and after: there the text stands as it was sent.
          const expect = `${TOP}## ${head}\n${(crlf ? lines : want || lines).join('\n')}\n`;
          if (bodyOf(outs[0]).trimEnd() !== expect.trimEnd()) bad.push([at, 'first save', bodyOf(outs[0]).slice(TOP.length)]);
          const moved = outs.findIndex((o, i) => i && o !== outs[0]);
          if (moved > 0) bad.push([at, `save ${moved + 1} changed the page`, bodyOf(outs[moved]).slice(TOP.length)]);
        }
      }
    }
    ok(!bad.length, name, bad[0]);
  }
  {
    // The section after the code is a list section too, and the page is a summary.
    const sent = `${HEAD.replace('concept\ntags: [type/concept]', 'summary\ntags: [type/summary]')}# Source\n\n**Source:** a.md\n\n## Key Takeaways\n${F}\na\n\n- b\n${F}\n\n## Key Facts\n- x\n  - one\n- x\n  - two\n\n## Entities Mentioned\n- [[lathe]]\n`;
    const dom = brain(undefined, 'summaries/source.md');
    writeFileSync(path.join(dom.wiki, 'entities', 'lathe.md'), `${HEAD}# Lathe\n\n## Definition\nTurns wood.\n`);
    writeFileSync(path.join(dom.wiki, 'entities', 'saw.md'), `${HEAD}# Saw\n\n## Definition\nCuts wood.\n`);
    await writePage(dom.name, 'summaries/source.md', sent, {});
    const seen = [];
    for (let i = 0; i < 3; i++) { await files.syncSummaryEntities(dom.name, 'summaries/source.md', ['entities/lathe.md', 'entities/saw.md']); seen.push(dom.read()); }
    ok(seen[0].includes(`${F}\na\n\n- b\n${F}`) && seen[0].includes('- x\n  - one\n- x\n  - two\n') && seen[0].includes('- [[saw]]'), 'a summary and its list of entities: code and inner lists stand', seen[0]);
    ok(seen[1] === seen[0] && seen[2] === seen[0], 'and putting the list right again changes nothing');
  }

  // ── §2 ──────────────────────────────────────────────────────────────────
  section('§2 compile_to_wiki, the example of the report, saved four times');
  {
    const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
    const { createStorageAdapter } = await import('../mcp/storage/local.js');
    const storage = createStorageAdapter({ domainsPath: DOMAINS });
    const dom = brain(`${HEAD}${TOP}## Definition\nThe workshop has tools.\n`);
    const block = `${F}\na\n\n- b\n${F}`;
    const sizes = [];
    for (let i = 1; i <= 4; i++) {
      const res = await compileToWikiHandler({ domain: dom.name, title: `Save ${i}`, summary_content: `# Save ${i}\n\n## Key Takeaways\n- k${i}\n`,
        additional_pages: [{ path: 'concepts/page.md', content: `# Page\n\n## Key Facts\n${block}\n` }] }, storage);
      if (!res || res.ok !== true) { sizes.push('refused'); continue; }
      sizes.push(dom.read().split(block).length - 1 + '/' + (dom.read().split(F).length - 1));
    }
    ok(sizes.every((x) => x === '1/2'), 'the block stands there once, as it was sent (blocks as sent / fence lines)', sizes);
  }

  // ── §3 ──────────────────────────────────────────────────────────────────
  section('§3 pages an older version wrote stay as they are');
  // What v4.24.1 left on disk after three saves of the text at the left.
  const OLD = [
    ['doubled code', [F, 'a', '', '- b', F], [F, 'a', '- b', F, '', F, 'a', F, '', F, 'a', F]],
    ['code saved once', [F, 'a', '', '- b', F], [F, 'a', '- b', F]],
    ['code saved once, two empty lines, two places', ['~~~', 'a', '', '', '- b', 'c', '', '- d', '~~~'], ['~~~', 'a', '- b', 'c', '- d', '~~~']],
    ['doubled inner lists', ['- Setup', '  - one', '- Setup', '  - two'], ['- Setup', '  - one', '  - two', '  - one', '  - two', '  - one', '  - two']],
    ['a further paragraph', ['- Setup', '', '  first words', '- Setup', '', '  second words'], ['- Setup', '', '  first words', '', '  second words']],
  ];
  for (const [name, sent, there] of OLD) {
    const bad = [];
    for (const head of ['Key Facts', 'Key Takeaways', 'Related']) for (const crlf of [false, true]) for (const authored of [true, false]) {
      const page = `${HEAD}${TOP}## ${head}\n${there.join('\n')}\n`;
      const dom = brain(crlf ? page.replace(/\n/g, '\r\n') : page);
      const before = dom.read();
      for (let i = 1; i <= 3; i++) {
        await writePage(dom.name, 'concepts/page.md', `${TOP}## ${head}\n${sent.join('\n')}\n`, authored ? { authored } : {});
        if (dom.read() !== before) { bad.push([head, crlf ? 'Windows line ends' : '', authored ? 'compile_to_wiki' : 'ingest', 'save ' + i, bodyOf(dom.read()).slice(TOP.length)]); break; }
      }
    }
    ok(!bad.length, `${name}: the same text again changes no byte`, bad[0]);
  }
  {
    // There a LINE is missing too: the right block comes once, and then no more. What stands there stays.
    const dom = brain(`${HEAD}${TOP}## Key Facts\n- b\n\n${F}\na\n${F}\n`);
    const sent = `${TOP}## Key Facts\n- b\n\n${F}\na\n\n- b\n${F}\n`;
    const outs = await saveTwice(dom, sent, { authored: true });
    ok(outs[0].includes(`${F}\na\n${F}`) && outs[0].split(`${F}\na\n\n- b\n${F}`).length === 2 && outs[3] === outs[0], 'an older version lost a line of the code: the whole block is added once, never twice', bodyOf(outs[3]));
  }
  {
    const text = `${HEAD}# Lathe\n\n## Related\n- [[saw]]\n\n${F}\noil\n\n- wipe\n\n- wipe\n${F}\n`;
    const dom = brain(text, 'entities/lathe.md');
    await writePage(dom.name, 'summaries/s.md', '# S\n\n## Key Takeaways\n- k\n\n## Entities Mentioned\n- [[lathe]]\n', {});
    ok(dom.read().includes(`${F}\noil\n\n- wipe\n\n- wipe\n${F}`) && /summaries\/s\b/.test(dom.read()), 'a page a summary only mentions gets its link, and its code stays', dom.read());
  }

  // ── §4 ──────────────────────────────────────────────────────────────────
  section('§4 what is new is still added');
  for (const [name, there, sent, want] of [
    ['a further line in the code', [F, 'a', F], [F, 'a', '', '- c', F], `${F}\na\n\n- c\n${F}`],
    ['another empty line in the code (not before "- ")', [F, 'a', 'b', F], [F, 'a', '', 'b', F], `${F}\na\n\nb\n${F}`],
    ['the same list under another bullet', ['- Setup', '  - one'], ['- Cleaning', '  - one'], '- Cleaning\n  - one'],
    ['a further line in the inner list', ['- Setup', '  - one'], ['- Setup', '  - one', '  - three'], '- Setup\n  - one\n  - three'],
    ['another inner list under the same words', ['- Setup', '  - one'], ['- Setup', '  - on'], '- Setup\n  - on\n'],
    ['the inner list in another order', ['- Setup', '  - one', '  - two'], ['- Setup', '  - two', '  - one'], '- Setup\n  - two\n  - one'],
  ]) {
    const page = `${HEAD}${TOP}## Key Facts\n${there.join('\n')}\n`;
    const dom = brain(page);
    const outs = await saveTwice(dom, `${TOP}## Key Facts\n${sent.join('\n')}\n`, { authored: true });
    ok(outs[0].includes(`${there.join('\n')}\n`) && outs[0].includes(want) && outs[3] === outs[0], name, bodyOf(outs[0]).slice(TOP.length));
  }
  {
    // Both in ONE text: the page did not hold the second, so it is no repeat of an old write.
    const dom = brain(`${HEAD}${TOP}## Definition\nWords.\n`);
    const both = `- Setup\n  - one\n  - two\n- Other\n- Setup\n  - one\n\n${F}\na\n- b\n${F}\n\n${F}\na\n\n- b\n${F}\n`;
    const outs = await saveTwice(dom, `${TOP}## Key Facts\n${both}`, { authored: true });
    ok(outs[0].includes('- Other\n- Setup\n  - one\n') && outs[0].includes(`${F}\na\n- b\n${F}`) && outs[0].includes(`${F}\na\n\n- b\n${F}`) && outs[3] === outs[0], 'two alike in one text are both kept', bodyOf(outs[0]).slice(TOP.length));
  }

  // ── §5 ──────────────────────────────────────────────────────────────────
  section('§5 300 random pages with code and inner lists');
  {
    const HEADS = ['Key Facts', 'Key Takeaways', 'Related', 'Examples', 'Definition', 'Notes'];
    const W = ['oil', 'wood', 'kiln', 'saw', 'clay'];
    /** Blocks of a section: the lines sent, and the lines that must stand there afterwards. */
    const make = (c) => {
      const out = [];
      const sections = 1 + c.int(3);
      const used = new Set();
      for (let s = 0; s < sections; s++) {
        const head = c.pick(HEADS);
        if (used.has(head)) continue;
        used.add(head);
        const blocks = [];
        for (let b = 0, k = 1 + c.int(4); b < k; b++) {
          const kind = c.int(3);
          if (kind === 0) {
            const mark = c.pick([F, '~~~', '````']);
            const inner = [];
            for (let i = 0, m = 1 + c.int(6); i < m; i++) inner.push(c.pick(['', '', '- ' + c.pick(W), '- [[' + c.pick(W) + ']]', c.pick(W) + ' = 1', '## ' + c.pick(HEADS), '# note']));
            blocks.push([mark, ...inner, mark]);
          } else if (kind === 1) {
            const own = [];
            for (let i = 0, m = 1 + c.int(3); i < m; i++) own.push(c.pick(['  - ', '    - ', '  ']) + c.pick(W) + ' ' + c.int(3));
            blocks.push(['- ' + c.pick(W), ...own]);
          } else blocks.push([`Words number ${out.length}${b}${s} about ${c.pick(W)}.`]);
        }
        out.push({ head, blocks });
      }
      return out;
    };
    let first = null; let count = 0;
    for (let seed = 1; seed <= 300 && !first; seed++) {
      const c = chance(seed);
      const secs = make(c);
      const sent = HEAD + TOP + secs.map((s) => `## ${s.head}\n${s.blocks.map((b) => b.join('\n')).join('\n\n')}\n`).join('\n');
      const authored = c.int(2) === 0;
      const outs = await saveTwice(brain(), sent, authored ? { authored } : {});
      // The model: a block stands where it stood, whole; only empty lines BETWEEN blocks may go.
      let at = 0; let missing = null;
      for (const s of secs) for (const b of [[`## ${s.head}`], ...s.blocks]) {
        const hit = ('\n' + outs[0]).indexOf('\n' + b.join('\n') + '\n', at);
        if (hit < 0) { missing = missing || b; continue; }
        at = hit + b.join('\n').length;
      }
      const lines = (t) => t.split('\n').filter((l) => l.trim()).join('\n');
      const moved = outs.findIndex((o) => o !== outs[0]);
      if (missing || lines(outs[0]) !== lines(sent) || moved > 0) first = { seed, missing, moved, sent: sent.slice(HEAD.length + TOP.length), page: bodyOf(outs[Math.max(0, moved)]).slice(TOP.length) };
      count++;
    }
    ok(!first, `each block whole and in its order, nothing added by the 2nd to 4th save (${count} pages)`, first);
  }

  // ── §6 ──────────────────────────────────────────────────────────────────
  section('§6 240 random pages without code in a list section and without inner lists: as v4.24.1 wrote them');
  {
    const LIST = ['Key Facts', 'Key Takeaways', 'Related', 'Key Points', 'Examples', 'Entities Mentioned', 'Concepts Introduced or Referenced', 'Applications', 'Key Ideas'];
    const PLAIN = ['Definition', 'Notes', 'Summary', 'key facts', 'History'];
    const W = ['oil', 'Oil', 'wood', 'kiln', 'saw', 'clay', 'glaze', 'fee 12', 'fee 14', 'door', 'key', 'visitor'];
    const L = ['lathe', 'saw', 'entities/saw', 'kiln', 'Kiln', 'saw|the saw', 'dr-lathe', 'saw.md'];
    const page = (c) => {
      const out = [HEAD + TOP.trimEnd(), ''];
      for (let s = 0, m = 1 + c.int(4); s < m; s++) {
        const list = c.int(3) > 0;
        out.push(`## ${c.pick(list ? LIST : PLAIN)}`);
        if (c.int(3) === 0) out.push('');
        for (let b = 0, k = 1 + c.int(3); b < k; b++) {
          const kind = c.int(list ? 6 : 8);
          if (kind < 4) {
            for (let i = 0, q = 1 + c.int(6); i < q; i++) {
              out.push(c.pick([`- ${c.pick(W)}`, `- [[${c.pick(L)}]]`, `- [[${c.pick(L)}]] ${c.pick(W)} and ${c.pick(W)}`, `- The ${c.pick(W)} is near the ${c.pick(W)}.`]));
              if (c.int(4) === 0) out.push('');
              if (c.int(9) === 0) out.push('', '');
            }
          } else if (kind === 4) out.push('', `The ${c.pick(W)} stands beside the ${c.pick(W)}. It costs ${c.int(90)} coins.`);
          else if (kind === 5) out.push('', `### ${c.pick(W)}`, '', `* ${c.pick(W)}`, `* ${c.pick(W)}`);
          else if (kind === 6) out.push('', '| Tool | Fee |', '|---|---|', `| ${c.pick(W)} | ${c.int(50)} |`);
          else out.push('', F, c.pick(W), '', '- ' + c.pick(W), F);
          out.push('');
        }
      }
      return out.join('\n') + '\n';
    };
    const marks = [];
    for (let seed = 1; seed <= 240; seed++) {
      const c = chance(10000 + seed);
      const eol = c.int(8) === 0 ? '\r\n' : '\n';
      const opts = c.pick([{}, { authored: true }, { repeatSource: true }, { keepLines: true, replace: true }]);
      const dom = brain();
      writeFileSync(path.join(dom.wiki, 'entities', 'lathe.md'), '# Lathe\n');
      writeFileSync(path.join(dom.wiki, 'entities', 'saw.md'), '# Saw\n');
      const h = createHash('sha256');
      const one = page(c); const two = page(c);
      for (const text of [one, two, one, two]) {
        await writePage(dom.name, 'concepts/page.md', text.replace(/\n/g, eol), opts);
        h.update(dom.read().replace(/^(created|updated): .*$/gm, '$1:'));
      }
      marks.push(h.digest('hex').slice(0, 4));
    }
    if (process.argv.includes('--marks')) console.log(marks.join(''));
    const want = MARKS.match(/.{4}/g) || [];
    const other = marks.map((m, i) => (m === want[i] || m === ALSO[i + 1] ? 0 : i + 1)).filter(Boolean);
    ok(marks.length === want.length && !other.length, 'two texts saved in turn, four saves: every byte as before', { pages: other.length, first: other.slice(0, 5) });
  }

  // ── §7 ──────────────────────────────────────────────────────────────────
  section('§7 a page made to be hard');
  for (const [name, text] of [
    ['30,000 repeated bullets with empty lines', '- a\n\n'.repeat(30000)],
    ['30,000 empty lines after each of 30 repeated bullets', ('- a\n' + '\n'.repeat(30000)).repeat(30)],
    ['20,000 lines of code', F + '\n' + 'a\n\n- b\n'.repeat(20000) + F + '\n'],
  ]) {
    const t0 = Date.now();
    const outs = [];
    const dom = brain();
    for (let i = 0; i < 2; i++) { await writePage(dom.name, 'concepts/page.md', `${HEAD}${TOP}## Key Facts\n${text}`, { authored: true }); outs.push(dom.read()); }
    const ms = Date.now() - t0;
    ok(ms < 15000 && outs[0] === outs[1], `${name}: written twice in time, the second changes nothing`, { ms, same: outs[0] === outs[1] });
  }

  // ── §8 ──────────────────────────────────────────────────────────────────
  section('§8 code nobody closed: what is added stands below it, outside, and once');
  const four = async (page, sent, opts) => {
    const dom = brain(page);
    const outs = [];
    for (let i = 0; i < 4; i++) { await writePage(dom.name, 'concepts/page.md', sent, opts); outs.push(bodyOf(dom.read())); }
    return outs;
  };
  const OPEN = [
    // [name, under "## Related" on the page, what is sent, the page afterwards]
    ['a link', ['- door', '', '~~~', 'steps'], '## Related\n- [[lathe]]', '- door\n\n~~~\nsteps\n~~~\n- [[lathe]]\n'],
    ['a plain bullet', ['- door', '', F, 'steps'], '## Related\n- The kiln costs 14 coins', `- door\n\n${F}\nsteps\n${F}\n- The kiln costs 14 coins\n`],
    ['a bullet with a list of its own', ['~~~~', '~~~', 'steps'], '## Related\n- The kiln costs 14 coins\n  - by day', '~~~~\n~~~\nsteps\n~~~~\n- The kiln costs 14 coins\n  - by day\n'],
    ['open inside a bullet', ['- item', '  ' + F, '  steps'], '## Related\n- [[lathe]]', `- item\n  ${F}\n  steps\n  ${F}\n- [[lathe]]\n`],
    ['open inside a bullet, a section the page lacks', ['- item', '  ' + F, '  steps'], '## Notes\nThe kiln costs 14 coins.', `- item\n  ${F}\n  steps\n  ${F}\n\n## Notes\nThe kiln costs 14 coins.\n`],
    ['a link and a section the page lacks, in one save', ['~~~', 'steps'], '## Related\n- [[lathe]]\n\n## Notes\nThe kiln costs 14 coins.', '~~~\nsteps\n~~~\n- [[lathe]]\n\n## Notes\nThe kiln costs 14 coins.\n'],
    ['a closing line moved in by four closes nothing', ['~~~', 'steps', '    ~~~', '- door'], '## Related\n- [[lathe]]', '~~~\nsteps\n    ~~~\n- door\n~~~\n- [[lathe]]\n'],
    ['a fence moved in by four inside a bullet is none', ['- item', '    ' + F, '- door'], '## Related\n- The kiln costs 14 coins\n  - by day', `- item\n    ${F}\n- door\n- The kiln costs 14 coins\n  - by day\n`],
  ];
  for (const [name, there, sent, want] of OPEN) {
    const bad = [];
    for (const opts of [{}, { authored: true }]) {
      const outs = await four(`# Page\n\n## Related\n${there.join('\n')}\n`, `# Page\n\n${sent}\n`, opts);
      if (outs[0] !== `# Page\n\n## Related\n${want}`) bad.push(['save 1', opts, outs[0]]);
      else if (outs[3] !== outs[0]) bad.push(['save 4', opts, outs[3]]);
    }
    ok(!bad.length, name, bad[0]);
  }
  {
    const outs = await four(`${HEAD}${TOP}## Key Facts\n- door\n\n## Related\n- [[saw]]\n`, `${TOP}## Key Facts\n- item\n  ${F}\n  steps\n`, { authored: true });
    ok(outs[0].endsWith(`- door\n- item\n  ${F}\n  steps\n  ${F}\n\n## Related\n- [[saw]]\n`) && outs[3] === outs[0], 'code sent open in a bullet does not make code of the section below it', outs[3]);
  }
  {
    const outs = await four(`${TOP}## Notes\n${F}\n`, `${TOP}## Key Facts\n- [[lathe]]\n\n${F}\n\n- [[lathe]]\n`, {});
    ok(outs[0].endsWith(`## Key Facts\n- [[lathe]]\n\n${F}\n\n- [[lathe]]\n${F}\n`) && outs[3] === outs[0], 'a bullet and code that holds the same bullet: both come at the first save', outs);
  }
  {
    const LINES = [F, '~~~', '  ' + F, '    ~~~', '````', '- oil', '- [[lathe]]', '- [[lathe]] turns wood', '  - one', '    - deep', '', '', 'steps', '- Setup', '## Related', '## Notes'];
    let first = null;
    for (let seed = 1; seed <= 1200 && !first; seed++) {
      const c = chance(70000 + seed);
      const text = () => `# Page\n\n## ${c.pick(['Related', 'Key Facts', 'Notes'])}\n${Array.from({ length: 1 + c.int(9) }, () => c.pick(LINES)).join('\n')}\n`;
      const opts = c.int(2) ? { authored: true } : {};
      const dom = brain();
      const own = text(); const sent = text();
      await writePage(dom.name, 'concepts/page.md', own, opts);
      const was = bodyOf(dom.read());
      const outs = [];
      for (let i = 0; i < 4; i++) { await writePage(dom.name, 'concepts/page.md', sent, opts); outs.push(bodyOf(dom.read())); }
      const gone = was.split('\n').find((l) => l.trim() && !outs[0].split('\n').includes(l));
      if (gone !== undefined || outs.some((o) => o !== outs[0])) first = { seed, gone, was, sent, one: outs[0], four: outs[3] };
    }
    ok(!first, '1,200 random pages with open code, another text saved four times: no line goes, saves 2 to 4 change no byte', first);
  }
  {
    // It is written with its closing line, and compared as it was sent.
    const bad = [];
    for (const there of ['## Notes\nThe shop opens at nine.\n', '']) {
      const outs = await four(`${TOP}${there}`, `# Page\n\n## Notes\n### Steps\n- item\n  ${F}\n  step 1\n`, { authored: true });
      if (!outs[0].endsWith(`### Steps\n\n- item\n  ${F}\n  step 1\n  ${F}\n`) || outs[3] !== outs[0]) bad.push(outs);
    }
    ok(!bad.length, 'code sent open in a bullet below a "###" heading comes once', bad[0]);
  }
  {
    const outs = await four(`${TOP}## Notes\nThe shop opens at nine.\n`, `# Page\n\n## Notes\nThe shop opens at nine. The kiln costs 14 coins.\n${F}\na\n\n- b\n${F}\n`, {});
    ok(outs[0].endsWith(`The shop opens at nine.\n\nThe kiln costs 14 coins.\n\n${F}\na\n\n- b\n${F}\n`) && outs[3] === outs[0], 'words that run straight into code: the code stays whole', outs[0]);
  }
  for (const [name, there, sent, want] of [
    ['a link', '## Related\n- door\n\n~~~\nsteps\n', '## Related\n- [[lathe]]\n', '## Related\n- door\n\n~~~\nsteps\n~~~\n- [[lathe]]\n'],
    ['open inside a bullet', `## Related\n- item\n  ${F}\n  steps\n`, '## Related\n- [[lathe]]\n', `## Related\n- item\n  ${F}\n  steps\n  ${F}\n- [[lathe]]\n`],
    ['a plain fact', `## Key Facts\n- a\n\n${F}\nsteps\n`, '## Key Facts\n- The kiln costs 14 coins\n', `## Key Facts\n- a\n\n${F}\nsteps\n${F}\n- The kiln costs 14 coins\n`],
    ['open inside a bullet, words for the foot', `## Related\n- item\n  ${F}\n  steps\n`, '## Notes\nThe kiln costs 14 coins.\n', `## Related\n- item\n  ${F}\n  steps\n  ${F}\n\n## Merged from work_shop\n\n### Notes\n\nThe kiln costs 14 coins.\n`],
    ['a link and words for the foot', '## Related\n~~~\nsteps\n', '## Related\n- [[lathe]]\n\n## Notes\nThe kiln costs 14 coins.\n', '## Related\n~~~\nsteps\n~~~\n- [[lathe]]\n\n## Merged from work_shop\n\n### Notes\n\nThe kiln costs 14 coins.\n'],
  ]) {
    const dom = brain(`${TOP}${there}`, 'concepts/work-shop.md');
    const outs = [];
    for (let i = 0; i < 4; i++) { await writePage(dom.name, 'concepts/work_shop.md', `# Page\n\n${sent}`, {}); outs.push(bodyOf(dom.read())); }
    ok(outs[0] === TOP + want && outs.every((o) => o === outs[0]), `the page arrives under another spelling: ${name}`, outs);
  }
  {
    // Outside a list section the old writer never touched code: there another empty line is another code, and leaving it out is said.
    const { composeReusedPage } = await import('../src/brain/page-merge.js');
    const dropped = [];
    composeReusedPage(`- item\n  ${F}\n  a\n- b\n  ${F}\n`, `- item\n  ${F}\n  a\n\n- b\n  ${F}\n`, { dropped });
    ok(dropped.length === 1, 'the old form of a code block counts for a block alone, not for a bullet that holds one: what is left out is said', dropped);
  }

  // ── §9 ──────────────────────────────────────────────────────────────────
  section('§9 Source: and Type: lines stay on pages');
  {
    const dom = brain(undefined, 'concepts/header.md');
    await writePage(dom.name, 'concepts/header.md', `# Header\n\n${F}\nType: bearer\nSource: mobile-app\nTags: x\n${F}\n`, {});
    const out = dom.read();
    ok(
      out.includes('Type: bearer\nSource: mobile-app\nTags: x\n') && /^tags: \[type\/concept\]$/m.test(out),
      'concepts/header.md keeps fenced Type:, Source:, Tags: and gets tags: [type/concept]',
      out,
    );
  }
  {
    const dom = brain(undefined, 'concepts/notes.md');
    await writePage(dom.name, 'concepts/notes.md', '# Notes\n\nSource: the offer of May, 14 euro\nDate Ingested: never mind\nType: B kiln\n', {});
    const out = dom.read();
    ok(
      out.includes('Source: the offer of May, 14 euro\n')
        && out.includes('Date Ingested: never mind\n')
        && out.includes('Type: B kiln\n'),
      'concepts/notes.md without Tags: keeps Source:, Date Ingested:, Type:',
      out,
    );
  }
  {
    for (const crlf of [false, true]) {
      const dom = brain(undefined, 'entities/ana.md');
      const sent = '# Ana\nType: person\nTags: a, b\n## Summary\n';
      await writePage(dom.name, 'entities/ana.md', crlf ? sent.replace(/\n/g, '\r\n') : sent, {});
      const out = dom.read();
      const body = bodyOf(out);
      ok(
        !/^Type:/m.test(body) && !/^Tags:/m.test(body) && /^tags: \[a, b, type\/entity\]$/m.test(out),
        `control entities/ana.md strips Type: and Tags: into frontmatter${crlf ? ' (CRLF)' : ''}`,
        out,
      );
    }
  }
  {
    const dom = brain(undefined, 'summaries/a.md');
    await writePage(dom.name, 'summaries/a.md', '# A\nSource: a.md\n\n## Key Takeaways\n- one\n', {});
    const out = dom.read();
    ok(
      /^source: a\.md$/m.test(out) && !/^Source:/m.test(bodyOf(out)),
      'control summary moves Source: into frontmatter and removes the body line',
      out,
    );
  }
  {
    const re = /^source:\s*\S/im;
    ok(
      !files.hasFieldOutsideCode(`# S\n\n${F}\nsource: mobile-app\n${F}\n`, re)
        && files.hasFieldOutsideCode('# S\n\nSource: a.md\n', re),
      'hasFieldOutsideCode ignores fenced source: and matches unfenced Source:',
    );
  }
  {
    const dom = brain(undefined, 'summaries/open.md');
    await writePage(dom.name, 'summaries/open.md', files.withSourceLine(`# Open\n\n${F}sh\ncurl x\n`, 'open.md'), {});
    const out = dom.read();
    ok(
      /^source: open\.md$/m.test(out) && !/^Source:/m.test(bodyOf(out)),
      'a summary that ends inside an unclosed code block still gets its source, and no line lands in the code',
      out,
    );
  }
  {
    const dom = brain(undefined, 'entities/last.md');
    await writePage(dom.name, 'entities/last.md', '# Last\nHi.\nTags: a', {});
    const out = dom.read();
    ok(out.endsWith('# Last\nHi.\n'), 'a field on the last line leaves the line end before it', out);
  }
  for (const [page, text, words] of [
    ['concepts/ls.md', '# Kiln\n\nThe kiln holds 1200 degrees.\u2028Tags: a, b\n\nEnd.\n', ['The kiln holds 1200 degrees.', 'End.']],
    ['summaries/ps.md', '# Offer\n\nThe price is 14 euro.\u2029Source: a.md\n', ['The price is 14 euro.']],
    ['concepts/cr.md', '# Old Mac\r\rAll of its text.\rTags: a, b\r', ['# Old Mac', 'All of its text.']],
    ['concepts/tags-ls.md', '# Kiln\n\nTags:\u2028The kiln holds 1200 degrees.\n', ['The kiln holds 1200 degrees.']],
    ['concepts/type-cr.md', '# Kiln\n\nType:\rMy words\nTags: a\n', ['My words']],
  ]) {
    const dom = brain(undefined, page);
    await writePage(dom.name, page, text, {});
    const out = dom.read();
    ok(words.every((w) => out.includes(w)), `${page}: a field behind another kind of line end takes no text along`, out);
  }
  {
    const dom = brain(undefined, 'summaries/ls-src.md');
    const sent = files.withSourceLine('# Kiln\n\nThe kiln holds 1200 degrees.\u2028Source: a.md\n', 'kiln.md');
    await writePage(dom.name, 'summaries/ls-src.md', sent, {});
    const out = dom.read();
    ok(/^source: kiln\.md$/m.test(out) && out.includes('The kiln holds 1200 degrees.'), 'summary whose only Source: is behind U+2028 gets frontmatter source: and keeps its words', out);
  }
  // A no-break space before or after the colon, as French is typed: still the field, and its line goes from the text.
  for (const [nbsp, name] of [['\u00a0', 'U+00A0'], ['\u202f', 'U+202F']]) {
    const page = `summaries/fr-${name.slice(2).toLowerCase()}.md`; const dom = brain(undefined, page);
    await writePage(dom.name, page, `# Four\n\nTags:${nbsp}argile\nType:${nbsp}summary\nSource${nbsp}: papier.pdf\n**Date ingested**${nbsp}:${nbsp}2026-12-01\n\nLe four tient 1200 degrés.\n`, {});
    const out = dom.read();
    ok(/^source: "?papier\.pdf"?$/m.test(out) && /argile/.test(out.split('---')[1]) && out.includes('2026-12-01') && !/^(Tags|Type|Source|\*\*Date)/m.test(bodyOf(out)) && out.includes('1200 degrés'), `${name} beside the colon: the fields are read, their lines go`, out);
  }
} catch (err) {
  ok(false, 'the suite ran to its end', String((err && err.stack) || err));
} finally {
  console.warn = real.warn; console.error = real.error;
  rmSync(ROOT, { recursive: true, force: true });
}
console.log(`\n${failed ? '✗' : '✓'} test-page-writer-code: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
