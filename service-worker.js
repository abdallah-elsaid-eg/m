/* ذكرياتنا — service worker
   الشبكة الأول دايمًا: مفيش نسخة قديمة محفوظة تتقدم على الموقع الحي.
   موجود كمان عشان تثبيت التطبيق (offline shell). مفيش إشعارات خالص. */
var SHELL_CACHE = 'mem-shell-v2';

self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(event){
  event.waitUntil((async function(){
    try{
      var keys = await caches.keys();
      await Promise.all(keys.filter(function(k){ return k !== SHELL_CACHE; }).map(function(k){ return caches.delete(k); }));
    }catch(e){}
    try{ await self.clients.claim(); }catch(e){}
  })());
});

self.addEventListener('fetch', function(event){
  var req = event.request;
  if(req.method !== 'GET') return;
  if(req.url.indexOf(self.location.origin) !== 0) return;
  event.respondWith(
    fetch(req).catch(function(){
      return caches.open(SHELL_CACHE).then(function(c){ return c.match(req); }).then(function(r){
        return r || new Response('', { status: 503, statusText: 'offline' });
      });
    })
  );
});

/* مفيش push ولا notificationclick: الموقع للذكريات، مش للتنبيهات. */
