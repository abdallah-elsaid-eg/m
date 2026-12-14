/* ذكرياتنا — service worker
   الشبكة الأول دايمًا: مفيش نسخة قديمة محفوظة تتقدم على الموقع الحي.
   موجود كمان عشان الإشعارات (push) وتثبيت التطبيق. */
var SHELL_CACHE = 'mem-shell-v1';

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

self.addEventListener('push', function(event){
  var d = {};
  try{ d = event.data ? event.data.json() : {}; }catch(e){ d = { body: event.data ? event.data.text() : '' }; }
  var title = d.title || 'ذكرياتنا';
  var opts = {
    body: d.body || 'فيه جديد على الموقع',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.tag || 'mem-new',
    renotify: true,
    data: { url: d.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', function(event){
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async function(){
    var all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for(var i = 0; i < all.length; i++){
      var c = all[i];
      try{
        if(c.url.indexOf('abdallah-elsaid-eg.github.io/m') >= 0){
          await c.focus();
          if(c.navigate){ try{ await c.navigate(target); }catch(e){} }
          return;
        }
      }catch(e){}
    }
    try{ await self.clients.openWindow(target); }catch(e){}
  })());
});
