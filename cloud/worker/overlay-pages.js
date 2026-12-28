/**
 * What waits on the server, laid over the published answer of the page tools. The server answers from what the last backup
 * published; what Claude or ChatGPT saved since then is not in it. Pure: the published answer and the waiting saves in,
 * the answer to show out.
 *
 * TWO MISTAKES ARE EXPENSIVE HERE:
 *   - an answer about a brain FROM HOME that is changed in any way. So the first question is always whether the brain is an
 *     open one that was started here; for everything else the very same object goes back (`result`, not a copy).
 *   - a text that agents wrote WITHOUT THE LABEL that says so. In an answer from an open brain it is the first thing, also
 *     when nothing waits: agents wrote its published pages too. In the search over all brains each hit of such a brain has it.
 *
 * `result` IS NEVER CHANGED: the reader keeps what it parsed for the next question, and an addition would stay in there and
 * stand twice the next time. Every answer here is a new object.
 *
 * WHAT IS SHOWN IS NOT YET A PAGE. A page save is a summary, called `save-<n>` here (its real name is made at home, with the
 * day and a hash), and its pages, called by their file name. They are shown beside the published page, never merged into it:
 * only the writer at home knows how, and a second way to merge would show pages that never come to be.
 *
 * get_index LOOKS AT NEITHER `type` NOR `page` for what waits: all of it is listed, on every page of the index. A list that
 * leaves some out would have to say so, and an agent that reads one page only would think that nothing waits.
 *
 * AFTER A PRESS IN SETUP A TEXT CAN STAND TWICE, as page and as waiting, until the next backup: the computer has made and
 * published the page, and the server lets go of its copy only when that is proven. Twice is right; left out too early, a
 * text would be in neither.
 *
 * WHAT ONLY THE CALLER CAN KEEP: `brains`, `published` and `waiting` are read in one go (between two reads a save could
 * leave the one and not be in the other yet); and the answer still goes through the size limit of the tools. `count(id)`
 * says how many saves of a brain wait. Without it they are counted by reading every text, which can be 20 MB.
 */

import { CLOUD_LABEL, withCloudLabel } from '../../src/brain/cloud-brain.js';
import { cleanLine } from '../../src/brain/cloud-save-shape.js';
import { utf8Bytes } from './util.js';

const MAX_HITS = 20;
const EXCERPT_CHARS = 240;
const STORE_LOOKS_AT = 200;             // the newest saves of a brain that search() in saves.js reads
const STORE_GIVES = 50;                 // and how many it gives back
// The size limit of the tools (400 KB, util.js) cannot shorten a page or a list of what waits: over it the WHOLE answer is
// replaced by an error, published page included. So what is added here takes only the room that is left, and says so.
const MAX_ROWS = 500;
const MAX_ADDED_BYTES = 200 * 1024;
const MAX_ANSWER_BYTES = 397 * 1024;    // the rest is for the label, the notes and the names of the fields

const MAP_TOOLS = ['get_tags', 'get_graph_overview', 'get_connected_nodes', 'get_backlinks'];
const PAGE_TOOLS = ['get_index', 'get_node', 'get_summary', 'search_wiki', ...MAP_TOOLS];
/** Maps, not objects: an app or a folder called `__proto__` would find something in an object. */
const APPS = new Map([['claude', 'Claude'], ['chatgpt', 'ChatGPT']]);
const KINDS = new Map([['entities', 'entity'], ['concepts', 'concept']]);

const isText = (v) => typeof v === 'string';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const listOf = (v) => (Array.isArray(v) ? v : []);
/** As the store compares (saves.js): what it finds has to be found here again. */
const fold = (s) => s.normalize('NFC').toLowerCase();

const MAP_NOTE = 'What Claude or ChatGPT saved here since the backup is not on the map yet: get_index lists it, get_node opens it.';

/** As the tools measure it: an object as JSON with its indents, a text as it is. */
const bytesOf = (v) => utf8Bytes(isText(v) ? v : JSON.stringify(v, null, 2) ?? '');
const inJson = (text) => utf8Bytes(JSON.stringify(text));
const roomBeside = (published) => MAX_ANSWER_BYTES - bytesOf(published);

// ── what waits ───────────────────────────────────────────────────────────────

const fromOf = (row) => APPS.get(row.app) || 'an app';
function timeOf(row) {
  const m = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)/.exec(isText(row.at) ? row.at : '');
  return m ? `${m[1]} ${m[2]} UTC` : 'at an unknown time';
}

