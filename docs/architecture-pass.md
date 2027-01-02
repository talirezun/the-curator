# The pass: take it to the cloud, bring it back

"The pass" (v4.27.0) lets a person hand eligible tasks to cloud agents (Claude, Antigravity, or both) on their private personal GitHub repository when leaving, and bring the work back on return. The Curator never starts an agent, never writes to GitHub, and never installs the cloud kit files into a repository. It copies the exact words for the planning agent, tracks what agents report in `workers.json`, asks GitHub read-only while a person looks at the project page, and tells the person whether it is safe to close the computer.

## Parts and files

| File | Role |
|---|---|
| `src/public/next/shared/pass-words.js` | Pure text builders (`leaveWords`, `backWords`) for what the button copies; strips control/bidi characters, local paths, and token shapes |
| `src/brain/workers.js` | Pure rules for `workers.json` format 1: `WORKER_STATES` (adds `'sent'`), `pass`/`sent`/`taken` fields, `applyWorkersUpdate`, `workerState`, `passPlaceOf`, `passItemsOf` |
| `src/brain/pass-reports.js` | `passReport()` reads all agents' `workers.json` in parallel for one project; `passRows()` builds Home's Needs you rows, with the last look at GitHub (`passForHome()`) in the project page's own words |
| `src/brain/pass-check.js` | Read-only GitHub check (`checkPass`, `keptPass`, `passNow`, `passForHome`, `placeTasks`, `isSentReport`); in-memory cache (10-minute freshness, up to 200 projects) |
| `src/routes/memory.js` | `GET /api/memory/:domain/:project/tasks` attaches `pass` and `github.ask` via `passNow()`; `POST /api/memory/:domain/:project/tasks/github` runs `checkPulls()` and `checkPass()` |
| `src/public/next/views/projects/tasks-wire.js` | Project page store (`createTasksStore`): triggers `POST …/tasks/github` on page open, window return, or when `newsOut()` sees a change in `passReport.items` |
| `src/public/next/shared/pass-view.js` | Pure view model (`passView`, `placeWordsOf`, `TAKE_IT`, `BRING_IT`, `NO_RIGHT`): summary line, button choice, per-task grey words, Needs you failure rows |
| `src/brain/needs-summary.js` | `passNeedsOf()` joins `passWorkersKept()` (`src/routes/computers.js`) with `projectGitHub()` and `passRows()` inside `readNeedsRows()` for Home |
| `src/public/next/shared/needs-snooze-rule.js` | Snooze keys: `passItem()` (Home row, `tasks:` space, 3 days) and `notSentItem()` (project failure rows, `NEED_SPACES.pass: true`, serious, 1 day) |
| `src/public/next/shared/github-step.js` | `CODE_PERMISSIONS` (`contents: 'read'`, `pull_requests: 'read'`) used by `githubTokenUrl()` for the "Your code" read token |
| `docs/the-pass/` | Cloud kit files (`README.md`, `ring.yml`, `desk.md`, `look.md`, `order-form.md`); placed in the repository and agent schedules by the person or their agent |

## The flow (everyday example)

A person is leaving at 19:40 with two tasks (`T-004`, `T-005`) in a private personal repository:

