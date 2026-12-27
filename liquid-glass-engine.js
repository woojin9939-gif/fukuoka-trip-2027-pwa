/*! liquid-glass-engine.js — verbatim WebGL2 Liquid Glass engine from https://github.com/bilalgursen/liquid-glass (commit 2107a389cc0afecacc98e94c3ebb935123eea4d9), MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen. Source: vendor/liquid-glass/ (unmodified engine.ts + dom-snapshot.ts). */
var LiquidGlass = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // vendor/liquid-glass/entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    BUD: () => BUD,
    COHESION: () => COHESION,
    DESIGN_HEIGHT: () => DESIGN_HEIGHT,
    GLOW: () => GLOW,
    GLOW_BRIEF: () => GLOW_BRIEF,
    GLOW_SMALL: () => GLOW_SMALL,
    GOOEY: () => GOOEY,
    HANDED_ON: () => HANDED_ON,
    LIGHT: () => LIGHT,
    MENU: () => MENU,
    MIRROR: () => MIRROR,
    MORPH: () => MORPH,
    MORPH_GLOW: () => MORPH_GLOW,
    MORPH_GLOW_SMALL: () => MORPH_GLOW_SMALL,
    PULL: () => PULL,
    QUICK: () => QUICK,
    SPRINGS: () => SPRINGS,
    TEMPO_CSS: () => TEMPO_CSS,
    announceGlass: () => announceGlass,
    clamp: () => clamp,
    cohesionSoftness: () => cohesionSoftness,
    drawAround: () => drawAround,
    drawDom: () => drawDom,
    getGlassEngine: () => getGlassEngine,
    glassTempo: () => glassTempo,
    isSame: () => isSame,
    lerp: () => lerp,
    mixRgb: () => mixRgb,
    noting: () => noting,
    onGlassTempo: () => onGlassTempo,
    rgbCss: () => rgbCss,
    rubberBand: () => rubberBand,
    setGlassTempo: () => setGlassTempo,
    settled: () => settled,
    smooth: () => smooth,
    stepSpring: () => stepSpring,
    surfaceColorOf: () => surfaceColorOf,
    tempoOf: () => tempoOf,
    textBehind: () => textBehind
  });

  // vendor/liquid-glass/engine.ts
  var FACE_REACH = 84;
  function stepSpring(s, target, { omega, zeta }, dt) {
    const d = s.x - target;
    if (zeta > 0.9995) {
      const b = s.v + omega * d;
      const e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e;
      s.v = (s.v - omega * b * dt) * e;
    } else {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      const b = (s.v + zeta * omega * d) / wd;
      const e = Math.exp(-zeta * omega * dt);
      const cos = Math.cos(wd * dt);
      const sin = Math.sin(wd * dt);
      const x = (d * cos + b * sin) * e;
      s.x = target + x;
      s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
    }
    const scale = Math.max(1, Math.abs(target));
    const settled2 = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 5e-3 * scale;
    if (settled2) {
      s.x = target;
      s.v = 0;
    }
    return !settled2;
  }
  var GLOW = {
    /** One press, at the centre of the light. Presses that land before the last has faded add up, to `stack` presses at most. */
    amount: 3.55,
    stack: 3,
    /**
     * A choice made inside an open surface: this much of a press, and a light of its own size. It
     * is a wide, soft light around the choice (`selectReach` at first, `selectSpread` more as it
     * fades, both × the control's height) and it leaves as the surface starts back in.
     */
    select: 0.45,
    selectReach: 1.6,
    selectSpread: 1.2,
    /** A choice's light is gone once the surface is this far back in (0–1 of the way open; higher = it leaves sooner). */
    selectLeave: 0.5,
    /** The light's reach at first, and how much further it spreads as it fades (both × the control's height). */
    reach: 1.65,
    spread: 3,
    /** It stays for at least this long (seconds), comes up at `riseSpeed`, fades at `fadeSpeed` and spreads at `spreadSpeed` (springs: higher = faster). */
    hold: 0.2,
    riseSpeed: 60,
    fadeSpeed: 5.5,
    spreadSpeed: 5,
    /**
     * The press that opens a surface: its light grows with the surface until it covers it whole
     * (its reach ends at `cover` × the surface's diagonal). It lets go once the surface is this
     * far open (0–1) and fades at `coverFadeSpeed`: a flash, not a wash.
     */
    cover: 0.9,
    coverUntil: 0.1,
    coverFadeSpeed: 10,
    /** How much of the light spills past an open surface's edge (0 = none). */
    halo: 0.35
  };
  var MIRROR = {
    /**
     * How much of a neighbour shows on the rim's line (1 at most: the line is the rim light's own,
     * as thin as the one that leans towards the cursor), and in the band that begins inside it.
     */
    line: 1,
    band: 0.7,
    /**
     * How deep that band goes: this × the glass's shorter half (or its reach, on taller glass).
     * The rim's edge looks `reach` far; the look shortens with depth and ends here, so a
     * neighbour's picture fills the band where it is near and thins out where the rim turns
     * away from it: a crescent on a round glass.
     */
    depth: 0.58,
    /** How fast the picture fades from the rim inwards, an exponent (1 = evenly, higher = it keeps closer to the rim). */
    fall: 1,
    /** How soft the picture is: the patch each point gathers, × the reach (0 = a sharp mirror). */
    soft: 1,
    /** How much more than its plain difference from the surface a neighbour counts. */
    gain: 1.8,
    /** How much a darker neighbour dims the rim (× the above; 0 = not at all). */
    dim: 0.65,
    /**
     * Glass that lies on a picture (a photo, a coloured block) mirrors what differs from that
     * picture, not from the page: what is under it shows through and is no neighbour, so the tint
     * covers the glass to its edge. The picture counts from this much difference from the page's
     * surface (0–1; below it, it is a neighbour's colour reaching in), and in full from `underFull`.
     */
    under: 0.08,
    underFull: 0.24,
    /** How far the rim's edge looks: this × the glass's height, between `reachMin` and `reachMax` px. */
    reach: 0.55,
    reachMin: 24,
    reachMax: 96,
    /** What a point gathers along its look: shares from its near part, from further out and from its far end. */
    near: 0.25,
    mid: 0.35,
    far: 0.4,
    /** The rim light's far side: its brightness (× the lit side's), and how much of the surroundings' colour it takes (0 = always white). */
    bounce: 0.6,
    tint: 1,
    /**
     * A new picture of the surroundings does not take the old one's place at once: the rim goes
     * over to it in this long (ms), slowly out of the old colours and slowly into the new ones, as
     * a breath (0 = at once). The two pictures are mixed into the one the glass reads, a few
     * thousand texels: the glass itself reads no more than before. A picture that shows what the
     * last one showed starts nothing.
     */
    fade: 600
  };
  var GLOW_SMALL = { ...GLOW, reach: 0.7, spread: 0.7, riseSpeed: 24, coverUntil: 0.5 };
  var GLOW_BRIEF = { hold: 0.05, riseSpeed: 90, fadeSpeed: 11, spreadSpeed: 10 };
  var MORPH_GLOW = { ...GLOW, stack: 3.5, hold: 0.5 };
  var MORPH_GLOW_SMALL = { ...GLOW_SMALL, stack: MORPH_GLOW.stack, hold: MORPH_GLOW.hold };
  var LIGHT = {
    on: true,
    /** How white the glass is under the pointer at full light (0–1): on a light page, and on a dark one. */
    strength: 0.3,
    strengthDark: 0.16,
    /** How much of the full light a press brings. */
    press: 1,
    /** The light's radius: `size ×` the glass's longer side, between `sizeMin` and `sizeMax` px. */
    size: 0.9,
    sizeMin: 36,
    sizeMax: 180,
    /** A press comes up in about `rise` seconds, overshooting a little (`riseBounce`: 0 = none), and sinks back in `fade` seconds, without bounce. */
    rise: 0.24,
    riseBounce: 0.2,
    fade: 0.42
  };
  var SPRINGS = {
    press: { omega: 16, zeta: 0.6 },
    hoverX: { omega: 17, zeta: 0.42 },
    hoverY: { omega: 12, zeta: 0.34 },
    /** A droplet separating from the body: slow, one small overshoot. */
    dropletOut: { omega: 5, zeta: 0.72 },
    /** The droplet melting back in (pointer leaves or presses). */
    dropletIn: { omega: 13, zeta: 0.7 },
    /** A row of droplets budding off (BUD): the body pulling back, a droplet on its way out, and all of it going back in. */
    budBody: { omega: 9, zeta: 0.6 },
    budOut: { omega: 10.8, zeta: 0.75 },
    budIn: { omega: 31.46, zeta: 1 },
    /** A lens sliding to the newly selected option. */
    slide: { omega: 14, zeta: 0.75 },
    /** A dragged lens following the finger. */
    drag: { omega: 40, zeta: 0.999 }
  };
  var PULL = {
    on: true,
    /**
     * Glass whose longer side is at most this (px) is small: it follows the pointer from the point
     * it was pressed at. Larger glass moves only once the pointer is past its edge, by how far past.
     */
    smallUntil: 72,
    /** The furthest the pull moves small glass, px: `smallReach + smallReachPerPx × its longer side`. */
    smallReach: 4,
    smallReachPerPx: 0.15,
    /** The same for larger glass, `reachMax` at most. */
    reach: 3,
    reachPerPx: 0.04,
    reachMax: 10,
    /** How fast the band stiffens: 0.55 is a scroll view's. */
    resistance: 0.55,
    /** Following the pointer takes `follow + followPerPx × the longer side` seconds, without bounce (larger glass is heavier). */
    follow: 0.18,
    followPerPx: 5e-4,
    /** Let go: back to rest in about `release` seconds, overshooting like gel (`releaseBounce`: 0 = none, towards 1 = more). */
    release: 0.5,
    releaseBounce: 0.42,
    /**
     * The stretch along one axis: `stretch × the pull ÷ the glass's size that way`, plus
     * `stretchPerSpeed ×` the pull's own speed and `stretchPerDrift ×` the speed the glass's place
     * on the page moves at (px/s). Small glass stretches by `smallStretchMax` at most, larger by
     * `stretchMax`. Across, the glass thins by the square root of the stretch.
     */
    stretch: 0.5,
    stretchPerSpeed: 7e-5,
    stretchPerDrift: 5e-5,
    smallStretchMax: 0.2,
    stretchMax: 0.12,
    /** The drift speed is smoothed in at this rate while held, and dies out at `driftOut` (per second). */
    driftIn: 12,
    driftOut: 10
  };
  var COHESION = {
    on: true,
    /**
     * How soft the bridge is: `reach ×` the shorter glass's height, between `reachMin` and
     * `reachMax` px. Two glasses begin to melt once the gap between them is under this (it eases in
     * until the gap is half of it), and join into one once the gap is under half of it.
     */
    reach: 1.2,
    reachMin: 2,
    reachMax: 6,
    /**
     * How much of the light of a press on one glass runs on into a glass it has melted into, once
     * the bridge between them has some body (0 = none: each keeps its own light; 1 = all of it, as
     * one body). Short of that, the light crosses only where the two meet.
     */
    light: 0.07,
    /** That light fades as it goes into the other glass, as a reflection would: it is down to a third this far from where the two meet (× that glass's half height). */
    lightFade: 1
  };
  function cohesionSoftness(height) {
    if (!COHESION.on) return 0;
    return Math.min(Math.max(COHESION.reach * height, COHESION.reachMin), Math.max(COHESION.reachMin, COHESION.reachMax));
  }
  var BUD = {
    /**
     * The body has pulled back for this long (seconds) before the first droplet shows. The others
     * follow it together, `lead` later, each of them `stagger` after the one before: the first is
     * out and free of the body while the rest are still a small cluster at its end.
     */
    wait: 0.117,
    lead: 0.05,
    stagger: 0.02,
    /** Where the others start from: this share of the way from the first droplet's place to their own (0 = all out of the first, 1 = each in its place). */
    from: 0.5,
    /** A droplet's size as it comes out (× its own). It is full size this far along its way (0–1), each one after the first that much later. */
    seed: 0.35,
    grown: 0.55,
    grownStep: 0.05,
    /** The furthest a droplet swings past its place (× its way there). The canvas keeps room for it. */
    overshoot: 0.06,
    /** The bridge between a droplet and what it buds from: its softness at most, × the glass's height at rest. */
    softness: 0.26
  };
  var HANDED_ON = /* @__PURE__ */ new WeakSet();
  var QUICK = {
    /** The stretch (Select, Dropdown Menu): 2.12 × as fast opening (in place by 250 ms), 1.12 × closing (gone by 200 ms). */
    stretch: { open: 2.12, close: 1.12 },
    /** The morph (Popover, Dropdown Menu `over`): the way down included, in place by 250 ms; back in by 200 ms. */
    morph: { open: 3.4, close: 2.08 },
    /** The growing menu (Menu): MENU.open and MENU.close in place of Glass HQ's 0.42 and 0.32. */
    menu: { open: 0.4, close: 0.27 }
  };
  var tempoNow = "default";
  var tempoListeners = /* @__PURE__ */ new Set();
  var glassTempo = () => tempoNow;
  function setGlassTempo(tempo) {
    tempoNow = tempo;
    if (typeof document !== "undefined") {
      if (tempo === "quick") document.documentElement.dataset.glassTempo = "quick";
      else delete document.documentElement.dataset.glassTempo;
    }
    tempoListeners.forEach((l) => l());
  }
  function onGlassTempo(listener) {
    tempoListeners.add(listener);
    return () => void tempoListeners.delete(listener);
  }
  var tempoOf = (own) => own ?? tempoNow;
  var TEMPO_CSS = `[data-glass-tempo=quick]{--glass-swap-time:.25s;--glass-swap-ease:cubic-bezier(0.23,1,0.32,1);--glass-letter-time:.25s;--glass-letter-ease:cubic-bezier(0.23,1,0.32,1)}
[data-glass-tempo=default]{--glass-swap-time:.38s;--glass-swap-ease:cubic-bezier(.2,.8,.2,1);--glass-letter-time:.4s;--glass-letter-ease:ease-out}`;
  function rubberBand(offset, limit, resistance = 0.55) {
    if (!(limit > 0)) return 0;
    return Math.sign(offset) * limit * (1 - 1 / (Math.abs(offset) * resistance / limit + 1));
  }
  var GOOEY = {
    /** How heavy the two halves are. Heavier glass is thrown less by a jolt and swings back slower. */
    weight: 6,
    /** The panel opening: speed, and damping (below 1 it overshoots as it lands). */
    openSpeed: 11,
    openDamping: 1,
    /** Closing replays the opening backwards, at closeSpeed / openSpeed × its pace (equal = the same pace). */
    closeSpeed: 26,
    /** The panel lets go of the trigger once it is this far open (0–1). */
    detachAt: 0.1,
    /** How fast the neck thins once it lets go (lower = a slower snap). */
    snapSpeed: 5.6,
    /** Bridge softness in px at full strength, and how far the panel leans back towards the trigger. */
    neckSoftness: 50,
    neckPull: 11,
    /** The jolt when the neck snaps: its strength, how fast it swings, how soon it dies out (higher = sooner). */
    kick: 6,
    recoilSpeed: 4,
    recoilDamping: 1,
    /** How far each half is thrown by a jolt, and how far the trigger sags while attached (px). */
    triggerJolt: 0,
    panelJolt: 0,
    triggerSag: 6,
    /** The list: how far open the panel is when the first option appears (0–1), the delay between options and each one's fade (seconds). */
    itemsAt: 0.85,
    itemsGap: 0.06,
    itemsFade: 0.22,
    /**
     * Small controls only: a single icon, or a label of about five letters (up to roughly twice as
     * wide as they are tall). The bridge is as wide as the whole control there, so it gets its own
     * softness in px (in place of neckSoftness), a fade of that softness towards the control's far
     * edge (0–1, and how far in it recovers, × the height) and a neck no thinner than this × the
     * height, at first and once it has gathered. Wider controls keep the values above.
     */
    smallNeckSoftness: 14,
    smallEdgeFade: 1,
    smallEdgeReach: 0.5,
    smallNeck: 0.6,
    smallNeckWide: 1.2
  };
  var MORPH = {
    /** The side that grows the most: its speed, and damping (below 1 it lands past the surface and comes back). */
    openSpeed: 30,
    openDamping: 1,
    /** The other side follows on a slower spring with more bounce. */
    crossSpeed: 16,
    crossDamping: 0.58,
    /**
     * While the first side runs ahead of the other, the glass is this much thinner across (× how
     * far ahead, 0–1); as the other catches up and passes it, as much wider.
     */
    pinch: 0,
    /** Corners, frost and the content's focus follow at this speed, without a bounce. */
    calmSpeed: 12,
    /** Closing replays the opening backwards, at this × its pace. */
    closePace: 1.7,
    /** The control's label is gone once the surface is this far out (0–1). */
    labelOut: 0.02,
    /** The content fades in with the calm follow, and is fully visible once that is this far (0–1). */
    contentFade: 0.75,
    /** How soft the label gets as it goes, and the content as it starts (a blur, CSS px). */
    labelBlur: 0,
    contentBlur: 5.5,
    /** How much of the surface's growth the content takes: 1 = it is as small as the glass is, 0 = full size from the start, only cut to the glass. */
    zoom: 1,
    /**
     * Not gooey: the surface and the control are two shapes laid over each other, with a clean
     * edge where they meet. `gooey: 1` melts them there instead, by `softness` CSS px.
     */
    gooey: 0,
    softness: 40,
    /** How the surface starts, in the control's middle: 0 = a circle as tall as the control, 1 = the control's own box. */
    seed: 1,
    /** It stays round all the way until the calm follow is this far (0–1); its own corners come after. */
    cornersFrom: 0.3,
    /**
     * Its weight. At the press the control is thrown down (`kick`: how hard; `throw`: how far a
     * throw of 1 carries it, CSS px) and swings back at `swingSpeed`, dying out by `swingDamping`
     * (below 1 it swings to and fro). Heavier glass is thrown less and swings slower.
     */
    weight: 8,
    kick: 8,
    swingSpeed: 17.5,
    swingDamping: 0.6,
    throw: 80,
    /** The surface comes out this long after the press (seconds): the control is thrown first. */
    openDelay: 0.1,
    /**
     * The surface's way into place: as it grows it is carried up to `drop` CSS px above its place
     * (negative: below), and comes down `dropDelay` seconds after the press on a soft spring
     * (`dropSpeed`; `dropDamping` 1 = no bounce). 0 px = it grows where it is.
     */
    drop: 60,
    dropDelay: 0.2,
    dropSpeed: 9,
    dropDamping: 1,
    /** Asked to close, the surface stays as it is this long (seconds) before it goes back in. */
    closeDelay: 0,
    /**
     * `closeSoft: 1`: closing is a motion of its own (`0`: the opening played backwards). The
     * surface goes back into the control on one spring with no bounce (`closeSpeed`), slowing as it
     * lands, and the control stays still: it is not thrown, does not swell and does not light up. The content
     * does not wait for the glass: it is gone `closeFade` seconds after the close begins. A choice's
     * light comes into the control with the surface and narrows to `closeGlowReach` (× the control's
     * height) as it does, so it does not flood the control. `closeKick`:
     * with the opening played backwards, how much of the throw the control takes once the surface
     * is back in (× `kick`; 0 = it stays still).
     */
    closeSoft: 1,
    closeSpeed: 14,
    closeFade: 0.12,
    closeGlowReach: 1,
    closeKick: 1,
    /** The control's own glass (clear, lit) gives way to the card's between these two points of the calm follow (0–1). */
    frostFrom: 0,
    frostTo: 0.05
  };
  var MENU = {
    /**
     * The pace of the opening, a spring's period in seconds (`open`) and its bounce: what lies on
     * the glass follows it (the label, the content, the frost, the corners). 0.94 settles in about
     * 0.59 s, as Popover's shape does.
     */
    open: 0.94,
    openBounce: 0.18,
    /** Closing: one spring for everything. 0.56 settles in about 0.42 s, as Popover's closing does. */
    close: 0.56,
    closeBounce: 0.1,
    /**
     * The shape, opening, along the way to the menu: the edge that leads (`reach`, a period in
     * seconds, and how far past the menu it lands, `reachBounce`) and the size (`size`,
     * `sizeBounce`). The size is there first and the edge lands past its place, so the whole body
     * is thrown past the menu and comes back.
     */
    reach: 0.43,
    reachBounce: 0.47,
    size: 0.33,
    sizeBounce: 0,
    /** The same across it: slower, and only a little past the menu. */
    reachAcross: 0.54,
    reachAcrossBounce: 0.28,
    sizeAcross: 0.58,
    sizeAcrossBounce: 0.2,
    /**
     * On the way the corners stay round: no tighter than `round` × the shape's shorter side (0.5: a
     * pill), until the pace is `roundFrom` of the way (0–1), easing to the menu's own corners by `roundUntil`.
     */
    round: 0.5,
    roundFrom: 0.55,
    roundUntil: 0.85,
    /** The control's label goes between these two points of the way (0–1), softening by `labelBlur` CSS px. */
    labelFrom: 0.01,
    labelTo: 0.12,
    labelBlur: 3,
    /** The menu's content shows between these two points, coming out of a blur of `contentBlur` CSS px (0 = none: the cheapest). */
    contentFrom: 0.3,
    contentTo: 0.7,
    /** Closing, the content does not wait for the glass: it is gone this long (seconds) after the close begins. */
    closeFade: 0.12,
    contentBlur: 8,
    /**
     * The content shows larger than it is by `contentZoom` (0.2: a fifth), from the edge by the
     * control, and is its own size by the end of the way; it starts to settle `contentZoomFrom` of the way along.
     */
    contentZoom: 0.22,
    contentZoomFrom: 0.45,
    /** The control's glass (clear, lit) gives way to the card's between these two points. */
    frostFrom: 0,
    frostTo: 0.3
  };
  var lerp = (a, b, t) => a + (b - a) * t;
  var clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  var smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  var rgbCss = (c) => `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)})`;
  var isVisibleColor = (c) => !!c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c);
  function surfaceColorOf(el) {
    for (let a = el; a; a = a.parentElement) {
      const c = getComputedStyle(a).backgroundColor;
      if (isVisibleColor(c)) return c;
    }
    return getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "black" : "white";
  }
  var DESIGN_HEIGHT = 120;
  var DROP_NAMES = ["uDrops[0]", "uDrops[1]", "uDrops[2]", "uDrops[3]"];
  var VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;
  var MIX = `#version 300 es
precision highp float;
uniform sampler2D uWas, uNext;
uniform vec4 uMix;
out vec4 o;
void main() {
  vec2 st = gl_FragCoord.xy / vec2(textureSize(uNext, 0)) + uMix.xy;
  o = mix(textureLod(uWas, st, 0.0), texelFetch(uNext, ivec2(gl_FragCoord.xy), 0), uMix.z);
}
`;
  var FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize, uCenter, uHalf, uLightDir, uRoom;
uniform vec2 uAt;
uniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;
uniform vec4 uCorners, uFieldCorners;
#ifdef DROPS
uniform vec3 uDrop;
uniform vec4 uDrops[4];
uniform float uDropCount;
#endif
uniform float uNever;
uniform vec4 uBlob;
uniform vec2 uBlobShape, uBlobNeck, uBlobFade;
uniform vec4 uBlobLine;
uniform float uRim, uCaustic, uInner, uTopRefl, uTopBase, uRimWidth, uFresnel;
uniform float uShadow, uShadowSoft, uShadowOffset, uShadowFlush;
uniform float uLightMix, uEdgeClear;
uniform vec3 uSurface, uColor, uBorder;
uniform float uBorderWidth, uBorderAlpha;
uniform vec4 uOutline;
uniform float uOutlineWidth;
uniform sampler2D uBack, uFront;
uniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost, uFrostBlur, uFrostMix;
uniform float uFrostEdge, uSaturation, uBendCurve, uEdgeBand;
#ifdef BEND
uniform vec2 uRadial;
uniform vec4 uBezel;
#else
const vec2 uRadial = vec2(0.0);
const vec4 uBezel = vec4(0.0);
#endif
uniform float uBezelShine;
#ifdef FACE
#ifdef TAB
uniform vec4 uTab;
#else
const vec4 uTab = vec4(0.0, 0.0, 1.0, 0.0);
#endif
uniform vec4 uFace, uFaceBend, uFaceLight, uFaceCast;
uniform float uFaceAim;
uniform vec3 uFaceMore;
uniform vec4 uFaceTint;
uniform vec2 uFaceMade;
uniform vec4 uFrame;
uniform vec2 uFrameOn;
uniform vec3 uKept;
uniform highp sampler2DArray uKeptPic;
#endif
uniform vec4 uGlow;
uniform vec2 uGlowHalo;
uniform float uGlowBlob;
uniform vec4 uLight;
uniform vec4 uBlobMat;
uniform vec4 uBlobLook;
uniform sampler2D uFrostPic;
#ifdef PASS
uniform vec4 uFrostPass;
#else
const vec4 uFrostPass = vec4(0.0);
#endif
uniform float uBackSkip;
uniform float uCssPx;
uniform sampler2D uAround;
uniform vec4 uAroundBox;
uniform float uAroundScale, uReach;
uniform vec4 uMirror, uSeen;
uniform vec2 uBounce;
uniform float uFall, uSoft;
uniform vec2 uUnder;
uniform float uNearCount;
uniform vec4 uNear[4], uNearShape[4], uNearTint[4], uNearLine[4], uNearLook[4], uNearShade[4], uNearMirror[4], uNearGlow[4], uNearLight[4];
uniform vec2 uNearPair[4];
uniform float uNearFade;
out vec4 outColor;

