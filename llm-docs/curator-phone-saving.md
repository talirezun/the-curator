# The Curator: saving from your phone or the web (Claude and ChatGPT)

Saving arrived in version 4.25.0. Guide a person through it one press at a time, in the words on the screen. Wait for "done" after each step. Setting up the server comes first: see the Claude & ChatGPT file (curator-phone-and-web.md). Full guide with pictures: https://github.com/talirezun/the-curator/blob/main/docs/user-guide-phone.md#saving-from-your-phone

## How do I let Claude or ChatGPT save from my phone or the web? (4.25.0)

Example: you are on the train and ask Claude on your phone to start a new project and brain called *Wedding season* and keep a few notes, or to leave a note in a project you already have. Claude saves them on your server. Back at home, you open The Curator and press **Back up now**. The saves come home, become pages, plans and notes on your computer, and appear in **Look** and in your brains. A note is a handoff: a short report of where work stands.

Step by step to switch saving on:

1. Open **Setup → Claude & ChatGPT**. Between **Apps** and **Reads** stands **May save** (*Asking your server…* while Setup checks). **Waiting** appears under it when a save waits, a switch is on, or it is **Not known**.
2. Under **May save** switch on **Claude**, **ChatGPT** or both. Under them stands: *They add to brains you start there, and leave notes in your projects. Brains made on your computer they can read, but not add to. Your scheduled tasks can then save too.*
3. **First time, with more than one computer:** a notice warns **Update The Curator on all your computers first** (*If an older version there removes this server, saves that wait are lost.*). Update them, then press **Turn on for Claude** or **Turn on for ChatGPT** (or **Not now**). With only one computer, it turns on at once.

**The app still says "read-only"?** It keeps its old list of tools; restarting it does not help. Claude: claude.ai, Settings, Connectors, **My Curator Cloud MCP**, **Disconnect**, **Connect**, a new code from **Show a code**, then a new chat. ChatGPT: chatgpt.com, the page of **My Curator Cloud MCP**, **Settings**, **Manage app**, **Refresh tools**, then a new chat. In Setup: row **Read-only?**, **Show me how**.

If your server could not make the change, a message appears under the switch: *Your server did not change it. Press again.* or *Your server does not know the names of your brains yet. Press Back up now, then switch it on.* If a backup is running, the switch still changes and it says *A Backup is running; the index goes with your next Back up now.*

**Waiting** shows **7 saves** (*The oldest from yesterday 21:34. Back up now brings them home.*), **1 save** (*From today 08:05. Back up now brings it home.*), or **No saves**. If another computer fetched some: *‹Computer› fetched some. Open The Curator there and press Back up now.*

Other states: if your server is older, **Your server has a newer version** appears instead of **May save** until you update. If another computer holds the pairing codes, **May save** and **Waiting** say **Not known**: *Press Update my server above; then you can switch it on here.* when an update is offered, *Press Show codes here instead below, or open The Curator on the computer that shows the codes.* when **Show codes here instead** is on the page, or *Only the computer that shows the pairing codes can ask.* otherwise (while still asking, or when the server is newer than this app). If your server hit Cloudflare's daily free limit, both say **Not known** (*Your server has used up today’s free limit. Nothing is lost. It wakes at ‹time›.*), with **Check again**. If it does not answer, both say **Not known** (never 0 or off), **Waiting** adds *When last asked: N.* when known, with **Check again**.

## What can they save, and what are the limits?

Claude and ChatGPT can start a new project with a brain of its own, add pages or change the brief only in a brain started from the phone or web, and leave a note in a project. A note into a project you have at home needs its brain ticked under **Reads** and a **Back up now** after you made or ticked it. Team projects and Shared Brain copies take no notes. In an orchestrated project, only reports on tasks the plan gives to that app in the cloud, to build or review, are kept. A password or key in a text is refused. There is no preview, so ask to see the text first. At most, per app and day: 200 saves and 5 new projects. Waiting on the server: 2,000 saves or 20 MB. One save: 10 pages (with the summary) of 50 KB each and 128 KB in all, a brief of about 32 KB, a note of about 40 KB, a project name of 60 characters. A name your computer already uses gets a number (`wedding-season-2`).

**Switching May save off** stops new saves; what already waits still comes home at the next **Back up now**.

## How do saves from my phone come home, and what do Backup and Home show?

**Automatic backup does not fetch saves.** They wait safely on your server until you press **Back up now** on your computer. **Which computer:** only the computer that shows the pairing codes fetches them (the one that set Claude & ChatGPT up, or the last one where you pressed **Update my server** or **Show codes here instead**). **Back up now** on another computer does not fetch them; it gets the pages afterwards through Backup. **Get only** does not fetch saves.

