// This file is licensed under the Curator Enterprise License — NOT MIT.
// Free for personal, educational, evaluation, development and testing use,
// and for production use of the GitHub-backed Shared Brain (free forever).
// Other organizational production use will require a license key once keys
// exist — until then it is free too (grace clause). Each release's version of
// this file converts to MIT two years after that release was published.
// See LICENSES/LICENSE-ENTERPRISE.txt and LICENSES/ENTERPRISE-FILES.txt.
/**
 * Shared Brain — Synthesis Pipeline
 *
 * Applies the merge rules from spec Part 7 to turn many fellows' contributions
 * into one synthesized collective page per topic. Runs server-side: admin
 * triggers it manually (Phase 4 UI button) or weekly via a scheduler.
 *
 * Merge rules (Decisions 2-6 binding):
 *   Rule 1 — Union merge of new_facts. The same text twice is kept once.
 *   Rule 3 — Two facts that say nearly the same but not the same are shown
 *            together under ⚠️ CONFLICTING SOURCES, with who said each. No
 *            model is asked (v4.22.0): until then a model's verdict could drop
 *            one of the two, or replace both with its own sentence.
 *   Rule 2 — Link union for new_links. removed_links applied as
 *            "union minus" (link drops if any contributor removed it and
 *            no contributor re-added it in this cycle).
 *   Rule 4 — ## Provenance section listing all contributor IDs (Decision 6a
 *            default: UUIDs, not names).
 *   Rule 5 — Rebuild index.md from all collective pages after synthesis.
 *
 * Pipeline guarantees:
 *   - Idempotent re-run: synthesis re-running over the same contributions
 *     produces the same output.
 *   - No contributor's fact is dropped or reworded. The one cut left is the
 *     size cap at the trust boundary, and it is written into the fact itself.
 *   - No LLM call, so no cost and no key needed.
 *   - All diagnostics via console.error (this module is imported by mcp/* in
 *     Phase 4; stdout reserved for MCP JSON-RPC).
 */

import { tokenize, jaccardOfSets, clipFact, MAX_FACT_CHARS } from './sharedbrain-delta.js';
import { createStorageAdapter } from './sharedbrain-storage-factory.js';
import { patchSharedBrain } from './sharedbrain-config.js';
import { isWindowsReservedName } from './reserved-names.js';

// ── Constants ──────────────────────────────────────────────────────────────

/** Jaccard threshold below which two facts are considered independent. */
const JACCARD_INDEPENDENT_THRESHOLD = 0.5;

/** Two facts that name different AMOUNTS (money, percent) disagree when at least this share of their words is the same. */
const SAME_SUBJECT_THRESHOLD = 0.75;

/** The literal marker phrase. Health-scannable in Phase 4+. */
const CONFLICT_MARKER = '⚠️ CONFLICTING SOURCES — review needed:';

/** Number of UUID chars to show in Provenance attribution (full UUID is overkill). */
const PROVENANCE_UUID_DISPLAY_LEN = 8;

/**
 * Clock-skew allowance for the processed-submission watermark (v3.0.3).
 * Contributions are listed from (watermark − this window) and deduplicated
 * against `processed_ids`, so a contributor whose clock is behind the
 * watermark by up to this much can never be silently skipped.
 */
const SKEW_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Ceiling on `processed_ids` in state.last-synthesis. 5,000 UUID strings is
 * ~190 KB of JSON — comfortably inside the GitHub adapter's 1 MB file limit
 * with room for the rest of the record, and far above any real cohort's
 * in-window traffic, so the cap is a backstop rather than a working limit.
 */
const MAX_PROCESSED_IDS = 5000;

/**
 * Server-side caps applied to fellow-supplied strings at the synthesis trust
 * boundary (v3.0.3). For facts the cap is the delta module's own, so a fact an
 * honest client sent is never cut here; a longer one says so in its own text.
 */
const SERVER_MAX_TITLE_CHARS = 200;
const SERVER_MAX_LINK_CHARS  = 200;

/**
 * Soft ceiling on facts per collective page. We deliberately do NOT evict
 * (dropping a contributor's fact silently would violate the conservation
 * invariant) — we warn the admin so they can split/curate the page before
 * it approaches the storage backend's 1 MB file ceiling.
 */
const FACTS_PER_PAGE_SOFT_CAP = 500;

/** One line. U+2028 and U+2029 end a line for a RegExp too: a fact that held one was gone at the next combine. */
const flatten = (s) => s.replace(/[\r\n\v\f\u0085\u2028\u2029]+/g, ' ').trim();

/**
 * Sanitize a fellow-supplied FACT/TITLE string (v3.0.3). Stored contribution
 * payloads are a trust boundary — a fact containing "\n## Provenance" could
 * inject a forged Provenance section (revoke evasion / short-ID spoofing),
 * and "\n## X" would truncate other fellows' facts on the next cycle
 * (extractSectionBullets stops at the next H2). Newline removal is the
 * load-bearing part; the length cap is belt-and-braces.
 */
export function sanitizeFellowText(s, maxLen = MAX_FACT_CHARS) {
  if (typeof s !== 'string') return '';
  const flat = flatten(s);
  return maxLen === MAX_FACT_CHARS ? clipFact(flat).text : flat.slice(0, maxLen);
}

/**
 * Validate a fellow-supplied wikilink slug (v3.0.3). Links are rendered
 * inside `[[${slug}]]` — brackets/pipes/newlines would break out of the
 * link syntax and inject arbitrary markdown.
 */
export function isSafeLinkSlug(l) {
  return typeof l === 'string' &&
    l.length > 0 &&
    l.length <= SERVER_MAX_LINK_CHARS &&
    !/[\[\]|\r\n\v\f\u0085\u2028\u2029]/.test(l);
}

// ── Pure helpers — parsing existing pages ──────────────────────────────────

/**
 * Extract the first H1 line as the page title. Returns "Untitled" if none.
 */
export function extractTitleFromContent(content) {
  if (typeof content !== 'string') return 'Untitled';
  const m = content.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : 'Untitled';
}

/**
 * Strip YAML frontmatter from a page, returning the body only.
 * Tolerant of LF / CRLF and missing closing fence.
 */
