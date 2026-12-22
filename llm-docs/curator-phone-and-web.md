# The Curator on your phone and the web: Claude & ChatGPT, step by step

Claude & ChatGPT arrived in version 4.21.0. Guide a person through it one press at a time, in the words on the screen. Wait for "done" after each step. The full guide with pictures: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#15c-your-brain-on-your-phone-claude--chatgpt

## How do I use my brain from my phone?

With **Claude & ChatGPT** in Setup. Claude and ChatGPT on your phone, and on claude.ai and chatgpt.com in a browser, **read** your brain: search your pages, read a page, and read where a project stands (its brief and latest handoff). You ask in your own words, for example "What does my brain say about pricing?" or "Where did we leave the website project?".

How it works: The Curator creates a small server on **your own free Cloudflare account**. That server reads the copy of your brain that **Backup** keeps in your private GitHub repository. Your computer can be off. Nothing passes through the project's makers: they host nothing.

Before you start you need: Backup connected and backed up at least once, a free Cloudflare account (or 2 minutes to make one), and about 10 minutes.

Where: open **Setup** (bottom of the rail) → **Connect your AI agent** → the last line under **Agents**, **Claude & ChatGPT · on your phone and the web** (it says **Not set up**). Or press **Set up Claude & ChatGPT** under the list of agent harnesses, or the **Claude & ChatGPT** place on Home's map **How your knowledge moves**.

The flow has five steps on a rail at its top: **What it reads**, **GitHub token**, **Cloudflare**, **Add to an app**, **Checking**. When all three checks are green the rail shows five ticks, then **Done**. The next questions walk each one.

## Why can't Claude on my phone or ChatGPT in the browser just connect like Claude Code?

Claude Code, Codex, the Claude app and the other agent harnesses on your computer start The Curator's MCP server as a program on that computer, with all 25 tools. A website or a phone app cannot start a program on your computer. Before version 4.21.0 they could not reach The Curator at all. Your own server gives them a way in, on your Cloudflare account, which only reads.

## What does it cost?

Nothing from The Curator. A Cloudflare account and the server on its free plan cost nothing (sign-up asks only for an email address and a password; the free plan needs no card). The GitHub token is free. You use the Claude or ChatGPT plan you already have. Adding your own server ("custom connector") is something Anthropic and OpenAI decide per plan; if the button is not there, your plan does not offer it.

Speed on the free plan: the free plan gives the server very little computing time per question, and a server idle for a while starts cold, which is its slowest case. On a very large brain Cloudflare can occasionally refuse a question with Error 1102. Ask again; if it persists, Workers Paid on the Cloudflare account is the remedy. Nothing is lost.

## Step 1: what does "What it reads" ask me?

The step lists your domains, all ticked. Untick every domain your phone must not read: an unticked domain leaves nothing on the server, not even its name. Shared Brain copies are never included. Press **Continue**. With nothing ticked it says "Tick at least one domain."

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

The Curator creates your server on your own Cloudflare account. The Cloudflare token is used for this one press and **not kept**.

No Cloudflare account? Press **Sign up free (email only)** in the step, sign up, confirm the email Cloudflare sends, then come back.

1. Press **Create the Cloudflare token**. Cloudflare's page "Create Custom Token" opens (sign in first if asked) with everything filled in: Workers Scripts · Edit, Workers KV Storage · Edit, Account Settings · Read, the name "The Curator - Claude and ChatGPT", all accounts.
2. On Cloudflare press **Continue to summary**, then **Create Token**, then **Copy**. Cloudflare shows it only once.
3. Paste it into the field in The Curator. If it says "That doesn't look like a Cloudflare token", copy the whole line again.
4. Press **Create my server**. A progress line ticks: Checking the Cloudflare token, Finding your account and workers.dev address, Creating the sign-in storage, Sending your server, Giving it its keys, Opening its address, Checking that it answers. About half a minute.

The three permissions only let The Curator send, update and delete your server, create its small sign-in storage, and find your account and its workers.dev address.

## Step 3 stopped with a Cloudflare message. What do I do?

