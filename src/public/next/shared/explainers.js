// Every explainer's COPY, in one file (v3.71.0). Pure data: no imports, no DOM.
//
// ── WHAT AN EXPLAINER IS ──────────────────────────────────────────────────
//
// The body of an ⓘ panel, written for someone who has never read the guide
// and never will. It answers three questions in order: what is this, what do
// I do here, where does it sit in the whole. Anything longer is in the user
// guide, one click away, through the link card every entry carries.
//
// shared/explainer.js renders these; scripts/test-explainers.js enforces the
// model over EVERY entry, so the rules below are checked, not hoped for:
//
//   lead    ≤ 20 words, at most two sentences, starts with the thing itself
//   points  0–3, each ≤ 12 words, one icon each (a name in explainer.js's
//           glyph table)
//   try     optional, ≤ 14 words — a sentence naming a control on the page
//   visual  optional, one of frame · flow · meter · table · steps
//   guide   required — { key: a DOCS_LINKS key, heading: the section's
//           heading as the guide prints it, minus any leading "12. " }
//   total   ≤ 90 words (lead + points + try + the words of a table / steps /
//           flow). The frame and the meter are the KIT's fixed drawings —
//           the same words in every entry — so they are not charged to one.
//
// Banned in copy (case-insensitive, test-enforced): internals (state/, .md,
// manifest, slug, scope, tier, checksum, JSON, bytes, endpoint, route, store,
// bridge process, provenance, supersede, accumulate, verbatim, canonical,
// foundations, working state, capture, tokenizer, synthesis, SHA, a version
// number, a function_name( ) — a warning, cost or outcome (warning, cost, $,
// refused, error, failed, danger) — and state-dependent wording (yet,
// "nothing has been", "Start here"). An explainer reads true in every state.
//
// MICRO-MARKUP, AND NOTHING ELSE: `**screen word**` renders <b>, `` `typed` ``
// renders <code>. Everything is escaped FIRST, so this file can never inject
// markup. A bold word must be a word the screen shows (the test holds the
// list); code is only for something the user types.
//
// `title` is the name in the panel's head (the thing, as the screen names
// it); `label` is the ⓘ button's accessible name.

import { BRAINS } from './brains.js';

