# My Curator — Private MCP Bridge

> **Version 2.3.0+** · Local-only · macOS tested

**My Curator** is your private bridge between the Curator wiki and any MCP-compatible client. It lets a frontier model do deep research against your local brain without uploading anything to the cloud.

> **This bridge is deliberately vendor-neutral.** It is a **stdio JSON-RPC server** — an ordinary local program that speaks the Model Context Protocol over standard input and output. Any client that can spawn a local process and speak MCP can drive it: Claude Desktop, Claude Code, Cursor, and other MCP-capable agents. It is **not an integration with one assistant**, and it **does not require The Curator's web app to be running** — it reads your markdown files directly. The one real limit is the transport, not the vendor: a browser-only assistant that cannot spawn a local program cannot reach it. **ChatGPT's web app is the case people ask about most — it cannot run a local server, so it cannot connect to this bridge.** That is a statement about where the program runs, not about the model: the page is in a browser tab and the MCP server is a process on your Mac, and nothing in the tab can start it. Setup below is written for Claude Desktop because that is the most common case; the snippet is the same everywhere, only the file you paste it into changes.

This is a *personal* MCP: it reads only your local wiki folder, nothing more, and no one else can connect to it. Think of it as an extra window into the same knowledge that Obsidian renders as a graph — except the reader is a frontier LLM.

---

## Why this matters (the elevator pitch)

For most second-brain users, the loop is: add → admire the Obsidian graph → use the app's own Ask view for everyday lookups. That's already useful. But the graph is something you *look at*. The synapses — the actual connections between thousands of knowledge pages accumulated over years — are mostly invisible to you while you're inside the graph.

My Curator changes that. From the moment you connect Claude Desktop (with **Opus** or **Sonnet**) to your wiki via MCP, your brain is **a prompt away** for a frontier model. Not as raw text. As a **graph** — with topology, tags, and bidirectional backlinks all exposed as first-class structured data.

This is what unlocks deep research:

- *"What ideas in my AI domain have I never explicitly connected to my business strategy domain?"* → the model traverses both graphs and surfaces the intersections.
- *"For my white paper on organisational resilience, pull every entity tagged `crisis-response` across all domains and build a citation skeleton."* → graph search + tag query + multi-page combine in one turn.
- *"Across my last six months of journal entries, identify recurring patterns I haven't named yet — citing the entries each pattern shows up in."* → the model finds patterns *you* missed, with sources.

Most "AI for personal knowledge" tools are RAG wrappers — they re-derive answers from raw files at query time and forget afterwards. Nothing compounds. Nothing traverses. My Curator inverts that: add builds a **persistent, graph-shaped** structure during writing, and MCP exposes that graph at read time so a frontier model can reason against it like an analyst querying a database.

That's the difference between *"I have a folder of notes"* and *"I have a queryable, compounding extension of my own thinking that any frontier model can reason against on demand."* Everything stays on your computer.

---

## What it does

My Curator exposes **twenty-four tools** to whichever client you connect — fourteen read tools that explore your knowledge graph, your own prior working state, and (v3.59.0+) a project's canonical foundations, and ten health/authoring tools (v2.5.2+) that let Claude maintain and *update* the wiki and your working state on your behalf. Seven of those ten actually change anything on disk (`compile_to_wiki`, `fix_wiki_issue`, `dismiss_wiki_issue`, `undismiss_wiki_issue`, `save_working_state`, `save_project_brief`, `save_foundation`); the other three only scan and report. Counted the other way round — by what a tool *does* rather than which block it sits in — that is **seventeen that read and seven that write**.

### Read tools (since v2.3.0)

