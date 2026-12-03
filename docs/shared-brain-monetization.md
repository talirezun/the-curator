# Monetizing your Shared Brain

**For**: domain experts, researchers, artists, educators, scientists, consultants, and organisations who want to **charge for access** to a Shared Brain they've built. This guide explains how Shared Brain's architecture makes paid access possible **today**, with zero code changes, using no-code or low-code tools you already know.
**Companions**: [Shared Brain User Guide](shared-brain-user-guide.md) (setup walkthrough) · [Architecture](shared-brain.md) (how it works internally) · [Admin Operations](shared-brain-admin.md) (ongoing duties) · [Compliance Reference](shared-brain-compliance.md) (GDPR / IP / tax considerations)

> ⓘ This guide is for **brain admins who want to monetize**. If you just want to *join* a paid brain as a buyer, you only need the [User Guide](shared-brain-user-guide.md) — your admin handles all of this on their end.

---

## 1 — Why this is a real opportunity

The Curator's Shared Brain feature has a property that makes it uniquely suitable for paid knowledge products: **the brain compounds with every contribution**. A Notion template is bought once and frozen. A Shared Brain a buyer subscribes to keeps getting richer every week as you (and any other contributors) add reading, synthesis, and insights.

This means people will pay **subscription** prices for access — not just one-time fees — because the value keeps growing. Pricing comparables from adjacent markets:

| Product type | Typical pricing | Why people pay |
|---|---|---|
| Notion templates | €10-50 one-time | Static template |
| Substack newsletters | €5-15/month | Ongoing content stream |
| Patreon tiers | €3-50/month | Ongoing access + community |
| Subscription-based newsletters and learning communities | €10-30/month | Curated synthesis from someone trusted |
| Premium research subscriptions (Stratechery, Ben Thompson) | €15/month | Single expert's recurring insight |
| **A Shared Brain** | **€5-30/month** | **Compounding knowledge graph + recurring synthesis + searchable via Claude** |

Who's positioned well to monetize:

- **Independent researchers** (e.g. AI safety analyst with 4 years of paper reading)
- **University professors / PhDs** with deep niche expertise
- **Industry experts** (VC partners, biotech analysts, longevity researchers)
- **Artists / designers** sharing their visual reference brain + commentary
- **Specialist consultants** with curated client-engagement patterns
- **Subject-matter content creators** who already have audiences and want to convert them
- **Organisations** with high-value internal knowledge (consulting firms, research orgs, agencies)

---

## 2 — The architecture: knowing the "gates"

Before you set anything up, understand **where access is controlled** in Shared Brain. There are four gates, in series. Each one is a place where you (the admin) can charge money, restrict access, or revoke access.

```mermaid
flowchart LR
  Visitor["Visitor / Buyer"]
  Pay["💳 Payment platform<br/>Stripe / Gumroad / Lemon Squeezy"]
  Gate1["🚪 Gate 1<br/>GitHub Collaborator"]
  Gate2["🚪 Gate 2<br/>PAT scope chosen<br/>by buyer (you instruct)"]
  Gate3["🚪 Gate 3<br/>Invite token<br/>(you send)"]
  Gate4["🚪 Gate 4<br/>Curator app installed<br/>(buyer's responsibility)"]
  Brain["🧠 Your Shared Brain"]

  Visitor -->|"pays"| Pay
  Pay -->|"webhook + email"| Admin["You (Admin)"]
  Admin -->|"adds buyer as<br/>collaborator on repo"| Gate1
  Admin -->|"sends invite token<br/>+ PAT scope guidance"| Gate3
  Gate3 --> Gate2
  Gate1 --> Gate2
  Gate2 --> Gate4
  Gate4 --> Brain
```

### Gate 1 — GitHub collaborator (THE money gate)

This is **the** gate. Whether someone has paid or not, they cannot push or pull from the shared brain unless you've added them as a GitHub collaborator on the repo. Removing the collaborator status revokes their access immediately.

> 🔑 **All your access control happens here.** Pay → add collaborator. Cancel → remove collaborator. Refund → remove collaborator. This is the single gate you control 100%.

### Gate 2 — PAT scope (an honour-system tier, NOT an enforced one)

When the buyer creates their fine-grained Personal Access Token, you can instruct them to create it with either:

- **Contents: Read** — they Pull the collective wiki and do not Push
- **Contents: Read AND write** — they Pull and Push

