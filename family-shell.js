/* ════════════════════════════════════════════════════════════════════════════
   후쿠오카 PWA + 가족 보드 통합 미리보기 — 셸(family-shell.js)
   ────────────────────────────────────────────────────────────────────────────
   family.js 가 보내는 'family:auth' 이벤트를 받아 두 화면을 이어 준다.
     · 인증 전(로그인 · 계정 만들기 · 2단계 온보딩)  → html[data-auth="locked"]
       → #auth-gate 만 보이고 후쿠오카 PWA 는 숨는다.
     · 인증 완료(가족 공간까지 있음)                → html[data-auth="ready"]
       → 로그인 직후에는 항상 후쿠오카 표지(히어로)로 들어간다.
     · 표지의 '가족' 버튼([data-goto-family]) → switchTab('family')
     · 표지의 내 프로필 알약(#heroMe)          → 가족 보드 '내 계정' 시트
   ════════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const root = document.documentElement;
  const gate = document.getElementById('auth-gate');
  const coverMe = document.getElementById('heroMe');
  const tabFamily = document.getElementById('tabFamily');

  let ready = false;

  function safe(fn) {
    try { if (typeof fn === 'function') return fn(); } catch (e) { /* 무시 */ }
    return undefined;
  }

  /* 표지의 내 프로필 알약({아이콘} {이름}) 갱신 */
  function paintBadge(state) {
    if (!coverMe) return;
    const m = state && state.member;
    if (!m) { coverMe.hidden = true; return; }
    const fam = (state.family && state.family.name) || '';
    const name = m.display_name || '나';
    const av = coverMe.querySelector('.hero-me-av');
    const nm = coverMe.querySelector('.hero-me-name');
    if (av) av.textContent = m.avatar_emoji || '🙂';
    if (nm) nm.textContent = name;
    if (m.color) coverMe.style.setProperty('--me-color', m.color);
    coverMe.hidden = false;
    coverMe.setAttribute('aria-label', '내 계정 (' + name + (fam ? ' · ' + fam : '') + ')');
    coverMe.title = fam ? fam + ' · ' + name : name;
    if (tabFamily) tabFamily.title = fam ? '가족 보드 · ' + fam : '가족 보드';
  }

  /* 로그인 직후: 후쿠오카 표지(히어로)로 */
  function enterTrip() {
    try { sessionStorage.setItem('trip2027:tab', 'itinerary'); } catch (e) { /* 무시 */ }
    safe(window.showTab && (() => window.showTab('itinerary')));
    safe(window.layoutVars && (() => window.layoutVars()));
    try { window.scrollTo(0, 0); } catch (e) { /* 무시 */ }
    root.setAttribute('data-screen', 'hero');
    safe(window.applySlideMode && (() => window.applySlideMode()));
    safe(window.syncScreen && (() => window.syncScreen()));
  }

  function applyAuth(state) {
    const isReady = !!(state && state.ready);
    const wasReady = ready;
    ready = isReady;
    if (isReady) {
      root.setAttribute('data-auth', 'ready');
      if (gate) gate.hidden = true;
      paintBadge(state);
      if (!wasReady) enterTrip();
      return;
    }
    root.setAttribute('data-auth', 'locked');
    if (gate) gate.hidden = false;
    paintBadge(null);
    if (wasReady) {
      /* 로그아웃: 다음 로그인 때 표지부터 시작하도록 PWA 를 표지로 되돌려 둔다 */
      try { window.scrollTo(0, 0); } catch (e) { /* 무시 */ }
      safe(window.showTab && (() => window.showTab('itinerary')));
    }
    if (gate) gate.scrollTop = 0;
  }

  document.addEventListener('family:auth', function (e) {
    applyAuth(e && e.detail ? e.detail : { ready: false });
  });

  document.addEventListener('click', function (e) {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-goto-family]')) {
      safe(window.switchTab && (() => window.switchTab('family', true)));
      return;
    }
    if (t.closest('#heroMe')) {
      const fb = window.FamilyBoardDraft;
      if (fb && typeof fb.openAccount === 'function') fb.openAccount();
    }
  });

  /* family.js 가 아직 이벤트를 보내기 전에 상태를 남겨 두었다면 바로 반영 */
  if (window.__familyAuthState) applyAuth(window.__familyAuthState);

  window.__fukuokaFamily = { applyAuth: applyAuth, enterTrip: enterTrip, version: 'preview-1' };
})();
