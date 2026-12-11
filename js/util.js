/* Utilidades generales de la app CHEP. */
(function () {
  'use strict';
  var U = {};

  /** Crea un elemento. attrs: class, text, html, on* (eventos), data-*, etc. */
  U.el = function (tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, v);
      });
    }
    U.add(e, children);
    return e;
  };

  U.add = function (parent, children) {
    if (children === null || children === undefined || children === false) return parent;
    if (Array.isArray(children)) { children.forEach(function (c) { U.add(parent, c); }); return parent; }
    if (typeof children === 'string' || typeof children === 'number') parent.appendChild(document.createTextNode(String(children)));
    else parent.appendChild(children);
    return parent;
  };

  U.clear = function (e) { while (e.firstChild) e.removeChild(e.firstChild); return e; };

  U.esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /** Quita las marcas de negrita (**) que vienen del documento. */
  U.plain = function (s) { return String(s || '').replace(/\*\*/g, ''); };

  /** Parte un texto con marcas ** en tramos {x, b}. */
  U.segments = function (text) {
    var out = [];
    String(text || '').split('**').forEach(function (part, i) {
      if (part !== '') out.push({ x: part, b: i % 2 === 1 });
    });
    return out;
  };

  // Remisiones internas (CHEP-CIB, F-IA02, GP-08...) y direcciones web (las fuentes de las guías).
  var RE_CODE = /(CHEP-(?:CIB|IA|ALA|ACC|VID)|MRNT-P|GP-\d{2}|[FP]-[A-Z]{0,3}\d{2}|https?:\/\/[^\s<>"]+[^\s<>".,;:)\]])(?![\w-])/g;

  /**
   * Texto con negritas y, si linkCodes es verdadero, con las remisiones
   * (F-IA02, P-A07, CHEP-CIB...) convertidas en enlaces internos.
   */
  U.rich = function (text, linkCodes) {
    var frag = document.createDocumentFragment();
    U.segments(text).forEach(function (seg) {
      var host = seg.b ? document.createElement('strong') : frag;
      var lines = seg.x.split('\n');
      lines.forEach(function (line, li) {
        if (li > 0) host.appendChild(document.createElement('br'));
        if (!linkCodes || !window.M) { host.appendChild(document.createTextNode(line)); return; }
        var last = 0, m;
        RE_CODE.lastIndex = 0;
        while ((m = RE_CODE.exec(line))) {
          var web = /^https?:/.test(m[1]);
          var href = web ? m[1] : window.M.hrefFor(m[1]);
          if (!href) continue;
          if (m.index > last) host.appendChild(document.createTextNode(line.slice(last, m.index)));
          host.appendChild(web ? U.el('a', { class: 'ref web', href: href, target: '_blank', rel: 'noopener noreferrer', text: m[1] })
            : U.el('a', { class: 'ref', href: href, text: m[1] }));
          last = m.index + m[1].length;
        }
        if (last < line.length) host.appendChild(document.createTextNode(line.slice(last)));
      });
      if (seg.b) frag.appendChild(host);
    });
    return frag;
  };

  U.debounce = function (fn, ms) {
    var t = null;
    var d = function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(self, args); }, ms);
    };
    d.flush = function () { if (t) { clearTimeout(t); t = null; fn(); } };
    return d;
  };

  U.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };

  function p2(n) { return (n < 10 ? '0' : '') + n; }

  /** 'aaaa-mm-dd' -> 'dd/mm/aaaa' */
  U.fmtDate = function (iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || '');
  };
  /** 'aaaa-mm-ddThh:mm' -> 'dd/mm/aaaa hh:mm' */
  U.fmtDateTime = function (iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : (iso || '');
  };
  /** Marca de tiempo (ms) -> 'dd/mm/aaaa hh:mm' */
  U.fmtStamp = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  };
  U.todayIso = function () {
    var d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  };
  U.fileStamp = function () {
    var d = new Date();
    return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes());
  };

  /** Minúsculas sin tildes, para buscar. */
  U.norm = function (s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  };

  U.safeName = function (s) {
    return U.norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'registro';
  };

  var toastTimer = null;
  U.toast = function (msg, ms) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  };

  U.toastOff = function () {
    var t = document.getElementById('toast');
    clearTimeout(toastTimer);
    if (t) t.classList.remove('show');
  };

  /** Diálogo de confirmación propio (no usa confirm() del navegador). */
  U.confirm = function (title, message, okLabel, danger) {
    return new Promise(function (resolve) {
      var back = U.el('div', { class: 'modal-back' });
      function close(v) { back.remove(); resolve(v); }
      var box = U.el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, [
        U.el('h3', { text: title }),
        message ? U.el('p', { text: message }) : null,
        U.el('div', { class: 'modal-actions' }, [
          U.el('button', { class: 'btn ghost', type: 'button', text: 'Cancelar', onclick: function () { close(false); } }),
          U.el('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), type: 'button', text: okLabel || 'Aceptar', onclick: function () { close(true); } })
        ])
      ]);
      back.appendChild(box);
      back.addEventListener('click', function (e) { if (e.target === back) close(false); });
      document.body.appendChild(back);
    });
  };

  /** Descarga un Blob como archivo. */
  U.download = function (blob, name) {
    var url = URL.createObjectURL(blob);
    var a = U.el('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
  };

  /** Comparte un archivo con el menú del teléfono; si no se puede, lo descarga. */
  U.shareFile = function (blob, name, title) {
    var file;
    try { file = new File([blob], name, { type: blob.type }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: title || name }).then(function () { return 'shared'; }, function (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        U.download(blob, name);
        return 'downloaded';
      });
    }
    U.download(blob, name);
    return Promise.resolve('downloaded');
  };

  /** Íconos (trazos simples, 24x24). */
  var ICONS = {
    home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    alert: 'M12 3l10 18H2L12 3zM12 10v5M12 18h.01',
    more: 'M4 6h16M4 12h16M4 18h16',
    back: 'M15 5l-7 7 7 7',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
    book: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3V4zM5 17a3 3 0 013-3h10',
    steps: 'M5 6h.01M9 6h10M5 12h.01M9 12h10M5 18h.01M9 18h10',
    form: 'M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM9 8h6M9 12h6M9 16h3',
    plus: 'M12 5v14M5 12h14',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
    share: 'M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7',
    pdf: 'M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM14 3v5h5M9 13h6M9 17h6',
    print: 'M7 8V3h10v5M7 17H5a2 2 0 01-2-2v-5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M7 14h10v7H7z',
    camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM12 17a4 4 0 100-8 4 4 0 000 8z',
    check: 'M5 12l5 5 9-10',
    chevron: 'M9 5l7 7-7 7',
    note: 'M5 4h14v12H9l-4 4V4z',
    pen: 'M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 6l3 3',
    copy: 'M9 9h10v11H9zM5 15V4h10',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
    sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 17a5 5 0 100-10 5 5 0 000 10z',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z',
    download: 'M12 3v12M8 11l4 4 4-4M5 21h14',
    upload: 'M12 15V3M8 7l4-4 4 4M5 21h14',
    x: 'M6 6l12 12M18 6L6 18',
    speaker: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12',
    play: 'M7 4l13 8-13 8V4z',
    pause: 'M8 5v14M16 5v14',
    stop: 'M6 6h12v12H6z',
    folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z',
    info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 11v6M12 7h.01'
  };
  U.icon = function (name, size) {
    var s = size || 22;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', s);
    svg.setAttribute('height', s);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ico');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICONS[name] || ICONS.info);
    svg.appendChild(p);
    return svg;
  };

  window.U = U;
})();
