/* auth.js — Login, registration, navbar role menu, and online heartbeat */
(function () {
  'use strict';

  const TOKEN_KEY = 'gk-auth-token';
  const HEARTBEAT_MS = 10000;
  let currentUser = null;
  let pendingCount = 0;
  let heartbeatTimer = null;

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* ignore */ }
  }

  function currentPageName() {
    const file = window.location.pathname.split('/').pop();
    return file || 'index.html';
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(url, Object.assign({}, options, { headers }));
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    return { ok: res.ok, status: res.status, data };
  }

  function renderNavbarAuth() {
    const navLinks = document.querySelector('.nav-links');
    if (!navLinks) return;

    navLinks.querySelectorAll('.js-auth-nav-item').forEach(el => el.remove());

    if (!currentUser) {
      const li = document.createElement('li');
      li.className = 'js-auth-nav-item nav-auth-item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-auth-btn';
      btn.textContent = 'Giriş Yap';
      btn.addEventListener('click', () => openModal('login'));
      li.appendChild(btn);
      navLinks.appendChild(li);
      return;
    }

    // Extra menu item ONLY for admin
    if (currentUser.role === 'admin') {
      const adminLi = document.createElement('li');
      adminLi.className = 'js-auth-nav-item';
      const adminLink = document.createElement('a');
      adminLink.href = 'admin.html';
      adminLink.className = 'nav-admin-link';
      if (currentPageName() === 'admin.html') {
        adminLink.classList.add('active');
      }
      adminLink.textContent = '🛡️ Admin Panel ';

      const badge = document.createElement('span');
      badge.className = 'nav-pending-badge';
      badge.textContent = String(pendingCount);
      badge.hidden = pendingCount <= 0;
      adminLink.appendChild(badge);

      adminLi.appendChild(adminLink);
      navLinks.appendChild(adminLi);
    }

    // Minimal user pill + logout button (no extra menu for normal users)
    const userLi = document.createElement('li');
    userLi.className = 'js-auth-nav-item nav-auth-item';

    const pill = document.createElement('span');
    pill.className = 'nav-user-pill';
    pill.textContent = `👤 ${currentUser.username}`;

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'nav-auth-btn nav-logout-btn';
    logoutBtn.textContent = 'Çıkış';
    logoutBtn.addEventListener('click', logout);

    userLi.appendChild(pill);
    userLi.appendChild(logoutBtn);
    navLinks.appendChild(userLi);
  }

  function updatePendingBadge(count) {
    pendingCount = Number(count) || 0;
    const badge = document.querySelector('.nav-pending-badge');
    if (badge) {
      badge.textContent = String(pendingCount);
      badge.hidden = pendingCount <= 0;
    }
  }

  function buildModal() {
    if (document.getElementById('auth-modal-backdrop')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'auth-modal-backdrop';
    backdrop.className = 'auth-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Hesap Girişi');

    backdrop.innerHTML = `
      <div class="auth-modal">
        <button type="button" class="auth-modal-close" aria-label="Kapat">×</button>
        <div class="auth-tabs" role="tablist">
          <button type="button" class="auth-tab active" data-auth-tab="login" role="tab" aria-selected="true">Giriş Yap</button>
          <button type="button" class="auth-tab" data-auth-tab="register" role="tab" aria-selected="false">Kayıt Ol</button>
        </div>
        <div class="auth-alert" id="auth-alert" hidden></div>

        <form class="auth-form" id="auth-login-form">
          <div class="auth-field">
            <label for="login-username">Kullanıcı Adı veya E-posta</label>
            <input id="login-username" type="text" autocomplete="username" required placeholder="kullanici_adi">
          </div>
          <div class="auth-field">
            <label for="login-password">Şifre</label>
            <input id="login-password" type="password" autocomplete="current-password" required placeholder="••••••••">
          </div>
          <button type="submit" class="btn-primary auth-submit">Giriş Yap</button>
        </form>

        <form class="auth-form" id="auth-register-form" hidden>
          <div class="auth-field">
            <label for="reg-fullname">Ad Soyad</label>
            <input id="reg-fullname" type="text" autocomplete="name" required placeholder="Örn: Ahmet Yılmaz">
          </div>
          <div class="auth-field">
            <label for="reg-username">Kullanıcı Adı</label>
            <input id="reg-username" type="text" autocomplete="username" required placeholder="ahmet_yilmaz">
          </div>
          <div class="auth-field">
            <label for="reg-email">E-posta</label>
            <input id="reg-email" type="email" autocomplete="email" required placeholder="ornek@mail.com">
          </div>
          <div class="auth-field">
            <label for="reg-password">Şifre (en az 6 karakter)</label>
            <input id="reg-password" type="password" autocomplete="new-password" required minlength="6" placeholder="••••••••">
          </div>
          <button type="submit" class="btn-primary auth-submit">Kayıt Talebi Gönder</button>
          <p class="auth-hint">Kayıt sonrası hesabınız admin onayına düşecektir.</p>
        </form>
      </div>
    `;

    document.body.appendChild(backdrop);

    backdrop.querySelector('.auth-modal-close').addEventListener('click', closeModal);
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) closeModal();
    });

    backdrop.querySelectorAll('.auth-tab').forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.authTab));
    });

    document.getElementById('auth-login-form').addEventListener('submit', handleLogin);
    document.getElementById('auth-register-form').addEventListener('submit', handleRegister);
  }

  function showAlert(type, message) {
    const el = document.getElementById('auth-alert');
    if (!el) return;
    el.className = `auth-alert ${type}`;
    el.textContent = message;
    el.hidden = false;
  }

  function clearAlert() {
    const el = document.getElementById('auth-alert');
    if (el) el.hidden = true;
  }

  function switchTab(tabName) {
    clearAlert();
    const loginForm = document.getElementById('auth-login-form');
    const regForm = document.getElementById('auth-register-form');
    document.querySelectorAll('.auth-tab').forEach(btn => {
      const active = btn.dataset.authTab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (loginForm) loginForm.hidden = tabName !== 'login';
    if (regForm) regForm.hidden = tabName !== 'register';
  }

  function openModal(tabName = 'login') {
    buildModal();
    switchTab(tabName);
    const backdrop = document.getElementById('auth-modal-backdrop');
    backdrop.classList.add('open');
  }

  function closeModal() {
    const backdrop = document.getElementById('auth-modal-backdrop');
    if (backdrop) backdrop.classList.remove('open');
  }

  async function handleLogin(e) {
    e.preventDefault();
    clearAlert();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;

    const { ok, data } = await apiFetch('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, page: currentPageName() })
    });

    if (!ok) {
      showAlert('error', data.error || 'Giriş yapılamadı.');
      return;
    }

    setToken(data.token);
    currentUser = data.user;
    closeModal();
    await refreshMe();
    startHeartbeat();
    window.dispatchEvent(new CustomEvent('gk-auth-change', { detail: { user: currentUser } }));
  }

  async function handleRegister(e) {
    e.preventDefault();
    clearAlert();
    const fullName = document.getElementById('reg-fullname').value.trim();
    const username = document.getElementById('reg-username').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;

    const { ok, data } = await apiFetch('/api/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, username, email, password })
    });

    if (!ok) {
      showAlert('error', data.error || 'Kayıt oluşturulamadı.');
      return;
    }

    e.target.reset();
    showAlert('success', data.message || 'Kayıt alındı! Admin onayı bekleniyor.');
  }

  async function logout() {
    if (getToken()) {
      await apiFetch('/api/logout', { method: 'POST' });
    }
    setToken('');
    currentUser = null;
    pendingCount = 0;
    stopHeartbeat();
    renderNavbarAuth();
    window.dispatchEvent(new CustomEvent('gk-auth-change', { detail: { user: null } }));
  }

  async function sendHeartbeat() {
    if (!getToken()) return;
    const { ok, status, data } = await apiFetch('/api/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ page: currentPageName() })
    });
    if (!ok && status === 401) {
      setToken('');
      currentUser = null;
      stopHeartbeat();
      renderNavbarAuth();
      return;
    }
    if (ok && typeof data.pendingCount === 'number') {
      updatePendingBadge(data.pendingCount);
    }
  }

  function startHeartbeat() {
    stopHeartbeat();
    if (!getToken()) return;
    sendHeartbeat();
    heartbeatTimer = setInterval(sendHeartbeat, HEARTBEAT_MS);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  async function refreshMe() {
    if (!getToken()) {
      currentUser = null;
      pendingCount = 0;
      renderNavbarAuth();
      return null;
    }
    const { ok, data } = await apiFetch('/api/me');
    if (!ok || !data.user) {
      setToken('');
      currentUser = null;
      pendingCount = 0;
      stopHeartbeat();
      renderNavbarAuth();
      return null;
    }
    currentUser = data.user;
    pendingCount = data.pendingCount || 0;
    renderNavbarAuth();
    startHeartbeat();
    return currentUser;
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getToken()) {
      sendHeartbeat();
    }
  });

  window.GKAuth = {
    getToken,
    getUser: () => currentUser,
    openModal,
    logout,
    refreshMe,
    apiFetch
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refreshMe);
  } else {
    refreshMe();
  }
})();
