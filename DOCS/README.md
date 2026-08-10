# Global Scripts Manager — Documentation

Welcome to the documentation for **Global Scripts Manager (GSM)**, an interactive, cross-platform command-line tool for creating, organizing, and running personal scripts from anywhere on your system.

> **Looking for a quick start?** Go to [Getting Started](getting-started.md).

## Documentation map

| Document | Audience | What it covers |
|---|---|---|
| [Getting Started](getting-started.md) | Users & contributors | Prerequisites, curl/Homebrew installation, source builds, binaries, Docker |
| [Usage](usage.md) | End users | Full walkthrough of the interactive menu: create, delete, edit, list, copy, open, quit |
| [Architecture](architecture.md) | Contributors | High-level design, module responsibilities, request/data flow, reactive state |
| [Data Model](data-model.md) | Users & contributors | The `Script` shape, `scripts.json` schema, on-disk layout, PATH behavior, env vars |
| [API Reference](api-reference.md) | Contributors | Module-by-module reference of the public functions/classes |
| [Development](development.md) | Contributors | Local dev workflow, testing, Docker, CI/release pipeline, known issues |
| [Roadmap](roadmap.md) | Users & contributors | Prioritized product, reliability, automation, and distribution improvements |

Companion file: [`AGENTS.md`](../AGENTS.md) at the repo root is a condensed, codebase-oriented guide for AI agents and developers working on the code.

## At a glance

- **What it is:** A menu-driven terminal app (Deno 2 / TypeScript) that manages a personal library of scripts.
- **What it does:**
  - Creates scripts with a shell-appropriate starter template (`#!/bin/bash` on Unix, `Write-Host 'hello'` as `.ps1` on PowerShell).
  - Organizes scripts with tags and optional descriptions.
  - Makes scripts callable from anywhere by adding their folder to your `$PATH` (via your shell profile: `.zshrc`, `.bashrc`, `.profile`, or PowerShell `$PROFILE`).
  - Copies script contents to the clipboard, opens scripts in your preferred editor.
  - Tracks per-script metadata and log file paths in a single JSON index.
- **Where data lives:** `~/.global_scripts_manager/` by default (override with `ROOT_FOLDER`).

## Status & health

| Aspect | Status |
|---|---|
| Runtime (`deno task start`) | ✅ Works |
| Tests (`deno test -A main_test.ts`) | ✅ 1 passing |
| Type-check (`deno check ...`) | ✅ Works |
| Binary build (`deno compile -A -o gsm main.ts`) | ✅ Works |
| CI (GitHub Actions) | ✅ Tests and six cross-platform binaries on main/PR; releases, checksums, and Homebrew formula on `v*` tags |

Details in [Development → Known issues](development.md#known-issues).

## Quick reference

```bash
deno task start                # run the interactive CLI
deno test -A main_test.ts      # run tests (the -A flag is required)
deno compile -A -o gsm main.ts # build a standalone binary (current host)
```
