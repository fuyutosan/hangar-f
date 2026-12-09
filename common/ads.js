/* ササノハランドの広告の枠（2026-12-10 稼ぐ部の作戦）
   IDは /ads-config.json の1か所だけ。client が空のあいだは 何も読み込まず 枠も出さない。
   置く所は ページに <div class="ad-slot"></div> と書いた所だけ（遊ぶ画面・操作ボタンのそばには置かない）。
   自動広告は使わない（ゲームの画面に勝手に出るため）。 */
(function () {
  'use strict';
  var slots = document.querySelectorAll('.ad-slot');
  if (!slots.length || !window.fetch) return;
  fetch('/ads-config.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) {
      if (!c) return;
      var client = String(c.client || '').trim();
      var slot = String(c.slot || '').trim();
      // 形がちがうIDは使わない（打ちまちがいで 変な物を読み込まないため）
      if (!/^ca-pub-\d{10,20}$/.test(client) || !/^\d{6,20}$/.test(slot)) return;
      var s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
      document.head.appendChild(s);
      // 見えたときに中身を入れる（タブの中など display:none の所で先に入れると 幅0で読めないため）
      var fill = function (el) {
        if (el.getAttribute('data-filled')) return;
        el.setAttribute('data-filled', '1');
        var ins = document.createElement('ins');
        ins.className = 'adsbygoogle';
        ins.style.display = 'block';
        ins.setAttribute('data-ad-client', client);
        ins.setAttribute('data-ad-slot', slot);
        ins.setAttribute('data-ad-format', 'auto');
        ins.setAttribute('data-full-width-responsive', 'true');
        el.appendChild(ins);
        el.classList.add('is-on');
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
      };
      // 枠のまわりに幅があるときだけ入れる（隠れたタブの中は 幅0なので 開くまで待つ）
      var tick = function () {
        Array.prototype.forEach.call(slots, function (el) {
          if (!el.getAttribute('data-filled') && el.parentElement && el.parentElement.offsetWidth > 0) fill(el);
        });
      };
      tick();
      document.addEventListener('click', function () { setTimeout(tick, 400); }, true);
      window.addEventListener('scroll', tick, { passive: true });
    })
    .catch(function () {});
})();
