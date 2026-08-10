# Architecture

GSM is a single-process, menu-driven terminal application written in Deno 2 + TypeScript. There is no framework, no server, and no database — the entire app is:

- an **interactive shell** (`main.ts` + `api/cliUtilities.ts`),
- a **domain model** with reactive state (`api/ScriptModel.ts` + `api/patterns.ts`),
- and a thin **infrastructure layer** for the filesystem, PATH, clipboard, and subprocesses (`api/FileManager.ts`, `api/CLI.ts`, `api/tags.ts`, `globals.ts`).

```
┌──────────────────────────────────────────────────────────┐
│ main.ts  (entry point + all action handlers)             │
│   chooseAction() ──► create/delete/edit/list/copy/open   │
└───────┬──────────────────────────────────────────────────┘
        │ uses
        ▼
┌───────────────────┐   ┌──────────────────┐   ┌───────────────────┐
│ ScriptsModel      │──►│ PathsHandler     │   │ cliUtilities.ts   │
│ (reactive state)  │   │ (path math)      │   │ prompts/spinners  │
└───────┬───────────┘   └──────────────────┘   └───────────────────┘
        │ reads/writes
        ▼
┌───────────────────┐
│ ScriptsJSONHandler│  ──►  <root>/scripts.json
└───────────────────┘
        │ coordinates
        ▼
┌───────────────────┐   ┌───────────────────┐
│ FileManager       │   │ CLI (platform)    │
│ FS + PATH editing │   │ clipboard/shell   │
└───────────────────┘   └───────────────────┘
        └──────────►  <root>/scripts/<name>-<id>/<name>
```

## Module responsibilities

### `main.ts` — orchestration (entry point)
- Bootstraps the model layer: `PathsHandler` → `ScriptsJSONHandler` → `ScriptsModel`.
- `chooseAction()` renders the main menu and dispatches to a handler per action.
- Contains **all** interactive action flows: `createScript`, `deleteScript`, `editScript`, `listScripts`, `copyScriptToClipboard`, `openScriptInEditor`, `quit`, plus the shared `chooseScript()` picker and `openPathInEditor()` helper.
- Dispatches `gsm <filepath> [--global]` to the existing-script registration service before starting the interactive menu.
- Handles `SIGINT` (prints `Goodbye!` and exits).
- Runs only when executed directly (`if (import.meta.main)`), so modules can be imported in tests without side effects.

### `globals.ts` — configuration
- Computes `rootPath` from `ROOT_FOLDER` env var (default: `~/.global_scripts_manager`).
- Exports `globals.scriptsPath` (`<root>/scripts`) and `globals.jsonFolderPath` (`<root>`).

### `api/commandArgs.ts` — non-interactive argument parsing
- Parses the optional filepath and `--global` flag for existing-script registration.
- Rejects unknown flags, duplicate flags, multiple filepaths, and missing filepaths.

### `api/scriptRegistration.ts` — existing-script import
- Validates a regular source file and a shell-safe filename stem.
- Copies it into GSM-managed storage, persists metadata, and optionally adds the managed folder to PATH.
- Rolls back the model and managed folder when registration fails.

### `api/CLI.ts` — platform & process utilities
- Platform detection: `isLinux`, `isWindows`, `isMacOS`.
- Shell detection: `getShell()` (zsh/bash/powershell/cmd/sh) via `SHELL`/`PSModulePath`.
- Clipboard: `copyToClipboard()` (`pbcopy` / `clip` / `xclip`→`wl-copy`).
- Process helpers: `linux_sync()` (blocking), `linux()` (async shell), `cmd()` (async executable), `openInNewTerminal()` (per-OS terminal spawning via AppleScript on macOS).
- Also exports `LinuxError` for command failures.

### `api/FileManager.ts` — filesystem + PATH
- `FileManager` static class: `exists`, `removeFile`, `removeDirectory`, `renameFile`, `createFile`, `createDirectory`, `readFile`, `listFiles`, `listDirectories`, `copyFile`, `moveFile`, `getFileSize`.
- Module functions for PATH management: `getShellProfileContents()` (finds the right profile per shell), `addToPath(folderPath)`, `removeFromPath(folderPath)`.
- `upsertFolder(folderPath)` — create directory if missing.
- `createScriptFile(filepath)` — writes the starter template (`#!/bin/bash\necho 'hello'` mode `0o777`, or `Write-Host 'hello'` with `.ps1` suffix on PowerShell).

