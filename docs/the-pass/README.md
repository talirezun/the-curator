# The pass — cloud kit

Plain files that let cloud agents (Claude, Antigravity, or both) build and check tasks on a private GitHub repository while you are away, and ring your phone through GitHub when a task is ready to merge or needs your answer.

**Nothing in The Curator writes these files into a project.** You or your agent put them in your repository and paste the prompt of each lab you use into Claude or Antigravity yourself.

**Private repository of a personal account only.** Do not use this kit on a public repository. A repository owned by an organisation is not supported yet: the bell calls the repository's owner by name and takes an `Answer:` only from that account, and an organisation is nobody's account.

## Files in this folder

| File | What it is for |
|---|---|
| `README.md` | This overview, one-time setup, label list, emergency stop, and what was tried |
| `ring.yml` | GitHub Actions workflow ("the bell") that pings you on ready PRs, questions, stalled tasks, and order mismatches, and handles `Answer:` replies |
| `desk.md` | Settings and prompt for Claude's scheduled task |
| `look.md` | Settings and prompt for Antigravity's hourly automation |
| `order-form.md` | The shape of a task order (`.curator/tickets/T-NNN.md`) and the exact commands to hang one task |

## Set up once (7 steps)

**One lab is enough.** Do steps 4 and 5 for Claude, steps 6 and 7 for Antigravity, or all four when both work in the project.

1. **Copy the bell into your repository.** Copy `docs/the-pass/ring.yml` to `.github/workflows/ring.yml` on `main` in `OWNER/REPO`, commit it, and push it.
2. **Create the labels.** Run the `gh label create` loop below once against `OWNER/REPO`.
3. **Check phone notifications.** In the GitHub app on your phone (or GitHub notification settings), make sure notifications for `@mentions` on `OWNER/REPO` are turned on.
4. **Create Claude's scheduled task.** Open `claude.ai/code/routines` → **New scheduled task**, apply the settings and paste the prompt from [desk.md](desk.md). Leave it **Paused** until you leave.
5. **Check Claude's extra usage is off.** In your Claude plan settings, confirm that paid extra usage beyond your subscription is turned **off**.
6. **Create Antigravity's hourly automation.** Open Antigravity › **Remote Agents** › **Automations** → **New**, apply the settings and paste the prompt from [look.md](look.md). Hang one small test task, switch the automation **on** (**Run Now** is grey while it is paused), press **Run Now** once while watching so you can save its grants, then **pause** it until you leave.
7. **Check Antigravity's extra usage is off.** In your Antigravity / Google AI plan settings, confirm that paid extra usage beyond your subscription is turned **off**.

**The Curator's look at GitHub.** For its page to say *You can close this computer*, the **Your code** token needs **Contents: Read-only** and **Pull requests: Read-only** (Setup › GitHub access). Step by step: [Take it to the cloud, bring it back](../user-guide-cloud.md).

## How a task moves

- Each task `T-NNN` is a branch `task/T-NNN` and a **draft pull request** titled `T-NNN <title>`. There are no GitHub issues as task pages.
- The task's order is `.curator/tickets/T-NNN.md`, brought by the branch's first commit that is not on `main` (or, for a task already begun on your computer, by one commit of its own added later). That commit holds `.curator/tickets/T-NNN.md` alone, and no later commit may change it. After a merge, the file stays on `main` as the record.
- Only pull requests from a `task/T-NNN` branch of `OWNER/REPO` itself (never from a fork) are touched.
- For building, whoever hangs a task starts the agent by hand (**Run now**). Claude's desk has one GitHub event trigger on `labeled`, for two labels: a check is asked for (`pass-check-claude`), and you answered (`pass-answered`). It starts only on a pull request that is ready, never on a draft. Antigravity has none: it looks once an hour. Lost GitHub events happen (2 of 3 arrived in the rehearsal); the scheduled rounds are the safety net.
- There is no automatic chain from one task to the next. Cloud agents work only on the tasks hung before you left.

## What "ready" means

GitHub knows two kinds of an open pull request: a **draft** and one that is **ready for review**.

| GitHub shows | Labels | It means |
|---|---|---|
| draft | | waits for an agent, or one builds it |
| ready | `pass-me` or `pass-answered` | **not finished**: a question waits for you, or you answered and the builder is about to go on |
| ready | `pass-check-<lab>`, or no such label while somebody checks | finished, waits for its check or is being checked |
| ready | `pass-changes` | not passed: the builder repairs it |
| ready | `pass-checked` | checked: you can merge when the bell says *Ready to merge* |

GitHub's own **Merge** button is there on every ready pull request, also while a question is open. Merge only after the bell said *Ready to merge*. Antigravity leaves its question on a draft: no label wakes it, so it needs no ready pull request.

