# Take it to the cloud, bring it back

*(v4.27.0)* When you have to close this computer and leave, you can hand unfinished tasks to cloud agents on GitHub and pick the results up when you get back.

## What it is

Imagine you are building a small app called **tea-timer** with your AI agents on this computer, and you have to leave in ten minutes for the school pick-up. You do not want to leave this computer open, and you do not want the work to stop.

You press **Take it to the cloud** on the `tea-timer` page in The Curator, paste the copied words into your agent, and switch on your cloud schedules. Over the next few minutes your agent wraps up what is almost done, pauses anything that must stay on this computer, and hangs the rest on your private GitHub repository.

While you are away, cloud agents (from Claude, from Antigravity, or from both) pick up each task on its own **pull request** (a proposed set of changes waiting on GitHub before it joins your main code). One agent builds the task and another one checks it: the other lab when it works in your project, otherwise a fresh session of the same lab that did not build it. Short coloured tags on the pull request — called **labels** — tell the agents and GitHub what should happen next. When a pull request is ready for you to merge, or when an agent has a question, GitHub rings your phone. You never let an agent merge: you read the change and merge it yourself.

When you are back at this computer, you press **Bring it back** and paste *"Bring tea-timer back."* Your agent fetches what was merged or finished, continues any paused work, and you pause the cloud schedules again.

The files that make this work live in [the kit](the-pass/README.md) (`README.md`, `ring.yml`, `desk.md`, `look.md`, `order-form.md`). **The Curator writes none of these files into a project, writes nothing to GitHub, and never starts an agent.** You or your agent put the kit files in your repository once, and The Curator copies the two messages for you and shows you where your tasks stand.

## What you need first

