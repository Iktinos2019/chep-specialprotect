/*
 * Modelo de datos: arma, a partir de los bloques extraídos de los .docx,
 * las secciones de guía, los procedimientos y los formularios de cada CHEP.
 * No modifica ningún texto: solo lo agrupa y detecta dónde hay campos para completar.
 */
(function () {
  'use strict';
  var U = window.U;
  var M = { docs: [], byCode: {}, index: {}, generated: '', source: '' };

  var RE_FORM = /^(F-[A-Z]{0,3}\d{2})\s+-\s+(.*)$/;
  var RE_PROC = /^(P-[A-Z]{0,3}\d{2})\s+-\s+(.*)$/;

  function sentence(s) {
    s = String(s || '');
    if (s !== s.toUpperCase()) return s;
    return s.charAt(0) + s.slice(1).toLowerCase();
  }

  M.load = function (data) {
    M.generated = data.generated || '';
    M.source = data.source || '';
    (data.docs || []).forEach(function (d) {
      var doc = buildDoc(d);
      M.docs.push(doc);
      M.byCode[doc.code] = doc;
      M.index[doc.code] = { type: 'doc', doc: doc };
      doc.forms.forEach(function (f) { M.index[f.code] = { type: 'form', doc: doc, item: f }; });
      doc.procs.forEach(function (p) { M.index[p.code] = { type: 'proc', doc: doc, item: p }; });
    });
  };

  function buildDoc(d) {
    var doc = {
      code: d.code, file: d.file, modified: d.modified, hash: d.hash,
      isGuide: /^GP-\d+$/.test(d.code),
      isRef: d.code.indexOf('CHEP-') !== 0 && !/^GP-\d+$/.test(d.code),
      sections: [], forms: [], procs: [], formsIntro: [], intro: [],
      family: '', area: '', kind: '', subtitle: '', finalidad: '', revision: '',
      coverTop: [], coverBottom: []
    };
    var blocks = d.blocks || [];
    var i = 0, pre = [];
    while (i < blocks.length && blocks[i].t !== 'h1') pre.push(blocks[i++]);

    if (doc.isGuide) {
      // Portada de una guía práctica: el título es el renglón centrado de letra más grande;
      // el anterior es la unidad didáctica y el siguiente, el subtítulo.
      var cov = pre.filter(function (b) { return b.t === 'p' && b.j === 'c'; });
      var ti = 0;
      cov.forEach(function (b, n) { if ((b.z || 0) > (cov[ti].z || 0)) ti = n; });
      var line = function (n) { return cov[n] ? U.plain(cov[n].x) : ''; };
      doc.area = line(ti) || d.code;
      doc.kind = ti > 0 ? line(ti - 1) : 'Guía práctica';
      doc.subtitle = line(ti + 1);
      doc.coverTop = cov.slice(0, Math.max(0, ti - 1)).map(function (b) { return U.plain(b.x); });
      doc.coverBottom = cov.slice(ti + 2).map(function (b) { return U.plain(b.x); });
      doc.revision = doc.coverBottom.length ? doc.coverBottom[doc.coverBottom.length - 1] : '';
    } else if (doc.isRef) {
      var ps = pre.filter(function (b) { return b.t === 'p'; });
      doc.area = ps[0] ? U.plain(ps[0].x) : d.code;
      doc.revision = ps[1] ? U.plain(ps[1].x) : '';
      doc.intro = ps.slice(2);
      doc.kind = 'Referencia';
    } else {
      var centered = pre.filter(function (b) { return b.t === 'p' && b.j === 'c'; }).map(function (b) { return U.plain(b.x); });
      doc.family = centered[1] || '';
      doc.area = sentence(centered[2] || d.code);
      doc.kind = sentence(centered[3] || '');
      doc.subtitle = centered[4] || '';
      doc.revision = centered.length > 5 ? centered[centered.length - 1] : '';
      var fin = pre.filter(function (b) { return b.t === 'box'; })[0];
      doc.finalidad = fin ? fin.x : '';
    }

    var target = null;
    for (; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.t === 'h1') {
        var title = b.x.trim();
        var mf = RE_FORM.exec(title);
        if (title.toUpperCase() === 'FORMULARIOS IMPRIMIBLES') { target = doc.formsIntro; continue; }
        // El índice impreso de las guías no se muestra: la app arma el suyo con los apartados.
        if (doc.isGuide && title.toUpperCase() === 'CONTENIDO') { target = null; continue; }
        // Los anexos de las guías (relevamientos, fichas, protocolos) son hojas para completar.
        var ma = doc.isGuide ? /^Anexo\s+([A-Z])\.\s+/.exec(title) : null;
        if (ma) {
          var annex = { code: doc.code + '-' + ma[1], title: title, blocks: [], doc: doc.code, annex: true };
          doc.forms.push(annex);
          target = annex.blocks;
          continue;
        }
        if (mf) {
          var existing = null;
          for (var k = 0; k < doc.forms.length; k++) if (doc.forms[k].code === mf[1]) existing = doc.forms[k];
          if (existing) {
            // Hoja de continuación del mismo formulario: sigue en el mismo registro.
            target = existing.blocks;
            var par = /\(([^)]+)\)\s*$/.exec(mf[2]);
            if (par && !/continuaci/i.test(par[1])) target.push({ t: 'h2', x: par[1].charAt(0).toUpperCase() + par[1].slice(1) });
            continue;
          }
          var form = { code: mf[1], title: mf[2], blocks: [], doc: doc.code };
          doc.forms.push(form);
          target = form.blocks;
          continue;
        }
        var ms = /^(\d+)\.\s+(.*)$/.exec(title);
        var sec = { id: 's' + doc.sections.length, title: title, num: ms ? ms[1] : '', name: ms ? ms[2] : title, blocks: [], doc: doc.code };
        doc.sections.push(sec);
        target = sec.blocks;
        continue;
      }
      if (target) target.push(b);
    }

    doc.forms.forEach(function (f) { if (f.annex) f.blocks = annexBlocks(f.blocks); });

    // Procedimientos (P-xx): cada uno se puede abrir por separado.
    doc.sections.forEach(function (sec) {
      var out = [], proc = null;
      sec.blocks.forEach(function (b) {
        if (b.t === 'h2') {
          var mp = RE_PROC.exec(b.x);
          if (mp) {
            proc = { code: mp[1], title: mp[2], blocks: [], doc: doc.code, sec: sec.id };
            doc.procs.push(proc);
            out.push({ t: 'procref', code: mp[1], x: mp[2] });
            return;
          }
          proc = null;
        }
        if (proc) proc.blocks.push(b); else out.push(b);
      });
      sec.blocks = out;
    });

    return doc;
  }

  /**
   * Anexo de una guía práctica → bloques de formulario como los de las CHEP.
   * El texto impreso no cambia; solo se marca dónde el papel deja lugar para escribir:
   *  - tabla de controles con columnas C / NC / D / N/A (o «Resultado») → un control con escala por fila;
   *  - tabla de dos columnas sin encabezado → un campo por fila;
   *  - celdas vacías de las demás tablas → espacios para completar;
   *  - título en negrita sin tabla debajo («Observaciones») → campo de texto;
   *  - renglón «Firma: ___   Aclaración: ___   Fecha: ___» → un campo por dato.
   */
  var BLANK = '________';
  function hasSlot(s) { return /☐|_{2,}/.test(s); }
  function annexBlocks(src) {
    var out = [];
    var scaleNote = src.some(function (b) { return b.t === 'p' && /Resultado C, NC, D o N\/A/.test(U.plain(b.x)); });
    src.forEach(function (b, n) {
      var nx = src[n + 1];
      if (b.t === 'p') {
        var x = b.x.trim();
        if (/^\*\*[^*]+\*\*$/.test(x) && !hasSlot(x) && (!nx || nx.t !== 'tbl')) { out.push({ t: 'p', x: x + ' ' + BLANK }); return; }
        var parts = x.split(/\s{2,}/);
        if (parts.length > 1 && parts.every(function (p) { return /^[^_☐*]+:\s*_{2,}$/.test(p); })) {
          parts.forEach(function (p) { out.push({ t: 'p', x: p }); });
          return;
        }
        out.push(b);
        return;
      }
      if (b.t !== 'tbl') { out.push(b); return; }
      var full = b.r.filter(function (r) { return r.length > 1; });
      if (!b.h) {
        if (full.length && b.r.every(function (r) { return r.length === 2; })) {
          b.r.forEach(function (r) {
            out.push({ t: 'p', lb: U.plain(r[0]).trim(), x: r[1].trim() ? r[1] : BLANK });
          });
        } else out.push(b);
        return;
      }
      // Columnas que en todas las filas traen solo la casilla para marcar.
      var boxCols = [];
      b.h.forEach(function (h, ci) {
        var isBox = full.length && full.every(function (r) { return String(r[ci] || '').trim() === '☐'; });
        var isRes = scaleNote && U.norm(h) === 'resultado' && full.length && full.every(function (r) { return !String(r[ci] || '').trim(); });
        if (isBox || isRes) boxCols.push({ ci: ci, res: isRes });
      });
      var opts = null;
      if (boxCols.length >= 2 && !boxCols.some(function (c) { return c.res; })) opts = boxCols.map(function (c) { return b.h[c.ci]; });
      else if (boxCols.length === 1 && boxCols[0].res) opts = ['C', 'NC', 'D', 'N/A'];
      if (opts) {
        var skip = {};
        boxCols.forEach(function (c) { skip[c.ci] = 1; });
        b.r.forEach(function (r) {
          if (r.length === 1) { out.push({ t: 'bar', x: U.plain(r[0]) }); return; }
          var cells = r.filter(function (c, ci) { return !skip[ci] && String(c).trim(); });
          var num = cells.length > 1 && /^[A-Z]?\d+$/.test(U.plain(cells[0]).trim()) ? U.plain(cells[0]).trim() : '';
          out.push({ t: 'chk', x: cells.join(' '), o: opts, code: num, tx: num ? U.plain(cells.slice(1).join(' ')) : '' });
        });
        return;
      }
      out.push({ t: 'tbl', h: b.h, w: b.w, r: b.r.map(function (r) {
        if (r.length !== b.h.length) return r;
        return r.map(function (c, ci) { return String(c).trim() ? c : BLANK; });
      }) });
    });
    return out;
  }

  /** Enlace interno para un código (CHEP-CIB, F-IA02, P-A07...). */
  M.hrefFor = function (code) {
    var e = M.index[code];
    if (!e) return null;
    if (e.type === 'doc') return '#/doc/' + e.doc.code;
    if (e.type === 'form') return '#/doc/' + e.doc.code + '/f/' + code;
    return '#/doc/' + e.doc.code + '/p/' + code;
  };

  // ---------------------------------------------------------------------
  // Detección de campos dentro de un texto del formulario
  // ---------------------------------------------------------------------
  var RE_TOK = /(_{2,}\/_{2,}\s+_{2,}:_{2,})|(_{2,}\/_{2,}\/_{2,})|(_{2,}:_{2,}:_{2,})|(_{2,}:_{2,})|(_{2,}\/_{2,})|(_{2,})|(☐)/g;
  var EXCL = { 'sí': 1, 'si': 1, 'no': 1, 'd': 1, 'n/a': 1, 'c': 1, 'nc': 1, 'pend': 1, 'pendiente': 1 };

  function isInput(t) { return t.k === 'in' || t.k === 'box'; }
  M.isInput = isInput;

  /**
   * Parte un texto en tramos: texto fijo, casillas (con su rótulo) y espacios para completar.
   * Cada casilla o espacio recibe un número de orden (s) estable dentro del texto.
   */
  M.tokens = function (text) {
    text = String(text || '');
    var raw = [], last = 0, m;
    RE_TOK.lastIndex = 0;
    while ((m = RE_TOK.exec(text))) {
      if (m.index > last) raw.push({ k: 't', x: text.slice(last, m.index) });
      if (m[7]) raw.push({ k: 'box' });
      else raw.push({ k: 'in', type: m[1] ? 'datetime' : m[2] ? 'date' : m[3] ? 'time3' : m[4] ? 'time' : m[5] ? 'pair' : 'text' });
      last = m.index + m[0].length;
    }
    if (last < text.length) raw.push({ k: 't', x: text.slice(last) });

    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var t = raw[i];
      if (t.k !== 'box') { out.push(t); continue; }
      var nx = raw[i + 1];
      if (!nx || nx.k !== 't') { out.push({ k: 'box', label: '' }); continue; }
      i++;
      var lead = nx.x.replace(/\*\*/g, '').replace(/^\s+/, '');
      var cut = lead.search(/\s{2,}/);
      var label = cut >= 0 ? lead.slice(0, cut) : lead;
      var rest = cut >= 0 ? lead.slice(cut) : '';
      label = label.trim();
      var sep = false;
      if (/(^|\s)\/$/.test(label)) { label = label.replace(/\s*\/$/, ''); sep = true; }
      out.push({ k: 'box', label: label });
      if (sep) out.push({ k: 't', x: ' / ' });
      if (rest.trim()) out.push({ k: 't', x: rest });
    }
    // "[] No [] Sí / EIPD []": el rótulo de la última casilla está antes de ella.
    for (var j = 1; j < out.length; j++) {
      if (out[j].k === 'box' && !out[j].label && out[j - 1].k === 'box' && out[j - 1].label.indexOf(' / ') > 0) {
        var parts = out[j - 1].label.split(' / ');
        out[j].label = parts.pop();
        out[j - 1].label = parts.join(' / ');
      }
    }
    // Numeración de campos y grupos de casillas contiguas.
    var s = 0, g = 0;
    for (var n = 0; n < out.length; n++) {
      var tk = out[n];
      if (!isInput(tk)) continue;
      tk.s = s++;
      if (tk.k === 'box') {
        if (n > 0 && out[n - 1].k === 'box') tk.g = out[n - 1].g; else tk.g = g++;
      }
    }
    // Un grupo es de opción única solo cuando todos sus rótulos son estados excluyentes (Sí/No/D/N-A/C/NC/Pendiente).
    var groups = {};
    out.forEach(function (tk) {
      if (tk.k !== 'box') return;
      var key = U.norm(tk.label.replace(/\s*[\(:,].*$/, '').trim());
      (groups[tk.g] = groups[tk.g] || []).push(EXCL[key] === 1);
    });
    out.forEach(function (tk) {
      if (tk.k !== 'box') return;
      var gr = groups[tk.g];
      tk.ex = gr.length > 1 && gr.every(function (v) { return v; });
    });
    return out;
  };

  /** Tipo de entrada según la etiqueta (fecha, firma...) cuando el espacio es un renglón libre. */
  M.slotType = function (label, tok) {
    if (tok.k !== 'in') return 'box';
    if (tok.type !== 'text') return tok.type;
    var l = U.norm(label || '');
    if (/^firma\b/.test(l)) return 'sign';
    // «Fecha y hora (día / noche)» pide dos momentos: queda como texto libre.
    if (/^fecha\s*(y|\/)\s*hora/.test(l) && !/\(.*\/.*\)/.test(l)) return 'datetime';
    // «Fecha y responsable» lleva dos datos: queda como texto libre.
    if (/^fecha\b/.test(l) && l.indexOf('/') < 0 && !/\sy\s/.test(l)) return 'date';
    return 'text';
  };

  function describeCheck(b) {
    var plain = U.plain(b.x);
    if (b.code) return { kind: 'chk', opts: b.o, code: b.code, who: '', text: b.tx };
    var code = '', who = '', text = plain;
    var m = /^([A-Z]?\d+(?:\.\d+)?)\s+\(([A-Z](?:\s*\/\s*[A-Z])*)\)\s+([\s\S]*)$/.exec(plain);
    if (m) { code = m[1]; who = m[2].replace(/\s/g, ''); text = m[3]; }
    else {
      var m2 = /^([A-Z]\d+(?:\.\d+)?)\s+([\s\S]*)$/.exec(plain);
      if (m2) { code = m2[1]; text = m2[2]; }
    }
    return { kind: 'chk', opts: b.o, code: code, who: who, text: text };
  }

  function describeText(b) {
    var toks = M.tokens(b.x);
    // Fila de una ficha de las guías: el rótulo viene aparte (primera columna de la tabla impresa).
    if (b.lb) {
      if (!toks.some(isInput)) return { kind: 'text', x: '**' + b.lb + '** ' + b.x };
      return { kind: 'field', label: b.lb, toks: toks, single: toks.length === 1 && toks[0].k === 'in' };
    }
    if (!toks.some(isInput)) return { kind: b.t === 'p' ? 'text' : b.t, x: b.x };
    var t0 = toks[0];
    if (t0.k === 't') {
      var mb = /^\*\*([^*]+?)\s*:?\s*\*\*\s*$/.exec(t0.x);
      var label = null;
      if (mb) label = mb[1].trim();
      else if (toks.length === 2 && toks[1].k === 'in' && /:\s*$/.test(t0.x)) label = U.plain(t0.x).replace(/:\s*$/, '').trim();
      if (label) {
        var rest = toks.slice(1);
        return { kind: 'field', label: label, toks: rest, single: rest.length === 1 && rest[0].k === 'in' };
      }
    }
    return { kind: 'inline', toks: toks, bullet: b.t !== 'p' };
  }

  function describeTable(b) {
    var rows = b.r.map(function (row) {
      return row.map(function (cell) {
        var toks = M.tokens(cell);
        return { x: cell, toks: toks, has: toks.some(isInput) };
      });
    });
    var has = rows.some(function (r) { return r.some(function (c) { return c.has; }); });
    var head = b.h || (b.r[0] || []).map(function (_, i) { return 'Columna ' + (i + 1); });
    if (!has || !rows.length) return { kind: 'infotable', h: b.h, w: b.w, rows: b.r };

    function isNum(c) { return /^\d+$/.test(String(c || '').trim()); }
    function sig(row) { return row.map(function (c, ci) { return ci === 0 && isNum(c) ? '#' : c; }).join('\u0001'); }
    var s0 = sig(b.r[0]);
    var same = b.r.every(function (r) { return sig(r) === s0; });
    var numbered = isNum(b.r[0][0]);
    var allInputs = rows[0].every(function (c, ci) { return c.has || (ci === 0 && numbered); });
    if ((b.r.length >= 2 && same) || (b.r.length === 1 && allInputs)) {
      return { kind: 'rectable', h: head, w: b.w, cols: rows[0], numbered: numbered, printed: b.r.length };
    }
    return { kind: 'fixtable', h: head, hasHead: !!b.h, w: b.w, rows: rows };
  }

  /** Describe un bloque de formulario: qué es y qué campos tiene. */
  M.describe = function (b) {
    switch (b.t) {
      case 'chk': return describeCheck(b);
      case 'p': case 'li': case 'al': return describeText(b);
      case 'tbl': return describeTable(b);
      default: return { kind: b.t, x: b.x, k: b.k, c: b.c };
    }
  };

  /** Descripción completa de un formulario (se calcula una sola vez por definición). */
  M.describeBlocks = function (blocks) {
    if (blocks.__desc) return blocks.__desc;
    var d = blocks.map(M.describe);
    Object.defineProperty(blocks, '__desc', { value: d, enumerable: false });
    return d;
  };

  M.formStats = function (form) {
    var chk = 0, fields = 0, tables = 0;
    M.describeBlocks(form.blocks).forEach(function (d) {
      if (d.kind === 'chk') chk++;
      else if (d.kind === 'field' || d.kind === 'inline') fields++;
      else if (d.kind === 'rectable' || d.kind === 'fixtable') tables++;
    });
    return { chk: chk, fields: fields, tables: tables };
  };

  // ---------------------------------------------------------------------
  // Búsqueda
  // ---------------------------------------------------------------------
  var searchIndex = null;
  function blockText(b) {
    if (b.t === 'tbl') return (b.h || []).join(' ') + ' ' + b.r.map(function (r) { return r.join(' '); }).join(' ');
    if (b.t === 'meta') return (b.c || []).join(' ');
    return (b.lb ? b.lb + ' ' : '') + (b.x || '');
  }
  function buildSearch() {
    searchIndex = [];
    M.docs.forEach(function (doc) {
      function add(type, title, code, href, blocks) {
        var text = U.plain(blocks.map(blockText).join(' · ')).replace(/_{2,}/g, ' ').replace(/☐/g, '').replace(/\s+/g, ' ');
        searchIndex.push({ type: type, doc: doc.code, code: code, title: title, href: href, text: text, ntext: U.norm(text), ntitle: U.norm(code + ' ' + title) });
      }
      doc.sections.forEach(function (s) { add(doc.isGuide ? 'gp' : doc.isRef ? 'ref' : 'sec', s.title, '', '#/doc/' + doc.code + '/s/' + s.id, s.blocks); });
      doc.procs.forEach(function (p) { add('proc', p.title, p.code, '#/doc/' + doc.code + '/p/' + p.code, p.blocks); });
      doc.forms.forEach(function (f) { add('form', f.title, f.code, '#/doc/' + doc.code + '/f/' + f.code, f.blocks); });
    });
  }
  M.search = function (q) {
    if (!searchIndex) buildSearch();
    var terms = U.norm(q).split(/\s+/).filter(function (t) { return t.length > 1; });
    if (!terms.length) return [];
    var res = [];
    searchIndex.forEach(function (e) {
      var score = 0, pos = -1;
      for (var i = 0; i < terms.length; i++) {
        var inTitle = e.ntitle.indexOf(terms[i]) >= 0;
        var p = e.ntext.indexOf(terms[i]);
        if (!inTitle && p < 0) return;
        if (inTitle) score += 10;
        if (p >= 0 && pos < 0) pos = p;
        score += 1;
      }
      var snippet = '';
      if (pos >= 0) {
        var a = Math.max(0, pos - 50), z = Math.min(e.text.length, pos + 110);
        snippet = (a > 0 ? '…' : '') + e.text.slice(a, z).trim() + (z < e.text.length ? '…' : '');
      }
      res.push({ entry: e, score: score, snippet: snippet });
    });
    res.sort(function (x, y) { return y.score - x.score; });
    return res.slice(0, 60);
  };

  window.M = M;
})();
