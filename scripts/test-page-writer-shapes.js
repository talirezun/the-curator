#!/usr/bin/env node
/**
 * test-page-writer-shapes.js: OFFLINE, isolated, no model. Three older faults of the page writer (piece P6, on top of P1).
 *
 *   §1 A bullet with inner lines below a `###` sub-heading came once more at every ingest-shaped save.
 *   §2 A page that opens with a rule (`---`) and holds a later one: the stretch between was taken for frontmatter, and a line
 *      `tags: […]` was written into the person's text.
 *   §3 The link to a summary was written INTO a code block under Related: above a code line that begins with `##`, and at the
 *      end of a block nobody closed. A link that only stands in code counted as a link.
 *   §4 Open code in a bullet that arrives under another spelling of the page's name was not closed: the sections below became code.
 *   §5 500 random pages of these shapes: nothing lost, and the 2nd to 4th save change no byte.
 *   §6 240 random pages without these shapes: byte for byte what the writer gave before (marks below, made after piece P1).
 *
 * `--marks` prints the marks of §6. A red §6 is a change of ordinary pages, never a reason to print them again.
 * All text is invented.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); } };
const section = (t) => console.log('\n' + t);
const ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-writer-shapes-'));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_INSTANCE_DIR = path.join(ROOT, 'instances');

// The marks of page 3 hold a fault of their own: Windows line ends, and one link line that came once more at every save. Piece P8
// repairs it, so these pages may also have the second mark (the same page, that line once). Every other page has one mark only.
const ALSO = { 3: 'e50c' };
const MARKS = '77e2ff5224a01b00f34e50fc4fe126de7049cd89bb08dde90d5676373ea38db17fa27546a714145c49e849b8c3e41035f62425aa99079b7ec989684e7ebf0f336e0fb966721c1f92685fb01b5852e828da41cbec60a620bec8b1ebe12e9322c34cad1262cb5ed3a6a1c5c6e46b6e57169f8f5a25d649056b549afbbf883eb2838bd579e7cfb6baae59a751e9c18bde2eaeaca096ba8aa1665e49dd0596c44613831b403538bbb9c5c3044c217186a88eb732cbecfd8b2938e2461214ae8b36c65e472779a6ef289547b4e52aeff33e6427d39f6d136bae0c7fe814a589ee1761b75ff06d0b576e4107be036229f92fb9305c8f085bbb8c4f0998fad96b1a2f3f1f0ceab950de3c06b4c4a6f1567f7e2118118c7526722b3bbb4d76255486a05f97f390eafc3920067b7a474483af1e2c890859c2d7722055f5fe836fe6a5539d9a1fafb38af425bbaa2827ba44e66258d6db17370c2048c1a2cdac04e6ff9a977705cfb5864356fb1c1e72af7a9021bf75f75cb8d39512aabf826e548d5c17e85ceefdae3e4b8418eb68fd1a6bc8b00413f0c7a5bb2081e7e304f390e6ded2415c0a5d8c60cf29cf2d5d071e46b93de2a8912d710b59ccd6a6c730d878042cf688fd28493490b57cd88f220845f74ddb0d7fafdec22bd1d8a6d77d764a5513d0';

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
const win = (t) => t.replace(/\n/g, '\r\n');
/** What stands below the page's own frontmatter, the first block only. */
const bodyOf = (t) => t.replace(/\r/g, '').replace(/^---\n[\s\S]*?\n---\n/, '');
const count = (text, part) => text.split(part).length - 1;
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
  const four = async (dom, text, opts = {}, rel = 'concepts/page.md') => {
    const outs = [];
    for (let i = 0; i < 4; i++) { await writePage(dom.name, rel, text, opts); outs.push(dom.read()); }
    return outs;
  };
  const still = (outs) => outs.every((o) => o === outs[0]);
  const WAYS = [['ingest', {}], ['compile_to_wiki', { authored: true }]];

  // ── §1 ──────────────────────────────────────────────────────────────────
  section('§1 a bullet with lines of its own below a sub-heading');
  const FEE = ['- fee 14', '  - clay pot stands here', '  - another line of words'];
  for (const [name, lines] of [
    ['below ###', ['### Key', ...FEE]],
    ['below ####', ['### Key', '', 'Words between.', '', '#### Fees', ...FEE]],
    ['the second bullet, not only the first', ['### Key', '- door 12', '  - green', ...FEE]],
    ['below the second sub-heading', ['### Key', '- door 12', '  - green', '', '### Fees', ...FEE]],
    ['the same block below two sub-headings', ['### Kiln', ...FEE, '', '### Lathe', ...FEE]],
    ['a further paragraph of its own', ['### Key', '- fee 14', '', '  A clay pot stands here.']],
    ['moved in with a tab', ['### Key', '- fee 14', '\t- clay pot stands here']],
    ['code in the bullet', ['### Key', '- fee 14', '  ' + F, '  pot = 3', '', '  - run', '  ' + F]],
    ['code in the bullet that nobody closed', ['### Key', '- fee 14', '  ' + F, '  pot = 3']],
  ]) {
    const bad = [];
    for (const head of ['Applications', 'Key Facts', 'Notes']) for (const [how, opts] of WAYS) for (const crlf of [false, true]) for (const there of [undefined, `${HEAD}${TOP}## ${head}\nWords that stand here.\n`]) {
      const text = `${TOP}## ${head}\n${lines.join('\n')}\n`;
      const outs = await four(brain(there), crlf ? win(text) : text, opts);
      if (!still(outs)) bad.push([head, how, crlf, Boolean(there), outs.map((o) => o.length), bodyOf(outs[3]).slice(TOP.length)]);
      // Onto a page that is there, what it says already is left out (the owner's rule): so the second of two alike goes, as before.
      else if (!(there && name.startsWith('the same block')) && !bodyOf(outs[0]).includes(lines.slice(lines.indexOf('- fee 14')).join('\n'))) bad.push([head, how, 'not there', bodyOf(outs[0])]);
    }
    ok(!bad.length, `${name}: four saves, and it stands there once`, bad[0]);
  }
  for (const [name, there, sent, want] of [
    ['a sub-heading the page does not have: the block under it is new', ['## Applications', '### Kiln', ...FEE], ['## Applications', '### Lathe', ...FEE], ['### Lathe', ...FEE]],
    ['a new sub-heading above one the page knows', ['## Applications', '### Kiln', 'x', '', '#### Fees', ...FEE], ['## Applications', '### Lathe', '#### Fees', ...FEE], ['### Lathe', ...FEE]],
    ['the new sub-heading comes twice in one text', ['## Applications', '### Kiln', ...FEE], ['## Applications', '### Lathe', '- door 12', '### Lathe', ...FEE], ['### Lathe', '- door 12', ...FEE]],
    ['one more inner line', ['## Applications', '### Kiln', ...FEE], ['## Applications', '### Kiln', ...FEE, '  - door 77'], [...FEE, '  - door 77']],
    ['the same block in another section', ['## Notes', '### Kiln', ...FEE, '', '## Applications', 'Words.'], ['## Applications', '### Kiln', ...FEE], FEE],
  ]) {
    const dom = brain(`${HEAD}${TOP}${there.join('\n')}\n`);
    const outs = await four(dom, `${TOP}${sent.join('\n')}\n`);
    ok(bodyOf(outs[0]).includes(there.filter((l) => l !== 'Words.').join('\n')) && count(outs[0], FEE.join('\n')) === 2 && outs[0].includes(want.join('\n').replace('### Lathe\n- fee', '- fee')) && (!want[0].startsWith('#') || outs[0].includes(want[0])) && still(outs),
      `${name}: it is added, once`, [outs.map((o) => o.length), bodyOf(outs[3])]);
  }

  {
    const dom = brain(`${HEAD}${TOP}## Applications\nWords.\n\n## Notes\nx\n\n## Applications\n### Kiln\n${FEE.join('\n')}\n`), before = dom.read();
    const outs = await four(dom, `${TOP}## Applications\n### Kiln\n${FEE.join('\n')}\n`);
    ok(outs[0] === before && still(outs), 'the section stands twice on the page, the block in the second one: nothing is added', bodyOf(outs[3]));
  }

  // ── §2 ──────────────────────────────────────────────────────────────────
  section('§2 a page that opens with a rule');
  for (const [name, text] of [
    ['words between two rules', '---\n\nWords about the shop.\n\n- one\n- two\n\n---\n\n# Page\n\nMore words.\n'],
    ['words directly below it', '---\nWords about the shop.\n---\n\n# Page\n\nMore words.\n'],
    ['a list between them', '---\n- one\nand so on\n---\n# Page\n\nMore.\n'],
    ['three rules', '---\n\nThe first part.\n\n---\n\n# Page\n\nThe second part.\n\n---\n\nThe third part.\n'],
  ]) {
    const bad = [];
    for (const [rel, type] of [['concepts/page.md', 'concept'], ['entities/page.md', 'entity'], ['summaries/page.md', 'summary']]) for (const [how, opts] of WAYS) for (const crlf of [false, true]) {
      const outs = await four(brain(undefined, rel), crlf ? win(text) : text, opts, rel);
      const top = /^---\n([\s\S]*?)\n---\n/.exec(outs[0].replace(/\r/g, ''))?.[1] || '';
      if (!top.includes(`type: ${type}\n`) || !top.includes(`tags: [type/${type}]`) || bodyOf(outs[0]).trim() !== text.trim() || !still(outs)) bad.push([rel, how, crlf, outs[0], outs.map((o) => o.length)]);
    }
    ok(!bad.length, `${name}: the text stays as it was sent, below frontmatter of its own`, bad[0]);
  }
  {
    const dom = brain(`${HEAD}${TOP}## Notes\nThe shop opens at nine.\n`);
    const outs = await four(dom, '---\n\nA kiln burns clay overnight.\n\n---\n\n# Page\n\n## Notes\nGlaze needs 3 days.\n', { authored: true });
    ok(still(outs) && outs[0].startsWith(HEAD) && outs[0].includes('A kiln burns clay overnight.') && outs[0].includes('The shop opens at nine.') && count(outs[0], 'tags:') === 1, 'onto a page that is there: added, and no second `tags`', outs[0]);
  }
  for (const [name, fm] of [
    ['ordinary frontmatter', 'title: Kiln\ntags: [clay]'], ['a key of two words, a list, a comment', 'due date: 2026-05-01\n# mine\nowners:\n- ana\n- bor'],
    ['a block YAML cannot read, but it opens with a key', 'title: Kiln: hot\nsome words'], ['nested', 'review:\n  by: ana'], ['nothing between', ''],
  ]) {
    const outs = await four(brain(), `---\n${fm}\n---\n# Page\n\nWords.\n`);
    ok(count(outs[0], '\n---\n') === 1 && outs[0].startsWith(`---\n${fm.replace('[clay]', '[clay, type/concept]')}`) && still(outs), `${name}: that is frontmatter, and stays the only one`, outs[0]);
  }

  // ── §3 ──────────────────────────────────────────────────────────────────
  section('§3 the link to a summary, and a person’s code under Related');
  const EHEAD = HEAD.replace(/concept/g, 'entity');
  const DOORS = [
    ['a summary that names the page', async (dom) => { await writePage(dom.name, 'summaries/s.md', '# S\n\n## Key Takeaways\n- k\n\n## Entities Mentioned\n- [[lathe]]\n'); }],
    ['one link', async (dom) => { await files.injectSingleBacklink(dom.file, 's', 'S'); }],
    ['a link of Wiki health', async (dom) => { await files.injectRelatedLink(dom.file, 'summaries/s', 'S'); }],
  ];
  const LINK = '- [[summaries/s]] — S';
  for (const [name, body, want] of [
    ['a code line that begins with ##', `## Related\n- [[saw]]\n\n${F}sh\n## start\nrun\n${F}\n`, `## Related\n- [[saw]]\n\n${F}sh\n## start\nrun\n${F}\n${LINK}\n`],
    ['the same, another section after it', `## Related\n- [[saw]]\n\n${F}\n## start\nrun\n${F}\n\n## Notes\nx\n`, `## Related\n- [[saw]]\n\n${F}\n## start\nrun\n${F}\n${LINK}\n\n## Notes\nx\n`],
    ['a code line that looks like the heading', `## Notes\n${F}\n## Related\n- x\n${F}\n\n## Related\n- [[saw]]\n`, `## Notes\n${F}\n## Related\n- x\n${F}\n\n## Related\n- [[saw]]\n${LINK}\n`],
    ['only in code is there such a heading', `## Notes\n${F}\n## Related\n- x\n${F}\n`, `## Notes\n${F}\n## Related\n- x\n${F}\n\n## Related\n${LINK}\n`],
    ['the link stands in the code only', `## Related\n- [[saw]]\n\n${F}\n- [[summaries/s]]\n${F}\n`, `## Related\n- [[saw]]\n\n${F}\n- [[summaries/s]]\n${F}\n${LINK}\n`],
    ['the link is there, code beside it', `## Related\n${LINK}\n\n${F}\n## start\n${F}\n`, `## Related\n${LINK}\n\n${F}\n## start\n${F}\n`],
    ['the link is there, below the code', `## Related\n${F}\n## start\n${F}\n${LINK}\n`, `## Related\n${F}\n## start\n${F}\n${LINK}\n`],
    ['code nobody closed', `## Related\n- [[saw]]\n\n~~~~sh\nrun\n`, `## Related\n- [[saw]]\n\n~~~~sh\nrun\n~~~~\n${LINK}\n`],
    ['code nobody closed, and an older version wrote the link into it', `## Related\n\n${F}\nrun\n${LINK}\n`, `## Related\n\n${F}\nrun\n${LINK}\n${F}\n${LINK}\n`],
    ['code nobody closed above the heading', `## Notes\n~~~\nx\n\n## Related\n- [[saw]]\n`, `## Notes\n~~~\nx\n\n## Related\n- [[saw]]\n~~~\n\n## Related\n${LINK}\n`],
    ['a closed block and then an open one', `## Related\n${F}\na\n${F}\n\n~~~\nb\n`, `## Related\n${F}\na\n${F}\n\n~~~\nb\n~~~\n${LINK}\n`],
    ['code nobody closed in a later section: it stays open', `## Related\n- [[saw]]\n\n## Notes\n${F}\nrun\n`, `## Related\n- [[saw]]\n${LINK}\n\n## Notes\n${F}\nrun\n`],
    ['no code: as before', `## Related\n- [[saw]]\n\n## Notes\nx\n`, `## Related\n- [[saw]]\n${LINK}\n\n## Notes\nx\n`],
    ['no code, no Related: as before', `## Notes\nx\n`, `## Notes\nx\n\n## Related\n${LINK}\n`],
  ]) {
    const bad = [];
    for (const [how, press] of DOORS) {
      const dom = brain(`${EHEAD}# Lathe\n\n${body}`, 'entities/lathe.md');
      const outs = [];
      for (let i = 0; i < 4; i++) { await press(dom); outs.push(dom.read()); }
      if (outs[0] !== `${EHEAD}# Lathe\n\n${want}` || !still(outs)) bad.push([how, bodyOf(outs[0]), outs.map((o) => o.length)]);
    }
    ok(!bad.length, name, bad[0]);
  }

  // ── §4 ──────────────────────────────────────────────────────────────────
  section('§4 the page arrives under another spelling of its name');
  const SHOP = 'concepts/work-shop.md', WHEAD = `${HEAD}# Work shop\n\nA page.\n\n`;
  const fold = async (there, sent) => {
    const dom = brain(WHEAD + there, SHOP), outs = [];
    for (let i = 0; i < 4; i++) { await writePage(dom.name, 'concepts/work_shop.md', `# Work shop\n\n${sent}`, {}); outs.push(dom.read()); }
    return outs;
  };
  const OPEN = `- item\n  ${F}\n  steps\n`;
  for (const [name, there, sent, want] of [
    ['open code in a bullet, into a section the page has', '## Key Facts\n- door\n\n## Related\n- [[saw]]\n', `## Key Facts\n${OPEN}`, `## Key Facts\n- door\n${OPEN}  ${F}\n\n## Related\n- [[saw]]\n`],
    ['the same with ~~~~ and a language', '## Key Facts\n- door\n\n## Related\n- [[saw]]\n', '## Key Facts\n- item\n ~~~~sh\n steps\n', '## Key Facts\n- door\n- item\n ~~~~sh\n steps\n ~~~~\n\n## Related\n- [[saw]]\n'],
    ['closed code gets no second closing line', '## Key Facts\n- door\n\n## Related\n- [[saw]]\n', `## Key Facts\n${OPEN}  ${F}\n`, `## Key Facts\n- door\n${OPEN}  ${F}\n\n## Related\n- [[saw]]\n`],
    ['text goes only above the page’s own open code: that stays open', `## Key Facts\n- door\n\n## Notes\n${F}\nrun\n`, '## Key Facts\n- glaze 7\n', `## Key Facts\n- door\n- glaze 7\n\n## Notes\n${F}\nrun\n`],
    ['nothing new: it stays open', `## Key Facts\n- door\n\n## Notes\n${F}\nrun\n`, '## Key Facts\n- door\n', `## Key Facts\n- door\n\n## Notes\n${F}\nrun\n`],
  ]) {
    const outs = await fold(there, sent);
    ok(outs[0] === WHEAD + want && still(outs), name, [bodyOf(outs[0]), outs.map((o) => o.length)]);
  }
  {
    // Another bullet with the same link: it goes under "Merged from", the way of whole blocks.
    const outs = await fold('## Key Facts\n- [[saw]] cuts wood\n', `## Key Facts\n- [[saw]] is old\n  ${F}\n  steps\n\n`);
    ok(outs[0].includes(`## Merged from work_shop\n\n`) && outs[0].trimEnd().endsWith(`- [[saw]] is old\n  ${F}\n  steps\n  ${F}`) && still(outs), 'under “Merged from” it is closed too', [bodyOf(outs[0]), outs.map((o) => o.length)]);
  }

  // ── §5 ──────────────────────────────────────────────────────────────────
  section('§5 500 random pages of these shapes');
  {
    const W = ['oil', 'wood', 'kiln', 'saw', 'clay', 'door'];
    let first = null;
    for (let seed = 1; seed <= 500 && !first; seed++) {
      const c = chance(500 + seed), out = [];
      if (c.int(4) === 0) out.push('---', '', `Words about ${c.pick(W)} ${c.int(90)}.`, '', '---', '');
      out.push('# Page', '');
      for (const head of ['Applications', 'Related', 'Notes', 'Key Facts'].slice(0, 1 + c.int(4))) {
        out.push(`## ${head}`);
        for (let s = 0, m = 1 + c.int(3); s < m; s++) {
          if (c.int(3)) out.push('', `### ${c.pick(W)} ${s}`);
          for (let b = 0, k = 1 + c.int(3); b < k; b++) {
            const own = Array.from({ length: 1 + c.int(3) }, (_, i) => `  - ${c.pick(W)} ${i}${c.int(9)}`);
            if (c.int(4) === 0) out.push('', F, c.pick(['## start', '- run', 'x = 1']), '', `- ${c.pick(W)}`, F, '');
            else out.push(`- ${c.pick(W)} ${c.int(60)}`, ...own);
          }
        }
        out.push('');
      }
      const text = out.join('\n').trimEnd() + '\n';
      const outs = await four(brain(), text, c.pick([{}, { authored: true }]));
      const lost = text.split('\n').filter((l) => l.trim() && !outs[0].split('\n').includes(l));
      if (lost.length || !still(outs)) first = { seed, lost, sizes: outs.map((o) => o.length), text, page: bodyOf(outs[3]) };
    }
    ok(!first, 'no line lost at the first save, no byte changed by the 2nd to 4th', first);
  }

  // ── §6 ──────────────────────────────────────────────────────────────────
  section('§6 240 random pages without these shapes');
  {
    const LIST = ['Key Facts', 'Key Takeaways', 'Related', 'Examples', 'Entities Mentioned', 'Applications', 'Definition', 'Notes', 'History'];
    const W = ['oil', 'Oil', 'wood', 'kiln', 'saw', 'clay', 'glaze', 'fee 12', 'fee 14', 'door', 'key'];
    const L = ['lathe', 'saw', 'entities/saw', 'Kiln', 'saw|the saw', 'saw.md', 'summaries/s'];
    const page = (c) => {
      const out = [c.int(4) ? HEAD + TOP.trimEnd() : TOP.trimEnd(), ''];
      for (let s = 0, m = 1 + c.int(4); s < m; s++) {
        out.push(`## ${c.pick(LIST)}`);
        for (let b = 0, k = 1 + c.int(3); b < k; b++) {
          const kind = c.int(9);
          if (kind < 4) for (let i = 0, q = 1 + c.int(5); i < q; i++) out.push(c.pick([`- ${c.pick(W)}`, `- [[${c.pick(L)}]]`, `- [[${c.pick(L)}]] ${c.pick(W)} and ${c.pick(W)}`]));
          else if (kind === 4) out.push('', `The ${c.pick(W)} stands beside the ${c.pick(W)}. It costs ${c.int(90)} coins.`);
          else if (kind === 5) out.push('', `### ${c.pick(W)}`, '', `- ${c.pick(W)}`, `- The ${c.pick(W)} is near.`);       // single lines below a sub-heading
          else if (kind === 6) out.push('', `- ${c.pick(W)} ${c.int(40)}`, `  - ${c.pick(W)}`, `  - ${c.pick(W)} too`);         // inner lines, no sub-heading
          else if (kind === 7) out.push('', F, c.pick(W), '', '- ' + c.pick(W), F);                                              // code without a `##` line
          else out.push('', '---', '', `Words after a rule about ${c.pick(W)}.`);                                                // a rule, not at the top
          out.push('');
        }
        // A sub-heading ends with its section: what follows it in the same one could be a bullet with inner lines below it.
        const at = out.lastIndexOf(`## ${out.filter((l) => l.startsWith('## ')).at(-1).slice(3)}`), sub = out.findIndex((l, i) => i > at && l.startsWith('### '));
        if (sub > 0 && out.slice(sub).some((l) => l.startsWith('  - '))) out.splice(sub, 1);
      }
      return out.join('\n') + '\n';
    };
    const isPlain = (t) => !t.split('\n## ').some((s) => { const i = s.indexOf('\n### '); return i >= 0 && s.slice(i).includes('\n  - '); });
    const marks = [];
    for (let seed = 1; seed <= 240; seed++) {
      const c = chance(20000 + seed), eol = c.int(8) === 0 ? '\r\n' : '\n';
      const opts = c.pick([{}, { authored: true }, { repeatSource: true }, { keepLines: true, replace: true }]);
      const dom = brain();
      writeFileSync(path.join(dom.wiki, 'entities', 'saw.md'), `# Saw\n\n## Related\n- [[lathe]]\n`);
      const h = createHash('sha256');
      let one = page(c), two = page(c);
      if (!isPlain(one)) one = TOP; if (!isPlain(two)) two = TOP;
      for (const text of [one, two, one, two]) {
        await writePage(dom.name, 'concepts/page.md', text.replace(/\n/g, eol), opts);
        await writePage(dom.name, 'summaries/s.md', `# S\n\n## Key Takeaways\n- k\n\n## Entities Mentioned\n- [[saw]]\n- [[page]]\n`);
        h.update((dom.read() + readFileSync(path.join(dom.wiki, 'entities', 'saw.md'), 'utf8')).replace(/^(created|updated): .*$/gm, '$1:'));
      }
      marks.push(h.digest('hex').slice(0, 4));
    }
    if (process.argv.includes('--marks')) console.log(marks.join(''));
    const want = MARKS.match(/.{4}/g) || [], other = marks.map((m, i) => (m === want[i] || m === ALSO[i + 1] ? 0 : i + 1)).filter(Boolean);
    ok(marks.length === want.length && !other.length, 'two texts saved in turn, and a summary that names the page: every byte as before', { pages: other.length, first: other.slice(0, 5) });
  }
} catch (err) {
  ok(false, 'the suite ran to its end', String((err && err.stack) || err));
} finally {
  console.warn = real.warn; console.error = real.error;
  rmSync(ROOT, { recursive: true, force: true });
}
console.log(`\n${failed ? '✗' : '✓'} test-page-writer-shapes: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
