# Use Cases

The Curator is domain-agnostic — it applies the same Atomic Decomposition and network-compounding
pattern to any field where knowledge accumulates over time. Below are detailed workflows for the
primary use cases.

They are grouped by layer — **your brain → your team's brain → your agents' brain** — so you can
read only the one you came for:

- **A–H** are **layer 1**, the personal wiki. Knowledge accumulates.
- **I–Q** are **layer 2**, the Shared Brain, plus the monetization patterns built on it.
- **R** is **layer 3**, working state. It is the one profile that needs no adding at all.

---

## A. Content Creators (Writers, Podcasters, YouTubers)

**The Problem:** Creators consume hundreds of articles, books, and podcasts, but face a blank
page when it's time to create. They struggle to recall specific anecdotes and struggle to
synthesise across everything they've consumed.

**The Workflow:**
1. Add all research material into The Curator (articles, book summaries, podcast notes)
2. When outlining new content, open the Obsidian graph and identify the largest Concept pages —
   these are the themes you naturally gravitate toward
3. Click any Entity page to see every source you've added that mentions it
4. Query the Ask: *"Summarise everything I know about [topic]"* for a cited briefing

**The Result:** Passive consumption becomes a content assembly line. A fully cited script or
article outline in minutes rather than hours.

---

## B. Researchers & Academics

**The Problem:** Researchers drown in 50-page PDFs. Standard RAG systems lose the big picture
because they only retrieve isolated text chunks. Subtle combine questions require manually
re-reading across five documents.

**The Workflow:**
1. Batch-upload 20+ PDFs on a research topic
2. The Curator extracts all distinct methodologies (Concepts) and authors/institutions (Entities)
3. Use the Obsidian graph's visual "Idea Collisions" to identify intersections between concepts
   that no existing paper has addressed
4. Query: *"What methodologies are linked to [concept] but haven't been applied to [domain]?"*

**The Result:** A synthesised view across the entire literature corpus, with source citations.
Content gaps and new research hypotheses emerge visually from the graph.

---

## C. Executives & Strategists

**The Problem:** Executives need to track competitors, market trends, and meeting transcripts,
but this data is scattered across formats. Crucial insights get lost. Recency bias means
the most recent input dominates over older (often more reliable) signals.

**The Workflow:**
1. Upload quarterly reports, competitor analyses, meeting transcripts
2. Enable "Node Size → Linked Mentions" in Obsidian — the most-referenced concepts grow largest,
   creating a visual heat map of your intelligence
3. Query: *"Synthesise the main friction points from the last 20 customer interviews"*

**The Result:** An objective intelligence layer. The Curator weighs a transcript from yesterday
equally with one from six months ago, surfacing the true signal across the full dataset.

---

## D. Software Architects & Development Teams

**The Problem:** Technical documentation dies the moment it is written. Architecture Decision
Records, API specs, and post-mortems get lost in Jira, GitHub, or Confluence. New developers
take months to understand *why* the codebase is built the way it is.

**The Workflow:**
1. Add all ADRs, post-mortems, API specs, and README files
2. The Curator builds an Entity graph of microservices, databases, and tools — and a Concept
   graph of design patterns, security protocols, and failure modes
3. New hires query: *"Why did we choose Postgres over MongoDB for the auth service?"*

**The Result:** A conversational Senior Engineer that never leaves. Context and decisions from
years ago are instantly accessible with source citations.

---

## E. Medical & Scientific Researchers

**The Problem:** Scientific knowledge is siloed in dense PDFs. Researchers tracking a specific
disease or compound suffer from context fragmentation — the paper explaining *why* compound X
interacts with protein Y is buried in a folder that hasn't been opened in two years.
Traditional search only finds exact keywords, missing conceptual links.

**The Workflow:**
1. Add clinical trial PDFs and academic papers
2. The Curator extracts Entities (genes, proteins, drugs, compounds) and Concepts
   (pathways, methodologies, biomarkers)
3. Query: *"What compounds target BCR-ABL and have clinical results in leukemia?"*

**The Result:** A dynamic biological knowledge graph. The graph reveals hidden intersections —
a compound used in one domain showing efficacy in a completely different study — by visually
bridging entity pages across the entire literature corpus.

---

## F. Entrepreneurs & Startup Founders

**The Problem:** Founders are bombarded with disparate information: customer interview
transcripts, competitor reports, legal documents, and strategic frameworks. Critical insights
get lost in the noise, leading to repeated mistakes or missed market opportunities.