export function stripFrontmatter(content) {
  if (typeof content !== 'string') return '';
  const m = content.match(/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/);
  return m ? content.slice(m[0].length) : content;
}

/**
 * Extract bullet lines from a section by name. Returns an array of bullet
 * texts (without the leading "- "). Stops at the next H2 (## ...) or EOF.
 * Tolerant of mixed bullet markers (-, *) and indentation.
 */
export function extractSectionBullets(content, sectionName) {
  if (typeof content !== 'string') return [];
  const escName = sectionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^##\\s+${escName}\\s*$`, 'mi');
  const m = content.match(re);
  if (!m) return [];
  const start = m.index + m[0].length;
  // a page an older version wrote may hold a bullet with one of these inside
  const rest = content.slice(start).replace(/[\u2028\u2029]+/g, ' ');
  // Stop at next H2 or EOF
  const nextH2 = rest.match(/^##\s+/m);
  const section = nextH2 ? rest.slice(0, nextH2.index) : rest;
  const bullets = [];
  for (const line of section.split(/\r?\n/)) {
    const top = line.match(/^[-*]\s+(.+?)\s*$/);
    if (top) { bullets.push(top[1]); continue; }
    const nested = line.match(/^\s+[-*]\s+(.+?)\s*$/);
    if (nested) {
      // v3.0.3: a CONFLICTING SOURCES block is ONE multi-line bullet — the
      // marker line plus its indented children. Pre-fix, the children came
      // back as separate facts with baked-in "(per …)" suffixes, so each
      // cycle stacked degenerate markers and burned LLM calls re-flagging
      // them. Reconstitute the block so it round-trips byte-stable.
      const prev = bullets.length ? bullets[bullets.length - 1] : null;
      if (prev !== null && prev.startsWith(CONFLICT_MARKER)) {
        bullets[bullets.length - 1] = prev + '\n  - ' + nested[1];
      } else {
        bullets.push(nested[1]); // pre-existing behaviour for ordinary nested bullets
      }
    }
  }
  return bullets;
}

/**
 * Extract contributor UUIDs from an existing ## Provenance section.
 * Looks for the "Contributors: ..." line. Returns deduped UUIDs.
 */
export function extractProvenanceContributors(content) {
  if (typeof content !== 'string') return [];
  const sectionRe = /^##\s+Provenance\s*$/mi;
  const m = content.match(sectionRe);
  if (!m) return [];
  const after = content.slice(m.index + m[0].length);
  const nextH2 = after.match(/^##\s+/m);
  const sectionBody = nextH2 ? after.slice(0, nextH2.index) : after;
  const cm = sectionBody.match(/^[\s-*]*Contributors:\s*(.+?)\s*$/mi);
  if (!cm) return [];
  // Parse comma-separated tokens; tolerate "Name (uuid-short)" too.
  return Array.from(new Set(
    cm[1]
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      // If the token has parens, treat the parenthesised part as the canonical id
      .map(s => {
        const pm = s.match(/\(([^)]+)\)\s*$/);
        return pm ? pm[1].trim() : s;
      })
  ));
}

// ── Pure helpers — merging ─────────────────────────────────────────────────

/**
 * Group all deltas (across many contributions) by their target page path.
 * Returns Map<pagePath, [{delta, contributorId, at}, ...]>.
 *
 * @param {Array<{fellowId, payload}>} contributions
 */
/**
 * The ONLY page paths synthesis will write: one of the three canonical wiki
 * folders, one slug-shaped filename, `.md`. No traversal, no nesting, no
 * absolute path, no leading dot, no length a storage backend will refuse.
 *
 * The 120-char filename cap is generous against every slug the app itself
 * produces and well under any filesystem or GitHub limit; it exists so a
 * crafted 4,000-character name cannot be the thing that fails the write.
 */
const SAFE_DELTA_PATH_RE = /^(entities|concepts|summaries)\/[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.md$/;

export function isSafeDeltaPath(p) {
  if (typeof p !== 'string' || !SAFE_DELTA_PATH_RE.test(p)) return false;
  // Belt and braces: the character class above cannot produce "..", but the
  // check is cheap and this is the field that decides where we write.
  return !p.includes('..');
}

export function groupDeltasByPage(contributions) {
  const grouped = new Map();
  for (const { fellowId, payload } of contributions) {
    if (!payload || !Array.isArray(payload.deltas)) continue;
    // v3.0.3 (trust boundary): the storage-path-derived fellowId wins over
    // the fellow-controlled payload field — a hand-crafted payload could
    // otherwise attribute its facts to a victim's UUID (and manipulate
    // which pages the victim's GDPR revocation deletes).
    const contributorId = fellowId || payload.fellow_id;
    if (fellowId && payload.fellow_id && payload.fellow_id !== fellowId) {
      console.error(`[sharedbrain-synthesis] fellow_id mismatch: payload claims "${payload.fellow_id}" but was stored under "${fellowId}" — using the storage path`);
    }
    for (const delta of payload.deltas) {
      if (!delta || typeof delta.path !== 'string') continue;
      // ── TRUST BOUNDARY: the PATH, not just the text (v3.43.0) ──────────
      //
      // Every string INSIDE a delta already passes sanitizeFellowText /
      // isSafeLinkSlug. `delta.path` did not, and it is the field that decides
      // where synthesis WRITES. A contributor with repo write access hand-
      // crafts the payload, so a path like `../../../etc/x.md`, an empty
      // string, a 400-segment path, or one over the backend's byte limits
      // reaches adapter.writePage — which throws. The throw is caught per page
      // and marks the page FAILED, and a failed page keeps its submissions
      // UNPROCESSED, and unprocessed submissions PIN THE WATERMARK BACK
      // (invariant 2 below). So one unwritable path wedges the collective's
      // synthesis for everyone, on every future run, until an admin finds and
      // deletes the file by hand — a denial of service costing one commit.
      //
      // Dropping the delta instead is both safe and already accounted for:
      // the processed-submission comment below states that "deltas with
      // invalid paths contribute nothing, so they don't block processing",
      // which was true only for a non-string path until this guard made it
      // true for an unwritable one.
      if (!isSafeDeltaPath(delta.path)) {
        console.error(`[sharedbrain-synthesis] refused delta path "${String(delta.path).slice(0, 120)}" from ${contributorId} — not a canonical wiki page path`);
        continue;
      }
      const arr = grouped.get(delta.path) || [];
      arr.push({ delta, contributorId, at: payload.contributed_at });
      grouped.set(delta.path, arr);
    }
  }
  return grouped;
}

/** The key two equal facts share: the text. Letter case is part of it: 5 mW is not 5 MW, `clean -x` is not `clean -X`. */
const factKey = (text) => text.trim();

/** Money and percentages as written, without inner spaces. */
function amountsOf(text) {
  return new Set((text.match(/\p{Sc}\s?\p{N}[\p{N}.,]*|\p{N}[\p{N}.,]*\s?(?:[\p{Sc}%]|[A-Z]{3}\b)/gu) || [])
    .map((a) => a.replace(/\s/g, '').replace(/[.,]+$/, '')));
}

/** What names a thing in a fact: a capitalised word after the first, "X-100" (not "v3.1"), the number of "Item 21" (not a year). */
function namesOf(text) {
  const out = new Set();
  for (const m of text.matchAll(/(?<=[^.!?\s]\s)\p{Lu}[\p{L}\p{M}\p{N}_-]*|(?<![\p{L}\p{N}_-])(?![vV]\d)\p{L}[\p{L}_-]*\p{N}[\p{L}\p{N}_-]*/gu)) out.add(m[0].toLowerCase());
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}\p{L}* (?!(?:19|20)\d\d\b)(\d{1,4})(?![\p{L}\p{N}%]|[.,:\/-]\d| ?[\p{Sc}%])/gu)) out.add(m[1]);
  return out;
}

