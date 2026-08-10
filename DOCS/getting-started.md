# Getting Started

This guide covers running **Global Scripts Manager (GSM)** — from source, as a compiled binary, or in Docker.

## Prerequisites

- **Deno 2.x** — [install from deno.com](https://docs.deno.com/runtime/getting_started/installation). Check with:
  ```bash
  deno --version
  ```
  The project targets Deno 2. The CI build uses Deno `v2.9.3` because Windows ARM64 compilation requires Deno 2.9.3 or newer. The Docker image uses `denoland/deno:2.3.5` for runtime development.
- A POSIX shell on Unix/macOS (bash or zsh) or PowerShell/cmd on Windows.

## Register an existing script

After installing GSM, register an existing script in the managed library:

```bash
gsm /path/to/my-script.sh
```

Add `--global` to put the managed script folder on your shell PATH:

```bash
gsm /path/to/my-script.sh --global
```

GSM derives the registered name from the filename, copies the source into managed storage, and writes the metadata to `scripts.json`. The source file is not changed. Names may contain only letters, numbers, hyphens, and underscores.

## Run from source

```bash
git clone <repo-url> global-scripts-manager
cd global-scripts-manager
deno task start          # equivalent to: deno run -A main.ts
```

You'll see the welcome message and the interactive menu:

```
Welcome to Global Scripts Manager. What would you like to do with your scripts today?
? choose an action: (Use arrow keys)
❯ create script
  delete script
  ...
```

> **Note:** `deno run` does not enforce strict type-checking in Deno 2 (use `deno check` for that). First run will prompt you to create a script — the data directory is created on demand.

## Install a prebuilt binary

### macOS/Linux: one-command installer

Install the latest release with:

```bash
curl -fsSL https://raw.githubusercontent.com/aadilmallick/global-scripts-manager/main/install.sh | sh
```

The installer detects the operating system and CPU architecture, verifies the binary against the release `SHA256SUMS`, and installs `gsm` to `~/.local/bin`. Customize it with `INSTALL_DIR` or pin a version with `GSM_VERSION`:

```bash
curl -fsSL https://raw.githubusercontent.com/aadilmallick/global-scripts-manager/main/install.sh | INSTALL_DIR=/usr/local/bin GSM_VERSION=1.0.0 sh
```

Supported installer targets are macOS/Linux x86_64 and ARM64. Windows users should download the Windows `.exe` asset from a Release.

### Homebrew

After a versioned release exists, add the project tap and install GSM on macOS or Linux:

```bash
brew tap aadilmallick/global-scripts-manager https://github.com/aadilmallick/global-scripts-manager.git
brew install gsm
```

The explicit repository URL is required because this repository is not named with Homebrew's conventional `homebrew-*` prefix. Homebrew selects the matching Intel or ARM64 release asset and verifies its SHA-256 checksum. Upgrade later with `brew upgrade gsm`.

## Build a standalone binary

```bash
deno compile -A -o gsm main.ts
./gsm
```

For prebuilt binaries, download the asset for your platform from the [Releases](https://github.com/aadildev/global-scripts-manager/releases) page:

| Platform | Release asset |
|---|---|
| Linux x86_64 | `gsm-linux-x86_64` |
| Linux ARM64 | `gsm-linux-aarch64` |
| Windows x86_64 | `gsm-windows-x86_64.exe` |
| Windows ARM64 | `gsm-windows-aarch64.exe` |
| macOS Intel | `gsm-macos-x86_64` |
| macOS Apple Silicon | `gsm-macos-aarch64` |

On macOS/Linux, make the downloaded file executable before running it:

```bash
chmod +x gsm-<platform>
./gsm-<platform>
```

To make it available system-wide (replace the filename with the asset you downloaded):

```bash
mv gsm-linux-x86_64 /usr/local/bin/gsm   # or any directory already on your PATH
which gsm
```


### Installing the prebuilt binary

Version tags matching `v*` (for example `v1.0.0`) automatically create a GitHub Release containing Linux x86_64/ARM64, Windows x86_64/ARM64, and both macOS architecture-specific binaries, plus `SHA256SUMS` and a versioned Homebrew formula. The formula is also persisted to `Formula/gsm.rb` on `main` for the tap install command. Pushes to `main` and pull requests targeting `main` also build all six binaries, but those are temporary GitHub Actions artifacts retained for 14 days rather than public Releases.

## Run in Docker

A `Dockerfile` (based on `denoland/deno:2.3.5`) and `docker-compose.yml` are provided for running GSM in a container:

```bash
docker compose up --build
```

What the compose file sets:

| Setting | Value | Effect |
|---|---|---|
| `ROOT_FOLDER` | `/app/scripts` | Keeps GSM data inside the container |
| `IN_DOCKER` | `true` | Disables the streaming text effect (plain `console.log`) |
| `env_file` | `.env` | Optional; remove or create `.env` if compose complains |

To keep scripts between container runs, uncomment the `volumes:` block in `docker-compose.yml` (e.g. `./scripts:/app/scripts` and `./scripts.json:/app/scripts.json`).

> Note: inside the container the CLI is still interactive — run with a TTY (`docker compose up` attaches one by default). The Dockerfile entrypoint `CMD ["deno", "run", "start"]` works because Deno 2 resolves `start` as a task.

## First-run behavior

1. Nothing is written to disk until you perform an action that needs it.
2. Creating your first script creates `~/.global_scripts_manager/` (or `$ROOT_FOLDER`) with:
   - `scripts/<name>-<id>/<name>` — the script file (bash shebang, or `.ps1` on PowerShell)
   - `scripts.json` — the metadata index
3. If you choose "add to path", your shell profile is appended with an `export PATH=...` line; **you must `source` the profile or restart your terminal** before the script is callable from anywhere.

## Where your data lives

| Default path | Contents |
|---|---|
| `~/.global_scripts_manager/scripts.json` | Script metadata index (see [Data Model](data-model.md)) |
| `~/.global_scripts_manager/scripts/<name>-<id>/<name>` | Script bodies |
| `~/.zshrc`, `~/.bashrc`, `~/.profile`, PowerShell `$PROFILE` | PATH additions made by GSM |

Override the root with the `ROOT_FOLDER` environment variable.