The Curator wizard calls GitHub once at PAT-paste time, reads `permissions.push` off the repo response, and stores the verdict as `read_only` on the buyer's connection. Push and Synthesize then refuse when that flag is `true`, with a clear message instead of a confusing mid-stream GitHub 403.

> ⚠️ **`read_only` is a CLIENT-SIDE flag, self-declared by the buyer's own copy of The Curator, and
> it is not a paywall.** It lives in a JSON file on their machine that they can edit, and the
> refusals it drives are enforced by their app, not by your repo. A buyer on the "read-only tier"
> who pastes a read-and-write PAT — or edits the flag — pushes successfully, because **you added
> them as a collaborator with write access and GitHub is doing exactly what you told it to.**
>
> **Gate 1 is the only gate GitHub enforces.** What Gate 2 buys you is a clear, correct default and
> an honest experience for a buyer who follows instructions. Price and describe it as that.
>
> **A REAL two-tier product needs a real permission split**, which GitHub can do and this app does
> not wire up: put the repo in an ORGANISATION and add read-only buyers to a team with **Read**
> access and contributors to a team with **Write** access. Then a read-only buyer's push is refused
> by GitHub itself, whatever their client believes. That is an org-plan setup you configure on
> github.com — no Curator change is needed for it to work, and none of it is automated here.

### Gate 3 — Invite token (UX, not security)

The `sbi_…` invite token contains repo metadata (name, branch, folder slug). **It carries no credentials and grants no access by itself.** Its only job is to save the buyer from typing the repo URL into the wizard. You email it to buyers; you can also publish it publicly without security risk — Gate 1 still controls actual access.

### Gate 4 — Curator app installed

The buyer needs The Curator running on their own machine. Free, open-source, installs in ~5 minutes. Not a gate you control — it's a gate the buyer has to walk through themselves.

---

## 3 — Three monetization patterns

All three work today, on the shipping app, with **zero code changes** to The Curator.

### Pattern A — Subscription access ("Substack for knowledge graphs")

**Pricing**: €5-30/month recurring.
**Best for**: ongoing research domains (AI papers, biotech, VC, longevity, security) where new content arrives weekly.
**Effort**: low setup, light ongoing (admin manually onboards each buyer, ~3 min/buyer).

How it works:

1. You sell monthly access via a payment platform (Gumroad, Lemon Squeezy, Stripe).
2. On payment, you receive an email/webhook with the buyer's email + a GitHub username they provided at checkout.
3. You add them as a collaborator on your private repo and send them the invite token.
4. They join the brain in their own Curator app.
5. Each week you ingest new reading into your personal opted-in domain, then Send and Combine. Buyers press Get updates at their leisure.
6. Cancellation: payment platform notifies you → you remove them as collaborator. Their already-pulled local content stays on their machine (like canceling Spotify doesn't reclaim songs you downloaded for offline).

### Pattern B — One-time knowledge product (a "book that updates")

**Pricing**: €15-50 one-time.
**Best for**: finished bodies of work — e.g. *"100 hours of biotech VC reading 2020-2026, synthesised into 500 pages"*.
**Effort**: medium setup, near-zero ongoing.

How it works:

1. You spend weeks building a high-quality brain
2. List it as a one-time product on Gumroad/Lemon Squeezy
3. Buyers pay once → you add them as collaborator (could be read-only PAT) → they Pull everything once and keep their local copy
4. You may or may not continue updating the brain; either way, buyers got what they paid for at the moment of purchase

This is closest to selling a Notion template, but with the bonus that buyers can use it through Claude Desktop via the My Curator MCP for deep research over it.

### Pattern C — Free + sponsorship

**Pricing**: free brain, donations via GitHub Sponsors / Open Collective / Buy Me a Coffee.
**Best for**: experts who want maximum reach and accept that monetization is voluntary.
**Effort**: medium ongoing (you commit to running the brain free).

How it works:

1. You make the invite token public (e.g. on Twitter/X, your website)
2. Anyone can request to join — you add as collaborator for everyone willing to wait
3. Donate buttons let supporters give back. GitHub Sponsors is the simplest path for technical audiences.

---

## 4 — Tiered access (read-only vs read+write)

Many shared brains benefit from **two tiers** instead of one:

```mermaid
flowchart TB
  Free["🆓 Free / Lower-tier<br/>(Pull only)"] -->|"creates PAT with<br/>Contents: Read"| GitHub["Private GitHub Repo"]
  Paid["💰 Paid / Upper-tier<br/>(Pull + Push)"] -->|"creates PAT with<br/>Contents: Read + Write"| GitHub
  GitHub --> Brain["🧠 Shared Brain"]
```

| Tier | What they can do | What they pay | Enforced by |
|---|---|---|---|
| **Read-only** | Pull the collective wiki, read everything, query via Claude (MCP) | Free or small one-time fee | Their own Curator client (see Gate 2's warning) — or by GitHub, if you use an org repo with a Read team |
| **Contributor (read+write)** | Pull + Push their own reading and synthesis into the collective | Recurring monthly fee | GitHub collaborator access (Gate 1) |

**Why this is powerful**: you let people sample the brain free (read-only) before they upgrade. Contributors get their facts into the collective and are attributed on every page they enriched — as a **pseudonymous 8-character short-id**, not by name. **Do not sell "your name on the page": collective wiki pages have never carried names and still do not.** Provenance sections and conflict markers show the shortened UUID only. There *is* a name-attribution setting, but it governs something narrower and less saleable: a contributor who opts in has their display name written into their raw contribution records in the repo, readable by every collaborator — not rendered on any wiki page (see [`shared-brain.md` § Decision 6a](shared-brain.md#6a-attribution--uuids-on-collective-pages-always-the-real-name-only-if-you-opt-in)). It is off by default, chosen once at join time, and not retroactively removable, so treat it as a privacy control rather than a perk to advertise.

> ✅ **Read-only membership is first-class as of v3.0.4.** A read-only PAT
> shows a yellow notice in the join wizard but the member can continue,
> skip domain selection entirely, and save. Their connection card shows a
> **read-only member** pill, hides the Push button, and the backend refuses
> Push/synthesis for that connection — they can only Pull.

How to implement (no code, just admin instructions):

1. When someone joins the read-only tier, you instruct them: *"When creating your PAT, set Contents permission to Read-only (NOT Read and write)."* The Curator wizard shows the yellow notice *"Token works but is read-only. You can continue as a read-only member"* — for the read-only tier, that's the desired outcome. They continue through the wizard (contributing-domain selection is optional for them), save, and can Pull but not Push.
2. When someone upgrades to contributor, instruct them: *"Create a new PAT with Contents: Read AND write, then on your connection's card use Leave this Shared Brain and join again with the same invite token."* (Re-running the Join wizard without leaving is refused: one brain, one membership per computer; Replace token keeps the read-only setting.) The green ✓ appears and the new connection can Push. They join as a new member with a new contributor id; nothing is lost, because a read-only connection never pushed anything. See [`shared-brain-admin.md`](shared-brain-admin.md#a-members-card-says-read-only-member-and-they-cant-push).

---

## 5 — Step-by-step setup (Pattern A: Subscription)

This is the most common case. Steps are entirely no-code unless you want to optimise step 6.

### Step 1 — Build the brain (2-4 weeks before launching)

- Install The Curator on your machine ([install guide](../README.md#quick-start))
- Create a personal domain in the topic you want to monetize (e.g. `ai-safety-reading`)
- Ingest 100+ sources to make sure the brain has real content from day 1
- Test the MCP integration so you can demo "ask Claude about my brain" to prospective buyers

### Step 2 — Create the shared brain (5 minutes)

Follow the [admin setup walkthrough](shared-brain-user-guide.md#3--admin-setup-start-a-new-shared-brain):
1. Create a **private** GitHub repo (e.g. `your-username/ai-safety-brain`)
2. Open **Domains**, pick the domain, press **··· › Start a new Shared Brain…** (v4.7.0; with Pro on, the domain's **Shared Brain** tab → **Start a new Shared Brain…**), and run the **Set up →** wizard
3. Pick **organisational** data handling terms if you're selling to businesses (IP transfer to you), or **contributor_retains** if buyers' contributions should remain their own
4. Generate the invite token — save it somewhere accessible

### Step 3 — Choose your payment platform

| Platform | Best for | Notes |
|---|---|---|
| **Gumroad** | Solo creators, one-time + subscription | Easy setup, takes ~10% + fees |
| **Lemon Squeezy** | Higher-volume, EU-friendly Merchant of Record | Handles VAT for you globally; ~5% + fees |
| **Stripe Payment Links** | Direct, lowest fees | You handle VAT/sales tax yourself |
| **Patreon** | Audience already there | Best if you have an existing creator following |
| **Memberstack / Outseta** | Custom membership site | If you want a full custom landing page |

For most independent creators, **Lemon Squeezy** or **Gumroad** is the right starting point — both let you launch a paid product in under an hour with no code.

### Step 4 — Create your sales page

Outside The Curator's scope, but the essentials:

- **What the brain contains** — exact topic, scope, scale (e.g. "200 papers on mechanistic interpretability, weekly synthesis")
- **Who it's for** — your target buyer profile
- **What buyers receive** — invite token + access for X months
- **How they use it** — they install The Curator (free, open source) and connect using the wizard. Link to [the Curator's repo](https://github.com/talirezun/the-curator) and the [User Guide](shared-brain-user-guide.md).
- **Pricing & terms** — recurring? renewable? refund policy?
- **Demo** — a screenshot of the Curator showing a sample query against your brain via Claude is gold

### Step 5 — Configure the checkout

At checkout, collect:

1. **Email** (for sending the invite token and onboarding instructions)
2. **GitHub username** (custom field — you need this to add them as a collaborator)
3. (Optional) Display name they want to use. Be accurate about where it goes: it is **not** shown in Provenance (that is UUID-only). It is stored in their contribution payloads in the private repo, readable by every collaborator, and it is what your member directory shows. Tell buyers that, and that a pseudonym is fine.

Gumroad and Lemon Squeezy both support custom checkout fields.

### Step 6 — Onboarding workflow (manual, ~3 min per buyer)

When you receive a payment notification:

1. **Open your repo's Settings → Collaborators**
2. Click **Add people**, paste the buyer's GitHub username, click **Add**
3. **Reply to the buyer's confirmation email** with this template:

```
Welcome! Three things to get you started:

1. Check your email for a separate notification from GitHub —
   "[GitHub] X invited you to <repo>". Click "View invitation" → "Accept".

2. Install The Curator (free, open source):
   https://github.com/talirezun/the-curator#quick-start

3. In the Curator, open Domains, pick a domain, and press "Open Shared
   Brain" in its Shared Brain section. Click "Enable Shared Brain (beta)",
   then, in that same view, click the "I have an invite token → Join" card.
   Paste this invite token:

   sbi_xxxxxxxxxxxxxxxxxx

   The wizard walks you through creating your own GitHub access token
   (~3 minutes). For Contents permission, choose:

     [READ-ONLY tier:]      Read-only
     [CONTRIBUTOR tier:]    Read AND write

When you're connected, press "Get updates" to download the current state
of the brain. Future updates land each week — pull anytime.

Questions: <your contact>
```

> The template describes the current interface, and it is the only one there is:
> `/old` has redirected to it since the pre-redesign shell was deleted in v3.41.0.

Total time per buyer: ~3 minutes. If you sell 50 buyers/month, that's 2.5 hours/month — manageable, and arguably good for trust-building (every buyer hears from you personally).

### Step 7 — Ongoing operations

Weekly cadence (typically 2-4 hours total):
- Ingest new sources into your personal `ai-safety-reading` domain
- Send contributions to the shared brain
- Combine on the admin's machine
- Announce new content to your buyers (email/Twitter/Discord — optional but builds engagement)

Monthly cadence:
- Process cancellations: payment platform's dashboard shows cancellations → for each, remove them as a GitHub collaborator. ~1 min per cancellation.
- Review revenue + churn

---

## 6 — Pricing models

| Model | Example | When to choose |
|---|---|---|
| **One-time purchase** | €25 for lifetime access | Finished knowledge product, low ongoing curation |
| **Monthly subscription** | €10/month | Active weekly synthesis, growing brain |
| **Annual subscription** | €100/year (€8.33/month equivalent) | Reward annual commitment, smooth your revenue |
| **Tier ladder** | Free (read-only) → €15/month (contributor) → €200/month (small team, ≤5 contributors) | Cohort/community plays |
| **Cohort-based** | €500 for 6-month closed cohort | Educational-style, limited seats |
| **Sponsorship/donation** | Free, accept GitHub Sponsors | Maximum reach, voluntary support |

**Suggestion for first launch**: monthly subscription at the lower end of the comparable range (e.g. €10/month). Easier to validate demand than starting at €30/month. You can raise prices later for new sign-ups.

---

## 7 — Organisations: monetizing internal knowledge

The patterns above apply to individuals. **For organisations**, two additional shapes emerge.

### Pattern D — Consulting firms selling sanitised insights to clients

A consulting firm with deep pattern recognition across past engagements packages anonymised insights as a Shared Brain subscription:

- Each client engagement contributes patterns (no PII, no client names) into the firm's `client-insights` domain
- The firm offers a Shared Brain subscription to *current* clients: *"Get our 5-year pattern library, updated weekly, for the duration of your engagement"*
- Data handling: `organisational` mode (firm's IP, consultants assigned via employment contracts)
- Pricing: bundled into engagement fees, or €1000-3000/month standalone

**Why this monetizes**: clients pay for the firm's accumulated insight, not just the active engagement hours. The brain itself becomes a deliverable.

### Pattern E — SaaS companies selling expertise to enterprise customers

A SaaS company with deep domain knowledge (e.g. cybersecurity, e-commerce optimisation) packages internal expertise as a Shared Brain for paying customers:

- Internal `cybersecurity-threats` domain contains synthesised threat-actor analyses, CVE breakdowns, customer-specific findings (sanitised)
- Enterprise customers get access as part of their existing contract OR as a paid add-on
- Pricing: €5000-20000/year per enterprise account

**Why this monetizes**: customers pay for the company's deep expertise as a recurring asset, not just for the software product.

---

## 8 — Compliance & legal — what to do before launching

> ⚠ This section is operational advice, NOT legal advice. Consult a lawyer in your jurisdiction for anything binding.

### Software licensing — yes, you may charge for access

Charging for access to a Shared Brain you run is explicitly permitted, and no licence fee is owed to The Curator for doing it.

The Curator is MIT-licensed with one exception: ten Shared Brain **backend** files are source-available under the [Curator Enterprise License](../LICENSES/LICENSE-ENTERPRISE.txt) (listed by exact path in [`LICENSES/ENTERPRISE-FILES.txt`](../LICENSES/ENTERPRISE-FILES.txt)). Two clauses cover everything on this page:

- **§3.1 — the GitHub-backed Shared Brain is free forever**, for everyone, organizations included. Every pattern in this document runs on the GitHub backend, so every pattern in this document is permanently free to operate — paying subscribers and all.
- **§3.3 — the grace clause.** Even outside §3.1, organizational production use of *this release* is permitted at no charge, permanently, because Curator Enterprise license keys do not exist and cannot be purchased. That grant does not lapse when keys appear; a later release may drop the clause, but the release you already have keeps it.

Two more clauses matter only if you plan to build *on* the code rather than just run it:

- You may not distribute or sell those ten files as a standalone or competing product (§4.2). Selling **access to a brain** is not that; selling **a rebranded Curator** is. See the branding question in §9.
- The name and logo are not licensed to you (§8), under either licence.

Each release's enterprise-licensed files convert to the MIT License two years after that release is published (§5), and nothing is ever restricted retroactively — a release you already have keeps the terms it shipped under (§6).


### IP modes

Pick the right `data_handling_terms` at brain setup ([see compliance §3](shared-brain-compliance.md#3--copyright--ip--two-modes)):

- **`contributor_retains`** — buyers keep copyright in any content they add to a tier-2 (read+write) brain
- **`organisational`** — you (the brain owner) own all contributed content

For most paid brains, **`organisational`** is the right choice if buyers are paying you for access to a brain you own — they're not contributing their own IP, just using yours.

### Privacy

Read the [compliance reference](shared-brain-compliance.md) carefully. Key concerns:

- **Don't put PII in the brain** unless you have a lawful basis to process it
- **Handle revocation requests** (GDPR Article 17) — buyers in the EU can ask you to delete their data
- **EU data residency — there is no EU-resident deployment of Shared Brain today, and buying one will not produce one.** The shipped adapter hard-codes `https://api.github.com` with no configurable endpoint, so it cannot reach GitHub Enterprise Cloud with EU data residency, nor Enterprise Server. **Do not sell to EU-regulated buyers on the strength of an Enterprise plan.** Every working Shared Brain stores its data in the United States. The planned Cloudflare R2 backend would change this and has not shipped — see [compliance § 4](shared-brain-compliance.md#4--eu-data-residency), which is the authoritative statement, and the [Shared Brain roadmap](shared-brain.md#7--roadmap)

### Tax / VAT

Sales tax / VAT obligations depend on:
- Your jurisdiction
- Your buyers' jurisdictions
- The product type (digital service vs information service)

**The simplest path**: use a Merchant of Record (Lemon Squeezy, Paddle) — they handle global VAT for you in exchange for a slightly higher fee. Worth it for solo creators.

### Terms of service

You need a basic ToS that covers:
- What buyers get (access for X duration)
- What buyers cannot do (resell access, redistribute the wiki content commercially — though buyers' local mirrors are theirs to keep)
- Cancellation and refund policy
- Liability disclaimer

Free templates: [TermsFeed](https://www.termsfeed.com), [Termly](https://termly.io). Have a lawyer review before going live with significant revenue.

### Refunds

If a buyer requests a refund:
1. Issue the refund via your payment platform
2. Remove them as a GitHub collaborator (revokes future access)
3. Their local Pulled content remains on their machine — same as canceling Netflix doesn't reclaim what you've watched
4. If they're in the EU and explicitly request data erasure under Article 17, follow the [admin revocation procedure](shared-brain-admin.md#3--revoking-a-contributor-article-17)

---

## 9 — Common questions

**Can I prevent buyers from sharing the wiki content they've pulled?**

Technically: no. Once they Pull, the markdown is on their machine — they could copy it elsewhere. This is the same as any subscription content (Netflix, Substack, etc.). Your protection is the **ongoing value** (new content added weekly) plus your terms of service.

**What about read-only access without GitHub at all?**

Not directly possible today — the Curator app requires a GitHub PAT for Shared Brain access. If you want a no-GitHub-required option, that's a planned future feature (the Cloudflare R2 backend would enable it). For now, every buyer needs a free GitHub account.

**Can I have a "trial" tier?**

Yes — give them a time-limited GitHub collaborator status. After 14 days you remove them. Manually annoying; if you scale this, automation tools like n8n or Zapier can help.

**How do I prevent one person sharing access with multiple people?**

Each contributor needs their own GitHub account and their own PAT. To use the same Curator install, they'd have to share a computer. Single-user-per-payment is the natural model.

**What if I want to brand the experience more?**

Brand your landing page, your onboarding email, and the brain itself — that is where almost all of the perceived brand lives, and it costs nothing. Most successful operators do exactly this, using the official app with clear branding around it ("To access this brain you'll use The Curator, a free open-source app — install it [here]").

Forking is a separate question, and the answer is more nuanced than "it's MIT":

- Most of the app **is** MIT, so a private fork you run yourself is fine.
- The ten Shared Brain backend files are under the [Curator Enterprise License](../LICENSES/LICENSE-ENTERPRISE.txt), which prohibits distributing or selling them as a standalone or competing product (§4.2). A white-labelled Curator handed to your buyers as your own product falls on the wrong side of that line.
- "The Curator" name and logo are not licensed to you under either licence (§8). A distributed fork needs its own name; describing it as "based on The Curator" is fine.

If you have a white-label case that seems reasonable, ask — [open an issue](https://github.com/talirezun/the-curator/issues). The licence exists to stop a competing product, not to stop you working.

---

## 10 — Quick reference

| Step | Tool | Effort |
|---|---|---|
| 1. Build the brain | The Curator | 2-4 weeks |
| 2. Create private GitHub repo | github.com/new | 2 min |
| 3. Run admin wizard | The Curator → Domains → a domain → ··· › Start a new Shared Brain… → Set up | 5 min |
| 4. Sales page | Gumroad / Lemon Squeezy / Stripe | 1-2 hr |
| 5. Onboard each buyer | Manual GitHub collaborator + email | 3 min/buyer |
| 6. Weekly synthesis | The Curator → Push + Synthesize | 30 min/week |

---

## 11 — Related documentation

- [Shared Brain User Guide](shared-brain-user-guide.md) — full step-by-step setup for contributors and admins
- [Shared Brain Architecture](shared-brain.md) — the concept, decisions, and security model
- [Admin Operations](shared-brain-admin.md) — synthesis cadence, revocation, contributor management
- [Compliance Reference](shared-brain-compliance.md) — GDPR, IP, EU residency
- [Use Cases](use-cases.md) — cohort and team patterns this builds on
- [Curator Enterprise License](../LICENSES/LICENSE-ENTERPRISE.txt) and [the file list it covers](../LICENSES/ENTERPRISE-FILES.txt) — what you may and may not do with the code itself
