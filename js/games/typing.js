/* typing.js — WPM typing test with 30s / 60s modes */
(function () {
  const KEY = 'gk-best-wpm';
  const POOL = [
    'yazılım geliştirme süreci analiz tasarım kodlama test ve bakım aşamalarından oluşur her aşama projenin başarısı için kritik öneme sahiptir',
    'html sayfanın iskeletini css görünümünü javascript ise etkileşimi sağlar modern web uygulamaları bu üç teknolojinin uyumuyla çalışır',
    'veritabanı yönetim sistemleri verileri tablolar halinde saklar sql sorguları ile kayıt ekleme güncelleme silme ve listeleme işlemleri yapılır',
    'bilgisayar ağları istemci ve sunucu arasında veri paketlerini taşır ip adresi dns ve http protokolleri internetin temel yapı taşlarıdır',
    'python okunabilir sözdizimi sayesinde yeni başlayanlar için idealdir veri bilimi otomasyon ve yapay zeka projelerinde sıkça kullanılır',
    'kullanıcı deneyimi tasarımı insanların ürünü kolay ve keyifli kullanmasını hedefler iyi bir arayüz sade tutarlı ve erişilebilir olmalıdır',
    'siber güvenlik güçlü parolalar şifreleme ve düzenli güncellemelerle başlar sistemleri korumak her bilişim uzmanının sorumluluğudur',
    'algoritma bir problemi çözmek için izlenen adımlar dizisidir verimli algoritmalar daha az bellek ve işlem süresi kullanır',
    'bulut bilişim sunucu depolama ve yazılım hizmetlerini internet üzerinden sunar ölçeklenebilirlik ve esneklik en büyük avantajlarıdır',
    'sürüm kontrol sistemleri kod değişikliklerini kayıt altına alır git sayesinde ekipler aynı proje üzerinde güvenle birlikte çalışabilir'
  ];
  window.GKGames = window.GKGames || {};
  window.GKGames.typing = {
    title: 'WPM Testi',
    create(body, api) {
      body.innerHTML = `<div class="typing-modes" role="group" aria-label="Süre seçimi">
          <button class="btn-ghost active" data-t="30">30 saniye</button><button class="btn-ghost" data-t="60">60 saniye</button>
        </div>
        <div class="scoreboard">
          <div class="score-box"><span>Süre</span><strong id="ty-time">30</strong></div>
          <div class="score-box"><span>WPM</span><strong id="ty-wpm">0</strong></div>
          <div class="score-box"><span>Doğruluk</span><strong id="ty-acc">100%</strong></div>
          <div class="score-box"><span>En İyi WPM</span><strong id="ty-best">0</strong></div>
        </div>
        <div class="game-area"><div class="typing-text" id="ty-text"><div class="typing-words" id="ty-words"></div></div></div>
        <input class="typing-input" id="ty-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Yazma alanı" placeholder="Yazmaya başladığınızda süre başlar...">
        <p class="game-hint">Her kelimeden sonra boşluk tuşuna basın. Doğru kelimeler yeşil, yanlışlar kırmızı görünür.</p>`;
      const $ = s => body.querySelector(s), input = $('#ty-input'), wordsEl = $('#ty-words'), area = $('.game-area');
      let duration = 30, words, idx, correct, wrong, correctChars, typedChars, left, timer, running, finished;
      function build() {
        const order = POOL.slice().sort(() => Math.random() - 0.5);
        words = order.join(' ').split(' ');
        wordsEl.innerHTML = words.map((w, i) => `<span class="word" data-i="${i}">${w}</span>`).join('');
      }
      const wpm = () => { const el = duration - left; return el > 0 ? Math.round((correctChars / 5) / (el / 60)) : 0; };
      const acc = () => typedChars ? Math.round(((typedChars - wrongChars()) / typedChars) * 100) : 100;
      let wrongCharCount = 0; const wrongChars = () => wrongCharCount;
      function hud() {
        $('#ty-time').textContent = left; $('#ty-wpm').textContent = wpm(); $('#ty-acc').textContent = acc() + '%'; $('#ty-best').textContent = api.store.get(KEY, 0);
      }
      function mark() {
        wordsEl.querySelectorAll('.word.current').forEach(w => w.classList.remove('current', 'typo'));
        const cur = wordsEl.children[idx]; if (!cur) return;
        cur.classList.add('current');
        // keep current line visible by scrolling words container
        const top = cur.offsetTop; wordsEl.style.transform = `translateY(${-Math.max(0, top - 8)}px)`;
      }
      function reset() {
        clearInterval(timer);
        const o = area.querySelector('.game-overlay'); if (o) o.remove();
        idx = 0; correct = 0; wrong = 0; correctChars = 0; typedChars = 0; wrongCharCount = 0; left = duration; running = false; finished = false;
        input.disabled = false; input.value = ''; wordsEl.style.transform = ''; build(); mark(); hud();
      }
      function finish() {
        clearInterval(timer); running = false; finished = true; input.disabled = true;
        const w = Math.round((correctChars / 5) / (duration / 60)), a = acc(), best = api.store.get(KEY, 0), rec = w > best;
        if (rec) api.store.set(KEY, w); $('#ty-wpm').textContent = w; hud(); api.onScore();
        const o = document.createElement('div'); o.className = 'game-overlay';
        o.innerHTML = `<h3>Süre Doldu!</h3><p><strong style="font-size:2rem;color:var(--accent-blue)">${w} WPM</strong></p><p>Doğruluk: %${a} • Doğru kelime: ${correct} • Yanlış: ${wrong}${rec ? '<br>🏆 Yeni rekor!' : ''}</p><button class="btn-primary">Tekrar Dene</button>`;
        o.querySelector('button').addEventListener('click', () => { reset(); input.focus(); }); area.appendChild(o);
      }
      function startTimer() {
        running = true;
        timer = setInterval(() => { left--; hud(); if (left <= 0) finish(); }, 1000);
      }
      input.addEventListener('keydown', e => {
        if (finished) return;
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          const typed = input.value.trim(); if (!typed) return;
          const target = words[idx], el = wordsEl.children[idx];
          typedChars += typed.length + 1;
          if (typed === target) { correct++; correctChars += target.length + 1; el.classList.add('correct'); }
          else {
            wrong++; el.classList.add('incorrect');
            let diff = Math.abs(typed.length - target.length);
            for (let i = 0; i < Math.min(typed.length, target.length); i++) if (typed[i] !== target[i]) diff++;
            wrongCharCount += Math.min(diff, typed.length + 1);
          }
          idx++; input.value = ''; mark(); hud();
        }
      });
      input.addEventListener('input', () => {
        if (finished) return;
        if (!running && input.value.trim()) startTimer();
        const cur = wordsEl.children[idx]; if (cur) cur.classList.toggle('typo', !words[idx].startsWith(input.value.trim()));
      });
      body.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
        body.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('active', x === b));
        duration = +b.dataset.t; reset(); input.focus();
      }));
      reset(); setTimeout(() => input.focus({ preventScroll: true }), 300);
      return { restart() { reset(); input.focus(); }, destroy() { clearInterval(timer); } };
    }
  };
})();
