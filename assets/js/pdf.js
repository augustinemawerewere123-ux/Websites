/* Tiny PDF writer: text, rectangles and lines using the built-in Helvetica fonts. No libraries. */
(function (w) {
  'use strict';
  function widths(s) { return s.split(' ').map(Number); }
  // Helvetica glyph widths for ASCII 32..126 (units per 1000 em)
  var W_REG = widths('278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584');
  var W_BOLD = widths('278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584');
  var CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };

  // Convert any string into a string whose char codes are WinAnsi (cp1252) bytes.
  function toWin(str) {
    var out = '';
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c === 9) { out += ' '; continue; }
      if ((c >= 32 && c < 127) || (c >= 0xA0 && c <= 0xFF)) { out += str[i]; continue; }
      if (CP1252[c]) { out += String.fromCharCode(CP1252[c]); continue; }
      var base = str[i].normalize ? str[i].normalize('NFD').replace(/[̀-ͯ]/g, '') : '?';
      out += (base.length === 1 && base.charCodeAt(0) >= 32 && base.charCodeAt(0) < 127) ? base : '?';
    }
    return out;
  }
  function esc(s) { // ASCII-only PDF string literal
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 40 || c === 41 || c === 92) o += '\\' + s[i];
      else if (c < 32 || c > 126) o += '\\' + ('00' + c.toString(8)).slice(-3);
      else o += s[i];
    }
    return o;
  }
  function rgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    var n = parseInt(h, 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(function (v) { return v.toFixed(3); }).join(' ');
  }
  function f(n) { return (Math.round(n * 100) / 100).toString(); }

  function PDFDoc(width, height, title) {
    this.w = width; this.h = height; this.title = title || 'Document';
    this.pages = []; this.addPage();
  }
  PDFDoc.prototype.addPage = function () { this.pages.push([]); this.cur = this.pages.length - 1; return this; };
  PDFDoc.prototype.setPage = function (i) { this.cur = i; };
  PDFDoc.prototype.width = function (str, size, bold) {
    var b = bold ? W_BOLD : W_REG, s = toWin(str), total = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      total += (c >= 32 && c <= 126) ? b[c - 32] : 556;
    }
    return total * size / 1000;
  };
  PDFDoc.prototype.wrap = function (text, maxW, size, bold) {
    var self = this, lines = [];
    String(text).split(/\r?\n/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = '';
      if (!words.length) { lines.push(''); return; }
      words.forEach(function (word) {
        // break very long words
        while (self.width(word, size, bold) > maxW) {
          var k = word.length; while (k > 1 && self.width(word.slice(0, k), size, bold) > maxW) k--;
          if (line) { lines.push(line); line = ''; }
          lines.push(word.slice(0, k)); word = word.slice(k);
        }
        var test = line ? line + ' ' + word : word;
        if (self.width(test, size, bold) <= maxW) line = test;
        else { lines.push(line); line = word; }
      });
      if (line) lines.push(line);
    });
    return lines;
  };
  // y is measured from the TOP of the page (baseline of the text)
  PDFDoc.prototype.text = function (str, x, y, o) {
    o = o || {}; var size = o.size || 10, bold = !!o.bold;
    if (o.align === 'right') x -= this.width(str, size, bold);
    else if (o.align === 'center') x -= this.width(str, size, bold) / 2;
    this.pages[this.cur].push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + rgb(o.color || '#000000') + ' rg ' +
      f(x) + ' ' + f(this.h - y) + ' Td (' + esc(toWin(str)) + ') Tj ET');
  };
  PDFDoc.prototype.rect = function (x, y, w, h, fill) {
    this.pages[this.cur].push(rgb(fill) + ' rg ' + f(x) + ' ' + f(this.h - y - h) + ' ' + f(w) + ' ' + f(h) + ' re f');
  };
  PDFDoc.prototype.line = function (x1, y1, x2, y2, color, lw) {
    this.pages[this.cur].push(rgb(color) + ' RG ' + (lw || 1) + ' w ' + f(x1) + ' ' + f(this.h - y1) + ' m ' + f(x2) + ' ' + f(this.h - y2) + ' l S');
  };
  PDFDoc.prototype.blob = function () {
    var objs = [], n = this.pages.length;
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var kids = []; for (var i = 0; i < n; i++) kids.push((5 + i * 2) + ' 0 R');
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    for (var p = 0; p < n; p++) {
      var pid = 5 + p * 2, cid = pid + 1, content = this.pages[p].join('\n');
      objs[pid] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(this.w) + ' ' + f(this.h) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + cid + ' 0 R >>';
      objs[cid] = '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream';
    }
    var infoId = 5 + n * 2;
    objs[infoId] = '<< /Title (' + esc(toWin(this.title)) + ') /Producer (BizToolbox) >>';
    var out = '%PDF-1.4\n', offs = [];
    for (var k = 1; k < objs.length; k++) { offs[k] = out.length; out += k + ' 0 obj\n' + objs[k] + '\nendobj\n'; }
    var xref = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
    for (var j = 1; j < objs.length; j++) out += ('0000000000' + offs[j]).slice(-10) + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R /Info ' + infoId + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return new Blob([out], { type: 'application/pdf' });
  };
  PDFDoc._toWin = toWin;
  w.PDFDoc = PDFDoc;
})(typeof window !== 'undefined' ? window : globalThis);
