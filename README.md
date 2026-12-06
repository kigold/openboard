<p align="center">
  <img src="site/shared/icons/columns-light.png" alt="" width="96" height="96">
</p>

<h1 align="center">OpenBoard</h1>

<p align="center"><b>Plan. Organize. Execute.</b><br>
A small, cross-platform project manager for one person, with room for your AI agents.</p>

<p align="center">
  <a href="#build-from-source">Build from source</a> ·
  <a href="https://igorsyrbu.github.io/openboard/">Original project</a>
</p>

<p align="center"><img src="site/shared/shots/readme-board.webp" alt="OpenBoard: a project's board in Kanban, with its modules and labels in the sidebar on a lavender theme." width="900"></p>

No accounts, no cloud, no seats. Your data stays in one file on your machine, and you can export
it as JSON whenever you like.

**This is a fork of [igorsyrbu/openboard](https://github.com/igorsyrbu/openboard).** The original
is a macOS-only app built with SwiftUI and Swift bindings for a Rust core. This fork replaces the
SwiftUI app with a Tauri-based cross-platform app (web frontend + Rust backend) and updates the
Rust core to be fully cross-platform, enabling Windows and Linux support.

| The whole app | CPU when idle | Memory when idle | Accounts to make |
| --- | --- | --- | --- |
| ~5 MB | ~0.05% | ~60 MB | 0 |

Original measurements on a MacBook Air (M1, 16 GB) with sample data: the installed app (agent
command included), then CPU and memory a minute after launch with the window open.

## Features

- **Kanban board.** Backlog as the first column, your own lanes after it. Drag a card and the
  lane makes room; reorder tasks within lanes.
- **Work items** with ids like `WEB-12`, four types, five priorities, colored labels, due dates,
  modules, and notes. Rename titles in place.
- **Task detail panel** with Details and **History**: every change to a work item, one
  entry per change, what it was and what it became, with the time.
- **Projects as spaces.** One project at a time in the sidebar: work items, modules, and labels,
  then pins and folding sections.
- **A theme per project**: up to three colors, light or dark sidebar, transparency, and grain.
- **Home**: what's overdue, due this week, and in progress across every project. Each
  project's modules and labels show how much is done.
- **⌘K** searches every project (titles, ids, notes, labels, modules; words in any order, any
  language) and runs commands.
- **Archive** work items: off the board and out of search, history kept, back in a click.
- **Your data**: one SQLite file, export everything or one project as JSON, import
  merged or replacing, and a JSON backup.
- **Agents**: the `openboard` command and its MCP server let Claude, Codex, or any agent list,
  add, edit, move, and archive work items. The app shows each change within a second. See
  [AGENTS.md](AGENTS.md).
- **Keyboard first**: every action has a menu item and a shortcut.
- **Cross-platform**: runs on Windows, macOS, and Linux via Tauri.

Try it with test data: create a project, then import `samples/sample-data.json`.

## Install

This is a development fork. Download pre-built binaries from the original project's
[Releases](https://github.com/igorsyrbu/openboard/releases) for macOS, or build from source for
Windows, macOS, and Linux (instructions below).

## Build from source

There are two ways to build OpenBoard: the original macOS-native app, or the cross-platform Tauri
app (this fork).

### Cross-platform app (Tauri) — Windows, macOS, Linux

Requirements: Rust (`rustup default stable`) and Node.js (v18+).

```bash
git clone https://github.com/igorsyrbu/openboard
cd openboard/app/src-tauri
cargo build --release
```

Or use the convenience script:

```bash
./build.bat --open        # Windows
cargo build --release     # macOS/Linux
```

This builds the Rust core and the Tauri desktop app. The built binary is at
`app/src-tauri/target/release/openboard-app.exe` (Windows) or
`app/src-tauri/target/release/openboard-app` (macOS/Linux).

### Original macOS app

Requirements: macOS 15 or later, the Xcode Command Line Tools
(`xcode-select --install`), and Rust (`brew install rustup && rustup default stable`).
Xcode itself isn't needed.

```bash
git clone https://github.com/igorsyrbu/openboard
cd openboard
./build.sh --open
```

This builds the Rust core, generates the Swift bindings, builds the app, installs it to
`~/Applications/OpenBoard.app`, and links the agent command to `~/.local/bin/openboard`.
`./build.sh --dmg` also writes `dist/OpenBoard-<version>.dmg`; `./build.sh --clean` removes all
build output.

## Agents

```bash
openboard help                                  # the guide, for people and agents
openboard add WEB "Fix the footer links" --label Bug
claude mcp add openboard -- openboard mcp       # or any MCP client
```

Agents use the same names and rules as the app, and archive instead of delete. The full guide is
[AGENTS.md](AGENTS.md).

## How it's built

### Cross-platform (Tauri) — this fork

```text
Tauri app (app/) — web frontend (HTML/CSS/JS) + Rust commands
   |  Rust IPC via Tauri
Rust core (core/): models, rules, SQLite, export and import, the agent command
```

Data lives in:
- Windows: `%APPDATA%\OpenBoard\OpenBoard.sqlite`
- macOS: `~/Library/Application Support/OpenBoard/OpenBoard.sqlite`
- Linux: `~/.config/OpenBoard/OpenBoard.sqlite`

### Original macOS app

```text
SwiftUI app (Sources/OpenBoard)
   |  generated Swift bindings (UniFFI)
Rust core (core/): models, rules, SQLite, export and import, the agent command
```

The website is in [site/](site/README.md). The second half of [AGENTS.md](AGENTS.md) is the map
of the code and its rules, for people and agents changing it.

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
