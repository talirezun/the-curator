# One project, several AI agents

This guide is for you if you pay for more than one AI plan (the Claude app, Claude Code, Codex, Antigravity, OpenCode and so on), work on more than one computer, or build something together with another person.

**What it is good for.** Each AI app normally knows only its own conversations. When you change the app, the computer or the plan, you start again. The Curator keeps the state of your project in one place that all of them can read. One agent stops, another reads what it left and goes on. You can let one agent plan, a second one build and a third one review.

You do not need to be a programmer. Two words you will meet everywhere:

- An **agent harness** is the app an AI agent runs in: the Claude app, Claude Code, Codex, Antigravity, OpenCode.
- A **project** is the notebook your agents share: they read it when they start and write in it before they stop. In the app it is under **Agents' brain**.

## Where to start

| Your situation | Go to |
|---|---|
| I want to try it now, with two agents | [Quick start](#quick-start) |
| Start a new project by talking to my agent | [Just talk](user-guide.md#5j-just-talk-start-a-new-project-by-saying-it) |
| Several agent harnesses on **one computer** | [Situation 1](#situation-1-several-agent-harnesses-on-one-computer) |
| I work on **two or three computers** | [Situation 2](#situation-2-one-person-two-or-three-computers) |
| **Several people** on one project | [Situation 3](#situation-3-several-people-a-team-project) |
| My AI plan reached its limit | [What to do](#when-a-plan-reaches-its-limit) |
| What do I say to my agent? | [Words to copy](#what-to-say-to-your-agent) |
| Who pays, and whose plan is used? | [Whose AI plan does the work](#whose-ai-plan-does-the-work) |
| Something on the screen looks wrong | [When something is wrong](#when-something-is-wrong) |

The situations build on each other. Start with the first one, also when you want all three.

---

## Quick start

Two agents, one project, one computer. You need The Curator ([install](install.md)) and two agent harnesses. An API key is **not** needed for this: choose **I only use agents** in Setup.

1. **Make a project.** Open **Agents' brain**, press **+ New project** and give it a name. A project lives in a **domain** (a subject with its own wiki). If you have none yet, make one first in **Your brain**.
2. **Connect the first agent harness.** Open **Setup** (bottom left); in the **Agents** block press your agent harness. Press **Connect…**, read what will change, press **Connect**. The Claude app must be fully quit first. Every change has an **Undo**.
3. **Choose the project's folder**, the one your agents work in. Setup adds a short text to the instruction file there, so that each agent knows about the project.
4. **Restart the agent harness**, open it in the project's folder and say the word below. (The Claude app's chat has no folder: press **Continue…** on the project's page and paste what it copies.)
   ```text
   continue
   ```
   It reads the project. The project's page then shows it as **Can continue**.
5. Work a little, then say:
   ```text
   Save the state of this project to The Curator: what is done, what is left, and what to watch for.
   ```
6. **Connect the second agent harness** the same way, open it in the same folder and say `continue`. It should tell you what the first one did.

If step 6 works, everything works. If not, look at [When something is wrong](#when-something-is-wrong). Every detail of connecting (operating systems, instruction files, skills, removing) is in one place: [Connect an agent harness](user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do).

---

## The five things in a project

| | What it is | Who writes it |
|---|---|---|
| **Brief** | What the project is and how you want your agents to work. Short, and rarely changed | You, or an agent when you ask for it |
| **Foundations** | The reference documents, word for word: architecture, decisions, conventions | You, or an agent when you ask for it |
| **Handoff** | Where the work stands now: done, next, watch out. Each save replaces the last one of that agent | Each agent, its own |
| **Tasks** | The plan: who does what, and how far it is. Only when you [let one agent plan](#let-one-agent-plan-orchestrate) | Only the agent that plans |
| **Save history** | One line for every save | The Curator |

**Every file has one writer.** Each agent on each computer saves into its own place, so two agents never write over each other's handoff. An agent that starts reads the brief, the foundations you marked **Always read**, and the newest handoff.

**A handoff is a note, not an order.** Your brief tells agents how to work. A handoff is what another agent says, and the next one should check it. More: [working state](user-guide.md#13b-working-state--carrying-context-between-sessions), [how to write a brief](user-guide.md#writing-a-standing-brief).

**The Curator keeps the notes apart, not your files.** Two agents that edit the same folder at the same time can overwrite each other's code or texts. Let them take turns, or ask each to work in its own copy of the folder (programmers: its own git branch and worktree).

---

## Situation 1: several agent harnesses on one computer

```mermaid
flowchart LR
    A["Claude Code<br/>plans and reviews"] <--> P[("Your project<br/>in The Curator<br/>brief · handoffs · Tasks")]
    B["Codex<br/>builds"] <--> P
    C["Antigravity<br/>reviews"] <--> P
    P --> H["Home<br/>who is working where"]
```

### Two ways to work

| | Take turns | One agent plans |
|---|---|---|
| **Good for** | One thing at a time; changing the agent when you like | Several things at once |
| **What an agent opens** | The newest handoff, whoever saved it | Its own tasks, each with the latest handoff of that task |
| **Setup** | Nothing more: the Quick start is enough | Two steps, below |

Start by taking turns. Turn planning on when you notice that you are the one who carries the plan from agent to agent.

### Let one agent plan (orchestrate)

The agent that plans is called the **orchestrator**. It writes the tasks, gives each one to an agent and reviews the results. Planning is offered once two or more agents have saved on the project, at least one of them on a computer. Claude and ChatGPT on your phone or the web can build but cannot plan (see [Orchestrate it](user-guide-phone.md#8-orchestrate-it-from-a-plan-to-work)). An agent you set to [Not used in this project](user-guide.md#not-used-in-this-project) is not offered as a builder.

1. On the project's page press **Setup for this project**, then **Orchestrate this project**. You first see three pictures of your situation: several agents on **this computer**, on **several computers**, or in a **team**. Pick yours; only the steps it needs follow.
2. **Who plans:** pick one agent. Press **Continue**.
3. **Who builds:** all the others are ticked. Untick one to leave it out. Press **Orchestrate ‹project›**.
4. Press **Continue…**, then **Copy for** the planning agent, and paste it there. Tell it what you want to reach. It writes the first tasks.
5. Say `continue` in each of the others. Each one finds its own tasks.

**Undo** on that screen takes it back. Later, the same line has **Change who plans** and **Turn it off**. Turning it off keeps every file.

The Curator cannot start or interrupt an agent. An agent looks at the tasks when a session starts, after a finished step, and when you say `continue`.

### What you see

While one agent plans, the project has a section **Who builds what** (with Pro on it is the tab **Tasks and handoffs**), under what **Needs you**: one picture of the goal and the agents.

- **You alone:** the goal box with one part of a bar per task (press a part to open it), and a box for each agent with the task it is on and what comes after.
- **Several people, or more than 12 tasks:** one row per person (alone: per agent), one column per state, and four large numbers. Other people's rows say from when their facts are: *as of 14 min ago*.

How to find your way:

| You press | You get |
|---|---|
| A task, anywhere | Its pop-up: its state, its latest handoff and its way so far. **‹** and **›** go to the next task of the list |
| The goal, or the **Plan** tile | The goal and the decisions. **Read the whole plan** opens all of the plan, to read |
| A person | Everything of theirs; the others fold to one line. Press again, or **Show all**, to let go |
| A number, such as **14 Merged** | Those tasks; the finished ones by day |
| **Find a task** | Type a number (*17*) or words of the title. Esc clears it |
| A handoff in **All handoffs ›** | That handoff. Its pop-up can also show the tasks at that time |
| **Earlier ›** (from the second plan on) | The page as an earlier plan had it, plan by plan. Nothing can be answered there. **Back to now** returns |

Amber always means **you**. With the keyboard, Tab goes from row to row and the arrow keys from task to task.

**What Earlier can show.** The app keeps the state of every plan from the first plan saved with version 4.20 on. Before that there is no board, and the page says so. Another person's work is shown as the plan of that time said it. The goal is kept with every plan too (its first 600 characters). Where another person plans, your computer has no earlier boards.

**Home** shows what needs you. With [Pro](user-guide.md#7c-simple-and-pro) on, [All projects](user-guide.md#all-projects-every-project-at-once) shows every task of every project on a line from Planned to Merged.

| State | What it means |
|---|---|
| **To do** | Not started. *after T-004* means that it waits for another task |
| **In progress** | The agent is on it |
| **In review** | The work is there and another agent checks it. Under **Needs you** when it waits for **your** merge; the task says why. Work its agent has finished says *Finished · waits for its merge* or *… for the review by ‹name›* |
| **Blocked** | Only you can go on: an agent asks you something. It stands under **Needs you** with a button that copies a reply |
| **Merged** | Done: the change is part of the project |
| **Done** *(v4.22.0)* | The agent says it finished, and nothing waits for a merge or a review. The agent that planned it sees the result in one line |
| **Canceled** | Stopped on purpose |

A **pull request** is a finished change that waits on GitHub. To **merge** it means to add it to the project. Five rules worth knowing:

- **You decide the important things.** The orchestrator is told to merge ordinary changes after an agent of **another AI company** has reviewed them. Anything that touches money, security or your data waits for you. These are instructions to the agent, not a lock.
- **States come from the agents, with one exception: a merge.** While a task is in review and names a pull request, The Curator asks GitHub whether it was merged: when you open the project's page and when you come back to the window, never in the background. It only reads. Merged, the task leaves **Needs you** and shows **Merged on GitHub** with the real merge time GitHub reported (also shown on **All projects** and on a finished plan's *last merge* line, rather than when the plan file was last saved). It says nothing about whether the change is already on your website or in your app.
- **What the app needs for that.** The project's folder on this computer (or the GitHub repository its foundations come from) and a token for that repository's owner in [Setup › GitHub access](user-guide.md#github-access), under **Your code**. Without them the page says that it cannot see the repository and gives you a text to paste after the merge, and the task's pop-up leads to Setup › GitHub access; it never guesses.
- **Asked to review is not reviewed** *(v4.20.0)*. A task in review says what the app knows: *Codex is asked to review* until the reviewer reports, then *Codex approved it* or *Codex asks for changes*. The reviewer names the builder's report it read; when the builder reports again after it, the task says *Codex reviewed an earlier state*, and the review must be done again before a merge. Only the agent the plan names as reviewer counts, never the one who built it.
- **You can read the whole plan from the Plan tile.** Every agent gets the plan when it starts, and the **Plan** tile under **What they know at the start** shows it. Where another person plans, you see their goal, decisions and tasks; the rest of their plan stays on their computer.
- **The app never edits the plan.** After a merge the agent that plans updates it at its next `continue`; it is told what the app saw on GitHub. To change a task, tell the agent that plans. A report on a task that belongs to another agent does not move it.

### An example day

*The project is a website for an exhibition. You have three plans.*

| When | What you do | What happens |
|---|---|---|
| 9:00 | In Claude Code: `continue. I want the opening page and the ticket form finished this week.` | It writes four tasks. T-001 goes to Codex, T-002 to Antigravity. T-001 gets Antigravity as its reviewer |
| 9:10 | In Codex: `continue` | It opens T-001, builds it and reports *In progress*, then *In review* |
| 9:15 | In Antigravity: `continue` | It works on T-002 in its own copy of the folder |
| 11:00 | You look at **Home** | T-002 says **Needs you**: "Which currency on the ticket form?" You press **Copy a reply for Claude Code**, paste it into Claude Code and write your answer at the end |
| 13:00 | In Antigravity: `continue` | It reviews what Codex built |
| 15:00 | In Claude Code: `continue` | It reads the reports, merges T-001 and gives out T-003. That one handles payments, so when it is finished it will wait for **your** merge |

<a id="continue-pick-up-where-an-agent-stopped"></a>
### Continue: pick up where an agent stopped

On a project's page press **Continue…** (also on Pro's Home beside each project, and at the foot of a handoff).

![Continue: what should happen, and with whom](images/curator-continue.png)

1. **What should happen?** *Go on where ‹agent› stopped*, *Check the last work, change nothing*, or *Something else…* (one sentence of yours).
2. **With whom?** An agent on this computer.
3. Press **Copy for ‹agent›**, paste it into a new chat in the project's folder and press Enter. The Curator never sends anything and never starts an agent.

The words tell the agent which project, whose handoff and how old; that the last agent may have stopped without warning; after another computer, to get the newest files first; and to save after each finished step.

| Three situations | What you do |
|---|---|
| A plan's limit is reached at 3 pm | **Go on where … stopped**, choose another agent |
| You want another company's model to check the work | **Check the last work, change nothing** |
| You carry on at the other computer | Back up there, then here **Back up now** first if it says *‹computer› saved something newer* |

"‹agent› is at work here now" is allowed, but two agents writing in one folder can overwrite each other.

*The Curator has no fresh answer from GitHub, so it does not know whether another computer saved a newer handoff.* Nothing is wrong with the text you copy. If you worked on another computer, press **Back up now** first.

### When a plan reaches its limit

**Before it happens** (the agent still answers), say:

```text
I am close to the limit of this plan. Save the state to The Curator now, and again after every finished step.
```

**When it has happened,** the last handoff that was saved is what the next agent gets. What came after it is not lost if it is in your files; it is only not described. So tell the next agent to look:

| You work by | Do this |
|---|---|
| Taking turns | Open another agent harness in the same folder and say: `continue. The last agent stopped without warning. Compare its handoff with the files and the last commits before you go on.` |
| Tasks, and a **builder** stopped | Tell the agent that plans: `Codex reached its limit. Give T-004 to OpenCode.` Then say `continue` in OpenCode. It starts from the latest handoff of T-004 |
| Tasks, and the agent that **plans** stopped | **Setup for this project › Orchestrate this project › Change who plans**. Pick another agent and finish the two steps. It starts from the existing plan, not from an empty one |

When the plan is available again, open the first agent and say `continue`.

---

## Situation 2: one person, two or three computers

<a id="what-travels"></a>
### What travels between your computers

Three routes, and they never mix. Most problems with two computers come from expecting one route to carry what another one carries.

```mermaid
flowchart LR
    subgraph A["COMPUTER A"]
        A1["Knowledge folder<br/>projects · wiki · conversations"]
        A2["Project folder<br/>your files · instruction file"]
        A3["Connections · skills<br/>API keys · GitHub tokens"]
    end
    subgraph GH["GITHUB"]
        K["① Backup<br/>your private repository"]
        C["② the project's<br/>own repository"]
    end
    subgraph B["COMPUTER B"]
        B1["Knowledge folder"]
        B2["Project folder"]
        B3["③ set up again here"]
    end
    A1 <-->|"Back up now"| K
    K <-->|"Back up now"| B1
    A2 <-->|"git push, git pull"| C
    C <-->|"git pull, git push"| B2
    A3 -.-|"nothing travels"| B3
```

| What | Route | What you do |
|---|---|---|
| Brief, foundations, handoffs, save history, who plans | ① **Backup** | **Back up now** after the last save, and on the other computer before you start |
| Wiki pages, conversations, your computers' names | ① **Backup** | The same press |
| Your files, `CLAUDE.md` or `AGENTS.md`, `.curator-project` | ② **The project's own git** | Commit and push here, `git pull` there. Or ask your agent to do it |
| The connection and skills of each agent harness, the project's folder, API keys, GitHub tokens, settings | ③ **This computer only** | Once on each computer, in Setup |
| Your original files (PDFs and texts you added) | **Never sent** | Copy them yourself if you need them elsewhere |

**The fast lane** is an option beside Backup. It brings **handoffs and Tasks** to your other computers within about 2 minutes, while The Curator is open on both. It carries nothing else. For both, Backup must be connected. One thing to remember: **turning planning on, or changing who plans, travels by Backup**, so press **Back up now** on both computers after that. Everything about the fast lane: [Keep your computers in step](user-guide.md#the-fast-lane-keep-your-computers-in-step-v4180).

On the screen each thing names its route: *via Backup · 4 days ago*, *kept in step · 2 min ago*, *from the project's repository*, *this computer only*. This computer is live; another computer is shown as of the last time something arrived from it.

**Git in two lines.** To *commit and push* means to save a version of the project's files and send it to GitHub; *git pull* brings the newest version here. You need not type it. Tell your agent: `Commit and push the files of this project`, or `Get the newest version of this project with git pull`.

### Set up the second computer

1. **On the first computer:** connect [Backup](sync.md) (you need a free GitHub account) and press **Back up now**. Commit and push the project's folder.
2. **On the second computer:** install The Curator. Setup asks **Already using The Curator on another computer?** Say yes. It opens **Add this computer**.
3. **Backup:** enter the same GitHub repository. Setup starts from GitHub's copy. Then it asks **Keep your computers in step automatically?** Press **Keep them in step** if you want the fast lane.
4. **Agent harness:** connect each one here. Connections never travel.
5. **Project folders:** get the project's folder with git, then pick it. Press **Done**.
6. **Back on the first computer:** Home has **Keep computers in step…** while the fast lane is off there. It must be on at both ends.

On a Windows PC the steps are the same. The fast lane has not been run on Windows or Linux yet; Backup works there.

<a id="a-day-with-two-computers"></a>
### A day with two computers

| | Fast lane on, The Curator open on both | Backup only |
|---|---|---|
| **Before you start** | `git pull` in the project's folder | **Back up now**, then `git pull` |
| **While you work** | The agent saves. The handoff is on the other computer in about 2 minutes | The agent saves. The handoff stays here |
| **When you stop** | Commit and push your files | **Back up now** after the last save. Commit and push |
| **On the other computer** | `git pull`, then say `continue` | **Back up now**, `git pull`, then say `continue` |

*Example.* In the morning, Claude Code plans on the Mac at your desk and gives T-005 to OpenCode on the laptop. The fast lane brings the task there. On the train you say `continue` in OpenCode: it builds, saves and pushes. At home, Claude Code reads the report from the laptop and reviews the work.

With the fast lane on you still need **Back up now** for wiki pages, the brief and the foundations.

**Away from both computers?** With **Claude & ChatGPT** (v4.21.0) you can ask Claude or ChatGPT on your phone *"Where did we leave the website project?"*: it reads the brief and the latest handoff as of your last backup. From v4.25.0, when you switch **May save** on for **Claude** or **ChatGPT**, that app can also leave a note there, and **Back up now** brings it home ([how](user-guide-phone.md#saving-from-your-phone)). Set it up once: [Claude & ChatGPT](user-guide.md#15c-your-brain-on-your-phone-claude--chatgpt).

### What can go wrong here

| What you did | What you see | What to do |
|---|---|---|
| No **Back up now** on A after the last save | On B the agent opens an older handoff. B cannot know that a newer one exists | **Back up now** on A, then on B |
| No **Back up now** on B before you started | On B, on the project's page: *1 newer handoff waiting on GitHub* | **Back up now** on B, then say `continue` |
| The instruction file was never committed on A | On A: *not committed yet · your other computers won't get it* | Commit and push it on A, `git pull` on B |
| No `git pull` on B | *older here · update it with git pull* | Run `git pull` in the project's folder |
| You expect Backup to bring `CLAUDE.md` | It never will. It travels with the project's own git | The same as above |
| The agent harness was never connected on B | **Needs you**, with **Fix in Setup** | Press it |

---

## Situation 3: several people, a Team project

*New in v4.19.0. For people who trust each other. Read [What has been tested](#what-has-been-tested-and-what-has-not) before you rely on it.*

A **Team project** is one list of tasks for several people. Each person keeps their own copy of the project, their own agents and their own AI plans. The person who starts it **owns** it, and their agent plans the tasks.

```mermaid
flowchart LR
    A["Ana<br/>her copy · her agents<br/>her AI plans"] <-->|"tasks · short handoffs<br/>names"| G[("A private repository<br/>of the team on GitHub")]
    G <-->|"tasks · short handoffs<br/>names"| B["Ben<br/>his copy · his agents<br/>his AI plans"]
    A -.- PA["Ana's brief, full handoffs,<br/>pages and keys stay with her"]
    B -.- PB["Ben's brief, full handoffs,<br/>pages and keys stay with him"]
```

<a id="who-sees-what"></a>
### What the team sees, and never sees

| The team sees | Stays with you |
|---|---|
| The project's goal, decisions and tasks: who does each one, its note, its pull request and how far it is. When your agent reviews a task: the result, the time and the commit | Your **brief** |
| A **short handoff** for each task, written by your agent. You can switch it off | Your **full handoffs** and save history |
| Your name, your GitHub account, your agents, your computers' names, when each agent last saved, and the app's version | Your wiki **pages** and **conversations** |
| | Your keys and tokens |

**Read it yourself:** **Setup for this project › Work with other people › Everything that was sent › Read it…** shows every text, word for word.

Your files are not part of this. The team shares them as it does today, for example in the project's own repository on GitHub.

### Only for people you trust

> **Everyone with access to the team's repository can read everything in it, and could change other people's parts with other tools.** The Curator cannot prevent that. It does notice: GitHub names the account that really sent each change, and your agents use a person's part only when that person sent it. If somebody else changed it, the change is kept away from your agents and you are asked: **Use this change** or **Keep ignoring it**.

**What Accept protects.** A task from another person does nothing until you have read it and pressed **Accept**. Your agent then gets exactly the text that you saw: title, note and goal, and for a review also the pull request. If one of them changes, you are asked again.

**What Accept does not protect.**

- The project's decisions and the titles of other tasks reach your agent without a press. They are marked as information from another person, not as instructions.
- What your agent writes for the team goes out without you reading it first. The Curator replaces folder paths and computer names inside these texts, and holds back what looks like a password or key. Nothing else. You can switch the short handoffs off (**Don't send**); the state of a task, its note, its pull request and the result of a review are still sent. What your agent notes about a review stays with you, unless it writes it into the short handoff.
- Accept is a rule inside The Curator. An agent that may change any file on your computer could also change The Curator's files. Give that permission only to agents you trust.
- Whoever can write to the repository can join by themselves. Look at the list of people now and then.

### Start a Team project (the owner)

At least one of your agents must have saved on the project before.

1. **Setup for this project › Work with other people.**
2. **Who do you want to work with?** Choose **People you already share with** (a [Shared Brain](user-guide.md#15b-shared-brain) you have) or **New people**.
3. For new people there are three steps:
   - **Place on GitHub.** Press **Create a repository on GitHub**, make it private, paste its address. Best is a free GitHub **organization**: there, a GitHub token can open only this one repository. In a personal account, the other people can only use GitHub's older kind of token, which opens **all** their repositories. Then they should give it an end date.
   - **GitHub token.** Press **Create the token on GitHub**: the form is filled in, you pick the repository there. Paste the token, then **Check and continue**. What it may do: [Setup › GitHub access](user-guide.md#github-access).
   - **What you share.** Read the list, then press **Start the Team project**.
4. **Give each person access on GitHub**: **Invite people on GitHub** (organization; also give them the role **Write** in the repository's settings) or **Add people on GitHub** (personal account). Ask for their GitHub username first.
5. **Copy the invitation** and send it. It contains no password.

> **A team inside a bigger organization:** look at the organization's **Settings › Member privileges › Base permissions** on GitHub. With **Write** or **Admin** there, every member of the organization can write to the project, also people you did not mean. Set it to **Read** or **No permission**, and give Write only to your people.

### Join a Team project (everybody else)

1. Accept GitHub's invitation. It comes by email.
2. In The Curator, open **Setup › Join a Team project** (or **Join…** on the page Team's brain) and paste the invite code.
3. **Create the token on GitHub**, paste it, **Check and continue**.
4. Check your name and what you share, then press **Join the project**.

Joining starts no work. If GitHub does not let you in yet, the screen says what to do, and **Copy a message to ask for access** writes the message for you.

### A task, from offer to done

<img src="images/curator-accept-a-task.png" alt="The drawer of a task: Ana Kos asks you to do T-009, the text her agent wrote, the question which of your agents should do it, and the buttons Decline and Accept T-009" width="460">

1. Ana tells her agent that plans: `Give T-009 to Ben.` The task says *waits for Ben to accept*.
2. Ben sees it on Home and on the project's page. He presses **Read the task…**, picks one of his agents and presses **Accept T-009**, or **Decline**.
3. Ben says `continue` in that agent. It works on Ben's computer, on Ben's AI plan.
4. The agent saves. Ana sees the new state and the short handoff, usually within a few minutes while The Curator is open on both sides.
5. Ana's agent reviews, or asks another person for the review, and merges.

Ben can't go on, or his plan reached its limit? He opens the task and presses **Give T-009 back**. It returns to Ana with his last short handoff, and she can give it to somebody else. Until she does, Ben can accept it again and choose another of his own agents.

### Changes in the team

| You want to | Do this | What happens |
|---|---|---|
| Let another person's agent plan | Owner: **Work with other people › Change…** beside who plans, then **Ask ‹name›** | Nothing changes until they accept on the project's page. The planning then runs on **their** AI plan |
| **Leave** | **Work with other people › Leave the project** | Your open tasks go back to the owner with your last handoffs. Your copy stays. You can also delete what you sent from GitHub; others may keep copies |
| **Remove** a person (owner) | **Remove ‹name›…** beside the person | Their open tasks come back, and what they send from now on is ignored. **They can still read the project on GitHub until you remove them there too.** They then also lose the Shared Brain |
| **Stop** it (owner) | **Stop the Team project** | Everyone keeps their own copy. To go on alone with tasks, turn on **Orchestrate this project** again |

After you remove a person or stop the project, let Backup run on all your own computers. Other people may see the change only then. If you pressed different things on two of your computers before that, both count.

### Your own second computer in a Team project

Backup brings the project there, but GitHub tokens never travel. The app says *This computer needs your GitHub token to take part in the project*. Paste a token made by **the same GitHub account**; a token of another account is refused and not saved. You do not join again. If you do not work on the project there, press **Not on this computer**.

---

## Whose AI plan does the work

| Work | Who pays |
|---|---|
| Your agents plan, build, review, read and save | **Your plan** with that agent's company (Claude, ChatGPT, Google and so on). What an agent reads from The Curator counts toward that plan like any other text |
| A task you accepted from another person | **Your** plan, not theirs |
| You accepted the planning of a Team project | **Your** plan |
| Backup, the fast lane, sending tasks to a team | No AI at all |
| Adding a source, Ask and other AI buttons inside The Curator | The **API key** you saved in Settings, if you saved one ([costs](user-guide.md#19-api-keys-cost--free-tier)) |

The Curator never moves work from one plan to another by itself. You choose who continues.

---

## What to say to your agent

These work in every agent harness that has the connection and the instruction file.

| When | Say |
|---|---|
| You start, or come back | `continue` |
| In the Claude app's chat, which reads no instruction file | Press **Continue…** on the project's page and paste what it copies |
| Before you stop, and before a limit | `Save the state of this project to The Curator: what is done, what is left, and what to watch for.` |
| The last agent stopped suddenly | `continue. The last agent stopped without warning. Compare its handoff with the files and the last commits before you go on.` |
| You want a brief | `Write the brief of this project in The Curator from what we have just agreed. Show it to me first.` |
| To the agent that plans | `Plan this as tasks: ‹your goal›. Give each review to an agent from another AI company.` |
| To the agent that plans, later | `continue. Read the reports, update the tasks and tell me what needs me.` |
| Move a task | `Give T-004 to OpenCode.` |

Nothing forces an agent to save. The instruction file helps a lot, but look at the time of the latest handoff before you close the window.

---

## When something is wrong

Look at the screen first. Rows that say **Needs you** have a button that leads to the fix.

| What you see | What it means | What to do |
|---|---|---|
| **Ready to start** | Connected, nothing to fix. This agent has not opened the project here yet | Say `continue` in it once |
| **Needs you** with **Fix in Setup** | A piece is missing on this computer | Press it |
| The agent says it has no Curator tools | It was not restarted after connecting, or is not connected here | Quit and reopen it. Then look in **Setup › Agents** |
| The agent starts without reading the project | It was opened in another folder, or the folder has no instruction file | Open it in the project's folder. On the project's page, press **Which agent can continue here ›** |
| The agent continues from **old** work | The last agent did not save, or the handoff is still on the other computer | Look at **The last handoff** on the project's page. With two computers: **Back up now** on both |
| **Orchestrate this project** is not there | Fewer than two agents have saved on this project | Say `continue` in a second one and ask it to save |
| **No tasks yet** | The agent that plans has not written them | Say `continue` in it and name your goal |
| A task is planned, but the agent does not see it | The plan, or the fact that one agent plans, has not arrived on that computer | **Back up now** on both computers, then `continue` |
| **Two computers name a different orchestrator** | You changed who plans on two computers before Backup ran | **Back up now** on both, then **Change who plans** once more |
| **Keep your computers in step** says **Needs you** | The fast lane stopped. The line says why | **Try again…** or **Check and restart…**. Backup still works |
| *waits for ‹name› to accept* | The other person has not answered yet | Wait, or ask them |
| *waiting for GitHub to confirm* | GitHub has not yet said who sent a change. The last confirmed version stays in use | Nothing. After a day the app says so |
| *GitHub does not answer for this project yet* | It happens for a short time after somebody gets access | Nothing. The Curator tries again by itself, and says so if access is really gone |
| **GitHub does not let you in yet** | The invitation was not accepted, has expired, or the token does not fit | Follow the list on that screen |
| *You can read the team's folder, but not write to it* | Your role on GitHub is too small | Ask for the role **Write** |
| A handoff *was not sent to the team: it seems to contain a password or key* | The Curator held it back | Ask your agent to write it again without it |

More about connecting: [When something is wrong](user-guide.md#when-something-is-wrong) in the user guide. About Backup: [its troubleshooting](sync.md#troubleshooting).

---

## What has been tested, and what has not

| | Tested | Not tested |
|---|---|---|
| **One computer** | Claude Code and Antigravity continued each other's work, on one Mac and between two (September 2026). On a real Windows PC, OpenCode, Codex, the Claude app and Antigravity each saved a handoff in one project (15 December 2026, v4.18.1) | Every combination of agent harness and operating system |
| **Several computers** | The fast lane between two real Macs: five projects, no errors, about 30 seconds from sending to arriving (15 December 2026) | The fast lane on Windows and on Linux |
| **Team projects** | By our test programs against an imitation of GitHub. On the real GitHub, four runs with two accounts of one person, in an organization and in a personal account: GitHub named the right sender every time | **Two real people** in the released app. A member who may only read. The newer kind of GitHub token ("fine-grained", the one the app suggests in an organization) for the second person |
| **The icon in the menu bar or tray** | By our test programs | On real computers |

How it works inside, for developers: [Agents, computers and people](multi-harness-architecture.md).
