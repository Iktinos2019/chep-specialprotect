/* Pantallas y navegación de la app CHEP. */
(function () {
  'use strict';
  var U = window.U, M = window.M, Store = window.Store, F = window.F, R = window.R, P = window.P;
  var $view = document.getElementById('view'), $bar = document.getElementById('topbar'), $nav = document.getElementById('nav');
  var App = { profile: {}, tabs: {}, query: '', filter: 'todos', installEvt: null, stack: [], scroll: {}, token: 0, current: null, pending: 0 };
  var leave = null;

  // ---------------------------------------------------------------------
  // Barra superior y navegación inferior
  // ---------------------------------------------------------------------
  function setBar(o) {
    U.clear($bar);
    if (o.brand) {
      $bar.className = 'topbar brand';
      U.add($bar, [
        U.el('img', { class: 'tb-logo', src: 'img/sp-320.png', alt: '' }),
        U.el('div', { class: 'tb-titles' }, [
          U.el('div', { class: 'tb-brand', text: 'SPECIAL PROTECT' }),
          U.el('div', { class: 'tb-sub', text: 'Uruguay · Seguridad especializada' })
        ])
      ]);
    } else {
      $bar.className = 'topbar';
      U.add($bar, [
        U.el('button', { type: 'button', class: 'icon-btn tb-back', 'aria-label': 'Volver', onclick: goBack }, U.icon('back', 24)),
        U.el('div', { class: 'tb-titles' }, [
          U.el('div', { class: 'tb-title', text: o.title || '' }),
          o.sub ? U.el('div', { class: 'tb-sub' }, o.sub) : null
        ]),
        o.actions ? U.el('div', { class: 'tb-actions' }, o.actions) : null
      ]);
    }
    document.title = (o.title ? o.title + ' · ' : '') + 'CHEP · Special Protect';
  }

  var NAV = [
    { href: '#/', icon: 'home', label: 'Inicio', match: /^#\/?$|^#\/(doc|buscar)/ },
    { href: '#/registros', icon: 'list', label: 'Registros', match: /^#\/(registros|rec)/ },
    { href: '#/pendientes', icon: 'alert', label: 'Pendientes', match: /^#\/pendientes/ },
    { href: '#/mas', icon: 'more', label: 'Más', match: /^#\/mas/ }
  ];
  function paintNav() {
    U.clear($nav);
    var h = location.hash || '#/';
    NAV.forEach(function (n) {
      var on = n.match.test(h);
      var badge = n.icon === 'alert' && App.pending > 0 ? U.el('span', { class: 'nav-badge', text: App.pending > 99 ? '99+' : String(App.pending) }) : null;
      $nav.appendChild(U.el('a', { class: 'nav-i' + (on ? ' on' : ''), href: n.href, 'aria-current': on ? 'page' : null }, [U.icon(n.icon, 22), U.el('span', { text: n.label }), badge]));
    });
  }
  function refreshPending() {
    return Store.listRecords().then(function (all) {
      var n = 0;
      all.forEach(function (r) { if (r.def) n += F.summary(r).flags.length; });
      App.pending = n;
      paintNav();
      return all;
    });
  }

  // ---------------------------------------------------------------------
  // Rutas
  // ---------------------------------------------------------------------
  function parse(h) {
    return (h || '').replace(/^#\/?/, '').split('?')[0].split('/').map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } });
  }
  function queryOf(h) {
    var q = {}, i = (h || '').indexOf('?');
    if (i < 0) return q;
    h.slice(i + 1).split('&').forEach(function (kv) { var p = kv.split('='); q[p[0]] = decodeURIComponent(p[1] || ''); });
    return q;
  }
  function parentOf(h) {
    var p = parse(h);
    if (p[0] === 'doc' && p.length > 2) return '#/doc/' + p[1];
    if (p[0] === 'rec' && p[2]) return '#/rec/' + p[1];
    if (p[0] === 'rec') return '#/registros';
    return '#/';
  }
  function go(h) { location.hash = h; }
  function goBack() {
    if (App.stack.length > 1) history.back();
    else go(parentOf(location.hash));
  }

  function route() {
    var LK = window.Lock;
    if (LK && LK.enabled && !LK.unlocked) { showLock(); return; }
    if (!App.started) return;
    var h = location.hash || '#/';
    if (App.current) App.scroll[App.current] = window.scrollY;
    var isBack = false;
    if (App.stack.length > 1 && App.stack[App.stack.length - 2] === h) { App.stack.pop(); isBack = true; }
    else if (App.stack[App.stack.length - 1] !== h) App.stack.push(h);
    App.current = h;
    if (leave) { try { leave(); } catch (e) { /* nada */ } leave = null; }
    if (window.Narrator) window.Narrator.stop();      // al cambiar de pantalla, el narrador se calla
    document.body.classList.remove('no-nav');

    var tk = ++App.token;
    var ctx = {
      alive: function () { return tk === App.token; },
      mount: function (node) {
        if (tk !== App.token) return false;
        U.clear($view);
        $view.appendChild(node);
        return true;
      }
    };
    var p = parse(h), q = queryOf(h), res;
    try {
      if (!p[0]) res = homeView(ctx);
      else if (p[0] === 'doc' && p[2] === 's') res = sectionView(ctx, p[1], p[3]);
      else if (p[0] === 'doc' && p[2] === 'p') res = procView(ctx, p[1], p[3]);
      else if (p[0] === 'doc' && p[2] === 'f') res = formView(ctx, p[1], p[3]);
      else if (p[0] === 'doc') res = docView(ctx, p[1]);
      else if (p[0] === 'rec' && p[2] === 'reporte') res = reportView(ctx, p[1]);
      else if (p[0] === 'rec') res = editView(ctx, p[1], q);
      else if (p[0] === 'registros') res = recordsView(ctx);
      else if (p[0] === 'pendientes') res = pendingView(ctx);
      else if (p[0] === 'mas') res = moreView(ctx);
      else if (p[0] === 'buscar') res = searchView(ctx);
      else res = notFound(ctx);
    } catch (err) {
      console.error(err);
      res = errorView(ctx, err);
    }
    Promise.resolve(res).catch(function (err) { console.error(err); errorView(ctx, err); }).then(function () {
      if (!ctx.alive()) return;
      paintNav();
      if (!q.b) window.scrollTo(0, isBack ? (App.scroll[h] || 0) : 0);
    });
  }

  function notFound(ctx) {
    setBar({ title: 'No encontrado' });
    ctx.mount(U.el('div', { class: 'page' }, [U.el('div', { class: 'empty' }, [U.el('p', { text: 'Esta pantalla no existe o el contenido cambió.' }), U.el('a', { class: 'btn primary', href: '#/', text: 'Ir al inicio' })])]));
  }
  function unreadable(ctx, rec) {
    setBar({ title: rec.form, sub: 'No se pudo abrir' });
    ctx.mount(U.el('div', { class: 'page' }, [U.el('div', { class: 'empty' }, [
      U.el('p', { text: 'Este registro está cifrado con otra clave y no se pudo abrir.' }),
      U.el('p', { class: 'muted', text: 'Si viene de otra instalación, hay que recuperarlo desde su carpeta o su copia con el PIN con el que se guardó.' }),
      U.el('a', { class: 'btn primary', href: '#/registros', text: 'Ir a Registros' })
    ])]));
  }
  function errorView(ctx, err) {
    setBar({ title: 'Error' });
    ctx.mount(U.el('div', { class: 'page' }, [U.el('div', { class: 'empty' }, [U.el('p', { text: 'Ocurrió un error al mostrar esta pantalla.' }), U.el('p', { class: 'muted', text: String(err && err.message || err) }), U.el('a', { class: 'btn primary', href: '#/', text: 'Ir al inicio' })])]));
  }

  // ---------------------------------------------------------------------
  // Piezas comunes
  // ---------------------------------------------------------------------
  function searchBox(value) {
    var input = U.el('input', { class: 'search-in', type: 'search', placeholder: 'Buscar en las guías y formularios', 'aria-label': 'Buscar', enterkeyhint: 'search' });
    input.value = value || '';
    var form = U.el('form', { class: 'search', role: 'search' }, [U.icon('search', 20), input]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      App.query = input.value.trim();
      if (!App.query) return;
      if (parse(location.hash)[0] === 'buscar') route(); else go('#/buscar');
    });
    return form;
  }

  function docCard(d) {
    var meta = d.isGuide ? (d.sections.length + ' apartados') : d.isRef ? (d.revision || '') : (d.forms.length + ' formularios · ' + d.procs.length + ' procedimientos');
    return U.el('a', { class: 'card doc-card', href: '#/doc/' + d.code }, [
      U.el('div', { class: 'doc-main' }, [
        U.el('span', { class: 'doc-code', text: d.code }),
        U.el('span', { class: 'doc-area', text: d.area }),
        d.subtitle ? U.el('span', { class: 'doc-sub', text: d.subtitle }) : null,
        U.el('span', { class: 'doc-meta', text: meta })
      ]),
      U.icon('chevron', 20)
    ]);
  }

  /** Guías prácticas de instalación (PDF). La lista la arma el conversor en data/guias-data.js. */
  function guideList() {
    var g = window.GUIAS_DATA;
    return g && g.guias ? g.guias : [];
  }

  /** PDF de un documento (CHEP, MRNT-P o guía), si el conversor lo dejó en la app. */
  function pdfInfo(code) {
    var g = window.GUIAS_DATA || {}, hit = null;
    (g.guias || []).concat(g.pdfs || []).forEach(function (p) { if (p.code === code) hit = p; });
    return hit;
  }

  /** Botón «Descargar PDF». El archivo no viene con la app: se baja en el momento (necesita conexión la primera vez). */
  function pdfButton(doc) {
    var p = pdfInfo(doc.code);
    if (!p) return null;
    var name = doc.code + (doc.isGuide ? ' - ' + doc.area : '') + '.pdf';
    var btn = U.el('button', { type: 'button', class: 'btn outline wide-btn' }, [U.icon('download', 18), 'Descargar PDF (' + p.kb + ' KB)']);
    btn.addEventListener('click', function () {
      btn.disabled = true;
      fetch(p.file + '?v=' + p.hash).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      }).then(function (blob) {
        U.download(new Blob([blob], { type: 'application/pdf' }), name);
        U.toast('PDF descargado: ' + name, 4000);
      }).catch(function () {
        U.toast('No se pudo bajar el PDF. Hace falta conexión la primera vez.', 4500);
      }).then(function () { btn.disabled = false; });
    });
    return btn;
  }

  /** Guía que todavía no tiene su texto en la app: se abre el PDF. */
  function guideCard(g) {
    return U.el('a', { class: 'card doc-card', href: g.file + '?v=' + g.hash, target: '_blank', rel: 'noopener', type: 'application/pdf' }, [
      U.el('div', { class: 'doc-main' }, [
        U.el('span', { class: 'doc-code', text: g.code }),
        U.el('span', { class: 'doc-area', text: g.title }),
        g.subtitle ? U.el('span', { class: 'doc-sub', text: g.subtitle }) : null,
        U.el('span', { class: 'doc-meta', text: g.ud + ' · PDF · ' + g.kb + ' KB' })
      ]),
      U.icon('pdf', 20)
    ]);
  }

  /** Los tres QR de derechos de autor, como en la portada de los documentos. */
  function qrRow() {
    var imgs = U.el('div', { class: 'qr-imgs' });
    [1, 2, 3].forEach(function (n) {
      imgs.appendChild(U.el('img', { src: 'img/qr' + n + '.png', alt: 'QR de derechos de autor ' + n, width: '177', height: '187', loading: 'lazy' }));
    });
    return U.el('div', { class: 'qr-row' }, [U.el('span', { class: 'qr-cap', text: 'Derechos de autor' }), imgs]);
  }

  function statusChip(rec) {
    var fin = rec.status === 'finalizado';
    return U.el('span', { class: 'st ' + (fin ? 'fin' : 'bor'), text: fin ? 'Finalizado' : 'Borrador' });
  }

  function recordItem(rec) {
    var site = rec.def ? F.siteOf(rec) : '';
    var sum = rec.def ? F.summary(rec) : { total: 0, done: 0, flags: [] };
    return U.el('a', { class: 'card rec-item', href: '#/rec/' + rec.id }, [
      U.el('div', { class: 'ri-main' }, [
        U.el('div', { class: 'ri-top' }, [U.el('span', { class: 'doc-code', text: rec.form }), statusChip(rec), rec._locked ? U.el('span', { class: 'st bor', text: 'No se pudo abrir' }) : null]),
        U.el('div', { class: 'ri-title', text: rec.title }),
        site ? U.el('div', { class: 'ri-site', text: site }) : null,
        U.el('div', { class: 'ri-meta', text: 'Modificado ' + U.fmtStamp(rec.updatedAt) + (sum.total ? ' · ' + sum.done + '/' + sum.total + ' controles' : '') + (sum.flags.length ? ' · ' + sum.flags.length + ' para el F-08' : '') })
      ]),
      U.icon('chevron', 20)
    ]);
  }

  function metaCard(cells) {
    var dl = U.el('dl', { class: 'meta' });
    cells.forEach(function (cell) {
      var key = null, val = [];
      function flush() {
        if (key === null && !val.length) return;
        dl.appendChild(U.el('div', { class: 'meta-i' }, [U.el('dt', { text: key || '' }), U.el('dd', {}, U.rich(val.join('\n'), true))]));
        key = null; val = [];
      }
      String(cell).split('\n').forEach(function (line) {
        var m = /^\*\*(.+?)\*\*$/.exec(line.trim());
        if (m) { flush(); key = m[1]; } else if (line.trim()) val.push(line.trim());
      });
      flush();
    });
    return dl;
  }

  /** Dibuja bloques de guía o de procedimiento (solo lectura). */
  function renderBlocks(blocks, docCode) {
    var frag = document.createDocumentFragment();
    blocks.forEach(function (b) {
      var node = null, m;
      switch (b.t) {
        case 'h2': node = U.el('h2', { class: 'g-h2', text: b.x }); break;
        case 'p':
          m = /^(\d{1,2})[.)]\s+([\s\S]+)$/.exec(b.x);
          if (m) node = U.el('div', { class: 'g-step' }, [U.el('span', { class: 'g-n', text: m[1] }), U.el('div', { class: 'g-st' }, U.rich(m[2], true))]);
          else node = U.el('p', { class: 'g-p' }, U.rich(b.x, true));
          break;
        case 'li': node = U.el('p', { class: 'g-li' }, U.rich(b.x, true)); break;
        case 'al': node = U.el('p', { class: 'g-li al' }, U.rich(b.x, true)); break;
        case 'sm': node = U.el('p', { class: 'g-sm' }, U.rich(b.x, true)); break;
        case 'box': node = U.el('div', { class: 'note ' + (b.k === 'crit' ? 'crit' : 'info') }, U.rich(b.x, true)); break;
        case 'bar': node = U.el('div', { class: 'f-bar', text: b.x }); break;
        case 'meta': node = metaCard(b.c || []); break;
        case 'tbl': node = F.infoTable(b.h, b.r, true); break;
        case 'chk': node = U.el('p', { class: 'g-li' }, U.rich(b.x, true)); break;
        case 'procref':
          node = U.el('a', { class: 'card link-card', href: '#/doc/' + docCode + '/p/' + b.code }, [
            U.el('div', { class: 'doc-main' }, [U.el('span', { class: 'doc-code', text: b.code }), U.el('span', { class: 'lc-title', text: b.x })]), U.icon('chevron', 20)
          ]);
          break;
        default: if (b.x) node = U.el('p', { class: 'g-p' }, U.rich(b.x, true));
      }
      if (node) frag.appendChild(node);
    });
    return frag;
  }

  function choose(title, message, options) {
    return new Promise(function (resolve) {
      var back = U.el('div', { class: 'modal-back' });
      function close(v) { back.remove(); resolve(v); }
      var list = U.el('div', { class: 'choose' });
      options.forEach(function (o) {
        list.appendChild(U.el('button', { type: 'button', class: 'choose-b', onclick: function () { close(o.value); } }, [U.el('span', { class: 'choose-l', text: o.label }), o.sub ? U.el('span', { class: 'choose-s', text: o.sub }) : null]));
      });
      back.appendChild(U.el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, [
        U.el('h3', { text: title }), message ? U.el('p', { text: message }) : null, list,
        U.el('div', { class: 'modal-actions' }, [U.el('button', { type: 'button', class: 'btn ghost', text: 'Cancelar', onclick: function () { close(null); } })])
      ]));
      back.addEventListener('click', function (e) { if (e.target === back) close(null); });
      document.body.appendChild(back);
    });
  }

  // ---------------------------------------------------------------------
  // Inicio
  // ---------------------------------------------------------------------
  function homeView(ctx) {
    setBar({ brand: true });
    var page = U.el('div', { class: 'page' });
    var nGuias = M.docs.filter(function (d) { return d.isGuide; }).length;
    var nChep = M.docs.filter(function (d) { return !d.isGuide && !d.isRef; }).length;
    var nForms = M.docs.reduce(function (a, d) { return a + d.forms.length; }, 0);
    function stat(n, label) { return U.el('div', { class: 'hero-stat' }, [U.el('b', { text: String(n) }), U.el('span', { text: label })]); }
    var net = U.el('div', { class: 'hero-net' });
    function paintNet() {
      var on = navigator.onLine !== false;
      net.className = 'hero-net' + (on ? ' on' : '');
      U.clear(net);
      U.add(net, [U.el('i', { 'aria-hidden': 'true' }), on ? 'En línea' : 'Sin conexión · funciona igual']);
    }
    paintNet();
    window.ononline = window.onoffline = paintNet;
    page.appendChild(U.el('section', { class: 'hero' }, [
      U.el('span', { class: 'hud tl', 'aria-hidden': 'true' }), U.el('span', { class: 'hud tr', 'aria-hidden': 'true' }),
      U.el('span', { class: 'hud bl', 'aria-hidden': 'true' }), U.el('span', { class: 'hud br', 'aria-hidden': 'true' }),
      net,
      U.el('div', { class: 'hero-emblem' }, [
        U.el('span', { class: 'ring r1', 'aria-hidden': 'true' }),
        U.el('span', { class: 'ring r2', 'aria-hidden': 'true' }),
        U.el('img', { class: 'hero-logo', src: 'img/sp-320.png', alt: 'Emblema de Special Protect Uruguay', width: '112', height: '111' })
      ]),
      U.el('p', { class: 'hero-kicker', text: 'CHEP' }),
      U.el('h1', { class: 'hero-title' }, [
        U.el('span', { class: 'ht-1', text: 'Caja de Herramientas' }), ' ',
        U.el('span', { class: 'ht-2', text: 'del Encargado de Protección' })
      ]),
      U.el('div', { class: 'hero-stats' }, [stat(nGuias, 'guías'), stat(nChep, 'CHEP'), stat(nForms, 'formularios')])
    ]));
    page.appendChild(searchBox(''));
    var recent = U.el('section', { class: 'sec', hidden: true });
    page.appendChild(recent);
    // Primero cómo instalar (guías prácticas) y después cómo mantener (CHEP).
    var guias = M.docs.filter(function (d) { return d.isGuide; });
    var soloPdf = guideList().filter(function (g) { return !M.byCode[g.code]; });
    // Cada listado es un botón desplegable; la app recuerda cuáles quedaron abiertos.
    var openGroups = {};
    try { openGroups = JSON.parse(localStorage.getItem('chep-grupos') || '{}') || {}; } catch (e) { openGroups = {}; }
    function group(id, icon, title, sub, count, body) {
      var det = U.el('details', { class: 'grp' });
      if (openGroups[id]) det.open = true;
      det.appendChild(U.el('summary', { class: 'grp-head' }, [
        U.el('span', { class: 'grp-ico' }, U.icon(icon, 22)),
        U.el('span', { class: 'grp-main' }, [U.el('span', { class: 'grp-t', text: title }), U.el('span', { class: 'grp-s', text: sub })]),
        U.el('span', { class: 'grp-n', text: String(count) }),
        U.el('span', { class: 'grp-chev' }, U.icon('chevron', 20))
      ]));
      det.appendChild(U.el('div', { class: 'grp-body' }, body));
      det.addEventListener('toggle', function () {
        openGroups[id] = det.open;
        try { localStorage.setItem('chep-grupos', JSON.stringify(openGroups)); } catch (e) { /* sin almacenamiento */ }
      });
      page.appendChild(det);
    }
    if (guias.length || soloPdf.length) {
      var gc = U.el('div', { class: 'cards' });
      guias.forEach(function (d) { gc.appendChild(docCard(d)); });
      soloPdf.forEach(function (g) { gc.appendChild(guideCard(g)); });
      group('guias', 'book', 'Guías prácticas', 'Cómo instalar', guias.length + soloPdf.length, [gc, qrRow()]);
    }
    var cheps = M.docs.filter(function (d) { return !d.isRef && !d.isGuide; });
    var cards = U.el('div', { class: 'cards' });
    cheps.forEach(function (d) { cards.appendChild(docCard(d)); });
    group('chep', 'shield', 'CHEP', 'Cómo mantener', cheps.length, [cards]);
    var refs = M.docs.filter(function (d) { return d.isRef; });
    if (refs.length) {
      var rc = U.el('div', { class: 'cards' });
      refs.forEach(function (d) { rc.appendChild(docCard(d)); });
      group('ref', 'info', 'Referencia normativa', refs.map(function (d) { return d.code; }).join(' · '), refs.length, [rc]);
    }
    if (App.installEvt) {
      page.appendChild(U.el('button', { type: 'button', class: 'btn outline wide-btn', onclick: doInstall }, [U.icon('download', 18), 'Instalar la app en este teléfono']));
    }
    var FD = window.Folder;
    // El aviso aparece solo si la reconexión automática ya se intentó y no resultó.
    if (FD && (FD.status === 'error' || (FD.status === 'needs-permission' && FD.autoTried))) {
      page.insertBefore(U.el('div', { class: 'note crit lock' }, [
        U.el('span', { text: 'La carpeta de datos «' + FD.name + '» está desconectada: las copias no se están guardando.' }),
        U.el('button', { type: 'button', class: 'btn small outline', text: 'Reconectar', onclick: function () {
          FD.reconnect().then(function (okFolder) {
            U.toast(okFolder ? 'Carpeta reconectada.' : 'No se dio permiso. Se puede elegir otra carpeta en «Más».', 4000);
            route();
          });
        } })
      ]), recent);
    }
    ctx.mount(page);
    return refreshPending().then(function (all) {
      if (!ctx.alive()) return;
      var drafts = all.filter(function (r) { return r.status !== 'finalizado' && r.def; }).slice(0, 3);
      if (!drafts.length) return;
      recent.hidden = false;
      U.add(recent, [U.el('h2', { class: 'sec-t', text: 'Continuar' }), U.el('div', { class: 'cards' }, drafts.map(recordItem))]);
    });
  }

  // ---------------------------------------------------------------------
  // CHEP: guía, procedimientos y formularios
  // ---------------------------------------------------------------------
  function docView(ctx, code) {
    var doc = M.byCode[code];
    if (!doc) return notFound(ctx);
    setBar({ title: doc.code, sub: doc.area });
    var page = U.el('div', { class: 'page' });
    var head = U.el('section', { class: 'doc-head' });
    doc.coverTop.forEach(function (t) { head.appendChild(U.el('p', { class: 'muted small', text: t })); });
    U.add(head, [
      U.el('p', { class: 'kicker', text: doc.kind }),
      U.el('h1', { text: doc.area }),
      doc.subtitle ? U.el('p', { class: 'doc-head-sub', text: doc.subtitle }) : null,
      doc.finalidad ? U.el('div', { class: 'note info' }, U.rich(doc.finalidad, true)) : null
    ]);
    if (doc.isGuide) doc.coverBottom.forEach(function (t) { head.appendChild(U.el('p', { class: 'muted small', text: t })); });
    else if (doc.revision) head.appendChild(U.el('p', { class: 'muted small', text: doc.revision }));
    head.appendChild(qrRow());
    page.appendChild(head);
    U.add(page, pdfButton(doc));

    if (doc.isRef || doc.isGuide) {
      page.appendChild(renderBlocks(doc.intro, doc.code));
      var list = U.el('div', { class: 'cards' });
      doc.sections.forEach(function (s) {
        list.appendChild(U.el('a', { class: 'card link-card', href: '#/doc/' + doc.code + '/s/' + s.id }, [U.el('div', { class: 'doc-main' }, U.el('span', { class: 'lc-title', text: s.title })), U.icon('chevron', 20)]));
      });
      page.appendChild(list);
      if (doc.forms.length) {
        page.appendChild(U.el('h2', { class: 'sec-t', text: 'Anexos para completar' }));
        var alist = U.el('div', { class: 'cards' });
        doc.forms.forEach(function (f) {
          var meta = U.el('span', { class: 'doc-meta' });
          alist.appendChild(U.el('a', { class: 'card link-card', href: '#/doc/' + doc.code + '/f/' + f.code }, [
            U.el('div', { class: 'doc-main' }, [U.el('span', { class: 'lc-title', text: f.title }), meta]),
            U.icon('form', 20)
          ]));
          f.__meta = meta;
        });
        page.appendChild(alist);
      }
      ctx.mount(page);
      if (!doc.forms.length) return null;
      return Store.listRecords().then(function (all) {
        if (!ctx.alive()) return;
        doc.forms.forEach(function (f) {
          var n = all.filter(function (r) { return r.form === f.code && r.def; }).length;
          if (n) f.__meta.textContent = n + (n === 1 ? ' registro guardado' : ' registros guardados');
        });
      });
    }

    var tabs = [
      { id: 'guia', label: 'Guía', n: doc.sections.length, icon: 'book' },
      { id: 'proc', label: 'Procedimientos', n: doc.procs.length, icon: 'steps' },
      { id: 'form', label: 'Formularios', n: doc.forms.length, icon: 'form' }
    ];
    var current = App.tabs[code] || 'guia';
    var tabBar = U.el('div', { class: 'tabs', role: 'tablist' });
    var panel = U.el('div', { class: 'tab-panel', role: 'tabpanel' });
    var counts = {};

    function paintPanel() {
      U.clear(panel);
      var list = U.el('div', { class: 'cards' });
      if (current === 'guia') {
        doc.sections.forEach(function (s) {
          list.appendChild(U.el('a', { class: 'card link-card', href: '#/doc/' + doc.code + '/s/' + s.id }, [
            U.el('span', { class: 'num', text: s.num || '•' }),
            U.el('div', { class: 'doc-main' }, U.el('span', { class: 'lc-title', text: s.name })),
            U.icon('chevron', 20)
          ]));
        });
      } else if (current === 'proc') {
        doc.procs.forEach(function (p) {
          list.appendChild(U.el('a', { class: 'card link-card', href: '#/doc/' + doc.code + '/p/' + p.code }, [
            U.el('div', { class: 'doc-main' }, [U.el('span', { class: 'doc-code', text: p.code }), U.el('span', { class: 'lc-title', text: p.title })]),
            U.icon('chevron', 20)
          ]));
        });
      } else {
        panel.appendChild(renderBlocks(doc.formsIntro.filter(function (b) { return b.t === 'box'; }), doc.code));
        doc.forms.forEach(function (f) {
          var n = counts[f.code] || 0;
          list.appendChild(U.el('a', { class: 'card link-card', href: '#/doc/' + doc.code + '/f/' + f.code }, [
            U.el('div', { class: 'doc-main' }, [
              U.el('span', { class: 'doc-code', text: f.code }),
              U.el('span', { class: 'lc-title', text: f.title }),
              n ? U.el('span', { class: 'doc-meta', text: n + (n === 1 ? ' registro guardado' : ' registros guardados') }) : null
            ]),
            U.icon('chevron', 20)
          ]));
        });
      }
      panel.appendChild(list);
    }
    function paintTabs() {
      U.clear(tabBar);
      tabs.forEach(function (t) {
        tabBar.appendChild(U.el('button', {
          type: 'button', class: 'tab' + (t.id === current ? ' on' : ''), role: 'tab', 'aria-selected': t.id === current ? 'true' : 'false',
          onclick: function () { current = t.id; App.tabs[code] = t.id; paintTabs(); paintPanel(); }
        }, [U.icon(t.icon, 18), U.el('span', { text: t.label }), U.el('span', { class: 'tab-n', text: String(t.n) })]));
      });
    }
    paintTabs();
    paintPanel();
    page.appendChild(tabBar);
    page.appendChild(panel);
    ctx.mount(page);
    return Store.listRecords().then(function (all) {
      if (!ctx.alive()) return;
      all.forEach(function (r) { counts[r.form] = (counts[r.form] || 0) + 1; });
      if (current === 'form') paintPanel();
    });
  }

  function pager(prev, next) {
    if (!prev && !next) return null;
    return U.el('div', { class: 'pager' }, [
      prev ? U.el('a', { class: 'btn ghost', href: prev.href }, [U.icon('back', 18), U.el('span', { text: prev.label })]) : U.el('span'),
      next ? U.el('a', { class: 'btn ghost', href: next.href }, [U.el('span', { text: next.label }), U.icon('chevron', 18)]) : U.el('span')
    ]);
  }

  function sectionView(ctx, code, sid) {
    var doc = M.byCode[code];
    var idx = -1;
    if (doc) doc.sections.forEach(function (s, i) { if (s.id === sid) idx = i; });
    if (idx < 0) return notFound(ctx);
    var sec = doc.sections[idx];
    setBar({ title: doc.code, sub: doc.area });
    var page = U.el('div', { class: 'page reader' });
    page.appendChild(U.el('h1', { class: 'g-h1', text: sec.title }));
    U.add(page, window.Narrator.bar(page));
    page.appendChild(renderBlocks(sec.blocks, doc.code));
    var pv = doc.sections[idx - 1], nx = doc.sections[idx + 1];
    U.add(page, pager(pv ? { href: '#/doc/' + code + '/s/' + pv.id, label: pv.num ? 'Apartado ' + pv.num : 'Anterior' } : null, nx ? { href: '#/doc/' + code + '/s/' + nx.id, label: nx.num ? 'Apartado ' + nx.num : 'Siguiente' } : null));
    ctx.mount(page);
    return null;
  }

  function procView(ctx, code, pcode) {
    var doc = M.byCode[code];
    var idx = -1;
    if (doc) doc.procs.forEach(function (p, i) { if (p.code === pcode) idx = i; });
    if (idx < 0) return notFound(ctx);
    var proc = doc.procs[idx];
    setBar({ title: proc.code, sub: doc.code + ' · ' + doc.area });
    var page = U.el('div', { class: 'page reader' });
    page.appendChild(U.el('p', { class: 'kicker', text: 'Procedimiento ' + proc.code }));
    page.appendChild(U.el('h1', { class: 'g-h1', text: proc.title }));
    U.add(page, window.Narrator.bar(page));
    page.appendChild(renderBlocks(proc.blocks, doc.code));
    var pv = doc.procs[idx - 1], nx = doc.procs[idx + 1];
    U.add(page, pager(pv ? { href: '#/doc/' + code + '/p/' + pv.code, label: pv.code } : null, nx ? { href: '#/doc/' + code + '/p/' + nx.code, label: nx.code } : null));
    ctx.mount(page);
    return null;
  }

  function formView(ctx, code, fcode) {
    var doc = M.byCode[code], form = null;
    if (doc) doc.forms.forEach(function (f) { if (f.code === fcode) form = f; });
    if (!form) return notFound(ctx);
    setBar({ title: form.code, sub: doc.code + ' · ' + doc.area });
    var st = M.formStats(form);
    var bits = [];
    if (st.chk) bits.push(st.chk + ' controles con escala');
    if (st.fields) bits.push(st.fields + ' campos');
    if (st.tables) bits.push(st.tables + (st.tables === 1 ? ' tabla' : ' tablas'));
    var page = U.el('div', { class: 'page' });
    page.appendChild(U.el('section', { class: 'doc-head' }, [
      U.el('p', { class: 'kicker', text: (form.annex ? 'Anexo para completar · ' + doc.code : 'Formulario ' + form.code) }),
      U.el('h1', { text: form.title }),
      bits.length ? U.el('p', { class: 'muted small', text: bits.join(' · ') }) : null
    ]));
    page.appendChild(U.el('button', { type: 'button', class: 'btn primary wide-btn', onclick: function () {
      var rec = F.newRecord(doc, form, App.profile);
      Store.requestPersist();
      Store.putRecord(rec).then(function () { go('#/rec/' + rec.id); });
    } }, [U.icon('plus', 20), 'Nuevo registro']));
    page.appendChild(renderBlocks(doc.formsIntro.filter(function (b) { return b.t === 'box'; }), doc.code));
    var listWrap = U.el('section', { class: 'sec' });
    page.appendChild(listWrap);
    ctx.mount(page);
    return Store.listRecords().then(function (all) {
      if (!ctx.alive()) return;
      var mine = all.filter(function (r) { return r.form === form.code && r.def; });
      listWrap.appendChild(U.el('h2', { class: 'sec-t', text: 'Registros de este formulario' }));
      if (!mine.length) listWrap.appendChild(U.el('p', { class: 'muted', text: 'Todavía no hay registros. Tocar «Nuevo registro» para completar esta hoja.' }));
      else listWrap.appendChild(U.el('div', { class: 'cards' }, mine.map(recordItem)));
    });
  }

  // ---------------------------------------------------------------------
  // Completar un registro
  // ---------------------------------------------------------------------
  function editView(ctx, id, q) {
    return Promise.all([Store.getRecord(id), Store.listRecords()]).then(function (res) {
      if (!ctx.alive()) return;
      var rec = res[0];
      if (!rec || !rec.def) return notFound(ctx);
      if (rec._locked) return unreadable(ctx, rec);
      var sugMap = F.collectSuggestions(res[1].filter(function (r) { return r.id !== rec.id; }));
      var locked = rec.status === 'finalizado';
      document.body.classList.add('no-nav');

      var state = U.el('span', { class: 'save-state', text: locked ? 'Finalizado' : 'Guardado' });
      setBar({
        title: rec.form, sub: state,
        actions: [U.el('a', { class: 'icon-btn', href: '#/rec/' + rec.id + '/reporte', 'aria-label': 'Ver el reporte' }, U.icon('eye', 22))]
      });

      var progBar = U.el('div', { class: 'prog-bar' }, U.el('i'));
      var progTxt = U.el('span', { class: 'prog-t' });
      function paintProgress() {
        var s = F.summary(rec);
        if (!s.total) { progTxt.textContent = 'Sin controles con escala'; progBar.firstChild.style.width = '0%'; return; }
        progBar.firstChild.style.width = Math.round(100 * s.done / s.total) + '%';
        progTxt.textContent = s.done + ' de ' + s.total + ' controles' + (s.flags.length ? ' · ' + s.flags.length + ' para el F-08' : '');
      }

      var save = U.debounce(function () {
        Store.putRecord(rec).then(function () {
          state.textContent = 'Guardado ' + U.fmtStamp(rec.updatedAt).slice(11);
          state.classList.remove('dirty');
        }, function () {
          state.textContent = 'No se pudo guardar';
          U.toast('No se pudo guardar. Puede faltar espacio en el teléfono.');
        });
      }, 500);
      var fctx = {
        readOnly: locked,
        onChange: function () { state.textContent = 'Guardando…'; state.classList.add('dirty'); paintProgress(); save(); },
        suggest: function (label) { return sugMap[U.norm(label)] || null; }
      };
      function onHide() { if (document.visibilityState === 'hidden') save.flush(); }
      document.addEventListener('visibilitychange', onHide);
      leave = function () { save.flush(); document.removeEventListener('visibilitychange', onHide); };

      var page = U.el('div', { class: 'page form-page' });
      page.appendChild(U.el('section', { class: 'form-head' }, [
        U.el('h1', { text: rec.title }),
        U.el('div', { class: 'prog' }, [progBar, progTxt])
      ]));
      if (locked) {
        page.appendChild(U.el('div', { class: 'note crit lock' }, [
          U.el('span', { text: 'Este registro está finalizado. Para cambiarlo hay que reabrirlo.' }),
          U.el('button', { type: 'button', class: 'btn small outline', text: 'Reabrir', onclick: function () {
            rec.status = 'borrador';
            Store.putRecord(rec).then(function () { route(); });
          } })
        ]));
      }
      var fs = U.el('fieldset', { class: 'form-body', disabled: locked });
      F.render(fs, rec, fctx);
      page.appendChild(fs);

      page.appendChild(U.el('div', { class: 'form-actions' }, [
        U.el('a', { class: 'btn outline', href: '#/rec/' + rec.id + '/reporte' }, [U.icon('pdf', 18), 'Ver reporte']),
        locked ? null : U.el('button', { type: 'button', class: 'btn primary', onclick: function () {
          var s = F.summary(rec);
          var msg = s.total && s.done < s.total ? 'Quedan ' + (s.total - s.done) + ' controles sin responder. Se puede reabrir después.' : 'El registro queda bloqueado para evitar cambios accidentales. Se puede reabrir después.';
          U.confirm('Finalizar el registro', msg, 'Finalizar').then(function (ok) {
            if (!ok) return;
            save.flush();
            rec.status = 'finalizado';
            Store.putRecord(rec).then(function () {
              // Con carpeta de datos conectada, el reporte del registro finalizado queda guardado ahí.
              if (folderReady()) {
                var model = R.build(rec);
                P.fromReport(model).then(function (blob) { return pdfToFolder(model, blob); }).then(function (saved) {
                  if (saved) U.toast('Reporte guardado en la carpeta de datos.');
                }).catch(function () { /* el reporte se puede generar igual desde la pantalla siguiente */ });
              }
              go('#/rec/' + rec.id + '/reporte');
            });
          });
        } }, [U.icon('check', 18), 'Finalizar'])
      ]));
      paintProgress();
      if (!ctx.mount(page)) return;
      if (q && q.b) {
        setTimeout(function () {
          var t = document.getElementById('blk-' + q.b);
          if (t) { t.scrollIntoView({ block: 'center' }); t.classList.add('flash'); }
        }, 60);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Carpeta de datos (opcional)
  // ---------------------------------------------------------------------
  function folderReady() { return !!(window.Folder && window.Folder.status === 'ready'); }
  function pdfToFolder(model, blob) {
    if (!folderReady()) return Promise.resolve(false);
    return window.Folder.savePdf(R.folderFileName(model), blob, model.id);
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function syncFolder(all) {
    if (folderReady()) window.Folder.catchUp(all).catch(function () { /* el estado de la carpeta ya muestra el error */ });
  }

  /** Diálogo con campos. o.check(valores) devuelve un mensaje de error, o nada si está todo bien. */
  function ask(o) {
    return new Promise(function (resolve) {
      var back = U.el('div', { class: 'modal-back' });
      var err = U.el('p', { class: 'form-err', role: 'alert' });
      var inputs = {};
      var okBtn = U.el('button', { type: 'submit', class: 'btn primary', text: o.ok || 'Aceptar' });
      var form = U.el('form', { class: 'modal', role: 'dialog', 'aria-modal': 'true', autocomplete: 'off' });
      function close(v) { back.remove(); resolve(v); }
      form.appendChild(U.el('h3', { text: o.title }));
      if (o.message) form.appendChild(U.el('p', { text: o.message }));
      (o.fields || []).forEach(function (f) {
        var input = U.el('input', {
          class: 'in wide' + (f.pin ? ' pin' : ''), type: 'text', inputmode: f.inputmode || null,
          autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': f.label
        });
        inputs[f.name] = input;
        form.appendChild(U.el('div', { class: 'field' }, [U.el('div', { class: 'field-l', text: f.label }), input]));
      });
      form.appendChild(err);
      form.appendChild(U.el('div', { class: 'modal-actions' }, [
        U.el('button', { type: 'button', class: 'btn ghost', text: 'Cancelar', onclick: function () { close(null); } }), okBtn
      ]));
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (okBtn.disabled) return;
        var vals = {};
        Object.keys(inputs).forEach(function (k) { vals[k] = inputs[k].value; });
        okBtn.disabled = true;
        err.textContent = '';
        Promise.resolve().then(function () { return o.check ? o.check(vals) : null; }).then(function (msg) {
          okBtn.disabled = false;
          if (msg) { err.textContent = msg; return; }
          close(vals);
        }, function (e2) { okBtn.disabled = false; err.textContent = (e2 && e2.message) || 'No se pudo completar.'; });
      });
      back.appendChild(form);
      document.body.appendChild(back);
      var first = o.fields && o.fields[0] ? inputs[o.fields[0].name] : null;
      if (first) first.focus();
    });
  }

  // ---------------------------------------------------------------------
  // PIN de la app
  // ---------------------------------------------------------------------
  function checkNewPin(v) {
    var L = window.Lock;
    if (v.pin.length < L.MIN) return 'El PIN tiene que tener al menos ' + L.MIN + ' caracteres.';
    if (v.pin !== v.pin2) return 'Los dos PIN no coinciden.';
    return null;
  }

  /** Muestra el código de recuperación una sola vez y pide confirmar que se guardó. */
  function showCode(code) {
    return new Promise(function (resolve) {
      var shown = window.Lock.formatCode(code);
      var back = U.el('div', { class: 'modal-back' });
      function close(v) { back.remove(); resolve(v); }
      var okBtn = U.el('button', { type: 'button', class: 'btn primary', text: 'Activar el PIN', disabled: true, onclick: function () { close(true); } });
      var chk = U.el('input', { type: 'checkbox', id: 'code-ok' });
      chk.addEventListener('change', function () { okBtn.disabled = !chk.checked; });
      back.appendChild(U.el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, [
        U.el('h3', { text: 'Código de recuperación' }),
        U.el('p', { text: 'Es la única forma de entrar si se olvida el PIN. Anotarlo en papel o guardarlo fuera de este teléfono. No se vuelve a mostrar.' }),
        U.el('div', { class: 'code-box', text: shown }),
        U.el('button', { type: 'button', class: 'btn outline small', onclick: function () {
          var done = function () { U.toast('Código copiado.'); }, failed = function () { U.toast('No se pudo copiar: anotarlo a mano.'); };
          try { navigator.clipboard.writeText(shown).then(done, failed); } catch (e) { failed(); }
        } }, [U.icon('copy', 16), 'Copiar']),
        U.el('label', { class: 'check-row', for: 'code-ok' }, [chk, U.el('span', { text: 'Ya lo guardé en un lugar seguro' })]),
        U.el('div', { class: 'modal-actions' }, [
          U.el('button', { type: 'button', class: 'btn ghost', text: 'Cancelar', onclick: function () { close(false); } }), okBtn
        ])
      ]));
      document.body.appendChild(back);
    });
  }

  function pinPanel() {
    var L = window.Lock;
    var sec = U.el('section', { class: 'panel' });
    function fail(err) { U.toast(err && err.message ? err.message : 'No se pudo completar.', 4500); paint(); }
    function enable() {
      ask({
        title: 'Crear el PIN',
        message: 'Mínimo ' + L.MIN + ' caracteres. Puede tener letras: cuanto más largo, más protege. Si se olvida, solo se recupera con el código del paso siguiente.',
        fields: [{ name: 'pin', label: 'PIN nuevo', pin: true }, { name: 'pin2', label: 'Repetir el PIN', pin: true }],
        ok: 'Continuar', check: checkNewPin
      }).then(function (v) {
        if (!v) return null;
        U.toast('Preparando el cifrado…', 10000);
        return L.prepare(v.pin).then(function (prep) {
          U.toastOff();
          return showCode(prep.code).then(function (yes) {
            if (!yes) { U.toast('No se activó el PIN.'); return null; }
            return L.activate(prep.bundle, prep.key).then(function () { return Store.sealAll(); }).then(function (n) {
              syncFolder(true);
              U.toast('PIN activado. ' + plural(n, 'registro cifrado.', 'registros cifrados.'), 3500);
              paint();
            });
          });
        });
      }).catch(fail);
    }
    function change() {
      ask({
        title: 'Cambiar el PIN',
        fields: [{ name: 'old', label: 'PIN actual', pin: true }, { name: 'pin', label: 'PIN nuevo', pin: true }, { name: 'pin2', label: 'Repetir el PIN nuevo', pin: true }],
        ok: 'Cambiar',
        check: function (v) {
          var m = checkNewPin(v);
          if (m) return m;
          return L.verifyPin(v.old).then(function (yes) {
            if (!yes) return 'El PIN actual no es correcto.';
            return L.changePin(v.pin).then(function () { return null; });
          });
        }
      }).then(function (v) {
        if (!v) return;
        syncFolder();
        U.toast('PIN cambiado.');
        paint();
      }).catch(fail);
    }
    function disable() {
      ask({
        title: 'Desactivar el PIN',
        message: 'Los registros vuelven a guardarse sin cifrar, también en la carpeta de datos.',
        fields: [{ name: 'old', label: 'PIN actual', pin: true }],
        ok: 'Desactivar',
        check: function (v) { return L.verifyPin(v.old).then(function (yes) { return yes ? null : 'El PIN no es correcto.'; }); }
      }).then(function (v) {
        if (!v) return null;
        return Store.unsealAll().then(function () { return L.disable(); }).then(function () {
          syncFolder(true);
          U.toast('PIN desactivado.');
          paint();
        });
      }).catch(fail);
    }
    function paint() {
      U.clear(sec);
      sec.appendChild(U.el('h2', { class: 'sec-t', text: 'PIN de la app' }));
      if (!L || !L.available) {
        sec.appendChild(U.el('p', { class: 'muted small', text: 'Este navegador no permite cifrar los registros, así que el PIN no está disponible.' }));
        return;
      }
      if (!L.enabled) {
        sec.appendChild(U.el('p', { class: 'muted small', text: 'Con un PIN, la app pide la clave al abrirse y guarda cifrados los registros, las fotos y las firmas, también en la carpeta de datos. No cifra los PDF ya generados ni el texto de las CHEP.' }));
        sec.appendChild(U.el('button', { type: 'button', class: 'btn primary', onclick: enable }, [U.icon('shield', 18), 'Activar PIN']));
        return;
      }
      var mins = L.config.timeout || 5;
      sec.appendChild(U.el('p', { class: 'muted small', text: 'Activo. Los registros, las fotos y las firmas se guardan cifrados. La app se bloquea sola después de un rato sin uso:' }));
      var chips = U.el('div', { class: 'chips-row' });
      [1, 5, 15].forEach(function (m) {
        chips.appendChild(U.el('button', { type: 'button', class: 'fchip' + (mins === m ? ' on' : ''), 'aria-pressed': mins === m ? 'true' : 'false', text: plural(m, 'minuto', 'minutos'), onclick: function () {
          L.setTimeoutMinutes(m).then(function () { syncFolder(); paint(); }, fail);
        } }));
      });
      sec.appendChild(chips);
      sec.appendChild(U.el('div', { class: 'btn-row' }, [
        U.el('button', { type: 'button', class: 'btn outline', onclick: function () { L.lockNow(); } }, [U.icon('shield', 18), 'Bloquear ahora']),
        U.el('button', { type: 'button', class: 'btn ghost', onclick: change }, 'Cambiar PIN'),
        U.el('button', { type: 'button', class: 'btn ghost', onclick: disable }, 'Desactivar PIN')
      ]));
    }
    paint();
    return sec;
  }

  /** Antes de bloquear: guarda lo que se estaba escribiendo y termina las copias pendientes. */
  function beforeLock() {
    if (leave) { try { leave(); } catch (e) { /* nada */ } leave = null; }
    return Store.whenIdle().then(function () { return window.Folder ? window.Folder.flush() : null; });
  }

  /** Pantalla de bloqueo. No queda nada de los registros en pantalla mientras está bloqueada. */
  function showLock() {
    var L = window.Lock;
    App.token++;
    Array.prototype.forEach.call(document.querySelectorAll('.modal-back'), function (m) { m.remove(); });
    document.body.classList.add('no-nav');
    setBar({ brand: true });
    var input = U.el('input', {
      class: 'in wide pin', type: 'text', inputmode: L.config.numeric ? 'numeric' : null,
      autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'PIN'
    });
    var err = U.el('p', { class: 'form-err', role: 'alert' });
    var btn = U.el('button', { type: 'submit', class: 'btn primary wide-btn', text: 'Desbloquear' });
    function unlocked() {
      Store.setKV('lockFails', null);
      (App.started ? Promise.resolve() : finishStart()).then(route);
    }
    var form = U.el('form', { class: 'lock', autocomplete: 'off' }, [
      U.el('img', { class: 'hero-logo', src: 'img/sp-320.png', alt: 'Emblema de Special Protect Uruguay', width: '112', height: '111' }),
      U.el('h1', { text: 'App bloqueada' }),
      U.el('p', { class: 'muted', text: 'Ingresar el PIN para ver los registros.' }),
      input, err, btn,
      U.el('button', { type: 'button', class: 'link-btn', onclick: function () {
        ask({
          title: 'Recuperar con el código',
          message: 'Ingresar el código de recuperación que se anotó al crear el PIN y elegir un PIN nuevo.',
          fields: [{ name: 'code', label: 'Código de recuperación' }, { name: 'pin', label: 'PIN nuevo', pin: true }, { name: 'pin2', label: 'Repetir el PIN nuevo', pin: true }],
          ok: 'Recuperar',
          check: function (v) {
            var m = checkNewPin(v);
            if (m) return m;
            return L.unlockWithCode(v.code).then(function (yes) {
              if (!yes) return 'El código no es correcto.';
              return L.changePin(v.pin).then(function () { return null; });
            });
          }
        }).then(function (v) {
          if (!v) return;
          U.toast('PIN nuevo guardado.');
          unlocked();
          setTimeout(function () { syncFolder(); }, 1500);
        });
      } }, 'Olvidé el PIN')
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled || !input.value) return;
      btn.disabled = true;
      Store.getKV('lockFails', null).then(function (f) {
        f = f || { n: 0, until: 0 };
        if (Date.now() < f.until) {
          err.textContent = 'Demasiados intentos. Esperar ' + Math.ceil((f.until - Date.now()) / 1000) + ' segundos.';
          btn.disabled = false;
          return null;
        }
        btn.textContent = 'Comprobando…';
        return L.unlock(input.value).then(function (yes) {
          if (yes) { unlocked(); return null; }
          f.n++;
          f.until = f.n >= 5 ? Date.now() + Math.min(30000 * Math.pow(2, f.n - 5), 900000) : 0;
          input.value = '';
          err.textContent = 'PIN incorrecto.' + (f.until ? ' Esperar ' + Math.ceil((f.until - Date.now()) / 1000) + ' segundos antes de probar de nuevo.' : '');
          btn.textContent = 'Desbloquear';
          btn.disabled = false;
          input.focus();
          return Store.setKV('lockFails', f);
        });
      });
    });
    U.clear($view).appendChild(U.el('div', { class: 'page' }, form));
    paintNav();
    input.focus();
  }

  // ---------------------------------------------------------------------
  // Recuperación desde la carpeta o desde una copia
  // ---------------------------------------------------------------------
  function restoreProfile(saved) {
    if (App.profile.encargado || App.profile.instalacion) return Promise.resolve(false);
    if (!saved || (!saved.encargado && !saved.instalacion)) return Promise.resolve(false);
    App.profile = { encargado: saved.encargado || '', instalacion: saved.instalacion || '' };
    return Store.setKV('profile', App.profile).then(function () { return true; });
  }

  /**
   * Trae registros a la app. Si vienen cifrados con el PIN de otra instalación, pide ese PIN
   * (o su código de recuperación). Si esta app no tenía PIN, queda protegida con ese mismo.
   */
  function importSmart(records, bundle, source) {
    var L = window.Lock;
    var data = { app: 'chep-app', records: records };
    var foreign = records.filter(function (r) { return r.enc && !(L && L.enabled && r.enc.kid === L.config.id); });
    if (!foreign.length || !bundle) return Store.importAll(data);
    if (!L || !L.available) return Promise.reject(new Error('Los registros están cifrados y este navegador no puede abrirlos.'));
    var key = null;
    return ask({
      title: 'Registros protegidos con PIN',
      message: 'Los registros de ' + source + ' están cifrados. Ingresar el PIN con el que se guardaron, o su código de recuperación.',
      fields: [{ name: 'secret', label: 'PIN o código de recuperación', pin: true }],
      ok: 'Abrir',
      check: function (v) {
        return L.keyFromBundle(bundle, v.secret).then(function (k) {
          if (!k) return 'No coincide con el PIN ni con el código.';
          key = k;
          return null;
        });
      }
    }).then(function (v) {
      if (!v) return { imported: 0, skipped: foreign.length, cancelled: true };
      if (L.enabled) return Store.importAll(data, { key: key });
      return L.activate(bundle, key).then(function () { return Store.sealAll(); }).then(function () { return Store.importAll(data); }).then(function (r) {
        r.adopted = true;
        return r;
      });
    });
  }
  function importMessage(r) {
    if (r.cancelled) return 'No se trajeron los registros cifrados.';
    var msg = r.imported ? plural(r.imported, 'registro recuperado.', 'registros recuperados.') : 'No había registros para traer.';
    if (r.skipped) msg += ' ' + plural(r.skipped, 'no se pudo abrir.', 'no se pudieron abrir.');
    if (r.adopted) msg += ' La app quedó protegida con ese PIN.';
    return msg;
  }

  function folderPanel() {
    var FD = window.Folder;
    var sec = U.el('section', { class: 'panel' });
    function fail(err) {
      if (err && err.name === 'AbortError') return;   // se cerró el selector sin elegir
      U.toast(err && err.message ? err.message : 'No se pudo usar la carpeta.', 4500);
      paint();
    }
    function doRestore() {
      return Promise.all([FD.pending(), FD.readBundle(), FD.readProfile()]).then(function (r) {
        if (!r[0].length) { U.toast('No había registros nuevos en la carpeta.', 3500); return restoreProfile(r[2]); }
        return importSmart(r[0], r[1], 'la carpeta').then(function (res) {
          U.toast(importMessage(res), 4500);
          return restoreProfile(r[2]);
        });
      }).then(function () { refreshPending(); });
    }
    /** Una carpeta guarda registros de una sola clave: se comprueba antes de empezar a copiar. */
    function checkBundle() {
      var L = window.Lock;
      return FD.readBundle().then(function (bundle) {
        if (!bundle || (L && L.enabled && L.config.id === bundle.id)) return true;
        if (L && L.enabled) {
          return FD.forget().then(function () {
            throw new Error('Esa carpeta tiene registros cifrados con otro PIN. Elegir una carpeta vacía.');
          });
        }
        var key = null;
        return ask({
          title: 'Carpeta protegida con PIN',
          message: 'Los registros de esa carpeta están cifrados. Ingresar su PIN o su código de recuperación. La app queda protegida con ese mismo PIN.',
          fields: [{ name: 'secret', label: 'PIN o código de recuperación', pin: true }],
          ok: 'Abrir',
          check: function (v) {
            return L.keyFromBundle(bundle, v.secret).then(function (k) {
              if (!k) return 'No coincide con el PIN ni con el código.';
              key = k;
              return null;
            });
          }
        }).then(function (v) {
          if (!v) return FD.forget().then(function () { throw new Error('No se conectó la carpeta: hace falta su PIN.'); });
          return L.activate(bundle, key).then(function () { return Store.sealAll(); }).then(function () { return true; });
        });
      });
    }
    function choose() {
      FD.choose().then(checkBundle).then(function () { return FD.pending(); }).then(function (list) {
        if (!list.length) return null;
        return U.confirm('La carpeta ya tiene registros', 'Hay ' + plural(list.length, 'registro', 'registros') + ' en la carpeta que no ' + (list.length === 1 ? 'está' : 'están') + ' en esta app. ¿Traerlos?', 'Recuperar').then(function (yes) {
          if (yes) return doRestore();
        });
      }).then(function () { return FD.catchUp(true); }).then(function () {
        U.toast('Carpeta de datos conectada: «' + FD.name + '».', 3500);
        route();
      }, fail);
    }
    function paint() {
      U.clear(sec);
      sec.appendChild(U.el('h2', { class: 'sec-t', text: 'Carpeta de datos' }));
      if (!FD || FD.status === 'unsupported') {
        sec.appendChild(U.el('p', { class: 'muted small', text: 'Este navegador no permite que la app guarde en una carpeta. Queda disponible la copia de seguridad manual.' }));
        return;
      }
      if (FD.status === 'none') {
        sec.appendChild(U.el('p', { class: 'muted small', text: 'La app puede guardar sola, en una carpeta de este equipo, una copia de cada registro y el PDF de cada reporte. Sirve para recuperar todo si se reinstala la app. Conviene crear una carpeta nueva, por ejemplo «CHEP» dentro de Documentos.' }));
        sec.appendChild(U.el('button', { type: 'button', class: 'btn primary', onclick: choose }, [U.icon('folder', 18), 'Elegir carpeta']));
        return;
      }
      if (FD.status === 'ready') {
        sec.appendChild(U.el('p', { class: 'muted small', text: 'Conectada: «' + FD.name + '». Cada registro y cada reporte PDF se copian solos en esa carpeta.' + (FD.lastSync ? ' Última copia: ' + U.fmtStamp(FD.lastSync) + '.' : '') }));
      } else if (FD.status === 'needs-permission') {
        sec.appendChild(U.el('div', { class: 'note crit', text: 'La carpeta «' + FD.name + '» sigue elegida, pero el navegador pide autorizarla de nuevo en cada apertura. La app lo pide sola en el primer toque; si no apareció, tocar «Reconectar». Lo que se cargue mientras tanto se copia al reconectar.' }));
      } else {
        sec.appendChild(U.el('div', { class: 'note crit', text: 'No se pudo escribir en la carpeta «' + FD.name + '». ' + (FD.lastError || '') }));
      }
      var row = U.el('div', { class: 'btn-row' });
      if (FD.status === 'ready') {
        row.appendChild(U.el('button', { type: 'button', class: 'btn outline', onclick: function () {
          FD.catchUp(true).then(function (n) { U.toast(plural(n, 'registro copiado', 'registros copiados') + ' en la carpeta.'); paint(); }, fail);
        } }, [U.icon('upload', 18), 'Guardar todo ahora']));
        row.appendChild(U.el('button', { type: 'button', class: 'btn outline', onclick: function () {
          doRestore().then(function () { syncFolder(); route(); }, fail);
        } }, [U.icon('download', 18), 'Recuperar desde la carpeta']));
      } else {
        row.appendChild(U.el('button', { type: 'button', class: 'btn primary', onclick: function () {
          FD.reconnect().then(function (okFolder) { U.toast(okFolder ? 'Carpeta reconectada.' : 'No se dio permiso.'); paint(); }, fail);
        } }, [U.icon('folder', 18), 'Reconectar']));
      }
      row.appendChild(U.el('button', { type: 'button', class: 'btn ghost', onclick: choose }, 'Cambiar carpeta'));
      row.appendChild(U.el('button', { type: 'button', class: 'btn ghost', onclick: function () {
        U.confirm('Dejar de usar la carpeta', 'La app deja de copiar ahí. Los archivos que ya están en la carpeta no se borran.', 'Dejar de usar').then(function (yes) {
          if (yes) FD.forget().then(paint);
        });
      } }, 'Dejar de usar'));
      sec.appendChild(row);
    }
    if (FD) FD.onStatus = paint;
    paint();
    return sec;
  }

  // ---------------------------------------------------------------------
  // Reporte
  // ---------------------------------------------------------------------
  function reportView(ctx, id) {
    return Store.getRecord(id).then(function (rec) {
      if (!ctx.alive()) return;
      if (!rec || !rec.def) return notFound(ctx);
      if (rec._locked) return unreadable(ctx, rec);
      document.body.classList.add('no-nav');
      setBar({ title: 'Reporte ' + rec.form, sub: R.statusLabel(rec.status) });
      var model = R.build(rec);
      var busy = false;
      function makePdf(then) {
        if (busy) return;
        busy = true;
        U.toast('Generando el PDF…', 8000);
        P.fromReport(model).then(function (blob) {
          busy = false;
          pdfToFolder(model, blob);
          return then(blob, R.fileName(model, 'pdf'));
        }).catch(function (err) {
          busy = false;
          console.error(err);
          U.toast('No se pudo generar el PDF: ' + (err && err.message || err), 5000);
        });
      }
      var page = U.el('div', { class: 'page report-page' });
      page.appendChild(U.el('div', { class: 'report-actions' }, [
        U.el('button', { type: 'button', class: 'btn primary', onclick: function () {
          makePdf(function (blob, name) {
            return U.shareFile(blob, name, model.formCode + ' - ' + model.formTitle).then(function (r) {
              U.toast(r === 'shared' ? 'Reporte compartido.' : r === 'cancelled' ? 'No se compartió.' : 'PDF descargado: ' + name);
            });
          });
        } }, [U.icon('share', 18), 'Compartir PDF']),
        U.el('button', { type: 'button', class: 'btn outline', onclick: function () {
          makePdf(function (blob, name) { U.download(blob, name); U.toast('PDF descargado: ' + name); });
        } }, [U.icon('download', 18), 'Descargar']),
        U.el('button', { type: 'button', class: 'btn outline', onclick: function () { window.print(); } }, [U.icon('print', 18), 'Imprimir']),
        U.el('a', { class: 'btn ghost', href: '#/rec/' + rec.id }, [U.icon('pen', 18), rec.status === 'finalizado' ? 'Ver registro' : 'Seguir editando'])
      ]));
      if (folderReady()) page.appendChild(U.el('p', { class: 'muted small', text: 'Al compartir o descargar, el PDF también queda en la carpeta de datos («' + window.Folder.name + '», dentro de «reportes»).' }));
      page.appendChild(U.el('div', { class: 'sheet-wrap' }, R.toHtml(model)));
      ctx.mount(page);
      App.lastReport = { model: model };
    });
  }

  // ---------------------------------------------------------------------
  // Registros guardados
  // ---------------------------------------------------------------------
  function duplicate(rec) {
    var copy = JSON.parse(JSON.stringify(rec));
    copy.id = U.uid();
    copy.status = 'borrador';
    copy.createdAt = Date.now();
    copy.photos = [];
    (function strip(o) {
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === 'string' && v.indexOf('data:image') === 0) delete o[k];
        else if (v && typeof v === 'object') strip(v);
      });
    })(copy.values);
    return Store.putRecord(copy);
  }

  function recordsView(ctx) {
    setBar({ brand: true });
    var page = U.el('div', { class: 'page' });
    page.appendChild(U.el('h1', { class: 'page-t', text: 'Registros' }));
    var filters = U.el('div', { class: 'chips-row' });
    var listEl = U.el('div', { class: 'cards' });
    page.appendChild(filters);
    page.appendChild(listEl);
    ctx.mount(page);
    var all = [];
    function paint() {
      U.clear(filters);
      [['todos', 'Todos'], ['borrador', 'Borradores'], ['finalizado', 'Finalizados']].forEach(function (f) {
        var n = f[0] === 'todos' ? all.length : all.filter(function (r) { return (r.status || 'borrador') === f[0]; }).length;
        filters.appendChild(U.el('button', { type: 'button', class: 'fchip' + (App.filter === f[0] ? ' on' : ''), 'aria-pressed': App.filter === f[0] ? 'true' : 'false', text: f[1] + ' (' + n + ')', onclick: function () { App.filter = f[0]; paint(); } }));
      });
      U.clear(listEl);
      var shown = all.filter(function (r) { return App.filter === 'todos' || (r.status || 'borrador') === App.filter; });
      if (!shown.length) {
        listEl.appendChild(U.el('div', { class: 'empty' }, [
          U.el('p', { text: all.length ? 'No hay registros con este filtro.' : 'Todavía no hay registros guardados.' }),
          all.length ? null : U.el('p', { class: 'muted', text: 'Abrir una CHEP, elegir un formulario y tocar «Nuevo registro».' })
        ]));
        return;
      }
      shown.forEach(function (rec) {
        var item = recordItem(rec);
        var row = U.el('div', { class: 'rec-row' }, [
          item,
          U.el('div', { class: 'rec-row-actions' }, [
            U.el('a', { class: 'icon-btn', href: '#/rec/' + rec.id + '/reporte', 'aria-label': 'Ver el reporte de ' + rec.form }, U.icon('pdf', 20)),
            U.el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Duplicar ' + rec.form, onclick: function () {
              duplicate(rec).then(function () { U.toast('Copia creada, sin fotos ni firmas.'); load(); });
            } }, U.icon('copy', 20)),
            U.el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Eliminar ' + rec.form, onclick: function () {
              U.confirm('Eliminar el registro', rec.form + ' · ' + (F.siteOf(rec) || rec.title) + '. Esta acción no se puede deshacer.', 'Eliminar', true).then(function (ok) {
                if (!ok) return;
                Store.deleteRecord(rec.id).then(function () { U.toast('Registro eliminado.'); load(); });
              });
            } }, U.icon('trash', 20))
          ])
        ]);
        listEl.appendChild(row);
      });
    }
    function load() {
      return refreshPending().then(function (list) {
        if (!ctx.alive()) return;
        all = list.filter(function (r) { return r.def; });
        paint();
      });
    }
    return load();
  }

  // ---------------------------------------------------------------------
  // Pendientes (NC, D y Pendiente de todos los registros)
  // ---------------------------------------------------------------------
  function sendToF08(rec, flags) {
    var entry = M.index['F-08'];
    if (!entry || entry.type !== 'form') { U.toast('La CHEP-CIB cargada no trae el formulario F-08.'); return; }
    Store.listRecords().then(function (all) {
      var targets = all.filter(function (r) { return r.form === 'F-08' && r.status !== 'finalizado' && r.def; });
      var options = targets.map(function (t) { return { label: F.siteOf(t) || 'F-08 sin referencia', sub: 'Modificado ' + U.fmtStamp(t.updatedAt), value: t }; });
      options.push({ label: 'Nuevo F-08', sub: 'Abrir un plan de acciones nuevo', value: 'new' });
      return choose('Pasar al F-08', 'Elegir el plan de acciones (F-08 de la CHEP-CIB) que recibe ' + (flags.length === 1 ? 'este resultado.' : 'estos ' + flags.length + ' resultados.'), options);
    }).then(function (choice) {
      if (!choice) return;
      var target = choice === 'new' ? F.newRecord(entry.doc, entry.item, App.profile) : choice;
      var desc = M.describeBlocks(target.def), bi = -1, key = null;
      for (var i = 0; i < desc.length && bi < 0; i++) {
        if (desc[i].kind !== 'rectable') continue;
        for (var ci = 0; ci < desc[i].cols.length; ci++) {
          var c = desc[i].cols[ci];
          if (ci === 0 && desc[i].numbered) continue;
          if (c.toks.length === 1 && c.toks[0].k === 'in' && c.toks[0].type === 'text') { key = 'c' + ci + 's' + c.toks[0].s; bi = i; break; }
        }
      }
      if (bi < 0) { U.toast('No se encontró la tabla de hallazgos del F-08.'); return; }
      var rows = (Array.isArray(target.values['b' + bi]) ? target.values['b' + bi] : []).filter(function (r) { return Object.keys(r).length; });
      var seen = {}, added = 0;
      rows.forEach(function (r) { seen[r[key]] = 1; });
      flags.forEach(function (f) {
        var txt = '[' + rec.form + (f.code ? ' ' + f.code : '') + ' · ' + f.value + '] ' + f.text + (f.note ? ' — ' + f.note : '');
        if (seen[txt]) return;
        var row = {}; row[key] = txt; rows.push(row); seen[txt] = 1; added++;
      });
      target.values['b' + bi] = rows.length ? rows : [{}];
      return Store.putRecord(target).then(function () {
        U.toast(added ? added + (added === 1 ? ' resultado agregado al F-08.' : ' resultados agregados al F-08.') : 'Esos resultados ya estaban en el F-08.');
        go('#/rec/' + target.id + '?b=' + bi);
      });
    });
  }

  function pendingView(ctx) {
    setBar({ brand: true });
    var page = U.el('div', { class: 'page' });
    page.appendChild(U.el('h1', { class: 'page-t', text: 'Pendientes' }));
    page.appendChild(U.el('p', { class: 'muted', text: 'Controles marcados NC, D o Pendiente en los registros guardados. Según las CHEP, todos pasan al plan de acciones (F-08 de la CHEP-CIB).' }));
    var body = U.el('div', {});
    page.appendChild(body);
    ctx.mount(page);
    return refreshPending().then(function (all) {
      if (!ctx.alive()) return;
      var groups = [];
      all.forEach(function (rec) {
        if (!rec.def || rec.form === 'F-08') return;
        var flags = F.summary(rec).flags;
        if (flags.length) groups.push({ rec: rec, flags: flags });
      });
      if (!groups.length) {
        body.appendChild(U.el('div', { class: 'empty' }, [U.el('p', { text: 'No hay controles en NC, D o Pendiente.' })]));
        return;
      }
      groups.forEach(function (g) {
        var sec = U.el('section', { class: 'pend-g' });
        sec.appendChild(U.el('div', { class: 'pend-h' }, [
          U.el('div', { class: 'ri-main' }, [
            U.el('div', { class: 'ri-top' }, [U.el('span', { class: 'doc-code', text: g.rec.form }), statusChip(g.rec)]),
            U.el('div', { class: 'ri-title', text: g.rec.title }),
            F.siteOf(g.rec) ? U.el('div', { class: 'ri-site', text: F.siteOf(g.rec) }) : null
          ]),
          U.el('button', { type: 'button', class: 'btn small outline', onclick: function () { sendToF08(g.rec, g.flags); } }, 'Pasar al F-08')
        ]));
        g.flags.forEach(function (f) {
          sec.appendChild(U.el('a', { class: 'pend-i', href: '#/rec/' + g.rec.id + '?b=' + f.index }, [
            U.el('span', { class: 'sum-chip ' + F.optClass(f.value), text: f.value }),
            U.el('span', { class: 'pend-t' }, [f.code ? U.el('b', { text: f.code + ' ' }) : null, f.text, f.note ? U.el('span', { class: 'pend-n', text: ' — ' + f.note }) : null])
          ]));
        });
        body.appendChild(sec);
      });
    });
  }

  // ---------------------------------------------------------------------
  // Búsqueda
  // ---------------------------------------------------------------------
  function searchView(ctx) {
    setBar({ title: 'Buscar' });
    var page = U.el('div', { class: 'page' });
    page.appendChild(searchBox(App.query));
    var TYPE = { sec: 'Guía', proc: 'Procedimiento', form: 'Formulario', ref: 'Referencia', gp: 'Guía práctica' };
    var res = App.query ? M.search(App.query) : [];
    if (!App.query) page.appendChild(U.el('p', { class: 'muted', text: 'Escribir una palabra o un código (por ejemplo, F-08 o biometría).' }));
    else if (!res.length) page.appendChild(U.el('div', { class: 'empty' }, U.el('p', { text: 'Sin resultados para «' + App.query + '».' })));
    else {
      page.appendChild(U.el('p', { class: 'muted small', text: res.length + (res.length === 1 ? ' resultado' : ' resultados') }));
      var list = U.el('div', { class: 'cards' });
      res.forEach(function (r) {
        var e = r.entry;
        list.appendChild(U.el('a', { class: 'card link-card', href: e.href }, [
          U.el('div', { class: 'doc-main' }, [
            U.el('span', { class: 'doc-meta', text: e.doc + ' · ' + TYPE[e.type] }),
            U.el('span', { class: 'lc-title', text: (e.code ? e.code + ' - ' : '') + e.title }),
            r.snippet ? U.el('span', { class: 'doc-sub', text: r.snippet }) : null
          ]),
          U.icon('chevron', 20)
        ]));
      });
      page.appendChild(list);
    }
    ctx.mount(page);
    return null;
  }

  // ---------------------------------------------------------------------
  // Más: datos, apariencia, copias, instalación y acerca de
  // ---------------------------------------------------------------------
  function doInstall() {
    if (!App.installEvt) return;
    App.installEvt.prompt();
    App.installEvt.userChoice.then(function () { App.installEvt = null; route(); });
  }
  /** Pide al modo sin conexión que baje ya la versión publicada y recarga la app. */
  function checkUpdate() {
    var sw = navigator.serviceWorker;
    if (!sw || !sw.controller) { U.toast('Con conexión, alcanza con cerrar y volver a abrir la app.', 4000); return; }
    U.toast('Buscando la versión publicada…', 15000);
    var ch = new MessageChannel();
    var timer = setTimeout(function () { U.toast('No hubo respuesta. Revisar la conexión y probar de nuevo.', 4000); }, 30000);
    ch.port1.onmessage = function (e) {
      clearTimeout(timer);
      if (e.data && e.data.ok) { U.toast('Versión actualizada. Recargando…'); setTimeout(function () { location.reload(); }, 900); }
      else U.toast('No se pudo actualizar. Revisar la conexión y probar de nuevo.', 4000);
    };
    sw.controller.postMessage({ type: 'actualizar' }, [ch.port2]);
  }
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('chep-theme', t); } catch (e) { /* sin almacenamiento */ }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#0b0b0c');
  }

  // ---------------------------------------------------------------------
  // Sonido de los botones: un "clic" corto generado en el momento (sin archivos de audio).
  // Se apaga en «Más > Apariencia»; la elección queda guardada en este dispositivo.
  // ---------------------------------------------------------------------
  var Sound = { on: true, ctx: null };
  try { Sound.on = localStorage.getItem('chep-sonido') !== 'no'; } catch (e) { /* sin almacenamiento: queda activado */ }
  function setSound(on) {
    Sound.on = !!on;
    try { localStorage.setItem('chep-sonido', on ? 'si' : 'no'); } catch (e) { /* sin almacenamiento */ }
  }
  function clickSound() {
    if (!Sound.on) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!Sound.ctx) Sound.ctx = new AC();
      var c = Sound.ctx;
      if (c.state === 'suspended') c.resume();
      var t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(880, t);
      o.frequency.exponentialRampToValueAtTime(520, t + 0.05);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + 0.08);
    } catch (e) { /* sin audio: la app sigue igual */ }
  }
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('button, a[href], [role="tab"], [role="radio"], summary, input[type="checkbox"], input[type="radio"]');
    if (el && !el.disabled) clickSound();
  }, true);

  // Animación al tocar: el botón se hunde un instante y sale una onda desde el dedo.
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('pointerdown', function (e) {
    if (calm || e.button > 0) return;
    var el = e.target && e.target.closest && e.target.closest('button, a[href], [role="tab"], [role="radio"], summary');
    if (!el || el.disabled) return;
    var cs = getComputedStyle(el);
    if (cs.display === 'inline') return;                      // enlaces dentro de un texto
    el.classList.remove('tap');
    void el.offsetWidth;                                      // reinicia la animación si se toca seguido
    el.classList.add('tap');
    var r = el.getBoundingClientRect();
    var size = Math.max(r.width, r.height) * 2.2;
    var wave = U.el('span', { class: 'rip', 'aria-hidden': 'true' });
    wave.style.width = wave.style.height = size + 'px';
    wave.style.left = (e.clientX - r.left - size / 2) + 'px';
    wave.style.top = (e.clientY - r.top - size / 2) + 'px';
    if (cs.position === 'static') el.style.position = 'relative';
    el.classList.add('rip-host');
    el.appendChild(wave);
    setTimeout(function () { wave.remove(); el.classList.remove('tap'); }, 520);
  }, true);

  function moreView(ctx) {
    setBar({ brand: true });
    var page = U.el('div', { class: 'page' });
    page.appendChild(U.el('h1', { class: 'page-t', text: 'Más' }));

    // Datos del encargado
    var saveProfile = U.debounce(function () { Store.setKV('profile', App.profile); }, 400);
    function pField(key, label, ph) {
      var input = U.el('input', { class: 'in wide', type: 'text', placeholder: ph, 'aria-label': label });
      input.value = App.profile[key] || '';
      input.addEventListener('input', function () { App.profile[key] = input.value.trim(); saveProfile(); });
      return U.el('div', { class: 'field' }, [U.el('div', { class: 'field-l', text: label }), input]);
    }
    page.appendChild(U.el('section', { class: 'panel' }, [
      U.el('h2', { class: 'sec-t', text: 'Mis datos' }),
      U.el('p', { class: 'muted small', text: 'Se usan para completar solos los campos «Encargado de protección» e «Instalación / organización» de los registros nuevos.' }),
      pField('encargado', 'Encargado de protección', 'Nombre y apellido'),
      pField('instalacion', 'Instalación u organización habitual', 'Opcional')
    ]));

    // PIN y carpeta de datos
    page.appendChild(pinPanel());
    page.appendChild(folderPanel());
    leave = function () { saveProfile.flush(); if (window.Folder) window.Folder.onStatus = null; };

    // Apariencia
    var cur = document.documentElement.getAttribute('data-theme') || 'dark';
    var themeRow = U.el('div', { class: 'chips-row' });
    [['dark', 'Oscuro'], ['light', 'Claro (mejor al sol)']].forEach(function (t) {
      themeRow.appendChild(U.el('button', { type: 'button', class: 'fchip' + (cur === t[0] ? ' on' : ''), 'aria-pressed': cur === t[0] ? 'true' : 'false', text: t[1], onclick: function () { setTheme(t[0]); route(); } }));
    });
    var soundRow = U.el('div', { class: 'chips-row' });
    [[true, 'Sonido en los botones'], [false, 'Sin sonido']].forEach(function (s) {
      soundRow.appendChild(U.el('button', { type: 'button', class: 'fchip' + (Sound.on === s[0] ? ' on' : ''), 'aria-pressed': Sound.on === s[0] ? 'true' : 'false', text: s[1], onclick: function () { setSound(s[0]); route(); } }));
    });
    page.appendChild(U.el('section', { class: 'panel' }, [U.el('h2', { class: 'sec-t', text: 'Apariencia' }), themeRow, soundRow]));

    // Narrador
    var NR = window.Narrator;
    if (NR && NR.supported) {
      var voiceSel = U.el('select', { class: 'in wide', 'aria-label': 'Voz del narrador' });
      var voiceNote = U.el('p', { class: 'muted small' });
      var fillVoices = function () {
        var vs = NR.voices(), cur = NR.voice();
        U.clear(voiceSel);
        vs.forEach(function (v) {
          var o = U.el('option', { value: v.name, text: v.name + ' (' + v.lang + ')' + (v.localService ? '' : ' · necesita conexión') });
          if (cur && cur.name === v.name) o.selected = true;
          voiceSel.appendChild(o);
        });
        voiceSel.hidden = !vs.length;
        voiceNote.textContent = vs.length
          ? 'Las voces son las que trae este teléfono. Para sumar otras o mejorar la calidad: ajustes del teléfono, «Salida de texto a voz» (Android) o «Contenido leído» (iPhone).'
          : 'Este teléfono no informa voces en español. El narrador usa la voz por defecto; se pueden instalar voces desde los ajustes del teléfono (texto a voz).';
      };
      fillVoices();
      window.speechSynthesis.onvoiceschanged = fillVoices;
      voiceSel.addEventListener('change', function () { NR.setVoice(voiceSel.value); NR.sample(); });
      var rateRow = U.el('div', { class: 'chips-row' });
      NR.rates.forEach(function (r) {
        var on = NR.rate() === r;
        rateRow.appendChild(U.el('button', { type: 'button', class: 'fchip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', text: String(r).replace('.', ',') + '×', onclick: function () { NR.setRate(r); route(); } }));
      });
      page.appendChild(U.el('section', { class: 'panel' }, [
        U.el('h2', { class: 'sec-t', text: 'Narrador' }),
        U.el('p', { class: 'muted', text: 'Lee en voz alta los apartados de las guías, los CHEP y los procedimientos. Se activa con el botón «Escuchar» de cada pantalla.' }),
        voiceSel, rateRow,
        U.el('button', { type: 'button', class: 'btn outline', onclick: function () { NR.sample(); } }, [U.icon('speaker', 18), 'Probar la voz']),
        voiceNote
      ]));
    }

    // Copia de seguridad
    var file = U.el('input', { type: 'file', accept: 'application/json,.json', class: 'hidden-file', 'aria-hidden': 'true', tabindex: '-1' });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var data;
        try { data = JSON.parse(String(rd.result)); } catch (e) { U.toast('El archivo no se pudo leer.'); return; }
        if (!data || data.app !== 'chep-app' || !Array.isArray(data.records)) { U.toast('El archivo no es una copia de seguridad de esta app.', 4000); return; }
        importSmart(data.records, data.lock || null, 'la copia').then(function (res) {
          U.toast(importMessage(res), 4500);
          return restoreProfile(data.profile);
        }).then(function () {
          syncFolder();
          refreshPending();
          route();
        }, function (err) { U.toast(err.message || 'No se pudo restaurar.', 4000); });
      };
      rd.readAsText(f);
      file.value = '';
    });
    var usage = U.el('p', { class: 'muted small' });
    page.appendChild(U.el('section', { class: 'panel' }, [
      U.el('h2', { class: 'sec-t', text: 'Copia de seguridad' }),
      U.el('p', { class: 'muted small', text: 'Los registros, las fotos y las firmas se guardan solo en este teléfono. Si se borra la app o los datos del navegador, se pierden: conviene exportar una copia cada tanto.' + (window.Lock && window.Lock.enabled ? ' Con el PIN activo, la copia sale cifrada y se abre con el PIN o con el código de recuperación.' : '') }),
      U.el('div', { class: 'btn-row' }, [
        U.el('button', { type: 'button', class: 'btn outline', onclick: function () {
          Store.exportAll().then(function (data) {
            var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
            return U.shareFile(blob, 'copia-chep-' + U.fileStamp() + '.json', 'Copia de seguridad CHEP');
          }).then(function (r) { if (r !== 'cancelled') U.toast('Copia exportada.'); });
        } }, [U.icon('upload', 18), 'Exportar copia']),
        U.el('button', { type: 'button', class: 'btn outline', onclick: function () { file.click(); } }, [U.icon('download', 18), 'Restaurar copia'])
      ]),
      file, usage
    ]));
    Store.estimate().then(function (e) {
      if (!e || !e.usage) return;
      usage.textContent = 'Espacio usado por la app: ' + (e.usage / 1048576).toFixed(1) + ' MB.' + (Store.persistent ? '' : ' Atención: este navegador no permite guardar de forma permanente.');
    });

    // Instalación y actualización
    page.appendChild(U.el('section', { class: 'panel' }, [
      U.el('h2', { class: 'sec-t', text: 'Instalar en el teléfono' }),
      App.installEvt ? U.el('button', { type: 'button', class: 'btn primary', onclick: doInstall }, [U.icon('download', 18), 'Instalar la app']) : null,
      U.el('p', { class: 'muted small', text: 'Si no aparece el botón: abrir el menú del navegador y elegir «Instalar app» o «Agregar a la pantalla de inicio». Una vez instalada, funciona sin conexión.' })
    ]));
    page.appendChild(U.el('section', { class: 'panel' }, [
      U.el('h2', { class: 'sec-t', text: 'Actualización' }),
      U.el('p', { class: 'muted small', text: 'La app busca sola la versión publicada cada pocas horas. Este botón la baja ahora (necesita conexión). Los registros guardados no se tocan.' }),
      U.el('button', { type: 'button', class: 'btn outline', onclick: checkUpdate }, [U.icon('download', 18), 'Buscar actualización'])
    ]));

    // Acerca de
    var about = U.el('section', { class: 'panel about' }, [
      U.el('h2', { class: 'sec-t', text: 'Acerca de' }),
      U.el('div', { class: 'about-logos' }, [
        U.el('img', { src: 'img/sp-320.png', alt: 'Special Protect Uruguay', width: '84', height: '83' }),
        U.el('img', { src: 'img/scus-320.png', alt: 'Security College US', width: '84', height: '84' })
      ]),
      U.el('p', { class: 'muted small', text: 'El texto de las guías y de los formularios se copia sin cambios de los documentos vigentes. Contenido cargado el ' + U.fmtDateTime(M.generated) + '.' })
    ]);
    var vt = U.el('div', { class: 'ver' });
    M.docs.forEach(function (d) {
      vt.appendChild(U.el('div', { class: 'ver-i' }, [U.el('b', { text: d.code }), U.el('span', { text: (d.revision ? d.revision + ' · ' : '') + 'archivo del ' + U.fmtDateTime(d.modified) })]));
    });
    about.appendChild(qrRow());
    about.appendChild(vt);
    page.appendChild(about);
    ctx.mount(page);
    return null;
  }

  // ---------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    App.installEvt = e;
    var p = parse(location.hash)[0];
    if (!p || p === 'mas') route();
  });
  window.addEventListener('hashchange', route);
  // Las remisiones dentro de un registro en edición no deben sacar al usuario sin querer.
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a.ref') : null;
    if (a && a.closest('.form-body')) e.preventDefault();
  });

  /** Segunda parte del arranque: necesita la app desbloqueada. */
  function finishStart() {
    App.started = true;
    var FD = window.Folder;
    return (FD ? FD.init().catch(function () { /* sin carpeta: la app funciona igual */ }) : Promise.resolve()).then(function () {
      // Si el navegador no conservó el permiso de la carpeta, se vuelve a pedir sola (ver folder.js).
      if (FD) {
        FD.autoReconnect(function (okFolder) {
          U.toast(okFolder ? 'Carpeta de datos conectada: «' + FD.name + '».' : 'La carpeta de datos no se reconectó. Se puede reconectar en «Más».', 3500);
        });
      }
      return Store.getKV('profile', {});
    }).then(function (p) { App.profile = p || {}; });
  }

  function start() {
    if (!window.CHEP_DATA) {
      U.clear($view).appendChild(U.el('div', { class: 'page' }, U.el('div', { class: 'empty' }, U.el('p', { text: 'No se encontró el contenido de las CHEP (data/chep-data.js).' }))));
      return;
    }
    M.load(window.CHEP_DATA);
    var L = window.Lock;
    Store.init().then(function () {
      return L && L.available ? L.init().catch(function () { /* sin PIN: la app funciona igual */ }) : null;
    }).then(function () {
      if (L) { L.onLock = showLock; L.beforeLock = beforeLock; }
      if (L && L.enabled) { showLock(); return null; }   // el resto del arranque sigue al desbloquear
      return finishStart().then(route);
    });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* la app funciona igual sin instalarse */ });
    }
  }
  window.App = App;
  start();
})();
