/* minesweeper.js — 8x8 Minesweeper with 10 mines */
(function () {
  const KEY = 'gk-best-minesweeper';
  const SIZE = 8;
  const MINES = 10;

  window.GKGames = window.GKGames || {};
  window.GKGames.minesweeper = {
    title: 'Mayın Tarlası',
    create(body, api) {
      body.innerHTML = `
        <div class="scoreboard">
          <div class="score-box"><span>Kalan Mayın</span><strong id="ms-mines">${MINES}</strong></div>
          <div class="score-box"><span>Süre</span><strong id="ms-time">0 sn</strong></div>
          <div class="score-box"><span>En Hızlı</span><strong id="ms-best">—</strong></div>
        </div>
        <div class="xox-controls">
          <button type="button" class="btn-ghost" id="ms-flag-mode">🚩 Bayrak Modu: Kapalı</button>
          <button type="button" class="btn-secondary" id="ms-restart">Yeni Oyun</button>
        </div>
        <p class="xox-status" id="ms-status">Bir kare açarak başlayın.</p>
        <div class="ms-grid" id="ms-grid" role="grid" aria-label="Mayın Tarlası"></div>
        <p class="game-hint">Sol tık ile kare açın, sağ tık (veya Bayrak Modu) ile mayın işaretleyin.</p>
      `;

      const gridEl = body.querySelector('#ms-grid');
      const statusEl = body.querySelector('#ms-status');
      const flagBtn = body.querySelector('#ms-flag-mode');

      let cells = [];
      let started = false;
      let over = false;
      let flagMode = false;
      let elapsed = 0;
      let timer = null;

      function getBest() {
        return api.store.get(KEY, null);
      }

      function updateHeader() {
        const flags = cells.filter(c => c.flagged).length;
        body.querySelector('#ms-mines').textContent = String(MINES - flags);
        body.querySelector('#ms-time').textContent = `${elapsed} sn`;
        const b = getBest();
        body.querySelector('#ms-best').textContent = b !== null ? `${b} sn` : '—';
      }

      function neighbors(idx) {
        const r = Math.floor(idx / SIZE);
        const c = idx % SIZE;
        const out = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) out.push(nr * SIZE + nc);
          }
        }
        return out;
      }

      function placeMines(safeIdx) {
        const forbidden = new Set([safeIdx, ...neighbors(safeIdx)]);
        let placed = 0;
        while (placed < MINES) {
          const i = Math.floor(Math.random() * SIZE * SIZE);
          if (!forbidden.has(i) && !cells[i].mine) {
            cells[i].mine = true;
            placed++;
          }
        }
        cells.forEach((cell, i) => {
          cell.adj = neighbors(i).filter(n => cells[n].mine).length;
        });
      }

      function reveal(idx) {
        const cell = cells[idx];
        if (over || cell.open || cell.flagged) return;

        if (!started) {
          started = true;
          placeMines(idx);
          timer = setInterval(() => {
            elapsed++;
            updateHeader();
          }, 1000);
        }

        cell.open = true;
        if (cell.mine) {
          over = true;
          clearInterval(timer);
          cells.forEach(c => { if (c.mine) c.open = true; });
          statusEl.textContent = '💥 Mayına bastınız! Tekrar deneyin.';
          render();
          return;
        }

        if (cell.adj === 0) {
          neighbors(idx).forEach(n => {
            if (!cells[n].open) reveal(n);
          });
        }

        const safeLeft = cells.filter(c => !c.mine && !c.open).length;
        if (safeLeft === 0) {
          over = true;
          clearInterval(timer);
          const b = getBest();
          const isRec = b === null || elapsed < b;
          if (isRec) api.store.set(KEY, elapsed);
          api.onScore();
          statusEl.textContent = isRec ? `🏆 Tebrikler! ${elapsed} sn ile yeni rekor!` : `🎉 Kazandınız! Süre: ${elapsed} sn`;
        }
        updateHeader();
        render();
      }

      function toggleFlag(idx) {
        const cell = cells[idx];
        if (over || cell.open) return;
        cell.flagged = !cell.flagged;
        updateHeader();
        render();
      }

      function render() {
        gridEl.innerHTML = '';
        cells.forEach((cell, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ms-cell';
          if (cell.open) {
            btn.classList.add('open');
            if (cell.mine) {
              btn.classList.add('mine');
              btn.textContent = '💣';
            } else if (cell.adj > 0) {
              btn.textContent = String(cell.adj);
              btn.dataset.n = String(cell.adj);
            }
          } else if (cell.flagged) {
            btn.classList.add('flagged');
            btn.textContent = '🚩';
          }

          btn.addEventListener('click', () => {
            if (flagMode) toggleFlag(idx);
            else reveal(idx);
          });
          btn.addEventListener('contextmenu', e => {
            e.preventDefault();
            toggleFlag(idx);
          });
          gridEl.appendChild(btn);
        });
      }

      function reset() {
        clearInterval(timer);
        timer = null;
        started = false;
        over = false;
        elapsed = 0;
        cells = Array.from({ length: SIZE * SIZE }, () => ({ mine: false, open: false, flagged: false, adj: 0 }));
        statusEl.textContent = 'Bir kare açarak başlayın.';
        updateHeader();
        render();
      }

      flagBtn.addEventListener('click', () => {
        flagMode = !flagMode;
        flagBtn.classList.toggle('active', flagMode);
        flagBtn.textContent = `🚩 Bayrak Modu: ${flagMode ? 'Açık' : 'Kapalı'}`;
      });

      body.querySelector('#ms-restart').addEventListener('click', reset);
      reset();

      return {
        restart: reset,
        destroy() { clearInterval(timer); }
      };
    }
  };
})();