/** One save → its parts: the summary, then the pages. What is damaged is passed over, never thrown: the rest is still good. */
function partsOf(row) {
  if (!isObject(row) || row.tool !== 'compile_to_wiki') return [];   // a handoff or a plan is no page (overlay-projects.js)
  let body = null;
  try { body = JSON.parse(row.body); } catch { /* cut */ }
  if (!isObject(body)) return [];
  const title = cleanLine(body.title, 200);
  const parts = [];
  if (isText(body.summary_content)) {
    parts.push({ row, slug: `save-${row.n}`, type: 'summary', path: `summaries/save-${row.n}.md`, title, text: `${title ? `# ${title}\n\n` : ''}${body.summary_content}` });
  }
  for (const page of listOf(body.additional_pages)) {
    if (!isObject(page) || !isText(page.path) || !isText(page.content)) continue;
    const path = cleanLine(page.path);
    const slug = path.split('/').pop().replace(/\.md$/i, '');
    if (slug) parts.push({ row, slug, type: KINDS.get(path.split('/')[0]) || 'page', path, title, text: page.content });
  }
  return parts;
}

/**
 * The names a question can mean, nearest first, by the reader's own rule (resolveRecord in cloud-index-read.js): as asked,
 * in small letters with `-`, without a leading article. Asked in another way than the reader, one page would be found in
 * the published part and not in what waits.
 */
const small = (s) => s.trim().toLowerCase().replace(/[_\s]+/g, '-');
const namesFor = (slug) => (isText(slug) && slug.trim() ? [small(slug), small(slug).replace(/^(?:the|a|an)-/, '')] : []);

/** The parts called like that: the nearest name that has any. */
function partsCalled(all, slug) {
  for (const name of namesFor(slug)) {
    const parts = all.filter((p) => small(p.slug) === name);
    if (parts.length) return parts;
  }
  return [];
}
/** Only those with exactly this name. */
const partsNamed = (all, name) => (isText(name) && name.trim() ? all.filter((p) => small(p.slug) === small(name)) : []);

/** The texts themselves, oldest first, each with app, time and number. No room for all: the newest are kept, and it is said. */
function textsOf(parts, room) {
  const most = Math.min(MAX_ADDED_BYTES, room);
  const out = [];
  let bytes = 0;
  for (const p of [...parts].reverse()) {
    const text = `**${fromOf(p.row)}, ${timeOf(p.row)}, save ${p.row.n}**\n\n${p.text}`;
    bytes += inJson(text);
    if (bytes > most) break;
    out.unshift(text);
  }
  const left = parts.length - out.length;
  if (left) out.unshift(`(${left} ${out.length ? 'older ' : ''}${left === 1 ? 'text is' : 'texts are'} not shown here: the answer would be too long. Nothing is lost, they come with the next backup.)`);
  return out.join('\n\n');
}
const added = (parts, room = MAX_ANSWER_BYTES) => `Added since the backup:\n\n${textsOf(parts, room)}`;

/** A page that fits alone, but not with the label: a little of its end goes, or the answer would be an error. */
function shortened(body, over) {
  if (over <= 0 || !isText(body)) return body;
  const most = inJson(body) - over;
  // Not the page is too long but the rest: left to the limit of the tools. 2, because an empty text as JSON is its two
  // quotes: with less room than that nothing ever fits, and the loop below would never end.
  if (most <= 2) return body;
  let cut = body;
  while (inJson(cut) > most) cut = cut.slice(0, Math.floor(cut.length * Math.min(0.99, most / inJson(cut))));
  return `${cut.replace(/[\ud800-\udbff]$/, '')}\n\n(The end of this page is not shown here: the answer would be too long.)`;
}

// ── the tools ────────────────────────────────────────────────────────────────

const labelled = (answer, more) => withCloudLabel({ ...answer, ...more });
const labelledText = (...texts) => withCloudLabel(texts.join('\n\n'));

function listDomains(result, open, count) {
  if (!open.length || !isObject(result)) return result;
  const domains = listOf(result.domains);
  const all = [...domains, ...open.map((b) => b.slug).filter((slug) => !domains.includes(slug))];
  return { ...result, count: all.length, domains: all, since_backup: open.map((b) => ({ domain: b.slug, saves: count(b.id), started_here: true })) };
}

function index(result, brain, parts, isPublished) {
  const asRows = isPublished && isObject(result);
  const rowOf = asRows
    ? (p) => ({ slug: p.slug, type: p.type, title: p.title, from: fromOf(p.row), at: p.row.at, save: p.row.n, not_yet_a_page: true })
    // The title comes from an agent: on one line, or a line break in it makes a heading of its own in this list.
    : (p) => `- ${p.slug} · ${p.type} · ${p.title || '(no title)'} · ${fromOf(p.row)}, ${timeOf(p.row)}`;
  const list = [];
  let room = roomBeside(isPublished ? result : '');
  for (const p of parts.slice(-MAX_ROWS).reverse()) {
    const row = rowOf(p);
    room -= bytesOf(row) + 60;   // it stands deeper in the answer, each of its lines
    if (room < 0) break;
    list.unshift(row);
  }
  // Said as it is: the search does not reach behind the newest saves, but a page opens by its name however old it is.
  const note = parts.length > list.length ? `Only the newest ${list.length} of ${parts.length} that wait are listed. search_wiki looks into the newest ${STORE_LOOKS_AT} saves; an older page opens with get_node by its name.` : '';
  if (asRows) return labelled(result, { ...(list.length ? { since_backup: list } : {}), ...(note ? { since_backup_note: note } : {}) });
  const waits = parts.length ? [`## Waiting since the backup, not yet pages (open one with get_node)${note ? `\n\n${note}` : ''}\n\n${list.join('\n')}`] : [];
  if (isPublished) return labelledText(result, ...waits);
  return labelledText(`# ${brain.slug}\n\nThis brain was started here and is in no backup yet.${waits.length ? '' : ' There is nothing in it so far: no page was saved.'}`, ...waits);
}

const nowhere = (brain, slug) => `There is no page "${cleanLine(slug, 80)}" in "${brain.slug}", a brain that was started here and is in no backup yet. get_index lists what waits in it.`;

function node(result, brain, all, slug, isPublished) {
  const page = isPublished && isObject(result) ? result : null;
  // The reader also finds `login` when `the-login` is asked for and not published. If a page with exactly the asked name
  // waits, that one is meant: the index lists it by this name, and the other one would hide it.
  const another = page && isText(page.slug) && isText(slug) && small(page.slug) !== small(slug) && partsNamed(all, slug).length > 0;
  if (page && !another) {
    const parts = partsNamed(all, page.slug);
    const room = roomBeside(page);
    const body = isText(page.body) ? page.body : '';
    return labelled(page, parts.length ? { body: `${shortened(body, -room)}\n\n---\n\n${added(parts, room)}` } : room < 0 && body ? { body: shortened(body, -room) } : {});
  }
  const parts = partsCalled(all, slug);
  if (!parts.length) return isPublished ? result : nowhere(brain, slug);
  return labelled({ slug: parts[0].slug, domain: brain.slug, path: parts[0].path, type: parts[0].type, not_yet_a_page: true, body: added(parts) });
}

function summary(result, brain, all, slug, isPublished) {
  // The reader answers "not found" as a text too. Only its own sentence, on one line, counts as that: in doubt it is a
  // summary, and then the label stands before it.
  const isRefusal = !isText(result) || (!result.includes('\n') && [`Summary "${slug}" not found in domain "`, `Invalid slug "${slug}"`].some((s) => result.startsWith(s)));
  if (isPublished && !isRefusal) {
    // The reader takes the name of a summary exactly, so only exactly that name was found: `login` does not belong under `a-login`.
    const same = partsNamed(all, slug);
    return labelledText(result, ...(same.length ? [`---\n\n${added(same, roomBeside(result))}`] : []));
  }
  const parts = partsCalled(all, slug);
  if (!parts.length) return isPublished ? result : nowhere(brain, slug);
  return labelledText(added(parts));
}

function onTheMap(result, brain, isPublished) {
  if (isPublished && isText(result)) return labelledText(result, MAP_NOTE);
  return labelled(isPublished && isObject(result) ? result : { domain: brain.slug }, { since_backup_note: MAP_NOTE });
}

// ── the search ───────────────────────────────────────────────────────────────

/** Without the signs around a word: "What does it cost?" has to find `cost`. Cut first: the rest is a loop over the end. */
const wordsIn = (query) => (isText(query) ? [...new Set(fold(query.slice(0, 1000)).split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '')).filter(Boolean))] : []);

