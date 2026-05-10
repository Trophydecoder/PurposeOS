self.addEventListener("install", event => {
  event.waitUntil(caches.open("purposeos-v2").then(cache => cache.addAll([
    "./","./index.html","./schedule.html","./mentor.html","./library.html","./learning.html","./stats.html","./journal.html","./vision.html","./style.css","./script.js","./data.js"
  ])));
});
self.addEventListener("fetch", event => {
  event.respondWith(caches.match(event.request).then(response => response || fetch(event.request)));
});
