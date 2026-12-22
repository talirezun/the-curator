# The Curator — error messages and what to do

## How do I read an error message in The Curator?

Since version 3.99.2 every error is a plain sentence: what happened, whether anything was lost or charged (said only when the app knows), and the one next step, naming a button on that screen. Under many messages a smaller grey line reads "Technical detail (for support): …", sometimes ending "(code: …)". The technical text is the original message from the AI provider, GitHub, git or the computer, with recognised tokens, keys and the home folder's name removed; a person does not need to read it, and should copy the whole line when asking for help. The code names the message: look it up in the tables below. A message with no code was written for one exact situation and explains itself. Words in square brackets on the full list, such as [AI provider] or [file name], are filled in on screen. Agents using the MCP get the original technical text, not these sentences. The full list with each exact sentence: https://github.com/talirezun/the-curator/blob/main/docs/errors.md

<!-- error-catalogue:begin -->

## What do the Backup error codes mean?

| Code | What it means | What to do |
|---|---|---|
| sync-token-rejected | GitHub did not accept the GitHub token saved for Backup. It has usually expired or been deleted. Your files stay on this computer. | Replace it in Setup › GitHub access, row Backup. While you connect Backup, check the GitHub token and press Connect again. |
| sync-token-no-access | GitHub knows the GitHub token, but it is not allowed to write to this repository. | Give the GitHub token Contents: Read and write on the repository (fine-grained) or the repo scope (classic), then save it in Setup › GitHub access, row Backup. |
| sync-repo-not-found | GitHub has no repository at that address, or the GitHub token cannot see it. | Open the address in your browser to check it exists, and that the GitHub token has access to it. |
| sync-offline | The Curator could not reach GitHub. | Check the internet connection. Some networks block git; try another one. |
| sync-remote-ahead | GitHub has changes this computer does not have yet, so sending this computer’s folder was refused. | Press Back up now, which brings in GitHub’s changes first, then back up again. |
| sync-push-refused | GitHub itself refused the changes: a rule or a check of the repository, a file it finds too large, or something that looks like a key. The sentence says which. Nothing was lost. | Settle what the sentence names on GitHub, then press Try again. |
| sync-merge-conflict | What GitHub sent would overwrite files on this computer, or the same lines changed in both places. Backup stopped rather than choose for you. | Copy your knowledge folder somewhere safe, then follow the merge-conflict steps in the Backup guide, or ask for help. |
| sync-busy-retry | Another backup check ran at the same moment. Nothing was changed. | Wait a moment, then try again. |
| sync-held-back-collision | A file Backup does not send (one that looks like a secret) was changed here and on GitHub. Nothing was replaced. | See What Backup does not back up on the Backup page, move that file out of your knowledge folder, then back up again. |
| sync-nested-repo | A folder inside your knowledge folder has its own git history, so Backup cannot back it up. | Back up again. The Curator leaves that folder out and names it on the Backup page. |
| sync-git-missing | Git, which Backup uses, is not installed or not found. | On a Mac, run `xcode-select --install` in Terminal, then try again. In the Windows app, run the latest Windows installer again (your knowledge folder and settings are kept). In the Windows browser install, install Git for Windows or run the one-line installer again, then restart The Curator. |
| sync-index-locked | A stopped backup left git’s lock file behind. | If no other backup is running, delete index.lock in the hidden .knowledge-git folder in The Curator’s data folder, then back up again. |
| sync-deletions-need-confirm | This backup would delete over 5 files, a whole domain or over 10% from GitHub. Nothing was changed. | On the Backup page: Show the pages, then Cancel or Delete them. |
| sync-pull-deletions-need-confirm | Getting GitHub’s copy would delete that many pages here. Nothing was changed. | Cancel keeps them. To send this computer’s folder again: Disconnect, connect with Merge. |
| sync-rename-clash | A project got a different new name on each computer. Nothing changed. | Give it the other computer’s name here, then Back up now. |
| sync-merge-refused | Backup cannot combine or copy a file. Nothing was sent. | Rename, move or free space as it says, then Back up now. Not put back: ask for help. |
| sync-failed | Backup stopped for a reason The Curator does not recognise. Part of the run (for example changes already brought in) may have finished. | Try again in a minute. If it repeats, send the Technical detail line to support. |
| git-other | A git step The Curator runs failed in a way it does not recognise. | Try again. If it fails the same way, send the Technical detail line to support. |