**On Backup:** before you press, if saves wait and nothing else waits locally, Backup says **7 saves from Claude & ChatGPT wait** (or **1 save from Claude & ChatGPT waits**) — *The automatic backup does not fetch them.* After **Back up now**, **Your knowledge is backed up** leads with e.g. *3 saves from Claude & ChatGPT came home.* If more wait or something stopped, the heading is **Backed up, but more saves are waiting** (or **Backed up, with a gap**) with the next step: *More wait: press Back up now again.*, *Another computer fetched some. Open it there and press Back up now.*, *One save stops the others. Press Look at what came in to see which one.*, *‹file› cannot be read. Repair it, then press Back up now again.* (for the settings file: *Repair or remove it*), or *Whether more wait there could not be read just now.* In the Backup picture, the **Claude & ChatGPT** box has **Look at what came in** to open **Look** any time.

**A page that cannot be opened** (no right to it, or iCloud Drive or OneDrive keeps it only in the cloud) is left as it is and named; that save, and the ones after it, wait until the page can be read.

**On Home (Needs you)** (a computer without the pairing codes says nothing about waiting saves):
- Saves wait: *7 saves from Claude & ChatGPT wait* — *The automatic backup does not fetch them.* — **Back up now** (or added to an existing Backup row as *Back up now also fetches 7 saves from Claude & ChatGPT*).
- Another computer fetched some: *7 saves from Claude & ChatGPT wait* — *‹Computer› fetched some. They are not in your backup yet. Open it there and press Back up now.* — **Open Backup**.
- After **Back up now**: *1 new brain and 9 pages from your phone* (or *3 saves from your phone*) — **Look** (opening **Look** clears it).
- An idea for a project you already have at home: *An idea from your phone*, with the project and the idea's title — **Open** (v4.26.0). The row stays until you copy the idea's words or delete it. On the project's page it stands under **An idea from your phone**, apart from **The last handoff**; no agent gets it. **Give it to my agent** opens **Continue** with the words filled in under **Something else…**: press **Copy for …** and paste them into a new conversation with your agent. Afterwards the idea stays, quiet, as *copied today at …*, until you press **Delete** (one delete card, **Delete** or **Keep it**, nothing typed; to the Trash, and **Undo** in the line afterwards, or Settings › Trash, where it stands as *An idea from your phone* with its first words and its project, brings it back). Two different ideas are always two, also under one name and also when only the latest handoff is kept; the same words saved twice stand there once. A project started on the phone has no ideas: its saves there are its handoffs. A report on a task of a plan is no idea either: the planning agent gets it.
- Unread plan: *‹name› has a plan you have not read* — *Until then agents see it as unread.* — **Look** (not repeated beside the arrived row; stays after you close that row until you press **I have read it**).
- After reading a plan (no orchestration yet): once two agents have worked on the project, one on a computer, *Project ‹name› has a plan* — **Orchestrate it**; until then, *3 tasks. You can share them out once two agents have worked here, one of them on a computer.* — **Open project**.
- Question from Claude or ChatGPT in the cloud: *Project ‹name›*, the question in the agent's own words, and who asks (such as *ChatGPT in the cloud asks you*) — **Review…**.

In **Pro**, **Who is working where** shows **Claude & ChatGPT** with a cloud icon (never counted as a computer; it stands when set up or while an idea or save from the phone is here, dashed if removed), its handoffs show as *Claude · in the cloud* or *ChatGPT · in the cloud*, and ideas show on that box as *left an idea ‹age›*.

## How do I review what came in (Look), read a plan, or undo a save?

Press **Look** on Home, **Look** on a project page, or **Look at what came in** on Backup. The right-side reader opens **From Claude & ChatGPT** (same in Simple and Pro), grouped by brain and project (**new brain** or **a project you have**), newest first, up to 8 per brain before **Show ‹N› more** and up to 200 saves in total. When nothing came in: *Nothing new from Claude & ChatGPT.*

Each row shows title, app, time and outcome: page links (for example *5 pages: … and 3 more*, or *Its summary*), *note*, *not kept: you keep only the latest handoff*, *waits: nothing was made of it yet*, *you deleted it*, *its project is gone*, *This text could not become a page*, or *nothing was made of it*. Left-out lines or unmade text have **Show ‹N› lines that were left out** or **Show its whole text**, with **Copy** and **Hide the text**. Deleted pages whose text is still here have **Bring it back**. A damaged save blocking Backup shows **One save stops every Back up now** with **Put it aside** (moves it aside without deleting; your server keeps the save). Saves of a brain you deleted stand under **A brain that is not here**; saves of a brain that lies in the knowledge folder in two copies stand under **A brain that is here twice** (move one copy out of the folder). If the power went during a backup and you changed a page it was making, the line of that save says *You changed this page while a backup was cut off. Your text is kept beside it, as [file name].*

**After a power cut** during **Back up now** the app may say *A backup stopped part-way. Press Back up now to finish it.* Press it; until then nothing from the knowledge folder is sent.

**If you keep only the latest handoff** (**Settings › General › Keep every handoff in full › Latest only**) on the computer that brings saves home, an older note in a brain started there, or an older report on a task, is not kept once two newer ones of the same project and name have come home; its headline stays in the history. Ideas, pages and plans are always kept.

