# Development

Everything a contributor needs to work on GSM. For AI agents, the condensed version lives in [`AGENTS.md`](../AGENTS.md).

## Tooling

The non-interactive registration mode is:

```bash
gsm <filepath> [--global]
```

It is implemented by `api/commandArgs.ts` and `api/scriptRegistration.ts`; the interactive menu remains the default when no arguments are provided. Registration copies an existing regular file into `<root>/scripts/<name>-<id>/<name>`, persists the metadata, and optionally calls the existing `addToPath` helper for the managed directory.


- **Deno 2.x** (only runtime dependency). No Node/npm install step — npm packages (`ora`, `inquirer`, `@inquirer/prompts`, `gradient-string`, `figlet`) are pulled at runtime via `npm:` specifiers and locked in `deno.lock`.
- **VS Code**: `.vscode/settings.json` enables the official Deno extension (`"deno.enable": true`).
- **No formatter/linter config** — `deno fmt` and `deno lint` run with Deno defaults. ⚠️ Neither passes on the existing codebase today (17 unformatted files; 34 lint problems — see [Known issues](#known-issues)).

## Commands

```bash
deno task start               # run the interactive CLI
deno test -A main_test.ts     # run tests  (⚠️ -A is required, see below)
deno check main.ts main_test.ts   # type-check
deno compile -A -o gsm main.ts    # build binary
deno fmt --check               # ⚠️ fails: 17 of 22 files unformatted
deno lint                      # ⚠️ fails: 34 problems (see Known issues)
```

### Why tests need `-A`

`main_test.ts` imports `api/cliUtilities.ts`, which pulls in `chalk` (via `ora`/`gradient-string`). Chalk probes environment variables at import time (e.g. `TF_BUILD`, `AGENT_NAME`), so running `deno test main_test.ts` without permissions fails with:

```
error: (in promise) NotCapable: Requires env access to "TF_BUILD", run again with the --allow-env flag
```

Use `deno test -A ...` (or add `--allow-env`) when running tests.

## Development workflow

1. **Explore first** — see [Architecture](architecture.md) for the module map and data flow.
2. **Make the change** following the conventions in `AGENTS.md` (reactive model, `writeScriptsToFile` on every mutation, `FileManager` for FS, `CLI` for platform logic).
3. **Validate:**
   ```bash
   deno fmt --check && deno lint    # ⚠️ both currently fail repo-wide — keep your new code clean
   deno test -A main_test.ts
   deno check main.ts main_test.ts
   ```
4. **Manual smoke test** the interactive flow with `deno task start`. For scripting a quick run non-interactively, `ROOT_FOLDER=/tmp/gsm-dev deno run -A main.ts` points data away from your real `~/.global_scripts_manager`.

> 💡 **Don't test PATH edits on your real profile** during development. Use a scratch `ROOT_FOLDER` and be ready to remove the injected `export PATH=...` line from your shell profile.

## Testing

- Test file: `main_test.ts` (Deno's built-in test runner, `@std/assert`).
- Registration tests cover argument parsing and local import/persistence using a temporary data root.
- Test naming/structure: `Deno.test(async function name() { ... })`.
- There is currently **one** test (chunking in `TextStreamer`). The model (`ScriptsModel`, `PathsHandler`, `ScriptsJSONHandler`), tag parsing, and platform utilities are all untested — good candidates for expansion. Note `ScriptsModel` and `globals.ts` are already importable without side effects.

## Docker

- `Dockerfile` — `denoland/deno:2.3.5`, copies the repo, `CMD ["deno", "run", "start"]` (Deno 2 resolves `start` as the `deno.json` task).
- `docker-compose.yml` — sets `ROOT_FOLDER=/app/scripts`, `IN_DOCKER=true`, optional `.env`. Uncomment the `volumes:` block to persist data outside the container.
- The `IN_DOCKER` env var switches `main.ts`'s `streamText()` from character-streaming to plain `console.log`.

## CI & releases

### GitHub Pages

The public landing page lives in [`site/index.html`](../site/index.html) and deploys through [`.github/workflows/deploy-pages.yaml`](../.github/workflows/deploy-pages.yaml) on pushes to `main` (or manually with **Run workflow**). For the first deployment, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions** in the repository. The site intentionally uses the pinned Tailwind Play CDN in the browser so it remains a single static HTML file with no frontend build step.

Workflow: `.github/workflows/create_executable.yaml`

Installation assets: `install.sh` and the generated `Formula/gsm.rb`. The source generator at [`scripts/generate_homebrew_formula.sh`](../scripts/generate_homebrew_formula.sh) is intentionally tracked even though runtime-created script files under `scripts/` are ignored; the release job verifies that it exists before generating assets.

The workflow runs tests, then uses a Deno cross-compilation matrix from `ubuntu-latest`:

| Platform | Deno target | Binary |
|---|---|---|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | `gsm-linux-x86_64` |
| Linux ARM64 | `aarch64-unknown-linux-gnu` | `gsm-linux-aarch64` |
| Windows x86_64 | `x86_64-pc-windows-msvc` | `gsm-windows-x86_64.exe` |
| Windows ARM64 | `aarch64-pc-windows-msvc` | `gsm-windows-aarch64.exe` |
| macOS x86_64 | `x86_64-apple-darwin` | `gsm-macos-x86_64` |
| macOS ARM64 | `aarch64-apple-darwin` | `gsm-macos-aarch64` |

Deno downloads the matching standalone runtime for each target, so native Windows and macOS runners are not needed for compilation. The workflow pins Deno `v2.9.3`, which is the minimum version needed for the Windows ARM64 target. The project publishes x86_64 and ARM64 Windows/Linux builds and both macOS architectures.

| Trigger | Behavior |
|---|---|
| Push to `main` | Tests and all six binaries are built; each is uploaded as a 14-day artifact (`gsm-linux-x86_64`, `gsm-linux-aarch64`, `gsm-windows-x86_64`, `gsm-windows-aarch64`, `gsm-macos-x86_64`, `gsm-macos-aarch64`). |
| Pull request targeting `main` | Tests and all six binaries are built and uploaded with the same artifact names. |
| Tag push matching `v*` (for example `v1.2.0`) | Tests and all six binaries are built; the workflow generates `SHA256SUMS` and a Homebrew formula, creates a GitHub Release with generated release notes, attaches all release assets, and updates `Formula/gsm.rb` on `main`. |
| `workflow_dispatch` | Runs the test and build jobs manually; it does not publish a release. |

The release job downloads the immutable matrix artifacts and attaches the binaries to the tag's GitHub Release. It requests `contents: write` only for that job; normal test/build runs use read-only repository permissions. The `deno compile` step also performs strict type-checking; with the `copyToClipboard` fix in place it passes (see [Known issues](#known-issues) for the history).

To create a release, push a version tag after merging the desired commit:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Release assets are intended for end users; workflow artifacts are temporary build outputs available from the Actions run and expire after 14 days.

### Consumer installation

The tagged release job generates a checksum manifest for all six binaries and a Homebrew formula for the four macOS/Linux binaries. The formula is committed to `Formula/gsm.rb` on `main`, turning this repository into a Homebrew tap. Because the repository is not named with Homebrew's conventional `homebrew-*` prefix, consumers add it with its explicit Git URL:

```bash
brew tap aadilmallick/global-scripts-manager https://github.com/aadilmallick/global-scripts-manager.git
brew install gsm
```

The Unix installer is available at `install.sh` and can be run without cloning the repository:

```bash
curl -fsSL https://raw.githubusercontent.com/aadilmallick/global-scripts-manager/main/install.sh | sh
```

The installer supports macOS/Linux x86_64 and ARM64, verifies `SHA256SUMS`, and defaults to `~/.local/bin`. Windows users should use the `.exe` release assets.

## Known issues

Verified against the current code and CI configuration (Deno 2.9.3). Ordered by impact.

### 1. Type errors in `copyToClipboard` (FIXED)
`api/CLI.ts` → `copyToClipboard()` used `stdio: ["piped", "ignore", "pipe"]`. `"piped"` is not a valid `IOType` (should be `"pipe"`), so `spawn` resolved `child` to `never`, producing 9 TS errors (`TS2769`, `TS2339`, `TS7006`) that broke `deno check`, `deno compile`, and the CI compile workflow. **Fixed:** `"piped"` → `"pipe"` — `deno check` and `deno compile` now pass.

### 2. Duplicate-name check in create flow (FIXED)
`main.ts` → `createScript()` used to call `scriptModel.isScriptNameUnique(finalScriptName)` where `finalScriptName` held the *previous* (initially empty) name, not the just-entered `scriptName`, so duplicate display names were accepted. **Fixed:** it now passes the just-entered `scriptName`, so duplicates are rejected with "Script name already exists." (The edit-name path — `editScript` → `editName` — already checked the new name correctly.)

### 3. Tests fail without `-A`
See [Why tests need `-A`](#why-tests-need--a) above.

### 4. First-run ordering dependency
`ScriptsJSONHandler.upsertFolder()` calls `fs.stat()` without a try/catch, so `writeScriptsToFile()` would throw if the root folder doesn't exist. In practice `main.ts` creates the script folder first (`FileManager.upsertFolder` → recursive `mkdir`), which creates the root too — so first-run works. Any refactor that reorders creation (or writes `scripts.json` before the scripts folder) will break first-run.

### 5. Renaming a script renames the file only
`edit name` renames `scripts/<old>-<id>/<old>` → `scripts/<old>-<id>/<new>` but the **folder** keeps the old name. Since the folder is what's on `$PATH`, a renamed global script isn't invocable by its new name (and the old name still points at it). **Fix:** rename the folder as well, or move the file to a new `<new>-<id>/` folder and update PATH.

### 6. Release pipeline scope
The CI pipeline now cross-compiles Linux x86_64/ARM64, Windows x86_64/ARM64, and macOS x86_64/ARM64 binaries. The workflow uses Deno `v2.9.3` because Windows ARM64 support was added in that release; older local Deno versions cannot compile the `aarch64-pc-windows-msvc` target. It creates a GitHub Release only for version tags matching `v*`; ordinary pushes and pull requests produce temporary workflow artifacts instead.

### 7. `deno fmt --check` and `deno lint` fail
17 of 22 files are not `deno fmt`-formatted, and `deno lint` reports 34 problems: 18 `no-unused-vars`, 6 `no-import-prefix`, 5 `no-unversioned-import`, 3 `no-explicit-any`, 2 `require-await`. There is no formatter/linter config (Deno defaults apply). A repo-wide `deno fmt` would be a large diff — worth doing as a separate, dedicated change.

### 8. Minor / dormant code
- Unused imports in `main.ts`: `bgRed`, `yellow`.
- `getAddRunScriptInfo()`, `onScriptsChange()`, `StateManager`, `createMemo`, `withImmutable` are unused by the current main flow (reactive machinery is partly dormant).
- Model fields `isPinned` and `schedule` have no UI.
- `gradientText()` (figlet banner) is exported but unused.
- `main.ts` mixes input styles: Deno's raw `prompt()` for the script name and tag prompts, inquirer for everything else.
- `FileManager.createFile` silently overwrites existing files when `override` is falsy (the flag only matters when `true`); the deletion-if-override branch is redundant with the subsequent write.

## Roadmap ideas (not implemented)

- Wire up script **execution** (`getAddRunScriptInfo` + `lastRun`/`logs` already anticipate it).
- Surface `isPinned` and `schedule` in the UI.
- Add a `deno task check` (fmt + lint + check + test) for one-command validation.
