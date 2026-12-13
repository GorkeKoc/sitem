/* reflex.js — Reaction time test (5 rounds) */
(function () {
  const KEY = 'gk-best-reflex', ROUNDS = 5;
  window.GKGames = window.GKGames || {};
  window.GKGames.reflex = {
    title: 'Refleks Testi',
    create(body, api) {
      body.innerHTML = `<div class="scoreboard">
          <div class="score-box"><span>Tur</span><strong id="rx-round">0/${ROUNDS}</strong></div>
          <div class="score-box"><span>Son Süre</span><strong id="rx-last">—</strong></div>
          <div class="score-box"><span>Ortalama</span><strong id="rx-avg">—</strong></div>
          <div class="score-box"><span>En İyi Ort.</span><strong id="rx-best">—</strong></div>
        </div>
        <div class="reflex-pad" id="rx-pad" tabindex="0" role="button" aria-live="assertive"></div>
        <div class="round-list" id="rx-list"></div>
        <p class="game-hint">Alana tıklayın veya Boşluk tuşuna basın. Ekran yeşile döndüğü anda tepki verin!</p>`;
      const pad = body.querySelector('#rx-pad'), $ = id => body.querySelector(id);
      let state, times, timer, startT;
      const best = () => api.store.get(KEY, null);
      const set = (cls, h, p) => { pad.className = 'reflex-pad ' + cls; pad.innerHTML = `<h3>${h}</h3><p>${p}</p>`; };
      function update() {
        $('#rx-round').textContent = times.length + '/' + ROUNDS;
        $('#rx-last').textContent = times.length ? times[times.length - 1] + ' ms' : '—';
        $('#rx-avg').textContent = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' ms' : '—';
        $('#rx-best').textContent = best() !== null ? best() + ' ms' : '—';
        $('#rx-list').innerHTML = times.map((t, i) => `<span class="tag">Tur ${i + 1}: ${t} ms</span>`).join('');
      }
      function reset() { clearTimeout(timer); times = []; state = 'idle'; set('', 'Başlamak için tıklayın', '5 tur boyunca tepki sürenizi ölçeceğiz.'); update(); }
      function arm() {
        state = 'ready'; set('ready', 'Bekleyin...', 'Yeşil olunca tıklayın.');
        timer = setTimeout(() => { state = 'go'; startT = performance.now(); set('go', 'ŞİMDİ TIKLA!', ''); }, 1000 + Math.random() * 3000);
      }
      function act() {
        if (state === 'idle' || state === 'early' || state === 'between') return arm();
        if (state === 'ready') { clearTimeout(timer); state = 'early'; set('early', 'Çok erken! ⚠️', 'Hile algılandı — yeşili beklemelisiniz. Tekrar denemek için tıklayın.'); return; }
        if (state === 'go') {
          times.push(Math.round(performance.now() - startT)); update();
          if (times.length >= ROUNDS) {
            const avg = Math.round(times.reduce((a, b) => a + b, 0) / ROUNDS), b = best(), rec = b === null || avg < b;
            if (rec) api.store.set(KEY, avg);
            state = 'done'; set('result', `Ortalama: ${avg} ms`, rec ? '🏆 Yeni rekor! Tekrar oynamak için tıklayın.' : 'Tekrar oynamak için tıklayın.'); update(); api.onScore();
          } else { state = 'between'; set('result', times[times.length - 1] + ' ms', 'Sonraki tur için tıklayın.'); }
          return;
        }
        if (state === 'done') { reset(); arm(); }
      }
      const onKey = e => { if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') { if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; e.preventDefault(); act(); } };
      pad.addEventListener('mousedown', act);
      pad.addEventListener('touchstart', e => { e.preventDefault(); act(); }, { passive: false });
      document.addEventListener('keydown', onKey);
      reset();
      return { restart: reset, destroy() { clearTimeout(timer); document.removeEventListener('keydown', onKey); } };
    }
  };
})();
