# First Steps Towards the Software Factory

## When AI Agents From Different Labs Learn to Work Together

**By Dr. Tali Režun**  
Vice Dean of Frontier Technologies, [COTRUGLI Business School](https://cotrugli.eu/)  
Serial Entrepreneur · AI Researcher · Builder of Second Brains

> Coding agents now write the code. The next thing to automate is how they work together, and that depends on context you own. This article documents the first live cross-computer, cross-lab orchestration trial through The Curator (**experiment BL-0026**, 16 December 2026), explains the architecture that makes multi-harness work possible without vendor lock-in, walks through setting it up step by step, and shows where Jira still fits in multi-developer environments.
>
> *From Lab to Life Series · The Curator: Article 15*

> **About this repository copy.** The article was published on [Substack](https://talirezun.com/go/first-steps-towards-the-software-factory-when-ai-agents-from-different-labs/substack) and [Medium](https://talirezun.com/go/first-steps-towards-the-software-factory-when-ai-agents-from-different-labs/medium) on 17 December 2026, written against The Curator **v4.19.0** (released 16 December 2026) with built preview screenshots from **v4.20.0** (in development, not yet released). Every product and setup mention in this GitHub copy links directly to the relevant repository documentation so the article also serves as an interconnected guide. All tables are reproduced as Markdown text, and all six figures are included in [`research/images/`](../images/) with descriptive alt text.

![A cubist painting of three figures in red, blue, and green working at computers around a table, connected by golden network threads to a luminous brain floating at the centre, with gears and conveyor belts of a factory in the background.](../images/software-factory-cover.jpg)

---

## Table of Contents

1. [Two computers, two AI labs, one pull request](#two-computers-two-ai-labs-one-pull-request)
2. [The part we have already automated](#the-part-we-have-already-automated)
3. [Why one subscription was never enough](#why-one-subscription-was-never-enough)
4. [The invisible craft: managing context](#the-invisible-craft-managing-context)
5. [Taking memory out of the vendor's hands](#taking-memory-out-of-the-vendors-hands)
6. [The missing layer: coordination](#the-missing-layer-coordination)
7. [Proof in production: experiment BL-0026](#proof-in-production-experiment-bl-0026)
8. [Inside the factory: how the pieces fit](#inside-the-factory-how-the-pieces-fit)
9. [Setting it up: a practical walkthrough](#setting-it-up-a-practical-walkthrough)
10. [Where Jira still fits](#where-jira-still-fits)
11. [What is proven, and what is not yet](#what-is-proven-and-what-is-not-yet)
12. [Why I keep building this](#why-i-keep-building-this)
13. [Sources and further reading](#sources-and-further-reading)
14. [About the Author](#about-the-author)
15. [Disclaimer](#disclaimer)

---

## Two computers, two AI labs, one pull request

On Wednesday, 16 December 2026, at 11:19 in the morning, I watched something I had been waiting almost three years to see.

On my MacBook Pro, Claude Opus 5.5 was working inside the Claude app within the Claude Code section. It looked at how my website, [talirezun.com](https://talirezun.com/), prints a page to PDF, and it did not like what it saw. In dark mode the text came out washed-out grey, and a privacy notice and the Lumina assistant bar were printed on top of the content. So it wrote a plan: one task, three files, one branch, a warning about a CSS trap it expected the builder to fall into, and two rules. The work had to be reviewed by an AI from a different harness, and only I could merge it.

Six minutes later, on a Mac mini M1 in the same room, I opened Antigravity, Google's coding harness running Gemini 4 Neon, and typed one word: `continue`.

I did not copy anything. I did not paste a plan, explain the project or describe the bug. Gemini read the plan Claude had written, found the task assigned to it, created a branch, built the stylesheet, wrote six automated browser tests, pushed the code and opened a pull request. GitHub ran its checks and all three passed on the first try. Back on the MacBook, Claude checked out Gemini's code, verified it, generated ten PDFs in dark and light mode, and approved the change. I pressed merge. The change went live. At 12:32, Claude closed the task.

One pull request. Two Macs. Two AI harnesses. Zero copy-paste.

It was a small change to a website. But for me it was the first time a piece of software was planned by one company's model, built by another company's model on a different computer, and reviewed across that boundary, with nothing connecting them except a shared folder of plain text files that I own. This article is about why that matters, why I think it is the first step towards what is called a **software factory**, and how you can set it up yourself with [The Curator](../../README.md).

---

## The part we have already automated

Let me say something that still makes some developers uncomfortable: writing code by hand is becoming obsolete. Not programming, and not engineering judgement, but typing the code line by line. In 2026 that is simply a fact of daily work. A good coding agent goes from a clear goal to a working, tested change faster than most of us can read the diff.

I should explain why this hit me so hard, because I am not a developer.

I have been an entrepreneur all my life. I founded my first company, a recording studio, in 1997, and since then I have built companies in music, tourism, HR, marketing, blockchain and now AI. Almost all of them were partly built on technology, because I am a technical person by heart. I love how things work. I learned HTML and CSS to build websites for my businesses and clients, I mastered WordPress and built applications with it long before AI, and for seven years I led a team that designed and built protocols for on-chain communication: self-custodial, permissionless, end-to-end encrypted messaging, file transfer and email, so people could protect their data from mining.

So I know how to manage developers. I know how software is built and which services fit together. I know my way around the Lego bricks. But I was never the one writing the code.

When coding agents arrived, it felt as if something had smiled at me. All of a sudden I could build things myself. I could stay in the place where I am strongest, product and founder thinking, and let an agent turn decisions into code. For people like me, and for many of the MBA students I teach, this is a quiet revolution.

But it did not take long to find the next wall.

---

## Why one subscription was never enough

The first reason was money, and I will be honest about it.

The big AI labs sell flat-rate subscriptions for their coding tools: Anthropic for Claude Code and the Claude app, OpenAI for Codex, Google for Antigravity and Gemini. These plans are heavily subsidised. For a heavy solo builder, the top tiers of all three together come to roughly €600 a month, and they give you many times more compute than you would get by paying for the same work through the API, token by token. If I had an unlimited budget, I could ignore this. I could call each lab's API directly and build my own harness on top. For a one-person team running several agents every day, that is simply too expensive.

The second reason was quality. I learned quickly that different models are good at different things. About a year ago I was building a demanding real-time avatar platform for a client. I built most of it with Claude Opus 4.5, and later newer Opus versions, but I found that OpenAI's GPT-5.2 was extremely good at audits. It caught things the model that wrote the code did not. A second pair of eyes from a different lab is valuable for the same reason a second human reviewer is: it does not share the author's blind spots.

The third reason is less obvious: the harness matters as much as the model. An **agent harness** (see the [glossary](../../docs/glossary.md)) is the app an AI agent runs in. It is the agent's workshop: its tools, its instructions, its way of reading files and running commands. Claude Code and the Claude app are, in my view, among the best harnesses available today, and they are tuned for Anthropic's models. Codex is an excellent harness tuned for OpenAI's models. Antigravity is an excellent harness built around Gemini. You could take an open-source harness, connect it to every lab's API and adjust it to your needs, but I am convinced you would get worse results than each model gets inside its own home.

So the logical setup is to use several harnesses from several labs, each on its own subscription, each doing what it does best. And this is exactly where it breaks down, because each harness knows only its own conversations.

---

## The invisible craft: managing context

My students often struggle with this part, so I will explain it slowly. It is the most important idea in this article. (For a deeper lesson on context engineering, see [*The Right Context, Not All of It*](./the-right-context-not-all-of-it.md).)

### What a context window is

An AI model does not remember you between conversations. Everything it knows about your project in a session has to fit into its **context window**: the text it can see at once. Think of it as a desk. Everything on the desk can be used; everything not on the desk does not exist for the agent. When I started with coding agents, the desk was small, around 100,000 to 200,000 tokens. Today the best models have desks of about a million tokens. That is bigger, but it still fills up during a serious day of building.

Now think about hiring a new developer. On day one they cannot know what you want: the design, the features, how the code is already built, which decisions were made and why. You have to explain it. And the deeper you are into a project, the more there is to explain, and the more can go wrong. A capable agent that is missing context does not stop and ask. It fills the gaps with reasonable guesses. It can quietly take the project in a direction that looks sensible but abandons something another session decided last week. This is why friends who experiment with coding agents often tell me they do not get what they want. In almost every case I am convinced the reason is the same: they never learned to manage context.

### Handoffs, and why I switched off compression

In the early days, managing context was an art you had to learn, or you could not build anything. I watched the context window like a hawk. At around 80 percent, I asked the agent to write a **handoff file**: what is done, what is next, what to watch out for. Then I opened a new session, pasted the handoff in, and the new agent knew exactly where the last one had stopped. I still do this today, with million-token windows, at around 80 percent.

Many harnesses now offer automatic context compression, sometimes called compaction. When the desk is nearly full, the harness summarises the conversation and throws the details away. It sounds helpful, but it has a hidden cost: after compression you no longer know what the agent still knows and what it has lost. You have stopped controlling the context. In Claude Code and the Claude app you can turn automatic compaction off; Opus will even do it for you if you ask. In Antigravity I have not found a way yet, and it compacts at around 250,000 tokens.

> *If you want good results from AI over a real project, you cannot stay in one session forever and let it compress itself. You have to learn to migrate from session to session, deliberately, with a handoff you trust.*

### The same problem, multiplied by harnesses

Moving context from one session to the next inside one harness is work. Moving it between harnesses is much more work. When I combined Claude Code and Codex a year ago, I had to set up two complete workshops: both pointed at the same project folder, both with access to the GitHub repository, both with the same tools. MCP servers had to be installed by hand in each. There were no connectors, no plugins, no skills. Both harnesses needed the same instructions, the same runbooks and the same workflows, kept in sync by me. I automated what I could through GitHub, but it took a long time to get there, and every handoff between them still passed through my clipboard.

That is the real reason most people never pool their subscriptions. It is not that they do not see the value. It is that keeping several agents on the same page by hand is exhausting.

---

## Taking memory out of the vendor's hands

The answer was not obvious to me at first, but it became clearer during this year. In April 2026, Andrej Karpathy published a short note on GitHub describing what he called the [LLM Wiki pattern](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f). His point was simple: most "chat with your documents" tools rediscover knowledge from scratch every time you ask, so nothing builds up. Instead, an agent can maintain a persistent wiki of interlinked markdown files between you and your raw sources, and update it every time something new arrives. Karpathy described three layers: the **raw sources**, which are never changed; the **wiki**, which the AI writes and maintains; and the **schema**, an instruction file such as `CLAUDE.md` or `AGENTS.md` that tells the agent how to keep the wiki in order.

Karpathy also put his finger on the problem of agent memory, which is still not solved. The labs are adding memory features, but that memory lives inside one vendor's product and one harness. I have tried the memory in the Claude app and in the Codex app for months. For simple tasks it is fine. For coding it is not reliable enough, because when you build software you must control the context. The better the context, the better the result and the fewer the mistakes. With the latest models, Opus 5.5 or Gemini 4 Neon, mistakes are much rarer than a year ago, but they still happen, and most of them come from missing or wrong context.

This is where [The Curator](../../README.md) started. It is an open-source app I have been building for about half a year (see [*The Second Brain That Grows Smarter*](./the-second-brain-that-grows-smarter.md) and [*Building Knowledge Immortality*](./knowledge-immortality-second-brain.md)). You give it documents, articles, PDFs, notes, or let your coding agent feed it directly, and AI breaks the content down into three kinds of pages: **entities** (people, tools, organisations), **concepts** (ideas and patterns) and **summaries** of each source, all linked to each other. Every new source deepens the existing pages instead of duplicating them. Over time this grows into something like a small neural network of your own knowledge, a graph you can explore visually in [Obsidian](../../docs/user-guide.md#12-see-your-knowledge-graph-in-obsidian) or in The Curator's own [Map beside Ask](./constellation-an-answer-you-can-see.md).

Two things make this different from vendor memory. First, it compounds. It is not a static library. Months later I can ask: what was my thinking behind this design? Why did I decide this? And the answer is there, linked to the sources that shaped it. Second, it is mine. It is plain markdown in a folder on my computer, backed up to my own private GitHub repository ([Backup](../../docs/sync.md)), with no proprietary cloud, no account and no vector database. Any harness that speaks MCP, the open protocol agents use to connect to tools, can read and write it through The Curator's own [MCP server](../../docs/mcp-user-guide.md). The context is already detached from the harness.

I describe the idea in one line: **your brain, then your team's brain, then your agents' brain.** For agents working on a project, The Curator keeps three layers of context (documented in [working state](../../docs/working-state.md) and our design paper [*Knowledge Accumulates, State Supersedes*](./knowledge-accumulates-state-supersedes.md)), and each layer follows its own rule:

| Layer | What it holds | How it changes |
|---|---|---|
| **Foundations** | Architecture documents, decisions (ADRs), conventions and design principles, kept word for word | Replaced whole, never summarised or merged by an AI unless you ask |
| **Working state** | The standing brief, the living spec with its tasks, each agent's latest handoff, and a save history | Supersedes: each handoff replaces the last, so a problem solved on Tuesday does not come back on Wednesday |
| **Knowledge (the wiki)** | Entities, concepts and source summaries linked by `[[wikilinks]]` | Accumulates: new sources deepen existing pages |

The last two rules sound technical, but they carry a deep idea. Knowledge should accumulate; state should supersede. If you mix them, an agent will happily "remember" a blocker that was fixed yesterday, or forget a decision because a newer note overwrote it.

---

## The missing layer: coordination

For decades we coordinated software work between people. We used Jira, Linear, Trello and GitHub Projects to decide who does what, track progress and keep the business informed. These tools are good, and they still have a place, as I will explain later. But they were built for humans who carry context in their heads, go to stand-up meetings and ask a colleague when something is unclear.

Until recently there was nothing else to coordinate. Coding assistants completed a line or a function. Nobody needed to orchestrate autocomplete. What has changed in the last year is that coding agents can now take a goal and carry it from zero to a finished, tested pull request on their own. Once you have several of those, on several subscriptions, on several computers, and perhaps belonging to several people, you face a new kind of problem: how do the agents share one plan, one set of decisions and one picture of what is done?

We automated the writing of code. The next thing to automate is the cooperation: between agents in different harnesses, between computers, and between developers who each bring their own agents. That is what I mean by a software factory. Not a building full of machines, but a way of working in which many agents from different labs work on one product, each in its best role, with humans setting goals, answering questions and keeping the final merge.

This is the problem that keeps me up at night, out of excitement rather than worry. Imagine combining the top Anthropic plan, the top Google plan and the top OpenAI plan on one project, with one shared plan and one shared memory, and moving work to whichever lab has capacity when another one hits its weekly limit. That is a lot of power for a single founder or a small team. With version 4.19 of The Curator ([One project, several AI agents](../../docs/multi-harness-guide.md)), I believe the first real version of it works.

---

## Proof in production: experiment BL-0026

I keep a public lab notebook on my website, and the trial from the opening of this article is recorded there as [experiment BL-0026](https://talirezun.com/lab/multi-harness-orchestration-trial). The hypothesis was clear: two AI coding harnesses from different labs, on two computers, can plan, build, test and cross-review a real production change, with The Curator as their only shared context, no manual copy-paste and a human merge gate. The target was my own website, where every merge to the `main` branch deploys straight to production through Cloudflare Workers. That is why the rule was `merge: you`.

| Role | Who | Where |
|---|---|---|
| **Orchestrator and reviewer** | Claude Opus 5.5, in the Code tab of the Claude app | MacBook Pro |
| **Builder** | Gemini 4 Neon, in Antigravity | Mac mini |
| **Shared context** | The Curator v4.19.0, synced through private GitHub [Backup](../../docs/sync.md) and the [fast lane](../../docs/sync.md#the-fast-lane-handoffs-and-tasks-in-about-two-minutes-v4180) | Both computers |
| **Owner and merge gate** | Me | Wherever I was sitting |

| Time (CET) | What happened |
|---|---|
| **11:19** | Claude inspects the dark-mode PDF output and saves Spec v1 with task `T-001`: three files only, branch `library-print`, a warning about a CSS specificity trap, cross-lab review, merge by the owner |
| **11:25–11:41** | The spec reaches the Mac mini with no copy-paste. On `continue`, Antigravity finds `T-001`, creates the branch, reports *In progress*, builds the stylesheet and six Playwright tests (commit `7572efd`, 3 files, +370 lines), opens PR `#2` and reports *In review* |
| **11:41–11:55** | GitHub Actions passes all three jobs on the first run: `verify` (2 min 36 s) and two end-to-end shards (13 min 22 s and 5 min 19 s) |
| **12:11** | Claude checks out `7572efd`, confirms the three-file boundary, builds locally and audits ten dark and light PDFs. Approved, no code defects. One honest note: the PR described the before and after in words instead of attaching images |
| **12:16** | I merge PR `#2`. Cloudflare deploys it; print output in production is clean black on white |
| **12:32** | On `continue`, Claude verifies the merge and the deploy, marks `T-001` *Merged* and closes the goal |

What struck me most was not speed. It was that the two agents never spoke to each other directly. Every step — the plan, the assignment, the status changes from *In progress* to *In review* to *Merged* — travelled through The Curator as plain files. Claude, reviewing Gemini's work, was literally one lab auditing another, which is exactly the safety net I used to build by hand with GPT-5.2.

An honest experiment also shows you what is missing. BL-0026 exposed several gaps, and every one of them became work for the next version, **v4.20.0**, which is built in local branches but not yet released as I write this:

| What the trial exposed | What v4.20.0 does about it |
|---|---|
| After I merged on GitHub, the app still said "You merge this one", because v4.19 never asks GitHub (F58) | A read-only, rate-limited check of the pull request shows "Merged on GitHub" with the time |
| Naming a reviewer made a task read as "reviewed"; the real approval lived only in prose (F57, F59) | A structured review result, approved or changes requested, bound to a specific commit |
| The "Open T-001" button did nothing (F56) | It opens the pull request on GitHub |
| A blocked agent's question did not surface clearly to me (F54) | It always appears at the top under **Needs you**, with a button that copies a reply for the planning agent |
| The Tasks tab was not a live view of many agents and people (F41–F43) | A full control panel with per-person rows, timelines and plan history |
| Animated status icons used about 60% of a CPU core while idle (F53) | Static states; a refresh of 41 tasks for 6 people takes about 45 ms |

---

## Inside the factory: how the pieces fit

You do not need to understand the internals to use The Curator (the full developer specification lives in [Agents, computers and people](../../docs/multi-harness-architecture.md)), but three ideas make everything else easy to follow.

### Three channels that never mix

A project lives in three places, and each place travels between computers by its own route (see [What travels between your computers](../../docs/multi-harness-guide.md#what-travels)). Most problems people have with two computers come from expecting one route to carry what another one carries.

![Diagram of three travel channels between Computer A, GitHub, and Computer B: channel 1 is Backup and the Fast Lane carrying the knowledge folder via a private GitHub repo in about two minutes; channel 2 is the project's own git repo carrying code, CLAUDE.md or AGENTS.md, and .curator-project; channel 3 is marked "never travels" for MCP entries, skills, API keys, and GitHub tokens set up once per computer.](../images/software-factory-fig1-three-channels.png)

*Figure 1. The three travel channels. The knowledge folder travels through Backup and the fast lane; the code and its instruction files travel through the project's own git; connections, skills and keys never travel and are set up once per computer.*

- **[Backup](../../docs/sync.md) and the [fast lane](../../docs/sync.md#the-fast-lane-handoffs-and-tasks-in-about-two-minutes-v4180)** carry your knowledge folder: the brief, foundations, handoffs, tasks and wiki, through your own private GitHub repository. The fast lane, added in v4.18, brings handoffs and tasks to your other computers in about two minutes while the app is open on both.
- **The project's own git** carries the code and the short instruction block in `CLAUDE.md` or `AGENTS.md`. You commit, push and pull as usual, or ask your agent to.
- **This computer only** holds the harness connections, skills, API keys and GitHub tokens. Nothing carries them, on purpose.

### One writer per file

Every handoff lives in a folder named after the harness and the computer that wrote it (specified in [`working-state/1`](../../docs/spec/working-state-v1.md)). Two computers or two harnesses never write the same file, so a sync can never splice two notes into a handoff nobody wrote. It sounds like a small rule; it is the reason the whole thing is trustworthy.

### One plan, six states

When you let one agent plan, it becomes the **orchestrator** (see [Let one agent plan](../../docs/multi-harness-guide.md#let-one-agent-plan-orchestrate)). It writes a living spec, `SPEC.md`, with numbered tasks, gives each task to an agent and reviews the results. The other agents check their tasks when a session starts, after each finished step and whenever you say `continue`. Every task is in one of six states:

| State | What it means |
|---|---|
| **To do** | Not started; it may wait for another task |
| **In progress** | An agent is working on it |
| **In review** | The work is there and another agent, or you, checks it |
| **Blocked** | Only you can unblock it: an agent is asking you something |
| **Merged** | Done: the change is part of the project |
| **Canceled** | Stopped on purpose |

Two rules matter here. You decide the important things: the orchestrator is told to merge ordinary changes only after an agent from another AI company has reviewed them, and anything touching money, security or your data waits for you. And the app never edits the plan itself; to change a task, you tell the agent that plans.

![Screenshot of The Curator v4.20.0 (in development) showing one person orchestrating three harnesses on project ticket-search: Claude Code plans on MacBook Pro, Antigravity builds T-004 on Mac mini, and Codex is Blocked on T-003. Needs you at the top highlights Codex's question with a "Copy a reply for Claude Code" button and T-002 waiting for a human security merge with an "Open #52" button.](../images/software-factory-fig2-three-harnesses.png)

*Figure 2. One person, three harnesses: Claude Code plans on the MacBook Pro, Antigravity builds T-004 on the Mac mini, and Codex is blocked on T-003. Needs you shows the blocked question and a security pull request waiting for a human merge. (v4.20.0, in development.)*

![Screenshot of the task detail drawer for T-012 in The Curator v4.20.0 (in development), showing "Its way" newest-first: Merged on GitHub, Claude Code approved it, In review, Antigravity saved, Antigravity started, Given to Antigravity, Codex gave it back, and Planned / given to Codex, alongside a card for Pull request #66.](../images/software-factory-fig3-task-lifecycle.png)

*Figure 3. The life of one task, T-012, newest first: planned for Codex, given back, given to Antigravity, started, saved, in review, approved by Claude Code, merged on GitHub. (v4.20.0, in development.)*

---

## Setting it up: a practical walkthrough

I have spent months, version after version, trying to make this setup simple, because if connecting a second computer or a second harness is complicated, nobody will do it. Wherever possible you have two options: let The Curator do it with one press in the [Setup panel](../../docs/user-guide.md#5-first-run--the-setup-panel), or copy a prompt from The Curator into your agent and let the agent do it. Both lead to the same result, and every change has an Undo. For the complete reference with troubleshooting tables, see [One project, several AI agents](../../docs/multi-harness-guide.md).

### Step 1: Install and connect Backup

Install The Curator on [macOS, Windows or Linux](../../docs/install.md) from the GitHub repository (I don't have a developer ID yet, so you will need to allow the install; step-by-step OS screens are in the [user guide's installation section](../../docs/user-guide.md#3-installation) and [Windows install guide](../../docs/install-windows.md)). If you only want to use it with agents, choose **I only use agents** in Setup; you do not need an [API key](../../docs/user-guide.md#19-api-keys-cost--free-tier) for that. Then connect **[Backup](../../docs/sync.md#first-time-setup-about-3-minutes)**, which needs two things from GitHub:

- A **private repository** that will hold your knowledge folder.
- A **GitHub token**, which is a password made only for this app. The safer choice is a **fine-grained token** scoped to that one repository, with **Contents: Read and write** and nothing else. It must have an expiry date, up to a year, so set a reminder (see [Token expiry](../../docs/sync.md#token-expiry)). A **classic token** with only the `repo` scope also works and can be set to never expire, but it opens all your repositories. You do not need the `workflow` scope or any other.

The token is stored on your computer only and never travels.

### Step 2: Add a project and pick its folder

Open **Agents' brain**, press **+ New project** and give it a name. A project lives inside a domain, a subject with its own wiki, so create one in **Your brain** first if you have none. Then choose the project's folder, the one your agents work in.

### Step 3: Connect each harness

In **Setup › Connect your AI agent** (full details in [Connect an agent harness](../../docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)), pick a harness and press **Connect**. You see a preview of every change first. Connect installs three things: the [MCP connection](../../docs/mcp-user-guide.md) to The Curator, the two Curator skills (`my-curator` for the wiki and `curator-continuity` for saving and reading project state), and a short instruction block in the project's `CLAUDE.md` or `AGENTS.md`, so every agent that opens the folder knows the project exists. The full instructions are delivered by The Curator when the agent starts, so the block itself stays short and stable.

| Harness | How it connects | Instruction file |
|---|---|---|
| **Claude app (chat and Code tab)** | One press, with the app fully quit first; skills are uploaded once to your Claude account | None for chat; `CLAUDE.md` for the Code tab |
| **Claude Code (terminal)** | One press | `CLAUDE.md` |
| **Codex** | One press | `AGENTS.md` |
| **Antigravity** | One press | `AGENTS.md` |
| **OpenCode** | One press | `AGENTS.md` |
| **Any other (Cursor, Gemini CLI, Cline…)** | Copy the prompt; your agent runs The Curator's own installer | `AGENTS.md` |

Restart the harness, open it in the project's folder and say `continue`. In the Claude app's chat, which has no folder, press **Copy "continue" prompt** on the project's page and paste it. If your project lives in a company repository and you do not want to add files your colleagues will see, choose **Keep it on this computer only**, and The Curator keeps the instruction files out of the shared repository via `.git/info/exclude`.

A quick test tells you everything works (see [Quick start](../../docs/multi-harness-guide.md#quick-start)): let the first agent do a little work and say *"Save the state of this project to The Curator: what is done, what is left, and what to watch for."* Then open a second harness in the same folder and say `continue`. If it tells you what the first one did, you are ready.

### Step 4: Add your second computer (optional)

Install The Curator on the second computer and answer yes to **Already using The Curator on another computer?** Enter the same Backup repository and token, and accept **Keep them in step** to turn on the [fast lane](../../docs/sync.md#the-fast-lane-handoffs-and-tasks-in-about-two-minutes-v4180). Connect your harnesses again, because connections never travel, and get the project's code with `git pull`. The habit is simple: pull the code before you start and push it when you stop (see [Situation 2: one person, two or three computers](../../docs/multi-harness-guide.md#situation-2-one-person-two-or-three-computers)).

### Step 5: Start orchestration

Once two or more harnesses have saved on the project, planning becomes available (see [Situation 1: several agent harnesses on one computer](../../docs/multi-harness-guide.md#situation-1-several-agent-harnesses-on-one-computer)):

- On the project's page, press **Setup for this project › Orchestrate this project**.
- **Who plans:** choose one harness on one computer as the orchestrator.
- **Who builds:** all the other harnesses are ticked; untick any you want to leave out.
- Press **Copy "continue" prompt**, paste it into the orchestrator and tell it your goal, for example: *"Plan this as tasks. Give each review to an agent from another AI company."*
- Say `continue` in each of the other harnesses. Each one finds its own tasks.

From then on, your job is to watch, answer and merge. When a plan reaches its limit (see [When a plan reaches its limit](../../docs/multi-harness-guide.md#when-a-plan-reaches-its-limit)), tell the orchestrator something like *"Codex reached its limit. Give T-004 to OpenCode,"* and say `continue` in OpenCode. It starts from the latest handoff of that task.

### Step 6: Working with other people (Team projects)

Since v4.19.0, several people can share one task list (see [Situation 3: several people, a Team project](../../docs/multi-harness-guide.md#situation-3-several-people-a-team-project) and [Shared Brain](../../docs/shared-brain-user-guide.md)). Each keeps their own agents, their own subscriptions and their own private notes. Only tasks, short handoffs and names are shared.

- Create **one private repository inside a GitHub organisation** for the team. In an organisation each person can use a fine-grained token that opens only this one repository.
- In the organisation's settings, set **Base permissions** to *Read* or *No permission*, and give **Write** only to your team.
- Each person creates their own token, joins with the invite code, and presses **Accept** before any task from someone else reaches their agent. If they get stuck or hit a limit, **Give back** returns the task with its last short handoff.

![Screenshot of The Curator v4.20.0 (in development) showing a Team project (ticket-search) with three developers — Ana Kos, Ben Ito, and Cara Lund — across To do, In progress, In review, and Merged columns, with a per-person handoff timeline below and an Earlier button for plan history.](../images/software-factory-fig4-team-project.png)

*Figure 4. A Team project with three developers, Ana, Ben and Cara, across To do, In progress, In review and Merged, with a timeline lane per person. (v4.20.0, in development.)*

![Screenshot of The Curator v4.20.0 (in development) showing the wide Setup tree on the left and the unified GitHub access dashboard on the right, listing Backup, Shared Brain, and per-owner read-only code tokens with expiry countdown bars.](../images/software-factory-fig5-github-access.png)

*Figure 5. All GitHub tokens in one place, with expiry countdowns and a warning 14 days before renewal. (v4.20.0, in development.)*

---

## Where Jira still fits

A fair question I hear from companies I advise: if agents coordinate through The Curator, do we throw away Jira? No. They work at different altitudes. Humans manage product and business work in Jira; agents execute engineering specs in The Curator; GitHub remains the source of truth for code. When I designed the control panel for v4.20, I borrowed the clarity of Jira's per-person lanes, Linear's instant search and GitHub Projects' columns, and deliberately left out sprints, story points, priorities, labels and comment threads. Those belong to the human layer.

| | Jira (or Linear) | The Curator | GitHub |
|---|---|---|---|
| **Altitude** | Portfolio, product, sprint and business | Agent execution and engineering context | Code, CI and merge truth |
| **Main audience** | Product managers, managers, QA, executives | Developers and their agent harnesses | Developers, CI, reviewers |
| **Owns** | Epics, stories, sprints, story points, SLAs, compliance | Foundations, brief, living spec, agent tasks, handoffs and traps, the team's brain | Branches, commits, pull requests, CI, merges |
| **Who writes tasks** | Humans | The orchestrator agent, from a human goal or a Jira ticket | Developers and builder agents |
| **Lock-in** | Hosted service | None: local markdown, your GitHub, open MCP | Git standard |

The loop that connects them is simple: Jira is the intake, The Curator is the engine, GitHub is the truth. An orchestrator agent reads a Jira story through Atlassian's MCP server, breaks it into Curator tasks, and the builders open pull requests that reference the Jira key, so the GitHub–Jira integration moves the ticket along when the work is merged.

![Architecture diagram of the three-layer loop: a Jira Epic or Sprint Story (PROJ-412) is read via Atlassian MCP by the Squad Orchestrator inside The Curator, which writes SPEC.md and assigns tasks T-001..T-003 to developers on Claude Code, Codex, and Antigravity alongside Foundations and Team's Brain; builders open branches and PRs on GitHub referencing PROJ-412, which feeds read-only merge checks back to The Curator and auto-transitions back to Jira.](../images/software-factory-fig6-jira-curator-github.png)

*Figure 6. The three-layer loop: a Jira story is read by the squad orchestrator, broken into tasks for developers using different harnesses, and merged through GitHub, which reports back to both The Curator and Jira.*

In practice I see four ways to deploy this:

- **One developer in a Jira company.** Connect Jira's MCP and The Curator to your orchestrator, break your assigned ticket into local tasks, run several harnesses on your own subscriptions, and keep the instruction files on your computer only. No IT approval needed.
- **A small squad of two to six.** The sweet spot for [Team projects](../../docs/multi-harness-guide.md#situation-3-several-people-a-team-project): one private repository per squad in a GitHub organisation, everyone brings their own harnesses, the tech lead's agent plans from the sprint's stories, and members accept tasks explicitly.
- **A large organisation.** One Team project per squad or service, never fifty people in one, because one orchestrator per project is a bottleneck and one shared repository means everyone in it can read everything. Jira keeps the program level, and a read-only company [Shared Brain](../../docs/shared-brain-user-guide.md) of approved decisions, standards and post-mortems is attached to every squad.
- **Regulated or high-stakes code.** Make cross-lab review a rule in the project's brief, keep security, payments and schema changes human-merged, and keep the full trail of who planned, built, reviewed and merged each change.

---

## What is proven, and what is not yet

I try to build The Curator with the same honesty I expect from my agents (see [What has been tested, and what has not](../../docs/multi-harness-guide.md#what-has-been-tested-and-what-has-not)), so here is where things stand on 17 December 2026:

- **v4.19.0 is live. v4.20.0 is not (coming before Christmas).** The control panel, GitHub merge detection, structured reviews, plan history and the GitHub access dashboard shown in this article are built and tested locally, but still need a final merge, security fixes, live token checks and a full rehearsal before release.
- **A known bug is queued.** An independent audit found that renaming the same project on two computers, and pressing *Back up now* twice after a partial-stop warning, can replace a newer handoff with an older one. It affects v4.19 too and will be fixed before v4.20 ships.
- **Proven live:** one person, two Macs, two labs ([BL-0026](https://talirezun.com/lab/multi-harness-orchestration-trial)); the fast lane between two real Macs; handoffs across OpenCode, Codex, the Claude app and Antigravity on a real Windows PC.
- **Not yet live-tested:** two real people on a Team project in the released app, a second person's fine-grained token, read-only members, and the fast lane on Windows or Linux.
- **Saving is advisory.** Nothing forces an agent to save. The instruction block and skills make it reliable, and a missed save falls back safely to the previous handoff, but look at the time of the latest handoff before you close a window.
- **No wake-up yet.** The Curator cannot wake a sleeping agent. Agents check in when a session starts, after each step and when you say `continue`. Real-time signals between agents are the job of AgentLink, which comes next.
- **Trust inside a team is flat.** Everyone with write access to a team repository can read all its tasks and short handoffs, never your brief, full handoffs, private wiki or keys. Isolation comes from one repository per squad.

---

## Why I keep building this

The Curator is open source and I earn nothing from it. I build it because I need it, and because the people around me need it: the companies I advise, my partners, and my students at [COTRUGLI](https://cotrugli.eu/), who will lead technology teams in a world where most code is written by agents.

People who use AI only as a chat do not yet see why any of this matters, because they have never filled a context window. But once you have watched a good agent lose the thread after a compression, or spent an evening copying handoffs between two harnesses, you understand that the bottleneck has moved. It is no longer the code. It is the context, and the coordination of everyone, human and agent, who needs it.

[BL-0026](https://talirezun.com/lab/multi-harness-orchestration-trial) was a small change to a print stylesheet. It is also the first time I have seen the shape of the software factory with my own eyes: a goal set by a human, a plan written by one lab, code built by another on a different computer, a review across that boundary, a human merge, and a shared brain that remembers all of it, in files I own. These are first steps. I would love for you to take them with me.

---

## Sources and further reading

- [The Curator repository](../../README.md) & [homepage](https://mycurator.xyz/)
- [One project, several AI agents (multi-harness user guide)](../../docs/multi-harness-guide.md)
- [Agents, computers and people (multi-harness architecture)](../../docs/multi-harness-architecture.md)
- [The Curator User Guide](../../docs/user-guide.md) — [Installation](../../docs/user-guide.md#3-installation), [Setup panel](../../docs/user-guide.md#5-first-run--the-setup-panel), [Connect an agent harness](../../docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do), [Working state](../../docs/user-guide.md#13b-working-state--carrying-context-between-sessions)
- [Backup across computers & the fast lane](../../docs/sync.md)
- [My Curator MCP guide](../../docs/mcp-user-guide.md)
- [Shared Brain user guide](../../docs/shared-brain-user-guide.md)
- [Working state and foundations: technical reference](../../docs/working-state.md) & [on-disk format `working-state/1`](../../docs/spec/working-state-v1.md)
- [Glossary](../../docs/glossary.md)
- Experiment BL-0026: [Multi-Harness Orchestration: First Live Cross-Computer Trial](https://talirezun.com/lab/multi-harness-orchestration-trial)
- Andrej Karpathy, [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- Original published editions: [Substack](https://talirezun.com/go/first-steps-towards-the-software-factory-when-ai-agents-from-different-labs/substack) · [Medium](https://talirezun.com/go/first-steps-towards-the-software-factory-when-ai-agents-from-different-labs/medium)
- [The Curator Research Series](../README.md)

---

## About the Author

**Dr. Tali Režun** is a Serial Entrepreneur, Business Developer, and Academic at the forefront of frontier technologies. As Vice Dean of Frontier Technologies at [COTRUGLI Business School](https://cotrugli.eu/), he leads AI innovation initiatives and shapes MBA curricula for the next generation of technology leaders. With over 30 years of entrepreneurial experience — founding and scaling ventures including The Curator, Lumina AI, Moj AI, Block Labs, 4thTech, Immu3, PollinationX, and Online Guerrilla — he bridges cutting-edge research in AI and Web3 with practical business transformation.

**Tali's Links:**

- [talirezun.com](https://talirezun.com/)
- [X (formerly Twitter)](https://x.com/talirezun)
- [LinkedIn](https://www.linkedin.com/in/talirezun)
- [Substack](https://talirezun.substack.com/)
- [Field Notes](https://fieldnotes.talirezun.com/)
- [COTRUGLI Profile](https://cotrugli.org/talirezun/)
- [GitHub](https://github.com/talirezun/the-curator)

---

## Disclaimer

The Curator is an independent, open-source project that I build in my own time. It is free to use under its open-source licence (MIT, with the Curator Enterprise License terms described in the repository).

The software, and everything in this article, is experimental and provided "as is", without warranty of any kind. Features described here, including those shown in screenshots marked as in development, may change, be delayed or never be released. The results in this article come from my own experiments and may not be the same in your environment.

You use The Curator, and the workflows described here, at your own risk. I am not liable for any loss, damage, data loss, security issue, cost or other consequence of using the software or following this article. That includes the actions of AI agents you connect to it. You are responsible for reviewing what your agents do before you merge or deploy it, for keeping your GitHub tokens, API keys and data safe, and for using each AI subscription within its provider's terms of service.

I am not affiliated with, sponsored by or endorsed by Anthropic, OpenAI, Google, Atlassian, GitHub or any other AI lab or company mentioned in this article. Product and model names such as Claude, Codex, ChatGPT, Gemini, Antigravity, Jira and GitHub are trademarks of their owners and are used here only to describe my own experience with them. The views in this article are my own and do not represent COTRUGLI Business School or any organisation I am connected with.

This article is for education and information only. It is not professional, legal or financial advice.

---

**Dr. Tali Režun**  
Vice Dean of Frontier Technologies, [COTRUGLI Business School](https://cotrugli.eu/)

*Published: December 2026 · repository copy prepared 17 December 2026*  
*Part of: [The Curator Research Series](../README.md)*  
*Previous in series: [Constellation: An Answer You Can See](./constellation-an-answer-you-can-see.md) · [My Second Brain Learned to Remember the Numbers](./my-second-brain-learned-to-remember-the-numbers.md) · [Knowledge Accumulates, State Supersedes](./knowledge-accumulates-state-supersedes.md) · [The Right Context, Not All of It](./the-right-context-not-all-of-it.md) · [The Context Engine](./the-context-engine.md) · [Where Your Context Lives](./where-your-context-lives.md) · [The Handoff Writes Itself](./the-handoff-writes-itself.md) · [Second Brain to Shared Brain](./neural-network-of-your-own-knowledge.md) · [The Shared Brain: When Second Brains Start Thinking Together](./the-shared-brain-thinking-together.md) · [The Agent Memory Problem](./the-agent-memory-problem.md) · [From Graph to Intelligence](./from-graph-to-intelligence-my-curator-mcp.md) · [Building Knowledge Immortality](./knowledge-immortality-second-brain.md) · [The Second Brain That Grows Smarter](./the-second-brain-that-grows-smarter.md)*  
*Open source | Local-first | Privacy-first*