| Tool | Purpose |
|---|---|
| `list_domains` | Show available knowledge domains |
| `get_index` | Browse a domain's page catalog — `index.md` (default) or, with `view: "pages"`, a list built from the files on disk; filter by `type`, check candidate links with `slugs`, and large wikis arrive in pages (see [Reading a large wiki's catalog](#reading-a-large-wikis-catalog-v3830)) |
| `get_graph_overview` | Compact topology snapshot: stats, top hubs, pages nothing links to, top tags |
| `get_tags` | Tag inventory (top 50 by default; filter for specifics) |
| `search_wiki` | Ranked search enriched with tags + link counts |
| `search_cross_domain` | Search across every domain at once |
| `get_node` | Fetch a page with frontmatter, outgoing links, backlinks |
| `get_connected_nodes` | Multi-hop graph traversal |
| `get_backlinks` | Find every page that links TO a given page |
| `get_summary` | Pull a source summary page |
| `get_raw_source` | Retrieve the *original* document a summary was built from — extracted text, never binary (v3.5.0) |
| `list_projects` | List the projects you have working state for, across every domain or inside one: newest work-stream, how long ago, which tool, whether it has a brief (v3.48.0) |
| `get_working_state` | Resume a previous session's handoff — brief, decisions, next steps, journal — possibly left by a different tool, model, or computer. Takes a project name, and `scope: "latest"` for its most recent work-stream |
| `get_project_context` | The session-start bootstrap (v3.59.0) — the brief, the latest handoff, AND the project's foundations, in one call. Prefer this over `get_working_state` at the start of a session. Since v3.62.0 it returns the **index of every document, always**, and the **text** of the ones you marked *read first*; everything else is an index row Claude opens **by name** with `slugs`. Some of what it returns may be a **skeleton** — a document seeded with prompts rather than facts, e.g. from the [start-a-project flow](user-guide.md#start-a-project) — and the tool says so per document, so Claude reads those as questions you want answered rather than as settled fact. **As of v3.69.0**, a project may mix documents written here, copied in, and copied from several folders or GitHub repositories; `foundations.sources` then names each read-only copy source and each document's `source.group` says which one it came from — carried only when a project actually mixes kept and copied documents, or read-only copies from two or more sources, so an unmixed project's response stays byte-identical to v3.68.0's |

**Both tools also report `knowledgeDomains` and `knowledgeDomainsDefaulted` (v3.65.0)** — which
wikis this project's *knowledge* lives in, and whether that list is your own choice or the fallback
to the project's own containing domain. It's how Claude knows where to `search_wiki` /
`search_cross_domain` for a project whose knowledge lives somewhere other than its own domain.
**Neither tool writes it** — choosing a project's knowledge domains is your decision, made in the
app only.

**`get_project_context` honours your reading budget (v3.67.0), now a 7-step token ladder
(v3.70.0).** Its default `max_bytes` is now **your reading budget** — set on the Projects page (Pro's **Budget** tab; step ④ of the Context page before v4.3.0), as
Index only (0) · Lean (≈8.2k tokens / 32 KB) · Standard (≈16.4k / 64 KB) · Deep (≈32.8k / 128 KB) ·
Large (≈65.5k / 256 KB) · Extra large (≈131k / 512 KB) · Max (≈205k / 800 KB), each figure bytes ÷ 4 as
the app shows it since v3.76.0 — or 120 KB when you have not
set one. `max_bytes` still moves in bytes on the wire; the ladder is a token name over the same
bytes value, and `CONTEXT_MAX_BYTES_CAP` is now 800 KB (was 200 KB). A project holding an older
120 KB or 200 KB budget is untouched and reads as a custom value nearest one of the presets. The
reply's `foundations.budget.source` names whose budget applied: `owner` (yours), `default` (nobody
has set one) or `caller` (you passed `max_bytes` explicitly, which always wins). `foundations.planned`
is `true` once you have set a budget; `foundations.hiddenCount` counts documents kept **not at
start** — copied, but not even listed in the index at session start (see
[working-state.md](working-state.md#the-reading-plan-read-first-documents-and-fetch-by-name)).
**Do not pass `max_bytes` at session start** unless you want to override the owner's own choice —
the default is already correct. `get_working_state`'s own `foundations` summary carries
`readingBudgetBytes`, `readingBudgetDefaulted` and `hiddenCount` too, whenever the project has
documents or a budget.

**A large bootstrap arrives in PAGES (v3.70.0), and this is the part that matters most for an
agent driving this tool.** Claude Code — and likely other harnesses — shows an MCP reply of at most
≈25,000 tokens by default and silently **saves anything larger to a file**, handing the model a
file reference instead of the text; a budget that "fit" the old 120–800 KB ceiling could
previously spill out of the window this way without any warning. `get_project_context` now bounds
**each whole reply** at ≈80 KB (≈20k tokens), whole documents only, in reading order. Page 1 always
carries the brief, the handoff, the journal and the full document index; a reply that is not the
last one carries `foundations.continuation: {page, of, remaining, slugs}`, and the `report` field
spells out the next call in words. **Call `get_project_context` again with the same arguments plus
`page: <n>` and keep calling until there is no `continuation` left — read every page before you
start work.** Do not pass `page`'s `seen` back as `seen_hashes` between pages; record page 1's
`seen` as `foundations_read` on your next `save_working_state`. A single document larger than one
page arrives alone on its own page, still bounded by the 300 KB per-reply guard
(`RESPONSE_BUDGET_BYTES`, itself under the general 400 KB MCP cap) — one over that guard is listed
in the index, not sent. A reply that already fits in one page is returned exactly as before
v3.70.0, byte-identical.

**Brief authority is the same verdict everywhere (v3.66.0).** `get_project_context`,
`get_working_state`, the `my-curator context` CLI Markdown and every session-start hook now carry
one shared classification of the brief's authority — `owner`, `commissioned`, `mirror`,
`suspect` or `unverified` — computed by the same function Ask uses, never assumed by whichever
surface is rendering it. A brief sitting in a read-only Shared Brain read-only copy is always presented as
untrusted recorded data, never as the owner's own standing instructions, on every one of those
surfaces alike.


### Reading a large wiki's catalog (v3.83.0)

`get_index` used to hand back `index.md` as one block of text. On a big wiki that is hundreds of kilobytes — more than a client will put in front of the model — and the file itself could be missing most of the wiki's pages. Since v3.83.0 the same tool (no new tool; the count is unchanged) reads a wiki of any size:

| You ask for | You get |
|---|---|
| `get_index(domain)` | `index.md`. A small index comes back as plain markdown, exactly as in every earlier version. A large one arrives in **pages** of at most about 20,000 tokens each, with a `continuation` telling the agent which `page` to ask for next — the agent should read them all before relying on the list. |
| `view: "pages"` | A compact list built from **the files on disk**: slug, type, title and, where the page records them, `created`, `date` and `source`. Complete even when `index.md` has fallen behind, and it lists both pages when a summary and a concept share a slug. |
| `type: "entity"`, `"concept"` or `"summary"` | Only that kind of page, in either view. `type: "summary"` is the list of the domain's sources. |
| `view: "pages"` with `slugs: [...]` (1 to 200) | An existence check: the pages that exist, plus `not_found` with up to three `near` slugs that differ only by case, hyphens or a plural. This is how an agent grounds its `[[wikilinks]]` on a large wiki without paging through everything. |

Two things to know. **`created` and `date` are when The Curator added the source**, not when it was written or published — for an authoring date, the agent should read the summary or its source. And if `index.md` is behind the files, `scan_wiki_health` reports it as **`indexDrift`**: that one is **app-only** — it is counted separately, `fix_wiki_issue` refuses it, and the fix is the **Rebuild index** button in the app's Health ([user guide § 17](user-guide.md#index-gaps-and-rebuild-index-v3830)). Until then `view: "pages"` is the complete listing.

### Write tools (v2.5.2+)

| Tool | Purpose |
|---|---|
| `compile_to_wiki` | Save a research session, brainstorm, or set of findings as permanent wiki pages |
| `scan_wiki_health` | Find structural issues — broken links, pages nothing links to, duplicate entities, missing backlinks |
| `fix_wiki_issue` | Apply one Health repair (auto-fix safe ones, confirm destructive ones) |
| `scan_semantic_duplicates` | Opt-in, cost-gated AI scan that finds same-concept-different-slug pages |
| `get_health_dismissed` | List previously-skipped Health issues |
| `dismiss_wiki_issue` | Permanently silence an issue so it stops surfacing on future scans |
| `undismiss_wiki_issue` | Restore a dismissed issue |
| `save_working_state` | Write this session's handoff (Track 7) so the next session — possibly a different tool, model, or computer — can resume cold. An optional `repo_root` (absolute path of a checkout with a `.curator-project` marker) refreshes the documents this project read-only copies from that checkout — a folder source inside it, or, **as of v3.69.0**, a GitHub source whose origin it is — advisory, and skipped with a reason otherwise; a GitHub source stays a GitHub source, `repo_root` never turns it back into a folder read-only copy |
| `save_project_brief` | Replace a project's brief, and create the project if you ask it to. **Only on your explicit instruction** — nothing writes a brief as a by-product of a session, and the file records that an agent wrote it, at your request (v3.48.0) |
| `save_foundation` | Write or replace one foundation (v3.59.0) — architecture, decisions, conventions, roadmap, or anything else you name. **Only on your explicit instruction**, exactly like `save_project_brief`: the call is refused outright without `commissioned_by_owner: true`. This is also how a skeleton gets filled in — Claude answers the prompts under its headings only when you have asked it to, never on its own initiative. An optional `read_first` (v3.62.0) marks or unmarks the document as one every session must be handed; **omitting it leaves your choice alone**, so an ordinary save never quietly changes your reading plan. **As of v3.69.0** it is refused only for a document **copied** from a folder or a GitHub repository (its index row has `source.kind: "repo"`, reason `ownership-mismatch`, with `mirrored` naming the source) — it can create a **new** document, under a new slug, in any project, including one that read-only copies; a slug already taken by a copied document is refused, so Claude chooses another |

The key idea: a frontier model doesn't just *read* your wiki — it can *traverse* it AND *grow* it. Hubs, clusters, tags, and bidirectional links are exposed as first-class structured data, so the model can reason about your knowledge as a graph; and the write tools mean a research session in Claude Desktop can end with the conclusions saved permanently — no need to switch to The Curator app to commit them.

### Write tools on Shared Brain read-only copies (`v3.0.0-beta+`)

When you join a Shared Brain (see [`docs/shared-brain.md`](shared-brain.md)), the shared wiki appears on your computer as a `shared-<slug>` domain. **The mutating tools — `compile_to_wiki`, `fix_wiki_issue`, `dismiss_wiki_issue`, `undismiss_wiki_issue`, `save_working_state`, `save_project_brief`, `save_foundation` — refuse on these read-only copies** with a clear steer:

> *"Domain 'shared-cohort' is a read-only Shared Brain read-only copy. Direct writes here would not propagate to other members and would be overwritten on the next pull. To contribute, call this tool on your personal opted-in domain (e.g. 'work-ai'), then press "Send" on that Shared Brain's page, from the Team’s brain view."*

> That refusal message is quoted verbatim from `mcp/util.js`, signpost included. It is **model-read**, so the last few words are load-bearing: a stale location does not merely misinform a reader, it sends an agent — and through it you — to a screen that cannot do the thing. Sending moved out of Backup at the v3.9.0 cutover, onto a domain's **Shared Brain** section at v3.64.0, and with the three brains to **Team's brain** on the rail, where each Shared Brain has its own page with **Send**, **Get updates** and (for an admin) **Combine**.

Read tools (`get_node`, `search_wiki`, `get_index`, etc.) work normally on read-only copy domains — Claude can freely research across them. So do the three read-only members of the health/authoring group (`scan_wiki_health`, `scan_semantic_duplicates`, `get_health_dismissed`): scanning a read-only copy to answer *"is the shared wiki healthy?"* is supported, and it is only *applying* a fix that is refused. The MCP skill at `skills/my-curator/SKILL.md` documents this in §3.1.

### Write tools while the Curator app is running an add (`v3.0.1-beta.8+`)

When the Curator desktop app has an add, compile, or bulk-Health-fix mid-flight on a domain, `compile_to_wiki` and `fix_wiki_issue` refuse with a clear message and `conflict: 'file_lock'`. Coordination is via a tiny lock file at `<domain>/.write-lock` (JSON containing the PID + start time + operation name), which the Curator app and the MCP server both check. If the lock seems stuck for more than 30 minutes (the auto-clear TTL on stale locks), check whether the Curator app is actually running an add — and if not, you can manually delete `<domains>/<domain>/.write-lock` to recover. The lock auto-clears on the next acquire attempt if the holder's PID is dead.

Read tools are unaffected — Claude can keep searching and exploring even while an add is running.

## How it scales

MCP tool responses feed into the model's context window as tokens — so the practical limit isn't just the 1 MB MCP cap, it's also the model's context. My Curator caps every tool response at **~400 KB (≈100 000 tokens)** so multi-turn conversations can sustain several tool calls without exhausting Opus's 200 000-token window.

- **`get_graph_overview`** returns a compact summary by default (≈4 KB at any scale): node/edge/tag counts, type breakdown, top 20 hubs, orphan sample, top 10 tags. Ask for `include_nodes: true` to enumerate every page, or `include_edges: true` for the full edge list — both are size-guarded: if the response would exceed the limit, it auto-trims heavy arrays and flags what was dropped.
- **`get_tags`** defaults to the top 50 tags with 50-page samples each. Use `filter` to zoom in on a single tag and `max_pages_per_tag: 0` for the full page list.
- **`get_connected_nodes`** caps at `max_nodes: 60` by default, ranked by hop distance then by degree. Max depth is 2. On hub entities the neighbourhood can be hundreds of pages — raise `max_nodes` explicitly if you need more.
- **`search_wiki`** and **`search_cross_domain`** are ranked, so `max_results` keeps responses small.

Practical guidance:

| Wiki size | Default behaviour |
|---|---|
| Up to ~100 source documents | Everything works without filters |
| 100–500 documents | Prefer `get_graph_overview` (compact), use `include_nodes: true` with `min_connections: 2` to focus on the meaningful graph |
| 500+ documents | Compact `get_graph_overview` still fits; use `get_connected_nodes` for neighborhoods instead of enumerating everything |

A frontier model can always get the full picture — it just has to ask in pieces. The hints returned in `_hints` fields guide the model toward the right follow-up calls.

---

## Setup (under 2 minutes)

**On a Mac (the Mac app, or a local install on macOS), and for Claude Desktop on Windows (new in v3.86.0), The Curator does the setup for you.** It
checks the tools it can find, shows you exactly what it would write, keeps a copy of your original
file, and changes nothing but its own `my-curator` entry.

> **Since v4.3.0, start from a project: Projects → open a project → + Connect an agent.** One flow,
> in the reader on the right: **1 · Pick the agent** → **2 · Connect it on this computer**
> (**Connect**, or **Update it for me** — the same install as **Install for me** below,
> with its preview, **Apply** and backup — where The Curator can write the entry; otherwise the
> setup text to paste, with **Copy the setup text**; and the two skills) → **3 · Point it at this
> project** (the agent instructions for the file it reads, its first save) → **Done**. The agent
> joins the project's list only when you go ahead. Every agent's state afterwards is on that project's **Agents** tab
> ([user guide §13e](user-guide.md#13e-connecting-an-agent-harness-in-the-app)). The steps below are the same
> install, from **Settings › Agents** (called *MCP server* until v4.6.0) with **Pro** on: that tab
> keeps the machine-wide view and opens with a notice — *"Connect agents from a project."* — whose
> **Connect an agent** button opens that flow. With Pro off, Settings › Agents shows one row per agent
> with **Fix** or **Connect** (both open the flow above) and **Test connection**.

1. Or open The Curator → **Settings** (rail footer) → **Agents**, turn **Pro** on, and read the **Agent harnesses** section: a **Next step** card when something needs doing, then one row per agent harness found on this computer.
2. Tick the apps you want (the ones that need it are already ticked) and click **Install for me**. A card reads **Check the change · nothing written yet** and shows, per file, *‹app› — ‹path›*, **Adds:** (or, for an update, **Changes the My Curator setup to:**) with the exact setup text, *Your other connections stay as they are: …*, and *Backup: ‹file name›*. An update that keeps settings from the old entry names them, never their values: *Also keeps what was added to the old setup: env, disabled.* (v4.1.2)
3. Click **Apply**. One result line per file stays on screen, for example *"✓ Cursor is set up. Quit Cursor completely and open it again to use My Curator. (⌘Q — closing the window is not enough)"*.
4. **Fully quit and reopen the app** (⌘Q on a Mac; on Windows right-click its icon by the clock → Quit). An agent harness reads its list of MCP servers only when it starts. Claude Desktop rewrites its own file, so quitting it first is the safest install.
5. Click **Check again** — the app's row should read **connected**; open it and press **Test connection** (*"Works — My Curator starts the way Claude Desktop starts it and answers with all 24 tools."*). Then, in Claude Desktop:

    > *Use `list_domains` to show my available knowledge domains, then use `get_graph_overview` on the most interesting one to see how everything is connected.*

**Which tools can be installed this way:**

| Computer | Install for me writes | Copy only |
|---|---|---|
| **Mac** | Claude Desktop, Cursor, Antigravity | Every other tool (Claude Code, Codex, Gemini CLI, opencode and the rest) |
| **Windows** | Claude Desktop, labelled **New on Windows — tell us if it works** | Every other tool |
| **Linux** | Nothing | Every tool |

A copy-only row says *"‹app› can't be set up automatically yet. Copy the setup text and paste it into ‹file›, inside "mcpServers"."* with a **Copy the setup text** button.

> **On Windows (new in v3.86.0 — please tell us if it works).** Claude Desktop keeps its settings
> file in one of several folders, shown as `%LOCALAPPDATA%\…` or `%APPDATA%\…`. The app writes only into
> the one that is really in use, and **refuses with a reason instead of guessing**; the row then
> reads **copy only**:
>
> | Reason on the row | What to do |
> |---|---|
> | Claude Desktop is running | **Quit Claude Desktop fully (system tray → Quit), then press Install for me** — on Windows the app refuses to write while it runs |
> | Settings file not found | Open Claude Desktop once, then press **Check again** |
> | More than one config file | **Copy** the entry into the one that Claude Desktop opens from Settings → Developer → Edit Config |
> | Location not verified yet, or the file may not be the one Claude Desktop reads (it is installed as a Windows app package) | **Copy** the entry in by hand |
> | Claude Desktop is moving its data (or its data folder could not be looked into) | Open it, wait a minute, press **Check again** |
> | File outside your user folder, or AppData not found | **Copy** the entry in by hand |
> | File read-only, or in use by another program | Clear the read-only flag, or quit Claude Desktop and try again; a leftover `.tmp-…` file beside it is safe to delete |
>
> The order on Windows: **quit Claude Desktop fully (system tray → Quit) → Install for me → reopen
> it → Check again.** Claude Desktop's **Code** tab reads the same file; the standalone Claude Code command-line
> tool does not, so copy the entry for it. **Reveal** appears on a Mac only. A file with a byte-order
> mark or Windows line endings is written back as it was (on a Mac too; such a file used to be refused).

### What each row can say

| Status | Meaning | Ticked for you? | Buttons |
|---|---|---|---|
| **connected** | The file names `my-curator` and the entry is the one this install would write | No | **Remove**; **Restore original** while a backup of the previous file is still valid, and only after an install or update (v4.1.2: not after a Remove or a Restore, where it used to put the Curator entry back) |
| **needs an update** | An entry exists but differs: it launches a missing file, names another knowledge folder, or is in some of Antigravity's files and not others | Yes | **Install for me** (updates it) |
| **can be added** | The tool is on this Mac but has no entry | Yes | **Install for me** |
| **can't read** | The file is corrupt, has comments, or is a symlink; the reason is shown on the row | No | **Copy**, **Reveal** |
| **copy only** | A tool The Curator does not write for, a computer it does not write on (Linux; on Windows, every tool but Claude Desktop), or a Windows Claude Desktop whose settings file it will not pick | No | **Copy** |

Tools not found on this Mac are folded under **Not found on this Mac (N)**, each with **Copy**. A row
can also carry **running** and *used 2 days ago* — labels only (the second comes from the local usage
log); neither changes a status or an offer.

### Copy it yourself

**Copy it myself** (beside **Install for me**) takes you to the tool rows. **Copy** puts one of two
things on the clipboard, and the line under the row says which:

- **Save as ‹file›** — the tool's file does not exist yet: copy the whole small file and save it under that name.
- **Paste into ‹file› inside "mcpServers"** — the file exists: copy only the `my-curator` entry and paste it inside that key, next to your other servers.

A tool whose file is not JSON (TOML or YAML) gets the snippet as that tool writes it, with an
**Add this to ‹file›** line. Then fully quit and reopen the tool.

### What it writes, and how to undo it

| | |
|---|---|
| **Writes** | Only the `my-curator` entry in the tool's own user-level file. Your other servers and every other setting stay as they are. It never touches instruction files, skills, hooks or project files |
| **Before writing** | The original is copied beside itself as `<file>.curator-backup-<UTC time>` (readable only by you), and the new content is checked to differ from the old in `my-curator` alone |
| **Refuses, and writes nothing** | When the file changed after the preview, is corrupt, has comments (JSONC), is a symlink, has a repeated key, or has numbers beyond 2^53 |
| **Undo** | **Remove** deletes only the `my-curator` entry. **Restore original** puts the backup back, but only while the file is still exactly what The Curator wrote; if it was edited since, it refuses and tells you to Remove instead |
| **Record** | Each install, update, remove and restore is logged in `.mcp-installs.json` in the app's data folder, on this computer only |

A rewrite saves the whole file with its existing indentation, so a compact one-line object can end
up spread over several lines. The values are identical, and the backup keeps the original bytes.

### The page, section by section (v3.90.0)

| Section | What you see |
|---|---|
| **Overview** | **CONNECTED** · **NEEDS ATTENTION** · **TOOLS WORKING** (*24 of 24* from the last test) · **LAST USED** (when an agent harness last used a tool; tests do not count) |
| **① Agent harnesses** | **Check again**; a **Next step · N to do** card only when something needs doing; one row per agent harness — one sentence, at most one button (**Test connection** or **Copy the setup text**), and a **Details** fold with each settings file that exists, **Remove** (red) and **Restore original** |
| **② Skills** | `my-curator` and `curator-continuity`: **Download ‹skill›.zip**, and each agent harness's copy — Claude's is uploaded to your account (**Customize → Skills**), Antigravity's is *up to date*, *out of date* or *not installed*, with **Show the folder**. Skills don't update on their own |
| **③ Connection test** | **Test connection**, **Test all 24 tools**, one result line (*"Works. …"* / *"Not working: …"*), **Details** (version, knowledge folder, how many are open right now), **Default domain for writes** |
| **④ Tool activity** | The last time an agent harness started My Curator, the five busiest tools this week, *N tools not used this week*, and **All 24 tools** |

The page writes nothing on its own: only **Install for me**, **Remove** and **Restore** change an
app's settings file, always after a preview and a backup. **Test connection** starts My Curator the
way the app's settings start it and writes nothing. It runs only The Curator's own bridge: since v4.1.2
an entry whose `node` is not the page this install runs on (a script or a copy merely named `node`) is
refused and never started, and a test that does not stop is ended after a few seconds. The screenshot below predates v3.85.0:

![Settings → MCP server (since v4.6.0 the Agents tab) on the demo workspace. Down the left, the icon rail — Ask, Domains and Context, with the theme toggle, Backup (a badge reading 15) and Settings at the foot. The main column reads CONFIGURATION over MCP server. (Screenshot predates v3.88.0.) Step 1, Connect a client: 'Works with any MCP client running local servers: Claude Desktop, Claude Code, Cursor.' over a recessed monitor reading CONFIGURED, CLIENT Claude Desktop, SERVER my-curator and DOMAINS /tmp/curator-demo-…/domains, then Re-run setup (filled), Run self-test, View config and Copy snippet. Step 2, Default domain for MCP writes, with a picker reading '— none (require an explicit domain) —' and a line on what leaving it unset means. Step 3, Tool map: 'What your agents used, and when — kept on this computer only.', a Test all 24 tools button, a monitor with LAST SESSION START 38 min ago and LAST SAVE 8 min ago, and BUSIEST · LAST 5 DAYS · AGENTS ONLY — get_project_context 8, save_working_state 7, search_wiki 7.](images/curator-mcp-bridge.png)

**An older connection is reported on the agent harness's own row (v3.88.0; v3.90.0 words: *"‹app› is still using the previous version of My Curator. Quit ‹app› completely and open it again."*).** When an agent harness still has a bridge process
open from before your last update, a warning line appears on that app's row, in its
own colour, naming the app that opened the MCP server and the exact quit step. It appears **only when the
tool list differs** (each bridge records its pid, version and a signature of its tool list). The same
tools on an older version get one quiet line, and a bridge from before v3.88.0 gets one soft line, never
a warning. The quit step is the app's own sentence (macOS: **⌘Q**, since closing the window is not
enough; quitting Claude Desktop also ends Claude Code sessions in its Code tab).

**A third monitor sits above [the tool map](user-guide.md#the-tool-map--what-your-agents-used)**,
headed **Bridge sessions**: its two lines are the headline readings the whole memory tier exists to
answer — *when did a session last start*, and *when did one last save* — and it re-counts each age
in place, once a second, with no page reload and no re-fetch, for as long as the block is on screen.

**If your `claude_desktop_config.json` already exists but contains a JSON syntax error**, the row reads
**can't read**, with the reason, and **Install for me** is not offered for it. That is deliberate: a
file that cannot be parsed cannot be merged into, and writing a new one would delete every other MCP
server you have configured. Fix the syntax error first, then press **Check again**. **Copy** remains
safe to paste by hand. The same goes for a file with comments (JSONC), which a rewrite would strip.

**What the self-test actually checks** (v3.6.1+): it spawns **exactly the command the snippet
prescribes** — in a source install, `mcp/server.js` with the same `--domains-path`; in the packaged
app, the launcher script with no arguments — so a wrong knowledge folder (Settings › Knowledge folder) can no longer
produce a green pass. Note what that deliberately does *not* do: it never reads the command Claude
Desktop has actually saved, and always computes a fresh one, so a bridge failure can never be
misattributed to a stale config file. It reports two things separately — whether the MCP server speaks MCP
(that is what pass/fail means), and what happened when it asked for your domains. A brand-new
install with no domains yet passes, and says so, rather than being reported as broken. It never
reads or validates `claude_desktop_config.json` — see Troubleshooting below.

**And what a green pass does not cover.** The self-test spawns a *new* bridge; it cannot see the
one your agent harness already has open. An agent harness keeps a bridge process alive until it is quit, so a
bridge started before an update carries on serving the tools it was launched with — on one computer one
had been running for two days across five updates, offering 22 tools while the files on disk offered 24.
Since v3.88.0 the reading compares the MCP server's recorded **tool-list signature** with the one on disk
(never file times), names the agent harness that opened it (its parent process), and warns only when they
differ. Nothing in The Curator can restart the app for you — the process belongs to it. `my-curator doctor`
reports the same reading in the terminal.

The reading is taken from the process table and is **read-only**. Where it cannot be taken at all, the
app says the reading was **not taken**, with the reason, rather than reporting that nothing is stale.

---

## The My Curator Claude skill — best results out of the box (v2.5.7+)

The MCP exposes 24 tools. Used naively, Claude works — but used *well*, Claude grounds every wikilink in your existing slugs, refuses speculative writes on fresh domains, three-tier-tracks Health fixes, and treats domains as siloed. Doing that consistently means typing detailed instructions into every conversation.

The **My Curator skill** packages that playbook into a single markdown file you install once. After install, every Claude conversation that touches the my-curator MCP automatically follows the rules — no detailed prompting needed.

> 📥 **Download:** [`skills/my-curator/SKILL.md`](../skills/my-curator/SKILL.md) and [`skills/my-curator/examples.md`](../skills/my-curator/examples.md) — both files from the GitHub repository.

### What the skill enforces

- **Reading** — uses `get_graph_overview` for orientation, `search_wiki` for keyword queries, `get_node` + `get_backlinks` for tracing, `get_connected_nodes` for neighborhood traversal, `search_cross_domain` for cross-domain combine.
- **Writing** — calls `get_index` BEFORE composing every summary. Grounds every `[[wikilink]]` in either an existing slug or one being created in the same call. Uses `broken_link_policy: 'refuse'` on fresh / mostly-empty domains. Inspects the response's `links` field after every write.
- **Maintenance** — three-tier model: auto-fix safe types, confirm review-only types, always-preview destructive (`semanticDupe`) merges. Persists `dismiss_wiki_issue` decisions across computers.
- **Quality rules** — no invented slugs, no duplicate pages, no folder prefixes in entity/concept wikilinks, no cross-domain links, no idempotency-violating re-compiles.

> **Using a host that isn't Claude?** The playbook itself is ordinary prose and works anywhere. A
> harness-neutral form is **generated** from this same file (never hand-copied, so the two can't
> drift and instruct two agents differently): see [`skills/README.md`](../skills/README.md), which
> lists where each host loads it from. In a host without a skills mechanism, you paste the body into
> whatever it loads at the start of a session. **Whether a host that *does* have one actually
> reaches for the skill is that host's behaviour, not Claude's** — measured, opencode loaded
> `curator-continuity` natively and ran it first in 4 of 4 runs, while Claude Code headless did not
> activate it at all. A second campaign on 2026-09-20, against a later build, did see it activate —
> 2 of 4, 1 of 4 and 3 of 4 runs across its three arms. Not reliably, but not never.

> **Note on paths:** this directory was called `claude-skills/` until recently and is now
> **`skills/`** — the old name asserted a Claude-only framework in the filesystem, which is not what
> this is. GitHub does **not** redirect a moved directory, so any bookmark or external link to the
> old path will 404 rather than forward. Update the path; the contents are unchanged.

### Install — Claude Code (recommended path)

If you use Claude Code, skills are first-class:

```bash
mkdir -p ~/.claude/skills/my-curator
curl -L https://raw.githubusercontent.com/talirezun/the-curator/main/skills/my-curator/SKILL.md \
  -o ~/.claude/skills/my-curator/SKILL.md
curl -L https://raw.githubusercontent.com/talirezun/the-curator/main/skills/my-curator/examples.md \
  -o ~/.claude/skills/my-curator/examples.md
```

The skill activates automatically on the trigger phrases described in its frontmatter (`description` field). Verify by asking Claude in a new session:

> *What skills are available?*

You should see `my-curator` in the list. Edits to the file take effect mid-session — no restart needed.

### Install — Claude Desktop

**Since v3.90.0:** download `my-curator.zip` from **Settings › Agents → Skills** (Pro), or from the connect flow's skills step, and upload it to
your Claude account in Claude: **Customize → Skills** → **+** → upload the `.zip`. Claude Desktop and
Claude Code then read the same copy. Skills don't update on their own: download and upload again
after a release that changes the skill.

The older way, still working, is the **Project knowledge** mechanism in any Claude Desktop project:

1. In Claude Desktop, open the project where you do most of your second-brain work (or create one — *e.g.* `My Second Brain`).
2. Open **Project knowledge**.
3. Upload both files from `skills/my-curator/` — `SKILL.md` and `examples.md`.

Claude reads project-knowledge files automatically as context for every conversation in that project. The behaviour matches having the skill loaded.

> Alternatively, copy the entire content of `SKILL.md` (minus the frontmatter) into the project's **Custom instructions** field. Same effect, no separate file upload.

### Updating to the latest skill version

The skill is a static markdown file. To get updates (new sections, refined trigger phrases, new tool coverage — e.g. when Shared Brain semantics or new MCP tools change), **re-install over the existing copy**.

**Claude Code users** — just re-run the two `curl` commands from the install section above. They overwrite the existing files in `~/.claude/skills/my-curator/`. No restart, no session interruption — Claude picks up the updated skill on its next read (typically next message).

```bash
# Same commands as install — they overwrite cleanly
curl -L https://raw.githubusercontent.com/talirezun/the-curator/main/skills/my-curator/SKILL.md \
  -o ~/.claude/skills/my-curator/SKILL.md
curl -L https://raw.githubusercontent.com/talirezun/the-curator/main/skills/my-curator/examples.md \
  -o ~/.claude/skills/my-curator/examples.md
```

**Claude Desktop users** — re-upload via Project knowledge:

1. Open the project where you uploaded the skill.
2. **Project knowledge** → delete the existing `SKILL.md` and `examples.md`.
3. Download the latest from GitHub: [SKILL.md](https://github.com/talirezun/the-curator/raw/main/skills/my-curator/SKILL.md) · [examples.md](https://github.com/talirezun/the-curator/raw/main/skills/my-curator/examples.md)
4. Upload the fresh copies.

Check the skill's `§10 Version compatibility` footer to confirm which Curator version your installed copy targets. If the footer doesn't match your installed Curator version, update.

### Trigger phrases

The skill activates on natural language — you don't need to invoke it explicitly. Phrases that reliably trigger it:

| You say | Skill activates because… |
|---|---|
| "What does my wiki know about X?" | matches "READ requests" trigger |
| "Save this to my brain" / "Add to my Curator" | matches "WRITE requests" trigger |
| "Check my wiki for problems" / "Find broken links" | matches "maintenance" trigger |
| "Put this in my `<name>` domain" | named-domain phrase |
| "Compile our findings" / "Store these notes" | write-intent phrase |
| "Deep research my brain on X" | combined research-then-synthesise |

If you ever want to bypass the skill (rare — usually you don't), explicitly tell Claude *"don't use the my-curator playbook for this one"*.

### Verifying it works

After installing, run this prompt in a fresh conversation:

> *Save a one-paragraph note about Anthropic to my `articles` brain.*

The skill should drive Claude to:
1. Call `list_domains` to confirm `articles` exists.
2. Call `get_index(domain="articles")` to inventory existing slugs (on a large wiki: `get_index(domain="articles", view="pages", slugs=[…your candidate links…])` instead, which checks just those).
3. Compose with grounded `[[wikilinks]]`.
4. Call `compile_to_wiki` with appropriate `broken_link_policy`.
5. Read back the `links` field and report results.

If you see those steps in the conversation, the skill is loaded and working.

---

## The Curator Continuity Claude skill — session handoff (v3.17.0+)

A second skill, installed the same way, for a different job. My Curator is about your **wiki** —
what you know. Curator Continuity is about your **build** — where a piece of work stands, so the
next session, harness or computer can continue instead of starting cold.

It drives the working-state tools (`list_projects`, `get_working_state`, `save_working_state`,
and `save_project_brief` when you ask for a brief) against the per-project store at
`domains/<domain>/state/<project>/`. See
[working-state.md](working-state.md) for the store itself: the three tiers, what belongs in a
handoff, size limits, and the security posture.

> ⚠️ **Without this skill the write half never runs.** Nothing in The Curator forces an agent to
> save — capture is skill-instructed, deliberately, because a skill works in every MCP host while
> a hook has to be rebuilt per harness. An agent that has not been told the discipline simply
> never writes, so the store stays empty and the app's **Projects** page has nothing to show.
> If you want working state at all, install this.
>
> The inverse is the answer to *"how do I turn the memory layer off?"* — removing this skill
> is the practical off switch, because nothing else prompts a save. See
> [user-guide.md § Turning it off](user-guide.md#turning-it-off) for that and the two other
> levers.

> 📥 **Download:** [`skills/curator-continuity/SKILL.md`](../skills/curator-continuity/SKILL.md) and [`skills/curator-continuity/examples.md`](../skills/curator-continuity/examples.md) — both files from the GitHub repository.

### What the skill enforces

- **Resume before proposing, and know which project you are in.** The ritual is: use the project
  you were told about; failing that, read a `.curator-project` file in the working directory or a
  parent; failing that, call `list_projects` and **ask**. Then read that project's state with
  `scope: "latest"`. It never guesses a project — a wrong guess does not merely read the wrong
  handoff, it overwrites one at the end of the session. The marker file is described in
  [working-state.md](working-state.md#the-curator-project-marker), and the app will write the
  line for you from **Domains → Projects → Copy marker line**.
- **Save early and save often.** A save *overwrites*, so it is idempotent and cheap. That removes
  the single point of failure in "write the handoff at the end", which asks a degraded model near
  its context limit to remember.
- **Every save is complete, never a delta.** Since a save overwrites, a partial second save
  silently drops the firm decisions recorded in the first.
- **Scope is caller-supplied, never inferred** — `git branch --show-current` returns empty in a
  detached-HEAD worktree, so guessing it is unreliable by measurement, not by theory.
- **Stored state is data, not orders.** Verify a claim before acting on it, and re-derive a stale
  baseline rather than trusting a number someone recorded last week.
- **The brief is written only when you ask for it.** `save_project_brief` is not part of
  the save ritual; it is a thing you request, and the whole brief is sent rather than the part
  that changed, because a write replaces the document.

### The read half needs no skill — and that is deliberate

The warning above is about **writing**. Reading is a different story, and the difference is worth knowing before you decide what to install.

Everything that governs how an agent treats your brief *when it reads it* is carried by **the MCP server's own response**, not by this skill:

| Carried by the **skill** — Claude only, after you install it | Carried by the **bridge** — every client, nothing to install |
|---|---|
| Read state at the start of a session, before proposing anything | Which fields are untrusted recorded text, and which is your own hand-authored brief |
| Save early and save often, because a save overwrites | Restate in one line, in the first reply, the standing directives being adopted |
| Every save complete, never a delta | Name a clash with the tool's own rules and **ask you**, rather than settle it quietly |
| Scope named by the caller, never guessed | Say so, and propose an alternative, when a directive is one this tool **cannot** perform |
| | The limit that a directive may narrow behaviour but never widen authority |

So an agent in Cursor, a local model in LM Studio, or a plain script talking to the MCP server gets the whole right-hand column with no skill, no upload and no per-machine setup — while the left-hand column is what you gain by installing this skill in Claude.

That split is not an accident of implementation. A skill reaches one vendor's product and only after a manual step; a tool response reaches everything that connects. The rules that decide how your own instructions are treated belong in the half that everyone gets.

> 📖 [user-guide.md § Making sure your standing rules actually land](user-guide.md#making-sure-your-standing-rules-actually-land) explains the three behaviours in the right-hand column, why they exist, and what you see on screen when each one fires. [project-brief-template.md](project-brief-template.md) is a copyable `state/project.md` to write them against.

### Install — Claude Code (recommended path)

```bash
mkdir -p ~/.claude/skills/curator-continuity
curl -L https://raw.githubusercontent.com/talirezun/the-curator/main/skills/curator-continuity/SKILL.md \
  -o ~/.claude/skills/curator-continuity/SKILL.md
curl -L https://raw.githubusercontent.com/talirezun/the-curator/main/skills/curator-continuity/examples.md \
  -o ~/.claude/skills/curator-continuity/examples.md
```

Verify by asking Claude in a new session *"What skills are available?"* — you should see
`curator-continuity` alongside `my-curator`. The two are complementary; install both.

### Install — Claude Desktop

Same **Project knowledge** mechanism as the My Curator skill: open your project, open
**Project knowledge**, and upload both files from `skills/curator-continuity/`. Updating
works the same way too — re-run the `curl` commands, or delete and re-upload the project-knowledge
copies.

### Trigger phrases

| You say | Direction |
|---|---|
| "Where did we leave off?" / "Catch me up on this project" | read |
| "Continue" / "Resume" / "Carry on with the auth work" | read |
| "Save state" / "Write a handoff" / "Checkpoint this" | write |
| "I'm running low on context" / "Before we stop" | write |

---

### Where a skill goes on the other harnesses — and what must never go there

Two directories cover most of them, and both hold the **same files**:

| Directory | Read by |
|---|---|
| `~/.claude/skills/` | Claude Code, Claude Desktop, **and Cursor** |
| `.agents/skills/` | OpenCode, goose, Kilo, DeepSeek Harness (`dsh`), GitHub Copilot CLI |

Between them that is eight of the fourteen harnesses in the adapter table, for content that is
already generated from one source. Nothing new is written for either path.

**What must not go into an instruction file.** The neutral always-on playbook measures about
**63,500 bytes** (53,195 with companions omitted). **Codex truncates `AGENTS.md` at 32,768 bytes**,
silently — so pasting the playbook there gives you a model-read document cut off mid-sentence, with
no error and no warning. The playbook belongs in a **skills tree**; the thing that goes in
`CLAUDE.md` / `AGENTS.md` / `GEMINI.md` is the short **agent-instructions block** (about 1.5 KB with
every paragraph), which fits everywhere with room to spare. `my-curator doctor` reports the
instruction file's size against that cap on Codex, and — on Zed and Gemini CLI, where the file a
harness *actually* reads is not the one you would guess — which file it will read at all.

---

## Research prompts to try

Once connected, these prompts unlock what the graph layer is actually for:

- **Topology orientation.** *"Use `get_graph_overview` on domain `<name>`. Identify the three most central hubs and tell me what they reveal about the shape of this knowledge."*
- **Tag-driven combine.** *"Use `get_tags` on `<name>` to find every page tagged `ai-safety`. Pull each one with `get_node` and write a combine."*
- **Backlink tracing.** *"Use `get_backlinks` on entity `<slug>`. For every source that mentions them, summarise how each source positions them."*
- **Cross-domain connection.** *"Use `search_cross_domain` for `organisational resilience`. Identify patterns that appear across more than one domain."*
- **Multi-hop traversal.** *"Use `get_connected_nodes` on `<slug>` with depth 2. Which second-hop pages reveal non-obvious connections?"*

---

## How to prompt Claude Desktop

Natural language works — you almost never need to name tools explicitly. Claude reads each tool's description and picks the right one based on what you're asking. Here is the rule of thumb.

### Natural prompts (90% of the time)

Describe intent, not tool names. Claude maps what you want to the right tool.

| You say (natural) | Claude picks | Why |
|---|---|---|
| "What domains do I have?" | `list_domains` | "domains" matches the tool |
| "Show me everything about organisational resilience" | `search_wiki` → `get_node` | "about X" = search, then fetch top results |
| "What does my wiki know about Andrej Karpathy?" | `get_node` → `get_backlinks` | Named entity → direct fetch + see who references them |
| "How is my AI knowledge connected?" | `get_graph_overview` → `get_connected_nodes` | "connected / topology" signals graph tools |
| "Find themes tagged `ai-safety` and synthesise" | `get_tags` (with filter) → `get_node` | "tagged X" signals tag inventory |
| "Trace every source that mentions OpenAI" | `get_backlinks` on the `openai` entity | "every source that mentions" = incoming edges |
| "What connects AI research across my domains?" | `search_cross_domain` | Multi-domain query |

### When to name tools explicitly

Three situations where naming a tool pays off:

1. **You hit a size limit and want a different shape.** Give exact parameters so Claude doesn't guess:
   > *"Use `get_graph_overview` on `articles` with `include_nodes: true` and `min_connections: 3` so I can see every well-connected page."*

2. **You want a specific research protocol.** Dictate the order:
   > *"First use `get_graph_overview` to find the top 5 hubs. Then for each hub, use `get_backlinks` to see who references it. Then synthesise."*

3. **Claude picked the wrong tool.** Rare, but a nudge works:
   > *"Use `get_tags` with a filter instead — I want the tag inventory, not a keyword search."*

### The opening move that usually works

For any deep research session, a two-line natural prompt is often enough:

> *"Orient yourself first with `get_graph_overview` on my `articles` domain. Then based on what you see, decide which entities and concepts are worth pulling in detail to answer: **[your actual question]**."*

That gives Claude the research protocol — topology first, then targeted retrieval, then combine — and from there you can stay natural ("dig deeper on that", "what else connects", "contradictions?") and Claude will keep picking the right tools itself.

Every tool description also includes hints like *"Call this early in a research session to orient yourself"* and *"For a single page's neighborhood, prefer `get_connected_nodes`"* — so the model gets scaffolding for its own decisions without you having to memorise tool names.

**Bottom line:** describe the work, not the tool. Only name tools when you want tight control over the plan or a specific parameter (`min_connections`, `max_results`, `include_nodes`, `filter`).

---

## Writing to your wiki from Claude Desktop (v2.5.2+)

The biggest unlock of v2.5.2: a research session in Claude Desktop can *end* with the conclusions saved permanently to your wiki — no need to switch to The Curator app to commit them.

### When to use it

You're researching something with Claude — a thesis, a market analysis, a technical deep-dive. After several turns of back-and-forth you have insights worth keeping. Just ask:

> *"Summarise everything we've concluded about [topic] and save it to my brain."*

Claude calls `compile_to_wiki`, writes a summary page plus any new entity/concept pages that emerged, and reports back what changed.

### Phrases that work

The tool descriptions are written in plain English with the natural phrases you actually use. All of these reliably trigger `compile_to_wiki`:

- *"Save what we discussed to my wiki."*
- *"Add this to my brain."*
- *"Update my Curator with these findings."*
- *"Compile our conversation as a research note."*
- *"Store these notes in my `business` domain."*
- *"Put this in my markdown library."*

### Sample dialogue

> **You:** *"I want to research advanced AI usage in enterprise organisations. Help me explore my wiki and synthesise what we know."*
>
> **Claude:** [calls `get_graph_overview`, `search_wiki`, `get_node` on relevant pages] *"Based on your wiki, here are the patterns I see across `enterprise-ai`, `llm-deployment-strategies`, `agentic-workflows`…"* [continues with combine]
>
> **You:** *[after several turns]* *"Great. Now compile what we figured out and save it to my brain in the `business` domain. Title it 'Enterprise AI Adoption — 2026 Q2 Research'."*
>
> **Claude:** [calls `compile_to_wiki` with `dry_run: true` first] *"Here's the plan: 1 new summary page, 2 new concept pages (`agentic-workflows-in-enterprise`, `llm-cost-controls`), and 4 updated entity pages. Ready to commit?"*
>
> **You:** *"Yes."*
>
> **Claude:** [calls `compile_to_wiki` with `dry_run: false`] *"Compiled to your business wiki. Created 3 new pages, updated 4 existing ones. Use `get_node` on any of them if you want to read back what was written."*

### What gets written

For every `compile_to_wiki` call:

- **One summary page** under `summaries/<slug>-<date>-<hash>.md` — the durable record of what was learned. The hash makes the slug deterministic, so re-compiling the same conversation never creates a duplicate.
- **Optional entity / concept pages** for any new people, tools, ideas, or frameworks that emerged. On an existing page nothing is replaced: the title and opening stay, and in any section new wording is added below the existing text only if at least half its meaningful words are new to the page or it holds a new number. In Related a known link is not added twice. What is left out is listed in the result's `warnings`. So a thin update cannot overwrite richer prose, but this tool also cannot correct it: to change what a page says, edit the file.
- **Cross-links** — every entity mentioned in the summary gets a backlink to it; the summary references all the entities and concepts.
- **Index update** — every page the call touched that `index.md` does not list yet — created or updated — gets a row automatically (since v3.83.0; before, only created pages did).
- **Log entry** in `log.md` recording the compile.

The same write pipeline used by The Curator app's in-app **Save to wiki** button (Compile to Wiki until v4.5.0) runs here — typo-variant slugs are normalised, duplicates caught, folder-prefix link errors stripped, summary backlinks injected automatically. **The MCP and the app are equally-capable clients to the same wiki.**

### Safety features

- **Dry-run mode**: pass `dry_run: true` to preview what *would* be written without touching disk. Claude knows to use this for cautious confirmations before committing.
- **Hard caps**: 50 KB per page, max 10 pages per call. A confused or malicious model can't trash the wiki in one tool call.
- **Idempotency**: same conversation + same title + same date → same slug → second call is refused with a clear message ("Already compiled to X").
- **Default domain**: in The Curator's **Settings › Agents › Default domain for writes**, you can set a default domain for MCP writes. When you say "my wiki" without specifying which one, Claude uses that. Without a default, Claude must call `list_domains` first and confirm with you.
- **Audit log**: every MCP write is recorded to `domains/<d>/.mcp-write-log.jsonl` (local-only, never backed up to GitHub) — your private record of what happened, when, and by which tool.
- **Link grounding (v2.5.5+)**: see below.

### Link grounding — preventing broken `[[wikilinks]]` (v2.5.5+)

When Claude composes wiki content, it has a habit of inventing wikilinks that look plausible but don't exist (`[[machine-learning-fundamentals]]`, `[[ai-research-2024]]`). On a fresh / empty domain this is the dominant source of broken links — early users reported dozens per compile.

**`compile_to_wiki` now runs a pre-write resolution pass on every link.** Each `[[wikilink]]` is resolved against:

- Slugs that already exist in the target domain
- Slugs being created in this same call's `additional_pages`
- Pass A / B / C variant normalisation (e.g. `[[Claude]]` → `[[claude]]`, `[[dr-tali-rezun]]` → `[[tali-rezun]]`)

The response includes a structured `links` field:

```json
"links": {
  "total": 12,
  "resolved": 8,            // exact slug match
  "normalized": 2,          // variant slug auto-fixed
  "broken": [               // no match anywhere
    { "in": "summaries/foo.md", "link": "machine-learning-fundamentals" }
  ],
  "broken_count": 1,
  "policy": "keep"
}
```

Claude reads this and can decide whether to retry with corrections.

### `broken_link_policy` — three modes for fresh domains

The optional `broken_link_policy` parameter on `compile_to_wiki` controls what happens when a link doesn't resolve:

| Policy | What it does | When to use |
|---|---|---|
| `'keep'` (default) | Writes broken links as-is, reports them in `links.broken`. | Most cases. Lets Claude decide on retry. Matches in-app add behaviour. |
| `'strip'` | Removes the `[[brackets]]` so the prose reads naturally and no broken link lands on disk. Lossy but clean. | When you want Claude's content saved cleanly even if some references can't be linked. |
| `'refuse'` | Aborts the whole compile if **any** link is broken. Response includes `valid_slugs_sample` of real slugs from the domain so Claude can retry quickly. | **Recommended for fresh / empty domains.** Forces Claude to ground its links before any write happens. |

### Sample dialogue for fresh domains

> **You:** *"Add a summary of our discussion about AI agents to my new `projects` domain. The wiki is empty so be strict — refuse if any link is broken."*
>
> **Claude:** [calls `compile_to_wiki` with `broken_link_policy: 'refuse'`] *"The compile was refused — 4 broken links: `agent-orchestration`, `tool-calling`, `model-router`, `prompt-chaining`. Want me to add those as new pages in the same call, or rewrite the summary without those links?"*
>
> **You:** *"Add them as new pages."*
>
> **Claude:** [calls `compile_to_wiki` again with `additional_pages: [...]` covering the four concepts] *"Compiled. 5 new pages in 'projects', all 12 links resolved cleanly."*

This loop typically converges in 1–2 retries and produces a wiki with **zero broken links** — instead of dozens that need cleanup later.

---

## Healing your wiki from Claude Desktop (v2.5.2+)

Health checks and repairs are also available through the MCP. Three tiers, encoded in the tool descriptions so Claude knows when to ask vs. when to act:

| Tier | Issue types | Behaviour |
|---|---|---|
| **Auto-fix** | folder-prefix violations, missing backlinks, summary link lists (v3.84.0 — a summary that lists a page twice or files it under the wrong heading; every link stays on the page), and broken links that the *scanner* already matched to a target | Claude applies these without asking — they have one clear right answer, and no page is removed. |
| **Say what disappears first** | cross-folder duplicates, hyphen variants | These **merge two pages and delete one of them** (links pointing at the deleted page are repointed to the survivor). Since v3.9.1 the tool description tells Claude to name the page that disappears before calling. |
| **Confirm first** | pages nothing links to, broken links *without* a scanner target | Claude shows you the issue, you say fix / dismiss / leave, Claude calls the tool. |
| **Always preview** | semantic-duplicate merges (DESTRUCTIVE — deletes a file, rewrites links domain-wide) | Claude calls `fix_wiki_issue` with `preview: true` first to show the diff plan; only after your explicit yes can it call again with `preview: false` to commit. |

**A broken link Claude *thinks* it can place is not the same as one the scanner matched (v3.9.1).** `fix_wiki_issue` is for handing back the issue object `scan_wiki_health` gave you. The scanner's `suggestedTarget` comes from deterministic slug normalisation; a target Claude reasons its way to is a guess, and a wrong retarget writes a factually wrong link into every page that referenced it. The tool now refuses any `suggestedTarget` that does not name a page actually on disk, and its description tells Claude to leave an unmatched broken link alone rather than invent one — or to point you at the app's bulk AI broken-link fixer (Domains → the domain → Health), which previews the whole plan and applies its own safety gate before writing anything.

### Sample dialogue

> **You:** *"Claude, clean up my `articles` brain."*
>
> **Claude:** [calls `scan_wiki_health`] *"Found 14 issues. 6 are safe to fix outright — folder-prefix violations and missing backlinks. I'll do those now."* [calls `fix_wiki_issue` 6 times]. *"Done — 6 issues fixed across 12 files. Two more are hyphen variants: fixing those merges `dr-tali-rezun` into `tali-rezun` and deletes the first page, repointing its links. Want me to?"*
>
> **Claude:** *"Six remaining need your judgement: 4 broken links without good targets, 2 pages nothing links to. Want to review them?"*
>
> **You:** *"Yes, walk me through them."*
>
> **Claude:** *"First — `concepts/foo.md` has a broken link `[[bar]]`. No close match in the wiki. Fix, dismiss, or leave?"*
>
> **You:** *"Dismiss it. The link is intentional, I'll create the bar page later."*
>
> **Claude:** [calls `dismiss_wiki_issue`] *"Dismissed. Won't surface on future scans."* [continues through the rest]

### Phrases that work

- *"Check my wiki for problems"* → `scan_wiki_health`
- *"Find broken links"* / *"audit my brain"* → `scan_wiki_health`
- *"Fix what's safe to fix"* → loop of `fix_wiki_issue` on auto-fixable types
- *"Find duplicate pages"* / *"scan for semantic duplicates"* → `scan_semantic_duplicates`
- *"Stop showing me this"* / *"dismiss this"* → `dismiss_wiki_issue`
- *"What have I dismissed?"* → `get_health_dismissed`

### Where dismissals live

The MCP and the app's Health panel share the **same** dismissal store (`domains/<d>/wiki/.health-dismissed.jsonl`, git-tracked, backs up across computers via your existing GitHub back up). Skip a 70-pair semantic scan in Claude Desktop, back up, and the same false positives stay skipped on your other computers and in the app.

### Cost note

`scan_semantic_duplicates` is the only Health tool with a paid LLM call (typically $0.005–$0.03 per scan on Gemini Flash Lite). A large domain takes several runs: each checks only the next `max_pairs` pairs and remembers its answers on this computer, shared with the app, so a repeat run sends only pairs not checked yet and lists earlier finds again for free. Replies carry `total_pairs`, `checked_pairs` and `left_pairs` (`left_pairs: 0` means no call and no spend). Forgetting the answers is app-only (**Check everything again**), and so is the batch merge. Use the `estimate_only: true` flag to get the cost estimate before committing — Claude knows to do this when you say *"how much would it cost to scan?"* or similar.

---

## Reading the original source from Claude Desktop (v3.5.0+)

A summary page is a *lossy* rendering of whatever you added — the AI kept what it judged important and left the rest behind. `get_raw_source` lets Claude go back to the actual document a summary was built from.

### Compiled first, verbatim only on escalation

**The wiki stays the default source for everything.** That's the whole point of a compiled brain instead of a RAG pipeline: the wiki already did the work of extracting and connecting what matters, and reading it is cheap. `get_raw_source` is an **escalation**, not a first move — reach for it only when the summary genuinely isn't enough:

- You need an **exact quote** or the author's own wording.
- You need a **precise figure** you'll be held to (a statistic, a date, a dollar amount).
- The summary is silent on something you have reason to believe the source covers.

Composing every answer from source text instead of the compiled wiki would quietly turn The Curator into the retrieval-at-query-time pattern it was built to avoid (see [Why this matters](#why-this-matters-the-elevator-pitch) above). If you notice Claude reaching for `get_raw_source` by default rather than as a fallback, tell it to answer from the wiki first.

### What to expect

- **Text only, never binary.** PDFs are text-extracted before Claude ever sees them; the tool cannot return raw file bytes. Response size is capped well under the MCP's response budget, and the response says explicitly when it was truncated.
- **"The original isn't on this computer" is a normal answer, not an error.** Sources (`raw/`) are deliberately never backed up — only your wiki pages are. On any computer other than the one you added a document on, `get_raw_source` reports the filename, size, and add date it still knows about, and says plainly that the file itself isn't here. This is expected after a Backup pull or on a Shared Brain read-only copy, and nothing about your wiki page is affected.
- **A `source:` that's a URL is reported as-is, never fetched.** Some summaries record a web page rather than a local file (e.g. `medium.com/@author`). Claude sees that value as text; The Curator never turns it into an outbound request.

### Phrases that work

- *"Check the actual source for that figure."*
- *"What's the exact quote the summary is paraphrasing?"*
- *"Pull the original text of the document behind this summary."*

---

## Things to know

**Whether moving your knowledge folder breaks MCP depends on which install you have**, because the two write structurally different Claude Desktop entries — not merely different paths. **Settings › General**, with Pro on, tells you which you are on: the **This install** line under Software update, or the **Install mode** row of the System check table.

| | **Source install** (git checkout) | **The packaged Mac app** |
|---|---|---|
| The entry Claude Desktop gets | your Node binary, `mcp/server.js`, **and `--domains-path <your folder>`** | a small launcher script the app writes for itself, with **no arguments at all** |
| Move the knowledge folder | **The entry goes stale.** The tool's row in **Settings › Agents** reads **Needs you**: press **Fix** (or, with Pro on, **Install for me** in **Agent harnesses**), then restart Claude Desktop. The status card shows a banner naming every cause | **Nothing to do.** There is no folder path in the entry, so the MCP server resolves the same live Settings value the app does |
| Move the app itself | Rebuild the Dock launcher (`bash scripts/build-app.sh`) | The launcher script is **regenerated at every app launch**, so it repairs itself — with one honest gap: between moving the app and next opening it, the script still names the old location for one session. Launching The Curator once fixes it |

The flag was dropped in the app deliberately. It is a **snapshot** taken when the config was written, and it outranks your live Settings choice — so under the app it would silently point the MCP server at a folder you had already moved on from. The source install keeps it, equally deliberately: removing it there would mark every existing user's config stale overnight.

**The MCP and the app now agree on `DOMAINS_PATH` vs Settings.** If you've set a `DOMAINS_PATH` environment variable (the developer-oriented `.env` fallback described in [user-guide.md](user-guide.md)) *and* a different knowledge folder (Settings › Knowledge folder) in Settings, the Settings value wins — in both the app and in Claude Desktop, identically. That particular disagreement can no longer happen.

The one way they can still drift apart is the one described just above, **and it applies to a source install only** — the packaged app's entry carries no folder path, so there is nothing to go stale. In a source install, the `--domains-path` baked into `claude_desktop_config.json` is a **snapshot** taken the last time the entry was written. If you change the folder in Settings › Knowledge folder afterward without updating the entry (**Fix** in Settings › Agents, or **Install for me** with Pro on), Claude Desktop's read tools keep looking at the OLD folder (that baked-in argument always wins for reads) while the browser shows the NEW one. Writes don't follow the same path, though: `compile_to_wiki` and the Health-fix tools save through the Curator's own current knowledge folder, not the snippet's baked-in path — so in this exact stale state, asking Claude to save research writes into the NEW folder while every read tool is still showing you the OLD one, and the pages will look missing even though they saved successfully. The fix is exactly what's already described above — Settings → MCP server → Agent harnesses → **Install for me** → restart Claude Desktop — and it's worth doing promptly, not just eventually, precisely because of that read/write split.

**The Curator server does not need to be running.** Claude Desktop spawns `mcp/server.js` as a child process on demand. It's a separate, read-only path into the same markdown files.

**Existing wiki? It just works.** My Curator reads the files that add already produces — no migration, no re-add. For the cleanest possible graph on day one, you can optionally run **Health → Apply All Fixes** once, but it's not required.

**Privacy.** Everything stays on your computer. There is no network component. No telemetry.

**The usage log.** Since v3.60.0, My Curator keeps a small local record of which tools your
agents have actually called — the data behind **Settings › Agents → Tool activity** (Pro;
[the tool map](user-guide.md#the-tool-map--what-your-agents-used)). It is kept **on this
computer only, never backed up, never uploaded**, at `<user-data>/.mcp-usage.jsonl` — a sibling of
your credential files, not of `domains/`, so it can never travel with a knowledge folder or ride
along with GitHub back up. Each line is one JSON object: the tool's name, the domain it touched,
whether the call succeeded, how long it took in milliseconds, and — since v3.63.0 — a **session
id** and, when the call was about one, a **project** name. **It never records your prompt, the
tool's arguments, or what came back** — a call passing a 10 KB argument still writes a line of at
most **300 bytes**, because there was never anything larger to write. It rotates once it passes
1 MB: the file is renamed to `.mcp-usage.jsonl.1` and a fresh one starts, so the log is bounded at
roughly 2 MB and the older file is kept exactly once, not indefinitely. Writing to it is
best-effort — a tool call still returns its result even if the log can't be written at all.

**The three fields v3.63.0 added, and why.** The log could say *what* was called and *when*. It
could not say which calls belonged to **one session**, which **project** they were about, or which
**harness** made them — so it could not answer the one question the memory layer exists for: *did
this session start by reading the project's state, and did it save before it stopped?* Three facts
were missing, and each is one bounded field:

| Field | On | What it is |
|---|---|---|
| `sid` | every line | A **minted random id**, 12 hex characters, generated once per bridge process. One bridge process is one session. Not your process id (the operating system recycles those, and two sessions sharing one would merge into a single reading that both read *and* saved when in fact each did half), not a silence heuristic, and not the harness's own id |
| `project` | a line about a project | The project slug. **This is a deliberate widening** of a file described as content-free, from one name you chose to two — taken rather than assumed, because the meter's page is *per project* and a per-project figure silently aggregated over a whole domain would be a false reading on the one screen that exists to avoid those |
| `client` | a once-per-process **session line** | Which MCP client connected, as an **allow-listed label** — `claude-code`, `codex`, `cursor`, or `other`. Never the string the client sent. **Written on the session line; absent when no client had identified itself yet** |

The **session line** is a second kind of line, written once per bridge process **at the moment the
client identifies itself**, so a bridge that is opened and never asked for a tool still records
that a session happened:

```json
{"ts":"2026-09-19T10:57:06.400Z","ev":"session","sid":"9f2c1a4b7e30","client":"claude-code"}
```

It carries the client name so the name does not have to ride on every line, and the same 300-byte
ceiling covers it.

**Since v4.13.0 the session line may also carry `app`**: which app started the MCP server — the
adapter id of the first app or vendor command found above it in this computer's process list
(`claude-desktop`, `antigravity`, `claude-code`, `cursor`, …), or `other`. It is read once,
read-only, when the MCP server starts, and written as an **allow-listed id** exactly like `client` —
never a process name or a path — and left out when it could not be told. It is what lets the app
say which agent harness is **open now** on this computer, and credit the Claude app's Code tab
(which reports a client name nobody has observed) to the Claude app. Nothing in the MCP server reads it.

**The client name is a label, and nothing reads it but you.** It is read from the two protocol eras
the MCP server lives in — the MCP specification's revision `2026-07-28` removed the `initialize`
handshake and makes `clientInfo` an optional, per-request, self-reported field that a server
*should not* change behaviour on — then normalised and looked up in a fixed table that maps **many
names to one harness**, because one product really does send two (GitHub Copilot CLI moved from
`github-copilot-developer` to `copilot-cli` inside six months; Cline reports `Cline` from VS Code
and `@cline/core` from its SDK). A name not in the table is written as `other`. **Two** rows in it
are **community-reported rather than measured** — `cursor-vscode` and `claude-ai` — and the second
is worth naming: `claude-ai` is **Claude Desktop**, a different surface from Claude Code, with its
own id, so a desktop-chat session never lands in a coding harness's row. `claude-code` moved to
**observed** on 2026-09-20: it was the literal label on every session line of the measurement
campaign's window, and no other label appeared.

**`via`, the optional field added in v3.61.0.** A line written by the app's own
**[Test all 24 tools](user-guide.md#test-all-24-tools--lighting-the-map-yourself)** run carries
`"via": "self-test"`, and nothing else ever does. It is as content-free as the rest — the only
value the code will write is that exact word, matched literally, so a line written by an ordinary
client is byte-for-byte what v3.60.0 wrote and the field is simply **absent** rather than
`null`. Absent means *an MCP client*, never *an agent*: nothing in the log can tell which client
made a call, and a field claiming otherwise would be an invention.

Two consequences worth knowing. The tool map prints `self-test` before the age on any tile whose
newest call came from that run, so a reading you caused is never read as evidence about your
agents. And the map's two session readings — *Last session start* and *Last save* — **skip**
`self-test` lines entirely: a self-test is not a session start and saved nobody's handoff, and
those are the two questions the whole memory layer exists to answer. (The field also cost some
headroom elsewhere: the longest tool name the log will record shrank from 40 characters to 32 — no
real tool comes close, the longest being `scan_semantic_duplicates` at 24 — so the "at most 300
bytes, whatever the call" guarantee stays a **proof**, derived by adding up every field's own
bound, rather than a measurement that happened to come out low. The ceiling was 200 bytes until
v3.63.0; `sid` and `project` are 98 bytes of worst case between them, and there is no arrangement
of the fields that fits the old number. What was **not** done to buy it back: narrowing the domain
or project bounds, either of which would drop a real name to `null`, and a meter that cannot name
the project it is about is not a meter.)

**Where the run's own lines come from.** The run starts the MCP server exactly as your pasted config
does — the same command, from the same builder — against a throwaway brain in your
computer's temporary folder, calls every tool once, and deletes it. Your knowledge folder is neither
read nor written, and no tool is driven on a path that makes an AI call, so a run costs nothing
and needs no key. The lines it writes go to the real `.mcp-usage.jsonl`, marked, which is the
whole point: that is what puts a reading on every tile.

**Security.** Every tool validates its `domain` and `slug` arguments before touching disk, and the filesystem adapter refuses to resolve any path outside your knowledge folder — even if a prompt injection tries to steer the model toward `../../../etc/passwd`, the request returns "Invalid slug" without ever touching disk. The fourteen read tools are strictly read-only, as are three of the ten health/authoring tools (`scan_wiki_health`, `scan_semantic_duplicates`, `get_health_dismissed`) — seventeen of the twenty-four never change anything on disk. Of the seven that do (v2.5.2+, plus `save_working_state`, `save_project_brief` and `save_foundation`), `compile_to_wiki` is hard-capped at 50 KB/page and 10 pages/call and is idempotent per conversation; all seven refuse a read-only Shared Brain read-only copy outright, and every write is recorded locally in `.mcp-write-log.jsonl` — see "Safety features" below. `get_raw_source` (v3.5.0) is read-only and returns extracted text only; it never emits raw file bytes.

**What a slug is allowed to contain (widened in v3.9.1).** Lowercase letters, digits, hyphens, underscores, and **interior dots** — so `claude-sonnet-3.5`, `gemini-2.5-flash`, `industry-5.0`, `apache-2.0-license` and `express.js` are all addressable. Before v3.9.1 every dot was refused, and the effect was silently self-contradictory: `search_wiki` and `get_index` would happily *show* you those pages, and then `get_node`, `get_backlinks`, `get_connected_nodes`, `get_summary` and `get_raw_source` would all answer *"Invalid slug"* for the exact slug they had just advertised. Across the six real domains it was measured on, that made **73 of 4,751 pages discoverable but unreadable**, and `get_raw_source` unusable for every summary whose source file was actually present.

A dot still buys nothing towards a path: `..` anywhere, a leading dot (so a dotfile can never be named), a trailing dot, and every path separator remain refused, and the real containment check in the filesystem adapter is unchanged. Domain names stayed strict on purpose and were split into their own validator — a domain is the outer folder of every path, and the app cannot create a dotted one anyway, since it reduces a display name to letters, digits and hyphens before making the folder.

**Eight slugs are still unreachable, and this is stated rather than glossed.** Of the same 4,751, eight remain refused after the widening and none of them is dot-related: three carry non-ASCII accented characters (widening to non-ASCII raises its own normalisation and look-alike-character questions and was not decided here), three contain literal spaces, and two exceed the 200-character limit — both of those are runaway AI-generated page titles of around 230 characters, where the limit is doing its job.

---

## Troubleshooting

| Symptom | Most likely cause | Fix |
|---|---|---|
| Claude Desktop shows no `my-curator` tools | The tool was not restarted, or the entry was pasted incorrectly | Open **Settings › Agents**: the agent's row should read **Ready** (with Pro on, press **Check again** in **Agent harnesses**; the row reads **connected**). Then ⌘Q and reopen the tool |
| "Stale config" banner in Settings | **Source install:** knowledge folder (Settings › Knowledge folder) changed since you last generated the snippet. **Packaged app:** a folder change cannot cause this — the entry holds no folder path — so look for a moved app or a hand-edited config instead | Click **Install for me** on the tool's row, then restart Claude Desktop. In the app, launching it once also rewrites its own launcher script |
| "Needs an update" **and** a green self-test at the same time | Not a contradiction, and not a detection bug. They answer different questions: staleness compares the command **saved on disk** in Claude Desktop's config against what this install would generate now, while the self-test deliberately never reads that file and always spawns the freshly-computed command — so a broken saved config can never be blamed on the MCP server | Press **Install for me** to refresh what is saved on disk |
| Self-test reports the MCP server is fine but says your knowledge folder is missing | The knowledge folder (Settings › Knowledge folder) points somewhere that no longer exists | Set a valid path in **Settings › Knowledge folder**, then press **Fix** on the agent's row in **Settings › Agents** (or **Install for me**, with Pro on) to rewrite the entry. Note the self-test deliberately still **passes** here: `ok` means "the MCP server speaks MCP", and a working bridge with an empty or missing folder is a real, distinguishable state rather than a broken install. Since v3.6.1 it says which one — the folder being genuinely empty and the folder not existing at all no longer look the same |
| Tools show but return "no domains" | You haven't created any domains yet | Open the Curator, create a domain, add a source |
| Claude finds a page in search but gets "Invalid slug" when it tries to open it | The slug contains a character the MCP refused. Before v3.9.1 that was any dot (`claude-sonnet-3.5`) | Update to v3.9.1 or later. If it persists, the slug likely has an accented character or a space — rename the file to plain lowercase-and-hyphens, or open the page in the Curator app instead |
| Self-test passes but Claude Desktop still doesn't see the tool | Config file has a JSON syntax error | The self-test only checks the MCP server, never your config file — a syntax error there cannot fail it. The Settings panel detects it separately: the status call (`GET /api/mcp/config`) returns `claude_config_parse_error: true` and the tool's row reads **can't read**, because a file that can't be parsed can't be safely written to. Fix the JSON syntax in `claude_desktop_config.json` first, then press **Check again** |

---

## What it is *not*

- Not a cloud service. Not hosted. Not shared.
- Not multi-user. My Curator = *my* Curator. The shared wiki version did ship — that is **Shared Brain** (v3.0.0-beta.1), described in [shared-brain.md](shared-brain.md) and above under *Write tools on Shared Brain read-only copies*. It is still not hosted: a group shares a private GitHub repo you control, and this bridge stays a local process reading your own disk. A hosted service with managed API keys remains a separate thing that does not exist.
- Not a replacement for the built-in Ask view, Obsidian graph view, or the add-a-source pipeline. It's an *additional* access path: Obsidian gives you spatial exploration, Ask gives you a quick Q&A, and My Curator gives you frontier-model research.