/** What the comparison needs of one fact, computed once. */
function shapeOf(text) {
  const tokens = tokenize(text);
  return {
    tokens,
    names: namesOf(text),
    all: new Set(tokens),
    words: new Set(tokens.filter((t) => !/\p{N}/u.test(t))),
    amounts: amountsOf(text),
    // Equal here means the two differ only in letter case, spaces or a closing mark.
    plain: text.toLowerCase().replace(/\s+/g, ' ').replace(/[\s.;,!]+$/, ''),
  };
}

/**
 * Do the two facts speak of different things? "Plan A costs €10" and "Plan B costs €12" are two rows of a
 * list, not a quarrel. They do when each names its own subject: another first word, or another name (or
 * another word before its figure) beside another figure. Doubt is no loss: both facts stay on the page.
 */
function differentThings(a, b) {
  const ua = a.tokens.filter((t) => !b.all.has(t));
  const ub = b.tokens.filter((t) => !a.all.has(t));
  if (!ua.length || !ub.length) return false;
  const isFigure = (s, t) => /\p{N}/u.test(t) && !s.names.has(t);
  if (ua[0] === a.tokens[0] && ub[0] === b.tokens[0] && !isFigure(a, ua[0]) && !isFigure(b, ub[0])) return true;
  const ownSubject = (s, u) => { const at = u.findIndex((t) => isFigure(s, t)); return at > 0 || (at === 0 && u.some((t) => s.names.has(t))); };
  return ownSubject(a, ua) && ownSubject(b, ub);
}

/** 0 when the two facts do not disagree, else how alike they are (Decision 4's threshold, and the amounts rule). */
function disagreement(a, b) {
  if (a.plain === b.plain || differentThings(a, b)) return 0;
  const all = jaccardOfSets(a.all, b.all);
  if (all >= JACCARD_INDEPENDENT_THRESHOLD) return all;
  if (a.amounts.size && b.amounts.size && jaccardOfSets(a.amounts, b.amounts) < 1) {
    const words = jaccardOfSets(a.words, b.words);
    if (words >= SAME_SUBJECT_THRESHOLD) return words;
  }
  return 0;
}

const WHO_OPEN = ' *(per ';
const WHO_CLOSE = ')*';
/** Written where a fact is older than every stored contribution that could name its sender. */
const WHO_UNKNOWN = 'an earlier combine, sender not recorded';

/** who: Map<display id, 'YYYY-MM-DD' | null>, the last day that person sent the fact. */
function addWho(who, id, day) {
  const had = who.get(id);
  if (!who.has(id) || (day && (!had || day > had))) who.set(id, day || had || null);
}

function renderWho(who) {
  const parts = [...who].map(([id, day]) => (day ? `${id}, sent ${day}` : id));
  return parts.length ? parts.sort().join('; ') : WHO_UNKNOWN;
}

/** A conflict bullet back to its facts; null for an ordinary bullet. Also reads the blocks written before v4.22.0. */
function parseConflictBlock(bullet) {
  if (!bullet.startsWith(CONFLICT_MARKER)) return null;
  const lines = bullet.split('\n').slice(1).map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean);
  if (!lines.length) return null;
  return lines.map((line) => {
    const at = line.endsWith(WHO_CLOSE) ? line.lastIndexOf(WHO_OPEN) : -1;
    if (at < 1) return { text: line, who: new Map() };
    const who = new Map();
    for (const p of line.slice(at + WHO_OPEN.length, -WHO_CLOSE.length).split('; ')) {
      const m = /^(.*?)(?:, sent (\d{4}-\d{2}-\d{2}))?$/.exec(p);
      if (m[1] && m[1] !== 'prior' && m[1] !== 'synthesized' && m[1] !== WHO_UNKNOWN) addWho(who, m[1], m[2]);
    }
    return { text: line.slice(0, at), who };
  });
}

/** The day of a contribution, from its own stamp; null when it is not a time. */
function dayOf(iso) {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN;
  return Number.isFinite(t) && t > 0 && t < 4102444800000 ? new Date(t).toISOString().slice(0, 10) : null;
}

