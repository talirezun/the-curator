#!/usr/bin/env node
/**
 * test-small-repairs-v4241.js — OFFLINE, no server, no browser. Four small repairs on v4.24.1, by what the functions answer:
 *   §1 a replaced handoff is not called lost: its full text may be in All handoffs
 *   §2 the folder button in the card that deletes a handoff has the name of this system, and is not named on Linux
 *   §3 a list that could not be copied: the other way is named only where it is there
 *   §4 the resource gate names the git commands of a check that is over its limit, and nothing within it
 *   §5 the pictures' pointer rests where it touches nothing
 */
import { readFileSync } from 'node:fs';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 600))); } };
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
/** What is not there yet makes its checks red, not the whole suite. */
const attempt = (fn) => { try { return fn(); } catch (err) { return String(err && err.message); } };

const { setPlatform } = await import('../src/public/next/shared/platform.js');
const T = await import('./test-helpers/release-tools.mjs').catch(() => ({}));

console.log('\n§1 a replaced handoff');
{
  const { nowNotices } = await import('../src/public/next/views/projects/model.js');
  const n = nowNotices({ lastSaveKind: 'replaced', lastSaveNote: 'The note of the save.' }).find((x) => /replaced a larger handoff/.test(x.title));
  ok(n && !/cannot be recovered/.test(n.line) && /in All handoffs, if its full text was kept/.test(n.line), 'it says where the longer one is, and that it is there only if it was kept', n);
  ok(n && n.tone === 'info' && n.line.startsWith('Nothing the agent sent was lost.') && n.line.endsWith(' The note of the save.'), 'what the agent sent was not lost, and the note stays', n);
}

console.log('\n§2 the card that deletes a handoff');
{
  const { wsDeleteCardHtml } = await import('../src/public/next/views/ws-delete.js');
  const card = (os, keptTexts = true) => { setPlatform(os); const t = text(wsDeleteCardHtml({ scope: 'main', preview: { total: 1, machines: [], keptTexts } })); setPlatform(null); return t; };
  ok(/All handoffs › Show in Finder leads there/.test(card('darwin')), 'macOS: Show in Finder');
  ok(/All handoffs › Show in Explorer leads there/.test(card('win32')) && !/Finder/.test(card('win32')), 'Windows: Show in Explorer', card('win32'));
  for (const os of ['linux', '']) ok(/full texts stay, in this project’s folder “handoffs”/.test(card(os)) && !/Show in/.test(card(os)), `${os || 'a system nobody knows'}: the folder, and no button that is not there`, card(os));
  ok(['darwin', 'win32', 'linux'].every((os) => !/full texts/i.test(card(os, false))), 'nothing kept: no word of it');
}

console.log('\n§3 the list of original files');
{
  const SM = await import('../src/public/next/views/sync/model.js');
  // The page itself needs a browser: its real function runs here, with a clipboard that refuses.
  const src = readFileSync(new URL('../src/public/next/views/sync.js', import.meta.url), 'utf8');
  const fn = /async function copyOriginalsList\(btn\) \{[\s\S]*?\n\}/.exec(src)[0];
  const press = async (originals) => {
    const said = [];
    await new Function('SM', 'state', 'writeClipboard', 'markCopied', 'showToast', `${fn}; return copyOriginalsList(null);`)(SM, { originals }, async () => false, () => {}, (t) => said.push(t));
    return said.length === 1 && said[0].title === 'Could not copy' ? said[0].lines.join(' ') : said;
  };
  const say = async (os, ...can) => {
    const og = { count: 2, bytes: 9, list: 'a', platform: os, domains: can.map((revealable, i) => ({ domain: 'd' + i, name: 'D' + i, count: 1, bytes: 1, revealable })) };
    return { l: await press(og), button: SM.originalsDrawerModel(og).revealWord };
  };
  const mac = await say('darwin', true, false); const win = await say('win32', true); const linux = await say('linux', false);
  ok(mac.l === 'Nothing was copied. Show in Finder opens a domain’s folder of original files.', 'macOS: the button by its name', mac);
  ok(win.button === 'Show in Explorer' && win.l === 'Nothing was copied. Show in Explorer opens a domain’s folder of original files.', 'Windows: the button by its name there', win);
  ok(linux.l === 'Nothing was copied.' && (await say('darwin', false)).l === 'Nothing was copied.', 'no folder can be opened: no button is named', linux);
  ok(await press(null) === 'Nothing was copied.', 'and without a reading too');
}