| Message | What to do |
|---|---|
| This token reaches more than one Cloudflare account | Press the account your server should live on, then **Create my server** again |
| Your Cloudflare account has no workers.dev address yet | In Cloudflare open **Workers & Pages** once (the step has an **Open Workers & Pages** button) and choose your workers.dev name; come back and press again |
| This Cloudflare token is missing a permission | Make the token again with **Create the Cloudflare token** |
| This token reaches no Cloudflare account | Make it again and leave Account Resources on All accounts |
| Cloudflare did not accept this token, or it is switched off or has ended | Make a new token and paste it |
| Your Cloudflare account has reached a limit of the free plan | In Cloudflare delete a Worker or KV namespace you no longer use, then press again |
| Cloudflare asked us to slow down, or had a problem on its side | Wait a minute or a few, press again |
| Cloudflare could not be reached | Check this computer's internet, press again |
| This copy of The Curator is incomplete, or (in 4.21.0) "has no server to send" | The 4.21.0 Mac and Windows apps lacked the server file: update to 4.21.1 or newer. On a newer version, download the app again from https://github.com/talirezun/the-curator/releases/latest and install it over the old copy; pages, keys and settings stay |
| Your server was created, but it does not answer yet | A new address can take a minute or two; go on, and press **Check again** in step 5 |

If something fails before the server answers, The Curator takes back what that press made, so nothing half-made stays on Cloudflare.

## Step 4: how do I add my server to Claude?

