/* extras.js — accordions, animated background, engagement (quiz, facts, achievements) */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('a11y-reduce-motion');
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();

  /* ---------- Animated background ---------- */
  function initBackground() {
    const fx = document.createElement('div');
    fx.className = 'bg-fx'; fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = '<div class="grid-lines"></div><div class="aurora a1"></div><div class="aurora a2"></div><div class="aurora a3"></div>' +
      '<span class="shape s1"></span><span class="shape s2"></span><span class="shape s3"></span><span class="shape s4"></span><span class="shape s5"></span>' +
      '<span class="star st1"></span><span class="star st2"></span><span class="star st3"></span>';
    document.body.prepend(fx);

    const glow = document.createElement('div');
    glow.className = 'cursor-glow'; glow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);
    let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy, raf = null;
    const loop = () => {
      gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12;
      glow.style.transform = `translate(${gx}px, ${gy}px)`;
      raf = (Math.abs(tx - gx) > 0.5 || Math.abs(ty - gy) > 0.5) ? requestAnimationFrame(loop) : null;
    };
    window.addEventListener('mousemove', e => { tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(loop); }, { passive: true });

    // Parallax for shapes on scroll
    const shapes = $$('.shape', fx);
    window.addEventListener('scroll', () => {
      if (reduced()) return;
      const y = scrollY;
      shapes.forEach((s, i) => { s.style.translate = `0 ${-y * (0.04 + i * 0.03)}px`; });
    }, { passive: true });

    // Click ripple
    document.addEventListener('pointerdown', e => {
      if (reduced() || e.pointerType === 'touch') return;
      const r = document.createElement('span'); r.className = 'click-ring';
      r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
      document.body.appendChild(r); setTimeout(() => r.remove(), 650);
    });
  }

  /* ---------- Scroll progress + back to top ---------- */
  function initScrollUI() {
    const bar = document.createElement('div'); bar.className = 'scroll-progress'; bar.setAttribute('aria-hidden', 'true');
    const top = document.createElement('button'); top.className = 'to-top'; top.setAttribute('aria-label', 'Yukarı çık');
    top.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.append(bar, top);
    top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }));
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? scrollY / max : 0;
      bar.style.transform = `scaleX(${p})`;
      top.classList.toggle('show', scrollY > 500);
      if (p > 0.97 && max > 300) Ach.unlock('explorer-' + page.replace('.html', ''), true);
    };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Accordion ---------- */
  const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  let accCounter = 0;
  function initAccordions() {
    $$('.accordion').forEach(acc => {
      const single = acc.hasAttribute('data-single');
      const items = $$('.acc-item', acc);
      items.forEach(item => {
        const btn = $('.acc-trigger', item), panel = $('.acc-panel', item);
        if (!$('.acc-chev', btn)) btn.insertAdjacentHTML('beforeend', `<span class="acc-chev">${CHEV}</span>`);
        const id = 'acc-' + (++accCounter);
        btn.id = id + '-btn'; panel.id = id + '-panel';
        btn.setAttribute('aria-controls', panel.id); panel.setAttribute('role', 'region'); panel.setAttribute('aria-labelledby', btn.id);
        const set = o => { item.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); };
        set(item.classList.contains('open'));
        btn.addEventListener('click', () => {
          const o = !item.classList.contains('open');
          if (single && o) items.forEach(it => { if (it !== item) { it.classList.remove('open'); $('.acc-trigger', it).setAttribute('aria-expanded', false); } });
          set(o);
          if (o) Ach.countAccordion(id);
        });
        btn.addEventListener('keydown', e => {
          const i = items.indexOf(item);
          let n = null;
          if (e.key === 'ArrowDown') n = items[(i + 1) % items.length];
          else if (e.key === 'ArrowUp') n = items[(i - 1 + items.length) % items.length];
          else if (e.key === 'Home') n = items[0];
          else if (e.key === 'End') n = items[items.length - 1];
          if (n) { e.preventDefault(); $('.acc-trigger', n).focus(); }
        });
      });
      // Toolbar: expand / collapse all
      const tb = acc.previousElementSibling;
      if (tb && tb.classList.contains('acc-toolbar')) {
        $('[data-acc=open]', tb)?.addEventListener('click', () => items.forEach(it => { it.classList.add('open'); $('.acc-trigger', it).setAttribute('aria-expanded', true); }));
        $('[data-acc=close]', tb)?.addEventListener('click', () => items.forEach(it => { it.classList.remove('open'); $('.acc-trigger', it).setAttribute('aria-expanded', false); }));
      }
    });
  }

  /* ---------- Hero typing effect ---------- */
  function initTyped() {
    const el = $('.typed-line .typed'); if (!el) return;
    const words = (el.dataset.words || '').split('|').filter(Boolean);
    if (!words.length) return;
    if (reduced()) { el.textContent = words[0]; return; }
    let wi = 0, ci = 0, del = false;
    (function tick() {
      const w = words[wi];
      el.textContent = w.slice(0, ci);
      if (!del && ci < w.length) { ci++; setTimeout(tick, 70); }
      else if (!del) { del = true; setTimeout(tick, 1600); }
      else if (ci > 0) { ci--; setTimeout(tick, 35); }
      else { del = false; wi = (wi + 1) % words.length; setTimeout(tick, 300); }
    })();
  }

  /* ---------- 3D tilt cards ---------- */
  function initTilt() {
    if (window.matchMedia('(hover: none)').matches) return;
    $$('.quick-card, .skill-card, .project-card, .game-card, .info-card, .grid-4 > .card').forEach(c => {
      c.classList.add('tilt');
      c.addEventListener('mousemove', e => {
        if (reduced()) return;
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.classList.add('tilting');
        c.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-4px)`;
      });
      c.addEventListener('mouseleave', () => { c.classList.remove('tilting'); c.style.transform = ''; });
    });
  }

  /* ---------- Animated counters ---------- */
  function initCounters() {
    const els = $$('.stat strong');
    if (!els.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(en => en.forEach(x => {
      if (!x.isIntersecting) return; io.unobserve(x.target);
      const el = x.target, m = el.textContent.match(/^(\d+)(.*)$/); if (!m || reduced()) return;
      const end = +m[1], suf = m[2]; let t0 = null;
      const step = t => { t0 = t0 || t; const p = Math.min(1, (t - t0) / 1200); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf; if (p < 1) requestAnimationFrame(step); };
      el.textContent = '0' + suf; requestAnimationFrame(step);
    }), { threshold: 0.5 });
    els.forEach(e => io.observe(e));
  }

  /* ---------- Did you know? ---------- */
  const FACTS = [
    ['💾', 'İlk bilgisayar "bug"ı 1947\'de Harvard Mark II\'nin içinde bulunan gerçek bir güveydi.'],
    ['🌐', 'İlk web sitesi 1991\'de Tim Berners-Lee tarafından CERN\'de yayınlandı ve hâlâ erişilebilir.'],
    ['🐍', 'Python adını yılandan değil, İngiliz komedi grubu Monty Python\'dan alır.'],
    ['⚡', 'JavaScript ilk sürümü yalnızca 10 günde yazıldı (Brendan Eich, 1995).'],
    ['🔐', '"123456" yıllardır dünyada en sık kullanılan zayıf şifreler listesinin başında yer alıyor.'],
    ['📧', 'İlk e-posta 1971\'de Ray Tomlinson tarafından gönderildi; @ işaretini de o seçti.'],
    ['🎮', 'Yılan oyunu, 1997\'de Nokia telefonlarla milyonlarca kişiye ulaştı.'],
    ['🧠', 'İnsan beyni yaklaşık 20 watt enerjiyle çalışır; bir ampulden bile az!'],
    ['☁️', '"Bulut" aslında okyanus tabanındaki fiber kablolar ve devasa veri merkezleridir.'],
    ['🖱️', 'Bilgisayar faresi 1960\'larda Douglas Engelbart tarafından ahşaptan yapıldı.'],
    ['🔢', '2048 oyunu 2014\'te 19 yaşındaki Gabriele Cirulli tarafından bir hafta sonunda yazıldı.'],
    ['📱', 'Bugünkü bir akıllı telefon, Apollo 11\'i Ay\'a götüren bilgisayardan milyonlarca kat güçlüdür.']
  ];
  function initFacts() {
    const card = $('#fact-card'); if (!card) return;
    const em = $('.fact-emoji', card), tx = $('.fact-text', card), cnt = $('.fact-count', card);
    const seen = new Set(store.get('gk-facts-seen', []));
    let i = Math.floor(Math.random() * FACTS.length);
    const show = () => {
      tx.classList.add('swap');
      setTimeout(() => {
        em.textContent = FACTS[i][0]; tx.textContent = FACTS[i][1]; tx.classList.remove('swap');
        seen.add(i); store.set('gk-facts-seen', [...seen]);
        cnt.textContent = `${seen.size} / ${FACTS.length} bilgi keşfedildi`;
        if (seen.size >= 5) Ach.unlock('curious');
        if (seen.size === FACTS.length) Ach.unlock('encyclopedia');
      }, 250);
    };
    show();
    $('[data-fact=next]', card).addEventListener('click', () => { i = (i + 1) % FACTS.length; show(); });
    $('[data-fact=rand]', card).addEventListener('click', () => { let n; do { n = Math.floor(Math.random() * FACTS.length); } while (n === i && FACTS.length > 1); i = n; show(); });
  }

  /* ---------- Mini quiz ---------- */
  const QUIZ = [
    { q: 'HTML\'in açılımı nedir?', o: ['HyperText Markup Language', 'High Tech Modern Language', 'Home Tool Markup Language', 'Hyperlink Text Machine Language'], a: 0 },
    { q: 'Hangisi bir CSS özelliği değildir?', o: ['display', 'margin', 'onclick', 'opacity'], a: 2 },
    { q: 'Web sayfalarını sunucudan tarayıcıya taşıyan protokol hangisidir?', o: ['FTP', 'HTTP', 'SMTP', 'SSH'], a: 1 },
    { q: 'Alan adlarını IP adreslerine çeviren sistem hangisidir?', o: ['DHCP', 'VPN', 'DNS', 'NAT'], a: 2 },
    { q: 'Hangisi ilişkisel veritabanı sorgulama dilidir?', o: ['SQL', 'CSS', 'XML', 'JSON'], a: 0 },
    { q: 'JavaScript\'te "===" ne kontrol eder?', o: ['Sadece değer', 'Değer ve tür', 'Sadece tür', 'Atama yapar'], a: 1 },
    { q: '1 bayt kaç bittir?', o: ['4', '16', '8', '10'], a: 2 },
    { q: 'Hangisi bir sürüm kontrol sistemidir?', o: ['Figma', 'Git', 'Chrome', 'Linux'], a: 1 }
  ];
  function initQuiz() {
    const box = $('#quiz'); if (!box) return;
    let order, idx, score;
    const best = () => store.get('gk-quiz-best', 0);
    function start() {
      order = QUIZ.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 5); idx = 0; score = 0; render();
    }
    function render() {
      if (idx >= order.length) return finish();
      const item = QUIZ[order[idx]];
      box.innerHTML = `<div class="quiz-bar"><i style="width:${(idx / order.length) * 100}%"></i></div>
        <p class="quiz-q">${idx + 1}. ${item.q}</p>
        <div class="quiz-opts">${item.o.map((o, i) => `<button class="quiz-opt" data-i="${i}">${o}</button>`).join('')}</div>
        <div class="quiz-meta"><span>Skor: <strong style="color:var(--accent-blue)">${score}</strong> / ${order.length}</span><span>En iyi: ${best()} / 5</span></div>`;
      $$('.quiz-opt', box).forEach(b => b.addEventListener('click', () => {
        const ok = +b.dataset.i === item.a;
        $$('.quiz-opt', box).forEach(x => { x.disabled = true; if (+x.dataset.i === item.a) x.classList.add('right'); });
        if (!ok) b.classList.add('wrong'); else score++;
        setTimeout(() => { idx++; render(); }, 900);
      }));
    }
    function finish() {
      if (score > best()) store.set('gk-quiz-best', score);
      Ach.unlock('quiz');
      if (score === order.length) { Ach.unlock('quiz-perfect'); confetti(); }
      const msg = score === 5 ? 'Mükemmel! Tam bir bilişimcisin. 🏆' : score >= 3 ? 'Güzel iş! Biraz daha pratikle tam puan senin. 💪' : 'Fena değil, tekrar dene! 🚀';
      box.innerHTML = `<div class="quiz-bar"><i style="width:100%"></i></div>
        <div style="text-align:center;padding:1rem 0">
          <p style="font-size:3rem;font-family:var(--font-display);font-weight:800" class="gradient-text">${score} / ${order.length}</p>
          <p class="quiz-q" style="margin:0.4rem 0 1.25rem">${msg}</p>
          <button class="btn-primary" data-quiz="again">Tekrar Oyna</button>
        </div>`;
      $('[data-quiz=again]', box).addEventListener('click', start);
    }
    start();
  }

  /* ---------- Confetti ---------- */
  function confetti(n = 70) {
    if (reduced()) return;
    const colors = ['#38BDF8', '#818CF8', '#34D399', '#FBBF24', '#F87171', '#F0F4FF'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('span'); p.className = 'confetti-piece';
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', (Math.random() - 0.5) * 300 + 'px');
      p.style.setProperty('--rot', Math.random() * 900 + 'deg');
      p.style.animationDuration = 2 + Math.random() * 2 + 's';
      p.style.animationDelay = Math.random() * 0.4 + 's';
      document.body.appendChild(p); setTimeout(() => p.remove(), 4600);
    }
  }
  window.GKConfetti = confetti;

  /* ---------- Achievements ---------- */
  const ACH_LIST = [
    { id: 'hello', em: '👋', t: 'Hoş geldin!', d: 'Siteyi ilk kez ziyaret et' },
    { id: 'tourist', em: '🧭', t: 'Gezgin', d: 'Tüm 5 sayfayı ziyaret et' },
    { id: 'reader', em: '📖', t: 'Meraklı Okur', d: '5 farklı akordiyon başlığını aç' },
    { id: 'deep', em: '🔎', t: 'Detaycı', d: '12 farklı akordiyon başlığını aç' },
    { id: 'explorer', em: '🏁', t: 'Sonuna Kadar', d: '3 farklı sayfanın en altına in' },
    { id: 'curious', em: '💡', t: 'Bilgi Avcısı', d: '5 "Biliyor muydunuz?" bilgisi keşfet' },
    { id: 'encyclopedia', em: '📚', t: 'Ansiklopedi', d: 'Tüm bilgileri keşfet' },
    { id: 'quiz', em: '🧩', t: 'Quiz Zamanı', d: 'Mini quizi bitir' },
    { id: 'quiz-perfect', em: '🏆', t: 'Kusursuz', d: 'Quizden tam puan al' },
    { id: 'gamer', em: '🎮', t: 'Oyuncu', d: 'Bir mini oyun başlat' },
    { id: 'all-games', em: '🕹️', t: 'Oyun Ustası', d: '5 oyunun hepsini dene' },
    { id: 'contact', em: '📇', t: 'Bağlantı Kuruldu', d: 'Bir iletişim bilgisini kopyala' },
    { id: 'secret', em: '🥚', t: 'Gizli Hazine', d: 'Gizli kodu bul (↑↑↓↓←→←→BA)' }
  ];
  const Ach = (function () {
    const st = store.get('gk-ach', { got: [], pages: [], acc: [], bottoms: [], games: [] });
    ['got', 'pages', 'acc', 'bottoms', 'games'].forEach(k => { if (!Array.isArray(st[k])) st[k] = []; });
    const save = () => store.set('gk-ach', st);
    let widget, queue = [], showing = false;
    function pop(a) {
      queue.push(a); if (showing) return;
      const next = () => {
        const it = queue.shift(); if (!it) { showing = false; return; }
        showing = true;
        const el = document.createElement('div'); el.className = 'ach-pop'; el.setAttribute('role', 'status');
        el.innerHTML = `<span class="em">${it.em}</span><span><small>Başarım açıldı</small><strong>${it.t}</strong></span>`;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => { el.classList.remove('show'); setTimeout(() => { el.remove(); next(); }, 500); }, 2600);
      };
      next();
    }
    function render() {
      if (!widget) return;
      const n = st.got.length, total = ACH_LIST.length;
      $('.ach-badge', widget).textContent = n;
      $('.ach-count', widget).textContent = `${n} / ${total}`;
      $('.ach-progress i', widget).style.width = (n / total * 100) + '%';
      $('.ach-list', widget).innerHTML = ACH_LIST.map(a => `<div class="ach-row ${st.got.includes(a.id) ? 'got' : ''}"><span class="em">${a.em}</span><div><strong>${a.t}</strong><span>${a.d}</span></div></div>`).join('');
    }
    function unlock(id, isBottom) {
      if (isBottom) {
        if (!st.bottoms.includes(id)) { st.bottoms.push(id); save(); }
        if (st.bottoms.length >= 3) unlock('explorer');
        return;
      }
      if (st.got.includes(id) || !ACH_LIST.some(a => a.id === id)) return;
      st.got.push(id); save(); render();
      pop(ACH_LIST.find(a => a.id === id));
      if (id !== 'hello' && st.got.length > 0 && st.got.length % 4 === 0) confetti(40);
      if (st.got.length === ACH_LIST.length) setTimeout(() => confetti(140), 600);
    }
    return {
      init() {
        widget = document.createElement('div'); widget.className = 'ach-widget';
        widget.innerHTML = `<button class="ach-toggle" aria-label="Başarımlar" aria-expanded="false">🏆<span class="ach-badge">0</span></button>
          <div class="ach-panel" role="dialog" aria-label="Başarımlar">
            <h3>Başarımlar <small class="ach-count"></small></h3>
            <div class="ach-progress"><i></i></div>
            <div class="ach-list"></div>
          </div>`;
        document.body.appendChild(widget);
        const t = $('.ach-toggle', widget);
        t.addEventListener('click', e => { e.stopPropagation(); const o = widget.classList.toggle('open'); t.setAttribute('aria-expanded', o); });
        document.addEventListener('click', e => { if (!widget.contains(e.target)) { widget.classList.remove('open'); t.setAttribute('aria-expanded', false); } });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') widget.classList.remove('open'); });
        render();
        setTimeout(() => {
          unlock('hello');
          if (!st.pages.includes(page)) { st.pages.push(page); save(); }
          const all = ['index.html', 'hakkimda.html', 'projeler.html', 'oyunlar.html', 'iletisim.html'];
          if (all.every(p => st.pages.includes(p))) unlock('tourist');
        }, 900);
      },
      unlock,
      countAccordion(id) {
        const key = page + '#' + id;
        if (!st.acc.includes(key)) { st.acc.push(key); save(); }
        if (st.acc.length >= 5) unlock('reader');
        if (st.acc.length >= 12) unlock('deep');
      },
      game(id) {
        unlock('gamer');
        if (!st.games.includes(id)) { st.games.push(id); save(); }
        if (st.games.length >= 5) unlock('all-games');
      }
    };
  })();
  window.GKAch = Ach;

  function initHooks() {
    $$('[data-play]').forEach(b => b.addEventListener('click', () => Ach.game(b.dataset.play)));
    $$('.copy-btn').forEach(b => b.addEventListener('click', () => Ach.unlock('contact')));
    // Konami code
    const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let pos = 0;
    document.addEventListener('keydown', e => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      pos = k === code[pos] ? pos + 1 : (k === code[0] ? 1 : 0);
      if (pos === code.length) { pos = 0; Ach.unlock('secret'); confetti(160); window.GKToast && window.GKToast('🥚 Gizli kodu buldun! Tebrikler.'); }
    });
    // Tab title nudge when the visitor leaves
    const orig = document.title;
    document.addEventListener('visibilitychange', () => { document.title = document.hidden ? '👀 Geri dön, seni bekliyorum!' : orig; });
  }

  /* ---------- Time-based greeting ---------- */
  function initGreeting() {
    const el = $('#greet'); if (!el) return;
    const h = new Date().getHours();
    const g = h < 6 ? '🌙 İyi geceler' : h < 12 ? '☀️ Günaydın' : h < 18 ? '🌤️ İyi günler' : '🌆 İyi akşamlar';
    const visits = store.get('gk-visits', 0) + 1; store.set('gk-visits', visits);
    el.textContent = visits > 1 ? `${g}, tekrar hoş geldin! (${visits}. ziyaretin)` : `${g}, hoş geldin!`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    initBackground();
    initScrollUI();
    Ach.init();
    initAccordions();
    initTyped();
    initTilt();
    initCounters();
    initFacts();
    initQuiz();
    initHooks();
    initGreeting();
  });
})();
