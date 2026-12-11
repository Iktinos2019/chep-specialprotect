/*
 * Narrador: lee en voz alta el apartado que está en pantalla con la voz del propio teléfono
 * (síntesis de voz del navegador). No usa Internet ni envía el texto a ningún lado.
 * Solo empieza cuando se toca «Escuchar». La voz y la velocidad se eligen en «Más > Narrador».
 */
(function () {
  'use strict';
  var U = window.U;
  var synth = window.speechSynthesis;
  var N = { supported: !!(synth && window.SpeechSynthesisUtterance) };

  var KEY_VOICE = 'chep-voz', KEY_RATE = 'chep-voz-vel';
  var RATES = [0.85, 1, 1.15, 1.3];
  var session = null;          // lectura en curso: { items, i, state, paint }
  var runId = 0;

  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* sin almacenamiento */ } }

  N.rate = function () {
    var r = parseFloat(load(KEY_RATE));
    return RATES.indexOf(r) >= 0 ? r : 1;
  };
  N.setRate = function (r) { save(KEY_RATE, String(r)); };
  N.rates = RATES;

  /** Voces en español que ofrece el teléfono, las más naturales primero. */
  N.voices = function () {
    if (!N.supported) return [];
    function score(v) {
      var s = 0, n = v.name.toLowerCase(), l = v.lang.toLowerCase().replace('_', '-');
      if (/natural|neural|online|premium|enhanced|mejorad/.test(n)) s += 40;
      if (/google/.test(n)) s += 20;
      if (l === 'es-uy') s += 12;
      else if (l === 'es-ar') s += 10;
      else if (l === 'es-us' || l === 'es-419' || l === 'es-mx') s += 8;
      else if (l === 'es-es') s += 4;
      if (v.localService) s += 2;        // funciona sin conexión
      return s;
    }
    return synth.getVoices().filter(function (v) { return /^es([-_]|$)/i.test(v.lang); })
      .sort(function (a, b) { return score(b) - score(a); });
  };
  N.voice = function () {
    var all = N.voices(), want = load(KEY_VOICE);
    for (var i = 0; i < all.length; i++) if (all[i].name === want) return all[i];
    return all[0] || null;
  };
  N.setVoice = function (name) { save(KEY_VOICE, name); };

  // ---------------------------------------------------------------------
  // Texto a leer
  // ---------------------------------------------------------------------
  var SUP = /[⁰¹²³⁴-⁹]+/g;
  function clean(t) {
    return String(t || '')
      .replace(/https?:\/\/\S+/g, ' ')          // las direcciones web no se leen
      .replace(SUP, '')                          // llamadas a las fuentes
      .replace(/☐/g, ' ').replace(/_{2,}/g, ' ')
      .replace(/\s*·\s*/g, ', ')
      .replace(/\bN\/A\b/g, 'no aplica')
      .replace(/\s+/g, ' ').trim();
  }
  /** Frases cortas: algunos teléfonos cortan la voz si el texto es largo. */
  function split(text) {
    var out = [], parts = text.match(/[^.!?;:]+[.!?;:]*\s*/g) || [text], cur = '';
    parts.forEach(function (p) {
      if ((cur + p).length > 220 && cur) { out.push(cur.trim()); cur = ''; }
      cur += p;
    });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function collect(root, skip) {
    var items = [];
    function add(el, text) {
      text = clean(text);
      if (!text || !/[a-záéíóúñ0-9]/i.test(text)) return;
      split(text).forEach(function (s) { items.push({ el: el, text: s }); });
    }
    Array.prototype.forEach.call(root.children, function (el) {
      if (el === skip || el.classList.contains('pager') || el.classList.contains('narr')) return;
      if (el.classList.contains('itable')) {
        // Tabla: una fila por vez, cada dato con su encabezado.
        Array.prototype.forEach.call(el.children, function (row) {
          var bits = [];
          Array.prototype.forEach.call(row.children, function (c) { bits.push(c.innerText.replace(/\n+/g, ': ')); });
          add(row, bits.join('. '));
        });
        return;
      }
      var t = el.innerText || '';
      if (/^H[1-3]$/.test(el.tagName) && !/[.!?:]$/.test(t.trim())) t = t.trim() + '.';
      add(el, t.replace(/\n+/g, '. '));
    });
    return items;
  }

  // ---------------------------------------------------------------------
  // Lectura
  // ---------------------------------------------------------------------
  function mark(el) {
    var old = document.querySelector('.narr-now');
    if (old && old !== el) old.classList.remove('narr-now');
    if (!el) return;
    el.classList.add('narr-now');
    var r = el.getBoundingClientRect();
    if (r.top < 130 || r.bottom > window.innerHeight - 110) {
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
    }
  }

  function speakNext() {
    var s = session;
    if (!s || s.state !== 'play') return;
    if (s.i >= s.items.length) { N.stop(); return; }
    var it = s.items[s.i], id = ++runId;
    var u = new SpeechSynthesisUtterance(it.text);
    var v = N.voice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-UY';
    u.rate = N.rate();
    u.onend = function () {
      if (id !== runId || session !== s || s.state !== 'play') return;
      s.i++;
      speakNext();
    };
    u.onerror = function (e) {
      if (id !== runId || session !== s) return;
      if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
      N.stop();
      U.toast('El teléfono no pudo leer el texto. Revisar que tenga una voz en español instalada.', 5000);
    };
    s.utter = u;               // evita que el navegador la descarte antes de terminar
    mark(it.el);
    s.paint();
    synth.speak(u);
  }

  N.stop = function () {
    runId++;
    if (N.supported) synth.cancel();
    var s = session;
    session = null;
    mark(null);
    if (s) s.paint();
  };

  /** Barra «Escuchar» para una pantalla de lectura. Lee los elementos hijos de root. */
  N.bar = function (root) {
    if (!N.supported) return null;
    var bar = U.el('div', { class: 'narr' });
    var mine = null;
    function active() { return mine && session === mine; }
    function paint() {
      U.clear(bar);
      if (!active()) {
        bar.className = 'narr';
        bar.appendChild(U.el('button', { type: 'button', class: 'btn outline narr-main', onclick: start }, [U.icon('speaker', 18), 'Escuchar']));
        return;
      }
      var playing = mine.state === 'play';
      bar.className = 'narr on';
      U.add(bar, [
        U.el('button', { type: 'button', class: 'btn primary narr-main', onclick: toggle }, [U.icon(playing ? 'pause' : 'play', 18), playing ? 'Pausar' : 'Seguir']),
        U.el('button', { type: 'button', class: 'btn outline', 'aria-label': 'Detener la lectura', onclick: N.stop }, [U.icon('stop', 18)]),
        U.el('button', { type: 'button', class: 'btn outline narr-rate', 'aria-label': 'Velocidad de lectura', onclick: speed }, String(N.rate()).replace('.', ',') + '×'),
        U.el('span', { class: 'narr-pos', text: Math.min(mine.i + 1, mine.items.length) + ' / ' + mine.items.length })
      ]);
    }
    function start() {
      N.stop();
      var items = collect(root, bar);
      if (!items.length) { U.toast('No hay texto para leer en esta pantalla.'); return; }
      if (!N.voices().length) U.toast('El teléfono no informa una voz en español: se usa la que tenga por defecto.', 4500);
      mine = session = { items: items, i: 0, state: 'play', paint: paint };
      speakNext();
    }
    // La pausa corta la frase y «Seguir» la retoma desde el principio: así funciona igual en todos los teléfonos.
    function toggle() {
      if (!active()) return;
      if (mine.state === 'play') { mine.state = 'pause'; runId++; synth.cancel(); paint(); }
      else { mine.state = 'play'; speakNext(); }
    }
    function speed() {
      var r = RATES[(RATES.indexOf(N.rate()) + 1) % RATES.length];
      N.setRate(r);
      if (active() && mine.state === 'play') { runId++; synth.cancel(); speakNext(); }
      else paint();
    }
    paint();
    return bar;
  };

  /** Lee una frase de muestra (para probar la voz elegida). */
  N.sample = function () {
    N.stop();
    var u = new SpeechSynthesisUtterance('Esta es la voz del narrador de la Caja de Herramientas del Encargado de Protección.');
    var v = N.voice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-UY';
    u.rate = N.rate();
    synth.speak(u);
  };

  if (N.supported) {
    // Si la app se cierra o se recarga, la voz no sigue sola.
    window.addEventListener('pagehide', function () { synth.cancel(); });
    synth.getVoices();           // algunos navegadores cargan la lista recién al pedirla
  }
  window.Narrator = N;
})();