## Who checks

- **The other lab, when it works in the project.** Claude checks what Antigravity built, and the other way round.
- **Otherwise a fresh session of the same lab** that did not build the task. The account and the lab may be the same; the session may not.
- **Written down once:** the order's line `Check:` names the lab. When it is finished, the builder marks the pull request ready, looks that GitHub shows it ready, adds that lab's `pass-check-` label as its last act, and ends. In the other order nobody is woken: a label on a draft starts no check.
- **How a session knows:** each one makes up a mark of 8 letters. It stands in its claim (`claim T-NNN k claude abcdefgh`) and in its check (second line `Checker: claude hgfedcba`). A session that finds its own mark, or its own work in the same conversation, does not check. The bell compares the two and does not count a check by the builder, or one that does not say who checked; it calls you.
- **Who checks repairs nothing.** What is wrong goes back to the builder's lab with `pass-changes`; the repair is a new commit and needs a new check. After the third check that fails, you are asked.
- **A check that does not come:** after 3 hours the next scheduled round (Claude) or hourly look (Antigravity) of any lab takes it over, once, and says so on the pull request. If that does not end either, you are called.
- **You merge**, in every case.

## Labels

Every label begins with `pass-`, so any other labels in `OWNER/REPO` are never touched.

| Label | Colour | On | Meaning |
|---|---|---|---|
| `pass-claude` | `1d76db` | pull request | Claude builds this task |
| `pass-antigravity` | `0e8a16` | pull request | Antigravity builds this task |
| `pass-codex` | `10a37f` | pull request | Codex builds this task *(no text for Codex yet, not tried)* |
| `pass-here` | `5b6770` | pull request | the owner's computer works on it; no cloud agent takes it |
| `pass-moved` | `f9d0c4` | pull request | the last holder gave it up unfinished; the next takes a new numbered claim |
| `pass-me` | `d93f0b` | pull request | the owner's turn; the bell names the owner |
| `pass-answered` | `fbca04` | pull request | the owner answered with `Answer:`; the builder goes on (this label wakes Claude's desk; Antigravity sees it at its next look) |
| `pass-check-claude` | `5319e7` | pull request | finished; a Claude session that did not build it tastes it (this label wakes Claude's desk) |
| `pass-check-antigravity` | `006b75` | pull request | finished; Antigravity tastes it at its next look, in a run that did not build it |
| `pass-check-codex` | `0b7a5e` | pull request | finished; Codex tastes it *(no text for Codex yet, not tried)* |
| `pass-checked` | `0e8a16` | pull request | tasted and passed; the bell then proves it and rings |
| `pass-changes` | `e99695` | pull request | not passed, or clashes; back to the builder |
| `pass-stop` | `b60205` | any open pull request | STOP for the whole repository: every agent ends at once while an open pull request carries it |

Create them once (existing labels are left as they are):

```bash
for l in \
  "pass-claude:1d76db" "pass-antigravity:0e8a16" "pass-codex:10a37f" \
  "pass-here:5b6770" "pass-moved:f9d0c4" "pass-me:d93f0b" "pass-answered:fbca04" \
  "pass-check-claude:5319e7" "pass-check-antigravity:006b75" "pass-check-codex:0b7a5e" \
  "pass-checked:0e8a16" "pass-changes:e99695" "pass-stop:b60205"; do
  gh label create "${l%%:*}" --color "${l##*:}" -R OWNER/REPO 2>/dev/null || true
done
```

## How to stop everything at once

Add the label `pass-stop` to **any open pull request** in `OWNER/REPO` (two taps in the GitHub app on your phone), not to an issue. Every cloud agent checks for `pass-stop` before doing anything and ends immediately without writing. The Curator shows one row, *The cloud agents are stopped*.

To let them go on, take the label off and press **Run now**: taking a label off wakes nobody.

To stop scheduled wakes altogether, pause Claude's scheduled task (`claude.ai/code/routines`) and Antigravity's automation (`Remote Agents › Automations`).

## What was tried and what was not

**Tried** *(with real agents of both labs on a private test repository)*:
- claiming a task with two starts racing on `claim/T-NNN-k`
- checking ("tasting") a pull request by the other lab
- the bell workflow ringing on ready and turn events
- replying with `Answer:`: Claude goes on by itself, without a press
- one lab alone: a fresh Claude session checks what another one built, and the bell compares the two marks
- a check label set by Claude's own session wakes a fresh one, when the pull request is ready
- the pull request as the task's page, a changed order, `pass-stop`, several tasks at once
- handing a half-done task over to the cloud and bringing it back

**Not tried**:
- Antigravity alone
- a third failed check, and a check taken over after 3 hours
- scheduled rounds
- a closed computer overnight
- Codex
