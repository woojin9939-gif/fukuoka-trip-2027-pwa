# Vendored reference: `GlassTabBar` — bilalgursen/liquid-glass `tab-bar` registry item (MIT)

Fetched verbatim from the official registry item the docs point to:

- URL: https://liquidglass.onemorethink.dev/r/tab-bar.json (HTTP 200, 506 810 bytes, fetched 2026-12-27)
- SHA-256 of that JSON: `47f916bd482c5005f1743875240c786ed5012858382c03181ee91f4df4fd610a`
- Docs copy: https://liquidglass.onemorethink.dev/docs/tab-bar.md → `docs-tab-bar.md` (same text the user pasted)
- Upstream repo: https://github.com/bilalgursen/liquid-glass (MIT, Copyright (c) 2026 Bilal Abdullah Gürşen — see `../LICENSE`)

## Files saved here (verbatim `content` of each file in `tab-bar.json`)

| File | SHA-256 | What it is |
| --- | --- | --- |
| `glass-tab-bar.tsx` | `7820a09c…d48517c3` → see `../SHA256SUMS` | The `GlassTabBar` component + its `useTabBar` motion/lens wiring (`OPTICS`, `FLASH`, `SHADE`, `PILL_OVER`, `ROW_IN`, `STRETCH`, `ROOM`, `PAD`, `COVERS`) |
| `glass-tab-bar-motion.ts` | `bee25ebb…91465acb6` | The motion itself — `TAB_BAR` numbers, `weigh`, `soft`, `createFlex`, `createTabBarMotion` — taken by the kit from moerat's Liquid Glass (`unzoid/liquid-glass`, MIT) |
| `glass-lens.tsx` | `78268475…63c46fe` | `paintOptions` / `drawSvg`: how the tab labels are painted into the lens's `front` picture |
| `glass-surface.tsx` | `42f5d19f…058ae6` | `FROSTED` / `faceOf` — the frosted face of the lens and the bar |
| `glass-layer.tsx` | `945412c1…795924f` | `stretchGlass` / `view.pulled` — how the bar's glass undoes a host stretch and draws it itself |
| `glass-adapt.ts` | `5aa75231…48517c3` | helper imported by `glass-layer.tsx` (not used by our port) |

`engine.ts` and `dom-snapshot.ts` in `tab-bar.json` are byte-identical to the copies already
vendored one directory up (`../engine.ts`, `../dom-snapshot.ts`), so they are not duplicated here.

## License notices (both apply to the motion numbers)

- The kit: MIT — Copyright (c) 2026 Bilal Abdullah Gürşen (`../LICENSE`).
- The motion and lens light (`glass-tab-bar-motion.ts` header, copied from `unzoid/liquid-glass`):
  MIT License — Copyright (c) 2026 Glass HQ · Copyright (c) 2026 unzoid · Copyright (c) 2026 ktiays (UiUi)
  · Copyright (c) 2025-2026 ktiays (IPR) · Copyright (c) 2024-Present ktiays (Respring).
  Full permission text is reproduced in `LICENSE-UNZOID.md`.

## How it is used in this app

This PWA is plain HTML/CSS/JS with no React build. `liquid-glass-mount.js` holds a **vanilla
port** of these files on top of the already-vendored WebGL2 engine (`../engine.ts` → bundled as
`liquid-glass-engine.js`, unmodified):

- `TAB_BAR`, `weigh`, `soft`, `createFlex`, `createTabBarMotion` — ported verbatim (numbers and laws untouched).
- `paintOptions` / `drawSvg` — ported (walks the tab list, paints SVG icons + words into the lens's `front` canvas in the accent colour).
- `GlassTabBar`'s `useTabBar` — the lens `GlassView` (`refraction.tab` + `face: faceOf('frosted', …)`), page & label pictures, pointer press/drag/release, keyboard selection, `engine.drive` motion.
- `GlassLayer`'s `stretchGlass` — the bar's own view reverses host `scale` on its canvas and draws the pill stretched (`view.pulled` behaviour, implemented directly in the mount's `lens()`).

No React, Tailwind or `@ui-sdk/*` code is shipped.
