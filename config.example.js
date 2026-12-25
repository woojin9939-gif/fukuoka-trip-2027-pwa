/* ────────────────────────────────────────────────────────────────────────────
   가족 보드 — 설정 템플릿 (config.example.js)

   사용법
   1) 이 파일을 그대로 두고 값을 채우거나, 복사해서 config.js 로 저장한 뒤
      index.html 의 <script src="config.example.js"> 경로를 config.js 로 바꿔 주세요.
   2) Supabase 프로젝트 → Project Settings → API 에서
      Project URL 과 anon(public) key 를 복사해 아래에 붙여 넣습니다.
   3) DEMO_MODE 를 false 로 바꾸면 실제 Supabase Auth + Postgres + Storage 로 동작합니다.
   4) DEMO_MODE 가 true 이거나 URL/키가 비어 있으면 브라우저 체험 모드로 열립니다.
      체험 모드에서는 아무 데이터도 없이 시작하고, '계정 만들기'로 계정·프로필을 만든 뒤
      새 가족 공간을 만들거나 초대 코드로 참여해 여러 가족을 그대로 흉내 낼 수 있어요.
      (모든 데이터는 이 브라우저의 localStorage + IndexedDB 에만 저장됩니다.)

   ⚠ anon key 는 공개되어도 되는 키입니다(실제 권한은 supabase-schema.sql 의 RLS 가 막아요).
     service_role 키(비밀 키)는 절대 여기 넣지 마세요.
   ──────────────────────────────────────────────────────────────────────────── */

window.FAMILY_BOARD_CONFIG = {
  // Supabase 프로젝트 URL — 예: "https://abcdefghijkl.supabase.co"
  SUPABASE_URL: 'https://rhtrlyjoaqhzctvwwdgz.supabase.co',

  // Supabase anon (public) API key — service_role 키가 아닙니다!
  SUPABASE_ANON_KEY: 'sb_publishable_fiG9atdEBrt7UfdOdc2okQ_KR6DXt43',

  // true = 체험 모드(브라우저에만 저장), false = Supabase 실제 연결
  DEMO_MODE: false,

  // 체험 모드 데이터를 담아 두는 localStorage 키 (바꾸면 새로 시작해요)
  DEMO_STORAGE_KEY: 'family-board-demo-v2',

  // (참고) 자동 로그인은 로그인 화면·내 계정의 스위치로 바꾸며, 브라우저의 'family-board-auto-login' 에 저장됩니다.
  //   켜짐 → 로그인 세션을 localStorage 에 보관(다시 열어도 자동 로그인)
  //   꺼짐 → sessionStorage 에만 보관(로그아웃하거나 탭을 닫으면 로그인 필요)

  // 사진·동영상·파일을 올릴 Storage 버킷 이름 — supabase-schema.sql 과 같아야 합니다
  STORAGE_BUCKET: 'family-media',

  // 비공개 버킷 서명 URL(임시 링크)의 유효 시간(초)
  SIGNED_URL_TTL_SECONDS: 3600,

  // 한 파일 최대 크기 — 50MB. Supabase Free Storage 의 단일 파일 업로드 한도와
  // supabase-schema.sql 의 버킷 제한(file_size_limit = 52428800)에 맞춰 주세요.
  MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
  MAX_FILE_MB: 50,

  // 자동 삭제 보관 기간(일) — 고정(pinned)하지 않은 글·파일은 올린 날부터 이 일수가 지나면 삭제됩니다.
  // 고정한 글은 자동 삭제에서 제외되고, 고정을 풀면 그 시점부터 다시 7일이 주어집니다.
  // supabase-schema.sql 의 트리거(7일)·cleanup_expired_posts() 와 같은 값이어야 합니다.
  RETENTION_DAYS: 7,
};
