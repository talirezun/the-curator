# Undo, and remove the app

## Undo

| You want to | Do this | For |
|---|---|---|
| Undo a change Setup made | **Undo** on its line, or **Setup** › **Recent changes** | 30 days, on the computer that made it |
| Undo a Health repair or merge | The domain's **Health** tab › **Recent changes** › **Undo** | 30 days, on that computer |
| Get a deleted domain, a project, an agent's handoffs, a conversation or an idea from your phone back | **Undo** in the line after the delete, or later **Settings › Trash** › **Restore** | until you empty it |
| Disconnect one agent | **Setup** › its line › **Remove from this computer…** | only The Curator's entry and skills come out |
| Stop Backup | **Backup** › **Connection** › **Disconnect…** | files on both sides stay |
| Undo adding a source | No button. Only your backup's history on GitHub | |

## Remove The Curator

Your pages are plain Markdown files, so they stay readable without the app.

1. In **Setup**, **Remove from this computer…** for each agent you connected.
2. If you set up your phone: open its page and press **Stop keeping it**, so the Cloudflare token is deleted here, or delete the token at Cloudflare. Uninstalling keeps your files, the token too. To remove the server itself, see [Remove Claude & ChatGPT](../user-guide-phone.md#remove-claude--chatgpt).
3. Quit the app, then:

| Installed as | Remove it | Your data stays in |
|---|---|---|
| Windows app | **Settings › Apps › Installed apps › The Curator › Uninstall** | `%LOCALAPPDATA%\TheCurator\App` |
| Mac app | Drag The Curator from Applications to the Trash | `~/Library/Application Support/The Curator/` |
| Browser install | Copy `the-curator/domains` somewhere safe first, then delete the folder | the copy you made |

If you chose another knowledge folder, your pages are there. Delete data folders only if you want the data gone too.

**Everything about this ›** [Back up across computers](../user-guide.md#15-backup-across-computers) · [Troubleshooting](help.md)
