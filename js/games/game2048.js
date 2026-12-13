/* game2048.js — Classic 2048 with keyboard + swipe */
(function () {
  const KEY = 'gk-best-2048', N = 4;
  window.GKGames = window.GKGames || {};
  window.GKGames.g2048 = {
    title: '2048',
    create(body, api) {
      body.innerHTML = `<div class="scoreboard">
          <div class="score-box"><span>Skor</span><strong id="g-score">0</strong></div>
          <div class="score-box"><span>En Yüksek</span><strong id="g-best">0</strong></div>
        </div>
        <div class="game-area"><div class="board-2048" id="g-board" aria-label="2048 oyun tahtası"></div></div>
        <p class="game-hint">Yön tuşları / WASD ile veya ekranı kaydırarak blokları hareket ettirin. Aynı sayılar birleşir!</p>`;
      const boardEl = body.querySelector('#g-board'), area = body.querySelector('.game-area');
      let grid, score, won, over, newPos, mergedPos;
      const cells = [];
      for (let i = 0; i < N * N; i++) { const c = document.createElement('div'); c.className = 'cell-2048'; boardEl.appendChild(c); cells.push(c); }
      function addTile() {
        const empty = []; grid.forEach((r, y) => r.forEach((v, x) => { if (!v) empty.push([y, x]); }));
        if (!empty.length) return;
        const [y, x] = empty[Math.floor(Math.random() * empty.length)];
        grid[y][x] = Math.random() < 0.9 ? 2 : 4; newPos.add(y * N + x);
      }
      function render() {
        grid.flat().forEach((v, i) => {
          const c = cells[i]; c.textContent = v || ''; c.className = 'cell-2048';
          if (v) { c.dataset.v = v; if (v > 2048) c.classList.add('big'); } else delete c.dataset.v;
          void c.offsetWidth;
          if (newPos.has(i)) c.classList.add('new'); if (mergedPos.has(i)) c.classList.add('merged');
        });
        body.querySelector('#g-score').textContent = score;
        const best = api.store.get(KEY, 0); if (score > best) { api.store.set(KEY, score); api.onScore(); }
        body.querySelector('#g-best').textContent = Math.max(best, score);
      }
      // Slide a single row to the left; returns [newRow, gained, mergedIdx]
      function slide(row) {
        const a = row.filter(v => v), out = [], m = []; let gain = 0;
        for (let i = 0; i < a.length; i++) {
          if (a[i] === a[i + 1]) { out.push(a[i] * 2); gain += a[i] * 2; m.push(out.length - 1); i++; } else out.push(a[i]);
        }
        while (out.length < N) out.push(0);
        return [out, gain, m];
      }
      function move(dir) {
        if (over) return;
        newPos = new Set(); mergedPos = new Set();
        let moved = false;
        for (let k = 0; k < N; k++) {
          // Build line in movement order
          const idx = [];
          for (let j = 0; j < N; j++) {
            if (dir === 'left') idx.push([k, j]); else if (dir === 'right') idx.push([k, N - 1 - j]);
            else if (dir === 'up') idx.push([j, k]); else idx.push([N - 1 - j, k]);
          }
          const line = idx.map(([y, x]) => grid[y][x]);
          const [res, gain, m] = slide(line);
          score += gain;
          idx.forEach(([y, x], j) => { if (grid[y][x] !== res[j]) moved = true; grid[y][x] = res[j]; });
          m.forEach(j => mergedPos.add(idx[j][0] * N + idx[j][1]));
        }
        if (!moved) return;
        addTile(); render();
        if (!won && grid.flat().includes(2048)) { won = true; overlay('2048\'e ulaştın! 🎉', 'Tebrikler! Devam edip daha yüksek skor yapabilirsin.', true); return; }
        if (!canMove()) { over = true; overlay('Hamle kalmadı', 'Skorun: ' + score, false); }
      }
      function canMove() {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const v = grid[y][x]; if (!v) return true;
          if (x < N - 1 && grid[y][x + 1] === v) return true; if (y < N - 1 && grid[y + 1][x] === v) return true;
        }
        return false;
      }
      function overlay(h, p, cont) {
        const o = document.createElement('div'); o.className = 'game-overlay';
        o.innerHTML = `<h3>${h}</h3><p>${p}</p><div class="game-actions">${cont ? '<button class="btn-secondary" data-c>Devam Et</button>' : ''}<button class="btn-primary" data-r>Yeniden Başlat</button></div>`;
        o.querySelector('[data-r]').addEventListener('click', start);
        const c = o.querySelector('[data-c]'); if (c) c.addEventListener('click', () => o.remove());
        area.appendChild(o);
      }
      function start() {
        const o = area.querySelector('.game-overlay'); if (o) o.remove();
        grid = Array.from({ length: N }, () => Array(N).fill(0)); score = 0; won = false; over = false;
        newPos = new Set(); mergedPos = new Set(); addTile(); addTile(); render();
      }
      const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
      const onKey = e => {
        if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
        if (map[e.key]) { e.preventDefault(); if (!area.querySelector('.game-overlay')) move(map[e.key]); }
        else if (e.code === 'Space') e.preventDefault();
      };
      let sx = 0, sy = 0;
      const ts = e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
      const te = e => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 25 || area.querySelector('.game-overlay')) return;
        move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      };
      document.addEventListener('keydown', onKey);
      boardEl.addEventListener('touchstart', ts, { passive: true });
      boardEl.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
      boardEl.addEventListener('touchend', te);
      start();
      return { restart: start, destroy() { document.removeEventListener('keydown', onKey); } };
    }
  };
})();
