# Global Scripts Manager — Improvement Roadmap

This roadmap identifies features and engineering improvements that would make GSM more useful, safer, and easier to adopt. It is based on the current implementation, model fields, documented limitations, distribution workflow, and likely user needs.

## Product direction

GSM currently works primarily as an interactive script catalog: users create, edit, list, copy, and open scripts. The strongest next step is to make it a dependable **cross-platform script runner and launcher** while preserving the simple interactive UI.

> **Current-state note:** GSM does not currently provide `gsm run`, `gsm --version`, or a subcommand parser. The command examples in this document are proposed interfaces, not currently available commands. The release workflow now provides six binaries, checksum assets, a Unix installer, and Homebrew formula generation; signed releases and a dedicated Homebrew tap remain future hardening work.

A useful product progression is:

1. **Reliable foundation** — protect user data and make existing actions predictable.
2. **Script execution** — make GSM useful every day, not just as a script organizer.
3. **Fast discovery** — find and launch scripts with minimal interaction.
4. **Automation and portability** — support schedules, environments, backups, and team sharing.
5. **Polished distribution** — make installation, upgrades, and support trustworthy.

---

## Highest-priority opportunities

### 1. Add script execution and run history

**User value:** Very high  
**Effort:** Medium  
**Suggested priority:** P0

The model already contains `lastRun`, `logs`, and `getAddRunScriptInfo()`, but execution is not connected to the current menu. Wire this into the app first.

Suggested behavior:

- Add a `run script` action to the main menu.
- Let users choose a script, optionally enter arguments, and select a working directory.
- Execute through the existing platform helpers in `api/CLI.ts` rather than invoking shell commands directly.
- Capture start time, end time, exit code, stdout, stderr, and duration.
- Store run records separately from script metadata if the history becomes large.
- Offer `run again` from the recent-history view.
- Add clear foreground/background behavior and cancellation with Ctrl-C.
- Never interpolate user-provided arguments into a shell command string without safe argument handling.

A future non-interactive form could be:

```text
gsm run <script-name> -- [arguments]
```

This is the feature most likely to turn GSM into a daily-use tool.

### 2. Add a real command-line mode alongside the interactive mode

**User value:** Very high  
**Effort:** Medium/high  
**Suggested priority:** P0/P1

The interactive menu is approachable, but it prevents scripting GSM itself. Add a small command parser while keeping the menu as the default when no command is supplied.

Useful commands:

```text
gsm list

gsm search <query>

gsm run <name> -- <args>

gsm show <name>

gsm create <name>

gsm edit <name>

gsm delete <name>

gsm path add <name>

gsm path remove <name>

gsm export <file>

gsm import <file>

gsm completions <shell>
```

Also support:

- `--json` for machine-readable output.
- `--quiet` for scripts and CI.
- `--verbose` or `--debug` for diagnostics.
- Explicit exit codes for missing scripts, invalid input, execution failures, and interrupted runs.
- `--no-color` for redirected output and accessibility.

Keep command parsing separate from business logic so the existing menu can reuse the same service functions.

### 3. Fix data safety and add schema migrations

**User value:** Very high  
**Effort:** Medium  
**Suggested priority:** P0

GSM stores important user data in JSON. A process interruption during a write should not destroy the script index.

Implement:

- Preserve compatibility with the existing `scripts.json` schema and `<name>-<id>` script directories while introducing migrations.
- An explicit `schemaVersion` in `scripts.json`.
- Sequential migration functions for older schemas.
- Atomic writes: write a temporary file in the same directory, flush/close it, then rename it into place.
- A timestamped backup before destructive migrations or large rewrites.
- Recovery from a corrupt primary file by trying the newest valid backup.
- A lock or conflict strategy if two GSM processes write at the same time.
- Clear error messages that include the affected file and recovery instructions.

Add commands such as:

```text
gsm backup create
gsm backup list
gsm backup restore <backup-file>
gsm doctor
```

`doctor` should validate the JSON schema, script paths, PATH entries, permissions, and stale log references.

