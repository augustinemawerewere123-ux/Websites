/* Business name generator: keyword + word-list recipes, all offline. */
(function (d) {
  'use strict';
  var $ = function (id) { return d.getElementById(id); };
  var FAV_KEY = 'bt_name_favs';

  var W = {
    modern: {
      pre: ['Bright', 'Prime', 'True', 'Pure', 'Nova', 'Clear', 'Urban', 'Bold', 'Next', 'Core', 'Fresh', 'Zen', 'Peak', 'Alto', 'Oak', 'North', 'Lumen', 'Verde', 'Atlas', 'Haven'],
      suf: ['Studio', 'Co', 'House', 'Works', 'Collective', 'Space', 'Point', 'Lane', 'Labs', 'Nest', 'Loft', 'Field'],
      end: ['ora', 'ova', 'ly', 'ia', 'o', 'a', 'ium']
    },
    playful: {
      pre: ['Happy', 'Zippy', 'Poppy', 'Jolly', 'Funky', 'Lucky', 'Sunny', 'Wiggle', 'Bouncy', 'Cheeky', 'Giga', 'Mighty', 'Snappy', 'Doodle', 'Bubbly', 'Zesty', 'Turbo', 'Wonder'],
      suf: ['Pop', 'Buzz', 'Box', 'Bee', 'Hive', 'Party', 'Patch', 'Joy', 'Zoom', 'Crew', 'Bop', 'Doodle'],
      end: ['ie', 'oo', 'zy', 'ster', 'ly', 'o', 'ito']
    },
    classic: {
      pre: ['Heritage', 'Royal', 'Golden', 'Crown', 'Harbor', 'Summit', 'Maple', 'Cedar', 'Sterling', 'Pioneer', 'Evergreen', 'Anchor', 'Beacon', 'Oakwood', 'Ironwood', 'Redwood'],
      suf: ['& Co', '& Sons', 'Company', 'Traders', 'Collective', 'Brothers', 'Partners', 'Supply Co', 'Emporium', 'Associates', 'Guild'],
      end: []
    },
    techy: {
      pre: ['Smart', 'Quick', 'Cloud', 'Byte', 'Pixel', 'Hyper', 'Data', 'Cyber', 'Logic', 'Swift', 'Sync', 'Flow', 'Spark', 'Nimble', 'Pulse', 'Vector', 'Quantum'],
      suf: ['Hub', 'Lab', 'Stack', 'Flow', 'Base', 'Cloud', 'Logic', 'Works', 'Forge', 'Grid', 'Bit', 'Wave', 'Link'],
      end: ['ify', 'ly', 'io', 'ix', 'ex', 'ster', 'ora']
    }
  };

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function stem(w) { // "bakery" -> "baker": a friendlier base for invented endings
    var s = w.replace(/(ing|ies|y|s|e)$/i, '');
    return s.length >= 3 ? s : w;
  }
  function letters(s) { return s.replace(/[^A-Za-z0-9]/g, ''); }

  // parts are joined with glue; short/odd suffixes ("Co", "& Sons") always get a space
  function generate(keywords, style, short, count) {
    var styles = style === 'any' ? Object.keys(W) : [style], out = [], seen = {};
    var kwKeys = keywords.map(function (k) { return k.toLowerCase(); });
    function add(parts, spaced) {
      var glue = spaced ? ' ' : '';
      var name = parts.filter(Boolean).map(function (p) { return p.replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); }); }).join(glue);
      var key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key.length < 3 || seen[key] || kwKeys.indexOf(key) > -1) return;
      if (letters(name).length > (short ? 10 : 22)) return;
      seen[key] = 1; out.push(name);
    }
    function needsSpace(w) { return /^&|\s/.test(w) || w.length <= 2; }
    var tries = 0;
    while (out.length < count && tries++ < 1200) {
      var st = W[pick(styles)], k = pick(keywords), k2 = keywords.length > 1 ? pick(keywords) : '', r = Math.random();
      var spaced = (st === W.classic || st === W.modern) && Math.random() < 0.6;
      if (r < 0.22) { var s1 = pick(st.suf); add([k, s1], spaced || needsSpace(s1)); }
      else if (r < 0.44) add([pick(st.pre), k], spaced);
      else if (r < 0.6 && st.end.length) add([stem(k) + pick(st.end)], false);
      else if (r < 0.72 && k2 && k2 !== k) add([k, k2], spaced);
      else if (r < 0.84) { // alliteration where possible
        var m = st.pre.filter(function (p) { return p.charAt(0).toLowerCase() === k.charAt(0).toLowerCase(); });
        add([m.length ? pick(m) : pick(st.pre), k], spaced);
      }
      else if (r < 0.92 && k2 && k2 !== k) add([stem(k), k2], false);
      else if (st === W.classic) add(['The', k, pick(['Company', 'Trading Co', 'Collective', 'House'])], true);
      else { var s2 = pick(st.suf); add([k, s2], spaced || needsSpace(s2)); }
    }
    return out;
  }

  function favs() { return BT.store.get(FAV_KEY) || []; }
  function saveFavs(a) { BT.store.set(FAV_KEY, a); }

  function card(name, isFav) {
    var c = d.createElement('div'); c.className = 'name-card';
    var slug = name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
    c.innerHTML = '<strong></strong><div class="acts">' +
      '<button type="button" class="btn btn--ghost btn--small star" aria-pressed="' + isFav + '">' + (isFav ? '★ Saved' : '☆ Save') + '</button>' +
      '<button type="button" class="btn btn--ghost btn--small copy">Copy</button>' +
      '<a class="btn btn--ghost btn--small" target="_blank" rel="noopener noreferrer" href="https://lookup.icann.org/en/lookup?name=' + encodeURIComponent(slug + '.com') + '">Check .com</a></div>';
    c.querySelector('strong').textContent = name;
    return c;
  }

  function renderFavs() {
    var f = favs(), box = $('fav-list');
    box.innerHTML = '';
    $('fav-box').hidden = f.length === 0;
    f.forEach(function (n) { box.appendChild(card(n, true)); });
  }

  function run() {
    var raw = $('n-keys').value.split(/[,\n]+/).map(function (s) { return s.replace(/[^A-Za-z0-9 ]/g, '').trim(); }).filter(Boolean).slice(0, 4);
    var msg = $('n-msg'); msg.className = ''; msg.textContent = '';
    if (!raw.length) { msg.className = 'error'; msg.textContent = 'Type at least one keyword first, for example: coffee, bakery, fitness.'; return; }
    // keep each keyword as one word (use the longest word of multi-word entries)
    var keys = raw.map(function (s) { return s.split(/\s+/).sort(function (a, b) { return b.length - a.length; })[0].toLowerCase(); });
    var names = generate(keys, $('n-style').value, $('n-short').checked, 24);
    var grid = $('n-results'), fv = favs();
    grid.innerHTML = '';
    names.forEach(function (n) { grid.appendChild(card(n, fv.indexOf(n) > -1)); });
    $('n-count').textContent = names.length + ' ideas for you. Press the button again for a fresh batch.';
    $('n-more').hidden = false;
  }

  function init() {
    $('n-form').addEventListener('submit', function (e) { e.preventDefault(); run(); });
    $('n-more').addEventListener('click', run);
    d.addEventListener('click', function (e) {
      var card_ = e.target.closest('.name-card'); if (!card_) return;
      var name = card_.querySelector('strong').textContent;
      if (e.target.closest('.copy')) { BT.copy(name); return; }
      if (e.target.closest('.star')) {
        var f = favs(), i = f.indexOf(name);
        if (i > -1) f.splice(i, 1); else f.push(name);
        saveFavs(f); renderFavs();
        Array.prototype.forEach.call(d.querySelectorAll('#n-results .name-card'), function (c) {
          var nm = c.querySelector('strong').textContent, on = f.indexOf(nm) > -1, b = c.querySelector('.star');
          b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '★ Saved' : '☆ Save';
        });
      }
    });
    $('fav-clear').addEventListener('click', function () { saveFavs([]); renderFavs(); run_refreshStars(); });
    function run_refreshStars() {
      Array.prototype.forEach.call(d.querySelectorAll('#n-results .star'), function (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = '☆ Save'; });
    }
    renderFavs();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(document);
