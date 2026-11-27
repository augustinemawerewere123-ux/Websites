/* Profit margin & markup calculator */
(function (d) {
  'use strict';
  var $ = function (id) { return d.getElementById(id); };
  var mode = 'find';
  var MODES = {
    find:   { label: 'Second', field: 'price' },
    margin: { field: 'margin' },
    markup: { field: 'markup' }
  };

  function num(id) { var v = parseFloat($(id).value); return isFinite(v) ? v : NaN; }

  function setMode(m) {
    mode = m;
    Array.prototype.forEach.call(d.querySelectorAll('.tab'), function (b) { b.setAttribute('aria-selected', String(b.dataset.mode === m)); });
    ['price', 'margin', 'markup'].forEach(function (k) { $('wrap-' + k).hidden = (MODES[m].field !== k); });
    calc();
  }

  function calc() {
    var code = $('m-cur').value, cost = num('m-cost'), units = Math.max(1, Math.floor(num('m-units')) || 1);
    var out = $('m-results'), msg = $('m-msg'), price, margin, markup, field = MODES[mode].field;
    msg.className = ''; msg.textContent = '';
    var input = num('m-' + field);
    if (!(cost >= 0) || !(input >= 0) || isNaN(cost) || isNaN(input)) { out.hidden = true; return; }
    if (mode === 'find') {
      price = input;
      if (price <= 0) { out.hidden = true; return; }
    } else if (mode === 'margin') {
      if (input >= 100) { out.hidden = true; msg.className = 'error'; msg.textContent = 'A margin of 100% or more is impossible: your price would have to be infinite. Try a number below 100.'; return; }
      price = cost / (1 - input / 100);
    } else {
      price = cost * (1 + input / 100);
    }
    var profit = price - cost;
    margin = price ? profit / price * 100 : 0;
    markup = cost ? profit / cost * 100 : NaN;
    $('r-price').textContent = BT.money(price, code);
    $('r-profit').textContent = BT.money(profit, code);
    $('r-margin').textContent = BT.num(margin, 1) + '%';
    $('r-markup').textContent = isNaN(markup) ? 'n/a' : BT.num(markup, 1) + '%';
    $('r-tot').textContent = units > 1
      ? 'For ' + BT.num(units, 0) + ' units: revenue ' + BT.money(price * units, code) + ', profit ' + BT.money(profit * units, code) + '.'
      : '';
    if (profit < 0) { msg.className = 'warn'; msg.textContent = 'Heads up: you would be selling below cost, so every sale loses money.'; }
    out.hidden = false;
  }

  function init() {
    BT.fillCurrencies($('m-cur'));
    Array.prototype.forEach.call(d.querySelectorAll('.tab'), function (b) { b.addEventListener('click', function () { setMode(b.dataset.mode); }); });
    $('m-form').addEventListener('input', calc);
    $('m-form').addEventListener('change', calc);
    $('m-form').addEventListener('submit', function (e) { e.preventDefault(); calc(); });
    $('m-cost').value = 60; $('m-price').value = 100; $('m-margin').value = 40; $('m-markup').value = 50;
    setMode('find');
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(document);
