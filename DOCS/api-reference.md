# API Reference

Module-by-module reference of the public symbols. Paths are relative to the repo root. This documents the code as it exists today; for the data structures, see [Data Model](data-model.md).

---

## `globals.ts`

Global path configuration.

| Export | Type | Description |
|---|---|---|
| `globals` | `{ scriptsPath: string; jsonFolderPath: string }` | `scriptsPath` = `<root>/scripts`, `jsonFolderPath` = `<root>` where `<root>` is `$ROOT_FOLDER` or `~/.global_scripts_manager` |

---

## `api/CLI.ts`

Platform, shell, clipboard, and process utilities. **Default export** `CLI` (static class), plus `LinuxError`.

### `CLI` (default export)

| Member | Signature | Description |
|---|---|---|
| `isLinux()` | `() => boolean` | True on Linux |
| `isWindows()` | `() => boolean` | True on Windows (`win32`) |
| `isMacOS()` | `() => boolean` | True on macOS (`darwin`) |
| `getShell()` | `() => string` | Detects `zsh`/`bash`/`powershell`/`cmd`/`sh` from `SHELL` and platform |
| `getAbsolutePath(filePath)` | `(string) => string` | Joins `__dirname` with a normalized relative path |
| `copyToClipboard(text)` | `async (string) => Promise<void>` | Copies text to clipboard: `pbcopy` (macOS), `clip` (Windows), `xclip -selection clipboard` → `wl-copy` (Linux). Rejects if no clipboard tool is found or the command fails |
| `linux_sync(command, args?)` | `(string, string[]) => string` | Blocking `spawnSync`; throws `LinuxError` on stderr/non-zero |
| `cmd(filepath, command, options?)` | `(string, string, ProcessOptions?) => Promise<string>` | Runs an *executable* with a command string (tokenized, quotes stripped) via `execFile`; `maxBuffer` 500 MB |
| `linux(command, options?)` | `(string, ProcessOptions?) => Promise<string>` | Runs a command through the shell (`spawn` with `shell: true`); `quiet: false` mirrors stdout/stderr to console |
| `openInNewTerminal(editor, filePath)` | `(string, string) => void` | Opens a terminal editor in a new window: macOS via `osascript`/Terminal; Linux via the first available of `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal`, `xterm`; Windows via `cmd /c start cmd /c ...` |

`ProcessOptions` = `{ cwd?: string; quiet?: boolean; detached?: boolean }` (quiet is used by `linux()`).

### `LinuxError`

`class LinuxError extends Error` — thrown by the `linux*` helpers when a command fails. Message: `Running the '<command>' command caused this error`; constructor logs `extraData` (stderr).

---

## `api/FileManager.ts`

Filesystem helpers (static `FileManager` class), PATH-profile editing, and script scaffolding.

### `FileManager` (static class)

| Method | Signature | Description |
|---|---|---|
| `exists` | `async (filePath) => Promise<boolean>` | Path existence check (via `fs.access`) |
| `removeFile` | `async (filepath) => Promise<void>` | Removes a file if it exists |
| `removeDirectory` | `async (directoryPath) => Promise<void>` | Recursive, forced removal if it exists |
| `renameFile` | `async (oldPath, newPath) => Promise<void>` | Renames; throws `File not found: <path>` if source missing |
| `createFile` | `async (filepath, content, { override? }) => Promise<void>` | Writes a file; if `override` is true and the file exists it is deleted first |
| `createDirectory` | `async (directoryPath, { overwrite? }) => Promise<void>` | Creates recursively; with `overwrite` it wipes and recreates |
| `readFile` | `async (filepath) => Promise<string>` | UTF-8 read; throws if missing |
| `listFiles` | `async (directoryPath) => Promise<string[]>` | File names in a directory |
| `listDirectories` | `async (directoryPath) => Promise<string[]>` | Directory names in a directory |
| `copyFile` | `async (sourcePath, destinationPath) => Promise<void>` | Copies a file |
| `moveFile` | `async (sourcePath, destinationPath) => Promise<void>` | Renames (move) |
| `getFileSize` | `async (filepath) => Promise<number>` | Byte size of a file |

### Module functions

| Function | Signature | Description |
|---|---|---|
| `addToPath` | `async (folderPath) => Promise<void>` | Appends the PATH export line for `folderPath` to the detected shell profile (skips if already present); prints `source` instructions |
| `removeFromPath` | `async (folderPath) => Promise<void>` | Removes the exact PATH line it previously wrote |
| `upsertFolder` | `async (folderPath) => Promise<void>` | `mkdir -p` style creation (no-op if the path already exists) |
| `createScriptFile` | `async (filepath) => Promise<string>` | Writes the starter template; returns the final path (appends `.ps1` on PowerShell) |

---

## `api/ScriptModel.ts`

Domain model: types, reactive collection, path math, JSON persistence.

### `Script` (interface)

See [Data Model](data-model.md) for the full field reference.

### `PathsHandler`

