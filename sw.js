/*
 * Modo sin conexión de la app CHEP.
 * - Al instalarse guarda todos los archivos de la app en el teléfono.
 * - Después responde siempre desde esa copia (rápido y sin señal).
 * - Como mucho cada 6 horas, y solo si hay conexión, baja la versión publicada en segundo plano:
 *   los cambios se ven al abrir la app la vez siguiente. "Más > Buscar actualización" lo fuerza.
 * Los registros del usuario no pasan por acá: están en la base local del navegador.
 */
var CACHE = 'chep-app-v14';
var SHELL = './';
var STAMP = '__ultima-actualizacion__';
var REFRESH_MS = 6 * 60 * 60 * 1000;
var ASSETS = [
  './', 'manifest.json', 'css/app.css', 'data/chep-data.js',
  'js/util.js', 'js/model.js', 'js/store.js', 'js/lock.js', 'js/folder.js', 'js/forms.js', 'js/report.js', 'js/pdf.js', 'js/narrator.js', 'js/app.js',
  'img/sp-320.png', 'img/scus-320.png', 'img/icon-192.png', 'img/icon-512.png', 'img/icon-maskable-512.png',
  'img/apple-touch-icon.png', 'img/favicon-48.png', 'img/qr1.png', 'img/qr2.png', 'img/qr3.png', 'data/guias-data.js'
];
// Los PDF de las guías y de los CHEP no se guardan al instalar (el texto ya está en la app):
// se bajan con «Descargar PDF» y quedan guardados desde ese momento.
// En la PC de desarrollo (localhost) se usa siempre la red para ver los cambios al instante.
// "sw.js?modo=publicado" permite probar ahí mismo el comportamiento del sitio publicado.
var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(self.location.hostname) && self.location.search.indexOf('modo=publicado') < 0;
var refreshing = null;

/** Una respuesta que llegó tras una redirección no sirve para responder una navegación: se copia limpia. */
function clean(res) {
  if (!res.redirected) return Promise.resolve(res);
  return res.blob().then(function (body) {
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  });
}

/** Baja todos los archivos y recién cuando están todos los guarda (nunca queda una mezcla de versiones). */
function refreshAll() {
  if (refreshing) return refreshing;
  refreshing = Promise.all(ASSETS.map(function (u) {
    return fetch(u, { cache: 'no-cache' }).then(function (res) {
      if (!res || !res.ok) throw new Error('No se pudo bajar ' + u);
      return clean(res);
    });
  })).then(function (list) {
    return caches.open(CACHE).then(function (cache) {
      return Promise.all(list.map(function (res, i) { return cache.put(ASSETS[i], res); })).then(function () {
        return cache.put(STAMP, new Response(String(Date.now())));
      });
    });
  }).then(function () { refreshing = null; }, function (err) { refreshing = null; throw err; });
  return refreshing;
}

function maybeRefresh() {
  return caches.open(CACHE).then(function (cache) { return cache.match(STAMP); }).then(function (r) {
    return r ? r.text() : '0';
  }).then(function (t) {
    if (Date.now() - (+t || 0) < REFRESH_MS) return null;
    return refreshAll().catch(function () { /* sin conexión: queda la copia guardada */ });
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(refreshAll().then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Abrir una guía PDF también es una "navegación", pero se responde con el PDF y no con la app.
  var isPdf = /\.pdf$/i.test(url.pathname);
  var key = req.mode === 'navigate' && !isPdf ? SHELL : req;
  if (LOCAL) {
    e.respondWith(fetch(req).catch(function () {
      return caches.open(CACHE).then(function (cache) { return cache.match(key, { ignoreSearch: true }); }).then(function (hit) { return hit || Response.error(); });
    }));
    return;
  }
  if (req.mode === 'navigate' && !isPdf) e.waitUntil(maybeRefresh());
  e.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(key, { ignoreSearch: true });
  }).then(function (hit) {
    if (hit) return hit;
    if (!isPdf) return fetch(req);
    // Primera descarga de un PDF: se guarda una copia para la próxima vez.
    return fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { return cache.put(url.pathname, copy); });
      }
      return res;
    });
  }));
});

// "Más > Buscar actualización": baja ya la versión publicada y avisa a la app.
self.addEventListener('message', function (e) {
  if (!e.data || e.data.type !== 'actualizar') return;
  var port = e.ports && e.ports[0];
  e.waitUntil(refreshAll().then(function () { if (port) port.postMessage({ ok: true }); }, function (err) {
    if (port) port.postMessage({ ok: false, error: String(err && err.message || err) });
  }));
});