### 4. Improve search, filtering, and presentation

**User value:** High  
**Effort:** Low/medium  
**Suggested priority:** P1

`ScriptsModel.queryScripts()` and tags already provide a foundation, but the current UI does not expose a powerful discovery workflow.

Add:

- Search by name, description, and tags.
- Filters for global/local, pinned/unpinned, recently used, and shell/platform.
- Sort by name, created date, last run, or most used.
- A quick-launch mode that searches as the user types.
- A compact list view instead of printing raw JSON by default.
- A detailed show view for one script.
- A tag-management screen to rename, merge, and remove unused tags.
- Pinned scripts at the top of menus.
- Recent and frequently run sections.

This should reuse the model query functions rather than adding separate filtering logic to every menu.

### 5. Fix rename semantics, especially for global scripts

**User value:** High  
**Effort:** Medium  
**Suggested priority:** P0/P1

The current rename flow renames the script file but leaves the containing `<name>-<id>` directory unchanged. Because the directory is what is added to PATH, a renamed global script can retain stale PATH behavior.

Choose one consistent strategy:

- Rename the directory and file together, updating PATH entries safely; or
- Create a new identity directory and remove the old directory only after the new state is valid.

The operation should:

- Detect collisions before changing anything.
- Preserve the script ID or explicitly document when identity changes.
- Update metadata and PATH atomically as far as possible.
- Roll back the file operation if the metadata update fails.
- Test local and global rename flows on macOS, Linux, PowerShell, and cmd.

### 6. Add first-class script metadata

**User value:** High  
**Effort:** Medium  
**Suggested priority:** P1

Expand the script model only where it directly improves execution and organization:

- Shell/interpreter (`bash`, `zsh`, ` PowerShell`, Python, Node, etc.).
- Arguments or argument hints.
- Working directory.
- Environment variables, with secret values excluded from normal display/export.
- Required tools or dependencies.
- Platform availability.
- Timeout and retry policy.
- Whether the script is pinned or hidden.
- Created/updated timestamps.
- A short usage/help text.

Use an explicit schema version before adding several new fields. Avoid silently changing existing script files.

---

## Medium-term features

### 7. Scheduling and automation

The model already has a `schedule` field, but there is no scheduling UI or execution service.

A safe design would:

- Start with exporting schedules to the native scheduler rather than implementing a daemon.
- Support macOS/Linux cron or launchd and Windows Task Scheduler.
- Show the generated schedule before installation.
- Provide `schedule add`, `schedule list`, and `schedule remove` commands.
- Store a stable schedule ID and the exact generated command.
- Add logs and last-result status for scheduled runs.
- Clearly warn that scheduled execution uses a different environment and PATH than an interactive shell.

A background daemon can come later; it adds lifecycle, permissions, locking, and upgrade complexity.

### 8. Backup, import, export, and sharing

Users should be able to move their script library between machines.

Implement export formats with different safety levels:

- A full archive containing script bodies and metadata.
- A metadata-only export.
- A portable directory or tarball.
- A redacted export that omits environment secrets and local absolute paths.

Import should support:

- Preview/dry-run mode.
- Collision policy: skip, replace, rename, or ask.
- Validation before writing.
- Schema migration.
- A rollback point.

Document what is and is not exported, especially PATH entries, credentials, logs, and editor settings.

### 9. Shell completions and aliases

Add completion generation for Bash, Zsh, Fish, and PowerShell. Completion should include:

- Commands.
- Script names.
- Tags.
- Options.

Consider a small built-in command such as:

```text
gsm completions zsh
```

Also consider an optional alias/launcher mode that creates lightweight shims in a user-controlled directory, rather than adding every script directory separately to PATH.

### 10. Safer PATH management

PATH editing is powerful but currently profile-oriented and easy to misunderstand.

Improve it by:

- Showing the exact line before writing it.
- Using a clearly marked GSM-managed block in each profile.
- Avoiding duplicate or stale entries.
- Supporting a dedicated GSM bin directory with generated shims.
- Providing `path status`, `path repair`, and `path remove-all`.
- Handling paths containing spaces and shell-special characters correctly.
- Testing profiles without modifying a user's real profile.
- Explaining that existing shells need to be restarted or reloaded.

