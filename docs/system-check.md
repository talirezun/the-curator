# System Check

**System Check** is a one-click way to confirm **the app itself** is set up
correctly — your API key works, your knowledge folder is writable, your
credentials are secured, and (optionally) your AI provider is actually
responding right now.

It lives in **Settings › General › System check**. The row shows the summary line and every check that failed or needs you; the fold **Every check** lists all of them with their detail.

> **Three "health"-ish surfaces, three jobs** — don't mix them up:
>
> | Surface | Where | Checks |
> |---|---|---|
> | **Health** | inside a domain (Domains → pick a domain) | your **wiki content** (broken links, pages nothing links to, duplicate pages) |
> | **Spending limits** | Settings › AI model & keys › **All models and spending limits** | the **cost limits** for the AI scans that Health runs |
> | **System check** | Settings › General | the **app & your setup** (key, folder, credentials, back up, connectivity) |
>
> Rule of thumb: **System check = is the app working?** · **Health = is my wiki clean?**
>
> (Through v3.40.0 these were a top-level **Health** tab and a Settings section named *Health — Scan Limits*, in the pre-redesign shell at `/old`. That shell was deleted in v3.41.0.)

---

## The two checks

### 1. Run system check (free, instant)

Click **Run system check**. It runs a handful of local checks — no network call,
no API cost — and shows a result for each:

| Check | What it confirms |
|-------|------------------|
| **Installed version** | Which version of The Curator you're running. |
| **AI API key** | That a key is configured for one of the three supported providers — Gemini, Anthropic or OpenRouter — and which provider and model are active, including a fallback model if one is in use. If a key is present but no model can be resolved for it, the check says so specifically instead of reporting that you have no key at all. |
| **Knowledge folder** | That your `domains/` folder exists and is writable. The check writes a tiny throwaway file and immediately deletes it — **it never touches your wiki content.** |
| **Credential file permissions** | That your credential files (`.curator-config.json`, `.sync-config.json`, `.sharedbrain-config.json`, `.env`, and the Backup git config) are owner-only (`0600`) so other accounts on the computer can't read your keys. |
| **Settings files** *(v4.1.2)* | That `.curator-config.json` and `.sharedbrain-config.json` can be read. A damaged one fails the row, naming the file and the copy The Curator kept of it (`<file>.unreadable-…`); the app then saves nothing over it until it is fixed or set aside with the banner's **Start fresh** ([user-guide.md § 18](user-guide.md#everything-else)). Read-only: the row never makes a copy and never changes the file. |
| **GitHub back up** | Whether back up is configured, and how many local changes are waiting to be pushed. |
| **Install mode** | Which shape of The Curator you are running — *Source install (git checkout)* or *Packaged app* — and how updates reach it. Always ℹ️ **Info**: neither mode is wrong, and the point of the row is that a support conversation starts from the right mental model. **This is the fastest way to answer "which install do I have?"** |
| **Git** | That `git` is on the PATH the app was launched with. It is here because a missing `git` breaks **two** features at once — Backup and, in a source install, updating — and its natural error text used to be actively misleading (*"Repository not found. Check the URL"* for what was really *git is not installed*). On a build that needs neither, the row reports **Not required by this build** rather than warning about a tool that is never invoked. |
| **Application log** | The full path to the app's own log file, and its size — so you can find it without knowing the OS convention. Always ℹ️ **Info**: a fresh install that has never hit an error legitimately has no log yet, and the row says *"Not written yet"* with the path rather than reporting a problem. |

*(Enumerate this list from `src/brain/diagnostics.js` rather than trusting the table
if you are checking it against a specific build — the rows have grown five times.)*

Each result is marked:

- ✅ **OK** — all good.
- ⚠️ **Review** — not broken, but worth a look (e.g. no API key yet, or a
  credential file isn't locked down — restart the app to auto-harden it).
- ❌ **Problem** — something needs fixing (e.g. the knowledge folder isn't
  writable).
- ℹ️ **Info** — neutral information (e.g. the version number).

### 2. Verify AI connection (optional, ~$0.0001)

This is the only part that costs anything. Click **Verify AI connection**, and
you'll get a confirmation prompt explaining that it makes **one small request**
to your AI provider — roughly **a hundredth of a cent**, and nothing at all if the
model you are on is one of OpenRouter's free ones. Confirm, and The Curator
sends a tiny "reply OK" request to your configured model.

It then reports:

- ✅ **AI connection works** — with the provider, model, and how long it took to
  respond (e.g. *"gemini · gemini-3.5-flash-lite · responded in 773 ms"*).
- ❌ **AI connection failed** — with the exact error, so you can tell whether
  it's a bad/expired key, a provider outage (e.g. an HTTP 503 "overloaded"),
  or a rate limit.

This is the fastest way to answer *"is it my key, or is the provider having a bad
day?"* — for example, when add fails with a 503, this test tells you in one
click whether your key is fine and the provider is just busy.

---

## When to use it

- **Right after installing or updating** — confirm everything is wired up.
- **When a doc or a support answer asks which install you have** — the **Install
  mode** row answers it in one line, without guessing from where the folder is.
- **After changing your API key** — verify the new key works (use the AI test).
- **When add or Ask fails** — the AI system check distinguishes a
  provider problem from a setup problem.
- **After moving your knowledge folder** — confirm the new location is writable.
- **On a new computer / after backing up** — a quick all-clear before you start.

---

## Privacy & safety

- The quick check is **entirely local** — nothing leaves your computer, and your
  wiki content is never read or written (the folder-writable probe uses a
  self-deleting temp file).
- The AI system check sends only a fixed 2-word prompt ("reply OK") — none of
  your wiki content is transmitted.
- The AI test is **opt-in and cost-confirmed** every time — it never runs on its
  own.

---

## Related

- [user-guide.md](user-guide.md) — the master guide.
- [ai-health.md](ai-health.md) — **Health** (wiki content cleanup) and
  its **Spending limits** (Settings › AI model & keys).
- [model-lifecycle.md](model-lifecycle.md) — what happens when a model is retired
  and how fallback models work.
- [sync.md](sync.md) — Backup setup and troubleshooting.
