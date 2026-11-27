/* Invoice generator – everything happens in your browser. */
(function (d) {
  'use strict';
  var $ = function (id) { return d.getElementById(id); };
  var COLORS = { blue: '#2F6BFF', pink: '#FF4F9A', green: '#12B886', orange: '#FF8A1F', purple: '#8B5CF6', ink: '#161338' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var itemsEl = $('items'), SENDER_KEY = 'bt_invoice_sender';

  function iso(date) {
    var m = date.getMonth() + 1, day = date.getDate();
    return date.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function pretty(s) {
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!p) return s || '';
    return parseInt(p[3], 10) + ' ' + MONTHS[parseInt(p[2], 10) - 1] + ' ' + p[1];
  }
  function r2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function lum(hex) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function val(id) { return ($(id).value || '').trim(); }
  function cur() { return $('f-currency').value; }

  /* ---------- line items ---------- */
  function addItem(desc, qty, price) {
    var row = d.createElement('div'); row.className = 'item';
    row.innerHTML =
      '<label class="item__desc">Description<input class="i-desc" type="text" placeholder="e.g. Website design" maxlength="200"></label>' +
      '<label>Qty<input class="i-qty" type="number" min="0" step="any" inputmode="decimal" value="1"></label>' +
      '<label>Unit price<input class="i-price" type="number" min="0" step="any" inputmode="decimal" placeholder="0.00"></label>' +
      '<div class="item__total"><span>Amount</span><output class="i-total">0.00</output></div>' +
      '<button type="button" class="item__remove" aria-label="Remove this line">✕</button>';
    if (desc) row.querySelector('.i-desc').value = desc;
    if (qty != null) row.querySelector('.i-qty').value = qty;
    if (price != null) row.querySelector('.i-price').value = price;
    itemsEl.appendChild(row);
    return row;
  }
  function readItems() {
    return Array.prototype.map.call(itemsEl.querySelectorAll('.item'), function (row) {
      var qty = parseFloat(row.querySelector('.i-qty').value), price = parseFloat(row.querySelector('.i-price').value);
      qty = isFinite(qty) && qty > 0 ? qty : 0; price = isFinite(price) && price > 0 ? price : 0;
      return { row: row, desc: row.querySelector('.i-desc').value.trim(), qty: qty, price: price, amount: r2(qty * price) };
    });
  }
  function calc() {
    var items = readItems(), sub = 0;
    items.forEach(function (it) { sub += it.amount; });
    sub = r2(sub);
    var dp = Math.min(100, Math.max(0, parseFloat($('f-disc').value) || 0));
    var tp = Math.max(0, parseFloat($('f-tax').value) || 0);
    var disc = r2(sub * dp / 100), taxable = sub - disc, tax = r2(taxable * tp / 100);
    return { items: items, sub: sub, dp: dp, disc: disc, tp: tp, tax: tax, total: r2(taxable + tax) };
  }
  function refresh() {
    var c = calc(), code = cur();
    c.items.forEach(function (it) { it.row.querySelector('.i-total').textContent = BT.money(it.amount, code); });
    $('t-sub').textContent = BT.money(c.sub, code);
    $('t-disc-row').hidden = !(c.disc > 0);
    $('t-disc').textContent = '-' + BT.money(c.disc, code);
    $('t-tax-row').hidden = !(c.tax > 0);
    $('t-tax-label').textContent = (val('f-taxlabel') || 'Tax') + ' (' + c.tp + '%)';
    $('t-tax').textContent = BT.money(c.tax, code);
    $('t-total').textContent = BT.money(c.total, code);
  }

  /* ---------- PDF ---------- */
  function buildPDF(c) {
    var letter = $('f-page').value === 'letter';
    var W = letter ? 612 : 595.28, H = letter ? 792 : 841.89, M = 40, CW = W - 2 * M;
    var number = val('f-number') || 'INV-001', code = cur();
    var doc = new PDFDoc(W, H, 'Invoice ' + number);
    var accent = COLORS[(d.querySelector('input[name=accent]:checked') || {}).value] || COLORS.blue;
    var onAcc = lum(accent) > 0.3 ? '#161338' : '#FFFFFF', INK = '#161338', GREY = '#6B6891';
    var footerY = H - 28;

    // Header band
    doc.rect(0, 0, W, 104, accent);
    doc.text('INVOICE', M, 66, { size: 36, bold: true, color: onAcc });
    doc.text('No. ' + number, W - M, 52, { size: 13, bold: true, color: onAcc, align: 'right' });
    doc.text(code, W - M, 70, { size: 10, color: onAcc, align: 'right' });

    // Party blocks
    var y0 = 136;
    function block(x, label, name, lines, maxW) {
      var y = y0; doc.text(label, x, y, { size: 8, bold: true, color: GREY }); y += 15;
      if (name) doc.wrap(name, maxW, 12, true).forEach(function (l) { doc.text(l, x, y, { size: 12, bold: true, color: INK }); y += 15; });
      lines.filter(Boolean).forEach(function (t) { doc.wrap(t, maxW, 10, false).forEach(function (l) { doc.text(l, x, y, { size: 10, color: INK }); y += 13; }); });
      return y;
    }
    var from = [val('f-addr'), val('f-email'), val('f-phone'), val('f-taxid') ? 'Tax ID: ' + val('f-taxid') : ''];
    var to = [val('c-addr'), val('c-email')];
    var y1 = block(M, 'FROM', val('f-name') || 'Your business', from, 190);
    var y2 = block(M + 210, 'BILL TO', val('c-name') || 'Client', to, 170);
    doc.text('ISSUE DATE', W - M, y0, { size: 8, bold: true, color: GREY, align: 'right' });
    doc.text(pretty(val('f-date')), W - M, y0 + 15, { size: 11, bold: true, color: INK, align: 'right' });
    doc.text('DUE DATE', W - M, y0 + 38, { size: 8, bold: true, color: GREY, align: 'right' });
    doc.text(pretty(val('f-due')) || '-', W - M, y0 + 53, { size: 11, bold: true, color: INK, align: 'right' });
    var y = Math.max(y1, y2, y0 + 70) + 22;

    // Table
    var amountR = W - M - 8, priceR = amountR - 92, qtyR = priceR - 88, descX = M + 8, descW = qtyR - 56 - descX;
    function head() {
      doc.rect(M, y, CW, 24, accent);
      doc.text('DESCRIPTION', descX, y + 16, { size: 8.5, bold: true, color: onAcc });
      doc.text('QTY', qtyR, y + 16, { size: 8.5, bold: true, color: onAcc, align: 'right' });
      doc.text('UNIT PRICE', priceR, y + 16, { size: 8.5, bold: true, color: onAcc, align: 'right' });
      doc.text('AMOUNT', amountR, y + 16, { size: 8.5, bold: true, color: onAcc, align: 'right' });
      y += 24;
    }
    function room(need) { if (y + need > H - 60) { doc.addPage(); y = M; return true; } return false; }
    head();
    var shown = c.items.filter(function (it) { return it.desc || it.amount; });
    shown.forEach(function (it, i) {
      var lines = doc.wrap(it.desc || '-', descW, 10, false), h = Math.max(28, lines.length * 13 + 14);
      if (room(h)) head();
      if (i % 2 === 0) doc.rect(M, y, CW, h, '#F3F3F9');
      lines.forEach(function (l, k) { doc.text(l, descX, y + 18 + k * 13, { size: 10, color: INK }); });
      doc.text(String(Math.round(it.qty * 1000) / 1000), qtyR, y + 18, { size: 10, color: INK, align: 'right' });
      doc.text(BT.money(it.price, code), priceR, y + 18, { size: 10, color: INK, align: 'right' });
      doc.text(BT.money(it.amount, code), amountR, y + 18, { size: 10, bold: true, color: INK, align: 'right' });
      y += h;
    });
    doc.line(M, y, W - M, y, INK, 1.2);

    // Totals
    room(130); y += 20;
    var lx = W - M - 230, rx = W - M - 8;
    function row(label, value, bold) {
      doc.text(label, lx, y, { size: 10.5, bold: bold, color: INK });
      doc.text(value, rx, y, { size: 10.5, bold: bold, color: INK, align: 'right' }); y += 20;
    }
    row('Subtotal', BT.money(c.sub, code), false);
    if (c.disc > 0) row('Discount (' + c.dp + '%)', '-' + BT.money(c.disc, code), false);
    if (c.tax > 0) row((val('f-taxlabel') || 'Tax') + ' (' + c.tp + '%)', BT.money(c.tax, code), false);
    y += 2;
    doc.rect(lx - 10, y - 4, 240 + 2, 34, accent);
    doc.text('TOTAL DUE', lx, y + 18, { size: 10, bold: true, color: onAcc });
    doc.text(BT.money(c.total, code), rx, y + 19, { size: 15, bold: true, color: onAcc, align: 'right' });
    y += 58;

    // Notes
    var notes = val('f-notes');
    if (notes) {
      room(40);
      doc.text('NOTES & PAYMENT DETAILS', M, y, { size: 8, bold: true, color: GREY }); y += 15;
      doc.wrap(notes, CW, 10, false).forEach(function (l) {
        if (room(14)) { /* new page */ }
        doc.text(l, M, y, { size: 10, color: INK }); y += 13.5;
      });
    }

    // Footer on every page
    var total = doc.pages.length, credit = $('f-credit').checked;
    for (var p = 0; p < total; p++) {
      doc.setPage(p);
      if (credit) doc.text('Made free with BizToolbox - ' + location.host, M, footerY, { size: 8, color: GREY });
      doc.text('Page ' + (p + 1) + ' of ' + total, W - M, footerY, { size: 8, color: GREY, align: 'right' });
    }
    return doc.blob();
  }

  /* ---------- wiring ---------- */
  function showMsg(text, cls) { var m = $('inv-msg'); m.className = cls || ''; m.textContent = text || ''; }

  function init() {
    BT.fillCurrencies($('f-currency'));
    var now = new Date(), due = new Date(now.getTime() + 14 * 864e5);
    $('f-date').value = iso(now); $('f-due').value = iso(due);

    var saved = BT.store.get(SENDER_KEY);
    if (saved) {
      ['name', 'email', 'phone', 'taxid', 'addr', 'notes', 'number'].forEach(function (k) { if (saved[k] != null) $('f-' + k).value = saved[k]; });
      if (saved.currency) $('f-currency').value = saved.currency;
    }
    addItem('', 1, null);

    $('add-item').addEventListener('click', function () { addItem('', 1, null).querySelector('.i-desc').focus(); refresh(); });
    itemsEl.addEventListener('click', function (e) {
      if (!e.target.classList.contains('item__remove')) return;
      if (itemsEl.children.length > 1) { e.target.closest('.item').remove(); } else { var r = e.target.closest('.item'); r.querySelector('.i-desc').value = ''; r.querySelector('.i-price').value = ''; r.querySelector('.i-qty').value = 1; }
      refresh();
    });
    $('inv-form').addEventListener('input', refresh);
    $('inv-form').addEventListener('change', refresh);

    $('inv-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = calc();
      if (!c.items.some(function (it) { return it.amount > 0; })) { showMsg('Add at least one line with a quantity and a price, then try again.', 'error'); return; }
      if (val('f-due') && val('f-due') < val('f-date')) { showMsg('The due date is before the issue date. Please check your dates.', 'error'); return; }
      try {
        var blob = buildPDF(c);
        BT.download(blob, 'invoice-' + (val('f-number') || 'INV-001').replace(/[^\w.-]+/g, '_') + '.pdf');
        showMsg('Your PDF has been created. Check your downloads folder.', 'ok');
      } catch (err) { showMsg('Sorry, something went wrong making the PDF. Please refresh and try again.', 'error'); if (window.console) console.error(err); }
      if ($('f-remember').checked) {
        BT.store.set(SENDER_KEY, { name: val('f-name'), email: val('f-email'), phone: val('f-phone'), taxid: val('f-taxid'), addr: $('f-addr').value, notes: $('f-notes').value, number: val('f-number'), currency: cur() });
      } else BT.store.set(SENDER_KEY, null);
    });
    $('reset').addEventListener('click', function () {
      if (!confirm('Clear the whole form?')) return;
      $('inv-form').reset(); itemsEl.innerHTML = ''; addItem('', 1, null);
      $('f-date').value = iso(new Date()); $('f-due').value = iso(new Date(Date.now() + 14 * 864e5));
      BT.store.set(SENDER_KEY, null); showMsg(''); refresh();
    });
    refresh();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(document);