A managed shim directory is likely safer than adding one folder per script to PATH.

### 11. Better editor and shell configuration

Replace implicit platform guesses with explicit, inspectable configuration:

- `GSM_EDITOR` and `GSM_TERMINAL` overrides.
- Per-script editor preference.
- A config command to show detected shell, editor, terminal, data root, and PATH profile.
- Better handling when an editor or terminal is missing.
- Consistent prompt helpers instead of mixing raw `prompt()` with inquirer.

A `gsm config` command could show and update these values without requiring users to edit JSON manually.

### 12. Run logs and retention policies

The existing log references can become difficult to manage over time.

Add:

- A clear log directory layout.
- `logs list`, `logs show`, and `logs clear` commands.
- Retention by count or age.
- Log size limits and rotation.
- Separate stdout/stderr or an explicitly combined stream.
- A run summary with exit code and duration.
- Redaction guidance for secrets that scripts may print.

Avoid storing unbounded run history inside the main `scripts.json` file.

### 13. Dry-run and undo for destructive operations

Deletion, PATH changes, imports, renames, and migrations should support:

```text
gsm delete foo --dry-run
gsm path add foo --dry-run
gsm import backup.json --dry-run
```

Add a short-lived undo mechanism for the last destructive operation, backed by the same backup/transaction system. At minimum, move deleted script folders to a GSM trash directory before permanent deletion.

### 14. Improve errors and diagnostics

Replace scattered direct `console.log` error messages with a consistent error model:

- User-friendly message on stderr.
- Stable error code for command mode.
- Optional cause/details in debug mode.
- Suggested remediation.
- No stack trace unless verbose mode is enabled.

Add `gsm doctor` to diagnose:

- Missing data directories.
- Invalid JSON.
- Broken script file paths.
- Missing executable permissions.
- Missing clipboard tools.
- PATH profile problems.
- Unsupported shell/editor combinations.
- Incompatible schema versions.

---

## Distribution and security improvements

### 15. Signed releases and stronger installer trust

The installer already verifies SHA-256 checksums, which protects against accidental corruption but does not independently authenticate the checksum file if both are downloaded from the same release.

Consider:

- Signing release checksums with a maintained signing key.
- Publishing a documented public key or verification method.
- Verifying release provenance through GitHub Actions attestations.
- Pinning third-party GitHub Actions to reviewed commit SHAs.
- Adding a version command that reports the embedded release version and commit/tag.
- Testing installer behavior for unsupported OS/CPU, missing utilities, failed downloads, and checksum mismatches.

Do not add an automatic self-update that executes downloaded code without a clear verification step.

### 16. Improve Windows installation

The current `curl | sh` installer intentionally targets macOS/Linux. Add a Windows-native path:

- PowerShell installer using `irm ... | iex` only if its safety and verification story is equally clear; a downloaded `.ps1` file with reviewable commands is safer.
- Windows package-manager support such as Scoop or WinGet.
- PATH setup for the installed executable.
- Authenticode signing if Windows distribution becomes a major channel.

### 17. Make Homebrew distribution easier

The current formula is generated during tagged releases and pushed to `Formula/gsm.rb` on `main`. This can conflict with branch protection or race with concurrent changes. A dedicated `homebrew-gsm` tap repository would provide the conventional consumer command:

```text
brew install aadilmallick/gsm/gsm
```

If a separate tap is created:

- Keep the formula update workflow in the application repository or tap repository, but avoid races with protected `main`.
- Open a pull request rather than force-pushing formula changes to a protected branch.
- Test each architecture's URL, checksum, and installed executable.
- Keep formula versions tied to immutable release tags.

### 18. Add version and compatibility reporting

Expose:

```text
gsm --version
gsm doctor
gsm config show
```

Include GSM version, Deno/runtime version if relevant, operating system, CPU architecture, data-root path, and detected shell. This will make bug reports much easier to diagnose.