vec2 toUv(vec2 d) {
  vec2 q = d * uUnit;
  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));
}
vec3 backdrop(vec2 st, float lod) {
  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));
  return c.rgb + (1.0 - c.a) * uSurface;
}
vec3 around(vec2 d, float spread) {
  vec2 st = clamp((d - uAroundBox.xy) / uAroundBox.zw, vec2(0.002), vec2(0.998));
  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));
  return c.rgb + (1.0 - c.a) * uSurface;
}
#ifdef FACE
float tabProfile(float within, float band) {
  float t = clamp(within / max(band, 1e-4), 0.0, 1.0);
  return 1.0 - sqrt(t * (2.0 - t));
}
float faceCover(float d, float px) {
  return 1.0 - smoothstep(-0.8 * px, 0.8 * px, d);
}
float faceLine(float d, float width, float px) {
  float line = 7.0 * (faceCover(d - width * 0.173, px) + faceCover(d - width * 0.827, px)) + 16.0 * faceCover(d - width * 0.5, px);
  return max(line / 30.0 - faceCover(d, px), 0.0);
}
float faceEdge(float x) {
  float a = abs(x) * 0.70710678;
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  float t2 = t * t;
  return 0.5 * (1.0 + sign(x) * (1.0 - 1.0 / (t2 * t2)));
}
float faceLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 faceFinish(vec3 seen, vec2 n, float d, float px, vec2 light, float follow) {
  if (d <= -18.0 || follow < 0.0) return seen;
  float depth = max(-d, 0.0);
  vec2 from = normalize(mix(vec2(0.0, -1.0), uLightDir, follow) + vec2(1e-4, 0.0));
  float facing = follow > 0.0 ? dot(n, from) : -n.y;
  float flank = 1.0 - abs(facing);
  float bump = depth < 7.0 ? smoothstep(0.0, 7.0, depth) : 1.0 - smoothstep(7.0, 18.0, depth);
  seen *= 1.0 - 0.019 * (max(facing, 0.0) * bump + flank * (1.0 - smoothstep(5.0, 17.0, depth)));
  float shine = abs(facing * facing * facing);
  shine *= mix(1.0, facing > 0.0 ? 2.8 : 0.6, follow);
  seen += (1.0 - seen) * light.y * shine * max(1.0 - depth / 6.0, 0.0);
  return min(seen + light.x * shine * faceLine(-d, 1.02, px) / max(faceCover(d, px), 1e-4), vec3(1.0));
}
float faceHairline(vec3 page, vec2 n, float d, float px, vec2 dark) {
  return faceLine(d, 0.85, px) * min(dark.x * mix(dark.y, 1.0, 1.0 - abs(n.y)) / max(faceLuma(page), 0.35), 0.9);
}
vec3 tabField(vec2 p, vec2 h) {
  float r = min(h.x, h.y);
  vec2 v = p - clamp(p, r - h, h - r);
  float l = length(v);
  return vec3(l > 1e-4 ? v / l : vec2(0.0, -1.0), l - r);
}
vec2 tabUv(vec2 p) {
  return toUv(uCenter + vec2(uBodyX, 0.0) + p * uCssPx * uFaceCast.w);
}
vec3 tabSeen(vec2 p, vec2 h) {
  vec3 f = tabField(p, h);
  if (f.z >= 0.0) return backdrop(tabUv(p), 0.0);
  float within = -f.z;
  float size = 2.0 * min(h.x, h.y);
  float inner = min(60.0, 0.15 * size) * uTab.x * tabProfile(within, min(0.1 * size, 20.0) * uTab.x);
  float below = 9.0 * uTab.y * tabProfile(within + inner, 36.0);
  vec3 ground = backdrop(tabUv(p + f.xy * (below * uTab.x - inner)), 0.0);
  float material = 0.2 * size * uTab.x * tabProfile(within, 0.16 * size);
  float content = 17.5 * uTab.x * tabProfile(within + material, 11.2);
  vec4 label = textureLod(uFront, tabUv((p - f.xy * (material + content)) / max(uTab.z, 1e-3)), 0.0);
  label.rgb = min(label.rgb + label.a * uTab.w * 0.62 * max(ground - 0.06, 0.0), vec3(label.a));
  return label.rgb + ground * (1.0 - label.a);
}
vec3 tabLens(vec2 p) {
  vec2 h = uHalf / (uCssPx * uFaceCast.w);
  float px = uDevicePx / (uCssPx * uFaceCast.w);
  vec3 f = tabField(p, h);
  vec2 n = f.xy;
  float depth = max(-f.z, 0.0);
  vec3 seen = tabSeen(p, h);
  if (depth < 14.0) {
    vec2 way = mat2(-0.258819, 0.965926, 0.965926, 0.258819) * n * (2.0 * min(h.x, h.y) * uTab.x / 57.0);
    vec3 w1 = tabSeen(p + way, h);
    vec3 c1 = tabSeen(p - way, h);
    vec3 w2 = tabSeen(p + 2.0 * way, h);
    vec3 c2 = tabSeen(p - 2.0 * way, h);
    vec3 w3 = tabSeen(p + 3.0 * way, h);
    vec3 c3 = tabSeen(p - 3.0 * way, h);
    vec3 parted = vec3(
      (w1.r + 2.0 * w2.r + 3.0 * w3.r) / 6.0,
      (3.0 * seen.g + 2.0 * (w1.g + c1.g) + w2.g + c2.g) / 9.0,
      (c1.b + 2.0 * c2.b + 3.0 * c3.b) / 6.0);
    seen = mix(seen, parted, (1.0 - depth / 14.0) * smoothstep(0.0, px, depth) * uTab.x);
  }
  return seen;
}
vec4 tabFace(vec2 p) {
  vec2 h = uHalf / uCssPx;
  float px = uDevicePx / uCssPx;
  vec3 f = tabField(p, h);
  vec2 n = f.xy;
  float d = f.z;
  float cover = faceCover(d, px);
  float dark = 0.0;
  if (cover < 1.0) {
    float sigma = mix(1.0, 3.0, uTab.x);
    float drop = tabField(p - vec2(0.0, 8.0), h).z;
    dark = 0.1 * uTab.x * (faceEdge((drop + 4.0) / sigma) - faceEdge(drop / sigma));
    dark += min((1.45 + 0.6 * abs(n.y)) * faceHairline(backdrop(toUv(uCenter + vec2(uBodyX, 0.0) + p * uCssPx), 0.0), n, d, px, uFaceLight.zw), 0.95) * uTab.x * (1.0 - dark);
  }
  if (cover <= 0.0) return vec4(0.0, 0.0, 0.0, dark);
  vec3 seen = tabLens(p / uFaceCast.w);
  float depth = max(-d, 0.0);
  float weight = uTab.x * (1.0 - smoothstep(0.16, 0.4, depth / min(h.x, h.y)));
  if (weight > 0.0) {
    vec3 lit = faceFinish(seen, n, d, px, uFaceLight.xy, uFaceAim);
    lit *= 1.0 - min(faceLine(-d, px * 0.9, px) / max(cover, 1e-4), 1.0) * mix(0.16, 0.07 * (1.0 - abs(n.y)), uTab.w);
    seen = mix(seen, lit, weight);
  }
  return vec4(seen * cover, cover + dark * (1.0 - cover));
}
#endif
vec3 frosted(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod) * w;
    total += w;
  }
  return sum / total;
}
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b);
}
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
#ifdef FACE
vec2 squircleTurn(float s, float psi) {
  float from = 1.5707963 - 0.7853982 * s;
  if (s < 1e-3 || psi <= from) return vec2(1.0, 0.0);
  float span = 1.5707963 + atan(s) - from;
  float root = sqrt(1.0 + s * s);
  float m1 = s * root * span;
  float k1 = s * s * (-0.76417 + s * (0.00658 + s * (1.63745 - 0.77474 * s)));
  float k2 = s * s * (0.29963 + s * (-0.15395 + s * (0.60184 + 0.57503 * s)));
  float u = clamp((psi - from) / span, 0.0, 1.0);
  float v = 1.0 - u;
  float bump = u * u * v * v;
  float bumps = 2.0 * u * v * v - 2.0 * u * u * v;
  float at = 1.0 + u * u * ((3.0 - 2.0 * u) * (root - 1.0) + (u - 1.0) * m1) + k1 * bump + k2 * bump * u;
  float slope = u * (6.0 * v * (root - 1.0) + (3.0 * u - 2.0) * m1) + k1 * bumps + k2 * (bumps * u + bump);
  return vec2(at, slope / span);
}
float squircle(vec2 p, vec2 b, float r, float much) {
  r = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  float edge = max(q.x, q.y) - r;
  if (r < 1e-3) return edge;
  vec2 s = clamp(b / r - 1.0, 0.0, 0.8125 * much);
  float span = length(q);
  if (span < 1e-4 || q.y < -s.y * q.x || q.x < -s.x * q.y) return edge;
  float phi = atan(q.y, q.x);
  bool top = phi > 0.7853982;
  vec2 turn = squircleTurn(top ? s.x : s.y, top ? phi : 1.5707963 - phi);
  float slope = turn.y / turn.x;
  return max((span - r * turn.x) * inversesqrt(1.0 + slope * slope), edge);
}
#endif
float bodyRect(vec2 p, vec4 r) {
#ifdef FACE
  if (uFaceMade.y > 0.0) return squircle(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z), uFaceMade.y);
#endif
  return roundRect(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z));
}
float melt(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(a, b, h) - k * h * (1.0 - h);
}
float bodyShape(vec2 p) {
  float body = bodyRect(p - vec2(uBodyX, 0.0), uCorners);
#ifdef DROPS
  if (uDrop.y > 0.0) {
    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;
    float k = max(uDrop.z, 1e-3);
    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);
    body = mix(d, body, h) - k * h * (1.0 - h);
  }
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uDropCount) break;
    body = melt(length(p - uDrops[i].xy) - uDrops[i].z, body, max(uDrops[i].w, 1e-3));
  }
#endif
  return body;
}
float blobRect(vec2 p) {
#ifdef FACE
  if (uFrameOn.y > 0.0) return squircle(p - uBlob.xy, uBlob.zw, uBlobShape.x, 1.0);
#endif
  return roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x);
}
float blobSoft(vec2 p) {
  float k = uBlobShape.y;
  if (uBlobNeck.y > 0.0) {
    float n = (p.x - uBlobNeck.x) / uBlobNeck.y;
    k *= exp(0.2 - sqrt(n * n + 0.04));
  }
  if (uBlobFade.x > 0.0) {
    float back = smoothstep(-uHalf.y, -uHalf.y + 2.0 * uHalf.y * max(uBlobFade.y, 0.01), p.y * sign(uBlob.y));
    k *= mix(1.0, back, uBlobFade.x);
  }
  return max(k, 1e-3);
}
float selfShape(vec2 p) {
  float s = bodyShape(p);
#ifdef BLOB
  if (uBlobShape.y <= 0.0) return s;
  return melt(blobRect(p), s, blobSoft(p));
#else
  return s;
#endif
}
float nearBox(int i, vec2 p) {
  return roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].x);
}
float shape(vec2 p) {
  float s = selfShape(p);
#if defined(NEAR) || defined(BLOB)
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    s = melt(nearBox(i, p), s, max(uNearShape[i].z, 1e-3));
  }
#else
  if (uNever > 0.0) s = min(s, length(p) - uNever);
#endif
  return s;
}
float caster(vec2 p) {
  return uBlobShape.y > 0.0 && uBlobLine.z > 0.5 ? bodyShape(p) : shape(p);
}
float field(vec2 p) {
  float f = bodyRect(p - vec2(uBodyX, 0.0), uFieldCorners);
#ifdef BLOB
  if (uBlobShape.y > 0.0) f = melt(blobRect(p), f, blobSoft(p));
#endif
#ifdef NEAR
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    f = melt(roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].y), f, max(uNearShape[i].z, 1e-3));
  }
#endif
  return f;
}
float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}
float radialRatio(float d) {
  return clamp(1.0 - abs(d) / (min(uHalf.x, uHalf.y) * uEdgeBand / 0.35), 0.0, 1.0);
}
vec2 radialBend(vec2 q, float d) {
  vec2 c = q - vec2(uBodyX, 0.0);
  float k = pow(radialRatio(d), uBendCurve) * smoothstep(1.5 * uCssPx, -0.5 * uCssPx, d);
  return -c / max(length(c), 1e-4) * k * uRadial;
}
vec3 frostedRadial(vec2 q, float dq, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    vec2 t = q + r * vec2(cos(a), sin(a));
    float dt = shape(t);
    float w = exp(-0.5 * r * r / (sigma * sigma)) * step(dt, 0.0);
    sum += backdrop(toUv(uCenter + t + radialBend(t, dt)), lod) * w;
    total += w;
  }
  return total > 1e-4 ? sum / total : backdrop(toUv(uCenter + q + radialBend(q, dq)), lod);
}
float frostDeep(float d) {
  if (uFrostPass.x < 1.5) return 0.0;
  float band = 4.0 * uFrostPass.y * uDevicePx;
  return 1.0 - smoothstep(-band, -0.5 * band, d);
}
vec3 frostPicture() {
  return texture(uFrostPic, (gl_FragCoord.xy - uAt) * uFrostPass.zw).rgb;
}

#ifdef FACE
vec4 spelled(float x) {
  highp uint bits = floatBitsToUint(x);
  return vec4(uvec4(bits, bits >> 8, bits >> 16, bits >> 24) & 255u) / 255.0;
}
float kept(int colour) {
  highp uvec4 b = uvec4(texelFetch(uKeptPic, ivec3(ivec2(gl_FragCoord.xy - uAt - uKept.yz), colour), 0) * 255.0 + 0.5);
  return uintBitsToFloat(b.x | b.y << 8 | b.z << 16 | b.w << 24);
}
vec3 faceFrost(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += pow(max(backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod), vec3(0.0)), vec3(uFaceBend.w)) * w;
    total += w;
  }
  return pow(sum / total, vec3(1.0 / uFaceBend.w));
}
vec3 faceGlass(vec3 frost, vec2 local, vec2 n, float d) {
  float px = uDevicePx / uCssPx;
  float dist = d / uCssPx;
  float within = max(-dist, 0.0);
  float halfMin = min(uHalf.x, uHalf.y) / uCssPx;
  float luma = faceLuma(frost);
  float most = max(max(frost.r, frost.g), frost.b);
  float chroma = most - min(min(frost.r, frost.g), frost.b);
  float saturation = uFace.w * (1.0 - 0.38 * smoothstep(0.12, 0.72, chroma));
  vec3 seen = uFace.x > 0.0 ? clamp(vec3(uFace.x + luma * (uFace.y - uFace.z * luma)) + (frost - luma) * saturation, 0.0, 1.0) : frost;
  if (within < 1.0 && uFace.x > 0.0) {
    float outer = max(16.0, halfMin * 0.5) * tabProfile(within, max(16.0, halfMin * 0.4));
    seen = mix(seen, faceFrost(uCenter + local + n * outer * uCssPx, uFaceMore.y), 0.6 * (1.0 - within));
  }
  if (uFaceTint.a > 0.0) seen = mix(seen, clamp(uFaceTint.rgb * (0.75 + 0.5 * faceLuma(seen)), 0.0, 1.0), uFaceTint.a);
  vec3 lit = faceFinish(seen, n, dist, px, uFaceLight.xy, uFaceAim);
  bool crisp = uFaceMore.y <= 0.0;
  float reach = min(crisp ? 5.0 : 12.0, 0.6 * halfMin);
  if (within < reach && uFaceAim >= 0.0) {
    float wash = 1.0 - within / reach;
    vec2 edge = uCenter + local - n * d;
    vec2 ray = n * 60.0 * uCssPx;
    float soft = uFaceMore.y * 1.6;
    vec3 nearby;
    if (crisp) {
      vec2 side = vec2(-ray.y, ray.x) * 0.1;
      nearby = 0.24 * around(edge + ray * 0.24 - side, 0.0) + 0.22 * around(edge + ray * 0.4 + side, 0.0) + 0.2 * around(edge + ray * 0.57, 0.0) + 0.18 * around(edge + ray * 0.76 - side, 0.0) + 0.16 * around(edge + ray * 0.98 + side, 0.0);
    } else {
      vec3 far = around(edge + ray, soft);
      nearby = max(0.42 * around(edge + ray * 0.33, soft) + 0.34 * around(edge + ray * 0.66, soft) + 0.24 * far, 0.62 * far);
    }
    float hue = max(max(nearby.r, nearby.g), nearby.b) - min(min(nearby.r, nearby.g), nearby.b);
    if (hue > 0.008) {
      vec3 delta = max(nearby - around(edge, soft), vec3(0.0));
      float peak = max(max(delta.r, delta.g), delta.b);
      if (peak > 0.0) {
        float bevel = faceLine(-dist, 1.2, px) / max(faceCover(dist, px), 1e-4);
        vec2 off = (local - n * d - vec2(uBodyX, 0.0)) / uHalf;
        float glint = 1.0 - smoothstep(0.0, 0.75, abs(dot(off, vec2(-n.y, n.x))));
        lit += (1.0 - lit) * delta * (crisp ? 0.55 : inversesqrt(0.05 + peak)) * smoothstep(0.008, 0.075, hue) * (0.3 * wash * wash + (0.66 + 0.2 * glint) * bevel);
      }
    }
  }
  return lit;
}
#endif
void main() {
  bool pre = uFrostPass.x > 0.5 && uFrostPass.x < 1.5;
  vec2 fc = gl_FragCoord.xy - uAt;
  if (pre) fc *= uFrostPass.y;
  float frostReach = pre ? 1.0 + 2.0 * uFrostPass.y * uDevicePx : 1.0;
  vec2 px = vec2(fc.x, uSize.y - fc.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);
#ifdef FACE
  bool faced = uFaceBend.x > 0.0;
  bool blends = faced && uFaceMore.x < 1.0;
  if (faced && uTab.x > 0.0) {
    outColor = pre ? vec4(0.0) : tabFace((local - vec2(uBodyX, 0.0)) / uCssPx);
    return;
  }
#endif

  float side = -1.0;
  float share = 1.0;
  float mine = dist;
  float nearTotal = 1.0;
  float nearT[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float nearD[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float scale = 1.0;
  float bevel = uBevel;
  float refract = uRefract;
  float blurShift = uBlurShift;
  float shadowAmount = uShadow;
  float shadowSoft = uShadowSoft;
  float shadowOffset = uShadowOffset;
  float ny = local.y / uHalf.y;
  float nx = (local.x - uBodyX) / uHalf.x;
  float ly = local.y;
  vec2 lightDir = uLightDir;
  vec3 lineColor = uBorder;
  float lineAlpha = step(1e-4, uBorderWidth) * uBorderAlpha;
  float lineWidth = uBorderWidth;
  vec3 mirrorShape = vec3(uMirror.z, uReach, uSoft);
  float glowNear = 0.0;
  float lightNear = 0.0;
  float ownLight = 1.0;
  if (uNearCount > 0.0) {
    mine = selfShape(local);
    float nearest = 1e9;
    float sumScale = 1.0;
    float sumBevel = uBevel;
    float sumRefract = uRefract;
    vec3 sumShadow = vec3(uShadow, uShadowSoft, uShadowOffset);
    vec3 sumPlace = vec3(ny, nx, ly);
    vec2 sumDir = uLightDir;
    vec3 sumLine = uBorder * lineAlpha;
    float sumAlpha = lineAlpha;
    float sumWidth = uBorderWidth * lineAlpha;
    vec3 sumMirror = mirrorShape;
    float apartAll = 0.0;
    float glowJoined = 0.0;
    float lightJoined = 0.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float d = nearBox(i, local);
      nearD[i] = d;
      nearest = min(nearest, d);
      float t = clamp(0.5 + (mine - d) / max(uNearShape[i].z, 1e-3), 0.0, 1.0);
      nearT[i] = t;
      float r = t / max(1.0 - t, 1e-4);
      nearTotal += r;
      vec4 n = uNear[i];
      sumScale += r * uNearShade[i].w;
      sumBevel += r * uNearShape[i].w;
      sumRefract += r * uNearLook[i].x;
      sumShadow += r * uNearShade[i].xyz;
      sumPlace += r * vec3((local.y - n.y) / n.w, (local.x - n.x) / n.z, local.y - n.y);
      sumDir += r * vec2(cos(uNearLook[i].w), sin(uNearLook[i].w));
      float a = uNearLine[i].w;
      sumLine += r * a * uNearLine[i].rgb;
      sumAlpha += r * a;
      sumWidth += r * a * uNearLook[i].z;
      sumMirror += r * uNearMirror[i].xyz;
      float join = uNearPair[i].y * exp(-max(d - mine, 0.0) / max(uHalf.y * uNearFade, 0.5));
      float apart = r * (1.0 - join);
      apartAll += apart;
      vec2 gd = (local - uNearGlow[i].xy) / max(uNearGlow[i].z, 1.0);
      float glow = uNearGlow[i].w * exp(-dot(gd, gd));
      float light = uNearLight[i].w * max(1.0 - length(local - uNearLight[i].xy) / max(uNearLight[i].z, 1e-3), 0.0);
      glowNear += apart * glow;
      lightNear += apart * light;
      glowJoined += join * glow;
      lightJoined += join * light;
    }
    side = mine - nearest;
    share = clamp(0.5 - side / (4.0 * uDevicePx), 0.0, 1.0);
    scale = sumScale / nearTotal;
    bevel = sumBevel / nearTotal;
    refract = sumRefract / nearTotal;
    blurShift = uBlurShift + log2(max(scale, 1e-3));
    shadowAmount = sumShadow.x / nearTotal;
    shadowSoft = sumShadow.y / nearTotal;
    shadowOffset = sumShadow.z / nearTotal;
    ny = sumPlace.x / nearTotal;
    nx = sumPlace.y / nearTotal;
    ly = sumPlace.z / nearTotal;
    if (dot(sumDir, sumDir) > 1e-6) lightDir = normalize(sumDir);
    lineAlpha = sumAlpha / nearTotal;
    if (sumAlpha > 1e-4) {
      lineColor = sumLine / sumAlpha;
      lineWidth = sumWidth / sumAlpha;
    }
    mirrorShape = sumMirror / nearTotal;
    glowNear = glowNear / nearTotal + glowJoined;
    lightNear = lightNear / nearTotal + lightJoined;
    ownLight = 1.0 - apartAll / nearTotal;
  }

  float aa = max(fwidth(dist), 1e-4);
#ifdef FACE
  if (faced && !blends) aa = 0.8 * uDevicePx;
#endif
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  float cover = 1.0;
#ifdef NEAR
  if (uNearCount > 0.0) {
    float fade = 4.0 * uCssPx;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float s = mine - nearD[i];
      if (uNearPair[i].x > 0.5) cover *= step(s, fade + 2.0 * uDevicePx);
      else cover *= smoothstep(fade, -fade, s);
    }
  }
#else
  if (uNever > 0.0) cover *= uNever;
#endif
  bool bare = !pre && mask * cover < 1.0;

  float border = min(min(px.x - uRoom.x, px.y - uRoom.y), min(uSize.x - px.x - uRoom.x, uSize.y - px.y));
  float stacked = 0.0;
#ifdef NEAR
  if (bare && uNearCount > 0.0) {
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      vec4 n = uNear[i];
      float gapX = abs(n.x - uBodyX) - uHalf.x - n.z;
      float gapY = abs(n.y) - uHalf.y - n.w;
      stacked = max(stacked, smoothstep(0.0, 1.0, (gapY - gapX) / max(min(uHalf.y, n.w), 1e-3)));
    }
  }
#endif
  float sh = 0.0;
  bool shaded = bare && (uShadow > 0.0 || uNearCount > 0.0);
#ifdef FACE
  if (faced && !blends) shaded = false;
#endif
  if (shaded) {
    float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
    float outside = mix(smoothstep(-4.0 * scale, 14.0 * scale, dist), 1.0, uShadowFlush);
    float near = 1.0 - smoothstep(-6.0 * scale, shadowSoft, caster(local - vec2(0.0, shadowOffset)));
    float far = 1.0 - smoothstep(-10.0 * scale, shadowSoft * 1.5, caster(local - vec2(0.0, shadowOffset * 1.6)));
    sh = clamp((near + far) * shadowAmount * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
    if (stacked > 0.0) {
      bool alone = uBlobShape.y > 0.0 && uBlobLine.z > 0.5;
      vec2 nearAt = local - vec2(0.0, uShadowOffset);
      vec2 farAt = local - vec2(0.0, uShadowOffset * 1.6);
      float ownNear = 1.0 - smoothstep(-6.0, uShadowSoft, alone ? bodyShape(nearAt) : selfShape(nearAt));
      float ownFar = 1.0 - smoothstep(-10.0, uShadowSoft * 1.5, alone ? bodyShape(farAt) : selfShape(farAt));
      float ownFade = smoothstep(-0.1, 0.9, local.y / uHalf.y) * 0.92 + 0.08;
      float ownOutside = mix(smoothstep(-4.0, 14.0, mine), 1.0, uShadowFlush);
      float own = clamp((ownNear + ownFar) * uShadow * ownFade * ownOutside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
      sh = mix(sh, own, stacked);
    }
  }
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));
#ifdef FACE
  if (faced && bare) {
    float shade = uFaceCast.z * (1.0 - faceEdge(caster(local - vec2(0.0, uFaceCast.x * uCssPx)) / (uFaceCast.y * uCssPx)));
    float d = dist / uCssPx;
    if (d < 2.5 && uFaceLight.z > 0.0) {
      float e = 0.5 * uCssPx;
      vec2 n = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);
      shade += (1.0 - shade) * faceHairline(backdrop(toUv(uCenter + local), 0.0), n, d, uDevicePx / uCssPx, uFaceLight.zw);
    }
    outsideCol = mix(outsideCol, vec4(0.0, 0.0, 0.0, shade), uFaceMore.x);
  }
  float frameHere = uFrameOn.y > 0.0 ? max(uFrameOn.x, uBlobShape.y > 0.0 ? smoothstep(-2.0, 8.0, bodyRect(local - vec2(uBodyX, 0.0), uCorners)) : 0.0) : 0.0;
  vec2 frameOut = vec2(0.0, -1.0);
