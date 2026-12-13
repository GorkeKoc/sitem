/* tictactoe.js — XOX (Tic-Tac-Toe) vs AI or 2 Players */
(function () {
  const KEY = 'gk-best-tictactoe';
  const WINS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  window.GKGames = window.GKGames || {};
  window.GKGames.tictactoe = {
    title: 'XOX (Tic-Tac-Toe)',
    create(body, api) {
      body.innerHTML = `
        <div class="scoreboard">
          <div class="score-box"><span>Sen (X)</span><strong id="xox-x">0</strong></div>
          <div class="score-box"><span>Berabere</span><strong id="xox-d">0</strong></div>
          <div class="score-box"><span>Rakip (O)</span><strong id="xox-o">0</strong></div>
          <div class="score-box"><span>Toplam Galibiyet</span><strong id="xox-best">0</strong></div>
        </div>
        <div class="xox-controls">
          <button type="button" class="btn-ghost active" data-mode="ai">🤖 Yapay Zeka</button>
          <button type="button" class="btn-ghost" data-mode="pvp">👥 2 Kişilik</button>
          <button type="button" class="btn-secondary" id="xox-new">Yeni Tur</button>
        </div>
        <p class="xox-status" id="xox-status">Sıra sende (X)</p>
        <div class="xox-board" id="xox-board" role="grid" aria-label="XOX Tahtası"></div>
        <p class="game-hint">3 sembolü yatay, dikey veya çapraz olarak yan yana getiren kazanır.</p>
      `;

      const boardEl = body.querySelector('#xox-board');
      const statusEl = body.querySelector('#xox-status');
      let board = Array(9).fill('');
      let turn = 'X';
      let over = false;
      let mode = 'ai';
      let scores = { X: 0, O: 0, D: 0 };
      let aiTimer = null;

      function getBest() {
        return api.store.get(KEY, 0) || 0;
      }

      function checkWinner(b) {
        for (const [a, c, d] of WINS) {
          if (b[a] && b[a] === b[c] && b[a] === b[d]) return { winner: b[a], line: [a, c, d] };
        }
        if (b.every(Boolean)) return { winner: 'D', line: [] };
        return null;
      }

      function pickAiMove() {
        // 1. Win if possible
        for (let i = 0; i < 9; i++) {
          if (!board[i]) {
            board[i] = 'O';
            if (checkWinner(board)?.winner === 'O') { board[i] = ''; return i; }
            board[i] = '';
          }
        }
        // 2. Block X
        for (let i = 0; i < 9; i++) {
          if (!board[i]) {
            board[i] = 'X';
            if (checkWinner(board)?.winner === 'X') { board[i] = ''; return i; }
            board[i] = '';
          }
        }
        // 3. Center, corners, then any
        const order = [4, 0, 2, 6, 8, 1, 3, 5, 7].filter(i => !board[i]);
        return order[0];
      }

      function updateScoreboard() {
        body.querySelector('#xox-x').textContent = String(scores.X);
        body.querySelector('#xox-d').textContent = String(scores.D);
        body.querySelector('#xox-o').textContent = String(scores.O);
        body.querySelector('#xox-best').textContent = String(getBest());
      }

      function render(winLine = []) {
        boardEl.innerHTML = '';
        board.forEach((val, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'xox-cell' + (val ? ' ' + val.toLowerCase() : '') + (winLine.includes(idx) ? ' win' : '');
          btn.textContent = val;
          btn.disabled = over || Boolean(val) || (mode === 'ai' && turn === 'O');
          btn.setAttribute('aria-label', `Kare ${idx + 1}: ${val || 'boş'}`);
          btn.addEventListener('click', () => playMove(idx));
          boardEl.appendChild(btn);
        });
      }

      function finish(res) {
        over = true;
        if (res.winner === 'D') {
          scores.D++;
          statusEl.textContent = '🤝 Berabere! Tekrar dene.';
        } else {
          scores[res.winner]++;
          if (res.winner === 'X') {
            api.store.set(KEY, getBest() + 1);
            api.onScore();
          }
          statusEl.textContent = res.winner === 'X' ? '🎉 X Kazandı!' : (mode === 'ai' ? '🤖 Yapay Zeka (O) Kazandı!' : '🎉 O Kazandı!');
        }
        updateScoreboard();
        render(res.line);
      }

      function playMove(idx) {
        if (over || board[idx]) return;
        board[idx] = turn;
        const res = checkWinner(board);
        if (res) return finish(res);

        turn = turn === 'X' ? 'O' : 'X';
        if (mode === 'ai' && turn === 'O') {
          statusEl.textContent = '🤖 Yapay zeka düşünüyor...';
          render();
          aiTimer = setTimeout(() => {
            const aiIdx = pickAiMove();
            if (aiIdx !== undefined) board[aiIdx] = 'O';
            const aiRes = checkWinner(board);
            if (aiRes) return finish(aiRes);
            turn = 'X';
            statusEl.textContent = 'Sıra sende (X)';
            render();
          }, 260);
        } else {
          statusEl.textContent = `Sıra: ${turn}`;
          render();
        }
      }

      function resetRound() {
        clearTimeout(aiTimer);
        board = Array(9).fill('');
        turn = 'X';
        over = false;
        statusEl.textContent = mode === 'ai' ? 'Sıra sende (X)' : 'Sıra: X';
        updateScoreboard();
        render();
      }

      body.querySelectorAll('[data-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          mode = btn.dataset.mode;
          body.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b === btn));
          scores = { X: 0, O: 0, D: 0 };
          resetRound();
        });
      });

      body.querySelector('#xox-new').addEventListener('click', resetRound);
      resetRound();

      return {
        restart: resetRound,
        destroy() { clearTimeout(aiTimer); }
      };
    }
  };
})();