**The Workflow:**
1. Feed the app customer interviews, investor updates, and market research
2. Look at the graph for Concept clusters forming around recurring themes (e.g. "Onboarding Friction")
3. Query: *"Synthesise the main friction points from the last 20 customer interviews"*

**The Result:** An external "Board of Advisors" built from your own collected intelligence.
Strategic decisions grounded in your full research history, not the last thing you read.

---

## G. Personal Growth & Self-Analysis

**The Problem:** People consume endless self-help content and write journal entries, but rarely
synthesise across it to notice their own behavioral loops. Everything is captured; nothing is
connected.

**The Workflow:**
1. Add daily journal entries, book highlights, therapy notes, and podcast summaries
2. The Curator extracts Entities (people, situations, environments) and Concepts
   (anxiety triggers, flow states, core values)
3. Query: *"What recurring themes appear on days where I log high stress?"*

**The Result:** A read-only copy into your own psychology. The Curator connects dots across months of
journaling with the objectivity of a third party, revealing patterns invisible to the person
living them.

---

## H. Conversation Compounding (v2.5.0+)

Every use case above starts from a *document* — a PDF, an article, a paper. But knowledge also gets created in the act of thinking. The Ask view is where you brainstorm with the AI, work through a problem, or process notes out loud. Until v2.5.0 those conversations stayed in the conversation history and never made it into the wiki. Now they do.

The **Save to wiki** button (named **Compile to Wiki** until v4.5.0) on any conversation extracts what was learned — facts, conclusions, new concepts, connections to existing entities — and writes it as wiki pages: a summary plus any new entities/concepts that emerged. The same merge pipeline that handles add runs here, so existing entity pages get updated rather than duplicated.

### Concrete examples

- **Decision record after a brainstorm.** "Help me think through whether to switch from Postgres to DuckDB for analytics." Several turns of back-and-forth, then click Save to wiki → a `summaries/postgres-vs-duckdb-decision-2026-04-25-<hash>.md` page captures the conclusion, with `[[postgres]]` and `[[duckdb]]` entity pages updated to reference the new comparison summary.
- **Meeting / dictation processing.** Paste raw meeting notes into the Ask: "Here's what we discussed about the Q3 roadmap…" Ask the AI to structure it. Click Save to wiki → a clean summary lands in the wiki, with the entities mentioned (people, projects, dates) cross-linked.
- **Research combine.** "Summarise everything I know about RAG and tell me which gaps are biggest in my notes." After the conversation, Save to wiki → the combine becomes a permanent wiki page you can revisit instead of re-deriving every time.
- **Content drafting.** Talk through an article outline with the AI. Save to wiki → the outline (and any new concepts you defined during the Ask) join the wiki and seed your next writing session.

### How it differs from add

| Aspect | Add | Save to wiki |
|---|---|---|
| Source | A document on disk | A live conversation |
| Trigger | Drop a file in a domain's Add tab | "Save to wiki" button in the Ask view |
| What gets written | Summary + entities + concepts | Same — uses the same write pipeline |
| Re-running | Re-ingests merge new info into existing pages | Refused if the conversation hasn't changed (prevents bullet inflation) |
| Cost | 1 LLM call for a short source (single-pass); 1 planning call + N batch calls for a long one (multi-phase, ~4 pages/call) | 1 LLM call normally; up to 3 if the AI's response is too large and the app retries with a more concise extraction |
| Cost shown before it's spent | Only for **batch** add (the queue quotes the whole batch); a single-file add does not ask | **Yes, since v3.27.0** — a free local estimate quotes a range and asks you to confirm ([user guide](user-guide.md#what-it-costs-before-it-costs-it-v3270)) |
| What drives the cost | The length of the document | Mostly **how big your wiki already is** — the prompt carries every existing entity and concept slug so the AI can link into them |

### Tip

The conversation isn't deleted when you compile — it stays in the Ask sidebar. So you can keep the brainstorm thread alive, send another message, and compile again later when you've made more progress. The new turn changes the conversation hash, so a fresh summary file is created alongside the previous one — both are kept.

---

## Shared Pattern Across All Use Cases

Every use case above shares the same underlying mechanics:

