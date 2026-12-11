/*
 * Editor de formularios: dibuja cada hoja de la CHEP como campos táctiles
 * y guarda lo que se completa en el registro.
 *
 * Claves de los valores (record.values):
 *   b{i}            control con escala (C / NC / D / N/A o Sí / No / Pendiente / N/A)
 *   b{i}n           nota del control
 *   b{i}s{s}        campo o casilla de un renglón
 *   b{i}            (tabla de registro) lista de filas; cada fila: c{col}s{s}
 *   b{i}r{r}c{c}s{s} campo dentro de una tabla de filas fijas
 */
(function () {
  'use strict';
  var U = window.U, M = window.M;
  var F = {};

  var LONG = { 'C': 'Conforme', 'NC': 'No conforme', 'D': 'Desconocido', 'N/A': 'No aplica' };

  function optClass(o) {
    var n = U.norm(o);
    if (n === 'c' || n === 'si') return 'ok';
    if (n === 'nc' || n === 'no') return 'bad';
    if (n === 'd' || n === 'pendiente' || n === 'pend') return 'warn';
    return 'na';
  }
  F.optClass = optClass;

  /** ¿El resultado pasa al plan de acciones (F-08)? Según las CHEP: todo NC, D o Pendiente. */
  F.isFlag = function (v) {
    var n = U.norm(v);
    return n === 'nc' || n === 'd' || n === 'pendiente';
  };

  function setVal(obj, key, v) {
    if (v === '' || v === false || v === null || v === undefined) delete obj[key];
    else obj[key] = v;
  }

  // ---------------------------------------------------------------------
  // Registro nuevo
  // ---------------------------------------------------------------------
  F.newRecord = function (doc, form, profile) {
    var rec = {
      id: U.uid(), doc: doc.code, form: form.code, title: form.title,
      def: JSON.parse(JSON.stringify(form.blocks)),
      docHash: doc.hash, docModified: doc.modified, docRevision: doc.revision,
      status: 'borrador', createdAt: Date.now(), updatedAt: Date.now(),
      values: {}, photos: []
    };
    profile = profile || {};
    var usedSite = false;
    M.describeBlocks(rec.def).forEach(function (d, i) {
      if (d.kind !== 'field' || !d.single) return;
      var type = M.slotType(d.label, d.toks[0]);
      if (type !== 'text') return;
      var l = U.norm(d.label);
      var key = 'b' + i + 's' + d.toks[0].s;
      if (profile.encargado && /^encargado de proteccion$/.test(l)) rec.values[key] = profile.encargado;
      else if (profile.instalacion && !usedSite && /^(instalacion|organizacion)\b/.test(l)) { rec.values[key] = profile.instalacion; usedSite = true; }
    });
    return rec;
  };

  /** Texto que identifica el registro en los listados (instalación, organización, sistema...). */
  F.siteOf = function (rec) {
    var desc = M.describeBlocks(rec.def), first = '';
    for (var i = 0; i < desc.length; i++) {
      var d = desc[i];
      if (d.kind !== 'field' || !d.single) continue;
      if (M.slotType(d.label, d.toks[0]) !== 'text') continue;
      var v = rec.values['b' + i + 's' + d.toks[0].s];
      if (!v) continue;
      if (/^(instalacion|organizacion|sistema|cliente)/.test(U.norm(d.label))) return String(v);
      if (!first) first = String(v);
    }
    return first;
  };

  /** Avance y resumen de los controles con escala. */
  F.summary = function (rec) {
    var desc = M.describeBlocks(rec.def);
    var total = 0, done = 0, counts = {}, flags = [], section = '';
    desc.forEach(function (d, i) {
      if (d.kind === 'bar' || d.kind === 'h2') section = d.x;
      if (d.kind !== 'chk') return;
      total++;
      var v = rec.values['b' + i];
      if (!v) return;
      done++;
      counts[v] = (counts[v] || 0) + 1;
      if (F.isFlag(v)) flags.push({ code: d.code, who: d.who, text: d.text, value: v, note: rec.values['b' + i + 'n'] || '', section: section, index: i });
    });
    return { total: total, done: done, counts: counts, flags: flags };
  };

  /** Valores ya usados por etiqueta, para sugerirlos al completar otro registro. */
  F.collectSuggestions = function (records) {
    var map = {};
    records.forEach(function (rec) {
      if (!rec.def) return;
      M.describeBlocks(rec.def).forEach(function (d, i) {
        if (d.kind !== 'field' || !d.single) return;
        if (M.slotType(d.label, d.toks[0]) !== 'text') return;
        var v = rec.values['b' + i + 's' + d.toks[0].s];
        if (!v || String(v).length > 80) return;
        var k = U.norm(d.label);
        var arr = map[k] = map[k] || [];
        if (arr.indexOf(v) < 0 && arr.length < 3) arr.push(v);
      });
    });
    return map;
  };

  // ---------------------------------------------------------------------
  // Entradas
  // ---------------------------------------------------------------------
  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(ta.scrollHeight, 44) + 'px';
  }

  function inputFor(type, tok, acc, ctx, label, wide) {
    var v = acc.get(tok.s);
    var node;
    if (type === 'sign') return signInput(tok, acc, ctx, label);
    if (type === 'text') {
      node = U.el('textarea', { class: 'in' + (wide ? ' wide' : ' mid'), rows: '1', 'aria-label': label || 'Campo' });
      node.value = v || '';
      node.addEventListener('input', function () { autoGrow(node); acc.set(tok.s, node.value); ctx.onChange(); });
      setTimeout(function () { if (node.value) autoGrow(node); }, 0);
      return node;
    }
    var attrs = { class: 'in' + (wide ? ' wide' : ' fit'), 'aria-label': label || 'Campo' };
    if (type === 'date') attrs.type = 'date';
    else if (type === 'datetime') attrs.type = 'datetime-local';
    else if (type === 'time') attrs.type = 'time';
    else if (type === 'time3') { attrs.type = 'time'; attrs.step = '1'; }
    else { attrs.type = 'text'; attrs.placeholder = '__ / __'; attrs.class = 'in short'; }
    node = U.el('input', attrs);
    node.value = v || '';
    node.addEventListener('input', function () { acc.set(tok.s, node.value); ctx.onChange(); });
    node.addEventListener('change', function () { acc.set(tok.s, node.value); ctx.onChange(); });
    return node;
  }

  function signInput(tok, acc, ctx, label) {
    var box = U.el('div', { class: 'sign' });
    function open() {
      F.signaturePad(label || 'Firma').then(function (data) {
        if (data === null) return;
        acc.set(tok.s, data);
        ctx.onChange();
        paint();
      });
    }
    function paint() {
      U.clear(box);
      var v = acc.get(tok.s);
      if (v) {
        box.appendChild(U.el('img', { src: v, alt: 'Firma registrada' }));
        box.appendChild(U.el('div', { class: 'sign-actions' }, [
          U.el('button', { type: 'button', class: 'btn small ghost', onclick: open }, [U.icon('pen', 16), 'Volver a firmar']),
          U.el('button', { type: 'button', class: 'btn small ghost', onclick: function () { acc.set(tok.s, ''); ctx.onChange(); paint(); } }, [U.icon('x', 16), 'Quitar'])
        ]));
      } else {
        box.appendChild(U.el('button', { type: 'button', class: 'btn outline', onclick: open }, [U.icon('pen', 18), 'Firmar en pantalla']));
      }
    }
    paint();
    return box;
  }

  /** Renglón con texto fijo, casillas y espacios mezclados. */
  function renderToks(toks, label, acc, ctx) {
    var wrap = U.el('div', { class: 'toks' });
    var groups = {};
    toks.forEach(function (t) {
      if (t.k === 't') {
        var txt = t.x.replace(/\s+/g, ' ').trim();
        if (txt) wrap.appendChild(U.el('span', { class: 'tk-t' }, U.rich(txt)));
        return;
      }
      if (t.k === 'box') {
        var on = !!acc.get(t.s);
        var chip = U.el('button', {
          type: 'button', class: 'chip' + (t.label ? '' : ' lone') + (on ? ' on' : ''),
          'aria-pressed': on ? 'true' : 'false', 'aria-label': t.label || label || 'Marcar'
        }, [U.el('span', { class: 'chip-box' }), t.label ? U.el('span', { class: 'chip-l', text: t.label }) : null]);
        chip.addEventListener('click', function () {
          var now = !acc.get(t.s);
          if (now && t.ex) {
            (groups[t.g] || []).forEach(function (o) {
              if (o.t === t) return;
              acc.set(o.t.s, false);
              o.el.classList.remove('on');
              o.el.setAttribute('aria-pressed', 'false');
            });
          }
          acc.set(t.s, now);
          chip.classList.toggle('on', now);
          chip.setAttribute('aria-pressed', now ? 'true' : 'false');
          ctx.onChange();
        });
        (groups[t.g] = groups[t.g] || []).push({ t: t, el: chip });
        wrap.appendChild(chip);
        return;
      }
      wrap.appendChild(inputFor(M.slotType(label, t), t, acc, ctx, label, false));
    });
    return wrap;
  }

  function cellBody(cell, label, acc, ctx) {
    var single = cell.toks.length === 1 && cell.toks[0].k === 'in';
    if (single) return inputFor(M.slotType(label, cell.toks[0]), cell.toks[0], acc, ctx, label, true);
    return renderToks(cell.toks, label, acc, ctx);
  }

  // ---------------------------------------------------------------------
  // Bloques
  // ---------------------------------------------------------------------
  function renderCheck(d, i, rec, ctx) {
    var vals = rec.values, key = 'b' + i, nkey = key + 'n';
    var wrap = U.el('div', { class: 'chk', 'data-v': vals[key] ? optClass(vals[key]) : '', id: 'blk-' + i });
    wrap.appendChild(U.el('div', { class: 'chk-txt' }, [
      d.code ? U.el('span', { class: 'chk-code', text: d.code }) : null,
      d.who ? U.el('span', { class: 'who', text: d.who }) : null,
      U.el('span', { class: 'chk-t' }, U.rich(d.text))
    ]));
    var seg = U.el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Resultado del control ' + d.code });
    function sync() {
      Array.prototype.forEach.call(seg.children, function (c) {
        var on = c.getAttribute('data-o') === vals[key];
        c.classList.toggle('on', on);
        c.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      wrap.setAttribute('data-v', vals[key] ? optClass(vals[key]) : '');
    }
    d.opts.forEach(function (o) {
      var b = U.el('button', { type: 'button', class: 'seg-b ' + optClass(o), role: 'radio', 'data-o': o }, [
        U.el('span', { class: 'seg-o', text: o }),
        LONG[o] ? U.el('span', { class: 'seg-s', text: LONG[o] }) : null
      ]);
      b.addEventListener('click', function () {
        setVal(vals, key, vals[key] === o ? '' : o);
        sync();
        ctx.onChange();
      });
      seg.appendChild(b);
    });
    sync();
    wrap.appendChild(seg);

    var noteWrap = U.el('div', { class: 'chk-note' });
    function paintNote(open) {
      U.clear(noteWrap);
      if (vals[nkey] || open) {
        var ta = U.el('textarea', { class: 'in wide', rows: '1', placeholder: 'Nota, evidencia o a quién se le pide', 'aria-label': 'Nota del control ' + d.code });
        ta.value = vals[nkey] || '';
        ta.addEventListener('input', function () { autoGrow(ta); setVal(vals, nkey, ta.value); ctx.onChange(); });
        noteWrap.appendChild(ta);
        if (open) ta.focus();
        setTimeout(function () { autoGrow(ta); }, 0);
      } else {
        noteWrap.appendChild(U.el('button', { type: 'button', class: 'link-btn', onclick: function () { paintNote(true); } }, [U.icon('note', 15), 'Agregar nota']));
      }
    }
    paintNote(false);
    wrap.appendChild(noteWrap);
    return wrap;
  }

  function renderField(d, i, rec, ctx) {
    var vals = rec.values;
    var acc = {
      get: function (s) { return vals['b' + i + 's' + s]; },
      set: function (s, v) { setVal(vals, 'b' + i + 's' + s, v); }
    };
    var wrap = U.el('div', { class: 'field', id: 'blk-' + i }, [U.el('div', { class: 'field-l', text: d.label })]);
    if (d.single) {
      var type = M.slotType(d.label, d.toks[0]);
      var input = inputFor(type, d.toks[0], acc, ctx, d.label, true);
      wrap.appendChild(input);
      var sug = type === 'text' && ctx.suggest ? ctx.suggest(d.label) : null;
      if (sug && sug.length && !acc.get(d.toks[0].s)) {
        var row = U.el('div', { class: 'sug' });
        sug.forEach(function (v) {
          row.appendChild(U.el('button', { type: 'button', class: 'sug-b', text: v, onclick: function () {
            input.value = v; acc.set(d.toks[0].s, v); autoGrow(input); ctx.onChange(); row.remove();
          } }));
        });
        input.addEventListener('input', function () { row.remove(); });
        wrap.appendChild(row);
      }
    } else {
      wrap.appendChild(renderToks(d.toks, d.label, acc, ctx));
    }
    return wrap;
  }

  function renderInline(d, i, rec, ctx) {
    var vals = rec.values;
    var acc = {
      get: function (s) { return vals['b' + i + 's' + s]; },
      set: function (s, v) { setVal(vals, 'b' + i + 's' + s, v); }
    };
    return U.el('div', { class: 'field inline', id: 'blk-' + i }, renderToks(d.toks, '', acc, ctx));
  }

  function rowSummary(d, row) {
    for (var ci = 0; ci < d.cols.length; ci++) {
      var col = d.cols[ci];
      for (var k = 0; k < col.toks.length; k++) {
        var t = col.toks[k];
        if (t.k === 'in') {
          var v = row['c' + ci + 's' + t.s];
          if (v && typeof v === 'string' && v.indexOf('data:') !== 0) return v;
        }
      }
    }
    return '';
  }

  function renderRecTable(d, i, rec, ctx) {
    var vals = rec.values, key = 'b' + i;
    if (!Array.isArray(vals[key]) || !vals[key].length) vals[key] = [{}];
    var rows = vals[key];
    var wrap = U.el('div', { class: 'rec', id: 'blk-' + i });
    var list = U.el('div', { class: 'rec-list' });
    var openSet = {};
    // En un registro finalizado (solo lectura) se muestran todas las filas abiertas.
    if (ctx.readOnly || rows.length <= 2) rows.forEach(function (_, ri) { openSet[ri] = true; });
    else openSet[rows.length - 1] = true;

    function paint() {
      U.clear(list);
      rows.forEach(function (row, ri) {
        var open = !!openSet[ri];
        var card = U.el('div', { class: 'rec-card' + (open ? '' : ' closed') });
        var sum = rowSummary(d, row);
        var head = U.el('div', { class: 'rec-head' }, [
          U.el('button', { type: 'button', class: 'rec-toggle', 'aria-expanded': open ? 'true' : 'false', onclick: function () { openSet[ri] = !openSet[ri]; paint(); } }, [
            U.el('span', { class: 'rec-n', text: 'N.º ' + (ri + 1) }),
            U.el('span', { class: 'rec-sum', text: sum || (Object.keys(row).length ? 'Con datos' : 'Sin completar') }),
            U.icon('chevron', 18)
          ]),
          U.el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Quitar el registro ' + (ri + 1), onclick: function () {
            var hasData = Object.keys(row).length > 0;
            var go = hasData ? U.confirm('Quitar el N.º ' + (ri + 1), 'Se pierden los datos de esta fila.', 'Quitar', true) : Promise.resolve(true);
            go.then(function (ok) {
              if (!ok) return;
              rows.splice(ri, 1);
              if (!rows.length) rows.push({});
              openSet = {}; openSet[Math.max(0, Math.min(ri, rows.length - 1))] = true;
              paint(); ctx.onChange();
            });
          } }, U.icon('trash', 18))
        ]);
        card.appendChild(head);
        if (open) {
          var body = U.el('div', { class: 'rec-body' });
          d.cols.forEach(function (col, ci) {
            if (ci === 0 && d.numbered) return;
            var label = d.h[ci] || '';
            if (!col.has) {
              if (col.x.trim()) body.appendChild(U.el('div', { class: 'rec-f' }, [U.el('div', { class: 'rec-l', text: label }), U.el('div', { class: 'rec-static' }, U.rich(col.x))]));
              return;
            }
            var acc = {
              get: function (s) { return row['c' + ci + 's' + s]; },
              set: function (s, v) { setVal(row, 'c' + ci + 's' + s, v); }
            };
            body.appendChild(U.el('div', { class: 'rec-f' }, [U.el('div', { class: 'rec-l', text: label }), cellBody(col, label, acc, ctx)]));
          });
          card.appendChild(body);
        }
        list.appendChild(card);
      });
    }
    paint();
    wrap.appendChild(list);
    wrap.appendChild(U.el('button', { type: 'button', class: 'btn outline add', onclick: function () {
      rows.push({});
      openSet = {}; openSet[rows.length - 1] = true;
      paint(); ctx.onChange();
      var last = list.lastElementChild;
      if (last && last.scrollIntoView) last.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } }, [U.icon('plus', 18), 'Agregar fila']));
    return wrap;
  }

  function renderFixTable(d, i, rec, ctx) {
    var vals = rec.values;
    var wrap = U.el('div', { class: 'fix', id: 'blk-' + i });
    d.rows.forEach(function (row, ri) {
      function accFor(ci) {
        return {
          get: function (s) { return vals['b' + i + 'r' + ri + 'c' + ci + 's' + s]; },
          set: function (s, v) { setVal(vals, 'b' + i + 'r' + ri + 'c' + ci + 's' + s, v); }
        };
      }
      var inputs = row.filter(function (c) { return c.has; });
      if (!inputs.length) {
        wrap.appendChild(F.infoTable(d.hasHead ? d.h : null, [row.map(function (c) { return c.x; })], false));
        return;
      }
      // Fila que solo tiene una casilla para marcar: se muestra como un renglón táctil.
      var lone = inputs.length === 1 && inputs[0].toks.length === 1 && inputs[0].toks[0].k === 'box' && !inputs[0].toks[0].label;
      if (lone) {
        var lci = row.indexOf(inputs[0]), lacc = accFor(lci), lt = inputs[0].toks[0];
        var text = row.filter(function (c, k) { return k !== lci && c.x.trim(); }).map(function (c) { return c.x; }).join(' · ');
        var on = !!lacc.get(lt.s);
        var btn = U.el('button', { type: 'button', class: 'toggle-row' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false' }, [
          U.el('span', { class: 'chip-box' }), U.el('span', { class: 'toggle-l' }, U.rich(text))
        ]);
        btn.addEventListener('click', function () {
          var now = !lacc.get(lt.s);
          lacc.set(lt.s, now);
          btn.classList.toggle('on', now);
          btn.setAttribute('aria-pressed', now ? 'true' : 'false');
          ctx.onChange();
        });
        wrap.appendChild(btn);
        return;
      }
      var card = U.el('div', { class: 'rec-card fixrow' });
      var body = U.el('div', { class: 'rec-body' });
      var start = 0;
      if (!row[0].has && row[0].x.trim()) {
        body.appendChild(U.el('div', { class: 'fix-title' }, U.rich(row[0].x)));
        start = 1;
      }
      row.forEach(function (c, ci) {
        if (ci < start) return;
        var label = d.hasHead ? (d.h[ci] || '') : '';
        if (!c.has) {
          if (c.x.trim()) body.appendChild(U.el('div', { class: 'rec-f' }, [label ? U.el('div', { class: 'rec-l', text: label }) : null, U.el('div', { class: 'rec-static' }, U.rich(c.x))]));
          return;
        }
        body.appendChild(U.el('div', { class: 'rec-f' }, [label ? U.el('div', { class: 'rec-l', text: label }) : null, cellBody(c, label, accFor(ci), ctx)]));
      });
      card.appendChild(body);
      wrap.appendChild(card);
    });
    return wrap;
  }

  /** Tabla informativa (sin campos): una tarjeta por fila, cómoda para leer en el teléfono. */
  F.infoTable = function (h, rows, link) {
    var wrap = U.el('div', { class: 'itable' });
    rows.forEach(function (r) {
      var card = U.el('div', { class: 'irow' });
      var any = false;
      r.forEach(function (c, ci) {
        var txt = String(c || '');
        if (!txt.trim() || /^[_\s]+$/.test(txt)) return;
        any = true;
        if (ci === 0) {
          card.appendChild(U.el('div', { class: 'irow-t' }, [h && h[0] ? U.el('div', { class: 'irow-l', text: h[0] }) : null, U.el('div', { class: 'irow-v0' }, U.rich(txt, link))]));
        } else {
          card.appendChild(U.el('div', { class: 'irow-f' }, [h && h[ci] ? U.el('div', { class: 'irow-l', text: h[ci] }) : null, U.el('div', { class: 'irow-v' }, U.rich(txt, link))]));
        }
      });
      if (any) wrap.appendChild(card);
    });
    return wrap;
  };

  function renderBlock(d, i, rec, ctx) {
    switch (d.kind) {
      case 'h2': return U.el('h3', { class: 'f-h2', text: d.x });
      case 'bar': return U.el('div', { class: 'f-bar', text: d.x });
      case 'sm': return U.el('p', { class: 'f-small' }, U.rich(d.x));
      case 'box': return U.el('div', { class: 'note ' + (d.k === 'crit' ? 'crit' : 'info') }, U.rich(d.x));
      case 'text': return U.el('p', { class: 'f-text' }, U.rich(d.x));
      case 'li': return U.el('p', { class: 'f-li' }, U.rich(d.x));
      case 'al': return U.el('p', { class: 'f-li al' }, U.rich(d.x));
      case 'chk': return renderCheck(d, i, rec, ctx);
      case 'field': return renderField(d, i, rec, ctx);
      case 'inline': return renderInline(d, i, rec, ctx);
      case 'rectable': return renderRecTable(d, i, rec, ctx);
      case 'fixtable': return renderFixTable(d, i, rec, ctx);
      case 'infotable': return F.infoTable(d.h, d.rows, false);
      default: return d.x ? U.el('p', { class: 'f-text' }, U.rich(d.x)) : null;
    }
  }

  /** Dibuja el formulario completo del registro dentro de root. */
  F.render = function (root, rec, ctx) {
    U.clear(root);
    M.describeBlocks(rec.def).forEach(function (d, i) {
      var node = renderBlock(d, i, rec, ctx);
      if (node) root.appendChild(node);
    });
    root.appendChild(F.photos(rec, ctx));
  };

  // ---------------------------------------------------------------------
  // Fotos de evidencia
  // ---------------------------------------------------------------------
  F.readImage = function (file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        var k = Math.min(1, (maxSide || 1280) / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        var g = cv.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, cw, ch);
        g.drawImage(img, 0, 0, cw, ch);
        URL.revokeObjectURL(url);
        resolve({ data: cv.toDataURL('image/jpeg', quality || 0.72), w: cw, h: ch });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
      img.src = url;
    });
  };

  F.photos = function (rec, ctx) {
    rec.photos = rec.photos || [];
    var wrap = U.el('div', { class: 'photos' });
    var grid = U.el('div', { class: 'photo-grid' });
    function paint() {
      U.clear(grid);
      rec.photos.forEach(function (ph, pi) {
        var cap = U.el('input', { class: 'in wide', type: 'text', placeholder: 'Descripción de la foto', 'aria-label': 'Descripción de la foto ' + (pi + 1) });
        cap.value = ph.caption || '';
        cap.addEventListener('input', function () { ph.caption = cap.value; ctx.onChange(); });
        grid.appendChild(U.el('div', { class: 'photo' }, [
          U.el('img', { src: ph.data, alt: ph.caption || 'Foto ' + (pi + 1) }),
          U.el('div', { class: 'photo-row' }, [cap, U.el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Quitar la foto ' + (pi + 1), onclick: function () {
            U.confirm('Quitar la foto', 'La foto se elimina de este registro.', 'Quitar', true).then(function (ok) {
              if (!ok) return;
              rec.photos.splice(pi, 1); paint(); ctx.onChange();
            });
          } }, U.icon('trash', 18))])
        ]));
      });
    }
    var file = U.el('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden-file', 'aria-hidden': 'true', tabindex: '-1' });
    file.addEventListener('change', function () {
      var files = Array.prototype.slice.call(file.files || []);
      var chain = Promise.resolve();
      files.forEach(function (f) {
        chain = chain.then(function () { return F.readImage(f, 1280, 0.72); }).then(function (im) {
          rec.photos.push({ id: U.uid(), data: im.data, w: im.w, h: im.h, caption: '' });
        }).catch(function () { U.toast('No se pudo leer una de las imágenes.'); });
      });
      chain.then(function () { file.value = ''; paint(); ctx.onChange(); });
    });
    wrap.appendChild(U.el('h3', { class: 'f-h2', text: 'Evidencia fotográfica' }));
    wrap.appendChild(U.el('p', { class: 'f-small', text: 'Opcional. Las fotos se agregan al final del reporte y quedan guardadas solo en este dispositivo. No fotografiar contraseñas ni claves.' }));
    wrap.appendChild(grid);
    wrap.appendChild(file);
    wrap.appendChild(U.el('button', { type: 'button', class: 'btn outline add', onclick: function () { file.click(); } }, [U.icon('camera', 18), 'Agregar foto']));
    paint();
    return wrap;
  };

  // ---------------------------------------------------------------------
  // Firma en pantalla
  // ---------------------------------------------------------------------
  F.signaturePad = function (title) {
    return new Promise(function (resolve) {
      var W = 900, H = 360;
      var cv = U.el('canvas', { class: 'sign-canvas', width: String(W), height: String(H) });
      var g = cv.getContext('2d');
      var drawn = false, drawing = false, lx = 0, ly = 0;
      function reset() {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
        g.strokeStyle = '#c9c9c9'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(60, H - 70); g.lineTo(W - 60, H - 70); g.stroke();
        g.strokeStyle = '#111111'; g.lineWidth = 4.5; g.lineCap = 'round'; g.lineJoin = 'round';
        drawn = false;
      }
      function pos(e) {
        var r = cv.getBoundingClientRect();
        return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
      }
      cv.addEventListener('pointerdown', function (e) {
        e.preventDefault(); drawing = true; drawn = true;
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
        var p = pos(e); lx = p.x; ly = p.y;
        g.beginPath(); g.arc(lx, ly, 2, 0, Math.PI * 2); g.fillStyle = '#111111'; g.fill();
      });
      cv.addEventListener('pointermove', function (e) {
        if (!drawing) return;
        e.preventDefault();
        var p = pos(e);
        g.beginPath(); g.moveTo(lx, ly); g.lineTo(p.x, p.y); g.stroke();
        lx = p.x; ly = p.y;
      });
      function stop() { drawing = false; }
      cv.addEventListener('pointerup', stop);
      cv.addEventListener('pointercancel', stop);

      var back = U.el('div', { class: 'modal-back' });
      function close(v) { back.remove(); resolve(v); }
      back.appendChild(U.el('div', { class: 'modal sign-modal', role: 'dialog', 'aria-modal': 'true' }, [
        U.el('h3', { text: title }),
        U.el('p', { text: 'Firmar con el dedo dentro del recuadro.' }),
        cv,
        U.el('div', { class: 'modal-actions' }, [
          U.el('button', { type: 'button', class: 'btn ghost', text: 'Borrar', onclick: reset }),
          U.el('button', { type: 'button', class: 'btn ghost', text: 'Cancelar', onclick: function () { close(null); } }),
          U.el('button', { type: 'button', class: 'btn primary', text: 'Aceptar', onclick: function () {
            if (!drawn) { U.toast('Todavía no hay ninguna firma.'); return; }
            close(cv.toDataURL('image/jpeg', 0.85));
          } })
        ])
      ]));
      document.body.appendChild(back);
      reset();
    });
  };

  window.F = F;
})();
