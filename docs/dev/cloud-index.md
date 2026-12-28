# The cloud index (Claude & ChatGPT, v4.21.0)

Read this before you change `src/brain/cloud-index.js` (builds the index), `src/brain/cloud-index-read.js`
(reads it, and is what the Worker runs) or anything they call in `mcp/`.

## What it is

Claude and ChatGPT on a phone reach a small server (a Cloudflare Worker) on the person's own free
Cloudflare account. A free Worker gets **10 ms of CPU and 50 subrequests per call**, so it cannot read
the brain the way the local MCP does (every page, every call). The desktop app therefore builds a set of
small JSON files in advance, the **cloud index**, and the Worker answers each read tool from a few of them.

- **Pure.** `buildCloudIndex({ domains, asOf, previous })` reads the knowledge folder (`getDomainsDir()`)
  and returns `{ files: Map<path, text>, manifest, leftOut, problems, reused }`. No network, no git, no
  write. Publishing the files (the hidden branch `curator-cloud`) is a separate step.
- **Only what the person ticked.** A domain goes in only if it was ticked, is a real domain (has
  `CLAUDE.md`) and is not a Shared Brain copy (`shared-*`, or `readonly: true` in its `CLAUDE.md`). Each
  domain left out is returned in `leftOut` with its reason. Unticked domains leave no page, no project
  and no name in the files.
- **Only wiki markdown.** Every wiki read passes `cloudReadable(rel)`: `<domain>/wiki/…/*.md` with no
  part starting with a dot. That is narrower than Backup's credential rule (`isCredentialPath`): every
  credential-shaped name is either not markdown or has a dotted part, so none can pass. The suite checks
  Backup's rule against the gate as the oracle (456 paths). raw/, conversations/ and the foundations'
  text never go in. A page that contains a secret-looking string is a page like any other.
- **The same answers as the computer.** The wiki is read through the MCP's own adapter and graph, and
  every precomputed answer is the local tool's own reply (the handlers are called, not rewritten). Search
  is `mcp/search-score.js`'s ranking over postings built from its own `tokens()`; the reader adds the same
  floats in the same order, so scores are equal bit for bit.

## Differences from the local tools (on purpose, and only these)

| Field | Local | Cloud index | Why |
|---|---|---|---|
| `list_domains.domains_path` | the folder's path | absent | a path on this computer |
| `list_domains.domains`, `search_cross_domain.domains_searched` | every domain, mirrors too | ticked domains only | what the person shared |
| `machineIsThisMachine`, `machineIsThisHost` | true on the computer that saved | false | the phone is not that computer |
| `ageSeconds`, `writtenAgeSeconds` | to the reading's clock | to `asOf`, from `lastWriteAt` / `writtenAt` beside them | the same bytes from the same folder; the Worker may recount them to its own clock |
| `list_projects` with no domain | every domain | ticked domains; `total`, `truncated`, `report` recomputed in the handler's own words when a row was left out | |

## Format 3

Format 1 numbered pages by their place in the graph; format 2 (WP2) keeps page IDs between builds.
Format 3 (CPUFIX, 2026-12-20) cuts what a search parses: on a 6,600-page demo brain a cross-domain
search parsed ~880 KB in format 2 and ~300 KB in format 3, and the Worker made an
`Intl.DateTimeFormat` (~9 ms in a fresh isolate) for its footer. Format 3 adds `pos.json`, `s/NNNN.json`,
`b/NNNNN.json` and `manifest.asOfWords`, and makes shards 4 KB. A Worker refuses a format-2 index
("back up again"); a format-2 Worker refuses format 3 ("press Update"); `WORKER_CONTRACT.version` is 6 (4 added the Claude & ChatGPT words and the as-of line inside search and fetch; 5 added front-door rate limiting, no 15-minute lock, age in words, and figure lookup; 6 in v4.25.0 added kept saves and `/admin/saves/*`).