---

## Quality and engineering improvements

### 19. Expand automated tests

The repository currently has very limited test coverage. Add tests for:

- Script creation, editing, deletion, and duplicate-name validation.
- Querying by name, description, and tags.
- Schema migration and malformed JSON recovery.
- Atomic persistence and backup creation.
- Rename behavior for local and global scripts.
- PATH profile insertion/removal using temporary fixture files.
- Shell and operating-system detection.
- Argument passing and execution result handling.
- Installer architecture mapping using mocked `uname` results.
- Formula generation and checksum-to-asset mapping.

Prefer isolated temporary roots and fixture profiles. Never modify a developer's real shell profile in tests.

### 20. Add CI quality gates without widening unrelated scope

The project currently documents known repository-wide formatting and lint failures. Avoid making every CI build depend on a large unrelated formatting refactor, but add targeted quality checks for new areas:

- `deno check main.ts main_test.ts`.
- `deno test -A main_test.ts`.
- Shell syntax checks for installer scripts.
- YAML validation.
- Formula syntax/audit in a Homebrew-capable job.
- Cross-compilation checks for all six targets.
- Installer smoke tests using local fixture servers or mocked downloads.

Later, make `deno fmt` and `deno lint` clean in a dedicated change and add a single `deno task check`.

### 21. Refactor business logic out of `main.ts`

`main.ts` currently contains nearly all action handlers. As command mode and execution arrive, it will become difficult to test and maintain.

A gradual split could be:

- `services/ScriptService.ts` — create/edit/delete/rename/run.
- `services/PathService.ts` — PATH and shim management.
- `services/BackupService.ts` — export/import/migrations.
- `commands/` — non-interactive command handlers.
- `ui/` — interactive prompts and views.
- `main.ts` — bootstrap and dispatch only.

Keep `ScriptsModel` as the domain state layer and preserve the existing storage layout during the refactor.

### 22. Add consistent output contracts

Interactive output can remain colorful, but command output should be predictable:

- Human output on stdout.
- Errors on stderr.
- JSON output with documented shapes.
- Stable exit codes.
- No progress animation when output is not a TTY.
- `--no-color` and `--quiet` support.

This enables shell scripts, CI jobs, editor integrations, and future GUI clients.

---

## Suggested implementation sequence

### Phase 1 — reliability and core usefulness

1. Fix global-script rename behavior.
2. Add schema versioning, atomic writes, and automatic backups.
3. Wire up `run script` with safe argument handling and basic run history.
4. Add model, filesystem, and platform tests.
5. Add `--version` and `gsm doctor`.

### Phase 2 — discovery and automation

1. Add command mode while retaining the interactive menu.
2. Add search, filters, pinned scripts, recent scripts, and JSON output.
3. Add shell completions.
4. Add logs list/show/retention.
5. Add dry-run and trash/undo behavior.

### Phase 3 — portability and power-user workflows

1. Add export/import with preview, collision handling, and migrations.
2. Add environment variables, working directories, interpreter metadata, and timeouts.
3. Add native scheduler integration.
4. Add a managed shim directory and safer PATH repair tools.
5. Add Windows package-manager support.

### Phase 4 — distribution hardening

1. Add signed checksums or release attestations.
2. Add installer smoke tests and release verification.
3. Move Homebrew formula maintenance to a dedicated tap or PR-based update flow if the project gains users.
4. Add version reporting, support diagnostics, and a documented compatibility policy.

---

## Features to avoid or defer

- A cloud database or hosted account system before local workflows are mature.
- Telemetry by default; script names, paths, and output can contain sensitive information.
- A long-running daemon before native scheduler export and a clear locking model exist.
- A complex plugin system before the command/service boundaries stabilize.
- Automatic script execution from untrusted repositories without explicit confirmation and sandboxing guidance.
- A self-updater that downloads and executes unverified binaries.

The best near-term investment is not adding more metadata fields. It is making the existing script lifecycle safe, executable, searchable, testable, and scriptable from a terminal.