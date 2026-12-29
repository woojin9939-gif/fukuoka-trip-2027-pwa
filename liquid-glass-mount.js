/* liquid-glass-mount.js — v18 (후쿠오카·유후인 PWA)
   The verbatim WebGL2 Liquid Glass engine (vendor/liquid-glass → liquid-glass-engine.js,
   MIT, bilalgursen/liquid-glass @ 2107a389cc0afecacc98e94c3ebb935123eea4d9) draws every
   glass surface on the page. This file is the vanilla-DOM adapter: it gives the engine host
   elements, a GlassLens per host (measured like upstream glass-layer.tsx), and a page
   snapshot (dom-snapshot.ts drawDom) for what lies behind the glass.

   v18 (Clear Liquid Glass — iOS 26 Clear: crystal-clear center, optical rim, adaptive tone):
     • Every host — .tabs bar, #tabMoreMenu popover, lightbox controls, login cards and the
       .lg-btn / .lg-btn-clear buttons — is the engine's own `liquid` (Clear) optical glass:
       no frosted face, no tone curve, no frost blur. refraction.blurCenter 0 and blur 0 keep
       what lies behind the centre sharp; refract + bevel bend it cleanly along the rim; the
       tint cover (refraction.frost) is only what the host's CSS --glass-cover says (0.14 on a
       light page, a low smoky cover on a dark cover) instead of the old 0.6/0.9 veils, so no
       milky cyan / lavender cloud ever covers the content.
     • Adaptive tone: after each page snapshot the adapter samples the mean luma behind the
       host (6×3 px) and sets host.dataset.glassTone = 'dark' | 'light'. CSS then swaps the
       host's --glass-tint / --glass-cover / rim hairline and text colours (dark navy clear
       glass with light ink over the DAY cover, white clear glass with #03045e ink over the
       cards) — like the iOS Clear material that answers what is behind it.
     • Crisp specular rim: GlassLens.border / outline come from CSS --glass-border* /
       --glass-outline* (1px hairline on the edge of the liquid glass).
     • The lifted GlassTabBar lens is clear glass too (face undefined + refraction.tab): it
       bends the bar's own clear glass and its labels, no frosted capsule.
     • The tab bar's resting pill is a subtle translucent chip (rgba(255,255,255,.24)), not an
       opaque white block.
     • html.lg-scroll (iOS scroll-time CSS fallback) is Clear as well: blur(2px) saturate(1.5),
       color-mix(--glass-tint × --glass-cover), 1px specular rim — never the old 24px wall.

   v17 (iPhone Home Screen PWA — the lifted lens, scroll-time accuracy, Liquid Glass buttons):
     • Lifted lens rim: when the GlassTabBar lens lifts it grows taller than the 62 px bar and its
       rim bends whatever lies a few px outside that edge. Upstream that is the raw page — a dark
       crescent with rainbow fringing over a photo (what an iPhone showed on every tab tap). The
       lens picture now continues the bar's own glass past its top and bottom edges inside the
       lens's pad, so the rim bends glass instead of the night photo; the band is gone.
     • Scroll-time native glass (iOS WebKit): while a vertical scroll is in flight the compositor
       moves the page without waiting for script frames, so a WebGL picture taken on the main
       thread would lag behind it. On iOS/WebKit (or via setNativeScroll) html.lg-scroll is put on
       for the duration of the scroll: engine canvases step aside and the hosts show their native
       CSS backdrop-filter glass, which follows the scroll in lock-step; when the scroll settles
       the engine retakes the pictures and takes over again.
     • Liquid Glass buttons (GlassButton-like): .lg-btn (tinted frosted glass — colour from CSS
       --glass-tint / --glass-dye; blue, light, or dark navy variants) and .lg-btn-clear (liquid
       glass over the DAY cover). Hosts are mounted lazily by an IntersectionObserver only while
       near the viewport and released when far (one shared WebGL2 engine context serves the bar,
       popover, lightbox, cards and every button; no per-button context).
     • A host's picture no longer skips OTHER hosts' canvases (only its own glass layers): a
       Liquid Glass button sitting behind the tab bar is refracted as it is on screen.
     • Context-loss backoff (300 → 4000 ms) and the engine is only told about real page changes
       (own canvas mounts / data-glass-ready flags no longer re-take every picture).

   v16 (refraction accuracy — what is behind the glass is exactly what it bends):
     • The backdrop is re-taken on any page change, not only on a scroll: attribute/character
       mutations, CSS transitions and animations, <details> toggle, loads, clicks (scheduleChange
       → invalidateBackdrops + nudge), a follow-up once a ~0.3–0.44 s transition lands, and
       visualViewport changes. Before, a checklist opening or a tab panel switching under the
       bar left the glass refracting the previous layout.
     • #family-panel (position: fixed; inset: 0) sits inside <main>, whose box has no height in
       panel mode: drawDom skips a zero-height box with all that is inside it, so the family
       board never reached the snapshot (the bar bent the hero cover instead). It is now painted
       after the page (FIXED_ROOTS / paintFixedRoots).
     • Chromium drops a rounded clip that crosses the canvas edge (the snapshot is wiped after a
       readback — the day-cover CTA pills have backdrop-filter). A box a snapshot edge would cut
       is left out (cutBlur): it lies in the pad beside the glass, never behind it.
     • paintBackdrop's region bottom is ly + h + padBottom (upstream glass-layer.tsx — an extra
       padTop was there before).
     • sigOf: host centre + size + scroll + behindSig() (the elements under the glass and where
       they sit) — an inner scroll (#family-panel, .tslide) or a layout shift under the glass
       changes it. The lifted lens's page is invalidated too (tb.invalidate / checkBehind).

   Hosts:
     • .tabs + its lifted lens  v15 GlassTabBar — bottom floating bar (hybrid frosted face,
                                forced light) + frosted lens with refraction.tab (see below)
     • #tabMoreMenu             더보기 popover           hybrid frosted face
     • .lb-*.lg-clear           lightbox controls       liquid clear glass over the photo
     • #auth-gate .login-card / .ob-card            frosted face over #ade8f4
     • .lg-btn:not(.lg-static)  v17 Liquid Glass buttons — tinted frosted face (--glass-dye),
                                lazy mounts; .lg-btn-clear — liquid glass over the DAY cover

   v15 GlassTabBar (ported from bilalgursen/liquid-glass `tab-bar.json`, MIT — the verbatim
   sources sit in vendor/liquid-glass/tab-bar/): motion constants & springs from
   glass-tab-bar-motion.ts (unzoid/liquid-glass MIT), label picture from glass-lens.tsx
   (paintOptions), the lens view from glass-tab-bar.tsx, host-stretch from glass-layer.tsx.

   Fallback: when WebGL2 is unavailable, the context is lost, or
   `prefers-reduced-transparency: reduce` is on, nothing is mounted and the CSS frosted
   glass stays as it was. A host only switches to the engine glass once its first frame is
   drawn (`data-glass-ready`), and switches back in `lost()`. */
