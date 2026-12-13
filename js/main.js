/* main.js — shared: navbar, transitions, particles, a11y, chatbot, game hub */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  window.GKStore = store;

  /* ---------- Accessibility (apply early) ---------- */
  const A11Y_KEY = 'gk-a11y';
  const a11yState = store.get(A11Y_KEY, { scale: 1, modes: [] });
  const root = document.documentElement;
  function applyA11y() {
    root.style.setProperty('--font-scale', a11yState.scale);
    ['high-contrast', 'reduce-motion', 'reading-mode', 'highlight-links'].forEach(m =>
      root.classList.toggle('a11y-' + m, a11yState.modes.includes(m)));
    $$('.a11y-controls [data-mode]').forEach(b => b.setAttribute('aria-pressed', a11yState.modes.includes(b.dataset.mode)));
    const lbl = $('#a11y-scale'); if (lbl) lbl.textContent = Math.round(a11yState.scale * 100) + '%';
  }
  window.a11y = {
    textSize(dir) {
      if (dir === 'increase') a11yState.scale = Math.min(1.5, +(a11yState.scale + 0.1).toFixed(2));
      else if (dir === 'decrease') a11yState.scale = Math.max(0.8, +(a11yState.scale - 0.1).toFixed(2));
      else a11yState.scale = 1;
      store.set(A11Y_KEY, a11yState); applyA11y();
    },
    toggle(mode) {
      const i = a11yState.modes.indexOf(mode);
      i > -1 ? a11yState.modes.splice(i, 1) : a11yState.modes.push(mode);
      store.set(A11Y_KEY, a11yState); applyA11y();
      if (mode === 'reduce-motion') Particles.refresh();
    },
    reset() { a11yState.scale = 1; a11yState.modes = []; store.set(A11Y_KEY, a11yState); applyA11y(); Particles.refresh(); }
  };
  applyA11y();

  /* ---------- Particle network ---------- */
  const Particles = (function () {
    let canvas, ctx, pts = [], raf = null, w = 0, h = 0, dpr = 1;
    const mouse = { x: -9999, y: -9999 };
    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('a11y-reduce-motion');
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(90, Math.floor((w * h) / 16000));
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: Math.random() * 1.6 + 0.8
      }));
    }
    function frame() {
      ctx.clearRect(0, 0, w, h);
      const maxD = 130;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const dxm = p.x - mouse.x, dym = p.y - mouse.y, dm = Math.hypot(dxm, dym);
        if (dm < 140 && dm > 0) { p.x += (dxm / dm) * 0.6; p.y += (dym / dm) * 0.6; }
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = '#38BDF8'; ctx.fill();
        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j], d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < maxD) {
            ctx.strokeStyle = 'rgba(129,140,248,' + (1 - d / maxD) * 0.8 + ')';
            ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && !reduced()) frame(); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = null; if (ctx) ctx.clearRect(0, 0, w, h); }
    return {
      init() {
        canvas = document.createElement('canvas'); canvas.id = 'particle-canvas'; canvas.setAttribute('aria-hidden', 'true');
        document.body.prepend(canvas); ctx = canvas.getContext('2d');
        resize(); start();
        window.addEventListener('resize', resize);
        window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
        document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
      },
      refresh() { if (!canvas) return; reduced() ? stop() : start(); }
    };
  })();

  /* ---------- Widgets markup ---------- */
  const ICON_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  function injectWidgets() {
    const a = document.createElement('div');
    a.id = 'accessibility-widget'; a.className = 'a11y-widget';
    a.innerHTML = `<button class="a11y-toggle" aria-label="Erişilebilirlik Menüsü" aria-expanded="false" aria-controls="a11y-panel">${ICON_EYE}</button>
      <div class="a11y-panel" id="a11y-panel" role="dialog" aria-label="Erişilebilirlik ayarları">
        <h3>Erişilebilirlik <small>Yazı: <span id="a11y-scale">100%</span></small></h3>
        <div class="a11y-controls">
          <button onclick="a11y.textSize('increase')" aria-label="Yazıyı büyüt">A+</button>
          <button onclick="a11y.textSize('normal')" aria-label="Normal yazı boyutu">A</button>
          <button onclick="a11y.textSize('decrease')" aria-label="Yazıyı küçült">A-</button>
          <button class="wide" data-mode="high-contrast" onclick="a11y.toggle('high-contrast')">Yüksek Kontrast</button>
          <button class="wide" data-mode="reduce-motion" onclick="a11y.toggle('reduce-motion')">Animasyonları Durdur</button>
          <button class="wide" data-mode="reading-mode" onclick="a11y.toggle('reading-mode')">Okunabilirlik Modu</button>
          <button class="wide" data-mode="highlight-links" onclick="a11y.toggle('highlight-links')">Bağlantıları Vurgula</button>
          <button class="wide a11y-reset" onclick="a11y.reset()">Sıfırla</button>
        </div>
      </div>`;
    const c = document.createElement('div');
    c.id = 'chatbot'; c.className = 'chatbot-widget';
    c.innerHTML = `<button class="chatbot-toggle" aria-label="Asistanı Aç/Kapat" aria-expanded="false" aria-controls="chatbot-panel">${ICON_CHAT}</button>
      <div class="chatbot-panel" id="chatbot-panel" role="dialog" aria-label="GK Asistan">
        <div class="chatbot-header">
          <span class="bot-id"><span class="bot-avatar">GK</span><span>GK Asistan<span class="bot-status">● Çevrimiçi</span></span></span>
          <button class="chatbot-close" aria-label="Asistanı kapat">×</button>
        </div>
        <div class="chatbot-messages" id="chatbot-messages" aria-live="polite"></div>
        <div class="quick-buttons" id="quick-buttons">
          <button>Görkem kimdir?</button><button>Mini Oyunları Aç</button><button>İletişim Bilgileri</button><button>Projeler</button>
        </div>
        <div class="chatbot-input">
          <input type="text" placeholder="Mesajınızı yazın..." id="chatbot-input" aria-label="Mesajınız">
          <button id="chatbot-send">Gönder</button>
        </div>
      </div>`;
    document.body.append(a, c);
    applyA11y();
    const at = $('.a11y-toggle', a);
    at.addEventListener('click', () => { const o = a.classList.toggle('open'); at.setAttribute('aria-expanded', o); });
    document.addEventListener('click', e => { if (!a.contains(e.target)) { a.classList.remove('open'); at.setAttribute('aria-expanded', false); } });
    initChatbot(c);
  }

  /* ---------- Chatbot ---------- */
  const responses = {
    'kimdir|görkem|hakkında|kim': { text: 'Görkem Koçer, Zonguldak Devrek Uygulamalı Bilimler Yüksekokulu\'nda Bilişim Sistemleri ve Teknolojileri 1. sınıf öğrencisi. Web teknolojileri ve yazılım geliştirme alanında kendini geliştiriyor.', link: null },
    'iletişim|telefon|mail|eposta': { text: 'İletişim bilgileri: 📞 05074251016 | ✉️ gorkemkocer07@gmail.com', link: 'iletisim.html' },
    'oyun|oyna|game|eğlence': { text: 'Oyunlar sayfasında 8 farklı mini oyun sizi bekliyor: Refleks, Hafıza, 2048, WPM, Yılan, XOX, Mayın Tarlası ve Hedef Vurma!', link: 'oyunlar.html' },
    'proje|yetenek|beceri|skill': { text: 'Projeler & Yetenekler sayfasında teknik yetkinlikleri ve çalışmaları inceleyebilirsiniz.', link: 'projeler.html' },
    'ana|başlangıç|anasayfa': { text: 'Ana sayfaya yönlendiriliyorsunuz.', link: 'index.html' },
    'hakkımda|eğitim|okul|üniversite': { text: 'Hakkımda sayfasında Görkem\'in eğitim geçmişi, vizyonu ve ilgi alanlarını bulabilirsiniz.', link: 'hakkimda.html' }
  };
  const linkNames = { 'index.html': 'Ana Sayfa', 'hakkimda.html': 'Hakkımda', 'projeler.html': 'Projeler', 'oyunlar.html': 'Oyunlar', 'iletisim.html': 'İletişim' };
  function findResponse(msg) {
    const m = msg.toLocaleLowerCase('tr-TR');
    if (/^(merhaba|selam|hey|günaydın|iyi akşamlar)/.test(m)) return { text: 'Merhaba! 👋 Size nasıl yardımcı olabilirim? Görkem hakkında bilgi, projeler, oyunlar veya iletişim bilgileri sorabilirsiniz.', link: null };
    if (/teşekkür|sağ ol|sağol/.test(m)) return { text: 'Rica ederim! Başka bir sorunuz olursa buradayım. 😊', link: null };
    // Order matters: more specific intents first
    const order = ['iletişim|telefon|mail|eposta', 'oyun|oyna|game|eğlence', 'proje|yetenek|beceri|skill', 'hakkımda|eğitim|okul|üniversite', 'kimdir|görkem|hakkında|kim', 'ana|başlangıç|anasayfa'];
    for (const k of order) if (new RegExp(k).test(m)) return responses[k];
    return { text: 'Bunu tam anlayamadım. 🤔 "Görkem kimdir?", "projeler", "oyunlar" veya "iletişim" gibi konularda yardımcı olabilirim.', link: null };
  }
  function initChatbot(w) {
    const box = $('#chatbot-messages', w), input = $('#chatbot-input', w), toggle = $('.chatbot-toggle', w);
    const setOpen = o => { w.classList.toggle('open', o); toggle.setAttribute('aria-expanded', o); if (o) setTimeout(() => input.focus(), 200); };
    toggle.addEventListener('click', () => setOpen(!w.classList.contains('open')));
    $('.chatbot-close', w).addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
    function add(text, who, link) {
      const d = document.createElement('div'); d.className = 'chat-msg ' + who;
      const p = document.createElement('div'); p.textContent = text; d.appendChild(p);
      if (link) { const a = document.createElement('a'); a.href = link; a.className = 'chat-link'; a.textContent = '→ ' + (linkNames[link] || 'Sayfaya Git'); bindTransition(a); d.appendChild(a); }
      box.appendChild(d); box.scrollTop = box.scrollHeight;
    }
    function send(text) {
      text = text.trim(); if (!text) return;
      add(text, 'user'); input.value = '';
      const t = document.createElement('div'); t.className = 'chat-msg bot'; t.innerHTML = '<span class="chat-typing"><i></i><i></i><i></i></span>';
      box.appendChild(t); box.scrollTop = box.scrollHeight;
      setTimeout(() => { t.remove(); const r = findResponse(text); add(r.text, 'bot', r.link); }, 550);
    }
    add('Merhaba! Ben GK Asistan. 👋 Size siteyi tanıtabilir, doğru sayfaya yönlendirebilirim.', 'bot');
    $('#chatbot-send', w).addEventListener('click', () => send(input.value));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') send(input.value); });
    $$('#quick-buttons button', w).forEach(b => b.addEventListener('click', () => send(b.textContent)));
  }

  /* ---------- Page transitions ---------- */
  function bindTransition(link) {
    if (link.hostname !== location.hostname || link.target === '_blank' || link.dataset.bound) return;
    const href = link.getAttribute('href') || '';
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
    link.dataset.bound = '1';
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      document.body.classList.add('page-exit');
      setTimeout(() => { window.location = link.href; }, 300);
    });
  }
  window.addEventListener('pageshow', e => { if (e.persisted) document.body.classList.remove('page-exit'); });

  /* ---------- Navbar ---------- */
  function initNavbar() {
    const header = $('.site-header'), links = $('.nav-links'), burger = $('.hamburger');
    const page = location.pathname.split('/').pop() || 'index.html';
    const navIcons = {
      'index.html': '<svg class="nav-link-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
      'hakkimda.html': '<svg class="nav-link-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
      'projeler.html': '<svg class="nav-link-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
      'oyunlar.html': '<svg class="nav-link-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15" cy="11" r="1"/><circle cx="18" cy="13" r="1"/></svg>',
      'iletisim.html': '<svg class="nav-link-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/></svg>'
    };
    $$('.nav-links a').forEach(a => {
      const href = a.getAttribute('href');
      if (navIcons[href] && !a.querySelector('.nav-link-ico')) {
        a.insertAdjacentHTML('afterbegin', navIcons[href]);
      }
      if (href === page) { a.classList.add('active'); a.setAttribute('aria-current', 'page'); }
    });
    if (burger && links) {
      links.id = links.id || 'nav-menu';
      burger.setAttribute('aria-controls', links.id); burger.setAttribute('aria-expanded', 'false');
      burger.addEventListener('click', e => {
        e.stopPropagation();
        const o = links.classList.toggle('open');
        burger.setAttribute('aria-expanded', o); burger.setAttribute('aria-label', o ? 'Menüyü kapat' : 'Menüyü aç');
        burger.textContent = o ? '×' : '≡';
      });
      document.addEventListener('click', e => { if (!links.contains(e.target)) { links.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); burger.textContent = '≡'; } });
    }
    const onScroll = () => header && header.classList.toggle('scrolled', window.scrollY > 10);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Reveal + card glow ---------- */
  function initReveal() {
    const els = $$('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('visible')); return; }
    const io = new IntersectionObserver(en => en.forEach(x => { if (x.isIntersecting) { x.target.classList.add('visible'); io.unobserve(x.target); } }), { threshold: 0.12 });
    els.forEach(e => io.observe(e));
    $$('.quick-card').forEach(c => c.addEventListener('mousemove', e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }));
  }

  /* ---------- Toast + clipboard ---------- */
  function toast(msg) {
    let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
  }
  window.GKToast = toast;
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (er) { ok = false; } ta.remove(); return ok;
    }
  }
  function initCopy() {
    $$('.copy-btn').forEach(b => b.addEventListener('click', async () => {
      const ok = await copyText(b.dataset.copy);
      if (ok) { b.classList.add('copied'); setTimeout(() => b.classList.remove('copied'), 1800); } else toast('Kopyalanamadı, lütfen elle seçin.');
    }));
  }

  /* ---------- Contact form (AJAX via FormSubmit) ---------- */
  function initForm() {
    const form = $('#contact-form'); if (!form) return;
    const alertBox = $('#form-alert'), btn = $('button[type=submit]', form);
    const showAlert = (type, msg) => {
      alertBox.className = 'form-alert show ' + type;
      alertBox.innerHTML = (type === 'success'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>') + '<span></span>';
      alertBox.querySelector('span').textContent = msg;
    };
    if (new URLSearchParams(location.search).get('success') === 'true') showAlert('success', 'Mesajınız başarıyla gönderildi! En kısa sürede dönüş yapacağım.');
    const validators = {
      name: v => v.trim().length >= 2 || 'Lütfen adınızı ve soyadınızı girin.',
      email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Geçerli bir e-posta adresi girin.',
      subject: v => v.trim().length >= 3 || 'Lütfen bir konu belirtin.',
      message: v => v.trim().length >= 10 || 'Mesajınız en az 10 karakter olmalı.'
    };
    const check = el => {
      const r = validators[el.name](el.value), err = $('#err-' + el.name);
      const ok = r === true; el.classList.toggle('invalid', !ok); el.setAttribute('aria-invalid', !ok); if (err) err.textContent = ok ? '' : r; return ok;
    };
    Object.keys(validators).forEach(n => { const el = form.elements[n]; el.addEventListener('blur', () => check(el)); el.addEventListener('input', () => el.classList.contains('invalid') && check(el)); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const allOk = Object.keys(validators).map(n => check(form.elements[n])).every(Boolean);
      if (!allOk) { showAlert('error', 'Lütfen işaretli alanları kontrol edin.'); return; }
      if (form.elements._honey && form.elements._honey.value) return;
      btn.disabled = true; btn.classList.add('loading'); $('.btn-label', btn).textContent = 'Gönderiliyor...';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
          signal: controller.signal
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.ok) { showAlert('success', 'Mesajınız başarıyla gönderildi! En kısa sürede dönüş yapacağım.'); form.reset(); }
        else throw new Error(json.error || 'Sunucu hatası');
      } catch (err) {
        const msg = err.name === 'AbortError'
          ? 'Sunucu yanıt vermedi (zaman aşımı). Lütfen tekrar deneyin.'
          : (err.message || 'Mesaj gönderilemedi. Lütfen daha sonra tekrar deneyin.');
        showAlert('error', msg);
      } finally { clearTimeout(timeoutId); btn.disabled = false; btn.classList.remove('loading'); $('.btn-label', btn).textContent = 'Gönder'; }
    });
  }

  /* ---------- Game hub (oyunlar.html) ---------- */
  window.GKGames = window.GKGames || {};
  function initGameHub() {
    const container = $('#game-container'); if (!container) return;
    let active = null;
    let currentLbGame = 'reflex';

    const KEY_TO_GAME = {
      'gk-best-reflex': 'reflex',
      'gk-best-memory': 'memory',
      'gk-best-2048': 'g2048',
      'gk-best-wpm': 'typing',
      'gk-best-snake': 'snake',
      'gk-best-tictactoe': 'tictactoe',
      'gk-best-minesweeper': 'minesweeper',
      'gk-best-aim': 'aim'
    };

    async function submitScore(game, score) {
      if (!game || !window.GKAuth || !window.GKAuth.getToken()) return;
      try {
        const { ok, data } = await window.GKAuth.apiFetch('/api/scores', {
          method: 'POST',
          body: JSON.stringify({ game, score })
        });
        if (ok && data.isNewRecord && game === currentLbGame) {
          loadLeaderboard(currentLbGame);
        } else if (ok && game === currentLbGame) {
          loadLeaderboard(currentLbGame);
        }
      } catch { /* ignore */ }
    }

    const gameStore = {
      get: (k, d) => store.get(k, d),
      set: (k, v) => {
        store.set(k, v);
        if (KEY_TO_GAME[k]) submitScore(KEY_TO_GAME[k], v);
      }
    };

    function updateLbNotice() {
      const notice = $('#lb-auth-notice');
      if (!notice) return;
      const loggedIn = Boolean(window.GKAuth && window.GKAuth.getToken());
      notice.hidden = loggedIn;
    }

    async function loadLeaderboard(game) {
      currentLbGame = game;
      const tbody = $('#lb-tbody');
      if (!tbody) return;
      $$('#lb-tabs [data-lb-game]').forEach(b => b.classList.toggle('active', b.dataset.lbGame === game));

      try {
        const res = await fetch('/api/leaderboard?game=' + encodeURIComponent(game));
        const data = await res.json();
        tbody.innerHTML = '';
        if (!res.ok || !data.entries || data.entries.length === 0) {
          const tr = document.createElement('tr');
          const td = document.createElement('td');
          td.colSpan = 4;
          td.style.textAlign = 'center';
          td.style.color = 'var(--text-secondary)';
          td.style.padding = '1.5rem';
          td.textContent = 'Bu oyunda henüz kayıtlı skor yok. İlk rekoru sen kır!';
          tr.appendChild(td);
          tbody.appendChild(tr);
          return;
        }

        const me = window.GKAuth ? window.GKAuth.getUser() : null;
        const unit = data.rule ? data.rule.unit : '';
        data.entries.forEach((entry, idx) => {
          const tr = document.createElement('tr');
          if (me && entry.username === me.username) tr.className = 'lb-me';

          const tdRank = document.createElement('td');
          tdRank.textContent = idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : `${idx + 1}.`;

          const tdUser = document.createElement('td');
          const strong = document.createElement('strong');
          strong.textContent = entry.fullName || entry.username;
          const sub = document.createElement('span');
          sub.className = 'user-meta-sub';
          sub.textContent = '@' + entry.username;
          tdUser.appendChild(strong);
          tdUser.appendChild(sub);

          const tdScore = document.createElement('td');
          tdScore.style.fontWeight = '700';
          tdScore.style.color = 'var(--accent-blue)';
          tdScore.textContent = `${entry.score} ${unit}`;

          const tdDate = document.createElement('td');
          tdDate.style.color = 'var(--text-secondary)';
          tdDate.textContent = entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString('tr-TR') : '—';

          tr.appendChild(tdRank);
          tr.appendChild(tdUser);
          tr.appendChild(tdScore);
          tr.appendChild(tdDate);
          tbody.appendChild(tr);
        });
      } catch {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-secondary);padding:1.5rem">Liderlik tablosu yüklenemedi.</td></tr>';
      }
    }

    const refreshBest = () => $$('[data-best]').forEach(el => { const v = store.get(el.dataset.best, null); el.textContent = v === null ? '—' : el.dataset.fmt ? el.dataset.fmt.replace('{v}', v) : v; });
    function close() {
      if (active && active.destroy) active.destroy();
      active = null; container.innerHTML = ''; $$('.game-card').forEach(c => c.classList.remove('selected')); refreshBest();
    }
    function open(id) {
      const g = window.GKGames[id]; if (!g) return;
      close();
      $$('.game-card').forEach(c => c.classList.toggle('selected', c.dataset.game === id));
      container.innerHTML = `<div class="card game-shell" role="region" aria-label="${g.title}">
        <div class="game-shell-header"><h2>${g.title}</h2><div class="game-actions">
          <button class="btn-ghost" data-act="restart">↻ Yeniden Başlat</button><button class="btn-ghost" data-act="close" aria-label="Oyunu kapat">✕ Kapat</button>
        </div></div><div class="game-body"></div></div>`;
      const body = $('.game-body', container);
      active = g.create(body, { store: gameStore, toast, onScore: refreshBest });
      $('[data-act=restart]', container).addEventListener('click', () => active.restart());
      $('[data-act=close]', container).addEventListener('click', close);
      loadLeaderboard(id);
      container.scrollIntoView({ behavior: root.classList.contains('a11y-reduce-motion') ? 'auto' : 'smooth', block: 'start' });
    }
    $$('.game-card [data-play]').forEach(b => b.addEventListener('click', () => open(b.dataset.play)));
    $$('#lb-tabs [data-lb-game]').forEach(b => b.addEventListener('click', () => loadLeaderboard(b.dataset.lbGame)));
    $('#lb-login-btn')?.addEventListener('click', () => window.GKAuth && window.GKAuth.openModal('login'));
    $('#lb-refresh-btn')?.addEventListener('click', () => loadLeaderboard(currentLbGame));
    window.addEventListener('gk-auth-change', () => {
      updateLbNotice();
      loadLeaderboard(currentLbGame);
    });

    refreshBest();
    updateLbNotice();
    loadLeaderboard(currentLbGame);
    const q = new URLSearchParams(location.search).get('oyun'); if (q) setTimeout(() => open(q), 200);
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('page-loaded');
    Particles.init();
    initNavbar();
    injectWidgets();
    $$('a[href]').forEach(bindTransition);
    initReveal(); initCopy(); initForm(); initGameHub();
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
  });
})();