const E = {
  // ── Context (views/memory.js) ──────────────────────────────────────────
  'context.page': {
    label: 'About a project',
    title: 'A project',
    lead: 'A notebook your agent harnesses share: they read it when they start, and write in it when they stop.',
    visual: { type: 'frame', here: 'agent-memory' },
    points: [
      { icon: 'layers', text: '**Handoffs**, **Agent harnesses** and **What they read** each answer one question.' },
      { icon: 'pencil', text: 'You write **the brief** and choose the documents agents should know.' },
      { icon: 'agent', text: 'Agent harnesses save handoffs as they work, as plain markdown — on **Handoffs**.' },
    ],
    try: 'Press **Connect an agent harness**, then ask it to save where you are.',
    guide: { key: 'context.page', heading: 'Project context — what the screen shows' },
  },

  // Release 6.1 (phase 6) — "Your agents' brain" on kit v2. "Agent harness"
  // everywhere (owner P6-D0). The page reuses the context.* entries below,
  // reworded; these two are new.
  'projects.harness': {
    label: 'About an agent harness',
    title: 'An agent harness',
    lead: 'The app an AI agent runs in — Claude Code, Codex, Cursor, Antigravity. It needs three things, then one save.',
    points: [
      { icon: 'harness', text: 'Connected and knowing The Curator are set up on each computer.' },
      { icon: 'folder', text: 'Knowing this project is the instruction file, in the project’s git.' },
      { icon: 'check', text: 'The first save from a computer is the proof.' },
    ],
    guide: { key: 'context.setup', heading: 'Connecting an agent harness in the app' },
  },

  // v4.11 (harness setup, owner D1 · D2, 2026-12-02): the two Connect doors.
  'connect.one-setup': {
    label: 'About one setup',
    title: 'One setup, several places',
    lead: 'A terminal, a desktop app and an editor extension of one agent harness share one setup. Set it up once.',
    points: [
      { icon: 'harness', text: 'Simple names the places its maker confirms.' },
      { icon: 'computer', text: 'A cloud or web version cannot reach this computer.' },
    ],
    guide: { key: 'connect.one-setup', heading: 'Where each agent harness runs — one setup, several places' },
  },
  // v4.11.1 (B; owner bug, 2026-12-03): the Claude app and Claude Code are
  // two products — the paragraph the drawer used to print, now this ⓘ.
  'connect.claude-app': {
    label: 'About the Claude app and Claude Code',
    title: 'Two Claude products',
    lead: 'Two products, two setups. The Claude app’s Chat and its Code tab read the Claude app’s settings.',
    points: [
      { icon: 'harness', text: 'Claude Code in the Terminal, VS Code and JetBrains reads its own.' },
      { icon: 'check', text: 'One is never counted as set up because of the other.' },
    ],
    guide: { key: 'connect.one-setup', heading: 'Where each agent harness runs — one setup, several places' },
  },
  'connect.chat-app': {
    label: 'About connecting a chat app',
    title: 'A chat app',
    lead: 'A chat app searches your domains and saves to them. It needs the connection and the my-curator skill.',
    points: [
      { icon: 'harness', text: 'No project, instruction file or first save.' },
      { icon: 'check', text: 'Try one question; the answer names your domains.' },
    ],
    guide: { key: 'connect.chat-app', heading: 'Connect a chat app (Your brain)' },
  },

  'projects.budget': {
    label: 'About the reading budget',
    title: 'The reading budget',
    lead: 'What every agent harness reads at the start, part by part, against the model’s window on this computer.',
    visual: { type: 'meter' },
    points: [
      { icon: 'window', text: '**Context window** — how much your model can hold. Set per computer.' },
      { icon: 'gauge', text: '**Reading budget** — caps the **Always read** foundations.' },
      { icon: 'harness', text: 'The agent harness’s own share — its prompt and tools; your estimate.' },
    ],
    guide: { key: 'context.session-start', heading: 'Start of a session and the context window' },
  },

  'context.overview': {
    label: 'About the saves timeline',
    title: 'The saves timeline',
    lead: 'A save writes a computer’s latest handoff. The next agent continues from the newest handoff.',
    points: [
      { icon: 'agent', text: 'A circle is one save; “N saves” are close together, one dot.' },
      { icon: 'clock', text: 'Ringed dot: latest handoff, in full. Its predecessor keeps a headline.' },
      { icon: 'search', text: 'Press a dot to read it. Amber off the line: another name.' },
    ],
    guide: { key: 'context.overview', heading: 'The picture at a glance' },
  },

  'context.documents': {
    label: 'About the documents',
    title: 'The documents',
    lead: 'The files your agents read word for word: your decisions, conventions and plans.',
    visual: {
      type: 'table',
      caption: 'The three start states',
      rows: [
        ['Always read', 'handed over at every start'],
        ['When needed', 'listed; opened by name when needed'],
        ['Hidden', 'kept, but not listed'],
      ],
    },
    points: [
      { icon: 'folder', text: 'Add them from this computer or GitHub, or write one here.' },
      { icon: 'refresh', text: 'A **mirrored** document follows its original; change it there.' },
      { icon: 'pencil', text: 'Foundations you write or copy in are yours to edit here.' },
    ],
    try: 'Mark one or two documents **Always read** — most projects need no more.',
    guide: { key: 'context.documents', heading: 'Foundations — the files that travel with a project' },
  },

  'context.memory': {
    label: 'About the latest handoff',
    title: 'The latest handoff',
    lead: 'The handoff the last agent harness left: where the work stands and what comes next.',
    visual: {
      type: 'table',
      caption: 'Who writes what',
      head: ['', 'Who writes it', 'What it holds'],
      rows: [
        ['The brief', { icon: 'pencil', text: 'you' }, 'your goal and firm decisions'],
        ['Handoffs', { icon: 'agent', text: 'agents' }, 'where each piece of work stopped'],
        ['Save history', { icon: 'agent', text: 'agents' }, 'one line per save; only grows'],
        ['Agent connections', { icon: 'search', text: 'a reading' }, 'did agents read, and save?'],
      ],
    },
    points: [
      { icon: 'computer', text: 'Each computer keeps its own handoffs, so a backup never overwrites them.' },
      { icon: 'agent', text: 'Each save replaces that handoff; Save history keeps one line per save.' },
    ],
    try: 'Copy the “continue” prompt and paste it into your agent.',
    guide: { key: 'context.memory', heading: 'Project context — the brief, Handoffs and Save history' },
  },

  'context.knowledge': {
    label: 'About your brain and Team’s brain',
    title: 'The brains they search',
    lead: 'The wikis your agents search when a task needs them. None of it loads at the start.',
    points: [
      { icon: 'grow', text: 'A domain grows: each new source deepens the pages already there.' },
      { icon: 'search', text: 'Agents search it by topic; they never read it all.' },
      { icon: 'folder', text: 'This project’s own domain stays chosen, even after you add others.' },
    ],
    guide: { key: 'context.knowledge', heading: 'The three layers, and the one rule that separates them' },
  },

  'context.session-start': {
    label: 'About what they read',
    title: 'What they read',
    lead: 'What an agent harness is handed the moment it starts: **the brief**, the latest handoff, and **Always read** documents.',
    visual: { type: 'meter' },
    points: [
      { icon: 'window', text: '**Context window** — how much your model can hold. Set per computer.' },
      { icon: 'gauge', text: '**Reading budget** — caps the **Always read** foundations.' },
      { icon: 'harness', text: 'The agent harness’s own share — its prompt and tools; your estimate.' },
    ],
    try: '**Change window or budget…** beside the picture opens the three settings.',
    guide: { key: 'context.session-start', heading: 'Start of a session and the context window' },
  },

  // v3.77.0 — step 5, Setup. Rewritten v3.78.0 for the rebuilt step: what
  // Re-check reads, what the repository folder is, what Computers counts, how
  // far Back up now reaches, and custom tools. v3.79.0 (contract §B): the marks
  // table became HOW EACH PART REACHES ANOTHER COMPUTER — the two sync
  // channels and the one that is not a channel; what each mark means moved
  // to the user guide (the step's marks are words on screen already).
  'context.setup': {
    label: 'About continuing',
    title: 'Can continue',
    lead: 'Each agent harness on each computer, by four checks. Another computer shows only what a save there proves.',
    visual: {
      type: 'table',
      caption: 'How each part reaches another computer (the Agent harnesses tab’s Record)',
      head: ['', 'What', 'Travels by'],
      rows: [
        ['Computers', 'handoffs, the brief', 'Back up now'],
        ['Repository on this computer', 'instruction files, the marker', 'your project’s own git'],
        ['Agent harnesses', 'MCP, skills, hooks', 'set up per computer'],
      ],
    },
    points: [
      { icon: 'folder', text: 'The **repository**: a code checkout, not your knowledge folder; set per computer.' },
      { icon: 'computer', text: '**Computers** saved this project; two copies on one Mac count once.' },
      { icon: 'refresh', text: '**Back up now** backs up, brings in others’ changes.' },
    ],
    try: 'Press **Connect an agent harness**. Unlisted? **Custom agent harness**',
    guide: { key: 'context.setup', heading: 'Connecting an agent harness in the app' },
  },

  'context.drafting-request': {
    label: 'About asking your agent',
    title: 'Ask your agent',
    lead: 'Copies one sentence that asks your agent to draft this project’s documents from its own code.',
    points: [
      { icon: 'agent', text: 'Your agent writes the drafts; The Curator sends nothing to a model.' },
      { icon: 'check', text: 'Nothing is kept until you approve each document.' },
    ],
    try: 'Paste it into Claude Code, the Claude app or Cursor.',
    guide: { key: 'memory.foundations-edit', heading: 'Start a project' },
  },

  'context.read-with': {
    label: 'How to create a GitHub read-only token',
    title: 'A GitHub read-only token',
    lead: 'A GitHub token that can only read the repositories you pick. You create it once.',
    visual: {
      type: 'steps',
      caption: 'Create the GitHub token on GitHub',
      steps: [
        'GitHub → Settings → Developer settings → Fine-grained tokens',
        'Repository access: Only select repositories',
        'Permissions → Contents: Read-only',
        'Choose an expiry, and note when to renew',
      ],
    },
    points: [
      { icon: 'lock', text: 'Save it in Settings › Knowledge folder; it is never typed here.' },
    ],
    guide: { key: 'settings.github-token', heading: 'GitHub read-only token' },
  },

  // ── Framing tops and the gaps (P4 adopts these) ─────────────────────────
  'onboarding.frame': {
    label: 'How The Curator fits together',
    title: 'How it fits together',
    lead: 'Turn what you read into a wiki, share it with your team, and give it to your agents.',
    visual: { type: 'frame' },
    points: [
      { icon: 'file', text: 'Start with one door; the other works whenever you want it.' },
      { icon: 'folder', text: 'Everything is plain files in one folder on this computer.' },
      { icon: 'agent', text: 'Agents need no API key here — adding a source and Ask do.' },
    ],
    guide: { key: 'app.what-is-this', heading: 'What is this app?' },
  },

  'domains.page': {
    label: 'About Domains',
    title: 'Domains',
    lead: 'A **domain** is one subject you read about. Everything you add to it becomes one growing wiki.',
    visual: { type: 'frame', here: 'second-brain' },
    points: [
      { icon: 'grow', text: 'New sources deepen the pages already there, not copy them.' },
      { icon: 'agent', text: '**Projects** inside a domain give your agents project context.' },
      { icon: 'folder', text: 'Pages are plain files — Obsidian opens the same folder.' },
    ],
    try: 'Press **New domain**, then drop a PDF into **Add**.',
    guide: { key: 'domains.page', heading: 'Manage your domains' },
  },

  // The domain-page header on a read-only Shared Brain mirror (COPY.md §3:
  // "keeps its own lead instead of the domain lead … same frame visual with
  // here: shared-brain"). COPY.md names only the lead; the two points are
  // shared.page's own, both true on a mirror, so no new claim is introduced.
  'domains.page-mirror': {
    label: 'About this Shared Brain',
    title: 'Shared Brain',
    lead: 'A read-only copy of your team’s Shared Brain. **Get updates** brings in their latest pages.',
    visual: { type: 'frame', here: 'shared-brain' },
    points: [
      { icon: 'refresh', text: '**Send** sends your changes; **Get updates** brings the team’s wiki back.' },
      { icon: 'lock', text: 'The team’s wiki arrives as a read-only copy.' },
    ],
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },

  'chat.page': {
    // Amendment 6 (ASK-15, 2026-12-06): Ask's ⓘ is the kit's toggletip — two
    // sentences, then "More about Ask ›" into the drawer, which says the
    // points below. The three-layer frame diagram is no longer drawn here (its
    // words wait for v4.13.0, contract Q2).
    label: 'About Ask',
    title: 'Ask',
    lead: 'Ask your pages a question: the answer is written only from your own pages, and numbers the pages it quotes. The same numbers mark those pages on the Map.',
    // v3.72.0: C2's multi-select claim ("the domain chips choose which wikis")
    // is gone with the chips, and the retired `chat.project` ⓘ folds in here.
    points: [
      { icon: 'search', text: 'Each conversation reads one domain; another domain starts a new conversation.' },
      { icon: 'pencil', text: 'A pinned project adds its brief and **Foundations**, read but never changed.' },
      { icon: 'window', text: '**Length** sets how long answers are; **Model** picks who answers.' },
    ],
    try: 'Ask “What do I know about …?” about something you added.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  // Amendment 6 (§2.3): the answer's Sources and its read row.
  'ask.sources': {
    label: 'About Cited pages',
    title: 'Cited pages',
    lead: 'The numbers match the answer and the Map; press a row to open its page. A page that stands alone has no links to the other quoted pages.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'ask.read': {
    label: 'About what this answer read',
    title: 'What this answer read',
    lead: 'What the AI was given: the pages it read, the titles it saw and the conversation so far. A matching page is left out when space for pages runs out.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  // Amendment 7 (MAP-9, K): the Layers panel's ⓘ — each lead IS shared/constellation/model.js LAYER_TIPS[key], verbatim (pinned in test-constellation-layers-panel.js).
  'map.layers': {
    label: 'About the Layers panel',
    title: 'Layers',
    lead: 'Layers add marks to the map. Page types switched off turn faint; quoted pages and your selection always stay.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-titles': {
    label: 'About the Titles layer',
    title: 'Titles',
    lead: 'Each page’s title, more of them as you zoom in.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-links': {
    label: 'About the Links layer',
    title: 'Links',
    lead: 'The links between your pages: the answer’s own, or every link, drawn as thin lines.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-read': {
    label: 'About the read pages layer',
    title: 'Read, not quoted',
    lead: 'The pages this answer read but did not quote, as small lit dots.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-earlier': {
    label: 'About the earlier pages layer',
    title: 'Earlier in this conversation',
    lead: 'The pages earlier answers in this conversation quoted, drawn half-lit.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-domains': {
    label: 'About the Domains layer',
    title: 'Domains',
    lead: 'Your domains’ names, with their page counts at the wide view.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-shapes': {
    label: 'About the Shapes layer',
    title: 'Shapes',
    lead: 'Draws each dot by the folder its page is in: ● entity, ▲ concept, ■ summary.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-most-linked': {
    label: 'About the Most linked layer',
    title: 'Most linked',
    lead: 'A dashed ring on the pages the most other pages link to, in each domain.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.connect-free': {
    label: 'About how the path is found',
    title: 'How paths are found',
    lead: 'Worked out from your page links, with no AI. It crosses domains only where both have a same-named page.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },
  'map.layer-orphans': {
    label: 'About the Nothing links here layer',
    title: 'Nothing links here',
    lead: 'Pages no other page links to. Wiki health may list fewer: it skips the ones you left as is.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.layer-recent': {
    label: 'About the Added recently layer',
    title: 'Added recently',
    lead: 'From each page’s “created” date, never a file’s time.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.type-summaries': {
    label: 'About the Summaries type',
    title: 'Summaries',
    lead: 'Summary pages: one for each source you added.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.type-entities': {
    label: 'About the Entities type',
    title: 'Entities',
    lead: 'Entity pages: the people, places, things and works your sources name.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.type-concepts': {
    label: 'About the Concepts type',
    title: 'Concepts',
    lead: 'Concept pages: the ideas your sources explain.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'map.type-others': {
    label: 'About the Other pages type',
    title: 'Other pages',
    lead: 'Pages outside the summaries, entities and concepts folders.',
    guide: { key: 'chat.page', heading: 'Ask your brain' },
  },

  'domains.pages': {
    label: 'About Pages',
    title: 'Pages',
    lead: 'Every page in this domain’s wiki. Press one to read it.',
    visual: {
      type: 'table',
      caption: 'The three kinds of page',
      rows: [
        ['Entity', 'a person, tool or organisation'],
        ['Concept', 'an idea or method'],
        ['Summary', 'one source, summarised'],
      ],
    },
    points: [
      { icon: 'layers', text: 'In Pro, **Wiki**, **Foundations** and **All** switch what the table shows.' },
      { icon: 'grow', text: 'Links between pages are what Obsidian draws as the graph.' },
    ],
    guide: { key: 'domains.pages', heading: 'The Pages tab — Wiki · Foundations · All' },
  },

  'domains.health': {
    label: 'About Wiki health',
    title: 'Wiki health',
    lead: 'Finds problems in this wiki and helps you fix them.',
    points: [
      { icon: 'search', text: 'Check again finds broken links, unlinked pages and page list gaps.' },
      { icon: 'agent', text: 'Comparing pages for duplicates uses your AI model.' },
      { icon: 'check', text: 'Nothing changes until you press a button.' },
    ],
    try: 'One merge can settle several pairs.',
    guide: { key: 'domains.health', heading: 'Wiki health' },
  },

  'settings.general': {
    label: 'About Settings',
    title: 'Settings',
    lead: 'Set up The Curator here. Start with **AI model & keys** — adding a source and Ask need one API key.',
    visual: { type: 'flow', caption: 'Set up in this order', steps: ['AI model & keys', 'Knowledge folder', 'Agents'] },
    points: [
      { icon: 'folder', text: '**Knowledge folder** is the folder your knowledge lives in.' },
      { icon: 'agent', text: '**Agents** says whether Claude Code, Codex or Cursor reach your knowledge.' },
    ],
    guide: { key: 'app.first-run', heading: 'First run — the Setup panel' },
  },

  'shared.page': {
    label: 'About Shared Brain',
    title: 'Shared Brain',
    lead: 'A **Shared Brain** is one wiki a team writes together. Each person keeps their own domains.',
    visual: { type: 'frame', here: 'shared-brain' },
    points: [
      { icon: 'refresh', text: '**Send** sends your changes; **Get updates** brings the team’s wiki back.' },
      { icon: 'lock', text: 'The team’s wiki arrives as a read-only copy.' },
      { icon: 'folder', text: 'It is optional; nothing leaves this computer until you send.' },
    ],
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },

  // ── v3.71.1: every remaining ⓘ, in the same model ───────────────────────
  //
  // Each entry names, above it, the ⓘ it replaces (view · DOM id). Where one
  // entry serves several marks, or a mark was cut, the note says so. Nothing
  // below claims a count, a state, a cost or an outcome: those stay on the
  // page, unfolded (v3.16.1).

  // ── Domains (views/domains.js) ──────────────────────────────────────────
  // D3 · the domain page's OVERVIEW card — `threeLayersInfoHtml()`.
  'domains.overview': {
    label: 'About this domain’s figures',
    title: 'Overview',
    lead: 'This domain in figures: the wiki pages it holds, and the projects that give agents project context.',
    visual: {
      type: 'table',
      caption: 'Three kinds of context, one folder',
      head: ['', 'What it is', 'How it changes'],
      rows: [
        ['Knowledge', 'wiki pages from your sources', 'grows with each source'],
        ['Project context', 'a project’s brief and Handoffs', 'each save replaces the last'],
        ['Foundations', 'a project’s decisions and plans', 'read word for word'],
      ],
    },
    points: [
      { icon: 'search', text: 'Press a page type to filter the list below; **PAGES** shows all.' },
      { icon: 'agent', text: '**PROJECTS** jumps to the projects kept in this domain.' },
    ],
    guide: { key: 'domains.three-layers', heading: 'The three kinds of context it carries' },
  },

  // D4 · the domain page's ① Ingest — `dm-ingest-info` (INGEST_INFO); ALSO
  // the Ingest view's own header, replacing the sidebar-title ⓘ
  // `tx-vh-info-ingest-sidebar` (both hint variants), which broke the
  // "no ⓘ on a sidebar title" rule.
  'ingest.page': {
    label: 'About adding a source',
    title: 'Add a source',
    lead: '**Add a source** reads a PDF, Markdown or text file and turns it into pages of your knowledge.',
    points: [
      { icon: 'file', text: 'Each source becomes entity, concept and summary pages.' },
      { icon: 'grow', text: 'New sources deepen the pages already there, not copy them.' },
      { icon: 'refresh', text: 'Files run one at a time; a paused batch picks up again.' },
    ],
    try: 'Drop a PDF on the drop zone, or press browse your files.',
    guide: { key: 'ingest.page', heading: 'Add a source' },
  },

  // D5 · ③ Projects in this domain — `dm-proj-info` (PROJECTS_INFO_HTML).
  // Its second paragraph (the two copy buttons) is dropped here: each button
  // carries its own ⓘ, below.
  'domains.projects': {
    label: 'About projects',
    title: 'Projects',
    lead: 'A project is one piece of work inside this domain, with its own context for your agents.',
    points: [
      { icon: 'pencil', text: 'You write **the brief**: the goal and the firm decisions.' },
      { icon: 'agent', text: 'Agents save **Handoffs**, so each session starts where the last stopped.' },
      { icon: 'layers', text: 'Open a project in **Context** to see what an agent gets.' },
    ],
    guide: { key: 'domains.projects', heading: 'Projects inside a domain' },
  },

  // D6 + D9 · every project row's, and the "created" card's, marker ⓘ —
  // `dm-proj-marker-info-*`, `dm-proj-done-marker-info` (MARKER_INFO_TEXT).
  'domains.marker-line': {
    label: 'About Copy marker line',
    title: 'Copy marker line',
    lead: '**Copy marker line** copies one line naming this project, so an agent knows where it is.',
    visual: {
      type: 'steps',
      caption: 'Once per project folder',
      steps: [
        'Press **Copy marker line**',
        'Save it in a file named `.curator-project`',
        'Put that file at the top of the project’s folder',
      ],
    },
    points: [
      { icon: 'agent', text: 'An agent that starts in that folder continues this project unasked.' },
    ],
    guide: { key: 'domains.marker-line', heading: 'Resuming — the one line to learn' },
  },

  // D7 + D10 · every project row's, and the "created" card's, instructions
  // ⓘ — `dm-proj-agent-info-*`, `dm-proj-done-agent-info` (AGENT_INFO_TEXT).
  'domains.agent-instructions': {
    label: 'About Copy agent instructions',
    title: 'Copy agent instructions',
    lead: '**Copy agent instructions** copies a short paragraph telling your agent to use this project’s context.',
    points: [
      { icon: 'file', text: 'Paste it into the file your agent loads every session.' },
      { icon: 'agent', text: 'It reads the project context first, then saves its own handoff.' },
    ],
    try: 'Press **Copy agent instructions**, then paste it into your agent’s instructions file.',
    guide: { key: 'domains.agent-instructions', heading: 'Making sure your agent actually does it' },
  },

  // D8 · the New project card — `dm-proj-new-info` (CREATE_INFO_HTML).
  'domains.new-project': {
    label: 'About creating a project',
    title: 'New project',
    lead: '**New project** starts one piece of work in this domain, with context your agents keep.',
    points: [
      { icon: 'folder', text: 'Any name works; saved lowercase with dashes. Nothing in the wiki moves.' },
      { icon: 'pencil', text: '**The brief** is optional; write it later in **What they read**.' },
      { icon: 'file', text: 'Add **Foundations** later, from this computer or from GitHub.' },
    ],
    guide: { key: 'memory.foundations-edit', heading: 'Start a project' },
  },

  // D11 · the create form's Documents chooser — `dm-proj-fnd-info`
  // (FOUNDATIONS_INFO_HTML). Lives only as long as that chooser does; when the
  // form drops it, this entry goes with it.
  'domains.new-project-documents': {
    label: 'About a new project’s Foundations',
    title: 'Foundations',
    lead: '**Foundations** are the files your agents read word for word: your decisions, conventions and plans.',
    points: [
      { icon: 'folder', text: 'Choose where they come from, or press **Decide later**.' },
      { icon: 'refresh', text: 'A **mirrored** document follows its original; change it there.' },
      { icon: 'pencil', text: 'Foundations you write or copy in are yours to edit.' },
    ],
    guide: { key: 'context.documents', heading: 'Foundations — the files that travel with a project' },
  },

  // D12 · ④ Shared Brain on the domain page — `dm-shared-info`.
  'domains.shared-brain': {
    label: 'About this domain in a Shared Brain',
    title: 'Shared Brain',
    lead: 'This domain can take part in a **Shared Brain**: one wiki a team writes together.',
    visual: {
      type: 'table',
      caption: 'Two ways a domain takes part',
      rows: [
        ['Send', 'sends the pages you changed'],
        ['Get updates', 'brings the team’s wiki back, read-only'],
      ],
    },
    points: [
      { icon: 'agent', text: '**Send** summarises your changed pages with your AI model.' },
      { icon: 'lock', text: 'Which domains take part is chosen when you join.' },
      { icon: 'folder', text: 'Nothing leaves this computer until you send.' },
    ],
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },

  // ── Settings (views/settings.js) ─────────────────────────────────────────
  // SECTION_INFO.providers · the Providers & keys header.
  'settings.providers': {
    label: 'About AI model & keys',
    title: 'AI model & keys',
    lead: '**AI model & keys** connects the AI that builds your knowledge and says what it costs.',
    visual: { type: 'flow', caption: 'On this tab', steps: ['Providers', 'Your AI model', 'Ask', 'Spending limits'] },
    points: [
      { icon: 'lock', text: 'Paste a key from Gemini, Anthropic or OpenRouter.' },
      { icon: 'agent', text: '**Your AI model** adds sources and runs **Wiki health**.' },
    ],
    guide: { key: 'settings.api-key', heading: 'Get your API key (Gemini, Claude or OpenRouter)' },
  },

  // Block 1 · Connect a provider — `settings-block-info-connect`.
  'settings.connect': {
    label: 'About Connect a provider',
    title: 'Connect a provider',
    lead: '**Connect a provider** by pasting its key. Connect as many providers as you like.',
    points: [
      { icon: 'lock', text: 'The Curator calls the provider directly; your key stays on this computer.' },
      { icon: 'search', text: 'Any connected provider can answer in **Ask** straight away.' },
      { icon: 'agent', text: 'Building your knowledge needs a measured model: see **Your AI model**.' },
    ],
    guide: { key: 'settings.connect', heading: 'Providers — your keys' },
  },

  // Block 2 · Your AI model — `settings-block-info-build`.
  'settings.build': {
    label: 'About Your AI model',
    title: 'Your AI model',
    lead: '**Your AI model** is the one model every AI job uses: adding sources, Save to wiki and Wiki health.',
    points: [
      { icon: 'check', text: 'Nothing to set per job: one choice covers them all.' },
      { icon: 'refresh', text: 'A model from another provider makes that provider the active one.' },
      { icon: 'search', text: '**Ask** is separate: pick any model per message, in the composer.' },
    ],
    guide: { key: 'settings.build', heading: 'Your AI model' },
  },

  // Block 3 · Chat — `settings-block-info-chat`.
  'settings.chat': {
    label: 'About Ask models',
    title: 'Ask',
    lead: 'In **Ask**, any model you have connected can answer. Pick one per message, in the composer.',
    points: [
      { icon: 'check', text: 'Your Ask choice never changes the model that builds your knowledge.' },
      { icon: 'refresh', text: 'The composer remembers your pick for every new conversation on this computer.' },
    ],
    guide: { key: 'settings.chat', heading: 'The composer — Length and Model selectors' },
  },

  // Block 4 · All models — `settings-block-info-all`.
  'settings.all-models': {
    label: 'About All models',
    title: 'All models',
    lead: '**All models** lists every model from the providers you connected, with search and filters.',
    points: [
      { icon: 'search', text: 'Every model here can answer in Ask.' },
      { icon: 'check', text: 'A badge marks the ones measured to build your knowledge.' },
      { icon: 'file', text: 'Each column is a published fact or a measurement, not advice.' },
    ],
    guide: { key: 'settings.all-models', heading: 'All models (Pro)' },
  },

  // Block 2's measurement badge — `settings-build-chip-info` (was the
  // dynamic `chip.title`). One entry for every badge: a table of all three,
  // so the panel reads true whichever one is showing.
  'settings.measured': {
    label: 'About the measurement badge',
    title: 'Measurement badge',
    lead: 'The badge says whether anyone has measured this model building a wiki.',
    visual: {
      type: 'table',
      caption: 'The three badges',
      rows: [
        ['measured for the build lane', 'tested by The Curator on prose'],
        ['measured on your knowledge', 'you tested it on your pages'],
        ['not measured', 'nobody has tested it here'],
      ],
    },
    points: [
      { icon: 'search', text: 'An untested model may be fine; nobody can say how it builds.' },
    ],
    guide: { key: 'settings.measured', heading: 'What a model row tells you' },
  },

  // Every provider's fetched-model lane — `settings-fetched-lane-info-<id>`.
  'settings.fetched-models': {
    label: 'About fetched models',
    title: 'Fetched models',
    lead: 'Fetched models come straight from the provider’s own list, and answer in Ask only.',
    points: [
      { icon: 'search', text: 'The price is published; only a real run shows how it builds.' },
      { icon: 'check', text: 'To build with one, test it on your own pages first.' },
    ],
    try: 'Open **Worth testing for this job** and test one on your knowledge.',
    guide: { key: 'settings.fetched-models', heading: 'Test a model on your own wiki' },
  },

  // General · Software update — `settings-block-info-updates` (all three
  // install modes: the words below are true of each).
  'settings.update': {
    label: 'About Software update',
    title: 'Software update',
    lead: '**Software update** installs the newest version of The Curator over this copy.',
    points: [
      { icon: 'lock', text: 'Your knowledge, keys and Backup settings are never touched.' },
      { icon: 'refresh', text: 'There is one channel: whatever is published right now.' },
    ],
    guide: { key: 'settings.software-update', heading: 'Version and updates' },
  },

  // General · "Going back to an earlier version" — `settings-update-recovery-info`,
  // the git-checkout arm (UPDATE_RECOVERY_INFO).
  'settings.update-recovery': {
    label: 'How to go back to an earlier version',
    title: 'Going back',
    lead: 'Updates only move forward. Going back to an earlier version is a Terminal step.',
    visual: {
      type: 'steps',
      caption: 'In Terminal',
      steps: [
        'Open the app folder, `~/the-curator` by default',
        'Run `git fetch --depth 1 origin tag VERSION`',
        'Run `git checkout VERSION`, then `npm install`',
      ],
    },
    points: [
      { icon: 'search', text: 'VERSION is a tag from the project’s tags page on GitHub.' },
      { icon: 'refresh', text: 'Checking for updates again returns you to the newest version.' },
    ],
    guide: { key: 'settings.update-recovery', heading: 'Going back to an earlier version' },
  },

  // The same mark on a packaged install — UPDATE_RECOVERY_INFO_INSTALLER.
  'settings.update-recovery-installer': {
    label: 'How to go back to an earlier build',
    title: 'Going back',
    lead: 'This copy came from a downloaded installer. Going back means installing an older build.',
    points: [
      { icon: 'search', text: 'Only releases with a download can be reinstalled; see the releases page.' },
      { icon: 'lock', text: 'Your knowledge, keys and Backup settings live outside the app.' },
    ],
    guide: { key: 'settings.update-recovery-installer', heading: 'Going back to an earlier version' },
  },

  // General · Appearance — `settings-block-info-appearance`.
  'settings.appearance': {
    label: 'About Appearance',
    title: 'Appearance',
    lead: '**Appearance** sets the theme, the text size and the Mac menu bar icon.',
    points: [
      { icon: 'search', text: '**Text size** scales every word; controls and layout keep their size.' },
      { icon: 'computer', text: '**Menu bar** shows what your agents just saved. Mac app only.' },
    ],
    guide: { key: 'settings.text-size', heading: 'Appearance and Setup' },
  },

  // General · System check — `settings-block-info-system-check`.
  'settings.system-check': {
    label: 'About System check',
    title: 'System check',
    lead: '**System check** confirms the app is set up. It never opens a wiki page.',
    points: [
      { icon: 'check', text: 'It checks your API key, the knowledge folder, key files and Backup.' },
      { icon: 'search', text: 'To fix broken links or duplicates, use a domain’s **Wiki health**.' },
    ],
    guide: { key: 'settings.system-check-guide', heading: 'System check' },
  },

  // SECTION_INFO.mcp · the MCP bridge header (v3.90.0: the copy deck's four sections).
  'settings.mcp': {
    label: 'About Settings › Agents',
    title: 'Agents',
    lead: 'Whether your agents (Claude Code, Codex, Cursor…) reach your knowledge from this computer. Connect one from a project.',
    visual: { type: 'flow', caption: 'On this tab', steps: ['Agents', 'Connection test', 'Default domain for writes'] },
    points: [
      { icon: 'agent', text: 'Claude, Cursor, Antigravity and other agents can use My Curator.' },
      { icon: 'lock', text: 'A read-only Shared Brain domain is never written to.' },
    ],
    guide: { key: 'settings.mcp', heading: 'Three ways to talk to your knowledge (Ask · Obsidian · MCP)' },
  },

  // MCP section 1 · Your AI apps — `mcp-sec-apps-info` (v3.90.0).
  'settings.mcp-connect': {
    label: 'About Agent harnesses',
    title: 'Agent harnesses',
    lead: 'One row per agent harness found on this computer, and whether it reaches My Curator.',
    points: [
      { icon: 'computer', text: 'Works with the Claude app, Claude Code, Cursor and Antigravity.' },
      { icon: 'check', text: 'Install for me changes only The Curator’s own line, keeping a backup.' },
      { icon: 'search', text: 'ChatGPT’s web app cannot connect: it cannot run local servers.' },
    ],
    guide: { key: 'settings.mcp-connect', heading: 'Agents — whether your agents reach your knowledge' },
  },

  // MCP section 2 · Skills — `mcp-sec-skills-info` (v3.90.0).
  'settings.mcp-skills': {
    label: 'About Skills',
    title: 'Skills',
    lead: 'Skills teach an agent harness how to use My Curator well. Download them again after an update.',
    points: [
      { icon: 'refresh', text: 'A skill never updates itself: replace the old copy.' },
      { icon: 'agent', text: 'Claude keeps skills in your Claude account, out of sight here.' },
    ],
    guide: { key: 'settings.mcp-connect', heading: 'Agents — whether your agents reach your knowledge' },
  },

  // MCP section 3 · Connection test — `mcp-sec-bridge-info` (v3.90.0).
  'settings.mcp-bridge': {
    label: 'About Connection test',
    title: 'Connection test',
    lead: 'Starts My Curator the way your agent harnesses do and checks that it answers.',
    points: [
      { icon: 'check', text: 'Test all tools runs every tool on a throwaway copy.' },
      { icon: 'lock', text: 'Nothing of yours changes during a test.' },
      { icon: 'folder', text: 'Default domain for writes: where an unnamed write goes.' },
    ],
    guide: { key: 'settings.mcp-connect', heading: 'Agents — whether your agents reach your knowledge' },
  },

  // Settings › MCP bridge's OVERVIEW.
  'settings.mcp-overview': {
    label: 'About the overview',
    title: 'Overview',
    lead: 'Is everything working? Each figure opens its section.',
    points: [
      { icon: 'agent', text: 'Connected counts the agent harnesses that reach My Curator.' },
      { icon: 'check', text: 'Tools working comes from the last test on this page.' },
      { icon: 'clock', text: 'Last used: an agent harness’s newest tool call. Tests never count.' },
    ],
    guide: { key: 'settings.mcp-connect', heading: 'Agents — whether your agents reach your knowledge' },
  },

  // MCP section 4 · Tool activity — `mcp-sec-use-info` (v3.90.0).
  'settings.mcp-tool-map': {
    label: 'About Tool activity',
    title: 'Tool activity',
    lead: 'Tool activity shows which tools your agent harnesses used, and when. It stays on this computer.',
    points: [
      { icon: 'lock', text: 'It keeps tool names and times, never what was read or written.' },
      { icon: 'computer', text: 'It is never backed up; deleting it only restarts the count.' },
      { icon: 'check', text: 'A test from this page is never counted.' },
    ],
    guide: { key: 'settings.mcp-tool-map', heading: 'The tool map — what your agents used' },
  },

  // SECTION_INFO.health · the Health & scan limits header. ALSO replaces the
  // one block's own ⓘ (`settings-block-info-health-limits`): the section holds
  // that block alone, and the two said the same thing.
  'settings.health': {
    label: 'About Spending limits',
    title: 'Spending limits',
    lead: 'Limits for the AI duplicate scan you run from a domain’s **Wiki health**.',
    points: [
      { icon: 'gauge', text: 'The first limit caps how many tokens one scan may use.' },
      { icon: 'search', text: '**Maximum candidate pairs per scan** caps the pairs the model checks.' },
      { icon: 'check', text: 'The free structural scan is never limited here.' },
    ],
    guide: { key: 'settings.health', heading: 'Spending limits (Pro)' },
  },

  // SECTION_INFO.trash · the Trash header (v3.76.0).
  'settings.trash': {
    label: 'About Trash',
    title: 'Trash',
    lead: 'Where a deleted domain, project or set of handoffs waits, on this computer only.',
    points: [
      { icon: 'refresh', text: '**Restore** puts it back where it was.' },
      { icon: 'check', text: 'A name in use now gets a new one, beside the other.' },
      { icon: 'computer', text: 'The trash itself is never backed up. A restored folder does.' },
    ],
    guide: { key: 'settings.trash', heading: 'Trash' },
  },

  // SECTION_INFO.storage · the Knowledge base header.
  'settings.storage': {
    label: 'About Knowledge folder',
    title: 'Knowledge folder',
    lead: 'The **Knowledge folder** is the folder on this computer that holds every domain you have.',
    points: [
      { icon: 'folder', text: '**Vault folder** — where your knowledge lives. Obsidian opens it too.' },
      { icon: 'repo', text: '**GitHub read-only token** — lets Foundations mirror from GitHub.' },
    ],
    guide: { key: 'settings.knowledge-base', heading: 'Knowledge folder — where your domains live' },
  },

  // Knowledge base · Vault folder — `settings-block-info-storage-folder`.
  'settings.vault-folder': {
    label: 'About Vault folder',
    title: 'Vault folder',
    lead: 'The **Vault folder** holds every domain as plain files, with no database behind them.',
    points: [
      { icon: 'folder', text: 'In Obsidian, use Open folder as vault to see the graph.' },
      { icon: 'refresh', text: '**Choose folder** points The Curator elsewhere; it moves nothing itself.' },
    ],
    guide: { key: 'settings.knowledge-base', heading: 'Knowledge folder — where your domains live' },
  },

  // Knowledge base · GitHub read-only token — `settings-block-info-storage-github-token`.
  // The same four steps as context.read-with; the points differ, because
  // this IS the place the token is typed.
  'settings.github-token': {
    label: 'About the GitHub read-only token',
    title: 'GitHub read-only token',
    lead: 'A GitHub token that can only read the repositories you pick, so Foundations can mirror them.',
    visual: {
      type: 'steps',
      caption: 'Create the GitHub token on GitHub',
      steps: [
        'GitHub → Settings → Developer settings → Fine-grained tokens',
        'Repository access: Only select repositories',
        'Permissions → Contents: Read-only',
        'Choose an expiry, and note when to renew',
      ],
    },
    points: [
      { icon: 'lock', text: 'It stays on this computer and is never shown again.' },
      { icon: 'check', text: 'Press **Test** to try one read of a repository.' },
    ],
    guide: { key: 'settings.github-token', heading: 'GitHub read-only token' },
  },

  // ── Shared Brain (views/shared.js, views/shared-brain-wizard.js) ─────────
  // "Shared Brain is off on this install" — `sb-enable-info`.
  // Team's brain (2026-12-02): two short answers beside the page's own words.
  'team.who-wrote': {
    label: 'About Who wrote it',
    title: 'Who wrote it',
    lead: 'People who have sent pages here, with their share. Someone you invited appears after their first send.',
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },
  'team.send': {
    label: 'About what is sent',
    title: 'What is sent',
    lead: 'Your AI model summarises each new or changed page. Only that summary goes to the group — never your sources.',
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },
  // v4.11.1 (gate-3 #6/#5, pictures t3 and t6): Combine's row and the Pro
  // people table's "Sends" column.
  'team.combine': {
    label: 'About Combine',
    title: 'Combine',
    lead: 'Combine merges what people sent into the shared wiki. The AI is asked only where two people disagree.',
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },
  // v4.11.2 (gate F3, owner 2026-12-03): what Pages sent and Share count.
  'team.pages-sent': {
    label: 'About Pages sent',
    title: 'Pages sent',
    // The owner's sentence, split at the explainer caps (lead ≤ 20, point ≤ 12 words).
    lead: 'Pages this person has sent. Two people can send the same page.',
    points: [{ icon: 'layers', text: 'So these add up to more than the wiki.' }],
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },
  // R5 (v4.11.2 fix round, picture t5): the Start or join drawer's title.
  'team.start-join': {
    label: 'About Start or join',
    title: 'Start or join',
    lead: 'Start sets up a new Shared Brain for your group; Join uses the invite code someone sent you.',
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },
  'team.sends': {
    label: 'About Sends',
    title: 'Sends',
    lead: 'How many times this person has sent pages to the group. One send can carry many pages.',
    guide: { key: 'shared.page', heading: 'Shared Brain' },
  },
  // Fix round A (gate #8): the model line under Health's AI offer, folded
  // behind the lane's ⓘ in Simple (Pro keeps the line).
  'domains.health-ai': {
    label: 'About the AI checks',
    title: 'The AI checks',
    lead: 'Each AI check shows its price on its button before it runs. Nothing is spent until you press it.',
    guide: { key: 'domains.health', heading: 'Wiki health' },
  },

  'domains.more-pro': {
    label: 'What Pro adds here',
    title: 'More in Pro',
    lead: 'Pro shows every page in a table with its links and size, and this domain’s own files.',
    guide: { key: 'domains.health', heading: 'Wiki health' },
  },

  'home.page': {
    label: 'About Home',
    title: 'Home',
    lead: 'Everything that needs you, across your three brains, in one list. Each row has one button.',
    guide: { key: 'app.first-run', heading: 'First run — the Setup panel' },
  },

  // v4.15.1 (U2): the Agents' brain card's own ⓘ — it was "About Home".
  'home.agents-brain': {
    label: 'About Agents\u2019 brain',
    title: 'Agents\u2019 brain',
    lead: 'What your agent harnesses saved: each project\u2019s brief and handoffs, and the steps that still need you.',
    guide: { key: 'app.first-run', heading: 'First run — the Setup panel' },
  },

  'shared.enable': {
    label: 'What enabling does',
    title: 'Turning it on',
    lead: 'Turning **Shared Brain** on only unlocks this section. By itself it connects you to nothing.',
    points: [
      { icon: 'folder', text: 'Nothing leaves this computer until you send a domain.' },
    ],
    guide: { key: 'shared.getting-started', heading: 'Setup' },
  },

  // Each connection's Access token row — `sb-sec-token-info-<id>`.
  'shared.token-check': {
    label: 'Why check the GitHub token',
    title: 'GitHub token',
    lead: 'The **GitHub token** is the one you pasted when you joined. **Check now** tests it.',
    points: [
      { icon: 'clock', text: 'Fine-grained tokens expire on the date you chose.' },
      { icon: 'search', text: 'The check reads the team’s records; it uses no AI.' },
    ],
    guide: { key: 'shared.security', heading: 'The two-primitives security model (read this before you start)' },
  },

  // Wizard, admin step 1 — `sbw-admin-repo-info`.
  'shared.wizard-repo': {
    label: 'What a repository and a collaborator are',
    title: 'Repository and collaborators',
    lead: 'A repository is a folder GitHub keeps for you, with the history of every change.',
    points: [
      { icon: 'repo', text: 'Any name works; you paste its full name below.' },
      { icon: 'pencil', text: 'Adding someone as a collaborator lets them write to it.' },
      { icon: 'file', text: 'The brain name is the label every member sees.' },
    ],
    guide: { key: 'shared.getting-started', heading: 'Setup' },
  },

  // Wizard step 3 — `sbw-pat-info`.
  'shared.wizard-token': {
    label: 'What this GitHub token is',
    title: 'Your GitHub token',
    lead: 'A GitHub token is a password-like key that lets The Curator read and write the team’s repository.',
    points: [
      { icon: 'lock', text: 'It is yours alone; nobody else in the team sees it.' },
      { icon: 'pencil', text: 'It marks which contributions are yours.' },
      { icon: 'check', text: 'Checking it proves the repository exists and you can write to it.' },
    ],
    guide: { key: 'shared.security', heading: 'The two-primitives security model (read this before you start)' },
  },

  // Wizard step 4 — `sbw-attribution-info`.
  'shared.wizard-attribution': {
    label: 'What name attribution changes',
    title: 'Name attribution',
    lead: 'Name attribution decides whether your name is stored with your contributions. It is off by default.',
    points: [
      { icon: 'lock', text: 'Pages credit a short random ID either way.' },
      { icon: 'search', text: 'Everyone with access to the repository can read those records.' },
    ],
    guide: { key: 'shared.attribution', heading: 'Step 4 — Domains + display name + attribution' },
  },

  // ── v4.12.0 "computers" (CONTRACT §9; consumed by packages B and C) ─────────
  'backup.page': {
    label: 'About Backup',
    title: 'Backup and your computers',
    lead: '**Back up now** sends this computer’s changes to your private GitHub copy and brings in your other computers’.',
    points: [
      { icon: 'file', text: 'Pages, conversations and project handoffs travel; original files stay here.' },
      { icon: 'clock', text: 'Each backup is a git commit; a git client can undo one.' },
      { icon: 'computer', text: 'It works both ways: a deletion on one computer reaches the others.' },
    ],
    guide: { key: 'backup.page', heading: 'Backup across computers' },
  },
  'backup.auto': {
    label: 'About automatic backup',
    title: 'Automatic backup',
    lead: 'Every 15 min while The Curator is open, this computer sends its changes to your GitHub copy.',
    points: [
      { icon: 'computer', text: 'Sends only: it never brings in another computer’s changes.' },
      { icon: 'clock', text: 'It never answers a question; it pauses for **Back up now**.' },
      { icon: 'computer', text: 'This computer only, off until you turn it on.' },
    ],
    guide: { key: 'backup.page', heading: 'Backup across computers' },
  },
  'backup.originals': {
    label: 'About the original files',
    title: 'Original files',
    lead: 'The files you added are kept only on this computer. Your pages are what travel.',
    points: [
      { icon: 'folder', text: 'Each domain keeps them in its own originals folder.' },
      { icon: 'file', text: '**Copy the list** to keep a record of them elsewhere.' },
      { icon: 'lock', text: 'Large files and private documents never go to GitHub.' },
    ],
    guide: { key: 'backup.originals', heading: 'Backup across computers' },
  },
  'backup.time-machine': {
    label: 'About Time Machine',
    title: 'Time Machine',
    lead: 'Time Machine can keep a copy of the original files on a disk you choose.',
    points: [
      { icon: 'check', text: 'We only read what Time Machine says about this folder.' },
      { icon: 'computer', text: 'Set it up in System Settings, under General.' },
    ],
    guide: { key: 'backup.time-machine', heading: 'Backup across computers' },
  },
  'computers.name': {
    label: 'About this computer’s name',
    title: 'This computer’s name',
    lead: 'A short name your other computers show for this one, like “Mac mini”.',
    points: [
      { icon: 'computer', text: 'It is kept on this computer and travels with **Back up now**.' },
      { icon: 'lock', text: 'No account name or folder path ever goes with it.' },
    ],
    guide: { key: 'computers.name', heading: 'Backup across computers' },
  },
  'home.presence': {
    label: 'About who is working where',
    title: 'Who is working where',
    lead: 'Which agent harnesses use The Curator on this computer, and what your other computers saved.',
    points: [
      // H8 (fix round 2): "in use now" is defined here, the one place.
      { icon: 'agent', text: '**in use now**: it called The Curator here within ten minutes.' },
      // E2: the log's reach is this ⓘ's, never prose on the page.
      { icon: 'clock', text: 'The log of calls here may cover less than 14 days.' },
      { icon: 'computer', text: 'Other computers: what they saved and had open, as of their backup.' },
    ],
    guide: { key: 'home.presence', heading: 'Working with several agent harnesses and several computers — the setup checklist' },
  },
  // v4.12.0 integration (screen note C6): another computer's node on Home —
  // the honesty line is this ⓘ, not prose on the node.
  'home.other-computer': {
    label: 'About another computer',
    title: 'Another computer',
    lead: 'For other computers we only know what they saved — not their setup.',
    points: [
      { icon: 'computer', text: 'What it saved arrives with its last backup.' },
      { icon: 'agent', text: 'Its agent harnesses’ setup is read only on that computer.' },
    ],
    guide: { key: 'home.other-computer', heading: 'Working with several agent harnesses and several computers — the setup checklist' },
  },
  // v4.12.1 (N-7, owner 2026-12-05): a check this computer cannot make —
  // Pro's steps-table cell is the marker "can’t check here" and this ⓘ; the
  // harness's own reason (where its skills live) is the tip's `detail`.
  'projects.cant-check': {
    label: 'Why it can’t be checked here',
    title: 'Can’t check here',
    lead: 'The Curator cannot read this on this computer, so the cell shows neither ✓ nor ◆.',
    points: [
      { icon: 'agent', text: 'The agent harness keeps it somewhere The Curator does not read.' },
      { icon: 'computer', text: 'A save from here still proves the harness picks the project up.' },
    ],
    guide: { key: 'home.other-computer', heading: 'Working with several agent harnesses and several computers — the setup checklist' },
  },
  // v4.13.0 (owner T1): "Connected · entry not found" — a harness that
  // reached The Curator from this computer (a call within the in-use window,
  // or its connection open now) with no settings entry The Curator checks.
  'projects.entry-not-found': {
    label: 'Why the entry was not found',
    title: 'Connected · entry not found',
    lead: 'This harness reaches The Curator from here, not through a config file The Curator checks.',
    points: [
      { icon: 'agent', text: 'So its other setup steps can’t be checked here.' },
      { icon: 'computer', text: 'Its calls from here prove the connection; nothing needs you.' },
    ],
    guide: { key: 'home.other-computer', heading: 'Working with several agent harnesses and several computers — the setup checklist' },
  },
  'projects.set-up-later': {
    label: 'About Set up later',
    title: 'Set up later',
    lead: 'Agent harnesses you have not used here lately. Their setup can wait.',
    points: [
      { icon: 'harness', text: 'Not used for two weeks, not saved here for a month.' },
      { icon: 'check', text: 'Press **I use it** to bring one back to Handoffs.' },
    ],
    guide: { key: 'projects.set-up-later', heading: 'Working with several agent harnesses and several computers — the setup checklist' },
  },

  // ── Chat (views/chat.js) ─────────────────────────────────────────────────
  // `chat.project` (the PROJECT pin's ⓘ) is RETIRED in v3.72.0: the pin moved
  // onto the composer and its points folded into `chat.page`.
};

/**
 * THE FRAMING (MODEL.md §1). One sentence and three nodes, reused by the top
 * ⓘ of every place. Always all three, always in this order; the kit marks the
 * current one "you are here". ② and ③ say *optional* so a beginner knows the
 * first node works alone.
 */
export const FRAMING = {
  sentence: 'Turn what you read into a wiki, share it with your team, and give it to your agents.',
  caption: 'One knowledge folder on this computer',
  nodes: [
    { id: 'second-brain', name: BRAINS.you.name, places: 'Pages · Ask', line: 'Your reading, turned into a wiki.' },
    { id: 'shared-brain', name: BRAINS.team.name, places: 'optional', line: 'The same wiki, written with a team.' },
    { id: 'agent-memory', name: BRAINS.agents.name, places: 'Projects · optional', line: 'What your agents read and save.' },
  ],
};

/**
 * Every word a `**bold**` may carry, exactly as the screen prints it
 * (MODEL.md §3 rule 3). A bold word is a pointer at something the reader can
 * find on the page — a word the screen does not show is not bold.
 */
export const SCREEN_WORDS = [
  // v4.12.0 "computers": the new places' own words.
  'Copy the list', 'in use now', 'I use it',
  // Phase 3 (the Domain page): the Pro Pages lens's middle word.
  'Foundations',
  'the brief', 'The brief', 'Foundations', 'Project context', 'Knowledge', 'Handoffs', 'Save history',
  'Agent connections', 'What they read', 'Always read', 'When needed', 'Hidden', 'mirrored',
  // Phase 2 (Projects): the page's own words.
  'Always read', 'When needed', 'Hidden', 'Agents', 'Now', 'History', 'Budget',
  'Connect an agent', 'Notes',
  // Release 6.1 (phase 6, P6-D0): the Projects page's words.
  'Agent harnesses', 'Connect an agent harness', 'Another agent…', 'Custom agent harness',
  // Projects round 3 (P7-2): the tabs follow the questions.
  'Next handoff', 'What they read',
  'Context window', 'Reading budget', 'Foundations at start', 'Copy agent instructions',
  'domain', 'Projects', 'New domain', 'Add a source', 'Add', 'PROJECT', 'Length', 'Model',
  'Wiki', 'Context', 'All', 'Scan', 'Providers & keys', 'Knowledge folder', 'MCP server',
  // v4.6.0 — Settings on the kit: its tab names and Spending limits.
  'AI model & keys', 'Knowledge folder', 'Spending limits', 'Providers', 'Trash',
  'Shared Brain', 'Send', 'Get updates',
  // The overview's tile names, printed as the tiles print them, and the
  // Pages list's three kinds — a table's row names are screen words too.
  'FOUNDATIONS', 'PROJECT CONTEXT', 'KNOWLEDGE', 'AGENT CONNECTIONS', 'WHAT THEY READ',
  'Entity', 'Concept', 'Summary',
  // v3.71.1 — the rest of the app's screen words, each as printed: domain
  // page figures and buttons, Settings block titles and fields, the model
  // badges, Shared Brain and Sync controls.
  'PAGES', 'PROJECTS', 'Copy marker line', 'New project', 'Decide later',
  'Connect a provider', 'Your AI model', 'Ask', 'All models', 'Wiki health',
  'measured for the build lane', 'measured on your knowledge', 'not measured', 'Worth testing for this job',
  'Software update', 'Appearance', 'Text size', 'Menu bar', 'System check',
  'Connect your agent harnesses', 'Default domain for MCP writes', 'Tool map', 'Across projects',
  'Maximum candidate pairs per scan', 'Vault folder', 'GitHub read-only token', 'Choose folder', 'Test',
  'GitHub token', 'Check now', 'Backup', 'Back up now',
  // v3.76.0 — Settings › Trash.
  'Restore',
  // v3.77.0 — Context step 5 and MCP bridge block 5.
  'Setup', 'SETUP', 'Saved', 'Check again', 'Install for me',
  // v3.78.0 — step 5 rebuilt: its head control, its marks, its folds and its
  // picker, each as printed.
  'Re-check', 'ready', 'to fix', 'can’t check here', 'not checked', 'repository',
  'Computers', 'Another harness…', 'Connect an agent harness',
  // v3.79.0 — step 5's other two fold titles (the travels-by table's row
  // names) and step 4's renamed picker.
  'Agent harnesses', 'Repository on this computer', 'Your harness’s share',
  // v3.90.0 — Settings › MCP bridge from the copy deck: its section titles and buttons.
  'Skills', 'Connection test', 'Tool activity', 'Test connection', 'Default domain for writes',
  // v4.13.0 — Agents' brain: the Handoffs tab and What they read's rows and link.
  'Handoffs', 'Latest handoff', 'Change window or budget…',
];

// Frozen DEEPLY: a caller that could assign into this map would be a second,
// invisible source of copy — the thing this file exists to prevent.
function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const k of Object.keys(o)) deepFreeze(o[k]);
  }
  return o;
}
export const EXPLAINERS = deepFreeze(E);
deepFreeze(FRAMING);
deepFreeze(SCREEN_WORDS);
