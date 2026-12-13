/* aim.js — 30-second Aim Trainer */
(function () {
  const KEY = 'gk-best-aim';
  const DURATION = 30;

  window.GKGames = window.GKGames || {};
  window.GKGames.aim = {
    title: 'Hedef Vurma (Aim)',
    create(body, api) {
      body.innerHTML = `
        <div class="scoreboard">
          <div class="score-box"><span>Skor</span><strong id="aim-score">0</strong></div>
          <div class="score-box"><span>Süre</span><strong id="aim-time">${DURATION} sn</strong></div>
          <div class="score-box"><span>İsabet</span><strong id="aim-acc">%100</strong></div>
          <div class="score-box"><span>En İyi</span><strong id="aim-best">0</strong></div>
        </div>
        <div class="aim-arena" id="aim-arena">
          <button type="button" class="btn-primary" id="aim-start">Başlat (30 sn)</button>
        </div>
        <p class="game-hint">Çıkan hedeflere mümkün olduğunca hızlı tıklayın! Iskalamak isabet oranını düşürür.</p>
      `;

      const arena = body.querySelector('#aim-arena');
      let score = 0;
      let hits = 0;
      let shots = 0;
      let timeLeft = DURATION;
      let running = false;
      let timer = null;

      function getBest() {
        return api.store.get(KEY, 0) || 0;
      }

      function updateHud() {
        body.querySelector('#aim-score').textContent = String(score);
        body.querySelector('#aim-time').textContent = `${timeLeft} sn`;
        const acc = shots ? Math.round((hits / shots) * 100) : 100;
        body.querySelector('#aim-acc').textContent = `%${acc}`;
        body.querySelector('#aim-best').textContent = String(getBest());
      }

      function spawnTarget() {
        if (!running) return;
        arena.innerHTML = '';
        const target = document.createElement('button');
        target.type = 'button';
        target.className = 'aim-target';
        target.setAttribute('aria-label', 'Hedef');

        const size = Math.max(30, 52 - Math.floor(hits / 4));
        const maxX = Math.max(20, arena.clientWidth - size - 16);
        const maxY = Math.max(20, arena.clientHeight - size - 16);
        const x = Math.floor(8 + Math.random() * maxX);
        const y = Math.floor(8 + Math.random() * maxY);

        target.style.width = `${size}px`;
        target.style.height = `${size}px`;
        target.style.left = `${x}px`;
        target.style.top = `${y}px`;

        target.addEventListener('mousedown', e => {
          e.stopPropagation();
          if (!running) return;
          hits++;
          shots++;
          score += 10;
          updateHud();
          spawnTarget();
        });

        arena.appendChild(target);
      }

      function endGame() {
        running = false;
        clearInterval(timer);
        timer = null;
        const b = getBest();
        const isRec = score > b;
        if (isRec) api.store.set(KEY, score);
        api.onScore();
        updateHud();
        arena.innerHTML = `
          <div class="aim-summary">
            <h3>${isRec ? '🏆 Yeni Rekor!' : 'Süre Doldu!'}</h3>
            <p>Skor: <strong>${score}</strong> • Vuruş: <strong>${hits}</strong></p>
            <button type="button" class="btn-primary" id="aim-retry">Tekrar Oyna</button>
          </div>
        `;
        arena.querySelector('#aim-retry').addEventListener('click', startGame);
      }

      function startGame() {
        clearInterval(timer);
        score = 0;
        hits = 0;
        shots = 0;
        timeLeft = DURATION;
        running = true;
        updateHud();
        spawnTarget();
        timer = setInterval(() => {
          timeLeft--;
          updateHud();
          if (timeLeft <= 0) endGame();
        }, 1000);
      }

      arena.addEventListener('mousedown', () => {
        if (!running) return;
        shots++;
        score = Math.max(0, score - 2);
        updateHud();
      });

      body.querySelector('#aim-start')?.addEventListener('click', startGame);
      updateHud();

      return {
        restart: startGame,
        destroy() { clearInterval(timer); }
      };
    }
  };
})();
