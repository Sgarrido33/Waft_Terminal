# Waft

Terminal for Windows based on Terax 1.0.1. Tauri 2 + Rust in `src-tauri`, Solid 2 + TypeScript in `web`, native terminal model from libghostty-vt.

- No built-in AI, accounts, telemetry, paid features or automatic updates. Do not add them back.
- The product is meant to be light. Measure before and after a performance change, and keep the numbers in `docs/performance`.
- The app was called Warp_Alt until December 2026, and its internal names came from Terax. To bring a fix over from Terax, change `terax` to `waft` in it first. Only `terax_blocks` stays, because the compiled `ghostty-vt.wasm` reads it.
- `src-tauri/src/adopt.rs`, `ReplaceWarpAlt` in `src-tauri/installer-hooks.nsh` and the first script of `web/index.html` bring over what Warp_Alt left. Old names there are on purpose.
- `docs/architecture/terax-original.md` is the original project's guide. Its AI, updater and release parts no longer apply.
- Commits follow Conventional Commits.

Checks: `pnpm check-types`, `pnpm lint`, `pnpm test`, and in `src-tauri` `cargo clippy --all-targets` and `cargo test`.
`src/core/*indings.ts` is generated: `WAFT_UPDATE_BINDINGS=1 cargo test -p waft --lib typescript_bindings_match`.