**Undo is limited:** it appears only on the **newest page save of a brain**, **only for pages**, for **30 days**, and **only on this computer**. Pressing **Undo** shows **Undone.** — *After the next Back up now its text is only in GitHub’s history.* If one **Back up now** brings home several page saves of one brain, only the newest can be undone; for the earlier ones Look says **Undo is off.** It refuses if any file changed since. When unavailable, Look shows **Undo is off.** once for that brain with the reason and *These pages stay. The whole brain can still go to the Trash: Your brain, ‹brain›, ···.*

**Reading a plan:** an incoming plan stands at the top of **Look** as **The plan of ‹name›** with **not read by you yet**, **I have read it**, and *Until then agents see it as unread.* If a brief already exists, Look shows **From ‹app›** and **Yours, as it is now**, and *Yours is not lost: a copy of it is kept beside the plan.* Pressing **I have read it** makes it the brief (**You have read the plan.** — *It is the brief of the project now.*). On the project page before reading: **A plan came in from Claude** (or **ChatGPT**) with **Look**; after reading: **Its plan can start** with **Orchestrate it** once two agents (one on a computer) have worked on it, else a note saying when you can share tasks out. A plan from the phone never overwrites a plan file you edited or a damaged Tasks file.

## How do I turn a plan from the phone into work? (Orchestrate it)

Orchestrate means one agent plans and the others build. It needs two agents on the project, one of them on a computer. Claude and ChatGPT in the cloud can build but cannot plan. Once you have read the plan and both have worked on the project: press **Orchestrate it** on Home, then **Orchestrate it** again on the project under **Its plan can start**. Press the picture of your situation (**Several agents on this computer**, **Several computers** or **A team**). Under **Who plans** pick an agent on a computer, **Continue**. Under **Who builds** untick any you want left out (such as **Claude · in the cloud** or **ChatGPT · in the cloud**), then **Orchestrate ‹project›**. Press **Copy “continue” prompt**, paste it into the planner, and press **Back up now** so the builders in the cloud learn their tasks. If one is stuck it asks a question; tell it your answer, and the question goes away after **Back up now**.

## What happens to a brain started from the phone?

Under **Your brain** it shows **Started from** **Claude & ChatGPT · they can read it ›** (or **they cannot read it ›**), opening **Setup → Claude & ChatGPT**. It is ticked when it comes home. It is an ordinary brain: add sources, ask, open in Obsidian, move to the Trash. If you untick or delete it, apps cannot add to it. A deleted brain stays closed, also after you restore it, until you tick it again on a computer with the new Curator; a tick on a computer with v4.24.1 does not open it. It is never sent to a Shared Brain.

## What about two computers or an older version?

Update The Curator on all your computers on the same day. Until a computer is updated, never press **Remove…** or **Show codes here instead** there: on v4.24.1 the first takes the server away together with the saves that wait, and the second puts the older server back, which cannot save. An older version cannot bring saves home, and it shows a note from the phone as one more computer. If another computer fetched saves but its backup did not reach GitHub, open The Curator there and press **Back up now**.

After updating, press **Back up now** once. The copy your phone reads is then made anew, without what other people wrote in Team projects and without names of brains you did not tick. A teammate's name is found as a whole word only ("Bena" for Ben is not caught). A brain started from the phone and unticked later stays known to your server by name, as closed.

## What does my phone see of a Team project?

Your own handoffs and your own plan, without the lines about other people. Of a task a teammate gave you: only its number, its state and the review result. The phone copy holds no names of brains you did not tick and no folder path. Words you typed yourself are not searched.

## What happens if I remove the server while saves wait?

When you press **Remove…** in **Setup → Claude & ChatGPT**, The Curator first asks your server whether saves wait. If saves wait (or the server cannot be asked), Remove stops and shows a notice instead of the red button:
- Saves wait on server: **7 saves are only on your server** (*Bring them home first: press Back up now, then come back here.*), **Open Backup** or **Remove and lose 7 saves**.
- Another computer fetched some: **7 saves are only on your server** (*‹Computer› fetched some. They are not in your backup yet. Open The Curator there and press Back up now, then try again.*), **Try again** or **Remove and lose 7 saves**.
- Server did not answer or switching over: **Your server did not answer** / **Your new server is not reached yet** (*When last asked: N.* when known), **Try again** or **Remove and lose what waits**.
- Another computer holds pairing codes: **This computer cannot see whether saves wait** (*Only the computer that shows the pairing codes can ask. Remove it there, or get the codes here first.*), **Show codes here instead** (or **Update my server**) or **Remove and lose what waits**.
- Server asleep (daily free limit): **Your server is asleep** (*Your server has used up today’s free limit. Nothing is lost. Try again after it wakes up. It wakes at ‹time›.*), **Try again** only.
- Pressing the red button (or **Remove and lose …**) first switches saving off and counts again. If something new waits, Remove stops and shows it; saving stays off, so switch **May save** on again if you keep the server.
