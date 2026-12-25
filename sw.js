/* 화면 파일만 저장해 두는 간단한 service worker
 * - 화면(index.html 등)은 인터넷 먼저 → 안 되면 저장본 (새 버전이 바로 반영됨)
 * - 데이터 요청(script.google.com)은 건드리지 않음 */
var CACHE = 'golf-v2', SHARE = 'golf-share';   // SHARE: 다른 앱의 [공유]로 받은 파일을 앱이 꺼낼 때까지만 담아 둠
var FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== SHARE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  /* 다른 앱 [공유] → 골프여행 (manifest의 share_target). 파일은 인터넷으로 보내지 않고 폰 안에만 담았다가 앱이 확인 창을 띄움 */
  if (req.method === 'POST' && /\/share-voucher$/.test(new URL(req.url).pathname)) {
    e.respondWith(req.formData().then(function (fd) {
      var fs = fd.getAll('files').filter(function (f) { return f && f.size; }).slice(0, 10);
      return caches.delete(SHARE).then(function () { return caches.open(SHARE); }).then(function (c) {
        var tx = ['title', 'text', 'url'].map(function (k) { return String(fd.get(k) || '').trim(); }).filter(Boolean).join('\n').slice(0, 3000);   // 문자·카톡 글 (2026-12-25: 예약 문자로 차량 채우기)
        if (!fs.length && tx) return c.put('./shared-text', new Response(tx, { headers: { 'content-type': 'text/plain;charset=utf-8' } }));
        return Promise.all(fs.map(function (f, i) { return c.put('./shared-' + i, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || '바우처.pdf') } })); }));
      });
    }).catch(function () {}).then(function () { return Response.redirect('./?share=1', 303); }));
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // cache:'no-cache' = 폰에 저장된 옛 파일 대신 매번 서버에 새 버전이 있는지 확인
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(req, copy); });
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('./index.html'); });
  }));
});
