/* memory.js — Memory matrix: remember the lit cells */
(function () {
  const KEY = 'gk-best-memory';
  window.GKGames = window.GKGames || {};
  window.GKGames.memory = {
    title: 'Hafıza Matrisi',
    create(body, api) {
      body.innerHTML = `<div class="scoreboard">
          <div class="score-box"><span>Seviye</span><strong id="mm-level">1</strong></div>
          <div class="score-box"><span>Skor</span><strong id="mm-score">0</strong></div>
          <div class="score-box"><span>En İyi</span><strong id="mm-best">0</strong></div>
        </div>
        <p class="memory-status" id="mm-status" aria-live="polite"></p>
        <div class="game-area"><div class="memory-board" id="mm-board"></div></div>
        <p class="game-hint">Yanan kareleri ezberleyin, kapandıktan sonra aynı karelere tıklayın. Her seviyede bir kare daha eklenir.</p>`;
      const board = body.querySelector('#mm-board'), area = body.querySelector('.game-area'), $ = s => body.querySelector(s);
      let level, score, targets, found, accepting, timers = [];
      const later = (fn, ms) => timers.push(setTimeout(fn, ms));
      const clear = () => { timers.forEach(clearTimeout); timers = []; };
      function hud() { $('#mm-level').textContent = level; $('#mm-score').textContent = score; $('#mm-best').textContent = api.store.get(KEY, 0); }
      function round() {
        const old = area.querySelector('.game-overlay'); if (old) old.remove();
        const size = level < 3 ? 3 : level < 6 ? 4 : level < 10 ? 5 : 6;
        const count = Math.min(level + 2, size * size - 1);
        board.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
        board.innerHTML = '';
        const cells = [];
        for (let i = 0; i < size * size; i++) {
          const b = document.createElement('button'); b.className = 'memory-cell'; b.disabled = true; b.setAttribute('aria-label', 'Kare ' + (i + 1));
          b.addEventListener('click', () => pick(i, b)); board.appendChild(b); cells.push(b);
        }
        targets = new Set(); while (targets.size < count) targets.add(Math.floor(Math.random() * size * size));
        found = new Set(); accepting = false; hud();
        $('#mm-status').textContent = `Ezberleyin: ${count} kare`;
        later(() => { targets.forEach(i => cells[i].classList.add('lit')); }, 400);
        later(() => {
          targets.forEach(i => cells[i].classList.remove('lit'));
          cells.forEach(c => c.disabled = false); accepting = true; $('#mm-status').textContent = 'Şimdi doğru karelere tıklayın!';
        }, 400 + 800 + count * 60);
      }
      function pick(i, b) {
        if (!accepting || found.has(i)) return;
        if (targets.has(i)) {
          found.add(i); b.classList.add('correct'); b.disabled = true; score += 10; hud();
          if (found.size === targets.size) { accepting = false; score += level * 5; level++; hud(); $('#mm-status').textContent = '✔ Harika! Sonraki seviye...'; later(round, 900); }
        } else {
          accepting = false; b.classList.add('wrong');
          board.querySelectorAll('.memory-cell').forEach((c, idx) => { c.disabled = true; if (targets.has(idx) && !found.has(idx)) c.classList.add('missed'); });
          const best = api.store.get(KEY, 0), rec = score > best; if (rec) api.store.set(KEY, score);
          hud(); api.onScore(); $('#mm-status').textContent = 'Yanlış kare!';
          later(() => {
            const o = document.createElement('div'); o.className = 'game-overlay';
            o.innerHTML = `<h3>Oyun Bitti</h3><p>Seviye ${level} • Skor: <strong>${score}</strong>${rec ? '<br>🏆 Yeni rekor!' : ''}</p><button class="btn-primary">Tekrar Oyna</button>`;
            o.querySelector('button').addEventListener('click', start); area.appendChild(o);
          }, 900);
        }
      }
      function start() { clear(); level = 1; score = 0; round(); }
      start();
      return { restart: start, destroy: clear };
    }
  };
})();
