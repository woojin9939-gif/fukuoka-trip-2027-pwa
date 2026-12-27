/* 후쿠오카·유후인 2027 + 가족 보드 통합 미리보기 — Service Worker
   앱 셸(HTML·manifest·아이콘·동선 지도 4장)을 미리 캐시하고,
   images/ 와 audio/ 는 한 번 본 항목을 런타임 캐시해 오프라인에서도 동작하게 한다.
   오디오의 Range 요청도 캐시된 MP3 를 잘라 206 으로 응답한다. */
const VERSION = 'fukuoka-trip-2027-v14';
const SHELL_CACHE = VERSION + '-shell';
const IMG_CACHE = VERSION + '-images';
const AUDIO_CACHE = VERSION + '-audio';
const FONT_CACHE = VERSION + '-fonts';
const PREFIX = 'fukuoka-trip-2027-';

function abs(u){ return new URL(u, self.location.href).href; }
const SHELL = [
  './', './index.html', './manifest.json',
  './privacy.html', './terms.html',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './family.css', './family-integration.css', './family.js', './family-shell.js', './config.example.js',
  './liquid-glass-engine.js', './liquid-glass-mount.js',
  './images/map-day1.jpg', './images/map-day2.jpg', './images/map-day3.jpg', './images/map-day4.jpg'
].map(abs);

self.addEventListener('install', function(event){
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(function(cache){ return cache.addAll(SHELL); })
      .catch(function(){ /* 일부 항목이 실패해도 설치는 진행 */ })
      .then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){
        return k.indexOf(PREFIX) === 0 && k !== SHELL_CACHE && k !== IMG_CACHE && k !== AUDIO_CACHE && k !== FONT_CACHE;
      }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

async function matchAny(url, names){
  for(let i=0;i<names.length;i++){
    try{
      const cache = await caches.open(names[i]);
      const hit = await cache.match(url, {ignoreVary:true});
      if(hit) return hit;
    }catch(e){}
  }
  return null;
}

async function rangeResponse(request, cached){
  const range = request.headers.get('range');
  if(!range) return cached;
  let buf;
  try{ buf = await cached.arrayBuffer(); }catch(e){ return cached; }
  const total = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if(!m) return cached;
  let start, end;
  if(m[1] === ''){
    start = Math.max(0, total - parseInt(m[2], 10));
    end = total - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] ? parseInt(m[2], 10) : total - 1;
  }
  end = Math.min(end, total - 1);
  if(isNaN(start) || isNaN(end) || start > end || start >= total){
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + total}});
  }
  const slice = buf.slice(start, end + 1);
  const headers = new Headers(cached.headers);
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
  headers.set('Content-Length', String(slice.byteLength));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(slice, {status:206, statusText:'Partial Content', headers:headers});
}

async function cacheFirst(request, primaryCache){
  const url = request.url;
  let hit = await matchAny(url, [primaryCache, SHELL_CACHE]);
  if(hit) return rangeResponse(request, hit);
  const range = request.headers.get('range');
  try{
    if(range){
      /* Range 요청은 일단 전체 파일을 받아 캐시에 넣고, 요청한 구간만 잘라 돌려준다 */
      const full = await fetch(url, {credentials:'same-origin', cache:'no-cache'});
      if(full && full.status === 200){
        const cache = await caches.open(primaryCache);
        cache.put(url, full.clone()).catch(function(){});
        return rangeResponse(request, full);
      }
      return full;
    }
    const res = await fetch(request);
    if(res && (res.status === 200 || res.type === 'opaque')){
      const cache = await caches.open(primaryCache);
      cache.put(url, res.clone()).catch(function(){});
    }
    return res;
  }catch(err){
    hit = await matchAny(url, [primaryCache, SHELL_CACHE]);
    if(hit) return rangeResponse(request, hit);
    return new Response('', {status:504, statusText:'Offline'});
  }
}

async function networkFirstNavigate(request){
  const cache = await caches.open(SHELL_CACHE);
  let url = null;
  try { url = new URL(request.url); } catch (e) { /* 무시 */ }
  // 루트·index.html 로 이동할 때만 앱 셸(index.html)을 갱신한다.
  // privacy.html·terms.html 같은 문서는 자기 주소 그대로 캐시해 오프라인에서도 그 문서를 돌려준다.
  const isIndex = !url || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  try{
    const res = await fetch(request);
    if(res && res.status === 200){
      if(isIndex) cache.put(abs('./index.html'), res.clone()).catch(function(){});
      else cache.put(request.url, res.clone()).catch(function(){});
    }
    return res;
  }catch(err){
    const hit = isIndex
      ? (await cache.match(abs('./index.html'), {ignoreVary:true}) || await cache.match(abs('./'), {ignoreVary:true}))
      : await cache.match(request.url, {ignoreVary:true});
    if(hit) return hit;
    return new Response('오프라인 상태예요. 인터넷에 연결한 뒤 다시 열어 주세요.', {
      status:503, headers:{'Content-Type':'text/html; charset=utf-8'}
    });
  }
}

self.addEventListener('fetch', function(event){
  const req = event.request;
  if(req.method !== 'GET') return;
  let url;
  try{ url = new URL(req.url); }catch(e){ return; }
  if(url.origin === self.location.origin){
    const path = url.pathname;
    if(req.mode === 'navigate' || path.endsWith('/') || path.endsWith('/index.html')){
      event.respondWith(networkFirstNavigate(req));
      return;
    }
    if(path.indexOf('/audio/') >= 0){ event.respondWith(cacheFirst(req, AUDIO_CACHE)); return; }
    if(path.indexOf('/images/') >= 0){ event.respondWith(cacheFirst(req, IMG_CACHE)); return; }
    event.respondWith(cacheFirst(req, SHELL_CACHE));
    return;
  }
  if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    event.respondWith(cacheFirst(req, FONT_CACHE));
  }
});