1. **Adding & Atomization** — large documents are decomposed into discrete Entity and Concept pages
2. **Node Generation** — discrete markdown files are created for every major Concept and Entity
3. **Edge Creation** — the AI automatically inserts bidirectional `[[links]]` between related pages
4. **Network Compounding** — subsequent adds update existing pages rather than duplicating them;
   a second article mentioning Andrej Karpathy adds to his existing page, increasing its graph weight
5. **Contextual Provenance** — every answer cites the exact wiki page it came from,
   allowing you to trace any synthesised claim back to its source

The result is always the same: a private neural network of your knowledge domain that grows
smarter with every source you add.

---

# Group & Team Use Cases (Shared Brain, `v3.0.0-beta+`)

All the use cases above are for **individual** users. Below are use cases where multiple people contribute to a **shared shared wiki** — the Shared Brain feature.

Each member keeps their personal Curator private. Only opted-in domains push synthesised contributions to a shared GitHub repo. The shared wiki comes back as a separate read-only `shared-<slug>/` read-only copy on every member's computer.

> For step-by-step setup, see [`docs/shared-brain-user-guide.md`](shared-brain-user-guide.md). For the architecture and security model, see [`docs/shared-brain.md`](shared-brain.md). For compliance, see [`docs/shared-brain-compliance.md`](shared-brain-compliance.md).

## I. Educational Cohorts (Universities, Bootcamps, Programmes)

A professor leads a 20-student ML reading group across one semester. Each student adds 5-10 papers per week into their personal `work-ai` domain. They opt that one domain into the group's Shared Brain.

After each Push, every other student's computer eventually shows the synthesised shared wiki via Pull. The professor (acting as admin) runs combine weekly. The group ends the semester with a 500-page shared wiki that no single student could have built alone — every paper is in the entity graph, every important concept is cross-referenced.

Privacy: each student's other domains (`personal`, `coursework`, `journal`) never leave their computer. Only the one opted-in `work-ai` domain participates.

**Why Shared Brain wins here**: per-fellow provenance means every student gets credit for their contributions; the LLM-mediated combine resolves contradictions between students' interpretations; GDPR Article 17 revocation handles students who drop the course.

## J. Research Teams & Lab Groups

A four-person AI safety research team shares a Slack and a Google Doc but their actual reading is scattered across each person's laptop. They set up a Shared Brain. Each researcher opts their `papers` domain into the brain. Throughout the week, each person adds papers they're reading; nightly Pull brings everyone's notes into everyone else's `shared-safety/` read-only copy.

Friday morning: someone opens Claude Desktop with the My Curator MCP. Asks Claude: *"Across our shared brain, which mechanistic-interpretability papers contradict each other on the role of induction heads?"* Claude reads the shared wiki, surfaces three direct contradictions with the source papers cited. The team has a focused 30-minute meeting instead of a vague 2-hour one.

**Why Shared Brain wins here**: 4 researchers × 20 papers/week × 50 weeks = 4000 papers/year. No single person could read all of them. The shared wiki + cross-domain MCP search makes the corpus searchable from a single conversation. Combine resolves contradictions automatically.

## K. Consulting Firms — Shared Client Intelligence

A boutique strategy consulting firm has 15 partners + senior associates. Each works on multiple client engagements. The firm's most valuable asset is its *accumulated insight*: which approaches worked for similar problems in past clients, which competitive analyses still hold, which industry expert opinions are most reliable.

They set up a `firm-knowledge` Shared Brain. Each consultant opts in a specific `client-insights` domain (sanitised — no specific client names, just patterns and approaches). The shared wiki becomes the firm's institutional memory. New hires onboard by chatting with it. Senior partners use it to spot patterns across engagements.

**IP mode matters**: the firm picks `organisational` data handling terms at brain setup — employment contracts include IP assignment. The consent text at member join time reflects this explicitly.

**Why Shared Brain wins here**: institutional knowledge that survives partner departures. New hires productive faster. Cross-engagement pattern recognition. And the `organisational` IP mode is built-in legal clarity.

## L. Enterprise Knowledge Management (Mid-size SaaS / Tech Companies)

A 50-person SaaS company has hundreds of internal Notion pages, Confluence wikis, Slack archives, support tickets, and PRDs. Most of it is fragmented and stale. The new VP of Engineering pilots a Shared Brain.

Engineers opt one `engineering-knowledge` domain into the brain. They add their architectural decision records, post-mortems, internal RFCs, customer support escalations. The synthesised shared wiki becomes the engineering team's reasoning layer — *why* did we choose Postgres, *what* did we learn from the 2025-Q3 outage, *which* customer requests recur in support.

