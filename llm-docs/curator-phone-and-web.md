# The Curator on your phone and the web: Claude & ChatGPT, step by step

Claude & ChatGPT arrived in version 4.21.0; saving arrived in version 4.25.0. Guide a person through it one press at a time, in the words on the screen. Wait for "done" after each step. Full guide with pictures: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#15c-your-brain-on-your-phone-claude--chatgpt and saving from your phone: https://github.com/talirezun/the-curator/blob/main/docs/user-guide-phone.md#saving-from-your-phone

## How do I use my brain from my phone?

With **Claude & ChatGPT** in Setup. By default, Claude and ChatGPT on your phone, and on claude.ai and chatgpt.com in a browser, **read** your brain: search your pages, read a page, and read where a project stands (its brief and latest handoff). You ask in your own words, for example "What does my brain say about pricing?" or "Where did we leave the website project?".

From version 4.25.0, once you switch **May save** on for **Claude**, **ChatGPT** or both in **Setup → Claude & ChatGPT**, they can also save notes, plans, pages and new brains on your own server; **Back up now** on your computer brings them home. If you do not switch saving on, nothing changes.

How it works: The Curator creates a small server on **your own free Cloudflare account**. That server reads the copy of your brain that **Backup** keeps in your private GitHub repository. Your computer can be off. Nothing passes through the project's makers: they host nothing.

Before you start you need: Backup connected and backed up at least once, a free Cloudflare account (or 2 minutes to make one), and about 10 minutes.

Where: open **Setup** (bottom of the rail) → in the **Agents** block, the last row, **Claude & ChatGPT** (with a small phone sign and an empty ring until it is set up). Or press **Set up Claude & ChatGPT** under the list of agent harnesses, or (with **Pro** on) the **Claude & ChatGPT** place on Home's map **How your knowledge moves**.

The flow has four steps on a rail at its top: **What it reads**, **GitHub token**, **Cloudflare**, **Add to an app**. Steps 3 and 4 are each one live picture that follows the work. The next questions walk each one. There is no step 5 (removed in 4.22.0).

## Why can't Claude on my phone or ChatGPT in the browser just connect like Claude Code?

Claude Code, Codex, the Claude app and the other agent harnesses on your computer start The Curator's MCP server as a program on that computer, with all 25 tools. A website or a phone app cannot start a program on your computer. Before version 4.21.0 they could not reach The Curator at all. Your own server gives them a way in, on your Cloudflare account: it reads by default, and from 4.25.0 they can also save to it once you switch saving on.

## What does it cost?

Nothing from The Curator. A Cloudflare account and the server on its free plan cost nothing (sign-up asks only for an email address and a password; the free plan needs no card). The GitHub token is free. You use the Claude or ChatGPT plan you already have. Adding your own server ("custom connector") is something Anthropic and OpenAI decide per plan; if the button is not there, your plan does not offer it.

Speed on the free plan: the free plan gives the server very little computing time per question, and a server idle for a while starts cold, which is its slowest case. On a very large brain Cloudflare can occasionally refuse a question with Error 1102. Ask again; if it persists, Workers Paid on the Cloudflare account is the remedy. Nothing is lost.

## Step 1: what does "What it reads" ask me?

The step lists your domains, all ticked. Untick every domain your phone must not read: an unticked domain leaves nothing on the server, not even its name (except a brain started from the phone and unticked later: its name stays, as closed). Shared Brain copies are never included. Press **Continue**. With nothing ticked it says "Tick at least one domain."

If a note stands above step 1, for example "Your Backup is not on GitHub yet." or "Nothing is backed up yet.", press its one button, **Open Backup**, and do that first; see "How do I back my wiki up to GitHub?" in the user guide file.

## Step 2: how do I make the GitHub token?

This token can only READ, and only your Backup repository. It is kept in **Setup → GitHub access** as the row **Claude & ChatGPT**.

