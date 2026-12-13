const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const ONLINE_TIMEOUT_MS = 25 * 1000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    const adminUser = {
      id: crypto.randomUUID(),
      username: 'admin',
      fullName: 'Site Yöneticisi',
      email: 'admin@gorkemkocer.local',
      passwordHash: hashPassword(process.env.ADMIN_PASSWORD || 'admin123'),
      role: 'admin',
      status: 'approved',
      createdAt: Date.now(),
      approvedAt: Date.now(),
      lastLoginAt: null,
      lastSeen: null,
      lastPage: null,
      loginCount: 0,
      lastIp: null,
      userAgent: null,
      isOnline: false
    };
    fs.writeFileSync(USERS_FILE, JSON.stringify([adminUser], null, 2), 'utf8');
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify({}, null, 2), 'utf8');
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function readUsers() {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeUsers(users) {
  ensureDataFiles();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function readSessions() {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeSessions(sessions) {
  ensureDataFiles();
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2), 'utf8');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1e6) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim();
  const addr = req.socket?.remoteAddress || '';
  return addr.replace(/^::ffff:/, '') || 'Bilinmiyor';
}

function summarizeUserAgent(ua) {
  if (!ua) return 'Bilinmiyor';
  let browser = 'Tarayıcı';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

  let os = 'Bilinmiyor';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return `${browser} / ${os}`;
}

function getAuthSession(req) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const sessions = readSessions();
  const session = sessions[token];
  if (!session) return null;
  const users = readUsers();
  const user = users.find(u => u.id === session.userId);
  if (!user || user.status !== 'approved') return null;
  return { token, user, users, sessions };
}

function sanitizeUserForAdmin(u, now = Date.now()) {
  const activeNow = Boolean(u.isOnline && u.lastSeen && (now - u.lastSeen) < ONLINE_TIMEOUT_MS);
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
    approvedAt: u.approvedAt,
    lastLoginAt: u.lastLoginAt,
    lastSeen: u.lastSeen,
    lastPage: u.lastPage,
    loginCount: u.loginCount || 0,
    lastIp: u.lastIp,
    userAgent: u.userAgent,
    isOnline: activeNow
  };
}

function sanitizeUserSelf(u) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    status: u.status
  };
}