/**
 * Rule 1 + Rule 3: put every contributor's facts together. Nothing is dropped
 * but the same text twice, and nothing is reworded. A fact that disagrees with
 * one from another contribution (or from the page) is shown with it, each with
 * who sent it and when. Two facts of ONE contribution are never set against
 * each other: they are two rows of one person's list.
 *
 * @param {string[]} existingFacts   bullets of the collective page
 * @param {Array<{contributorId, facts: string[], at?: string}>} newContributions
 * @param {object} [o]
 * @param {Function} [o.shortenId]   contributorId → display id
 * @param {Function} [o.whoSaid]     async (text) => [{contributorId, at}], asked only for a
 *                                   fact of the page that now stands in a disagreement
 * @returns {Promise<{ unifiedFacts: string[], conflicts: number }>} `conflicts`: how many
 *          disagreements this run found or added to
 */
export async function mergeFactsForPage(existingFacts, newContributions, { shortenId = defaultShortenId, whoSaid = null } = {}) {
  // A unit is one bullet of the page: one fact, or the facts of one disagreement.
  const units = [];
  const known = new Map(); // factKey → member
  const member = (text, unit, batch, who) => {
    const m = { text, who, batches: new Set([batch]), shape: shapeOf(text) };
    unit.members.push(m);
    if (!known.has(factKey(text))) known.set(factKey(text), m);
  };
  // Stored contributions are a TRUST BOUNDARY (v3.0.2): skip anything that is not text.
  for (const f of existingFacts) {
    if (typeof f !== 'string' || !f.trim()) continue;
    const block = parseConflictBlock(f);
    if (!block && known.has(factKey(f))) continue;
    const unit = { members: [], conflict: !!block, touched: false };
    units.push(unit);
    for (const m of block || [{ text: f, who: new Map() }]) member(m.text, unit, 'page', m.who);
  }
  newContributions.forEach(({ contributorId, facts, at }, batch) => {
    const id = shortenId(contributorId);
    const day = dayOf(at);
    for (const f of facts) {
      if (typeof f !== 'string' || !f.trim()) continue;
      const same = known.get(factKey(f));
      if (same) { addWho(same.who, id, day); same.batches.add(batch); continue; }
      const shape = shapeOf(f);
      let best = null;
      let score = 0;
      for (const unit of units) {
        for (const m of unit.members) {
          if (m.batches.has(batch)) continue;
          const d = disagreement(m.shape, shape);
          if (d > score) { score = d; best = unit; }
        }
      }
      if (best) { best.conflict = true; best.touched = true; } else units.push(best = { members: [], conflict: false, touched: false });
      member(f, best, batch, new Map([[id, day]]));
    }
  });

  const unifiedFacts = [];
  for (const unit of units) {
    if (!unit.conflict) { unifiedFacts.push(unit.members[0].text); continue; }
    const lines = [CONFLICT_MARKER];
    for (const m of unit.members) {
      // A plain bullet of the page never said who sent it: ask, once it matters.
      if (m.batches.has('page') && unit.touched && whoSaid) for (const w of await whoSaid(m.text)) addWho(m.who, shortenId(w.contributorId), dayOf(w.at));
      lines.push(`  - ${m.text}${WHO_OPEN}${renderWho(m.who)}${WHO_CLOSE}`);
    }
    unifiedFacts.push(lines.join('\n'));
  }
  return { unifiedFacts, conflicts: units.filter((u) => u.touched).length };
}

/**
 * Rule 2 — link union/intersection.
 * Returns the merged link list:
 *   - All new_links from all contributors are unioned with existing links.
 *   - removed_links from any contributor are subtracted UNLESS the same
 *     link appears in any contributor's new_links this cycle. (Spirit:
 *     "if any contributor re-added it, treat that as overriding the
 *     remove" — no need to track per-contributor link history.)
 *
 * @param {string[]} existingLinks
 * @param {Array<{addedLinks: string[], removedLinks: string[]}>} contributions
 * @returns {string[]} deduplicated, sorted
 */
export function mergeLinksForPage(existingLinks, contributions) {
  // Track three sets separately so we can apply the "remove unless re-added" rule.
  const result = new Set();
  const newAdds = new Set();
  const newRemoves = new Set();

  for (const l of existingLinks) {
    if (typeof l === 'string' && l) result.add(l);
  }
  for (const { addedLinks, removedLinks } of contributions) {
    for (const l of addedLinks || []) {
      if (typeof l === 'string' && l) {
        result.add(l);
        newAdds.add(l);
      }
    }
    for (const l of removedLinks || []) {
      if (typeof l === 'string' && l) newRemoves.add(l);
    }
  }
  // Drop each removed link UNLESS a contributor re-added it this cycle.
  for (const l of newRemoves) {
    if (!newAdds.has(l)) result.delete(l);
  }
  return [...result].sort();
}

/** Rule 4 — build the ## Provenance section body. */
export function buildProvenanceSection(contributorIds, lastSynthesizedIso, shortenId) {
  const dedupedShort = [...new Set(contributorIds.map(id => shortenId(id)))].sort();
  return [
    '## Provenance',
    '',
    '<!-- DO NOT EDIT — auto-generated by Shared Brain synthesis -->',
    `- Last synthesized: ${lastSynthesizedIso}`,
    `- Contributors: ${dedupedShort.join(', ') || '(none)'}`,
    '',
  ].join('\n');
}

/**
 * Compose a synthesized collective page from merged components.
 *
 * @param {object} parts
 * @param {string} parts.title
 * @param {string} parts.type            'entity' | 'concept' | 'summary' | 'unknown'
 * @param {string[]} parts.keyFacts
 * @param {string[]} parts.relatedLinks
 * @param {string} parts.provenanceSection
 * @param {string} parts.lastSynthesizedIso
 */