## What do the error codes mean when I replace the GitHub token for Backup?

| Code | What it means | What to do |
|---|---|---|
| sync-token-missing | Check and save was pressed with the GitHub token field empty. | Paste the new token, then press Check and save. |
| sync-not-configured | Backup is not connected on this computer, so there is no GitHub token to replace. | Connect a repository on the Backup page first. |
| sync-token-invalid | What was pasted does not look like a GitHub token. Nothing was changed. | Copy the whole token from GitHub again (ghp_… or github_pat_…). |
| sync-config-unreadable | The Curator could not read which repository Backup uses, so it could not check the GitHub token. Nothing was changed. | Choose Disconnect in “···”, then connect again with the new token. Your files stay as they are. |
| sync-new-token-rejected | GitHub did not accept the new token. Backup keeps the token it had. | Check that you copied all of it and that it has not expired, then try again. |
| sync-new-token-no-access | The new token is valid but cannot open Backup’s repository. Nothing was changed. | Give the token that repository with Contents: Read and write (fine-grained) or the repo scope (classic). |
| sync-new-token-org-blocked | GitHub accepted the new token, but the organisation owning the repository keeps it out: single sign-on not authorised for it, or a fine-grained token awaiting an owner’s approval. Nothing was changed. | Single sign-on: on GitHub’s token page press Configure SSO and authorise it. Fine-grained: ask an organisation owner to approve it. Then try again. |
| sync-token-check-redirected | GitHub answered the check with a redirect The Curator does not follow. The GitHub token went nowhere else. Nothing was changed. | Check the repository still exists on GitHub, then try again. If it repeats, send the Technical detail line to support. |
| sync-new-token-read-only | GitHub says the new token can read the repository but not write to it, so Backup could not send changes. Nothing was changed. | Create a GitHub token with Contents: Read and write on that repository (fine-grained) or the repo scope (classic), then try again. |
| sync-token-check-rate-limited | GitHub is limiting requests, so it did not answer the check of the new token. Nothing was changed. | Wait a few minutes, then try again. |
| sync-token-check-offline | The Curator could not reach GitHub to check the new token. Nothing was changed. | Check the internet connection, then try again. |
| sync-token-check-failed | The new token could not be checked, for another reason. Nothing was changed. | Try again in a minute. If it repeats, send the Technical detail line to support. |
| sync-token-save-failed | GitHub accepted the new token, but The Curator could not save it, and put back what it had started to change. Backup keeps the token it had. | Try again. If it repeats, send the Technical detail line to support. |
| sync-token-save-partial | The new token was saved in the backup history folder but not in Backup’s settings file, and putting the old one back failed. Until both match, Backup may fail. | Save the same new token once more in Setup › GitHub access, row Backup. If that fails too, send the Technical detail line to support. |

## What do the AI provider error codes mean?

