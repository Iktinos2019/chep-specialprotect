/*
 * PIN de la app y cifrado de los registros.
 *
 * - Al activar el PIN se crea una clave de datos al azar (AES-GCM de 256 bits). Con ella se
 *   cifran las respuestas, las fotos y las firmas de cada registro.
 * - Esa clave se guarda dos veces, cada una envuelta con otra clave: una derivada del PIN y
 *   otra derivada del código de recuperación (PBKDF2-SHA256). El PIN y el código no se guardan
 *   en ningún lado: si se pierden los dos, los registros no se pueden recuperar.
 * - Mientras la app está desbloqueada, la clave de datos vive solo en memoria.
 *
 * Qué no cubre: el texto de las CHEP, «Mis datos» y los PDF ya generados no se cifran.
 * Un PIN corto protege de quien toma el teléfono, pero puede adivinarse por fuerza bruta
 * si alguien copia los datos; por eso se piden al menos 6 caracteres y se admiten letras.
 */
(function () {
  'use strict';
  var Store = window.Store;
  var KEY = 'lock';
  var ITER = 600000;
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sin 0, 1, I ni O para que no se confundan
  var subtle = window.crypto && window.crypto.subtle;
  var te = new TextEncoder(), td = new TextDecoder();

  var Lock = {
    available: !!subtle,
    MIN: 6,
    config: null,        // lo que se guarda: { v, id, iter, numeric, timeout, pin:{salt,iv,key}, rec:{salt,iv,key} }
    enabled: false,
    unlocked: false,
    beforeLock: null,    // la app guarda lo pendiente antes de bloquear (puede devolver una promesa)
    onLock: null         // la app muestra la pantalla de bloqueo
  };
  var dek = null;        // clave de datos, solo en memoria
  var lastActivity = Date.now(), hiddenAt = 0;

  function b64(buf) {
    var u = new Uint8Array(buf), s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(str) {
    var bin = atob(str), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function rand(n) { var u = new Uint8Array(n); window.crypto.getRandomValues(u); return u; }
  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  async function kek(secret, salt, iter) {
    var base = await subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  }
  async function wrap(key, secret, iter) {
    var salt = rand(16), iv = rand(12);
    var w = await subtle.wrapKey('raw', key, await kek(secret, salt, iter), { name: 'AES-GCM', iv: iv });
    return { salt: b64(salt), iv: b64(iv), key: b64(w) };
  }
  async function unwrap(slot, secret, iter) {
    return subtle.unwrapKey('raw', unb64(slot.key), await kek(secret, unb64(slot.salt), iter), { name: 'AES-GCM', iv: unb64(slot.iv) },
      { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }

  Lock.formatCode = function (c) { return normCode(c).replace(/(.{5})(?=.)/g, '$1-'); };
  Lock.ready = function () { return !Lock.enabled || Lock.unlocked; };
  function touch() { lastActivity = Date.now(); }
  function timeoutMs() { return ((Lock.config && Lock.config.timeout) || 5) * 60000; }

  Lock.init = async function () {
    dek = null; Lock.unlocked = false;
    Lock.config = await Store.getKV(KEY, null);
    Lock.enabled = !!(Lock.config && Lock.config.pin);
  };

  /** Crea la clave de datos y el código de recuperación. Todavía no guarda nada. */
  Lock.prepare = async function (pin) {
    var key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    var u = rand(20), code = '';
    for (var i = 0; i < 20; i++) code += ALPHA.charAt(u[i] % 32);
    return {
      key: key, code: code,
      bundle: { v: 1, id: b64(rand(9)), iter: ITER, numeric: /^\d+$/.test(pin), timeout: 5, pin: await wrap(key, pin, ITER), rec: await wrap(key, code, ITER) }
    };
  };

  /** Deja el PIN activo con lo preparado (o con el paquete de claves de una carpeta o copia). */
  Lock.activate = async function (bundle, key) {
    Lock.config = bundle; dek = key; Lock.enabled = true; Lock.unlocked = true;
    await Store.setKV(KEY, bundle);
    touch();
  };

  Lock.unlock = async function (pin) {
    try { dek = await unwrap(Lock.config.pin, String(pin), Lock.config.iter); } catch (e) { return false; }
    Lock.unlocked = true; touch();
    return true;
  };
  Lock.unlockWithCode = async function (code) {
    try { dek = await unwrap(Lock.config.rec, normCode(code), Lock.config.iter); } catch (e) { return false; }
    Lock.unlocked = true; touch();
    return true;
  };
  Lock.verifyPin = async function (pin) {
    try { await unwrap(Lock.config.pin, String(pin), Lock.config.iter); return true; } catch (e) { return false; }
  };

  /** Abre el paquete de claves de otra instalación (carpeta o copia) con su PIN o su código. */
  Lock.keyFromBundle = async function (bundle, secret) {
    try { return await unwrap(bundle.pin, String(secret), bundle.iter); } catch (e) { /* no era el PIN */ }
    try { return await unwrap(bundle.rec, normCode(secret), bundle.iter); } catch (e) { /* tampoco el código */ }
    return null;
  };

  /** Cambia el PIN. No vuelve a cifrar los registros: solo envuelve de nuevo la clave de datos. */
  Lock.changePin = async function (pin) {
    if (!dek) throw new Error('La app está bloqueada.');
    Lock.config.pin = await wrap(dek, String(pin), Lock.config.iter);
    Lock.config.numeric = /^\d+$/.test(pin);
    await Store.setKV(KEY, Lock.config);
  };
  Lock.setTimeoutMinutes = async function (m) {
    Lock.config.timeout = m;
    await Store.setKV(KEY, Lock.config);
  };
  Lock.disable = async function () {
    Lock.config = null; Lock.enabled = false; Lock.unlocked = false; dek = null;
    await Store.setKV(KEY, null);
  };

  /** Bloquea sin avisar a nadie (uso interno y pruebas). */
  Lock.lock = function () { dek = null; Lock.unlocked = false; };

  /** Guarda lo pendiente, olvida la clave y muestra la pantalla de bloqueo. */
  Lock.lockNow = async function () {
    if (!Lock.enabled || !Lock.unlocked) return;
    if (Lock.beforeLock) { try { await Lock.beforeLock(); } catch (e) { /* se bloquea igual */ } }
    Lock.lock();
    if (Lock.onLock) Lock.onLock();
  };

  // ---------------------------------------------------------------------
  // Cifrado de un registro
  // ---------------------------------------------------------------------
  /** Devuelve la forma guardable del registro: los datos sensibles van cifrados en «enc». */
  Lock.seal = async function (rec, key) {
    var k = key || dek;
    if (!k) throw new Error('La app está bloqueada.');
    var out = {};
    Object.keys(rec).forEach(function (p) { if (p !== 'values' && p !== 'photos' && p !== 'enc' && p.charAt(0) !== '_') out[p] = rec[p]; });
    var iv = rand(12);
    var plain = te.encode(JSON.stringify({ values: rec.values || {}, photos: rec.photos || [] }));
    var data = await subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: te.encode(String(rec.id)) }, k, plain);
    out.enc = { v: 1, kid: Lock.config ? Lock.config.id : '', iv: b64(iv), data: b64(data) };
    return out;
  };

  /** Devuelve el registro descifrado. Si no se puede (bloqueada u otra clave), lo marca con _locked. */
  Lock.open = async function (stored, key) {
    var out = {};
    Object.keys(stored).forEach(function (p) { if (p !== 'enc') out[p] = stored[p]; });
    var k = key || dek;
    try {
      if (!k) throw new Error('bloqueada');
      var plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(stored.enc.iv), additionalData: te.encode(String(stored.id)) }, k, unb64(stored.enc.data));
      var obj = JSON.parse(td.decode(plain));
      out.values = obj.values || {};
      out.photos = obj.photos || [];
    } catch (e) {
      out.values = {}; out.photos = []; out._locked = true;
    }
    return out;
  };

  // ---------------------------------------------------------------------
  // Bloqueo automático por inactividad
  // ---------------------------------------------------------------------
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, touch, { passive: true, capture: true });
  });
  setInterval(function () {
    if (Lock.enabled && Lock.unlocked && document.visibilityState === 'visible' && Date.now() - lastActivity > timeoutMs()) Lock.lockNow();
  }, 15000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (Lock.enabled && Lock.unlocked && hiddenAt && Date.now() - hiddenAt > timeoutMs()) Lock.lockNow();
    hiddenAt = 0;
  });
  /** Solo para pruebas: simula que pasó el tiempo sin uso. */
  Lock._idle = function (ms) { lastActivity = Date.now() - ms; };

  window.Lock = Lock;
})();