#ifdef FRAME
  if (frameHere > 0.0 && dist > -18.0 * uCssPx && dist < 2.5 * uCssPx) {
    float e = 0.5 * uCssPx;
    frameOut = normalize(vec2(shape(local + vec2(e, 0.0)) - shape(local - vec2(e, 0.0)), shape(local + vec2(0.0, e)) - shape(local - vec2(0.0, e))) + 1e-6);
    float line = frameHere * faceHairline(backdrop(toUv(uCenter + local), 0.0), frameOut, dist / uCssPx, uDevicePx / uCssPx, uFrame.zw);
    outsideCol = vec4(0.0, 0.0, 0.0, line) + outsideCol * (1.0 - line);
  }
#endif
#endif

  float glowAt = 0.0;
  if (uGlow.w > 0.0) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    glowAt = uGlow.w * exp(-dot(gd, gd));
    if (uGlowHalo.x > 0.5) {
      float edgeDist = uGlowHalo.x > 1.5 ? roundRect(local - uBlob.xy, uBlob.zw, uBlobShape.x) : bodyRect(local - vec2(uBodyX, 0.0), uCorners);
      float halo = glowAt * uGlowHalo.y * exp(-max(edgeDist, 0.0) / 28.0) * smoothstep(0.0, 14.0, border);
      float pageL = max(dot(uSurface, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      float pageMax = max(max(uSurface.r, uSurface.g), uSurface.b);
      float cover = clamp((pow(pageL, 1.0 / (1.0 + halo)) / pageL - 1.0) * pageMax / max(1.0 - pageMax, 1e-3), 0.0, 1.0);
      outsideCol = vec4(uSurface / max(pageMax, 1e-3) * cover, cover + outsideCol.a * (1.0 - cover));
    }
  }

  if (uNearCount > 0.0) {
    outsideCol *= stacked > 0.0 ? mix(share, 1.0, stacked) : share;
    if (cover <= 0.0 && !pre) {
      outColor = outsideCol * (1.0 - mask);
      return;
    }
  }
  if (mask <= 0.0 && !pre) {
    outColor = outsideCol;
    return;
  }

#ifdef FACE
  vec3 faceBody = vec3(0.0);
  float faceShare = blends ? uFaceMore.x * (uBlobShape.y > 0.0 ? 1.0 - smoothstep(-2.0, uFaceMore.z, bodyRect(local - vec2(uBodyX, 0.0), uCorners)) : 1.0) : 1.0;
  if (faced && faceShare > 0.0 && !(pre && blends)) {
    float e = 0.5 * uCssPx;
    vec2 n = normalize(vec2(shape(local + vec2(e, 0.0)) - shape(local - vec2(e, 0.0)), shape(local + vec2(0.0, e)) - shape(local - vec2(0.0, e))) + 1e-6);
    float halfMin = min(uHalf.x, uHalf.y);
    float pull = halfMin * uFaceBend.y * tabProfile(max(-dist, 0.0), clamp(uFaceBend.x * uCssPx, uCssPx, halfMin));
    float deep = pre || blends ? 0.0 : frostDeep(dist);
    vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
    if (uKept.x > 3.5) frost = vec3(kept(0), kept(1), kept(2));
    else if (deep < 1.0) {
      vec2 at = uCenter + local;
      vec3 here = uFaceMore.y > 0.0 ? faceFrost(at - n * pull, uFaceMore.y) : backdrop(toUv(at - n * pull), 0.0);
      float parted = uFaceMade.x * pull / max(halfMin * uFaceBend.y, 1e-3);
      if (parted > 0.001) {
        vec2 red = at - n * pull * (1.0 - parted);
        vec2 blue = at - n * pull * (1.0 + parted);
        here.r = uFaceMore.y > 0.0 ? faceFrost(red, uFaceMore.y).r : backdrop(toUv(red), 0.0).r;
        here.b = uFaceMore.y > 0.0 ? faceFrost(blue, uFaceMore.y).b : backdrop(toUv(blue), 0.0).b;
      }
      frost = mix(here, frost, deep);
    }
    if (pre) {
      outColor = vec4(frost, 1.0);
      return;
    }
    if (uKept.x > 0.5 && uKept.x < 3.5) {
      outColor = spelled(uKept.x < 1.5 ? frost.r : uKept.x < 2.5 ? frost.g : frost.b);
      return;
    }
    vec3 face = faceGlass(frost * (1.0 - uFaceBend.z), local, n, dist);
    faceBody = face;
    if (uFaceAim >= 0.0) {
      float glow = glowAt;
      if (uNearCount > 0.0) glow = glow * ownLight + glowNear;
      float faceL = max(faceLuma(face), 1e-4);
      face *= pow(faceL, 1.0 / (1.0 + glow)) / faceL;
      float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
      if (uNearCount > 0.0) white = white * ownLight + lightNear;
      face = mix(face, vec3(1.0), min(white, 1.0));
#ifdef LIT
      if (!blends) {
        outColor = mix(outsideCol, vec4(clamp(face, 0.0, 1.0), 1.0), mask * cover);
        return;
      }
      faceBody = face;
#else
      outColor = mix(outsideCol, vec4(clamp(face, 0.0, 1.0), 1.0), mask * cover);
      return;
#endif
    }
  }
#endif

#ifdef LIT
  float lit = 1.0;
  if (uBlobShape.y > 0.0) lit = 1.0 - smoothstep(-2.0, 8.0, bodyRect(local - vec2(uBodyX, 0.0), uCorners));
  float own = (1.0 - lit) * uBlobLine.z;
  float frostCover = mix(uFrost, uBlobMat.x, own);
  float frostBlur = mix(uFrostBlur, uBlobMat.y, own);
  float bendCurve = mix(uBendCurve, uBlobMat.z, own);
  float edgeBand = mix(uEdgeBand, uBlobMat.w, own);

  float e = 1.25 * scale;
  float h = height(local, bevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), bevel) - h, height(local + vec2(0.0, e), bevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0 * scale, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, bevel * edgeBand, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  vec3 glass;
#ifdef FACE
  if (faced && !blends) {
    glass = faceBody;
  } else if (uTab.x > 0.0) {
    glass = tabLens((local - vec2(uBodyX, 0.0)) / (uCssPx * uFaceCast.w));
  } else
#endif
  if (uTextured > 0.5 && uBezel.x > 0.0) {
    float fd = field(local);
    vec2 way = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
    float x = clamp(-dist / uBezel.x, 0.0, 1.0);
    float pull = uBezel.y * (1.0 - sqrt((2.0 - x) * x));
    vec2 middle = uCenter + vec2(uBodyX, 0.0);
    vec2 base = middle + (local - vec2(uBodyX, 0.0)) / uBezel.z - way * pull;
    vec2 spread = way * pull * uBezel.w;
    bool split = dot(spread, spread) * uUnit * uUnit >= 0.04;
    if (frostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) {
        vec3 here = split
          ? vec3(frosted(base + spread * 0.7778, frostBlur).r, frosted(base, frostBlur).g, frosted(base - spread * 0.7778, frostBlur).b)
          : frosted(base, frostBlur);
        frost = mix(here, frost, deep);
      }
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = frost;
    } else if (split) {
      float wide = max(log2(max(length(spread) * uUnit / 3.0, 1.0)), 0.0);
      vec3 a = backdrop(toUv(base + spread), wide);
      vec3 b = backdrop(toUv(base + spread * 0.6667), wide);
      vec3 c = backdrop(toUv(base + spread * 0.3333), wide);
      vec3 d = backdrop(toUv(base), wide);
      vec3 f = backdrop(toUv(base - spread * 0.3333), wide);
      vec3 g = backdrop(toUv(base - spread * 0.6667), wide);
      vec3 k = backdrop(toUv(base - spread), wide);
      glass = vec3(
        (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
        (b.g * 0.3333 + c.g * 0.6667 + d.g + f.g * 0.6667 + g.g * 0.3333) / 3.0,
        (f.b * 0.3333 + g.b * 0.6667 + k.b) * 0.5);
    } else {
      glass = backdrop(toUv(base), 0.0);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5 && (uRadial.x > 0.0 || uRadial.y > 0.0)) {
    float ratio = radialRatio(dist);
    float sharpLod = max(uBlurShift, 0.0);
    if (uFrostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frostedRadial(local, dist, uFrostBlur * mix(1.0, uFrostEdge, pow(ratio, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod), frost, uFrostMix) : frost;
    } else {
      glass = bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5) {
    float bendEdge = edge;
    vec2 bendDir = dir;
    if (uBand > 0.0) {
      float fd = field(local);
      bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
    }
    vec2 magnified = local / (uMag * h + 1.0);
    vec2 bend = -bendDir * refract * pow(bendEdge, bendCurve);
    float split = uDisp * 0.35 * (1.0 - own);
    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + blurShift, 0.0);
    vec2 at = uCenter + magnified;
    if (frostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frosted(at + bend, frostBlur * mix(1.0, uFrostEdge, pow(bendEdge, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(at, bend, split, lod), frost, uFrostMix) : frost;
    } else {
      glass = bent(at, bend, split, lod);
    }
    float vivid = mix(uSaturation, uBlobLook.w, own);
    if (vivid != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, vivid), 0.0);
  } else {
    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);
  }

  if (pre) {
    outColor = vec4(0.0);
    return;
  }

  float top = ((1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase) * lit;
  vec3 topDim = dim(1.0 - vec3(1.0, 1.0, 0.72) * top);
  glass *= topDim;
  vec3 seenThrough = glass;

  glass = mix(glass, mix(uColor, uBlobLook.rgb, own), frostCover * step(0.5, uTextured));
#ifdef FACE
  if (blends && uFaceAim < 0.0) glass = mix(glass, faceBody, faceShare);
#endif
  float mirrorShare = 1.0;
#ifdef NEAR
  if (uNearCount > 0.0) {
    vec3 sumLook = glass;
    float sumW = 1.0;
    float sumMirrors = 1.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      bool clearNear = uNearLook[i].y > 0.5;
      float t = clearNear == (uTextured > 0.5) ? nearT[i] : (clearNear ? 0.0 : min(1.0, 2.0 * nearT[i]));
      float w = t / max(1.0 - t, 1e-4);
      vec3 look = clearNear ? mix(seenThrough, uNearTint[i].rgb, uNearTint[i].a) : mix(uSurface, uNearTint[i].rgb, 1.0 - edge * uEdgeClear) * topDim;
      sumLook += w * look;
      sumW += w;
      sumMirrors += w * uNearMirror[i].w;
    }
    glass = sumLook / sumW;
    mirrorShare = sumMirrors / sumW;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      mirrorShare *= 1.0 - 4.0 * nearT[i] * (1.0 - nearT[i]);
    }
  }
#endif

  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float inner = uInner * lit;
  float innerBand = smoothstep(bevel * -0.19, bevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);
  float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * inner * 2.0);
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  float ring = exp(-hx * hx);
  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);

  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, scale) * uRimWidth;
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(ly / (30.0 * scale)) * (ly / (30.0 * scale)));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, lightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float lean = uLightMix * 0.4;
  float rimDir = mix(studio, aimed, lean);
  float front = mix(right, facing, lean);
  float back = mix(left, away, lean);
  float into = clamp(-dist / mirrorShape.x, 0.0, 1.0);
  float look = mirrorShape.y * (1.0 - into);
  vec2 rimAt = uCenter + local - dir * dist;
  vec2 across = vec2(-dir.y, dir.x) * mirrorShape.z * 0.7;
  bool mirrors = uMirror.x + uMirror.y > 0.0 && into < 1.0;
  float inside = min(uHalf.x, uHalf.y);
  vec3 seen = vec3(0.0);
  vec3 under = mirrors ? vec3(0.0) : uSurface;
  for (int i = 0; i < 3; i++) {
    float ahead = look * (0.4 + 0.3 * float(i));
    vec2 at = rimAt + dir * ahead;
    seen += (around(at, mirrorShape.z) * 0.4 + around(at + across, mirrorShape.z) * 0.3 + around(at - across, mirrorShape.z) * 0.3) * uSeen[i];
    if (mirrors) {
      vec2 below = rimAt - dir * min(ahead, inside);
      under += (around(below, mirrorShape.z) * 0.4 + around(below + across, mirrorShape.z) * 0.3 + around(below - across, mirrorShape.z) * 0.3) * uSeen[i];
    }
  }
  vec3 lies = abs(under - uSurface);
  under = mix(uSurface, under, smoothstep(uUnder.x, uUnder.y, max(max(lies.r, lies.g), lies.b)));
  float seenMax = max(max(seen.r, seen.g), seen.b);
  vec3 bounce = mix(vec3(1.0), seen / max(seenMax, 1e-3), smoothstep(0.08, 0.5, seenMax) * uBounce.y);
  vec3 rimCol = mix(vec3(1.0), bounce, down * 0.6);
  rimCol = mix(rimCol, bounce * uBounce.x, back * 0.85);
  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel * step(0.001, uRim)) * lit;

  vec3 differs = (seen - under) * uSeen.w;
  float much = max(max(abs(differs.r), abs(differs.g)), abs(differs.b));
  vec3 hue = differs / max(much, 1e-4);
  much = min(much, 1.0);
  float band = pow(1.0 - into, uFall) * uMirror.y * smoothstep(0.0, rimW * 1.8, -dist);
  float mirror = min(lit * max(rimLine * uMirror.x, band), 1.0) * much * mirrorShare;
  glass *= 1.0 - max(-hue, 0.0) * mirror * uMirror.w;
  glass += max(clamp(under + hue, 0.0, 1.0) - glass, 0.0) * mirror;

  float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float glowHere = glowAt * mix(uGlowBlob, 1.0, lit);
  if (uNearCount > 0.0) glowHere = glowHere * ownLight + glowNear;
  glass *= pow(glassL, 1.0 / (1.0 + glowHere)) / glassL;

  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
  if (uNearCount > 0.0) white = white * ownLight + lightNear;
  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));

  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * uCaustic * lit;

  glass = mix(glass, lineColor, smoothstep(-lineWidth - aa, -lineWidth + aa, dist) * lineAlpha);
  if (uOutlineWidth > 0.0) glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineWidth - aa, -uOutlineWidth + aa, dist) * uOutline.a);
  if (uBezelShine > 0.0) {
    float toLight = abs(dir.x + dir.y);
    float along = max(-dist, 0.0) / (1.22 * uCssPx * sqrt(max(1.0, toLight)));
    if (along < 1.0) glass = mix(glass, vec3(1.0), uBezelShine * pow(min(1.0, toLight), 1.5) * (1.0 - pow(along, 1.5)));
  }
  glass = mix(glass, vec3(uBlobLine.w), smoothstep(-uBlobLine.x - aa, -uBlobLine.x + aa, dist) * uBlobLine.y * own);
#ifdef FACE
  if (frameHere > 0.0 && dist > -18.0 * uCssPx) {
    float px = uDevicePx / uCssPx;
    float d = dist / uCssPx;
    vec3 framed = faceFinish(clamp(glass, 0.0, 1.0), frameOut, d, px, uFrame.xy, 0.0);
    if (d > -12.0) {
      float wash = 1.0 + min(d, 0.0) / 12.0;
      vec2 edge = uCenter + local - frameOut * dist;
      vec2 ray = frameOut * 24.0 * uCssPx;
      float lod = log2(max(12.0 * uCssPx * uUnit, 1.0));
      vec3 nearby = 0.4 * backdrop(toUv(edge + ray * 0.33), lod) + 0.35 * backdrop(toUv(edge + ray * 0.66), lod) + 0.25 * backdrop(toUv(edge + ray), lod);
      vec3 delta = max(nearby - backdrop(toUv(edge), lod), vec3(0.0));
      float peak = max(max(delta.r, delta.g), delta.b);
      float hue = max(max(nearby.r, nearby.g), nearby.b) - min(min(nearby.r, nearby.g), nearby.b);
      if (peak > 0.0 && hue > 0.008) {
        float bevel = faceLine(-d, 1.2, px) / max(faceCover(d, px), 1e-4);
        framed += (1.0 - framed) * delta * inversesqrt(0.05 + peak) * smoothstep(0.008, 0.075, hue) * (0.3 * wash * wash + 0.76 * bevel);
      }
    }
    glass = mix(glass, framed, frameHere);
  }
  if (blends && uFaceAim >= 0.0) glass = mix(glass, faceBody, faceShare);
#endif
  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);
  vec4 fg = texture(uFront, (gl_FragCoord.xy - uAt) / uSize) * mask * cover * uFrost * step(0.5, uTextured);
  outColor = fg + col * (1.0 - fg.a);
#endif
}
`;
  function createEngine() {
    const glCanvas = document.createElement("canvas");
    const gl = glCanvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const beside = gl.getExtension("KHR_parallel_shader_compile");
    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    if (!vs) return null;
    const attr = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const layer = () => {
      const canvas = document.createElement("canvas");
      return { canvas, ctx: canvas.getContext("2d") };
    };
    const filters = (mipmapped) => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    };
    const texture = (mipmapped) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      filters(mipmapped);
      if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    };
    const strips = { clear: layer(), face: layer() };
    const room = (to, w, h, mipmapped) => {
      if (to.tex && to.w === w && to.h === h) {
        gl.bindTexture(gl.TEXTURE_2D, to.tex);
        return false;
      }
      if (to.tex) gl.deleteTexture(to.tex);
      to.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, to.tex);
      filters(mipmapped);
      gl.texStorage2D(gl.TEXTURE_2D, mipmapped ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h);
      to.w = w;
      to.h = h;
      return true;
    };
    const upload = (to, from, mipmapped, part, levels = mipmapped, strip = strips.clear) => {
      const w = from.width;
      const h = from.height;
      if (room(to, w, h, mipmapped)) part = null;
      if (part && strip.ctx) {
        const sw = Math.min(w, Math.max(strip.canvas.width, part.w));
        const sh = Math.min(h, Math.max(strip.canvas.height, part.h));
        if (strip.canvas.width !== sw || strip.canvas.height !== sh) {
          strip.canvas.width = sw;
          strip.canvas.height = sh;
        }
        part = { x: Math.min(part.x, w - sw), y: Math.min(part.y, h - sh), w: sw, h: sh };
        const c = strip.ctx;
        c.globalCompositeOperation = "copy";
        c.imageSmoothingEnabled = false;
        c.drawImage(from, part.x, part.y, part.w, part.h, 0, 0, part.w, part.h);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, part.x, h - part.y - part.h, gl.RGBA, gl.UNSIGNED_BYTE, strip.canvas);
      } else {
        part = null;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from);
      }
      if (levels) gl.generateMipmap(gl.TEXTURE_2D);
      return part ?? null;
    };
    const back = layer();
    const front = layer();
    if (!back.ctx || !front.ctx) return null;
    const LAYER_SIZES = 12;
    const layersOf = /* @__PURE__ */ new Map();
    let layerUse = 0;
    const sized = (w, h) => {
      const l = layer();
      l.canvas.width = w;
      l.canvas.height = h;
      return l;
    };
    const layersFor = (w, h, fw, fh, of) => {
      const key2 = `${w}x${h}|${fw}x${fh}`;
      let l = layersOf.get(key2);
      if (!l) {
        if (layersOf.size >= LAYER_SIZES) {
          let oldest = "";
          let least = Infinity;
          for (const [k, o] of layersOf) if (o.used < least) [oldest, least] = [k, o.used];
          const gone = layersOf.get(oldest);
          for (const o of gone ? [gone.back, gone.front] : []) if (o) o.canvas.width = o.canvas.height = 0;
          layersOf.delete(oldest);
        }
        layersOf.set(key2, l = { back: sized(w, h), front: null, used: 0, of });
      }
      if (fw && !l.front) l.front = sized(fw, fh);
      l.used = ++layerUse;
      return l;
    };
    const BACK_SKIP = { most: 2 };
    const backSkipOf = (m, dpr) => {
      const r = m.refraction;
      if (!r || m.blob?.material || clamp(r.blurMix ?? 1) < 1) return 0;
      const soft = Math.max(0, r.blur ?? 0) * Math.min(1, Math.max(0.05, m.tune?.frostEdge ?? 1)) * dpr;
      return soft > 0 ? clamp(Math.floor(Math.log2(soft * 0.8) - 0.5), 0, BACK_SKIP.most) : 0;
    };
    const sharp = (m, dpr, melted) => {
      const r = m.refraction;
      if (r.tab) return true;
      if (melted || m.face || m.frame || (r.blur ?? 0) > 0) return false;
      if (m.blob || (m.droplet?.r ?? 0) > 0 || m.droplets?.length || (r.radial ?? 0) > 0 || (r.bezel?.depth ?? 0) > 0) return false;
      return Math.max(r.blurCenter, r.blurEdge) + Math.log2(Math.max(m.unit * dpr / 2.27, 1e-3)) < -0.01;
    };
    const painted = /* @__PURE__ */ new Map();
    const around = layer();
    if (!around.ctx) return null;
    const pictured = [];
    const mirrored = /* @__PURE__ */ new Map();
    const AROUND_SCALE = 0.5;
    const turning = /* @__PURE__ */ new Set();
    const GLANCE = 0.25;
    const GLANCE_APART = 2;
    const glance = document.createElement("canvas");
    const glanceCtx = glance.getContext("2d", { willReadFrequently: true });
    const glanceOf = (from) => {
      if (!glanceCtx) return null;
      const w = Math.max(1, Math.round(from.width * GLANCE));
      const h = Math.max(1, Math.round(from.height * GLANCE));
      if (glance.width < w || glance.height < h) {
        glance.width = Math.max(glance.width, w);
        glance.height = Math.max(glance.height, h);
      }
      glanceCtx.globalCompositeOperation = "copy";
      glanceCtx.imageSmoothingQuality = "high";
      glanceCtx.drawImage(from, 0, 0, from.width, from.height, 0, 0, w, h);
      return glanceCtx.getImageData(0, 0, w, h).data;
    };
    const unlike = (a, b) => {
      if (a.length !== b.length) return true;
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > GLANCE_APART) return true;
      return false;
    };
    let mixer;
    const mixerOf = () => {
      if (mixer !== void 0) return mixer;
      mixer = null;
      const shader = compile(gl.FRAGMENT_SHADER, MIX);
      const mixing = gl.createProgram();
      const fbo = gl.createFramebuffer();
      if (!shader || !mixing || !fbo) return null;
      gl.attachShader(mixing, vs);
      gl.attachShader(mixing, shader);
      gl.bindAttribLocation(mixing, attr, "a");
      gl.linkProgram(mixing);
      return mixer = { program: mixing, at: null, fbo, sure: false };
    };
    const mixes = () => {
      const m = mixerOf();
      if (!m || m.sure) return !!m;
      if (gl.getProgramParameter(m.program, gl.LINK_STATUS)) {
        gl.useProgram(m.program);
        gl.uniform1i(gl.getUniformLocation(m.program, "uWas"), 4);
        gl.uniform1i(gl.getUniformLocation(m.program, "uNext"), 5);
        m.at = gl.getUniformLocation(m.program, "uMix");
        const one = { tex: null, w: 0, h: 0 };
        gl.activeTexture(gl.TEXTURE5);
        room(one, 1, 1, false);
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, one.tex, 0);
        m.sure = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        for (const unit of [gl.TEXTURE4, gl.TEXTURE5]) {
          gl.activeTexture(unit);
          gl.bindTexture(gl.TEXTURE_2D, blank.front);
        }
        if (m.sure) {
          gl.viewport(0, 0, 1, 1);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.deleteTexture(one.tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(drawing?.program ?? null);
      }
      if (!m.sure) mixer = null;
      return m.sure;
    };
    const settle = (a) => {
      ;
      [a.pic, a.next] = [a.next, a.pic];
      a.since = 0;
    };
    const mix = (a, share) => {
      if (!mixes()) return settle(a);
      const m = mixer;
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, a.was.tex);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, a.next.tex);
      gl.activeTexture(gl.TEXTURE2);
      room(a.pic, a.w, a.h, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.pic.tex, 0);
      gl.viewport(0, 0, a.w, a.h);
      gl.useProgram(m.program);
      gl.uniform4f(m.at, a.dx, a.dy, share, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(drawing?.program ?? null);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
    const AROUND_EVERY = 400;
    const AROUND_WAIT = 2e3;
    let busy = false;
    let ranLast = false;
    const blank = { back: texture(true), front: texture(false) };
    for (const unit of [gl.TEXTURE1, gl.TEXTURE2, gl.TEXTURE3]) {
      gl.activeTexture(unit);
      gl.bindTexture(gl.TEXTURE_2D, blank.front);
    }
    const noFrost = gl.createTexture();
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, noFrost);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 3);
    gl.activeTexture(gl.TEXTURE0);
    const REPAINT_EVERY = 120;
    const POINTER_NEAR = { reach: 48, after: 600 };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const FROST_PASS = { area: 15e4, sigma: 5, texel: 2.5, most: 3 };
    const frostPic = { tex: null, fbo: null, w: 0, h: 0, broken: false };
    const frostRoom = (w, h) => {
      if (frostPic.broken) return false;
      if (frostPic.tex && frostPic.w >= w && frostPic.h >= h) return true;
      const tw = Math.max(frostPic.w, w);
      const th = Math.max(frostPic.h, h);
      if (frostPic.tex) gl.deleteTexture(frostPic.tex);
      frostPic.tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, frostPic.tex);
      filters(false);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
      const first2 = !frostPic.fbo;
      frostPic.fbo ?? (frostPic.fbo = gl.createFramebuffer());
      gl.bindFramebuffer(gl.FRAMEBUFFER, frostPic.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, frostPic.tex, 0);
      if (first2) frostPic.broken = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      frostPic.w = tw;
      frostPic.h = th;
      return !frostPic.broken;
    };
    const PARTS = { face: 1, tab: 2, frame: 4, bend: 8, pass: 16, drops: 32, blob: 64, near: 128, lit: 256 };
    const DEFINES = ["FACE", "TAB", "FRAME", "BEND", "PASS", "DROPS", "BLOB", "NEAR", "LIT"];
    const EVERY = 511;
    const FACED = PARTS.face | PARTS.tab | PARTS.frame;
    const whole = (need) => !beside ? need & FACED ? EVERY : EVERY & ~FACED : need | (need & FACED ? PARTS.face : PARTS.lit) | (need & PARTS.frame ? PARTS.lit : 0) | (need & PARTS.bend ? PARTS.pass : 0);
    const DEAR = PARTS.drops | PARTS.blob | PARTS.near;
    const programs = /* @__PURE__ */ new Map();
    const chosen = /* @__PURE__ */ new Map();
    let drawing = null;
    const count = (bits) => {
      let n = 0;
      for (; bits; bits &= bits - 1) n++;
      return n;
    };
    const start = (parts) => {
      const known = programs.get(parts);
      if (known) return known;
      const shader = compile(gl.FRAGMENT_SHADER, FRAGMENT.replace("\n", `
