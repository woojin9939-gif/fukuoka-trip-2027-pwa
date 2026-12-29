/* ════════════════════════════════════════════════════════════════════════════
   가족 보드 — family.js  (바닐라 JS, 빌드 도구 없음)
   ────────────────────────────────────────────────────────────────────────────
   구성
     0. 설정·공통 유틸
     1. 아이콘·DOM 헬퍼 (안전한 생성: textContent 만 사용)
     2. 체험 모드 저장소 (localStorage + IndexedDB)
     3. Supabase 저장소 (Auth + Postgres + Storage)
     4. 앱 상태·화면(로그인 / 계정 만들기 · 온보딩)
     5. 보드 화면(필터·폴더·글·첨부·라이트박스)
     6. 시트(글쓰기/수정, 폴더, 내 계정 · 초대 · 가족 관리, 확인창)
     7. 시작(boot)

   안전 원칙
     · 사용자가 쓴 글·파일 이름 등 "믿을 수 없는 값"은 항상 textContent 또는
       setAttribute 로만 화면에 넣습니다. innerHTML 은 이 파일 안의 고정 상수
       아이콘(ICONS)에만 사용합니다.
     · 권한(수정/삭제/고정/명단 관리)은 화면에서 버튼을 숨기는 것과 별개로
       저장소 계층에서 한 번 더 검사합니다(실제 Supabase 에서는 RLS 가 최종 방어).
     · 모드: config.DEMO_MODE === true 또는 URL/키가 비면 체험 모드,
       아니면 Supabase 모드.
   ────────────────────────────────────────────────────────────────────────────
   통합 미리보기 수정본 (/workspace/fukuoka-family-preview/family.js)
     · 원본: /workspace/family-board-draft/family.js
     · DOM id 접두어 fb- (#app→#fb-app, #lightbox→#fb-lightbox, #sheet-root→#fb-sheet-root, #toast→#fb-toast)
       — 후쿠오카 PWA 의 #lightbox 와 겹치지 않게
     · render(): 로그인/계정 만들기/온보딩은 #auth-gate 안에, 보드는 #family-view 안에 그리고
       'family:auth' 이벤트로 셸(family-shell.js)에 인증 상태를 알림
     · 잠금 클래스는 document.documentElement 의 fb-sheet-open / fb-lb-open
   ════════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════════════════════
     0. 설정 · 공통 유틸
     ══════════════════════════════════════════════════════════════════════════ */

  const DEFAULTS = {
    SUPABASE_URL: '',
    SUPABASE_ANON_KEY: '',
    DEMO_MODE: true,
    DEMO_STORAGE_KEY: 'family-board-demo-v2',
    STORAGE_BUCKET: 'family-media',
    SIGNED_URL_TTL_SECONDS: 3600,
    MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
    MAX_FILE_MB: 50,
    RETENTION_DAYS: 7,
  };
  const cfg = Object.assign({}, DEFAULTS, window.FAMILY_BOARD_CONFIG || {});

  /* ── 파일 한도 · 자동 삭제 보관 기간 (config.example.js 와 supabase-schema.sql 에 맞춤) ── */
  // Supabase Free Storage 의 단일 파일 한도 = 50MB
  const MAX_FILE_MB = Math.max(1, Math.round(Number(cfg.MAX_FILE_MB) || 50));
  const MAX_FILE_BYTES = Math.min(
    Number(cfg.MAX_FILE_SIZE_BYTES) || (50 * 1024 * 1024),
    MAX_FILE_MB * 1024 * 1024
  );
  // 고정하지 않은 글·파일은 올린 뒤 이 일수가 지나면 자동 삭제
  const RETENTION_DAYS = Math.max(1, Math.floor(Number(cfg.RETENTION_DAYS) || 7));
  const DAY_MS = 86400000;

  function defaultExpiresAt(createdIso) {
    const t = Date.parse(createdIso || '');
    return new Date((Number.isFinite(t) ? t : Date.now()) + RETENTION_DAYS * DAY_MS).toISOString();
  }

  /* ── 자동 로그인 환경설정 · 초대 도우미 ─────────────────────────────────── */
  const AUTO_LOGIN_KEY = 'family-board-auto-login';
  const MEMBER_PALETTE = ['#1D5D78', '#D4633B', '#266B50', '#996013', '#7A4A9E', '#B23A6B', '#2F7E8C', '#8A5A32'];
  // 프로필 아이콘으로 고를 수 있는 16가지 (온보딩·내 계정 공용)
  const PROFILE_ICONS = ['😀', '😊', '😎', '🥰', '🐻', '🐰', '🐱', '🐶', '🦊', '🌻', '🌷', '🍀', '⭐', '🌈', '🎈', '🍊'];

  /* ── 필수 동의 항목 (회원가입·온보딩 공용) ─────────────────────────────── */
  // 세 항목을 모두 체크해야 계정 만들기·온보딩을 진행할 수 있습니다.
  const CONSENT_ITEMS = [
    { key: 'terms', label: '서비스 이용약관 동의', linkLabel: '서비스 이용약관 보기', href: './terms.html' },
    { key: 'privacy', label: '개인정보 처리방침 및 국외 이전(Supabase·Google) 동의', linkLabel: '개인정보 처리방침 보기', href: './privacy.html' },
    { key: 'retention', label: '게시물·첨부파일 7일 자동 삭제(고정 글 제외) 안내 확인', linkLabel: null, href: null },
  ];
  function emptyConsent() { return { terms: false, privacy: false, retention: false }; }
  function allConsent(c) { return !!(c && c.terms && c.privacy && c.retention); }

  function consentBlock(state, opts) {
    const o = opts || {};
    const baseId = o.id || 'fb-consent';
    const rows = CONSENT_ITEMS.map((item) => {
      const inputId = baseId + '-' + item.key;
      const cb = el('input', { type: 'checkbox', id: inputId });
      cb.checked = !!state[item.key];
      cb.addEventListener('change', () => {
        state[item.key] = cb.checked;
        if (o.onChange) o.onChange();
      });
      return el('div', { class: 'consent-row' },
        cb,
        el('div', { class: 'consent-text' },
          el('label', { class: 'consent-label', for: inputId },
            el('span', { class: 'consent-req', text: '[필수]' }),
            el('span', { text: ' ' + item.label })
          ),
          item.href ? el('a', { class: 'consent-link', href: item.href, target: '_blank', rel: 'noopener',
            id: inputId + '-link', text: item.linkLabel + ' ↗' }) : null
        )
      );
    });
    return el('section', { class: 'consent-box', id: baseId, 'aria-label': '약관 및 개인정보 동의 (필수)' },
      el('h2', { class: 'consent-title', text: '가입 전 확인 (필수)' }),
      el('p', { class: 'consent-lead', text: '아래 세 항목을 모두 확인하고 체크해야 계속할 수 있어요.' }),
      el('div', { class: 'consent-list' }, rows),
      el('p', { class: 'consent-error', role: 'alert', id: baseId + '-error', hidden: !o.error, text: o.error || '' })
    );
  }

  // 입력값을 다시 그리지 않고(비밀번호 입력 유지) 동의 오류만 표시한다
  function setConsentError(baseId, msg) {
    const node = document.getElementById(baseId + '-error');
    if (!node) return;
    node.textContent = msg;
    node.hidden = false;
    try { node.scrollIntoView({ block: 'center' }); } catch (e) { /* 무시 */ }
  }

  function getAutoLoginPref() {
    try {
      const v = localStorage.getItem(AUTO_LOGIN_KEY);
      return v === null ? true : v !== '0';
    } catch (e) { return true; }
  }

  function setAutoLoginPref(on) {
    try { localStorage.setItem(AUTO_LOGIN_KEY, on ? '1' : '0'); } catch (e) { /* 저장 불가 환경 */ }
    return !!on;
  }

  // 초대 코드는 헷갈리기 쉬운 0/O/1/I 를 뺀 8글자 (ABCD-1234 꼴)
  const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function genInviteCode() {
    let s = '';
    for (let i = 0; i < 8; i += 1) s += INVITE_ALPHABET.charAt(Math.floor(Math.random() * INVITE_ALPHABET.length));
    return s.slice(0, 4) + '-' + s.slice(4);
  }
  function normInviteCode(v) {
    let s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length === 8) s = s.slice(0, 4) + '-' + s.slice(4);
    return s.slice(0, 9);
  }
  function inviteLink(code) {
    try {
      const u = new URL(window.location.href);
      u.search = ''; u.hash = '';
      u.searchParams.set('invite', code);
      return u.toString();
    } catch (e) { return '?invite=' + encodeURIComponent(code); }
  }
  function inviteStatus(inv) {
    if (!inv) return { key: 'revoked', label: '취소됨' };
    if (inv.revoked) return { key: 'revoked', label: '취소됨' };
    if (inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now()) return { key: 'expired', label: '만료됨' };
    if (inv.max_uses != null && Number(inv.uses_count || 0) >= Number(inv.max_uses)) return { key: 'used', label: '사용됨' };
    return { key: 'active', label: '사용 가능' };
  }
  function maskEmail(email) {
    const e = cleanEmail(email);
    const at = e.indexOf('@');
    if (at < 1) return e || '계정';
    const user = e.slice(0, at);
    return user.slice(0, Math.min(2, user.length)) + '***@' + e.slice(at + 1);
  }
  function suggestColorFromMembers(members) {
    const used = new Set((members || []).map((m) => String(m.color || '').toUpperCase()));
    const free = MEMBER_PALETTE.find((c) => !used.has(c));
    return free || MEMBER_PALETTE[((members || []).length) % MEMBER_PALETTE.length];
  }
  function clearInviteParamFromUrl() {
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has('invite')) {
        u.searchParams.delete('invite');
        window.history.replaceState({}, '', u.pathname + (u.search || '') + (u.hash || ''));
      }
    } catch (e) { /* 무시 */ }
  }
  /* ── OAuth 콜백 URL에 담겨 돌아온 오류(#error=…)를 읽어 안내 문구로 바꾼다 ──
     Supabase 가 Google 토큰 교환 등에 실패하면 redirect URL 뒤에
     #error=server_error&error_code=…&error_description=… 를 붙여 돌려보낸다.
     supabase-js 는 이 값을 화면에 보여 주지 않고 지나가므로, 클라이언트를 만들기 전에 읽어 둔다. */
  function readAuthErrorFromUrl() {
    try {
      const u = new URL(window.location.href);
      const hash = new URLSearchParams(String(u.hash || '').replace(/^#/, ''));
      const pick = (k) => hash.get(k) || u.searchParams.get(k) || '';
      const error = pick('error');
      const code = pick('error_code');
      const description = pick('error_description');
      if (!error && !code && !description) return null;
      return { error: error, code: code, description: description };
    } catch (e) { return null; }
  }

  function authErrorMessage(raw) {
    const err = String((raw && raw.error) || '').toLowerCase();
    const code = String((raw && raw.code) || '').toLowerCase();
    const desc = String((raw && raw.description) || '');
    const d = desc.toLowerCase();
    if (err === 'access_denied' || code === 'access_denied' || d.indexOf('access_denied') >= 0) {
      return 'Google 로그인을 취소했어요. 다시 시도하면 로그인할 수 있어요.';
    }
    const shortCode = String((raw && (raw.code || raw.error)) || 'unknown');
    if (d.indexOf('exchange external code') >= 0 || code === 'unexpected_failure' || err === 'server_error') {
      return 'Google 로그인을 마무리하지 못했어요. 잠시 후 다시 시도해 주세요. 계속 안 되면 관리자에게 알려 주세요. (오류: ' + shortCode + ')';
    }
    return 'Google 로그인에 실패했어요. 잠시 후 다시 시도해 주세요. (오류: ' + shortCode + ')';
  }

  function authErrorDetail(raw) {
    if (!raw) return null;
    const parts = [];
    if (raw.description) parts.push(String(raw.description));
    if (raw.error && raw.code && raw.error !== raw.code) parts.push(raw.error + ' / ' + raw.code);
    else if (raw.error && !raw.description) parts.push(raw.error);
    return parts.join(' · ') || null;
  }

  function stripAuthErrorFromUrl() {
    try {
      const u = new URL(window.location.href);
      let changed = false;
      if (u.hash && /(^|[#&])(error|error_code|error_description)=/.test(u.hash)) { u.hash = ''; changed = true; }
      ['error', 'error_code', 'error_description'].forEach((k) => {
        if (u.searchParams.has(k)) { u.searchParams.delete(k); changed = true; }
      });
      if (changed) window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + (u.hash || ''));
    } catch (e) { /* 무시 */ }
  }

  async function copyText(text, okMessage) {
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text); ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) { ok = false; }
    }
    toast(ok ? (okMessage || '복사했어요.') : ('복사하지 못했어요. 길게 눌러 직접 복사해 주세요: ' + text), ok ? 'ok' : 'error');
    return ok;
  }

  function fbError(code, message) {
    const e = new Error(message || code);
    e.code = code;
    return e;
  }

  function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

  function debounce(fn, ms) {
    let timer = null;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(null, args), ms);
    };
  }

  function uid(prefix) {
    const rand = (window.crypto && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + rand;
  }

  function isHexColor(s) { return /^#[0-9a-fA-F]{6}$/.test(String(s || '').trim()); }

  function hexToRgb(hex) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  // 가족 색 위에 올릴 글자색을 자동 선택 (WCAG 상대휘도 기준 — 밝은 색 위엔 깊은 슬레이트 #0F172A, 어두운 색 위엔 흰색)
  function contrastInk(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return '#ffffff';
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
    return lum > 0.36 ? '#0F172A' : '#ffffff';
  }

  function initialOf(name) {
    const arr = Array.from(String(name || '').trim());
    return arr.length ? arr[0] : '?';
  }

  function cssVar(name) {
    try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
    catch (e) { return ''; }
  }

  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    const v = n / Math.pow(1024, i);
    return (i === 0 ? String(Math.round(v)) : (v >= 10 ? v.toFixed(0) : v.toFixed(1))) + ' ' + units[i];
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const sameYear = d.getFullYear() === now.getFullYear();
    const date = sameYear
      ? `${d.getMonth() + 1}월 ${d.getDate()}일`
      : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${date} ${hh}:${mm}`;
  }

  function kindOfFile(file) {
    const type = String((file && file.type) || '').toLowerCase();
    if (type.startsWith('image/')) return 'image';
    if (type.startsWith('video/')) return 'video';
    const ext = String((file && file.name) || '').toLowerCase().split('.').pop();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'avif', 'bmp', 'svg'].indexOf(ext) >= 0) return 'image';
    if (['mp4', 'mov', 'webm', 'm4v', 'ogv', '3gp'].indexOf(ext) >= 0) return 'video';
    return 'file';
  }

  function kindLabel(kind) {
    if (kind === 'image') return '사진';
    if (kind === 'video') return '동영상';
    return '파일';
  }

  // Storage 경로에 넣을 안전한 파일 이름 조각
  function safeName(name) {
    let base = String(name || 'file');
    try { base = base.normalize('NFC'); } catch (e) { /* 구형 브라우저 */ }
    const cleaned = base
      .replace(/[\\/:*?"<>|#%\s]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');
    return (cleaned || 'file').slice(0, 80);
  }

  function cleanEmail(email) { return String(email || '').trim().toLowerCase(); }

  function isEmailShape(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

  function pick(obj, keys) {
    const out = {};
    keys.forEach((k) => { if (obj && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k]; });
    return out;
  }

  // 사용자에게 보여 줄 한국어 오류 문장
  function friendlyError(err) {
    if (!err) return '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.';
    const code = String(err.code || '');
    const raw = String(err.message || err.error_description || err.msg || err || '');

    const ownCodes = ['validation', 'permission', 'duplicate_email', 'last_admin', 'member_has_content',
      'folder_cycle', 'folder_not_empty', 'too_large', 'not_found', 'not_authenticated', 'demo', 'upload_failed', 'network',
      'invite_not_found', 'invite_revoked', 'invite_expired', 'invite_used', 'already_member',
      'no_account', 'bad_password', 'already_in_family', 'no_profile', 'no_supabase'];
    if (ownCodes.indexOf(code) >= 0) {
      if (code === 'network') return raw || '네트워크에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      return raw || '문제가 생겼어요.';
    }
    if (code === 'not_registered' || code === 'not_registered_demo') {
      return raw || '아직 등록되지 않은 계정이에요.';
    }

    if (/family_join_requests_pending_uidx/i.test(raw)) return '이미 가입 요청을 보냈어요. 관리자가 추가하면 들어올 수 있어요.';
    // 서버(RPC·트리거)가 한국어로 내려 준 안내 문장은 그대로 보여 줍니다.
    if (/[가-힣]/.test(raw) && raw.length <= 240 && !/row-level security|permission denied/i.test(raw)) return raw;
    if (/Invalid login credentials/i.test(raw)) return '이메일 또는 비밀번호가 올바르지 않아요.';
    if (/Email not confirmed/i.test(raw)) return '이메일 인증이 아직 안 됐어요. 받은 메일함에서 인증 링크를 눌러 주세요.';
    if (/User already registered/i.test(raw)) return '이미 가입된 이메일이에요. 로그인해 주세요.';
    if (/Password should be at least/i.test(raw)) return '비밀번호는 6자 이상이어야 해요.';
    if (/Unable to validate email address|invalid format/i.test(raw)) return '이메일 형식을 확인해 주세요.';
    if (/row-level security|permission denied|violates row-level/i.test(raw)) {
      return '권한이 없어요. 자기 글만 고칠 수 있고, 가족 공간 관리는 관리자만 할 수 있어요.';
    }
    if (/family_members_user_id/i.test(raw)) return '이미 가족 공간에 속해 있는 계정이에요.';
    if (/duplicate key|family_members_email_key/i.test(raw)) return '이미 명단에 있는 이메일이에요.';
    if (/violates foreign key/i.test(raw)) return '연결된 글이나 폴더가 있어 지금은 바꿀 수 없어요.';
    if (/Payload too large|exceeded the maximum allowed size|object too large/i.test(raw)) return '파일이 너무 커요. 1개 최대 ' + MAX_FILE_MB + 'MB까지 올릴 수 있어요.';
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(raw)) return '네트워크에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
    return raw || '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.';
  }

  /* ══════════════════════════════════════════════════════════════════════════
     1. 아이콘 · DOM 헬퍼
     ══════════════════════════════════════════════════════════════════════════ */

  // 고정 상수만 담긴 SVG 조각 지도 — 사용자 입력은 절대 들어가지 않습니다.
  const ICONS = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.2 14.2c2.8.4 4.8 2.8 4.8 5.8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    folderPlus: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v6M9 14h6"/>',
    pencil: '<path d="M4 20h4L19.5 8.5l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    pin: '<path d="M9 3h6l-1 6 3.2 3.2V14H6.8v-1.8L10 9z"/><path d="M12 14v7"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
    image: '<rect x="3" y="4.5" width="18" height="15" rx="2.2"/><circle cx="8.6" cy="10" r="1.6"/><path d="M21 15.5l-4.8-4.8L8 19"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.2"/><path d="M16 10.2 21 7v10l-5-3.2z"/>',
    file: '<path d="M6.5 3.5h7.5l4 4v13h-11.5z"/><path d="M14 3.5v4h4"/>',
    upload: '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 20h14"/>',
    logout: '<path d="M10 4.5H5.5v15H10M14.5 8l4 4-4 4M18.5 12H9.5"/>',
    chevronRight: '<path d="M9 5.5 15.5 12 9 18.5"/>',
    chevronLeft: '<path d="M15 5.5 8.5 12 15 18.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    userPlus: '<circle cx="10" cy="8" r="3.2"/><path d="M4 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M19 8v6M16 11h6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    check: '<path d="M5 12.5 10 17.5 19 7.5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3"/><path d="M4 4v4h4M20 20v-4h-4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  };

  function el(tag, attrs) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((key) => {
        const v = attrs[key];
        if (v === null || v === undefined || v === false) return;
        if (key === 'class') {
          // v17: 가족 보드·로그인 주 버튼은 리퀴드 글래스(liquid-glass-mount.js 의 .lg-btn) 호스트.
          if (typeof v === 'string' && /(^|\s)btn\b/.test(v) && /(^|\s)btn-primary\b/.test(v)) node.className = v + ' lg-btn';
          else if (typeof v === 'string' && /(^|\s)btn\b/.test(v) && /(^|\s)btn-google\b/.test(v)) node.className = v + ' lg-btn lg-btn-light';
          else node.className = v;
        }
        else if (key === 'text') node.textContent = v;
        else if (key === 'dataset') Object.assign(node.dataset, v);
        else if (key === 'style') {
          if (typeof v === 'object') Object.keys(v).forEach((sk) => node.style.setProperty(sk, v[sk]));
        } else if (key.slice(0, 2) === 'on' && typeof v === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), v);
        } else if (v === true) node.setAttribute(key, '');
        else node.setAttribute(key, String(v));
      });
    }
    for (let i = 2; i < arguments.length; i += 1) appendChild(node, arguments[i]);
    return node;
  }

  function appendChild(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach((c) => appendChild(node, c)); return; }
    node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  // 고정 상수 ICONS 만 innerHTML 로 넣습니다 (사용자 입력 아님)
  function icon(name, px) {
    const size = Number(px) || 20;
    const span = el('span', { class: 'ic', 'aria-hidden': 'true' });
    span.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size +
      '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || '') + '</svg>';
    return span;
  }

  function googleLogo(px) {
    const size = Number(px) || 18;
    const span = el('span', { class: 'ic', 'aria-hidden': 'true' });
    span.innerHTML = '<svg viewBox="0 0 48 48" width="' + size + '" height="' + size + '">' +
      '<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.2C12.5 13.6 17.7 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/>' +
      '<path fill="#FBBC05" d="M10.6 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.9-6.2C1 16.4 0 20.1 0 24s1 7.6 2.7 10.8l7.9-6.2z"/>' +
      '<path fill="#34A853" d="M24 48c6.3 0 11.6-2.1 15.6-5.8l-7.7-6c-2.1 1.4-4.8 2.3-7.9 2.3-6.3 0-11.5-4.1-13.4-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';
    return span;
  }

  function field(labelText, control, hint) {
    return el('label', { class: 'field' },
      el('span', { class: 'field-label', text: labelText }),
      control,
      hint ? el('span', { class: 'field-hint', text: hint }) : null
    );
  }

  const GHOST_MEMBER = { id: 'unknown', display_name: '알 수 없음', role: 'member', color: '#7B858A', avatar_emoji: '❔' };

  function avatarNode(member, size) {
    const m = member || GHOST_MEMBER;
    const bg = isHexColor(m.color) ? m.color : '#1D5D78';
    const emoji = String(m.avatar_emoji || '').trim();
    const node = el('span', {
      class: 'avatar avatar-' + (size || 'md'),
      style: { 'background-color': bg, color: contrastInk(bg) },
      'aria-hidden': 'true',
    }, emoji || initialOf(m.display_name));
    return node;
  }

  /* ── 토스트 ──────────────────────────────────────────────────────────────── */
  let toastTimer = null;
  function toast(message, kind) {
    const node = document.getElementById('fb-toast');
    if (!node) return;
    node.textContent = message;
    node.dataset.kind = kind || 'info';
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 3600);
  }


  /* ══════════════════════════════════════════════════════════════════════════
     2. 체험 모드 저장소 (DemoStore)
        · Supabase 없이 브라우저(localStorage + IndexedDB)에서 계정·여러 가족 공간·
          초대·참여 요청·글/첨부를 모두 흉내 냅니다. 처음에는 아무 데이터도 없고,
          방문자가 '계정 만들기'로 시작합니다.
        · 메타데이터(계정·가족·폴더·글·첨부 정보)는 localStorage
        · 실제 파일 바이트는 IndexedDB 'family-board-blobs-v2' 에 보관
        · SupabaseStore 와 똑같은 메서드 모양을 가져 화면 코드는 모드를 모릅니다.
        · 모든 조회·수정은 지금 로그인한 계정의 family_id 안에서만 이뤄집니다
          (Supabase 모드의 RLS 와 같은 규칙을 브라우저에서도 지킵니다).
     ══════════════════════════════════════════════════════════════════════════ */

  function createDemoStore() {
    const LS_KEY = cfg.DEMO_STORAGE_KEY || 'family-board-demo-v2';
    const SESSION_KEY = LS_KEY + ':session';
    const DB_NAME = 'family-board-blobs-v2';
    let state = null;
    let session = { authId: null, email: null };   // 로그인한 계정 (자동 로그인 설정에 따라 저장 위치가 달라짐)
    let idb = null;
    const memBlobs = new Map();      // IndexedDB 를 못 쓰는 환경(사생활 보호 모드 등) 대비
    const urlCache = new Map();      // attId -> objectURL

    function nowIso() { return new Date().toISOString(); }
    function clone(o) { return o ? Object.assign({}, o) : o; }

    function nextId(prefix) {
      state.seq = (Number(state.seq) || 100) + 1;
      return prefix + '-' + state.seq;
    }

    function emptyState() {
      return {
        seq: 100,
        auth_users: [],       // { id, email, salt, hash, created_at }
        families: [],         // { id, name, join_code, created_by, created_at }
        members: [],          // { id, family_id, user_id, email, display_name, role, color, avatar_emoji, created_at }
        folders: [], posts: [], attachments: [],
        invites: [], join_requests: [],
      };
    }

    function save() {
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
      catch (e) { console.warn('[가족 보드] 체험 모드 저장 실패(localStorage)', e); }
    }

    /* ── 세션 저장: 자동 로그인 ON → localStorage / OFF → sessionStorage ── */
    function saveSession() {
      const empty = !session.authId;
      try {
        if (empty) {
          localStorage.removeItem(SESSION_KEY);
          sessionStorage.removeItem(SESSION_KEY);
          return;
        }
        const raw = JSON.stringify(session);
        if (getAutoLoginPref()) {
          localStorage.setItem(SESSION_KEY, raw);
          sessionStorage.removeItem(SESSION_KEY);
        } else {
          sessionStorage.setItem(SESSION_KEY, raw);
          localStorage.removeItem(SESSION_KEY);
        }
      } catch (e) { console.warn('[가족 보드] 체험 모드 세션을 저장하지 못했어요', e); }
    }

    function loadSession() {
      let raw = null;
      try {
        if (getAutoLoginPref()) raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
        else raw = sessionStorage.getItem(SESSION_KEY);
      } catch (e) { raw = null; }
      if (raw) {
        try {
          const p = JSON.parse(raw);
          if (p && p.authId) {
            const acc = state.auth_users.find((a) => a.id === p.authId);
            if (acc) { session = { authId: acc.id, email: acc.email }; return; }
          }
        } catch (e) { /* 깨진 값 무시 */ }
      }
      session = { authId: null, email: null };
    }

    function load() {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.families) && Array.isArray(parsed.members) && Array.isArray(parsed.auth_users)) {
            state = parsed;
            ['auth_users', 'families', 'members', 'folders', 'posts', 'attachments', 'invites', 'join_requests']
              .forEach((k) => { if (!Array.isArray(state[k])) state[k] = []; });
            return true;
          }
        }
      } catch (e) { console.warn('[가족 보드] 체험 데이터를 읽지 못했어요', e); }
      return false;
    }

    // 다른 탭에서 바뀐 내용(새 가족·참여 요청 등)을 로그인 시점에 다시 읽어 옵니다.
    function reloadFromStorage() {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.families) && Array.isArray(parsed.members) && Array.isArray(parsed.auth_users)) {
          ['auth_users', 'families', 'members', 'folders', 'posts', 'attachments', 'invites', 'join_requests']
            .forEach((k) => { if (!Array.isArray(parsed[k])) parsed[k] = []; });
          state = parsed;
        }
      } catch (e) { /* 무시 */ }
    }

    /* ── 보관 기간(7일 자동 삭제 · 고정 글 제외) ── */
    // 기존 데이터에 expires_at 이 없으면 created_at + 보관 기간으로 채우고, 고정 글은 항상 null 로 둡니다.
    function normalizeRetention() {
      let changed = false;
      state.posts.forEach((p) => {
        if (p.pinned) {
          if (p.expires_at !== null) { p.expires_at = null; changed = true; }
        } else if (!p.expires_at || !Number.isFinite(Date.parse(p.expires_at))) {
          p.expires_at = defaultExpiresAt(p.created_at); changed = true;
        }
      });
      return changed;
    }

    // 만료된 비고정 글과 그 IndexedDB 파일 바이트를 자동 삭제합니다. (지운 글 수 반환)
    async function purgeExpiredPosts() {
      reloadFromStorage();
      if (!state) return 0;
      const changed = normalizeRetention();
      const now = Date.now();
      const expired = state.posts.filter((p) => !p.pinned && p.expires_at && Date.parse(p.expires_at) <= now);
      if (!expired.length) { if (changed) save(); return 0; }
      const postIds = new Set(expired.map((p) => p.id));
      const atts = state.attachments.filter((a) => postIds.has(a.post_id));
      for (const att of atts) await removeBlob(att.id);
      state.attachments = state.attachments.filter((a) => !postIds.has(a.post_id));
      state.posts = state.posts.filter((p) => !postIds.has(p.id));
      save();
      return expired.length;
    }

    /* ── IndexedDB (파일 바이트) ── */
    function openDb() {
      if (typeof indexedDB === 'undefined') return Promise.resolve(null);
      if (idb) return Promise.resolve(idb);
      return new Promise((resolve) => {
        try {
          const req = indexedDB.open(DB_NAME, 1);
          req.onupgradeneeded = () => {
            const d = req.result;
            if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
          };
          req.onsuccess = () => { idb = req.result; resolve(idb); };
          req.onerror = () => resolve(null);
          req.onblocked = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    }

    async function blobPut(key, blob) {
      const d = await openDb();
      if (!d) { memBlobs.set(key, blob); return; }
      await new Promise((res, rej) => {
        const tx = d.transaction('blobs', 'readwrite');
        tx.objectStore('blobs').put(blob, key);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    }

    async function blobGet(key) {
      const d = await openDb();
      if (!d) return memBlobs.get(key) || null;
      return await new Promise((res) => {
        const tx = d.transaction('blobs', 'readonly');
        const rq = tx.objectStore('blobs').get(key);
        rq.onsuccess = () => res(rq.result || null);
        rq.onerror = () => res(null);
      });
    }

    async function blobDel(key) {
      memBlobs.delete(key);
      const d = await openDb();
      if (!d) return;
      await new Promise((res) => {
        const tx = d.transaction('blobs', 'readwrite');
        tx.objectStore('blobs').delete(key);
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      });
    }

    async function removeBlob(id) {
      if (urlCache.has(id)) {
        try { URL.revokeObjectURL(urlCache.get(id)); } catch (e) { /* 무시 */ }
        urlCache.delete(id);
      }
      await blobDel(id);
    }

    /* ── 비밀번호 (체험 모드 전용 · 브라우저 안에서만 쓰는 간단 해시) ── */
    function fnvHash(text) {
      let h1 = 0x811c9dc5 >>> 0;
      let h2 = 0x01000193 >>> 0;
      for (let i = 0; i < text.length; i += 1) {
        const c = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
        h2 = Math.imul((h2 + c * (i + 7)) >>> 0, 0x5bd1e995) >>> 0;
      }
      return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
    }

    async function hashPassword(password, salt) {
      const text = String(salt) + ':' + String(password);
      try {
        if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
          const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
          return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
        }
      } catch (e) { /* 아래 fallback 사용 */ }
      return fnvHash(text);
    }

    /* ── 권한·가족 도우미 ── */
    function memberOf(authId) { return state.members.find((m) => m.user_id === authId) || null; }

    function me() {
      const m = session.authId ? memberOf(session.authId) : null;
      if (!m) throw fbError('not_authenticated', '먼저 로그인해 주세요.');
      return m;
    }

    function requireAdmin() {
      const m = me();
      if (m.role !== 'admin') throw fbError('permission', '관리자만 할 수 있어요.');
      return m;
    }

    function familyOf(m) { return state.families.find((f) => f.id === m.family_id) || null; }

    function familyMembers(familyId) {
      return state.members.filter((m) => m.family_id === familyId);
    }

    function suggestColorFor(familyId) {
      const list = familyMembers(familyId);
      const used = new Set(list.map((m) => String(m.color || '').toUpperCase()));
      const free = MEMBER_PALETTE.find((c) => !used.has(c));
      return free || MEMBER_PALETTE[list.length % MEMBER_PALETTE.length];
    }

    function genJoinCode() {
      let code = genInviteCode();
      let guard = 0;
      while (guard < 60 && (state.families.some((f) => f.join_code === code) || state.invites.some((i) => i.code === code))) {
        code = genInviteCode(); guard += 1;
      }
      return code;
    }

    function normDisplayName(raw, email) {
      const s = String(raw || '').trim();
      if (s) return Array.from(s).slice(0, 40).join('');
      const local = String(email || '').split('@')[0].trim();
      return Array.from(local || '가족').slice(0, 40).join('');
    }

    function descendantIds(folderId) {
      const root = state.folders.find((f) => f.id === folderId);
      const out = [folderId];
      if (!root) return out;
      for (let i = 0; i < out.length; i += 1) {
        const cur = out[i];
        state.folders.forEach((f) => {
          if (f.family_id === root.family_id && f.parent_id === cur && out.indexOf(f.id) < 0) out.push(f.id);
        });
      }
      return out;
    }

    function isDescendantOf(candidateId, ancestorId) {
      let cur = state.folders.find((f) => f.id === candidateId);
      let guard = 0;
      while (cur && guard < 50) {
        if (cur.parent_id === ancestorId) return true;
        cur = state.folders.find((f) => f.id === cur.parent_id);
        guard += 1;
      }
      return false;
    }

    /* ── 인증 ── */
    async function getSession() {
      reloadFromStorage();
      if (!session.authId) return { member: null, user: null, family: null };
      const acc = state.auth_users.find((a) => a.id === session.authId);
      if (!acc) { session = { authId: null, email: null }; saveSession(); return { member: null, user: null, family: null }; }
      const user = { id: acc.id, email: acc.email };
      const m = memberOf(acc.id);
      if (!m) return { member: null, user, family: null };
      const fam = state.families.find((f) => f.id === m.family_id) || null;
      return { member: clone(m), user, family: clone(fam) };
    }

    async function signInWithEmail(email, password) {
      reloadFromStorage();
      const e = cleanEmail(email);
      if (!e) throw fbError('validation', '이메일을 입력해 주세요.');
      if (!password) throw fbError('validation', '비밀번호를 입력해 주세요.');
      const acc = state.auth_users.find((a) => a.email === e);
      if (!acc) throw fbError('no_account', '이 이메일로 만든 계정이 없어요. 계정 만들기를 눌러 주세요.');
      const hash = await hashPassword(password, acc.salt);
      if (hash !== acc.hash) throw fbError('bad_password', '이메일 또는 비밀번호가 올바르지 않아요.');
      session = { authId: acc.id, email: acc.email };
      saveSession();
      return { id: acc.id, email: acc.email };
    }

    async function signUpWithEmail(email, password) {
      reloadFromStorage();
      const e = cleanEmail(email);
      if (!isEmailShape(e)) throw fbError('validation', '이메일 형식을 확인해 주세요.');
      if (!password || String(password).length < 6) throw fbError('validation', '비밀번호는 6자 이상이어야 해요.');
      if (state.auth_users.some((a) => a.email === e)) throw fbError('duplicate_email', '이미 가입된 이메일이에요. 로그인해 주세요.');
      const salt = (window.crypto && typeof crypto.randomUUID === 'function') ? crypto.randomUUID().slice(0, 12) : String(Date.now());
      const hash = await hashPassword(password, salt);
      const acc = { id: 'auth-' + uid('u'), email: e, salt, hash, created_at: nowIso() };
      state.auth_users.push(acc);
      session = { authId: acc.id, email: acc.email };
      save();
      saveSession();
      return { id: acc.id, email: acc.email };
    }

    async function signInWithGoogle() {
      throw fbError('demo', '체험 모드에서는 Google 로그인 대신 이메일로 계정을 만들어 주세요.');
    }

    async function signOut() {
      session = { authId: null, email: null };
      saveSession();
    }

    async function setAutoLogin(on) {
      setAutoLoginPref(!!on);
      saveSession();   // 켜면 localStorage 로, 끄면 sessionStorage 로 옮겨 저장
    }

    /* ── 가족 공간 만들기 · 초대 코드 · 참여 요청 ── */
    async function createFamilyAndJoin(data) {
      const o = data || {};
      if (!session.authId) throw fbError('not_authenticated', '먼저 로그인해 주세요.');
      if (memberOf(session.authId)) throw fbError('already_in_family', '이미 가족 공간에 속해 있어요.');
      const famName = String(o.family_name || '').trim();
      if (!famName) throw fbError('validation', '가족 공간 이름을 입력해 주세요.');
      if (Array.from(famName).length > 40) throw fbError('validation', '가족 공간 이름은 40자까지 쓸 수 있어요.');
      const displayName = normDisplayName(o.display_name, session.email);
      const color = isHexColor(o.color) ? String(o.color).toUpperCase() : MEMBER_PALETTE[0];
      const emoji = String(o.emoji || '').trim().slice(0, 8) || null;
      const fam = { id: nextId('fam'), name: Array.from(famName).slice(0, 40).join(''), join_code: genJoinCode(), created_by: null, created_at: nowIso() };
      const member = {
        id: nextId('m'), family_id: fam.id, user_id: session.authId, email: session.email,
        display_name: displayName, role: 'admin', color, avatar_emoji: emoji, created_at: nowIso(),
      };
      fam.created_by = member.id;
      state.families.push(fam);
      state.members.push(member);
      save();
      return clone(member);
    }

    async function redeemFamilyInvite(code, opts) {
      const o = opts || {};
      if (!session.authId) throw fbError('not_authenticated', '먼저 로그인해 주세요.');
      if (memberOf(session.authId)) throw fbError('already_in_family', '이미 가족 공간에 속해 있어요.');
      const c = normInviteCode(code);
      if (!c) throw fbError('validation', '초대 코드를 입력해 주세요.');
      const inv = state.invites.find((i) => i.code === c);
      if (!inv) throw fbError('invite_not_found', '초대 코드를 찾을 수 없어요. 코드를 다시 확인해 주세요.');
      if (inv.revoked) throw fbError('invite_revoked', '취소된 초대 코드예요.');
      if (inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now()) throw fbError('invite_expired', '초대 코드가 만료됐어요. 관리자에게 새 코드를 부탁해 주세요.');
      if (inv.max_uses != null && Number(inv.uses_count || 0) >= Number(inv.max_uses)) throw fbError('invite_used', '이미 사용된 초대 코드예요. 관리자에게 새 코드를 부탁해 주세요.');
      const fam = state.families.find((f) => f.id === inv.family_id);
      if (!fam) throw fbError('invite_not_found', '가족 공간을 찾을 수 없어요.');
      const displayName = normDisplayName(o.display_name, session.email);
      const color = isHexColor(o.color) ? String(o.color).toUpperCase() : suggestColorFor(fam.id);
      const emoji = String(o.emoji || '').trim().slice(0, 8) || null;
      const m = {
        id: nextId('m'), family_id: fam.id, user_id: session.authId, email: session.email,
        display_name: displayName, role: inv.role === 'admin' ? 'admin' : 'member', color, avatar_emoji: emoji, created_at: nowIso(),
      };
      state.members.push(m);
      inv.uses_count = Number(inv.uses_count || 0) + 1;
      state.join_requests.forEach((r) => {
        if (r.auth_user_id === session.authId && r.family_id === fam.id && r.status === 'pending') {
          r.status = 'approved'; r.resolved_at = nowIso(); r.resolved_by = m.id;
        }
      });
      save();
      return clone(m);
    }

    async function requestFamilyJoin(code, opts) {
      const o = opts || {};
      if (!session.authId) throw fbError('not_authenticated', '먼저 로그인해 주세요.');
      if (memberOf(session.authId)) throw fbError('already_in_family', '이미 가족 공간에 속해 있어요.');
      const c = normInviteCode(code);
      if (!c) throw fbError('validation', '초대 코드 또는 가족 코드를 입력해 주세요.');
      let fam = null;
      const inv = state.invites.find((i) => i.code === c);
      if (inv) {
        if (inv.revoked) throw fbError('invite_revoked', '취소된 초대 코드예요.');
        fam = state.families.find((f) => f.id === inv.family_id) || null;
      } else {
        fam = state.families.find((f) => f.join_code === c) || null;
      }
      if (!fam) throw fbError('invite_not_found', '초대 코드를 찾을 수 없어요. 코드를 다시 확인해 주세요.');
      const existing = state.join_requests.find((r) => r.auth_user_id === session.authId && r.status === 'pending');
      if (existing) {
        if (existing.family_id === fam.id) return clone(existing);
        throw fbError('validation', '이미 다른 가족에 가입 요청을 보냈어요. 그 가족의 답을 기다려 주세요.');
      }
      const displayName = normDisplayName(o.display_name, session.email);
      const color = isHexColor(o.color) ? String(o.color).toUpperCase() : suggestColorFor(fam.id);
      const emoji = String(o.emoji || '').trim().slice(0, 8) || null;
      const req = {
        id: nextId('jr'), family_id: fam.id, family_name: fam.name,
        auth_user_id: session.authId, email: session.email,
        requested_name: displayName, requested_emoji: emoji, requested_color: color,
        status: 'pending', created_at: nowIso(), resolved_at: null, resolved_by: null,
      };
      state.join_requests.push(req);
      save();
      return clone(req);
    }

    async function getMyJoinRequest(userId) {
      const uidNow = userId || session.authId;
      if (!uidNow) return null;
      const r = state.join_requests.find((x) => x.auth_user_id === uidNow && x.status === 'pending');
      if (!r) return null;
      const fam = state.families.find((f) => f.id === r.family_id);
      return Object.assign({}, r, { family_name: (fam && fam.name) || r.family_name || '가족 공간' });
    }

    async function listJoinRequests() {
      requireAdmin();
      const famId = me().family_id;
      return state.join_requests
        .filter((r) => r.status === 'pending' && r.family_id === famId)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .map((r) => Object.assign({}, r));
    }

    async function approveJoinRequest(id, opts) {
      const actor = requireAdmin();
      const o = opts || {};
      const req = state.join_requests.find((r) => r.id === id);
      if (!req || req.family_id !== actor.family_id) throw fbError('not_found', '가입 요청을 찾을 수 없어요.');
      if (req.status !== 'pending') throw fbError('validation', '이미 처리된 가입 요청이에요.');
      if (memberOf(req.auth_user_id)) throw fbError('duplicate_email', '이미 가족 공간에 속한 계정이에요.');
      const name = String(o.display_name || '').trim().slice(0, 40) || req.requested_name || '새 가족';
      const color = isHexColor(o.color) ? String(o.color).toUpperCase() : (isHexColor(req.requested_color) ? req.requested_color : suggestColorFor(actor.family_id));
      const emoji = String(o.avatar_emoji || '').trim().slice(0, 8) || req.requested_emoji || null;
      const m = {
        id: nextId('m'), family_id: actor.family_id, user_id: req.auth_user_id, email: req.email,
        display_name: name, role: o.role === 'admin' ? 'admin' : 'member', color, avatar_emoji: emoji, created_at: nowIso(),
      };
      state.members.push(m);
      req.status = 'approved'; req.resolved_at = nowIso(); req.resolved_by = actor.id;
      save();
      return clone(m);
    }

    async function rejectJoinRequest(id) {
      const actor = requireAdmin();
      const req = state.join_requests.find((r) => r.id === id);
      if (!req || req.family_id !== actor.family_id) throw fbError('not_found', '가입 요청을 찾을 수 없어요.');
      if (req.status !== 'pending') throw fbError('validation', '이미 처리된 가입 요청이에요.');
      req.status = 'rejected'; req.resolved_at = nowIso(); req.resolved_by = actor.id;
      save();
    }

    /* ── 가족 공간 · 내 프로필 · 가족 명단 ── */
    async function getFamily() {
      const actor = me();
      return clone(familyOf(actor));
    }

    async function renameFamily(name) {
      const actor = requireAdmin();
      const n = String(name || '').trim();
      if (!n) throw fbError('validation', '가족 공간 이름을 입력해 주세요.');
      if (Array.from(n).length > 40) throw fbError('validation', '가족 공간 이름은 40자까지 쓸 수 있어요.');
      const f = familyOf(actor);
      if (!f) throw fbError('not_found', '가족 공간을 찾을 수 없어요.');
      f.name = Array.from(n).slice(0, 40).join('');
      save();
      return clone(f);
    }

    async function updateOwnProfile(patch) {
      const actor = me();
      const next = Object.assign({}, actor);
      if ('display_name' in patch) {
        const v = String(patch.display_name || '').trim();
        if (!v) throw fbError('validation', '이름을 입력해 주세요.');
        next.display_name = Array.from(v).slice(0, 40).join('');
      }
      if ('color' in patch) {
        if (!isHexColor(patch.color)) throw fbError('validation', '색상을 확인해 주세요.');
        next.color = String(patch.color).toUpperCase();
      }
      if ('avatar_emoji' in patch) next.avatar_emoji = String(patch.avatar_emoji || '').trim().slice(0, 8) || null;
      const idx = state.members.findIndex((m) => m.id === actor.id);
      state.members[idx] = next;
      save();
      return clone(next);
    }

    async function listMembers() {
      const actor = me();
      return familyMembers(actor.family_id)
        .slice()
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
        .map((m) => Object.assign({}, m));
    }

    async function updateMember(id, patch) {
      const actor = requireAdmin();
      const idx = state.members.findIndex((m) => m.id === id && m.family_id === actor.family_id);
      if (idx < 0) throw fbError('not_found', '가족을 찾을 수 없어요.');
      const cur = state.members[idx];
      const next = Object.assign({}, cur);
      if ('display_name' in patch) {
        const v = String(patch.display_name || '').trim();
        if (!v) throw fbError('validation', '이름을 입력해 주세요.');
        next.display_name = Array.from(v).slice(0, 40).join('');
      }
      if ('role' in patch) {
        if (patch.role !== 'admin' && patch.role !== 'member') throw fbError('validation', '역할을 확인해 주세요.');
        if (cur.role === 'admin' && patch.role !== 'admin' && familyMembers(actor.family_id).filter((m) => m.role === 'admin').length <= 1) {
          throw fbError('last_admin', '마지막 관리자는 member 로 바꿀 수 없어요.');
        }
        next.role = patch.role;
      }
      if ('color' in patch) {
        if (!isHexColor(patch.color)) throw fbError('validation', '색상을 확인해 주세요.');
        next.color = String(patch.color).toUpperCase();
      }
      if ('avatar_emoji' in patch) {
        next.avatar_emoji = String(patch.avatar_emoji || '').trim().slice(0, 8) || null;
      }
      state.members[idx] = next;
      save();
      return Object.assign({}, next);
    }

    async function deleteMember(id) {
      const actor = requireAdmin();
      if (id === actor.id) throw fbError('validation', '자기 자신은 명단에서 뺄 수 없어요.');
      const target = state.members.find((m) => m.id === id && m.family_id === actor.family_id);
      if (!target) throw fbError('not_found', '가족을 찾을 수 없어요.');
      if (target.role === 'admin' && familyMembers(actor.family_id).filter((m) => m.role === 'admin').length <= 1) {
        throw fbError('last_admin', '마지막 관리자는 삭제할 수 없어요.');
      }
      const hasContent = state.folders.some((f) => f.family_id === actor.family_id && f.author_id === id) ||
        state.posts.some((p) => p.family_id === actor.family_id && p.author_id === id) ||
        state.attachments.some((a) => a.family_id === actor.family_id && a.author_id === id);
      if (hasContent) {
        throw fbError('member_has_content', '이 가족이 올린 글이나 폴더가 있어 명단에서 뺄 수 없어요. 먼저 글을 지우거나 다른 가족으로 옮겨 주세요.');
      }
      state.members = state.members.filter((m) => m.id !== id);
      save();
    }

    /* ── 초대 코드 ── */
    async function listInvites() {
      const actor = requireAdmin();
      return state.invites
        .filter((i) => i.family_id === actor.family_id)
        .slice()
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .map((i) => Object.assign({}, i));
    }

    async function createInvite(opts) {
      const actor = requireAdmin();
      const o = opts || {};
      const days = Math.max(1, Math.min(30, Number(o.days) || 7));
      const maxUses = Math.max(1, Math.min(50, Number(o.max_uses) || 1));
      let code = genInviteCode();
      let guard = 0;
      while (state.invites.some((i) => i.code === code) && guard < 40) { code = genInviteCode(); guard += 1; }
      const inv = {
        id: nextId('inv'), family_id: actor.family_id, code, role: o.role === 'admin' ? 'admin' : 'member',
        created_by: actor.id,
        expires_at: new Date(Date.now() + days * 86400000).toISOString(),
        max_uses: maxUses, uses_count: 0, revoked: false, created_at: nowIso(),
      };
      state.invites.push(inv);
      save();
      return Object.assign({}, inv);
    }

    async function revokeInvite(id) {
      const actor = requireAdmin();
      const inv = state.invites.find((i) => i.id === id && i.family_id === actor.family_id);
      if (!inv) throw fbError('not_found', '초대를 찾을 수 없어요.');
      inv.revoked = true;
      save();
    }

    /* ── 폴더 ── */
    async function listFolders() {
      const actor = me();
      return state.folders
        .filter((f) => f.family_id === actor.family_id)
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
        .map((f) => Object.assign({}, f));
    }

    async function createFolder(data) {
      const actor = me();
      const name = String(data.name || '').trim();
      if (!name) throw fbError('validation', '폴더 이름을 입력해 주세요.');
      if (Array.from(name).length > 80) throw fbError('validation', '폴더 이름은 80자까지 쓸 수 있어요.');
      const parent = data.parent_id || null;
      if (parent) {
        const pf = state.folders.find((f) => f.id === parent);
        if (!pf || pf.family_id !== actor.family_id) throw fbError('validation', '상위 폴더를 찾을 수 없어요.');
      }
      if (data.author_id && data.author_id !== actor.id) throw fbError('permission', '권한이 없어요.');
      const f = {
        id: nextId('f'), family_id: actor.family_id, parent_id: parent, name: Array.from(name).slice(0, 80).join(''),
        author_id: actor.id, created_at: nowIso(), updated_at: nowIso(),
      };
      state.folders.push(f);
      save();
      return Object.assign({}, f);
    }

    async function updateFolder(id, patch) {
      const actor = me();
      const f = state.folders.find((x) => x.id === id && x.family_id === actor.family_id);
      if (!f) throw fbError('not_found', '폴더를 찾을 수 없어요.');
      if (!(actor.role === 'admin' || f.author_id === actor.id)) throw fbError('permission', '내가 만든 폴더만 바꿀 수 있어요.');
      if ('name' in patch) {
        const name = String(patch.name || '').trim();
        if (!name) throw fbError('validation', '폴더 이름을 입력해 주세요.');
        if (Array.from(name).length > 80) throw fbError('validation', '폴더 이름은 80자까지 쓸 수 있어요.');
        f.name = Array.from(name).slice(0, 80).join('');
      }
      if ('parent_id' in patch) {
        const parent = patch.parent_id || null;
        if (parent) {
          if (parent === id) throw fbError('folder_cycle', '폴더를 자기 자신 안에 넣을 수 없어요.');
          if (isDescendantOf(parent, id)) throw fbError('folder_cycle', '폴더를 자기 하위 폴더 안으로 옮길 수 없어요.');
          const pf = state.folders.find((x) => x.id === parent);
          if (!pf || pf.family_id !== actor.family_id) throw fbError('validation', '상위 폴더를 찾을 수 없어요.');
        }
        f.parent_id = parent;
      }
      f.updated_at = nowIso();
      save();
      return Object.assign({}, f);
    }

    async function deleteFolder(id) {
      const actor = me();
      const f = state.folders.find((x) => x.id === id && x.family_id === actor.family_id);
      if (!f) throw fbError('not_found', '폴더를 찾을 수 없어요.');
      const ids = descendantIds(id);
      const idSet = new Set(ids);
      const hasContent = ids.length > 1 || state.posts.some((p) => idSet.has(p.folder_id));
      if (actor.role !== 'admin') {
        if (f.author_id !== actor.id) throw fbError('permission', '내가 만든 폴더만 삭제할 수 있어요.');
        if (hasContent) throw fbError('folder_not_empty', '안에 글이나 하위 폴더가 있는 폴더는 관리자만 삭제할 수 있어요.');
      }
      const postIds = state.posts.filter((p) => idSet.has(p.folder_id)).map((p) => p.id);
      const postSet = new Set(postIds);
      const atts = state.attachments.filter((a) => postSet.has(a.post_id));
      for (const att of atts) await removeBlob(att.id);
      state.attachments = state.attachments.filter((a) => !postSet.has(a.post_id));
      state.posts = state.posts.filter((p) => !postSet.has(p.id));
      state.folders = state.folders.filter((x) => !idSet.has(x.id));
      save();
    }

    /* ── 글 ── */
    async function listPosts() {
      const actor = me();
      const mine = state.posts.filter((p) => p.family_id === actor.family_id);
      return mine.map((p) => {
        const out = Object.assign({}, p, {
          attachments: state.attachments.filter((a) => a.post_id === p.id).map((a) => Object.assign({}, a)),
        });
        out.expires_at = out.pinned ? null : (out.expires_at || defaultExpiresAt(out.created_at));
        return out;
      });
    }

    async function createPost(data) {
      const actor = me();
      const folder = state.folders.find((f) => f.id === data.folder_id && f.family_id === actor.family_id);
      if (!folder) throw fbError('validation', '폴더를 선택해 주세요.');
      if (data.author_id && data.author_id !== actor.id) throw fbError('permission', '권한이 없어요.');
      const title = String(data.title || '').trim();
      const body = String(data.body || '').trim();
      if (title.length > 200) throw fbError('validation', '제목은 200자까지 쓸 수 있어요.');
      if (body.length > 20000) throw fbError('validation', '내용이 너무 길어요.');
      const created = nowIso();
      const post = {
        id: nextId('p'), family_id: actor.family_id, folder_id: folder.id, author_id: actor.id, title, body,
        pinned: false, created_at: created, updated_at: created, expires_at: defaultExpiresAt(created),
      };
      state.posts.push(post);
      save();
      return Object.assign({}, post, { attachments: [] });
    }

    async function updatePost(id, patch) {
      const actor = me();
      const p = state.posts.find((x) => x.id === id && x.family_id === actor.family_id);
      if (!p) throw fbError('not_found', '글을 찾을 수 없어요.');
      if (!(actor.role === 'admin' || p.author_id === actor.id)) throw fbError('permission', '내가 쓴 글만 고칠 수 있어요.');
      if ('pinned' in patch && !!patch.pinned !== !!p.pinned && actor.role !== 'admin') {
        throw fbError('permission', '고정은 관리자만 바꿀 수 있어요.');
      }
      if ('folder_id' in patch) {
        const folder = state.folders.find((f) => f.id === patch.folder_id && f.family_id === actor.family_id);
        if (!folder) throw fbError('validation', '옮길 폴더를 찾을 수 없어요.');
        p.folder_id = folder.id;
        state.attachments.forEach((a) => { if (a.post_id === id) a.folder_id = folder.id; });
      }
      if ('title' in patch) {
        const t = String(patch.title || '').trim();
        if (t.length > 200) throw fbError('validation', '제목은 200자까지 쓸 수 있어요.');
        p.title = t;
      }
      if ('body' in patch) {
        const b = String(patch.body || '').trim();
        if (b.length > 20000) throw fbError('validation', '내용이 너무 길어요.');
        p.body = b;
      }
      if ('pinned' in patch && actor.role === 'admin') {
        const wasPinned = !!p.pinned;
        const willPin = !!patch.pinned;
        p.pinned = willPin;
        if (willPin) {
          // 고정한 글은 자동 삭제에서 제외 (expires_at = null)
          p.expires_at = null;
        } else if (wasPinned || !p.expires_at) {
          // 고정을 풀면 그 시점부터 새로 RETENTION_DAYS 일 유예
          p.expires_at = defaultExpiresAt(nowIso());
        }
      }
      p.updated_at = nowIso();
      save();
      return Object.assign({}, p, {
        attachments: state.attachments.filter((a) => a.post_id === id).map((a) => Object.assign({}, a)),
      });
    }

    async function deletePost(id) {
      const actor = me();
      const p = state.posts.find((x) => x.id === id && x.family_id === actor.family_id);
      if (!p) throw fbError('not_found', '글을 찾을 수 없어요.');
      if (!(actor.role === 'admin' || p.author_id === actor.id)) throw fbError('permission', '내가 쓴 글만 삭제할 수 있어요.');
      const atts = state.attachments.filter((a) => a.post_id === id);
      for (const att of atts) await removeBlob(att.id);
      state.attachments = state.attachments.filter((a) => a.post_id !== id);
      state.posts = state.posts.filter((x) => x.id !== id);
      save();
    }

    /* ── 첨부 ── */
    async function uploadAttachment(post, file, onProgress) {
      const actor = me();
      const p = state.posts.find((x) => x.id === post.id && x.family_id === actor.family_id);
      if (!p) throw fbError('not_found', '글을 찾을 수 없어요.');
      if (p.author_id !== actor.id) throw fbError('permission', '내가 쓴 글에만 파일을 올릴 수 있어요.');
      if (!file) throw fbError('validation', '올릴 파일이 없어요.');
      if (file.size > MAX_FILE_BYTES) {
        throw fbError('too_large', '파일이 너무 커요. 1개 최대 ' + MAX_FILE_MB + 'MB까지 올릴 수 있어요.');
      }
      const id = nextId('a');
      const kind = kindOfFile(file);
      const fileName = String(file.name || 'file').slice(0, 255);
      const att = {
        id,
        family_id: actor.family_id,
        post_id: p.id,
        folder_id: p.folder_id,
        author_id: actor.id,
        storage_path: 'demo/' + actor.family_id + '/' + actor.id + '/' + p.id + '/' + uid('f').slice(-8) + '-' + safeName(fileName),
        file_name: fileName,
        mime_type: file.type || 'application/octet-stream',
        file_size: Number(file.size) || 0,
        kind,
        created_at: nowIso(),
      };

      // 체험 모드: 실제 전송이 없으니 짧게 진행률을 흉내 냅니다.
      if (typeof onProgress === 'function') onProgress(0.02);
      for (const pct of [0.1, 0.28, 0.5, 0.74, 0.92]) {
        await sleep(40);
        if (typeof onProgress === 'function') onProgress(pct);
      }
      await blobPut(id, file);
      state.attachments.push(att);
      save();
      if (typeof onProgress === 'function') onProgress(1);
      return Object.assign({}, att);
    }

    async function deleteAttachment(att) {
      const actor = me();
      const cur = state.attachments.find((a) => a.id === att.id && a.family_id === actor.family_id);
      if (!cur) return;
      const post = state.posts.find((p) => p.id === cur.post_id);
      const allowed = actor.role === 'admin' || cur.author_id === actor.id || (post && post.author_id === actor.id);
      if (!allowed) throw fbError('permission', '내가 올린 파일만 지울 수 있어요.');
      state.attachments = state.attachments.filter((a) => a.id !== cur.id);
      save();
      await removeBlob(cur.id);
    }

    async function getUrl(att) {
      if (!att) return null;
      if (urlCache.has(att.id)) return urlCache.get(att.id);
      const blob = await blobGet(att.id);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      urlCache.set(att.id, url);
      return url;
    }

    return {
      mode: 'demo',
      async init() {
        if (!load()) { state = emptyState(); save(); }
        loadSession();
      },
      getSession, signInWithEmail, signUpWithEmail, signInWithGoogle, signOut, setAutoLogin,
      createFamilyAndJoin, redeemFamilyInvite, requestFamilyJoin, getMyJoinRequest,
      getFamily, renameFamily, updateOwnProfile,
      listMembers, updateMember, deleteMember,
      listInvites, createInvite, revokeInvite, listJoinRequests, approveJoinRequest, rejectJoinRequest,
      listFolders, createFolder, updateFolder, deleteFolder,
      listPosts, createPost, updatePost, deletePost,
      uploadAttachment, deleteAttachment, getUrl,
      purgeExpiredPosts,
      onAuthChange: function () {},
      subscribeChanges: function () {},
    };
  }

  /* ══════════════════════════════════════════════════════════════════════════
     3. Supabase 저장소 (SupabaseStore)
        · Auth: Google OAuth(리다이렉트) + 이메일/비밀번호 로그인·회원가입
        · Postgres: families / family_members / folders / posts / attachments /
          family_invites / family_join_requests — 모든 행이 family_id 로 격리되고
          supabase-schema.sql 의 RLS 가 다른 가족의 행을 원천 차단합니다.
        · 가족 가입은 RPC 로만: create_family_and_join / redeem_family_invite /
          request_family_join / approve_family_join_request
        · Storage: 비공개 버킷 family-media, 경로 {family_id}/{member_id}/{post_id}/{uuid}-{파일명}
        · 업로드는 XMLHttpRequest 로 보내 실제 진행률(onprogress)을 받습니다.
     ══════════════════════════════════════════════════════════════════════════ */

  function createSupabaseStore() {
    if (window.__familyBoardSupabaseFailed || !window.supabase || typeof window.supabase.createClient !== 'function') {
      throw fbError('no_supabase', 'Supabase 스크립트를 불러오지 못했어요. 인터넷 연결을 확인하거나 DEMO_MODE 를 true 로 바꿔 주세요.');
    }
    const baseUrl = String(cfg.SUPABASE_URL).replace(/\/+$/, '');
    // 자동 로그인 ON → localStorage, OFF → sessionStorage. 설정을 바꾸면 세션 토큰을 옮겨 둔다.
    const authStorage = {
      getItem: function (key) {
        try {
          if (getAutoLoginPref()) return localStorage.getItem(key) || sessionStorage.getItem(key);
          return sessionStorage.getItem(key);
        } catch (e) { return null; }
      },
      setItem: function (key, value) {
        try {
          if (getAutoLoginPref()) { localStorage.setItem(key, value); sessionStorage.removeItem(key); }
          else { sessionStorage.setItem(key, value); localStorage.removeItem(key); }
        } catch (e) { /* 저장 불가 환경 */ }
      },
      removeItem: function (key) {
        try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch (e) { /* 무시 */ }
      },
    };
    const sb = window.supabase.createClient(baseUrl, cfg.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
        storage: authStorage,
      },
    });

    function migrateAuthStorage(on) {
      try {
        const from = on ? sessionStorage : localStorage;
        const to = on ? localStorage : sessionStorage;
        const keys = [];
        for (let i = 0; i < from.length; i += 1) {
          const k = from.key(i);
          if (k && k.indexOf('sb-') === 0) keys.push(k);
        }
        keys.forEach((k) => {
          const v = from.getItem(k);
          if (v !== null) { to.setItem(k, v); from.removeItem(k); }
        });
      } catch (e) { console.warn('[가족 보드] 로그인 저장 위치를 옮기지 못했어요', e); }
    }

    async function setAutoLogin(on) {
      setAutoLoginPref(!!on);
      migrateAuthStorage(!!on);
    }
    const bucket = cfg.STORAGE_BUCKET || 'family-media';
    const ttl = Number(cfg.SIGNED_URL_TTL_SECONDS) || 3600;
    const urlCache = new Map();      // attId -> signedUrl
    let memberCache = null;          // { userId, member }
    let familyCache = null;          // { familyId, family }
    let rtChannel = null;

    function clearCache() { memberCache = null; familyCache = null; }

    function unwrap(res) {
      if (res && res.error) throw res.error;
      return res ? res.data : null;
    }

    function firstRow(data) { return Array.isArray(data) ? (data[0] || null) : (data || null); }

    async function resolveMember(user) {
      if (!user || !user.id) return null;
      if (memberCache && memberCache.userId === user.id) return memberCache.member;
      const { data, error } = await sb.from('family_members').select('*').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      memberCache = { userId: user.id, member: data || null };
      return data || null;
    }

    async function resolveFamily(member) {
      if (!member || !member.family_id) return null;
      if (familyCache && familyCache.familyId === member.family_id) return familyCache.family;
      const { data, error } = await sb.from('families').select('*').eq('id', member.family_id).maybeSingle();
      if (error) throw error;
      familyCache = { familyId: member.family_id, family: data || null };
      return data || null;
    }

    async function currentSession() {
      const res = await sb.auth.getSession();
      return (res && res.data && res.data.session) || null;
    }

    /* ── 인증 ── */
    async function getSession() {
      const session = await currentSession();
      if (!session || !session.user) return { member: null, user: null, family: null };
      const member = await resolveMember(session.user);
      const family = member ? await resolveFamily(member) : null;
      return { member: member || null, user: session.user, family: family || null };
    }

    function onAuthChange(cb) {
      sb.auth.onAuthStateChange((event, session) => {
        clearCache();
        // 콜백 안에서 곧바로 supabase 를 다시 호출하면 잠기므로 다음 틱으로 미룹니다.
        setTimeout(() => cb(event, session || null), 0);
      });
    }

    async function signInWithEmail(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail(email), password });
      if (error) throw error;
      clearCache();
      return data.session;
    }

    async function signUpWithEmail(email, password) {
      const { data, error } = await sb.auth.signUp({
        email: cleanEmail(email),
        password,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      });
      if (error) throw error;
      clearCache();
      return data; // data.session 이 null 이면 "가입 확인 메일" 단계
    }

    async function signInWithGoogle() {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
    }

    async function signOut() {
      await sb.auth.signOut();
      clearCache();
    }

    async function myMember() {
      const s = await currentSession();
      if (!s || !s.user) throw fbError('not_authenticated', '다시 로그인해 주세요.');
      const m = await resolveMember(s.user);
      if (!m) throw fbError('no_profile', '아직 가족 프로필이 없어요. 프로필과 가족 공간을 먼저 설정해 주세요.');
      return m;
    }

    /* ── 가족 공간 만들기 · 초대 코드 · 참여 요청 (RPC) ── */
    async function createFamilyAndJoin(data) {
      const o = data || {};
      const result = unwrap(await sb.rpc('create_family_and_join', {
        p_family_name: String(o.family_name || '').trim(),
        p_display_name: String(o.display_name || '').trim() || null,
        p_emoji: String(o.emoji || '').trim() || null,
        p_color: isHexColor(o.color) ? String(o.color).toUpperCase() : null,
      }));
      clearCache();
      return firstRow(result);
    }

    async function redeemFamilyInvite(code, opts) {
      const o = opts || {};
      const result = unwrap(await sb.rpc('redeem_family_invite', {
        p_code: normInviteCode(code),
        p_display_name: String(o.display_name || '').trim() || null,
        p_emoji: String(o.emoji || '').trim() || null,
        p_color: isHexColor(o.color) ? String(o.color).toUpperCase() : null,
      }));
      clearCache();
      return firstRow(result);
    }

    async function requestFamilyJoin(code, opts) {
      const o = opts || {};
      const result = unwrap(await sb.rpc('request_family_join', {
        p_invite_or_family_code: normInviteCode(code),
        p_display_name: String(o.display_name || '').trim() || null,
        p_emoji: String(o.emoji || '').trim() || null,
        p_color: isHexColor(o.color) ? String(o.color).toUpperCase() : null,
      }));
      return firstRow(result);
    }

    async function getMyJoinRequest(userId) {
      let uidNow = userId;
      if (!uidNow) {
        const s = await currentSession();
        uidNow = s && s.user ? s.user.id : null;
      }
      if (!uidNow) return null;
      const rows = unwrap(await sb.from('family_join_requests').select('*').eq('auth_user_id', uidNow).eq('status', 'pending').limit(1)) || [];
      return rows[0] || null;
    }

    async function listJoinRequests() {
      return unwrap(await sb.from('family_join_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false })) || [];
    }

    async function approveJoinRequest(id, opts) {
      const o = opts || {};
      const data = unwrap(await sb.rpc('approve_family_join_request', {
        p_request_id: id,
        p_display_name: String(o.display_name || '').trim() || null,
        p_role: o.role === 'admin' ? 'admin' : 'member',
        p_color: isHexColor(o.color) ? String(o.color).toUpperCase() : null,
        p_emoji: String(o.avatar_emoji || '').trim() || null,
      }));
      return firstRow(data);
    }

    async function rejectJoinRequest(id) {
      const me = await myMember();
      unwrap(await sb.from('family_join_requests')
        .update({ status: 'rejected', resolved_at: new Date().toISOString(), resolved_by: me.id })
        .eq('id', id).eq('status', 'pending').select().single());
    }

    /* ── 가족 공간 · 내 프로필 · 가족 명단 ── */
    async function getFamily() {
      const m = await myMember();
      return resolveFamily(m);
    }

    async function renameFamily(name) {
      const n = String(name || '').trim();
      if (!n) throw fbError('validation', '가족 공간 이름을 입력해 주세요.');
      if (Array.from(n).length > 40) throw fbError('validation', '가족 공간 이름은 40자까지 쓸 수 있어요.');
      const m = await myMember();
      const data = unwrap(await sb.from('families').update({ name: n }).eq('id', m.family_id).select().single());
      clearCache();
      return data;
    }

    async function updateOwnProfile(patch) {
      const m = await myMember();
      const clean = {};
      if ('display_name' in patch) {
        const v = String(patch.display_name || '').trim();
        if (!v) throw fbError('validation', '이름을 입력해 주세요.');
        clean.display_name = Array.from(v).slice(0, 40).join('');
      }
      if ('color' in patch) {
        if (!isHexColor(patch.color)) throw fbError('validation', '색상을 확인해 주세요.');
        clean.color = String(patch.color).toUpperCase();
      }
      if ('avatar_emoji' in patch) clean.avatar_emoji = String(patch.avatar_emoji || '').trim().slice(0, 8) || null;
      const data = unwrap(await sb.from('family_members').update(clean).eq('id', m.id).select().single());
      clearCache();
      return data;
    }

    async function listMembers() {
      return unwrap(await sb.from('family_members').select('*').order('created_at', { ascending: true })) || [];
    }

    async function updateMember(id, patch) {
      const clean = pick(patch, ['display_name', 'role', 'color', 'avatar_emoji']);
      if ('display_name' in clean) clean.display_name = String(clean.display_name || '').trim();
      if ('color' in clean && isHexColor(clean.color)) clean.color = String(clean.color).toUpperCase();
      if ('avatar_emoji' in clean) clean.avatar_emoji = String(clean.avatar_emoji || '').trim().slice(0, 8) || null;
      const data = unwrap(await sb.from('family_members').update(clean).eq('id', id).select().single());
      clearCache();
      return data;
    }

    async function deleteMember(id) {
      unwrap(await sb.from('family_members').delete().eq('id', id));
      clearCache();
    }

    /* ── 초대 코드 ── */
    async function listInvites() {
      return unwrap(await sb.from('family_invites').select('*').order('created_at', { ascending: false })) || [];
    }

    async function createInvite(opts) {
      const o = opts || {};
      const me = await myMember();
      const days = Math.max(1, Math.min(30, Number(o.days) || 7));
      const maxUses = Math.max(1, Math.min(50, Number(o.max_uses) || 1));
      let lastErr = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const row = {
          family_id: me.family_id,
          code: genInviteCode(),
          role: o.role === 'admin' ? 'admin' : 'member',
          created_by: me.id,
          expires_at: new Date(Date.now() + days * 86400000).toISOString(),
          max_uses: maxUses,
        };
        try {
          return unwrap(await sb.from('family_invites').insert(row).select().single());
        } catch (err) {
          lastErr = err;
          if (!/duplicate key|family_invites_code_key/i.test(String(err && err.message))) throw err;
        }
      }
      throw lastErr || fbError('validation', '초대 코드를 만들지 못했어요. 다시 시도해 주세요.');
    }

    async function revokeInvite(id) {
      unwrap(await sb.from('family_invites').update({ revoked: true }).eq('id', id).select().single());
    }

    /* ── 폴더 ── */
    async function listFolders() {
      return unwrap(await sb.from('folders').select('*').order('created_at', { ascending: true })) || [];
    }

    async function createFolder(data) {
      const me = await myMember();
      const row = {
        family_id: me.family_id,
        name: String(data.name || '').trim(),
        parent_id: data.parent_id || null,
        author_id: me.id,
      };
      return unwrap(await sb.from('folders').insert(row).select().single());
    }

    async function updateFolder(id, patch) {
      const clean = pick(patch, ['name', 'parent_id']);
      if ('parent_id' in clean) clean.parent_id = clean.parent_id || null;
      return unwrap(await sb.from('folders').update(clean).eq('id', id).select().single());
    }

    async function deleteFolder(id) {
      // 지우기 전에 이 폴더+하위 폴더 첨부들의 Storage 경로를 모아 둔다
      let paths = [];
      try {
        const folders = await listFolders();
        const ids = [id];
        for (let i = 0; i < ids.length; i += 1) {
          folders.forEach((f) => { if (f.parent_id === ids[i] && ids.indexOf(f.id) < 0) ids.push(f.id); });
        }
        const atts = unwrap(await sb.from('attachments').select('storage_path').in('folder_id', ids)) || [];
        paths = atts.map((a) => a.storage_path).filter(Boolean);
      } catch (e) { console.warn('[가족 보드] 첨부 경로 수집 실패', e); }
      unwrap(await sb.from('folders').delete().eq('id', id));
      if (paths.length) {
        try { await sb.storage.from(bucket).remove(paths); }
        catch (e) { console.warn('[가족 보드] Storage 정리 실패', e); }
      }
    }

    /* ── 글 ── */
    async function listPosts() {
      const data = unwrap(await sb.from('posts').select('*, attachments(*)').order('created_at', { ascending: false }));
      return (data || []).map((p) => Object.assign({}, p, {
        attachments: Array.isArray(p.attachments) ? p.attachments : [],
      }));
    }

    async function createPost(data) {
      const me = await myMember();
      const row = {
        family_id: me.family_id,
        folder_id: data.folder_id,
        author_id: me.id,
        title: String(data.title || '').trim(),
        body: String(data.body || '').trim(),
        pinned: false,
      };
      const created = unwrap(await sb.from('posts').insert(row).select('*, attachments(*)').single());
      return Object.assign({}, created, { attachments: created.attachments || [] });
    }

    async function updatePost(id, patch) {
      const clean = pick(patch, ['folder_id', 'title', 'body', 'pinned']);
      if ('title' in clean) clean.title = String(clean.title || '').trim();
      if ('body' in clean) clean.body = String(clean.body || '').trim();
      const updated = unwrap(await sb.from('posts').update(clean).eq('id', id).select('*, attachments(*)').single());
      return Object.assign({}, updated, { attachments: updated.attachments || [] });
    }

    // 보관 기간이 지난 비고정 글을 DB 에서 지우는 RPC(cleanup_expired_posts)를 호출하고,
    // 돌려받은 storage_path 로 실제 Storage 파일도 정리합니다. (실패해도 앱 동작은 계속)
    async function purgeExpiredPosts() {
      let rows = [];
      try { rows = unwrap(await sb.rpc('cleanup_expired_posts')) || []; }
      catch (e) { console.warn('[가족 보드] 만료 글 정리 RPC 실패', e); return 0; }
      const postIds = new Set();
      const paths = [];
      rows.forEach((r) => {
        if (r && r.post_id) postIds.add(r.post_id);
        if (r && r.storage_path) paths.push(r.storage_path);
      });
      if (paths.length) {
        try { await sb.storage.from(bucket).remove(paths); }
        catch (e) { console.warn('[가족 보드] 만료 첨부 Storage 정리 실패', e); }
      }
      return postIds.size;
    }

    async function deletePost(id) {
      let paths = [];
      try {
        const atts = unwrap(await sb.from('attachments').select('storage_path').eq('post_id', id)) || [];
        paths = atts.map((a) => a.storage_path).filter(Boolean);
      } catch (e) { console.warn('[가족 보드] 첨부 경로 수집 실패', e); }
      unwrap(await sb.from('posts').delete().eq('id', id));
      if (paths.length) {
        try { await sb.storage.from(bucket).remove(paths); }
        catch (e) { console.warn('[가족 보드] Storage 정리 실패', e); }
      }
    }

    /* ── 첨부 ── */
    function uploadViaXhr(path, file, token, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const encodedPath = path.split('/').map(encodeURIComponent).join('/');
        xhr.open('POST', baseUrl + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + encodedPath, true);
        xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        xhr.setRequestHeader('apikey', cfg.SUPABASE_ANON_KEY);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.setRequestHeader('cache-control', '3600');
        xhr.setRequestHeader('x-upsert', 'false');
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && e.total > 0 && typeof onProgress === 'function') onProgress(e.loaded / e.total);
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) { resolve(); return; }
          let msg = '업로드하지 못했어요. (' + xhr.status + ')';
          try {
            const j = JSON.parse(xhr.responseText || '{}');
            msg = j.message || j.error || msg;
          } catch (e) { /* JSON 아님 */ }
          reject(fbError('upload_failed', msg));
        };
        xhr.onerror = () => reject(fbError('network', '네트워크 오류로 업로드하지 못했어요.'));
        xhr.ontimeout = () => reject(fbError('network', '업로드 시간이 너무 오래 걸려요.'));
        xhr.send(file);
      });
    }

    async function uploadAttachment(post, file, onProgress) {
      const session = await currentSession();
      if (!session || !session.user) throw fbError('not_authenticated', '다시 로그인해 주세요.');
      const member = await resolveMember(session.user);
      if (!member) throw fbError('no_profile', '아직 가족 프로필이 없어요. 프로필과 가족 공간을 먼저 설정해 주세요.');
      if (!file) throw fbError('validation', '올릴 파일이 없어요.');
      if (file.size > MAX_FILE_BYTES) {
        throw fbError('too_large', '파일이 너무 커요. 1개 최대 ' + MAX_FILE_MB + 'MB까지 올릴 수 있어요.');
      }
      const fileName = String(file.name || 'file').slice(0, 255);
      // 경로 규칙: {family_id}/{member_id}/{post_id}/{uuid}-{파일명} — Storage RLS 가 앞 두 칸을 검사합니다.
      const path = member.family_id + '/' + member.id + '/' + post.id + '/' + uid('f').slice(-9) + '-' + safeName(fileName);
      await uploadViaXhr(path, file, session.access_token, onProgress);
      const row = {
        family_id: member.family_id,
        post_id: post.id,
        folder_id: post.folder_id,
        author_id: member.id,
        storage_path: path,
        file_name: fileName,
        mime_type: file.type || 'application/octet-stream',
        file_size: Number(file.size) || 0,
        kind: kindOfFile(file),
      };
      try {
        return unwrap(await sb.from('attachments').insert(row).select().single());
      } catch (err) {
        // 행 저장 실패 시 방금 올린 Storage 객체를 되돌립니다.
        try { await sb.storage.from(bucket).remove([path]); } catch (e) { console.warn(e); }
        throw err;
      }
    }

    async function deleteAttachment(att) {
      const rows = unwrap(await sb.from('attachments').delete().eq('id', att.id).select('storage_path'));
      const paths = (rows && rows.length ? rows.map((r) => r.storage_path) : [att.storage_path]).filter(Boolean);
      if (paths.length) {
        try { await sb.storage.from(bucket).remove(paths); }
        catch (e) { console.warn('[가족 보드] Storage 정리 실패', e); }
      }
    }

    async function getUrl(att) {
      if (!att) return null;
      if (urlCache.has(att.id)) return urlCache.get(att.id);
      const opts = att.kind === 'file' ? { download: att.file_name } : undefined;
      const { data, error } = await sb.storage.from(bucket).createSignedUrl(att.storage_path, ttl, opts);
      if (error) throw error;
      if (!data || !data.signedUrl) return null;
      urlCache.set(att.id, data.signedUrl);
      return data.signedUrl;
    }

    function subscribeChanges(cb) {
      try {
        if (rtChannel) sb.removeChannel(rtChannel);
        rtChannel = sb.channel('family-board-realtime')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, cb)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'attachments' }, cb)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'folders' }, cb)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'family_members' }, cb)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'families' }, cb)
          .subscribe();
      } catch (e) { console.warn('[가족 보드] 실시간 구독을 시작하지 못했어요', e); }
    }

    return {
      mode: 'supabase',
      async init() { /* Supabase 클라이언트는 위에서 이미 준비됨 */ },
      getSession, signInWithEmail, signUpWithEmail, signInWithGoogle, signOut, onAuthChange,
      setAutoLogin,
      createFamilyAndJoin, redeemFamilyInvite, requestFamilyJoin, getMyJoinRequest,
      getFamily, renameFamily, updateOwnProfile,
      listMembers, updateMember, deleteMember,
      listInvites, createInvite, revokeInvite, listJoinRequests, approveJoinRequest, rejectJoinRequest,
      listFolders, createFolder, updateFolder, deleteFolder,
      listPosts, createPost, updatePost, deletePost,
      uploadAttachment, deleteAttachment, getUrl, purgeExpiredPosts, subscribeChanges,
    };
  }

  const DEFAULT_ICON = '😊';
  const DEFAULT_COLOR = MEMBER_PALETTE[0];

  const app = {
    mode: 'demo',
    store: null,
    view: 'login',         // 'login' | 'signup'
    me: null,              // 로그인한 family_members 행 (가족 공간에 속한 사람)
    user: null,            // 로그인한 계정 { id, email } — 아직 가족 공간이 없을 수도 있음
    family: null,          // 현재 가족 공간 { id, name, join_code }
    myRequest: null,       // 내가 보낸 가입 요청 (대기 중이면 표시)
    members: [],
    folders: [],
    posts: [],
    invites: [],           // 관리자: 내가 만든 초대 목록
    joinRequests: [],      // 관리자: 대기 중인 가입 요청
    lastInviteCode: '',    // 방금 만든 초대 코드 (초대 시트 강조용)
    urlInviteCode: '',     // ?invite= 로 들어온 초대 코드
    autoLogin: getAutoLoginPref(),
    folderId: null,        // 현재 보고 있는 폴더 (null = 최상위/전체)
    filterMember: 'all',   // 'all' | member.id
    filterType: 'all',     // 'all' | 'text' | 'image' | 'video' | 'file'
    search: '',
    authBusy: false,
    authError: null,
    authErrorDetail: null, // OAuth 콜백 오류의 원문(작은 글씨로 함께 표시)
    authInfo: null,
    lastEmail: '',
    suEmail: '', suError: null, suInfo: null,
    suConsent: emptyConsent(), suConsentError: null,
    onConsent: emptyConsent(), onConsentError: null,
    onName: '', onEmoji: DEFAULT_ICON, onColor: DEFAULT_COLOR,
    onFamilyMode: 'create',   // 'create' | 'join' | 'request'
    onFamilyName: '', onCode: '', onError: null, onBusy: false,
    pendingBusy: false,
  };

  function fieldGroup(labelText, control, hint) {
    return el('div', { class: 'field' },
      el('span', { class: 'field-label', text: labelText }),
      control,
      hint ? el('span', { class: 'field-hint', text: hint }) : null
    );
  }

  function resetOnboardingForm() {
    app.onName = '';
    app.onEmoji = DEFAULT_ICON;
    app.onColor = DEFAULT_COLOR;
    app.onFamilyName = '';
    app.onCode = app.urlInviteCode || '';
    app.onFamilyMode = app.urlInviteCode ? 'join' : 'create';
    app.onError = null;
    app.onBusy = false;
    app.onConsent = emptyConsent();
    app.onConsentError = null;
  }

  function render() {
    const root = document.getElementById('fb-app');
    if (!root) return;
    // 통합 미리보기: 인증 전 화면은 #auth-gate 안에, 가족 보드는 #family-view 안에 그린다.
    const gate = document.getElementById('auth-gate');
    const gateRoot = gate ? (document.getElementById('fb-auth-root') || gate) : root;
    if (!app.me) {
      if (!app.user) {
        const signing = app.view === 'signup';
        gateRoot.replaceChildren(signing ? signupView() : loginView());
        gateRoot.dataset.view = signing ? 'signup' : 'login';
        if (gate) gate.hidden = false;
        /* v13: WebGL2 리퀴드 글래스 — 새로 그린 로그인/가입 카드(.login-card)를 엔진에 붙인다 */
        try{ if(window.LiquidGlassMount){ window.LiquidGlassMount.refresh(); window.LiquidGlassMount.nudge('auth', 180); } }catch(e){}
        notifyAuth(false);
        return;
      }
      gateRoot.replaceChildren(onboardingView());
      gateRoot.dataset.view = 'onboarding';
      if (gate) gate.hidden = false;
      try{ if(window.LiquidGlassMount){ window.LiquidGlassMount.refresh(); window.LiquidGlassMount.nudge('auth', 180); } }catch(e){}
      notifyAuth(false);
      return;
    }
    if (gate) gate.hidden = true;
    // 앱이 이미 보드면 스크롤 유지, 로그인에서 넘어올 때는 맨 위로
    const wasBoard = root.dataset.view === 'board';
    const scrollY = window.scrollY;
    const panelEl = document.getElementById('family-panel');
    const inPanel = !!(panelEl && !panelEl.hidden);   /* 가족 탭 패널(자체 스크롤 레이어)이 보일 때는 문서 스크롤을 건드리지 않는다 */
    root.replaceChildren(boardView());
    root.dataset.view = 'board';
    if (!inPanel) {
      if (wasBoard) window.scrollTo(0, scrollY);
      else window.scrollTo(0, 0);
    }
    notifyAuth(true);
  }

  /* 통합 미리보기 셸(family-shell.js)에 인증 상태를 알린다 */
  function notifyAuth(ready) {
    const detail = {
      ready: !!ready,
      user: app.user || null,
      member: app.me || null,
      family: app.family || null,
    };
    try {
      window.__familyAuthState = detail;
      document.dispatchEvent(new CustomEvent('family:auth', { detail: detail }));
    } catch (e) { /* 무시 */ }
  }

  /* ── 로그인 화면 ── */
  function loginView() {
    const inner = el('div', { class: 'login-inner' });

    const hero = el('div', { class: 'login-hero' },
      el('h1', { class: 'login-title', 'aria-label': '2027 후쿠오카 가족여행' },
        el('span', { class: 'login-title-line', text: '2027 후쿠오카' }),
        el('span', { class: 'login-title-line', text: '가족여행' })
      ),
      el('p', { class: 'login-tagline', text: '여행 일정·일본어·가족 사진·파일 공간' })
    );

    const card = el('div', { class: 'login-card lg' });

    // Google 로그인 (체험 모드에서도 눌러 보면 안내가 나옵니다)
    const googleBtn = el('button', { class: 'btn btn-google btn-block', id: 'fb-google', type: 'button', onclick: onGoogleClick },
      googleLogo(19), 'Google 계정으로 계속하기');
    card.appendChild(googleBtn);
    card.appendChild(el('div', { class: 'divider' }, el('span', { text: '또는 이메일로' })));

    // 이메일/비밀번호
    const emailInput = el('input', {
      class: 'input', id: 'fb-email', type: 'email', inputmode: 'email', autocomplete: 'email',
      placeholder: '이메일', 'aria-label': '이메일', value: app.lastEmail || '',
    });
    const pwInput = el('input', {
      class: 'input', id: 'fb-password', type: 'password',
      autocomplete: 'current-password', placeholder: '비밀번호', 'aria-label': '비밀번호',
    });
    const submitBtn = el('button', { class: 'btn btn-primary btn-block', id: 'fb-login-submit', type: 'submit' },
      app.authBusy ? '잠시만요…' : '로그인');
    if (app.authBusy) submitBtn.disabled = true;

    const form = el('form', {
      class: 'auth-form', novalidate: true,
      onsubmit: (e) => { e.preventDefault(); onSignInSubmit(emailInput.value, pwInput.value); },
    }, emailInput, pwInput, submitBtn);
    card.appendChild(form);

    card.appendChild(switchRow({
      id: 'fb-login-autologin', label: '자동 로그인', hint: '이 기기에서 다음에도 바로 들어와요',
      checked: app.autoLogin, onToggle: onToggleAutoLogin,
    }));

    if (app.urlInviteCode) {
      card.appendChild(el('div', { class: 'auth-msg info', role: 'status', id: 'fb-login-invite-note',
        text: '초대 코드 ' + app.urlInviteCode + ' 로 초대받았어요. 로그인하거나 계정을 만들면 이어서 참여할 수 있어요.' }));
    }
    if (app.authError) {
      card.appendChild(el('div', { class: 'auth-msg error', role: 'alert', id: 'fb-auth-error' },
        el('div', { text: app.authError }),
        app.authErrorDetail ? el('div', { class: 'auth-err-detail', id: 'fb-auth-error-detail', text: app.authErrorDetail }) : null
      ));
    }
    if (app.authInfo) card.appendChild(el('div', { class: 'auth-msg info', role: 'status', text: app.authInfo }));

    card.appendChild(el('div', { class: 'auth-links auth-links-signup' },
      el('span', { text: '처음이신가요?' }),
      el('button', { class: 'link-btn', id: 'fb-goto-signup', type: 'button',
        onclick: () => { app.view = 'signup'; app.authError = null; app.authErrorDetail = null; app.authInfo = null; app.suError = null; app.suInfo = null; app.suConsentError = null; render(); } }, '계정 만들기')
    ));

    const legal = el('div', { class: 'login-legal', id: 'fb-login-legal' },
      el('nav', { class: 'login-legal-links', 'aria-label': '약관 및 개인정보 안내' },
        el('a', { href: './privacy.html', target: '_blank', rel: 'noopener', id: 'fb-legal-privacy', text: '개인정보 처리방침' }),
        el('span', { class: 'legal-dot', 'aria-hidden': 'true', text: '·' }),
        el('a', { href: './terms.html', target: '_blank', rel: 'noopener', id: 'fb-legal-terms', text: '서비스 이용약관' })
      ),
      el('p', { class: 'login-legal-note', text: 'Google 또는 이메일로 계속 진행하면 서비스 이용약관과 개인정보 처리방침을 확인·동의하는 것으로 봅니다.' })
    );

    // 화면 아래쪽을 채우는 안내 칩 + 법적 고지 (로그인 카드와 함께 화면 전체를 균형 있게 구성)
    const footer = el('footer', { class: 'login-footer', id: 'fb-login-footer' },
      el('div', { class: 'login-chips', 'aria-label': '서비스 안내' },
        el('span', { class: 'login-chip', text: '2027.01.04 – 01.07' }),
        el('span', { class: 'login-chip', text: '일정표 · 일본어 공부 · 가족 보드' })
      ),
      legal
    );

    inner.append(el('div', { class: 'login-main' }, hero, card), footer);
    return el('div', { class: 'login' }, inner);
  }

  /* ── 계정 만들기 · 온보딩 공통 머리말 ── */
  function onboardHead(opts) {
    return el('header', { class: 'ob-head' },
      el('div', { class: 'ob-top' },
        el('button', { class: 'ob-back', type: 'button', onclick: opts.onBack },
          icon('chevronLeft', 17), el('span', { text: opts.backLabel || '뒤로' })),
        opts.right || null
      ),
      el('div', { class: 'ob-steps', 'aria-hidden': 'true' },
        el('i', { class: opts.step >= 1 ? 'on' : '' }),
        el('i', { class: opts.step >= 2 ? 'on' : '' })
      ),
      el('h1', { class: 'ob-title', text: opts.title }),
      opts.sub ? el('p', { class: 'ob-sub', text: opts.sub }) : null
    );
  }

  /* ── 1단계: 계정 만들기 ── */
  function signupView() {
    const inner = el('div', { class: 'ob-inner' });
    inner.appendChild(onboardHead({
      step: 1, backLabel: '로그인', title: '계정 만들기',
      sub: '1단계 · 로그인에 쓸 이메일과 비밀번호를 정해 주세요.',
      onBack: () => { app.view = 'login'; app.suError = null; app.suInfo = null; app.authError = null; app.authErrorDetail = null; app.authInfo = null; render(); },
    }));

    const card = el('div', { class: 'login-card lg' });
    card.appendChild(consentBlock(app.suConsent, {
      id: 'fb-su-consent', error: app.suConsentError,
      onChange: () => {
        if (allConsent(app.suConsent)) {
          app.suConsentError = null;
          const errEl = document.getElementById('fb-su-consent-error');
          if (errEl) errEl.hidden = true;
        }
      },
    }));
    card.appendChild(el('button', { class: 'btn btn-google btn-block', id: 'fb-su-google', type: 'button', onclick: onGoogleClick },
      googleLogo(19), 'Google 계정으로 계속하기'));
    card.appendChild(el('div', { class: 'divider' }, el('span', { text: '또는 이메일로' })));

    const emailInput = el('input', {
      class: 'input', id: 'fb-su-email', type: 'email', inputmode: 'email', autocomplete: 'email',
      placeholder: '이메일', 'aria-label': '이메일', value: app.suEmail || '',
    });
    const pwInput = el('input', {
      class: 'input', id: 'fb-su-password', type: 'password', autocomplete: 'new-password',
      placeholder: '비밀번호 (6자 이상)', 'aria-label': '비밀번호',
    });
    const pw2Input = el('input', {
      class: 'input', id: 'fb-su-password2', type: 'password', autocomplete: 'new-password',
      placeholder: '비밀번호 확인', 'aria-label': '비밀번호 확인',
    });
    const submitBtn = el('button', { class: 'btn btn-primary btn-block', id: 'fb-su-submit', type: 'submit' },
      app.authBusy ? '잠시만요…' : '계정 만들기');
    if (app.authBusy) submitBtn.disabled = true;

    const form = el('form', {
      class: 'auth-form', novalidate: true,
      onsubmit: (e) => { e.preventDefault(); onSignUpSubmit(emailInput.value, pwInput.value, pw2Input.value); },
    }, emailInput, pwInput, pw2Input, submitBtn);
    card.appendChild(form);

    if (app.suError) card.appendChild(el('div', { class: 'auth-msg error', role: 'alert', text: app.suError }));
    if (app.suInfo) card.appendChild(el('div', { class: 'auth-msg info', role: 'status', text: app.suInfo }));
    if (app.authInfo) card.appendChild(el('div', { class: 'auth-msg info', role: 'status', text: app.authInfo }));

    inner.appendChild(card);
    inner.appendChild(el('p', { class: 'ob-foot' },
      el('span', { text: '이미 계정이 있나요? ' }),
      el('button', { class: 'link-btn', type: 'button', onclick: () => { app.view = 'login'; app.suError = null; app.suInfo = null; app.suConsentError = null; render(); } }, '로그인')
    ));
    inner.appendChild(el('p', { class: 'ob-legal' },
      el('a', { href: './privacy.html', target: '_blank', rel: 'noopener', text: '개인정보 처리방침' }),
      el('span', { 'aria-hidden': 'true', text: ' · ' }),
      el('a', { href: './terms.html', target: '_blank', rel: 'noopener', text: '서비스 이용약관' })
    ));
    return el('div', { class: 'onboard' }, inner);
  }

  /* ── 2단계: 프로필(이름·아이콘·색) + 가족 공간 선택 ── */
  function onboardingView() {
    const inner = el('div', { class: 'ob-inner' });
    const email = (app.user && app.user.email) || '';
    const accountChip = el('span', { class: 'ob-account', title: email, text: email });

    // 참여 요청을 보낸 뒤 관리자 승인을 기다리는 화면
    if (app.myRequest && app.myRequest.status === 'pending') {
      inner.appendChild(onboardHead({
        step: 2, backLabel: '로그아웃', title: '가입 요청 보냄',
        sub: '관리자가 승인하면 이 계정으로 바로 들어올 수 있어요.',
        onBack: onSignOut, right: accountChip,
      }));
      inner.appendChild(el('section', { class: 'ob-card ob-pending', id: 'fb-pending-card' },
        el('span', { class: 'gate-sent-badge' }, icon('check', 16),
          el('span', { text: '요청 보냄 · ' + (app.myRequest.requested_name || app.onName || '새 가족') })),
        el('h2', { class: 'sheet-h3', text: '‘' + (app.myRequest.family_name || '가족 공간') + '’에 참여 요청을 보냈어요' }),
        el('p', { class: 'sheet-note', text: '관리자가 승인하면 이 계정으로 바로 들어올 수 있어요. 아직 승인 전이라면 잠시 뒤 아래 버튼으로 다시 확인해 주세요.' }),
        el('button', { class: 'btn btn-primary btn-block', id: 'fb-pending-check', type: 'button', disabled: app.pendingBusy, onclick: onCheckPending },
          icon('refresh', 17), app.pendingBusy ? '확인 중…' : '상태 다시 확인'),
        el('button', { class: 'btn btn-ghost btn-block', id: 'fb-pending-logout', type: 'button', onclick: onSignOut },
          icon('logout', 18), '다른 계정으로 로그인')
      ));
      return el('div', { class: 'onboard' }, inner);
    }

    inner.appendChild(onboardHead({
      step: 2, backLabel: '처음으로', title: '프로필과 가족 공간',
      sub: '2단계 · 이름과 아이콘을 고르고, 가족 공간을 만들거나 초대 코드로 참여해요.',
      onBack: onSignOut, right: accountChip,
    }));

    let pickedEmoji = app.onEmoji || DEFAULT_ICON;
    let pickedColor = app.onColor || DEFAULT_COLOR;

    const previewSlot = el('span', { class: 'ob-avatar-slot', id: 'fb-on-preview' });
    function refreshPreview() {
      previewSlot.replaceChildren(avatarNode({
        display_name: app.onName || '새 가족', color: pickedColor, avatar_emoji: pickedEmoji,
      }, 'lg'));
    }

    const nameInput = el('input', {
      class: 'input', id: 'fb-on-name', type: 'text', maxlength: '40', autocomplete: 'nickname',
      placeholder: '이름 (예: 지민)', 'aria-label': '이름', value: app.onName || '',
      oninput: (e) => { app.onName = e.target.value; refreshPreview(); },
    });

    const profileCard = el('section', { class: 'ob-card lg' },
      el('div', { class: 'ob-card-head' },
        previewSlot,
        el('div', { class: 'ob-card-headtext' },
          el('h2', { class: 'sheet-h3', text: '내 프로필' }),
          el('p', { class: 'field-hint', text: '보드에서 나를 나타내는 이름 · 아이콘 · 색이에요.' })
        )
      ),
      field('이름', nameInput),
      fieldGroup('아이콘 선택', iconPicker(pickedEmoji, (emo) => { pickedEmoji = emo; app.onEmoji = emo; refreshPreview(); })),
      fieldGroup('대표 색 선택', colorPicker(pickedColor, (hex) => { pickedColor = hex; app.onColor = hex; refreshPreview(); }))
    );
    refreshPreview();

    const famCard = el('section', { class: 'ob-card lg' });
    famCard.appendChild(el('h2', { class: 'sheet-h3', text: '가족 공간' }));

    const createTab = el('button', { class: 'ob-tab', id: 'fb-on-tab-create', type: 'button', role: 'tab' },
      icon('plus', 16), el('span', { text: '새 가족 공간 만들기' }));
    const joinTab = el('button', { class: 'ob-tab', id: 'fb-on-tab-join', type: 'button', role: 'tab' },
      icon('link', 16), el('span', { text: '초대 코드로 참여하기' }));
    famCard.appendChild(el('div', { class: 'ob-tabs', role: 'tablist', 'aria-label': '가족 공간 선택' }, createTab, joinTab));

    const familyNameInput = el('input', {
      class: 'input', id: 'fb-on-family', type: 'text', maxlength: '40', placeholder: '예: 행복한 우리집',
      'aria-label': '가족 공간 이름', value: app.onFamilyName || '',
      oninput: (e) => { app.onFamilyName = e.target.value; },
    });
    const codeInput = el('input', {
      class: 'input invite-code-input', id: 'fb-on-code', type: 'text', maxlength: '9', placeholder: 'ABCD-1234',
      'aria-label': '초대 코드', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false',
      value: app.onCode || '',
    });
    codeInput.addEventListener('input', () => {
      codeInput.value = normInviteCode(codeInput.value);
      app.onCode = codeInput.value;
    });

    const body = el('div', { class: 'ob-pane', id: 'fb-on-pane' });

    function paint() {
      const mode = app.onFamilyMode;
      createTab.classList.toggle('active', mode === 'create');
      joinTab.classList.toggle('active', mode === 'join' || mode === 'request');
      createTab.setAttribute('aria-selected', mode === 'create' ? 'true' : 'false');
      joinTab.setAttribute('aria-selected', mode === 'create' ? 'false' : 'true');
      const errorBox = el('div', { class: 'auth-msg error', role: 'alert', hidden: !app.onError, text: app.onError || '' });

      if (mode === 'create') {
        body.replaceChildren(
          field('가족 공간 이름', familyNameInput, '만들면 내가 관리자가 되어 가족을 초대할 수 있어요.'),
          el('button', { class: 'btn btn-primary btn-block', id: 'fb-on-submit', type: 'button', disabled: app.onBusy, onclick: onOnboardSubmit },
            icon('home', 17), app.onBusy ? '만드는 중…' : '가족 공간 만들고 시작하기'),
          errorBox
        );
      } else if (mode === 'join') {
        body.replaceChildren(
          field('초대 코드', codeInput, '관리자에게 받은 7일 · 1회용 초대 코드를 넣으면 바로 참여돼요.'),
          el('button', { class: 'btn btn-primary btn-block', id: 'fb-on-submit', type: 'button', disabled: app.onBusy, onclick: onOnboardSubmit },
            icon('check', 17), app.onBusy ? '참여하는 중…' : '초대 코드로 참여하기'),
          el('div', { class: 'ob-neutral' },
            el('span', { text: '초대 코드가 아직 없나요?' }),
            el('button', { class: 'link-btn', id: 'fb-on-request-mode', type: 'button',
              onclick: () => { app.onFamilyMode = 'request'; app.onError = null; render(); } }, '가족 코드로 참여 요청 보내기')
          ),
          errorBox
        );
      } else {
        body.replaceChildren(
          field('가족 코드 또는 초대 코드', codeInput, '가족 관리자가 알려 준 가족 코드를 넣으면 관리자에게 참여 요청을 보내요. 승인되면 들어올 수 있어요.'),
          el('button', { class: 'btn btn-primary btn-block', id: 'fb-on-submit', type: 'button', disabled: app.onBusy, onclick: onOnboardSubmit },
            icon('userPlus', 17), app.onBusy ? '보내는 중…' : '참여 요청 보내기'),
          el('div', { class: 'ob-neutral' },
            el('span', { text: '초대 코드가 있나요?' }),
            el('button', { class: 'link-btn', id: 'fb-on-back-join', type: 'button',
              onclick: () => { app.onFamilyMode = 'join'; app.onError = null; render(); } }, '초대 코드로 바로 참여하기')
          ),
          errorBox
        );
      }
    }

    createTab.addEventListener('click', () => { app.onFamilyMode = 'create'; app.onError = null; paint(); });
    joinTab.addEventListener('click', () => { app.onFamilyMode = 'join'; app.onError = null; paint(); });
    famCard.appendChild(body);
    paint();

    const consent = consentBlock(app.onConsent, {
      id: 'fb-on-consent', error: app.onConsentError,
      onChange: () => {
        if (allConsent(app.onConsent)) {
          app.onConsentError = null;
          const errEl = document.getElementById('fb-on-consent-error');
          if (errEl) errEl.hidden = true;
        }
      },
    });

    inner.append(profileCard, consent, famCard);
    inner.appendChild(el('p', { class: 'ob-foot' },
      el('span', { text: '다른 계정으로 로그인하려면 ' }),
      el('button', { class: 'link-btn', type: 'button', onclick: onSignOut }, '로그아웃')
    ));
    inner.appendChild(el('p', { class: 'ob-legal' },
      el('a', { href: './privacy.html', target: '_blank', rel: 'noopener', text: '개인정보 처리방침' }),
      el('span', { 'aria-hidden': 'true', text: ' · ' }),
      el('a', { href: './terms.html', target: '_blank', rel: 'noopener', text: '서비스 이용약관' })
    ));
    return el('div', { class: 'onboard' }, inner);
  }

  /* ── 온보딩 제출 ── */
  async function onOnboardSubmit() {
    if (app.onBusy) return;
    const displayName = String(app.onName || '').trim();
    const emoji = app.onEmoji || DEFAULT_ICON;
    const color = app.onColor || DEFAULT_COLOR;
    app.onError = null;

    if (!allConsent(app.onConsent)) {
      app.onConsentError = '필수 동의 항목을 모두 체크해야 계속할 수 있어요.';
      setConsentError('fb-on-consent', app.onConsentError);
      return;
    }
    app.onConsentError = null;

    if (!displayName) { app.onError = '이름을 입력해 주세요.'; render(); return; }
    if (app.onFamilyMode === 'create') {
      if (!String(app.onFamilyName || '').trim()) { app.onError = '가족 공간 이름을 입력해 주세요.'; render(); return; }
    } else if (!normInviteCode(app.onCode || '')) {
      app.onError = app.onFamilyMode === 'request' ? '가족 코드 또는 초대 코드를 입력해 주세요.' : '초대 코드를 입력해 주세요.';
      render(); return;
    }

    app.onBusy = true;
    render();
    try {
      if (app.onFamilyMode === 'create') {
        await app.store.createFamilyAndJoin({ family_name: app.onFamilyName, display_name: displayName, emoji, color });
        app.onBusy = false;
        resetOnboardingForm();
        await afterSignIn();
        toast('가족 공간을 만들었어요!', 'ok');
      } else if (app.onFamilyMode === 'join') {
        await app.store.redeemFamilyInvite(app.onCode, { display_name: displayName, emoji, color });
        app.onBusy = false;
        resetOnboardingForm();
        app.urlInviteCode = '';
        clearInviteParamFromUrl();
        await afterSignIn();
        toast('가족 공간에 참여했어요!', 'ok');
      } else {
        const req = await app.store.requestFamilyJoin(app.onCode, { display_name: displayName, emoji, color });
        app.onBusy = false;
        app.myRequest = req || { status: 'pending', requested_name: displayName, family_name: '가족 공간' };
        toast('참여 요청을 보냈어요.', 'ok');
        render();
      }
    } catch (err) {
      if (err && ['invite_not_found', 'invite_revoked', 'invite_expired', 'invite_used', 'validation', 'already_in_family'].indexOf(err.code) >= 0) console.warn('[가족 보드]', err.message);
      else console.error(err);
      app.onBusy = false;
      app.onError = friendlyError(err);
      render();
    }
  }

  async function onCheckPending() {
    if (app.pendingBusy) return;
    app.pendingBusy = true;
    render();
    try { await afterSignIn(); } catch (e) { console.warn(e); }
    app.pendingBusy = false;
    if (!app.me) {
      toast('아직 승인 전이에요. 관리자가 승인하면 바로 들어올 수 있어요.', 'info');
      if (document.getElementById('fb-app') && !app.me) render();
    }
  }

  async function onToggleAutoLogin(v) {
    app.autoLogin = !!v;
    try { await app.store.setAutoLogin(app.autoLogin); }
    catch (e) { console.warn(e); setAutoLoginPref(app.autoLogin); }
    toast(app.autoLogin ? '자동 로그인을 켰어요.' : '자동 로그인을 껐어요.', 'ok');
  }

  /* ── 인증 동작 ── */
  async function afterSignIn() {
    const session = await app.store.getSession();
    await handleAuth(session);
  }

  /* 로그인 상태를 저장소에서 다시 읽어 화면에 반영한다.
     부트 · onAuthChange(SIGNED_IN / INITIAL_SESSION / USER_UPDATED / TOKEN_REFRESHED)가
     동시에 불려도 한 번만 실행되도록 잠그고, 실패하면 조용히 넘기지 않고 로그인 화면에 오류를 표시한다. */
  let authSyncing = false;
  async function syncAuth(reason) {
    if (authSyncing) return;
    authSyncing = true;
    try {
      const session = await app.store.getSession();
      await handleAuth(session);
    } catch (err) {
      console.error('[가족 보드] 로그인 상태를 확인하지 못했어요 (' + (reason || 'sync') + ')', err);
      app.authBusy = false;
      app.authError = friendlyError(err);
      app.authErrorDetail = (err && (err.code || err.message)) ? String(err.code || err.message) : null;
      if (!app.me && !app.user) render();
    } finally {
      authSyncing = false;
    }
  }

  async function onSignInSubmit(email, password) {
    if (app.authBusy) return;
    app.lastEmail = String(email || '').trim();
    app.authError = null; app.authErrorDetail = null; app.authInfo = null;
    const e = cleanEmail(email);
    if (!e) { app.authError = '이메일을 입력해 주세요.'; render(); return; }
    if (!isEmailShape(e)) { app.authError = '이메일 형식을 확인해 주세요.'; render(); return; }
    if (!password) { app.authError = '비밀번호를 입력해 주세요.'; render(); return; }

    app.authBusy = true;
    render();
    try {
      await app.store.signInWithEmail(e, password);
      app.authBusy = false;
      await afterSignIn();
    } catch (err) {
      console.error(err);
      app.authBusy = false;
      app.authError = friendlyError(err);
      const s = await app.store.getSession().catch(() => null);
      if (s && s.member) { await handleAuth(s); return; }
      render();
    }
  }

  async function onSignUpSubmit(email, password, password2) {
    if (app.authBusy) return;
    app.suEmail = String(email || '').trim();
    app.suError = null; app.suInfo = null;
    if (!allConsent(app.suConsent)) {
      app.suConsentError = '필수 동의 항목을 모두 체크해야 계정을 만들 수 있어요.';
      setConsentError('fb-su-consent', app.suConsentError);
      return;
    }
    app.suConsentError = null;
    const e = cleanEmail(email);
    if (!isEmailShape(e)) { app.suError = '이메일 형식을 확인해 주세요.'; render(); return; }
    if (!password || String(password).length < 6) { app.suError = '비밀번호는 6자 이상이어야 해요.'; render(); return; }
    if (String(password) !== String(password2 || '')) { app.suError = '비밀번호 확인이 일치하지 않아요.'; render(); return; }

    app.authBusy = true;
    render();
    try {
      const data = await app.store.signUpWithEmail(e, password);
      app.authBusy = false;
      if (app.mode === 'supabase' && data && data.session === null) {
        app.suInfo = '가입 확인 메일을 보냈어요. 메일의 인증 링크를 누른 뒤 로그인해 주세요.';
        render();
        return;
      }
      await afterSignIn();
    } catch (err) {
      console.error(err);
      app.authBusy = false;
      app.suError = friendlyError(err);
      render();
    }
  }

  async function onGoogleClick() {
    app.authError = null; app.authErrorDetail = null; app.authInfo = null;
    if (app.view === 'signup' && !app.me && !app.user && !allConsent(app.suConsent)) {
      app.suConsentError = '필수 동의 항목을 모두 체크해야 계정을 만들 수 있어요.';
      setConsentError('fb-su-consent', app.suConsentError);
      return;
    }
    if (app.view === 'signup') app.suConsentError = null;
    if (app.mode === 'demo') {
      toast('체험 모드에서는 Google 로그인 대신 이메일로 계정을 만들어 주세요.', 'info');
      return;
    }
    if (app.authBusy) return;
    app.authBusy = true;
    render();
    try {
      await app.store.signInWithGoogle(); // 성공하면 Google 화면으로 이동(리다이렉트)
    } catch (err) {
      console.error(err);
      app.authBusy = false;
      app.authError = friendlyError(err);
      render();
    }
  }

  async function onSignOut() {
    // onAuthChange(SIGNED_OUT) 가 중복 동작하지 않도록 먼저 비웁니다.
    app.me = null; app.user = null; app.family = null; app.myRequest = null;
    app.view = 'login';
    app.authError = null; app.authErrorDetail = null; app.authInfo = null; app.suError = null; app.suInfo = null;
    app.suConsent = emptyConsent(); app.suConsentError = null;
    app.folderId = null; app.filterMember = 'all'; app.filterType = 'all'; app.search = '';
    app.members = []; app.folders = []; app.posts = []; app.invites = []; app.joinRequests = [];
    resetOnboardingForm();
    closeSheet(); closeLightbox();
    try { await app.store.signOut(); } catch (e) { console.warn(e); }
    const s = await app.store.getSession().catch(() => ({ member: null, user: null, family: null }));
    await handleAuth(s || { member: null, user: null, family: null });
  }

  async function handleAuth(result) {
    const member = result && result.member;
    const user = result && result.user;
    const family = result && result.family;
    if (member) {
      app.me = member;
      app.user = user || null;
      app.family = family || null;
      app.myRequest = null;
      app.authError = null; app.authErrorDetail = null; app.authInfo = null; app.authBusy = false;
      app.suError = null; app.suInfo = null;
      app.suConsent = emptyConsent(); app.suConsentError = null;
      app.onConsent = emptyConsent(); app.onConsentError = null;
      app.onBusy = false; app.onError = null;
      app.view = 'login';
      app.urlInviteCode = '';
      clearInviteParamFromUrl();
      app.autoLogin = getAutoLoginPref();
      try { await loadData(); }
      catch (err) { console.error(err); toast(friendlyError(err), 'error'); }
      render();
      return;
    }
    app.me = null;
    app.family = null;
    app.members = []; app.folders = []; app.posts = []; app.invites = []; app.joinRequests = [];
    if (user) {
      app.user = user;
      app.authBusy = false;
      app.onBusy = false;
      if (app.urlInviteCode) { app.onFamilyMode = 'join'; app.onCode = app.urlInviteCode; }
      try { app.myRequest = await app.store.getMyJoinRequest(user.id); }
      catch (e) { app.myRequest = null; }
      render();
      return;
    }
    app.user = null;
    app.myRequest = null;
    app.authBusy = false;
    app.autoLogin = getAutoLoginPref();
    render();
  }

  function memberById(id) { return app.members.find((m) => m.id === id) || GHOST_MEMBER; }
  function colorOf(member) { return isHexColor(member && member.color) ? member.color : '#1D5D78'; }
  function folderById(id) { return app.folders.find((f) => f.id === id) || null; }

  function folderPath(folderId) {
    const chain = [];
    let cur = folderById(folderId);
    let guard = 0;
    while (cur && guard < 50) {
      chain.unshift(cur);
      cur = cur.parent_id ? folderById(cur.parent_id) : null;
      guard += 1;
    }
    return chain;
  }

  function folderPathLabel(folderId) {
    return folderPath(folderId).map((f) => f.name).join(' / ');
  }

  function descendantFolderIds(folderId) {
    const out = [folderId];
    for (let i = 0; i < out.length; i += 1) {
      const cur = out[i];
      app.folders.forEach((f) => { if (f.parent_id === cur && out.indexOf(f.id) < 0) out.push(f.id); });
    }
    return out;
  }

  // 폴더 트리(깊이 우선) — 들여쓰기 표시용 depth 포함
  function folderTree() {
    const out = [];
    const walk = (parentId, depth) => {
      const kids = app.folders
        .filter((f) => (f.parent_id || null) === parentId)
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      kids.forEach((f) => {
        out.push({ folder: f, depth });
        if (depth < 20) walk(f.id, depth + 1);
      });
    };
    walk(null, 0);
    return out;
  }

  function fillFolderSelect(select, selectedId) {
    select.replaceChildren();
    folderTree().forEach(({ folder: f }) => {
      select.appendChild(el('option', { value: f.id, text: folderPathLabel(f.id) }));
    });
    if (selectedId && app.folders.some((f) => f.id === selectedId)) select.value = selectedId;
    else if (select.options.length) select.selectedIndex = 0;
  }

  async function loadData() {
    // 불러올 때마다 보관 기간이 지난 비고정 글을 먼저 자동 정리 (고정 글은 제외)
    if (app.me && app.store && typeof app.store.purgeExpiredPosts === 'function') {
      try { await app.store.purgeExpiredPosts(); } catch (e) { console.warn('[가족 보드] 만료 글 정리 실패', e); }
    }
    const [members, folders, posts] = await Promise.all([
      app.store.listMembers(), app.store.listFolders(), app.store.listPosts(),
    ]);
    app.members = members || [];
    app.folders = folders || [];
    app.posts = posts || [];
    await hydrateUrls();
    if (app.folderId && !folderById(app.folderId)) app.folderId = null;
    if (app.filterMember !== 'all' && !app.members.some((m) => m.id === app.filterMember)) app.filterMember = 'all';
    if (app.me) {
      const fresh = app.members.find((m) => m.id === app.me.id);
      if (fresh) app.me = fresh;
    }
  }

  // 첨부마다 미리보기/다운로드 URL 을 붙여 둡니다 (_url)
  async function hydrateUrls() {
    const atts = app.posts.reduce((acc, p) => acc.concat(p.attachments || []), []);
    await Promise.all(atts.map(async (att) => {
      if (att._url) return;
      try { att._url = await app.store.getUrl(att); }
      catch (err) { console.warn('[가족 보드] 첨부 링크를 불러오지 못했어요', err); att._url = null; }
    }));
  }

  async function refreshAll() {
    await loadData();
    render();
  }

  /* ══════════════════════════════════════════════════════════════════════════
     5. 보드 화면
     ══════════════════════════════════════════════════════════════════════════ */

  function scopePosts() {
    return app.folderId ? app.posts.filter((p) => p.folder_id === app.folderId) : app.posts.slice();
  }

  function postMatches(post) {
    if (app.filterMember !== 'all' && post.author_id !== app.filterMember) return false;
    const atts = post.attachments || [];
    if (app.filterType === 'text' && atts.length > 0) return false;
    if (app.filterType === 'image' && !atts.some((a) => a.kind === 'image')) return false;
    if (app.filterType === 'video' && !atts.some((a) => a.kind === 'video')) return false;
    if (app.filterType === 'file' && !atts.some((a) => a.kind === 'file')) return false;
    const q = app.search.trim().toLowerCase();
    if (q) {
      const hay = [post.title, post.body, memberById(post.author_id).display_name]
        .concat(atts.map((a) => a.file_name))
        .join(' ')
        .toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }

  function visibleFolders() {
    const parent = app.folderId || null;
    const q = app.search.trim().toLowerCase();
    return app.folders
      .filter((f) => (f.parent_id || null) === parent)
      .filter((f) => app.filterMember === 'all' || f.author_id === app.filterMember)
      .filter((f) => !q ||
        f.name.toLowerCase().indexOf(q) >= 0 ||
        memberById(f.author_id).display_name.toLowerCase().indexOf(q) >= 0)
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  }

  function visiblePosts() {
    return scopePosts().filter(postMatches).sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return String(b.created_at).localeCompare(String(a.created_at));
    });
  }

  /* 가족 탭의 패널(#family-panel)은 자체 스크롤 레이어(position:fixed)다 — 문서 맨 위(=표지)가 아니라
     패널의 맨 위로 올려야 한다. (패널이 없는 단독 미리보기에서는 window.scrollTo(0, 0)) */
  function scrollFamilyTop() {
    const panel = document.getElementById('family-panel');
    if (panel) { try { panel.scrollTop = 0; } catch (e) { /* 무시 */ } return; }
    try { window.scrollTo(0, 0); } catch (e) { /* 무시 */ }
  }

  let navClickGuardUntil = 0;

  function navigateFolder(id) {
    app.folderId = id || null;
    render();
    scrollFamilyTop();
    /* 폴더를 여는 탭이 연달아(더블탭 등으로) 들어와 새 화면의 엉뚱한 버튼을 누르지 않도록 잠깐 클릭을 막는다 */
    navClickGuardUntil = Date.now() + 380;
  }

  function bindNavClickGuard() {
    document.addEventListener('click', (e) => {
      if (Date.now() >= navClickGuardUntil) return;
      if (!e.target || !e.target.closest || !e.target.closest('#family-panel')) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }

  function boardView() {
    const wrap = el('div', { class: 'board' });
    wrap.appendChild(topbar());
    wrap.appendChild(memberBar());
    wrap.appendChild(searchRow());
    wrap.appendChild(crumbsBar());
    const feed = el('div', { class: 'feed', id: 'fb-feed' });
    fillFeed(feed);
    wrap.appendChild(feed);
    /* v10: 떠 있는 +글쓰기 버튼은 없다 — 대신 빈 곳을 두 번 누르면 글쓰기 시트가 열린다(하단 힌트). */
    return wrap;
  }

  /* 빈 곳 두 번 누르기 안내 (한 줄 힌트) */
  function tapHint() {
    return el('p', { class: 'tap-hint', id: 'fb-tap-hint', role: 'note' },
      icon('plus', 14),
      el('span', { text: '빈 곳을 두 번 눌러 새 글 쓰기' })
    );
  }

  /* ── 빈 곳 두 번 눌러 새 글 쓰기 (v10) ────────────────────────────────
     떠 있는 +글쓰기 버튼을 없애고, 가족 보드의 빈 곳을 두 번 누르면 글쓰기 시트를 연다.
     버튼·링킬·입력칸·글/폴더 카드·칩·시트·라이트박스·헤더/탭바 위에서는 동작하지 않는다.
     데스크톱은 dblclick, iOS·모바일은 320ms 안 25px 안의 두 번 탭(touchend). ── */
  const DBL_BLOCKED = 'button, a, input, textarea, select, label, [role="button"], .post, .post-card, .folder, .folder-card, .chip, .seg, .searchbox, .searchrow, .crumbs, .att-thumb, .att-grid, .att-video, .att-file, .empty-actions, .empty .btn, .sheet, .sheet-panel, .sheet-backdrop, #fb-sheet-root, #fb-lightbox, .fab, .fb-fab, .me-pill, .app-head, .tabs-wrap, .tabs, .folder-add, img, video, audio';

  function composeTargetBlocked(target) {
    if (!target || !target.closest) return true;
    return !!target.closest(DBL_BLOCKED);
  }
  function composeAllowed(target) {
    if (!app.me) return false;
    if (Date.now() < navClickGuardUntil) return false;     /* 폴더를 연 직후 연속 탭은 무시 */
    const panel = document.getElementById('family-panel');
    if (!panel || panel.hidden) return false;          /* 통합 PWA: ‘가족’ 탭이 보일 때만 */
    if (!target || !target.closest || !target.closest('#family-panel')) return false;
    const sheetRoot = document.getElementById('fb-sheet-root');
    if (sheetRoot && sheetRoot.children.length) return false;
    const lb = document.getElementById('fb-lightbox');
    if (lb && !lb.hidden) return false;
    return !composeTargetBlocked(target);
  }
  let lastComposeAt = 0;
  function composeFromDoubleTap(target) {
    const now = Date.now();
    if (now - lastComposeAt < 450) return;              /* dblclick + 두 번 탭 중복 방지 */
    lastComposeAt = now;
    openComposer({});
  }
  let dblTapStart = null, dblLastTap = null;
  function bindDoubleTapCompose() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    /* 데스크톱: 더블클릭 */
    document.addEventListener('dblclick', (e) => {
      if (!composeAllowed(e.target)) return;
      composeFromDoubleTap(e.target);
    });
    /* iOS·모바일: 두 번 탭 */
    document.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) { dblTapStart = null; return; }
      const t = e.touches[0];
      dblTapStart = { x: t.clientX, y: t.clientY, at: Date.now(), target: e.target };
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (!dblTapStart) return;
      const t = e.touches && e.touches[0];
      if (!t) { dblTapStart = null; return; }
      if (Math.abs(t.clientX - dblTapStart.x) > 12 || Math.abs(t.clientY - dblTapStart.y) > 12) dblTapStart = null;
    }, { passive: true });
    document.addEventListener('touchcancel', () => { dblTapStart = null; }, { passive: true });
    document.addEventListener('touchend', (e) => {
      const st = dblTapStart; dblTapStart = null;
      if (!st) { dblLastTap = null; return; }
      if (e.touches && e.touches.length) { dblLastTap = null; return; }   /* 핀치 등 멀티터치 */
      const ch = e.changedTouches && e.changedTouches[0];
      if (!ch) return;
      if (!composeAllowed(st.target)) { dblLastTap = null; return; }
      const now = Date.now();
      if (now - st.at > 400) return;
      const prev = dblLastTap;
      if (prev && now - prev.at <= 320 && Math.abs(st.x - prev.x) < 25 && Math.abs(st.y - prev.y) < 25) {
        dblLastTap = null;
        /* 두 번째 탭의 합성 click 이 방금 열린 시트 배경을 눌러 닫어 버리지 않게 기본 동작을 막는다 */
        if (e.cancelable && e.preventDefault) e.preventDefault();
        composeFromDoubleTap(st.target);
      } else {
        dblLastTap = { at: now, x: st.x, y: st.y };
      }
    }, { passive: false });
  }

  function topbar() {
    const me = app.me;
    const famName = (app.family && app.family.name) || '가족 보드';
    return el('header', { class: 'app-head' },
      el('div', { class: 'topbar' },
        el('div', { class: 'brand' },
          el('span', { class: 'brand-mark', 'aria-hidden': 'true' }, icon('home', 18)),
          el('div', { class: 'brand-text' },
            el('span', { class: 'brand-eyebrow', text: '가족 보드' }),
            el('span', { class: 'brand-name', id: 'fb-family-name', text: famName, title: famName })
          )
        ),
        el('div', { class: 'topbar-right' },
          el('button', {
            class: 'me-pill', id: 'fb-me-pill', type: 'button', title: '내 계정',
            'aria-label': '내 계정 (' + me.display_name + ')', onclick: openAccountSheet,
          },
            avatarNode(me, 'sm'),
            el('span', { class: 'me-pill-name', text: me.display_name }),
            icon('chevronRight', 14)
          )
        )
      )
    );
  }

  function memberBar() {
    const scoped = scopePosts();
    const counts = new Map();
    scoped.forEach((p) => counts.set(p.author_id, (counts.get(p.author_id) || 0) + 1));
    const chips = el('div', { class: 'chips', role: 'tablist', 'aria-label': '가족 구성원별 보기' });
    chips.appendChild(memberChip('all', '전체', scoped.length, null));
    app.members.forEach((m) => chips.appendChild(memberChip(m.id, m.display_name, counts.get(m.id) || 0, m)));
    return el('div', { class: 'memberbar' }, chips);
  }

  function memberChip(id, label, count, member) {
    const active = app.filterMember === id;
    const color = member ? colorOf(member) : (cssVar('--sea') || '#1D5D78');
    const style = active ? { 'background-color': color, color: contrastInk(color) } : null;
    return el('button', {
      class: 'chip' + (active ? ' active' : ''),
      type: 'button', role: 'tab', 'aria-selected': active ? 'true' : 'false', style,
      onclick: () => { app.filterMember = id; render(); },
    },
      member
        ? avatarNode(member, 'sm')
        : el('span', { class: 'avatar avatar-sm', style: { 'background-color': color, color: contrastInk(color) }, 'aria-hidden': 'true' }, icon('users', 13)),
      el('span', { class: 'chip-name', text: label }),
      el('span', { class: 'chip-count', text: String(count) })
    );
  }

  let searchTimer = null;
  function onSearchInput(e) {
    const value = e.target.value;
    app.search = value;
    const clearBtn = e.target.parentElement ? e.target.parentElement.querySelector('.search-clear') : null;
    if (clearBtn) clearBtn.hidden = !value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const feed = document.getElementById('fb-feed');
      if (feed) fillFeed(feed);
    }, 90);
  }

  function searchRow() {
    const input = el('input', {
      id: 'fb-search', type: 'search', autocomplete: 'off',
      placeholder: '제목 · 내용 · 파일 이름 · 가족 이름 검색', 'aria-label': '검색',
      value: app.search, oninput: onSearchInput,
    });
    const clearBtn = el('button', {
      class: 'search-clear', type: 'button', 'aria-label': '검색어 지우기', hidden: !app.search,
      onclick: () => {
        app.search = '';
        const inp = document.getElementById('fb-search');
        if (inp) inp.value = '';
        clearBtn.hidden = true;
        const feed = document.getElementById('fb-feed');
        if (feed) fillFeed(feed);
        if (inp) inp.focus();
      },
    }, icon('x', 15));
    const box = el('div', { class: 'searchbox' }, icon('search', 18), input, clearBtn);

    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': '종류별 보기' });
    [['all', '전체'], ['text', '글'], ['image', '사진'], ['video', '동영상'], ['file', '파일']].forEach(([val, label]) => {
      seg.appendChild(el('button', {
        class: 'seg-btn' + (app.filterType === val ? ' active' : ''),
        type: 'button', 'aria-pressed': app.filterType === val ? 'true' : 'false',
        onclick: () => { app.filterType = val; render(); },
      }, label));
    });
    return el('div', { class: 'searchrow' }, box, seg);
  }

  function crumbsBar() {
    const bar = el('nav', { class: 'crumbs', 'aria-label': '폴더 경로' });
    if (!app.folderId) {
      bar.appendChild(el('span', { class: 'crumb-current', text: '전체 보기' }));
      return bar;
    }
    bar.appendChild(el('button', { class: 'crumb', type: 'button', onclick: () => navigateFolder(null) }, '전체'));
    const chain = folderPath(app.folderId);
    chain.forEach((f, i) => {
      bar.appendChild(el('span', { class: 'crumb-sep', 'aria-hidden': 'true', text: '›' }));
      if (i === chain.length - 1) bar.appendChild(el('span', { class: 'crumb-current', text: f.name }));
      else bar.appendChild(el('button', { class: 'crumb', type: 'button', onclick: () => navigateFolder(f.id) }, f.name));
    });
    return bar;
  }

  function fillFeed(feed) {
    feed.replaceChildren(...buildFeedNodes());
  }

  function buildFeedNodes() {
    const nodes = [];
    const q = app.search.trim();
    const folders = visibleFolders();
    const posts = visiblePosts();

    // 새로 만든 가족 공간의 첫 화면 (폴더 0 · 글 0)
    const pristine = !q && !app.folderId && app.filterMember === 'all' && app.filterType === 'all'
      && app.folders.length === 0 && app.posts.length === 0;
    if (pristine) {
      nodes.push(firstRunEmpty());
      nodes.push(tapHint());
      return nodes;
    }

    if (q) {
      nodes.push(el('p', { class: 'search-note', text: '‘' + q + '’ 검색 결과 · 폴더 ' + folders.length + '개, 글 ' + posts.length + '개' }));
    }

    // ── 폴더 구역 ──
    if (!q || folders.length) {
      nodes.push(el('div', { class: 'sec-head' },
        el('h2', { class: 'sec-title', text: app.folderId ? '하위 폴더' : '폴더' }),
        el('span', { class: 'sec-count', text: String(folders.length) })
      ));
      const grid = el('div', { class: 'folder-grid' });
      folders.forEach((f) => grid.appendChild(folderCard(f)));
      if (!q) {
        grid.appendChild(el('div', { class: 'folder-card add' },
          el('button', { class: 'folder-add', type: 'button', onclick: () => openFolderSheet({ parentId: app.folderId }) },
            icon('folderPlus', 22), '새 폴더')
        ));
      }
      nodes.push(grid);
    }

    // ── 글 구역 ──
    nodes.push(el('div', { class: 'sec-head' },
      el('h2', { class: 'sec-title', text: app.folderId ? '이 폴더의 글' : (q ? '검색된 글' : '모든 폴더의 글') }),
      el('span', { class: 'sec-count', text: String(posts.length) })
    ));
    if (posts.length) {
      const list = el('div', { class: 'posts' });
      posts.forEach((p) => list.appendChild(postCard(p)));
      nodes.push(list);
    } else {
      nodes.push(emptyPostsState(q));
    }
    nodes.push(tapHint());
    return nodes;
  }

  // 새 가족 공간을 막 만든 사람을 위한 첫 화면
  function firstRunEmpty() {
    const admin = app.me && app.me.role === 'admin';
    return el('div', { class: 'empty empty-first', id: 'fb-first-run' },
      el('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '📷' }),
      el('p', { class: 'empty-title', text: '아직 올라온 글이 없어요' }),
      el('p', { class: 'empty-text', text: '첫 폴더를 만들고 사진이나 이야기를 올려 보세요. 빈 곳을 두 번 누르면 새 글을 쓸 수 있어요. 가족을 초대하면 함께 채울 수 있어요.' }),
      el('div', { class: 'empty-actions' },
        el('button', { class: 'btn btn-primary btn-sm', id: 'fb-first-folder', type: 'button', onclick: () => openFolderSheet({ parentId: null }) }, icon('folderPlus', 16), '새 폴더 만들기'),
        admin ? el('button', { class: 'btn btn-ghost btn-sm', id: 'fb-first-invite', type: 'button', onclick: () => openInviteSheet({}) }, icon('userPlus', 16), '가족 초대하기') : null
      )
    );
  }

  function emptyPostsState(q) {
    if (q) {
      return el('div', { class: 'empty' },
        el('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '🔍' }),
        el('p', { class: 'empty-title', text: '검색 결과가 없어요' }),
        el('p', { class: 'empty-text', text: '다른 낱말로 찾아보거나 검색어를 지워 보세요.' })
      );
    }
    if (app.filterMember !== 'all' || app.filterType !== 'all') {
      return el('div', { class: 'empty' },
        el('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '🍃' }),
        el('p', { class: 'empty-title', text: '조건에 맞는 글이 없어요' }),
        el('p', { class: 'empty-text', text: '위의 가족 이름이나 종류 필터를 ‘전체’로 바꿔 보세요.' })
      );
    }
    return el('div', { class: 'empty' },
      el('span', { class: 'empty-emoji', 'aria-hidden': 'true', text: '📷' }),
      el('p', { class: 'empty-title', text: app.folderId ? '이 폴더가 아직 비어 있어요' : '아직 올라온 글이 없어요' }),
      el('p', { class: 'empty-text', text: '빈 곳을 두 번 누르면 새 글을 쓸 수 있어요. 가족에게 보여 주고 싶은 사진이나 이야기를 올려 보세요.' }),
      app.folderId ? null : el('div', { class: 'empty-actions' },
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => openFolderSheet({ parentId: app.folderId }) }, icon('folderPlus', 16), '폴더 만들기')
      )
    );
  }

  function folderCard(f) {
    const author = memberById(f.author_id);
    const mine = app.me && f.author_id === app.me.id;
    const admin = app.me && app.me.role === 'admin';
    const canManage = mine || admin;
    const postCount = app.posts.filter((p) => p.folder_id === f.id).length;
    const subCount = app.folders.filter((x) => x.parent_id === f.id).length;
    const canDelete = admin || (mine && postCount === 0 && subCount === 0);
    const counts = [];
    if (postCount) counts.push('글 ' + postCount);
    if (subCount) counts.push('폴더 ' + subCount);
    if (!counts.length) counts.push('비어 있음');

    const card = el('div', { class: 'folder-card', style: { '--mcolor': colorOf(author) } },
      el('button', { class: 'folder-open', type: 'button', 'aria-label': f.name + ' 폴더 열기', onclick: () => navigateFolder(f.id) },
        el('span', { class: 'folder-ic' }, icon('folder', 21)),
        el('span', { class: 'folder-name', text: f.name }),
        el('span', { class: 'folder-meta' }, avatarNode(author, 'sm'), el('span', { text: author.display_name + ' · ' + counts.join(' · ') }))
      )
    );
    if (canManage) {
      card.appendChild(el('div', { class: 'folder-actions' },
        el('button', {
          class: 'folder-act', type: 'button', title: '이름·위치 바꾸기', 'aria-label': f.name + ' 이름 변경',
          onclick: (e) => { e.stopPropagation(); openFolderSheet({ folder: f }); },
        }, icon('pencil', 14)),
        el('button', {
          class: 'folder-act danger', type: 'button',
          title: canDelete ? '폴더 삭제' : '안에 글이나 하위 폴더가 있는 폴더는 관리자만 삭제할 수 있어요',
          'aria-label': f.name + ' 삭제', disabled: !canDelete,
          onclick: (e) => { e.stopPropagation(); deleteFolderFlow(f); },
        }, icon('trash', 14))
      ));
    }
    return card;
  }

  /* ── 보관 기간 배지 — 고정 글은 ‘고정 · 보관’, 비고정 글은 ‘D-7 … 오늘 만료’ ── */
  function postExpiresAt(post) {
    if (post.pinned) return null;
    const t = Date.parse(post.expires_at || '');
    if (Number.isFinite(t)) return t;
    const fallback = Date.parse(defaultExpiresAt(post.created_at));
    return Number.isFinite(fallback) ? fallback : null;
  }

  function retentionBadge(post) {
    if (post.pinned) {
      return el('span', { class: 'pin-badge', title: '고정한 글은 자동으로 삭제되지 않아요' },
        icon('pin', 13), '고정 · 보관');
    }
    const exp = postExpiresAt(post);
    if (exp === null) return null;
    const remain = exp - Date.now();
    const days = Math.ceil(remain / DAY_MS);
    const urgent = remain <= DAY_MS;   // 1일 이하 남으면 강조
    const label = days <= 0 ? '오늘 만료' : ('D-' + days);
    return el('span', {
      class: 'keep-badge' + (urgent ? ' urgent' : ''),
      dataset: { expiresAt: new Date(exp).toISOString(), daysLeft: String(Math.max(0, days)), urgent: urgent ? '1' : '0' },
      title: (urgent ? '곧 자동 삭제돼요 · ' : '고정하지 않으면 자동 삭제돼요 · ') + fmtDate(new Date(exp).toISOString()) + ' 만료',
    }, icon('clock', 12), label);
  }

  /* ── 글 카드 ── */
  function postCard(post) {
    const author = memberById(post.author_id);
    const mine = app.me && post.author_id === app.me.id;
    const admin = app.me && app.me.role === 'admin';
    const canEdit = mine || admin;
    const mcolor = colorOf(author);
    const card = el('article', {
      class: 'post', dataset: { postId: post.id },
      style: { '--mcolor': mcolor, '--mcolor-ink': contrastInk(mcolor) },
    });

    card.appendChild(el('div', { class: 'post-head' },
      avatarNode(author, 'md'),
      el('div', { class: 'post-by' },
        el('div', { class: 'post-by-line' },
          el('span', { class: 'author-name', text: author.display_name }),
          author.role === 'admin' ? el('span', { class: 'role-chip', text: '관리자' }) : null,
          mine ? el('span', { class: 'mine-chip', text: '나' }) : null
        ),
        el('div', { class: 'post-meta', text: fmtDate(post.created_at) + (post.updated_at && post.updated_at !== post.created_at ? ' · 수정됨' : '') })
      ),
      retentionBadge(post)
    ));

    // 최상위(전체) 보기에서는 어느 폴더의 글인지 표시
    if (!app.folderId) {
      const folder = folderById(post.folder_id);
      if (folder) {
        card.appendChild(el('button', { class: 'folder-chip', type: 'button', onclick: () => navigateFolder(folder.id) },
          icon('folder', 13), folderPathLabel(folder.id)));
      }
    }

    if (post.title) card.appendChild(el('h3', { class: 'post-title', text: post.title }));
    if (post.body) card.appendChild(el('p', { class: 'post-body', text: post.body }));

    const atts = attachmentsNode(post);
    if (atts) card.appendChild(atts);

    const acts = [];
    if (canEdit) acts.push(el('button', { class: 'act-btn', type: 'button', onclick: () => openComposer({ post }) }, icon('pencil', 15), '수정'));
    if (admin) acts.push(el('button', { class: 'act-btn', type: 'button', onclick: () => togglePin(post) }, icon('pin', 15), post.pinned ? '고정 해제' : '고정'));
    if (canEdit) acts.push(el('button', { class: 'act-btn danger', type: 'button', onclick: () => deletePostFlow(post) }, icon('trash', 15), '삭제'));
    if (acts.length) card.appendChild(el('div', { class: 'post-foot' }, acts));

    return card;
  }

  function attachmentNode(post, att) {
    if (att.kind === 'image') {
      const img = el('img', { alt: att.file_name, loading: 'lazy', decoding: 'async' });
      if (att._url) img.src = att._url;
      else img.classList.add('att-missing');
      return el('button', {
        class: 'att-thumb', type: 'button', 'aria-label': att.file_name + ' 크게 보기',
        onclick: () => openLightbox(post, att),
      }, img);
    }
    if (att.kind === 'video') {
      const video = el('video', { controls: true, playsinline: true, preload: 'metadata' });
      if (att._url) video.src = att._url;
      return el('div', { class: 'att-video' }, video);
    }
    const link = el('a', {
      class: 'att-file', target: '_blank', rel: 'noopener',
      href: att._url || '#',
      download: app.mode === 'demo' ? att.file_name : null,
      onclick: (e) => {
        if (!att._url) { e.preventDefault(); toast('파일 링크를 아직 불러오지 못했어요.', 'error'); }
        else if (app.mode === 'demo' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          // blob URL 은 새 탭 대신 바로 저장되도록
        }
      },
    },
      el('span', { class: 'file-ic' }, icon('file', 20)),
      el('span', { class: 'file-info' },
        el('span', { class: 'file-name', text: att.file_name }),
        el('span', { class: 'file-size', text: fmtSize(att.file_size) + ' · ' + kindLabel(att.kind) })
      ),
      icon('download', 18)
    );
    return link;
  }

  function attachmentsNode(post) {
    const atts = post.attachments || [];
    if (!atts.length) return null;
    const images = atts.filter((a) => a.kind === 'image');
    const videos = atts.filter((a) => a.kind === 'video');
    const files = atts.filter((a) => a.kind !== 'image' && a.kind !== 'video');
    const wrap = el('div', { class: 'atts' });
    if (images.length) {
      wrap.appendChild(el('div', { class: 'att-grid', dataset: { count: String(images.length) } },
        images.map((a) => attachmentNode(post, a))));
    }
    videos.forEach((v) => wrap.appendChild(attachmentNode(post, v)));
    if (files.length) wrap.appendChild(el('div', { class: 'att-files' }, files.map((f) => attachmentNode(post, f))));
    return wrap;
  }

  async function togglePin(post) {
    if (post.pinned) {
      const created = Date.parse(post.created_at || '');
      const ageDays = Number.isFinite(created) ? Math.floor((Date.now() - created) / DAY_MS) : -1;
      const extra = ageDays >= RETENTION_DAYS
        ? ' 이 글은 이미 올린 지 ' + ageDays + '일이 지났지만, 고정을 풀면 그 시점부터 새로 ' + RETENTION_DAYS + '일이 주어져요.'
        : '';
      const ok = await askConfirm({
        title: '고정을 풀까요?',
        message: '고정을 풀면 이 글과 첨부파일은 자동 삭제 대상이 돼요. 고정을 푼 지 ' + RETENTION_DAYS + '일 뒤 자동으로 삭제되며, 삭제된 글과 파일은 되돌릴 수 없어요.' + extra,
        okLabel: '고정 풀기',
        danger: false,
      });
      if (!ok) return;
    }
    try {
      await app.store.updatePost(post.id, { pinned: !post.pinned });
      toast(post.pinned
        ? ('고정을 풀었어요. ' + RETENTION_DAYS + '일 뒤 자동 삭제돼요.')
        : '상단에 고정했어요. 고정한 글은 자동 삭제되지 않아요.', 'ok');
      await refreshAll();
    } catch (err) { toast(friendlyError(err), 'error'); }
  }

  /* ── 라이트박스 (사진이 여러 장이면 옆으로 밀어 다음·이전) ── */
  let lbState = null;

  function lbItemsFor(post, att) {
    const list = ((post && post.attachments) || []).filter((a) => a && (a.kind === 'image' || a.kind === 'video'));
    if (!list.length) return att ? [att] : [];
    if (att && list.indexOf(att) < 0) return [att].concat(list);
    return list;
  }

  function openLightbox(post, att) {
    const lb = document.getElementById('fb-lightbox');
    if (!lb) return;
    const items = lbItemsFor(post, att);
    if (!items.length) return;
    let index = att ? items.indexOf(att) : 0;
    if (index < 0) index = 0;
    const multi = items.length > 1;
    const author = memberById(post.author_id);

    const nameEl = el('span', { class: 'lb-name' });
    const countEl = multi ? el('span', { class: 'lb-count lg-clear', id: 'fb-lb-count', 'aria-live': 'polite' }) : null;
    const saveSlot = el('span', { class: 'lb-save' });
    const closeBtn = el('button', { class: 'lb-btn lg-clear', type: 'button', 'aria-label': '닫기', onclick: closeLightbox }, icon('x', 19));

    const track = el('div', { class: 'lb-track' });
    const slides = items.map((it) => el('div', { class: 'lb-slide' },
      it.kind === 'video'
        ? el('video', { class: 'lb-media', controls: true, playsinline: true, preload: 'metadata', src: it._url || '' })
        : el('img', { class: 'lb-media', alt: it.file_name, src: it._url || '', draggable: 'false' })
    ));
    slides.forEach((sl) => track.appendChild(sl));

    const stage = el('div', { class: 'lb-stage' + (multi ? ' multi' : '') }, track);
    if (multi) {
      stage.appendChild(el('button', { class: 'lb-nav lb-prev lg-clear', type: 'button', 'aria-label': '이전 사진', onclick: (e) => { e.stopPropagation(); lbGo(-1); } }, icon('chevronLeft', 22)));
      stage.appendChild(el('button', { class: 'lb-nav lb-next lg-clear', type: 'button', 'aria-label': '다음 사진', onclick: (e) => { e.stopPropagation(); lbGo(1); } }, icon('chevronRight', 22)));
    }

    const dots = multi ? el('div', { class: 'lb-dots', role: 'group', 'aria-label': '사진 선택' }) : null;
    if (dots) {
      items.forEach((it, i) => dots.appendChild(el('button', {
        class: 'lb-dot', type: 'button', 'aria-label': (i + 1) + '번째 사진 보기',
        onclick: (e) => { e.stopPropagation(); lbGoTo(i, true); },
      }, el('i'))));
    }

    const metaEl = el('span', { class: 'lb-meta' });
    const wrap = el('div', { class: 'lb-wrap' + (multi ? ' multi' : '') },
      el('header', { class: 'lb-bar' },
        nameEl, countEl,
        el('span', { class: 'lb-actions' }, saveSlot, closeBtn)
      ),
      stage,
      dots,
      el('footer', { class: 'lb-foot' },
        avatarNode(author, 'sm'),
        el('span', { class: 'lb-who', text: author.display_name + ' · ' + fmtDate(post.created_at) }),
        metaEl
      )
    );
    lb.replaceChildren(wrap);
    lb.hidden = false;
    document.documentElement.classList.add('fb-lb-open');

    lbState = { post, items, index, multi, track, stage, slides, nameEl, countEl, dots, saveSlot, metaEl, lb, justSwiped: 0 };

    stage.addEventListener('click', (e) => {
      if (Date.now() - (lbState ? lbState.justSwiped : 0) < 400) return;
      const t = e.target;
      if (t === stage || t === track || (t && t.classList && t.classList.contains('lb-slide'))) closeLightbox();
    });
    lbBindSwipe(lbState);
    lbPaint(false);
    closeBtn.focus({ preventScroll: true });
    /* v13: 가족 라이트박스의 clear 유리 조작(.lb-btn/.lb-nav/.lb-count)을 WebGL2 엔진에 붙인다 */
    try{ if(window.LiquidGlassMount){ window.LiquidGlassMount.refresh(); window.LiquidGlassMount.nudge('clear', 320); } }catch(e){}
  }

  function lbPaint(animate) {
    const st = lbState;
    if (!st) return;
    const i = st.index;
    const it = st.items[i];
    if (!animate) {
      st.track.style.transition = 'none';
      st.track.style.transform = 'translate3d(' + (-i * 100) + '%, 0, 0)';
      void st.track.offsetWidth;          /* 레이아웃을 확정해 다음 애니메이션이 여기서 출발하게 */
      st.track.style.transition = '';
    } else {
      st.track.style.transition = '';
      st.track.style.transform = 'translate3d(' + (-i * 100) + '%, 0, 0)';
    }
    st.nameEl.textContent = it.file_name || '';
    if (st.countEl) st.countEl.textContent = (i + 1) + ' / ' + st.items.length;
    if (st.dots) {
      Array.prototype.forEach.call(st.dots.children, (d, k) => {
        d.classList.toggle('active', k === i);
        if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
      });
    }
    if (st.metaEl) st.metaEl.textContent = fmtSize(it.file_size) + (it.kind === 'video' ? ' · 동영상' : '');
    st.saveSlot.replaceChildren(it._url
      ? el('a', { class: 'lb-btn lg-clear', href: it._url, download: app.mode === 'demo' ? it.file_name : null, target: '_blank', rel: 'noopener' }, icon('download', 17), '저장')
      : el('span'));
    st.slides.forEach((sl, k) => {
      const v = sl.querySelector('video');
      if (!v) return;
      if (k === i && it.kind === 'video') { try { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* 무시 */ } }
      else { try { v.pause(); } catch (e) { /* 무시 */ } }
    });
    st.stage.classList.toggle('at-start', i === 0);
    st.stage.classList.toggle('at-end', i === st.items.length - 1);
  }

  function lbGoTo(i, animate) {
    const st = lbState;
    if (!st || !st.multi) return;
    const n = st.items.length;
    const next = ((i % n) + n) % n;
    if (next === st.index) { lbPaint(true); return; }
    st.index = next;
    lbPaint(animate !== false);
  }
  function lbGo(delta) { if (lbState) lbGoTo(lbState.index + delta, true); }

  /* 좌우로 밀기: 손가락이 수평으로 45px 넘게, 세로보다 1.4배 이상일 때만 넘긴다.
     두 손가락(핀치줌)은 건드리지 않고, 슬라이드 중에는 track 을 손가락을 따라 움직여 보여 준다. */
  function lbBindSwipe(st) {
    const stage = st.stage;
    const track = st.track;
    let drag = null;
    const canStart = (target) => !(target && target.closest && target.closest('button, a, video, input, select, textarea'));
    const begin = (x, y, target) => {
      if (!st.multi || !canStart(target)) { drag = null; return; }
      drag = { x: x, y: y, dx: 0, dy: 0, axis: '', w: stage.clientWidth || 1 };
    };
    const step = (x, y) => {
      if (!drag) return false;
      const dx = x - drag.x, dy = y - drag.y;
      if (!drag.axis) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return false;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (drag.axis === 'x') track.style.transition = 'none';
      }
      if (drag.axis !== 'x') return false;
      drag.dx = dx; drag.dy = dy;
      const edge = (st.index === 0 && dx > 0) || (st.index === st.items.length - 1 && dx < 0);
      const shown = edge ? dx * 0.32 : dx;      /* 양 끝에서는 고무줄처럼 조금만 따라온다 */
      track.style.transform = 'translate3d(calc(' + (-st.index * 100) + '% + ' + shown + 'px), 0, 0)';
      return true;
    };
    const finish = (ev, cancelled) => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.axis !== 'x') return;
      track.style.transition = '';
      const dx = d.dx, dy = d.dy;
      const swipe = !cancelled && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4;
      st.justSwiped = Date.now();
      if (swipe) lbGoTo(st.index + (dx < 0 ? 1 : -1), true);
      else lbPaint(true);
      if (ev && ev.cancelable && ev.preventDefault) ev.preventDefault();
    };

    /* 터치: 한 손가락만 */
    stage.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) { drag = null; return; }
      const t = e.touches[0];
      begin(t.clientX, t.clientY, e.target);
    }, { passive: true });
    stage.addEventListener('touchmove', (e) => {
      if (!drag) return;
      if (!e.touches || e.touches.length !== 1) { drag = null; return; }
      const t = e.touches[0];
      if (step(t.clientX, t.clientY) && e.cancelable && e.preventDefault) e.preventDefault();
    }, { passive: false });
    stage.addEventListener('touchend', (e) => { finish(e, false); }, { passive: false });
    stage.addEventListener('touchcancel', (e) => { finish(e, true); }, { passive: true });

    /* 마우스 드래그(데스크톱) — 가로로 밀기 시작했을 때만 포인터를 잡는다.
       (누르자마자 잡으면 평범한 클릭의 target 이 stage 로 바뀌어 사진을 닫아 버린다) */
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button != null && e.button !== 0) return;
      begin(e.clientX, e.clientY, e.target);
      if (drag) drag.pointerId = e.pointerId;
    });
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !drag) return;
      if (step(e.clientX, e.clientY) && !drag.captured) {
        drag.captured = true;
        try { stage.setPointerCapture(drag.pointerId); } catch (err) { /* 무시 */ }
      }
    });
    const pEnd = (e) => {
      if (e.pointerType === 'touch') return;
      finish(e, e.type === 'pointercancel');
    };
    stage.addEventListener('pointerup', pEnd);
    stage.addEventListener('pointercancel', pEnd);
  }

  function closeLightbox() {
    const lb = document.getElementById('fb-lightbox');
    if (!lb) return;
    lb.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch (e) { /* 무시 */ } });
    lbState = null;
    lb.replaceChildren();
    lb.hidden = true;
    document.documentElement.classList.remove('fb-lb-open');
    try{ if(window.LiquidGlassMount) window.LiquidGlassMount.refresh(); }catch(e){}
  }

  /* ══════════════════════════════════════════════════════════════════════════
     6. 시트(모달)
     ══════════════════════════════════════════════════════════════════════════ */

  let sheetLocked = false;
  let sheetCloseHook = null;

  function openSheet(opts) {
    const root = document.getElementById('fb-sheet-root');
    if (!root) return null;
    closeSheet();
    sheetLocked = false;
    const title = opts.title || '';
    const backdrop = el('div', {
      class: 'sheet-backdrop',
      onmousedown: (e) => { if (e.target === backdrop) tryCloseSheet(); },
    });
    const panel = el('section', {
      class: 'sheet-panel' + (opts.wide ? ' wide' : ''),
      role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
    });
    const head = el('header', { class: 'sheet-head' },
      el('div', null,
        el('h2', { class: 'sheet-title', text: title }),
        opts.subtitle ? el('p', { class: 'sheet-sub', text: opts.subtitle }) : null
      ),
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': '닫기', onclick: () => tryCloseSheet() }, icon('x', 18))
    );
    const body = el('div', { class: 'sheet-body' });
    appendChild(body, opts.content);
    panel.append(head, body);
    backdrop.appendChild(panel);
    root.replaceChildren(backdrop);
    document.documentElement.classList.add('fb-sheet-open');
    const first = panel.querySelector('input:not([type="hidden"]):not([disabled]), textarea, select');
    if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } }, 30);
    return { panel, body };
  }

  function tryCloseSheet() {
    if (sheetLocked) return;
    closeSheet();
  }

  function closeSheet() {
    const root = document.getElementById('fb-sheet-root');
    if (!root) return;
    const wasOpen = root.children.length > 0;
    root.replaceChildren();
    document.documentElement.classList.remove('fb-sheet-open');
    sheetLocked = false;
    const hook = sheetCloseHook;
    sheetCloseHook = null;
    if (wasOpen && hook) { try { hook(); } catch (e) { /* 무시 */ } }
  }

  // 확인 창 (Promise<boolean>)
  function askConfirm(opts) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        closeSheet();
        resolve(val);
      };
      closeSheet();
      // closeSheet 이 sheetCloseHook 을 지우므로, open 뒤에 훅을 다시 건다.
      const okBtn = el('button', { class: 'btn ' + (opts.danger === false ? 'btn-primary' : 'btn-danger'), type: 'button', onclick: () => finish(true) }, opts.okLabel || '삭제');
      const cancelBtn = el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => finish(false) }, opts.cancelLabel || '취소');
      openSheet({
        title: opts.title || '확인',
        content: [
          el('p', { class: 'confirm-msg', text: opts.message || '' }),
          el('div', { class: 'sheet-actions' }, cancelBtn, okBtn),
        ],
      });
      sheetCloseHook = () => { if (!done) { done = true; resolve(false); } };
    });
  }

  /* ── 폴더 만들기/바꾸기 ── */
  function openFolderSheet(opts) {
    const options = opts || {};
    const folder = options.folder || null;
    const isEdit = !!folder;
    if (!app.me) return;

    const nameInput = el('input', {
      class: 'input', type: 'text', maxlength: '80', placeholder: '예: 여름 휴가 사진', 'aria-label': '폴더 이름',
    });
    nameInput.value = folder ? folder.name : '';

    const parentSelect = el('select', { class: 'input', 'aria-label': '폴더 위치' });
    parentSelect.appendChild(el('option', { value: '', text: '최상위 (전체 보기)' }));
    const excluded = folder ? new Set(descendantFolderIds(folder.id)) : new Set();
    folderTree().forEach(({ folder: f, depth }) => {
      if (excluded.has(f.id)) return;
      parentSelect.appendChild(el('option', { value: f.id, text: '\u3000'.repeat(depth) + f.name }));
    });
    const initialParent = isEdit ? (folder.parent_id || '') : ((options.parentId !== undefined && options.parentId !== null) ? options.parentId : (app.folderId || ''));
    parentSelect.value = initialParent;
    if (parentSelect.value !== initialParent) parentSelect.value = '';

    const errorBox = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const submitBtn = el('button', { class: 'btn btn-primary', type: 'button' }, isEdit ? '저장' : '만들기');
    const cancelBtn = el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => tryCloseSheet() }, '취소');

    async function submit() {
      const name = nameInput.value.trim();
      if (!name) { errorBox.textContent = '폴더 이름을 입력해 주세요.'; errorBox.hidden = false; return; }
      submitBtn.disabled = true;
      try {
        const parent_id = parentSelect.value || null;
        if (isEdit) await app.store.updateFolder(folder.id, { name, parent_id });
        else await app.store.createFolder({ name, parent_id, author_id: app.me.id });
        closeSheet();
        toast(isEdit ? '폴더를 저장했어요.' : '폴더를 만들었어요.', 'ok');
        if (!isEdit && (parent_id || null) !== (app.folderId || null)) app.folderId = parent_id || null;
        await refreshAll();
      } catch (err) {
        console.error(err);
        submitBtn.disabled = false;
        errorBox.textContent = friendlyError(err);
        errorBox.hidden = false;
      }
    }
    submitBtn.addEventListener('click', submit);
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });

    openSheet({
      title: isEdit ? '폴더 바꾸기' : '새 폴더',
      subtitle: isEdit ? '이름이나 위치를 바꿀 수 있어요.' : null,
      content: [
        el('p', { class: 'sheet-note', text: '폴더는 가족 누구나 만들 수 있어요. 만든 사람의 색이 폴더 옆에 표시돼요.' }),
        field('폴더 이름', nameInput),
        field('위치', parentSelect),
        errorBox,
        el('div', { class: 'sheet-actions' }, cancelBtn, submitBtn),
      ],
    });
  }

  async function deleteFolderFlow(folder) {
    const ids = descendantFolderIds(folder.id);
    const postCount = app.posts.filter((p) => ids.indexOf(p.folder_id) >= 0).length;
    const subCount = ids.length - 1;
    const extras = [];
    if (postCount) extras.push('글 ' + postCount + '개');
    if (subCount) extras.push('하위 폴더 ' + subCount + '개');
    const ok = await askConfirm({
      title: '‘' + folder.name + '’ 폴더를 삭제할까요?',
      message: extras.length ? ('안에 있는 ' + extras.join(', ') + '(첨부파일 포함)도 함께 삭제돼요. 되돌릴 수 없어요.') : '빈 폴더예요. 삭제할까요?',
      okLabel: '폴더 삭제',
    });
    if (!ok) return;
    try {
      await app.store.deleteFolder(folder.id);
      toast('폴더를 삭제했어요.', 'ok');
      if (app.folderId && ids.indexOf(app.folderId) >= 0) app.folderId = null;
      await refreshAll();
    } catch (err) { toast(friendlyError(err), 'error'); }
  }

  async function deletePostFlow(post) {
    const attCount = (post.attachments || []).length;
    const what = '이 글' + (attCount ? '과 첨부파일 ' + attCount + '개' : '');
    const ok = await askConfirm({
      title: '이 글을 삭제할까요?',
      message: what + '가 영구적으로 삭제되고 되돌릴 수 없어요.'
        + (attCount ? ' 올린 사진·파일도 함께 지워져요.' : '')
        + (post.pinned ? ' 고정된 글도 함께 삭제돼요.' : ''),
      okLabel: '영구 삭제',
    });
    if (!ok) return;
    try {
      await app.store.deletePost(post.id);
      toast('글을 삭제했어요.', 'ok');
      await refreshAll();
    } catch (err) { toast(friendlyError(err), 'error'); }
  }

  /* ── 글쓰기 / 글 수정 시트 ── */
  function openComposer(opts) {
    const options = opts || {};
    const post = options.post || null;
    const isEdit = !!post;
    if (!app.me) return;

    if (!app.folders.length) {
      toast('먼저 폴더를 하나 만들어 주세요.', 'info');
      openFolderSheet({ parentId: app.folderId });
      return;
    }

    const admin = app.me.role === 'admin';
    let workingPost = post;
    let existing = isEdit ? (post.attachments || []).slice() : [];
    const removedExisting = new Map();   // id -> 첨부 (저장할 때 실제로 지움)
    let pending = [];       // { key, file, url }
    let busy = false;
    let createdInThisSheet = false;

    const folderSelect = el('select', { class: 'input', 'aria-label': '폴더' });
    fillFolderSelect(folderSelect, (post && post.folder_id) || options.folderId || app.folderId || null);

    const titleInput = el('input', { class: 'input', type: 'text', maxlength: '200', placeholder: '제목 (선택)', 'aria-label': '제목' });
    titleInput.value = post ? (post.title || '') : '';
    const bodyInput = el('textarea', { class: 'input', rows: '5', maxlength: '20000', placeholder: '가족에게 남길 이야기를 적어 주세요', 'aria-label': '내용' });
    bodyInput.value = post ? (post.body || '') : '';

    const fileInput = el('input', {
      type: 'file', multiple: true, hidden: true,
      onchange: (e) => {
        addFiles(Array.from(e.target.files || []));
        e.target.value = '';
      },
    });
    const addFilesBtn = el('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => fileInput.click() },
      icon('upload', 18), '사진 · 동영상 · 파일 추가');

    const pendingList = el('div', { class: 'pending-list', 'aria-live': 'polite' });
    const existingList = el('div', { class: 'pending-list' });
    const existingWrap = el('div', { class: 'field' },
      el('span', { class: 'field-label', text: '이미 올라간 첨부' }),
      existingList
    );

    // 파일·미디어 업로드 전 확인 (파일을 추가했을 때만 표시·필수)
    const uploadConfirm = el('input', { type: 'checkbox', id: 'fb-upload-confirm' });
    const uploadConfirmBox = el('label', { class: 'upload-confirm', id: 'fb-upload-confirm-box', for: 'fb-upload-confirm', hidden: true },
      uploadConfirm,
      el('span', { class: 'upload-confirm-text' },
        el('b', { class: 'upload-confirm-title', text: '파일 업로드 전 확인 (필수)' }),
        el('span', { class: 'upload-confirm-line', text: '① 올리는 파일은 같은 가족 공간 구성원에게만 공개돼요.' }),
        el('span', { class: 'upload-confirm-line', text: '② 주민등록번호·비밀번호 등 민감한 개인정보가 담긴 파일은 올리지 마세요.' }),
        el('span', { class: 'upload-confirm-line', text: '③ 고정하지 않으면 ' + RETENTION_DAYS + '일 뒤 자동 삭제돼요.' }),
        el('span', { class: 'upload-confirm-line', text: '④ 파일 1개당 최대 ' + MAX_FILE_MB + 'MB까지 올릴 수 있어요.' })
      )
    );
    uploadConfirm.addEventListener('change', () => {
      if (uploadConfirm.checked) uploadConfirmBox.classList.remove('needs-check');
    });
    const removedNote = el('p', { class: 'composer-removed-note', id: 'fb-composer-removed-note', role: 'status', hidden: true });

    const errorBox = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const progressBar = el('i');
    const progressText = el('span', { class: 'progress-text' });
    const progressWrap = el('div', { class: 'progress-wrap', hidden: true },
      el('div', { class: 'progress' }, progressBar), progressText);

    let pinCheck = null;
    let pinRow = null;
    if (admin) {
      pinCheck = el('input', { type: 'checkbox' });
      pinCheck.checked = post ? !!post.pinned : false;
      pinRow = el('label', { class: 'check-row' }, pinCheck, '상단에 고정 (관리자)');
    }

    const composerNote = el('p', { class: 'composer-note', id: 'fb-composer-note' },
      icon('clock', 13),
      el('span', { text: '고정하지 않은 글·파일은 ' + RETENTION_DAYS + '일 후 자동 삭제돼요 · 파일 1개 최대 ' + MAX_FILE_MB + 'MB · ' }),
      el('a', { href: './privacy.html', target: '_blank', rel: 'noopener', text: '개인정보 처리방침' }),
      el('span', { text: ' · ' }),
      el('a', { href: './terms.html', target: '_blank', rel: 'noopener', text: '이용약관' })
    );

    const submitBtn = el('button', { class: 'btn btn-primary', type: 'button' }, isEdit ? '저장' : '올리기');
    const cancelBtn = el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => tryCloseSheet() }, '취소');

    const form = el('div', { class: 'auth-form' },
      field('폴더', folderSelect),
      field('제목', titleInput),
      field('내용', bodyInput, '사진·동영상·파일은 아래 버튼으로 여러 개 한 번에 올릴 수 있어요.'),
      addFilesBtn,
      fileInput,
      pendingList,
      uploadConfirmBox,
      existingWrap,
      removedNote,
      pinRow,
      composerNote,
      errorBox,
      progressWrap,
      el('div', { class: 'sheet-actions' }, cancelBtn, submitBtn)
    );

    openSheet({
      title: isEdit ? '글 수정' : '새 글 쓰기',
      subtitle: isEdit ? '폴더를 바꾸면 글이 그 폴더로 옮겨져요.' : null,
      content: form,
    });

    // 시트가 닫힐 때(취소·바깥 클릭) 미리보기 object URL 정리
    sheetCloseHook = () => {
      pending.forEach((p) => { if (p.url) { try { URL.revokeObjectURL(p.url); } catch (e) { /* 무시 */ } } });
      pending = [];
    };

    renderPending();
    renderExisting();

    function showError(msg, kind) {
      errorBox.textContent = msg;
      errorBox.dataset.kind = kind || '';
      errorBox.hidden = false;
      try { errorBox.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 무시 */ }
    }
    function hideError() { errorBox.hidden = true; errorBox.dataset.kind = ''; }

    function setProgress(fraction, text) {
      progressWrap.hidden = false;
      progressBar.style.width = Math.round(Math.max(0, Math.min(1, fraction)) * 100) + '%';
      progressText.textContent = text || '';
    }

    function addFiles(files) {
      if (busy) return;
      const tooBig = [];
      let added = 0;
      files.forEach((f) => {
        if (f.size > MAX_FILE_BYTES) { tooBig.push(f.name || '파일'); return; }
        const kind = kindOfFile(f);
        pending.push({
          key: uid('u'), file: f,
          url: kind === 'image' ? URL.createObjectURL(f) : null,
        });
        added += 1;
      });
      if (added > 0) {
        // 새 파일을 추가하면 업로드 확인 체크를 다시 해제
        uploadConfirm.checked = false;
        uploadConfirmBox.classList.remove('needs-check');
      }
      if (tooBig.length) {
        const msg = '파일이 너무 커요. 1개 최대 ' + MAX_FILE_MB + 'MB까지 올릴 수 있어요: '
          + tooBig.slice(0, 2).join(', ') + (tooBig.length > 2 ? ' 외' : '');
        showError(msg, 'size');
        toast(msg, 'error');
      } else if (errorBox.dataset.kind === 'size') {
        hideError();
      }
      renderPending();
    }

    function removePending(key) {
      if (busy) return;
      const idx = pending.findIndex((p) => p.key === key);
      if (idx < 0) return;
      if (pending[idx].url) { try { URL.revokeObjectURL(pending[idx].url); } catch (e) { /* 무시 */ } }
      pending.splice(idx, 1);
      renderPending();
    }

    function renderPending() {
      pendingList.replaceChildren(...pending.map((item) => {
        const kind = kindOfFile(item.file);
        const thumb = item.url
          ? el('span', { class: 'up-thumb' }, el('img', { src: item.url, alt: '' }))
          : el('span', { class: 'up-thumb' }, icon(kind === 'video' ? 'video' : 'file', 20));
        return el('div', { class: 'up-item' },
          thumb,
          el('span', { class: 'up-info' },
            el('span', { class: 'up-name', text: item.file.name || '이름 없는 파일' }),
            el('span', { class: 'up-size', text: fmtSize(item.file.size) + ' · ' + kindLabel(kind) })
          ),
          el('button', {
            class: 'up-remove', type: 'button', 'aria-label': (item.file.name || '파일') + ' 빼기', disabled: busy,
            onclick: () => removePending(item.key),
          }, icon('x', 15))
        );
      }));
      uploadConfirmBox.hidden = pending.length === 0;
      if (pending.length === 0) {
        uploadConfirm.checked = false;
        uploadConfirmBox.classList.remove('needs-check');
      }
    }

    function renderExisting() {
      existingList.replaceChildren(...existing.map((att) => {
        const kind = att.kind || 'file';
        const thumb = (kind === 'image' && att._url)
          ? el('span', { class: 'up-thumb' }, el('img', { src: att._url, alt: '' }))
          : el('span', { class: 'up-thumb' }, icon(kind === 'video' ? 'video' : 'file', 20));
        return el('div', { class: 'up-item' },
          thumb,
          el('span', { class: 'up-info' },
            el('span', { class: 'up-name', text: att.file_name }),
            el('span', { class: 'up-size', text: fmtSize(att.file_size) + ' · ' + kindLabel(kind) })
          ),
          el('button', {
            class: 'up-remove', type: 'button', 'aria-label': att.file_name + ' 삭제', disabled: busy,
            onclick: () => {
              if (busy) return;
              existing = existing.filter((a) => a.id !== att.id);
              removedExisting.set(att.id, att);
              renderExisting();
            },
          }, icon('trash', 15))
        );
      }));
      existingWrap.hidden = existing.length === 0;
      removedNote.hidden = removedExisting.size === 0;
      if (removedExisting.size) {
        removedNote.textContent = '저장하면 뺀 첨부 ' + removedExisting.size + '개가 영구 삭제돼요. (취소하면 삭제되지 않아요)';
      }
    }

    function setBusy(v) {
      busy = v;
      sheetLocked = v;
      submitBtn.disabled = v;
      cancelBtn.disabled = v;
      addFilesBtn.disabled = v;
      folderSelect.disabled = v;
      titleInput.disabled = v;
      bodyInput.disabled = v;
      if (pinCheck) pinCheck.disabled = v;
      uploadConfirm.disabled = v;
      submitBtn.textContent = v ? '올리는 중…' : (isEdit || createdInThisSheet ? '저장' : '올리기');
      renderPending();
      renderExisting();
    }

    async function submit() {
      if (busy) return;
      const folder_id = folderSelect.value;
      const title = titleInput.value.trim();
      const body = bodyInput.value.trim();
      const pinned = pinCheck ? pinCheck.checked : (workingPost ? !!workingPost.pinned : false);

      if (!folder_id) { showError('폴더를 선택해 주세요.'); return; }
      if (!title && !body && pending.length === 0 && existing.length === 0) {
        showError('제목이나 내용, 또는 올릴 파일을 하나 이상 넣어 주세요.');
        return;
      }
      if (pending.length > 0 && !uploadConfirm.checked) {
        uploadConfirmBox.classList.add('needs-check');
        showError('파일을 올리려면 ‘파일 업로드 전 확인 (필수)’ 항목에 체크해 주세요. (공개 범위 · 민감정보 금지 · ' + RETENTION_DAYS + '일 자동 삭제 · ' + MAX_FILE_MB + 'MB 제한)');
        try { uploadConfirmBox.scrollIntoView({ block: 'center' }); } catch (e) { /* 무시 */ }
        return;
      }

      hideError();
      setBusy(true);
      try {
        if (!workingPost) {
          workingPost = await app.store.createPost({ folder_id, author_id: app.me.id, title, body, pinned: false });
          createdInThisSheet = true;
          if (pinned && admin) {
            try { workingPost = Object.assign({}, workingPost, await app.store.updatePost(workingPost.id, { pinned: true })); }
            catch (e) { console.warn('[가족 보드] 고정 설정 실패', e); }
          }
        } else {
          const patch = { folder_id, title, body };
          if (admin) patch.pinned = pinned;
          const updated = await app.store.updatePost(workingPost.id, patch);
          workingPost = Object.assign({}, workingPost, updated, { attachments: workingPost.attachments || [] });
        }

        // 지우기로 표시한 기존 첨부 삭제 (성공한 것부터 목록에서 지워 재시도 시 중복 삭제를 막음)
        for (const att of Array.from(removedExisting.values())) {
          await app.store.deleteAttachment(att);
          removedExisting.delete(att.id);
        }

        // 새 파일들 순서대로 업로드 (진행률 표시)
        const queue = pending.slice();
        const totalBytes = queue.reduce((sum, item) => sum + (item.file.size || 1), 0) || 1;
        let doneBytes = 0;
        let doneCount = 0;
        setProgress(0, queue.length ? ('올리는 중… 0/' + queue.length) : '저장 중…');
        for (const item of queue) {
          const before = doneBytes;
          await app.store.uploadAttachment(workingPost, item.file, (fraction) => {
            const overall = Math.min(1, (before + (item.file.size || 1) * Math.max(0, Math.min(1, fraction))) / totalBytes);
            setProgress(overall, '올리는 중… ' + (doneCount + 1) + '/' + queue.length + ' · ' + (item.file.name || '파일'));
          });
          doneBytes += (item.file.size || 1);
          doneCount += 1;
          setProgress(doneBytes / totalBytes, '올리는 중… ' + doneCount + '/' + queue.length + ' · ' + (item.file.name || '파일'));
          pending = pending.filter((p) => p.key !== item.key);
          if (item.url) { try { URL.revokeObjectURL(item.url); } catch (e) { /* 무시 */ } }
          renderPending();
        }
        if (queue.length) setProgress(1, '완료!');

        sheetLocked = false;
        sheetCloseHook = null;
        closeSheet();
        toast(isEdit ? '저장했어요.' : '올렸어요.', 'ok');
        await refreshAll();
      } catch (err) {
        console.error(err);
        setBusy(false);
        progressWrap.hidden = true;
        let msg = friendlyError(err);
        if (createdInThisSheet && !isEdit) msg += ' (글은 이미 만들어졌어요. 다시 누르면 남은 파일만 올라가요.)';
        showError(msg);
        try { await refreshAll(); } catch (e) { /* 무시 */ }
      }
    }

    submitBtn.addEventListener('click', submit);
    // Ctrl/Cmd+Enter 로 바로 올리기
    bodyInput.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit(); });
  }


  /* ── 자동 로그인 스위치 (로그인 화면·내 계정 공용) ── */
  function switchRow(opts) {
    let cur = !!opts.checked;
    const btn = el('button', {
      class: 'switch' + (cur ? ' on' : ''), type: 'button', role: 'switch',
      id: opts.id || null, 'aria-checked': cur ? 'true' : 'false',
      'aria-label': opts.label || '자동 로그인',
    }, el('span', { class: 'switch-knob', 'aria-hidden': 'true' }));
    btn.addEventListener('click', async () => {
      cur = !cur;
      btn.classList.toggle('on', cur);
      btn.setAttribute('aria-checked', cur ? 'true' : 'false');
      if (opts.onToggle) {
        try { await opts.onToggle(cur); } catch (e) { console.warn(e); }
      }
    });
    return el('div', { class: 'switch-row' },
      el('div', { class: 'switch-text' },
        el('span', { class: 'switch-label', text: opts.label }),
        opts.hint ? el('span', { class: 'switch-hint', text: opts.hint }) : null
      ),
      btn
    );
  }

  /* ── 프로필 아이콘 · 대표 색 선택 (온보딩·내 계정 공용) ── */
  function iconPicker(selected, onSelect) {
    const current = String(selected || '').trim();
    const grid = el('div', { class: 'icon-grid', role: 'radiogroup', 'aria-label': '아이콘 선택' });
    PROFILE_ICONS.forEach((emo) => {
      const btn = el('button', {
        class: 'icon-opt' + (current === emo ? ' active' : ''), type: 'button', role: 'radio',
        'aria-checked': current === emo ? 'true' : 'false', 'aria-label': '아이콘 ' + emo, dataset: { emoji: emo },
      }, el('span', { class: 'icon-opt-emoji', 'aria-hidden': 'true', text: emo }));
      btn.addEventListener('click', () => {
        grid.querySelectorAll('.icon-opt').forEach((b) => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
        });
        if (onSelect) onSelect(emo);
      });
      grid.appendChild(btn);
    });
    return grid;
  }

  function colorPicker(selected, onSelect) {
    const current = String(selected || '').toUpperCase();
    const row = el('div', { class: 'color-swatches', role: 'radiogroup', 'aria-label': '대표 색 선택' });
    MEMBER_PALETTE.forEach((hex) => {
      const btn = el('button', {
        class: 'swatch' + (current === hex ? ' active' : ''), type: 'button', role: 'radio',
        'aria-checked': current === hex ? 'true' : 'false', 'aria-label': '색 ' + hex,
        dataset: { color: hex }, style: { 'background-color': hex },
      });
      btn.addEventListener('click', () => {
        row.querySelectorAll('.swatch').forEach((b) => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
        });
        if (onSelect) onSelect(hex);
      });
      row.appendChild(btn);
    });
    return row;
  }

  /* ── 내 계정 시트 ── */
  function openAccountSheet() {
    if (!app.me) return;
    const me = app.me;
    const admin = me.role === 'admin';
    const color = colorOf(me);
    const famName = (app.family && app.family.name) || '가족 공간';

    let pickedEmoji = String(me.avatar_emoji || '').trim();
    let pickedColor = color;

    const avatarSlot = el('span', { class: 'acc-avatar-slot' });
    function refreshAvatar() {
      avatarSlot.replaceChildren(avatarNode({
        display_name: me.display_name, color: pickedColor, avatar_emoji: pickedEmoji,
      }, 'lg'));
    }
    refreshAvatar();

    const nameInput = el('input', {
      class: 'input', id: 'fb-acc-name', type: 'text', maxlength: '40',
      placeholder: '이름', 'aria-label': '내 이름', value: me.display_name,
    });
    const icons = iconPicker(pickedEmoji, (emo) => { pickedEmoji = emo; refreshAvatar(); });
    const colors = colorPicker(pickedColor, (hex) => { pickedColor = hex; refreshAvatar(); });
    const saveBtn = el('button', { class: 'btn btn-primary btn-block btn-sm', id: 'fb-acc-save', type: 'button' }, '프로필 저장');
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        await app.store.updateOwnProfile({
          display_name: nameInput.value, avatar_emoji: pickedEmoji, color: pickedColor,
        });
        toast('프로필을 저장했어요.', 'ok');
        await refreshAll();
        openAccountSheet();
      } catch (err) {
        console.error(err);
        saveBtn.disabled = false;
        toast(friendlyError(err), 'error');
      }
    });

    const content = [];
    content.push(el('div', { class: 'account-card', style: { '--mcolor': color } },
      avatarSlot,
      el('div', { class: 'account-info' },
        el('div', { class: 'account-name-line' },
          el('span', { class: 'account-name', text: me.display_name }),
          el('span', { class: 'role-chip', style: { '--mcolor': color, '--mcolor-ink': contrastInk(color) }, text: admin ? '관리자' : '구성원' })
        ),
        el('span', { class: 'account-sub', text: famName + ' · ' + (me.email || (app.user && app.user.email) || '') })
      )
    ));
    content.push(el('div', { class: 'acc-edit', id: 'fb-acc-edit' },
      el('span', { class: 'acc-edit-label', text: '프로필 편집' }),
      field('이름', nameInput),
      fieldGroup('아이콘', icons),
      fieldGroup('대표 색', colors),
      saveBtn
    ));
    content.push(switchRow({
      id: 'fb-account-autologin', label: '자동 로그인 유지', hint: '이 기기에서 다음에도 바로 들어와요',
      checked: app.autoLogin, onToggle: onToggleAutoLogin,
    }));
    if (admin) {
      content.push(el('button', { class: 'btn btn-primary btn-block', id: 'fb-acc-invite', type: 'button', onclick: () => { openInviteSheet({}); } }, icon('userPlus', 18), '초대하기'));
      content.push(el('button', { class: 'btn btn-ghost btn-block', id: 'fb-acc-manage', type: 'button', onclick: () => { closeSheet(); openMembersSheet(); } }, icon('users', 18), '가족 관리'));
    } else {
      content.push(el('p', { class: 'sheet-note', text: '가족 초대와 관리는 관리자만 할 수 있어요.' }));
    }
    content.push(el('section', { class: 'account-legal', id: 'fb-acc-legal' },
      el('h3', { class: 'account-legal-title', text: '약관 및 개인정보' }),
      el('nav', { class: 'account-legal-links', 'aria-label': '약관 및 개인정보 안내' },
        el('a', { class: 'account-legal-link', id: 'fb-acc-privacy', href: './privacy.html', target: '_blank', rel: 'noopener', text: '개인정보 처리방침 ↗' }),
        el('a', { class: 'account-legal-link', id: 'fb-acc-terms', href: './terms.html', target: '_blank', rel: 'noopener', text: '서비스 이용약관 ↗' })
      ),
      el('p', { class: 'account-legal-note', id: 'fb-acc-contact', text: '계정·데이터 삭제(탈퇴)나 가족 공간 나가기를 원하시면 가족 공간의 관리자(admin)에게 직접 요청해 주세요. 본인 확인 후 지체 없이 처리해 드려요.' })
    ));
    content.push(el('button', { class: 'btn btn-ghost btn-block btn-logout', id: 'fb-acc-logout', type: 'button', onclick: () => { closeSheet(); onSignOut(); } }, icon('logout', 18), '로그아웃'));
    openSheet({ title: '내 계정', subtitle: '프로필과 가족 공간, 로그인 설정을 관리해요.', content });
  }

  /* ── 초대하기 시트 (admin 전용) ── */
  async function openInviteSheet(opts) {
    if (!app.me || app.me.role !== 'admin') {
      toast('초대하기는 관리자만 할 수 있어요.', 'error');
      return;
    }
    try {
      const [invites, requests] = await Promise.all([app.store.listInvites(), app.store.listJoinRequests()]);
      app.invites = invites || [];
      app.joinRequests = requests || [];
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
      return;
    }
    renderInviteSheet(opts || {});
  }

  function inviteMetaText(inv) {
    const uses = Number(inv.uses_count || 0);
    const max = Number(inv.max_uses || 1);
    return fmtDate(inv.expires_at) + ' 만료 · ' + uses + '/' + max + '명 사용';
  }

  function newInviteCard(inv) {
    const link = inviteLink(inv.code);
    return el('div', { class: 'invite-new', dataset: { code: inv.code } },
      el('div', { class: 'invite-new-head' },
        el('span', { class: 'invite-new-label', text: '초대 코드가 만들어졌어요' }),
        el('span', { class: 'badge ' + (inv.role === 'admin' ? 'badge-admin' : 'badge-ok'), text: inv.role === 'admin' ? '관리자로 초대' : '구성원으로 초대' })
      ),
      el('div', { class: 'invite-code', text: inv.code, 'aria-label': '초대 코드 ' + inv.code }),
      el('div', { class: 'invite-link', text: link }),
      el('div', { class: 'invite-copy-row' },
        el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => copyText(inv.code, '초대 코드를 복사했어요.') }, icon('copy', 15), '코드 복사'),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => copyText(link, '초대 링크를 복사했어요.') }, icon('link', 15), '링크 복사')
      ),
      el('p', { class: 'invite-meta', text: inviteMetaText(inv) + ' · 이 링크를 받은(아는) 사람은 누구나 이 가족 공간에 바로 참여할 수 있어요.' })
    );
  }

  function joinRequestCard(req) {
    const suggested = isHexColor(req.requested_color) ? req.requested_color : suggestColorFromMembers(app.members);
    const nameInput = el('input', { class: 'input', type: 'text', maxlength: '40', value: req.requested_name || '', 'aria-label': '승인할 가족 이름' });
    const emojiInput = el('input', { class: 'input input-emoji', type: 'text', maxlength: '8', placeholder: '🙂', value: req.requested_emoji || '', 'aria-label': '승인할 가족 아이콘' });
    const roleSelect = el('select', { class: 'input', 'aria-label': '승인할 역할' },
      el('option', { value: 'member', text: '구성원' }),
      el('option', { value: 'admin', text: '관리자' })
    );
    const colorInput = el('input', { class: 'color-input', type: 'color', 'aria-label': '승인할 가족 색', value: suggested });
    const addBtn = el('button', { class: 'btn btn-primary btn-sm', type: 'button' }, icon('check', 15), '승인');
    const rejectBtn = el('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, icon('x', 14), '거절');
    addBtn.addEventListener('click', async () => {
      addBtn.disabled = true; rejectBtn.disabled = true;
      try {
        const added = await app.store.approveJoinRequest(req.id, {
          display_name: nameInput.value, role: roleSelect.value, color: colorInput.value, avatar_emoji: emojiInput.value,
        });
        toast((added && added.display_name ? added.display_name : (nameInput.value.trim() || '가족')) + ' 님을 가족으로 추가했어요.', 'ok');
        await refreshAll();
        await openInviteSheet({});
      } catch (err) {
        console.error(err);
        addBtn.disabled = false; rejectBtn.disabled = false;
        toast(friendlyError(err), 'error');
      }
    });
    rejectBtn.addEventListener('click', async () => {
      addBtn.disabled = true; rejectBtn.disabled = true;
      try {
        await app.store.rejectJoinRequest(req.id);
        toast('가입 요청을 거절했어요.', 'ok');
        await refreshAll();
        await openInviteSheet({});
      } catch (err) {
        console.error(err);
        addBtn.disabled = false; rejectBtn.disabled = false;
        toast(friendlyError(err), 'error');
      }
    });
    const av = avatarNode({ display_name: req.requested_name || '새 가족', color: suggested, avatar_emoji: req.requested_emoji || '' }, 'md');
    return el('div', { class: 'request-card', dataset: { requestId: req.id } },
      el('div', { class: 'request-head' }, av,
        el('div', { class: 'request-info' },
          el('span', { class: 'request-name', text: req.requested_name || '이름 없는 요청' }),
          el('span', { class: 'request-sub', text: '로그인된 계정 · ' + maskEmail(req.email) + ' · ' + fmtDate(req.created_at) })
        )
      ),
      el('div', { class: 'request-fields' }, nameInput, emojiInput),
      el('div', { class: 'request-actions' }, roleSelect, colorInput, addBtn, rejectBtn)
    );
  }

  function inviteRow(inv) {
    const st = inviteStatus(inv);
    const badgeClass = st.key === 'active' ? 'badge-ok' : (st.key === 'expired' ? 'badge-warn' : 'badge-muted');
    const row = el('div', { class: 'invite-row' },
      el('div', { class: 'invite-row-main' },
        el('span', { class: 'invite-row-code', text: inv.code }),
        el('span', { class: 'invite-row-meta', text: (inv.role === 'admin' ? '관리자' : '구성원') + ' · ' + inviteMetaText(inv) })
      ),
      el('span', { class: 'badge ' + badgeClass, text: st.label })
    );
    if (st.key === 'active') {
      row.appendChild(el('button', {
        class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': inv.code + ' 초대 취소',
        onclick: async (ev) => {
          const b = ev.currentTarget;
          if (b) b.disabled = true;
          try {
            await app.store.revokeInvite(inv.id);
            toast('초대를 취소했어요.', 'ok');
            await openInviteSheet({ highlight: null });
          } catch (err) {
            console.error(err);
            if (b) b.disabled = false;
            toast(friendlyError(err), 'error');
          }
        },
      }, '취소'));
    }
    return row;
  }

  function renderInviteSheet(opts) {
    const highlightInv = opts.highlight ? (app.invites || []).find((i) => i.code === opts.highlight) : null;
    const body = [];

    if (highlightInv) body.push(newInviteCard(highlightInv));

    body.push(el('h3', { class: 'sheet-h3', text: '참여 요청 · 로그인된 사람 추가' }));
    if (app.joinRequests.length) {
      app.joinRequests.forEach((r) => body.push(joinRequestCard(r)));
    } else {
      body.push(el('p', { class: 'sheet-note', text: '아직 대기 중인 참여 요청이 없어요. 가족 관리에 있는 가족 코드를 알려 주면 상대가 참여 요청을 보낼 수 있어요.' }));
    }

    body.push(el('h3', { class: 'sheet-h3', text: '초대 링크 / 코드 만들기' }));
    const roleSelect = el('select', { class: 'input', 'aria-label': '초대할 역할' },
      el('option', { value: 'member', text: '구성원으로 초대' }),
      el('option', { value: 'admin', text: '관리자로 초대' })
    );
    const createBtn = el('button', { class: 'btn btn-primary', id: 'fb-invite-create', type: 'button' }, icon('plus', 17), '초대 코드 만들기');
    createBtn.addEventListener('click', async () => {
      const role = roleSelect.value;
      const ok = await askConfirm({
        title: '초대 코드를 만들까요?',
        message: '초대 코드와 링크는 7일 동안 유효해요. 링크를 받은 사람은 누구나 계정으로 이 가족 공간에 바로 참여할 수 있으니 신뢰하는 가족에게만 공유해 주세요. 초대 목록에서 언제든 취소할 수 있어요.',
        okLabel: '초대 코드 만들기',
        cancelLabel: '취소',
        danger: false,
      });
      if (!ok) { await openInviteSheet({}); return; }
      try {
        const inv = await app.store.createInvite({ role: role, max_uses: 1, days: 7 });
        app.lastInviteCode = inv.code;
        toast('초대 코드를 만들었어요.', 'ok');
        await openInviteSheet({ highlight: inv.code });
      } catch (err) {
        console.error(err);
        toast(friendlyError(err), 'error');
        await openInviteSheet({});
      }
    });
    body.push(el('div', { class: 'invite-create-row' }, roleSelect, createBtn));
    body.push(el('p', { class: 'field-hint', text: '초대 코드는 7일 동안 한 명만 쓸 수 있어요. 코드나 링크를 받은 사람은 계정을 만들고 이 가족 공간에 바로 참여해요.' }));

    body.push(el('h3', { class: 'sheet-h3', text: '내 초대 목록' }));
    if (app.invites.length) {
      body.push(el('div', { class: 'invite-list' }, app.invites.map(inviteRow)));
    } else {
      body.push(el('p', { class: 'sheet-note', text: '아직 만든 초대가 없어요. 위에서 초대 코드를 만들면 여기에 나타나요.' }));
    }

    openSheet({ title: '초대하기', subtitle: '초대 코드로 가족을 이 가족 공간에 바로 들여요.', content: body, wide: true });
  }

  /* ── 가족 관리 (admin 전용) ── */
  function openMembersSheet() {
    if (!app.me || app.me.role !== 'admin') {
      toast('가족 관리는 관리자만 할 수 있어요.', 'error');
      return;
    }
    const famName = (app.family && app.family.name) || '';
    const joinCode = (app.family && app.family.join_code) || '';

    const famNameInput = el('input', { class: 'input', id: 'fb-fam-name', type: 'text', maxlength: '40', value: famName, 'aria-label': '가족 공간 이름' });
    const renameBtn = el('button', { class: 'btn btn-primary btn-sm', id: 'fb-fam-rename', type: 'button' }, '이름 저장');
    renameBtn.addEventListener('click', async () => {
      renameBtn.disabled = true;
      try {
        const updated = await app.store.renameFamily(famNameInput.value);
        if (updated) app.family = updated;
        toast('가족 공간 이름을 바꿨어요.', 'ok');
        await refreshAll();
        openMembersSheet();
      } catch (err) {
        console.error(err);
        renameBtn.disabled = false;
        toast(friendlyError(err), 'error');
      }
    });

    const body = [
      el('h3', { class: 'sheet-h3', text: '가족 공간' }),
      el('div', { class: 'invite-create-row' }, famNameInput, renameBtn),
    ];
    if (joinCode) {
      body.push(el('div', { class: 'fam-code-card' },
        el('div', { class: 'fam-code-info' },
          el('span', { class: 'fam-code-label', text: '가족 참여 코드' }),
          el('span', { class: 'fam-code-value', text: joinCode })
        ),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => copyText(joinCode, '가족 코드를 복사했어요.') }, icon('copy', 15), '복사')
      ));
      body.push(el('p', { class: 'field-hint', text: '가족 코드를 알려 주면 상대가 초대 코드 없이도 참여 요청을 보낼 수 있어요. 승인은 초대하기 화면에서 해요.' }));
    }
    body.push(el('h3', { class: 'sheet-h3', text: '가족 구성원' }));
    body.push(el('div', { class: 'member-list' }, app.members.map((m) => memberRow(m))));

    openSheet({ title: '가족 관리', subtitle: '가족 공간 이름과 구성원의 이름·역할·색을 관리해요.', content: body, wide: true });
  }

  function memberRow(m) {
    const color = isHexColor(m.color) ? m.color : '#1D5D78';
    const nameInput = el('input', { class: 'input', type: 'text', maxlength: '40', 'aria-label': '이름', value: m.display_name });
    const emojiInput = el('input', { class: 'input input-emoji', type: 'text', maxlength: '8', 'aria-label': '아이콘', placeholder: '🙂', value: m.avatar_emoji || '' });
    const roleSelect = el('select', { class: 'input', 'aria-label': '역할' },
      el('option', { value: 'member', text: '구성원' }),
      el('option', { value: 'admin', text: '관리자' })
    );
    roleSelect.value = m.role;
    const colorInput = el('input', { class: 'color-input', type: 'color', 'aria-label': '색', value: color });
    const saveBtn = el('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '저장');
    const delBtn = el('button', {
      class: 'icon-btn', type: 'button',
      'aria-label': m.display_name + ' 명단에서 빼기',
      title: m.id === app.me.id ? '자기 자신은 뺄 수 없어요' : '명단에서 빼기',
      disabled: m.id === app.me.id,
      onclick: () => deleteMemberFlow(m),
    }, icon('trash', 17));

    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        await app.store.updateMember(m.id, {
          display_name: nameInput.value,
          role: roleSelect.value,
          color: colorInput.value,
          avatar_emoji: emojiInput.value,
        });
        toast('저장했어요.', 'ok');
        await refreshAll();
        openMembersSheet();
      } catch (err) {
        console.error(err);
        saveBtn.disabled = false;
        toast(friendlyError(err), 'error');
      }
    });

    return el('div', { class: 'member-row', style: { '--mcolor': color } },
      el('div', { class: 'member-row-top' }, avatarNode(m, 'md'), nameInput, emojiInput),
      el('span', { class: 'member-email', text: m.email || '' }),
      el('div', { class: 'member-row-actions' }, roleSelect, colorInput, saveBtn, delBtn)
    );
  }

  async function deleteMemberFlow(m) {
    const ok = await askConfirm({
      title: '‘' + m.display_name + '’ 님을 가족에서 내보낼까요?',
      message: '명단에서 빼면 그 계정으로는 더 이상 이 가족 공간에 들어올 수 없어요. 이 가족이 올린 글·폴더가 있으면 먼저 정리해야 내보낼 수 있어요.',
      okLabel: '구성원 내보내기',
    });
    if (!ok) return;
    try {
      await app.store.deleteMember(m.id);
      toast('명단에서 뺐어요.', 'ok');
      await refreshAll();
      openMembersSheet();
    } catch (err) {
      toast(friendlyError(err), 'error');
      openMembersSheet(); // 확인창이 닫혔으니 가족 관리 시트를 다시 열어 준다
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     7. 시작(boot)
     ══════════════════════════════════════════════════════════════════════════ */

  /* ── ‘가족’ 탭을 열 때마다 보관 기간이 지난 비고정 글을 다시 정리 ── */
  async function purgeOnFamilyOpen() {
    if (!app.me || !app.store || typeof app.store.purgeExpiredPosts !== 'function') return 0;
    let removed = 0;
    try { removed = await app.store.purgeExpiredPosts(); }
    catch (e) { console.warn('[가족 보드] 만료 글 정리 실패', e); return 0; }
    if (removed > 0) {
      try { await loadData(); } catch (e) { /* 무시 */ }
      render();
      toast('기간이 지난 글 ' + removed + '개를 자동으로 정리했어요.', 'info');
    }
    return removed;
  }

  // 통합 미리보기: #family-panel 이 보이게 될 때(메뉴의 ‘가족’ 탭 · 표지의 ‘가족’ 버튼)를 감시
  function watchFamilyTab() {
    const panel = document.getElementById('family-panel');
    if (!panel) return;
    try {
      if (typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver(() => { if (!panel.hidden) purgeOnFamilyOpen(); });
        mo.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
      }
    } catch (e) { /* 무시 */ }
    if (!panel.hidden) purgeOnFamilyOpen();
  }

  async function boot() {
    const root = document.getElementById('fb-app');
    if (!root) return;

    app.autoLogin = getAutoLoginPref();

    // OAuth 콜백이 #error=… 를 달고 돌아오면 그 내용을 먼저 읽어 두고 URL 에서 지운다.
    // (supabase-js 가 클라이언트를 만들면서 해시를 지우거나 그냥 지나가 버리기 때문)
    try {
      const urlAuthError = readAuthErrorFromUrl();
      if (urlAuthError) {
        app.authError = authErrorMessage(urlAuthError);
        app.authErrorDetail = authErrorDetail(urlAuthError);
        stripAuthErrorFromUrl();
      }
    } catch (e) { /* 무시 */ }

    try {
      const params = new URLSearchParams(window.location.search);
      const inv = normInviteCode(params.get('invite') || '');
      if (inv) { app.urlInviteCode = inv; app.onCode = inv; app.onFamilyMode = 'join'; }
    } catch (e) { /* 무시 */ }

    const hasSupabaseLib = !!(window.supabase && typeof window.supabase.createClient === 'function' && !window.__familyBoardSupabaseFailed);
    const wantsSupabase = cfg.DEMO_MODE === false && !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

    try {
      if (wantsSupabase && hasSupabaseLib) {
        app.mode = 'supabase';
        app.store = createSupabaseStore();
      } else {
        app.mode = 'demo';
        app.store = createDemoStore();
        if (wantsSupabase && !hasSupabaseLib) {
          app.authInfo = 'Supabase 스크립트를 불러오지 못해 체험 모드로 열었어요. 인터넷 연결을 확인해 주세요.';
        } else if (wantsSupabase === false && cfg.DEMO_MODE === false) {
          console.warn('[가족 보드] SUPABASE_URL / SUPABASE_ANON_KEY 가 비어 있어 체험 모드로 엽니다.');
        }
      }

      await app.store.init();

      if (app.mode === 'supabase') {
        app.store.onAuthChange(async (event, session) => {
          if (event === 'SIGNED_OUT') {
            if (app.me || app.user) {
              app.me = null; app.user = null; app.family = null;
              await handleAuth({ member: null, user: null, family: null });
            }
            return;
          }
          // SIGNED_IN · INITIAL_SESSION · USER_UPDATED · TOKEN_REFRESHED
          if (event !== 'SIGNED_IN' && event !== 'INITIAL_SESSION' && event !== 'USER_UPDATED' && event !== 'TOKEN_REFRESHED') return;
          if (!session || !session.user) return;
          // 이미 같은 계정으로 화면(온보딩 아니면 보드)이 떠 있으면 다시 그리지 않는다.
          if (event !== 'USER_UPDATED' && app.user && app.user.id === session.user.id) return;
          await syncAuth(event);
        });
        app.store.subscribeChanges(debounce(async () => {
          if (!app.me) return;
          try { await loadData(); render(); } catch (e) { console.warn(e); }
        }, 400));
      }

      await syncAuth('boot');
      watchFamilyTab();
      bindDoubleTapCompose();
      bindNavClickGuard();
    } catch (err) {
      console.error(err);
      const gateEl = document.getElementById('auth-gate');
      const failRoot = (gateEl && document.getElementById('fb-auth-root')) || root;
      failRoot.replaceChildren(el('div', { class: 'boot' },
        el('p', { text: '가족 보드를 시작하지 못했어요: ' + friendlyError(err) }),
        el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => location.reload() }, '다시 시도')
      ));
      if (gateEl) gateEl.hidden = false;
    }
  }

  // Esc: 라이트박스 → 시트 순서로 닫기 / 라이트박스가 열려 있으면 ←·→ 로 사진 넘기기
  document.addEventListener('keydown', (e) => {
    const lb = document.getElementById('fb-lightbox');
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') { closeLightbox(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); lbGo(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); lbGo(1); return; }
      return;
    }
    if (e.key !== 'Escape') return;
    const sheetRoot = document.getElementById('fb-sheet-root');
    if (sheetRoot && sheetRoot.children.length) tryCloseSheet();
  });

  // 디버깅용(읽기 전용으로만 쓰세요)
  window.FamilyBoardDraft = { app: app, config: cfg, version: '0.4.0-multifamily',
    openAccount: openAccountSheet, openInvite: openInviteSheet, openMembers: openMembersSheet, refresh: render,
    openComposer: openComposer, openLightbox: openLightbox, closeLightbox: closeLightbox,
    purgeExpired: purgeOnFamilyOpen, retentionDays: RETENTION_DAYS, maxFileMb: MAX_FILE_MB, maxFileBytes: MAX_FILE_BYTES };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
