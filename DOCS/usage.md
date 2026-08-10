# Usage Guide

GSM is a menu-driven tool. Everything is selected with arrow keys from an interactive prompt, so there are no subcommands or flags to memorize.

```bash
deno task start        # from source
./gsm                  # compiled binary
```

On launch you see:

```
Welcome to Global Scripts Manager. What would you like to do with your scripts today?
? choose an action: (Use arrow keys)
❯ create script
  delete script
  edit script
  list scripts
  copy script to clipboard
  open script in editor
  quit
```

---

## 1. Create script

Walks you through adding a new script:

1. **Name** — type a script name. Names must match `^([A-Za-z\-_]|\d)*$` (letters, digits, hyphen, underscore — **no spaces or other special characters**). This is the name you'll type on the command line to run the script.
2. **Tags** (optional) — answer "do you want to add any tags to the script?" and enter a comma-separated list, e.g. `dev, utils, python`. Tags are de-duplicated and registered in the global tag registry.
3. A folder and script file are created automatically:
   - **bash/zsh/sh** — `#!/bin/bash` + `echo 'hello'` starter (executable, mode `0o777`)
   - **PowerShell** — `Write-Host 'hello'` saved with a `.ps1` extension
4. **Description** (optional) — free-text description shown in `list scripts`.
5. **Add to path?** — if you confirm, GSM appends your scripts folder to your shell profile (`~/.zshrc`, `~/.bashrc`, `~/.profile`, or PowerShell `$PROFILE`) and marks the script `isGlobal`. You'll need to run `source ~/.zshrc` (or restart your terminal) once.
6. The script is saved to `scripts.json`.

> The file is stored at `<root>/scripts/<name>-<id>/<name>` — the folder (not the file) is what goes on your `$PATH`, so running `<name>` in any directory executes your script.

## 2. Delete script

1. Pick a script from the list.
2. **Delete all logs?** — `logs` are filepath records kept on the script model; confirm to remove those files.
3. **Delete the script file and folder as well?** — confirm to remove the script body and its directory.
4. If the script was global, GSM first removes its folder from your PATH profile.
5. The script is removed from the model and `scripts.json` is rewritten.

## 3. Edit script

Pick a script, then work through a sub-menu until you select **save changes**:

| Option | Behavior |
|---|---|
| **edit name** | Prompt for a new name; the file is renamed in place (folder keeps its old `<name>-<id>` name) and the model is updated |
| **edit tags** | Re-enter the full comma-separated tag list (old tags shown in the prompt); new tags are added to the global registry |
| **add/remove from path** | If global → asks "remove from path?"; if local → asks "add to path?"; edits your shell profile accordingly |
| **edit description** | Re-enter the description |
| **save changes** | Writes the updated script list to `scripts.json` |

Nothing is persisted until you choose **save changes** (file renames and PATH edits do happen immediately though).

## 4. List scripts

Three views:

- **list all scripts** — prints the global tag registry (green background header) and a JSON dump of every script with `name`, `tags`, `isGlobal` (`global`/`local`), `filepath`, and `description`.
- **view json** — opens `scripts.json` in your chosen editor.
- **quick list** — prints just the script names in green, one per line.

## 5. Copy script to clipboard

Pick a script; its file contents are copied to the system clipboard via:

| Platform | Command |
|---|---|
| macOS | `pbcopy` |
| Windows | `clip` |
| Linux | `xclip -selection clipboard`, falling back to `wl-copy` (error if neither is installed) |

## 6. Open script in editor

Pick a script, then choose an editor:

- **GUI editors:** `code` (VS Code), `cursor` (Cursor), or the OS default (`open` on macOS, `start` on Windows, `xdg-open` on Linux) — spawned detached, GSM exits immediately.
- **Terminal editors:** `nano`, `vi`, `vim` — opened inside a *new* terminal window:
  - macOS: via `osascript` → Terminal
  - Linux: first available of `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal`, `xterm`
  - Windows: `cmd /c start cmd /c <editor> "<path>"`

## 7. Quit

Confirms ("are you sure you want to quit?") before exiting with `Goodbye!`. SIGINT errors that surface through the action flow are caught in `main.ts` and exit with `Goodbye!` as well.

---

## Tips & limitations

- **Name constraints:** no spaces or special characters in script names — this keeps them shell-safe and file-path-safe.
- **After PATH changes:** `source` your profile or open a new terminal before using a newly global script.
- **Tags are global:** the registry in `scripts.json` accumulates every tag ever used; it's the master list shown by `list scripts`.
- **Renaming a global script:** only the file is renamed (the folder on your `$PATH` keeps its old name). Until this is fixed, prefer creating a new script and deleting the old one if you need a different invocation name. See [Known issues](development.md#known-issues).