`constructor(jsonfolderpath: string, scriptsPath: string)`

| Member | Description |
|---|---|
| `getPathForScript(id, name)` | `scriptsPath/<name>-<id>/<name>` |
| `getFolderPathForScript(script)` | `dirname(script.filepath)` — the folder added to PATH |
| `get jsonFilePath` | `jsonfolderpath/scripts.json` |

### `ScriptsModel`

`constructor(pathsHandler, scripts = [])` — wraps `#scripts` in a signal (see `patterns.ts`).

| Member | Description |
|---|---|
| `get scripts` | Current script array (readonly access pattern — mutate via the methods) |
| `isScriptNameUnique(name)` | True when no script has that `name` |
| `addScript({ name, tags?, isGlobal?, isPinned?, schedule? })` | Generates `id` + `filepath`, initializes defaults, appends, returns the new `Script` |
| `editScript(script, data)` | Merges `data` into the script by `id`; returns the updated record |
| `queryScripts(cb)` | `filter` over the collection |
| `getScriptByID(id)` | First match or `undefined` |
| `getAddRunScriptInfo(script, logPath?)` | Returns a copy stamped with `lastRun` (now) and an appended log record |
| `deleteScriptByID(id)` | Removes by id, returns the removed script (or `null`) |
| `onScriptsChange(cb)` | Subscribes an effect to collection changes |

### `ScriptsJSONHandler`

`constructor(pathsHandler)` — owns the global tag registry.

| Member | Description |
|---|---|
| `tags` | Public `Set<string>` (global tag registry) |
| `getTags()` | Array copy of the registry |
| `addTags(tags)` | Merges new tags into the registry |
| `loadScriptsFromFile()` | `async` — reads/parses `scripts.json`, seeds the registry; returns `{ metadata, scripts }` or `null` if the file is missing/corrupt |
| `writeScriptsToFile(scripts)` | `async` — ensures the folder exists and writes the full JSON payload |

---

## `api/patterns.ts`

Reactive primitives (SolidJS-style).

| Export | Description |
|---|---|
| `createSignal<T>(value)` | `[read, write]` tuple. Reads during an effect register that effect; writes re-run registered effects |
| `createEffect(cb)` | Runs `cb` immediately and re-runs it when signals it read change |
| `createMemo<T>(cb)` | Derived signal that recomputes via an effect |
| `StateManager<T>` | `constructor(state)`; `onChange(key, cb)`; public `state` (a Proxy). Calls the callback for the changed key on every assignment |
| `createReactiveProxyMultipleProps<T>(state, onSet)` | Proxy where every `set` triggers `onSet(target, key, value)` |
| `withImmutable<T>(obj, cb)` | Shallow-copies `obj`, applies `cb`, returns the copy |

---

## `api/tags.ts`

| Export | Signature | Description |
|---|---|---|
| `parseTags` | `(tags: string) => string[]` | Splits a comma-separated string, trims each entry |
| `getTags` | `async () => Promise<string[]>` | Interactive: confirm → comma-separated input → de-duplicated tags |
| `editTags` | `async (currentTags: string[]) => Promise<string[]>` | Interactive replacement of the full tag list (old tags shown as a hint) |

---

## `api/cliUtilities.ts`

UI kit built on `inquirer`, `ora`, `figlet`, `gradient-string`.

| Export | Signature | Description |
|---|---|---|
| `showQuickPick<T>` | `async (choices: readonly string[], message?, default?) => T[number] \| undefined` | inquirer `list` prompt |
| `getConfirm` | `async (message: string) => Promise<boolean>` | Yes/no prompt |
| `getInput` | `async (message, { required = true }) => Promise<string>` | Text input; validate rejects empty strings |
| `showLoader` | `(text) => { stop, succeed(text?), fail(text?), update(text) }` | ora spinner controls |
| `gradientText` | `(text) => Promise<unknown>` | figlet banner with gradient (prints to stdout) |
| `delay` | `(ms) => Promise<void>` | Sleep helper |
| `getTextChunks` | `(text, chunkSize) => Generator<string>` | Yields fixed-size chunks of a string |
| `TextStreamer` | `class` — `constructor(delayMs, chunkSize = 1)`; `async stream(text)` | Writes text chunk-by-chunk with a delay; used for the welcome message |

---

## `main.ts`

The entry point. Not a library — but it exports nothing and runs on `import.meta.main`. Top-level flow:

1. Build `PathsHandler` → `ScriptsJSONHandler` → load → `ScriptsModel`.
2. `chooseAction()` shows the main menu and dispatches.

Action handlers (module-internal): `createScript`, `deleteScript`, `editScript`, `listScripts`, `copyScriptToClipboard`, `openScriptInEditor`, `quit`, plus helpers `chooseScript()` and `openPathInEditor(path)`.

## `main_test.ts`

Tests. Currently a single `Deno.test` covering `getTextChunks("ohh my god", 2)` → 5 chunks. Uses `@std/assert`. **Must be run with `-A`** (see [Development](development.md#testing)).