${DEFINES.map((name, i) => parts & 1 << i ? `#define ${name}
` : "").join("")}`));
      const started = gl.createProgram();
      if (!shader || !started) return void 0;
      gl.attachShader(started, vs);
      gl.attachShader(started, shader);
      gl.bindAttribLocation(started, attr, "a");
      gl.linkProgram(started);
      const p = { parts, started, shader };
      programs.set(parts, p);
      return p;
    };
    const compiled = (program) => !beside || !!gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR);
    const finished = (p) => p.ready !== void 0 || compiled(p.started);
    const take = (p) => {
      if (p.ready !== void 0) return p.ready;
      if (!gl.getProgramParameter(p.started, gl.LINK_STATUS)) {
        if (!gl.isContextLost()) console.warn("[liquid-glass] shader failed to compile", [vs, p.shader].map((it) => gl.getShaderInfoLog(it)).join(" "));
        return p.ready = null;
      }
      chosen.clear();
      const of = p.started;
      gl.useProgram(of);
      gl.uniform1i(gl.getUniformLocation(of, "uBack"), 0);
      gl.uniform1i(gl.getUniformLocation(of, "uFront"), 1);
      gl.uniform1i(gl.getUniformLocation(of, "uAround"), 2);
      gl.uniform1i(gl.getUniformLocation(of, "uFrostPic"), 3);
      gl.uniform1i(gl.getUniformLocation(of, "uKeptPic"), 6);
      return drawing = p.ready = { program: of, at: /* @__PURE__ */ new Map(), held: /* @__PURE__ */ new Map(), frostPassAt: gl.getUniformLocation(of, "uFrostPass"), frostPassHeld: 0, keptAt: gl.getUniformLocation(of, "uKept"), reads: false, origin: gl.getUniformLocation(of, "uAt"), warm: false };
    };
    const lightest = (need, passes) => {
      let best;
      let least = Infinity;
      for (const p of programs.values()) {
        if ((p.parts & need) !== need || (p.parts ^ need) & PARTS.face || !passes(p)) continue;
        const over = 16 * count(p.parts & ~need & DEAR) + count(p.parts & ~need);
        if (over < least) [best, least] = [p, over];
      }
      return best;
    };
    const warmed = (p) => {
      if (p.sync && gl.getSyncParameter(p.sync, gl.SYNC_STATUS) === gl.SIGNALED) {
        gl.deleteSync(p.sync);
        p.sync = null;
        chosen.clear();
      }
      return p.ready === null || !!p.ready?.warm && !p.sync;
    };
    const pick = (need) => {
      const known = chosen.get(need);
      if (known) return known;
      let p = lightest(need, (it) => !!it.ready && warmed(it)) ?? lightest(need, (it) => !!it.ready);
      while (!p?.ready) {
        p = lightest(need, (it) => it.ready === void 0 && compiled(it.started)) ?? lightest(need, (it) => it.ready === void 0) ?? (programs.has(need) ? void 0 : start(need));
        if (!p) break;
        take(p);
      }
      const drawn = p?.ready ?? (need & FACED ? pick(whole(need & ~FACED)) : null);
      if (drawn) {
        chosen.set(need, drawn);
        if (beside) announce(need);
      }
      return drawn;
    };
    const use = (it) => {
      if (drawing === it) return;
      drawing = it;
      gl.useProgram(it.program);
    };
    const passOf = (m, dpr) => {
      const r = m.refraction;
      const sigma = r && !m.blob?.material ? Math.max(0, r.blur ?? 0) * Math.min(1, Math.max(0.05, m.tune?.frostEdge ?? 1)) * dpr : 0;
      const texel = sigma >= FROST_PASS.sigma && 4 * m.hx * m.hy * dpr * dpr >= FROST_PASS.area ? Math.min(FROST_PASS.most, Math.floor(sigma / FROST_PASS.texel)) : 0;
      return texel >= 2 ? texel : 0;
    };
    const needOf = (m, melted, passes) => {
      const r = m.refraction;
      let need = 0;
      if (m.face) need |= PARTS.face;
      if (r?.tab) need |= PARTS.tab;
      if (m.frame) need |= PARTS.frame;
      const bezel = m.face?.bezel ?? 0;
      const faced = bezel > 0 && (m.face?.share ?? 1) >= 1;
      if (!(faced && m.face?.kitLight === void 0) && !(bezel > 0 && (r?.tab?.lift ?? 0) > 0)) need |= PARTS.lit;
      if (!faced && ((r?.radial ?? 0) > 0 || (r?.bezel?.depth ?? 0) > 0)) need |= PARTS.bend;
      if (passes) need |= PARTS.pass;
      if ((m.droplet?.r ?? 0) > 0 || m.droplets?.length) need |= PARTS.drops;
      if (m.blob) need |= PARTS.blob;
      if (melted) need |= PARTS.near;
      return whole(need);
    };
    const LAST = [EVERY, EVERY & ~FACED];
    const asked = /* @__PURE__ */ new Set();
    let asking = false;
    const following = [];
    const FOLLOW = { wait: 100, calm: 1e3, most: 4e3, last: 2e3, tries: 30, load: 3e3 };
    let pumping = 0;
    let slow = false;
    const covered = (need) => !!lightest(need, (p) => p.ready !== null && !(p.parts & ~need & DEAR));
    const warm = (p) => {
      const it = take(p);
      if (!it) return;
      use(it);
      for (const unit of [gl.TEXTURE2, gl.TEXTURE1, gl.TEXTURE0]) {
        gl.activeTexture(unit);
        gl.bindTexture(gl.TEXTURE_2D, blank.front);
      }
      gl.viewport(0, 0, 1, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      p.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      it.warm = true;
      chosen.clear();
    };
    let stirred = 0;
    let hovered = 0;
    const stir = (e) => {
      const { pointerType, buttons } = e;
      if (e.type === "pointermove" && pointerType === "mouse" && !buttons) hovered = performance.now();
      else stirred = performance.now();
    };
    const STIRS = ["pointermove", "pointerdown", "touchmove", "wheel", "scroll", "keydown"];
    const listen = (on) => {
      for (const type of STIRS) if (on) window.addEventListener(type, stir, { passive: true, capture: true });
      else window.removeEventListener(type, stir, { capture: true });
    };
    const lasts = (p) => LAST.includes(p.parts);
    let tries = 0;
    const toWarm = () => {
      const cold = [...programs.values()].filter((p) => p.sync || p.ready !== null && !p.ready?.warm && (tries < FOLLOW.tries || !lasts(p)));
      return cold.find((p) => p.sync) ?? cold.find((p) => !lasts(p) && finished(p)) ?? cold.find((p) => !lasts(p)) ?? cold[0];
    };
    const toStart = () => beside ? LAST.filter((it) => !programs.has(it)) : [];
    const holding = () => [...early.keys()].some((v) => v.visible);
    let held = false;
    const animated = () => !!document.getAnimations?.().some((a) => a.playState === "running" && a.playbackRate !== 0);
    let next;
    let since = 0;
    let first = 0;
    let listening = false;
    const follow = () => {
      if (dead || holding()) return;
      if (pumping) {
        if (!slow || !following.length) return;
        clearTimeout(pumping);
      }
      pumping = 0;
      const p = toWarm();
      if (p !== next) [next, since] = [p, performance.now()];
      if (listening !== !!p) listen(listening = !!p);
      if (!p && !following.length && !toStart().length) return;
      const go = () => {
        pumping = 0;
        if (dead) return listen(false);
        if (holding()) return;
        if (document.hidden) return document.addEventListener("visibilitychange", follow, { once: true });
        if (mixer && !mixer.sure && compiled(mixer.program)) mixes();
        const last2 = toStart();
        if (following.length) {
          for (const need of following.splice(0)) if (!covered(need)) start(need);
          gl.flush();
        } else if (last2.length && [...programs.values()].every(finished)) {
          last2.forEach(start);
          gl.flush();
        } else {
          const now = performance.now();
          const p2 = toWarm();
          if (p2?.sync) warmed(p2);
          else if (p2 && finished(p2)) {
            first || (first = now);
            const still2 = now - (lasts(p2) ? Math.max(stirred, hovered) : stirred) > FOLLOW.calm;
            const calm2 = still2 && now - since > FOLLOW.calm && !raf && !animated();
            if (calm2) warm(p2);
            else if (lasts(p2)) tries += still2 ? 1 : 0;
            else if (still2 && now - since > FOLLOW.most || !touched() && now - first < FOLLOW.load && !raf && now - stirred > FOLLOW.wait) warm(p2);
          }
        }
        follow();
      };
      slow = !following.length && !!p && lasts(p) && !p.sync && finished(p);
      const calm = FOLLOW.calm + Math.max(stirred, hovered, since) - performance.now();
      pumping = window.setTimeout(
        () => {
          slow = false;
          if (typeof requestIdleCallback === "function") requestIdleCallback(go, { timeout: 1e3 });
          else go();
        },
        !slow ? FOLLOW.wait : calm > 0 ? calm + FOLLOW.wait : FOLLOW.last
      );
    };
    const announce = (need) => {
      if (!following.includes(need) && !covered(need)) following.push(need);
      follow();
    };
    const needOfParts = (parts) => whole(parts.reduce((sum, part) => sum | PARTS[part], 0));
    const prepare = (parts = ["face", "tab", "lit"], later = false) => {
      const need = needOfParts(parts);
      if (later) return announce(need);
      asked.add(need);
      if (asking) return;
      asking = true;
      queueMicrotask(() => {
        asking = false;
        const needs = [...asked];
        asked.clear();
        if (dead) return;
        for (const face2 of [PARTS.face, 0]) {
          const alike2 = needs.filter((need2) => (need2 & PARTS.face) === face2);
          const all = alike2.reduce((sum, need2) => sum | need2, 0);
          if (alike2.length && !lightest(all, (p) => p.ready !== null)) start(all);
        }
        if (MIRROR.fade > 0) mixerOf();
        gl.flush();
        if (beside) needs.forEach(announce);
        follow();
      });
    };
    const HOLD = { most: 2e4, after: 5e3 };
    const early = /* @__PURE__ */ new Map();
    const released = /* @__PURE__ */ new Map();
    let pressed = false;
    let hurried = false;
    const onInput = (e) => {
      if (e.type === "pointerdown") pressed = true;
      const at = e.target;
      if (at instanceof Node && [...early.keys()].some((v) => hostOf(v)?.contains(at))) {
        hurried = true;
        wake();
      }
      if (pressed && !early.size) for (const type of ["pointerdown", "keydown"]) window.removeEventListener(type, onInput, { capture: true });
    };
    for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, onInput, { passive: true, capture: true });
    const touched = () => pressed || navigator.userActivation?.hasBeenActive !== false;
    const comesWithPage = (v) => {
      if (!beside || touched() || v.parts?.includes("frame")) return false;
      const page = performance.getEntriesByType("navigation")[0];
      return !page?.loadEventEnd || performance.now() - page.loadEventEnd < HOLD.after;
    };
    const awaited = (need) => lightest(need, (it) => !!it.ready && warmed(it)) ?? lightest(need, (it) => it.ready !== null);
    const needFor = (v) => early.get(v)?.need ?? needOfParts(v.parts);
    const unready = (need) => {
      const p = awaited(need);
      return !!p && !warmed(p);
    };
    const inSightUnready = () => [...early.keys()].some((it) => it.visible && unready(needFor(it)));
    const waits = (v, now) => {
      const e = early.get(v);
      if (!e || !v.visible) return false;
      e.since || (e.since = now || 1);
      if (!hurried && (unready(needFor(v)) || inSightUnready()) && now - e.since < HOLD.most) return true;
      early.delete(v);
      released.set(v, e);
      if (!holding()) follow();
      return false;
    };
    const waitsOn = (v, need) => {
      const e = released.get(v);
      if (!e) return false;
      released.delete(v);
      if (hurried || performance.now() - e.since >= HOLD.most) return false;
      if (!awaited(need) && start(need)) gl.flush();
      if (!unready(need) && !inSightUnready()) return false;
      e.need = need;
      early.set(v, e);
      v.dirty = true;
      wake();
      return true;
    };
    const u = ({ at, program }, name) => {
      if (!at.has(name)) at.set(name, gl.getUniformLocation(program, name));
      return at.get(name) ?? null;
    };
    const sent = [];
    const names = [];
    const sizes = [];
    const set = (name, a, b, c, d) => {
      names.push(name);
      sizes.push(b === void 0 ? 1 : c === void 0 ? 2 : d === void 0 ? 3 : 4);
      sent.push(a, b ?? 0, c ?? 0, d ?? 0);
    };
    const send = (into) => {
      const { held: held2 } = into;
      for (let i = 0; i < names.length; i++) {
        const at = i * 4;
        const a = sent[at];
        const b = sent[at + 1];
        const c = sent[at + 2];
        const d = sent[at + 3];
        let h = held2.get(names[i]);
        if (h && h[0] === a && h[1] === b && h[2] === c && h[3] === d) continue;
        if (!h) held2.set(names[i], h = [a, b, c, d]);
        else [h[0], h[1], h[2], h[3]] = [a, b, c, d];
        const to = u(into, names[i]);
        if (!to) continue;
        if (sizes[i] === 1) gl.uniform1f(to, a);
        else if (sizes[i] === 2) gl.uniform2f(to, a, b);
        else if (sizes[i] === 3) gl.uniform3f(to, a, b, c);
        else gl.uniform4f(to, a, b, c, d);
      }
    };
    const shown = /* @__PURE__ */ new WeakMap();
    const views = /* @__PURE__ */ new Set();
    const SHEET = { step: 256, most: 2e6, side: 2048, patience: 12, rest: 1e3, fit: 64, spare: 1 / 3 };
    const placed = [];
    const sheet = { x: 0, y: 0, row: 0 };
    const laid = [];
    let full = 0;
    let crowded = 0;
    let wanted = null;
    let grown = false;
    let loose = false;
    const changed = (v) => void (v.canvas.shows = {});
    const copyOut = () => {
      for (const { v, x, y, w, h, only } of placed) {
        delete v.canvas.settle;
        changed(v);
        v.ctx.clearRect(0, 0, w, h);
        for (const o of only) v.ctx.drawImage(glCanvas, x + o.x, glCanvas.height - y - h + o.y, o.w, o.h, o.x, o.y, o.w, o.h);
      }
      placed.length = 0;
      sheet.x = sheet.y = sheet.row = 0;
    };
    const cut = (w, h) => {
      grown || (grown = w > glCanvas.width || h > glCanvas.height);
      if (glCanvas.width !== w) glCanvas.width = w;
      if (glCanvas.height !== h) glCanvas.height = h;
    };
    const steps = (px, step = SHEET.step) => Math.ceil(px / step) * step;
    const grow = (w, h) => cut(Math.max(glCanvas.width, steps(w)), Math.max(glCanvas.height, steps(h)));
    const roomFor = (sizes2, times = 1, least = glCanvas.width, step = SHEET.step) => {
      let area = 0;
      let w = least;
      for (let i = 0; i < sizes2.length; i += 2) {
        area += sizes2[i] * sizes2[i + 1] * times;
        w = Math.max(w, sizes2[i]);
      }
      w = steps(Math.max(w, Math.min(SHEET.side, Math.sqrt(area))), step);
      let x = 0;
      let h = 0;
      let row = 0;
      for (let i = 0; i < sizes2.length * times; i += 2) {
        const at = i % sizes2.length;
        if (x + sizes2[at] > w) {
          h += row;
          x = row = 0;
        }
        x += sizes2[at];
        row = Math.max(row, sizes2[at + 1]);
      }
      return { w, h: Math.min(h + row, SHEET.side, Math.floor(SHEET.most / w / step) * step) };
    };
    const together = () => {
      const left = [...views].filter((v) => v.visible && shown.get(v)?.clear === false).map(({ canvas }) => ({ w: canvas.width, h: canvas.height, b: canvas.getBoundingClientRect() }));
      let most = [];
      let area = 0;
      while (left.length) {
        const group = left.splice(-1);
        let sum = 0;
        for (const { w, h, b } of group) {
          sum += w * h;
          for (let i = left.length; i--; ) {
            const o = left[i].b;
            if (o.left < b.right && o.right > b.left && o.top < b.bottom && o.bottom > b.top) group.push(...left.splice(i, 1));
          }
        }
        if (sum <= area) continue;
        area = sum;
        most = group.flatMap(({ w, h }) => [w + w % 2, h + h % 2]);
      }
      return most;
    };
    const place = (devW, devH) => {
      const w = devW + devW % 2;
      const h = devH + devH % 2;
      laid.push(w, h);
      if (sheet.x + w > glCanvas.width) {
        sheet.y += sheet.row;
        sheet.x = sheet.row = 0;
      }
      if (w > glCanvas.width || sheet.y + h > glCanvas.height) {
        if (placed.length) {
          copyOut();
          if (++full > 1 && !busy) {
            const { w: w2, h: h2 } = roomFor(laid, 2);
            grow(w2, h2);
          }
        }
        sheet.x = sheet.y = sheet.row = 0;
        grow(w, h);
      }
      if (!placed.length) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR]);
      const at = { x: sheet.x, y: sheet.y };
      sheet.x += w;
      sheet.row = Math.max(sheet.row, h);
      return at;
    };
    const endSheet = (moves) => {
      copyOut();
      if (full && moves) wanted = roomFor(laid);
      if (grown && !moves) loose = true;
      grown = false;
      crowded = full ? crowded + 1 : 0;
      if (wanted && crowded >= SHEET.patience) {
        grow(wanted.w, wanted.h);
        wanted = null;
      }
      full = laid.length = 0;
    };
    let tidying = 0;
    const tidy = () => {
      tidying = 0;
      if (dead || raf) return;
      let w = 2;
      let h = 2;
      const sizes2 = /* @__PURE__ */ new Set();
      for (const { canvas } of views) {
        w = Math.max(w, canvas.width);
        h = Math.max(h, canvas.height);
        sizes2.add(`${canvas.width}x${canvas.height}`);
      }
      if (loose && views.size) {
        const room2 = roomFor(together(), 1, w, SHEET.fit);
        const tall = steps(Math.max(h, room2.h), SHEET.fit);
        const holds2 = room2.w <= glCanvas.width && tall <= glCanvas.height;
        if (!holds2 || room2.w * tall < glCanvas.width * glCanvas.height * (1 - SHEET.spare)) cut(room2.w, tall);
      } else if (wanted) grow(wanted.w, wanted.h);
      wanted = null;
      loose = grown = false;
      if (!views.size || glCanvas.width * glCanvas.height > SHEET.most && steps(w) * steps(h) <= SHEET.most) cut(steps(w), steps(h));
      for (const [key2, l] of layersOf) {
        if (sizes2.has(l.of)) continue;
        for (const o of [l.back, l.front]) if (o) o.canvas.width = o.canvas.height = 0;
        layersOf.delete(key2);
      }
      for (const [v, p] of painted) {
        if (!shown.get(v)?.clear) continue;
        gl.deleteTexture(p.back.tex);
        gl.deleteTexture(p.front.tex);
        painted.delete(v);
      }
      for (const v of keeps.keys()) unkeep(v);
      for (const a of mirrored.values()) {
        if (a.since) continue;
        for (const it of [a.was, a.next]) {
          gl.deleteTexture(it.tex);
          it.tex = null;
          it.w = it.h = 0;
        }
      }
      if (views.size) return;
      for (const o of [strips.clear, strips.face, around]) o.canvas.width = o.canvas.height = 1;
      glance.width = glance.height = 1;
      if (frostPic.tex) gl.deleteTexture(frostPic.tex);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, blank.front);
      frostPic.tex = null;
      frostPic.w = frostPic.h = 0;
    };
    const tidyLater = () => {
      if (!tidying) tidying = window.setTimeout(tidy, SHEET.rest);
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dead = false;
    const probeCanvas = document.createElement("canvas");
    probeCanvas.width = probeCanvas.height = 1;
    const probe2 = probeCanvas.getContext("2d", { willReadFrequently: true });
    const ABSOLUTE = /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i;
    const resolved = /* @__PURE__ */ new Map();
    const resolveColor = (css) => {
      if (!probe2) return [1, 1, 1, 1];
      const fixed = ABSOLUTE.test(css) && !/currentcolor/i.test(css);
      const known = fixed ? resolved.get(css) : void 0;
      if (known) return [known[0], known[1], known[2], known[3]];
      const span = document.createElement("span");
      span.style.color = css;
      document.body.appendChild(span);
      const computed = getComputedStyle(span).color;
      span.remove();
      probe2.clearRect(0, 0, 1, 1);
      probe2.fillStyle = computed;
      probe2.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe2.getImageData(0, 0, 1, 1).data;
      if (fixed) {
        if (resolved.size > 400) resolved.clear();
        resolved.set(css, [r / 255, g / 255, b / 255, a / 255]);
      }
      return [r / 255, g / 255, b / 255, a / 255];
    };
    const pointer = { x: 0, y: 0, active: false, moved: false, slid: false, mix: 0 };
    const beam = { x: 0, y: 0, over: null, id: -1 };
    const lights = /* @__PURE__ */ new Map();
    let relit = false;
    const hostOf = (v) => v.canvas.parentElement;
    const onBlob = (s) => !!s.blob && Math.abs(beam.x - (s.sx - s.bodyX + s.blob.x)) <= s.blob.hx && Math.abs(beam.y - (s.sy + s.blob.y)) <= s.blob.hy;
    const under = (v, s) => {
      if ((Math.abs(beam.x - s.sx) > s.hx || Math.abs(beam.y - s.sy) > s.hy) && !onBlob(s)) return false;
      if (s.free) return true;
      const host = hostOf(v);
      return !!host && beam.over instanceof Node && host.contains(beam.over) && !host.matches(':disabled, [data-disabled], [aria-disabled="true"]');
    };
    const innermost = (v) => {
      const host = hostOf(v);
      for (const [other, s] of lights) {
        const inner = hostOf(other);
        if (other !== v && !s.free && other.visible && host && inner && inner !== host && host.contains(inner) && under(other, s)) return false;
      }
      return true;
    };
    const untouched = (v) => {
      const s = lights.get(v);
      if (!s || v.follows || s.free || s.lent || s.press || s.key || pointer.mix > 0 || mirrored.get(v)?.due) return false;
      return !(beam.over instanceof Node && hostOf(v)?.contains(beam.over));
    };
    const stepLight = (v, dt, still2) => {
      const s = lights.get(v);
      if (!s) return false;
      const held2 = s.press || s.key;
      const target = LIGHT.on && held2 ? LIGHT.press : 0;
      if (still2) {
        const changed2 = s.glow.x !== target;
        s.glow.x = target;
        s.glow.v = 0;
        return changed2;
      }
      return stepSpring(s.glow, target, held2 ? { omega: 2 * Math.PI / Math.max(LIGHT.rise, 0.01), zeta: clamp(1 - LIGHT.riseBounce, 0.05, 1) } : { omega: 2 * Math.PI / Math.max(LIGHT.fade, 0.01), zeta: 1 }, dt);
    };
    const CHOICES = ":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])";
    const flashes = /* @__PURE__ */ new Map();
    const flashTune = (small, brief = false) => {
      if (brief) return { ...flashTune(small), ...GLOW_BRIEF };
      if (small <= 0) return GLOW;
      if (small >= 1) return GLOW_SMALL;
      const mixed = { ...GLOW };
      for (const name of Object.keys(mixed)) mixed[name] = lerp(GLOW[name], GLOW_SMALL[name], small);
      return mixed;
    };
    const flash = (v, x, y, choice, on, halo = false, brief = false) => {
      const host = hostOf(v);
      if (!host) return null;
      let f = flashes.get(v);
      if (!f) flashes.set(v, f = { glow: { x: 0, v: 0 }, spread: { x: 0, v: 0 }, x: 0, y: 0, hold: 0, level: 0, small: 0, height: 0, by: -1, key: false, choice: false, halo: false, brief: false });
      const r = host.getBoundingClientRect();
      if (f.glow.x < 0.08) f.spread.x = f.spread.v = 0;
      f.x = x === void 0 ? 0 : clamp(x - (r.left + r.width / 2), -r.width / 2, r.width / 2);
      f.y = y === void 0 ? 0 : clamp(y - (r.top + r.height / 2), -r.height / 2, r.height / 2);
      f.choice = !!choice;
      f.halo = halo;
      f.brief = brief;
      f.height = (choice ?? on ?? host).offsetHeight;
      f.small = choice ? 0 : 1 - smooth(2, 2.4, (on ?? host).offsetWidth / Math.max(f.height, 1));
      const tune = flashTune(f.small, f.brief);
      const share = v.button === true ? 1 : v.flash ?? 1;
      f.level = Math.min(Math.max(f.glow.x, 0) + (choice ? tune.select : share), tune.stack * share);
      f.hold = tune.hold;
      wake();
      return f;
    };
    const stepFlash = (v, dt, still2) => {
      const f = flashes.get(v);
      if (!f) return false;
      if (still2) {
        const changed2 = f.glow.x !== 0;
        f.glow.x = f.glow.v = f.spread.x = f.spread.v = f.hold = 0;
        return changed2;
      }
      const lit = f.by !== -1 || f.key || f.hold > 0;
      const holding2 = f.hold > 0;
      f.hold = Math.max(0, f.hold - dt);
      const tune = flashTune(f.small, f.brief);
      const a = stepSpring(f.glow, lit ? f.level : 0, { omega: lit ? tune.riseSpeed : tune.fadeSpeed, zeta: 1 }, dt);
      const b = stepSpring(f.spread, lit || f.glow.x > 4e-3 ? 1 : 0, { omega: tune.spreadSpeed, zeta: 1 }, dt);
      return holding2 || a || b && f.glow.x > 4e-3;
    };
    const flashOf = (v) => {
      const f = flashes.get(v);
      if (!f || f.glow.x <= 4e-3) return void 0;
      const tune = flashTune(f.small, f.brief);
      const k = Math.max(0.5, v.grow ?? 1);
      const far = clamp(f.spread.x);
      const reach = f.choice ? tune.selectReach + tune.selectSpread * far : tune.reach + tune.spread * far;
      return { x: f.x / k, y: f.y / k, r: f.height * reach, amount: Math.max(0, f.glow.x) * tune.amount, blob: 1, halo: f.halo ? { around: "body", amount: tune.halo } : void 0 };
    };
    const pulls = /* @__PURE__ */ new Map();
    const pulledOf = (v) => {
      let p = pulls.get(v);
      if (!p) pulls.set(v, p = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, by: null, driftX: 0, driftY: 0, own: null, moved: "", scaled: "" });
      return p;
    };
    const restOf = (host, p) => {
      const r = host.getBoundingClientRect();
      return { x: r.left + r.width / 2 - p.x.x, y: r.top + r.height / 2 - p.y.x };
    };
    const letGo = (v, p) => {
      p.by = null;
      v.held = false;
    };
    const stepPull = (v, dt, still2) => {
      const p = pulls.get(v);
      if (!p && v.grow === void 0) return false;
      const host = hostOf(v);
      if (!host) return false;
      const s = p ?? pulledOf(v);
      if (s.by && (v.pull !== true || !PULL.on)) letGo(v, s);
      let sx = 1;
      let sy = 1;
      let moving = false;
      if (still2) {
        s.x.x = s.x.v = s.y.x = s.y.v = s.driftX = s.driftY = 0;
      } else if (s.by || s.x.x !== 0 || s.y.x !== 0 || s.x.v !== 0 || s.y.v !== 0 || s.driftX !== 0 || s.driftY !== 0) {
        const w = Math.max(host.offsetWidth, 1);
        const h = Math.max(host.offsetHeight, 1);
        const size = Math.max(w, h);
        const small = size <= PULL.smallUntil;
        let tx = 0;
        let ty = 0;
        const by = s.by;
        if (by) {
          const at2 = restOf(host, s);
          const dx = small ? by.nowX - by.x - (at2.x - by.cx) : by.nowX - clamp(by.nowX, at2.x - w / 2, at2.x + w / 2);
          const dy = small ? by.nowY - by.y - (at2.y - by.cy) : by.nowY - clamp(by.nowY, at2.y - h / 2, at2.y + h / 2);
          const limit = small ? PULL.smallReach + PULL.smallReachPerPx * size : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * size);
          tx = rubberBand(dx, limit, PULL.resistance);
          ty = rubberBand(dy, limit, PULL.resistance);
          if (dt > 0) {
            s.driftX += ((at2.x - by.lastX) / dt - s.driftX) * Math.min(1, dt * PULL.driftIn);
            s.driftY += ((at2.y - by.lastY) / dt - s.driftY) * Math.min(1, dt * PULL.driftIn);
          }
          by.lastX = at2.x;
          by.lastY = at2.y;
        } else {
          s.driftX = Math.abs(s.driftX) < 1 ? 0 : s.driftX * Math.exp(-dt * PULL.driftOut);
          s.driftY = Math.abs(s.driftY) < 1 ? 0 : s.driftY * Math.exp(-dt * PULL.driftOut);
        }
        const spring = by ? { omega: 2 * Math.PI / (PULL.follow + PULL.followPerPx * by.size), zeta: 1 } : { omega: 2 * Math.PI / PULL.release, zeta: 1 - PULL.releaseBounce };
        const mx = stepSpring(s.x, tx, spring, dt);
        const my = stepSpring(s.y, ty, spring, dt);
        const most = small ? PULL.smallStretchMax : PULL.stretchMax;
        const along2 = (pull, length, drift) => Math.min(most, PULL.stretch * Math.abs(pull.x) / length + PULL.stretchPerSpeed * Math.abs(pull.v) + PULL.stretchPerDrift * Math.abs(drift));
        const kx = along2(s.x, w, s.driftX);
        const ky = along2(s.y, h, s.driftY);
        sx = (1 + kx) / Math.sqrt(1 + ky);
        sy = (1 + ky) / Math.sqrt(1 + kx);
        moving = !!by || mx || my || s.driftX !== 0 || s.driftY !== 0;
      }
      const on = Math.abs(s.x.x) > 0.01 || Math.abs(s.y.x) > 0.01;
      const px = `${s.x.x.toFixed(3)}px`;
      const py = `${s.y.x.toFixed(3)}px`;
      const moved = !on ? "" : s.own ? `calc(${s.own[0]} + ${px}) calc(${s.own[1] ?? "0px"} + ${py})` : `${px} ${py}`;
      const grow2 = v.grow ?? 1;
      const even = Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4;
      const scaled = even ? grow2 === 1 ? "" : grow2.toFixed(4) : `${(grow2 * sx).toFixed(5)} ${(grow2 * sy).toFixed(5)}`;
      if (moved !== s.moved || scaled !== s.scaled) moving = true;
      if (moved !== s.moved) host.style.translate = s.moved = moved;
      if (scaled !== s.scaled) host.style.scale = s.scaled = scaled;
      const at = v.pulled ?? (v.pulled = { x: 0, y: 0, sx: 1, sy: 1 });
      at.x = on ? s.x.x : 0;
      at.y = on ? s.y.x : 0;
      at.sx = even ? 1 : sx;
      at.sy = even ? 1 : sy;
      return moving;
    };
    const aimOf = (m) => {
      const dx = pointer.x - m.screenX;
      const dy = pointer.y - m.screenY;
      const d = Math.hypot(dx, dy);
      const mix2 = m.cursorLight || m.face?.follow ? pointer.mix : 0;
      const aim = mix2 > 0 && d > 0.5 ? Math.round(Math.atan2(dy, dx) * (360 / Math.PI)) * Math.PI / 360 : -Math.PI / 2;
      return { aim, mix: mix2 };
    };
    const shineOf = (lit, m) => {
      const shine = LIGHT.on && m.pointerLight !== false ? clamp(lit.glow.x) : 0;
      if (shine <= 0) return null;
      const pageL = 0.2126 * m.surface[0] + 0.7152 * m.surface[1] + 0.0722 * m.surface[2];
      const side = lit.onBlob && lit.blob ? Math.max(lit.blob.hx, lit.blob.hy) : Math.max(m.hx, m.hy);
      const span = clamp(LIGHT.size * 2 * side, LIGHT.sizeMin, Math.max(LIGHT.sizeMin, LIGHT.sizeMax));
      return [lit.x, lit.y, span, shine * clamp(lerp(LIGHT.strengthDark, LIGHT.strength, smooth(0.25, 0.6, pageL)))];
    };
    const NEAR = 4;
    const NEAR_NAMES = Array.from(
      { length: NEAR },
      (_, i) => ["uNear", "uNearShape", "uNearTint", "uNearLine", "uNearLook", "uNearShade", "uNearMirror", "uNearGlow", "uNearLight"].map((name) => `${name}[${i}]`)
    );
    const NEAR_PAIR = Array.from({ length: NEAR }, (_, i) => `uNearPair[${i}]`);
    const NEAR_VALUES = NEAR_NAMES[0].length * 4 + 2;
    const mirrorOf = (m) => m.refraction ? m.strength * Math.max(0, m.tune?.mirror ?? 1) * clamp((1 - (m.face?.kitLight ?? m.refraction.frost)) / 0.4) : 0;
    const mirrorShapeOf = (m) => {
      const reached = m.reflection ? clamp(m.reflection.height * MIRROR.reach, MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax)) : 0;
      const deep = Math.max(0.01, MIRROR.depth) * Math.max(1, Math.min(m.hx, m.hy, reached || Infinity));
      return { deep, reach: mirrorOf(m) > 0 && m.reflection ? reached : 0, soft: Math.max(0, MIRROR.soft) * reached };
    };
    const NEARBY = 28;
    const nearby = /* @__PURE__ */ new Set();
    const nears = /* @__PURE__ */ new Map();
    let shownButtons = /* @__PURE__ */ new Set();
    let meltsChanged = false;
    const measure = (v, m) => {
      const host = hostOf(v);
      if (!host || !m || m.width < 2 || m.height < 2) return null;
      const g = m.scale && m.scale > 0 ? m.scale : 1;
      const radius = Math.max(0, Math.min(m.radius, m.hx - 0.5, m.hy - 0.5));
      const band = m.refraction ? (m.band ?? 0) * m.unit : 0;
      return {
        v,
        m,
        host,
        g,
        sx: m.screenX,
        sy: m.screenY,
        x: m.screenX + m.bodyX * g,
        y: m.screenY,
        hx: Math.max(m.hx, 0.5 * m.unit) * g,
        hy: Math.max(m.hy, 0.5 * m.unit) * g,
        r: radius * g,
        fr: Math.min(Math.max(radius, band), Math.max(0, Math.min(m.hx, m.hy) - 0.5)) * g,
        rest: DESIGN_HEIGHT * m.unit * g,
        du: m.unit * g
      };
    };
    const dialogOf = (it) => it.dialog === void 0 ? it.dialog = it.host.closest('dialog, [role="dialog"], [role="alertdialog"]') : it.dialog;
    const stackOf = (host) => Number.parseInt(getComputedStyle(host).zIndex) || 0;
    const nearValues = (a, b, k, join, out) => {
      const to = 1 / a.du;
      const m = b.m;
      const r = m.refraction;
      const width = m.border ? Math.max(0, m.borderWidth ?? 1) : 0;
      const line = m.border ?? m.color;
      out.push((b.x - a.sx) * to, (b.y - a.sy) * to, b.hx * to, b.hy * to);
      out.push(b.r * to, b.fr * to, Math.max(k * to, 1e-3), Math.max(m.bevel, 2) * b.du * to);
      out.push(m.color[0], m.color[1], m.color[2], r ? clamp(r.frost) : 0);
      out.push(line[0], line[1], line[2], width > 0 ? clamp(m.borderAlpha ?? 1) : 0);
      out.push((r?.refract ?? 0) * b.du * to, r ? 1 : 0, width * b.g * to, aimOf(m).aim);
      out.push(m.shadow * m.strength, m.shadowSoftness * b.du * to, m.shadowOffset * b.du * to, b.du * to);
      const shapeB = mirrorShapeOf(m);
      const mine = mirrorOf(a.m);
      out.push(shapeB.deep * b.g * to, shapeB.reach * b.g * to, shapeB.soft * b.g * to, mine > 0 ? mirrorOf(m) / mine : 0);
      const glow = m.glow ?? flashOf(b.v);
      if (glow) out.push((b.sx + glow.x * b.g - a.sx) * to, (b.sy + glow.y * b.g - a.sy) * to, glow.r * b.g * to, Math.max(0, glow.amount));
      else out.push(0, 0, 1, 0);
      const lit = lights.get(b.v);
      const light = lit ? shineOf(lit, m) : null;
      if (light) out.push((b.sx + light[0] * b.g - a.sx) * to, (b.sy + light[1] * b.g - a.sy) * to, light[2] * b.g * to, light[3]);
      else out.push(0, 0, 1, 0);
      const [under2, over] = [stackOf(a.host), stackOf(b.host)];
      out.push((under2 !== over ? over > under2 : a.host.compareDocumentPosition(b.host) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : 0, join);
    };
    const cohere = (lensOf) => {
      const pool = [];
      const showing = /* @__PURE__ */ new Set();
      for (const v of views) {
        if (v.button !== true || !v.visible) continue;
        showing.add(v);
        let m = lensOf.get(v);
        if (m === void 0) lensOf.set(v, m = v.lens(false));
        const at = measure(v, m);
        if (at) pool.push(at);
      }
      shownButtons = showing;
      const changed2 = /* @__PURE__ */ new Set();
      const regrouped = /* @__PURE__ */ new Set();
      const melted = /* @__PURE__ */ new Set();
      for (const a of pool) {
        const found = [];
        for (const b of pool) {
          if (b === a) continue;
          const soft = cohesionSoftness(Math.min(a.rest, b.rest));
          if (soft <= 0) continue;
          const gap = Math.max(Math.abs(b.x - a.x) - a.hx - b.hx, Math.abs(b.y - a.y) - a.hy - b.hy);
          if (gap >= Math.max(soft, NEARBY)) continue;
          if (dialogOf(a) !== dialogOf(b) || a.host.contains(b.host) || b.host.contains(a.host)) continue;
          if (gap < NEARBY) {
            const need = needOf(a.m, true, false);
            if (!nearby.has(need)) {
              nearby.add(need);
              announce(need);
            }
          }
          const k = soft * (1 - smooth(0.5, 1, gap / soft));
          if (k > 0.05) found.push({ b, gap, k, join: (1 - smooth(soft / 4, soft / 2, gap)) * clamp(COHESION.light) });
        }
        found.sort((p, q) => p.gap - q.gap);
        const e = found.length ? early.get(a.v) : void 0;
        if (e) {
          e.need = needOf(a.m, true, passOf(a.m, Math.min(window.devicePixelRatio || 1, 2)) > 0);
          if (!awaited(e.need) && start(e.need)) gl.flush();
        }
        const values = [];
        const hosts = [];
        for (const { b, k, join } of found.slice(0, NEAR)) {
          nearValues(a, b, k, join, values);
          hosts.push(b.host);
        }
        const was = nears.get(a.v);
        if ((was?.length ?? 0) !== values.length || values.some((x, i) => x !== was[i])) changed2.add(a.v);
        if (values.length) {
          nears.set(a.v, values);
          melted.add(a.v);
        } else nears.delete(a.v);
        const before = a.v.near ?? [];
        if (before.length !== hosts.length || hosts.some((h) => !before.includes(h))) {
          a.v.near = hosts.length ? hosts : void 0;
          regrouped.add(a.v);
        }
      }
      for (const v of [...nears.keys()]) {
        if (melted.has(v)) continue;
        nears.delete(v);
        changed2.add(v);
      }
      return { changed: changed2, regrouped };
    };
    const PART = { grain: 32, most: 0.85 };
    const partOf = (v, m, dpr, devW, devH, skip) => {
      const r = m.refraction;
      if (!r?.part || skip || r.tab || (r.blur ?? 0) > 0 || (r.radial ?? 0) > 0 || r.bezel && r.bezel.depth > 0 || r.magnify <= -1) return null;
      if (m.blob || m.droplet && m.droplet.r > 0 || m.droplets?.length) return null;
      if (v.button === true && COHESION.on && nears.get(v)?.length) return null;
      const unit = m.unit;
      const s = r.magnify >= 0 ? 1 : 1 / (1 + r.magnify);
      const hx = Math.max(m.hx, unit / 2) + 2;
      const hy = Math.max(m.hy, unit / 2) + 2;
      let push = Math.abs(r.refract) * (1 + 0.35 * Math.abs(r.dispersion)) * unit;
      const shift = Math.log2(Math.max(unit * dpr / 2.27, 1e-3));
      let lod = Math.max(r.blurCenter, r.blurEdge) + shift;
      if (m.face) {
        const frost = Math.max(0, m.face.frost ?? 0);
        push = Math.max(push, Math.max(16, Math.min(hx, hy) / 2) + 2.5 * frost);
        lod = Math.max(lod, Math.log2(Math.max(frost * 0.8 * dpr, 1)) - 0.5, Math.max(shift, 0) + 1.4);
      }
      const reach = 2 ** (Math.ceil(Math.max(lod, 0)) + 2) + 4;
      const span = (lo, hi, size) => {
        const from = Math.max(0, Math.floor(clamp(lo * dpr, 0, size) - reach));
        const to = Math.min(size, Math.ceil(clamp(hi * dpr, 0, size) + reach));
        const length = Math.min(size, Math.ceil((to - from) / PART.grain) * PART.grain);
        return [Math.max(0, Math.min(from, size - length)), length];
      };
      const [x, w] = span(m.cx + Math.min(0, s * (m.bodyX - hx)) - push, m.cx + Math.max(0, s * (m.bodyX + hx)) + push, devW);
      const [y, h] = span(m.cy - s * hy - push, m.cy + s * hy + push, devH);
      return w * h < PART.most * devW * devH ? { x, y, w, h } : null;
    };
    const holds = (held2, part) => !held2 || !!part && held2.x <= part.x && held2.y <= part.y && held2.x + held2.w >= part.x + part.w && held2.y + held2.h >= part.y + part.h;
    const SHOWN = { pad: 3, most: 0.85 };
    const shownOf = (m, dpr, devW, devH, melted, halo) => {
      if (melted || halo || m.blob || m.droplet && m.droplet.r > 0 || m.droplets?.length) return null;
      const unit = m.unit;
      const hx = Math.max(m.hx / unit, 0.5);
      const hy = Math.max(m.hy / unit, 0.5);
      let side = hx;
      let up = hy;
      let down = hy;
      if (m.face) {
        const reach = (2.6 * m.face.shadow.sigma + m.face.shadow.y + 3) / unit;
        side = hx + reach;
        up = hy + reach;
        down = hy + reach;
      }
      if ((!m.face || (m.face.share ?? 1) < 1) && m.shadow * m.strength > 0) {
        const soft = m.shadowSoftness;
        const off = m.shadowOffset;
        if (!(soft > 0) || !Number.isFinite(off)) return null;
        side = Math.max(side, hx + 1.5 * soft);
        up = Math.max(up, hy + Math.max(0, soft - off, 1.5 * soft - 1.6 * off));
        down = Math.max(down, hy + Math.max(0, soft + off, 1.5 * soft + 1.6 * off));
      }
      const k = unit * dpr;
      const cx = (m.cx + m.bodyX) / unit;
      const cy = m.cy / unit;
      const x0 = Math.max(0, Math.floor((cx - side) * k) - SHOWN.pad);
      const x1 = Math.min(devW, Math.ceil((cx + side) * k) + SHOWN.pad);
      const y0 = Math.max(0, Math.floor((cy - up) * k) - SHOWN.pad);
      const y1 = Math.min(devH, Math.ceil((cy + down) * k) + SHOWN.pad);
      if (!(x1 > x0 && y1 > y0)) return null;
      return (x1 - x0) * (y1 - y0) < SHOWN.most * devW * devH ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
    };
    const partsOf = (boxes, all, dpr) => {
      const at = (side, from, size) => clamp(Math.round(side * dpr), from, from + size);
      return boxes.map((b) => {
        const x = at(b.x, all.x, all.w);
        const y = at(b.y, all.y, all.h);
        return { x, y, w: at(b.x + b.w, all.x, all.w) - x, h: at(b.y + b.h, all.y, all.h) - y };
      }).filter((b) => b.w > 0 && b.h > 0);
    };
    const KEEP = { after: 3, most: 25e5 };
    const keeps = /* @__PURE__ */ new Map();
    const keepFbo = gl.createFramebuffer();
    const LIGHTS = /* @__PURE__ */ new Set(["uFaceAim", "uLightDir", "uLightMix", "uGlow", "uGlowHalo", "uGlowBlob", "uLight", "uAroundBox", "uAroundScale", "uReach", ...NEAR_NAMES.flatMap((of) => of.filter((name) => /Glow|Light/.test(name)))]);
    const LEANS = /* @__PURE__ */ new Set([...NEAR_NAMES.flatMap((of) => of.filter((name) => /Look/.test(name)))]);
    const steady = (was) => {
      if (was.length !== sent.length) return false;
      for (let i = 0; i < names.length; i++) {
        const at = i * 4;
        if (was[at] === sent[at] && was[at + 1] === sent[at + 1] && was[at + 2] === sent[at + 2] && (was[at + 3] === sent[at + 3] || LEANS.has(names[i]))) continue;
        if (!LIGHTS.has(names[i])) return false;
      }
      return true;
    };
    const unkeep = (v) => {
      const k = keeps.get(v);
      if (!k) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, keepFbo);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, null, 0, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, noFrost);
      gl.deleteTexture(k.tex);
      keeps.delete(v);
    };
    const keepOf = (v, m, dpr, devW, devH, melted) => {
      const more = melted > 0 || !!m.blob || (m.droplet?.r ?? 0) > 0 || !!m.droplets?.length;
      const hx = Math.max(m.hx, m.unit / 2);
      const hy = Math.max(m.hy, m.unit / 2);
      const even = (px) => Math.max(0, 2 * Math.floor(px / 2) - 2);
      const x = more ? 0 : even((m.cx + m.bodyX - hx) * dpr);
      const y = more ? 0 : even(devH - (m.cy + hy) * dpr);
      const w = (more ? devW : Math.min(devW, Math.ceil((m.cx + m.bodyX + hx) * dpr) + 2)) - x;
      const h = (more ? devH : Math.min(devH, Math.ceil(devH - (m.cy - hy) * dpr) + 2)) - y;
      if (!(w > 0 && h > 0)) return void 0;
      let k = keeps.get(v);
      if (k && (k.w !== w || k.h !== h)) unkeep(v);
      else if (k) {
        k.x = x;
        k.y = y;
        return k;
      }
      let all = w * h;
      for (const it of keeps.values()) all += it.w * it.h;
      if (all > KEEP.most) return void 0;
      k = { tex: gl.createTexture(), x, y, w, h, colours: 0 };
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, k.tex);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, 3);
      keeps.set(v, k);
      return k;
    };
    const draw = (v, refresh, repaint, read, kept = false, lightOnly = false) => {
      if (dead) return;
      if (v.canvas.settle) copyOut();
      const m = read !== void 0 ? read : v.lens(refresh);
      let on = shown.get(v);
      if (!on) shown.set(v, on = { sent: [], box: "", still: 0 });
      if (!m || m.width < 2 || m.height < 2) {
        if (!on.clear) {
          changed(v);
          v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
        }
        on.clear = true;
        on.sent.length = 0;
        return;
      }
      if (!v.parts && !hurried && holding()) {
        hurried = v.dirty = true;
        return wake();
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (released.has(v) && waitsOn(v, needOf(m, v.button === true && !!nears.get(v)?.length, passOf(m, dpr) > 0))) return;
      const box = `${m.left}|${m.top}|${m.width}|${m.height}`;
      if (box !== on.box) {
        on.box = box;
        const st = v.canvas.style;
        st.left = `${m.left}px`;
        st.top = `${m.top}px`;
        st.width = `${m.width}px`;
        st.height = `${m.height}px`;
      }
      const devW = Math.max(2, Math.round(m.width * dpr));
      const devH = Math.max(2, Math.round(m.height * dpr));
      if (v.canvas.width !== devW || v.canvas.height !== devH) {
        changed(v);
        v.canvas.width = devW;
        v.canvas.height = devH;
        on.sent.length = 0;
      }
      const unit = m.unit;
      const r = m.refraction;
      let fresh = true;
      let p;
      let layers;
      let onTop = false;
      const fronted = !!r && r.front !== false && r.paint.length > 1;
      const skip = backSkipOf(m, dpr);
      const part = r?.part ? partOf(v, m, dpr, devW, devH, skip) : null;
      if (r) {
        p = painted.get(v);
        if (!p) painted.set(v, p = { back: { tex: null, w: 0, h: 0 }, front: { tex: null, w: 0, h: 0 }, w: 0, h: 0, skip: 0, at: 0, held: null, levels: false, near: -Infinity });
        const now = performance.now();
        const sized2 = p.w === devW && p.h === devH && p.skip === skip;
        const held2 = holds(p.held, part);
        if (pointer.active && Math.abs(pointer.x - m.screenX) <= m.width / 2 + POINTER_NEAR.reach && Math.abs(pointer.y - m.screenY) <= m.height / 2 + POINTER_NEAR.reach) p.near = now;
        const away = lightOnly && now - p.near > POINTER_NEAR.after;
        fresh = !repaint && sized2 && held2 && (kept || away || now - p.at < REPAINT_EVERY);
        if (!fresh) {
          const bw = skip ? Math.max(2, Math.ceil(devW / 2 ** skip)) : devW;
          const bh = skip ? Math.max(2, Math.ceil(devH / 2 ** skip)) : devH;
          const l = layersFor(bw, bh, fronted ? devW : 0, fronted ? devH : 0, `${devW}x${devH}`);
          l.back.ctx.setTransform(1, 0, 0, 1, 0, 0);
          l.back.ctx.clearRect(0, 0, bw, bh);
          if (skip) l.back.ctx.setTransform(bw / m.width, 0, 0, bh / m.height, 0, 0);
          else l.back.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (fronted && l.front) {
            l.front.ctx.setTransform(1, 0, 0, 1, 0, 0);
            l.front.ctx.clearRect(0, 0, devW, devH);
            l.front.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
          const kept2 = sized2 && held2 && (!fronted || !!p.front.tex && p.front.w === devW && p.front.h === devH);
          const said = r.paint(l.back.ctx, (l.front ?? front).ctx, kept2);
          fresh = (said === false || said === "same") && sized2 && held2;
          if (said === "same") p.at = now;
          if (!fresh) {
            layers = l;
            onTop = fronted && !(kept2 && said === "back");
            p.w = devW;
            p.h = devH;
            p.skip = skip;
            p.at = now;
          }
        }
      }
      sent.length = names.length = sizes.length = 0;
      const clear = r ? clamp((1 - (m.face?.kitLight ?? r.frost)) / 0.4) : 0;
      const mirror = m.strength * Math.max(0, m.tune?.mirror ?? 1) * clear;
      const faceLit = !!m.face && m.face.kitLight === void 0;
      const f = faceLit || mirror > 1e-3 ? m.reflection : void 0;
      if (refresh && m.reflection && !f) {
        const idle = mirrored.get(v);
        if (idle) idle.due = true;
      }
      let picture;
      let begun = false;
      let seen;
      let share = -1;
      if (f) {
        let a = mirrored.get(v);
        if (!a) {
          if (MIRROR.fade > 0) mixerOf();
          mirrored.set(
            v,
            a = {
              pic: { tex: null, w: 0, h: 0 },
              was: { tex: null, w: 0, h: 0 },
              next: { tex: null, w: 0, h: 0 },
              since: 0,
              over: 0,
              even: false,
              dx: 0,
              dy: 0,
              glance: null,
              w: 0,
              h: 0,
              at: 0,
              left: 0,
              top: 0,
              reach: 0,
              due: true,
              timer: 0,
              busy: false
            }
          );
        }
        seen = a;
        const taken = a;
        const reach = clamp(f.height * MIRROR.reach, faceLit ? FACE_REACH : MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax, faceLit ? FACE_REACH : 0));
        const aw = Math.max(2, Math.ceil((m.width + 2 * reach) * AROUND_SCALE));
        const ah = Math.max(2, Math.ceil((m.height + 2 * reach) * AROUND_SCALE));
        const now = performance.now();
        if (refresh || f.live && repaint || a.w !== aw || a.h !== ah || a.reach !== reach) a.due = true;
        if (a.due && a.w && v.around === "moving" && !f.live) {
        } else if (a.due && a.w && busy && !f.live && now - a.at < AROUND_WAIT) {
          a.busy = true;
        } else if (a.due && a.w && now - a.at < AROUND_EVERY) {
          if (!a.timer)
            a.timer = window.setTimeout(
              () => {
                taken.timer = 0;
                if (mirrored.get(v) !== taken) return;
                v.repaint = true;
                wake();
              },
              AROUND_EVERY - (now - a.at)
            );
        } else if (a.due) {
          a.due = false;
          if (around.canvas.width !== aw || around.canvas.height !== ah) {
            around.canvas.width = aw;
            around.canvas.height = ah;
          }
          const c = around.ctx;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.clearRect(0, 0, aw, ah);
          c.setTransform(AROUND_SCALE, 0, 0, AROUND_SCALE, reach * AROUND_SCALE, reach * AROUND_SCALE);
          f.paint(c, reach);
          picture = a;
          if (a.since && now - a.since >= a.over) settle(a);
          const over = Math.max(0, f.live ? Math.min(MIRROR.fade, AROUND_EVERY) : MIRROR.fade);
          const same = a.pic.tex !== null && a.w === aw && a.h === ah && a.reach === reach;
          const glanced = over > 0 ? glanceOf(around.canvas) : null;
          if (same && glanced && a.glance && unlike(glanced, a.glance) && mixerOf()) {
            begun = true;
            a.since = now;
            a.over = over;
            a.even = !!f.live;
            a.dx = (m.left - a.left) * AROUND_SCALE / aw;
            a.dy = -(m.top - a.top) * AROUND_SCALE / ah;
          } else if (!same) a.since = 0;
          a.glance = glanced;
          a.w = aw;
          a.h = ah;
          a.at = now;
          a.left = m.left;
          a.top = m.top;
          a.reach = reach;
          pictured.push(a);
          fresh = false;
        }
        if (a.since) {
          fresh = false;
          const t = (now - a.since) / a.over;
          share = t >= 1 ? 1 : a.even ? t : 0.5 - 0.5 * Math.cos(Math.PI * t);
          if (t < 1) turning.add(v);
        }
        set("uAroundBox", (a.left - m.left - a.reach) / unit, (a.top - m.top - a.reach) / unit, a.w / AROUND_SCALE / unit, a.h / AROUND_SCALE / unit);
        set("uAroundScale", AROUND_SCALE * unit);
        set("uReach", reach / unit);
      } else {
        set("uAroundBox", 0, 0, 1, 1);
        set("uAroundScale", 1);
        set("uReach", 0);
      }
      set("uTextured", r ? 1 : 0);
      set("uRefract", r?.refract ?? 0);
      set("uMag", r?.magnify ?? 0);
      set("uDisp", r?.dispersion ?? 0);
      set("uBlurCenter", r?.blurCenter ?? 0);
      set("uBlurEdge", r?.blurEdge ?? 0);
      set("uBlurShift", Math.log2(Math.max(unit * dpr / 2.27, 1e-3)));
      set("uFrost", r?.frost ?? 0);
      set("uBackSkip", skip);
      set("uFrostBlur", Math.max(0, r?.blur ?? 0) / unit);
      set("uFrostMix", clamp(r?.blurMix ?? 1));
      const radial = Math.max(0, r?.radial ?? 0);
      set("uRadial", radial && radial * window.innerWidth / unit, radial && radial * window.innerHeight / unit);
      const bezel = r?.bezel && r.bezel.depth > 0 ? r.bezel : void 0;
      set("uBezel", bezel ? bezel.depth / unit : 0, bezel ? bezel.bend / unit : 0, bezel ? clamp(bezel.zoom ?? 1, 0.25, 8) : 1, bezel ? Math.max(0, bezel.split ?? 0) : 0);
      set("uBezelShine", bezel ? clamp(bezel.shine ?? 0) : 0);
      const face2 = m.face;
      if (face2 || r?.tab || m.frame) {
        const frame2 = m.frame;
        set("uFrame", frame2?.shine ?? 0, frame2?.sheen ?? 0, frame2?.hairline ?? 0, frame2?.hairlineCap ?? 0);
        set("uFrameOn", clamp(frame2?.body ?? 0), frame2 ? 1 : 0);
        set("uTab", r?.tab?.lift ?? 0, r?.tab?.size ?? 0, r?.tab?.zoom ?? 1, r?.tab?.dark ? 1 : 0);
        set("uFace", face2?.lift ?? 0, face2?.gain ?? 0, face2?.curve ?? 0, face2?.saturation ?? 0);
        set("uFaceBend", face2?.bezel ?? 0, face2?.pull ?? 0, clamp(face2?.dim ?? 0), face2?.gamma ?? 1);
        set("uFaceLight", face2?.shine ?? 0, face2?.sheen ?? 0, face2?.hairline ?? 0, face2?.hairlineCap ?? 0);
        set("uFaceMore", clamp(face2?.share ?? 1), Math.max(0, face2?.frost ?? r?.blur ?? 0) / unit, Math.max(1, face2?.spread ?? 3) / unit);
        const dye = face2?.tint;
        set("uFaceTint", dye?.color[0] ?? 0, dye?.color[1] ?? 0, dye?.color[2] ?? 0, clamp(dye?.alpha ?? 0));
        set("uFaceMade", face2?.split ?? 0, face2?.squircle ? 1 : clamp(frame2?.body ?? 0));
        set("uFaceAim", face2?.kitLight !== void 0 ? -1 : (face2?.follow ?? 0) * aimOf(m).mix);
        set("uFaceCast", face2?.shadow.y ?? 0, face2?.shadow.sigma ?? 1, face2?.shadow.alpha ?? 0, r?.tab?.px ?? 1);
      }
      set("uCssPx", 1 / unit);
      set("uSize", devW, devH);
      set("uRoom", Math.max(0, m.room?.x ?? 0) * dpr, Math.max(0, m.room?.top ?? 0) * dpr);
      set("uUnit", unit * dpr);
      set("uDevicePx", 1 / (unit * dpr));
      set("uCenter", m.cx / unit, m.cy / unit);
      set("uHalf", Math.max(m.hx / unit, 0.5), Math.max(m.hy / unit, 0.5));
      const radius = Math.max(0, Math.min(m.radius, m.hx - 0.5, m.hy - 0.5) / unit);
      set("uRadius", radius);
      const band = r ? bezel ? bezel.depth / unit : m.band ?? 0 : 0;
      set("uBand", band);
      const field = (corner) => Math.min(Math.max(corner, band), Math.max(0, (Math.min(m.hx, m.hy) - 0.5) / unit));
      set("uFieldRadius", field(radius));
      const [tl, tr, br, bl] = m.corners ? m.corners.map((corner) => Math.max(0, Math.min(corner, m.hx - 0.5, m.hy - 0.5) / unit)) : [radius, radius, radius, radius];
      set("uCorners", tl, tr, br, bl);
      set("uFieldCorners", field(tl), field(tr), field(br), field(bl));
      set("uBodyX", m.bodyX / unit);
      set("uDrop", (m.droplet?.x ?? 0) / unit, (m.droplet?.r ?? 0) / unit, (m.droplet?.k ?? 0) / unit);
      const drops = m.droplets;
      const dropCount = drops ? Math.min(DROP_NAMES.length, drops.length) : 0;
      set("uDropCount", dropCount);
      for (let i = 0; i < dropCount; i++) set(DROP_NAMES[i], drops[i].x / unit, drops[i].y / unit, drops[i].r / unit, drops[i].k / unit);
      const blob = m.blob;
      set("uBlob", (blob?.x ?? 0) / unit, (blob?.y ?? 0) / unit, (blob?.hx ?? 0) / unit, (blob?.hy ?? 0) / unit);
      set("uBlobShape", (blob?.r ?? 0) / unit, (blob?.k ?? 0) / unit);
      set("uBlobNeck", (blob?.neck?.x ?? 0) / unit, (blob?.neck?.w ?? 0) / unit);
      set("uBlobFade", blob?.fade?.amount ?? 0, blob?.fade?.reach ?? 0.5);
      const mat = blob?.material;
      set("uBlobMat", clamp(mat?.frost ?? 0), Math.max(0, mat?.blur ?? 0) / unit, Math.max(0.05, mat?.bendCurve ?? 1.6), 0.35 * Math.max(0.05, mat?.bendDepth ?? 1));
      set("uBlobLine", Math.max(0, mat?.borderWidth ?? 0) / unit, clamp(mat?.borderAlpha ?? 0), mat ? 1 : 0, clamp(mat?.borderShade ?? 1));
      const look = mat?.color ?? m.color;
      set("uBlobLook", look[0], look[1], look[2], Math.max(0, mat?.saturation ?? m.tune?.saturation ?? 1));
      set("uBevel", Math.max(m.bevel, 2));
      const k = m.tune ?? {};
      set("uRim", 0.55 * m.strength * (k.rim ?? 1));
      set("uCaustic", 0.08 * m.strength * (k.caustic ?? 1));
      set("uInner", 0.1 * m.strength * (k.inner ?? 1));
      set("uTopRefl", 0.3 * m.strength * (k.reflection ?? 1));
      set("uTopBase", 0.02 * m.strength * (k.reflection ?? 1));
      set("uRimWidth", Math.max(0.05, k.rimWidth ?? 1));
      set("uFresnel", 0.02 * (k.fresnel ?? 1));
      const reached = m.reflection ? clamp(m.reflection.height * MIRROR.reach, MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax)) : 0;
      const deep = Math.max(0.01, MIRROR.depth) * Math.max(1, Math.min(m.hx, m.hy, reached || Infinity)) / unit;
      set("uMirror", clamp(MIRROR.line) * mirror, MIRROR.band * mirror, deep, clamp(MIRROR.dim));
      set("uSoft", Math.max(0, MIRROR.soft) * reached / unit);
      const shares = Math.max(MIRROR.near + MIRROR.mid + MIRROR.far, 1e-3);
      set("uSeen", MIRROR.near / shares, MIRROR.mid / shares, MIRROR.far / shares, Math.max(0, MIRROR.gain));
      set("uBounce", Math.max(0, MIRROR.bounce), clamp(MIRROR.tint) * clear);
      set("uFall", Math.max(0.05, MIRROR.fall));
      set("uUnder", Math.max(0, MIRROR.under), Math.max(MIRROR.under + 1e-3, MIRROR.underFull));
      set("uBendCurve", Math.max(0.05, k.bendCurve ?? 1.6));
      set("uEdgeBand", 0.35 * Math.max(0.05, k.bendDepth ?? 1));
      set("uSaturation", Math.max(0, k.saturation ?? 1));
      set("uFrostEdge", Math.max(0.05, k.frostEdge ?? 1));
      set("uShadow", m.shadow * m.strength);
      set("uShadowSoft", m.shadowSoftness);
      set("uShadowOffset", m.shadowOffset);
      set("uShadowFlush", m.shadowFlush ? 1 : 0);
      set("uSurface", ...m.surface);
      set("uColor", ...m.color);
      set("uEdgeClear", m.edgeClear);
      set("uBorder", ...m.border ?? m.color);
      const outlined = m.outline && m.outline.alpha > 0 ? Math.max(0, m.outline.width) : 0;
      set("uBorderWidth", m.border ? (Math.max(0, m.borderWidth ?? 1) + outlined) / unit : 0);
      set("uOutline", ...m.outline?.color ?? m.color, outlined ? clamp(m.outline.alpha) : 0);
      set("uOutlineWidth", outlined / unit);
      set("uBorderAlpha", clamp(m.borderAlpha ?? 1));
      const { aim, mix: lightMix } = aimOf(m);
      set("uLightDir", Math.cos(aim), Math.sin(aim));
      set("uLightMix", lightMix);
      const glow = m.glow ?? flashOf(v);
      set("uGlow", (glow?.x ?? 0) / unit, (glow?.y ?? 0) / unit, (glow?.r ?? 0) / unit, Math.max(0, glow?.amount ?? 0));
      set("uGlowHalo", glow?.halo ? glow.halo.around === "blob" && blob ? 2 : 1 : 0, clamp(glow?.halo?.amount ?? 0));
      set("uGlowBlob", clamp(glow?.blob ?? 1));
      let lit = lights.get(v);
      const shared = m.lightOf && m.lightOf !== v ? lights.get(m.lightOf) : void 0;
      if (lit) lit.lent = !!shared;
      if (shared) {
        lit = { ...shared, x: shared.x + shared.sx - shared.bodyX - m.screenX, y: shared.y + shared.sy - m.screenY };
      } else if (LIGHT.on && m.pointerLight !== false) {
        if (!lit) {
          const host = hostOf(v);
          lit = { glow: { x: 0, v: 0 }, x: 0, y: 0, press: false, key: false, free: !!host && getComputedStyle(host).pointerEvents === "none", sx: 0, sy: 0, hx: 0, hy: 0, bodyX: 0, blob: null, onBlob: false, lent: false };
          lights.set(v, lit);
        }
        lit.sx = m.screenX + m.bodyX;
        lit.sy = m.screenY;
        lit.hx = m.hx;
        lit.hy = m.hy;
        lit.bodyX = m.bodyX;
        lit.blob = blob ? { x: blob.x, y: blob.y, hx: blob.hx, hy: blob.hy } : null;
        const press = lit.press || beam.id !== -1 && under(v, lit) && innermost(v);
        if (press !== lit.press) {
          relit = true;
          if (press) {
            lit.x = beam.x - m.screenX;
            lit.y = beam.y - m.screenY;
            lit.onBlob = onBlob(lit) && (Math.abs(beam.x - lit.sx) > lit.hx || Math.abs(beam.y - lit.sy) > lit.hy);
          }
        }
        lit.press = press;
      }
      const light = lit ? shineOf(lit, m) : null;
      if (light) set("uLight", light[0] / unit, light[1] / unit, light[2] / unit, light[3]);
      else set("uLight", 0, 0, 1, 0);
      const near = v.button === true && COHESION.on ? nears.get(v) : void 0;
      const count2 = near ? Math.min(NEAR, near.length / NEAR_VALUES) : 0;
      set("uNearCount", count2);
      if (count2) set("uNearFade", Math.max(0.01, COHESION.lightFade));
      for (let i = 0; i < count2; i++) {
        const names2 = NEAR_NAMES[i];
        for (let j = 0; j < names2.length; j++) {
          const at2 = i * NEAR_VALUES + j * 4;
          set(names2[j], near[at2], near[at2 + 1], near[at2 + 2], near[at2 + 3]);
        }
        set(NEAR_PAIR[i], near[i * NEAR_VALUES + NEAR_VALUES - 2], near[i * NEAR_VALUES + NEAR_VALUES - 1]);
      }
      for (const b of m.shows ?? []) set("uShows", b.x, b.y, b.w, b.h);
      if (fresh && on.sent.length === sent.length && sent.every((value, i) => value === on.sent[i])) return;
      on.still = !layers && m.face && m.face.bezel > 0 && (m.face.share ?? 1) >= 1 && !((r?.tab?.lift ?? 0) > 0) && steady(on.sent) ? on.still + 1 : 0;
      on.sent = sent.slice();
      on.clear = false;
      const at = place(devW, devH);
      gl.activeTexture(gl.TEXTURE0);
      const levels = !!r && !sharp(m, dpr, count2);
      if (p && layers) p.held = upload(p.back, layers.back.canvas, true, part, levels, m.face ? strips.face : strips.clear);
      else gl.bindTexture(gl.TEXTURE_2D, p?.back.tex ?? blank.back);
      if (p?.back.tex) {
        if (levels && !layers && !p.levels) {
          gl.generateMipmap(gl.TEXTURE_2D);
          on.still = 0;
        }
        if (levels || layers) p.levels = levels;
      }
      gl.activeTexture(gl.TEXTURE1);
      if (p && layers?.front && onTop) upload(p.front, layers.front.canvas, false);
      else gl.bindTexture(gl.TEXTURE_2D, fronted && p?.front.tex || blank.front);
      if (picture && begun) {
        ;
        [picture.pic, picture.was] = [picture.was, picture.pic];
        gl.activeTexture(gl.TEXTURE5);
        upload(picture.next, around.canvas, true);
      } else if (picture) {
        gl.activeTexture(picture.since ? gl.TEXTURE5 : gl.TEXTURE2);
        upload(picture.since ? picture.next : picture.pic, around.canvas, true);
      }
      if (seen?.since) {
        if (share >= 1) settle(seen);
        else mix(seen, share);
      }
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, seen?.pic.tex || blank.back);
      const texel = passOf(m, dpr);
      const fw = texel ? Math.ceil(devW / texel) + 1 : 0;
      const fh = texel ? Math.ceil(devH / texel) + 1 : 0;
      const passes = texel > 0 && frostRoom(fw, fh);
      const into = pick(needOf(m, count2 > 0, passes));
      if (!into) return giveUp(gl.isContextLost() ? void 0 : null);
      use(into);
      send(into);
      const past2 = keeps.get(v);
      if (past2 && !on.still) past2.colours = 0;
      const hold = on.still >= KEEP.after && into.keptAt ? keepOf(v, m, dpr, devW, devH, count2) : void 0;
      const has = hold?.colours === 3;
      if (into.reads && !has) {
        gl.uniform3f(into.keptAt, 0, 0, 0);
        into.reads = false;
      }
      if (passes && !has) {
        const sx = 1 / (texel * frostPic.w);
        const sy = 1 / (texel * frostPic.h);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, blank.front);
        gl.bindFramebuffer(gl.FRAMEBUFFER, frostPic.fbo);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
        gl.viewport(0, 0, fw, fh);
        gl.uniform4f(into.frostPassAt, 1, texel, sx, sy);
        gl.uniform2f(into.origin, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, frostPic.tex);
        gl.uniform4f(into.frostPassAt, 2, texel, sx, sy);
        into.frostPassHeld = 2;
      } else if (into.frostPassHeld) {
        gl.uniform4f(into.frostPassAt, 0, 1, 0, 0);
        into.frostPassHeld = 0;
      }
      if (hold && !has) {
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, noFrost);
        gl.bindFramebuffer(gl.FRAMEBUFFER, keepFbo);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, hold.tex, 0, hold.colours++);
        gl.viewport(-hold.x, -hold.y, devW, devH);
        gl.uniform3f(into.keptAt, hold.colours, hold.x, hold.y);
        gl.uniform2f(into.origin, -hold.x, -hold.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        into.reads = true;
      }
      if (has || into.reads) {
        if (has) {
          gl.activeTexture(gl.TEXTURE6);
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, hold.tex);
        }
        gl.uniform3f(into.keptAt, has ? 4 : 0, hold?.x ?? 0, hold?.y ?? 0);
        into.reads = has;
      }
      const all = shownOf(m, dpr, devW, devH, count2, !!glow?.halo) ?? { x: 0, y: 0, w: devW, h: devH };
      const only = m.shows ? partsOf(m.shows, all, dpr) : [all];
      gl.uniform2f(into.origin, at.x, at.y);
      gl.viewport(at.x, at.y, devW, devH);
      gl.enable(gl.SCISSOR_TEST);
      for (const o of only) {
        gl.scissor(at.x + o.x, at.y + devH - o.y - o.h, o.w, o.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.SCISSOR_TEST);
      into.warm = true;
      placed.push({ v, ...at, w: devW, h: devH, only });
      v.canvas.settle = copyOut;
      v.drawn?.();
    };
    const drivers = /* @__PURE__ */ new Set();
    const stepDrivers = (dt) => {
      let moving = false;
      for (const step of [...drivers]) {
        if (step(dt)) moving = true;
        else drivers.delete(step);
      }
      return moving;
    };
    let coasting = false;
    let coastedAt = 0;
    const coast = (now) => {
      const dt = coastedAt ? Math.min((now - coastedAt) / 1e3, 1 / 30) : 1 / 60;
      coastedAt = now;
      coasting = stepDrivers(dt);
      if (coasting) requestAnimationFrame(coast);
      else coastedAt = 0;
    };
    const startCoast = () => {
      if (coasting || !drivers.size) return;
      coasting = true;
      requestAnimationFrame(coast);
    };
    let raf = 0;
    let last = 0;
    const frame = (now) => {
      raf = 0;
      if (dead) return;
      for (const v of early.keys()) {
        const p = v.visible ? awaited(needFor(v)) : void 0;
        if (p?.ready === void 0 && p && finished(p)) warm(p);
      }
      released.clear();
      const dt = last ? Math.min((now - last) / 1e3, 1 / 30) : 1 / 60;
      last = now;
      const still2 = reduced.matches;
      const target = pointer.active && !still2 ? 1 : 0;
      const before = pointer.mix;
      pointer.mix += (target - pointer.mix) * Math.min(1, dt * 6);
      if (Math.abs(pointer.mix - target) < 2e-3) pointer.mix = target;
      const relight = pointer.moved || pointer.mix !== before;
      const slid = pointer.slid;
      pointer.moved = pointer.slid = false;
      let running = pointer.mix !== target;
      busy = ranLast || running;
      if (stepDrivers(dt)) running = busy = true;
      const melting = COHESION.on;
      if (!melting && nears.size) {
        for (const v of nears.keys()) {
          v.near = void 0;
          v.dirty = true;
        }
        nears.clear();
      }
      const due = [];
      let walked = false;
      let waiting2 = false;
      let regroup = meltsChanged;
      meltsChanged = false;
      for (const v of views) {
        if (early.size && waits(v, now)) {
          if (v.visible) waiting2 = true;
          continue;
        }
        const stepped = v.step(dt, still2);
        const pulled = stepPull(v, dt, still2);
        const moving = stepped || pulled;
        const lit = stepLight(v, dt, still2);
        const flashing = stepFlash(v, dt, still2);
        const glowing = lit || flashing;
        if (moving || glowing) running = busy = true;
        const melts = melting && v.button === true;
        if (melts && v.visible !== shownButtons.has(v)) regroup = true;
        let fading = turning.delete(v);
        if (!v.visible) continue;
        const again = v.repaint === true;
        if (v.around === "changed") {
          const a = mirrored.get(v);
          if (a && walked) waiting2 = true;
          else {
            v.around = void 0;
            if (a) walked = fading = a.due = true;
          }
        }
        const spared = slid && !relight && untouched(v);
        const light = relight || slid && !spared;
        if (spared && melts) regroup = true;
        if (moving || glowing || v.dirty || again || light || fading) {
          const kept = !(moving || glowing || v.dirty || again || light);
          const refresh = v.dirty;
          v.dirty = false;
          v.repaint = false;
          const lightOnly = !(moving || glowing || refresh || again);
          if (melts) due.push({ v, refresh, repaint: moving || refresh || again, kept, lightOnly });
          else draw(v, refresh, moving || refresh || again, void 0, kept, lightOnly);
          if (dead) return;
        }
      }
      if (melting && (due.length || regroup)) {
        const lensOf = /* @__PURE__ */ new Map();
        for (const d of due) lensOf.set(d.v, d.v.lens(d.refresh));
        const { changed: changed2, regrouped } = cohere(lensOf);
        for (const d of due) draw(d.v, d.refresh, d.repaint || regrouped.has(d.v), lensOf.get(d.v), d.kept, d.lightOnly && !changed2.has(d.v) && !regrouped.has(d.v));
        for (const v of changed2) if (v.visible && !early.has(v) && !due.some((d) => d.v === v)) draw(v, false, regrouped.has(v), lensOf.get(v));
      }
      endSheet(running);
      if (relit) running = true;
      relit = false;
      if (running) for (const a of pictured) a.busy = true;
      pictured.length = 0;
      ranLast = running;
      if (running) wake();
      else {
        if (!raf) last = 0;
        let again = false;
        for (const [v, a] of mirrored) {
          if (!a.busy) continue;
          a.busy = false;
          a.due = true;
          a.at = 0;
          v.repaint = true;
          again = true;
        }
        if (again) wake();
      }
      if (turning.size || waiting2) wake();
      if (!raf) tidyLater();
      const holds2 = early.size > 0 && holding();
      if (held && !holds2) follow();
      held = holds2;
    };
    const wake = () => {
      if (!raf && !dead) raf = requestAnimationFrame(frame);
    };
    const invalidateAll = () => {
      for (const v of views) v.dirty = true;
      wake();
    };
    const AROUND_REST = 120;
    const scrolling = { at: 0, timer: 0, boxes: /* @__PURE__ */ new Set(), beside: /* @__PURE__ */ new Set() };
    const rested = () => {
      const left = AROUND_REST - (performance.now() - scrolling.at);
      if (left > 1) {
        scrolling.timer = window.setTimeout(rested, left);
        return;
      }
      scrolling.timer = 0;
      scrolling.boxes.clear();
      let any = false;
      for (const v of scrolling.beside) {
        if (!views.has(v)) continue;
        v.around = "changed";
        any = true;
      }
      scrolling.beside.clear();
      if (any) wake();
    };
    window.addEventListener(
      "scroll",
      (e) => {
        const box = e.target instanceof Element ? e.target : null;
        if (!box || !mirrored.size) return;
        if (!scrolling.boxes.has(box)) {
          scrolling.boxes.add(box);
          let b;
          for (const [v, a] of mirrored) {
            if (!v.visible || !a.w || scrolling.beside.has(v) || box.contains(v.canvas)) continue;
            b ?? (b = box.getBoundingClientRect());
            const c = v.canvas.getBoundingClientRect();
            if (!(b.right > c.left - a.reach && b.left < c.right + a.reach && b.bottom > c.top - a.reach && b.top < c.bottom + a.reach)) continue;
            scrolling.beside.add(v);
            v.around = "moving";
          }
        }
        scrolling.at = e.timeStamp;
        if (!scrolling.timer) scrolling.timer = window.setTimeout(rested, AROUND_REST);
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "mouse") return;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
        pointer.moved = true;
        wake();
      },
      { passive: true }
    );
    document.documentElement.addEventListener("pointerleave", () => {
      pointer.active = false;
      pointer.moved = true;
      wake();
    });
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (!PULL.on || e.button !== 0 || reduced.matches || !(e.target instanceof Node) || HANDED_ON.has(e)) return;
        let held2 = null;
        let heldHost = null;
        for (const v of views) {
          const host = hostOf(v);
          if (v.pull !== true || !host || !host.contains(e.target) || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue;
          if (pulls.get(v)?.by) return;
          if (!heldHost || heldHost.contains(host)) {
            held2 = v;
            heldHost = host;
          }
        }
        if (!held2 || !heldHost) return;
        const p = pulledOf(held2);
        if (!p.moved) {
          const own = getComputedStyle(heldHost).translate;
          p.own = !own || own === "none" ? null : own.split(" ");
        }
        const at = restOf(heldHost, p);
        p.by = { id: e.pointerId, x: e.clientX, y: e.clientY, nowX: e.clientX, nowY: e.clientY, cx: at.x, cy: at.y, lastX: at.x, lastY: at.y, size: Math.max(heldHost.offsetWidth, heldHost.offsetHeight) };
        p.driftX = p.driftY = 0;
        held2.held = true;
        wake();
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        for (const p of pulls.values()) {
          if (p.by?.id !== e.pointerId) continue;
          p.by.nowX = e.clientX;
          p.by.nowY = e.clientY;
          wake();
        }
      },
      { passive: true, capture: true }
    );
    const unhold = (e) => {
      for (const [v, p] of pulls) {
        if (p.by?.id !== e.pointerId) continue;
        letGo(v, p);
        wake();
      }
    };
    window.addEventListener("pointerup", unhold, { passive: true, capture: true });
    window.addEventListener("pointercancel", unhold, { passive: true, capture: true });
    const lightMoved = () => {
      pointer.moved = true;
      wake();
    };
    window.addEventListener(
      "pointermove",
      (e) => {
        if (!LIGHT.on || e.pointerId !== beam.id) return;
        beam.x = e.clientX;
        beam.y = e.clientY;
        beam.over = e.target;
        pointer.slid = true;
        wake();
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (!LIGHT.on || e.button !== 0 || HANDED_ON.has(e)) return;
        beam.x = e.clientX;
        beam.y = e.clientY;
        beam.over = e.target;
        beam.id = e.pointerId;
        lightMoved();
      },
      { passive: true, capture: true }
    );
    const lift = (e) => {
      if (e.pointerId !== beam.id) return;
      beam.id = -1;
      beam.over = null;
      for (const s of lights.values()) s.press = false;
      lightMoved();
    };
    window.addEventListener("pointerup", lift, { passive: true, capture: true });
    window.addEventListener("pointercancel", lift, { passive: true, capture: true });
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || HANDED_ON.has(e) || !(e.target instanceof Node)) return;
        const choice = e.target instanceof Element ? e.target.closest(CHOICES) : null;
        const chosen2 = choice && !choice.matches('[data-disabled], [aria-disabled="true"]') ? choice : null;
        let hit = null;
        let hitHost = null;
        for (const v of views) {
          const host = hostOf(v);
          if (!host || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue;
          const button = v.button === true || !!v.flash;
          if (button ? !(v.pressArea ?? host).contains(e.target) : !chosen2 || v.choices === false || !v.visible || !host.contains(chosen2)) continue;
          if (!hitHost || hitHost.contains(host)) {
            hit = v;
            hitHost = host;
          }
        }
        const f = hit && flash(hit, e.clientX, e.clientY, hit.button === true || hit.flash ? void 0 : chosen2 ?? void 0);
        if (f) f.by = e.pointerId;
      },
      { passive: true, capture: true }
    );
    const unflash = (e) => {
      for (const f of flashes.values()) {
        if (f.by !== e.pointerId) continue;
        f.by = -1;
        wake();
      }
    };
    window.addEventListener("pointerup", unflash, { passive: true, capture: true });
    window.addEventListener("pointercancel", unflash, { passive: true, capture: true });
    const flashKey = (e) => {
      if (e.key !== " " && e.key !== "Enter") return;
      const down = e.type === "keydown";
      if (down && e.repeat) return;
      if (!down) {
        for (const f of flashes.values()) f.key = false;
        return wake();
      }
      const focused = document.activeElement;
      if (!focused) return;
      const choice = focused.closest(CHOICES);
      const chosen2 = choice && !choice.matches('[data-disabled], [aria-disabled="true"]') ? choice : null;
      let surface = null;
      let surfaceHost = null;
      for (const v of views) {
        const host = hostOf(v);
        if (!host || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue;
        if (v.button === true) {
          if (!focused.contains(v.canvas)) continue;
          const f = flash(v);
          if (f) f.key = true;
        } else if (chosen2 && v.choices !== false && v.visible && host.contains(chosen2) && (!surfaceHost || surfaceHost.contains(host))) {
          surface = v;
          surfaceHost = host;
        }
      }
      if (surface && chosen2) {
        const r = chosen2.getBoundingClientRect();
        const f = flash(surface, r.left + r.width / 2, r.top + r.height / 2, chosen2);
        if (f) f.key = true;
      }
      wake();
    };
    window.addEventListener("keydown", flashKey, true);
    window.addEventListener("keyup", flashKey, true);
    window.addEventListener(
      "focusout",
      () => {
        for (const f of flashes.values()) f.key = false;
        wake();
      },
      true
    );
    const key = (e) => {
      if (e.key !== " " && e.key !== "Enter") return;
      const down = e.type === "keydown";
      if (down && (!LIGHT.on || e.repeat)) return;
      const focused = document.activeElement;
      for (const [v, s] of lights) {
        const held2 = down && !s.free && !!focused && focused.contains(v.canvas);
        if (held2 && !s.key && !s.press) {
          s.x = s.bodyX;
          s.y = 0;
        }
        s.key = held2;
      }
      wake();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener(
      "focusout",
      () => {
        for (const s of lights.values()) s.key = false;
        wake();
      },
      true
    );
    new MutationObserver(invalidateAll).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"]
    });
    new MutationObserver(invalidateAll).observe(document.body, { attributes: true, attributeFilter: ["data-theme"], subtree: true });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", invalidateAll);
    window.addEventListener("resize", invalidateAll, { passive: true });
    const giveUp = (after) => {
      if (dead) return;
      dead = true;
      for (const { v } of placed) delete v.canvas.settle;
      placed.length = 0;
      for (const v of views) {
        v.lost();
        v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
      }
      for (const [v, p] of pulls) {
        const host = hostOf(v);
        v.held = false;
        if (host && p.moved) host.style.translate = "";
        if (host && p.scaled) host.style.scale = "";
      }
      pulls.clear();
      startCoast();
      engine = after;
    };
    glCanvas.addEventListener("webglcontextlost", () => giveUp(void 0));
    for (const parts of announced.splice(0)) prepare(parts, true);
    if (!beside) prepare([]);
    return {
      prepare,
      add: (v) => {
        views.add(v);
        meltsChanged = true;
        if (v.parts) {
          prepare(v.parts);
          if (comesWithPage(v)) early.set(v, { since: 0 });
        }
        wake();
      },
      remove: (v) => {
        if (v.canvas.settle) copyOut();
        delete v.canvas.shows;
        views.delete(v);
        tidyLater();
        if (early.delete(v)) follow();
        lights.delete(v);
        flashes.delete(v);
        if (v.button === true) {
          meltsChanged = true;
          wake();
        }
        nears.delete(v);
        shownButtons.delete(v);
        v.near = void 0;
        const pulled = pulls.get(v);
        if (pulled) {
          pulls.delete(v);
          v.held = false;
          const host = hostOf(v);
          if (host && pulled.moved) host.style.translate = "";
          if (host && pulled.scaled) host.style.scale = "";
        }
        const a = mirrored.get(v);
        if (a) {
          mirrored.delete(v);
          turning.delete(v);
          clearTimeout(a.timer);
          gl.deleteTexture(a.pic.tex);
          gl.deleteTexture(a.was.tex);
          gl.deleteTexture(a.next.tex);
        }
        unkeep(v);
        const p = painted.get(v);
        if (!p) return;
        painted.delete(v);
        gl.deleteTexture(p.back.tex);
        gl.deleteTexture(p.front.tex);
      },
      wake,
      light: (v, how) => {
        if (v.button === true || how?.press) flash(v, void 0, void 0, void 0, how?.on, how?.press === true && v.button !== true, how?.brief);
        else flash(v, void 0, void 0, how?.on ?? hostOf(v) ?? void 0, void 0, false, how?.brief);
      },
      lit: (v) => (flashes.get(v)?.glow.x ?? 0) > 4e-3 || (lights.get(v)?.glow.x ?? 0) > 4e-3,
      drive: (step) => {
        drivers.add(step);
        if (dead) startCoast();
        else wake();
        return () => void drivers.delete(step);
      },
      awaits: (host) => [...early.keys()].some((v) => v.visible && hostOf(v) === host),
      resolveColor
    };
  }
  var engine;
  var announced = [];
  function announceGlass(...parts) {
    if (engine) return engine.prepare(parts, true);
    if (engine === null || announced.some((it) => it.join() === parts.join())) return;
    announced.push(parts);
    if (announced.length > 1) return;
    const make = () => void (announced.length && getGlassEngine());
    const soon = () => window.setTimeout(() => typeof requestIdleCallback === "function" ? requestIdleCallback(make, { timeout: 4e3 }) : make(), 1e3);
    if (document.readyState === "complete") soon();
    else window.addEventListener("load", soon, { once: true });
  }
  var settled = (canvas) => {
    ;
    canvas.settle?.();
    return canvas;
  };
  function getGlassEngine() {
    if (typeof window === "undefined") return null;
    if (engine === void 0) engine = createEngine();
    return engine;
  }

  // vendor/liquid-glass/dom-snapshot.ts
  var CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"];
  function radiusOf(style, w, h) {
    const all = style.borderRadius;
    if (all && !all.includes("%") && !all.includes(" ") && !all.includes("/")) return Math.min(parseFloat(all) || 0, w / 2, h / 2);
    const first = style.borderTopLeftRadius;
    if (!first.includes("%") && !first.includes(" ") && first === style.borderTopRightRadius && first === style.borderBottomRightRadius && first === style.borderBottomLeftRadius)
      return Math.min(parseFloat(first) || 0, w / 2, h / 2);
    return CORNERS.map((corner) => {
      const [rx = "0", ry = rx] = style[`border${corner}Radius`].split(" ");
      return { x: Math.max(0, lengthOf(rx, w)), y: Math.max(0, lengthOf(ry, h)) };
    });
  }
  var isRounded = (radius) => typeof radius === "number" ? radius > 0 : radius.some((corner) => corner.x > 0 && corner.y > 0);
  var insetRadius = (radius, by) => typeof radius === "number" ? Math.max(0, radius - by) : radius.map((corner) => ({ x: Math.max(0, corner.x - by), y: Math.max(0, corner.y - by) }));
  var isVisibleColor2 = (color) => !!color && color !== "transparent" && !/rgba\(.*,\s*0\)$/.test(color) && !/\/\s*0\)$/.test(color);
  function splitTop(text, separator) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === separator && depth === 0) {
        parts.push(text.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(text.slice(start));
    return parts.map((part) => part.trim()).filter(Boolean);
  }
  var lengthOf = (token, span) => token.endsWith("%") ? span * parseFloat(token) / 100 : parseFloat(token) || 0;
  function along(token, free) {
    if (!token) return free / 2;
    const calc = /^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(token);
    if (calc) return free * Number(calc[1]) / 100 + (calc[2] === "-" ? -1 : 1) * Number(calc[3]);
    if (/^-?[\d.]/.test(token)) return lengthOf(token, free);
    return token === "left" || token === "top" ? 0 : token === "right" || token === "bottom" ? free : free / 2;
  }
  function placeOf(position, freeX, freeY) {
    let [a, b, c, d] = splitTop(position, " ");
    if (d) return [a === "right" ? freeX - along(b, freeX) : along(b, freeX), c === "bottom" ? freeY - along(d, freeY) : along(d, freeY)];
    if (a === "top" || a === "bottom" || b === "left" || b === "right") [a, b] = [b, a];
    return [along(a, freeX), along(b, freeY)];
  }
  var verdicts = /* @__PURE__ */ new WeakMap();
  function isClean(source, key = "") {
    const known = verdicts.get(source);
    if (known && known.key === key) return known.ok;
    let ok = false;
    try {
      const probe2 = document.createElement("canvas");
      probe2.width = probe2.height = 1;
      const ctx = probe2.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(source, 0, 0, 1, 1);
        ctx.getImageData(0, 0, 1, 1);
        ok = true;
      }
    } catch {
    }
    verdicts.set(source, { key, ok });
    return ok;
  }
  var waiting = /* @__PURE__ */ new WeakMap();
  function isLoaded(image, onStale) {
    if (image.complete) return image.naturalWidth > 0;
    if (!onStale) return false;
    let callbacks = waiting.get(image);
    if (!callbacks) {
      const pending = callbacks = /* @__PURE__ */ new Set();
      waiting.set(image, pending);
      image.addEventListener(
        "load",
        () => {
          waiting.delete(image);
          pending.forEach((notify) => notify());
        },
        { once: true }
      );
    }
    callbacks.add(onStale);
    return false;
  }
  var isSameOrigin = (src) => {
    try {
      const url = new URL(src, location.href);
      return url.protocol === "data:" || url.protocol === "blob:" || url.origin === location.origin;
    } catch {
      return false;
    }
  };
  var copies = /* @__PURE__ */ new Map();
  function imageCopy(src) {
    let image = copies.get(src);
    if (!image) {
      if (copies.size > 200) copies.clear();
      image = new Image();
      if (!isSameOrigin(src)) image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.src = src;
      copies.set(src, image);
    }
    return image;
  }
  function drawFitted(ctx, source, sw, sh, box, radius, style) {
    const fit = style.objectFit;
    let w = box.w;
    let h = box.h;
    if (fit !== "fill") {
      const contain = Math.min(box.w / sw, box.h / sh);
      const k = fit === "cover" ? Math.max(box.w / sw, box.h / sh) : fit === "none" ? 1 : fit === "scale-down" ? Math.min(1, contain) : contain;
      w = sw * k;
      h = sh * k;
    }
    const [ox, oy] = placeOf(style.objectPosition, box.w - w, box.h - h);
    const clips = isRounded(radius) || w > box.w + 0.5 || h > box.h + 0.5;
    if (clips) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, radius);
      ctx.clip();
    }
    ctx.drawImage(source, box.x + ox, box.y + oy, w, h);
    if (clips) ctx.restore();
  }
  var svgCache = /* @__PURE__ */ new WeakMap();
  var svgTaints = false;
  function drawSvg(ctx, svg, color, box, onStale, cacheKey) {
    if (svgTaints) return;
    const key = `${color}|${cacheKey}|${Math.round(box.w)}x${Math.round(box.h)}`;
    let entry = svgCache.get(svg);
    if (!entry || entry.key !== key) {
      const clone = svg.cloneNode(true);
      const originals = [svg, ...svg.querySelectorAll("*")];
      const clones = [clone, ...clone.querySelectorAll("*")];
      originals.forEach((original, i) => {
        const style = getComputedStyle(original);
        const target = clones[i];
        target.removeAttribute("class");
        target.style.fill = style.fill;
        target.style.stroke = style.stroke;
        target.style.animation = "none";
      });
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("width", String(box.w));
      clone.setAttribute("height", String(box.h));
      clone.style.color = color;
      const image = new Image();
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
      entry = { key, image };
      svgCache.set(svg, entry);
      if (!svg.querySelector(":not(g, path, circle, ellipse, rect, line, polyline, polygon, title)")) still.add(image);
    }
    if (!isLoaded(entry.image, onStale)) return;
    if (isClean(entry.image)) ctx.drawImage(entry.image, box.x, box.y, box.w, box.h);
    else svgTaints = true;
  }
  function parseStops(args, currentColor) {
    const stops = [];
    for (const arg of args) {
      const tokens = splitTop(arg, " ");
      const positions = [];
      while (tokens.length && /^-?[\d.]+(%|px)$/.test(tokens[tokens.length - 1])) positions.unshift(tokens.pop());
      if (!tokens.length) continue;
      const color = tokens.join(" ").replace(/currentcolor/gi, currentColor);
      if (!positions.length) stops.push({ color, at: null, px: false });
      for (const position of positions) stops.push({ color, at: parseFloat(position), px: position.endsWith("px") });
    }
    return stops.length > 1 ? stops : null;
  }
  function parseImage(text, currentColor) {
    const url = /^url\((['"]?)(.*)\1\)$/.exec(text);
    if (url) return { kind: "url", src: url[2] };
    const gradient = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(text);
    if (!gradient) return null;
    const repeating = !!gradient[1];
    const args = splitTop(gradient[3], ",");
    const first = args[0] ?? "";
    const head = first.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i, "").trim();
    const spaceOnly = head === "" && first !== "";
    if (gradient[2] === "linear") {
      let angle = Math.PI;
      let corner = "";
      let isDirection = spaceOnly;
      if (/^to\s/.test(head)) {
        const v = /top/.test(head) ? "t" : /bottom/.test(head) ? "b" : "";
        const hz = /left/.test(head) ? "l" : /right/.test(head) ? "r" : "";
        if (v && hz) corner = v + hz;
        else angle = { t: 0, r: Math.PI / 2, b: Math.PI, l: Math.PI * 1.5 }[v || hz] ?? Math.PI;
        isDirection = true;
      } else if (/^-?[\d.]+(deg|grad|rad|turn)$/.test(head)) {
        const n = parseFloat(head);
        angle = head.endsWith("turn") ? n * Math.PI * 2 : head.endsWith("grad") ? n * Math.PI / 200 : head.endsWith("rad") ? n : n * Math.PI / 180;
        isDirection = true;
      }
      const stops2 = parseStops(isDirection ? args.slice(1) : args, currentColor);
      return stops2 && { kind: "linear", repeating, stops: stops2, angle, corner };
    }
    const isShape = spaceOnly || /^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(head);
    const [shape = "", at = "center"] = isShape ? head.split(/\s*\bat\s+/) : [];
    const size = shape.match(/-?[\d.]+(px|%)/g) ?? [];
    const stops = parseStops(isShape ? args.slice(1) : args, currentColor);
    return stops && {
      kind: "radial",
      repeating,
      stops,
      circle: /circle/.test(shape) || size.length === 1,
      extent: /(closest|farthest)-(side|corner)/.exec(shape)?.[0] ?? "farthest-corner",
      size,
      at
    };
  }
  var parsed = /* @__PURE__ */ new Map();
  function imagesOf(style) {
    const value = style.backgroundImage;
    const key = /currentcolor/i.test(value) ? `${value}|${style.color}` : value;
    let images = parsed.get(key);
    if (!images) {
      if (parsed.size > 300) parsed.clear();
      images = splitTop(value, ",").map((image) => parseImage(image, style.color));
      parsed.set(key, images);
    }
    return images;
  }
  function clearOf(color) {
    const legacy = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(color);
    if (legacy) return `rgba(${legacy[1]}, ${legacy[2]}, ${legacy[3]}, 0)`;
    const modern = /^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(color);
    return modern ? `${modern[1]} / 0)` : color;
  }
  function rampOf(stops, length, repeating, reach = 1) {
    const at = stops.map((stop) => stop.at === null ? null : stop.px ? stop.at / Math.max(length, 1e-6) : stop.at / 100);
    if (at[0] === null) at[0] = 0;
    if (at[at.length - 1] === null) at[at.length - 1] = 1;
    for (let i = 1; i < at.length; i++) {
      if (at[i] === null) {
        let j = i;
        while (at[j] === null) j++;
        const a = at[i - 1];
        const b = Math.max(at[j], a);
        for (let k = i; k < j; k++) at[k] = a + (b - a) * (k - i + 1) / (j - i + 1);
      }
      at[i] = Math.max(at[i], at[i - 1]);
    }
    let list = [];
    stops.forEach((stop, i) => {
      const p = at[i];
      const before = stops[i - 1];
      const after = stops[i + 1];
      const fades = !isVisibleColor2(stop.color);
      const fromBefore = fades && !!before && isVisibleColor2(before.color);
      const toAfter = fades && !!after && isVisibleColor2(after.color);
      if (fromBefore) list.push([p, clearOf(before.color)]);
      if (toAfter) list.push([p, clearOf(after.color)]);
      if (!fromBefore && !toAfter) list.push([p, stop.color]);
    });
    let from = list[0][0];
    let to = list[list.length - 1][0];
    const period = to - from;
    if (repeating && period > 1e-4) {
      const first = Math.floor(-from / period);
      const count = Math.ceil((reach - from) / period) - first;
      if (count > 200) return null;
      const one = list;
      list = [];
      for (let k = first; k < first + count; k++) for (const [p, color] of one) list.push([p + k * period, color]);
      from += first * period;
      to = from + count * period;
    }
    const span = Math.max(to - from, 0.02 / Math.max(length, 1e-6));
    return { from, to: from + span, stops: list.map(([p, color]) => [Math.min(1, Math.max(0, (p - from) / span)), color]) };
  }
  var addStops = (fill, stops) => {
    for (const [p, color] of stops) {
      note(p);
      note(color);
      fill.addColorStop(p, color);
    }
  };
  function fillGradient(ctx, gradient, w, h) {
    if (gradient.kind === "linear") {
      let angle = gradient.angle;
      if (gradient.corner) {
        const base = Math.atan2(h, w);
        angle = { tr: base, br: Math.PI - base, bl: Math.PI + base, tl: -base }[gradient.corner] ?? base;
      }
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const length = Math.abs(w * sin) + Math.abs(h * cos);
      const ramp2 = rampOf(gradient.stops, length, gradient.repeating);
      if (!ramp2) return;
      const x = (t) => w / 2 + sin * length * (t - 0.5);
      const y = (t) => h / 2 - cos * length * (t - 0.5);
      const fill2 = ctx.createLinearGradient(x(ramp2.from), y(ramp2.from), x(ramp2.to), y(ramp2.to));
      addStops(fill2, ramp2.stops);
      ctx.fillStyle = fill2;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    const [cx, cy] = placeOf(gradient.at, w, h);
    const dx = [Math.abs(cx), Math.abs(w - cx)];
    const dy = [Math.abs(cy), Math.abs(h - cy)];
    const pick = gradient.extent.startsWith("closest") ? Math.min : Math.max;
    let rx = pick(...dx);
    let ry = pick(...dy);
    if (gradient.size.length) {
      rx = lengthOf(gradient.size[0], w);
      ry = gradient.size[1] ? lengthOf(gradient.size[1], h) : rx;
    } else if (gradient.circle) rx = ry = gradient.extent.endsWith("corner") ? Math.hypot(rx, ry) : pick(rx, ry);
    else if (gradient.extent.endsWith("corner")) {
      rx *= Math.SQRT2;
      ry *= Math.SQRT2;
    }
    if (rx < 0.01 || ry < 0.01) return;
    const ramp = rampOf(gradient.stops, rx, gradient.repeating, Math.hypot(Math.max(...dx) / rx, Math.max(...dy) / ry));
    if (!ramp) return;
    const inner = Math.max(0, rx * ramp.from);
    const fill = ctx.createRadialGradient(0, 0, inner, 0, 0, Math.max(rx * ramp.to, inner + 1e-3));
    addStops(fill, ramp.stops);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = fill;
    ctx.fillRect(-cx, -cy * rx / ry, w, h * rx / ry);
    ctx.restore();
  }
  function paintBackgrounds(ctx, style, area, bounds, onStale) {
    const images = imagesOf(style);
    const sizes = splitTop(style.backgroundSize, ",");
    const positions = splitTop(style.backgroundPosition, ",");
    const repeats = splitTop(style.backgroundRepeat, ",");
    for (let n = images.length - 1; n >= 0; n--) {
      const image = images[n];
      if (!image) continue;
      let source = null;
      let tw = area.w;
      let th = area.h;
      if (image.kind === "url") {
        source = imageCopy(image.src);
        if (!isLoaded(source, onStale) || !isClean(source)) continue;
        tw = source.naturalWidth;
        th = source.naturalHeight;
      }
      const size = sizes[n % sizes.length] ?? "auto";
      if (size === "cover" || size === "contain") {
        const k = (size === "cover" ? Math.max : Math.min)(area.w / tw, area.h / th);
        tw *= k;
        th *= k;
      } else {
        const [sw = "auto", sh = "auto"] = splitTop(size, " ");
        const ratio = tw / th;
        if (sw !== "auto") tw = lengthOf(sw, area.w);
        if (sh !== "auto") th = lengthOf(sh, area.h);
        if (source && sw !== "auto" && sh === "auto") th = tw / ratio;
        if (source && sw === "auto" && sh !== "auto") tw = th * ratio;
      }
      if (!(tw >= 0.5 && th >= 0.5)) continue;
      const [ox, oy] = placeOf(positions[n % positions.length] ?? "0% 0%", area.w - tw, area.h - th);
      const repeat = repeats[n % repeats.length] ?? "repeat";
      const [repeatX, repeatY = repeatX] = repeat.split(" ");
      const tilesX = repeat !== "repeat-y" && repeatX !== "no-repeat";
      const tilesY = repeat !== "repeat-x" && repeatY !== "no-repeat";
      const x0 = area.x + ox;
      const y0 = area.y + oy;
      const i0 = tilesX ? Math.floor((bounds.x - x0) / tw) : 0;
      const i1 = tilesX ? Math.floor((bounds.x + bounds.w - x0 - 0.01) / tw) : 0;
      const j0 = tilesY ? Math.floor((bounds.y - y0) / th) : 0;
      const j1 = tilesY ? Math.floor((bounds.y + bounds.h - y0 - 0.01) / th) : 0;
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
      try {
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            ctx.save();
            ctx.translate(x0 + i * tw, y0 + j * th);
            if (source) ctx.drawImage(source, 0, 0, tw, th);
            else fillGradient(ctx, image, tw, th);
            ctx.restore();
          }
        }
      } catch {
        ctx.restore();
      }
    }
  }
  var face;
  var undo = (ctx) => {
    ctx.restore();
    face = void 0;
  };
  function drawText(ctx, node, style, originX, originY, lang, isVisible, range) {
    const raw = node.textContent ?? "";
    let text = raw.replace(/\s+/g, " ").trim();
    if (!text) return;
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((rect) => rect.width > 0.5);
    if (!lines.some(isVisible)) return;
    const transform = style.textTransform;
    if (transform === "uppercase") text = text.toLocaleUpperCase(lang);
    else if (transform === "lowercase") text = text.toLocaleLowerCase(lang);
    else if (transform === "capitalize") text = text.replace(/(^|\s)(\S)/g, (_, gap, letter) => gap + letter.toUpperCase());
    const rtl = style.direction === "rtl";
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = style.color;
    ctx.textBaseline = "alphabetic";
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const spacing = style.letterSpacing;
    if (face?.font !== font || face.spacing !== spacing) {
      ctx.font = font;
      if ("letterSpacing" in ctx) ctx.letterSpacing = spacing === "normal" ? "0px" : spacing;
      const metrics = ctx.measureText("Hgİş");
      face = { font, spacing, ascent: metrics.fontBoundingBoxAscent, descent: metrics.fontBoundingBoxDescent, space: ctx.measureText(" ").width };
    }
    const { ascent, descent, space } = face;
    const words = text.split(" ");
    let next = 0;
    lines.forEach((rect, i) => {
      let line = "";
      if (i === lines.length - 1) line = words.slice(next).join(" ");
      else {
        while (next < words.length) {
          const candidate = line ? `${line} ${words[next]}` : words[next];
          if (line && ctx.measureText(candidate).width > rect.width + 1) break;
          line = candidate;
          next++;
        }
      }
      if (!line || !isVisible(rect)) return;
      const lead = i === 0 && !rtl && /^\s/.test(raw) && rect.width - ctx.measureText(line).width > space * 0.5 ? space : 0;
      const baseline = rect.top - originY + (rect.height - (ascent + descent)) / 2 + ascent;
      ctx.fillText(line, rect.left - originX + lead, baseline);
    });
    return lines;
  }
  var scratch;
  function blurBackdrop(ctx, box, radius, blurPx) {
    const matrix = ctx.getTransform();
    const scale = matrix.a;
    const scaleY = matrix.d;
    const left = Math.max(0, Math.floor(box.x * scale + matrix.e));
    const top = Math.max(0, Math.floor(box.y * scaleY + matrix.f));
    const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * scale + matrix.e)) - left;
    const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * scaleY + matrix.f)) - top;
    if (w < 1 || h < 1) return;
    const pad = Math.ceil(blurPx * scale * 3);
    scratch ?? (scratch = document.createElement("canvas"));
    scratch.width = w + 2 * pad;
    scratch.height = h + 2 * pad;
    const copy = scratch.getContext("2d");
    if (!copy) return;
    copy.imageSmoothingEnabled = false;
    copy.drawImage(ctx.canvas, left, top, w, h, pad, pad, w, h);
    copy.drawImage(scratch, pad, pad, 1, h, 0, pad, pad, h);
    copy.drawImage(scratch, pad + w - 1, pad, 1, h, pad + w, pad, pad, h);
    copy.drawImage(scratch, 0, pad, w + 2 * pad, 1, 0, 0, w + 2 * pad, pad);
    copy.drawImage(scratch, 0, pad + h - 1, w + 2 * pad, 1, 0, pad + h, w + 2 * pad, pad);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, radius);
    ctx.clip();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(left, top, w, h);
    ctx.filter = `blur(${blurPx * scale}px)`;
    ctx.drawImage(scratch, left - pad, top - pad);
    ctx.restore();
  }
  function maskOf(style, box) {
    const value = style.maskImage || style.webkitMaskImage;
    if (!value || value === "none" || !value.includes("gradient(")) return null;
    if (splitTop(value, ",").length !== 1) return null;
    const size = style.maskSize || "auto";
    const place = style.maskPosition || "0% 0%";
    if (size !== "auto" && size !== "auto auto" || !/^(0%|0px) (0%|0px)$/.test(place)) return null;
    const sideways = /gradient\(\s*(to\s+(left|right)\s*,|(90|270|-90)deg)/.test(value);
    const span = sideways ? box.w : box.h;
    const text = value.replace(/calc\(\s*(-?[\d.]+)%\s*([+-])\s*([\d.]+)px\s*\)/g, (_, share, sign, px) => `${span * Number(share) / 100 + (sign === "-" ? -1 : 1) * Number(px)}px`);
    if (text.includes("calc(")) return null;
    const image = parseImage(text, style.color);
    return image && image.kind !== "url" ? image : null;
  }
  var maskScratch = [];
  var maskDepth = 0;
  function paintMasked(ctx, box, mask, paint) {
    const matrix = ctx.getTransform();
    const left = Math.max(0, Math.floor(box.x * matrix.a + matrix.e));
    const top = Math.max(0, Math.floor(box.y * matrix.d + matrix.f));
    const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * matrix.a + matrix.e)) - left;
    const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * matrix.d + matrix.f)) - top;
    if (w < 1 || h < 1) return;
    const pair = maskScratch[maskDepth] ?? (maskScratch[maskDepth] = [document.createElement("canvas"), document.createElement("canvas")]);
    const contexts = pair.map((canvas) => {
      canvas.width = w;
      canvas.height = h;
      return canvas.getContext("2d");
    });
    const [before, after] = contexts;
    if (!before || !after) return void paint();
    before.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    maskDepth++;
    try {
      paint();
    } finally {
      maskDepth--;
      undo(ctx);
    }
    after.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h);
    try {
      for (const [side, mode] of [
        [before, "destination-out"],
        [after, "destination-in"]
      ]) {
        side.globalCompositeOperation = mode;
        side.setTransform(matrix.a, 0, 0, matrix.d, matrix.e - left + box.x * matrix.a, matrix.f - top + box.y * matrix.d);
        fillGradient(side, mask, box.w, box.h);
        side.setTransform(1, 0, 0, 1, 0, 0);
        side.globalCompositeOperation = "source-over";
      }
    } catch {
      return;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = "none";
    ctx.clearRect(left, top, w, h);
    ctx.drawImage(pair[0], left, top);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(pair[1], left, top);
    ctx.restore();
  }
  var notes;
  var noted = 0;
  var alike = false;
  var note = (value) => {
    if (!notes) return;
    if (notes[noted] !== value) {
      notes[noted] = value;
      alike = false;
    }
    noted++;
  };
  var still = /* @__PURE__ */ new WeakSet();
  var notedAs = (value) => {
    if (typeof value !== "object" || value === null || still.has(value)) return value;
    return Array.isArray(value) ? JSON.stringify(value) : value instanceof CanvasGradient ? "gradient" : value.shows ?? NaN;
  };
  var paper;
  var pen;
  function penOf() {
    const all = {};
    for (const [name, { value, get, set }] of Object.entries(Object.getOwnPropertyDescriptors(CanvasRenderingContext2D.prototype))) {
      if (typeof value === "function")
        all[name] = (...given) => {
          note(name);
          for (const one of given) note(notedAs(one));
          return value.apply(paper, given);
        };
      else if (get)
        Object.defineProperty(all, name, {
          get: () => get.call(paper),
          set: (given) => {
            note(name);
            note(notedAs(given));
            set?.call(paper, given);
          }
        });
    }
    return all;
  }
  function noting(ctx, last) {
    if (notes) notes.length = 0;
    paper = ctx;
    notes = last;
    noted = 0;
    alike = true;
    note(document.documentElement.lang);
    document.fonts?.forEach((font) => {
      note(font);
      note(font.status);
    });
    return pen ?? (pen = penOf());
  }
  function isSame() {
    const same = alike && notes?.length === noted;
    if (notes) notes.length = noted;
    notes = void 0;
    return same;
  }
  function layerOf(style, position, inFlexOrGrid) {
    const positioned = position !== "static";
    const z = (positioned || inFlexOrGrid) && style.zIndex !== "auto" ? parseInt(style.zIndex, 10) || 0 : 0;
    if (z) return [z < 0 ? 0 : 3, z];
    const stacks = positioned || style.opacity !== "1" || style.transform !== "none" || style.filter !== "none" || style.isolation === "isolate" || (style.backdropFilter || "none") !== "none";
    return [stacks ? 2 : 1, 0];
  }
  function clipShape(value, box) {
    if (!value || value === "none") return null;
    const path = /^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(value);
    if (path) {
      const shape2 = new Path2D();
      shape2.addPath(new Path2D(path[1]), new DOMMatrix().translate(box.x, box.y));
      return shape2;
    }
    const inset = /^inset\((.*)\)$/s.exec(value);
    if (!inset) return null;
    const [sides, round = ""] = inset[1].split(/\s+round\s+/);
    const length = (token, of) => token.endsWith("%") ? parseFloat(token) / 100 * of : parseFloat(token) || 0;
    const t = sides.trim().split(/\s+/);
    const top = length(t[0], box.h);
    const right = length(t[1] ?? t[0], box.w);
    const bottom = length(t[2] ?? t[0], box.h);
    const left = length(t[3] ?? t[1] ?? t[0], box.w);
    const w = Math.max(0, box.w - left - right);
    const h = Math.max(0, box.h - top - bottom);
    const shape = new Path2D();
    shape.roundRect(box.x + left, box.y + top, w, h, Math.min(round ? length(round.trim().split(/\s+/)[0], Math.min(w, h)) : 0, w / 2, h / 2));
    return shape;
  }
  var SIDES = ["Top", "Right", "Bottom", "Left"];
  var past = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];
  var isEmpty = (rect) => rect.width <= 0 || rect.height <= 0 || rect.width <= 1 && rect.height <= 1;
  var locale;
  function localeOf(lang) {
    if (locale?.of === lang) return locale.is;
    let is;
    try {
      is = Intl.getCanonicalLocales(lang)[0];
    } catch {
    }
    locale = { of: lang, is };
    return is;
  }
  var TEXT_IN = 4;
  function textBehind(host) {
    const ctx = (probe ?? (probe = document.createElement("canvas"))).getContext("2d");
    if (!ctx) return false;
    probe.width = probe.height = 1;
    const r = host.getBoundingClientRect();
    const found = { pinned: [], touched: false, loose: false, text: false, within: r };
    drawDom(ctx, document.body, { origin: r, region: r, skip: (el) => el === host || el.hasAttribute("data-glass-skip"), found });
    return found.text;
  }
  var probe;
  function drawDom(ctx, root, options) {
    const { origin, region, pinnedIn, skip, onStale, cacheKey = document.documentElement.className, found, seen } = options;
    const originX = origin.left;
    const originY = origin.top;
    const deferred = [];
    const intersects = (rect) => !region || rect.right > region.left && rect.left < region.right && rect.bottom > region.top && rect.top < region.bottom;
    const lang = localeOf(document.documentElement.lang);
    const range = document.createRange();
    face = void 0;
    const rectOf = (element) => {
      const known = seen?.get(element);
      if (known) return known.rect;
      const rect = element.getBoundingClientRect();
      seen?.set(element, { rect });
      return rect;
    };
    const styleOf = (element) => {
      const known = seen?.get(element);
      return known ? known.style ?? (known.style = getComputedStyle(element)) : getComputedStyle(element);
    };
    const walk = (element, parentOpacity, isDeferred = false, style = styleOf(element), position = "", measured) => {
      if (skip?.(element)) return;
      const display = style.display;
      if (display === "none" || style.visibility === "hidden") return;
      const opacity = parentOpacity * Number(style.opacity);
      if (opacity < 0.01) return;
      if (position === "fixed" || position === "sticky") {
        deferred.push({ element, opacity: parentOpacity });
        found?.pinned.push(element);
        return;
      }
      const drawChildren = () => {
        const children = [];
        if (style.contentVisibility === "hidden") return;
        const summary = element instanceof HTMLDetailsElement && !element.open ? element.querySelector(":scope > summary") : void 0;
        for (const node of element.childNodes) {
          if (summary !== void 0 && node !== summary) continue;
          if (!(node instanceof Element)) {
            if (node.nodeType === Node.TEXT_NODE && /\S/.test(node.nodeValue ?? "")) children.push({ node, childStyle: null, position: "", layer: 1, z: 0 });
            continue;
          }
          const rect2 = rectOf(node);
          const outside = isEmpty(rect2) || !intersects(rect2);
          const boxed = rect2.width > 0 || rect2.height > 0;
          if (outside && boxed && !found) continue;
          const childStyle = styleOf(node);
          const position2 = childStyle.position;
          if (outside && position2 !== "fixed" && position2 !== "sticky" && (boxed || childStyle.display !== "contents")) continue;
          children.push({ node, childStyle, position: position2, rect: rect2, layer: 1, z: 0 });
        }
        if (children.length > 1) {
          const inFlexOrGrid = /flex|grid/.test(display);
          for (const child of children) if (child.childStyle) [child.layer, child.z] = layerOf(child.childStyle, child.position, inFlexOrGrid);
          children.sort((a, b) => a.layer - b.layer || a.z - b.z);
        }
        for (const { node, childStyle, position: position2, rect: rect2 } of children) {
          if (childStyle) walk(node, opacity, false, childStyle, position2, rect2);
          else {
            ctx.globalAlpha = opacity;
            const lines = drawText(ctx, node, style, originX, originY, lang, intersects, range);
            const area = found?.within;
            if (area && !found.text && lines && isVisibleColor2(style.color)) found.text = lines.some((l) => Math.min(l.right, area.right) - Math.max(l.left, area.left) > TEXT_IN && Math.min(l.bottom, area.bottom) - Math.max(l.top, area.top) > TEXT_IN);
          }
        }
      };
      if (display === "contents") {
        drawChildren();
        return;
      }
      const rect = measured ?? rectOf(element);
      if (isEmpty(rect) || !intersects(rect)) return;
      const image = style.backgroundImage;
      if (found) {
        if (isDeferred) found.touched = true;
        else if (!found.loose) {
          const inline = element.style;
          found.loose = style.animationName !== "none" || image !== "none" && style.backgroundAttachment.includes("fixed") || !!inline && !!(inline.transform || inline.translate || inline.rotate || inline.scale);
        }
      }
      const box = { x: rect.left - originX, y: rect.top - originY, w: rect.width, h: rect.height };
      const shape = clipShape(style.clipPath, box);
      if (shape) {
        ctx.save();
        ctx.clip(shape);
      }
      try {
        const mask = maskOf(style, box);
        if (mask) paintMasked(ctx, box, mask, () => paintBox(element, style, image, rect, box, opacity, drawChildren, display === "inline"));
        else paintBox(element, style, image, rect, box, opacity, drawChildren, display === "inline");
      } finally {
        if (shape) undo(ctx);
      }
    };
    const paintFrame = (style, image, box, rounded) => {
      const fill = style.backgroundColor;
      const filled = isVisibleColor2(fill);
      const pictured = image !== "none";
      const hasBox = (filled || pictured) && style.backgroundClip !== "text";
      if (hasBox && filled) {
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (hasBox && pictured) {
        const bounds = { ...box };
        if (region) {
          bounds.x = Math.max(box.x, region.left - originX);
          bounds.y = Math.max(box.y, region.top - originY);
          bounds.w = Math.min(box.x + box.w, region.right - originX) - bounds.x;
          bounds.h = Math.min(box.y + box.h, region.bottom - originY) - bounds.y;
        }
        const area = style.backgroundAttachment.includes("fixed") ? { x: -originX, y: -originY, w: innerWidth, h: innerHeight } : box;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
        ctx.clip();
        paintBackgrounds(ctx, style, area, bounds, onStale);
        ctx.restore();
      }
      if (style.borderWidth !== "0px") {
        const sides = SIDES.map((side) => ({ width: parseFloat(style[`border${side}Width`]) || 0, line: style[`border${side}Style`], color: style[`border${side}Color`] }));
        const [top, right, bottom, left] = sides.map((side) => side.width);
        const even = sides.every((side) => side.width === top && side.line === sides[0].line && side.color === sides[0].color);
        const outer = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]];
        const inner = [[box.x + left, box.y + top], [box.x + box.w - right, box.y + top], [box.x + box.w - right, box.y + box.h - bottom], [box.x + left, box.y + box.h - bottom]];
        sides.forEach(({ width, line, color }, i) => {
          if (!(width > 0) || line === "none" || !isVisibleColor2(color) || even && i > 0) return;
          ctx.save();
          ctx.beginPath();
          if (even) ctx.roundRect(box.x + width / 2, box.y + width / 2, box.w - width, box.h - width, insetRadius(rounded(), width / 2));
          else {
            const [a, b, c, d] = [outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]];
            if (isRounded(rounded())) {
              ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
              ctx.clip();
              ctx.beginPath();
            }
            for (const [x, y] of [past(a, d), past(b, c), past(c, b), past(d, a)]) ctx.lineTo(x, y);
            ctx.clip();
            ctx.beginPath();
            const from = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
            const to = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
            ctx.moveTo(...past(from, to));
            ctx.lineTo(...past(to, from));
          }
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.setLineDash(line === "dashed" ? [4, 3] : []);
          ctx.stroke();
          ctx.restore();
        });
      }
    };
    const paintBox = (element, style, image, rect, box, opacity, drawChildren, inline) => {
      let corners;
      const rounded = () => corners ?? (corners = radiusOf(style, rect.width, rect.height));
      const backdropBlur = /blur\(([\d.]+)px\)/.exec(style.backdropFilter);
      if (backdropBlur) blurBackdrop(ctx, box, rounded(), Number(backdropBlur[1]));
      ctx.globalAlpha = opacity;
      const lines = inline ? element.getClientRects() : void 0;
      if (lines && lines.length > 1) {
        const whole = (style.boxDecorationBreak || style.getPropertyValue("-webkit-box-decoration-break")) === "clone";
        const rtl = style.direction === "rtl";
        let length = 0;
        for (const line of lines) length += line.width;
        let done = 0;
        for (const line of lines) {
          const part = { x: line.left - originX, y: line.top - originY, w: line.width, h: line.height };
          ctx.save();
          ctx.beginPath();
          ctx.rect(part.x, part.y, part.w, part.h);
          ctx.clip();
          if (!whole) {
            part.x -= rtl ? length - done - line.width : done;
            part.w = length;
          }
          done += line.width;
          let own;
          paintFrame(style, image, part, () => own ?? (own = radiusOf(style, part.w, part.h)));
          ctx.restore();
        }
      } else paintFrame(style, image, box, rounded);
      if (element instanceof SVGSVGElement) {
        drawSvg(ctx, element, style.color, box, onStale, cacheKey);
        return;
      }
      if (element instanceof HTMLCanvasElement) {
        ;
        element.settle?.();
        if (element.width && element.height && isClean(element)) ctx.drawImage(element, box.x, box.y, box.w, box.h);
        return;
      }
      if (element instanceof HTMLImageElement) {
        const src = element.currentSrc || element.src;
        if (!src) return;
        const image2 = element.complete && element.naturalWidth && isClean(element, src) ? element : imageCopy(src);
        if (isLoaded(image2, onStale) && isClean(image2, src)) drawFitted(ctx, image2, image2.naturalWidth, image2.naturalHeight, box, rounded(), style);
        return;
      }
      if (element instanceof HTMLVideoElement) {
        if (element.readyState >= 2 && element.videoWidth && isClean(element, element.currentSrc)) drawFitted(ctx, element, element.videoWidth, element.videoHeight, box, rounded(), style);
        return;
      }
      if (!element.firstChild) return;
      const clips = element !== root && style.overflow !== "visible" && element !== document.body && element !== document.documentElement;
      if (clips) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
        ctx.clip();
      }
      drawChildren();
      if (clips) undo(ctx);
    };
    walk(root, 1);
    for (let i = 0; i < deferred.length; i++) {
      if (pinnedIn) {
        const rect = rectOf(deferred[i].element);
        if (!(rect.right > pinnedIn.left && rect.left < pinnedIn.right && rect.bottom > pinnedIn.top && rect.top < pinnedIn.bottom)) continue;
      }
      walk(deferred[i].element, deferred[i].opacity, true);
    }
    ctx.globalAlpha = 1;
  }
  function drawAround(ctx, root, box, reach, options) {
    drawDom(ctx, root, {
      ...options,
      origin: box,
      region: { left: box.left - reach, top: box.top - reach, right: box.left + box.width + reach, bottom: box.top + box.height + reach }
    });
  }
  return __toCommonJS(entry_exports);
})();