async function handleApi(req, res, pathname) {
  const method = req.method.toUpperCase();

  if (method === 'POST' && pathname === '/api/register') {
    let body;
    try {
      body = await parseBody(req);
    } catch {
      return sendJson(res, 400, { error: 'Geçersiz istek verisi.' });
    }

    const username = String(body.username || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
      return sendJson(res, 400, { error: 'Kullanıcı adı 3-24 karakter olmalı ve sadece harf, rakam, _, ., - içermelidir.' });
    }
    if (fullName.length < 2 || fullName.length > 60) {
      return sendJson(res, 400, { error: 'Ad Soyad 2-60 karakter arasında olmalıdır.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Geçerli bir e-posta adresi girin.' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: 'Şifre en az 6 karakter olmalıdır.' });
    }

    const users = readUsers();
    if (users.some(u => u.username === username)) {
      return sendJson(res, 409, { error: 'Bu kullanıcı adı zaten alınmış.' });
    }
    if (users.some(u => u.email === email)) {
      return sendJson(res, 409, { error: 'Bu e-posta adresi ile zaten kayıt olunmuş.' });
    }

    const newUser = {
      id: crypto.randomUUID(),
      username,
      fullName,
      email,
      passwordHash: hashPassword(password),
      role: 'user',
      status: 'pending',
      createdAt: Date.now(),
      approvedAt: null,
      lastLoginAt: null,
      lastSeen: null,
      lastPage: null,
      loginCount: 0,
      lastIp: getClientIp(req),
      userAgent: summarizeUserAgent(req.headers['user-agent']),
      isOnline: false
    };

    users.push(newUser);
    writeUsers(users);
    return sendJson(res, 201, {
      ok: true,
      message: 'Kayıt talebiniz alındı! Admin onayladıktan sonra giriş yapabilirsiniz.'
    });
  }

  if (method === 'POST' && pathname === '/api/login') {
    let body;
    try {
      body = await parseBody(req);
    } catch {
      return sendJson(res, 400, { error: 'Geçersiz istek verisi.' });
    }

    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const users = readUsers();
    const user = users.find(u => u.username === username || u.email === username);

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Kullanıcı adı veya şifre hatalı.' });
    }

    if (user.status === 'pending') {
      return sendJson(res, 403, { error: 'Hesabınız henüz admin tarafından onaylanmadı. Lütfen onay bekleyin.' });
    }
    if (user.status === 'rejected') {
      return sendJson(res, 403, { error: 'Hesap başvurunuz admin tarafından reddedildi.' });
    }

    const now = Date.now();
    user.lastLoginAt = now;
    user.lastSeen = now;
    user.lastPage = String(body.page || 'index.html').slice(0, 60);
    user.loginCount = (user.loginCount || 0) + 1;
    user.lastIp = getClientIp(req);
    user.userAgent = summarizeUserAgent(req.headers['user-agent']);
    user.isOnline = true;
    writeUsers(users);

    const token = crypto.randomBytes(32).toString('hex');
    const sessions = readSessions();
    sessions[token] = { userId: user.id, createdAt: now };
    writeSessions(sessions);

    return sendJson(res, 200, {
      ok: true,
      token,
      user: sanitizeUserSelf(user)
    });
  }

  if (method === 'POST' && pathname === '/api/logout') {
    const auth = getAuthSession(req);
    if (auth) {
      auth.user.isOnline = false;
      writeUsers(auth.users);
      delete auth.sessions[auth.token];
      writeSessions(auth.sessions);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/me') {
    const auth = getAuthSession(req);
    if (!auth) {
      return sendJson(res, 401, { error: 'Oturum bulunamadı.' });
    }
    const payload = { user: sanitizeUserSelf(auth.user) };
    if (auth.user.role === 'admin') {
      payload.pendingCount = auth.users.filter(u => u.status === 'pending').length;
    }
    return sendJson(res, 200, payload);
  }

  if (method === 'POST' && pathname === '/api/heartbeat') {
    const auth = getAuthSession(req);
    if (!auth) {
      return sendJson(res, 401, { error: 'Oturum geçersiz.' });
    }
    let body = {};
    try {
      body = await parseBody(req);
    } catch {
      body = {};
    }
    auth.user.lastSeen = Date.now();
    auth.user.isOnline = true;
    if (body.page) {
      auth.user.lastPage = String(body.page).slice(0, 60);
    }
    auth.user.lastIp = getClientIp(req);
    auth.user.userAgent = summarizeUserAgent(req.headers['user-agent']);
    writeUsers(auth.users);

    const payload = { ok: true };
    if (auth.user.role === 'admin') {
      payload.pendingCount = auth.users.filter(u => u.status === 'pending').length;
    }
    return sendJson(res, 200, payload);
  }

  // Admin-only routes
  if (pathname.startsWith('/api/admin/')) {
    const auth = getAuthSession(req);
    if (!auth) {
      return sendJson(res, 401, { error: 'Giriş yapmalısınız.' });
    }
    if (auth.user.role !== 'admin') {
      return sendJson(res, 403, { error: 'Bu işlem için admin yetkisi gereklidir.' });
    }

    if (method === 'GET' && pathname === '/api/admin/users') {
      const now = Date.now();
      const list = auth.users
        .map(u => sanitizeUserForAdmin(u, now))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
      return sendJson(res, 200, { users: list, serverTime: now });
    }

    const actionMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/(approve|reject)$/);
    if (method === 'POST' && actionMatch) {
      const [, targetId, action] = actionMatch;
      const target = auth.users.find(u => u.id === targetId);
      if (!target) {
        return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
      }
      if (target.role === 'admin') {
        return sendJson(res, 400, { error: 'Admin hesabının durumu değiştirilemez.' });
      }

      if (action === 'approve') {
        target.status = 'approved';
        target.approvedAt = Date.now();
      } else {
        target.status = 'rejected';
        target.isOnline = false;
        for (const [tok, sess] of Object.entries(auth.sessions)) {
          if (sess.userId === target.id) delete auth.sessions[tok];
        }
        writeSessions(auth.sessions);
      }

      writeUsers(auth.users);
      return sendJson(res, 200, { ok: true, user: sanitizeUserForAdmin(target) });
    }

    const deleteMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (method === 'DELETE' && deleteMatch) {
      const targetId = deleteMatch[1];
      if (targetId === auth.user.id) {
        return sendJson(res, 400, { error: 'Kendi hesabınızı silemezsiniz.' });
      }
      const idx = auth.users.findIndex(u => u.id === targetId);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
      }
      if (auth.users[idx].role === 'admin') {
        return sendJson(res, 400, { error: 'Admin hesabı silinemez.' });
      }

      auth.users.splice(idx, 1);
      writeUsers(auth.users);

      for (const [tok, sess] of Object.entries(auth.sessions)) {
        if (sess.userId === targetId) delete auth.sessions[tok];
      }
      writeSessions(auth.sessions);

      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: 'API uç noktası bulunamadı.' });
}

function serveStatic(req, res, pathname) {
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  try {
    reqPath = decodeURIComponent(reqPath);
  } catch {
    res.writeHead(400);
    return res.end('Bad Request');
  }

  // Block access to server code & data folder
  const normalized = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  if (
    normalized === '\\server.js' ||
    normalized === '/server.js' ||
    normalized.startsWith('\\data') ||
    normalized.startsWith('/data')
  ) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  const filePath = path.join(ROOT_DIR, normalized);
  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<h1>404 - Sayfa Bulunamadı</h1>');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
}

ensureDataFiles();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    return handleApi(req, res, url.pathname);
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
  console.log('Varsayılan Admin -> Kullanıcı adı: admin | Şifre: admin123');
});
