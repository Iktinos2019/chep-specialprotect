/*
 * Generador de PDF propio (sin bibliotecas externas): la app funciona sin conexión
 * y no depende de terceros. Usa las fuentes estándar Helvetica y Helvetica-Bold
 * (codificación WinAnsi), que cubren el español.
 */
(function () {
  'use strict';
  var U = window.U, F = window.F, R = window.R;
  var P = {};

  // Anchos de carácter (milésimas de em) para los códigos 32 a 255.
  var W_REG = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350,
    556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
    350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667,
    278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
    400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
    667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
    722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
    556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500
  ];
  var W_BOLD = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 350,
    556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
    350, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667,
    278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
    400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
    722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
    722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
    556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
    611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556
  ];
  var CP1252 = {
    0x20AC: 128, 0x201A: 130, 0x0192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x02C6: 136,
    0x2030: 137, 0x0160: 138, 0x2039: 139, 0x0152: 140, 0x017D: 142, 0x2018: 145, 0x2019: 146, 0x201C: 147,
    0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x02DC: 152, 0x2122: 153, 0x0161: 154, 0x203A: 155,
    0x0153: 156, 0x017E: 158, 0x0178: 159
  };

  function clean(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/→/g, '->').replace(/≥/g, '>=').replace(/≤/g, '<=')
      .replace(/☐/g, '[ ]').replace(/[☑☒✓✔]/g, '[x]')
      .replace(/[​-‍﻿]/g, '').replace(/ /g, ' ').replace(/\t/g, ' ').replace(/\r/g, '');
  }
  function codes(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 32) c = 32;
      else if (c > 255) c = CP1252[c] || 63;
      else if (c >= 127 && c < 160) c = 63;
      out.push(c);
    }
    return out;
  }
  function widthOf(s, bold, size) {
    var t = bold ? W_BOLD : W_REG, cs = codes(s), w = 0;
    for (var i = 0; i < cs.length; i++) w += t[cs[i] - 32];
    return w * size / 1000;
  }
  function hex(s) {
    var cs = codes(s), h = '';
    for (var i = 0; i < cs.length; i++) h += (cs[i] < 16 ? '0' : '') + cs[i].toString(16);
    return h;
  }
  function n(v) { return String(Math.round(v * 100) / 100); }
  function col(rgb) { return n(rgb[0]) + ' ' + n(rgb[1]) + ' ' + n(rgb[2]); }
  function ascii(s) {
    var u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xFF;
    return u;
  }

  var PW = 595.28, PH = 841.89;   // A4 en puntos

  // ---------------------------------------------------------------------
  // Documento
  // ---------------------------------------------------------------------
  function Page() { this.ops = []; }
  Page.prototype.text = function (x, yBase, str, font, size, rgb) {
    str = clean(str);
    if (!str) return;
    this.ops.push('BT /' + font + ' ' + n(size) + ' Tf ' + col(rgb) + ' rg ' + n(x) + ' ' + n(PH - yBase) + ' Td <' + hex(str) + '> Tj ET');
  };
  Page.prototype.rect = function (x, y, w, h, fill, stroke, lw) {
    var s = '';
    if (fill) s += col(fill) + ' rg ';
    if (stroke) s += col(stroke) + ' RG ' + n(lw || 0.5) + ' w ';
    s += n(x) + ' ' + n(PH - y - h) + ' ' + n(w) + ' ' + n(h) + ' re ' + (fill && stroke ? 'B' : fill ? 'f' : 'S');
    this.ops.push(s);
  };
  Page.prototype.line = function (x1, y1, x2, y2, rgb, lw) {
    this.ops.push(col(rgb) + ' RG ' + n(lw || 0.5) + ' w ' + n(x1) + ' ' + n(PH - y1) + ' m ' + n(x2) + ' ' + n(PH - y2) + ' l S');
  };
  Page.prototype.image = function (im, x, y, w, h) {
    this.ops.push('q ' + n(w) + ' 0 0 ' + n(h) + ' ' + n(x) + ' ' + n(PH - y - h) + ' cm /' + im.name + ' Do Q');
  };

  function Doc() { this.pages = []; this.images = []; }
  Doc.prototype.addPage = function () { var p = new Page(); this.pages.push(p); return p; };
  Doc.prototype.addImage = function (img) {
    this.images.push(img);
    return { name: 'Im' + (this.images.length - 1), w: img.w, h: img.h };
  };
  Doc.prototype.build = function (title) {
    var chunks = [], offset = 0, offsets = [];
    var images = this.images, pages = this.pages;
    function push(d) { var b = typeof d === 'string' ? ascii(d) : d; chunks.push(b); offset += b.length; }
    function begin(id) { offsets[id] = offset; push(id + ' 0 obj\n'); }
    function end() { push('\nendobj\n'); }
    var nImg = images.length, nPg = pages.length;
    function imgId(i) { return 5 + i; }
    function pgId(p) { return 5 + nImg + p * 2; }
    var infoId = 5 + nImg + nPg * 2;

    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    begin(1); push('<< /Type /Catalog /Pages 2 0 R >>'); end();
    var kids = [];
    for (var p = 0; p < nPg; p++) kids.push(pgId(p) + ' 0 R');
    begin(2); push('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + nPg + ' >>'); end();
    begin(3); push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); end();
    begin(4); push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); end();
    images.forEach(function (im, i) {
      begin(imgId(i));
      push('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n');
      push(im.bytes);
      push('\nendstream');
      end();
    });
    var xobj = nImg ? ' /XObject << ' + images.map(function (im, i) { return '/Im' + i + ' ' + imgId(i) + ' 0 R'; }).join(' ') + ' >>' : '';
    pages.forEach(function (pg, i) {
      var content = ascii(pg.ops.join('\n'));
      begin(pgId(i));
      push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + n(PW) + ' ' + n(PH) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' + xobj + ' >> /Contents ' + (pgId(i) + 1) + ' 0 R >>');
      end();
      begin(pgId(i) + 1);
      push('<< /Length ' + content.length + ' >>\nstream\n');
      push(content);
      push('\nendstream');
      end();
    });
    var t16 = 'FEFF';
    for (var k = 0; k < title.length; k++) { var cc = title.charCodeAt(k).toString(16).toUpperCase(); t16 += ('0000' + cc).slice(-4); }
    var d = new Date();
    function p2(v) { return (v < 10 ? '0' : '') + v; }
    var stamp = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
    begin(infoId); push('<< /Title <' + t16 + '> /Producer (App CHEP - Special Protect) /CreationDate (D:' + stamp + ') >>'); end();

    var xref = offset, size = infoId + 1;
    var x = 'xref\n0 ' + size + '\n0000000000 65535 f \n';
    for (var j = 1; j < size; j++) x += ('0000000000' + offsets[j]).slice(-10) + ' 00000 n \n';
    push(x);
    push('trailer\n<< /Size ' + size + ' /Root 1 0 R /Info ' + infoId + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  };

  // ---------------------------------------------------------------------
  // Imágenes (el PDF solo incrusta JPEG)
  // ---------------------------------------------------------------------
  function dataUrlBytes(d) {
    var bin = atob(d.slice(d.indexOf(',') + 1));
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function toJpeg(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) { resolve(null); return; }
        try {
          if (/^data:image\/jpeg/i.test(src)) { resolve({ bytes: dataUrlBytes(src), w: w, h: h }); return; }
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          var g = cv.getContext('2d');
          g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
          g.drawImage(img, 0, 0);
          resolve({ bytes: dataUrlBytes(cv.toDataURL('image/jpeg', 0.92)), w: w, h: h });
        } catch (e) { resolve(null); }
      };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }
  function prepareImages(model) {
    var list = [];
    function add(d) { if (d && list.indexOf(d) < 0) list.push(d); }
    model.items.forEach(function (it) {
      if (it.parts) it.parts.forEach(function (p) { if (p.k === 'img') add(p.data); });
      if (it.t === 'table') it.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(function (p) { if (p.k === 'img') add(p.data); }); }); });
    });
    model.photos.forEach(function (p) { add(p.data); });
    var out = { logo: null, map: {} };
    var chain = toJpeg('img/sp-320.png').then(function (im) { out.logo = im; });
    list.forEach(function (d) {
      chain = chain.then(function () { return toJpeg(d); }).then(function (im) { if (im) out.map[d] = im; });
    });
    return chain.then(function () { return out; });
  }

  // ---------------------------------------------------------------------
  // Composición del reporte
  // ---------------------------------------------------------------------
  var ML = 36, MR = 36, TOP = 84, MB = 48, CW = PW - ML - MR;
  var INK = [0.09, 0.09, 0.10], GRAY = [0.40, 0.40, 0.42], SOFT = [0.62, 0.61, 0.59], RULE = [0.84, 0.82, 0.78];
  var GOLD = [0.69, 0.52, 0.25], DARK = [0.11, 0.11, 0.12], WHITE = [1, 1, 1], ZEBRA = [0.966, 0.957, 0.937];
  var PEN = [0.06, 0.22, 0.50], NOTE_BG = [0.975, 0.955, 0.905], INFO_BG = [0.945, 0.945, 0.95];
  var COL = { ok: [0.16, 0.52, 0.32], bad: [0.76, 0.20, 0.17], warn: [0.80, 0.53, 0.08], na: [0.42, 0.44, 0.47] };

  function layout(model, imgs) {
    var doc = new Doc();
    var logo = imgs.logo ? doc.addImage(imgs.logo) : null;
    var imgRef = {};
    Object.keys(imgs.map).forEach(function (k) { imgRef[k] = doc.addImage(imgs.map[k]); });
    var page = null, y = 0;

    function header() {
      var tx = ML;
      if (logo) { page.image(logo, ML, 20, 42, 42 * logo.h / logo.w); tx = ML + 52; }
      page.text(tx, 38, 'SPECIAL PROTECT', 'F2', 13, INK);
      page.text(tx, 51, 'Caja de Herramientas del Encargado de Protección', 'F1', 8, GRAY);
      var code = model.docCode + '  ·  ' + model.formCode;
      page.text(PW - MR - widthOf(code, true, 11), 38, code, 'F2', 11, INK);
      if (model.area) page.text(PW - MR - widthOf(clean(model.area), false, 8), 51, model.area, 'F1', 8, GRAY);
      page.rect(ML, 68, CW, 1.4, GOLD, null);
    }
    function newPage() { page = doc.addPage(); header(); y = TOP; }
    function need(h) { if (y + h > PH - MB) newPage(); }

    function rich(text, color, bold) {
      return U.segments(text).map(function (s) { return { x: s.x, b: !!bold || s.b, c: color || INK }; });
    }
    function fromParts(parts) {
      var out = [];
      parts.forEach(function (p) {
        if (p.k === 't') rich(p.x, INK).forEach(function (i) { out.push(i); });
        else if (p.k === 'box') {
          out.push({ box: true, on: p.on });
          if (p.label) out.push({ x: p.label, b: p.on, c: INK, glue: true });
        }
        else if (p.k === 'img') { if (p.data) out.push({ img: p.data }); else out.push({ x: '(sin firma)', b: false, c: SOFT, val: true }); }
        else if (p.x) out.push({ x: p.x, b: false, c: PEN, val: true });
        else out.push({ x: '________', b: false, c: RULE, val: true });
      });
      return out;
    }

    /** Parte en renglones una secuencia de textos y casillas. */
    function wrap(items, maxW, size) {
      var lines = [], cur = [], curW = 0, pending = false, afterBox = false, images = [];
      function flush() { lines.push({ runs: cur, w: curW }); cur = []; curW = 0; }
      function pushRun(x, b, c, gap, mergeable) {
        var w = widthOf(x, b, size), last = cur[cur.length - 1];
        if (mergeable && gap > 0 && last && !last.box && last.b === b && last.c === c) { last.x += ' ' + x; last.w += gap + w; }
        else cur.push({ x: x, b: b, c: c, w: w, gap: gap });
        curW += gap + w;
      }
      function addWord(word, b, c, spaceBefore, smallGap) {
        var gap = !cur.length ? 0 : (smallGap ? size * 0.32 : (spaceBefore ? widthOf(' ', b, size) : 0));
        var w = widthOf(word, b, size);
        if (cur.length && curW + gap + w > maxW) { flush(); gap = 0; }
        if (w > maxW) {
          var piece = '';
          for (var i = 0; i < word.length; i++) {
            var ch = word.charAt(i);
            if (piece && curW + gap + widthOf(piece + ch, b, size) > maxW) { pushRun(piece, b, c, gap, false); flush(); gap = 0; piece = ch; }
            else piece += ch;
          }
          if (piece) pushRun(piece, b, c, gap, false);
          return;
        }
        pushRun(word, b, c, gap, spaceBefore && !smallGap);
      }
      items.forEach(function (it, idx) {
        if (it.img) { images.push(it.img); return; }
        if (it.box) {
          var s = size * 0.86, gap = cur.length ? size * 0.75 : 0, lw = 0, nx = items[idx + 1];
          if (nx && nx.glue) { var fw = clean(nx.x).split(/\s+/)[0] || ''; lw = size * 0.32 + widthOf(fw, nx.b, size); }
          if (cur.length && curW + gap + s + lw > maxW) { flush(); gap = 0; }
          cur.push({ box: true, on: it.on, cls: it.cls, w: s, gap: gap });
          curW += gap + s;
          afterBox = true; pending = false;
          return;
        }
        if (it.val) pending = true;
        var toks = clean(it.x).match(/\n|[^\S\n]+|\S+/g) || [];
        toks.forEach(function (tk) {
          if (tk === '\n') { if (cur.length || lines.length) flush(); pending = false; afterBox = false; return; }
          if (/^\s+$/.test(tk)) { pending = true; return; }
          addWord(tk, !!it.b, it.c || INK, pending, afterBox && !!it.glue);
          pending = false; afterBox = false;
        });
        afterBox = false;
      });
      if (cur.length || !lines.length) flush();
      return { lines: lines, images: images };
    }

    function drawLine(ln, x, base, size) {
      var cx = x;
      ln.runs.forEach(function (r) {
        cx += r.gap;
        if (r.box) {
          var s = r.w, top = base - s * 0.9;
          if (r.on) {
            page.rect(cx, top, s, s, r.cls ? COL[r.cls] : INK, null);
            page.ops.push('1 1 1 RG ' + n(s * 0.15) + ' w 1 J 1 j ' +
              n(cx + s * 0.2) + ' ' + n(PH - (top + s * 0.54)) + ' m ' +
              n(cx + s * 0.42) + ' ' + n(PH - (top + s * 0.77)) + ' l ' +
              n(cx + s * 0.81) + ' ' + n(PH - (top + s * 0.25)) + ' l S 0 J 0 j');
          } else {
            page.rect(cx + 0.3, top + 0.3, s - 0.6, s - 0.6, null, GRAY, 0.6);
          }
        } else {
          page.text(cx, base, r.x, r.b ? 'F2' : 'F1', size, r.c || INK);
        }
        cx += r.w;
      });
    }

    function drawImages(list, x, maxW, hMax) {
      list.forEach(function (d) {
        var im = imgRef[d];
        if (!im) return;
        var h = hMax || 46, w = h * im.w / im.h;
        if (w > maxW) { w = maxW; h = w * im.h / im.w; }
        need(h + 4);
        page.image(im, x, y + 2, w, h);
        y += h + 4;
      });
    }

    function para(items, x, maxW, size, lhK) {
      var lh = size * (lhK || 1.34);
      var res = wrap(items, maxW, size);
      res.lines.forEach(function (ln) { need(lh); drawLine(ln, x, y + size * 0.98, size); y += lh; });
      drawImages(res.images, x, maxW);
    }

    function h2(text) {
      y += 7;
      need(30);
      para([{ x: text, b: true, c: INK }], ML, CW, 10.6, 1.3);
      page.rect(ML, y + 1, 38, 1.2, GOLD, null);
      y += 6;
    }

    function bar(text) {
      var size = 9.4, lh = 12;
      var lines = wrap([{ x: text, b: true, c: WHITE }], CW - 20, size).lines;
      var h = lines.length * lh + 6;
      y += 6;
      need(h + 22);
      page.rect(ML, y, CW, h, DARK, null);
      page.rect(ML, y, 3.2, h, GOLD, null);
      lines.forEach(function (ln, k) { drawLine(ln, ML + 10, y + 3 + size * 0.98 + k * lh, size); });
      y += h + 4;
    }

    function note(it) {
      if (it.k === 'sm') { y += 1; para(rich(it.x, GRAY), ML, CW, 7.8, 1.32); y += 2; return; }
      var size = 8.4, lh = size * 1.34;
      var lines = wrap(rich(it.x, INK), CW - 18, size).lines;
      var h = lines.length * lh + 9;
      y += 3;
      need(Math.min(h, 200));
      if (y + h <= PH - MB) {
        page.rect(ML, y, CW, h, it.k === 'crit' ? NOTE_BG : INFO_BG, null);
        page.rect(ML, y, 2.6, h, it.k === 'crit' ? GOLD : GRAY, null);
        lines.forEach(function (ln, k) { drawLine(ln, ML + 10, y + 4.5 + size * 0.98 + k * lh, size); });
        y += h + 4;
      } else {
        lines.forEach(function (ln) { need(lh); drawLine(ln, ML + 10, y + size * 0.98, size); y += lh; });
        y += 4;
      }
    }

    function field(label, parts) {
      var size = 8.8, lh = size * 1.36, LW = label ? 150 : 0, gapC = label ? 10 : 0;
      var L = label ? wrap([{ x: label, b: true, c: INK }], LW, size).lines : [];
      var V = wrap(fromParts(parts), CW - LW - gapC, size);
      var rows = Math.max(L.length, V.lines.length);
      y += 2.5;
      for (var k = 0; k < rows; k++) {
        need(lh);
        if (L[k]) drawLine(L[k], ML, y + size * 0.98, size);
        if (V.lines[k]) drawLine(V.lines[k], ML + LW + gapC, y + size * 0.98, size);
        y += lh;
      }
      drawImages(V.images, ML + LW + gapC, CW - LW - gapC);
      y += 2.5;
      page.line(ML, y, ML + CW, y, RULE, 0.4);
    }

    function check(it) {
      var size = 8.6, lh = size * 1.36;
      var optItems = [];
      it.opts.forEach(function (o) {
        var on = it.value === o;
        optItems.push({ box: true, on: on, cls: on ? F.optClass(o) : null });
        optItems.push({ x: o, b: on, c: on ? INK : GRAY, glue: true });
      });
      var O = wrap(optItems, 1000, size).lines[0];
      var OW = O.w + 14;
      var tItems = [];
      if (it.code) tItems.push({ x: it.code + ' ', b: true, c: INK });
      if (it.who) tItems.push({ x: '(' + it.who + ') ', b: false, c: GRAY });
      tItems.push({ x: it.text, b: false, c: INK });
      var T = wrap(tItems, CW - OW, size).lines;
      y += 2.5;
      T.forEach(function (ln, k) {
        need(lh);
        if (k === 0) drawLine(O, ML, y + size * 0.98, size);
        drawLine(ln, ML + OW, y + size * 0.98, size);
        y += lh;
      });
      if (it.note) para([{ x: 'Nota: ', b: true, c: GRAY }, { x: it.note, b: false, c: PEN }], ML + OW, CW - OW, 8.2);
      y += 2.5;
      page.line(ML, y, ML + CW, y, RULE, 0.4);
    }

    function table(t) {
      if (t.empty) { y += 2; para([{ x: t.empty, b: false, c: GRAY }], ML, CW, 8.2); y += 3; return; }
      var ncol = t.rows.length ? t.rows[0].length : (t.head ? t.head.length : 0);
      if (!ncol) return;
      var src = [], total = 0, i;
      for (i = 0; i < ncol; i++) { var v = t.w && +t.w[i] > 0 ? +t.w[i] : 0; src.push(v); total += v; }
      var ws = [];
      for (i = 0; i < ncol; i++) ws.push(total > 0 && src[i] > 0 ? CW * src[i] / total : CW / ncol);
      var size = ncol >= 8 ? 6.6 : ncol >= 6 ? 7.2 : 8, lh = size * 1.3, pad = 3;
      function cell(items, ci) { return wrap(items, Math.max(12, ws[ci] - pad * 2), size); }
      function rowH(cells) {
        var h = 0;
        cells.forEach(function (c) { var ch = c.lines.length * lh + c.images.length * 26; if (ch > h) h = ch; });
        return h + pad * 2;
      }
      function drawRow(cells, h, fill) {
        var x = ML;
        cells.forEach(function (c, ci) {
          page.rect(x, y, ws[ci], h, fill, RULE, 0.5);
          c.lines.forEach(function (ln, k) { drawLine(ln, x + pad, y + pad + size * 0.98 + k * lh, size); });
          var iy = y + pad + c.lines.length * lh;
          c.images.forEach(function (d) {
            var im = imgRef[d];
            if (!im) return;
            var hh = 22, ww = hh * im.w / im.h;
            if (ww > ws[ci] - pad * 2) { ww = ws[ci] - pad * 2; hh = ww * im.h / im.w; }
            page.image(im, x + pad, iy + 1, ww, hh);
            iy += 26;
          });
          x += ws[ci];
        });
        y += h;
      }
      var headCells = t.head ? t.head.map(function (h, ci) { return cell([{ x: h, b: true, c: WHITE }], ci); }) : null;
      var headH = headCells ? rowH(headCells) : 0;
      y += 4;
      need(headH + 26);
      if (headCells) drawRow(headCells, headH, DARK);
      t.rows.forEach(function (r, ri) {
        var cells = r.map(function (parts, ci) { return cell(fromParts(parts), ci); });
        var h = rowH(cells);
        if (y + h > PH - MB && y > TOP + headH + 1) { newPage(); if (headCells) drawRow(headCells, headH, DARK); }
        drawRow(cells, h, ri % 2 ? ZEBRA : null);
      });
      y += 6;
    }

    function photos(list) {
      h2('Evidencia fotográfica');
      var gap = 12, pw = (CW - gap) / 2;
      for (var i = 0; i < list.length; i += 2) {
        var cells = [];
        for (var k = i; k < Math.min(i + 2, list.length); k++) {
          var ph = list[k], im = imgRef[ph.data];
          var w = pw, h = im ? w * im.h / im.w : 0;
          if (h > 230) { h = 230; w = h * im.w / im.h; }
          cells.push({ im: im, w: w, h: h, cap: wrap([{ x: 'Foto ' + (k + 1) + (ph.caption ? ': ' + ph.caption : ''), b: false, c: GRAY }], pw, 7.6).lines });
        }
        var rowHt = 0;
        cells.forEach(function (c) { var hh = c.h + c.cap.length * 10 + 6; if (hh > rowHt) rowHt = hh; });
        need(rowHt);
        cells.forEach(function (c, ci) {
          var x = ML + ci * (pw + gap);
          if (c.im) page.image(c.im, x, y, c.w, c.h);
          c.cap.forEach(function (ln, li) { drawLine(ln, x, y + c.h + 4 + 7.6 * 0.98 + li * 10, 7.6); });
        });
        y += rowHt + 8;
      }
    }

    // ----- Encabezado del registro
    newPage();
    para([{ x: model.formCode + ' - ' + model.formTitle, b: true, c: INK }], ML, CW, 14, 1.25);
    y += 3;
    var meta = [];
    if (model.site) meta.push('Referencia: ' + model.site);
    meta.push('Estado: ' + R.statusLabel(model.status));
    meta.push('Generado: ' + U.fmtStamp(model.generatedAt));
    para([{ x: meta.join('   ·   '), b: false, c: GRAY }], ML, CW, 8.6);
    var sum = model.summary;
    if (sum.total) {
      var sItems = [{ x: 'Resultados:', b: true, c: INK }];
      Object.keys(sum.counts).forEach(function (kk) {
        sItems.push({ box: true, on: true, cls: F.optClass(kk) });
        sItems.push({ x: kk + ': ' + sum.counts[kk], b: false, c: INK, glue: true });
      });
      if (sum.done < sum.total) sItems.push({ x: '   Sin responder: ' + (sum.total - sum.done), b: false, c: GRAY });
      y += 2;
      para(sItems, ML, CW, 8.8);
    }
    y += 4;
    page.line(ML, y, ML + CW, y, RULE, 0.6);
    y += 4;

    // ----- Cuerpo
    model.items.forEach(function (it) {
      switch (it.t) {
        case 'h2': h2(it.x); break;
        case 'bar': bar(it.x); break;
        case 'note': note(it); break;
        case 'text': y += 2; para(rich(it.x, INK), ML, CW, 8.8); y += 2; break;
        case 'li': y += 1; need(12); page.text(ML + 2, y + 8.8 * 0.98, '•', 'F1', 8.8, GOLD); para(rich(it.x, INK), ML + 12, CW - 12, 8.8); y += 1; break;
        case 'field': field(it.label, it.parts); break;
        case 'inline': field('', it.parts); break;
        case 'chk': check(it); break;
        case 'table': table(it); break;
      }
    });

    if (sum.flags.length) {
      h2('Resultados que pasan al plan de acciones (F-08 de la CHEP-CIB)');
      sum.flags.forEach(function (f) {
        var items = [{ box: true, on: true, cls: F.optClass(f.value) }, { x: f.value, b: true, c: INK, glue: true }];
        if (f.code) items.push({ x: ' ' + f.code, b: true, c: INK });
        items.push({ x: ' ' + f.text, b: false, c: INK });
        if (f.note) { items.push({ x: ' — Nota: ', b: true, c: GRAY }); items.push({ x: f.note, b: false, c: PEN }); }
        para(items, ML, CW, 8.6);
        y += 2;
      });
    }

    if (model.photos.length) photos(model.photos);

    // ----- Pie de cada página
    var foot1 = 'Generado con la app CHEP de Special Protect el ' + U.fmtStamp(model.generatedAt) + '.';
    var foot2 = R.baseLine(model) + '.';
    doc.pages.forEach(function (pg, i) {
      pg.line(ML, PH - 36, ML + CW, PH - 36, RULE, 0.5);
      pg.text(ML, PH - 26, foot1, 'F1', 7, GRAY);
      pg.text(ML, PH - 17, foot2, 'F1', 7, GRAY);
      var pn = 'Página ' + (i + 1) + ' de ' + doc.pages.length;
      pg.text(ML + CW - widthOf(pn, false, 7.4), PH - 26, pn, 'F1', 7.4, GRAY);
    });

    return doc.build(model.formCode + ' - ' + model.formTitle);
  }

  /** Devuelve una promesa con el PDF (Blob) del modelo de reporte. */
  P.fromReport = function (model) {
    return prepareImages(model).then(function (imgs) { return layout(model, imgs); });
  };

  window.P = P;
})();
