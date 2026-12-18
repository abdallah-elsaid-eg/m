/* ذكرياتنا — service worker
   الشبكة الأول للصفحة (عشان التصليحات تبان فورًا)، وكاش حقيقي للأيقونات والـmanifest
   عشان التطبيق المثبّت يفتح من غير نت. مفيش إشعارات خالص. */
var SHELL_CACHE = 'mem-shell-v4';
var SHELL = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(event){
  event.waitUntil((async function(){
    try{
      var c = await caches.open(SHELL_CACHE);
      await c.addAll(SHELL);
    }catch(e){}
    try{ await self.skipWaiting(); }catch(e){}
  })());
});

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

  var isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0;

  if(isDoc){
    /* الشبكة الأول: أحدث نسخة دايمًا، والكاش بس لو مفيش نت */
    event.respondWith((async function(){
      try{
        var res = await fetch(req);
        try{
          var c = await caches.open(SHELL_CACHE);
          c.put('./index.html', res.clone());
        }catch(e){}
        return res;
      }catch(e){
        var c2 = await caches.open(SHELL_CACHE);
        return (await c2.match('./index.html')) || (await c2.match('./')) || new Response('', { status: 503, statusText: 'offline' });
      }
    })());
    return;
  }

  /* السكربت والستايل: الشبكة الأول عشان أي تحديث يبان فورًا، والكاش لو مفيش نت */
  var isCode = /\.(?:css|js)$/.test(new URL(req.url).pathname);
  if(isCode){
    event.respondWith((async function(){
      try{
        var res = await fetch(req, { cache:'no-store' });
        try{
          if(res && res.ok){ var c0 = await caches.open(SHELL_CACHE); c0.put(req, res.clone()); }
        }catch(e){}
        return res;
      }catch(e){
        var c1 = await caches.open(SHELL_CACHE);
        return (await c1.match(req)) || new Response('', { status: 503, statusText: 'offline' });
      }
    })());
    return;
  }

  /* باقي الأصول: الكاش الأول، وبعدين الشبكة مع تخزين */
  event.respondWith((async function(){
    var c = await caches.open(SHELL_CACHE);
    var hit = await c.match(req);
    if(hit) return hit;
    try{
      var res = await fetch(req);
      if(res && res.ok && res.type === 'basic'){ try{ c.put(req, res.clone()); }catch(e){} }
      return res;
    }catch(e){
      return new Response('', { status: 503, statusText: 'offline' });
    }
  })());
});

/* مفيش push ولا notificationclick: الموقع للذكريات، مش للتنبيهات. */