Step 4 is called **Add to an app**. It says: "Your server is ready. Add it to Claude, ChatGPT or both, on the web: the phone app of the same account then has it too. Each app signs in with its own pairing code." It shows **Name** "My Curator" and **Address** (it looks like https://curator-xxxxxx.your-name.workers.dev/mcp), each with **Copy**. You add it once, on the web, on your computer.

**One code signs in one app.** Claude and ChatGPT each need their own pairing code: press **Show a code for Claude**, sign Claude in, then press **Show a code for ChatGPT**. A code works once; **Show a new code** gives another.

1. Press **Copy** beside the Address.
2. Press **Open claude.ai**. In Claude go to **Settings → Connectors** (on some accounts **Customize → Connectors**) and press **Add custom connector**.
3. Paste the Address as the **Server URL**, then press **Add** and **Connect**. Claude fills in the name My Curator from your server ("The server supplied this name. Check it before you add.").
4. Leave as it is: **Sign-in method** on **OAuth (Detected)**, **OAuth client** on Claude's OAuth client. Never choose **No sign-in**: your server answers only an app that signed in with a pairing code.
5. Claude says "This connector isn't verified by Anthropic". That is expected and safe: the server is your own, not a published one. Press **Connect**.
6. Claude then asks for a pairing code. A sign-in page from your own server opens, for example "Connect Claude to My Curator". It says it can only read.
7. In The Curator press **Show a code for Claude**. An 8-digit code appears in a box under this step, with **Copy** and the words "For Claude. Type it on your server's sign-in page and press Allow. It works once, until 10:52." Example: 4821 7730.
8. Type the code into **Pairing code** on that page and press **Allow**.

## Step 4: how do I add my server to ChatGPT?

On chatgpt.com in a browser (the second part of step 4):

1. In The Curator press **Copy** beside the Address, then **Open chatgpt.com**.
2. In ChatGPT open **Settings → Plugins** and press **Add custom MCP server**.
3. Name: type My Curator. Icon and description are optional.
4. Connection: **Server URL**, paste the Address.
5. Authentication: leave it on **OAuth** (Advanced OAuth settings shows what ChatGPT found on your server; change nothing).
6. Tick **I understand…**, then press **Create as a plugin**.
7. ChatGPT then asks for a pairing code. Press **Show a code for ChatGPT** in The Curator (a new code: Claude's is used up), type it on your server's sign-in page, press **Allow**.

If **Add custom MCP server** is not there, your ChatGPT plan does not offer it.

## Do I have to set anything up on my phone?

No. A connector added on the web is on your phone too, in the Claude or ChatGPT phone app signed in to the same account. Open a new chat on the phone and ask. The first time Claude wants a tool, the phone may say **Needs approval**: allow it. In the connector's settings you can set tools to always allow; every tool only reads.

## Step 5: what does "Checking" show, and why is my index not there?

Three lines, each green when it holds:

- **Your server answers** ("version 2").
- **Your index is there**, "as of backup 10:42 on 20 Dec 2026". It is sent by the set-up press in step 3. If it is not there yet it says "Your index is not there yet. It is sent after your next backup."
- **A question has arrived**. Until then: "No question has arrived yet. Ask something, for example: Use My Curator: list my domains, then check again."

The index (what your server searches) is normally already sent by the step 3 press. If a backup was running then, press **Back up now** on the Backup page: when the index is behind, it sends it even with nothing new to back up. Automatic backup never sends it by itself. Then press **Check again**. When all three are green, press **Done**: "Claude & ChatGPT is connected."

## What is the pairing code, and when do I need a new one?

An 8-digit code your own server makes, shown only in The Curator (**Show a code for Claude** or **Show a code for ChatGPT**, then **Show a new code**) on the computer that set it up. Type it on your server's sign-in page when Claude or ChatGPT connects. One code signs in one app. It works once and ends after 10 minutes. After 5 wrong tries the code is spent ("Too many wrong codes. Show a new code in The Curator."); nothing is locked. You need a new code when you add it to another app or account, after **Sign out every app**, and when an app has asked nothing for about two months (or after a year in any case).

On another computer the code is not shown: it says "Pairing codes are shown on the computer that set up Claude & ChatGPT". Open The Curator there, or press **Show codes here instead** on this computer (with a fresh Cloudflare token) to move them here.

## What can Claude or ChatGPT do with my brain, and what not?

They can: list your domains, search one domain or all, read a page, its summary, what links to it and its neighbours, your tags and a domain's overview, list your projects, and read a project's context (brief, latest handoff, list of its documents) and its saved handoffs. ChatGPT also gets **search** and **fetch**, the shape OpenAI asks for; a result links to the page in your Backup repository on GitHub, which only you can open.

They cannot: add a source, save to the wiki, repair, merge or delete anything, save a handoff, brief or document, read an original file behind a summary, run Health or a duplicate scan, read a Shared Brain's copy, a domain you unticked or a teammate's Team branch, or see what changed after your last backup. Saving stays on your computer. Writes from the phone are planned for a later version.

The read tools have the same names and give the same answers as on your computer. To fit Cloudflare's free plan a search may ask for at most 50 results (20 per domain when searching all), and a question that needs too much at once is refused with "Ask a narrower question".

## What does "as of backup 10:42" mean in an answer?

Every answer from Claude & ChatGPT ends with how fresh it is, for example: "My Curator on your phone and the web, read only, as of backup 10:42 on 20 Dec 2026, 2 days ago, from Studio Mac: changes made after that backup are not here yet." The server reads your last backup, never your computer. To make it newer, back up on your computer. The time is in your computer's time zone.

## Claude or ChatGPT gave me an error from My Curator. What does it mean?

| It says | What to do |
|---|---|
| Your brain is not on your phone yet: The Curator publishes it after the next backup… | On your computer press **Back up now** (it sends the index when it is behind), or **Change domains** then **Save and send the index**; then ask again |
| GitHub refused the token your server reads with: it has ended or was removed | In The Curator: Setup → GitHub access → Claude & ChatGPT, **Replace…** the token; it goes to your server at once, no Cloudflare token needed |
| The token your server reads with cannot see your Backup repository | Same row: make sure the token includes your Backup repository |
| Your phone copy was made by a newer Curator than this server reads | Setup → Connect your AI agent → Claude & ChatGPT, press **Update** |
| Your phone copy was made by an older Curator than this server reads | After a Curator update changes the index format, press **Back up now** once on a computer with the newest Curator; the index is rebuilt. (If the server is the older one, press **Update** in the row) |
| Cloudflare says Error 1102 | The free plan's computing time was exceeded by a cold server on a very large brain. Ask again; if it keeps happening, switch the Cloudflare account to Workers Paid (a few dollars a month) |
| GitHub asked your server to slow down, or did not answer | Wait a minute, ask again |
| ... is answered by The Curator on the owner's computer only | The AI asked for an option only your computer answers; ask again more simply, or on your computer |
| Domain "..." is not available here | You unticked it in step 1, or it is a Shared Brain copy |
| Too many wrong codes. Show a new code in The Curator | Press **Show a new code** and type it; there is no waiting |
| Too many sign-ins were started today | The server takes 30 new sign-ins a day. In The Curator press **Show a code** (that opens them again), then start again in Claude or ChatGPT. Signed-in apps keep working |
| This code has ended: a code lasts 10 minutes | Show a new code and type it |

## What does the row show once it is set up?

Open Setup → Connect your AI agent → **Claude & ChatGPT** again (opening it asks your server how it is; there is no timer):

- One line: "Your server answers · as of backup 18:49 · last asked 2 min ago". Your server keeps only the time of the last question, never the question.
- One list: **Name** and **Address**, each with **Copy**, to add it to another app or account; **Reads** (the domains) with **Change**, see "How do I change which domains my phone reads?".
- One row of buttons: **Show a code**, **Sign out every app**, **Remove…**. Sign out signs every app out at once ("Every app is signed out (2). Each signs in again with a new pairing code."); use it if a phone is lost. This version does not show which app is signed in.
- Pro adds one line: the server's name on Cloudflare, its version, when it was sent, the domains it reads.

## How do I change which domains my phone reads?

After set-up: Setup → Connect your AI agent → **Claude & ChatGPT**. The page says "Your phone and the web read these domains: …". Press **Change**: the list from step 1 appears with the current ticks (a Shared Brain's copy is never offered). Tick or untick, then press **Save and send the index** (or **Keep as it is** to change nothing). The index is sent at once and the row says "Saved. Your phone now reads the domains ticked here." At least one domain must stay ticked. If a backup is running it says so; press again when it has finished.

## The row says "Update available". What do I do?

A newer Curator carries a newer server; nothing updates by itself. After updating to 4.22.0, update the server once. First update The Curator on every computer, or an older one can put the old server back. Press the amber **◆ Update ›**. Then the same Cloudflare steps as step 3 (**Create the Cloudflare token**, **Continue to summary**, **Create Token**, **Copy**, paste) and **Update my server**. Your server keeps its keys and sign-ins. It says "Your server is updated." An update is optional and is never counted in "Setup · N left".

## How do I remove it?

1. Setup → Connect your AI agent → **Claude & ChatGPT** → **Remove…**.
2. Read: "Remove takes your server away. Claude and ChatGPT then read nothing." Then the list: your server on Cloudflare and its sign-in storage will be deleted, the hidden index branch on GitHub will be deleted, this computer forgets the server, its key and the Claude & ChatGPT GitHub token.
3. Under the heading "A new Cloudflare token deletes the server": the token that created your server was used once and not kept, for your safety, so deleting it needs a new one from the same filled-in page. Make it with the same steps as step 3 and paste it.
4. Press **Remove Claude & ChatGPT** (red), or **Back** to change nothing.
5. Each line ticks when done. Then "Three things only you can do", each with its button: GitHub, delete the token "The Curator Claude and ChatGPT" (**Open GitHub tokens**); Claude, Settings → Connectors → My Curator → Remove (**Open claude.ai**); ChatGPT, Settings → Plugins → My Curator → Remove (**Open chatgpt.com**).
6. Press **Done**: "Claude & ChatGPT is removed."

If it says "Some parts could not be removed yet", press **Remove again** with a token; what is gone is skipped. If a backup is running, wait until it finishes. If your server is already deleted and only the hidden index branch on GitHub is left, it says so (also later, on the Claude & ChatGPT row: "Needs you"), and **Remove the rest** finishes it without a Cloudflare token. Back up once afterwards, so your other computers learn that Claude & ChatGPT is off.

## Is it private and safe?

- Your pages pass only through your GitHub, your Cloudflare account and the AI you ask (Anthropic or OpenAI, on their terms, as with any question). The project's makers host nothing and receive nothing.
- The address is not a secret: without signing in with a pairing code it answers nothing. Codes are shown only on your computer, work once, end after 10 minutes and are spent after 5 wrong tries.
- It only reads: a read-only GitHub token for one repository, and no tool that writes. Text in your pages cannot make the AI change anything; answers mark page text as your notes, not instructions.
- Besides your domains, GitHub holds a hidden branch "curator-cloud" with the search index of the domains you ticked. It never enters your knowledge folder or your other computers; Remove deletes it.
- No question is logged. The Cloudflare token is never stored. The server's key stays in an owner-only file on your computer, never backed up.
- Lost a phone: **Sign out every app**. To stop everything at once: delete the Claude & ChatGPT token on GitHub.

## Does it work on my other computers too?

Its settings travel with Backup. Every computer with The Curator 4.21.0 or later sends a fresh index after its own backups, and Home's map shows Claude & ChatGPT there too. Pairing codes and sign-out work on the computer that set it up (or the one that last pressed **Update**). A computer on an older Curator cannot update the index.

## What does it not do yet?

No writes from the phone (planned). No original files, Health, Shared Brain copies or Team branches. No Gemini. No address of your own (it is on workers.dev). No automatic server updates. No version hosted by the project for people who do not want Cloudflare. The phone does not see changes made after your last backup.