### `api/ScriptModel.ts` — domain model
- `Script` interface (see [Data Model](data-model.md)).
- `PathsHandler` — path math: script filepath `<root>/scripts/<name>-<id>/<name>`, script folder, and `scripts.json` path.
- `ScriptsModel` — in-memory, reactive collection: `addScript`, `editScript`, `deleteScriptByID`, `getScriptByID`, `queryScripts`, `isScriptNameUnique`, `getAddRunScriptInfo` (helper for recording a run + log entry), `onScriptsChange` (effect hook).
- `ScriptsJSONHandler` — persistence: `loadScriptsFromFile`, `writeScriptsToFile`, `addTags`, `getTags`. Owns the global tag registry (`Set<string>`) persisted under `metadata.tags`.

### `api/patterns.ts` — reactive primitives
A small SolidJS-style reactivity kit used by `ScriptsModel`:
- `createSignal(value)` → `[read, write]` — reads register the current running effect as a subscriber; writes re-run subscribers.
- `createEffect(cb)` — runs `cb` immediately and re-runs it whenever signals it read change.
- `createMemo(cb)` — derived value that recomputes via an effect.
- `StateManager<T>` / `createReactiveProxyMultipleProps()` — property-keyed subscriptions over a Proxy (used for `state.x`-style reactivity).
- `withImmutable(obj, cb)` — shallow-copies before mutating.

`ScriptsModel` keeps `#scripts` private and mirrors it into a signal; every internal setter calls `setScriptsSignal`, so effects subscribed via `onScriptsChange` fire on any change.

### `api/tags.ts` — tag helpers
- `parseTags("a, b")` → `["a", "b"]` (trim + split).
- `getTags()` — interactive: confirm + comma-separated input, returns de-duplicated array.
- `editTags(currentTags)` — interactive replacement of the full tag list.

### `api/cliUtilities.ts` — UI kit
- `showQuickPick(choices, message, default)` — inquirer list prompt.
- `getConfirm(message)` — inquirer confirm.
- `getInput(message, { required })` — text input with empty-string validation.
- `showLoader(text)` — ora spinner with `stop/succeed/fail/update` controls.
- `gradientText(text)` — figlet + gradient banner (currently unused by the main flow).
- `TextStreamer(delayMs, chunkSize)` — streams text character-by-character (used for the welcome message); bypassed when `IN_DOCKER` is set.
- `getTextChunks(text, chunkSize)` — generator helper (the tested unit).

## Key flows

### Create
```
prompt name → validate regex → collect tags → ScriptsModel.addScript
  → FileManager.upsertFolder(folder) → createScriptFile (template)
  → optional description → optional addToPath (PATH profile edit + isGlobal=true)
  → ScriptsJSONHandler.writeScriptsToFile
```

### Edit
```
choose script → loop { edit name | edit tags | add/remove from path | edit description }
  → "save changes" → writeScriptsToFile
```
In-place mutations (file rename, PATH edits) happen immediately; JSON persistence happens only on **save changes**.

### Delete
```
choose script → confirm logs → confirm file/folder → removeFromPath if global
  → remove log files / folder → ScriptsModel.deleteScriptByID → writeScriptsToFile
```

## Persistence contract

- `scripts.json` is the single source of truth on disk, schema: `{ metadata: { tags: string[] }, scripts: Script[] }`.
- Every successful mutation ends in `writeScriptsToFile(scriptModel.scripts)`.
- The global tag registry lives on `ScriptsJSONHandler.tags` and is seeded from `metadata.tags` on load; new tags are merged via `addTags`.

## Design notes / trade-offs

- **No external storage**: JSON file + files-on-disk is deliberate — scripts stay inspectable and editable by hand.
- **Reactive model without a framework**: signals/effects keep `main.ts` decoupled from manual UI-state sync; today the only consumer is `onScriptsChange`, so the machinery is partly dormant.
- **Cross-platform via thin wrappers**: all OS-specific behavior is concentrated in `CLI.ts` and `FileManager.ts`; keep it that way.
- **PATH via shell profiles** (rather than symlinks) makes removal clean but requires users to `source` their profile after changes.