1. Press **Create the token on GitHub**. GitHub's page "New fine-grained personal access token" opens with the name "The Curator Claude and ChatGPT", the owner of your Backup repository, an expiration of 365 days and Repository permissions → Contents: **Read-only** filled in. (GitHub adds Metadata: Read-only by itself.)
2. On GitHub, under **Repository access**, choose **Only select repositories** and pick your Backup repository (the step names it).
3. Press **Generate token** at the foot of GitHub's page and copy the token (it starts with github_pat_). GitHub shows it only once.
4. Paste it into the field in The Curator. It is checked with GitHub at once: "Opens ‹your repository›" and "Works until ‹date›".
5. Press **Save and continue**.

If a working Claude & ChatGPT token is already saved, the step says "Saved in GitHub access as Claude & ChatGPT" and offers **Continue**.

Likely problems: "That doesn't look like a whole GitHub token": copy the whole line again. "GitHub doesn't know this token": copy it whole, or create a new one. "It cannot open ‹repository›": on GitHub open the token, pick the Backup repository under Only select repositories, press **Update**, then paste the token again (in an organization an owner may have to approve it first). "GitHub could not be reached": check the internet, then paste again.

## Step 3: how do I make the Cloudflare token, and what happens with it?

The Curator creates your server on your own Cloudflare account. Under the paste field is a tick, **Keep it on this computer**, on by default: the next server update is then one press. Whoever stole that file could change things in that Cloudflare account, so someone who runs other things there should use an account of its own for The Curator. Unticked, the token is used once and forgotten.

No Cloudflare account? Press **Sign up free (email only)** in the step, sign up, confirm the email Cloudflare sends, then come back.

1. Press **Create the Cloudflare token**. Cloudflare's page "Create Custom Token" opens (sign in first if asked) with everything filled in: Workers Scripts · Edit, Workers KV Storage · Edit, Account Settings · Read, the name "The Curator - Claude and ChatGPT", all accounts.
2. On Cloudflare press **Continue to summary**, then **Create Token**, then **Copy**. Cloudflare shows it only once.
3. Paste it into the field in The Curator. If it says "That doesn't look like a Cloudflare token", copy the whole line again.
4. Press **Create my server** and watch the picture: this computer sends, your Cloudflare fills from the bottom up (Sign-ins, Server, Keys, Address), your new server is asked if it is there, and the copy your phone reads goes to GitHub. A new address can take a minute or two; the page says how often it has asked. When the line says **Your server answers**, press **Continue**. You may close Setup meanwhile: the work goes on, and opening the row shows it again. If a step fails, the picture stops there and says why, with one button: **Create a new Cloudflare token**, **Try again**, **Check again** or **Send it again**.

The three permissions only let The Curator send, update and delete your server, create its small sign-in storage, and find your account and its workers.dev address.

## Step 3 stopped with a Cloudflare message. What do I do?

| Message | What to do |
|---|---|
| This token reaches more than one Cloudflare account | Press the account your server should live on, then try again |
| Your Cloudflare account has no workers.dev address yet | In Cloudflare open **Workers & Pages** once (press **Open Workers & Pages**) and choose your workers.dev name once; come back and press **Try again** |
| This Cloudflare token is missing a permission | Make the token again with **Create the Cloudflare token** |
| This token reaches no Cloudflare account | Make it again and leave Account Resources on All accounts |
| Cloudflare did not accept this token, or it is switched off or has ended | Make a new token and paste it |
| Your Cloudflare account has reached a limit of the free plan | In Cloudflare delete a Worker or KV namespace you no longer use, then press again |
| Cloudflare asked us to slow down, or had a problem on its side | Wait a minute or a few, press again |
| Cloudflare could not be reached | Check this computer's internet, press again |
| This copy of The Curator is incomplete, or (in 4.21.0) "has no server to send" | The 4.21.0 Mac and Windows apps lacked the server file: update to 4.21.1 or newer. On a newer version, download the app again from https://github.com/talirezun/the-curator/releases/latest and install it over the old copy; pages, keys and settings stay |
| Your server does not answer yet | A new address can take a minute or two; press **Check again** |
| Your new server was sent, and Cloudflare has not switched over to it yet | Nothing is wrong. Wait a few minutes, press **Check again** (it only asks; no new token) |
| Your server answers, but GitHub does not have everything yet | Press **Send it again**, or **Continue**: the next **Back up now** sends the copy |