/** The text around the first word that is in it. */
function excerptOf(text, words) {
  const line = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  const small_ = line.toLowerCase();
  let hit = Math.max(0, Math.min(...words.map((w) => small_.indexOf(w)).filter((i) => i >= 0), small_.length));
  if (hit === small_.length) hit = 0;   // only the name holds it
  // A few letters (İ) are longer in small: then the place is counted again, or far behind it the hit is not in the excerpt.
  if (small_.length !== line.length) { let i = 0, n = 0; while (n < hit) n += line[i++].toLowerCase().length; hit = i; }
  const from = Math.max(0, Math.min(hit - 60, line.length - (EXCERPT_CHARS - 2)));
  const cut = line.slice(from, from + EXCERPT_CHARS - 2).replace(/^[\udc00-\udfff]/, '').replace(/[\ud800-\udbff]$/, '');
  return `${from > 0 ? '…' : ''}${cut}${from + EXCERPT_CHARS - 2 < line.length ? '…' : ''}`;
}

function searchIn(published, brains, args, { count, search }, oneBrain) {
  const words = wordsIn(args.query);
  const found = isObject(published);
  const agents = (hit) => isObject(hit) && brains.some((b) => b.slug === hit.domain);
  const result = !found || oneBrain.waitsOnly ? published : oneBrain.domain ? labelled(published)
    : listOf(published.results).some(agents) ? { ...published, results: published.results.map((h) => (agents(h) ? labelled(h) : h)) } : published;
  if (!words.length) return found || !oneBrain.waitsOnly ? result : 'Empty query.';
  const hits = [];
  const notes = [];
  for (const b of brains) {
    const rows = listOf(search(words, { brain: b.id }));
    // The store finds a word anywhere in a save, also in its source text; shown is only a part that holds all of them.
    for (const p of rows.flatMap(partsOf)) if (words.every((w) => fold(`${p.slug} ${p.text}`).includes(w))) hits.push({ b, p });
    if (count(b.id) > STORE_LOOKS_AT) notes.push(`In "${b.slug}" only the newest ${STORE_LOOKS_AT} saves that wait were searched.`);
    // Handoffs count among those it gives: with fifty of them a page behind them stays unseen.
    else if (rows.length >= STORE_GIVES) notes.push(`In "${b.slug}" more saves may hold these words: only the newest ${STORE_GIVES} were looked into.`);
  }
  if (hits.length > MAX_HITS) notes.unshift(`${MAX_HITS} of ${hits.length} places are shown. More words narrow it down.`);
  if (!hits.length && !notes.length && !oneBrain.waitsOnly) return result;
  const base = found && !oneBrain.waitsOnly ? result
    : { query: args.query, ...(oneBrain.domain ? { domain: oneBrain.domain } : {}), total_matches: 0, returned: 0, results: [] };
  return labelled(base, {
    since_backup: hits.slice(0, MAX_HITS).map(({ b, p }) => ({ domain: b.slug, slug: p.slug, type: p.type, save: p.row.n, from: fromOf(p.row), at: p.row.at, not_yet_a_page: true, excerpt: excerptOf(p.text, words) })),
    ...(notes.length ? { since_backup_note: notes.join(' ') } : {}),
  });
}