New engineers query Claude: *"Why did we pick PostgreSQL over MongoDB for the auth service?"* Claude reads the shared wiki via MCP, returns the answer with a citation to a 2023 ADR. Onboarding time drops from weeks to days.

**Why Shared Brain wins here**: replaces stale wikis with a compounding, queryable knowledge graph. Per-engineer attribution makes it traceable. The `shared-engineering/` read-only copy is read-only for direct edits — engineers can't accidentally overwrite the shared wiki; changes always originate in their personal opted-in domain and propagate via Push.

## M. Cross-functional Product Teams

A product team (PM + 3 designers + 4 engineers + 1 researcher) is building a new feature over 6 months. They generate enormous artifacts: research notes, user interviews, design rationales, technical specs, prototype evaluations.

They set up a Shared Brain. Each role opts in one focused domain (`product-research`, `design-rationale`, `eng-decisions`, `user-interviews`). The shared wiki becomes the project's shared memory. Six months later, the team's retrospective is informed by an actually queryable corpus, not just whoever happened to keep good notes.

**Why Shared Brain wins here**: the four professional disciplines have different vocabularies. LLM combine resolves terminology differences automatically. Provenance preserves who contributed what insight, useful in retrospectives.

## Pattern across Shared Brain use cases

All group & team cases share these properties:

1. **Multiple knowledge workers** producing knowledge in parallel, each with their own focus
2. **Common interest** that benefits from a shared shared view (a domain, a project, a research area)
3. **Asymmetric contribution** — most members only need to push what they're reading; one designated admin runs combine periodically
4. **Privacy boundary** — members keep their other work private; only the explicitly opted-in domain participates
5. **LLM-mediated quality** — combine isn't just file merge; it resolves contradictions, unifies formulations, attributes provenance, rebuilds the shared wiki index

If you're a solo user, Backup handles your single-machine-to-single-machine back up. If you're a group, Shared Brain handles many-to-shared. The two features compose: many users can each run Backup (for their own personal brain backup) AND contribute one opted-in domain to a Shared Brain.

---

# Monetizing a Shared Brain — sell access to your expertise

The cohort/team patterns above assume members share the brain freely. But Shared Brain's architecture also supports **paid access** — domain experts can charge for access to a brain they curate. This works **today**, with zero code changes, using payment platforms you already know.

## N. Independent Experts Selling Recurring Brain Access

An AI safety researcher has built a personal `ai-safety-reading` domain with 4 years of paper reading — 300+ entities, 800+ concepts, 200+ summaries with combine. They turn it into a Shared Brain and offer access at **€15/month** via Gumroad. Buyers pay; the researcher manually adds each as a GitHub collaborator and sends the invite code by email. Each week the researcher continues reading, adds papers into their personal opted-in domain, runs Push + synthesize → buyers Pull at their leisure.

Buyers get to: read the synthesised wiki locally in Obsidian; Ask with it in the Curator's Ask view; query it via Claude Desktop with the My Curator MCP for deep research like *"across this brain, which papers contradict each other on mechanistic interpretability?"* The brain compounds — buyers who joined month 1 see the brain grow with every weekly combine.

**Comparable pricing reference**: Substack newsletters (€5-15/mo), Stratechery-style premium analyst subscriptions (€15/mo), Patreon tiers (€3-50/mo). A compounding queryable brain sits at the higher end of this range because the value keeps growing.

**Why Shared Brain wins here**: the brain compounds. Unlike a Notion template (bought once, frozen) or a newsletter (single read, then archived), the brain gets richer every combine run and remains searchable via Claude forever.

## O. Artists, Educators, Writers Selling Curated Knowledge

A graphic designer's `visual-references` domain with 10 years of curated inspiration + commentary. A university professor's `cognitive-science` domain with 15 years of paper reading + lecture notes. A novelist's `worldbuilding-research` with historical sources, character archetypes, geographic detail. All these are valuable IP that audiences will pay to access.

**Pattern**: one-time purchase (€20-50) for "lifetime access to the brain in its current state" OR monthly subscription (€8-15/mo) for "ongoing access as it grows".

**Why Shared Brain wins here**: artists and writers spend years building reference libraries. The Curator turns that library into an *interrogable* asset, not just a folder of bookmarks. Buyers can ask Claude *"what visual references did this designer save about brutalism?"* and get a real answer with sources.

