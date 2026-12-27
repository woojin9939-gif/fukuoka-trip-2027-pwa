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
