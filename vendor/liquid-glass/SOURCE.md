# Vendored: bilalgursen/liquid-glass — WebGL2 Liquid Glass engine (MIT)

- Upstream: https://github.com/bilalgursen/liquid-glass
- Commit: `2107a389cc0afecacc98e94c3ebb935123eea4d9` (2026-12-25, main)
- Files copied verbatim from `src/components/liquid-glass/`:
  - `engine.ts` (SHA-256 in `SHA256SUMS`)
  - `dom-snapshot.ts` (SHA-256 in `SHA256SUMS`)
- License: MIT — Copyright (c) 2026 Bilal Abdullah Gürşen (see `LICENSE`)
- `entry.ts` only re-exports the two files; it adds no code.
- Bundle: `../../liquid-glass-engine.js` built with esbuild (IIFE, global `LiquidGlass`).
  The shader and physics constants in `engine.ts` are unmodified.

## Added in v15 — `GlassTabBar` reference (`tab-bar/`)

- Source: the official registry item https://liquidglass.onemorethink.dev/r/tab-bar.json
  (fetched 2026-12-27, SHA-256 `47f916bd482c5005f1743875240c786ed5012858382c03181ee91f4df4fd610a`) and its
  docs https://liquidglass.onemorethink.dev/docs/tab-bar.md — same project as the engine above.
- Files saved verbatim under `tab-bar/`: `glass-tab-bar.tsx`, `glass-tab-bar-motion.ts`,
  `glass-lens.tsx`, `glass-surface.tsx`, `glass-layer.tsx`, `glass-adapt.ts`, `docs-tab-bar.md`.
  `engine.ts` / `dom-snapshot.ts` in that item are byte-identical to the copies already here.
- License: MIT — Bilal Abdullah Gürşen (`LICENSE`); the motion numbers are from unzoid/liquid-glass
  (MIT, Glass HQ / unzoid / ktiays) — full notice in `tab-bar/LICENSE-UNZOID.md`.
- `liquid-glass-mount.js` carries a vanilla-JS port of `GlassTabBar`'s motion and lens; nothing in
  `engine.ts`, `dom-snapshot.ts` or `liquid-glass-engine.js` was changed for it.
- Hashes for the added files are appended to `SHA256SUMS`. See `tab-bar/SOURCE.md`.