/**
 * The label by the published list (`from_apps`), over whatever overlayPages() made or did not make: it is not asked when
 * nothing records, its store can be asleep, and a new server has never heard of a brain of the old one.
 */
export function labelPages(tool, domain, result, fromApps) {
  const theirs = (d) => listOf(fromApps).includes(d);
  if (tool === 'search_cross_domain') return listOf(result?.results).some((h) => theirs(h.domain)) ? { ...result, results: result.results.map((h) => (theirs(h.domain) ? labelled(h) : h)) } : result;
  if (!PAGE_TOOLS.includes(tool) || !theirs(domain)) return result;
  if (isText(result)) return result.startsWith(CLOUD_LABEL) ? result : labelledText(result);
  if (!isObject(result)) return result;
  const over = -roomBeside(result);
  return labelled(result, over > 0 && isText(result.body) ? { body: shortened(result.body, over) } : {});
}

/**
 * The answer to show. `result`: the published answer; `brains`: the gate's rows; `published`: the names of the published
 * brains; `waiting(id)`, `search(words, { brain })` and, if there is one, `count(id)`: the store. They are taken out of
 * their object here, so they must not need it.
 */
export function overlayPages(tool, args, result, { brains, published, waiting, search, count = (id) => listOf(waiting(id)).length }) {
  const asked = isObject(args) ? args : {};
  const open = listOf(brains).filter((b) => isObject(b) && b.open);
  const names = listOf(published);
  if (tool === 'list_domains') return listDomains(result, open, count);
  if (tool === 'search_cross_domain') return searchIn(result, open, asked, { count, search }, {});
  if (!PAGE_TOOLS.includes(tool)) return result;

  const brain = open.find((b) => b.slug === asked.domain);
  const isPublished = names.includes(asked.domain);
  if (!brain) {
    // A name that is published always means that brain, also when one started here was called so before. And told is the
    // new name only when it is one: with two, the answer would choose for the person.
    const moved = isPublished || !isText(asked.domain) ? [] : open.filter((b) => b.was === asked.domain);
    return moved.length === 1 ? `"${moved[0].was}" is called "${moved[0].slug}" now. Ask again with that name.` : result;
  }
  if (tool === 'search_wiki') return searchIn(result, [brain], asked, { count, search }, { domain: brain.slug, waitsOnly: !isPublished });
  if (MAP_TOOLS.includes(tool)) return onTheMap(result, brain, isPublished);
  const parts = listOf(waiting(brain.id)).flatMap(partsOf);
  if (tool === 'get_index') return index(result, brain, parts, isPublished);
  return (tool === 'get_node' ? node : summary)(result, brain, parts, asked.slug, isPublished);
}
