/* liquid-glass-mount.js — v13 (후쿠오카·유후인 PWA)
   The verbatim WebGL2 Liquid Glass engine (vendor/liquid-glass → liquid-glass-engine.js,
   MIT, bilalgursen/liquid-glass @ 2107a389cc0afecacc98e94c3ebb935123eea4d9) draws every
   glass surface on the page. This file is only a thin vanilla-DOM adapter: it gives the
   engine host elements, a GlassLens per host (measured like upstream glass-layer.tsx), and
   a page snapshot (dom-snapshot.ts drawDom) for what lies behind the glass.

   Hosts (webgl is opt-in per host through SPECS):
     • .tabs                top menu bar            hybrid frosted face (forced light: white glass, #03045e ink)
     • .tab-glass-pill      active tab lens         liquid clear lens (#ffffff tint, bend + rim)
     • #tabMoreMenu         더보기 popover           hybrid frosted face
     • .lb-*.lg-clear       lightbox controls       liquid clear glass over the photo
     • #auth-gate .login-card / .ob-card            frosted face over #ade8f4

   Fallback: when WebGL2 is unavailable, the context is lost, or
   `prefers-reduced-transparency: reduce` is on, nothing is mounted and the v12 CSS glass
   stays as it was. A host only switches to the engine glass once its first frame is drawn
   (`data-glass-ready`), and switches back in `lost()`. */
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
  var SPECS = [
    // Top floating menu bar — hybrid frosted face, forced light (white glass, #03045e ink in every theme)
    { key: 'bar', sel: '.tabs', surface: 'hybrid', floating: true, forceTint: '#ffffff', veil: 0.32, amount: 0.5, flash: 0.25, pointerLight: false, swell: false },
    // Active tab pill — the kit's own liquid lens (clear, bent at the rim); bends the page behind the bar
    { key: 'pill', sel: '.tab-glass-pill', surface: 'liquid', forceTint: '#ffffff', pointerLight: false, swell: false, skipAncestor: '.tabs' },
    // 더보기 popover — hybrid frosted face
    { key: 'more', sel: '#tabMoreMenu', surface: 'hybrid', floating: true, forceTint: '#ffffff', veil: 0.32, amount: 0.5, pointerLight: false, swell: false },
    // Lightbox controls (trip + family) — liquid clear glass over the media
    { key: 'clear', sel: '.lb-nav.lg-clear, .lb-btn.lg-clear, .lb-count.lg-clear', surface: 'liquid', button: 'auto', pointerLight: true, swell: true },
    // Login / onboarding cards — frosted face over the ocean-blue gate (#ade8f4)
    { key: 'auth', sel: '#auth-gate .login-card, #auth-gate .ob-card', surface: 'frosted', floating: false, forceTint: '#ffffff', amount: 0.5, squircle: true, pointerLight: true, swell: false }
  ];

  var engine = null;
  var mounted = false;
  var instances = [];         // [{ host, spec, view, state, destroy }]
  var scanTimer = 0, trackRaf = 0, trackUntil = 0, trackKeys = null, resurrectT = 0, scrolls = 0, lostCount = 0, resurrects = 0;

  function dprOf() { return Math.min(window.devicePixelRatio || 1, 2); }
  /** Changes whenever what lies behind the glass may have moved (host rect/size, scroll). */
  function sigOf(host) {
    var r = host.getBoundingClientRect();
    return Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + ',' + Math.round(r.height) + '|' + host.offsetWidth + 'x' + host.offsetHeight + '|' + Math.round(window.scrollX) + ',' + Math.round(window.scrollY);
  }
  /** The WebGL2 context was lost (engine fell back to CSS): rebuild the engine once shortly after. */
  function scheduleResurrect() {
    lostCount++;
    if (resurrectT) return;
    resurrectT = setTimeout(function () {
      resurrectT = 0;
      resurrects++;
      if (!mounted) return;
      unmountAll();
      mountAll();
    }, 350);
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

    var state = {
      w: 0, h: 0, corner: null, corners: null, surface: [1, 1, 1], tc: [1, 1, 1], darkGlass: false,
      padX: 0, padTop: 0, padBottom: 0, unit: 1, face: null, own: 0.6,
      page: { canvas: doc.createElement('canvas'), ctx: null, key: '', sig: '', fill: '', notes: [], stale: true, valid: false },
      ready: false, frames: 0, snaps: 0
    };
    var skipRootOf = function () { return spec.skipAncestor ? host.closest(spec.skipAncestor) : null; };
    var skipFn = function (el) { return el === host || el === skipRootOf() || el.hasAttribute('data-glass-skip') || el.hasAttribute('data-lg-canvas'); };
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
      // clear-glass branch of upstream GlassLayer (every host here is material="clear")
      var custom = (st.getPropertyValue('--glass-tint') || '').trim();
      var lum = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
      var t = custom ? engine.resolveColor(custom) : null;
      var tc = t ? [t[0], t[1], t[2]] : (lum > 0.5 ? [1, 1, 1] : [0, 0, 0]);
      state.tc = tc;
      state.darkGlass = !((0.2126 * tc[0] + 0.7152 * tc[1] + 0.0722 * tc[2]) > 0.5);
      state.own = clamp(0.6);
      state.face = spec.surface === 'liquid' ? null : faceOf(spec.surface, w, h, state.darkGlass, !!spec.floating, spec.amount === undefined ? 0.5 : spec.amount);
      if (state.face && spec.squircle) state.face.squircle = true;
      /* GlassFace.tint (upstream API): a white veil over the frosted face so the forced-light bar and
         popover keep black ink at 7:1+ even over a dark photo in dark mode. */
      if (state.face && spec.veil) state.face.tint = { color: [1, 1, 1], alpha: spec.veil };
      // room around the glass in its canvas (GlassLayer: no droplets, no pull/stretch)
      var faceRoom = state.face ? Math.ceil(2.5 * Math.max(FROSTED.frost, state.face.frost == null ? 0 : state.face.frost, state.face.shadow.sigma)) + 2 : 0;
      var padX = Math.max(8, faceRoom, 2);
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
      var box = { left: lx - padX, top: ly - padTop, right: lx + w + padX, bottom: ly + h + padTop + padBottom };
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
        LG.drawDom(pc, doc.body, { origin: { left: box.left, top: box.top }, region: box, skip: skipFn, onStale: onStale });
        same = LG.isSame();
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
        var bevel = state.corner === null ? LG.DESIGN_HEIGHT * 0.42 : Math.min(LG.DESIGN_HEIGHT * 0.42, (radius / unit) * 1.2);
        var rect = host.getBoundingClientRect();
        if (face && face.kitLight !== undefined) face.kitLight = state.own;
        var padX = state.padX, padTop = state.padTop, padBottom = state.padBottom;
        return {
          left: -padX - host.clientLeft,
          top: -padTop - host.clientTop,
          width: w + 2 * padX,
          height: h + padTop + padBottom,
          unit: unit,
          cx: padX + w / 2,
          cy: padTop + h / 2,
          hx: w / 2,
          hy: h / 2,
          radius: radius,
          corners: state.corners || undefined,
          bodyX: 0,
          bevel: bevel,
          band: state.corner === null ? undefined : bevel * 0.35,
          face: face || undefined,
          shadow: 0.12 * lerp(0.55, 1, 0),
          shadowSoftness: 34 * lerp(0.6, 1, 0),
          shadowOffset: 22 * lerp(0.5, 1, 0),
          strength: 1,
          color: state.tc,
          surface: state.surface,
          edgeClear: 0.2,
          cursorLight: true,
          pointerLight: spec.pointerLight !== false,
          reflection: {
            height: sh,
            paint: function (around, reach) {
              var r = host.getBoundingClientRect();
              var box = { left: r.left + (r.width - w) / 2 - padX, top: r.top + (r.height - h) / 2 - padTop, width: w + 2 * padX, height: h + padTop + padBottom };
              LG.drawAround(around, doc.body, box, reach, { skip: skipFn, onStale: onStale });
            }
          },
          refraction: {
            front: false,
            paint: paintBackdrop,
            refract: 44,
            magnify: 0,
            dispersion: 0.12,
            blurCenter: 0.35,
            blurEdge: 2.2,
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
        if (state.ready) return;
        state.ready = true;
        host.setAttribute('data-glass-ready', '');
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
  }

  function unmountAll() {
    mounted = false;
    for (var i = 0; i < instances.length; i++) { try { instances[i].destroy(); } catch (e) {} }
    instances = [];
  }

  function scan() {
    if (!mounted || !engine) return;
    for (var s = 0; s < SPECS.length; s++) {
      var spec = SPECS[s];
      var nodes;
      try { nodes = doc.querySelectorAll(spec.sel); } catch (e) { continue; }
      for (var i = 0; i < nodes.length; i++) {
        var host = nodes[i];
        var found = false;
        for (var j = 0; j < instances.length; j++) if (instances[j].host === host) { found = true; break; }
        if (found) continue;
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
    if (!mounted) { mountAll(); return; }
    scan();
    for (var i = 0; i < instances.length; i++) { instances[i].state.page.stale = true; instances[i].view.dirty = true; }
    if (engine) engine.wake();
  }

  function nudge(key, ms) {
    if (!mounted || !engine) return;
    var keys = key && key !== 'all' ? String(key).split(',') : null;
    trackUntil = Math.max(trackUntil, performance.now() + (ms || 400));
    if (!trackRaf) trackRaf = requestAnimationFrame(trackTick);
    if (trackKeys === null) trackKeys = keys;
    else if (keys) trackKeys = trackKeys.concat(keys);
  }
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
      engine.wake();
      return;
    }
    for (var i = 0; i < instances.length; i++) {
      var inst = instances[i];
      if (!inst.view.visible) continue;
      if (trackKeys && trackKeys.indexOf(inst.spec.key) < 0) continue;
      var sig = sigOf(inst.host);
      if (sig === inst.state.page.sig && inst.state.page.valid) continue;
      inst.state.page.stale = true;
      inst.view.repaint = true;
    }
    engine.wake();
    trackRaf = requestAnimationFrame(trackTick);
  }

  // ── global listeners ────────────────────────────────────────────────────────────────────
  var scrollSettle = 0;
  function onScroll() {
    if (!mounted || !engine) return;
    scrolls++;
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
  function watchDom() {
    if (obs || typeof MutationObserver === 'undefined') return;
    obs = new MutationObserver(function () {
      /* throttle (not debounce): a busy board keeps mutating, and the scan still runs within ~80ms */
      if (scanTimer) return;
      scanTimer = setTimeout(function () {
        scanTimer = 0;
        if (mounted) { scan(); if (engine) engine.wake(); }
      }, 80);
    });
    try { obs.observe(doc.body, { childList: true, subtree: true }); } catch (e) {}
  }

  function init() {
    if (!canRun()) return;
    mountAll();
    if (mounted) watchDom();
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', function () { refresh(); nudge('all', 320); }, { passive: true });
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) refresh(); });
    if (doc.fonts && doc.fonts.ready) { try { doc.fonts.ready.then(function () { refresh(); }); } catch (e) {} }
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
      var onMq = function () {
        if (mq.matches) unmountAll();
        else { mounted = false; mountAll(); }
      };
      if (mq.addEventListener) mq.addEventListener('change', onMq);
      else if (mq.addListener) mq.addListener(onMq);
    }
  }

  window.LiquidGlassMount = {
    refresh: refresh,
    nudge: function (key, ms) { nudge(key, ms); },
    isActive: function () { return mounted; },
    busy: function () { return !!trackRaf; },
    pending: function () { return instances.filter(function (i) { return i.view.visible && !i.state.ready && i.host.offsetWidth >= 2; }).length; },
    stats: function () {
      return {
        mode: mounted ? 'webgl2' : (canRun() ? 'fallback' : 'reduced'),
        webgl2: !!LG.getGlassEngine(),
        scrolls: scrolls,
        lost: lostCount,
        resurrects: resurrects,
        count: instances.length,
        instances: instances.map(function (i) {
          return {
            key: i.spec.key, host: i.host.tagName + (i.host.id ? '#' + i.host.id : '') + (i.host.className && typeof i.host.className === 'string' ? '.' + i.host.className.split(' ')[0] : ''),
            ready: i.state.ready, visible: i.view.visible, frames: i.state.frames, snaps: i.state.snaps,
            w: i.state.w, h: i.state.h, canvasW: i.view.canvas.width, canvasH: i.view.canvas.height,
            darkGlass: i.state.darkGlass, tint: getComputedStyle(i.host).getPropertyValue('--glass-tint').trim(),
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