- **A private GitHub repository under your personal account** for the project (for example `your-name/tea-timer`). Do not use this on a public repository. **A repository that belongs to an organisation is not supported yet** (its address begins with the organisation's name, not yours): nothing rings your phone there and your `Answer:` does not count, so a cloud agent would wait for ever. The Curator says so on the project's page when it has looked at GitHub.
- **The project's folder set in Setup**, pushed to that repository. The Curator finds the repository by the folder's GitHub address. Without it, the page can only repeat what your agents say.
- **At least one agent harness** (the app an AI agent runs in — Claude Code, the Claude app, Codex, Antigravity, or OpenCode) connected to The Curator on this computer ([connect an agent harness](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).
- **A GitHub token for Your code** in The Curator with **Contents: Read-only** and **Pull requests: Read-only**, so The Curator can check GitHub for you (steps below).
- **The GitHub app on your phone** with notifications for `@mentions` on that repository turned on.
- **Cloud access at Claude or Antigravity** (one is enough, both is better), with paid extra usage switched **off** on each plan you use so nothing spends beyond your subscription while you are away.

## Set up once

You do this setup once per project (and once per GitHub owner for the token).

### 1. Give The Curator's GitHub token the new right (Pull requests: Read-only)

The Curator's **Your code** token (one per repository owner, in **Setup › GitHub access**, see [GitHub access](user-guide.md#github-access)) now asks for **Contents: Read-only** and **Pull requests: Read-only**.

If you made a **Your code** token before v4.27.0, it only has **Contents: Read-only**. Everything else keeps working, and only the cloud check stays without an answer (the page shows your agent's report and reminds you to update the token). The **Claude & ChatGPT** token is unchanged (Contents only).

You can fix the token in either of two ways:

**Way A — Replace the token from The Curator:**

1. Open **Setup › GitHub access** in The Curator.
2. Find the **Your code** row for your repository's owner and press **Replace…**. If there is no row for your code yet, press **Add a token for your code…** (or **Add a GitHub token…**), type the repository as `owner/name`, and press **Continue**.
3. Press **Create the token on GitHub**. GitHub's form opens already filled in with the name, the owner, **Contents: Read-only**, **Pull requests: Read-only**, and a one-year end date.
4. Under **Only select repositories**, pick your project's repository (and every other repository that row already names), press **Generate token**, and copy the token.
5. Paste the token back into The Curator. It asks GitHub what the token opens; then press **Save**.

**Way B — Add the right to your existing fine-grained token on GitHub (nothing to paste):**

1. On GitHub, open **Settings › Developer settings › Personal access tokens › Fine-grained tokens**.
2. Open your existing **Your code** token.
3. Under **Repository permissions**, set **Pull requests** to **Read-only**.
4. Press **Update**. The token itself stays the same, so you do not need to paste anything into The Curator.

### 2. Set up the repository and your cloud labs (7 steps)

**Set up the labs you use. One is enough.**

- **Both Claude and Antigravity work in the project:** each checks what the other built. A second lab sees mistakes the first one does not, so this is the better way when you have it.
- **Only one of them works in the project:** the same lab checks, but in a fresh session that did not build the task. For Claude, do steps 1 to 5; for Antigravity, do steps 1 to 3, 6 and 7.

You merge in both cases ([who checks a task](#who-checks-a-task)).

Before starting, make sure the project is pushed to its private GitHub repository under your personal account. Then follow these seven steps from [the kit](the-pass/README.md):

1. **Copy the bell into your repository.** Copy [ring.yml](the-pass/ring.yml) to `.github/workflows/ring.yml` on `main` in your repository, commit it, and push it. This small GitHub Actions workflow ("the bell") mentions your username to ring your phone and handles your `Answer:` replies.
2. **Create the `pass-*` labels.** Run the one-time `gh label create` command in [the kit](the-pass/README.md) against your repository. Every label begins with `pass-`, so any other labels you already use are never touched.
3. **Check phone notifications.** In the GitHub app on your phone (or in your GitHub notification settings), make sure notifications for `@mentions` on that repository are turned on.
4. **Create Claude's scheduled task** (if you use Claude). Open `claude.ai/code/routines` → **New scheduled task**. Apply the settings (repository set to this repository only, all connectors removed, Default cloud environment, one GitHub event trigger on `labeled` with the two labels `pass-check-claude, pass-answered` on `task/T-*`, and the custom schedule) and paste the prompt from [desk.md](the-pass/desk.md). Leave it **Paused** until you leave.
5. **Check Claude's extra usage is off.** In your Claude plan settings, confirm that paid extra usage beyond your subscription is turned **off**.
6. **Create Antigravity's hourly automation** (if you use Antigravity). Open **Antigravity › Remote Agents › Automations → New**. Apply the settings (this repository only, every hour, no plugins or own servers) and paste the prompt from [look.md](the-pass/look.md). Hang one small test task (a draft pull request on `task/T-902` with `pass-antigravity`), switch the automation **on** (**Run Now** is grey while it is paused), and press **Run Now** once by hand while watching so you can approve its permissions (*"for this automation"*). If the saved permissions do not include removing a label, allow that by hand. Check that the test run actually wrote something, because Antigravity can report *"all well"* even when an action was refused. Then **pause** the automation until you leave.
7. **Check Antigravity's extra usage is off.** In your Antigravity / Google AI plan settings, confirm that paid extra usage beyond your subscription is turned **off**.

## After you update The Curator

Do these three things after updating to v4.27.0:

1. **Quit and reopen every agent app** (the Claude app, every Claude Code session, Antigravity, Codex). An app left open keeps the older My Curator server in memory; its next report drops the new cloud fields, so Home's cloud row and *"sent"* disappear.
2. **Update the skills when Setup offers it.** The `curator-continuity` skill has the new section *"Leaving and coming back"*.
3. **Update The Curator on all your computers.** An older version on another computer shows a sent task as *"started"*.

## When you leave

Give yourself about ten minutes before you close this computer (agents usually finish or pause in 5 to 7 minutes).

1. **Open the project's page in The Curator.** Go to **Agents' brain** and open `tea-timer`.
2. **Press Take it to the cloud.** The button sits beside **Continue…** at the top of the page (the same in Simple and Pro, and also in a project without a plan). Pressing it only **copies** words to your clipboard. The line under the project's name then says:
   - *"Copied. Paste it to Claude to start."* (It names your planning agent or last agent, or *"your agent"* if none is known.)
   - The copied words list under *"Cloud agents allowed"* only the labs whose agents work in this project (Claude Code or the Claude app → Claude; Antigravity → Antigravity; if none, Claude).
3. **Paste the words into your agent and press Enter.** Paste them into your planning agent. If you have several agent apps open on `tea-timer`, paste the words into each of them.
4. **Wait 5 to 7 minutes while your agent sorts and hangs the tasks.**
   - Work that is nearly done is finished and pushed.
   - Work that cannot go to the cloud is paused at a clean point with a local commit on its branch (nothing pushed to GitHub) and recorded in the handoff.
   - Each task that fits the cloud is hung on GitHub: a branch `task/T-NNN`, the order file `.curator/tickets/T-NNN.md` committed alone in its own commit (see [order-form.md](the-pass/order-form.md)), a draft pull request titled `T-NNN <title>` with the six report lines, and the lab label (`pass-claude` or `pass-antigravity`) added last.
   - After 2 minutes, your agent looks at GitHub again, reports each task to The Curator, saves the plan and handoff, and ends with one line: `N tasks in the cloud, M paused here: <why>`. N counts what was sent, what is being built, and what is built and waits for its check. What is already checked, or was finished here, it names separately.
   - Your agent cannot start the cloud agents. It tells you the page and the button; you press it in the next step.
5. **Switch on your cloud schedules** (those you set up). Unpause Claude's scheduled task (`claude.ai/code/routines`) and Antigravity's hourly automation (**Antigravity › Remote Agents › Automations**), then press **Run now** in Claude (**Run Now** in Antigravity) so it starts immediately. Without the press Antigravity looks once an hour.
6. **Check the line in The Curator, then close this computer.** Look back at `tea-timer` in The Curator. When GitHub has been checked and no task is left outside the cloud, the line under the project's name ends with **"You can close this computer."** Close this computer and head out for the school pick-up.

## What the page shows, line by line

Simple and Pro show the exact same cloud controls and lines.

**When The Curator asks GitHub:** only while you look — when you open the project's page, when you return to the window, or when an agent sends a new report. Never on the page's 30-second refresh alone. The check is read-only (`GET`). A check stays fresh for **10 minutes**; after that, the line goes back to showing your agent's own report until you return to the window. If anything is in doubt (GitHub refuses, cannot be reached, answers late, or answers only in part), The Curator never shows *"You can close this computer."*

**Home** repeats what your agents reported, until GitHub was looked at. From then on its row in **Needs you** and its box **In the cloud** say what that look showed, the same as the project's page: a task that is merged, closed or finished there no longer counts as in the cloud, also when your agent has not reported it yet. The card of its agent then says *finished in the cloud* or *closed without a merge*. A task you send again counts again. With **Pro** on, it also asks GitHub when you open it or come back to it, for projects with a merge or with work in the cloud (at most five each time), so it knows of a cloud agent's question. With Pro off it never asks.

### Buttons and copy messages

| What you see | Where | What it means | What to do |
|---|---|---|---|
| **Take it to the cloud** | Project page, beside **Continue…** | Nothing is out in the cloud, or a task could not be sent. | Press to copy the leaving words, then paste into your agent. |
| **Bring it back** | Project page and Home (**Needs you**) | At least one task is out in the cloud and none failed to send. A task paused here may still be here. | Press when you return to copy the return words, then paste into your agent. |
| *Copied. Paste it to Claude to start.* | After pressing **Take it to the cloud** | The leaving words are on your clipboard (names your planner / last agent, else *your agent*). | Paste into your planning agent (or each open agent app) and press Enter. |
| *Copied. Paste it to Claude.* | After pressing **Bring it back** | The return words are on your clipboard (names your planner / last agent, else *your agent*). | Paste into your agent and press Enter. |

### The cloud line under the project's name — before GitHub is checked (or no answer)

The line starts with the name of the agent that reported (*Claude*, *Antigravity*, …), or with *Your agent* when the name is not known. Below, *Claude* stands for it.

| What you see | What it means | What to do |
|---|---|---|
| *Claude says 2 tasks are in the cloud.* | Your agent reported that cloud agents claimed them, and GitHub has not been checked yet (or the check is over 10 minutes old). | Open or return to the window so The Curator can check GitHub. |
| *Claude says 2 tasks were sent to the cloud.* | Your agent reported them sent to GitHub (none claimed yet), and GitHub has not been checked yet. | Return to the window to check GitHub, and make sure your cloud schedules are switched on. |
| *Claude says 1 task is in the cloud, 1 still here.* | Your agent reported a mix: some tasks in the cloud and some still on this computer. | Check which task stayed here; finish it or leave it paused until you return. |
| *Claude says no task is in the cloud, 1 still here.* | Your agent reported that nothing is out: what it tried to send is still on this computer. | Look at **Needs you** for the reason; finish the task or leave it paused. |
| *… To check it, The Curator needs a GitHub token that may read pull requests: Setup › GitHub access.* | Added behind the agent's sentence when your **Your code** token cannot list pull requests. | Add **Pull requests: Read-only** to that token in **Setup › GitHub access** (steps above). |

### The cloud line under the project's name — after GitHub was checked

*"You can close this computer."* appears **only** after a GitHub check and **only** when no task is left outside the cloud.

| What you see | What it means | What to do |
|---|---|---|
| *2 tasks in the cloud. You can close this computer.* | GitHub confirmed at least one task is claimed by a cloud agent and nothing is left outside the cloud. | You can close this computer and leave. |
| *2 tasks sent to the cloud. You can close this computer.* | GitHub confirmed the tasks are on GitHub and nothing is left outside the cloud, but no cloud agent has claimed one yet. | You can close this computer, or wait a moment after pressing **Run now** to see one claimed. |
| *1 task in the cloud waits for your answer. You can close this computer.* | The task stands still until you answer. Nothing runs on this computer, so closing it stops nothing, but nothing goes on in the cloud either. | Press **Open** in the row under **Needs you** and answer on GitHub. |
| *2 tasks in the cloud, 1 waits for your answer. You can close this computer.* | One task goes on, the other stands still until you answer. | Answer it before you leave, or from your phone. |
| *1 task in the cloud, 1 still here.* | At least one task is in the cloud and at least one is still on this computer (paused or not sent). | Finish or pause the local task; it stops when you close this computer. |
| *…, 1 not taken yet.* | A task is on GitHub, but no cloud agent claimed it within 10 minutes (Claude) or 75 minutes (Antigravity, which checks once an hour). | Make sure the cloud schedule or automation is switched on, and press **Run now** in Claude if needed. |
| *…, 2 stopped.* | The label `pass-stop` is on a pull request, so no cloud agent works on these tasks. | See the row **The cloud agents are stopped** under **Needs you**. |
| *…, 1 on another computer.* | A task is in progress on another of your computers (not in the cloud and not on this computer). | Closing this computer does not stop it; check that other computer if needed. |
| *…, 1 finished.* | One cloud task has already finished while other tasks are still in the cloud. | Nothing urgent; bring it back when you return, or merge it from your phone if it is ready. |
| *…, 1 closed without a merge.* | A cloud task's pull request was closed on GitHub without being merged. | Open the pull request on GitHub to see why it was closed. |
| *2 tasks finished in the cloud.* | All sent tasks have finished on GitHub. | Press **Bring it back** and paste the words into your agent. |
| *No task in the cloud, 1 still here.* | GitHub was checked and nothing is out: a task stayed on this computer or could not be sent. | Do not count on the cloud. Look at **Needs you**, then finish or pause the task. |

### Place words on a task and on Home

| What you see | Where | What it means | What to do |
|---|---|---|---|
| *in the cloud · taken 19:44* | Task's grey words on the project page | A cloud agent claimed this task at that time. | Nothing to do; wait for a phone ring or check when you return. |
| *in the cloud · sent 19:44* | Task's grey words on the project page | Hung on GitHub at that time; waiting for a cloud agent to claim it. | Make sure your cloud schedule or automation is switched on (and press **Run now** in Claude). |
| *in the cloud · waits for your answer* (on **Home**: *waits for your answer*) | Task's grey words on the project page, and the task's row in the box **In the cloud** on **Home** (Pro) | A cloud agent asked you something, and the task stands still. | Press **Open** in the row under **Needs you** and answer on GitHub. |
| *in the cloud · not taken yet* | Task's grey words on the project page | On GitHub past 10 minutes (Claude) or 75 minutes (Antigravity) with no claim. | Check that the cloud schedule/automation is unpaused. |
| *in the cloud · stopped* (on **Home**: *stopped*) | Task's grey words on the project page, and the box **In the cloud** on **Home** (Pro) | `pass-stop` is on a pull request of this repository. | Take the label off when the agents should go on, then press **Run now**. |
| The box **In the cloud** with the task in it | **Home** (Pro), under **Who is working where** | The task is out. It stands there only, not again on the card of the agent on this computer; a press on that card still opens it. (If more than five are out, one behind *+N more* keeps its line *in the cloud* on the card.) | Open the project to see details, or press **Bring it back** when you return. |

### Needs you rows (Home and project page)

| What you see | Where | What it means | What to do |
|---|---|---|---|
| **T-004 waits for your answer** (*tea-timer · since 21:10*, button **Open #14**) | **Home** and project page, under **Needs you** | A cloud agent has a question. Its task stands still until you answer. | Press **Open #14** and reply with a comment that begins with `Answer:`. **Not now** puts it away for 1 day. |
| **2 tasks are in the cloud** (*tea-timer · since 19:44*, button **Bring it back**) | **Home**, under **Needs you** | Reminder based on what your agents reported. After a look at GitHub it says what GitHub showed, for example *2 tasks are in the cloud, 1 not taken yet*, *2 tasks finished in the cloud* or *No task in the cloud, 6 closed without a merge*. | Press **Bring it back** when you return. Press **Not now** to put it away for 3 days (it comes back early if the number of tasks changes). |
| **T-004 Price list was not sent** — *"No agent in the cloud can take it. It stays on this computer and stops when you close it."* | Project page, under **Needs you** (no action button, only **Not now** for 1 day) | Your agent could not send this task to the cloud. (In a project without a plan, it says *"One piece of work was not sent"*.) | Finish it before leaving, or leave it paused on this computer until you return. |
| **T-004 Price list was not taken** — *"It is on GitHub, but no agent in the cloud has begun it."* | Project page, under **Needs you** (only **Not now** for 1 day) | No claim after 10 minutes (Claude) or 75 minutes (Antigravity). | Check that Claude's scheduled task and Antigravity's automation are unpaused. |
| **The cloud agents are stopped** — *"The label pass-stop is on pull request #25. To let them go on, take it off on GitHub and press Run now."* | Project page and **Home** (button **Review…**), under **Needs you** (**Not now** for 1 day) | You, or somebody with access, put `pass-stop` on a pull request. One row for the whole project. A changed order or an open question still has its own row. | Take the label off on GitHub, then press **Run now**: taking a label off wakes nobody. |
| **T-004 Price list was not taken** — *"Its order was changed after it was sent, so nothing was built. Ask your agent to send it again."* | Project page and **Home** (*T-004 was not taken*, button **Review…**), under **Needs you** (**Not now** for 1 day) | The order file no longer matches what was sent, so the cloud agent stopped before it began. An `Answer:` does not help here. | Tell your agent on this computer: *"Send T-004 to the cloud again."* |
| **T-004 Price list was not checked** — *"No check came for 3 hours: press Run now for your cloud agent, or look yourself and merge."* | Project page and **Home** (*T-004 was not checked*, button **Review…**), under **Needs you** (**Not now** for 1 day) | The task is finished, but for 3 hours nothing happened on its pull request, so nobody checked it. | Nothing has to happen at once: the next scheduled start takes the check over, and the row goes when The Curator sees that. To be quicker, press **Run now** in Claude (or in Antigravity's automation), or read the change yourself and merge it. |
| **main was changed without a pull request** — *"Look at the change on GitHub before you go on."* | Project page, under **Needs you** (only **Not now** for 1 day) | A commit landed on `main` without a merged pull request (this also fires if you merged on a computer and pushed). | Open `main` on GitHub and check the commit before continuing. |

## Three ends for a task

When you leave, every open task ends in one of three places:

| Where it ends | What happened |
|---|---|
| **Finished** | Your agent wrapped it up and pushed it before you left. Nothing goes to the cloud. |
| **Paused here** | Stopped at a clean point and saved as a local commit on its branch on this computer only (nothing pushed to GitHub). Your agent's handoff says where it stands, and it continues here when you come back. |
| **Goes on in the cloud** | Hung on GitHub as a draft pull request on `task/T-NNN` with its order file `.curator/tickets/T-NNN.md` in its own commit and its lab label (`pass-claude` or `pass-antigravity`). A cloud agent claims it and builds it; then the other lab, or a fresh session of the same lab, checks it. |

## What fits the cloud

A task goes to the cloud **only** if all four of these hold:

1. It has **not begun yet** (or it is already finished and only needs its check).
2. It **needs nothing on this computer** — no simulator, no signed-in app, no local key, and no file outside git.
3. Everything it builds on is **already merged or pushed** to GitHub.
4. It **touches no file** of a paused task or of another cloud task. If its file list is unknown, it stays on this computer.

Keep on this computer: anything that needs private data, local keys, a simulator, a signed-in app, a real browser check, or merging to `main`.

## Who checks a task

No cloud agent checks its own work.

| Who works in your project | Who builds | Who checks |
|---|---|---|
| Claude and Antigravity | Claude | Antigravity |
| Claude and Antigravity | Antigravity | Claude |
| Only Claude | Claude | a fresh Claude session that did not build it |
| Only Antigravity | Antigravity | a later Antigravity run that did not build it |

**An example.** Only Claude works on `tea-timer`. One Claude session builds `T-004 Price list`, marks it finished and ends. A second Claude session starts, reads the change against the order, and writes on the pull request:

```
Checked: 3f2a… (the 40 characters of the commit it read)
Checker: claude hgfedcba
Read the price list against the order; the tax line and the empty list are right.
```

- **How it knows that it is another session.** Every session makes up a mark of 8 letters. The builder's mark stands in its claim, the checker's mark in the second line above. The bell compares the two. If they are the same, or if one is missing, the check does not count and your phone rings.
- **The checker repairs nothing.** What is wrong goes back to the builder's lab. The repair is a new commit, and it is checked again. When a task fails its third check, you are asked before it goes on.
- **When no check comes for 3 hours,** the next scheduled start takes it over: a round of Claude's (23:00, 03:00 and 06:00 in the kit) or the next hourly run of Antigravity. The pull request says so (*"Check taken over"*). This can mean that the same lab checks although you have both. If that check does not end either, your phone rings.
- **With only Claude, the label starts the second session.** In the trial it began within half a minute. If it does not come, the next round checks, or press **Run now**.

**You merge in every case.** A check by the same lab is a second look, not a second opinion: read those changes with more care.

## What rings your phone and how to answer

The bell workflow (`.github/workflows/ring.yml`) watches your pull requests and mentions your GitHub username so your phone rings in five situations:

1. **Ready to merge** — an agent that did not build it checked the newest commit, and GitHub agrees the pull request can be merged cleanly.
2. **A question** — the builder hit a decision, posted a short question (`Question (T-NNN): …`) with options `A` and `B` and its advice, and paused that pull request. You also get one when a task failed its third check.
3. **Stands still** — nothing was pushed to a task for 3 hours, or its check did not come at the second try. Claude's scheduled rounds (23:00, 03:00 and 06:00 in the kit) and Antigravity's hourly runs notice this, so it can ring later than 3 hours.
4. **Order does not match** — the task's order file `.curator/tickets/T-NNN.md` was changed after it was hung, so nothing was built. An answer does not help: ask your agent to send the task again.
5. **This check does not count** — the session that built the task also checked it, or the check does not say who did it. Answer with a comment that begins with `Answer:` (for example `Answer: Check again.`) and a fresh session checks. Or read the change yourself and merge it.

**Two apps can ring: GitHub's ring counts.** The GitHub app rings for exactly these five things, and each time it is your turn. The Claude app may ring as well, because a cloud agent of Claude's can send a notification by itself. The kit's text forbids it, but if it still comes: it does not mean that it is your turn, so look at GitHub's. You can switch the Claude app's ring off on your phone: **Settings › Notifications › Claude** on an iPhone, **Settings › Apps › Claude › Notifications** on Android. That also silences every other notification of the Claude app.

**How to answer from your phone:** open the pull request in the GitHub app and post a comment that **begins with `Answer:`** (for example: `Answer: Go with A.`). The bell sees your `Answer:` comment, removes `pass-me`, and adds `pass-answered` so the cloud agent can pick the task up again:

- **Claude** is woken by that label and goes on by itself. In the trial it was back at work after about half a minute. You press nothing.
- **Antigravity** looks once an hour, so it goes on at its next look. To be quicker, press **Run Now** in its automation.

Comments that do not begin with `Answer:` leave the labels unchanged.

**Do not merge while a question is open.** GitHub wakes Claude only on a pull request that is *ready for review*. So when Claude asks you something, it marks the pull request ready, although the task is not finished, and GitHub shows its green **Merge** button. Wait for *"Ready to merge"* on your phone. The Curator does not read such a pull request as finished.

**Only your own account counts.** GitHub marks each comment with who wrote it. The bell and The Curator take a question, a check and an answer only from the account that owns the repository. Your cloud agents write under that account too. A comment of anybody else, also of somebody you invited, rings nothing and changes nothing.

**You see it in The Curator too.** While a question is open, its task stands still. So The Curator shows one row under **Needs you**, on Home and on the project's page, and the corner dot of the menu bar icon lights:

1. At `tea-timer` you read **T-004 waits for your answer** (*tea-timer · since 21:10* on Home, *In the cloud, since 21:10.* on the project's page).
2. Press **Open #14**. The pull request opens in your browser, at the question itself when The Curator found the comment.
3. Reply there with a comment that begins with `Answer:`, for example `Answer: Go with A.`
4. Come back to The Curator. When it looks at GitHub again (you open the project's page or return to its window), the row is gone.

**The label `pass-me` is the question.** When it is gone from the pull request, the question is over and the row goes, whatever the comments say. So if you answered the agent in its own chat, or the question no longer matters, you can take `pass-me` off on GitHub by hand.

After **Open** the row turns quiet (*Opened 5 min ago, waiting for your answer.*) and the dot goes out. It wakes when a new question comes, or after 24 hours. **Not now** puts it away for one day; it stays in the number meanwhile. The Curator shows that there is a question, never its text: you read it on GitHub. It also shows the row when a task stands still or when a check does not count, because an `Answer:` lets both go on. An order that does not match is another row (*was not taken*): there no answer helps, the task must be sent again.

## You merge

Cloud agents **never merge** and **never push to `main`**. When your phone rings with *"Ready to merge"*, open the pull request on GitHub (on your phone or when you are back at this computer), read the summary and changes, and press **Merge** yourself.

## When you come back

1. **Open the project's page in The Curator** (or press **Bring it back** on the **Needs you** row on **Home**).
2. **Press Bring it back.** You see *"Copied. Paste it to Claude."* (or your agent's name).
3. **Paste the words into your agent and press Enter.** The message begins `Bring tea-timer back.`
4. **Read what your agent reports for each task:**
   - **Merged** — already merged on GitHub; your agent fetches it.
   - **Ready for your merge** — checked and waiting for you on GitHub.
   - **Built, waits for its check** — finished, but nobody has checked it yet. If you paused the schedule of the lab that checks, it will not come by itself: press **Run now**, or read the change yourself.
   - **Still running** — by default your agent lets it finish in the cloud. If you say *"take it now"*, your agent swaps the labels to `pass-here` and `pass-moved`; the cloud agent lets go the next time it saves to GitHub, and anything it could not add lands on a branch `left/T-NNN-k` which your agent brings in so nothing is lost.
   - **Stands still** — stopped or waiting for an answer.
5. **Continue paused work.** Your agent fetches the results, updates the plan, and brings paused tasks up to `main` so they can continue. If a paused task meets files that changed while you were away, your agent stops and asks you before overwriting anything. A paused task that is finished here ends like any other task on this computer; it goes to the cloud only if you say so.
6. **Pause the cloud schedules.** Go back to `claude.ai/code/routines` and **Antigravity › Remote Agents › Automations** and pause both so they do not keep waking up while you are back at this computer.

## Stop everything

To stop every cloud agent at once from your phone or browser:

1. Open any **open pull request** in your repository on GitHub (two taps in the GitHub app).
2. Add the label **`pass-stop`**.

Every cloud agent checks for `pass-stop` before doing anything and stops immediately without writing.

**Put `pass-stop` on a pull request, not on an issue.** The cloud agents and The Curator look only at open pull requests. The Curator then shows one row, **The cloud agents are stopped**.

**To let them go on,** take the label off and press **Run now**. Taking a label off wakes nobody.

When you have a moment, also pause Claude's scheduled task and Antigravity's hourly automation so they stop waking up.

## What is not possible

- **The Curator does not start, stop, or set up agents, and writes nothing to GitHub.** The buttons only copy words for your agent, and the check only reads GitHub.
- **Not for public repositories, and not yet for a repository of an organisation.** Personal private repositories only. In an organisation's repository the owner's name is the organisation's, so nobody's phone rings and nobody's `Answer:` counts. The Curator then says *"This repository belongs to an organisation, and that is not supported yet"* instead of a promise.
- **No text for Codex yet.** Only Claude and Antigravity have cloud prompts in the kit.
- **No new work is started while this computer is off** beyond the tasks named before you left.
- **Closing this computer without a word leaves everything here.** Nothing is hung and nothing runs in the cloud unless you ask your agent before you leave.
- **`main` is not locked on a free GitHub plan.** Only the agents' own texts forbid pushing to `main` or merging.
- **The order files stay on `main` after a merge** (`.curator/tickets/T-NNN.md` remains as the record).
- **A task number is never used twice.**

## Known limits of the line

- **"sent" is promised like "taken":** the line can say *"You can close this computer."* while no cloud agent has begun work yet.
- **A question is seen when The Curator looks at GitHub,** not the moment it is asked: when you open the project's page or come back to its window; with Pro on also when you open Home or come back to it. With Pro off, Home shows what was seen last, or what an agent reported. After a restart of The Curator the row comes back with the next look. Your phone rings at once in any case.
- **Local unpushed work is not looked at:** work finished on this computer but not pushed, and other unsent commits in the folder, are not checked by the line.
- **Claude signs what it writes on GitHub.** Under its comments and in the text of a pull request stands *"Generated by Claude Code"*, sometimes with a link to the session. The kit forbids it, but Claude's cloud adds it by itself. The repository is private, and the link opens only for you.
- **A merge made on a computer and pushed counts as "main was changed without a pull request".**
- **A project without a plan has no "still here" count from a plan.**

## What has not been tried with real agents

Say this plainly so you know where the edges are:

- **Not tried with real agents:** a real token with or without the new **Pull requests: Read-only** right; an overnight run with this computer closed; Claude's scheduled rounds; Antigravity alone; a check taken over after 3 hours; a third failed check; taking a running task back; Codex.
- **What was tried** on a private test repository, in the daytime, on 1 January 2027: both labs together and Claude alone, from sending a task to *"Ready to merge"*; several tasks at once; a question, the answer, and Claude going on by itself after it; a changed order; `pass-stop`; the two copied texts given to a real agent. The Curator's own screens were fed with GitHub's real answers of that day.

## If something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| *"Claude says … To check it, The Curator needs a GitHub token that may read pull requests: Setup › GitHub access."* | Your **Your code** token was made before v4.27.0 and lacks **Pull requests: Read-only**. | In **Setup › GitHub access**, press **Replace…** on that owner's **Your code** row, or add **Pull requests: Read-only** to the existing fine-grained token on GitHub and press **Update**. |
| Home's cloud row or *"sent"* disappeared after updating The Curator | An agent app was left open across the update and still runs the old My Curator server. | Quit and reopen every agent app, update skills in Setup, and update The Curator on all your computers. |
| A task shows *"not taken yet"* or *"was not taken"* | Claude's scheduled task or Antigravity's automation is still paused, Antigravity has not reached its hourly run (75-minute wait), or the label was set while nobody was switched on. | Unpause both schedules and press **Run now** in Claude. |
| *"This repository belongs to an organisation, and that is not supported yet …"* | The project's repository is owned by an organisation, not by your personal account. | Keep these tasks on this computer, or move the project to a private repository under your own account. |
| A finished task never rings *"Ready to merge"* | The check has not come yet (up to 3 hours, then the next scheduled start takes it over), the schedule of the lab that checks is paused, `ring.yml` is not on `main`, or phone `@mentions` are off. | Make sure every lab you use is unpaused, press **Run now** in Claude, `.github/workflows/ring.yml` is on `main`, and `@mentions` notifications are on in the GitHub app. |
| Your agent refuses to send tasks because `pass-` labels are missing | The one-time label command was not run on this repository. | Run the `gh label create` command in [the kit](the-pass/README.md), then try again. |
| *"main was changed without a pull request"* | Someone (or a local merge you pushed) added a commit directly to `main`. | Open `main` on GitHub and inspect the commit before continuing. |
| A paused task stops when you come back | Cloud work changed a file that your paused task also touched. | Your agent stops and asks rather than overwriting; tell it which changes to keep. |
