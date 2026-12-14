/* Self-destruct service worker.
   The previous shell cache (mem-shell-v5) would keep serving the old app,
   so this version clears every cache, unregisters itself and reloads clients. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(event){
  event.waitUntil((async function(){
    try{
      var keys = await caches.keys();
      await Promise.all(keys.map(function(k){ return caches.delete(k); }));
    }catch(e){}
    try{ await self.registration.unregister(); }catch(e){}
    try{
      var clients = await self.clients.matchAll({ type:'window' });
      clients.forEach(function(c){ try{ c.navigate(c.url); }catch(e){} });
    }catch(e){}
  })());
});
