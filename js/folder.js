/*
 * Carpeta de datos (opcional).
 * El usuario elige una carpeta del teléfono o de la PC y la app guarda ahí, sola:
 *   registros/<FORMULARIO>_<id>.json   una copia de cada registro (con sus fotos y firmas)
 *   reportes/<...>.pdf                 el último reporte PDF de cada registro
 *   mis-datos.json                     los datos de «Mis datos»
 *   clave.json                         solo con PIN activo: las claves envueltas (no contiene el PIN)
 * Sirve para recuperar todo si se reinstala la app o se cambia de teléfono.
 * Los datos siguen siendo de cada persona: la carpeta está en su propio equipo.
 *
 * La carpeta copia los registros tal como están guardados en la app: si hay PIN, van cifrados.
 * Por eso este módulo nunca necesita la clave. Los PDF van siempre sin cifrar.
 *
 * Solo funciona en navegadores que permiten elegir carpetas (Chrome y Edge); en el resto
 * la app sigue igual, con la copia de seguridad manual.
 */
(function () {
  'use strict';
  var Store = window.Store;
  var KEY = 'dataFolder', KEY_INDEX = 'dataFolderIndex';
  var Folder = {
    supported: typeof window.showDirectoryPicker === 'function',
    status: 'none',          // none | ready | needs-permission | error | unsupported
    name: '', lastSync: 0, lastError: '', onStatus: null
  };
  var handle = null;
  var index = {};            // id de registro -> updatedAt ya copiado en la carpeta
  var timers = {};           // escrituras pendientes por registro
  var queue = Promise.resolve();
  var indexTimer = null;

  var README = [
    'CARPETA DE DATOS DE LA APP CHEP - SPECIAL PROTECT',
    '',
    'Esta carpeta la mantiene la app. No hace falta abrir ni modificar estos archivos.',
    '',
    'registros   Una copia de cada registro (un archivo por registro). Sirve para',
    '            recuperarlos desde la app: Mas > Carpeta de datos > Recuperar desde la carpeta.',
    '            Si la app tiene PIN, estos archivos estan cifrados.',
    'reportes    El ultimo reporte PDF generado de cada registro. Se pueden abrir, copiar o enviar.',
    '            Los PDF no se cifran nunca.',
    'mis-datos.json   Los datos cargados en "Mis datos".',
    'clave.json  Solo si la app tiene PIN. Guarda las claves protegidas con el PIN y con el',
    '            codigo de recuperacion. No contiene el PIN. No borrarlo: sin este archivo',
    '            los registros cifrados de esta carpeta no se pueden recuperar.',
    '',
    'Si se borra un registro en la app, se borra su archivo de "registros". Los PDF no se borran solos.',
    'Estos archivos pueden contener datos de instalaciones y de personas: custodiarlos como informacion de seguridad.'
  ].join('\r\n');

  function setStatus(s, err) {
    Folder.status = s;
    Folder.lastError = err || '';
    if (Folder.onStatus) { try { Folder.onStatus(); } catch (e) { /* la pantalla ya no está */ } }
  }
  function enqueue(fn) {
    var p = queue.then(fn);
    queue = p.catch(function () { /* el error lo maneja quien llamó */ });
    return p;
  }
  function ok() { Folder.lastSync = Date.now(); if (Folder.status !== 'ready') setStatus('ready'); }
  function fail(e) {
    var msg = (e && e.message) || String(e);
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) setStatus('needs-permission', msg);
    else setStatus('error', msg);
  }
  function saveIndexSoon() {
    clearTimeout(indexTimer);
    indexTimer = setTimeout(function () { Store.setKV(KEY_INDEX, index).catch(function () {}); }, 1200);
  }

  async function permission(h, ask) {
    var opts = { mode: 'readwrite' };
    try {
      if (h.queryPermission) {
        var q = await h.queryPermission(opts);
        if (q === 'granted' || !ask) return q;
      }
      if (ask && h.requestPermission) {
        var r = await h.requestPermission(opts);
        // Si no hubo diálogo ni permiso, el navegador está esperando un toque del usuario.
        return r === 'granted' || r === 'denied' ? r : 'no-gesture';
      }
    } catch (e) {
      // Sin un toque reciente el navegador no deja pedir el permiso.
      return e && e.name === 'SecurityError' ? 'no-gesture' : 'denied';
    }
    return h.queryPermission ? 'prompt' : 'granted';
  }

  async function dirFor(parts, create) {
    var d = handle;
    for (var i = 0; i < parts.length; i++) d = await d.getDirectoryHandle(parts[i], { create: !!create });
    return d;
  }
  async function write(parts, name, data) {
    var d = await dirFor(parts, true);
    var fh = await d.getFileHandle(name, { create: true });
    var w = await fh.createWritable();
    await w.write(data);
    await w.close();
  }
  async function readJson(name) {
    try {
      var fh = await handle.getFileHandle(name);
      return JSON.parse(await (await fh.getFile()).text());
    } catch (e) { return null; }
  }
  async function listFiles(d) {
    var out = [];
    for await (var entry of d.entries()) { if (entry[1].kind === 'file') out.push(entry); }
    return out;
  }
  function fileOf(rec) { return String(rec.form).replace(/[^A-Za-z0-9-]/g, '') + '_' + rec.id + '.json'; }

  /** Marca de lo ya copiado: fecha de modificación y con qué clave estaba cifrado (vacío = sin cifrar). */
  function stamp(s) { return (s.updatedAt || 0) + '|' + (s.enc ? s.enc.kid : ''); }

  // ---------------------------------------------------------------------
  // Conexión
  // ---------------------------------------------------------------------
  Folder.init = async function () {
    if (!Folder.supported) { Folder.status = 'unsupported'; return; }
    try {
      handle = await Store.getKV(KEY, null);
      index = (await Store.getKV(KEY_INDEX, {})) || {};
    } catch (e) { handle = null; }
    if (!handle) { Folder.status = 'none'; return; }
    Folder.name = handle.name || '';
    Folder.status = (await permission(handle, false)) === 'granted' ? 'ready' : 'needs-permission';
    if (Folder.status === 'ready') Folder.catchUp().catch(function () {});
  };

  async function adopt(h) {
    handle = h;
    Folder.name = h.name || '';
    index = {};
    await Store.setKV(KEY, h);
    await Store.setKV(KEY_INDEX, index);
    setStatus('ready');
    await enqueue(function () { return write([], 'LEEME.txt', README); }).catch(function () {});
  }

  /** Abre el selector de carpetas del sistema. Debe llamarse desde un toque del usuario. */
  Folder.choose = async function () {
    var h = await window.showDirectoryPicker({ id: 'chep-datos', mode: 'readwrite' });
    if ((await permission(h, true)) !== 'granted') throw new Error('No se dio permiso para escribir en esa carpeta.');
    await adopt(h);
    return Folder.name;
  };

  /** Vuelve a pedir permiso sobre la carpeta ya elegida. Debe llamarse desde un toque del usuario. */
  Folder.reconnect = async function () {
    if (!handle) return false;
    var p = await permission(handle, true);
    Folder.lastTry = p;
    if (p !== 'granted') { setStatus('needs-permission', p === 'denied' ? 'No se dio permiso.' : ''); return false; }
    setStatus('ready');
    Folder.catchUp().catch(function () {});
    return true;
  };

  /**
   * Hay navegadores (Chrome en Android) que no conservan el permiso de la carpeta entre una
   * apertura y otra. La carpeta elegida no se olvida: se vuelve a pedir el permiso sola, ahora
   * si hay un toque reciente, o en el primer toque del usuario. done(true|false) avisa el resultado.
   */
  Folder.autoReconnect = function (done) {
    if (!handle || Folder.status !== 'needs-permission') return;
    var armed = false;
    function finish(okFolder) { Folder.autoTried = true; if (done) done(okFolder); }
    function attempt() {
      Folder.reconnect().then(function (okFolder) {
        if (okFolder) finish(true);
        else if (Folder.lastTry === 'no-gesture' && !armed) arm();
        else finish(false);
      }, function () { finish(false); });
    }
    function arm() {
      armed = true;
      var onGesture = function () {
        document.removeEventListener('click', onGesture, true);
        document.removeEventListener('keydown', onGesture, true);
        if (Folder.status === 'needs-permission') attempt();
      };
      document.addEventListener('click', onGesture, true);
      document.addEventListener('keydown', onGesture, true);
    }
    attempt();
  };

  Folder.forget = async function () {
    handle = null; index = {}; Folder.name = '';
    Object.keys(timers).forEach(function (id) { clearTimeout(timers[id]); });
    timers = {};
    await Store.setKV(KEY, null);
    await Store.setKV(KEY_INDEX, {});
    setStatus('none');
  };

  /** Solo para pruebas automáticas: usa una carpeta ya abierta en lugar del selector. */
  Folder._useHandle = function (h) { Folder.supported = true; return adopt(h); };

  // ---------------------------------------------------------------------
  // Copia de registros
  // ---------------------------------------------------------------------
  function flushOne(id) {
    if (!(id in timers)) return Promise.resolve();
    clearTimeout(timers[id]);
    delete timers[id];
    if (Folder.status !== 'ready') return Promise.resolve();
    return enqueue(async function () {
      var s = await Store.getStored(id);
      if (!s || !s.def) return;
      await write(['registros'], fileOf(s), JSON.stringify(s));
      index[id] = stamp(s);
      saveIndexSoon();
    }).then(ok, fail);
  }

  /** Programa la copia de un registro (espera un momento para no escribir en cada tecla). */
  Folder.saveRecord = function (rec) {
    if (Folder.status !== 'ready' || !rec || !rec.id) return;
    if (rec.id in timers) clearTimeout(timers[rec.id]);
    timers[rec.id] = setTimeout(function () { flushOne(rec.id); }, 2500);
  };

  /** Escribe ya todo lo que estaba esperando. */
  Folder.flush = function () { return Promise.all(Object.keys(timers).map(flushOne)); };

  Folder.removeRecord = function (id) {
    if (id in timers) { clearTimeout(timers[id]); delete timers[id]; }
    delete index[id];
    saveIndexSoon();
    if (Folder.status !== 'ready') return Promise.resolve();
    return enqueue(async function () {
      var d;
      try { d = await dirFor(['registros'], false); } catch (e) { return; }
      var tail = '_' + id + '.json';
      var files = await listFiles(d);
      for (var i = 0; i < files.length; i++) {
        if (files[i][0].slice(-tail.length) === tail) await d.removeEntry(files[i][0]);
      }
    }).then(ok, fail);
  };

  /**
   * Copia los registros que cambiaron desde la última vez (o todos, si all es verdadero),
   * «Mis datos» y, con PIN, el paquete de claves. No borra nada de la carpeta.
   */
  Folder.catchUp = function (all) {
    if (Folder.status !== 'ready') return Promise.resolve(0);
    return enqueue(async function () {
      var recs = (await Store.listStored()).filter(function (r) { return r.def; });
      var L = window.Lock, withPin = !!(L && L.enabled && L.config), n = 0;
      // Con PIN, el paquete de claves va antes que los registros cifrados: nunca quedan sin su clave.
      if (withPin) await write([], 'clave.json', JSON.stringify(L.config));
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (!all && index[r.id] === stamp(r)) continue;
        await write(['registros'], fileOf(r), JSON.stringify(r));
        index[r.id] = stamp(r);
        n++;
      }
      await write([], 'mis-datos.json', JSON.stringify((await Store.getKV('profile', {})) || {}));
      // Sin PIN, el paquete se quita recién cuando todos los registros ya quedaron sin cifrar.
      if (!withPin) { try { await handle.removeEntry('clave.json'); } catch (e) { /* no estaba */ } }
      saveIndexSoon();
      return n;
    }).then(function (n) { ok(); return n; }, function (e) { fail(e); throw e; });
  };

  // ---------------------------------------------------------------------
  // Reportes PDF
  // ---------------------------------------------------------------------
  /** Guarda el PDF de un registro; reemplaza el PDF anterior de ese mismo registro. */
  Folder.savePdf = function (name, blob, recId) {
    if (Folder.status !== 'ready') return Promise.resolve(false);
    return enqueue(async function () {
      var d = await dirFor(['reportes'], true);
      if (recId) {
        var tail = '_' + String(recId).slice(-6) + '.pdf';
        var files = await listFiles(d);
        for (var i = 0; i < files.length; i++) {
          var fn = files[i][0];
          if (fn !== name && fn.slice(-tail.length) === tail) { try { await d.removeEntry(fn); } catch (e) { /* queda el anterior */ } }
        }
      }
      await write(['reportes'], name, blob);
      return true;
    }).then(function (r) { ok(); return r; }, function (e) { fail(e); return false; });
  };

  // ---------------------------------------------------------------------
  // Lectura para recuperar (la app decide qué traer y pide el PIN si hace falta)
  // ---------------------------------------------------------------------
  /** Lee los registros que hay en la carpeta, tal como están guardados (cifrados o no). */
  Folder.scan = function () {
    if (Folder.status !== 'ready') return Promise.resolve([]);
    return enqueue(async function () {
      var out = [], d;
      try { d = await dirFor(['registros'], false); } catch (e) { return out; }
      var files = await listFiles(d);
      for (var i = 0; i < files.length; i++) {
        if (!/\.json$/i.test(files[i][0])) continue;
        try {
          var rec = JSON.parse(await (await files[i][1].getFile()).text());
          if (rec && rec.id && rec.form && rec.def) out.push(rec);
        } catch (e) { /* archivo dañado o ajeno: se ignora */ }
      }
      return out;
    });
  };

  /** Registros de la carpeta que no están en la app o que en la carpeta son más nuevos. */
  Folder.pending = async function () {
    var inFolder = await Folder.scan();
    var local = {};
    (await Store.listStored()).forEach(function (r) { local[r.id] = r.updatedAt || 0; });
    return inFolder.filter(function (r) { return !(r.id in local) || (r.updatedAt || 0) > local[r.id]; });
  };

  /** Paquete de claves de la carpeta (si sus registros están cifrados). */
  Folder.readBundle = function () { return Folder.status === 'ready' ? enqueue(function () { return readJson('clave.json'); }) : Promise.resolve(null); };
  Folder.readProfile = function () { return Folder.status === 'ready' ? enqueue(function () { return readJson('mis-datos.json'); }) : Promise.resolve(null); };

  // ---------------------------------------------------------------------
  // Enganche con el guardado de la app
  // ---------------------------------------------------------------------
  Store.listeners.push(function (type, payload) {
    if (type === 'put') Folder.saveRecord(payload);
    else if (type === 'delete') Folder.removeRecord(payload);
    else if (type === 'kv' && payload.key === 'profile' && Folder.status === 'ready') {
      enqueue(function () { return write([], 'mis-datos.json', JSON.stringify(payload.value || {})); }).then(ok, fail);
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') Folder.flush();
  });

  window.Folder = Folder;
})();
