/* قشرة التطبيق بس: مفيش أي كاش لصور أو لطلبات الباك-إند */
var CACHE = 'mem-shell-v5';
var SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ if(k !== CACHE) return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e){
  var url;
  try { url = new URL(e.request.url); } catch(err) { return; }
  /* أي طلب برّه الموقع (Supabase و غيره) ميتلمسش */
  if(url.origin !== self.location.origin) return;
  if(e.request.method !== 'GET') return;
  /* أي حاجة تحت /rest أو /storage أو /auth ممنوعة من الكاش */
  if(/\/(rest|storage|auth)\//.test(url.pathname)) return;

  if(e.request.mode === 'navigate'){
    e.respondWith(
      fetch(e.request).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put('./index.html', copy); });
        return res;
      }).catch(function(){
        return caches.match('./index.html').then(function(r){ return r || caches.match('./'); });
      })
    );
    return;
  }

  if(SHELL.indexOf(url.pathname) > -1){
    e.respondWith(
      caches.match(url.pathname).then(function(hit){
        return hit || fetch(e.request).then(function(res){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(url.pathname, copy); });
          return res;
        });
      })
    );
  }
});
