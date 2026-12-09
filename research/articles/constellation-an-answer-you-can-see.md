# Constellation: An Answer You Can See

## How The Curator became a research instrument for people who work with AI every day

**By Dr. Tali Režun**
Vice Dean of Frontier Technologies, [COTRUGLI Business School](https://cotrugli.eu/)
Serial Entrepreneur · AI Researcher · Builder of Second Brains

> A second brain that answers a question should also show where the answer came from. This article describes Constellation, the three-dimensional map beside Ask in The Curator v4.14.0: which pages an answer read, which it quoted, how those pages connect, and how the same map helps you select, question and keep your research.
>
> *From Lab to Life Series · The Curator: Article 14*

> **About this repository copy.** The article was published on [Substack](https://talirezun.substack.com/p/constellation-an-answer-you-can-see) and written against The Curator **v4.14.0**, released on 9 December 2026, and this copy was prepared on 9 December 2026 against the same release. Every product mention links to the part of the documentation that describes it. The tables are reproduced as text rather than as the images in the original, and the social-media graphics and the repository statistics image made for the launch are left out. Two screenshots of the app are included as figures, with descriptive text for each.

![A cubist painting of a man at a laptop, looking out toward a glowing blue network of linked nodes that spreads across the right side of the picture.](../images/constellation-cover.jpg)

---

## Table of Contents

1. [First, what is The Curator?](#first-what-is-the-curator)
2. [How I actually use it](#how-i-actually-use-it)
3. [The agents' brain, and why coders should care](#the-agents-brain-and-why-coders-should-care)
4. [Constellation: the map beside Ask](#constellation-the-map-beside-ask)
5. [Two outputs, one question](#two-outputs-one-question)
6. [A research instrument, piece by piece](#a-research-instrument-piece-by-piece)
7. [What happens behind the answer](#what-happens-behind-the-answer)
8. [Ways to research with it](#ways-to-research-with-it)
9. [Honest limits](#honest-limits)
10. [Getting started](#getting-started)
11. [Built with a community](#built-with-a-community)
12. [Sources and further reading](#sources-and-further-reading)
13. [About the Author](#about-the-author)
14. [Disclaimer](#disclaimer)

---

For a long time I have looked at my own knowledge as a picture. Open a large second brain in Obsidian's graph view and you get something breathtaking: thousands of points of light, threads running between them, clusters that look like galaxies. Then, a few seconds later, you get lost. You lose direction. It is a beautiful visualisation, and that is all it is, because there is no question behind it.

In [The Curator](../../README.md) I had the opposite experience. In its [Ask](../../docs/user-guide.md#9-chat-with-your-brain) section I could put a question to my brain and get a precise answer with numbered sources. But the answer was words. The Sources list told me which pages it had used, but I could not see where those pages sat in the network, what surrounded them, which of them belonged together and which one was standing alone at the edge.

Version 4.14.0, released today (i.e. 09.12.2026), joins the two. It puts a three-dimensional map of your brain right beside the conversation. I named the feature **Constellation**; on screen it is simply called the **Map**. Ask a question and the map lights up the exact pages the answer read and quoted, numbers them exactly like the Sources list, and brings the camera to them. Everything else fades into the background. You get the answer in words, and you get the same answer as a picture of your own knowledge.

This article continues the Curator series. Earlier pieces covered how the wiki compounds (*[The Second Brain That Grows Smarter](./the-second-brain-that-grows-smarter.md)*), how a team shares one brain (*[Second Brain to Shared Brain](./neural-network-of-your-own-knowledge.md)*), how agents keep their place between sessions (*[The Handoff Writes Itself](./the-handoff-writes-itself.md)*, *[The Context Engine](./the-context-engine.md)*) and how the app learned to keep exact numbers (*[My Second Brain Learned to Remember the Numbers](./my-second-brain-learned-to-remember-the-numbers.md)*). This one is about something I did not plan for when I started: The Curator turning into a research tool for serious work.

---

## First, what is The Curator?

The question I hear most is not about features. It is simpler: what is this thing, actually? The product's positioning line is "Your brain. Your team's brain. Your agents' brain." It is accurate, and I have learned that on its own it is hard to grasp. So let me start with a picture.

Imagine two ways of working with a library. In the first, every time you ask something, an assistant runs into the stacks, pulls out paragraphs that look relevant, reads them, answers you, and forgets everything once you leave. Tomorrow it starts from zero again. That is how most AI document tools work; the technical name is retrieval-augmented generation, or RAG.

In the second, a librarian reads every new book once, when it arrives, and writes it into an encyclopedia that belongs to you: one page summarising the book, plus a page for every person, tool, company and idea it mentions, each one linked to the others. When the next book mentions the same person, the librarian updates that person's page instead of starting a new one. Contradictions are flagged. The knowledge is compiled once and kept current, rather than rediscovered on every question.

The second library is The Curator. You drop in articles, PDFs, notes and transcripts, and it builds an interlinked wiki. A typical source becomes around 18 to 20 pages: one summary, plus entity pages (people, tools, companies) and concept pages (ideas, techniques), all joined by links. There is no vector database and no hidden index. The links are the structure. Three properties make it different from yet another AI app:

- **It lives on your computer.** Everything is plain Markdown in ordinary folders. No account, no proprietary format, no export step: the files are the product. Obsidian opens the same folder, and backup and sync run through your own private GitHub repository. I run no service that could see your data.
- **It is not tied to one AI.** The Curator ships with an [MCP server](../../docs/mcp-user-guide.md), a standard connector that AI tools use to reach outside data. Claude, GPT-based tools, Google's Antigravity, OpenCode, or a local open-weight model in LM Studio can all read and write the same brain.
- **It compounds.** This is not a static library. Every new source strengthens pages that already exist, so the more you put in, the more you get out. It is hard to appreciate before you try it, and then it is hard to go back.

That is where the three brains in the positioning line come from:

| **Brain** | **What it holds** | **How it behaves**
|---|---|---|
| **Your brain** | What you read and understood, one wiki per domain | Knowledge accumulates |
| **Your team's brain** ([Shared Brain](../../docs/shared-brain-user-guide.md)) | The same, built together by a team, cohort or research group, one opted-in domain at a time | Accumulates, collectively |
| **Your agents' brain** | Where work stands per project: standing brief, handoff, decisions, what was tried and ruled out ([working state](../../docs/working-state.md)) | State supersedes: each save replaces the last |

The rule behind all three fits in one line: knowledge accumulates, state supersedes.

---

## How I actually use it

Everyone who uses The Curator arrives at their own setup, and people from all over the world write to me with approaches I would never have thought of. Here is mine. I keep around ten brains plus one shared brain. Each brain is a domain, a siloed wiki of its own; the word comes from the Obsidian world, where you can open each one as a vault.

### The articles brain

I write a lot, and every article goes into my articles brain, together with the material that shaped it: the notes, the research, the conversations that led to the argument. When I want to remember how my thinking looked one, two or three years ago, I ask. I can do that in The Curator's own Ask section, or I can go to Claude, to a GPT-based tool or to Antigravity and ask there, through the MCP. I can even run a local open-weight model through OpenCode or LM Studio and research my brain without a cloud model at all.

Think about what that means. I am not locked to a vendor. I research my own knowledge with whichever agent harness I have credits in that week, and every one of them sees the same files.

### The projects brain

At the moment I am building five projects in parallel: The Curator itself, AgentLink, the Conduit framework for my students, the Organisation of Tomorrow (ØØT), and Emerald Shield. Each one produces hundreds of decisions: why we chose one approach over another, which UI and UX details were polished and why, which backend trade-offs we accepted, which feature we tried months ago and dropped because it did not work, what the community asked for. Nobody can remember all of that. My projects brain does, and it also evolves over time.

### The runbooks brain

Runbooks are step-by-step instructions for coding agents: how to build, test, release and deploy a specific project. You never get them right the first time. They are adjusted to the computer you work on, the resources you have, the CI pipelines you run and the hosting provider you deploy to. Now imagine a brain full of such instructions, per project, that every agent harness can read. That is independence. Whichever tool I open, it starts from the same playbook.

No matter which brain I was building, I always hit the same wall: I could not see it. I could ask, and I could read, but I could not picture how the knowledge was connected or how it was changing as it grew. That wall is what Constellation removes.

---

## The agents' brain, and why coders should care

Anyone who has built a serious codebase or run a serious research project with AI knows it is multi-session work. And if you want results that are truly good, it becomes multi-harness work as well. I build mostly in Claude Code, I work in combination with Antigravity, and I use Google's newest models for audits. Different harnesses and different models give you different results, and combining them takes the work to another level. The hard part is keeping context: from one session to the next, and from one harness to another.

The Curator automates that. For an agent it offers three layers:

- **Knowledge**: your brains and shared brains, the big picture and the long memory.
- **State**: where the build stands right now, what happened in the last session, what another harness did an hour ago, which decisions were made and which paths were ruled out. Each save replaces the previous one, so an agent never resumes from stale instructions.
- **Foundations**: canonical documents you write in Markdown, such as an architecture overview or a project brief, which agents read word for word.

Because all of this lives in The Curator and not inside any single tool, a session started in one harness on one computer can be picked up by a different harness, a different model or a different machine. The MCP exposes 24 tools for it: reading and searching the wiki, writing findings back into it, and saving and loading working state.

---

## Constellation: the map beside Ask

![Screenshot of The Curator with Ask on the left and the Map on the right. The answer to the question why Constellation was built quotes numbered pages, which are lit on a dark three-dimensional map while the rest of the network stays faint.](../images/constellation-map-1.jpg)

*Figure 1. Ask on the left, the Map on the right, with the map's layers set to the Research view.*

The idea is simple to describe. Every page of your brain is a dot. Every link between two pages is a line. It is the same network Obsidian draws, but drawn differently on purpose: in three dimensions, with each domain as its own cloud in its own colour, all of them arranged together so you see your whole brain at once. Shared Brain domains appear as clouds of their own.

The difference is that this map has a job. When you ask a question, the map shows where the answer came from:

| **On the map** | **What it means**
|---|---|
| **Lit, with a number** | A page the answer quoted. The number is its number in the Sources list. |
| **Lit, no number** | A page the answer read but did not quote. |
| **Half-lit** | A page quoted by an earlier answer in the same chat. |
| **Faint** | Every other page. |

One numbering runs through everything: badge 3 on the map and row 3 in Sources are the same page. While the answer is being written the map holds still, so numbers do not jump around; when the answer settles, the camera makes one smooth move to fit every quoted page and its links. A quoted page that no line connects to the others wears a dashed ring and is marked "stands alone" in Sources. That small detail turns out to be one of the most useful signals in the whole feature.

Two practical points matter here. The map costs nothing extra: it uses the pages the answer already read and the citations it already wrote, so there is no additional AI call. And the map itself runs entirely on your computer. Layout, drawing, navigation and selection need no network. Only asking a new question goes to the AI provider you chose.

*"While you chat, the neural network graph rearranges itself and shows you the connections that you get answers out of." That is how I described the idea before a single line of it was built.*

---

## Two outputs, one question

What makes Constellation a research tool is not the 3D graphics. It is the way the written answer and the map complement each other.

**The words give you the content.** Figures, dates, caveats, the reasoning, and when your sources disagree, both sides with their sources. A map cannot tell you what was said.

**The map gives you the shape of the evidence.** At a glance you see whether an answer rests on one tight cluster of related notes or on pages scattered across your brain. You see what was considered and left out: the head of the map says, for example, "50 pages read, 8 quoted". You see which source stands alone, which is either a hint that it does not belong in this argument, or a hint that your wiki is missing a link. And you see what surrounds the answer: the neighbouring pages it did not use, which are often exactly where the next question lives.

In the screenshot above I asked my projects brain why we built Constellation and which decisions shaped how the map behaves. The answer came back from my own design records, in words, with numbered sources. The map showed me where those records sit in the network, and what is around them.

One rule never bends: the Sources stay as text under every answer, map open or closed. The map adds a view; it never replaces the evidence. And it does not prove an answer is right. It shows you which pages the answer used, so you can check.

---

## A research instrument, piece by piece

### Navigation

"The whole point is the navigation," I kept repeating while we designed it. Drag to turn the map, scroll to zoom toward the point under your cursor, point at a dot to see a card with its title, domain, type and how many pages link to it. Click a dot and its neighbours light up with titles; double-click to fly to it; press Esc to step back from page to domain to whole brain. A breadcrumb shows where you are ("Whole brain › Articles"), a small inset shows where the camera is looking, and everything works from the keyboard too. Titles appear by importance as you come closer: far away you see domain names, close up the pages in view get a small label.

### Layers

The Layers panel is where you tune the map to the research you are doing. It opens on the **Research** view: the answer, its links, titles by zoom, the pages it read, and your selection. **Everything** turns all layers on. Change any switch and the view becomes **Custom**, and the map head says so.

- **Read, not quoted** and **Earlier in this chat** show what the answer considered and what earlier answers used.
- **Links** switches between the answer's own links and all links as thin lines.
- **Page types**: summaries, entities and concepts can each be switched off. A switched-off type turns faint, never disappears, and quoted pages always stay visible. **Shapes** draws each type with its own shape.
- **Most linked** rings the hubs of your brain; **Nothing links here** marks pages no other page points to; **Added recently** shows what arrived this week or this month.
- **Domains** shows names and page counts in the wide view.

If you want to see which people or companies carry an answer, switch off summaries and concepts. If you want to see how fresh the evidence is, turn on Added recently. Turning a layer on costs your computer nothing extra to draw.

### Select and ask

This is the feature I use most. Press S, draw a lasso around a group of dots, and ask a question about those pages only. Before you pay anything, one line tells you exactly what will be read, for example "All 18 read in full", or "31 read in full · 2 in part · 87 by title only". Then one button carries the price: "Ask about 18 pages · ≈ $0.002–$0.004". You can select up to 200 pages at once.

The answer reads only your selection, and it will tell you when your selection does not cover something. That is the point. It lets you interrogate one cluster: "What connects these?", "Summarise this part", "What is in these that the answer missed?"

![Screenshot of the Map after a lasso selection of 33 pages, with the question What connects these pages? Twenty-three pages are read in full and ten by title only; the quoted pages are numbered and lit, and dashed rings mark pages that stand alone.](../images/constellation-map-2.jpg)

*Figure 2. Select and ask: 33 selected pages, 23 read in full and 10 by title only, and the answer to "What connects these pages?".*

### Connect two notes

Pick two pages and the map draws the path of links between them, numbering each step. Finding the path is free and worked out on your computer. One optional, priced button sends an ordinary question about that path to Ask. It is a simple way to find the bridges between two parts of your thinking.

### Going back

Every answer in a chat can be shown on the map again. Pick it from "Answers in this chat" and the map moves back to that answer's pages, numbers and view; "Back to latest" returns you. Because earlier answers stay half-lit, a research session leaves a visible trail you can walk back through.

### Keep your research

Research that disappears when you close the chat is wasted. From the map you can save your questions and answers to your wiki as one research page linked to the quoted pages (priced on the button, typically a fraction of a cent), save the current view for free, or copy everything as Markdown. A saved research page appears on the map a moment later with a "new" ring, and later answers can quote it. Research becomes compiled knowledge again. That loop, ask, see, select, keep, is what turns a second brain into a research instrument.

---

## What happens behind the answer

A large brain raises an obvious problem: no model can read 3,500 pages for every question. So Ask was rebuilt for this release. On a large wiki it works in two steps. First, a fast, inexpensive planning model reads a compact card for every page (its kind, title, dates and first line) and picks the pages that answer the question, each with a short reason. Then the model you chose reads those pages in order, each given a fair share of the reading budget, and writes the answer. Under the Sources you can open "How the pages were chosen" and see every pick and its reason. Questions such as "my latest five articles" or "what did I write in October" are handled by the app itself, using the dates your sources state. The mechanics are in the user guide's sections on [how Ask chooses the pages on a large wiki](../../docs/user-guide.md#how-ask-chooses-the-pages-on-a-large-wiki) and [latest questions and publication dates](../../docs/user-guide.md#latest-questions-and-publication-dates).

I tested this honestly, on a copy of my own 3,500-page articles brain, with 31 reference questions of different kinds: facts, timelines, contradictions, bridges between topics, open gaps.

| **Who answers** | **How** | **Correct / partial / wrong**
|---|---|---|
| Gemini 3.7 Flash | The Curator's Ask, plan then read | **23 / 8 / 0** |
| Claude Sonnet | Through the MCP, about 47 tool calls | 24 / 7 / 0 |
| Claude Opus 5.5 | Through the MCP, about 76 tool calls | 26 / 4 / 1 |

In other words, a single Ask in the app came out level with a frontier model doing its own research over the MCP, at about $0.028 and 24 seconds per question with Gemini 3.7 Flash (about $0.056 once Google's promotional price ends on 1 January 2027). The cheaper default model is faster and less complete, roughly 14 of 31. The app never switches your model without asking. These numbers come from one test set on one brain, mine; they show how the options compared, not a guarantee for every wiki. The model choices and their trade-offs are in the user guide's section on [which model answers Ask](../../docs/user-guide.md#which-model-answers-ask).

On the drawing side, the map adapts to your computer. It runs at a Full level with glow, a Light level without it, or as a still drawing if the computer cannot keep up, and it steps down on its own but never silently: one grey line says "Running lighter on this computer". You can also choose the level, or switch the map off, in Settings.

---

## Ways to research with it

The honest truth is that the use cases are still being discovered, by me and by the community. Here are the patterns that have already proven themselves:

| **Pattern** | **What you do**
|---|---|
| **Survey, then zoom** | Open the map at rest, look at the clusters, ask a broad question, then double-click into a cluster. |
| **Interrogate a cluster** | Lasso a group, read the line that says what will be read, ask "What is in these that the answer missed?" |
| **Find the bridges** | Look for pages linking two groups; use Connect two notes between them; turn on Most linked. |
| **Spot the outlier** | A quoted page that "stands alone"; pages nobody links to. Does it belong, or is a link missing? |
| **Follow your thinking over time** | Ask several questions in one chat and compare the half-lit trail of earlier answers. |
| **Keep and re-ingest** | Save one research page per session, so tomorrow's answers can quote today's research. |

**For coders.** Ask your projects brain "why did we choose approach B over A, and what depends on that decision?" The answer gives you the reasoning; the map shows the decision page, the pages that link to it, and any record that stands alone. Your coding agent, meanwhile, works through the MCP and records its decisions and handoffs in the agents' brain. Both of you read the same files. The map is the human's view of that shared knowledge.

**For researchers.** A literature domain of a few hundred papers, a question about which studies report a given result. The written answer lists the findings with source numbers. The map shows which papers cluster together, which one bridges two bodies of work, and which one is quoted but connected to nothing else.

**For organisations.** Start a [shared brain](../../docs/shared-brain-user-guide.md), invite colleagues and partners, sync it through a private GitHub repository you control. People come and go; the knowledge stays, and that knowledge is organisational IP. With Constellation, a new colleague can open the team's brain, see its clusters of clients, projects and methods, and ask it questions with numbered sources lit on the map. Analysing an organisation's accumulated knowledge this way is something I find genuinely exciting.

---

## Honest limits

I prefer to say clearly what does not work yet:

- **One domain per question.** The map draws every domain at once, but an answer comes from one domain, so only that domain lights up. Links between domains are not drawn. Connect two notes can cross from one domain to another only through a page with the same name in both.
- **Agents cannot see the map.** It is a human interface inside the app. Agents get the 24 MCP tools, not the picture.
- **The map is only as good as your links.** If an ingest produced few links, you will see scattered dots.
- **Ask needs an API key** from Gemini, Anthropic or OpenRouter. The app's own calls do not use local models yet, although a local model can read your wiki through the MCP.
- **Tested at the scale I have.** The map was measured on a brain of about 3,500 pages and designed for 10,000 to 20,000. On the map, up to 12 quoted pages carry a title; every quoted page is always titled in Sources.
- **Coming next:** dots coloured by page type arrive in the next release. Shared Brain is still in beta.
- **Not a validated professional tool.** For medicine, finance or regulated work, treat it as a reading and organising aid and check every figure against the original document, which The Curator keeps one click away.

---

## Getting started

The Curator is free and open source. There are desktop apps for macOS and Windows ([Mac app guide](../../docs/mac-app.md), [Windows install guide](../../docs/install-windows.md)); Linux users still run it as a local server for now. A Linux app will follow, it just takes a little longer because I am the only one building this.

Neither app has a developer ID yet, so your operating system will ask you to allow it the first time. It is a short process, and the Lumina assistant on the Curator website (mycurator.xyz) will walk you through it step by step.

After that, you have two ways to power it, and you can use both:

- **Add an API key** from Gemini, Anthropic or OpenRouter in the app. Through OpenRouter alone you can choose among hundreds of models to drive ingestion, Wiki health and Ask. Constellation lives inside Ask, so Ask needs this key; the map itself does not, and it works without a network connection.
- **Use the subscriptions you already pay for.** Connect the [MCP](../../docs/mcp-user-guide.md) to Claude, a GPT-based tool, Antigravity or OpenCode and build and query your brains from there. The MCP is fully standalone and reaches everything your brain holds; only the map itself stays in the app.

The install steps are in the [README](../../README.md) and the [user guide's installation section](../../docs/user-guide.md#3-installation).

That is the cost picture: the software is free, the files are yours, and a question costs a few cents with the recommended model, or nothing extra if you work through a subscription you already have.

---

## Built with a community

After this many releases and commits, The Curator has become a serious project, and it would have been impossible without the people who use it and write back. Over the last ten versions it also changed its face: one unified design across every section, and a switch between a Simple view that hides complexity and a Pro view that shows every figure, both free. A few releases ago it learned to remember exact numbers, dates and facts, not only the reasoning behind them, so it now serves as a store for hard data as well as for the "why". Almost all of these ideas came from the community.

Not long ago, being able to question a large body of knowledge and see the shape of the evidence behind each answer felt like something reserved for well-funded research labs. Today it runs on a laptop, on plain files you own, with whichever AI you choose, for a few cents a question. I use it every day, in parallel with my agents and my AI tools, and I still find new ways to use it every week.

*"Something that I would use every day, because I think we are not getting the full value out of our second or shared brains." That was the reason I started Constellation. Now it is the reason I keep opening it.*

Try it, build your first brain, ask it a question, and watch the answer light up. Then tell me what you discovered. The use cases are still being written, and some of the best ones will be yours.

---

## Sources and further reading

- [User guide: The Map beside Ask (Constellation)](../../docs/user-guide.md#the-map-beside-ask-constellation)
- [User guide: How Ask chooses the pages on a large wiki](../../docs/user-guide.md#how-ask-chooses-the-pages-on-a-large-wiki)
- [User guide: Which model answers Ask](../../docs/user-guide.md#which-model-answers-ask)
- [User guide: Latest questions and publication dates](../../docs/user-guide.md#latest-questions-and-publication-dates)
- [User guide: Chat with your brain](../../docs/user-guide.md#9-chat-with-your-brain)
- [My Curator MCP guide](../../docs/mcp-user-guide.md)
- [Shared Brain user guide](../../docs/shared-brain-user-guide.md)
- [Working state and foundations: technical reference](../../docs/working-state.md)
- [Use cases](../../docs/use-cases.md)
- Earlier in this series: [*The Second Brain That Grows Smarter*](./the-second-brain-that-grows-smarter.md), [*Second Brain to Shared Brain*](./neural-network-of-your-own-knowledge.md), [*The Handoff Writes Itself*](./the-handoff-writes-itself.md), [*The Context Engine*](./the-context-engine.md), [*My Second Brain Learned to Remember the Numbers*](./my-second-brain-learned-to-remember-the-numbers.md)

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

The Curator is experimental, open-source software under active development. It is released under the MIT License and provided "as is", without warranty of any kind, express or implied. That includes any warranty of merchantability, fitness for a particular purpose or freedom from errors. New versions ship often, features change, and bugs are possible. The author and contributors accept no liability for any loss of data, damage, cost or other consequence of installing or using the software, to the extent the law allows. Before you rely on The Curator for important work, back up your knowledge folder regularly, for example to your own private GitHub repository.

The desktop apps for macOS and Windows are not yet signed with a developer ID. Allowing them on your computer is your decision and at your own risk.

The Curator runs on your computer, and I do not operate any service that receives, stores or can access your data. Your files stay in your folder. When you use AI features, your questions and the relevant pages go straight from your computer to the AI provider you choose, using your own API key. That use is governed by that provider's terms and privacy policy, and any usage costs are billed to you by that provider. If you sync, the sync runs through your own GitHub account, under GitHub's terms. Features marked beta, such as Shared Brain, may change or behave in unexpected ways.

AI-generated answers can be incomplete or wrong. The Curator is a tool for reading and organising your own material. It is not professional, legal, medical, financial or investment advice. Always check important facts and figures against the original sources.

---

**Dr. Tali Režun**
Vice Dean of Frontier Technologies, [COTRUGLI Business School](https://cotrugli.eu/)

*Published: December 2026 · repository copy prepared 9 December 2026*
*Part of: [The Curator Research Series](https://github.com/talirezun/the-curator/tree/main/research)*
*Previous in series: [My Second Brain Learned to Remember the Numbers](./my-second-brain-learned-to-remember-the-numbers.md) · [The Second Brain That Grows Smarter](./the-second-brain-that-grows-smarter.md) · [Building Knowledge Immortality](./knowledge-immortality-second-brain.md) · [From Graph to Intelligence](./from-graph-to-intelligence-my-curator-mcp.md) · [The Agent Memory Problem](./the-agent-memory-problem.md) · [The Shared Brain: When Second Brains Start Thinking Together](./the-shared-brain-thinking-together.md) · [Second Brain to Shared Brain](./neural-network-of-your-own-knowledge.md) · [The Handoff Writes Itself](./the-handoff-writes-itself.md) · [Where Your Context Lives](./where-your-context-lives.md) · [The Context Engine](./the-context-engine.md) · [The Right Context, Not All of It](./the-right-context-not-all-of-it.md) · [Knowledge Accumulates, State Supersedes](./knowledge-accumulates-state-supersedes.md)*
*Open source | Local-first | Privacy-first*