export function composeCollectivePage(parts) {
  const { title, type, keyFacts, relatedLinks, provenanceSection, lastSynthesizedIso } = parts;
  const lines = [];

  // YAML frontmatter — minimal, auto-managed
  lines.push('---');
  lines.push(`title: ${jsonSafe(title)}`);
  if (type) lines.push(`type: ${type}`);
  lines.push(`last_synthesized: ${lastSynthesizedIso}`);
  lines.push(`source: shared-brain-synthesis`);
  lines.push('---');
  lines.push('');

  // Title
  lines.push(`# ${title}`);
  lines.push('');

  // Key Facts section
  if (keyFacts.length > 0) {
    lines.push('## Key Facts');
    lines.push('');
    for (const fact of keyFacts) {
      // Conflict-marker blocks are multi-line strings that already carry
      // their own "\n  - child" structure — `- ${fact}` renders both plain
      // facts and blocks correctly (and round-trips through the
      // marker-aware extractSectionBullets, v3.0.3).
      lines.push(`- ${fact}`);
    }
    lines.push('');
  }

  // Related section
  if (relatedLinks.length > 0) {
    lines.push('## Related');
    lines.push('');
    for (const slug of relatedLinks) {
      lines.push(`- [[${slug}]]`);
    }
    lines.push('');
  }

  // Provenance section
  lines.push(provenanceSection.trimEnd());
  lines.push('');

  return lines.join('\n');
}

