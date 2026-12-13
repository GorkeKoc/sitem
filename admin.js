/* admin.js — Live user tracking, approval, rejection, and deletion */
(function () {
  'use strict';

  const REFRESH_MS = 5000;
  let allUsers = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let pollTimer = null;

  function formatDateTime(ts) {
    if (!ts) return 'Henüz yok';
    try {
      return new Intl.DateTimeFormat('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleString('tr-TR');
    }
  }

  function formatRelative(ts) {
    if (!ts) return 'Hiç giriş yapmadı';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 15) return 'Az önce';
    if (diffSec < 60) return `${diffSec} sn önce`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} dk önce`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} sa önce`;
    return formatDateTime(ts);
  }

  function statusLabel(status) {
    if (status === 'pending') return 'Onay Bekliyor';
    if (status === 'approved') return 'Onaylı';
    if (status === 'rejected') return 'Reddedildi';
    return status;
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function renderStats() {
    const total = allUsers.length;
    const online = allUsers.filter(u => u.isOnline).length;
    const pending = allUsers.filter(u => u.status === 'pending').length;
    const approved = allUsers.filter(u => u.status === 'approved').length;

    document.getElementById('stat-total').textContent = String(total);
    document.getElementById('stat-online').textContent = String(online);
    document.getElementById('stat-pending').textContent = String(pending);
    document.getElementById('stat-approved').textContent = String(approved);
  }

  function filteredUsers() {
    return allUsers.filter(u => {
      if (activeFilter === 'pending' && u.status !== 'pending') return false;
      if (activeFilter === 'online' && !u.isOnline) return false;
      if (activeFilter === 'approved' && u.status !== 'approved') return false;
      if (activeFilter === 'rejected' && u.status !== 'rejected') return false;

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hay = `${u.username} ${u.fullName} ${u.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderTable() {
    const tbody = document.getElementById('admin-users-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const list = filteredUsers();
    if (list.length === 0) {
      const tr = document.createElement('tr');
      const td = createEl('td', '', 'Kriterlere uyan kullanıcı bulunamadı.');
      td.colSpan = 5;
      td.style.textAlign = 'center';
      td.style.color = 'var(--text-secondary)';
      td.style.padding = '2rem';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    list.forEach(u => {
      const tr = document.createElement('tr');

      // 1. User info
      const tdUser = document.createElement('td');
      const nameStrong = createEl('strong', '', u.fullName || u.username);
      if (u.role === 'admin') {
        nameStrong.textContent += ' (Admin)';
      }
      const subUser = createEl('span', 'user-meta-sub', `@${u.username} • ${u.email}`);
      tdUser.appendChild(nameStrong);
      tdUser.appendChild(subUser);

      // 2. Online status
      const tdOnline = document.createElement('td');
      const onlinePill = createEl('span', `status-pill ${u.isOnline ? 'online' : 'offline'}`);
      if (u.isOnline) {
        onlinePill.appendChild(createEl('span', 'pulse-dot'));
        onlinePill.appendChild(document.createTextNode('Aktif (Sitede)'));
      } else {
        onlinePill.textContent = '○ Çevrimdışı';
      }
      tdOnline.appendChild(onlinePill);
      if (u.lastPage) {
        tdOnline.appendChild(createEl('span', 'user-meta-sub', `Sayfa: ${u.lastPage}`));
      }

      // 3. Approval status
      const tdStatus = document.createElement('td');
      tdStatus.appendChild(createEl('span', `status-pill ${u.status}`, statusLabel(u.status)));

      // 4. Activity & details
      const tdMeta = document.createElement('td');
      tdMeta.appendChild(createEl('div', '', `Son görülme: ${formatRelative(u.lastSeen)}`));
      tdMeta.appendChild(createEl('span', 'user-meta-sub', `Giriş: ${u.loginCount} kez • Kayıt: ${formatDateTime(u.createdAt)}`));
      tdMeta.appendChild(createEl('span', 'user-meta-sub', `IP: ${u.lastIp || '-'} • Cihaz: ${u.userAgent || '-'}`));

      // 5. Actions
      const tdActions = document.createElement('td');
      const actionsWrap = createEl('div', 'admin-actions');

      if (u.role !== 'admin') {
        if (u.status !== 'approved') {
          const btnApprove = createEl('button', 'btn-xs approve', '✓ Onayla');
          btnApprove.type = 'button';
          btnApprove.addEventListener('click', () => userAction(u.id, 'approve'));
          actionsWrap.appendChild(btnApprove);
        }
        if (u.status !== 'rejected') {
          const btnReject = createEl('button', 'btn-xs reject', '✕ Reddet');
          btnReject.type = 'button';
          btnReject.addEventListener('click', () => userAction(u.id, 'reject'));
          actionsWrap.appendChild(btnReject);
        }
        const btnDelete = createEl('button', 'btn-xs delete', 'Sil');
        btnDelete.type = 'button';
        btnDelete.addEventListener('click', () => deleteUser(u.id, u.username));
        actionsWrap.appendChild(btnDelete);
      } else {
        actionsWrap.appendChild(createEl('span', 'user-meta-sub', 'Yönetici Hesabı'));
      }

      tdActions.appendChild(actionsWrap);

      tr.appendChild(tdUser);
      tr.appendChild(tdOnline);
      tr.appendChild(tdStatus);
      tr.appendChild(tdMeta);
      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    });
  }

  async function loadUsers() {
    if (!window.GKAuth) return;
    const [usersRes, msgsRes] = await Promise.all([
      window.GKAuth.apiFetch('/api/admin/users'),
      window.GKAuth.apiFetch('/api/admin/messages')
    ]);
    if (usersRes.ok) {
      allUsers = usersRes.data.users || [];
      renderStats();
      renderTable();
    }
    if (msgsRes.ok) {
      renderMessages(msgsRes.data.messages || []);
    }
    window.GKAuth.refreshMe();
  }

  function renderMessages(messages) {
    const countEl = document.getElementById('stat-messages');
    if (countEl) countEl.textContent = String(messages.length);
    const tbody = document.getElementById('admin-messages-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (messages.length === 0) {
      const tr = document.createElement('tr');
      const td = createEl('td', '', 'Henüz gelen iletişim mesajı yok.');
      td.colSpan = 4;
      td.style.textAlign = 'center';
      td.style.color = 'var(--text-secondary)';
      td.style.padding = '2rem';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    messages.forEach(m => {
      const tr = document.createElement('tr');

      const tdSender = document.createElement('td');
      tdSender.appendChild(createEl('strong', '', m.name));
      tdSender.appendChild(createEl('span', 'user-meta-sub', m.email));

      const tdBody = document.createElement('td');
      tdBody.appendChild(createEl('strong', '', m.subject));
      const msgDiv = createEl('div', 'user-meta-sub', m.message);
      msgDiv.style.whiteSpace = 'pre-wrap';
      msgDiv.style.color = 'var(--text-primary)';
      msgDiv.style.marginTop = '0.3rem';
      tdBody.appendChild(msgDiv);

      const tdMeta = document.createElement('td');
      tdMeta.appendChild(createEl('div', '', formatDateTime(m.createdAt)));
      tdMeta.appendChild(createEl('span', 'user-meta-sub', `IP: ${m.ip || '-'}`));

      const tdAct = document.createElement('td');
      const btnDel = createEl('button', 'btn-xs delete', 'Sil');
      btnDel.type = 'button';
      btnDel.addEventListener('click', () => deleteMessage(m.id));
      tdAct.appendChild(btnDel);

      tr.appendChild(tdSender);
      tr.appendChild(tdBody);
      tr.appendChild(tdMeta);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    });
  }

  async function deleteMessage(id) {
    if (!confirm('Bu mesajı silmek istiyor musunuz?')) return;
    const { ok, data } = await window.GKAuth.apiFetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!ok) {
      alert(data.error || 'Mesaj silinemedi.');
      return;
    }
    await loadUsers();
  }

  async function userAction(id, action) {
    const { ok, data } = await window.GKAuth.apiFetch(`/api/admin/users/${encodeURIComponent(id)}/${action}`, {
      method: 'POST'
    });
    if (!ok) {
      alert(data.error || 'İşlem başarısız.');
      return;
    }
    await loadUsers();
  }

  async function deleteUser(id, username) {
    if (!confirm(`"${username}" kullanıcısını kalıcı olarak silmek istiyor musunuz?`)) return;
    const { ok, data } = await window.GKAuth.apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!ok) {
      alert(data.error || 'Kullanıcı silinemedi.');
      return;
    }
    await loadUsers();
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(loadUsers, REFRESH_MS);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function syncAccess() {
    const user = await window.GKAuth.refreshMe();
    const locked = document.getElementById('admin-locked');
    const content = document.getElementById('admin-content');

    if (!user || user.role !== 'admin') {
      locked.hidden = false;
      content.hidden = true;
      stopPolling();
      return;
    }

    locked.hidden = true;
    content.hidden = false;
    await loadUsers();
    startPolling();
  }

  function init() {
    document.getElementById('admin-login-trigger')?.addEventListener('click', () => {
      window.GKAuth.openModal('login');
    });

    document.querySelectorAll('.admin-filters [data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        document.querySelectorAll('.admin-filters [data-filter]').forEach(b =>
          b.classList.toggle('active', b === btn)
        );
        renderTable();
      });
    });

    document.getElementById('admin-search-input')?.addEventListener('input', e => {
      searchQuery = e.target.value.trim();
      renderTable();
    });

    document.getElementById('admin-refresh-btn')?.addEventListener('click', loadUsers);

    window.addEventListener('gk-auth-change', syncAccess);
    syncAccess();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
