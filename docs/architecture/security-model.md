# Security model

This guide elaborates on [`terax-original.md`](terax-original.md), the general guide of the original project. Its AI, updater and release parts no longer apply.

Waft runs shells and reads and writes files. It has no built-in AI, accounts, telemetry or updater, and it stores no API keys. The security model is defense-in-depth: no single guard is enough, so every boundary validates input before acting on it.

## Boundaries

The main trust boundaries are:

1. **IPC boundary** - commands registered in `src-tauri/src/lib.rs`, gated by `src-tauri/capabilities/default.json`.
2. **File-system boundary** - reads that nobody asked for file by file go through `src-tauri/src/modules/fs/read_policy.rs`; PTY spawn goes through the workspace authorization registry.
3. **Terminal escape-sequence boundary** - OSC sequences are parsed and acted on, but never blindly trusted to mutate state.

## Local control identity

The control door prefers a private Unix socket with kernel peer lifetime checks
on supported macOS/Linux systems. Tokens and existing caller checks remain
required; legacy TCP gains no rights. See [Control peer identity](control-peer-identity.md)
for transport, reuse protection, platform limits and validation status.

## Secret-path deny-list

`src-tauri/src/modules/fs/read_policy.rs` refuses obvious secret paths. The list is `web/src/core/pathPolicy.json`, compiled into the Rust side. It covers the previews and images served to the page (`fs/assets.rs`), the guarded reads in `fs/file.rs`, the sessions found on disk and the folders given to background agents.

It blocks file names such as `.env*`, `*.pem`, `*.key`, `id_rsa*` and `credentials`, and directories such as `~/.ssh`, `~/.aws` and `.git`. Paths are normalized first: separators, letter case, NTFS alternate data streams and trailing dots or spaces.

## Workspace authorization registry

`WorkspaceRegistry` (`src-tauri/src/modules/workspace.rs`) tracks directories that PTY spawn and git commands are allowed to operate in.

- `workspace_authorize` adds a directory.
- `authorize_spawn_cwd` rejects a spawn cwd outside an authorized root.
- `authorize_user_spawn_cwd` registers the user's chosen cwd as a new root instead of rejecting it.
- The registry is bootstrapped with the launch directory and the user's home directory.
- `authorize_derived(child, parent)` grants a linked git worktree on the strength of its parent repository: it only succeeds while the parent is authorized, stops counting if the parent is revoked, and `revoke_derived` removes it when the worktree is removed or pruned. A worktree git lists is re-granted only if its `.git` file points back into the repository's `worktrees/` directory.

This is the allow side of the file-system boundary. Any new feature that spawns a shell or mutates files outside the current workspace must interact with this registry.

## OSC trust gating

The terminal parses OSC sequences from the PTY byte stream:

- **OSC 7** updates the tab cwd.
- **OSC 133 A/B/C/D** marks prompt/command boundaries.
- **OSC 777** is used by the agent detector to signal coding-agent state transitions.

The agent detector (`src-tauri/src/modules/pty/agent_detect.rs`) is armed by `OSC 133;C;<cmd>` or by a self-armed marker and emits `waft:agent-signal` events. It is driven **only by OSC sequences**, never by raw output, so a repainting TUI never flaps.

## Invariants

- The deny-list in `pathPolicy.json` is never bypassed by the reads listed above.
- New file-system-touching commands must respect the workspace authorization registry.
- New plugin APIs must be added to `src-tauri/capabilities/default.json`.

## See also

- [`terax-original.md`](terax-original.md) - the general guide of the original project
- [Two-process model](two-process-model.md) - IPC boundary and command catalog