/** Escape a string for safe one-line YAML value. */
function jsonSafe(s) {
  if (typeof s !== 'string') return '""';
  if (/[:#\n"]/.test(s)) return JSON.stringify(s);
  return s;
}

/** Default short-id: first 8 hex chars of UUID. */
function defaultShortenId(id) {
  if (typeof id !== 'string') return 'unknown';
  return id.replace(/-/g, '').slice(0, PROVENANCE_UUID_DISPLAY_LEN);
}

// ── Index rebuild (Rule 5) ─────────────────────────────────────────────────

/**
 * Rebuild collective/<domain>/wiki/index.md from the list of all collective pages.
 * Format mirrors the Curator's own index.md.
 *
 * @param {object} adapter
 * @param {string} sharedDomain
 * @param {string} domainLabel  Display name for the heading
 * @param {string} todayIso     YYYY-MM-DD
 */
async function rebuildIndex(adapter, sharedDomain, domainLabel, todayIso) {
  const allPages = await adapter.listPages(sharedDomain);
  // Filter out index.md and log.md themselves
  const wikiPages = allPages.filter(p => p !== 'index.md' && p !== 'log.md');
  // Sort: entities then concepts then summaries, alphabetical within each
  wikiPages.sort();

  const lines = [
    `# Wiki Index — ${domainLabel} (Collective Brain)`,
    `Last synthesized: ${todayIso}`,
    '',
    '| Page | Type | Title |',
    '|------|------|-------|',
  ];
  for (const p of wikiPages) {
    let type = 'unknown';
    if (p.startsWith('entities/'))  type = 'entity';
    else if (p.startsWith('concepts/'))  type = 'concept';
    else if (p.startsWith('summaries/')) type = 'summary';

    // Best-effort title: try to read the page and extract H1. Skip on read failure.
    let title = p.replace(/^(entities|concepts|summaries)\//, '').replace(/\.md$/, '');
    try {
      const content = await adapter.readPage(sharedDomain, p);
      if (content) {
        const t = extractTitleFromContent(content);
        if (t && t !== 'Untitled') title = t;
      }
    } catch { /* keep filename-derived title */ }
    // Sanitize against pipe injection
    title = title.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    lines.push(`| ${p} | ${type} | ${title} |`);
  }
  return lines.join('\n') + '\n';
}

// ── Main entry point ───────────────────────────────────────────────────────

/**
 * Run synthesis over all unprocessed contributions for one shared domain.
 *
 * @param {object} connection  Full connection (with adapter credentials)
 * @param {object} [opts]
 * @param {Function} [opts.patchFn]      patchSharedBrain override (test)
 * @param {Function} [opts.now]          () => Date (test)
 * @param {Function} [opts.shortenId]    contributorId → display id (test)
 * @param {Function} [opts.onProgress]   (stage, message, meta?) => void
 * @returns {Promise<{ ok, processed_contributions, pages_written, conflicts, error? }>}
 */
export async function runLocalSynthesis(connection, opts = {}) {
  const onProgress = opts.onProgress || (() => {});
  const patchFn    = opts.patchFn    || patchSharedBrain;
  const nowFn      = opts.now        || (() => new Date());
  const shortenId  = opts.shortenId  || defaultShortenId;

  // Validation
  if (!connection || typeof connection !== 'object') {
    return { ok: false, error: 'runLocalSynthesis: connection is required' };
  }
  if (!connection.shared_domain) {
    return { ok: false, error: 'runLocalSynthesis: connection.shared_domain is required' };
  }
  if (!connection.enabled) {
    return { ok: false, error: 'runLocalSynthesis: connection is disabled' };
  }

  // Build adapter
  let adapter;
  try {
    adapter = createStorageAdapter(connection, { onWarn: (msg) => onProgress('warn', msg) });
  } catch (err) {
    return { ok: false, error: `runLocalSynthesis: adapter init failed: ${err.message}` };
  }

  // v3.0.3: refuse to synthesize while a revocation is in progress (or was
  // interrupted). Synthesizing mid-revoke could re-create pages from data
  // the revoke is in the middle of erasing. The revoke orchestrator itself
  // passes allowDuringRevocation to run its own rebuild step.
  if (!opts.allowDuringRevocation) {
    try {
      const marker = await adapter.readMeta('state.revocation-in-progress');
      if (marker && marker.active === true) {
        return {
          ok: false,
          error: 'A member revocation is in progress or was interrupted before completing. ' +
                 'Re-run the revocation to finish the erasure, then synthesize.',
        };
      }
    } catch { /* unreadable marker → proceed */ }
  }

  // ── Load last-synthesis state (v3.0.3 processed-submission tracking) ────
  //
  // Pre-v3.0.3, "new" contributions were those with contributed_at (the
  // CONTRIBUTOR's wall clock) newer than state.at (the ADMIN's wall clock).
  // A contributor whose clock ran behind, or a push landing during a
  // synthesis run, was silently skipped FOREVER. Now:
  //   - `watermark` = max contributed_at over fully-processed submissions
  //     (derived from contribution stamps, never the admin clock);
  //   - contributions are listed from (watermark − SKEW_WINDOW) and
  //     deduplicated against `processed_ids`;
  //   - a submission is marked processed ONLY when every page it touches
  //     was written successfully — failed pages leave their submissions
  //     unprocessed and they retry next run (fixes the consumed-on-failure
  //     data loss).
  // Back-compat: old state files have only `at` — used as the initial
  // watermark (one-time reprocessing of the last skew-window is idempotent).
  let prevState = null;
  if (opts.stateOverride !== undefined) {
    // v3.0.6 (found by the 5.1 live revoke E2E): the revoke orchestrator
    // resets state.last-synthesis and immediately re-runs synthesis — but
    // GitHub's contents API is only eventually consistent, so this read
    // served the STALE pre-reset state (old watermark + processed_ids),
    // the rebuild dedup'd every surviving contribution as "already
    // processed", and the revoke deleted pages WITHOUT rebuilding them
    // while reporting success. The orchestrator now hands its reset state
    // in directly, removing the read-after-write dependency entirely.
    prevState = opts.stateOverride;
  } else {
    try { prevState = await adapter.readMeta('state.last-synthesis'); } catch { /* first synthesis */ }
  }
  // If the state carries a `watermark` key at all (v3.0.3+ writer), trust it
  // even when null (null = "nothing fully processed yet — list everything").
  // Only legacy states (pre-v3.0.3, no watermark key) fall back to `at`.
  const watermarkIso = (prevState && 'watermark' in prevState)
    ? (typeof prevState.watermark === 'string' ? prevState.watermark : null)
    : (prevState && typeof prevState.at === 'string' ? prevState.at : null);
  const processedIds = new Set(
    prevState && Array.isArray(prevState.processed_ids)
      ? prevState.processed_ids.filter(id => typeof id === 'string')
      : []
  );

  const watermarkMs = watermarkIso ? Date.parse(watermarkIso) : NaN;
  const sinceIso = Number.isFinite(watermarkMs)
    ? new Date(Math.max(0, watermarkMs - SKEW_WINDOW_MS)).toISOString()
    : null;

  onProgress('info', `Loading contributions since ${sinceIso || 'beginning'}...`);
  let listed;
  try {
    listed = await adapter.listContributionsSince(sinceIso);
  } catch (err) {
    return { ok: false, error: `runLocalSynthesis: listContributionsSince failed: ${err.message}` };
  }

  // Filter: drop already-processed submissions and (v3.0.3, trust boundary)
  // contributions targeting a DIFFERENT shared domain — a repo can host
  // multiple domains, and pre-fix everything was synthesized into this
  // connection's domain regardless of payload.domain.
  const contributions = [];
  const foreignIds = []; // conclusively not-ours → tracked as processed
  for (const c of listed) {
    if (processedIds.has(c.submissionId)) continue;
    const payloadDomain = c.payload ? c.payload.domain : undefined;
    if (payloadDomain !== connection.shared_domain) {
      onProgress('warn', `Skipping contribution ${c.submissionId.slice(0, 8)}… — targets domain "${payloadDomain || '(none)'}", not "${connection.shared_domain}".`);
      foreignIds.push(c.submissionId);
      continue;
    }
    contributions.push(c);
  }

  if (contributions.length === 0) {
    onProgress('info', 'No new contributions to synthesize.');
    return { ok: true, processed_contributions: 0, pages_written: 0, conflicts: 0 };
  }

  // Group deltas by page path
  const grouped = groupDeltasByPage(contributions);
  onProgress('info', `Processing ${grouped.size} page${grouped.size !== 1 ? 's' : ''} from ${contributions.length} contribution${contributions.length !== 1 ? 's' : ''}...`);

  const nowDate = nowFn();
  const nowIso = nowDate.toISOString();

  let pagesWritten = 0;
  let pagesFailed = 0;
  let totalConflicts = 0;
  let factsCut = 0;
  const writtenPaths = [];
  const failedPages = new Set(); // v3.0.3 — drives processed-submission tracking
  const conflictPages = [];      // v3.0.4 (M17) — pages with unresolved contradictions

  // Who sent a fact that is already on the page? A plain bullet does not say, but
  // every contribution is kept, so ask those: once per run, and only when a fact
  // of the page turns out to be disputed.
  let everything = null;
  const whoSaid = async (pagePath, text) => {
    if (!everything) {
      try {
        everything = groupDeltasByPage((sinceIso === null ? listed : await adapter.listContributionsSince(null))
          .filter(c => c.payload && c.payload.domain === connection.shared_domain));
      } catch (err) {
        onProgress('warn', `Could not look up who sent earlier facts: ${err.message}`);
        everything = new Map();
      }
    }
    const key = factKey(text);
    return (everything.get(pagePath) || []).filter(({ delta }) => Array.isArray(delta.new_facts)
      && delta.new_facts.some(f => { const t = sanitizeFellowText(f); return t && factKey(t) === key; }));
  };

  // Process each page in deterministic order (sorted by path)
  const sortedPaths = [...grouped.keys()].sort();
  for (const pagePath of sortedPaths) {
    const entries = grouped.get(pagePath);
    onProgress('progress', `Synthesizing ${pagePath} (${entries.length} contribution${entries.length !== 1 ? 's' : ''})`);

    // v3.0.2: the whole per-page body is guarded so one malformed
    // contribution (hand-crafted payload, corrupted JSON, adapter hiccup)
    // degrades to a skipped page instead of aborting the entire synthesis
    // run. Before this guard, an exception here escaped runLocalSynthesis
    // and — because state.last-synthesis only advances at the end — the
    // poisoned contribution was re-listed on EVERY future run, bricking
    // synthesis until an admin manually deleted the file.
    try {

    // Load existing collective page (may not exist on first synthesis).
    // v3.0.3: adapters signal "missing" by returning null — a THROW here is
    // a real error (rate limit, network, or FILE_TOO_LARGE past the 1 MB
    // GitHub ceiling) and must NOT be treated as "page doesn't exist":
    // pre-fix, an oversized page's accumulated facts were silently
    // discarded and replaced by a from-scratch compose. Let the throw reach
    // the per-page guard → page marked failed → its submissions stay
    // unprocessed and retry next run.
    const existingContent = await adapter.readPage(connection.shared_domain, pagePath);
    // A contribution cannot create a page Windows could not open on a member's computer.
    if (existingContent === null && isWindowsReservedName(pagePath.split('/').pop().replace(/\.md$/, ''))) {
      onProgress('warn', `${pagePath}: not added to the shared wiki, because Windows keeps that name for a device.`);
      continue;
    }

    const existingBody = existingContent ? stripFrontmatter(existingContent) : '';
    const existingTitle = existingContent ? extractTitleFromContent(existingContent) : null;
    const existingFacts = existingContent ? extractSectionBullets(existingBody, 'Key Facts') : [];
    const existingLinks = existingContent ? extractSectionBullets(existingBody, 'Related')
        .map(s => s.match(/\[\[([^\]]+)\]\]/)?.[1])
        .filter(Boolean) : [];
    const existingContributors = existingContent ? extractProvenanceContributors(existingBody) : [];

    // Determine page type and title
    let type = 'unknown';
    if (pagePath.startsWith('entities/'))  type = 'entity';
    else if (pagePath.startsWith('concepts/'))  type = 'concept';
    else if (pagePath.startsWith('summaries/')) type = 'summary';

    // Title: first non-empty delta.title wins, falling back to existing.
    // Sanitized (v3.0.3) — the title lands in `# ${title}` and the YAML
    // frontmatter; a newline would inject markdown structure.
    let title = existingTitle;
    for (const { delta } of entries) {
      if (delta.title && typeof delta.title === 'string' && delta.title.trim()) {
        title = sanitizeFellowText(delta.title, SERVER_MAX_TITLE_CHARS);
        break;
      }
    }
    if (!title) title = pagePath.split('/').pop().replace(/\.md$/, '');

    // Merge facts (Rule 1 + Rule 3). Sanitized at the trust boundary
    // (v3.0.3): non-strings dropped, newlines flattened (blocks Provenance
    // forgery + section truncation — see sanitizeFellowText), server-side
    // length cap enforced.
    const newContributions = entries.map(({ delta, contributorId, at }) => ({
      contributorId,
      at,
      facts: Array.isArray(delta.new_facts)
        ? delta.new_facts.map(f => sanitizeFellowText(f)).filter(Boolean)
        : [],
    }));
    // The size cap cuts only what an app that does not follow it sent. Said here
    // to the person who combines, and in the fact itself to everyone who reads it.
    const tooLong = entries.reduce((n, { delta }) => n + (Array.isArray(delta.new_facts)
      ? delta.new_facts.filter(f => typeof f === 'string' && flatten(f).length > MAX_FACT_CHARS).length : 0), 0);
    if (tooLong) {
      factsCut += tooLong;
      onProgress('warn', `${pagePath}: ${tooLong} fact${tooLong === 1 ? ' was' : 's were'} longer than ${MAX_FACT_CHARS} characters and ${tooLong === 1 ? 'was' : 'were'} cut. The page says where.`);
    }
    const { unifiedFacts, conflicts } = await mergeFactsForPage(
      existingFacts, newContributions,
      { shortenId, whoSaid: (text) => whoSaid(pagePath, text) }
    );
    totalConflicts += conflicts;
    if (conflicts > 0) conflictPages.push(pagePath);
    if (unifiedFacts.length > FACTS_PER_PAGE_SOFT_CAP) {
      // Deliberately warn-not-evict: silently dropping a contributor's fact
      // would violate the conservation invariant. The admin should split or
      // curate the page before it approaches the backend's 1 MB file cap.
      onProgress('warn', `${pagePath}: ${unifiedFacts.length} accumulated facts (soft cap ${FACTS_PER_PAGE_SOFT_CAP}) — consider splitting this page; very large pages will eventually hit the storage backend's 1 MB file limit.`);
    }

    // Merge links (Rule 2). Link slugs render inside [[...]] — validate the
    // shape so a crafted slug can't break out of the wikilink (v3.0.3).
    const linkContribs = entries.map(({ delta }) => ({
      addedLinks: Array.isArray(delta.new_links) ? delta.new_links.filter(isSafeLinkSlug) : [],
      removedLinks: Array.isArray(delta.removed_links) ? delta.removed_links.filter(isSafeLinkSlug) : [],
    }));
    const mergedLinks = mergeLinksForPage(existingLinks, linkContribs);

    // Build Provenance (Rule 4)
    const allContributors = [
      ...existingContributors.map(id => id),         // already-short ids if from existing page
      ...entries.map(e => e.contributorId),          // full UUIDs from this cycle
    ];
    const provenanceSection = buildProvenanceSection(allContributors, nowIso, shortenId);

    // Compose final page
    const finalContent = composeCollectivePage({
      title, type,
      keyFacts: unifiedFacts,
      relatedLinks: mergedLinks,
      provenanceSection,
      lastSynthesizedIso: nowIso,
    });

    // Write back to collective storage
    try {
      await adapter.writePage(connection.shared_domain, pagePath, finalContent);
      pagesWritten++;
      writtenPaths.push(pagePath);
    } catch (err) {
      pagesFailed++;
      failedPages.add(pagePath);
      console.error(`[sharedbrain-synthesis] writePage failed for "${pagePath}": ${err.message}`);
      onProgress('warn', `${pagePath}: write to shared storage failed — ${err.message}`);
    }

    } catch (err) {
      // Per-page guard (see comment at the top of the loop). Surface the
      // failure loudly but keep going — other pages must still synthesize.
      pagesFailed++;
      failedPages.add(pagePath);
      console.error(`[sharedbrain-synthesis] page "${pagePath}" failed to synthesize: ${err.message}`);
      onProgress('warn', `${pagePath}: skipped this cycle — ${err.message}`);
    }
  }

  // Rule 5 — rebuild index.md
  onProgress('info', 'Rebuilding the shared wiki index.md...');
  try {
    const idx = await rebuildIndex(
      adapter,
      connection.shared_domain,
      connection.shared_domain_display_name || connection.shared_domain,
      nowIso.slice(0, 10)
    );
    await adapter.writePage(connection.shared_domain, 'index.md', idx);
  } catch (err) {
    console.error(`[sharedbrain-synthesis] index rebuild failed: ${err.message}`);
  }

  // ── Update last-synthesis state (v3.0.3 processed-submission tracking) ──
  // A submission counts as processed ONLY if none of its target pages
  // failed this run. Failed pages leave their submissions unprocessed so
  // the facts are re-synthesized next run instead of being consumed by a
  // partial failure. Deltas with invalid paths contribute nothing, so they
  // don't block processing.
  const nowProcessed = contributions.filter(c =>
    !(Array.isArray(c.payload.deltas) ? c.payload.deltas : []).some(
      d => d && typeof d.path === 'string' && failedPages.has(d.path)
    )
  );

  // New watermark. Two rules, in order:
  //   1. Advance to the max clamped contributed_at across processed
  //      submissions (future-dated / unparseable stamps never advance it —
  //      M8 — they'd otherwise skip everyone else's honest contributions).
  //   2. INVARIANT — never advance so far that an UNPROCESSED submission
  //      falls out of the next listing window (watermark − SKEW_WINDOW):
  //      a failed submission must stay listable until it processes, even
  //      if much newer submissions processed fine this run.
  const nowProcessedSet = new Set(nowProcessed.map(c => c.submissionId));
  let newWatermarkMs = Number.isFinite(watermarkMs) ? watermarkMs : 0;
  const nowMs = nowDate.getTime();
  for (const c of nowProcessed) {
    const t = Date.parse(c.payload.contributed_at);
    if (Number.isFinite(t)) newWatermarkMs = Math.max(newWatermarkMs, Math.min(t, nowMs));
  }
  for (const c of contributions) {
    if (nowProcessedSet.has(c.submissionId)) continue;
    const t = Date.parse(c.payload.contributed_at);
    if (Number.isFinite(t)) {
      // Keep this unprocessed submission inside the window with a 1-minute
      // safety margin. (Unparseable stamps are always re-listed by the
      // adapters, so they can't be lost to the window.)
      newWatermarkMs = Math.min(newWatermarkMs, Math.min(t, nowMs) + SKEW_WINDOW_MS - 60_000);
    }
  }

  // processed_ids: (previous ∩ still-listed) ∪ newly processed ∪ foreign.
  // Anything no longer returned by the window-filtered listing is either
  // older than the window (excluded by the since-filter forever) or deleted
  // — safe to drop, which keeps the set bounded to one skew-window.
  const listedIds = new Set(listed.map(c => c.submissionId));
  // De-duplicated and BOUNDED (v3.43.0). The set-intersection above keeps this
  // to roughly one skew-window's worth of ids in normal operation, but that is
  // a property of the ADAPTER's listing, not of this code: `foreignIds` is
  // appended unconditionally every run and never intersected with anything, so
  // a cohort whose repo accumulates contributions for other shared domains
  // grows this array without limit — and it is written into
  // state.last-synthesis, which every contributor downloads on every pull, and
  // which a GitHub backend refuses outright past 1 MB. Newest-wins on
  // overflow: the oldest ids are the ones the since-window has already
  // excluded, so dropping them cannot resurrect a contribution.
  const newProcessedIds = [...new Set([
    ...[...processedIds].filter(id => listedIds.has(id)),
    ...nowProcessed.map(c => c.submissionId),
    ...foreignIds,
  ])].slice(-MAX_PROCESSED_IDS);

  try {
    const runNumber = (prevState && typeof prevState.run_number === 'number') ? prevState.run_number + 1 : 1;
    await adapter.writeMeta('state.last-synthesis', {
      at: nowIso, // kept for display + back-compat with older readers
      // null = nothing fully processed yet → next run lists everything.
      // (Readers check for the KEY's presence, so null never falls back to `at`.)
      watermark: newWatermarkMs > 0 ? new Date(newWatermarkMs).toISOString() : null,
      processed_ids: newProcessedIds,
      run_number: runNumber,
      pages_written: pagesWritten,
      pages_failed: pagesFailed,
      conflicts: totalConflicts,
      processed_contributions: nowProcessed.length,
    });
  } catch (err) {
    console.error(`[sharedbrain-synthesis] failed to write last-synthesis meta: ${err.message}`);
  }

  // Update connection state (last_synthesis_at for visibility in UI later)
  patchFn(connection.id, { last_synthesis_at: nowIso });

  const conflictPagesText = conflictPages.length > 0
    ? ` in ${conflictPages.slice(0, 5).join(', ')}${conflictPages.length > 5 ? ` (+${conflictPages.length - 5} more)` : ''}`
    : '';
  const summary = `Synthesis complete: ${pagesWritten} page${pagesWritten !== 1 ? 's' : ''} written from ${contributions.length} contribution${contributions.length !== 1 ? 's' : ''}` +
    (totalConflicts > 0 ? `, ${totalConflicts} disagreement${totalConflicts !== 1 ? 's' : ''} shown with who said each${conflictPagesText}` : '') +
    (pagesFailed > 0 ? `, ${pagesFailed} page${pagesFailed !== 1 ? 's' : ''} failed (see warnings)` : '');
  onProgress('done', summary, {
    processed_contributions: contributions.length,
    pages_written: pagesWritten,
    pages_failed: pagesFailed,
    conflicts: totalConflicts,
    conflict_pages: conflictPages,
    facts_cut: factsCut,
  });

  return {
    ok: true,
    processed_contributions: contributions.length,
    pages_written: pagesWritten,
    pages_failed: pagesFailed,
    conflicts: totalConflicts,
    // v3.0.4 (M17): which pages carry ⚠️ CONFLICTING SOURCES markers this
    // run — additive, so the UI can point the admin at the affected pages.
    conflict_pages: conflictPages,
    facts_cut: factsCut,
  };
}

// Exposed for testing
export const __testing = {
  CONFLICT_MARKER,
  JACCARD_INDEPENDENT_THRESHOLD,
  SKEW_WINDOW_MS,
  FACTS_PER_PAGE_SOFT_CAP,
  defaultShortenId,
  parseConflictBlock,
  rebuildIndex,
  MAX_PROCESSED_IDS,
  SAFE_DELTA_PATH_RE,
};