(function () {
  'use strict';
  var LG = window.LiquidGlass;
  if (!LG) return;
  var doc = document;

  // ── glass-surface.tsx numbers (copied verbatim from upstream, MIT) ─────────────────────
  var FROSTED = {
    frost: 10,
    light: { gamma: 1.4, lift: 128 / 255, gain: 0.55, curve: 0.06, saturation: 1.2, shine: 0.198, sheen: 0.099, hairline: 0.38, hairlineCap: 0.3 },
    dark: { gamma: 0.8, lift: 30 / 255, gain: 0.83, curve: 0.405, saturation: 1.3, shine: 0.275, sheen: 0.0825, hairline: 0.46, hairlineCap: 0 },
    shadow: {
      control: { y: 7, sigma: 2.2, alpha: 0.012 },
      panel: { y: 8, sigma: 12, alpha: 0.06 },
      floating: { y: 8, sigma: 24, alpha: 0.12 },
      floatingDark: { y: 8, sigma: 24, alpha: 0.18 }
    }
  };
  var CLEAR = { bezel: 0.36, pull: 1.3, split: 0.22, light: { shine: 0.165, sheen: 0.099, hairline: 0.34, hairlineCap: 0.3 }, dark: { shine: 0.22, sheen: 0.0825, hairline: 0.34, hairlineCap: 0 } };
  var HYBRID = { follow: 1, shine: 1.5, dark: { gain: 0.62, curve: 0.34 } };

  function clamp(v, a, b) { if (a === undefined) a = 0; if (b === undefined) b = 1; return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /** faceOf — the face of glass this large (upstream glass-surface.tsx, verbatim numbers). */
  function faceOf(surface, width, height, dark, floating, amount) {
    amount = amount === undefined ? 0.5 : amount;
    var tone = dark ? FROSTED.dark : FROSTED.light;
    var shorter = Math.max(1, Math.min(width, height));
    var panel = clamp((shorter - 64) / 96);
    var sh = FROSTED.shadow;
    var hybrid = surface === 'hybrid';
    var bare = surface === 'clear';
    var more = surface === 'frosted' ? clamp(amount) - 0.5 : 0;
    var range = 1 - (dark ? 0.3 : 0.5) * more;
    var made = !more ? tone : {
      gamma: tone.gamma,
      lift: dark ? tone.lift : clamp(tone.lift * (1 + 0.5 * more)),
      gain: tone.gain * range,
      curve: tone.curve * range,
      saturation: tone.saturation * (1 - 0.4 * more),
      shine: tone.shine, sheen: tone.sheen, hairline: tone.hairline, hairlineCap: tone.hairlineCap
    };
    var face = {};
    for (var k in made) face[k] = made[k];
    if (more) face.frost = FROSTED.frost * (1 + 0.8 * more);
    if (bare) { face.frost = 0; face.lift = 0; face.gain = 1; face.curve = 0; face.saturation = 1; face.split = CLEAR.split; }
    if (hybrid && dark) { face.gain = HYBRID.dark.gain; face.curve = HYBRID.dark.curve; }
    face.shine = tone.shine * (hybrid ? HYBRID.shine : 1);
    if (bare) {
      var c = dark ? CLEAR.dark : CLEAR.light;
      face.shine = c.shine; face.sheen = c.sheen; face.hairline = c.hairline; face.hairlineCap = c.hairlineCap;
    }
    face.dark = dark;
    if (hybrid && !dark) face.follow = HYBRID.follow;
    if (hybrid && dark) { face.kitLight = 0.6; face.hairline = 0; }
    face.bezel = Math.min(20, shorter * (bare ? CLEAR.bezel : 0.25));
    face.pull = Math.min(bare ? CLEAR.pull : 1, 120 / shorter);
    face.shadow = floating
      ? (dark ? sh.floatingDark : sh.floating)
      : { y: lerp(sh.control.y, sh.panel.y, panel), sigma: lerp(sh.control.sigma, sh.panel.sigma, panel), alpha: lerp(sh.control.alpha, sh.panel.alpha, panel) };
    return face;
  }

  // ── which hosts get the WebGL2 engine glass ─────────────────────────────────────────────
  // (v15: the tab bar `.tabs` and its lifted lens are mounted by attachTabBar below — the
  //  GlassTabBar port — not through this list.)
  // v18: every host is `liquid` (Clear) optical glass. No face: refraction + rim light only.
  //   refract / bevel : design units (unit = h / 120) — the pull at the rim
  //   blurCenter / blurEdge : mip LOD offsets (0 = sharp); blur below is a CSS-px sigma (0 = sharp)
  //   adaptive / toneCut : sample the snapshot luma and set data-glass-tone ('light' | 'dark')
  //   CSS --glass-tint / --glass-cover / --glass-border* / --glass-outline* drive tint + rim
  var SPECS = [
    // v18: 더보기 popover — Clear liquid glass; adapts tint & ink to the DAY cover or the cards behind it
    { key: 'more', sel: '#tabMoreMenu', surface: 'liquid', floating: true, adaptive: true, toneCut: 0.42, pointerLight: false, swell: false,
      refract: 18, magnify: 0, dispersion: 0.08, blurCenter: 0, blurEdge: 2.2, bevelMul: 0.8, bandMul: 0.42 },
    // v18: Lightbox controls (trip + family) — Clear glass over the media (white ink; tint deepens on bright photos)
    { key: 'clear', sel: '.lb-nav.lg-clear, .lb-btn.lg-clear, .lb-count.lg-clear', surface: 'liquid', button: 'auto', pointerLight: true, swell: true,
      adaptive: true, toneCut: 0.42, refract: 30, magnify: 0, dispersion: 0.10, blurCenter: 0, blurEdge: 1.2 },
    // v18: Login / onboarding cards — Clear glass over the ocean-blue gate (#ade8f4): white tint, bent rim
    { key: 'auth', sel: '#auth-gate .login-card, #auth-gate .ob-card', surface: 'liquid', floating: false, adaptive: false, pointerLight: false, swell: false,
      refract: 14, magnify: 0, dispersion: 0.06, blurCenter: 0, blurEdge: 1.2, bevelMul: 0.75, bandMul: 0.5 },
    // v18: Liquid Glass buttons (.lg-btn / .lg-btn-light / .lg-btn-dark) — Clear glass, tint & ink from CSS per tone
    { key: 'btn', sel: '.lg-btn:not(.lg-static)', surface: 'liquid', floating: true, adaptive: true, toneCut: 0.42, pointerLight: true, swell: true, button: 'auto', lazy: true,
      refract: 40, magnify: 0, dispersion: 0.10, blurCenter: 0, blurEdge: 1.3 },
    // v18: Clear glass buttons over the DAY cover (.lg-btn-clear) — bend the cover behind
    { key: 'btnclear', sel: '.lg-btn-clear', surface: 'liquid', adaptive: true, toneCut: 0.42, button: 'auto', pointerLight: true, swell: true, lazy: true,
      refract: 40, magnify: 0, dispersion: 0.10, blurCenter: 0, blurEdge: 1.3 }
  ];

  var engine = null;
  var mounted = false;
  var instances = [];         // [{ host, spec, view, state, destroy }]
  var scanTimer = 0, trackRaf = 0, trackUntil = 0, trackKeys = null, resurrectT = 0, scrolls = 0, lostCount = 0, resurrects = 0, lostStreak = 0;
  // v17: lazy hosts (buttons) — mounted only while near the viewport, so an iPhone never holds dozens of
  // glass views at once.
  var lazyIO = null, lazyWanted = null;   // Map host -> spec
  // v17: native-glass scroll mode. While a scroll is in flight on iOS WebKit the compositor scrolls without
  // waiting for script frames; a WebGL picture taken on the main thread would lag behind the moving page.
  // So while scrolling the engine canvases step aside (html.lg-scroll) and the hosts show their CSS
  // backdrop-filter glass, which the compositor keeps in perfect lock-step with the scroll; the engine
  // takes over again once the scroll has come to rest.
  var lgScroll = false, scrollNativeT = 0, nativeScrollOverride = null;
  function wantsNativeScroll() {
    if (nativeScrollOverride !== null) return nativeScrollOverride;
    try {
      var ua = navigator.userAgent || '';
      var iOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      var webkit = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/.test(ua);
      return iOS || webkit;
    } catch (e) { return false; }
  }

  function dprOf() { return Math.min(window.devicePixelRatio || 1, 2); }
  /** What lies behind the glass: the elements under it and where they sit. Changes with any scroll
      (the page's or a panel's own, e.g. #family-panel · .tslide) or any layout shift under the glass. */
  function behindSig(host, r) {
    try {
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var spread = Math.min(r.width * 0.28, 120);
      var pts = [[cx, cy], [cx - spread, cy], [cx + spread, cy]];
      var s = '';
      for (var i = 0; i < pts.length; i++) {
        var stack = doc.elementsFromPoint(pts[i][0], pts[i][1]);
        var hit = null;
        for (var j = 0; j < stack.length; j++) {
          var e = stack[j];
          if (e === host || host.contains(e) || e.hasAttribute('data-lg-canvas') || (e.classList && e.classList.contains('tabs-wrap'))) continue;
          hit = e; break;
        }
        if (hit) { var b = hit.getBoundingClientRect(); s += '|' + (hit.id || (typeof hit.className === 'string' ? hit.className : hit.tagName)) + '@' + Math.round(b.top) + ',' + Math.round(b.left); }
        else s += '|-';
      }
      return s;
    } catch (e) { return ''; }
  }
  /** Changes whenever what lies behind the glass may have moved (host place/size, scroll, layout under it). */
  function sigOf(host) {
    var r = host.getBoundingClientRect();
    return Math.round(r.left + r.width / 2) + ',' + Math.round(r.top + r.height / 2) + '|' + host.offsetWidth + 'x' + host.offsetHeight + '|' + Math.round(window.scrollX) + ',' + Math.round(window.scrollY) + behindSig(host, r);
  }
  // ── v18: adaptive tone & CSS-driven clear glass look ─────────────────────────────────────
  var lumaCan = null, lumaCtx = null;
  /** Mean luma (0..1) of a rectangle of a snapshot canvas (device px) — 6×3 samples, cheap. */
  function sampleLuma(pageCtx, x0, y0, x1, y1) {
    try {
      var cv = pageCtx.canvas, cw = cv.width, ch = cv.height;
      x0 = Math.max(0, Math.min(cw - 1, Math.round(x0))); y0 = Math.max(0, Math.min(ch - 1, Math.round(y0)));
      x1 = Math.max(x0 + 1, Math.min(cw, Math.round(x1))); y1 = Math.max(y0 + 1, Math.min(ch, Math.round(y1)));
      if (x1 - x0 < 1 || y1 - y0 < 1) return null;
      if (!lumaCan) {
        lumaCan = doc.createElement('canvas'); lumaCan.width = 6; lumaCan.height = 3;
        lumaCtx = lumaCan.getContext('2d', { willReadFrequently: true });
      }
      if (!lumaCtx) return null;
      lumaCtx.clearRect(0, 0, 6, 3);
      lumaCtx.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, 6, 3);
      var d = lumaCtx.getImageData(0, 0, 6, 3).data;
      // (alpha-weighted: a snapshot clipped by the viewport edge has empty pixels — they say nothing)
      var s = 0, a = 0;
      for (var i = 0, p = 0; p < 18; p++, i += 4) {
        var al = d[i + 3];
        if (al < 8) continue;
        s += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * al;
        a += al;
      }
      if (a < 18 * 255 * 0.5) return null;
      return s / a / 255;
    } catch (e) { return null; }
  }
  /** Read the host's CSS look: --glass-tint (tint colour), --glass-cover (tint cover 0..1), the rim
      hairline (--glass-border* / --glass-outline*). CSS swaps them per [data-glass-tone] (v18). */
  function readLook(host, state, spec) {
    var st = getComputedStyle(host);
    var custom = (st.getPropertyValue('--glass-tint') || '').trim();
    var t = custom ? engine.resolveColor(custom) : null;
    var lum = state.surfaceLum === undefined ? 0.5 : state.surfaceLum;
    var tc = t ? [t[0], t[1], t[2]] : (lum > 0.5 ? [1, 1, 1] : [0, 0, 0]);
    state.tc = tc;
    state.darkGlass = !((0.2126 * tc[0] + 0.7152 * tc[1] + 0.0722 * tc[2]) > 0.5);
    var cov = parseFloat(st.getPropertyValue('--glass-cover'));
    if (!isFinite(cov)) cov = spec.cover === undefined ? 0.14 : spec.cover;
    state.own = clamp(cov);
    /* v18: centre blur in mip levels (0 = sharp). CSS --glass-blur lets the tone decide:
       the popover keeps the backdrop sharp on light cards and softens it over the dark cover so
       its white labels read. */
    var bl = parseFloat(st.getPropertyValue('--glass-blur'));
    state.blurCenter = isFinite(bl) ? Math.max(0, bl) : (spec.blurCenter === undefined ? 0 : spec.blurCenter);
    var bc = (st.getPropertyValue('--glass-border') || '').trim();
    if (bc) {
      var bcr = engine.resolveColor(bc);
      var ba = parseFloat(st.getPropertyValue('--glass-border-alpha'));
      var bw = parseFloat(st.getPropertyValue('--glass-border-width'));
      state.border = { color: [bcr[0], bcr[1], bcr[2]], alpha: isFinite(ba) ? clamp(ba) : 0.6, width: isFinite(bw) && bw > 0 ? bw : 1 };
    } else state.border = null;
    var oc = (st.getPropertyValue('--glass-outline') || '').trim();
    var oa = parseFloat(st.getPropertyValue('--glass-outline-alpha'));
    if (oc && isFinite(oa) && oa > 0) {
      var ocr = engine.resolveColor(oc);
      var ow = parseFloat(st.getPropertyValue('--glass-outline-width'));
      state.outline = { color: [ocr[0], ocr[1], ocr[2]], alpha: clamp(oa), width: isFinite(ow) && ow > 0 ? ow : 1 };
    } else state.outline = null;
  }
  /** Adopt the tone sampled behind the host ('dark' | 'light'): swaps the CSS look, asks for a redraw. */
  function applyTone(host, spec, state, view, tone) {
    if (state.tone === tone && host.getAttribute('data-glass-tone') === tone) return false;
    state.tone = tone;
    if (host.getAttribute('data-glass-tone') !== tone) host.setAttribute('data-glass-tone', tone);
    readLook(host, state, spec);
    view.dirty = true;
    view.repaint = true;
    if (host === (tb && tb.host) && tb.onTone) { try { tb.onTone(); } catch (e) {} }
    if (engine) engine.wake();
    return true;
  }
  /** Chromium's canvas drops its rounded clip when that box is cut by the canvas edge (the snapshot
      comes out wiped), so a box with a backdrop-filter that the snapshot's edge would cut is left
      out: it straddles the pad beside the glass, not what sits behind it. */
  function cutBlur(el, box) {
    try {
      if (!el || el.nodeType !== 1) return false;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      if (!(r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom)) return false;
      if (r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom) return false;
      var cs = getComputedStyle(el);
      var bf = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
      return bf !== 'none' && bf !== '';
    } catch (e) { return false; }
  }
  /** Fixed layers the body walk cannot reach: drawDom skips a box of no height together with everything
      inside it, and #family-panel (position: fixed, inset: 0) lives inside <main>, whose height is 0 in
      panel mode. Painted after the page, where they sit on screen, so the glass sees the board. */
  var FIXED_ROOTS = ['#family-panel'];
  function fixedRootsIn(region) {
    var out = [];
    for (var i = 0; i < FIXED_ROOTS.length; i++) {
      var el = doc.querySelector(FIXED_ROOTS[i]);
      if (!el) continue;
      try {
        var cs = getComputedStyle(el);
        if (el.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.01) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.right <= region.left || r.left >= region.right || r.bottom <= region.top || r.top >= region.bottom) continue;
        out.push(el);
      } catch (e) {}
    }
    return out;
  }
  function paintFixedRoots(pc, opts) {
    var roots = fixedRootsIn(opts.region || { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 });
    for (var i = 0; i < roots.length; i++) LG.drawDom(pc, roots[i], opts);
  }
  function paintFixedRootsAround(pc, box, reach, skip, onStale) {
    var region = { left: box.left - reach, top: box.top - reach, right: box.left + box.width + reach, bottom: box.top + box.height + reach };
    var roots = fixedRootsIn(region);
    for (var i = 0; i < roots.length; i++) LG.drawDom(pc, roots[i], { origin: { left: box.left, top: box.top }, region: region, skip: skip, onStale: onStale });
  }
  /** The WebGL2 context was lost (engine fell back to CSS): rebuild the engine once shortly after. */
  function scheduleResurrect() {
    lostCount++;
    lostStreak++;
    if (resurrectT) return;
    // v17: back off when the context keeps dropping (a low-memory phone): 300, 600, 1200, 2400, 4000 ms.
    var wait = Math.min(4000, 300 * Math.pow(2, Math.min(4, lostStreak - 1)));
    resurrectT = setTimeout(function () {
      resurrectT = 0;
      resurrects++;
      if (!mounted) return;
      unmountAll();
      mountAll();
    }, wait);
  }

  // ── one host ─────────────────────────────────────────────────────────────────────────────
  function mountHost(host, spec) {
    var canvas = doc.createElement('canvas');
    canvas.className = 'lg-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-lg-canvas', spec.key);
    canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:-1;max-width:none;width:0;height:0;pointer-events:none;display:block';
    host.insertBefore(canvas, host.firstChild);
    var ctx = canvas.getContext('2d');
    if (!ctx) { host.removeChild(canvas); return null; }

    host.setAttribute('data-lg-host', spec.key);
    if (spec.forceTint) host.style.setProperty('--glass-tint', spec.forceTint);
    var firstDrawn = true;

    var state = {
      w: 0, h: 0, corner: null, corners: null, surface: [1, 1, 1], surfaceLum: 0.5, tc: [1, 1, 1], darkGlass: false,
      tone: null, border: null, outline: null,
      padX: 0, padTop: 0, padBottom: 0, unit: 1, face: null, own: 0.14,
      pull: { sx: 1, sy: 1 }, stretchRoom: 0, undo: '',
      page: { canvas: doc.createElement('canvas'), ctx: null, key: '', sig: '', fill: '', notes: [], stale: true, valid: false },
      ready: false, frames: 0, snaps: 0
    };
    var skipRootOf = function () { return spec.skipAncestor ? host.closest(spec.skipAncestor) : null; };
    /* v17: only this host's own glass layers are left out of its picture — another host's canvas (a
       Liquid Glass button behind the bar, say) is part of the page it should refract.
       v18: a host that is NOT in the floating .tabs-wrap skips canvases that are (the bar and its
       popover paint above page content — a checklist button under the bar must not refract the bar,
       and its tone sample must see the card behind it, not the bar's glass). */
    var inTabsWrap = !!(host.closest && host.closest('.tabs-wrap'));
    var skipFn = function (el) {
      if (el === host || el === skipRootOf() || el.hasAttribute('data-glass-skip')) return true;
      if (el.hasAttribute && el.hasAttribute('data-lg-canvas')) {
        if (host.contains(el)) return true;
        if (!inTabsWrap && el.closest && el.closest('.tabs-wrap')) return true;
      }
      return false;
    };
    var onStale = function () { state.page.stale = true; view.dirty = true; if (engine) engine.wake(); };
    /* The app rewrites some hosts' text with `textContent = …` (e.g. #lbCount "2 / 3"), which removes
       every child including our canvas. Put it back as the host's first child. */
    function ensureCanvas() {
      if (canvas.parentNode !== host && host.isConnected) {
        host.insertBefore(canvas, host.firstChild);
        return true;
      }
      return false;
    }

    function refreshMeasure() {
      ensureCanvas();
      var w = host.offsetWidth, h = host.offsetHeight;
      state.w = w; state.h = h;
      if (w < 2 || h < 2) return;
      var st = getComputedStyle(host);
      var pxOf = function (v) { return v.indexOf('%') >= 0 ? (Math.min(w, h) * parseFloat(v)) / 100 : parseFloat(v) || 0; };
      var px = pxOf(st.borderTopLeftRadius);
      state.corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px;
      var four = [px, pxOf(st.borderTopRightRadius), pxOf(st.borderBottomRightRadius), pxOf(st.borderBottomLeftRadius)];
      state.corners = state.corner !== null && four.some(function (r) { return Math.abs(r - px) > 0.01; }) ? four : null;
      var s = engine.resolveColor(LG.surfaceColorOf(host.parentElement));
      state.surface = [s[0], s[1], s[2]];
      state.surfaceLum = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
      // v18: every host is Clear (liquid) optical glass — no frosted face at all. Its tint colour,
      // tint cover (refraction.frost) and rim hairline come from CSS (--glass-tint / --glass-cover /
      // --glass-border* / --glass-outline*), swapped per [data-glass-tone] by the adaptive sampler.
      state.face = spec.surface === 'liquid' ? null : faceOf(spec.surface, w, h, state.darkGlass, !!spec.floating, spec.amount === undefined ? 0.5 : spec.amount);
      if (state.face && spec.squircle) state.face.squircle = true;
      /* GlassFace.tint (upstream API) — only for a non-liquid face (no host in v18 uses one). */
      var dyeCss = (st.getPropertyValue('--glass-dye') || '').trim();
      if (state.face && dyeCss) {
        var dy = engine.resolveColor(dyeCss);
        var da = parseFloat(st.getPropertyValue('--glass-dye-alpha'));
        state.face.tint = { color: [dy[0], dy[1], dy[2]], alpha: isFinite(da) ? clamp(da) : 0.86 };
      } else if (state.face && spec.veil) state.face.tint = { color: [1, 1, 1], alpha: spec.veil };
      readLook(host, state, spec);
      // room around the glass in its canvas (GlassLayer: no droplets, no pull/stretch)
      var faceRoom = state.face ? Math.ceil(2.5 * Math.max(FROSTED.frost, state.face.frost == null ? 0 : state.face.frost, state.face.shadow.sigma)) + 2 : 0;
      // v15: room for the stretch GlassTabBar's bar makes when pulled past an end (glass-layer.tsx `most`).
      var stretchPad = spec.stretch ? Math.ceil((w / 2) * spec.stretch + 2) : 0;
      var padX = Math.max(8, faceRoom, stretchPad, 2);
      var above = Math.max(10, faceRoom, 2);
      var softly = spec.swell ? 34 : 34 * 0.6;
      var below = (22 * 0.5 * 1.6 + softly * 1.5) / LG.DESIGN_HEIGHT;
      var padBottom = Math.max(state.face ? faceRoom + state.face.shadow.y : Math.round(h * Math.max(0.8, below + 0.08) + 4), 0);
      state.padX = padX; state.padTop = above; state.padBottom = padBottom; state.unit = h / LG.DESIGN_HEIGHT;
    }

    function paintBackdrop(back, _front, kept) {
      var D = dprOf();
      var devW = canvas.width, devH = canvas.height;
      var w = state.w, h = state.h, padX = state.padX, padTop = state.padTop, padBottom = state.padBottom;
      if (w < 2 || h < 2 || devW < 2 || devH < 2) return false;
      var r = host.getBoundingClientRect();
      var lx = r.left + (r.width - w) / 2;
      var ly = r.top + (r.height - h) / 2;
      var box = { left: lx - padX, top: ly - padTop, right: lx + w + padX, bottom: ly + h + padBottom };
      var fill = LG.rgbCss(state.surface);
      var page = state.page;
      if (!page.ctx) page.ctx = page.canvas.getContext('2d');
      if (!page.ctx) return false;
      var key = devW + 'x' + devH + '|' + Math.round(box.left) + ',' + Math.round(box.top) + '|' + Math.round(window.scrollX) + ',' + Math.round(window.scrollY);
      var recoloured = fill !== page.fill;
      var sig = sigOf(host);
      var again = page.stale || recoloured || key !== page.key || sig !== page.sig || !page.valid;
      if (!again && kept) return false;
      var same = false;
      if (again) {
        page.stale = false; page.key = key; page.fill = fill; page.sig = sig; page.valid = true; state.snaps++;
        if (page.canvas.width !== devW || page.canvas.height !== devH) { page.canvas.width = devW; page.canvas.height = devH; }
        var pc = LG.noting(page.ctx, page.notes);
        pc.setTransform(1, 0, 0, 1, 0, 0);
        pc.clearRect(0, 0, devW, devH);
        pc.setTransform(D, 0, 0, D, 0, 0);
        var snopts = { origin: { left: box.left, top: box.top }, region: box, skip: function (el) { return skipFn(el) || cutBlur(el, box); }, onStale: onStale };
        LG.drawDom(pc, doc.body, snopts);
        paintFixedRoots(pc, snopts);
        same = LG.isSame();
        /* v18: adaptive tone — what is the mean luma of the snapshot right behind the host? */
        if (spec.adaptive) {
          var ix = w * D * 0.12, iy = h * D * 0.16;
          var lum = sampleLuma(page.ctx, padX * D + ix, padTop * D + iy, (padX + w) * D - ix, (padTop + h) * D - iy);
          if (lum !== null) {
            var tone = lum < (spec.toneCut === undefined ? 0.42 : spec.toneCut) ? 'dark' : 'light';
            applyTone(host, spec, state, view, tone);
          }
        }
      }
      back.save();
      back.translate(padX, padTop);
      back.fillStyle = fill;
      back.fillRect(-padX, -padTop, w + 2 * padX, h + padTop + padBottom);
      back.setTransform(1, 0, 0, 1, 0, 0);
      back.drawImage(page.canvas, 0, 0);
      back.restore();
      return same ? 'same' : true;
    }

    var view = {
      canvas: canvas, ctx: ctx, dirty: true, visible: false,
      button: spec.button === 'auto' ? (host.tagName === 'BUTTON' || host.tagName === 'A') : !!spec.button,
      flash: spec.flash || 0,
      pointerLight: spec.pointerLight !== false,
      parts: spec.surface === 'liquid' ? [] : ['face'],
      step: function () { return false; },
      lens: function (refresh) {
        if (refresh) refreshMeasure();
        else ensureCanvas();
        var w = state.w, h = state.h;
        if (w < 2 || h < 2) return null;
        var unit = state.unit, sh = h, face = state.face;
        var radius = state.corner === null ? 999 : state.corner;
        var bevel0 = state.corner === null ? LG.DESIGN_HEIGHT * 0.42 : Math.min(LG.DESIGN_HEIGHT * 0.42, (radius / unit) * 1.2);
        var bevel = bevel0 * (spec.bevelMul === undefined ? 1 : spec.bevelMul);
        var rect = host.getBoundingClientRect();
        if (face && face.kitLight !== undefined) face.kitLight = state.own;
        var padX = state.padX, padTop = state.padTop, padBottom = state.padBottom;
        /* v15: GlassTabBar's bar stretches with its host (scale on the host while pulled, and the small
           swell under a press). As in glass-layer.tsx, that stretch is undone on this canvas and the body
           drawn stretched instead: it stays a pill with round ends, and bends what really lies behind it. */
        var pull = state.pull || { sx: 1, sy: 1 };
        var psx = pull.sx, psy = pull.sy;
        var undo = psx === 1 && psy === 1 ? '' : (1 / psx).toFixed(6) + ' ' + (1 / psy).toFixed(6);
        if (undo !== state.undo) {
          if (undo) canvas.style.transformOrigin = (padX + w / 2) + 'px ' + (padTop + h / 2) + 'px';
          canvas.style.scale = state.undo = undo;
        }
        return {
          left: -padX - host.clientLeft,
          top: -padTop - host.clientTop,
          width: w + 2 * padX,
          height: h + padTop + padBottom,
          unit: unit,
          cx: padX + w / 2,
          cy: padTop + h / 2,
          hx: (w / 2) * psx,
          hy: (h / 2) * psy,
          radius: radius,
          corners: state.corners || undefined,
          bodyX: 0,
          bevel: bevel,
          band: state.corner === null ? undefined : bevel * (spec.bandMul === undefined ? 0.35 : spec.bandMul),
          face: face || undefined,
          shadow: 0.12 * lerp(0.55, 1, 0),
          shadowSoftness: 34 * lerp(0.6, 1, 0),
          shadowOffset: 22 * lerp(0.5, 1, 0),
          strength: spec.strength === undefined ? 1 : spec.strength,
          color: state.tc,
          surface: state.surface,
          edgeClear: 0.2,
          border: state.border ? state.border.color : undefined,
          borderAlpha: state.border ? state.border.alpha : undefined,
          borderWidth: state.border ? state.border.width : undefined,
          outline: state.outline || undefined,
          tune: spec.tune,
          cursorLight: true,
          pointerLight: spec.pointerLight !== false,
          reflection: {
            height: sh,
            paint: function (around, reach) {
              var r = host.getBoundingClientRect();
              var box = { left: r.left + (r.width - w) / 2 - padX, top: r.top + (r.height - h) / 2 - padTop, width: w + 2 * padX, height: h + padTop + padBottom };
              var rbox = { left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height };
              var rskip = function (el) { return skipFn(el) || cutBlur(el, rbox); };
              LG.drawAround(around, doc.body, box, reach, { skip: rskip, onStale: onStale });
              paintFixedRootsAround(around, box, reach, rskip, onStale);
            }
          },
          /* v18: Clear (liquid) optical glass — sharp centre (blurCenter 0, blur 0), bent rim
             (refract / bevel), tint cover from CSS --glass-cover (state.own), no face at all. */
          refraction: {
            front: false,
            paint: paintBackdrop,
            refract: spec.refract === undefined ? 44 : spec.refract,
            magnify: spec.magnify === undefined ? 0 : spec.magnify,
            dispersion: spec.dispersion === undefined ? 0.10 : spec.dispersion,
            blurCenter: state.blurCenter === undefined ? (spec.blurCenter === undefined ? 0 : spec.blurCenter) : state.blurCenter,
            blurEdge: spec.blurEdge === undefined ? 1.3 : spec.blurEdge,
            frost: face ? 0 : state.own,
            blur: face ? (face.frost == null ? FROSTED.frost : face.frost) : 0
          },
          screenX: rect.left + rect.width / 2,
          screenY: rect.top + rect.height / 2,
          scale: rect.width / Math.max(w, 1)
        };
      },
      drawn: function () {
        state.frames++;
        if (!state.ready) lostStreak = 0;
        if (state.ready) return;
        state.ready = true;
        host.setAttribute('data-glass-ready', '');
        // v17: the host just changed how it looks (CSS glass → engine canvas): pictures of the page
        // behind other glass (the tab bar, a popover) are taken again on the next frame.
        if (firstDrawn) { firstDrawn = false; invalidateBackdrops(); }
      },
      lost: function () {
        state.ready = false;
        state.page.valid = false;
        host.removeAttribute('data-glass-ready');
        try { ctx.clearRect(0, 0, canvas.width, canvas.height); } catch (e) {}
        scheduleResurrect();
      }
    };

    var io = new IntersectionObserver(function (entries) {
      var e = entries[entries.length - 1];
      view.visible = !!e && e.isIntersecting;
      view.dirty = true;
      if (engine) engine.wake();
    });
    io.observe(host);
    var ro = new ResizeObserver(function () { view.dirty = true; if (engine) engine.wake(); });
    ro.observe(host);

    engine.add(view);

    return {
      host: host, spec: spec, view: view, state: state, ensureCanvas: ensureCanvas,
      destroy: function () {
        try { io.disconnect(); } catch (e) {}
        try { ro.disconnect(); } catch (e) {}
        engine.remove(view);
        host.removeAttribute('data-lg-host');
        host.removeAttribute('data-glass-ready');
        host.style.removeProperty('--glass-tint');
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };
  }

  // ── mounting, scanning, nudge/track ─────────────────────────────────────────────────────
  function canRun() {
    if (!LG || typeof LG.getGlassEngine !== 'function') return false;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return false;
    return true;
  }

  function mountAll() {
    if (mounted || !canRun()) return;
    engine = LG.getGlassEngine();
    if (!engine) { mounted = false; return; }
    mounted = true;
    scan();
    attachTabBar(engine);
  }

  function unmountAll() {
    detachTabBar();
    mounted = false;
    for (var i = 0; i < instances.length; i++) { try { instances[i].destroy(); } catch (e) {} }
    instances = [];
    if (lazyIO) { try { lazyIO.disconnect(); } catch (e) {} }
    lazyWanted = null;
  }

  function instanceOf(host) {
    for (var j = 0; j < instances.length; j++) if (instances[j].host === host) return instances[j];
    return null;
  }
  /** v17: a lazy host (a button) is mounted while it is near the viewport and let go once it is far. */
  function unwatchLazy(host, spec) {
    if (instanceOf(host)) return;
    if (!lazyIO) {
      lazyIO = new IntersectionObserver(function (entries) {
        if (!mounted) return;
        for (var i = 0; i < entries.length; i++) {
          var e = entries[i], h = e.target, sp = lazyWanted && lazyWanted.get(h);
          if (!sp || !h.isConnected) continue;
          if (e.isIntersecting) {
            if (!instanceOf(h)) { var inst = mountHost(h, sp); if (inst) instances.push(inst); }
          } else {
            var it = instanceOf(h);
            if (it) { try { it.destroy(); } catch (err) {} instances.splice(instances.indexOf(it), 1); }
          }
        }
        if (engine) engine.wake();
      }, { rootMargin: '160px 0px 160px 0px' });
    }
    if (!lazyWanted) lazyWanted = new Map();
    if (lazyWanted.get(host) !== spec) { lazyWanted.set(host, spec); try { lazyIO.observe(host); } catch (e) {} }
    else if (!instanceOf(host)) { try { lazyIO.observe(host); } catch (e) {} }
  }
  function scan() {
    if (!mounted || !engine) return;
    for (var s = 0; s < SPECS.length; s++) {
      var spec = SPECS[s];
      var nodes;
      try { nodes = doc.querySelectorAll(spec.sel); } catch (e) { continue; }
      for (var i = 0; i < nodes.length; i++) {
        var host = nodes[i];
        if (spec.lazy) { unwatchLazy(host, spec); continue; }
        if (instanceOf(host)) continue;
        var inst = mountHost(host, spec);
        if (inst) instances.push(inst);
      }
    }
    for (var k = instances.length - 1; k >= 0; k--) {
      if (!instances[k].host.isConnected) { try { instances[k].destroy(); } catch (e) {} instances.splice(k, 1); }
      else if (instances[k].ensureCanvas()) { instances[k].view.dirty = true; }
    }
  }

  function refresh() {
    if (!mounted) { mountAll(); tabBarSync(); return; }
    scan();
    for (var i = 0; i < instances.length; i++) { instances[i].state.page.stale = true; instances[i].view.dirty = true; }
    if (tb) { if (tb.invalidate) tb.invalidate(); tb.view.dirty = true; if (tb.now) { tb.view.repaint = true; } }
    if (engine) engine.wake();
  }
  /** The page under the glass changed without a scroll (a class, a transition, new content):
      take every visible host's picture again on the next frame. */
  function invalidateBackdrops() {
    if (!mounted || !engine) return;
    for (var i = 0; i < instances.length; i++) {
      var it = instances[i];
      if (!it.view.visible) continue;
      it.state.page.stale = true;
      it.view.repaint = true;
    }
    if (tb && tb.invalidate) tb.invalidate();
    engine.wake();
  }
  var changeT = 0, change2T = 0;
  /** A page change was heard: refresh the pictures now, track while a transition runs, and once more
      when a transition of the kit's length (~0.3–0.44 s) has landed. */
  function scheduleChange() {
    if (!mounted || changeT) return;
    changeT = setTimeout(function () {
      changeT = 0;
      if (!mounted) return;
      invalidateBackdrops();
      nudge('all', 650);
      if (change2T) clearTimeout(change2T);
      change2T = setTimeout(function () { change2T = 0; if (mounted) invalidateBackdrops(); }, 420);
    }, 50);
  }

  function nudge(key, ms) {
    if (!mounted || !engine) return;
    var keys = key && key !== 'all' ? String(key).split(',') : null;
    trackUntil = Math.max(trackUntil, performance.now() + (ms || 400));
    if (!trackRaf) trackRaf = requestAnimationFrame(trackTick);
    if (trackKeys === null) trackKeys = keys;
    else if (keys) trackKeys = trackKeys.concat(keys);
  }
  var trackTickN = 0;
  function trackTick() {
    trackRaf = 0;
    if (!mounted || !engine) return;
    var now = performance.now();
    if (now > trackUntil) {
      trackKeys = null;
      for (var j = 0; j < instances.length; j++) {
        var it = instances[j];
        if (it.view.visible && sigOf(it.host) !== it.state.page.sig) it.view.dirty = true;
      }
      if (tb && tb.checkBehind) tb.checkBehind();
      engine.wake();
      return;
    }
    trackTickN++;
    /* A transition may be moving something the signature does not sample (a row opening inside
       the card under the glass): take the pictures again every few frames while tracking. */
    if (trackTickN % 5 === 0) invalidateBackdrops();
    for (var i = 0; i < instances.length; i++) {
      var inst = instances[i];
      if (!inst.view.visible) continue;
      if (trackKeys && trackKeys.indexOf(inst.spec.key) < 0) continue;
      var sig = sigOf(inst.host);
      if (sig === inst.state.page.sig && inst.state.page.valid) continue;
      inst.state.page.stale = true;
      inst.view.repaint = true;
    }
    if (tb && tb.checkBehind) tb.checkBehind();
    engine.wake();
    trackRaf = requestAnimationFrame(trackTick);
  }

  // ── global listeners ────────────────────────────────────────────────────────────────────
  var scrollSettle = 0;
  /** v17: while a scroll is running on iOS WebKit, let the CSS (compositor) glass stand in. */
  function enterNativeScroll() {
    if (!lgScroll) { lgScroll = true; doc.documentElement.classList.add('lg-scroll'); }
    clearTimeout(scrollNativeT);
    scrollNativeT = setTimeout(function () {
      if (mounted && engine) {
        invalidateBackdrops();
        for (var i = 0; i < instances.length; i++) { if (instances[i].view.visible) instances[i].view.dirty = true; }
        engine.wake();
      }
      scrollNativeT = setTimeout(function () {
        scrollNativeT = 0;
        if (!lgScroll) return;
        lgScroll = false;
        doc.documentElement.classList.remove('lg-scroll');
        if (mounted && engine) engine.wake();
      }, 60);
    }, 110);
  }
  var scrollTops = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function onScroll(e) {
    if (!mounted || !engine) return;
    scrolls++;
    var vertical = true;
    try {
      var t = e && e.target;
      if (t && t.nodeType === 1 && t !== doc.documentElement && t !== doc.body) {
        // horizontal strips (hero slides, photo strips, chip rows) never move glass-covered content
        if (t.scrollHeight <= t.clientHeight + 1) vertical = false;
        var st = Math.round(t.scrollTop);
        var prev = scrollTops ? scrollTops.get(t) : undefined;
        if (scrollTops) scrollTops.set(t, st);
        if (vertical && prev !== undefined && prev === st) vertical = false;
      }
    } catch (err) {}
    if (vertical && wantsNativeScroll()) enterNativeScroll();
    for (var i = 0; i < instances.length; i++) {
      var inst = instances[i];
      if (!inst.view.visible) continue;
      inst.state.page.stale = true;
      inst.view.repaint = true;
    }
    engine.wake();
    clearTimeout(scrollSettle);
    scrollSettle = setTimeout(function () {
      if (!mounted || !engine) return;
      for (var j = 0; j < instances.length; j++) { if (instances[j].view.visible) { instances[j].state.page.stale = true; instances[j].view.dirty = true; } }
      engine.wake();
    }, 140);
  }

  var obs = null;
  /** Our own bar writes its motion onto .tabs and the pill every frame: none of it is a page change. */
  function ownGlassNode(node) {
    if (!node) return false;
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || !el.closest) return false;
    if (el.closest('.tabs')) return true;
    if (el.hasAttribute && el.hasAttribute('data-lg-canvas')) return true;
    return false;
  }
  /** v17: a mutation our own engine glass makes (mounting a button's canvas, its data-glass-ready
      flag, a host's own style) is not a page change and must not re-take every picture. */
  function ownGlassRecord(rec) {
    if (ownGlassNode(rec.target)) return true;
    if (rec.type === 'attributes') {
      var an = rec.attributeName;
      if (an === 'data-glass-ready' || an === 'data-lg-host' || an === 'data-glass-tone') return true;
      if (an === 'style' && rec.target && rec.target.hasAttribute && rec.target.hasAttribute('data-lg-host')) {
        // the engine writes a host's style only for a pull/stretch (GlassTabBar) — not a page change
        return true;
      }
      return false;
    }
    if (rec.type === 'childList') {
      var list = rec.addedNodes, all = true;
      for (var i = 0; i < list.length; i++) { var n = list[i]; if (!(n.nodeType === 1 && n.hasAttribute && n.hasAttribute('data-lg-canvas'))) { all = false; break; } }
      if (all) {
        list = rec.removedNodes;
        for (var j = 0; j < list.length; j++) { var m = list[j]; if (!(m.nodeType === 1 && m.hasAttribute && m.hasAttribute('data-lg-canvas'))) { all = false; break; } }
      }
      if (all) return true;
    }
    return false;
  }
  function watchDom() {
    if (obs || typeof MutationObserver === 'undefined') return;
    obs = new MutationObserver(function (records) {
      var changed = false;
      for (var i = 0; i < records.length; i++) { if (!ownGlassRecord(records[i])) { changed = true; break; } }
      if (changed) scheduleChange();
      /* throttle (not debounce): a busy board keeps mutating, and the scan still runs within ~80ms */
      if (scanTimer) return;
      scanTimer = setTimeout(function () {
        scanTimer = 0;
        if (mounted) { scan(); if (engine) engine.wake(); }
      }, 80);
    });
    try { obs.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true }); } catch (e) {}
  }

  function init() {
    if (!canRun()) { tabBarSync(); return; }
    mountAll();
    if (mounted) watchDom();
    tabBarSync();
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', function () { refresh(); nudge('all', 320); tabBarSync(); }, { passive: true });
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) refresh(); });
    /* Layout changes with no scroll (a checklist or <details> opening, a tab panel switching, a CSS
       transition or entrance): take the pictures again once it lands and while it runs. */
    var onPageChange = function (e) {
      if (!mounted) return;
      if (e && e.target && ownGlassNode(e.target)) return;
      scheduleChange();
    };
    var pageEvents = ['transitionrun', 'transitionend', 'transitioncancel', 'animationend', 'animationcancel', 'toggle', 'load', 'error', 'pointerup', 'click', 'change', 'input', 'focusin'];
    for (var pe = 0; pe < pageEvents.length; pe++) doc.addEventListener(pageEvents[pe], onPageChange, { capture: true, passive: true });
    if (window.visualViewport) {
      var onVV = function () { if (mounted) { refresh(); nudge('all', 300); } };
      window.visualViewport.addEventListener('resize', onVV, { passive: true });
      window.visualViewport.addEventListener('scroll', onVV, { passive: true });
    }
    if (doc.fonts && doc.fonts.ready) { try { doc.fonts.ready.then(function () { refresh(); }); } catch (e) {} }
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
      var onMq = function () {
        if (mq.matches) { unmountAll(); tabBarSync(); }
        else { mounted = false; mountAll(); tabBarSync(); }
      };
      if (mq.addEventListener) mq.addEventListener('change', onMq);
      else if (mq.addListener) mq.addListener(onMq);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════
  // v15 · GlassTabBar — ported from bilalgursen/liquid-glass `tab-bar.json` (MIT)
  //   https://liquidglass.onemorethink.dev/r/tab-bar.json  ·  vendor/liquid-glass/tab-bar/
  //   · glass-tab-bar-motion.ts → TAB_BAR, weigh, step, soft, createFlex, createTabBarMotion
  //   · glass-lens.tsx          → paintOptions / drawSvg (labels picture in the accent colour)
  //   · glass-tab-bar.tsx       → lens GlassView (refraction.tab + frosted face), page & label
  //                               pictures, press / drag / release, arrow keys, engine.drive loop
  //   · glass-layer.tsx         → stretchGlass (the bar view undoes the host stretch on canvas)
  // The motion numbers and laws are moerat's Liquid Glass (unzoid/liquid-glass, MIT).
  // ═══════════════════════════════════════════════════════════════════════════════════════

  var TAB_BAR = {
    settle: { response: 0.4, damping: 0.85 },
    follow: { response: 0.2, damping: 0.85 },
    size: { response: 0.25, damping: 1 },
    lift: 16,
    magnify: 0.16,
    rise: { response: 0.25, damping: 1 },
    fade: { response: 0.4, damping: 1 },
    hang: 0.22,
    near: 8,
    pull: 32
  };
  var TAB_PILL_OVER = 4;                          // the pill reaches this far past its tab at each side (px)
  var TAB_STRETCH = 0.18;                         // the bar's canvas keeps room for this much stretch
  var TAB_ROOM = 40;                              // the page is pictured this far round the lens's canvas (px)
  var TAB_PAD = { x: 32, top: 20, bottom: 44 };   // the lens's canvas past the bar: sides, above, below
  var TAB_COVERS = 0.25;                          // from here on the lens covers what is under it
  var TAB_FLASH = 0.05;                          // v18: clear glass darkens easily — a whisper of button light on a press (0.25 blew the navy bar electric blue)
  var TAB_SHADE = (80 * 1.35) / 120;              // the lens shaded as GlassLens is when open
  // v18: the bar itself is Clear (liquid) optical glass too — no frosted face. Its tint cover, rim
  // hairline and label colours come from CSS per [data-glass-tone] (adaptive sampler in mountHost).
  var TAB_BAR_SPEC = { key: 'bar', sel: '.tabs', surface: 'liquid', floating: true, adaptive: true, toneCut: 0.42, flash: TAB_FLASH, pointerLight: false, swell: false, stretch: TAB_STRETCH,
    refract: 42, magnify: 0, dispersion: 0.10, blurCenter: 0, blurEdge: 1.3 };

  /** The bar's swell and pull, by its size: longer bars swell less, taller ones are heavier. (glass-tab-bar-motion.ts) */
  function tabWeigh(w, h) {
    var long = Math.max(w, h);
    var small = long < 120;
    var t = small ? 0 : clamp((Math.min(w, h) - 44) / 116);
    var s = small ? 0 : clamp((long - 44) / 116);
    return {
      scale: long > 0 ? 1 + (16 - 12 * t) / long : 1,
      threshold: small ? 2000 : 6000 + 18000 * t,
      hold: { response: 0.262 + 0.052 * s, damping: 0.625 },
      release: { response: 0.4 - 0.04 * s, damping: 0.375 + 0.225 * s }
    };
  }
  function tabSpring(x) { return { x: x || 0, v: 0 }; }
  /** `unit`: how many px one of the spring's own units is on screen. Within a hundredth of a px, and nearly still, it rests. */
  function tabStep(s, target, period, dt, unit) {
    if (unit === undefined) unit = 1;
    var moving = LG.stepSpring(s, target, { omega: (2 * Math.PI) / period.response, zeta: period.damping }, dt);
    if (!moving || Math.abs(s.x - target) * unit >= 0.01 || Math.abs(s.v) * unit >= 0.2) return moving;
    s.x = target; s.v = 0;
    return false;
  }
  /** Past `low` and `high` a value goes on only a little further, and ever less. */
  function tabSoft(x, low, high) {
    var edge = clamp(x, low, high);
    var tail = (high - low) / 3;
    return tail > 0 ? edge + tail * Math.tanh((0.55 * (x - edge)) / tail) : edge;
  }
  /** The lens gives way to its own speed: speeding up it lengthens and thins, slowing down it gathers. */
  function createTabFlex() {
    var width = tabSpring(1);
    var height = tabSpring(1);
    var drift = tabSpring();
    var at = null;
    var speed = 0;
    var change = 0;
    var sampled = false;
    var since = 0;
    var to = { w: 1, h: 1, x: 0, by: { response: 0.444, damping: 0.56 } };
    var reset = function () {
      at = null; sampled = false; speed = change = since = 0;
      width.x = height.x = 1;
      drift.x = width.v = height.v = drift.v = 0;
      to = { w: 1, h: 1, x: 0, by: to.by };
    };
    return {
      width: width, height: height, drift: drift, reset: reset,
      step: function (dt, x, w, h) {
        since += dt;
        var drawn = x + drift.x * width.x;
        if (at === null || since > 0.05 + 1e-9) {
          sampled = false; at = drawn; speed = change = since = 0;
        } else if (since >= 0.4 / 120) {
          var next = at + 0.3 * (drawn - at);
          var weight = sampled ? 0.3 : 1;
          var now = speed + weight * ((next - at) / since - speed);
          change += weight * ((Math.abs(now) - Math.abs(speed)) / since - change);
          speed = now; at = next; sampled = true; since = 0;
        }
        var a = tabStep(width, to.w, to.by, dt, w);
        var b = tabStep(height, to.h, to.by, dt, h);
        var c = tabStep(drift, to.x, to.by, dt);
        var t = clamp((Math.min(w, h) - 37) / 33);
        var room = 10 + 90 * t;
        var low = 0.9 - 0.15 * t;
        var high = 1.1 + 0.05 * t;
        var push = Math.abs(change) < 0.001 ? 0 : change / (2000 + 500 * t);
        var widest = Math.min(high, 1 + room / w);
        var thinnest = Math.max(low, 1 - room / h);
        var sx = tabSoft(1 + push * (widest - 1), Math.max(low, 1 - room / w), widest);
        var sy = tabSoft(1 + push * (thinnest - 1), thinnest, Math.min(high, 1 + room / h));
        to = { w: sx, h: sy, x: (((1 - sx) * w) / 2) * (speed < -0.001 ? -1 : 1), by: { response: 0.444 + 0.056 * t, damping: 0.56 + 0.34 * t } };
        return a || b || c || Math.abs(sx - width.x) > 1e-4 || Math.abs(sy - height.x) > 1e-4;
      }
    };
  }

  /** createTabBarMotion (glass-tab-bar-motion.ts, verbatim laws & numbers). */
  function createTabBarMotion(size, selected) {
    var at = size;
    var index = selected;
    var centre = function (i) { return at.slots[i] ? at.slots[i].x : at.w / 2; };
    var x = tabSpring(centre(index));
    var w = tabSpring(at.slots[index] ? at.slots[index].w : at.h);
    var goal = x.x;
    var wide = w.x;
    var how = TAB_BAR.settle;

    // The glass going up and down.
    var lift = tabSpring();
    var clear = tabSpring();
    var raised = false;
    var raisedFor = 0;
    var lowering = false;
    var arriving = false;
    var flex = createTabFlex();
    var bending = false;

    // The bar under the press.
    var weight = tabWeigh(at.w, at.h);
    var grow = tabSpring(1);
    var pullX = tabSpring();
    var pullY = tabSpring();
    var strain = tabSpring();
    var to = { grow: 1, x: 0, y: 0, strain: 0 };

    var hold = null;

    var tabAt = function (px) {
      var inside = function (s) { return !!s && px >= s.x - s.w / 2 && px < s.x + s.w / 2; };
      return inside(at.slots[index]) ? index : at.slots.findIndex(inside);
    };
    var nearest = function (px) {
      return at.slots.reduce(function (best, s, i) { return Math.abs(s.x - px) < Math.abs(centre(best) - px) ? i : best; }, 0);
    };
    var travel = function (i, target, by) {
      goal = target;
      wide = at.slots[i] ? at.slots[i].w : wide;
      how = by;
    };
    var pullTo = function (p) {
      if (!hold) return;
      var from = hold.from;
      // Within the bar only a quarter of the way counts; past its edge, all of it.
      var along = function (now, start, length) {
        var way = now - start;
        var inside = clamp(now, 0, length) - clamp(start, 0, length);
        return Math.sign(way) * Math.min(TAB_BAR.pull / Math.max(1, length), (Math.abs(way) - 0.75 * Math.abs(inside)) / weight.threshold);
      };
      var dx = along(p.x, from.x, at.w);
      var dy = along(p.y, from.y, at.h);
      to = { grow: weight.scale, x: dx * at.w, y: dy * at.h, strain: Math.abs(dx) - Math.abs(dy) };
    };

    return {
      get selected() { return index; },
      get held() { return !!hold; },
      get over() { return hold ? hold.over : index; },
      layout: function (next) {
        at = next; weight = tabWeigh(at.w, at.h);
        if (!hold) travel(index, centre(index), TAB_BAR.settle);
      },
      rest: function (i) {
        index = i; travel(i, centre(i), TAB_BAR.settle);
        x.x = goal; w.x = wide; x.v = w.v = 0;
      },
      press: function (p) {
        var i = tabAt(p.x);
        if (i < 0 || at.slots[i].off) return false;
        arriving = lowering = false;
        hold = { index: i, from: p, over: i, dragged: false };
        pullTo(p);
        travel(i, centre(i), TAB_BAR.settle);
        raised = true; raisedFor = 0;
        return true;
      },
      move: function (p) {
        if (!hold) return;
        var way = p.x - hold.from.x;
        var next = tabAt(p.x);
        hold.over = next >= 0 ? next : nearest(p.x);
        pullTo(p);
        if (way === 0 && !hold.dragged) return;
        hold.dragged = true;
        var slot = at.slots[hold.over];
        var half = (slot ? slot.w : wide) / 2;
        travel(hold.over, clamp(centre(hold.index) + way, half, Math.max(half, at.w - half)), TAB_BAR.follow);
      },
      release: function (choose) {
        if (!hold) return index;
        var over = hold.over;
        hold = null;
        to = { grow: 1, x: 0, y: 0, strain: 0 };
        if (choose && at.slots[over] && !at.slots[over].off) index = over;
        travel(index, centre(index), TAB_BAR.settle);
        arriving = Math.abs(x.x - goal) >= TAB_BAR.near;
        lowering = !arriving;
        return index;
      },
      select: function (i) {
        if (hold || i === index) return;
        index = i;
        travel(i, centre(i), TAB_BAR.settle);
      },
      step: function (dt) {
        var a = tabStep(x, goal, how, dt);
        var b = tabStep(w, wide, TAB_BAR.size, dt);
        if (arriving && Math.abs(x.x - goal) < TAB_BAR.near) { arriving = false; lowering = true; }
        raisedFor += dt;
        if (lowering && raisedFor >= TAB_BAR.hang) raised = lowering = false;
        var c = tabStep(lift, raised ? 1 : 0, TAB_BAR.rise, dt, TAB_BAR.lift);
        var d = tabStep(clear, raised ? 1 : 0, raised ? TAB_BAR.rise : TAB_BAR.fade, dt, 2);
        var by = hold ? weight.hold : weight.release;
        var e = tabStep(grow, to.grow, by, dt, at.w);
        var f = tabStep(pullX, to.x, by, dt);
        var g = tabStep(pullY, to.y, by, dt);
        var h = tabStep(strain, to.strain, by, dt, at.w);
        var sx = Math.max(0.01, grow.x + strain.x);
        var sy = Math.max(0.01, grow.x - strain.x);
        // (On until the lens has its own shape back: let go of sooner, it would snap to it.)
        if (raised || c || d || bending) bending = flex.step(dt, at.w / 2 + pullX.x * sx + (x.x - at.w / 2) * sx, wide + (raised ? TAB_BAR.lift : 0), at.h - 8 + (raised ? TAB_BAR.lift : 0));
        else flex.reset();
        return {
          bar: { x: pullX.x * sx, y: pullY.x * sy, sx: sx, sy: sy },
          lens: { x: x.x + flex.drift.x * flex.width.x, w: (w.x + TAB_BAR.lift * lift.x) * flex.width.x, grow: TAB_BAR.lift * lift.x, sy: flex.height.x },
          up: clamp(clear.x),
          size: lift.x,
          moving: a || b || c || d || e || f || g || h || bending || arriving || lowering || !!hold
        };
      }
    };
  }

  // ── the labels picture (glass-lens.tsx paintOptions / drawSvg, ported) ──────────────────
  var tabSvgCache = new WeakMap();
  function tabDrawSvg(ctx, el, color, x, y, w, h, redraw) {
    var byColor = tabSvgCache.get(el);
    if (!byColor) tabSvgCache.set(el, (byColor = new Map()));
    var img = byColor.get(color);
    if (!img) {
      var clone = el.cloneNode(true);
      clone.removeAttribute('class');
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(w));
      clone.setAttribute('height', String(h));
      clone.style.color = color;
      img = new Image();
      img.onload = redraw;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
      byColor.set(color, img);
    }
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h);
  }
  function tabVisibleColor(c) { return !!c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c); }
  /** Paints `root` into `back` (beneath the lens) and its words & icons into `front` in the selected colour. */
  function paintTabOptions(back, front, root, selectedColor, through, redraw) {
    var o = root.getBoundingClientRect();
    var range = doc.createRange();
    var cased = function (raw, how) {
      if (how !== 'uppercase' && how !== 'lowercase') return raw;
      var lang;
      try { lang = Intl.getCanonicalLocales(doc.documentElement.lang)[0]; } catch (e) {}
      return how === 'uppercase' ? raw.toLocaleUpperCase(lang) : raw.toLocaleLowerCase(lang);
    };
    var walk = function (el) {
      if (el instanceof HTMLCanvasElement || el.hasAttribute('data-glass-highlight')) return;
      var st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return;
      var r = el.getBoundingClientRect();
      var x = r.left - o.left;
      var y = r.top - o.top;
      if (el instanceof SVGSVGElement) {
        if (r.width < 1 || r.height < 1) return;
        if (back) tabDrawSvg(back, el, through(st.color), x, y, r.width, r.height, redraw);
        if (front) tabDrawSvg(front, el, selectedColor, x, y, r.width, r.height, redraw);
        return;
      }
      if (back && st.display !== 'contents' && r.width > 1 && r.height > 1) {
        var fill = st.backgroundColor;
        var bw = st.borderTopStyle === 'none' ? 0 : parseFloat(st.borderTopWidth) || 0;
        var line = bw > 0 ? st.borderTopColor : '';
        var radius = tabVisibleColor(fill) || tabVisibleColor(line) ? Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.width / 2, r.height / 2) : 0;
        if (tabVisibleColor(fill)) {
          back.beginPath(); back.roundRect(x, y, r.width, r.height, radius);
          back.fillStyle = fill; back.fill();
        }
        if (tabVisibleColor(line)) {
          back.beginPath(); back.roundRect(x + bw / 2, y + bw / 2, r.width - bw, r.height - bw, Math.max(0, radius - bw / 2));
          back.lineWidth = bw; back.strokeStyle = line; back.stroke();
        }
      }
      for (var i = 0; i < el.childNodes.length; i++) {
        var n = el.childNodes[i];
        if (n.nodeType === 1) walk(n);
        else if (n.nodeType === 3 && n.textContent && n.textContent.trim()) {
          range.selectNodeContents(n);
          var m = range.getBoundingClientRect();
          if (m.width < 1) continue;
          var text = cased(n.textContent.trim(), st.textTransform);
          var list = [back, front];
          for (var k = 0; k < list.length; k++) {
            var c2 = list[k];
            if (!c2) continue;
            c2.font = st.fontStyle + ' ' + st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily;
            try { c2.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing; } catch (e) {}
            c2.textAlign = 'left';
            c2.textBaseline = 'alphabetic';
            var mt = c2.measureText(text);
            var asc = mt.fontBoundingBoxAscent || parseFloat(st.fontSize) * 0.8;
            var desc = mt.fontBoundingBoxDescent || parseFloat(st.fontSize) * 0.2;
            c2.fillStyle = c2 === back ? through(st.color) : selectedColor;
            c2.fillText(text, m.left - o.left, m.top - o.top + (m.height - asc - desc) / 2 + asc);
          }
        }
      }
    };
    walk(root);
  }

  // ── the tab list helpers (shared with the CSS fallback) ─────────────────────────────────
  var tb = null;            // the attached GlassTabBar
  var tbLensFrames = 0;
  var tbCounters = { pageTakes: 0, labelTakes: 0 };

  function tabBarEls(host) { return [].slice.call(host.querySelectorAll('.tab')); }
  /** The chosen slot: the bar tab with aria-selected, else 더보기 while a hidden tab is active or the menu is open. */
  function tabBarChosen(host) {
    var els = tabBarEls(host), i;
    var more = doc.getElementById('tabMore');
    // While the 더보기 popover is open the selection rests on its button.
    if (more && more.getAttribute('aria-expanded') === 'true') {
      i = els.indexOf(more);
      if (i >= 0) return i;
    }
    for (i = 0; i < els.length; i++) {
      if (els[i].getAttribute('role') === 'tab' && els[i].getAttribute('aria-selected') === 'true') return i;
    }
    // A hidden tab (예약·쇼핑·맛집·체크리스트·현지 TIP) is active: its place is 더보기.
    if (more && more.classList.contains('active')) {
      i = els.indexOf(more);
      if (i >= 0) return i;
    }
    return 0;
  }
  /** The resting highlight pill under slot `i` (px, from the bar's own layout — no WebGL needed). */
  function tabBarPlace(host, pill, i) {
    var els = tabBarEls(host);
    var el = els[i] || els[0];
    if (!el) return;
    pill.style.left = (el.offsetLeft - TAB_PILL_OVER) + 'px';
    pill.style.right = 'auto';
    pill.style.top = TAB_PILL_OVER + 'px';
    pill.style.bottom = 'auto';
    pill.style.width = (el.offsetWidth + 2 * TAB_PILL_OVER) + 'px';
    pill.style.height = (host.offsetHeight - 2 * TAB_PILL_OVER) + 'px';
    pill.style.opacity = '1';
  }
  /** Called by the page whenever the chosen tab changes (showTab / moreMenu) and on resize. */
  function tabBarSync() {
    var host = doc.querySelector('.tabs');
    var pill = host ? host.querySelector('.tab-glass-pill') : null;
    if (!host || !pill) return;
    var i = tabBarChosen(host);
    if (tb) tb.sync(i);
    else tabBarPlace(host, pill, i);
  }

  /** glass-layer.tsx `stretchGlass`: tell the bar's glass that its host is stretched, so it undoes it on its canvas. */
  function tabStretchBar(inst, sx, sy, most) {
    if (!inst || !inst.state) return;
    var st = inst.state;
    if (st.stretchRoom !== most) { st.stretchRoom = most; inst.view.dirty = true; }
    st.pull = { sx: sx, sy: sy };
    inst.view.repaint = true;
    if (engine) engine.wake();
  }

  function attachTabBar(eng) {
    if (tb || !eng) return tb;
    var host = doc.querySelector('.tabs');
    var pill = host ? host.querySelector('.tab-glass-pill') : null;
    if (!host || !pill) return null;
    var barInst = mountHost(host, TAB_BAR_SPEC);
    if (!barInst) return null;
    instances.push(barInst);

    var canvas = doc.createElement('canvas');
    canvas.className = 'lg-tab-lens';
    canvas.setAttribute('data-lg-canvas', 'tablens');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:30;max-width:none;pointer-events:none;opacity:0;display:block';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    if (!ctx) {
      try { barInst.destroy(); } catch (e) {}
      instances.pop();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      return null;
    }

    tbCounters = { pageTakes: 0, labelTakes: 0 };
    var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    var measure = function () {
      var els = tabBarEls(host);
      return {
        w: host.offsetWidth, h: host.offsetHeight,
        slots: els.map(function (el) { return { x: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth + 2 * TAB_PILL_OVER, off: el.matches(':disabled, [aria-disabled="true"]') }; })
      };
    };
    var chosen = function () { return tabBarChosen(host); };
    var size = measure();
    var motion = createTabBarMotion(size, Math.max(0, chosen()));
    var now = null, stopDriving = null, lost = false;

    // What the lens shows: the page behind the bar and the tabs, each pictured once a press.
    var page = { canvas: doc.createElement('canvas'), stale: true };
    var pageSig = '';
    var labels = { canvas: doc.createElement('canvas'), stale: true, shown: false };
    var surface = [1, 1, 1];
    var pillColor = '';
    var dprNow = function () { return Math.min(window.devicePixelRatio || 1, 2); };
    var fit = function (c, w, h) {
      var dpr = dprNow();
      c.width = Math.max(1, Math.round(w * dpr));
      c.height = Math.max(1, Math.round(h * dpr));
      var x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      return x;
    };
    /** Where the bar rests in the window, its pull left out. */
    var restAt = function () {
      var r = host.getBoundingClientRect();
      return { left: r.left + r.width / 2 - (now ? now.bar.x : 0) - size.w / 2, top: r.top + r.height / 2 - (now ? now.bar.y : 0) - size.h / 2 };
    };
    var takePage = function () {
      page.stale = false;
      pageSig = sigOf(host);
      tbCounters.pageTakes++;
      var s = eng.resolveColor(LG.surfaceColorOf(host.parentElement));
      surface = [s[0], s[1], s[2]];
      var x = TAB_PAD.x + TAB_ROOM;
      var y = TAB_PAD.bottom + TAB_ROOM;
      var at = restAt();
      var pc = fit(page.canvas, size.w + 2 * x, size.h + 2 * y);
      pc.fillStyle = LG.rgbCss(surface);
      pc.fillRect(0, 0, size.w + 2 * x, size.h + 2 * y);
      var pbox = { left: at.left - x, top: at.top - y, right: at.left + size.w + x, bottom: at.top + size.h + y };
      var popts = {
        origin: { left: at.left - x, top: at.top - y },
        region: pbox,
        skip: function (el) { return el === host || el.hasAttribute('data-glass-skip') || (el.hasAttribute('data-lg-canvas') && host.contains(el)) || cutBlur(el, pbox); },
        onStale: function () { page.stale = true; again(); }
      };
      LG.drawDom(pc, doc.body, popts);
      paintFixedRoots(pc, popts);
    };
    var takeLabels = function () {
      labels.stale = labels.shown = false;
      tbCounters.labelTakes++;
      var st = getComputedStyle(pill);
      var accent = st.color;
      pillColor = st.backgroundColor;
      var lc = fit(labels.canvas, size.w, size.h);
      // The tabs are read as they are laid out, not as the bar is stretched on this frame.
      var translate = host.style.translate, scale = host.style.scale;
      host.style.translate = host.style.scale = '';
      paintTabOptions(lc, null, host, accent, function () { return accent; }, function () { labels.stale = true; again(); });
      host.style.translate = translate;
      host.style.scale = scale;
    };
    var again = function () {
      if (!tb) return;
      tb.view.repaint = true;
      if (tb.engine) tb.engine.wake();
    };

    var clearPill = function () {
      var names = ['left', 'right', 'top', 'bottom', 'width', 'height', 'opacity'];
      for (var i = 0; i < names.length; i++) pill.style.removeProperty(names[i]);
    };
    var placeResting = function (i) {
      var sl = size.slots[i] || size.slots[0];
      if (!sl) return;
      var h = size.h - 2 * TAB_PILL_OVER;
      pill.style.left = (sl.x - sl.w / 2).toFixed(2) + 'px';
      pill.style.right = 'auto';
      pill.style.top = TAB_PILL_OVER + 'px';
      pill.style.bottom = 'auto';
      pill.style.width = sl.w.toFixed(2) + 'px';
      pill.style.height = h.toFixed(2) + 'px';
      pill.style.opacity = '1';
    };
    var pillHeight = function (f) { return (size.h - 2 * TAB_PILL_OVER + f.lens.grow) * f.lens.sy; };

    var stop = function () {
      if (stopDriving) { try { stopDriving(); } catch (e) {} stopDriving = null; }
      now = null;
      clearPill();
      host.style.translate = host.style.scale = '';
      delete host.dataset.glassMoving;
      canvas.style.opacity = '0';
      tabStretchBar(barInst, 1, 1, TAB_STRETCH);
      placeResting(motion.selected);
      if (tb) { tb.view.dirty = true; if (tb.engine) tb.engine.wake(); }
    };
    /** One frame of the motion, before any glass is measured or drawn. (engine.drive) */
    var stepMotion = function (dt) {
      var f = motion.step(dt);
      if (!f.moving) { stop(); return false; }
      now = f;
      var bar = f.bar, lens = f.lens, up = f.up;
      host.style.translate = bar.x.toFixed(3) + 'px ' + bar.y.toFixed(3) + 'px';
      host.style.scale = bar.sx.toFixed(5) + ' ' + bar.sy.toFixed(5);
      tabStretchBar(barInst, bar.sx, bar.sy, TAB_STRETCH);
      var h = pillHeight(f);
      pill.style.left = (lens.x - lens.w / 2).toFixed(2) + 'px';
      pill.style.right = 'auto';
      pill.style.top = ((size.h - h) / 2).toFixed(2) + 'px';
      pill.style.bottom = 'auto';
      pill.style.width = lens.w.toFixed(2) + 'px';
      pill.style.height = h.toFixed(2) + 'px';
      pill.style.opacity = (1 - up).toFixed(3);
      canvas.style.opacity = Math.min(1, up / TAB_COVERS).toFixed(3);
      if (up >= TAB_COVERS) host.dataset.glassMoving = ''; else delete host.dataset.glassMoving;
      return true;
    };
    var run = function () {
      if (!stopDriving) stopDriving = eng.drive(stepMotion);
      eng.wake();
    };

    var view = {
      canvas: canvas, ctx: ctx, dirty: false, visible: true,
      step: function (dt, still) {
        if (still && now) {
          motion.release(false);
          motion.rest(Math.max(0, chosen()));
          stop();
        }
        return !!now;
      },
      lens: function () {
        var f = now;
        if (!f || f.up < 0.002) return null;
        var bar = f.bar, lens = f.lens, up = f.up;
        var h = pillHeight(f);
        // Shaded as GlassLens is when open: designed for a lens 120 units tall over an option of 80.
        var unit = (size.h - 2 * TAB_PILL_OVER) / 80;
        var width = size.w + 2 * TAB_PAD.x;
        var height = size.h + TAB_PAD.top + TAB_PAD.bottom;
        var at = restAt();
        return {
          left: -TAB_PAD.x, top: -TAB_PAD.top, width: width, height: height, unit: unit,
          cx: TAB_PAD.x + lens.x, cy: TAB_PAD.top + size.h / 2,
          hx: lens.w / 2, hy: h / 2,
          radius: 999,
          bodyX: 0,
          face: undefined,
          bevel: 62 * TAB_SHADE,
          shadow: 0.12,
          shadowSoftness: 34 * TAB_SHADE,
          shadowOffset: 22 * TAB_SHADE,
          border: barInst.state.border ? barInst.state.border.color : undefined,
          borderAlpha: barInst.state.border ? barInst.state.border.alpha : undefined,
          borderWidth: barInst.state.border ? barInst.state.border.width : undefined,
          cursorLight: true,
          pointerLight: true,
          strength: Math.max(up, 1e-4),
          color: surface,
          surface: surface,
          edgeClear: 0,
          refraction: {
            paint: function (back, front, kept) {
              if (page.stale) takePage();
              if (labels.stale) takeLabels();
              back.translate(TAB_PAD.x, TAB_PAD.top);
              var w = size.w, tall = size.h;
              // The page and the bar's glass are not stretched with the host: undone here, as on the bar's own canvas.
              back.save();
              back.translate(w / 2, tall / 2);
              back.scale(1 / bar.sx, 1 / bar.sy);
              back.translate(-w / 2, -tall / 2);
              back.drawImage(page.canvas, -bar.x - TAB_PAD.x - TAB_ROOM, -bar.y - TAB_PAD.bottom - TAB_ROOM, w + 2 * (TAB_PAD.x + TAB_ROOM), tall + 2 * (TAB_PAD.bottom + TAB_ROOM));
              var glass = host.querySelector(':scope > canvas.lg-canvas');
              if (glass && glass !== canvas && glass.width > 1) {
                var gg = LG.settled(glass);
                var gx = parseFloat(glass.style.left) || 0, gy = parseFloat(glass.style.top) || 0;
                var gw = parseFloat(glass.style.width) || 0, gh = parseFloat(glass.style.height) || 0;
                back.drawImage(gg, gx, gy, gw, gh);
                /* v17: when the lens lifts it grows taller than the bar, and its rim bends whatever is just
                   outside that edge. Upstream that is the raw page (a black strip over a dark photo). Continue
                   the bar's own glass past its top and bottom edges inside the lens's pad instead, so the rim
                   bends the bar's material — a clean edge on every screen. */
                var ratio = gw > 1 && glass.width > 1 ? glass.width / gw : 2;
                if (gw > 1 && gh > 1 && glass.height > 2) {
                  var srcX = Math.max(0, Math.round(-gx * ratio));
                  var srcW = Math.min(Math.max(1, Math.round(w * ratio)), glass.width - srcX);
                  var rowH = Math.max(1, Math.min(4, Math.round(1.5 * ratio)));
                  if (srcW > 0) {
                    var syT = Math.min(glass.height - rowH, Math.max(0, Math.round((2 - gy) * ratio)));
                    back.drawImage(gg, srcX, syT, srcW, rowH, 0, -TAB_PAD.top, w, TAB_PAD.top);
                    var syB = Math.min(glass.height - rowH, Math.max(0, Math.round((tall - 3.5 - gy) * ratio)));
                    back.drawImage(gg, srcX, syB, srcW, rowH, 0, tall, w, TAB_PAD.bottom);
                  }
                }
              }
              back.restore();
              if (up < 1) {
                back.globalAlpha = 1 - up;
                back.fillStyle = pillColor;
                back.beginPath();
                back.roundRect(lens.x - lens.w / 2, (tall - h) / 2, lens.w, h, Math.min(lens.w, h) / 2);
                back.fill();
                back.globalAlpha = 1;
              }
              // The labels are bent by themselves: the lens magnifies them, and not the bar.
              if (kept && labels.shown) return 'back';
              labels.shown = true;
              front.translate(TAB_PAD.x, TAB_PAD.top);
              front.drawImage(labels.canvas, 0, 0, w, tall);
            },
            refract: 0,
            magnify: 0,
            dispersion: 0,
            // v18: clear lens — `face: undefined` + refraction.tab: it bends the page, the bar's own
            // clear glass and the labels around its capsule; no frosted tabFace.
            tab: { lift: Math.max(up, 1e-4), size: f.size, zoom: 1 + TAB_BAR.magnify * f.size, dark: barInst.state.tone === 'dark' },
            blurCenter: 0,
            blurEdge: 0,
            frost: 0
          },
          // What the lens's rim mirrors: the page around the bar.
          reflection: {
            height: size.h,
            paint: function (around, reach) {
              var a = restAt();
              var rbox = { left: a.left - TAB_PAD.x, top: a.top - TAB_PAD.top, width: width, height: height };
              var rv = { left: rbox.left, top: rbox.top, right: rbox.left + width, bottom: rbox.top + height };
              var rskip = function (el) { return el === canvas || el === host || host.contains(el) || el.hasAttribute('data-glass-skip') || cutBlur(el, rv); };
              LG.drawAround(around, doc.body, rbox, reach, { skip: rskip, onStale: again });
              paintFixedRootsAround(around, rbox, reach, rskip, again);
            }
          },
          screenX: at.left + bar.x + size.w / 2 + (lens.x - size.w / 2) * bar.sx,
          screenY: at.top + bar.y + size.h / 2
        };
      },
      drawn: function () { tbLensFrames++; },
      lost: function () {
        lost = true;
        motion.release(false);
        stop();
      }
    };

    // ── the controller ───────────────────────────────────────────────────────────────────
    var t = {
      engine: eng, host: host, pill: pill, canvas: canvas, view: view, motion: motion,
      get size() { return size; }, get now() { return now; }, get stopDriving() { return stopDriving; },
      lensFrames: function () { return tbLensFrames; },
      pillHeight: pillHeight,
      /** The page behind the bar changed (layout, transition, new content): the lens takes its picture again. */
      invalidate: function () { page.stale = true; again(); },
      /** v18: the bar's tone flipped (dark cover ↔ light card): the lens labels (drawn in the accent
          colour) and the page picture must be taken again. */
      onTone: function () { labels.stale = true; page.stale = true; again(); },
      /** While a transition runs: what is behind the bar changed → take the lens's picture again. */
      checkBehind: function () { var s = sigOf(host); if (s !== pageSig && now) { pageSig = s; page.stale = true; again(); } }
    };

    var selectRef = function (i) {
      if (i < 0 || motion.held || i === motion.selected) return;
      if (lost || reduced.matches || !view.visible) { motion.rest(i); if (now) stop(); return; }
      if (!now) {
        // Still until now: the bar may have changed size since it last moved.
        size = measure();
        motion.layout(size);
        motion.rest(motion.selected);
      }
      labels.stale = true;
      motion.select(i);
      run();
    };
    t.sync = function (i) {
      if (lost) { tabBarPlace(host, pill, i); return; }
      if (host.offsetWidth !== size.w || host.offsetHeight !== size.h) { size = measure(); motion.layout(size); }
      if (reduced.matches) { motion.rest(i); if (now) stop(); placeResting(motion.selected); return; }
      selectRef(i);
      if (!now) placeResting(motion.selected);
    };

    // Press, drag, release. The pointer is not captured: the bar listens on the window for the one that holds it.
    var finger = -1;
    var rest = { left: 0, top: 0 };
    /** When a press of ours last chose: the click the browser makes of it is not a second choice. */
    var letGoAt = -Infinity;
    var local = function (e) { return { x: e.clientX - rest.left, y: e.clientY - rest.top }; };
    var onMove = function (e) {
      if (e.pointerId !== finger) return;
      motion.move(local(e));
      run();
    };
    var letGo = function () {
      finger = -1;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    /* The click the browser makes of the gesture that just ended is never a second choice — even when the
       finger was let go outside the bar (past an end), where that click would land on the page below. */
    var swallowClick = function (ev) {
      if (ev.isTrusted && performance.now() - letGoAt <= 500) { ev.preventDefault(); ev.stopPropagation(); }
    };
    var onUp = function (e) {
      if (e.pointerId !== finger) return;
      letGo();
      var chose = e.type === 'pointerup';
      var i = motion.release(chose);
      run();
      if (!chose) return;
      var tab = tabBarEls(host)[i];
      if (!tab) return;
      if (i !== chosen()) {
        letGoAt = performance.now();
        tab.click();
        window.addEventListener('click', swallowClick, { capture: true, once: true });
        // A choice its owner turned down: the selection goes back.
        requestAnimationFrame(function () { selectRef(Math.max(0, chosen())); });
      } else if (tab.id === 'tabMore') {
        /* The 더보기 button toggles its popover: even when its slot is already the chosen one
           (menu open, or a hidden tab active) its own click must go through. */
        letGoAt = -Infinity;
      } else {
        letGoAt = performance.now();
        window.addEventListener('click', swallowClick, { capture: true, once: true });
      }
    };
    var onDown = function (e) {
      // The tab is focused as the finger lifts, before the browser knows it was a finger: the ring is for the keyboard.
      host.dataset.glassPointed = '';
      if (e.button !== 0 || finger !== -1 || lost || reduced.matches || !view.visible) return;
      if (!now) {
        size = measure();
        motion.layout(size);
        motion.rest(Math.max(0, chosen()));
      }
      rest = restAt();
      page.stale = labels.stale = true;
      if (!motion.press(local(e))) return;
      finger = e.pointerId;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      run();
    };
    var onClick = function (e) {
      if (!e.isTrusted || e.detail === 0 || performance.now() - letGoAt > 500) return;
      e.preventDefault();
      e.stopPropagation();
    };
    var onKeyDownAny = function () { delete host.dataset.glassPointed; };
    var onDragStart = function (e) { if (finger !== -1) e.preventDefault(); };
    var onScroll = function () { if (!now) return; page.stale = true; again(); };
    // Arrow keys slide the selection without lifting the lens (UI SDK Tabs keyboard behaviour).
    var onKey = function (e) {
      var k = e.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
      var els = tabBarEls(host), real = [], i;
      for (i = 0; i < els.length; i++) if (els[i].getAttribute('role') === 'tab') real.push(els[i]);
      if (!real.length) return;
      var cur = real.indexOf(doc.activeElement);
      if (cur < 0) cur = Math.min(real.length - 1, Math.max(0, chosen()));
      var next = cur;
      if (k === 'ArrowRight') next = (cur + 1) % real.length;
      else if (k === 'ArrowLeft') next = (cur - 1 + real.length) % real.length;
      else if (k === 'Home') next = 0;
      else next = real.length - 1;
      e.preventDefault();
      if (real[next] === doc.activeElement) return;
      real[next].focus();
      if (real[next].getAttribute('aria-selected') !== 'true') real[next].click();
    };

    host.addEventListener('pointerdown', onDown);
    // On the window: Tab is pressed before the bar has the focus.
    window.addEventListener('keydown', onKeyDownAny, { capture: true });
    host.addEventListener('click', onClick, { capture: true });
    host.addEventListener('dragstart', onDragStart);
    host.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    var io = new IntersectionObserver(function (entries) {
      var e = entries[entries.length - 1];
      view.visible = !e || e.isIntersecting;
    });
    io.observe(host);
    var ro = new ResizeObserver(function () {
      if (host.offsetWidth === size.w && host.offsetHeight === size.h) return;
      size = measure();
      motion.layout(size);
      page.stale = labels.stale = true;
      if (!now) { motion.rest(motion.selected); placeResting(motion.selected); }
    });
    ro.observe(host);

    eng.add(view);
    // (At rest the lens is not drawn, and says so itself: a press on another tab may come at any time.)
    eng.prepare(['tab', 'lit']);
    tabStretchBar(barInst, 1, 1, TAB_STRETCH);

    t.onDown = onDown; t.onClick = onClick; t.onDragStart = onDragStart; t.onKey = onKey;
    t.onKeyDownAny = onKeyDownAny; t.onScroll = onScroll; t.letGo = letGo; t.io = io; t.ro = ro;
    tb = t;
    placeResting(motion.selected);
    return t;
  }

  function detachTabBar() {
    if (!tb) return;
    var t = tb;
    tb = null;
    try { t.letGo(); } catch (e) {}
    if (t.now) {
      // stop the motion loop and put the bar back where it rests
      t.host.style.translate = '';
      t.host.style.scale = '';
      delete t.host.dataset.glassMoving;
      if (t.canvas.parentNode) t.canvas.style.opacity = '0';
    }
    try { t.engine.remove(t.view); } catch (e) {}
    try { t.ro.disconnect(); } catch (e) {}
    try { t.io.disconnect(); } catch (e) {}
    t.host.removeEventListener('pointerdown', t.onDown);
    window.removeEventListener('keydown', t.onKeyDownAny, true);
    t.host.removeEventListener('click', t.onClick, true);
    t.host.removeEventListener('dragstart', t.onDragStart);
    t.host.removeEventListener('keydown', t.onKey);
    window.removeEventListener('scroll', t.onScroll, true);
    delete t.host.dataset.glassMoving;
    delete t.host.dataset.glassPointed;
    t.host.style.translate = '';
    t.host.style.scale = '';
    if (t.canvas.parentNode) t.canvas.parentNode.removeChild(t.canvas);
  }

  function tabBarStats() {
    if (!tb) return { attached: false, frames: tbLensFrames };
    var f = tb.now;
    var sel = tb.motion.selected;
    var slot = tb.size.slots[sel];
    return {
      attached: true,
      selected: sel, over: tb.motion.over, held: tb.motion.held, moving: !!f,
      size: { w: tb.size.w, h: tb.size.h, slots: tb.size.slots.map(function (s) { return +s.x.toFixed(1); }) },
      lens: {
        frames: tbLensFrames, pageTakes: tbCounters.pageTakes, labelTakes: tbCounters.labelTakes, canvasW: tb.canvas.width, canvasH: tb.canvas.height, opacity: tb.canvas.style.opacity,
        up: f ? +f.up.toFixed(3) : 0,
        x: f ? +f.lens.x.toFixed(2) : null, w: f ? +f.lens.w.toFixed(2) : null, h: f ? +tb.pillHeight(f).toFixed(2) : null,
        grow: f ? +f.lens.grow.toFixed(2) : 0, flexSy: f ? +f.lens.sy.toFixed(3) : 1,
        baseW: slot ? slot.w : null
      },
      bar: f ? { x: +f.bar.x.toFixed(2), y: +f.bar.y.toFixed(2), sx: +f.bar.sx.toFixed(4), sy: +f.bar.sy.toFixed(4) } : null,
      tone: (doc.querySelector('.tabs') || {}).getAttribute ? doc.querySelector('.tabs').getAttribute('data-glass-tone') : null,
      hostTranslate: tb.host.style.translate || '', hostScale: tb.host.style.scale || '',
      pill: { left: tb.pill.style.left || '', width: tb.pill.style.width || '', height: tb.pill.style.height || '', opacity: tb.pill.style.opacity || '' }
    };
  }

  window.GlassTabBar = {
    sync: tabBarSync,
    place: tabBarPlace,
    stats: tabBarStats,
    selected: function () { var h = doc.querySelector('.tabs'); return h ? tabBarChosen(h) : -1; }
  };

  window.LiquidGlassMount = {
    refresh: refresh,
    nudge: function (key, ms) { nudge(key, ms); },
    isActive: function () { return mounted; },
    /** v17: force/disable the iOS scroll-time native-glass mode (null = auto by platform). */
    setNativeScroll: function (v) { nativeScrollOverride = v === null || v === undefined ? null : !!v; },
    scrollMode: function () { return { active: lgScroll, auto: wantsNativeScroll(), override: nativeScrollOverride }; },
    busy: function () { return !!trackRaf; },
    pending: function () { return instances.filter(function (i) { return i.view.visible && !i.state.ready && i.host.offsetWidth >= 2; }).length; },
    tabBar: function () { return tabBarSync; },
    stats: function () {
      return {
        mode: mounted ? 'webgl2' : (canRun() ? 'fallback' : 'reduced'),
        webgl2: !!LG.getGlassEngine(),
        scrolls: scrolls,
        lgScroll: lgScroll,
        nativeScroll: wantsNativeScroll(),
        lost: lostCount,
        resurrects: resurrects,
        count: instances.length,
        tabbar: tabBarStats(),
        instances: instances.map(function (i) {
          return {
            key: i.spec.key, host: i.host.tagName + (i.host.id ? '#' + i.host.id : '') + (i.host.className && typeof i.host.className === 'string' ? '.' + i.host.className.split(' ')[0] : ''),
            ready: i.state.ready, visible: i.view.visible, frames: i.state.frames, snaps: i.state.snaps,
            w: i.state.w, h: i.state.h, canvasW: i.view.canvas.width, canvasH: i.view.canvas.height,
            darkGlass: i.state.darkGlass, tone: i.state.tone, tint: getComputedStyle(i.host).getPropertyValue('--glass-tint').trim(),
            cover: +i.state.own.toFixed(3),
            face: i.state.face ? { lift: +i.state.face.lift.toFixed(3), gain: +i.state.face.gain.toFixed(3), curve: +i.state.face.curve.toFixed(3), sat: +i.state.face.saturation.toFixed(3), bezel: i.state.face.bezel, dark: i.state.face.dark, kitLight: i.state.face.kitLight, frost: i.state.face.frost, sigma: i.state.face.shadow.sigma } : null,
            surface: i.state.surface.map(function (v) { return +v.toFixed(3); }), tc: i.state.tc
          };
        })
      };
    }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
