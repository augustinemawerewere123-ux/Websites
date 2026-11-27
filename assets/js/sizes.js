/* Social media size guide: filter + search + copy. Cards are pre-rendered in the HTML. */
(function (d) {
  'use strict';
  function init() {
    var cards = Array.prototype.slice.call(d.querySelectorAll('.size-card')), chips = d.querySelectorAll('.chip'), search = d.getElementById('s-search'), empty = d.getElementById('s-empty'), plat = 'all';
    function apply() {
      var q = search.value.trim().toLowerCase(), n = 0;
      cards.forEach(function (c) {
        var ok = (plat === 'all' || c.dataset.platform === plat) && (!q || c.textContent.toLowerCase().indexOf(q) > -1);
        c.hidden = !ok; if (ok) n++;
      });
      empty.hidden = n > 0;
    }
    Array.prototype.forEach.call(chips, function (ch) {
      ch.addEventListener('click', function () {
        plat = ch.dataset.platform;
        Array.prototype.forEach.call(chips, function (o) { o.setAttribute('aria-pressed', String(o === ch)); });
        apply();
      });
    });
    search.addEventListener('input', apply);
    d.addEventListener('click', function (e) {
      var b = e.target.closest('.copy-size'); if (!b) return;
      BT.copy(b.dataset.size);
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(document);