Compact JSON, keys in code-unit order; `<d>` a domain, `<p>` a project.

| Path | Holds | Read by |
|---|---|---|
| `manifest.json` | `format`, `curator`, `asOf`, `asOfWords` (`{asOf, byZone}`: the footer words for UTC and the publishing computer's zone), `source` (`{commit, computer}`: the backup it was built from, when the publisher gives it), `list_domains` (the answer), `from_apps?` (slugs of cloud-started brains whose answers the server labels, v4.25.0), `domains[]` (`slug, nodes, ids, pages, types, tags, shards, chunks, index{view-type: {of, zero}}, wikiHash`), `projects[]` (`domain, project, scopes`), `limits`, `cloud?` (v4.25.0: `{v, server, time, commit, through, sha?, brains, handoffs}`, published while recording is on or `.curator/cloud-saves/` exists) | every call |
| `d/<d>/slugs.json` | `{ ids: [slug or null, …], order: [id, …] }`: a page's ID (what postings refer to) is its place in `ids` (`null` a free ID); `order` lists the IDs in the graph's order | the publisher (stable IDs); not the Worker |
| `d/<d>/pos.json` | `{ pos: [place or null, …] }`: each ID's place in the graph's order (search breaks ties by it) | search |
| `d/<d>/s/NNNN.json` | `{ ids: [slug or null, …] }`: the slugs of IDs `NNNN*64 …` (`IDS_PER_FILE`) | search (one per hit) |
| `d/<d>/b/NNNNN.json` | search cards, numbered as the chunks: `{ slug: [path, type, tags, outgoing_count, backlink_count, body] }` (bodies are also in the chunks: +~33 % index bytes, half the bytes a search reads) | search (one per hit) |
| `d/<d>/pages.json` | `get_index` view "pages"'s rows (`graph.pages`) | `get_index` with `slugs` (not yet answered) |
| `d/<d>/t/NNNN.json` | `{ w: { word: [[page, tf, …], [slug pages], [tag pages]] }, n: { nameKey: [pages] } }`; a word is in shard `hash32(first 4 letters) % shards`, so a prefix ("encrypt" → "encryption") is read from the same shard | search |
| `d/<d>/c/NNNNN.json` | `{ slug: { node, body, backlinks, summary? } }`: `node` is `get_node`'s answer without `body`; `backlinks` is `get_backlinks`' list; `summary` is `{head}` (the file before the body) or `{whole}`; a page is in chunk `hash32(slug) % chunks`; empty chunks are not written | `get_node`, `get_backlinks`, `get_summary`, search excerpts |
| `d/<d>/i/<view>-<type\|all>-<page>.json` | `get_index` replies; page 0 is the reply without `page` when it differs from page 1 (a small index is plain markdown) | `get_index` |
| `d/<d>/a/tags.json`, `overview.json` | `get_tags`, `get_graph_overview` with default arguments | those tools |
| `p/list-projects.json` | `{ all, domains: { <d>: answer } }` | `list_projects` |
| `p/<d>/<p>/context-<key>.json` | `[page 1, page 2, …]` of `get_project_context` at include "index" (`key` = `latest` or `s-<scope>`) | `get_project_context` |
| `p/<d>/<p>/state-<key>.json` | `get_working_state` (`key` = `list` without a scope, `latest` for scope 'latest', or `s-<scope>`: the first two are different answers) | `get_working_state` |

`hash32` is FNV-1a over UTF-16 code units. Readers look keys up with `hasOwnProperty` (a word such as
"constructor" is a key like any other).

## Limits

- A `get_index` reply ≤ 60 KB (`INDEX_PAGE_BYTES`; one over-long row is kept whole).
- A body chunk aims at 4 KB (`CHUNK_TARGET_BYTES`, about one page) and holds whole pages; a big page is a
  chunk of its own size. A wiki page is never cut.
- A term shard aims at 4 KB (`SHARD_TARGET_BYTES`, 24 KB before format 3: only 10-20 % of a 24 KB shard was the query's words); a word on every page makes its shard larger.
- A project context page ≤ 80 KB (`CONTEXT_PAGE_BYTES`).
- `slugs.json` grows by about 25 bytes a page, `pages.json` by about 150.

## Deterministic and incremental

The same folder and the same `asOf` give the same bytes (the suite builds twice, and once with the clock
moved 5 hours). Nothing reads the clock. The graph's page order is the folder listing's, as it is for the
local tools (it breaks ties in search). Each domain's wiki part carries `wikiHash` (every page's path and
text, the format and the app version); pass the previous build as `previous` and an unchanged domain is
copied. The project answers are always rebuilt: they are small and depend on every domain.

**Stable IDs (format 2).** With `previous`, a rebuilt domain keeps every page's ID; a new page takes a free
ID or the next one; a removed page frees its ID; more than a quarter free (and over 16) and the domain is
numbered afresh (`assignIds`). Shard and chunk counts are powers of two kept until the size passes twice,
or falls under a quarter of, what they were made for (`stableCount`), so a page more moves no other page to
another chunk. Adding a page then rewrites the shards of its own words, the chunks of the pages it links,
`slugs.json`, `pages.json`, the `get_index` replies, tags and overview. Without `previous` the IDs are the
graph order and two builds are the same bytes; with it the bytes depend on the previous build, the answers
do not (`test-cloud-index.js` §3 compares every search and `get_node` with a fresh build).

**Publishing** (`cloud-publish.js`, WP2): after a Backup push, only when Claude & ChatGPT is set up on this
computer, as one commit on the branch `curator-cloud` of the Backup repository (force-push with a lease).
Its parent is the last published commit, because git sends only what the PARENT lacks (a parentless commit
sent the whole 8.9 MB index for a one-page edit); the chain is cut after 30 publishes or 7 days, so the
branch keeps a bounded history. An unchanged domain is reused by git blob id, never read back. While recording is on or `.curator/cloud-saves/` exists (v4.25.0), the publish also fetches `refs/heads/main` into `refs/curator-cloud/proof` to build `manifest.cloud` (`cloud-manifest.js` `cloudPart`: `through`, `sha`, open/closed cloud brains, and `handoffProjects()`), refusing (`settings-unreadable`, `brains-unreadable`) rather than publishing an incomplete list. Creating the server (`POST /api/cloud/deploy`) sends the first index as its last step (`sendIndex`), so the server can answer before the next backup.

## Measured (2026-12-20, synthetic 3,500-page domain, 8.1 MB of pages, Node 22, the maintainer's Mac)

| | |
|---|---|
| Build | 1.4 to 2.0 s; with nothing changed (`previous`) 0.22 to 0.35 s (the pages are still read and hashed) |
| Memory while building | about +200 MB, released after (the MCP graph holds every body; see the report) |
| Index | 2,656 files, 24.1 MB (about 3 times the pages): chunks 16.0 MB, shards 7.1 MB, get_index 1.5 MB |
| Largest file | `pages.json` 517 KB (read only for `get_index` with `slugs`); largest shard 67 KB, chunk 36 KB, get_index reply 61 KB |
| A search | 3 to 17 files, 35 to 365 KB; reader CPU 0.1 to 3.4 ms warm (mean of 30 runs per query, JSON parse included), first run up to 6.6 ms |
| `get_node` / `get_project_context` | 2 files, under 0.2 ms / 1 file |
| Parity | `search_wiki` on 20 queries over the 3,500 pages: 0 differences |

The Worker's own CPU (workerd, cold isolates) is measured live by work package 8; these figures are Node's.

## Tests

`scripts/test-cloud-index.js` (offline): parity with every local read tool it covers, determinism,
incremental reuse, unticked domains, Shared Brain copies and credential files absent, sizes.