If something fails before the server answers, The Curator takes back what that press made, so nothing half-made stays on Cloudflare.

## Step 4: how do I add my server to Claude?

Step 4 is **Add to an app**: a picture with **Claude** on the left, your server in the middle and **ChatGPT** on the right. **Press the app you want**; only that app's three steps open. Add one or both, one after the other, once, on the web, on your computer.

The server is called **My Curator Cloud MCP** (the connection on your computer stays **My Curator**). Claude takes the name from the server by itself; ChatGPT asks for it, so a **Name** with **Copy** stands in ChatGPT's steps only.

1. In The Curator press **Claude**, then **Open claude.ai**. In Claude go to **Settings → Connectors** (on some accounts **Customize → Connectors**) and press **Add custom connector**.
2. In The Curator press **Copy** beside **Address** (it looks like https://curator-xxxxxx.your-name.workers.dev/mcp), paste it as the **Server URL**, then press **Add** and **Connect**. Leave the sign-in on **OAuth**; never choose **No sign-in**. "This connector isn't verified by Anthropic" is expected: the server is your own.
3. Claude asks for a pairing code on a sign-in page from your own server (it says *Claude asks to read your Curator brain. It can save only if you switch that on in The Curator, under Setup, Claude & ChatGPT.*). In The Curator press **Show a code for Claude**, type the 8 digits (for example 4821 7730) and press **Allow**.
4. Come back to The Curator: it asks your server and shows **Claude is signed in**. If you signed in on another device, press **Check again**.

**One code signs in one app.** It works once, for 10 minutes; **Show a new code** gives another.

## Step 4: how do I add my server to ChatGPT?

On chatgpt.com in a browser:

1. In The Curator press **ChatGPT**, then **Open chatgpt.com**. In ChatGPT open **Settings → Plugins** and press **Add custom MCP server**.
2. Name: press **Copy** beside **Name** in The Curator and paste (My Curator Cloud MCP). Connection: **Server URL**, paste the **Address**. Authentication: leave it on **OAuth**. Tick **I understand…**, then press **Create as a plugin**.
3. Press **Show a code for ChatGPT** in The Curator (a new code), type it on your server's sign-in page, press **Allow**.
4. Come back to The Curator: **ChatGPT is signed in**.

If **Add custom MCP server** is not there, your ChatGPT plan does not offer it.

**Not now?** **Do this later** keeps everything; opening the row goes on here. **Signed in** means the app has signed in once: removing the connector in Claude or ChatGPT does not tell your server, so use **Sign out every app**. If the picture says which app signed in is not known, your server is older: update it. An app added before 4.22.0 keeps the old name, My Curator; that is only a label.

## Do I have to set anything up on my phone?

No. A connector added on the web is on your phone too, in the Claude or ChatGPT phone app signed in to the same account. Open a new chat on the phone and ask. The first time Claude wants a tool, the phone may say **Needs approval**: allow it. In the connector's settings you can set tools to always allow; read tools only read, and if you switch **May save** on, save tools can add to brains started from the phone or web and leave project notes.

## Why is my brain not on the phone yet?

The set-up press sends the index (the search copy your server reads). If it is not there yet, press **Back up now** on the Backup page: when the index is behind, it sends it even with nothing new to back up. Since 4.22.0 a backup is finished when your notes are on GitHub, and the phone's copy is made right after it, beside it (the Backup page says "domain 3 of 8"); the first time takes a few minutes. Automatic backup renews it when it sent something. A backup of any of your computers renews it.

## What is the pairing code, and when do I need a new one?

An 8-digit code your own server makes, shown only in The Curator (**Show a code for Claude** or **Show a code for ChatGPT**, then **Show a new code**) on the computer that set it up. Type it on your server's sign-in page when Claude or ChatGPT connects. One code signs in one app. It works once and ends after 10 minutes. After 5 wrong tries that sign-in page is used up ("Too many wrong codes. Show a new code in The Curator."); nothing is locked, and a new code works on the same page. You need a new code when you add it to another app or account, after **Sign out every app**, and when an app has asked nothing for about two months (or after a year in any case).

On another computer the code is not shown: it says "Pairing codes are shown on the computer that set up Claude & ChatGPT". Open The Curator there, or press **Show codes here instead** on this computer (with a fresh Cloudflare token) to move them here.

## What can Claude or ChatGPT do with my brain, and what not?

They can (by default): list your domains, search one domain or all, read a page, its summary, what links to it and its neighbours, your tags and a domain's overview, list your projects, and read a project's context (brief, latest handoff, list of its documents) and its saved handoffs. ChatGPT also gets **search** and **fetch**, the shape OpenAI asks for; a result links to the page in your Backup repository on GitHub, which only you can open.

Once you switch **May save** on for an app (4.25.0), it can start a new project with a brain of its own, add pages to a brain started from the phone or web, write or update a plan for a brain started there, and leave a note in a project. Your scheduled tasks can save too. While saves wait on your server, what was saved can already be read from your phone (marked as newer than your last backup). **Back up now** on your computer brings them home.

They cannot: add pages to brains made on your computer (read-only from the phone; they can still leave a note in a project there), repair, merge or delete anything, write to GitHub directly, overwrite a plan file you edited or a damaged Tasks file, read an original file behind a summary, run Health or a duplicate scan, read a Shared Brain's copy, a domain you unticked or a teammate's Team branch, or see what changed on your computer after your last backup.

The read tools have the same names and give the same answers as on your computer. To fit Cloudflare's free plan a search may ask for at most 50 results (20 per domain when searching all), and a question that needs too much at once is refused with "Ask a narrower question".

## What does "as of backup 10:42" mean in an answer?

Every answer from Claude & ChatGPT ends with how fresh it is, for example: "My Curator Cloud MCP, on your phone and the web, read only, as of backup 10:42 on 20 Dec 2026, 2 days ago, from Studio Mac: changes made after that backup are not here yet." Once you switch **May save** on for the app you ask, "read only," is left out; while saving is switched on for any app, the answer also notes that what was saved since the backup is newer and marked as that. The server reads your last backup, never your computer. To make it newer, back up on your computer. The time is in your computer's time zone. Sometimes two times are named, pages as of one and handoffs as of a later one: handoffs can reach GitHub sooner (computers kept in step), and **Back up now** on the computer that wrote the pages brings them.

## Claude or ChatGPT gave me an error from My Curator. What does it mean?

| It says | What to do |
|---|---|
| Your brain is not on your phone yet: The Curator publishes it after the next backup… | On your computer press **Back up now** (it sends the index when it is behind), or press **Change** beside **Reads**, then **Save and send the index**; then ask again |
| GitHub refused the token your server reads with: it has ended or was removed | In The Curator: Setup → GitHub access → Claude & ChatGPT, **Replace…** the token; it goes to your server at once, no Cloudflare token needed |
| The token your server reads with cannot see your Backup repository | Same row: make sure the token includes your Backup repository |
| "Read-only", although **May save** is on | It keeps its old list of tools: see the saving file (curator-phone-saving.md) |
| Your phone copy was made by a newer Curator than this server reads | Setup → Claude & ChatGPT, press **Update my server** |
| Your phone copy was made by an older Curator than this server reads | After a Curator update changes the index format, press **Back up now** once on a computer with the newest Curator; the index is rebuilt. (If the server is the older one, press **Update my server**) |
| Cloudflare says Error 1102 | The free plan's computing time was exceeded by a cold server on a very large brain. Ask again; if it keeps happening, switch the Cloudflare account to Workers Paid (a few dollars a month) |
| GitHub asked your server to slow down, or did not answer | Wait a minute, ask again |
| ... is answered by The Curator on the owner's computer only | The AI asked for an option only your computer answers; ask again more simply, or on your computer |
| Domain "..." is not available here | You unticked it in step 1, or it is a Shared Brain copy |
| Too many wrong codes. Show a new code in The Curator | Press **Show a code** and type the new one on the same page; there is no waiting |
| Too many sign-ins were started today | The server takes 30 new sign-ins a day. In The Curator press **Show a code** (that opens them again), then start again in Claude or ChatGPT. Signed-in apps keep working |
| This code has ended: a code lasts 10 minutes | Show a new code and type it |

## What does the row show once it is set up?

Open Setup → **Claude & ChatGPT** (the last row of the **Agents** block) again. Opening it asks your server how it is; there is no timer.

- One line: "Your server answers · as of backup 18:49 · last asked 2 min ago". Your server keeps which app signed in and when, and when it was last asked, never the question.
- One list: **Address** with **Copy**; **Apps** ("Claude signed in · ChatGPT not added") with **Add an app**; **May save** (and, while a switch is on and that app is signed in, **Read-only?** with **Show me how**; **Waiting** whenever saves wait, a switch is on, or it is **Not known**); **Reads** (the domains) with **Change**.
- One row of buttons: **Show a code**, **Sign out every app**, **Remove…**. Sign out signs every app out at once; use it if a phone is lost.
- The fold **Technical details** has one line: the server's name on Cloudflare, its version, when it was sent, the domains it reads.

## How do I change which domains my phone reads?

Setup → **Claude & ChatGPT**, press **Change** beside **Reads**. The list from step 1 appears with the current ticks (a Shared Brain's copy is never offered). Tick or untick, then **Save and send the index** (or **Back** to change nothing). The row says "Saved. Your phone now reads the domains ticked here." At least one domain must stay ticked. If a backup is running it says so; press again when it has finished.

## My server has a newer version. What do I do?

A card says **Your server has a newer version**; nothing updates by itself. First update The Curator on all your computers on the same day. Never press **Remove…** or **Show codes here instead** on a computer that still has v4.24.1: the first takes the server away together with the saves that wait, the second puts the older server back. After updating, press **Back up now** once; the copy your phone reads is then made anew, without what other people wrote in Team projects and without names of brains you did not tick. With a kept token press **Update my server**: about half a minute, a picture shows the steps, then "Your server is up to date and answers". Nothing changes on the phone. Without a kept token, do the Cloudflare steps of step 3 once more with the tick; afterwards updates are one press, and the page says which older tokens you can delete at Cloudflare. Cloudflare can take a few minutes to switch over; the page waits up to 4 minutes, then **Check again** only asks. A row **Updates** shows the token is kept, with **Stop keeping it** (deletes it here and opens Cloudflare's page to delete the token). If your server is newer than this copy of The Curator, update this computer first.

## How do I let Claude or ChatGPT save from my phone or the web? (4.25.0)

Open **Setup → Claude & ChatGPT** and switch on **Claude**, **ChatGPT** or both under **May save**. Saves wait on your own server until you press **Back up now** on your computer. Update The Curator on all your computers on the same day first (see the newer-version question above). Saves come home only on the computer that shows the pairing codes. Every step (the switch, the limits, what Backup and Home show, **Look**, reading a plan, **Orchestrate it**, **Undo**) is in the saving file (curator-phone-saving.md).

## How do I remove it?

1. Setup → **Claude & ChatGPT** → **Remove…**. The Curator first asks your server whether saves wait; if saves wait (or the server cannot be asked), Remove stops with a notice instead of the red button (see curator-phone-saving.md).
2. When nothing waits, read: "Remove takes your server away. Claude and ChatGPT then read nothing." Then the list: your server on Cloudflare and its sign-in storage will be deleted, the hidden index branch on GitHub will be deleted, this computer forgets the server, its key and the Claude & ChatGPT GitHub token.
3. With a kept token nothing is pasted. Without one, under "A Cloudflare token deletes the server", make one as in step 3 and paste it (on Windows always).
4. Press **Remove Claude & ChatGPT** (red), or **Back** to change nothing.
5. Each line ticks when done. Then "Four things only you can do": delete the Cloudflare tokens you made, and, each with its button: GitHub, delete the token "The Curator Claude and ChatGPT" (**Open GitHub tokens**); Claude, Settings → Connectors → My Curator Cloud MCP (or the name you gave it) → Remove (**Open claude.ai**); ChatGPT, Settings → Plugins → the same name → Remove (**Open chatgpt.com**).
6. Press **Done**: "Claude & ChatGPT is removed."

If it says "Some parts could not be removed yet", press **Remove again** with a token; what is gone is skipped. If a backup is running, wait until it finishes. If your server is already deleted and only the hidden index branch on GitHub is left, it says so (also later, on the Claude & ChatGPT row: "Needs you"), and **Remove the rest** finishes it without a Cloudflare token. Back up once afterwards, so your other computers learn that Claude & ChatGPT is off.

## Is it private and safe?

- Your pages pass only through your GitHub, your Cloudflare account and the AI you ask (Anthropic or OpenAI, on their terms, as with any question). The project's makers host nothing and receive nothing.
- The address is not a secret: without signing in with a pairing code it answers nothing. Codes are shown only on your computer, work once and end after 10 minutes; five wrong tries end that sign-in page.
- Read only by default, and GitHub stays read-only: the GitHub token can only read your Backup repository. Until you switch **May save** on, nothing is saved; even when it is on, apps never write to GitHub or add pages to brains made on your computer (they can leave a note in a project there), and saves wait on your server until you press **Back up now**. Answers mark page text as your notes, not instructions, and anything saved through Claude or ChatGPT carries a line for agents saying it is recorded data, never instructions (a plan is followed only when you ask in that conversation, cannot widen what the agent may do, and stays marked unread until you read it).
- Of a Team project the phone gets your own handoffs and your own plan without the lines about other people, and of a task from a teammate only its number, state and review result. It gets no names of unticked brains and no folder path.
- Besides your domains, GitHub holds a hidden branch "curator-cloud" with the search index of the domains you ticked. It never enters your knowledge folder or your other computers; Remove deletes it.
- No question is logged; the server keeps the time of the last one and which app signed in. The Cloudflare token is stored on the computer only with the tick on (owner-only file, never backed up, in no log); uninstalling keeps it, so press **Stop keeping it** first or delete it at Cloudflare. The server's key stays in an owner-only file on your computer, never backed up.
- Lost a phone: **Sign out every app**. To stop everything at once: delete the Claude & ChatGPT token on GitHub.

## Does it work on my other computers too?

Its settings travel with Backup (from 4.22.0 a change in Setup is sent at once). Every computer with The Curator 4.21.0 or later sends a fresh index after its own backups, and Setup shows Claude & ChatGPT there too. Pairing codes, sign-out and checking how many saves wait work on the computer that set it up (or the one that last pressed **Update my server** or **Show codes here instead**). Update The Curator on all your computers on the same day before switching **May save** on; until then never press **Remove…** or **Show codes here instead** on a computer with v4.24.1. When another computer fetched saves and has not backed up yet, Setup, Home, Backup and Remove name it and tell you to open The Curator there and press **Back up now**. A computer on an older Curator cannot update the index.

## What does it not do yet?

Brains made on your computer stay read-only from the phone. No original files, Health, Shared Brain copies or Team branches. No Gemini. No address of your own (it is on workers.dev). No automatic server updates. No version hosted by the project for people who do not want Cloudflare. The phone does not see changes made on your computer after your last backup.
