/* QR code generator – uses the MIT-licensed qrcode-generator library by Kazuhiko Arase (vendor/qrcode.js). */
(function (d) {
  'use strict';
  var $ = function (id) { return d.getElementById(id); };
  var qr = null, lastText = '';

  function lum(hex) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { var l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }

  function normalise(text) {
    var t = text.trim();
    if (/^[a-z][a-z0-9+.-]*:/i.test(t) || /\s/.test(t)) return { text: t, note: '' };
    if (/^(www\.)?[\w-]+(\.[\w-]+)+(:\d+)?([\/?#].*)?$/i.test(t)) return { text: 'https://' + t, note: 'We added https:// so phones open it as a link.' };
    return { text: t, note: '' };
  }

  function make(text, ecc) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    var q = qrcode(0, ecc); q.addData(text, 'Byte'); q.make(); return q;
  }

  function draw() {
    var raw = $('q-text').value, msg = $('q-msg'), canvas = $('q-canvas');
    msg.className = ''; msg.textContent = '';
    $('q-dl-png').disabled = $('q-dl-svg').disabled = true;
    if (!raw.trim()) { canvas.hidden = true; $('q-empty').hidden = false; $('q-size').textContent = ''; qr = null; return; }
    var n = normalise(raw);
    try { qr = make(n.text, $('q-ecc').value); }
    catch (e) { qr = null; canvas.hidden = true; $('q-empty').hidden = true; msg.className = 'error'; msg.textContent = 'That is too much text for one QR code. Try a shorter link or message.'; return; }
    lastText = n.text;
    var count = qr.getModuleCount(), quiet = 4, total = count + quiet * 2;
    var target = parseInt($('q-px').value, 10), scale = Math.max(1, Math.ceil(target / total)), px = total * scale;
    var fg = $('q-fg').value, bg = $('q-bg').value;
    canvas.width = canvas.height = px;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = fg;
    for (var r = 0; r < count; r++) for (var c = 0; c < count; c++) if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
    canvas.hidden = false; $('q-empty').hidden = true;
    $('q-size').textContent = 'Your PNG will be ' + px + ' × ' + px + ' pixels.';
    $('q-dl-png').disabled = $('q-dl-svg').disabled = false;
    var notes = [];
    if (n.note) notes.push(n.note);
    var ratio = contrast(fg, bg);
    if (lum(fg) > lum(bg)) notes.push('Light-on-dark codes are not read by every scanner. Dark code on a light background is safest.');
    else if (ratio < 4) notes.push('Low contrast: scanners may struggle. Use a darker code colour or lighter background.');
    if (notes.length) { msg.className = 'warn'; msg.textContent = notes.join(' '); }
  }

  function fileName() {
    var s = lastText.replace(/^https?:\/\//i, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
    return 'qr-code-' + (s || 'biztoolbox');
  }

  function svg() {
    var count = qr.getModuleCount(), quiet = 4, total = count + quiet * 2, p = '';
    for (var r = 0; r < count; r++) for (var c = 0; c < count; c++) if (qr.isDark(r, c)) p += 'M' + (c + quiet) + ' ' + (r + quiet) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" width="1024" height="1024" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="' + $('q-bg').value + '"/><path d="' + p + '" fill="' + $('q-fg').value + '"/></svg>';
  }

  function init() {
    var t; ['q-text', 'q-px', 'q-ecc', 'q-fg', 'q-bg'].forEach(function (id) {
      $(id).addEventListener('input', function () { clearTimeout(t); t = setTimeout(draw, 120); });
      $(id).addEventListener('change', draw);
    });
    $('q-dl-png').addEventListener('click', function () {
      if (!qr) return;
      $('q-canvas').toBlob(function (b) { BT.download(b, fileName() + '.png'); BT.toast('PNG downloaded'); }, 'image/png');
    });
    $('q-dl-svg').addEventListener('click', function () {
      if (!qr) return; BT.download(new Blob([svg()], { type: 'image/svg+xml' }), fileName() + '.svg'); BT.toast('SVG downloaded');
    });
    $('q-clear').addEventListener('click', function () { $('q-text').value = ''; draw(); $('q-text').focus(); });
    draw();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(document);
