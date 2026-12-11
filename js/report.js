/*
 * Reporte digital de un registro: equivale a la hoja imprimible de la CHEP ya completada.
 * R.build arma un modelo neutro; R.toHtml lo muestra en pantalla y pdf.js lo pasa a PDF.
 */
(function () {
  'use strict';
  var U = window.U, M = window.M, F = window.F;
  var R = {};

  function fmt(type, v) {
    if (v === null || v === undefined || v === '') return '';
    if (type === 'date') return U.fmtDate(v);
    if (type === 'datetime') return U.fmtDateTime(v);
    return String(v);
  }

  function partsOf(toks, label, get) {
    return toks.map(function (t) {
      if (t.k === 't') return { k: 't', x: t.x };
      if (t.k === 'box') return { k: 'box', label: t.label, on: !!get(t.s) };
      var type = M.slotType(label, t), v = get(t.s);
      if (type === 'sign') return { k: 'img', data: v || '' };
      return { k: 'v', x: fmt(type, v) };
    });
  }

  function rowHasData(row) { return row && Object.keys(row).length > 0; }

  R.build = function (rec) {
    var doc = M.byCode[rec.doc];
    var vals = rec.values || {};
    var items = [];
    M.describeBlocks(rec.def).forEach(function (d, i) {
      var get = function (s) { return vals['b' + i + 's' + s]; };
      switch (d.kind) {
        case 'h2': items.push({ t: 'h2', x: d.x }); break;
        case 'bar': items.push({ t: 'bar', x: d.x }); break;
        case 'sm': items.push({ t: 'note', k: 'sm', x: d.x }); break;
        case 'box': items.push({ t: 'note', k: d.k === 'crit' ? 'crit' : 'info', x: d.x }); break;
        case 'text': items.push({ t: 'text', x: d.x }); break;
        case 'li': case 'al': items.push({ t: 'li', x: d.x }); break;
        case 'chk':
          items.push({ t: 'chk', code: d.code, who: d.who, text: d.text, opts: d.opts, value: vals['b' + i] || '', note: vals['b' + i + 'n'] || '' });
          break;
        case 'field':
          items.push({ t: 'field', label: d.label, parts: partsOf(d.toks, d.label, get) });
          break;
        case 'inline':
          items.push({ t: 'inline', parts: partsOf(d.toks, '', get) });
          break;
        case 'rectable': {
          var rows = (Array.isArray(vals['b' + i]) ? vals['b' + i] : []).filter(rowHasData);
          var out = rows.map(function (row, ri) {
            return d.cols.map(function (col, ci) {
              if (ci === 0 && d.numbered) return [{ k: 't', x: String(ri + 1) }];
              return partsOf(col.toks, d.h[ci], function (s) { return row['c' + ci + 's' + s]; });
            });
          });
          items.push({ t: 'table', head: d.h, w: d.w, rows: out, empty: out.length ? '' : 'Sin registros cargados.' });
          break;
        }
        case 'fixtable': {
          var frows = d.rows.map(function (row, ri) {
            return row.map(function (c, ci) {
              return partsOf(c.toks, d.hasHead ? d.h[ci] : '', function (s) { return vals['b' + i + 'r' + ri + 'c' + ci + 's' + s]; });
            });
          });
          items.push({ t: 'table', head: d.hasHead ? d.h : null, w: d.w, rows: frows, empty: '' });
          break;
        }
        case 'infotable':
          items.push({ t: 'table', head: d.h, w: d.w, rows: d.rows.map(function (r) { return r.map(function (c) { return [{ k: 't', x: c }]; }); }), empty: '' });
          break;
        default:
          if (d.x) items.push({ t: 'text', x: d.x });
      }
    });
    var site = F.siteOf(rec);
    return {
      id: rec.id, docCode: rec.doc, formCode: rec.form, formTitle: rec.title,
      area: doc ? doc.area : '', site: site, status: rec.status,
      createdAt: rec.createdAt, updatedAt: rec.updatedAt, generatedAt: Date.now(),
      docRevision: rec.docRevision || '', docModified: rec.docModified || '',
      items: items, summary: F.summary(rec),
      photos: (rec.photos || []).map(function (p) { return { data: p.data, w: p.w, h: p.h, caption: p.caption || '' }; })
    };
  };

  R.fileName = function (model, ext) {
    var parts = [model.docCode, model.formCode];
    if (model.site) parts.push(U.safeName(model.site));
    parts.push(U.fileStamp());
    return parts.join('_') + '.' + (ext || 'pdf');
  };

  /** Nombre fijo del PDF de un registro dentro de la carpeta de datos (cada guardado reemplaza al anterior). */
  R.folderFileName = function (model) {
    var parts = [model.docCode, model.formCode];
    if (model.site) parts.push(U.safeName(model.site));
    parts.push(String(model.id).slice(-6));
    return parts.join('_') + '.pdf';
  };

  R.statusLabel = function (s) { return s === 'finalizado' ? 'Finalizado' : 'Borrador'; };

  /** Línea de base del documento usado, para el pie del reporte. */
  R.baseLine = function (model) {
    var s = 'Hoja base: ' + model.docCode;
    if (model.docRevision) s += ', ' + model.docRevision;
    if (model.docModified) s += ' (archivo del ' + U.fmtDate(model.docModified) + ')';
    return s;
  };

  // ---------------------------------------------------------------------
  // Vista en pantalla
  // ---------------------------------------------------------------------
  function partsHtml(parts) {
    var wrap = U.el('span', { class: 'r-parts' });
    parts.forEach(function (p) {
      if (p.k === 't') { wrap.appendChild(U.el('span', {}, U.rich(p.x))); return; }
      if (p.k === 'box') {
        wrap.appendChild(U.el('span', { class: 'r-box' + (p.on ? ' on' : '') }, [U.el('i', {}), p.label ? U.el('span', { text: p.label }) : null]));
        return;
      }
      if (p.k === 'img') {
        if (p.data) wrap.appendChild(U.el('img', { class: 'r-sign', src: p.data, alt: 'Firma' }));
        else wrap.appendChild(U.el('span', { class: 'r-blank', text: 'sin firma' }));
        return;
      }
      if (p.x) wrap.appendChild(U.el('span', { class: 'r-val', text: p.x }));
      else wrap.appendChild(U.el('span', { class: 'r-blank', text: '—' }));
    });
    return wrap;
  }

  R.toHtml = function (model) {
    var sheet = U.el('article', { class: 'sheet' });
    sheet.appendChild(U.el('header', { class: 'sh-head' }, [
      U.el('img', { src: 'img/sp-320.png', alt: 'Special Protect Uruguay', class: 'sh-logo' }),
      U.el('div', { class: 'sh-brand' }, [U.el('div', { class: 'sh-b1', text: 'SPECIAL PROTECT' }), U.el('div', { class: 'sh-b2', text: 'Caja de Herramientas del Encargado de Protección' })]),
      U.el('div', { class: 'sh-code' }, [U.el('div', { class: 'sh-c1', text: model.docCode + ' · ' + model.formCode }), U.el('div', { class: 'sh-c2', text: model.area })])
    ]));
    sheet.appendChild(U.el('h1', { class: 'sh-title', text: model.formCode + ' - ' + model.formTitle }));
    var meta = [];
    if (model.site) meta.push('Referencia: ' + model.site);
    meta.push('Estado: ' + R.statusLabel(model.status));
    meta.push('Generado: ' + U.fmtStamp(model.generatedAt));
    sheet.appendChild(U.el('p', { class: 'sh-meta', text: meta.join('  ·  ') }));

    var sum = model.summary;
    if (sum.total) {
      var chips = U.el('div', { class: 'sh-sum' });
      Object.keys(sum.counts).forEach(function (k) {
        chips.appendChild(U.el('span', { class: 'sum-chip ' + F.optClass(k), text: k + ': ' + sum.counts[k] }));
      });
      if (sum.done < sum.total) chips.appendChild(U.el('span', { class: 'sum-chip none', text: 'Sin responder: ' + (sum.total - sum.done) }));
      sheet.appendChild(chips);
    }

    model.items.forEach(function (it) {
      switch (it.t) {
        case 'h2': sheet.appendChild(U.el('h2', { class: 'r-h2', text: it.x })); break;
        case 'bar': sheet.appendChild(U.el('div', { class: 'r-bar', text: it.x })); break;
        case 'note': sheet.appendChild(U.el('p', { class: 'r-note ' + it.k }, U.rich(it.x))); break;
        case 'text': sheet.appendChild(U.el('p', { class: 'r-text' }, U.rich(it.x))); break;
        case 'li': sheet.appendChild(U.el('p', { class: 'r-text r-li' }, U.rich(it.x))); break;
        case 'field':
          sheet.appendChild(U.el('div', { class: 'r-field' }, [U.el('div', { class: 'r-fl', text: it.label }), U.el('div', { class: 'r-fv' }, partsHtml(it.parts))]));
          break;
        case 'inline': sheet.appendChild(U.el('div', { class: 'r-field one' }, U.el('div', { class: 'r-fv' }, partsHtml(it.parts)))); break;
        case 'chk': {
          var opts = U.el('div', { class: 'r-opts' });
          it.opts.forEach(function (o) {
            var on = it.value === o;
            opts.appendChild(U.el('span', { class: 'r-box' + (on ? ' on ' + F.optClass(o) : '') }, [U.el('i', {}), U.el('span', { text: o })]));
          });
          sheet.appendChild(U.el('div', { class: 'r-chk' }, [
            opts,
            U.el('div', { class: 'r-chk-t' }, [
              U.el('div', {}, [it.code ? U.el('b', { text: it.code + ' ' }) : null, it.who ? U.el('span', { class: 'r-who', text: '(' + it.who + ') ' }) : null, it.text]),
              it.note ? U.el('div', { class: 'r-chk-n', text: 'Nota: ' + it.note }) : null
            ])
          ]));
          break;
        }
        case 'table': {
          if (it.empty) { sheet.appendChild(U.el('p', { class: 'r-note sm', text: it.empty })); break; }
          var tbl = U.el('table', { class: 'r-tbl' });
          if (it.head) tbl.appendChild(U.el('thead', {}, U.el('tr', {}, it.head.map(function (h) { return U.el('th', { text: h }); }))));
          var tb = U.el('tbody');
          it.rows.forEach(function (r) { tb.appendChild(U.el('tr', {}, r.map(function (c) { return U.el('td', {}, partsHtml(c)); }))); });
          tbl.appendChild(tb);
          sheet.appendChild(U.el('div', { class: 'r-tbl-wrap' }, tbl));
          break;
        }
      }
    });

    if (sum.flags.length) {
      sheet.appendChild(U.el('h2', { class: 'r-h2', text: 'Resultados que pasan al plan de acciones (F-08 de la CHEP-CIB)' }));
      sum.flags.forEach(function (f) {
        sheet.appendChild(U.el('p', { class: 'r-text r-flag' }, [
          U.el('span', { class: 'sum-chip ' + F.optClass(f.value), text: f.value }), ' ',
          f.code ? U.el('b', { text: f.code + ' ' }) : null, f.text, f.note ? U.el('span', { class: 'r-chk-n', text: ' — Nota: ' + f.note }) : null
        ]));
      });
    }

    if (model.photos.length) {
      sheet.appendChild(U.el('h2', { class: 'r-h2', text: 'Evidencia fotográfica' }));
      var grid = U.el('div', { class: 'r-photos' });
      model.photos.forEach(function (p, i) {
        grid.appendChild(U.el('figure', {}, [U.el('img', { src: p.data, alt: p.caption || 'Foto ' + (i + 1) }), U.el('figcaption', { text: 'Foto ' + (i + 1) + (p.caption ? ': ' + p.caption : '') })]));
      });
      sheet.appendChild(grid);
    }

    sheet.appendChild(U.el('footer', { class: 'sh-foot', text: 'Generado con la app CHEP de Special Protect el ' + U.fmtStamp(model.generatedAt) + '. ' + R.baseLine(model) + '.' }));
    return sheet;
  };

  window.R = R;
})();