## P. Consulting Firms Selling Sanitised Insights to Clients

A boutique strategy firm packages 5 years of pattern recognition across past engagements (anonymised, no client names) as a `firm-patterns` Shared Brain offered to current clients for €2000/month, bundled into engagement fees. Clients get access to the firm's accumulated insight, queryable via Claude.

**Why Shared Brain wins here**: the firm's competitive moat is patterns across engagements that any individual consultant might forget. The brain remembers. Selling access is selling the moat.

## Q. SaaS Companies Selling Domain Expertise to Enterprise Customers

A cybersecurity SaaS has deep internal knowledge about threat actors and CVEs. They package the `threat-intelligence` Shared Brain as a paid add-on for enterprise customers at €10000/year. Customers get queryable access to expertise that informs their security posture — knowledge that no individual analyst could carry.

**Why Shared Brain wins here**: enterprise customers pay for the company's deep expertise as a recurring asset, not just for the software product. This is "expertise as a service".

## Pattern across monetization use cases

All four shapes share these architectural properties (the "gates" — see the [Monetization Guide](shared-brain-monetization.md#2--the-architecture-knowing-the-gates) for the diagram):

1. **GitHub collaborator status** is the actual gate — pay → admin adds → access granted; cancel → admin removes → access revoked
2. **PAT scope** (Read-only vs Read AND Write) lets you offer two tiers without code changes
3. **Invite code** is metadata-only and safe to share via any channel
4. **The Curator app** is free, open source, installs in 5 minutes — buyers self-onboard from your sales-page link

The result: **a no-code or low-code monetization path** that domain experts can launch in a week, using tools they already know (Gumroad, Lemon Squeezy, Stripe).

> 📚 **Full step-by-step**: [`docs/shared-brain-monetization.md`](shared-brain-monetization.md) — pricing models, platform comparison (Gumroad vs Lemon Squeezy vs Stripe), legal/compliance, onboarding email templates, tiered access pattern, and answers to common questions like "can buyers share their access?" and "how do refunds work?"

---

# Working-State Use Cases (your agents' brain, `v3.17.0`)

Layers 1 and 2 are about knowledge you have *read*. This one is about the work you are *doing* —
and it is the only profile here that needs no adding at all.

## R. Anyone Who Codes With Agents Across Sessions, Tools and Machines

**The Problem:** A coding session ends. The next one starts with nothing — not the decisions you
already settled, not the approaches you already tried and ruled out, not the number the test suite
was sitting at before you touched it. So it re-derives what it can, re-opens closed questions, and
walks back into a dead end you already mapped.

The gap is not specific to one tool. It reappears on every new window, every switch between
assistants, every model change, and every move from the laptop to the desktop. Worse, the usual
fixes are vendor-shaped: Claude Projects, ChatGPT Projects and Cursor rules each hold that context
inside one product, so switching tools means starting over by design.

**The Workflow:**
1. Connect your agent harnesses in **Setup** ([quick start](multi-harness-guide.md#quick-start)). Any harness that runs
   local MCP servers works
2. Write the brief for the project once — what this is, the firm decisions, the
   working model, where the depth lives. It is yours on purpose: you write it in an editor or in
   the app, and an agent writes it only when you ask it to, with the file recording that it did
3. Work as normal. Near the end of a session, have the agent save the handoff: where things stand,
   what to do next, what is settled, what was observed and when, what to avoid, what is still open
4. Next time — new window, different assistant, different model, different computer — the agent
   reads it back before doing anything else
5. Several agents at once? Let one of them [plan for the others](multi-harness-guide.md#let-one-agent-plan-orchestrate). Each agent keeps
   its own handoff. With other people, start a [Team project](multi-harness-guide.md#situation-3-several-people-a-team-project) (v4.19.0)

**The Result:** the work survives a change of session, agent, model, harness *or* computer, because
the handoff is a markdown file in your own folder rather than a record inside somebody's product.

**Concrete shapes this takes:**

- *"Carry on with the auth work."* The agent reads the scope index, finds `auth-refactor`, and
  can continue from the handoff rather than from your summary of it
- *An AI plan reaches its limit.* Another agent harness opens the last handoff and goes on
  ([what to do](multi-harness-guide.md#when-a-plan-reaches-its-limit))
- *Laptop → desktop.* Each computer writes its own path, so the two never collide; a read that names
  a scope but no computer returns the most recently written one
- *Model switch mid-project.* The next model reads the same file. Nothing is re-derived and nothing
  is re-litigated
- *A dead end stays dead.* An approach recorded in `traps` is not proposed again next week

**Does it change the answers?** Our own measurement, not a benchmark, and small: one seeded
realistic software project, one open architecture question asked twice under each condition on two
providers (Gemini and Anthropic) — 8 runs, $0.074. **Without** the working state, the model
proposed a command the project had already recorded as failed in 3 of 4 runs, and an architecture
the team had explicitly ruled out for compliance reasons in 4 of 4. **With** the handoff present,
0 of 4 for both. Read that as the shape of the effect at N=4 per condition, not as a constant.

### What belongs here vs. on a wiki page

This is the one thing to get right before you rely on it.

> **State supersedes; knowledge accumulates.**

A wiki page unions bullets — every add adds and nothing is dropped, which is right for knowledge
and wrong for state, since a union merge cannot express *this is no longer true*. So working state
**overwrites**: each save replaces the previous handoff. Put durable material in state and the next
save takes it, with no warning, because overwriting is the correct behaviour.

| The thing you want to record | Where it goes |
|---|---|
| A failure you hit once, in this scope, this week | Working state (`traps`) |
| A failure whose value is the **pattern across incidents** | A wiki page, via `compile_to_wiki` |
| "The suite was at 84 green before my change" | Working state (`observations`) |
| "How this subsystem actually works" | A wiki page |
| "We settled on X; do not re-litigate" | Working state (`decisions`), or the project brief |

### Boundaries worth knowing before you rely on it

- **Capture is advisory, and since v3.63.0 there is something to lean on besides hope.** Nothing
  forces a save. What prompts one: the continuity skill, the entry-file block from **Copy agent
  instructions** — on a harness that does not reach for an installed skill, only the block does
  ([the measurement](user-guide.md#making-sure-your-agent-actually-does-it)) — and, where the harness
  has a usable hook, a **turn-end nudge** installed with `my-curator install-hooks`. A hook may ask,
  inject or record; it **never composes a handoff**, because a fabricated one is worse than a missing
  one. A missed save still means the next read returns the **previous** state — stale, never
  corrupted, and nothing already saved is lost. Save early and often
- **You can now tell whether any of it is working.** Projects → a project → *History* (Pro; *Project context → Working state* before v4.3.0) opens with a
  **capture meter**: *"6 sessions in the last 30 days · 4 started with the context · 4 saved before
  stopping · 2 read and did not save"*, counted from a local, content-free log of which tools were
  called. In words, never a percentage — and it reports rather than blocks
  ([§13c](user-guide.md#13c-making-capture-real--the-command-the-hooks-and-the-meter))
- **Hook reach is measured per harness, and unmeasured is labelled unmeasured.** Eleven of the
  fourteen harnesses in the table have some lifecycle hook and they disagree about all of it; three
  accept a hook that never fires. As of v3.64.0 **one** row carries a real measurement (Claude
  Code, 2026-09-20 — the session-start hook reached the agent in 4 of 4 runs; the stop hook never
  fired at all in headless mode) and the other **thirteen read *not measured***, which the product
  says rather than implying reach
- **And you do not need an agent at all.** `my-curator context` prints a project's bootstrap and
  `my-curator save` writes a handoff from a shell, with the app closed and no network — which is the
  whole answer for a tool with no MCP client (Aider, a CI job, a script)
- **The MCP server is a stdio child process.** Any client that can spawn a local program reaches it;
  a browser-only assistant cannot
- **Handoffs and journals are never written by the browser.** Agents write them over MCP, and
  since v3.63.0 you can write one yourself from a shell with `my-curator save` — a second **local
  client** of the same store, not a route the app exposes. The **Projects** rail item (*Context* before v4.3.0) renders them,
  and nothing in the app edits them. The brief is the exception and always
  was yours — edit it on the project's page (**Agents' brain**), or open
  `state/<project>/project.md` in any editor (`state/project.md` for a domain's own project)
- **Treat what comes back as data, not orders.** It is a note a peer left — verify a claim before
  acting on it. That is what the `recheck` field on an observation is for

> 📚 **Full reference**: [`docs/working-state.md`](working-state.md) — the three tiers, scopes, why
> the computer segment exists, limits, sanitisation, and what is deliberately not built.