console.log('\n§4 the gate');
{
  const where = [['git status <- src/a.js:1', 2], ['git fetch <- src/b.js:2 < src/c.js:3', 7], ['ps -ax <- src/d.js:4', 9]];
  const remote = [['git ls-remote <- src/e.js:5', 1]];
  const over = attempt(() => T.gitLines(31, 30, where, remote));
  ok(Array.isArray(over) && over.length === 3 && /^ +7 git fetch <- src\/b\.js:2 < src\/c\.js:3$/.test(over[0]) && /^ +2 git status <- src\/a\.js:1$/.test(over[1]), 'over the limit: each git command with its count and place, most frequent first, and nothing that is not git', over);
  ok(Array.isArray(over) && /^ +1 git ls-remote <- src\/e\.js:5 .*counted six times/.test(over[2]) && !/six times/.test(over[0] + over[1]), 'the GitHub reading is there, and marked', over);
  ok([30, 0].every((v) => attempt(() => T.gitLines(v, 30, where, remote).length) === 0), 'within the limit, or right at it: nothing');
  ok(attempt(() => T.gitLines(1, 0, where).length) === 2, 'a check without a GitHub reading');
}

console.log('\n§5 the pointer of the pictures');
{
  /** A page of boxes, the later one on top: [x, y, w, h, tag, attributes, cursor, parent]. */
  const point = (boxes, w = 400, h = 300, scale = 1) => attempt(() => {
    const els = boxes.map(([x, y, bw, bh, tag, attrs = {}, cursor = 'auto']) => ({ x, y, w: bw, h: bh, tagName: tag.toUpperCase(), id: attrs.id || '', cursor, parentElement: null, getAttribute: (k) => attrs[k] ?? null }));
    boxes.forEach((b, i) => { if (b[7] !== undefined) els[i].parentElement = els[b[7]]; });
    const real = { document: globalThis.document, getComputedStyle: globalThis.getComputedStyle, devicePixelRatio: globalThis.devicePixelRatio };
    globalThis.document = { elementFromPoint: (x, y) => els.filter((e) => x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h).pop() || null };
    globalThis.devicePixelRatio = scale;
    globalThis.getComputedStyle = (e) => ({ cursor: e.cursor });
    try {
      // As the browser gets it: the text of the function, with nothing of this file around it.
      const at = new Function(`return (${T.quietPoint.toString()})(${w},${h})`)();
      return at && { ...at, on: els.indexOf(document.elementFromPoint(at.x, at.y)) };
    } finally { Object.assign(globalThis, real); }
  });
  const PAGE = [0, 0, 400, 300, 'main', { tabindex: '-1' }];
  const corner = (tag, attrs, cursor) => [PAGE, [300, 200, 100, 100, tag, attrs, cursor]];
  const free = point([PAGE]);
  ok(free && free.x === 399 && free.y === 299, 'nothing in the corner: the corner, as before', free);
  for (const [name, boxes] of [['a door of a map (svg)', corner('svg')], ['a map’s canvas', corner('canvas')], ['a button', corner('button')], ['a role', corner('div', { role: 'link' })], ['tabindex', corner('div', { tabindex: '0' })], ['only the hand as pointer', corner('div', {}, 'pointer')]]) {
    const at = point(boxes);
    ok(at && at.on === 0, `${name} in the corner: another place`, at);
  }
  const twice = [PAGE, [300, 220, 40, 40, 'a']]; const at = point(twice, 400, 300, 1.25); const seen = at && twice.slice(1).some(([x, y, w, h]) => at.x / 1.25 >= x && at.x / 1.25 < x + w && at.y / 1.25 >= y && at.y / 1.25 < y + h);
  ok(point(twice).x === 399 && at && at.x !== 399 && !seen, 'A PICTURE 1.25 TIMES AS LARGE: also free where the browser looks for the pointer while it takes it', at);
  const inside = point([PAGE, [300, 200, 100, 100, 'a'], [320, 220, 80, 80, 'span', {}, 'auto', 1]]);
  ok(inside && inside.on === 0, 'a word inside a link is the link', inside);
  const rail = point([PAGE, [60, 0, 340, 300, 'button'], [0, 0, 60, 300, 'nav', { id: 'rail' }]]);
  ok(rail === null, 'only the rail is free: no place', rail);
  ok(point([[0, 0, 400, 300, 'canvas']]) === null, 'nowhere free: no guess');
}

console.log(`\n${failed ? '✗' : '✓'} test-small-repairs-v4241: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