| Code | What it means | What to do |
|---|---|---|
| ai-key-rejected | The provider refused the API key: it is wrong, deleted or expired. The request was not charged. | Settings › AI model & keys › Replace key (the button reads Add key when no key is saved in Settings). Verify AI connection in Settings › General checks it. |
| ai-no-credit | The provider account has no credit left. The request was not charged. | Add credit on the provider’s website, or switch provider in Settings › AI model & keys. |
| ai-rate-limited | The provider is limiting how many requests the account may make (a free tier’s quota, for example). | Wait a minute and try again, or switch provider in Settings › AI model & keys. |
| ai-overloaded | The provider is having problems on its side. | Wait a few minutes, then try again. |
| ai-unreachable | The Curator could not connect to the provider. | Check the internet connection (and any VPN or firewall), then try again. |
| ai-timeout | The provider took too long to answer. It may still bill the request. | Try again in a few minutes. |
| ai-model-unavailable | The provider says the chosen model is not available. | Pick another model in Settings › AI model & keys. |
| ai-too-long | The text is more than the model can read at once. The request was not charged. | Pick a model that reads more. When adding a source, split it into smaller files; in Ask, press New conversation; in Save to wiki, save with a model that reads more. |
| ai-bad-answer | The model answered, but not in a form The Curator could read. That answer is charged. | Try again; if it repeats, pick a different model. |
| ai-provider-error | The provider could not complete the request, for another reason. | Try again in a few minutes, or pick a different model or provider. |

## What do the file and folder error codes mean?

| Code | What it means | What to do |
|---|---|---|
| files-not-allowed | This computer refused access to a file: the folder is read-only, or macOS privacy settings block The Curator. | Allow The Curator in System Settings › Privacy & Security › Files and Folders, or make the folder writable. |
| files-disk-full | The disk is full. | Free some space, then try again. |
| files-missing | A file or folder is not where The Curator expects it: moved, renamed, deleted, or not yet downloaded from iCloud or Dropbox. | Check it is there. If you moved the knowledge folder, choose its new place in Settings › Knowledge folder. |
| files-exists | Something with that name is already there. | Choose another name, or move the existing one first. |
| files-busy | A file is in use or still downloading from cloud storage. | Wait a moment, then try again. |
| files-name-too-long | A file name is longer than this computer allows. | Use a shorter name. |
| files-read-only-disk | The disk is read-only. | Choose a knowledge folder on a writable disk in Settings › Knowledge folder. |
| files-wrong-kind | A folder was expected and a file found, or the other way round, usually after a rename outside The Curator. | Check the name in the message, then try again. |

## What do the Windows folder error codes mean?

| Code | What it means | What to do |
|---|---|---|
| folder-protected-by-windows | Controlled folder access blocked a save in Documents, Desktop, Pictures, Music or Videos. | Choose another folder, or allow The Curator in Windows Security. |
| folder-not-writable | The folder is read-only or belongs to someone else. | Choose a folder you can change. |
| folder-cloud-busy | OneDrive is syncing the folder. | Wait until it is up to date. |
| folder-busy | Another program has the folder open. | Close it or wait, then try again. |
| folder-cloud-unavailable | OneDrive is not running or not signed in. | Start OneDrive, or keep the folder on this device. |
| folder-network-unreachable | The network folder cannot be reached. | Check the network and the share. |
| folder-path-too-long | The path is too long for Windows. | Choose a folder nearer the top of the drive. |
| folder-drive-root | A whole drive was chosen, not a folder. | Create a folder on it and choose that. |
| folder-reserved-name | A name Windows reserves (CON, NUL…) or ending in a dot or space. | Rename the folder or choose another. |
| folder-device-path | A device path was typed, not a folder. | Type a path starting with a drive letter. |
| folder-inside-app | The folder is inside the program folder, which updates replace. | Choose a folder outside it. |
| folder-path-long | A warning: accepted, but the long path can break some Windows programs. | Move the folder nearer the top of the drive if a page will not open. |

## What do the Shared Brain error codes mean?

