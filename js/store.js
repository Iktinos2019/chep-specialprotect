/*
 * Guardado local (IndexedDB). Todos los registros quedan en este dispositivo:
 * la app no envía nada a ningún servidor.
 *
 * Con el PIN activo (lock.js) cada registro se guarda «sellado»: las respuestas, fotos y
 * firmas van cifradas dentro de «enc». Las pantallas siempre reciben el registro abierto.
 * Las funciones *Stored trabajan con la forma guardada tal cual (para la carpeta y las copias).
 */
(function () {
  'use strict';
  var DB_NAME = 'chep-app', DB_VERSION = 1;
  var db = null;
  var mem = { records: {}, kv: {} };   // respaldo en memoria si el navegador no permite IndexedDB
  var Store = { persistent: true, listeners: [] };
  var tail = Promise.resolve();        // las escrituras van de a una, en orden

  /** Avisa a quien esté escuchando (por ejemplo, la carpeta de datos) que algo cambió. */
  function emit(type, payload) {
    Store.listeners.forEach(function (fn) { try { fn(type, payload); } catch (e) { /* un oyente no debe frenar el guardado */ } });
  }
  function req(r) {
    return new Promise(function (resolve, reject) {
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  }
  function serial(fn) {
    var p = tail.then(fn, fn);
    tail = p.catch(function () { /* el error lo recibe quien llamó */ });
    return p;
  }
  function locking() { var L = window.Lock; return L && L.enabled ? L : null; }
  function sealed(rec) { var L = locking(); return L ? L.seal(rec) : Promise.resolve(rec); }
  function opened(stored) {
    if (!stored || !stored.enc) return Promise.resolve(stored);
    if (window.Lock) return window.Lock.open(stored);
    var out = {};
    Object.keys(stored).forEach(function (p) { if (p !== 'enc') out[p] = stored[p]; });
    out.values = {}; out.photos = []; out._locked = true;
    return Promise.resolve(out);
  }

  Store.init = function () {
    return new Promise(function (resolve) {
      var open;
      try { open = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { Store.persistent = false; resolve(); return; }
      open.onupgradeneeded = function () {
        var d = open.result;
        if (!d.objectStoreNames.contains('records')) {
          var s = d.createObjectStore('records', { keyPath: 'id' });
          s.createIndex('form', 'form', { unique: false });
          s.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      };
      open.onsuccess = function () { db = open.result; resolve(); };
      open.onerror = function () { Store.persistent = false; resolve(); };
      open.onblocked = function () { Store.persistent = false; resolve(); };
    });
  };

  function tx(name, mode) { return db.transaction(name, mode).objectStore(name); }

  // ---------------------------------------------------------------------
  // Forma guardada (sellada si hay PIN)
  // ---------------------------------------------------------------------
  Store.listStored = function () {
    if (!db) return Promise.resolve(Object.keys(mem.records).map(function (k) { return mem.records[k]; }));
    return req(tx('records', 'readonly').getAll());
  };
  Store.getStored = function (id) {
    if (!db) return Promise.resolve(mem.records[id] || null);
    return req(tx('records', 'readonly').get(id)).then(function (r) { return r || null; });
  };
  /** Guarda tal cual, sin tocar la fecha de modificación y sin avisar a la carpeta. */
  Store.putStored = function (obj) {
    if (!db) { mem.records[obj.id] = obj; return Promise.resolve(obj); }
    return req(tx('records', 'readwrite').put(obj)).then(function () { return obj; });
  };

  // ---------------------------------------------------------------------
  // Registros abiertos (lo que usan las pantallas)
  // ---------------------------------------------------------------------
  Store.listRecords = function () {
    return Store.listStored().then(function (all) { return Promise.all(all.map(opened)); }).then(function (all) {
      all.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      return all;
    });
  };

  Store.getRecord = function (id) { return Store.getStored(id).then(opened); };

  Store.putRecord = function (rec) {
    if (rec._locked) return Promise.reject(new Error('Este registro no se pudo descifrar y no se puede modificar.'));
    return serial(function () {
      rec.updatedAt = Date.now();
      return sealed(rec).then(Store.putStored).then(function () { emit('put', rec); return rec; });
    });
  };

  Store.deleteRecord = function (id) {
    return serial(function () {
      if (!db) { delete mem.records[id]; emit('delete', id); return Promise.resolve(); }
      return req(tx('records', 'readwrite').delete(id)).then(function () { emit('delete', id); });
    });
  };

  /** Promesa que se cumple cuando no queda ningún guardado en curso. */
  Store.whenIdle = function () { return tail; };

  /** Pasa a forma sellada todos los registros que todavía están sin cifrar (al activar el PIN). */
  Store.sealAll = function () {
    return serial(function () {
      return Store.listStored().then(function (all) {
        var chain = Promise.resolve(), n = 0;
        all.forEach(function (s) {
          if (s.enc) return;
          chain = chain.then(function () { return window.Lock.seal(s); }).then(Store.putStored).then(function () { n++; });
        });
        return chain.then(function () { return n; });
      });
    });
  };

  /** Vuelve a guardar sin cifrar todos los registros (al desactivar el PIN). Necesita la app desbloqueada. */
  Store.unsealAll = function () {
    return serial(function () {
      return Store.listStored().then(function (all) {
        var chain = Promise.resolve(), n = 0;
        all.forEach(function (s) {
          if (!s.enc) return;
          chain = chain.then(function () { return window.Lock.open(s); }).then(function (plain) {
            if (plain._locked) throw new Error('No se pudo descifrar el registro ' + s.form + '. El PIN sigue activo.');
            return Store.putStored(plain);
          }).then(function () { n++; });
        });
        return chain.then(function () { return n; });
      });
    });
  };

  // ---------------------------------------------------------------------
  // Datos sueltos
  // ---------------------------------------------------------------------
  Store.getKV = function (key, def) {
    if (!db) return Promise.resolve(key in mem.kv ? mem.kv[key] : def);
    return req(tx('kv', 'readonly').get(key)).then(function (v) { return v === undefined ? def : v; });
  };

  Store.setKV = function (key, value) {
    if (!db) { mem.kv[key] = value; emit('kv', { key: key, value: value }); return Promise.resolve(); }
    return req(tx('kv', 'readwrite').put(value, key)).then(function () { emit('kv', { key: key, value: value }); });
  };

  /** Pide al navegador que no borre los datos de la app para liberar espacio. */
  Store.requestPersist = function () {
    try {
      if (navigator.storage && navigator.storage.persist) return navigator.storage.persist().catch(function () { return false; });
    } catch (e) { /* sin soporte */ }
    return Promise.resolve(false);
  };

  Store.estimate = function () {
    try {
      if (navigator.storage && navigator.storage.estimate) return navigator.storage.estimate().catch(function () { return null; });
    } catch (e) { /* sin soporte */ }
    return Promise.resolve(null);
  };

  // ---------------------------------------------------------------------
  // Copia de seguridad
  // ---------------------------------------------------------------------
  /** Copia completa. Con PIN activo, los registros salen cifrados junto con el paquete de claves. */
  Store.exportAll = function () {
    return Promise.all([Store.listStored(), Store.getKV('profile', {})]).then(function (r) {
      var L = locking();
      return { app: 'chep-app', version: 2, exportedAt: new Date().toISOString(), lock: L ? L.config : null, profile: r[1], records: r[0] };
    });
  };

  /**
   * Trae registros de una copia o de la carpeta: agrega o reemplaza por id; no borra lo que ya hay.
   * opts.key: clave para abrir registros cifrados con otro PIN.
   * Devuelve { imported, skipped } (skipped = cifrados que no se pudieron abrir).
   */
  Store.importAll = function (data, opts) {
    if (!data || data.app !== 'chep-app' || !Array.isArray(data.records)) return Promise.reject(new Error('El archivo no es una copia de seguridad de esta app.'));
    var L = locking(), key = opts && opts.key;
    var res = { imported: 0, skipped: 0 };
    function done() { res.imported++; }
    return serial(function () {
      var chain = Promise.resolve();
      data.records.forEach(function (rec) {
        if (!rec || !rec.id || !rec.form) return;
        chain = chain.then(function () {
          if (!rec.enc) return sealed(rec).then(Store.putStored).then(done);
          if (L && rec.enc.kid === L.config.id) return Store.putStored(rec).then(done);
          if (!key || !window.Lock) { res.skipped++; return null; }
          return window.Lock.open(rec, key).then(function (plain) {
            if (plain._locked) { res.skipped++; return null; }
            return sealed(plain).then(Store.putStored).then(done);
          });
        });
      });
      return chain.then(function () { return res; });
    });
  };

  window.Store = Store;
})();
