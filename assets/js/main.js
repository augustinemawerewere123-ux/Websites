/* BizToolbox shared helpers (vanilla JS). */
(function (w, d) {
  'use strict';
  var BT = w.BT = w.BT || {};

  // Currency list: prefix is what appears before amounts (kept WinAnsi-safe for PDFs).
  BT.currencies = [
    ['USD', '$'], ['EUR', '€'], ['GBP', '£'], ['CAD', 'C$'], ['AUD', 'A$'], ['NZD', 'NZ$'],
    ['ZAR', 'R'], ['ZWG', 'ZWG '], ['KES', 'KES '], ['UGX', 'UGX '], ['TZS', 'TZS '], ['NGN', 'NGN '],
    ['GHS', 'GHS '], ['ZMW', 'ZMW '], ['BWP', 'BWP '], ['INR', 'INR '], ['PKR', 'PKR '], ['AED', 'AED '],
    ['SGD', 'S$'], ['JPY', '¥'], ['BRL', 'R$'], ['MXN', 'MX$'], ['CHF', 'CHF ']
  ];
  BT.fillCurrencies = function (select) {
    BT.currencies.forEach(function (c) {
      var o = d.createElement('option');
      o.value = c[0]; o.textContent = c[0] + (c[1].trim() !== c[0] ? '  (' + c[1].trim() + ')' : '');
      select.appendChild(o);
    });
  };
  BT.prefix = function (code) {
    for (var i = 0; i < BT.currencies.length; i++) if (BT.currencies[i][0] === code) return BT.currencies[i][1];
    return code + ' ';
  };
  BT.num = function (n, dec) {
    return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };
  BT.money = function (n, code) {
    var dec = (code === 'JPY' || code === 'UGX') ? 0 : 2;
    var neg = n < 0;
    return (neg ? '-' : '') + BT.prefix(code) + BT.num(Math.abs(n), dec);
  };

  BT.toast = function (msg) {
    var t = d.getElementById('toast');
    if (!t) { t = d.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); d.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
  };

  BT.download = function (blob, name) {
    var a = d.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    d.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };

  BT.copy = function (text) {
    function fallback() {
      var ta = d.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      d.body.appendChild(ta); ta.select();
      try { d.execCommand('copy'); BT.toast('Copied!'); } catch (e) { BT.toast('Press Ctrl+C to copy'); }
      ta.remove();
    }
    if (navigator.clipboard && w.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { BT.toast('Copied!'); }, fallback);
    } else fallback();
  };

  BT.store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: fine */ } }
  };

  d.addEventListener('DOMContentLoaded', function () {
    var y = d.getElementById('year'); if (y) y.textContent = new Date().getFullYear();

    // Contact form (Formspree). Works without JS too: the form simply posts to Formspree.
    var f = d.getElementById('contact-form');
    if (f) {
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var msg = d.getElementById('form-msg'), btn = f.querySelector('button[type=submit]');
        btn.disabled = true; msg.className = ''; msg.textContent = 'Sending…';
        fetch(f.action, { method: 'POST', body: new FormData(f), headers: { Accept: 'application/json' } })
          .then(function (r) {
            if (r.ok) { f.reset(); msg.className = 'ok'; msg.textContent = 'Thanks! Your message is on its way. We will reply as soon as we can.'; }
            else throw new Error('bad status');
          })
          .catch(function () { msg.className = 'error'; msg.textContent = 'Sorry, that did not send. Please try again in a moment.'; })
          .then(function () { btn.disabled = false; });
      });
    }
  });
})(window, document);
