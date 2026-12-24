# Warp_Alt

Terminal for Windows based on Terax 1.0.1. Tauri 2 + Rust in `src-tauri`, Solid 2 + TypeScript in `web`, native terminal model from libghostty-vt.

- No built-in AI, accounts, telemetry, paid features or automatic updates. Do not add them back.
- The product is meant to be light. Measure before and after a performance change, and keep the numbers in `docs/performance`.
- Internal names (`terax-*` crates, `TERAX_*` variables, `terax-pty:` schemes) come from Terax and stay, so that its fixes can still be applied.
- `docs/architecture/terax-original.md` is the original project's guide. Its AI, updater and release parts no longer apply.
- Commits follow Conventional Commits.

Checks: `pnpm check-types`, `pnpm lint`, `pnpm test`, and in `src-tauri` `cargo clippy --all-targets` and `cargo test`.
`src/core/*indings.ts` is generated: `TERAX_UPDATE_BINDINGS=1 cargo test -p terax --lib typescript_bindings_match`.
