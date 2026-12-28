#!/usr/bin/env node
/**
 * test-page-writer-rest.js: OFFLINE, isolated, no model. What was left over after pieces P1 and P6 (piece P8).
 *
 *   §1 A page without frontmatter that opens with a rule: a `## Related` above the next rule was not seen, and got a twin at the foot.
 *   §2 A block (a bullet with lines of its own) below a sub-heading, left out because the page holds it under ANOTHER sub-heading:
 *      nobody was told. It may stay out; it may not go unsaid.
 *   §3 On a page with Windows line ends, one link line below a sub-heading of Related came once more at every save.
 *   §4 Frontmatter with no line in it (`---` directly below `---`): the text down to a later rule was edited as frontmatter, or a
 *      second block was put above it.
 *   §5 A summary whose code holds a line `## Notes`: the missing link sections were written into the code.
 *   §6 What the test of P6 did not see: which sub-headings a block stands under. The code was right; this holds it.
 *   §7 Random pages against a slow count of its own: nothing lost, nothing unsaid, no byte changed by the 2nd to 4th save.
 * All text is invented.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); } };
const section = (t) => console.log('\n' + t);
const ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-writer-rest-'));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_INSTANCE_DIR = path.join(ROOT, 'instances');

let n = 0;
function brain(text, rel = 'concepts/page.md') {
  const name = 'd' + (++n), wiki = path.join(DOMAINS, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), '# D\n');
  writeFileSync(path.join(wiki, 'index.md'), '# Index\n');
  const file = path.join(wiki, rel);
  if (text !== undefined) writeFileSync(file, text);
  return { name, wiki, file, read: () => readFileSync(file, 'utf8') };
}
const HEAD = '---\ntype: concept\ntags: [type/concept]\ncreated: 2026-01-01\n---\n';
const TOP = '# Page\n\nA page about the workshop.\n\n';
const F = '```';
const win = (t) => t.replace(/\r?\n/g, '\r\n');
const lf = (t) => t.replace(/\r/g, '');
const count = (text, part) => text.split(part).length - 1;
const still = (outs) => outs.every((o) => o === outs[0]);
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
  const { composeReusedPage } = await import('../src/brain/page-merge.js');
  /** Four saves of one text: the page after each, and what the first one said. */
  const four = async (dom, text, opts = {}, rel = 'concepts/page.md') => {
    const outs = []; const said = [];
    for (let i = 0; i < 4; i++) {
      await files.writePage(dom.name, rel, text, { ...opts, onWarn: (m) => { if (!i) said.push(m); } });
      outs.push(dom.read());
    }
    return { outs, said: said.join('\n') };
  };

  // ── §1 ──────────────────────────────────────────────────────────────────
  section('§1 a page that opens with a rule, and the link to a summary');
  const LINK = '- [[summaries/s]] — S';
  const DOORS = [
    ['a summary that names the page', async (dom) => { await files.writePage(dom.name, 'summaries/s.md', '# S\n\n## Key Takeaways\n- k\n\n## Entities Mentioned\n- [[lathe]]\n'); }],
    ['one link', async (dom) => { await files.injectSingleBacklink(dom.file, 's', 'S'); }],
    ['a link of Wiki health', async (dom) => { await files.injectRelatedLink(dom.file, 'summaries/s', 'S'); }],
  ];
  for (const [name, page, want] of [
    ['the link is there, above the next rule: nothing changes', `---\n# Lathe\n\n## Related\n${LINK}\n\n---\n\nA footer.\n`, null],
    ['it is not there: it goes into the section that is there', '---\n# Lathe\n\n## Related\n- [[saw]]\n\n## Notes\nx\n\n---\n\nA footer.\n', `---\n# Lathe\n\n## Related\n- [[saw]]\n${LINK}\n\n## Notes\nx\n\n---\n\nA footer.\n`],
    ['a heading in real frontmatter is no section', '---\ntitle: Lathe\n## Related\n---\n# Lathe\n\nWords.\n', `---\ntitle: Lathe\n## Related\n---\n# Lathe\n\nWords.\n\n## Related\n${LINK}\n`],
    ['a rule directly below the first one, the section, a later rule', `---\n---\n# Lathe\n\n## Related\n${LINK}\n\n---\n\nA footer.\n`, null],
    ['code between two rules stays code', `---\n# Lathe\n\n${F}\n## Related\n${F}\n\n---\n\nA footer.\n`, `---\n# Lathe\n\n${F}\n## Related\n${F}\n\n---\n\nA footer.\n\n## Related\n${LINK}\n`],
  ]) {
    const bad = [];
    for (const [how, press] of DOORS) for (const crlf of [false, true]) {
      const dom = brain(crlf ? win(page) : page, 'entities/lathe.md'), outs = [];
      for (let i = 0; i < 4; i++) { await press(dom); outs.push(dom.read()); }
      if (lf(outs[0]) !== (want ?? page) || !still(outs)) bad.push([how, crlf, outs[0], outs.map((o) => o.length)]);
    }
    ok(!bad.length, name, bad[0]);
  }

  // ── §2 ──────────────────────────────────────────────────────────────────
  section('§2 a block that is left out is said');
  const FEE = ['- fee 14', '  - clay pot stands here', '  - another line of words'];
  const pageOf = (...lines) => `${HEAD}${TOP}${lines.join('\n')}\n`;
  const textOf = (...lines) => `${TOP}${lines.join('\n')}\n`;
  const onPage = (t, lines) => count(lf(t), lines.join('\n'));
  for (const [name, there, sent] of [
    ['the page has both sub-headings, the block under the other', ['## Applications', '### Kiln', ...FEE, '', '### Lathe', '- door 12', '  - green'], ['## Applications', '### Lathe', ...FEE]],
    ['the sub-heading stands in another section', ['## Applications', '### Kiln', ...FEE, '', '## Notes', '### Lathe', 'x'], ['## Applications', '### Lathe', ...FEE]],
    ['the sub-heading stands only in code', ['## Applications', '### Kiln', ...FEE, '', '## Notes', F, '### Lathe', F], ['## Applications', '### Lathe', ...FEE]],
    ['the same sub-heading, but the one above it is another', ['## Applications', '### Kiln', '#### Fees', ...FEE, '', '### Lathe', 'x'], ['## Applications', '### Lathe', '#### Fees', ...FEE]],
    ['one sub-heading deeper than on the page', ['## Applications', '### Kiln', ...FEE, '', '### Lathe', '#### Fees', 'x'], ['## Applications', '### Kiln', '#### Fees', ...FEE]],
    ['the page has it directly under the section', ['## Applications', ...FEE, '', '### Lathe', 'x'], ['## Applications', '### Lathe', ...FEE]],
    ['twice in one text, under two sub-headings the page lacks', ['## Applications', 'Words.'], ['## Applications', '### Kiln', ...FEE, '', '### Lathe', ...FEE]],
    ['with code nobody closed in it', ['## Applications', '### Kiln', '- fee 14', '  ' + F, '  pot = 3', '  ' + F, '', '### Lathe', 'x'], ['## Applications', '### Lathe', '- fee 14', '  ' + F, '  pot = 3']],
  ]) {
    const bad = [];
    for (const crlf of [false, true]) {
      const block = sent.slice(sent.lastIndexOf('- fee 14'));
      const wanted = count(sent.join('\n'), block.join('\n')) + count(there.join('\n'), block.join('\n'));
      const { outs, said } = await four(brain(crlf ? win(pageOf(...there)) : pageOf(...there)), textOf(...sent));
      const lost = there.filter((l) => l.trim() && !lf(outs[0]).split('\n').includes(l));
      // Either it is on the page once more, or the person is told. Which of the two is not the test's business.
      if (lost.length || !still(outs) || !(onPage(outs[0], block) >= wanted || said.includes('fee 14'))) bad.push([crlf, lost, outs.map((o) => o.length), said, lf(outs[0]).slice(HEAD.length)]);
    }
    ok(!bad.length, name, bad[0]);
  }
  for (const [name, there, sent] of [
    ['it stands there under the same sub-heading', ['## Applications', '### Kiln', 'x', '', '### Lathe', ...FEE], ['## Applications', '### Lathe', ...FEE]],
    ['under the same two', ['## Applications', '### Kiln', '#### Fees', ...FEE, '', '### Lathe', 'x'], ['## Applications', '### Kiln', '#### Fees', ...FEE]],
    ['the section stands twice, the block in the second', ['## Applications', 'x', '', '## Notes', 'y', '', '## Applications', '### Lathe', ...FEE], ['## Applications', '### Lathe', ...FEE]],
    ['with code nobody closed: it got its closing line when it was written', ['## Applications', '### Lathe', '- fee 14', '  ' + F, '  pot = 3', '  ' + F], ['## Applications', '### Lathe', '- fee 14', '  ' + F, '  pot = 3']],
    ['directly under the section, as before', ['## Applications', ...FEE], ['## Applications', ...FEE]],
  ]) {
    const page = pageOf(...there), { outs, said } = await four(brain(page), textOf(...sent));
    ok(outs[0] === page && still(outs) && said === '', `${name}: nothing changes and nothing is said`, [said, outs[0].slice(HEAD.length)]);
  }
  {
    const { outs, said } = await four(brain(pageOf('## Applications', '### Kiln', ...FEE, '', '### Lathe', 'x')), textOf('## Applications', '### Lathe', ...FEE), { authored: true });
    ok(still(outs) && count(said, 'fee 14') === 1 && said.includes('word for word'), 'compile_to_wiki says it once, in its own words, as before', said);
  }

  // ── §3 ──────────────────────────────────────────────────────────────────
  section('§3 one link line below a sub-heading, Windows line ends');
  for (const [name, there, sent] of [
    ['Related', ['## Related', '### Tools', '- [[saw]] — cuts wood'], null],
    ['two sub-headings, the line under the first', ['## Related', '### Tools', '- [[saw]] — cuts wood', '', '### Rooms', '- [[hall]] — is cold'], ['## Related', '### Tools', '- [[saw]] — cuts wood']],
    ['Entities Mentioned, a bare link', ['## Entities Mentioned', '### Tools', '- [[saw]]'], null],
    ['a paragraph below the line', ['## Related', '### Tools', '- [[saw]] — cuts wood', '', 'Words that stand here.'], ['## Related', '### Tools', '- [[saw]] — cuts wood']],
  ]) {
    const bad = [];
    for (const opts of [{}, { authored: true }]) for (const crlf of [true, false]) for (const crlfText of [true, false]) {
      const page = crlf ? win(pageOf(...there)) : pageOf(...there), text = textOf(...(sent || there));
      const { outs } = await four(brain(page), crlfText ? win(text) : text, opts);
      if (outs[0] !== page || !still(outs)) bad.push([opts, crlf, crlfText, outs.map((o) => o.length), outs[3].slice(HEAD.length)]);
    }
    ok(!bad.length, `${name}: four saves, not a byte more`, bad[0]);
  }
  {
    const page = win(pageOf('## Related', '### Tools', '- [[saw]] — cuts wood'));
    const { outs } = await four(brain(page), textOf('## Related', '### Tools', '- [[oil]] — for the lathe'));
    ok(still(outs) && count(outs[0], '- [[oil]] — for the lathe') === 1 && count(outs[0], '- [[saw]] — cuts wood') === 1, 'another link is still added, once', outs[0].slice(HEAD.length));
  }

  // ── §4 ──────────────────────────────────────────────────────────────────
  section('§4 frontmatter with no line in it');
  for (const [name, rest] of [
    ['a later rule', '# Page\n\nWords of mine.\n\n---\n\nA footer.\n'],
    ['no later rule', '# Page\n\nWords of mine.\n'],
    ['a list section above the later rule', '# Page\n\n## Related\n- [[saw]]\n- [[saw]]\n\n---\n\nA footer.\n'],
  ]) {
    const bad = [];
    for (const [rel, type] of [['concepts/page.md', 'concept'], ['entities/page.md', 'entity'], ['summaries/page.md', 'summary']]) for (const crlf of [false, true]) for (const there of [false, true]) {
      const text = `---\n---\n${rest}`;
      const { outs } = await four(brain(there ? text : undefined, rel), crlf ? win(text) : text, {}, rel);
      const m = /^---\n([\s\S]*?)\n---\n/.exec(lf(outs[0]));
      const want = there || crlf ? rest : rest.replace('- [[saw]]\n- [[saw]]', '- [[saw]]');   // a new page loses the twin (as before); one that is there may keep it
      if (!m || m[1].trim() !== `tags: [type/${type}]` || ![rest, want].includes(lf(outs[0]).slice(m[0].length)) && lf(outs[0]).slice(m[0].length) !== rest.replace('- [[saw]]\n- [[saw]]', '- [[saw]]') || !still(outs)) bad.push([rel, crlf, there, outs[0], outs.map((o) => o.length)]);
    }
    ok(!bad.length, `${name}: the tag goes between the two rules, the text stays`, bad[0]);
  }

  // ── §5 ──────────────────────────────────────────────────────────────────
  section('§5 the link sections of a summary, and code');
  const CODE = `${F}sh\n## Notes\nrun\n${F}`;
  for (const [name, body, wantBody] of [
    ['`## Notes` only in code', `# S\n\nWords.\n\n${CODE}\n`, `# S\n\nWords.\n\n${CODE}\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n`],
    ['`## Notes` in code and as a section', `# S\n\n${CODE}\n\n## Notes\nx\n`, `# S\n\n${CODE}\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n\n## Notes\nx\n`],
    ['the link section itself only in code', `# S\n\n${F}\n## Entities Mentioned\n- a\n${F}\n\n## Notes\nx\n`, `# S\n\n${F}\n## Entities Mentioned\n- a\n${F}\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n\n## Notes\nx\n`],
    ['code nobody closed at the end', `# S\n\nWords.\n\n~~~\n## Notes\nrun\n`, `# S\n\nWords.\n\n~~~\n## Notes\nrun\n~~~\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n`],
    ['no code, a section Notes: as before', '# S\n\nWords.\n\n## Notes\nx\n', '# S\n\nWords.\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n\n## Notes\nx\n'],
    ['no code, no Notes: as before', '# S\n\nWords.\n', '# S\n\nWords.\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n'],
    ['only the concepts are missing: they go above the entities', '# S\n\n## Entities Mentioned\n- [[lathe]]\n', '# S\n\n## Concepts Introduced or Referenced\n- [[page]]\n\n## Entities Mentioned\n- [[lathe]]\n'],
  ]) {
    const bad = [];
    for (const crlf of [false, true]) {
      const dom = brain('# Page\n\nWords.\n');
      writeFileSync(path.join(dom.wiki, 'entities', 'lathe.md'), '# Lathe\n\nWords.\n');
      const file = path.join(dom.wiki, 'summaries', 's.md'), text = '---\ntype: summary\ntags: [type/summary]\n---\n' + body, outs = [];
      writeFileSync(file, crlf ? win(text) : text);
      for (let i = 0; i < 4; i++) {
        if (i) await files.writePage(dom.name, 'summaries/s.md', crlf ? win(text) : text);
        await files.syncSummaryEntities(dom.name, 'summaries/s.md', ['entities/lathe.md', 'concepts/page.md']);
        outs.push(readFileSync(file, 'utf8'));
      }
      if (lf(outs[0]) !== '---\ntype: summary\ntags: [type/summary]\n---\n' + wantBody || !still(outs)) bad.push([crlf, outs.map((o) => o.length), outs[0], outs[3]]);
    }
    ok(!bad.length, name, bad[0]);
  }

  // ── §6 ──────────────────────────────────────────────────────────────────
  section('§6 which sub-headings a block stands under');
  for (const [name, there, sent, fees] of [
    ['a known ### and a new #### below it: the block is new, and added', ['## Applications', '### Kiln', ...FEE], ['## Applications', '### Kiln', '#### Winter', ...FEE], 2],
    ['a new sub-heading before it does not stand above it', ['## Applications', '### Kiln', ...FEE], ['## Applications', '### Winter', 'Glaze needs 3 days.', '', '### Kiln', ...FEE], 1],
    ['nor a new deeper one before it', ['## Applications', '### Kiln', ...FEE], ['## Applications', '### Kiln', '#### Winter', 'Glaze needs 3 days.', '', '### Kiln', ...FEE], 1],
    ['nor a new one of the section before', ['## Applications', '#### Kiln', ...FEE], ['## Notes', '### Winter', 'Glaze needs 3 days.', '', '## Applications', '#### Kiln', ...FEE], 1],
    ['a new ### above a #### the page knows: the block is new, and added', ['## Applications', '### Kiln', '#### Fees', ...FEE], ['## Applications', '### Winter', '#### Fees', ...FEE], 2],
  ]) {
    const { outs, said } = await four(brain(pageOf(...there)), textOf(...sent));
    ok(still(outs) && onPage(outs[0], FEE) === fees && outs[0].includes('Winter') && !said.includes('fee 14'), name, [said, outs.map((o) => o.length), outs[0].slice(HEAD.length)]);
  }

  // ── §7 ──────────────────────────────────────────────────────────────────
  section('§7 400 random pages and texts');
  {
    // No figures: a block with a changed figure may come at the second save only (the owner's rule for changed figures; known, left as it is).
    const W = ['kiln', 'lathe', 'oil', 'glaze', 'roof', 'pump', 'bench', 'apron', 'ladder', 'bucket', 'window', 'stove'];
    const SUB = ['### Kiln', '### Lathe', '#### Fees', '### Saw'];
    const one = (c, heads) => {
      const out = [];
      for (const head of heads) {
        out.push(`## ${head}`);
        for (let s = 0, m = 1 + c.int(3); s < m; s++) {
          if (c.int(4)) out.push('', c.pick(SUB));
          if (c.int(3) === 0) out.push(head === 'Related' ? `- [[${c.pick(['saw', 'hall', 'oil'])}]] — of note` : 'Words stand here.', '');
          for (let b = 0, k = c.int(3); b < k; b++) out.push(`- ${c.pick(W)} beside ${c.pick(W)}`, `  - ${c.pick(W)} below`);
          if (c.int(7) === 0) out.push('', F, c.pick(SUB), '- x', F, '');
        }
        out.push('');
      }
      return out.join('\n');
    };
    /** Every bullet with lines of its own below a sub-heading, as "section > sub-headings > its lines". Slow and simple on purpose. */
    const blocks = (text) => {
      const ls = lf(text).split('\n'), out = []; let sec = null, subs = [], code = false;
      for (let i = 0; i < ls.length; i++) {
        if (ls[i].startsWith(F)) { code = !code; continue; }
        if (code) continue;
        const h = /^(#+) (.*)$/.exec(ls[i]);
        if (h && h[1].length === 2) { sec = h[2]; subs = []; continue; }
        if (h) { subs = subs.filter((x) => x.indexOf(' ') < h[1].length); subs.push(ls[i]); continue; }
        if (ls[i].startsWith('- ') && (ls[i + 1] || '').startsWith('  ') && sec && subs.length) out.push([sec, ...subs, ls[i], ls[i + 1]].join('\n'));
      }
      return out;
    };
    let first = null;
    for (let seed = 1; seed <= 400 && !first; seed++) {
      const c = chance(700 + seed), heads = ['Applications', 'Related', 'Notes'].slice(0, 1 + c.int(3));
      const page = `${HEAD}${TOP}${one(c, heads)}`, text = `${TOP}${one(c, heads)}`, crlf = c.int(3) === 0;
      const dropped = [], out = composeReusedPage(crlf ? win(page) : page, text, { keepFolder: 'concepts', dropped });
      const had = blocks(page), has = lf(out);
      const unsaid = blocks(text).filter((b) => {
        const own = b.split('\n').slice(-2);
        return !had.includes(b) && count(has, own.join('\n')) <= count(page, own.join('\n')) && !dropped.includes(own.join(' '));
      });
      const { outs } = await four(brain(crlf ? win(page) : page), text);
      const lost = page.split('\n').filter((l) => l.trim() && !lf(outs[0]).split('\n').includes(l));
      if (unsaid.length || lost.length || !still(outs)) first = { seed, crlf, unsaid, lost, sizes: outs.map((o) => o.length), page, text, out: outs[3] };
    }
    ok(!first, 'no line of the page lost, no block of the text unsaid, no byte changed by the 2nd to 4th save', first);
  }

  // ── §8 round 2: audit point 1, item 2, and the seven wrong versions ─────
  section('§8 audit round 2 checks');
  {
    const bad = [];
    const there = ['## Related', '### Tools', '- [[saw]] — cuts wood'];
    const sent = ['## Related', '### Tools', '- [[saw]] — cuts wood', '- [[saw]] — cuts metal', '- [[saw]] — cuts stone'];
    for (const opts of [{}, { authored: true }]) for (const crlf of [false, true]) {
      const page = crlf ? win(pageOf(...there)) : pageOf(...there);
      const { outs } = await four(brain(page), crlf ? win(textOf(...sent)) : textOf(...sent), opts);
      if (outs[0] !== page || outs[1] !== page || outs[2] !== page) bad.push(['with-sec', opts, crlf, outs.map((o) => o.length)]);
      const bare = crlf ? win(pageOf('## Notes', 'Words.')) : pageOf('## Notes', 'Words.');
      const { outs: bOuts } = await four(brain(bare), crlf ? win(textOf(...sent)) : textOf(...sent), opts);
      if (bOuts[0] !== bOuts[1] || bOuts[1] !== bOuts[2] || count(bOuts[0], '[[saw]]') !== 1) bad.push(['no-sec', opts, crlf, bOuts.map((o) => o.length)]);
    }
    ok(!bad.length, 'three lines on one target below a sub-heading stay still across three saves (LF/CRLF, ingest/compile_to_wiki)', bad[0]);
  }
  {
    const { outs, said } = await four(brain(pageOf('## Applications', 'Words.')), textOf('## Applications', '### Kiln', ...FEE, ...FEE));
    ok(still(outs) && onPage(outs[0], FEE) === 1 && said === '', 'a block sent twice in one text under the same sub-heading is added once with no notice', [said, outs[0].slice(HEAD.length)]);
  }
  {
    const { said } = await four(brain(pageOf('## Notes', '### Tools', '- [[saw]] — cuts wood')), textOf('## Notes', '### Rooms', '- [[saw]] — cuts wood'));
    ok(said.includes('cuts wood'), 'rule 3 does not apply outside LINK_SECTIONS', said);
  }
  {
    const { outs } = await four(brain(pageOf('## Related', '### Tools', '- [[saw]] — cuts wood')), textOf('## Related', '### Tools', '- [[saw]] — cuts metal'));
    ok(still(outs) && outs[0].includes('- [[saw]] — cuts metal'), 'rule 3 compares whole lines, not targets', outs[0].slice(HEAD.length));
  }
  {
    const page = pageOf('## Related', '### Tools', '- [[saw]] — cuts wood');
    const out = composeReusedPage(page, textOf('## Related', '- [[saw]] — cuts wood'), { keepFolder: 'concepts' });
    ok(count(out, '- [[saw]] — cuts wood') === 2, 'rule 3 does not apply to a line directly under ##', out.slice(HEAD.length));
  }
  {
    const { said } = await four(brain(pageOf('## Related', '### Tools', '- Workshop note about [[saw]]')), textOf('## Related', '### Rooms', '- Workshop note about [[saw]]'));
    ok(said.includes('Workshop note'), 'rule 3 applies only to lines that begin with a link', said);
  }
  {
    const page = win(pageOf('## Related', '- [[oil]]', '', '## Notes', 'x', '', '## Related', '### Tools', '- [[saw]] — cuts wood'));
    const { outs } = await four(brain(page), textOf('## Related', '### Tools', '- [[saw]] — cuts wood'));
    ok(outs[0] === page && still(outs), 'rule 3 joins single sub-heading lines when a section stands twice', outs.map((o) => o.length));
  }
  {
    const { outs } = await four(brain(undefined), '---\n---\n# Page\n\nWords of mine.\n');
    ok(lf(outs[0]).startsWith('---\n\ntags: [type/concept]\n---\n'), 'empty frontmatter puts one empty line above the tag', outs[0].slice(0, 40));
  }
  {
    const { outs } = await four(brain(undefined), win('---\n---\n# Page\n\nWords of mine.\n'));
    ok(outs[0].includes('tags: [type/concept]\r\n---\r\n'), 'empty CRLF frontmatter keeps CRLF before the closing rule', outs[0].slice(0, 45));
  }
} catch (err) {
  ok(false, 'the suite ran to its end', String((err && err.stack) || err));
} finally {
  console.warn = real.warn; console.error = real.error;
  rmSync(ROOT, { recursive: true, force: true });
}
console.log(`\n${failed ? '✗' : '✓'} test-page-writer-rest: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
