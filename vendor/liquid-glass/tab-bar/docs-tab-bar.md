# GlassTabBar

> A floating bar of glass for the main sections of an app.

```tsx
import { HugeiconsIcon } from '@hugeicons/react'
import { FavouriteIcon, LibraryIcon, MusicNote03Icon, UserIcon } from '@hugeicons/core-free-icons'

import { GlassTabBar, GlassTabBarPanel } from '@/components/liquid-glass/glass-tab-bar'

const items = [
  { value: 'music', label: 'Music', icon: <HugeiconsIcon icon={MusicNote03Icon} /> },
  { value: 'library', label: 'Library', icon: <HugeiconsIcon icon={LibraryIcon} /> },
  { value: 'saved', label: 'Saved', icon: <HugeiconsIcon icon={FavouriteIcon} /> },
  { value: 'profile', label: 'Profile', icon: <HugeiconsIcon icon={UserIcon} /> },
] as const

const COLS = 13
const ROWS = 7

/** 1 around the middle of the grid, falling to 0 at its edge. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Press a tab, or drag the chosen one along the bar and past either end: the bar stretches after
// the pointer and springs back. The panels hold each section's content; only their names here.
// Behind the bar, only the Press demo's fine grid on the page's own colour, centred on it: plain
// DOM, every cell draws its own top and left line, fainter towards the edge.
export default function Demo() {
  return (
    <div className="relative isolate flex h-[22rem] w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassTabBar items={items} aria-label="Music library">
        {items.map((item) => (
          <GlassTabBarPanel key={item.value} value={item.value} className="sr-only">
            {item.label}
          </GlassTabBarPanel>
        ))}
      </GlassTabBar>
    </div>
  )
}
```

**Use it for**

- The main sections of an app, always in reach: Home, Library, Saved, Profile.
- Two to five sections, each with an icon and one short word.

**Not for**

- Switching a view or a range inside one section: use `GlassTabs`.
- Actions such as New or Share: use `GlassButtonGroup`.

```bash
npx shadcn@4.24.1 add https://liquidglass.onemorethink.dev/r/tab-bar.json
```

> The behaviour (one tab stop, arrow keys, each tab tied to its panel) comes from UI SDK's Tabs, so Tab Bar needs `@ui-sdk/core` and `@ui-sdk/react`. The install command adds them at the exact version this was built on: UI SDK is in beta and its API may still change.

## Usage

```tsx
import { GlassTabBar, GlassTabBarPanel } from '@/components/liquid-glass/glass-tab-bar'

const [tab, setTab] = useState('home')

<GlassTabBar
  aria-label="Sections"
  value={tab}
  onValueChange={setTab}
  items={[
    { value: 'home', label: 'Home', icon: <HomeIcon /> },
    { value: 'saved', label: 'Saved', icon: <HeartIcon /> },
  ]}
  className="fixed bottom-6 left-1/2 -translate-x-1/2"
>
  <GlassTabBarPanel value="home">…</GlassTabBarPanel>
  <GlassTabBarPanel value="saved">…</GlassTabBarPanel>
</GlassTabBar>
```

## Motion

Press a tab and the selection comes to it and lifts into a lens that magnifies the icon and its word in the selected colour. Drag, and the lens follows, longer and thinner while it speeds up; let go, and it lands on the tab under the pointer. The bar swells a little under the press and lights up from where it landed, as a button does but more softly. Dragged past an end it stretches after the pointer, ever more slowly, and springs back when you let go. The arrow keys slide the selection without lifting it.

The motion, its numbers and the way the lens bends the bar are those of the tab bar in moerat's Liquid Glass (`unzoid/liquid-glass` on GitHub, MIT), taken from its source, and so is the light of its `frosted` lens. The bar's glass and the `liquid` lens are this kit's own.

## The lens

The lens has two glasses. `frosted`, the default, is lit from above like the bar, with a fine line and a soft shadow round it. `lens="liquid"` is the kit's own clear glass, with a bright rim. A bar with `surface="liquid"` lifts the `liquid` lens unless you say otherwise.

### Two lenses

```tsx
import { HugeiconsIcon } from '@hugeicons/react'
import { Home03Icon, Mail01Icon, Search01Icon, UserIcon } from '@hugeicons/core-free-icons'

import { GlassTabBar } from '@/components/liquid-glass/glass-tab-bar'

const items = [
  { value: 'home', label: 'Home', icon: <HugeiconsIcon icon={Home03Icon} /> },
  { value: 'search', label: 'Search', icon: <HugeiconsIcon icon={Search01Icon} /> },
  { value: 'inbox', label: 'Inbox', icon: <HugeiconsIcon icon={Mail01Icon} /> },
  { value: 'profile', label: 'Profile', icon: <HugeiconsIcon icon={UserIcon} /> },
] as const

// The same bar twice; only the lens differs, so press or drag to see it.
export default function Demo() {
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-14 py-14">
      <GlassTabBar items={items} aria-label="Frosted lens" />
      <GlassTabBar items={items} aria-label="Liquid lens" lens="liquid" />
    </div>
  )
}
```

## Placing it

The panels come before the bar in the page, and `className` places the bar: pinned to the bottom of the window, or `absolute` in a frame of your own. Each tab asks for 86 px and they share less evenly, so five fill a phone. Leave the last row of a panel room to scroll clear of the bar.

## API reference

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `items` | `{ value, label, icon, disabled? }[]` | — | The sections, in order. Icons are drawn at 28 px. |
| `value` | `string` | — | Selected section (controlled). |
| `defaultValue` | `string` | `items[0].value` | Where to start when the bar keeps its own value. |
| `onValueChange` | `(value) => void` | — | Called with the new value, when the press is let go. |
| `aria-label` | `string` | — | Required: names the bar for screen readers. |
| `surface` | `'hybrid' \| 'liquid' \| 'frosted'` | `'hybrid'` | Which glass: `hybrid`, frosted with a bright rim, the clear `liquid` or the milky `frosted`. Without it, the nearest `GlassSurfaceProvider` decides, else `hybrid`, or `liquid` where you give `tint`, `blur` or `optics`. |
| `lens` | `'frosted' \| 'liquid'` | `'frosted'` | The glass of the lens the selection lifts into. On a `liquid` bar the default is `liquid`. |
| `tint` | `number` | `0.6` | How much of the glass's own colour covers what is behind the bar (0–1). With neither this nor `blur`, a bar over text covers 0.85 and blurs by 3 px, as Card does. |
| `blur` | `number` | `0` | How much the bar frosts what is behind it, in px. |
| `live` | `boolean` | `false` | Read the page on every frame, for something that moves behind the bar by itself. |
| `optics` | `GlassOptics` | — | Fine-tuning of the bar's glass. |
| `className / style` | `string / CSSProperties` | — | Places and sizes the bar. `--tab-bar-accent` is the selected tab's colour (default: a deep blue, light on a dark page, that reads on the glass). |
| `GlassTabBarPanel value` | `string` | — | The section this content belongs to. |
| `GlassTabBarPanel keepMounted` | `boolean` | `true` | Keeps the section's state while another is shown. |

## Accessibility

- Tabs pattern: one tab stop, the arrow keys, Home and End move the selection, and each tab names its panel.
- Every tab has a visible word; its icon is hidden from screen readers.
- With reduced motion, or without WebGL2, the selection simply jumps.

Source: https://liquidglass.onemorethink.dev/docs/tab-bar
