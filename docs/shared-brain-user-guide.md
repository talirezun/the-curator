# Shared Brain — User Guide

**For**: anyone joining or running a Shared Brain — members and admins. Step-by-step setup, daily workflow, and troubleshooting.
**Companions**: [`docs/shared-brain.md`](shared-brain.md) (concept & architecture) · [`docs/shared-brain-admin.md`](shared-brain-admin.md) (advanced admin operations) · [`docs/shared-brain-compliance.md`](shared-brain-compliance.md) (GDPR / IP / residency) · [`docs/user-guide.md`](user-guide.md#15b-shared-brain) (main app user guide)

> 📚 **New to The Curator?** Read the [main user guide](user-guide.md) first — install, add, Ask, personal back up. Shared Brain is an opt-in feature on top of the basic app, still in beta as of v3.65.0. You won't need it if you're a solo user.

> **Team projects (v4.19.0) use the same repository.** A Team project is one list of tasks for people who trust each other; it travels on separate branches (`curator-team/…`) and never touches the wiki. Everyone in the repository can read everything in it. In an organization whose **Base permissions** (GitHub: the organization's Settings › Member privileges) are **Write** or **Admin**, every member can send to the repository, not only the people you meant. How to start and join one: [the guide](multi-harness-guide.md#situation-3-several-people-a-team-project).

---

## What you'll do — pick your path

Shared Brain has two roles. Most group members are **members**; one person per group is the **admin**.

| You are… | Skip to |
|---|---|
| Joining an existing Shared Brain (you received an invite code) | [§2 Member setup](#2--member-setup-join-an-existing-shared-brain) |
| Starting a new Shared Brain for your team | [§3 Admin setup](#3--admin-setup-start-a-new-shared-brain) |
| Already set up — just want daily workflow | [§4 Daily workflow](#4--daily-workflow) |
| Hit a problem | [§5 Troubleshooting](#5--troubleshooting) |

Before any of these, you need a working Curator install on your computer (Mac/Windows/Linux). Follow the main [User Guide](user-guide.md) §3 if you haven't yet.

---

## 1 — Enable Shared Brain (one-time, both roles)

Shared Brain is an **opt-in beta feature** (introduced in v3.0.0-beta.1). New installs don't see it until you enable it.

1. Open The Curator — a browser install serves it at `http://localhost:3333`; the packaged Mac app opens in its own window.
2. Open **Domains** and pick the domain you want to share.
3. Press **···** beside the domain's name and choose **Join a Shared Brain…** (you have an invite) or **Start a new Shared Brain…** (you are setting one up) *(v4.7.0)*. With Shared Brain off, that same press turns it on and opens the wizard over the domain page, with this domain already ticked as the one you contribute. (With Shared Brain off, **Team's brain** on the rail offers the same two as buttons, worded *Turn on Shared Brain and join…* / *…and start one…*.)

The full **Shared Brain** page still has its **Enable Shared Brain (beta)** button; it is reached from **Team's brain** on the rail.

> **Where this lives has moved — this guide describes the current interface.**
> Shared Brain lives in the rail's **Team's brain**: one list of your Shared Brains, and **one page
> per Shared Brain** (press its name; the breadcrumb **Shared Brains** goes back). Joining,
> starting, sending, getting updates, combining and the admin's tools all happen there. Older
> versions put it elsewhere (a rail item through v3.63.0, a section of each domain's page from
> v3.64.0, a tab on the domain's page in v4.7.0), and the words changed in December 2026: what was Push is
> **Send**, what was Pull is **Get updates**, what was Run combine is **Combine**, and what was Members is **Who wrote it**.
> History notes below that say push, pull or combine mean those. The **Backup** view covers
> Backup only; it reports Shared Brain activity but no longer hosts any of its controls.
>
> The previous interface — where the enable toggle lived in **Settings → Shared
> Brain (beta)** and day-to-day operations were a **"Shared Brains"** block in
> the **Backup** tab — was deleted in v3.41.0 along with the rest of the
> pre-redesign shell (`/old`, which now just redirects to `/`). There is only
> one interface to follow these steps in now.

Once enabled, the full Shared Brain page shows two cards:

- **I have an invite code** — *From my group, team, or research group.* — `[Join →]` button
- **I'm starting a new Shared Brain** — *Set one up for my group or team.* — `[Set up →]` button

![The retired Shared Brain page, enabled but with nothing connected. Down the left, the icon rail — Ask, Domains and Context, with the theme toggle, Backup (a badge reading 15) and Settings at the foot. The sidebar reads Shared Brain with a beta pill over 'No Shared Brains connected yet.' The main column reads YOUR TEAM'S BRAIN over the title Shared Brain and offers two cards side by side: 'I have an invite code — From my group, team, or research group.' with a filled Join button, and 'I'm starting a new Shared Brain — Set one up for my group or team.' with an outlined Set up button.](images/curator-shared-brain.png)

You only do this once per computer. The setting is remembered in `.curator-config.json`.

---

## 2 — Member setup (join an existing Shared Brain)

This is the path 95% of users take. You've been invited to contribute to a Shared Brain by an admin. Here's the full flow.

### Prerequisites

Before starting the wizard, make sure:

1. **You have a GitHub account.** (Free is fine.)
2. **You received an invite code** from the admin. It starts with `sbi_`. The admin shares it via Slack, email, etc. The token contains NO credentials — it's safe to share via any channel.
3. **The admin has invited you as a collaborator** on the shared repo. **Check your email** for an invitation from GitHub — subject usually starts with "[GitHub] X invited you to <repo>". Click **View invitation** → **Accept invitation**. If you don't see the email, check spam, or ask the admin to resend.

You CANNOT proceed without accepting the GitHub collaborator invitation. The Curator wizard can't grant you GitHub access — that's GitHub's job.

### Step-by-step wizard

On the page of the domain you will contribute, press **··· › Join a Shared Brain…** (or, in
**Team's brain** on the rail, **Start or join**). Both open the **Start or join** drawer on the
**Join** door (tinted, with ✓) and a rail *Step 1 of 4*. **Step 1 is in the drawer** *(v4.11.1)*:
paste your invite code (`sbi_...`) into **The invite code** — it is not a password. It is read at
once, on this computer, with no request: *✓ Read: ‹brain› · ‹owner/repo›*, or a plain reason it
cannot be read. **Continue to join** lights up then. Steps 2–4 continue on the page: the wizard sheet
comes down from the top of the window **already at its token step** (*Your token*), with the invite
in it and the cursor in the token field, so your GitHub token is never typed into the drawer. The
wizard has a 5-step progress bar (Token → Access → Your token → Domains → Save) and a **Step N of
5** counter under the title; **← Back** reaches *Access* (accept GitHub's email invitation) and the
token step. The wizard asks this computer's server to read the code again as it opens; if the server
refuses it, or this computer is already connected to that brain, the wizard goes back to its first
step and says why. Opened from a domain, that domain is already ticked at step 4.

Two things about the wizard as a whole, because they are not obvious:

- **Enter advances the step.** With the cursor in any field — or straight after a step change,
  when focus sits on the panel's heading — pressing Enter is the same as clicking the step's main
  button, *when that button is enabled*. A greyed-out Continue stays greyed out; Enter is not a
  second, looser way past a check.
- **Clicking outside the wizard never closes it** *(v4.5.1)*. The dimmed background covers the
  whole window, so a stray click, a double click, or a text selection that ends outside the card
  used to close an empty wizard and ask to discard a filled one. It does nothing now. To leave,
  use **✕**, **Cancel** or **Esc**.
- **Leaving asks once you have typed something, and only Discard discards.** Pressing **Esc**,
  **✕** or **Cancel** on a wizard with something typed in it shows a bar that says why it
  appeared and asks — *"You pressed Escape. Discard what you typed? Nothing here has been saved
  yet."* — with the focus on **Keep editing**, so Enter or Space keeps your work. With the bar up,
  a second **Esc** means *Keep editing*, and pressing ✕ or Cancel again only asks again: the one
  control that closes it is the bar's **Discard** button. A domain ticked for you because you
  opened the wizard from that domain's page does not count as typing. This matters most on the
  admin path, where an admin code has been shown once on the **Invite** step and is stored only
  when you finish step 5. **Keep editing** puts you back in the field you were typing in.
- **Going somewhere else asks too** *(v4.5.1)*. The rail sits under the dimmed background, but the
  Mac app's **⌘,** (Settings) and its tray items (**Settings…**, **Open Projects…**) go
  to another place without a click on the page, and so can a door inside the app. While the
  wizard holds something you typed, a token it has checked, or an admin code it has made, that
  asks **Discard what you typed?** first, naming where it would go (and, with an admin code,
  that the token is not saved and cannot be shown again). The focus is on **Keep editing**, so
  Enter or Esc keeps the wizard, your text and your place in it; only **Discard and go**
  discards. A wizard with nothing in it closes and goes, as before.

#### Step 1 — Token

Filled from the drawer when you came that way. Otherwise (or after **← Back**), paste your invite
token (`sbi_...`) into the field. After ~300ms a green preview appears showing the brain name, the
repository, the branch and the folder inside the repository. Click **Continue →**.

If you come back and **change** this token later, the wizard clears the access token you pasted on
step 3 and says why: that token was checked against the *previous* repository, and that answer says
nothing about this one. Paste it again and press **Check token**.

#### Step 2 — Access

The wizard reminds you to accept the GitHub email invitation. Click the **Open the repo on GitHub** link to verify you can see the repo. If you can, click **"I've accepted — continue →"**. If you can't (404 or "you don't have access"), go back to your email and accept the invitation, then click the link again.

#### Step 3 — Your token (your GitHub access token)

This is the most technical step, and it is the one that stops cohorts. Take your time.

A **token** is a password-like string GitHub gives you so The Curator can read and write the
group's repository on your behalf. It is **yours**: it identifies your contributions, the admin
never sees it, and no other member sees it.

**Which kind of token depends on who owns the repository** *(v4.5.1)*. The step shows both cases,
each with its own GitHub link, because an invite cannot tell an organisation from a personal
account:

| The group repository belongs to… | Make | Link in the wizard |
|---|---|---|
| **an organization you are a member of**, or **you** | a **fine-grained token** for that repository only, with **Contents: Read and write** (steps below) | **Open GitHub: fine-grained token →** |
| **someone's personal account**, and you were added as a **collaborator** — or **an organization** that added you as an **outside collaborator** (you are not a member) | a **classic token** with the **`repo`** scope | **Open GitHub: classic token →** |

Why two kinds: GitHub's documentation lists, among the limits of fine-grained tokens, that they
cannot contribute to a repository where you are an outside or repository collaborator. A classic
token can — but say it plainly to yourself: **a classic token cannot be limited to one
repository; with `repo` it can read and write every private repository your account can reach.**
Set an expiry (not *No expiration*), and delete it on GitHub
(**Settings → Developer settings → Personal access tokens → Tokens (classic)**) when you leave the
brain. The Curator accepts both kinds (`github_pat_…` and `ghp_…`) and checks either one against
the group repository before you can continue. *This advice follows GitHub's documented limits on
fine-grained tokens; the collaborator case was not tested live.*

**A classic token (collaborator on a personal repository, or outside collaborator on an organization's):** click **Open GitHub: classic token →**
(the page opens with the note filled in and only `repo` ticked), set an **Expiration**, click
**Generate token**, copy the `ghp_…` token GitHub shows once, and paste it below.

**A fine-grained token (organization member, or your own repository):**

1. Click the **Open GitHub: fine-grained token →** button. It opens GitHub's **fine-grained token**
   page in a new tab, with the name prefilled (`Curator Shared Brain - <Brain Name>`).
2. On the GitHub page, in order:
   - **Resource owner** — choose **the account or organisation that owns the group repository**.
     The wizard names it for you, taking it from the invite code (*"Choose acme-labs as the
     resource owner, or the repository will not appear"*). **This is the step that most often goes
     wrong**, because GitHub defaults this field to your own personal account: if the repository
     belongs to an organisation and you leave the default, the repository is simply **absent** from
     the picker in the next step — no error, no explanation. It then looks exactly like a
     collaborator invitation that never arrived.
   - **Expiration** — **GitHub's default is 30 days.** On that day your pushes stop, with no
     notice from GitHub and no warning inside The Curator. Pick the longest expiry your
     organisation allows, and **put the date in your calendar**. If your organisation permits it,
     *No expiration* is a legitimate choice for a group that runs for a year.
   - **Repository access** — choose **Only select repositories** → click the dropdown → pick the
     group repo. (If it is not listed, go back to **Resource owner**.)
   - **Repository permissions** — click **+ Add permissions** → search "Contents" → select it →
     set access to **Read and write** (NOT just read).
   - Leave Metadata: Read-only (GitHub adds this itself).
   - Scroll to the bottom → **Generate token**.
3. GitHub shows the token (`github_pat_...`) **once**. Copy it immediately.
4. Switch back to The Curator wizard and paste into the **"Paste your token here"** field.

The wizard checks the token against the group repo about 400ms after you stop typing. You can
also ask for the check yourself with the **Check token** button beside the field — useful when you
have pasted something and are not sure whether anything happened. Either way the answer appears in
the same place, in the same words. Three possible outcomes:

| Result | What it means | What to do |
|---|---|---|
| **✓ Token verified** (green) | All good — token valid, write access confirmed | Click **Continue →** |
| **⚠ GitHub token works but is read-only** (yellow) | GitHub token works but lacks Contents: Read AND write | **Two valid options (v3.0.4+):** click **Continue →** to join as a **read-only member** (you can Pull the shared wiki but never Push — some brains offer exactly this as a free/lower tier), or re-create the token with Contents: Read AND write and paste again to become a full member |
| **✗ GitHub token rejected** (red) | GitHub said no | Likely causes: (a) you didn't ACCEPT the collaborator invitation email yet → see Step 2 (this is the most common one), (b) token mis-copied → re-create and re-paste, (c) token scoped to wrong repo → re-create |

#### Step 4 — Domains + display name + attribution

- **Contributing domains**: tick which of YOUR personal domains push to this Shared Brain. The list filters out any `shared-*` read-only copies (you can't contribute from one shared brain to another). Read-only members (yellow verdict in Step 3) can leave this empty — they don't push. Your ticks are remembered if you navigate Back and return.
- **Your display name**: stored on your own computer, in your connection. Whether it *leaves* your computer is decided entirely by the attribution checkbox below — leave that unticked (the default) and your name is never written to the shared repo at all. It never appears on the synthesised wiki pages either way; those always credit a short UUID. Defaults to "Anonymous Fellow" if you leave it blank — **and a pseudonym is a perfectly valid entry** if you would rather not be named.
- **Show my name in my contribution records (default: anonymous UUID)**: **off by default, and it does something real.** This is the one setting on this screen that decides whether your name leaves your computer, so read it before you tick it.

  **If you leave it unticked** (the default), your display name is never written to the shared repository. `contributorNameForStorage` in `src/brain/sharedbrain.js` returns `null`, and both routes out of your computer are suppressed: the `fellow_display_name` key is **omitted** from your contribution payload, and each per-page delta carries an empty `contributor_name`. The admin's member directory then shows you by your short UUID. Nothing identifies you but that UUID.

  **If you tick it**, that same function returns your display name and it is written on **every push** into `contributions/<your-uuid>/*.json` in the shared repository, plus into each per-page delta inside that payload. Concretely:

  - **Who can read it** — everyone with access to the repository: every current collaborator, anyone the admin adds later, and anyone who has already cloned it. It is in git history, so it is readable in every past commit even after a later change.
  - **Where it does *not* appear** — the synthesised shared wiki pages. Provenance sections and conflict markers show the first 8 characters of your UUID whether this is on or off; that has never carried names.
  - **It is not retroactive in either direction.** Ticking it later does not add your name to pushes you already made. Un-ticking it later does not remove your name from pushes already in the repository — the gate is forward-looking only, and there is no scrub. The only way to remove already-published names is a full [Article 17 revocation](shared-brain-compliance.md#2--right-to-erasure-gdpr-article-17), which erases **all** of your contributions, not just your name.
  - **You cannot change it in place.** The setting is fixed when you join; changing it means leaving the brain on this computer (**"Leave this Shared Brain"** on the connection card) and re-joining. See [`shared-brain-compliance.md` §1a](shared-brain-compliance.md#1a--withdrawing-name-attribution-consent-article-73--current-limitation).

  If you are unsure, leave it unticked. You can always join again later with it on; you cannot take a published name back without erasing your whole contribution history.

Click **Continue →**.

#### Step 5 — Review + consent + save

The wizard summarises your choices: brain name, repo, contributing domains, display name, attribution.

The consent block contains 4 bullet points about how data flows. **Read them carefully** — the second bullet changes based on the admin's data-handling-terms choice:

- **"You retain copyright in your original content"** (educational cohorts, research groups — default)
- **"You assign copyright in contributed pages to the organisation per your employment agreement"** (enterprise IP transfer mode)

If the consent doesn't match your understanding of the group, **stop and check with the admin**. Once you click Save & Connect, you're committed.

Tick the consent checkbox → **Save & Connect** activates → click it.

The wizard closes. Opened from a domain page, you land on that Shared Brain's page in **Team's brain**: the brain's name, your role, how many pages wait to be sent, the repository, one sentence about where things stand, the [Before your first send](#step-e--the-next-steps-checklist-v470-retired-in-v4111) steps, and one row per task. The page is described in [§4](#one-shared-brains-page-in-teams-brain).

You're done. Skip to [§4 Daily workflow](#4--daily-workflow).

---

## 3 — Admin setup (start a new Shared Brain)

Only one person per group does this. It's a one-time operation.

### Prerequisites

1. **You have a GitHub account** (free works for personal repos; Enterprise Cloud with EU residency if your group needs EU compliance — see [`shared-brain-compliance.md` §4](shared-brain-compliance.md#4--eu-data-residency)).
2. **You know your members' GitHub usernames or emails** so you can invite them as collaborators.
3. **You've thought about data handling**: cohort/education = `contributor_retains` (default); enterprise with IP-transfer = `organisational`. The choice is **locked once you share the invite code** because members consent to the mode at join time. See [`shared-brain-compliance.md` §3](shared-brain-compliance.md#3--copyright--ip--two-modes).

### Step A — Create the private GitHub repo

1. Open https://github.com/new.
2. Repository name: anything descriptive (e.g. `spring-2026-ml-cohort-brain`).
3. **Visibility: Private** — always. Public Shared Brains are not supported.
4. Tick **Add a README file** so the `main` branch exists.
5. **Create repository**.

Note the URL — you'll need `<owner>/<name>` (the part after `github.com/`) for the wizard.

### Step B — Invite members as GitHub collaborators

This is the step that **grants write access**. The Curator's invite code alone doesn't.

1. From the new repo page → **Settings → Collaborators**.
2. Click **Add people**. Type each member's GitHub username or email. Click **Add**.
3. GitHub sends each one an invitation email. They click Accept on their end.

You can do this before OR after running the admin wizard. Order doesn't matter — members just need GitHub access before they can create their own PAT.

### Step C — Run the admin wizard

On the page of the domain you will contribute, press **··· › Start a new Shared Brain…** (or **Start a new Shared Brain…** from **Team's brain** on the rail). The same 5-step wizard appears, but the progress bar labels change to admin mode: **Setup → Your token → Invite → Domains → Save**. Your own token comes BEFORE the invite (since v3.65.3): checking it is what proves the repository exists and that you can write to it, so the invite is made only once there is something real for it to name. The wizard's closing rules are the member flow's — clicking outside never closes it, and only **Discard** throws away what you typed (see [§2](#step-by-step-wizard)).

#### Step 1 — Setup

The panel is headed **"Name your Shared Brain and its repository"**. Fill in the form:

- **Repository (owner/name)**: paste `<owner>/<name>` from Step A — or simply paste the repository's GitHub link (`https://github.com/<owner>/<name>`, with or without `.git` or a trailing `/`; *v4.5.1*): the wizard keeps the `owner/name` part and shows it in the field.
- **Brain name**: a friendly label your members will see (e.g. "Spring 2026 ML Group"). NOT a URL or slug — humans-only. One line, at most 200 characters (v4.1.2: a longer or multi-line name is refused here, so no member gets an invite that fails at their last step).
- **Folder inside the repo**: filled in from the brain name, and you can change it. Where shared pages live in the repo (`collective/<folder>/wiki/`). Each member's computer sees this domain as `shared-<folder>/`. Override only if you want a specific slug.
- **Branch**: a branch is one line of history inside the repository. A new repository has one, called `main` — keep that unless your group agreed otherwise.
- **Data handling terms**: pick `contributor_retains` (educational/cohort default) or `organisational` (enterprise IP transfer). **Cannot be changed after invites go out** — re-issuing would require everyone to re-consent.

Click **Continue →**.

#### Step 2 — Your token (the admin's own)

Make your own GitHub token exactly as a member does — [§2 → Step 3 — Your token](#step-3--your-token-your-github-access-token): a **fine-grained** token (that repository only, **Contents: Read and write**) when the repository belongs to you or to an organization you are a member of, or a **classic** token with the `repo` scope when it is someone else's personal repository on which you are a collaborator, or an organization's repository on which you are an outside collaborator — with its breadth in mind (every private repository you can reach; set an expiry). The **Resource owner** and **Expiration** warnings apply to your token as they do to everyone's. Paste it and press **Check token**: a verified token is the proof the repository exists and you can write to it. Click **Continue →**.

#### Step 3 — Invite code + admin code

The wizard generates the invite code and displays it in a copy-to-clipboard box. Click **Copy** → token is in your clipboard.

Send it to every group member via Slack, email, or any channel — the token contains no credentials, so it's safe to share. The wizard also gives you a link to the repo's **Settings → Collaborators** page so you can invite everyone if you haven't yet.

Below the invite code, the wizard shows your **admin code** (`sbat_…`, v3.0.5+). This one is the opposite of the invite code: it is a **secret credential** that authorises member revocation (GDPR erasure), it is shown **only here, only once**, and you must NOT share it with members. Store it in your password manager now — the revoke panel will ask you to paste it. (To replace it, the connection card's **Admin controls — admin code & member revocation** → **Rotate token** issues a new one and invalidates the old, but it needs the CURRENT token. A lost admin code can't be reissued, and since v4.1.2 The Curator never adds an admin code to an existing connection: one is made only here, when the Shared Brain is created.)

Click **Continue →**. You're now setting up YOUR own member identity (the admin is also a member).

#### Steps 4-5 — same as member flow

Steps 4-5 of the admin path are identical to the member flow's steps 4-5: pick your contributing domains and your display name, then review, consent and save. Follow [§2 above](#step-4--domains--display-name--attribution) from "Step 4 — Domains" onward. The save on step 5 is what stores the admin code shown on step 3, so finish it before you close the wizard.

### Step D — Brief your members

Send each member:

1. The invite code (`sbi_...`)
2. A reminder to accept the GitHub collaborator invitation email
3. Optionally a link to this guide ([`docs/shared-brain-user-guide.md`](shared-brain-user-guide.md)) so they can follow the member path

You're done with setup. Daily ongoing operations are in [`docs/shared-brain-admin.md`](shared-brain-admin.md).

### Step E — The Next steps checklist (v4.7.0; retired in v4.11.1)

*Retired in v4.11.1 (gate round 3, picture t3):* a new brain's page no longer draws these steps. The
amber Send row is the next step; **Get the group's updates** reads *○ Nothing to get yet* while
nobody has sent and nothing was combined, and Combine reads *○ Not run yet · nobody has sent*. The
text below is kept as the record of v4.7.0–v4.11.0.

Until then, a new brain's page in **Team's brain** opened with **Before your first send** steps, in Simple and Pro alike: a done step
shows ✓, the rest are numbered, each ticks from what has really happened, and the list leaves once
every step is done. Until then, the group's shared wiki stays empty.

| # | Step | Its button | Ticks when |
|---|---|---|---|
| 1 | **Send your pages** | **Send…** — the same confirm as the Send row, opened under that row | your first push that **sent pages**. A push that sent nothing — every page failed and will retry, or nothing had changed — does not tick it |
| 2 | **Invite your group** *(admin, GitHub brain)* | **Invite…** — opens the invite helper, the **Invite someone** button | **Copy invite code** has copied the token (remembered on this computer; if the clipboard refuses, the step stays open and the page says to copy the token by hand). Opening the helper does not tick it. If Pro's members table has shown more than one member, that is remembered too, so Simple and Pro always agree |
| 3 | **Combine, so the shared wiki fills** *(admin)* | **Combine…** — the same confirm as the Combine row | the first Combine |
| 4 | **Get the group’s updates** | **Get updates** | your first Get updates that **brought pages**. One that finds the shared wiki empty leaves the step open and says to get updates again after the Combine |

A member sees two steps: Send, then Get updates. A read-only member sees none (their one task is the
**Get the group’s updates** row). A brain kept in a folder on this computer has no Invite step: an
invite code names a GitHub repository. While nothing is waiting to be sent, step 1's **Send…** does
nothing and the step says so.

**The invite helper** opens under the **Invite someone** row, whichever button opened it (the row's
or step 2's), and is drawn once. It says, in order: add each person as a collaborator on GitHub (**Add
collaborators on GitHub ›** opens the repository's Collaborators settings), then send each of them the
invite code (**Copy invite code**), and what each person needs from GitHub:

- if the repository belongs to an organization they are a member of: a **fine-grained** token for
  this repository only, with **Contents: Read and write**;
- if you invited them as a collaborator on your **personal** repository: GitHub does not let
  fine-grained tokens write there, so a **classic** token with the `repo` scope — it reaches every
  private repository they can reach, so they should set an expiry.

The helper says that this advice follows GitHub's documented limits on fine-grained tokens and was
not tested live. It also says the invite code **is not your admin code**: the invite code carries
only the repository, branch, folder and terms, and you can show and copy it at any time; the admin
token is a secret, shown once when it is made, and never shown again. On a brain set up before
v3.0.5 the helper adds a caution that the token says members keep copyright (see the admin
guide). **Close** puts focus back on the button that opened it.

### Inviting someone later (admin, v4.7.0)

Inviting is not only a setup step. Every GitHub brain you are the admin of has a permanent
**Invite someone** button on its page in **Team's brain**, in Simple and Pro alike, long after the Next
steps checklist has gone. **Invite…** opens the same invite helper (press it again to close it):
add the person as a collaborator on GitHub, **Copy invite code** and send it to them, and tell them
which GitHub token they need. Nothing about inviting needs Pro.

---

## 4 — Daily workflow

<a id="the-domains-shared-brain-tab-v470"></a>
### One Shared Brain's page in Team's brain

*Until December 2026 this was a tab on the domain's page, with a separate full page behind it; both are retired.* Everything you do with a brain happens on **its page in Team's brain** on the rail: press **Team's brain**, then the brain's name (the breadcrumb **Shared Brains** goes back to the list). Member and admin share one page. It opens with the brain's name, your role (*admin*, *member* or *read-only member*), how many pages are waiting (*◆ N to send* — said there and on the Send row only), who has sent, and a picture of how the brain moves (its arrow to your copy says *get updates*; a long name wraps inside its box). Then one row per task (there is no first-send checklist since v4.11.1). Each row has one button; its confirm opens under the row, and its outcome stays under the row afterwards. (The current screen is also described in the [user guide](user-guide.md#one-shared-brains-page).)

| Row | What it says and does |
|---|---|
| **What leaves this computer** | One sentence: an AI summary of each new or changed page in the domains you chose — never your sources, and never your other domains — and where it goes. |
| **Send your contributions** | How many pages are ready, and the price (below). **Send…** asks first: *"Send 23 pages from Early Computing? Each is summarised with ‹model› before it is sent — this spends API credits, about $x–$y for 23 pages. Nothing has been sent yet."* With nothing waiting, **Send…** does nothing. The outcome under the row says **Sent.** only when pages were sent; a send whose every page failed says **Nothing was sent.** (they retry on the next send), and one that found nothing changed says **Nothing new to send.** When a whole domain's push failed, the outcome is an attention notice that says so: **Nothing was sent: 1 domain failed.**, or **Sent, but 1 domain failed.** when another domain's pages went. |
| **Combine what people sent** ⓘ *(admin, both modes; it was *Run combine*)* | What waits (*● 1 person sent since*, a grey dot: work is there, nothing is wrong), *Nothing new to combine · as of ‹age›*, or *○ Not run yet · nobody has sent*, and its price **per difference**. **Combine…** asks first, then merges every pending contribution into the shared wiki. A reading that turns ten minutes old while the page is open is redrawn as *None seen · as of ‹age›* and keeps Combine. |
| **Invite someone** *(admin of a GitHub brain, both modes)* | **Invite…** opens the invite helper under the row: the Collaborators link, the invite code with **Copy invite code**, and what each person needs from GitHub (see [Inviting someone later](#inviting-someone-later-admin-v470)). |
| **Get the group’s updates** | When you last got updates and the read-only `shared-…` domain it fills. **Get updates** runs at once (it spends nothing). |
| **Skipped pages** *(only when there are some)* | Pages skipped after repeated failures, with **Retry on next push**. |
| **This connection** *(GitHub brains)* | ONE block in both modes. Its row says your GitHub token's state, **checked when the page opens** in the same read as *Who wrote it* and kept for ten minutes: *✓ GitHub token works · checked just now* (it read the repository and GitHub's repository permissions say it may send — a fine-grained token limited to reading can still show ✓; a Send GitHub then refuses says so), *✕ Can't send · read only* (the permissions say read only; a read-only member sees ✓ instead, since they never send), *○ Can't check now* (offline, or GitHub is limiting requests), or *✕ GitHub token rejected* (v4.11.2). Pro adds the facts in the same block: Repository *owner/name · branch*, Your copy by name, Last combine, Pages that failed to send, Admin code *kept on this computer*. The › opens a drawer: that GitHub tokens expire without notice, **Check now** (the same read again) and **Replace token…**. A rejected token is a notice on the page as well. |
| **Leave this Shared Brain…** | **Leave ‹name›…** (in **This connection**) shows today's consequences before anything happens (see [Leaving a Shared Brain](#leaving-a-shared-brain)). |

**The price of a Send** is a typical range for the pages waiting, on the model that will summarise
them — *"about $0.015–$0.086 for 23 pages"* on Flash Lite 3.5 — priced through the app's own
per-call pricing (a tiered model is charged per call). **It is an assumption, stated, not a
measurement of your wiki:** one summary call per page, from about 500 tokens in and 200 out (the
median new page of the synthetic demo workspace, measured offline) to about 5,000 in and 900 out (an
assumed updated 8 KB page). The output side was not measured, and on a thinking model the high end is
a floor. A free model says it is free; a model whose price is not published says there is no
estimate; with no API key the row says to add one in Settings. Every confirm says that Send spends API
credits, whatever the estimate. **A Combine is priced per difference, never as a total:** it calls the
model only for a pair of facts two members state differently (about 400 tokens in, 150 out — *"about
$0.0005 per difference"* on Flash Lite 3.5), and how many differences a run meets is not known until it
runs.

**The admin in Simple.** An admin finishes their own new brain in Simple, and keeps running it there:
Send, **Combine**, **Invite someone** and Get updates are all on the page. One quiet line names
what stays in Pro — *"You are this brain’s admin. Rotating the admin code and removing a member are
in Pro."* — with **Turn on Pro ›**. Whatever those two tools say stays on screen in Simple too: the
new admin code, shown once; a removal's panel and its outcome (in Simple a member is named without
their short id; the confirmation code you type still contains it); a confirm opened in Pro. An admin
token you have typed into the rotate or removal field stays in it when you switch Pro on or off.

**Another group.** **Join a Shared Brain…** and **Start a new Shared Brain…** are reached from **Team's brain**, so joining or starting a brain also finishes in Simple.

**What Pro adds**, on the same page: a strip of six figures (**To send · Skipped · Members ·
Your share · Read-only copy · Combine**); the **Who wrote it** table (each member by display name, *you* for
yourself, never an internal id; pages, share, last push; **Revoke…** per member for an admin); the
**Admin** card (**Combine**, **Invite someone** — the same as Simple's — and **Admin code** with **Rotate admin code…**); the list of your Shared Brains stays one press away. Pro reads who wrote it from GitHub only while the
page is shown.

### For members

A typical work session:

1. Open The Curator, then **Team's brain**, then the Shared Brain's page
2. (Optional) **Get updates** to see what the group produced since you last looked
3. Read / Ask / explore the `shared-<slug>/` domain
4. Add new sources into your **personal opted-in domain** (e.g. `work-ai/`) — NOT the shared read-only copy
5. **Send…** at the end of your session

Send and Get updates stream their progress on the row (*"Synthesizing entities/context-engineering.md (2
contributions)"* during a Combine); the final summary stays under the row, only one operation runs
per brain at a time, and **Leave** is refused while one runs. A Get updates that brings no pages usually
means nobody has pressed Combine yet — the **Get the group’s updates** step under **Next steps** says
so ("The shared wiki was empty when you pulled…"), and for an admin the sentence at the top says so too.

### For admins

Same as members, plus a periodic Combine (recommended weekly):

| Action | Where | When |
|---|---|---|
| **Combine…** | The **Combine new sends into the shared wiki** row, in Simple and Pro (and the *Combine, so the shared wiki fills* step on a new brain) | Weekly, or after a batch of sends from your group. Its confirm says what it does and its price per difference before anything runs. |
| **Revoke…** | Pro: the **Who wrote it** table | When someone requests GDPR erasure or must be fully removed. Asks for your admin code and a typed confirmation, then streams the irreversible erasure and rebuild. |
| **Rotate admin code…** | Pro: the **Admin** card / **This connection** | If the admin code leaked. Needs the current token; the new one is shown once, in both modes. |

Detailed admin operations (combine cadence, member management, admin-token security, revocation) are in [`docs/shared-brain-admin.md`](shared-brain-admin.md).

### Using the shared wiki

Once a Shared Brain is set up, the `shared-<slug>/` domain appears in your Curator alongside your personal domains. You can:

- **Read** it from **Domains** — pick the `shared-<slug>` domain and open a page (the reader opens as an overlay; Esc closes it)
- **Ask** with it in the Ask view (it's a domain like any other)
- **Explore** it in Obsidian (open `domains/shared-<slug>/wiki/` as a vault folder)
- **Search** it from Claude Desktop via the My Curator MCP

**Writing directly to the read-only copy is refused** by the Curator app, MCP write tools, and Health fixes. This is intentional — direct writes wouldn't propagate to other members and would be overwritten on the next Pull. To contribute, work in your personal opted-in domain, then Sendh.

---

## 5 — Troubleshooting

### Wizard problems

**"Token verified ✓" never appears even though the token looks right**
- Most common cause: the admin hasn't added you as a collaborator yet, or you haven't accepted the email invitation.
- Open the repo URL in a new browser tab. If you see 404 or "you don't have access", that's the problem.

**My pushes worked for a month and then stopped**
- Your GitHub token has almost certainly expired. Fine-grained tokens expire on the date chosen
  when they were created, GitHub's default is 30 days, and neither GitHub nor The Curator warns
  you beforehand.
- Check it: the Shared Brain's page in **Team's brain** → **This connection** → **Check now** (or the full
  Shared Brain page's card → **Your access token** → **Check now**). If GitHub rejects the stored
  token, the page says so.
- The fix is a new token, put in place with **Replace token** (v3.99.2). Create one on GitHub (same
  steps as wizard step 3: **Contents: Read and write** on the brain's repository; a read-only
  member's token only needs **Contents: Read**). Then use **Replace token** on the connection's
  card. When GitHub has rejected the stored token, the **Replace the GitHub token** panel is already
  open under the message (a new refusal opens it again, even after **Cancel**). To open it yourself,
  the small **Replace token** button is in a different place on each kind of card:
  - **Team's brain** → the Shared Brain's name → **This connection**: under the **Access
    token** row, beside **Check now**.
  - A read-only member's page is the same: the **Access
    token** row. A read-only member with no domain of their own uses this page.
  - Details of the token (the connection's drawer): **Check now** and **Replace token…**.


  Paste the token and press **Check and save**.
- The Curator checks the new token with GitHub against this brain's own repository and changes
  nothing unless GitHub accepts it and it can do what your connection does (a member's or an
  admin's token must be able to write). Then it saves it and the card says *"GitHub token replaced. This
  Shared Brain uses the new GitHub token from now on; nothing else changed."* You stay the same member:
  the same member identity, the same contributing domains, and an admin keeps their admin
  token. Each refusal (for example *"GitHub didn't accept the new token…"*) says nothing was
  changed and has its own code in the [error catalogue](errors.md#shared-brain-replacing-the-github-token).
- Do **not** leave and re-join to change a token: joining the same brain again is refused while you
  are connected, and leaving first would make you a second, new member identity.
- Next time, pick a longer expiry and put the date in your calendar.
- Since v3.99.2 a send, get-updates or check that GitHub refuses says so in plain words: *"GitHub didn't
  accept the access token for this Shared Brain. Create a new token on GitHub, then use Replace token
  on this Shared Brain's page in Team's brain (This connection)."* Under it,
  the **Technical detail (for support)** line keeps GitHub's own answer and ends with
  `(code: github-token-rejected)`, and Replace token opens right there. An **admin** sees their own
  wording for the same code (see the admin guide, *Your own GitHub token stopped working*). Every
  Shared Brain message is in the [error catalogue](errors.md#shared-brain).

**Check now says "Reached GitHub, but this brain holds no contribution records yet"**
- That is an honest "cannot tell", not a failure. The check reads the group's contribution records
  with your stored token; when nobody has pushed yet there is nothing to read, and GitHub answers
  the same way for a repository your token cannot see as for one that is simply empty. It becomes
  conclusive as soon as anyone in the group has pushed.

**"GitHub token works but is read-only" warning**
- You created the PAT with **Contents: Read-only**. If you intend to contribute, regenerate with **Contents: Read AND write** and paste again. If you're joining a Pull-only (read-only) tier, this is expected — since v3.0.4 you can click **Continue** and save; your card shows a **read-only member** pill and only the Pull button.
- **Decide before you save.** Read-only is fixed when you join. **Replace token** changes only the token and keeps you read-only, and the Join wizard refuses a brain this computer is already connected to.

**I joined as a read-only member and now want to contribute**
- There is no in-place upgrade (v3.99.2). If you try to push, The Curator refuses with *"This Shared Brain connection is read-only: it can Get updates but not Send, so nothing was sent."* and the steps below; a combine is refused the same way. **Replace token** cannot change it, even with a write token: read-only is fixed when you join.
- Create a new GitHub token with **Contents: Read and write** on the brain's repository. If GitHub won't give it write access, ask the admin for write access to the repository.
- Open the brain's page in **Team's brain** and use **Leave this Shared Brain…** (in **This connection**). Then join again with the **same invite code** and the new token, and tick the domains you want to contribute.
- What it costs: you join as a **new member** with a new member id. Nothing is lost: a read-only connection never pushed anything, so nothing was stored under the old id. Your own wiki and the read-only copy stay on this computer, and the next Pull reuses the read-only copy.

**"Repository not found"**
- Check the repo URL the admin gave you (typo in owner/name).
- Check that you accepted the GitHub collaborator invitation email.
- **On versions older than v3.26.0, a missing `git` also produced this message.** If the URL is definitely right, update the app; it now says *"Git is not available to The Curator"* instead and tells you how to install it ([sync.md](sync.md#git-is-not-available-to-the-curator-so-backing-up-cannot-run)).

**Can't see the GitHub invitation email**
- Check spam folder.
- Ask the admin to look at the repo's Settings → Collaborators page — your name should appear with status "Pending invite". They can re-send.

**The "Open GitHub to create my token" button does nothing**
- A browser extension may be blocking it. Try in a private/incognito window, or right-click → Open in new tab.

**"Invite code: the brain name must be a single line of at most 200 characters"** *(v4.1.2)*
- The invite was made by a tool that allowed such a name. It is refused at step 1, before you create a
  GitHub token (before v4.1.2 it was refused only at step 5). Ask your admin for a new invite.

**Check token says the token doesn't look like a GitHub token, GitHub did not answer in time, or GitHub is limiting requests** *(v4.1.2)*
- *"That doesn't look like a GitHub token…"*: copy the whole token again (it starts with `ghp_` or
  `github_pat_`).
- *"GitHub did not answer in time…"* or *"…couldn't reach GitHub…"*: check your connection and press
  **Check token** again (the check gives up after 30 seconds instead of showing "Checking…" forever).
- *"GitHub is limiting requests right now…"*: nothing is wrong with the token; wait a few minutes. Before
  v4.1.2 this read as a rejected token.

**Creating a brain: "GitHub token works but is read-only. As the admin you need write access…"** *(v4.1.2)*
- On the admin path a read-only token is refused: combine and revoke write to the repository. Make a
  token with **Contents: Read and write**. (Joining as a read-only member is still allowed.)

**"Refusing to pull into "shared-…": a folder with that name already exists on this computer and holds files…"** *(v4.1.2)*
- You already have a folder of that name in your knowledge folder that is not a Shared Brain (it
  has no `CLAUDE.md`). Before v4.1.2 Get updates treated it as the read-only copy and deleted your own pages in it.
  Nothing was changed. Rename or move that folder, or ask the admin for an invite with another name.

### Leaving a Shared Brain

**Leave this Shared Brain** removes the connection from this computer only; the shared repository and
your own domains stay. Its confirm says what you lose (v4.1.2):

| You are | Leave also means |
|---|---|
| A member with pages not yet pushed | They stay unpushed: push first if they belong in the Shared Brain (the confirm gives the count when it knows it) |
| The admin | Your admin code is removed from this computer with the connection, and joining again with an invite does not bring it back, so you could no longer revoke members or rotate the admin code from here |
| A read-only member | Nothing more: a read-only connection pushes nothing |

Leave is refused with *"Cannot leave this Shared Brain while a write operation is running…"* while that
brain's push, pull, combine, revoke or token replace is still running. Wait for it to finish, then press Leave again.

### Daily-workflow problems

**Send says "0 of 0 pages" but I added new content**
- Your contributing domain's pages were added before your `last_push_at` timestamp. Either edit one page (touches mtime) to force re-push, OR ask the admin to run combine — they may have backed up after your last push without you knowing.

**A page was "marked permanent_skip" — is it gone forever?**
- No. A page moves to permanent_skip after 3 genuine pre-processing failures. Since v4.7.0 the Shared Brain's page in **Team's brain** shows a **Skipped pages** row — press **Retry on next push** to re-queue them with a fresh strike counter. (The older recovery also still works: **edit the page** — any change updates its timestamp — and it retries automatically, v3.0.2+.) Temporary provider outages (503 / rate limits) never count toward the 3-failure limit — those pages just retry next time.

**Send or Get updates says another operation is in progress**
- Shared Brain operations now coordinate with add, app updates, and Backup (v3.0.2+): you can't start Get updates while an add is writing, and you can't update/restart the app mid-Pull. Wait for the running operation to finish; the buttons re-enable automatically.

**A failed push used to show "push completed."**
- Fixed in v3.0.2 — failures (e.g. GitHub write errors) now show as errors with the real message, and successful operations show the real summary ("Pushed 7 pages. 3 will retry next time.").

**Get updates brings in 0 pages but the shared wiki has content**
- The admin hasn't run combine since contributions arrived. Get updates only fetches the synthesised shared pages, not raw contribution payloads. Ask the admin to press Combine. The page says so: an admin's sentence at the top reads *"You have not combined yet…"*; for a member, the **Get the group’s updates** step under **Next steps** reads *"The shared wiki was empty when you pulled. Get updates again after the admin has pressed Combine."*; Pro's **Combine** figure reads *never*.

**`shared-<slug>` domain appears in my domain list but I can't compile to it from Claude**
- That's by design — the read-only copy is read-only. Direct writes wouldn't propagate. Use the MCP write tools on your personal opted-in domain instead, then Sendh.

**Health "Fix" refuses to run on the `shared-<slug>` domain**
- Same reason — fixes to the read-only copy would be overwritten. Scanning a read-only copy is allowed (useful for spotting conflict markers), but every fix action returns a clear refusal (v3.0.2+). To fix a Health issue in the shared wiki, fix it upstream in your personal contributing domain, then Sendh. The read-only copy also no longer appears in the Add view's destination list.

**Status shows "GitHub rate limit is running low"**
- GitHub fine-grained PATs get 5000 REST requests/hour. Heavy combine on a large brain can approach this. Since v3.0.4 the warning appears directly in the operation's progress stream (previously it only went to the server log). Wait an hour and retry; for cohort-scale brains this is rare.

**SSE stream shows "SHARED_BRAIN_RATE_LIMIT"**
- You've exhausted the per-hour limit. Wait for the reset (check `x-ratelimit-reset` in browser DevTools network tab, or wait ~1 hour).

### Admin-specific

**Combine is asking the LLM and slow**
- Combine only invokes the LLM for **contradiction candidates** detected by the Jaccard heuristic. Each contradiction is ~200 tokens. On a 100-page brain with 5 contradictions, total is well under a minute.

**A member asks "where do I send my PAT?"**
- They don't. Each member creates their own PAT and pastes it into their own Curator. Never share PATs. See [`shared-brain.md` §4](shared-brain.md#4--the-two-primitives--invite-code-vs-pat).

**Conflicting facts in the shared wiki**
- After a Combine, look for `## CONFLICTING SOURCES` markers when reading the read-only copy's pages from **Domains**. Since v3.0.4 the Combine's summary on the Shared Brain's page names the affected pages directly ("2 unresolved contradictions flagged in concepts/x.md, entities/y.md"). Each marker shows the members who disagreed (UUIDs or names). To resolve: discuss with the group. The member whose fact is correct edits their personal opted-in domain, then Send and Combine again. The marker disappears once consensus is reached.

**Want to remove a member**
- See [`docs/shared-brain-admin.md` §6](shared-brain-admin.md#6--removing-a-member-without-revoking) — typically remove them as GitHub collaborator (stops future pushes but keeps past contributions). For full GDPR Article 17 erasure, see [§3 Revoking a member](shared-brain-admin.md#3--revoking-a-member-article-17).

---

## 6 — Quick reference

| Action | Where in the Curator app |
|---|---|
| Enable Shared Brain (beta) | A domain's **··· › Join a Shared Brain…** / **Start a new Shared Brain…** turns it on in the same press (v4.7.0); or **Team's brain** → the Enable button |
| Join a group (member) | The domain's **··· › Join a Shared Brain…**, or **Team's brain** → **Join a Shared Brain…** → paste the invite code |
| Start a new group (admin) | The domain's **··· › Start a new Shared Brain…**, or **Team's brain** → **Start a new Shared Brain…** |
| What to do next on a new brain | The page's amber **Send** row (the first-send checklist was retired in v4.11.1) |
| Send your contributions | **Team's brain** → the Shared Brain's page → **Send your contributions** → **Send…** |
| Get the group's updates | The page → **Get the group’s updates** → **Get updates** |
| Combine (admin; it was Run combine) | The page → **Combine new sends into the shared wiki** → **Combine…** (both modes) |
| Invite people (admin) | The page's **Invite someone** button (the invite helper, both modes, any time); on a new brain also Next steps → **Invite…** |
| See the group's size / your share | Pro: the page's figure strip and **Who wrote it** table |
| Revoke a member (admin) | Pro: the page's **Who wrote it** table → a person's drawer → **Revoke…** (shown only when the connection has an admin code). The curl equivalent is in [`shared-brain-admin.md` §3](shared-brain-admin.md#3--revoking-a-member-article-17) |
| Check whether your access token still works | The page → **This connection** → **Check now** |
| Replace the access token | The page → **This connection** → **Replace token…** |
| Leave the brain on this computer | The page → **This connection** → **Leave ‹name›…** (removes the connection only; your local files, including the read-only copy, stay) |

> Through v3.40.0 the same actions lived in **Settings → Shared Brain (beta)** (enable) and the **Backup** tab's "Shared Brains" block (everything else), in the pre-redesign shell at `/old`. That shell was deleted in v3.41.0.

## 7 — Terminology

These terms appear in the wizard, in the docs, and in audit logs. Confusing two of them —
**invite code vs. Personal Access Token** — is the single most common setup mistake.

| Term | Definition | ⚠️ Don't confuse it with… |
|------|-----------|---------------------------|
| **Shared Brain** | A shared Curator wiki shared with a group, team, or research group. Each member's personal Curator stays private; only opted-in domains push to a shared private GitHub repo | Backup, which backs up YOUR full wiki to YOUR own private repo |
| **Member** | Anyone in the group who joins and pushes contributions. There are N members per group | The Admin (just one per group) |
| **Admin** | The one person who creates the GitHub repo, generates the invite code, invites collaborators, and runs combine | A member — though the admin is also a member with their own data |
| **Invite code** (`sbi_…`) | **Metadata-only** label that tells the wizard which repo to connect to. Contains NO credentials. Safe to share with the whole group via Slack or email | A PAT — they are completely different things |
| **Personal Access Token** (`github_pat_…`) | **Credential** issued by GitHub. Each member creates their OWN. Never shared with anyone. Stays on the member's computer only | The invite code. Sharing your PAT is a security disaster |
| **Opted-in domain** | A personal Curator domain that the member explicitly chose to push to the Shared Brain. Other personal domains stay private | A `shared-<slug>` read-only copy domain (which is the pull destination, not the push source) |
| **Read-only copy domain** (`shared-<slug>/`) | The local read-only copy of the synthesised shared wiki, pulled to every member's computer | An opted-in domain. The Curator app, MCP write tools, and Health fixes refuse direct writes to read-only copy domains by design |
| **Delta summary** | The LLM-pre-processed payload that gets pushed to shared storage — `{new_facts, removed_links, …}` for each changed page. Not a raw markdown file | The wiki page itself — a Delta is the structured *change*, not the page |
| **Combine** | The admin-triggered process that merges all contributions into the shared wiki, applies the merge rules (union facts, resolve contradictions, attribute provenance, rebuild index) | Push (which sends contributions) or Pull (which fetches synthesised pages) |
| **Provenance** | The auto-appended section on every shared page listing member UUIDs (or names, where the admin enabled that) | Authorship of a personal opted-in page — that stays purely on the member's computer |
| **Conflict marker** | The block combine inserts when two members disagree and the LLM can't unify their facts | A Health broken-link issue. Conflict markers are specific to Shared Brain combine |
| **Data handling terms** | The admin's IP-mode choice at brain setup: `contributor_retains` (default; educational/cohort) or `organisational` (enterprise IP transfer). **Locked once invites go out** | Privacy controls. This is specifically about *copyright in contributed content*, not about who sees what |
| **Revocation** (GDPR Article 17) | Admin-triggered operation that permanently deletes a member's submissions, removes their facts from shared pages, and appends an audit log entry. Irreversible | Removing a member as a GitHub collaborator (which stops future pushes but doesn't erase past contributions) |

> The Curator's own core vocabulary — Atomic Decomposition, Entities / Concepts / Summaries,
> Network Compounding — is in [Domains § 6](domains.md#6-terminology).

---

## 8 — Related documentation

- [`docs/shared-brain.md`](shared-brain.md) — the architecture & design decisions behind Shared Brain
- [`docs/shared-brain-admin.md`](shared-brain-admin.md) — advanced admin operations (combine cadence, member management, revocation, health monitoring)
- [`docs/shared-brain-compliance.md`](shared-brain-compliance.md) — GDPR, IP modes, EU residency for orgs evaluating deployment
- [`docs/user-guide.md`](user-guide.md) — main Curator app user guide (install, add, Ask, personal back up)
- [`docs/use-cases.md`](use-cases.md) — example use cases including cohort/team patterns
