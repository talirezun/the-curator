# Order form (`.curator/tickets/T-NNN.md`)

One file per task, committed on its own branch `task/T-NNN`. Never use a task number twice.

`Lab:` is `claude` or `antigravity` (Codex has no text yet). `Check:` is the lab that checks: the other of the two when it works in this project, otherwise the same one again (then a fresh session checks, never the one that built it). Never name a lab that does not work in the project. The pull request text is the six report lines and nothing above them.

- For a new task: `.curator/tickets/T-NNN.md` is brought by the branch's **first commit** that is not on `main`.
- For a task already begun on your computer: add `.curator/tickets/T-NNN.md` in **one commit of its own** on `task/T-NNN`.
- In both cases, that commit holds `.curator/tickets/T-NNN.md` **alone**, and no later commit on the branch changes it. After a merge, the file stays on `main` as the record.

## Shape of `.curator/tickets/T-NNN.md`

```markdown
# T-NNN <title>

Lab: claude
Check: antigravity
Files: path/to/file-1, path/to/file-2

## Goal
One short paragraph describing what to build and why.

## Done when
- Concrete check 1
- Concrete check 2

## Context
Everything the cloud agent needs to know. It cannot see your computer or your Curator folder.

## Report
Task: T-NNN <title>
Done: none yet
Decided: none yet
Learned: none yet
Left: everything in Goal
Question: none
```

## Hang one task (exact commands)

Run these from a clean checkout of `OWNER/REPO` with `main` up to date. Replace `T-NNN`, `<title>`, and the lab label (`pass-claude` or `pass-antigravity`). **The lab label goes on last**, after the draft pull request is open.

```bash
# 1. New branch from main
git checkout -b task/T-NNN main

# 2. Create .curator/tickets/T-NNN.md (filled in with the shape above)
mkdir -p .curator/tickets
# ... write .curator/tickets/T-NNN.md ...

# 3. Commit the order file ALONE
git add .curator/tickets/T-NNN.md
git commit -m "T-NNN: order"

# 4. Push the branch
git push -u origin task/T-NNN

# 5. Open a draft pull request with the six report lines (no "Closes #" line)
PR_URL=$(gh pr create --repo OWNER/REPO \
  --draft \
  --base main \
  --head task/T-NNN \
  --title "T-NNN <title>" \
  --body "$(cat <<'EOF'
Task: T-NNN <title>
Done: none yet
Decided: none yet
Learned: none yet
Left: everything in Goal
Question: none
EOF
)")

# 6. Add the lab label LAST
gh pr edit "$PR_URL" --repo OWNER/REPO --add-label pass-claude
```

For a task already begun on your computer: commit your work in progress on `task/T-NNN`, add `.curator/tickets/T-NNN.md` in its own commit holding that file alone, push, open (or update) the draft pull request with the six report lines, remove `pass-here` if it is set, and add the lab label last.

For a task finished on your computer that only needs its check: add the order in its own commit as above and push, open the pull request **ready** (leave out `--draft`) and write what was done into the six lines. Then one after the other:

```bash
# 1. The lab label (that lab repairs it if it is sent back)
gh pr edit "$PR_URL" --repo OWNER/REPO --add-label pass-claude
# 2. Ready? A draft wakes nobody. This must print false; if not: gh pr ready "$PR_URL", and look again
gh pr view "$PR_URL" --json isDraft --jq .isDraft
# 3. The LAST act: the check label of the order's `Check:` line
gh pr edit "$PR_URL" --repo OWNER/REPO --add-label pass-check-antigravity
```

It needs no claim.

An agent on your computer cannot start the builder in the cloud. It tells you the page and the button:

- **Claude:** `claude.ai/code/routines` → the task **Pass desk REPO** → switch it on, then **Run now**.
- **Antigravity:** **Remote Agents › Automations** → **Pass look REPO** → switch it on, then **Run Now** (grey while it is paused). Without the press it looks once an hour.
