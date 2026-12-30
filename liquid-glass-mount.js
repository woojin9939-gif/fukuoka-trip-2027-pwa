/* liquid-glass-mount.js — v20 (후쿠오카·유후인 PWA)
   CSS-only glass + the GlassTabBar motion controller.

   v20 (🤍 bright frosted-white glass, completely fixed — Option 1):
     • No WebGL2 canvas is mounted anywhere any more: .tabs (the floating bottom tab bar), the
       #tabMoreMenu popover, lightbox controls, login/onboarding cards and every .lg-btn* button
       all draw the SAME CSS frosted glass — rgba(255,255,255,.90), backdrop-filter
       blur(12px) saturate(1.15), 1px white rim (.95) + rgba(2,62,138,.12) hairline outline and
       a soft 0 10px 26px rgba(3,4,94,.16) shadow (see index.html → v20 block). Resting and
       scrolling are therefore the exact same layer: no WebGL2↔CSS switching, 0 ms jump,
       no refraction jitter, no colour / opacity shifting over any background.
     • vendor/liquid-glass/* and liquid-glass-engine.js are untouched (SHA256SUMS 9/9); the engine
       script is still loaded only for its spring math (LiquidGlass.stepSpring) — no WebGL context
       is ever requested (getGlassEngine() is never called).
     • The v15 GlassTabBar motion physics are preserved in full — the same ported springs and
       numbers (bilalgursen/liquid-glass `tab-bar.json`, MIT): press-to-lift, drag tracking,
       elastic overscroll stretch / spring-back of the bar (host translate + scale), velocity
       flex of the capsule, selection travel, arrow-key navigation, residual-click swallowing.
       What used to be the WebGL lens canvas is now the CSS capsule itself (.tab-glass-pill):
       it grows / rises with `lift` and slides with the selection, and stays visible (opacity 1)
       because there is no engine lens covering it.
     • No html.lg-scroll, no data-glass-tone, no data-glass-ready / [data-lg-host] / canvas.lg-canvas.

   Public API (unchanged names, used by index.html / family.js):
     window.GlassTabBar     { sync, place, stats, selected }
     window.LiquidGlassMount{ refresh, nudge, isActive, setNativeScroll, scrollMode, busy, pending, tabBar, stats }
*/
(function () {
  'use strict';
  var LG = window.LiquidGlass;
  var doc = document;

  function clamp(v, a, b) { if (a === undefined) a = 0; if (b === undefined) b = 1; return Math.max(a, Math.min(b, v)); }
  function RAF(fn) { return (window.requestAnimationFrame || function (f) { return setTimeout(function () { f(performance.now()); }, 16); })(fn); }

  /** Damped spring step (liquid-glass engine.ts stepSpring). Uses the engine module's copy when the
      script is loaded; the identical formula is inlined as a fallback so the bar motion never depends
      on the WebGL engine. */
  function stepSpring(s, target, period, dt) {
    if (LG && typeof LG.stepSpring === 'function') return LG.stepSpring(s, target, period, dt);
    var omega = period.omega, zeta = period.zeta;
    var d = s.x - target;
    if (zeta > 0.9995) {
      var b = s.v + omega * d;
      var e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e;
      s.v = (s.v - omega * b * dt) * e;
    } else {
      var wd = omega * Math.sqrt(1 - zeta * zeta);
      var c = (s.v + zeta * omega * d) / wd;
      var ex = Math.exp(-zeta * omega * dt);
      var cos = Math.cos(wd * dt);
      var sin = Math.sin(wd * dt);
      var x = (d * cos + c * sin) * ex;
      s.x = target + x;
      s.v = ex * wd * (c * cos - d * sin) - zeta * omega * x;
    }
    var scale = Math.max(1, Math.abs(target));
    var settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 5e-3 * scale;
    if (settled) { s.x = target; s.v = 0; }
    return !settled;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════
  // v15 · GlassTabBar — ported from bilalgursen/liquid-glass `tab-bar.json` (MIT)
  //   https://liquidglass.onemorethink.dev/r/tab-bar.json  ·  vendor/liquid-glass/tab-bar/
  //   · glass-tab-bar-motion.ts → TAB_BAR, weigh, step, soft, createFlex, createTabBarMotion
  //   · glass-tab-bar.tsx       → press / drag / release, arrow keys, the glass capsule
  //   · glass-layer.tsx         → stretchGlass (the bar stretches with its host while pulled)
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
  var TAB_COVERS = 0.25;                          // from here on the capsule is "lifted" (data-glass-moving)
  var TAB_LIFT_MAX = 1;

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
    var moving = stepSpring(s, target, { omega: (2 * Math.PI) / period.response, zeta: period.damping }, dt);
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
  /** The capsule gives way to its own speed: speeding up it lengthens and thins, slowing down it gathers. */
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
        // (On until the capsule has its own shape back: let go of sooner, it would snap to it.)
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

  // ── the tab list helpers ──────────────────────────────────────────────────────────────
  var tb = null;            // the attached GlassTabBar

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
  /** The resting highlight pill under slot `i` (px, from the bar's own layout). */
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

  // ── the CSS-only GlassTabBar controller ───────────────────────────────────────────────
  function attachTabBar() {
    if (tb) return tb;
    var host = doc.querySelector('.tabs');
    var pill = host ? host.querySelector('.tab-glass-pill') : null;
    if (!host || !pill) return null;

    // The motion loop writes the pill position/size every frame: no CSS transition may fight it.
    host.setAttribute('data-glass-motion', '');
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
    var now = null, frame = 0, lastT = 0;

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

    /** Where the bar rests in the window, its pull left out. */
    var restAt = function () {
      var r = host.getBoundingClientRect();
      return { left: r.left + r.width / 2 - (now ? now.bar.x : 0) - size.w / 2, top: r.top + r.height / 2 - (now ? now.bar.y : 0) - size.h / 2 };
    };

    var stop = function () {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      now = null;
      clearPill();
      host.style.translate = host.style.scale = '';
      delete host.dataset.glassMoving;
      placeResting(motion.selected);
    };

    /** One frame of the motion: the CSS capsule itself rises / widens / slides with the ported springs. */
    var stepMotion = function (dt) {
      var f = motion.step(dt);
      if (!f.moving) { stop(); return false; }
      now = f;
      var bar = f.bar, lens = f.lens, up = f.up;
      host.style.translate = bar.x.toFixed(3) + 'px ' + bar.y.toFixed(3) + 'px';
      host.style.scale = bar.sx.toFixed(5) + ' ' + bar.sy.toFixed(5);
      var h = pillHeight(f);
      pill.style.left = (lens.x - lens.w / 2).toFixed(2) + 'px';
      pill.style.right = 'auto';
      pill.style.top = ((size.h - h) / 2).toFixed(2) + 'px';
      pill.style.bottom = 'auto';
      pill.style.width = lens.w.toFixed(2) + 'px';
      pill.style.height = h.toFixed(2) + 'px';
      pill.style.opacity = '1';
      if (up >= TAB_COVERS) host.dataset.glassMoving = ''; else delete host.dataset.glassMoving;
      return true;
    };
    var tick = function (t) {
      frame = 0;
      if (!tb) return;
      var dt = (t - lastT) / 1000;
      lastT = t;
      if (!(dt > 0)) dt = 0.016;
      if (dt > 0.05) dt = 0.05;
      if (stepMotion(dt)) frame = RAF(tick);
    };
    var run = function () {
      if (!frame) { lastT = performance.now(); frame = RAF(tick); }
    };

    var selectRef = function (i) {
      if (i < 0 || motion.held || i === motion.selected) return;
      if (reduced.matches) { motion.rest(i); if (now) stop(); else placeResting(i); return; }
      if (!now) {
        // Still until now: the bar may have changed size since it last moved.
        size = measure();
        motion.layout(size);
        motion.rest(motion.selected);
      }
      motion.select(i);
      run();
    };

    var t = {
      host: host, pill: pill, motion: motion,
      get size() { return size; }, get now() { return now; },
      pillHeight: pillHeight,
      restAt: restAt,
      invalidate: function () {},
      checkBehind: function () {}
    };

    t.sync = function (i) {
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
      if (e.button !== 0 || finger !== -1 || reduced.matches) return;
      if (!now) {
        size = measure();
        motion.layout(size);
        motion.rest(Math.max(0, chosen()));
      }
      rest = restAt();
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
    // Arrow keys slide the selection (UI SDK Tabs keyboard behaviour).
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
    var ro = new ResizeObserver(function () {
      if (host.offsetWidth === size.w && host.offsetHeight === size.h) return;
      size = measure();
      motion.layout(size);
      if (!now) { motion.rest(motion.selected); placeResting(motion.selected); }
    });
    ro.observe(host);

    t.onDown = onDown; t.onClick = onClick; t.onDragStart = onDragStart; t.onKey = onKey;
    t.onKeyDownAny = onKeyDownAny; t.letGo = letGo; t.ro = ro;
    tb = t;
    placeResting(motion.selected);
    return t;
  }

  function tabBarStats() {
    if (!tb) return { attached: false, frames: 0 };
    var f = tb.now;
    var sel = tb.motion.selected;
    var slot = tb.size.slots[sel];
    return {
      attached: true, mode: 'css',
      selected: sel, over: tb.motion.over, held: tb.motion.held, moving: !!f,
      size: { w: tb.size.w, h: tb.size.h, slots: tb.size.slots.map(function (s) { return +s.x.toFixed(1); }) },
      lens: {
        up: f ? +f.up.toFixed(3) : 0,
        x: f ? +f.lens.x.toFixed(2) : null, w: f ? +f.lens.w.toFixed(2) : null, h: f ? +tb.pillHeight(f).toFixed(2) : null,
        grow: f ? +f.lens.grow.toFixed(2) : 0, flexSy: f ? +f.lens.sy.toFixed(3) : 1,
        baseW: slot ? slot.w : null, opacity: tb.pill.style.opacity || ''
      },
      bar: f ? { x: +f.bar.x.toFixed(2), y: +f.bar.y.toFixed(2), sx: +f.bar.sx.toFixed(4), sy: +f.bar.sy.toFixed(4) } : null,
      hostTranslate: tb.host.style.translate || '', hostScale: tb.host.style.scale || '',
      pill: { left: tb.pill.style.left || '', top: tb.pill.style.top || '', width: tb.pill.style.width || '', height: tb.pill.style.height || '', opacity: tb.pill.style.opacity || '' }
    };
  }

  window.GlassTabBar = {
    sync: tabBarSync,
    place: tabBarPlace,
    stats: tabBarStats,
    selected: function () { var h = doc.querySelector('.tabs'); return h ? tabBarChosen(h) : -1; }
  };

  window.LiquidGlassMount = {
    refresh: function () { tabBarSync(); },
    nudge: function () {},
    isActive: function () { return false; },
    /** v17 API kept for callers: there is no scroll-time engine switch any more — CSS glass always. */
    setNativeScroll: function () {},
    scrollMode: function () { return { active: false, auto: false, override: null }; },
    busy: function () { return false; },
    pending: function () { return 0; },
    tabBar: function () { return tabBarSync; },
    stats: function () {
      return {
        mode: 'css', webgl2: false, scrolls: 0, lgScroll: false, nativeScroll: false,
        lost: 0, resurrects: 0, count: 0, tabbar: tabBarStats(), instances: []
      };
    }
  };

  function init() {
    attachTabBar();
    tabBarSync();
    window.addEventListener('resize', function () { tabBarSync(); }, { passive: true });
    if (doc.fonts && doc.fonts.ready) { try { doc.fonts.ready.then(function () { tabBarSync(); }); } catch (e) {} }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