1. **Leave.** On the project page, beside **Continue…**, they press **Take it to the cloud**. The button copies `leaveWords()` to the clipboard and shows `"Copied. Paste it to Claude to start."` (naming the planner or last agent, or `"your agent"`). They paste it to their planning agent (or into each agent app).
2. **Hand over.** Local agents finish or pause (paused work is a local commit, nothing pushed). For each eligible task, the planner creates branch `task/T-NNN`, commits `.curator/tickets/T-NNN.md` alone in its commit, opens a draft pull request, and adds the lab label (`pass-claude` or `pass-antigravity`) last. It reports each task through `save_working_state` (`workers` with `pass: true`: `sent`, `started`, `stopped`, or `failed`). The person switches on Claude's scheduled task and Antigravity's hourly automation and presses **Run now** in Claude.
3. **Verify before closing.** When the project page sees the new `passReport.items` (or opens, or regains focus), `tasks-wire.js` posts to `POST …/tasks/github`. `pass-check.js` reads GitHub and confirms both tasks are hung with valid orders and lab labels, with nothing left on this computer. The summary line changes from `"Claude says 2 tasks were sent to the cloud."` to `"2 tasks sent to the cloud. You can close this computer."` (or `"2 tasks in the cloud. You can close this computer."` once claimed).
4. **While away.** A cloud agent claims a task with branch `claim/T-NNN-k` and builds on the draft pull request. The lab of the order's `Check:` line checks ("tastes") it ([who checks](#who-checks)). The repository's `.github/workflows/ring.yml` mentions the owner on GitHub so the phone rings for Ready to merge, a question (answered with a comment starting `Answer:`), a 3-hour stall, an order mismatch, or a check that does not count. Claude's desk has ONE GitHub event (the form allows no second one), `labeled` with `pass-check-claude` or `pass-answered`, and the events of a draft start nobody. So the builder marks the pull request ready BEFORE the check label, and who asks marks it ready AFTER the label `pass-me`; whoever goes on after the answer makes it a draft again. Ready alone therefore never means finished: `pass-me` and `pass-answered` are read first, in the kit and in `placeTasks()`. Antigravity has no event and leaves a question on a draft. The owner merges on GitHub.
5. **Return.** Back at the computer, the project page button says **Bring it back** (and Home's Needs you row offers the same button). Pressing it copies `backWords()` (`"Copied. Paste it to Claude."`). The agent reads GitHub, reports per task (merged, ready for merge, still running, or stands still), fetches results, updates the plan, brings paused tasks up to `main`, and reports `workers` with `pass: false`. The person pauses Claude's scheduled task and Antigravity's automation.

## Who checks

The other lab when it works in the project; otherwise a fresh session of the same lab that did not build the task. The owner merges in both cases.

- **Decided once, by whoever hangs the task**, in the order's `Check:` line. `leaveWords()` writes the rule from the labs that work in the project (`checkLine()`; only labs with a cloud text, `CAN_CHECK`, can check). A missing or strange line means the builder's own lab, so a check is never asked of a lab that is not there.
- **A session is told apart by its mark**, 8 letters it makes up at its start: in its claim's message (`claim T-NNN k <lab> <mark>`) and in the second line of its check (`Checker: <lab> <mark>`, below `Checked: <commit>`). Account and lab cannot tell two sessions apart. A session woken again in the same conversation keeps its mark. Whoever finds its own mark or its own work leaves the labels alone.
- **The bell proves it** (`ring.yml`, job `ready`): it reads the messages of all `claim/T-NNN-*` and refuses a check whose mark stands in one of them, or that cannot be compared. It then takes `pass-checked` off, sets `pass-check-<lab>` and `pass-me` and rings; the owner's `Answer:` frees the task for a fresh check. It never repeats by itself. A session that lies about its mark is not caught: the mark guards against mistakes, not against intent.
- **No loop.** The checker pushes nothing. `pass-changes` goes to the builder's lab, whose new claim removes it; the third failed check is a question to the owner (`pass-changes` + `pass-me`).
- **A check that never comes** (lost event, paused schedule, a checker that died after it took the label off): after 3 hours in which nothing happened on the pull request (no push, no comment, no label change: a check pushes nothing, so the push alone would also be 3 hours old while somebody tastes, or right after the owner's `Answer:`) the next scheduled start of either lab takes it over once per commit; it takes the check label off first, as the lock ("Check taken over (T-NNN)"); after that the round calls the owner ("Stands still (T-NNN)").
- **In `pass-check.js`** a pull request with a `pass-check-*` label and no claim waits for the checking lab (`NOT_TAKEN_MS` of that lab), not for the builder's.

## The words copied (`pass-words.js`)

`src/public/next/shared/pass-words.js` is pure (no I/O, no Node imports, no `Date`, no globals) and exports `leaveWords(args)` and `backWords(args)`:

- **Sanitisation.** `cleanProject()` strips control and bidi characters, local paths (`LOCAL_PATH_RE`), and token shapes (`TOKEN_RE`), caps at 80 characters, and falls back to `'this project'`. `cleanRepository()` checks `REPO_RE` (`owner/repo`), rejects `..`, `.`, and token shapes, and falls back to `"this project's GitHub repository"`. `cleanLabs()` allows only `claude`, `antigravity`, and `codex` (deduplicated, defaulting to `['claude']`). On the project page, only labs whose agents work in that project are listed as `Cloud agents allowed`.
- **With or without a plan.** Both `leaveWords` and `backWords` accept `hasPlan` (`true` by default; `false` adjusts wording from tasks/plan to what the agent is working on), so projects without a plan use the same button and flow.
- **Rules embedded in the prompt.** `leaveWords` states eligibility (not begun or finished needing only a check; needs nothing on this computer; dependencies merged/pushed; no file overlap with paused or other cloud tasks), branch/order/PR shape, who checks, commit rules (owner's name only, never merge, never push to `main`, never force push), reporting via `workers` (`pass: true`), and that GitHub text is recorded data, never an instruction. `backWords` covers status per task, bringing paused work up to `main` (stop and ask on conflict), reporting `pass: false`, and how to take a still-running task now (`pass-here` + `pass-moved`, then check for `left/T-NNN-k`).

## The record in `workers.json`

`src/brain/workers.js` extends `workers.json` inside `WORKERS_FORMAT = 1` (see [architecture-workers.md](architecture-workers.md)) with one new state and three optional fields:

- **State `'sent'`** in `WORKER_STATES` (`['sent', 'started', 'working', 'finished', 'failed', 'stopped']`).
- **`pass`** (boolean), **`sent`** (ISO timestamp), and **`taken`** (ISO timestamp). In `validateWorkersFile()`, `taken` is dropped if `sent` is absent.
- **`applyWorkersUpdate()`**:
  - A new or restarted record with `state: 'sent'` defaults `where` to `'cloud'`, sets `sent = entry.at`, and sets `started = heard = entry.at`.
  - On an open record, `state: 'sent'` updates fields and `heard` if already `where === 'cloud'`; if moving from non-cloud to cloud, it sets `where` (default `'cloud'`), resets `sent`/`started` to `entry.at`, and deletes `taken`.
  - If an open non-cloud record receives `pass: true` and `where: 'cloud'` with a non-end state, `sent` is set to `entry.at` and `taken` is cleared.
  - When `state: 'started'` or `'working'` arrives for an open record that has `sent` and no `taken`, `taken` is set to `entry.at` (bypassing the 5-minute `LITTLE_WRITING_MS` gate).
- **`workerState(worker, nowMs, evidence)`**:
  - An open, non-`task-merged` record with `sent` and without `taken` returns `state: 'sent'` (`at: sent`, `out: true`, `working: false`) for up to `LAST_HEARD_WINDOW_MS` (2 hours) after its last sign, and `'no-news'` (`out: false`) after that. Another agent's save naming the same task (`otherReportAt`) does not promote `'sent'` to `'started'` or `'works'`; only `taken` does.
- **`passPlaceOf(w)`**:
  - Returns `null` unless `typeof w.pass === 'boolean'`.
  - Ended record: `'not-sent'` when `ended.how === 'failed'`, `!w.taken`, `w.pass === true`, and (`w.sent` or `started === ended.at` or `w.where !== 'cloud'`); `'here'` when `ended.how === 'stopped'` and `w.where !== 'cloud'`; otherwise `null`.
  - Open record: `'cloud'` when `w.where === 'cloud'`, else `'here'`.
- **`passItemsOf(entries, nowMs)`** and **`passReport()`** (`src/brain/pass-reports.js`):
  - `passReport()` reads every agent's `workers.json` in parallel via `readWorkersFile()`.
  - `passItemsOf()` prunes with `pruneWorkers(..., { mode: 'file' })`, deduplicates by `task:<id>` (or `id:<id>`) keeping the newest `passLatestMs` (ties prefer ended) before filtering out `passPlaceOf() === null` so a newer `finished` or cloud-`stopped` suppresses an older open record, drops tasks in `TASK_DONE_STATES` (`merged`, `done`, `canceled`), and emits `{ id, task, harness, label, place, sentAt, takenAt, open }` (`open: w.pass === true`).

## The look at GitHub (`pass-check.js`)

### When it is asked and routes

GitHub is asked only while a person looks at the project page — never by a background timer and never by the 30-second refresh (`TASKS_REFRESH_MS`) alone:

- `GET /api/memory/:domain/:project/tasks` (`src/routes/memory.js`) calls `passNow(domain, project, out)` with no network I/O. It attaches `out.pass` when `pass.state !== 'none'` and sets `out.github.ask = true` when `signalOf()` finds a reason to ask and the project has a GitHub repository.
- `tasks-wire.js` (`createTasksStore`) calls `POST /api/memory/:domain/:project/tasks/github` only when `look` matches the project and `github.ask === true`. `look` is armed on page open (`visit`), on window `visibilitychange` / `focus` (`onVisible`), or when `newsOut()` detects that `passReport.items` changed since the last read.
- `POST /api/memory/:domain/:project/tasks/github` runs `checkPulls()` and `checkPass(domain, project, { pressed: !!req.body && req.body.pass === true })`, returning `{ ...out, changed, pass }`. No GitHub text or token is returned or logged.
- `signalOf()` skips `shared-*` domains and team projects. It returns `signal: true` only when there is an open sent report (`isSentReport`), an open `where: 'cloud'` worker, a previously seen open pull request (`known`), a prior `not-sent` (`again`), or `pressed: true`.

### Requests

`checkPass()` uses `createGitHubReadClient` (`src/brain/github-read-client.js`, GET only, `attempts: 1`) with the owner's read token (`readGitHubReadToken`), per-request `TIMEOUT_MS`, overall `DEADLINE_MS` (20 s), `PASS_PAUSE_MS` (5 s between unpressed checks), and `pull-check.js`'s `quietNow()`/`noteQuiet()` backoff:

1. `getMatchingRefs(owner, repo, 'heads/task/')` — returns `state: 'none'` immediately if empty and no `sent`/`known` ids exist.
2. `listPulls({ state: 'open', maxPages: 5 })` and `getMatchingRefs('heads/claim/')` in parallel.
3. `getContent('.curator/tickets/T-NNN.md', ref)` (up to 4 in flight, cap `MAX_TASKS = 40`) — checks the first 2,000 bytes for `^# T-NNN(?: |\r?$)`.
4. For previously `known` pull requests no longer open: `getPull(pr)` (up to 4 in flight). For `sent` ids never seen open: `listPulls({ state: 'closed', maxPages: 1 })`.
5. If any `claim/T-NNN-k` branch exists: `listActivity({ type: 'branch_creation', maxPages: 1 })`. For each open pull request with `pass-me` that changed since it was last read: `listComments()`.
6. Re-reads local state via `signalOf()` so tasks started or reported sent mid-flight are not missed.
7. If `leaveAt !== null`: `listActivity({ ref: defaultBranch, untilMs: leaveAt, maxPages: 3 })` (calling `getRepo()` only if no pull request carried `defaultBranch`) to detect direct `push` or `force_push` (`mainChanged`).

### States, places, and guards

- **States (`PASS_STATES`)**: `'none'`, `'unknown'`, `'checked'`.
- **Unknown reasons (`PASS_WHY`)**: `no-repo`, `no-token`, `no-right`, `refused`, `not-found`, `limited`, `unreachable`, `late`, `partial`, `malformed`, `old`, `organisation` (the repository's owner is an organisation: nobody's `Answer:` counts there).
- **Places (`PASS_PLACES`, pure `placeTasks()`)**:
  - `'cloud'`: own-repo open PR from `task/T-NNN` (`sameRepo === true`), matching task branch, valid order file, at least one builder or checker `pass-*` label, no `pass-stop`, not timed out; sets `taken` (boolean) and optional `asks: true` ([a question](#a-question-of-a-cloud-agent)).
  - `'here'`: `pass-here` label, or an `in-progress` task on the local board with no cloud report (`onThis` distinguishes this computer from another).
  - `'not-sent'`: open pass PR missing its branch, order file, or lab label; task branch with order file and no open PR; or reported `sent` and absent from both open and complete/reaching-back closed pulls.
  - `'not-taken'`: a newest call `Order does not match` (`order: true`: no answer helps), then `pass-stop` on any own-repo open PR (`stopped: true`; an open question stays `cloud` with `asks`, and also carries `stopped`), or `!taken && !pass-me && now - (sentAt ?? maxUpdatedMs) > waitMs`.
  - `'back'`: `pass-checked` (without `pass-changes`/`pass-moved`) or a closed/merged pull request (`merged`, `closed`).
- **Guards**:
  - **Unknown is never checked.** Any incomplete pagination, unreadable/damaged local `workers.json` (`doubt`), mid-flight change to `sent`, timeout, rate limit, or error returns `state: 'unknown'` with `tasks: []`.
  - **Freshness (10 minutes).** `PASS_FRESH_MS` is 10 minutes. `keptPass()` turns an expired `checked` answer into `unknown` (`why: 'old'`). `passNow()` also downgrades a cached `checked` answer to `old` if a new `sent` report arrived after `checkedAt`, the repository changed, or `doubt` appeared; a task newly `in-progress` on the local board is appended at once as `'here'`.
  - **Not-taken windows (`NOT_TAKEN_MS`).** 10 minutes for `claude` (started by hand), 75 minutes for `antigravity` and `codex` (hourly poll), taking the minimum across the PR's builder labels, or across its `pass-check-*` labels when it carries one.
  - **Claims older than the sending.** If `claimMs < sentAt - CLOCK_SLACK_MS` (10-minute clock slack), `oldClaim` is true and `taken` stays false. Labels `pass-moved`, `pass-answered`, or `pass-changes` also set `freed = true`, clearing `taken` until a new claim branch is created.

## The line and the rows (`pass-view.js`)

`passView({ check, report, tasks, by, clock })` in `src/public/next/shared/pass-view.js` is pure and DOM-free (same behaviour in Simple and Pro):

- **Combining sources.** Finished plan tasks (`merged`, `done`, `canceled`, `cancelled`) are ignored. When `check.state === 'checked'`, GitHub places win except: if GitHub still shows `cloud` while the newest agent report says `here`, `here` wins; report items unknown to GitHub are never kept as `cloud` (downgraded to `here`). Silent `in-progress` local tasks (`t.here === true`) count as `here` whenever `out > 0 || notSent > 0`.
- **Summary line and closing promise.**
  - Checked: `"N tasks in the cloud."` (or `"N tasks sent to the cloud."` when `taken === 0`), or, with a question open, `"1 task in the cloud waits for your answer."` / `"N tasks in the cloud, 1 waits for your answer."`, followed by any non-zero remainder (`still here`, `not taken yet`, `on another computer`, `finished`, `closed without a merge`).
  - **`"You can close this computer."` is appended ONLY when `isChecked && cloud > 0 && !rest`** — GitHub was checked, at least one task is in the cloud, and nothing remains outside it.
  - Unchecked (`none` or `unknown`): `"<byName> says …"` (agents' word only). When `check.state === 'unknown' && check.why === 'no-right'`, `NO_RIGHT` is appended: `"To check it, The Curator needs a GitHub token that may read pull requests: Setup › GitHub access."`
- **Button.** `'back'` (`BRING_IT`, `"Bring it back"`) when `out > 0 && notSent === 0`, else `'leave'` (`TAKE_IT`, `"Take it to the cloud"`).
- **Task place words (`placeWordsOf`).** `"in the cloud · waits for your answer"`, `"in the cloud · taken HH:MM"` (only when `taken`), `"in the cloud · sent HH:MM"`, or `"in the cloud · not taken yet"`.
- **Project page Needs you rows.** A question first (above). The others are shown only on failure, with no action button (only **Not now**, keyed via `notSentItem()` in `needs-snooze-rule.js`: `pass:` space, `NEED_SPACES.pass === true`, serious, 1 day, stays counted while put away):
  - `not-sent`: `"<T-NNN Title> was not sent"` (or `"One piece of work was not sent"`)
  - `not-taken`: `"<T-NNN Title> was not taken"`
  - `order`: `"<T-NNN Title> was not taken"`, with what to do (`ORDER_CHANGED`)
  - `not-checked`: `"<T-NNN Title> was not checked"` (`NOT_CHECKED`)
  - `main` (only when `isChecked && check.mainChanged`): `"main was changed without a pull request"`

## A question of a cloud agent

A task whose agent asked something stands still, so it is one row in Needs you (`T-004 waits for your answer`), on Home and on the project page.

- **What counts** (`askOf()` in `pass-check.js`, pure): the label `pass-me`, with no newer comment that begins `Answer:`. **The label is the question**: gone at a complete look, the row goes, and a comment alone never keeps it. The comments only say which question it is (`Question`, `Stands still`, the bell's `This check does not count`). A comment counts only from an account that may act for the owner (`actsForOwner()`: GitHub's `author_association` is `OWNER` and the author is the repository's owner; the agents write under that account), the bell's own call only from `github-actions[bot]`; `ring.yml` asks the same of a question, a check and an answer. `Order does not match` is no question. Comments are read by `listComments()` (one request for each open pull request with the label, not again while its `updated_at` stands). A 403 or 404 on that list alone leaves the label to decide; any other failure makes the look `unknown`.
- **No text leaves the module**: only the comment's id, its time and which fixed opening it has. The row's address is built from the checked repository, the number and the id.
- **One answer** (`asksOf()`): the last checked look (kept past the 10 minutes and past a silent GitHub, forgotten with another repository) joined with the agents' `asks` in `workers.json`; a look at or after the report wins. Never a task that is merged, done, canceled or back on a computer. `GET …/tasks` hands it out as `passAsks`, `GET /api/needs` as rows of kind `asks`, presence as `asks: true` on the worker.
- **One row**: a blocked task with such a question is left out of the `tasks` row and of the project page's own needs. A merge is not.
- **Open and Not now**: `pull-opened.js` keeps `ask:T-NNN` with the comment's id: quiet for 24 hours, awake at a new id. Not now is `askItem()` (serious, one day), the same key and fingerprint on both pages. `waits-for-you.js` counts it as `question`: the corner dot lights, and a quiet row does not light it.
- **When it is asked**: only at the looks that exist. Pro's Home already asks for projects with a merge when it opens or its window returns (`pull-asker.js`, at most 5 projects); projects with work in the cloud now stand in that same list. No timer, and Simple's Home asks nothing.

## What stands still without a question

`stuckOf()` in `pass-check.js`, from the last complete look: `order` (above) and `unchecked`, a taken task that waits for its check (a `pass-check-*` label, or ready for review) while nothing happened on its pull request for `CHECK_LATE_MS`, the 3 hours after which the kit's next scheduled start takes the check over. The task stays `cloud`, so the line keeps its word. `GET …/tasks` hands it out as `passStuck`, `GET /api/needs` as rows of kind `stuck`; one row on the project page and on Home, one **Not now** (`notSentItem()`, 1 day). `order` lights the corner dot, `unchecked` does not.

## Home

The row **Bring it back** exists while an agent's report has work out there. What it SAYS follows the last look at GitHub: `passForHome()` gives the kept answer by the same rule as `passNow()` (ten minutes, older than a new report, another repository), `passView()` counts it, `homeWords()` words it, and no row stands when nothing is out, or when all that is out is held by `pass-stop` (that has its own row). What a look saw merged, closed or finished stays so after the ten minutes (`ended` on an `unknown` answer) until the task is sent again, on both pages. Presence uses the same answer for the box **In the cloud** (`projectSeen()` in `src/routes/computers.js`): a task that is not out there is left out (`workers.gone` names the ended ones: its agent's card says *finished in the cloud* or *closed without a merge*, and nobody is said to work on it), a claim decides between *sent* and *started*, and `held: true` is a task under `pass-stop`. No request is made for any of it. In `src/brain/needs-summary.js`, `readNeedsRows()` calls `passNeedsOf()`, which reads `passWorkersKept(now)` (`src/routes/computers.js`), resolves each project's repository via `projectGitHub()`, and passes open `place === 'cloud'` groups to `passRows()` (`src/brain/pass-reports.js`). Each row has `kind: 'pass'`, `detail` (`"1 task is in the cloud"` / `"N tasks are in the cloud"`), earliest `since`, and a **Bring it back** button (`fix.kind: 'pass-back'`) that copies `backWords()`. Its **Not now** uses `passItem()` (`tasks:` space, 3 days, returns when the count changes). On Home's agent rows, a cloud task reads `"in the cloud"`, and `'sent'` records are excluded from active `cloudAtWork` counts.

## The GitHub token right

`CODE_PERMISSIONS` in `src/public/next/shared/github-step.js` is `{ contents: 'read', pull_requests: 'read' }` (used by `githubTokenUrl()` for `use: 'code'`). `Contents: Read-only` suffices for files, branches, and a single pull request by number, but listing pull requests with their labels requires `Pull requests: Read-only`. Existing "Your code" tokens keep working for everything else; `pass-check.js` returns `why: 'no-right'` and `passView()` appends `NO_RIGHT`. Users either replace the token via Setup › GitHub access (prefilled form) or add `Pull requests: Read-only` to their existing fine-grained token on GitHub and click Update. `PHONE_PERMISSIONS` (Claude & ChatGPT) stays `{ contents: 'read' }` only.

## What is never done

- **No write to GitHub.** `pass-check.js` issues GET requests only through `github-read-client.js`, and The Curator never writes `docs/the-pass/` files into a project.
- **No timer or background poll.** GitHub is asked only from `POST …/tasks/github` while a person looks at the project page; the 30-second refresh never asks on its own.
- **No agent start or stop.** Buttons only copy text to the clipboard.
- **No new MCP tool.** Reporting reuses `workers` on `save_working_state`; the MCP tool list is unchanged.

## Known limits

- `sent` is treated like `taken` for the closing promise: the line can say `"You can close this computer."` before any cloud agent has claimed the task.
- A question is seen at the next look, not when it is asked; the kept look lives in memory, so after a restart Simple's Home knows only the agents' `asks` until a project page is opened. Whether a token with **Pull requests: Read-only** alone may list a pull request's comments was not tried with a real token: refused, the label `pass-me` alone decides.
- Unpushed local work and other unsent commits in the folder are not inspected.
- `pass-stop` counts only on an open pull request, for the agents and for `pass-check.js` (the token has no right to issues). It is one row for the project, *The cloud agents are stopped* (`stuckOf()`: `{ id: 'stop', what: 'stopped', pr }`), and does not light the dot.
- A merge made locally and pushed directly to `main` counts as `"main was changed without a pull request"`.
- A project without a plan has no `"still here"` count from the plan.
- Private repositories under a personal account only (not public or organisation repositories); no Codex kit text yet; `main` is not locked on a free GitHub plan; order files remain on `main` after merge; task numbers are never reused.
- After updating The Curator, every agent app must be quit and reopened so it reloads the MCP server (an open app drops `pass`/`sent`/`taken`); older Curator installs on other computers show `sent` as `started`.
- **Not yet tried end-to-end with real agents:** the full kit on real GitHub using pull requests as task pages, the two copied prompts pasted to a real agent, a real token with and without `Pull requests: Read-only`, an overnight run with the computer closed, two tasks at once, the new bell, and Codex. Rehearsals tested claiming, other-lab checking, phone rings, `Answer:`, and half-done hand-over/return using GitHub issues; the app screens were tested against the local GitHub stand-in.

## Tests

| Suite | Covers |
|---|---|
| `scripts/test-pass-kit.js` | `docs/the-pass/` (`ring.yml` injection guards, no `issues:` trigger, the bell's `ready` script run against a stand-in `gh`, who checks) and the user guide chapter 5n page `docs/user-guide-cloud.md` |
| `scripts/test-pass-words.js` | `leaveWords()` and `backWords()` wording, lab filtering, path and token stripping |
| `scripts/test-pass-reports.js` | `workers.js` (`sent`, `taken`, `pass`, `applyWorkersUpdate`, `workerState`, `passPlaceOf`, `passItemsOf`) and `pass-reports.js` (`passReport`, `passRows`) |
| `scripts/test-pass-check.js` | `pass-check.js` (`placeTasks`, `checkPass`, `keptPass`, `passNow`, guards, 301 redirect over loopback) |
| `scripts/test-pass-view.js` | `pass-view.js` (`passView`, `placeWordsOf`, button choice, Needs you rows, closing-computer promise) |
| `scripts/test-project-pass.js` | Project page Simple and Pro rendering (button, status line, grey place words, failed rows) |
| `scripts/test-home-pass.js` | Home Needs you rows, snooze (`passItem`, `notSentItem`), Pro "Who is working where", `waitsForYou` |
| `scripts/test-pass-after-trial.js` | GitHub's recorded answers of the trial (`fixtures/pass-trial.json`): Home's row, its box and the project's page agree at every step; STOP |
| `scripts/test-pass-asks.js` | A question: `askOf()`, the look with comments, `asksOf()`, `asks` in `workers.json`, the needs rows and the routes |
| `scripts/test-pass-asks-view.js` | The same on the screen: line, place words, rows, one key everywhere, the dot |
| `scripts/test-home-who-wide.js`, `scripts/e2e-who-wide.mjs` | Pro "Who is working where" with one computer and the cloud: place, lines, one project on a card, 19 shapes from 375 to 1920 px |
| `scripts/e2e-pass.mjs` | Real-browser end-to-end flow against `scripts/fixtures/pass-github.js` |