| Code | What it means | What to do |
|---|---|---|
| github-token-rejected | GitHub did not accept the GitHub token this computer uses for this Shared Brain. It has usually expired or been deleted. | Replace it in Setup › GitHub access, at that Shared Brain’s row (an admin’s, and a member’s, needs Contents: Read and write). Fix in Setup beside the message opens it. You stay a member, and an admin keeps their admin code. |
| github-not-found | GitHub cannot find the Shared Brain’s repository, or the GitHub token cannot see it. | A member asks whoever invited them to check access; an admin checks the repository and the GitHub token on GitHub. If the GitHub token needs changing, replace it in Setup › GitHub access. |
| github-busy | GitHub is limiting requests from this GitHub token for now. | Wait a few minutes, then try again. |
| github-unavailable | GitHub is having problems on its side. | Wait a few minutes, then try again. |

## What do the error codes mean when I replace the GitHub token for a Shared Brain?

| Code | What it means | What to do |
|---|---|---|
| sharedbrain-token-missing | Check and save was pressed with an empty field. | Paste the new token, then press Check and save. |
| sharedbrain-token-invalid | What was pasted is not shaped like a GitHub token (often only part of it, or extra text). | Copy the whole token from GitHub and paste it again. |
| sharedbrain-token-not-github | This Shared Brain is kept in a folder, not on GitHub, so it has no GitHub token. | Nothing to do. |
| sharedbrain-new-token-rejected | GitHub did not accept the new token: it is incomplete, expired or deleted. | Copy the token again, check its expiry date on GitHub, and try again. |
| sharedbrain-new-token-no-access | GitHub knows the GitHub token, but it cannot open this Shared Brain’s repository. | Give the token the repository with Contents: Read and write (fine-grained) or the repo scope (classic). A member also checks they accepted the GitHub invitation. |
| sharedbrain-new-token-read-only | The new token can read the repository but not write to it, and this connection sends pages (a member’s or an admin’s). | Give the token Contents: Read and write on the repository, then try again. |
| sharedbrain-token-check-rate-limited | GitHub is limiting requests from this token, so it could not be checked. | Wait a few minutes, then try again. |
| sharedbrain-token-check-offline | The Curator could not reach GitHub to check the new token. | Check the internet connection, then try again. |
| sharedbrain-token-check-failed | GitHub answered in a way The Curator did not expect, so the GitHub token was not checked. | Try again in a minute. If it keeps happening, send the Technical detail line to support. |
| sharedbrain-token-save-failed | The new token works, but saving it on this computer failed. | Try again. If it keeps happening, send the Technical detail line to support. |

## What do the internet connection error codes mean?

| Code | What it means | What to do |
|---|---|---|
| network-unreachable | The Curator could not reach a service it needed (for example GitHub or the update check). | Check the internet connection, then try again. |
| network-certificate | The service’s security certificate could not be checked, often because of a company network, VPN or security software. | Try another network. |

## What do the error codes about The Curator itself mean?

| Code | What it means | What to do |
|---|---|---|
| server-unreachable | The page could not reach The Curator: it is restarting, was closed, or the computer slept. | Wait a few seconds and try again. If it does not come back, quit The Curator and open it again. |
| server-outdated | The Curator was updated, but the old version is still running. | Quit The Curator and open it again. |
| api-route-missing | The page asked for something the running version does not have, usually because an older version is still running. | Quit The Curator and open it again. |
| request-failed | A request came back with no usable answer. | Try again. If it keeps failing, use Run system check in Settings › General. |
| request-too-large | More was sent in one go than The Curator accepts (50 MB). | Try a smaller selection. |
| request-malformed | The Curator received a request it could not read. | Reload the page, then try again. |
| internal-error | Something went wrong inside The Curator (a bug). | Try again. If it keeps happening, send the Technical detail line to support. |

## What do the Windows app's update messages mean?

They carry no code; each says what happened and the next step. Most often: an agent harness such as Claude Desktop, or another copy of The Curator, is using the app, so quit it and choose Install update again (or choose Close the connection and update); otherwise run the installer from the releases page. An update never touches notes, keys or settings: they live outside the program folder. Every message: https://github.com/talirezun/the-curator/blob/main/docs/errors.md#updating-the-windows-app

<!-- error-catalogue:end -->
