/* snake.js — Canvas snake, rAF loop with speed-up on each food */
(function () {
  const KEY = 'gk-best-snake', G = 20;
  window.GKGames = window.GKGames || {};
  window.GKGames.snake = {
    title: 'Yılan Oyunu',
    create(body, api) {
      body.innerHTML = `<div class="scoreboard">
          <div class="score-box"><span>Puan</span><strong id="sn-score">0</strong></div>
          <div class="score-box"><span>Hız</span><strong id="sn-speed">1</strong></div>
          <div class="score-box"><span>En Yüksek</span><strong id="sn-best">0</strong></div>
        </div>
        <div class="snake-wrap game-area"><canvas class="snake-canvas" id="sn-canvas" width="480" height="480" aria-label="Yılan oyunu alanı"></canvas></div>
        <div class="dpad" aria-label="Yön kontrolleri">
          <button class="up" data-d="up" aria-label="Yukarı">▲</button><button class="left" data-d="left" aria-label="Sol">◀</button>
          <button class="down" data-d="down" aria-label="Aşağı">▼</button><button class="right" data-d="right" aria-label="Sağ">▶</button>
        </div>
        <p class="game-hint">WASD veya yön tuşlarıyla yönlendirin. Boşluk: duraklat/devam. Her yemde hız artar!</p>`;
      const canvas = body.querySelector('#sn-canvas'), ctx = canvas.getContext('2d'), area = body.querySelector('.game-area');
      const S = canvas.width / G, $ = s => body.querySelector(s);
      const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      let snake, dir, queue, food, score, interval, acc, last, raf, state;
      function placeFood() {
        do { food = [Math.floor(Math.random() * G), Math.floor(Math.random() * G)]; } while (snake.some(s => s[0] === food[0] && s[1] === food[1]));
      }
      function hud() { $('#sn-score').textContent = score; $('#sn-speed').textContent = Math.round((150 - interval) / 8) + 1; $('#sn-best').textContent = api.store.get(KEY, 0); }
      function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        for (let i = 1; i < G; i++) { ctx.beginPath(); ctx.moveTo(i * S, 0); ctx.lineTo(i * S, canvas.height); ctx.moveTo(0, i * S); ctx.lineTo(canvas.width, i * S); ctx.stroke(); }
        ctx.fillStyle = '#F472B6'; ctx.shadowColor = '#F472B6'; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(food[0] * S + S / 2, food[1] * S + S / 2, S / 2.6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        snake.forEach((p, i) => {
          const t = i / snake.length;
          ctx.fillStyle = i === 0 ? '#38BDF8' : `rgba(${Math.round(56 + 73 * t)},${Math.round(189 - 49 * t)},${Math.round(248)},${1 - t * 0.5})`;
          const pad = i === 0 ? 1 : 2;
          if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(p[0] * S + pad, p[1] * S + pad, S - pad * 2, S - pad * 2, 5); ctx.fill(); }
          else ctx.fillRect(p[0] * S + pad, p[1] * S + pad, S - pad * 2, S - pad * 2);
        });
      }
      function step() {
        if (queue.length) dir = queue.shift();
        const d = DIRS[dir], head = [snake[0][0] + d[0], snake[0][1] + d[1]];
        const ate = head[0] === food[0] && head[1] === food[1];
        const body_ = ate ? snake : snake.slice(0, -1);
        if (head[0] < 0 || head[1] < 0 || head[0] >= G || head[1] >= G || body_.some(s => s[0] === head[0] && s[1] === head[1])) return gameOver();
        snake.unshift(head);
        if (ate) { score += 10; interval = Math.max(55, interval - 4); placeFood(); hud(); } else snake.pop();
      }
      function loop(t) {
        raf = requestAnimationFrame(loop);
        if (state !== 'run') { last = t; return; }
        acc += t - (last || t); last = t;
        while (acc >= interval && state === 'run') { acc -= interval; step(); }
        draw();
      }
      function overlay(h, p, btn, fn) {
        const old = area.querySelector('.game-overlay'); if (old) old.remove();
        const o = document.createElement('div'); o.className = 'game-overlay';
        o.innerHTML = `<h3>${h}</h3><p>${p}</p><button class="btn-primary">${btn}</button>`;
        o.querySelector('button').addEventListener('click', fn); area.appendChild(o);
      }
      function gameOver() {
        state = 'over';
        const best = api.store.get(KEY, 0), rec = score > best; if (rec) api.store.set(KEY, score);
        hud(); api.onScore(); draw();
        overlay('Oyun Bitti', `Puanın: <strong>${score}</strong>${rec ? '<br>🏆 Yeni rekor!' : ''}`, 'Yeniden Başlat', reset);
      }
      function play() { const o = area.querySelector('.game-overlay'); if (o) o.remove(); state = 'run'; }
      function reset() {
        snake = [[10, 10], [9, 10], [8, 10]]; dir = 'right'; queue = []; score = 0; interval = 150; acc = 0; last = 0;
        placeFood(); hud(); draw(); state = 'idle';
        overlay('Yılan Oyunu', 'Hazır mısın? Bir tuşa bas veya butona tıkla.', 'Başla', play);
      }
      function turn(nd) {
        const cur = queue.length ? queue[queue.length - 1] : dir, a = DIRS[cur], b = DIRS[nd];
        if (a[0] + b[0] === 0 && a[1] + b[1] === 0) return; if (cur === nd) return;
        if (queue.length < 3) queue.push(nd);
      }
      const keyMap = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
      const onKey = e => {
        if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
        if (keyMap[e.key]) { e.preventDefault(); if (state === 'idle') play(); if (state === 'run') turn(keyMap[e.key]); }
        else if (e.code === 'Space') {
          e.preventDefault();
          if (state === 'run') { state = 'pause'; overlay('Duraklatıldı', 'Devam etmek için Boşluk tuşuna basın.', 'Devam Et', play); }
          else if (state === 'pause' || state === 'idle') play();
          else if (state === 'over') reset();
        }
      };
      document.addEventListener('keydown', onKey);
      body.querySelectorAll('.dpad button').forEach(b => b.addEventListener('click', () => { if (state === 'idle') play(); if (state === 'run') turn(b.dataset.d); }));
      let sx, sy;
      canvas.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
      canvas.addEventListener('touchend', e => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; if (state === 'idle') play();
        turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      });
      reset(); raf = requestAnimationFrame(loop);
      return { restart: reset, destroy() { cancelAnimationFrame(raf); document.removeEventListener('keydown', onKey); } };
    }
  };
})();
