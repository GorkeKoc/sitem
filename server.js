const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');
const SCORES_FILE = path.join(DATA_DIR, 'scores.json');

const GAME_RULES = {
  reflex: { order: 'ASC', label: 'Refleks Testi', unit: 'ms' },
  minesweeper: { order: 'ASC', label: 'Mayın Tarlası', unit: 'sn' },
  memory: { order: 'DESC', label: 'Hafıza Matrisi', unit: 'puan' },
  g2048: { order: 'DESC', label: '2048', unit: 'puan' },
  typing: { order: 'DESC', label: 'WPM Testi', unit: 'WPM' },
  snake: { order: 'DESC', label: 'Yılan Oyunu', unit: 'puan' },
  tictactoe: { order: 'DESC', label: 'XOX', unit: 'galibiyet' },
  aim: { order: 'DESC', label: 'Hedef Vurma', unit: 'puan' }
};
const ONLINE_TIMEOUT_MS = 25 * 1000;
const HAS_DB = Boolean(process.env.DATABASE_URL);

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

function defaultAdminUser() {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    username: 'gorkemkocer',
    fullName: 'Site Yöneticisi',
    email: 'admin@gorkemkocer.local',
    passwordHash: hashPassword(process.env.ADMIN_PASSWORD || 'admin123'),
    role: 'admin',
    status: 'approved',
    createdAt: now,
    approvedAt: now,
    lastLoginAt: null,
    lastSeen: null,
    lastPage: null,
    loginCount: 0,
    lastIp: null,
    userAgent: null,
    isOnline: false
  };
}

/* ---------- Storage Layer (PostgreSQL if DATABASE_URL, else local JSON) ---------- */
let pool = null;

function mapRowToUser(r) {
  if (!r) return null;
  return {
    id: r.id,
    username: r.username,
    fullName: r.full_name,
    email: r.email,
    passwordHash: r.password_hash,
    role: r.role,
    status: r.status,
    createdAt: r.created_at ? Number(r.created_at) : null,
    approvedAt: r.approved_at ? Number(r.approved_at) : null,
    lastLoginAt: r.last_login_at ? Number(r.last_login_at) : null,
    lastSeen: r.last_seen ? Number(r.last_seen) : null,
    lastPage: r.last_page,
    loginCount: Number(r.login_count || 0),
    lastIp: r.last_ip,
    userAgent: r.user_agent,
    isOnline: Boolean(r.is_online)
  };
}

function ensureLocalFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify([defaultAdminUser()], null, 2), 'utf8');
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify({}, null, 2), 'utf8');
  }
  if (!fs.existsSync(MESSAGES_FILE)) {
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify([], null, 2), 'utf8');
  }
  if (!fs.existsSync(SCORES_FILE)) {
    fs.writeFileSync(SCORES_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

function readLocalUsers() {
  ensureLocalFiles();
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { return []; }
}

function writeLocalUsers(users) {
  ensureLocalFiles();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function readLocalSessions() {
  ensureLocalFiles();
  try { return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')); } catch { return {}; }
}

function writeLocalSessions(sessions) {
  ensureLocalFiles();
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2), 'utf8');
}

function readLocalMessages() {
  ensureLocalFiles();
  try { return JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8')); } catch { return []; }
}

function writeLocalMessages(msgs) {
  ensureLocalFiles();
  fs.writeFileSync(MESSAGES_FILE, JSON.stringify(msgs, null, 2), 'utf8');
}

function readLocalScores() {
  ensureLocalFiles();
  try { return JSON.parse(fs.readFileSync(SCORES_FILE, 'utf8')); } catch { return []; }
}

function writeLocalScores(scores) {
  ensureLocalFiles();
  fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2), 'utf8');
}

const db = {
  async init() {
    if (!HAS_DB) {
      ensureLocalFiles();
      const localUsers = readLocalUsers();
      const oldAdmin = localUsers.find(u => u.role === 'admin' && u.username === 'admin');
      if (oldAdmin && !localUsers.some(u => u.username === 'gorkemkocer')) {
        oldAdmin.username = 'gorkemkocer';
        writeLocalUsers(localUsers);
      }
      return;
    }
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    });
    await pool.query(`
      CREATE TABLE IF NOT EXISTS gk_users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at BIGINT,
        approved_at BIGINT,
        last_login_at BIGINT,
        last_seen BIGINT,
        last_page TEXT,
        login_count INTEGER NOT NULL DEFAULT 0,
        last_ip TEXT,
        user_agent TEXT,
        is_online BOOLEAN NOT NULL DEFAULT FALSE
      );
      CREATE TABLE IF NOT EXISTS gk_sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS gk_messages (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        ip TEXT,
        created_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS gk_scores (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        full_name TEXT NOT NULL,
        game TEXT NOT NULL,
        score DOUBLE PRECISION NOT NULL,
        updated_at BIGINT NOT NULL,
        UNIQUE (user_id, game)
      );
    `);

    const countRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM gk_users');
    if (countRes.rows[0].cnt === 0) {
      await this.createUser(defaultAdminUser());
    } else {
      await pool.query(
        "UPDATE gk_users SET username = 'gorkemkocer' WHERE role = 'admin' AND username = 'admin' AND NOT EXISTS (SELECT 1 FROM gk_users WHERE username = 'gorkemkocer')"
      );
    }
  },

  async listUsers() {
    if (!HAS_DB) return readLocalUsers();
    const res = await pool.query('SELECT * FROM gk_users');
    return res.rows.map(mapRowToUser);
  },

  async findUserById(id) {
    if (!HAS_DB) return readLocalUsers().find(u => u.id === id) || null;
    const res = await pool.query('SELECT * FROM gk_users WHERE id = $1', [id]);
    return mapRowToUser(res.rows[0]);
  },

  async findUserByLogin(identifier) {
    if (!HAS_DB) {
      return readLocalUsers().find(u => u.username === identifier || u.email === identifier) || null;
    }
    const res = await pool.query('SELECT * FROM gk_users WHERE username = $1 OR email = $1', [identifier]);
    return mapRowToUser(res.rows[0]);
  },

  async createUser(u) {
    if (!HAS_DB) {
      const users = readLocalUsers();
      users.push(u);
      writeLocalUsers(users);
      return u;
    }
    await pool.query(
      `INSERT INTO gk_users (
        id, username, full_name, email, password_hash, role, status,
        created_at, approved_at, last_login_at, last_seen, last_page,
        login_count, last_ip, user_agent, is_online
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        u.id, u.username, u.fullName, u.email, u.passwordHash, u.role, u.status,
        u.createdAt, u.approvedAt, u.lastLoginAt, u.lastSeen, u.lastPage,
        u.loginCount || 0, u.lastIp, u.userAgent, Boolean(u.isOnline)
      ]
    );
    return u;
  },

  async updateUser(u) {
    if (!HAS_DB) {
      const users = readLocalUsers();
      const idx = users.findIndex(x => x.id === u.id);
      if (idx !== -1) {
        users[idx] = u;
        writeLocalUsers(users);
      }
      return u;
    }
    await pool.query(
      `UPDATE gk_users SET
        status = $2,
        approved_at = $3,
        last_login_at = $4,
        last_seen = $5,
        last_page = $6,
        login_count = $7,
        last_ip = $8,
        user_agent = $9,
        is_online = $10
      WHERE id = $1`,
      [
        u.id, u.status, u.approvedAt, u.lastLoginAt, u.lastSeen, u.lastPage,
        u.loginCount || 0, u.lastIp, u.userAgent, Boolean(u.isOnline)
      ]
    );
    return u;
  },

  async deleteUser(id) {
    if (!HAS_DB) {
      const users = readLocalUsers().filter(u => u.id !== id);
      writeLocalUsers(users);
      const sessions = readLocalSessions();
      for (const [tok, sess] of Object.entries(sessions)) {
        if (sess.userId === id) delete sessions[tok];
      }
      writeLocalSessions(sessions);
      return;
    }
    await pool.query('DELETE FROM gk_sessions WHERE user_id = $1', [id]);
    await pool.query('DELETE FROM gk_users WHERE id = $1', [id]);
  },

  async createSession(token, userId, createdAt) {
    if (!HAS_DB) {
      const sessions = readLocalSessions();
      sessions[token] = { userId, createdAt };
      writeLocalSessions(sessions);
      return;
    }
    await pool.query('INSERT INTO gk_sessions (token, user_id, created_at) VALUES ($1,$2,$3)', [token, userId, createdAt]);
  },

  async getSession(token) {
    if (!HAS_DB) {
      const sessions = readLocalSessions();
      return sessions[token] || null;
    }
    const res = await pool.query('SELECT user_id, created_at FROM gk_sessions WHERE token = $1', [token]);
    if (!res.rows[0]) return null;
    return { userId: res.rows[0].user_id, createdAt: Number(res.rows[0].created_at) };
  },

  async deleteSession(token) {
    if (!HAS_DB) {
      const sessions = readLocalSessions();
      delete sessions[token];
      writeLocalSessions(sessions);
      return;
    }
    await pool.query('DELETE FROM gk_sessions WHERE token = $1', [token]);
  },

  async deleteSessionsByUser(userId) {
    if (!HAS_DB) {
      const sessions = readLocalSessions();
      for (const [tok, sess] of Object.entries(sessions)) {
        if (sess.userId === userId) delete sessions[tok];
      }
      writeLocalSessions(sessions);
      return;
    }
    await pool.query('DELETE FROM gk_sessions WHERE user_id = $1', [userId]);
  },

  async countPending() {
    if (!HAS_DB) {
      return readLocalUsers().filter(u => u.status === 'pending').length;
    }
    const res = await pool.query("SELECT COUNT(*)::int AS cnt FROM gk_users WHERE status = 'pending'");
    return res.rows[0].cnt;
  },

  async createMessage(m) {
    if (!HAS_DB) {
      const msgs = readLocalMessages();
      msgs.unshift(m);
      writeLocalMessages(msgs);
      return m;
    }
    await pool.query(
      'INSERT INTO gk_messages (id, name, email, subject, message, ip, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [m.id, m.name, m.email, m.subject, m.message, m.ip, m.createdAt]
    );
    return m;
  },

  async listMessages() {
    if (!HAS_DB) {
      return readLocalMessages().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    const res = await pool.query('SELECT * FROM gk_messages ORDER BY created_at DESC');
    return res.rows.map(r => ({
      id: r.id,
      name: r.name,
      email: r.email,
      subject: r.subject,
      message: r.message,
      ip: r.ip,
      createdAt: Number(r.created_at)
    }));
  },

  async deleteMessage(id) {
    if (!HAS_DB) {
      writeLocalMessages(readLocalMessages().filter(m => m.id !== id));
      return;
    }
    await pool.query('DELETE FROM gk_messages WHERE id = $1', [id]);
  },

  async upsertScore({ user, game, score }) {
    const rule = GAME_RULES[game];
    const now = Date.now();
    if (!HAS_DB) {
      const scores = readLocalScores();
      const existing = scores.find(s => s.userId === user.id && s.game === game);
      if (!existing) {
        scores.push({
          id: crypto.randomUUID(),
          userId: user.id,
          username: user.username,
          fullName: user.fullName,
          game,
          score,
          updatedAt: now
        });
        writeLocalScores(scores);
        return { isNewRecord: true, bestScore: score };
      }
      const isBetter = rule.order === 'ASC' ? score < existing.score : score > existing.score;
      if (isBetter) {
        existing.score = score;
        existing.username = user.username;
        existing.fullName = user.fullName;
        existing.updatedAt = now;
        writeLocalScores(scores);
        return { isNewRecord: true, bestScore: score };
      }
      return { isNewRecord: false, bestScore: existing.score };
    }

    const res = await pool.query('SELECT score FROM gk_scores WHERE user_id = $1 AND game = $2', [user.id, game]);
    if (res.rows.length === 0) {
      await pool.query(
        'INSERT INTO gk_scores (id, user_id, username, full_name, game, score, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [crypto.randomUUID(), user.id, user.username, user.fullName, game, score, now]
      );
      return { isNewRecord: true, bestScore: score };
    }
    const prev = Number(res.rows[0].score);
    const isBetter = rule.order === 'ASC' ? score < prev : score > prev;
    if (isBetter) {
      await pool.query(
        'UPDATE gk_scores SET score = $3, username = $4, full_name = $5, updated_at = $6 WHERE user_id = $1 AND game = $2',
        [user.id, game, score, user.username, user.fullName, now]
      );
      return { isNewRecord: true, bestScore: score };
    }
    return { isNewRecord: false, bestScore: prev };
  },

  async getLeaderboard(game) {
    const rule = GAME_RULES[game];
    if (!HAS_DB) {
      return readLocalScores()
        .filter(s => s.game === game)
        .sort((a, b) => (rule.order === 'ASC' ? a.score - b.score : b.score - a.score))
        .slice(0, 15);
    }
    const dir = rule.order === 'ASC' ? 'ASC' : 'DESC';
    const res = await pool.query(
      `SELECT user_id, username, full_name, game, score, updated_at FROM gk_scores WHERE game = $1 ORDER BY score ${dir}, updated_at ASC LIMIT 15`,
      [game]
    );
    return res.rows.map(r => ({
      userId: r.user_id,
      username: r.username,
      fullName: r.full_name,
      game: r.game,
      score: Number(r.score),
      updatedAt: Number(r.updated_at)
    }));
  }
};

/* ---------- HTTP Helpers ---------- */
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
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
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('Invalid JSON')); }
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

async function getAuthSession(req) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const session = await db.getSession(token);
  if (!session) return null;
  const user = await db.findUserById(session.userId);
  if (!user || user.status !== 'approved') return null;
  return { token, user };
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

let mailTransporter = null;
function getMailTransporter() {
  if (mailTransporter) return mailTransporter;
  const pass = process.env.SMTP_PASS;
  if (!pass) return null;
  const user = process.env.SMTP_USER || 'gorkemkocer07@gmail.com';
  const nodemailer = require('nodemailer');
  mailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass }
  });
  return mailTransporter;
}

async function sendContactEmail({ name, email, subject, message }) {
  const to = process.env.CONTACT_TO || process.env.SMTP_USER || 'gorkemkocer07@gmail.com';
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Site Iletisim <onboarding@resend.dev>',
        to: [to],
        reply_to: email,
        subject: `[Site İletişim] ${subject}`,
        text: `Gönderen: ${name} (${email})\nKonu: ${subject}\n\nMesaj:\n${message}`
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Resend HTTP ${res.status}: ${errText}`);
    }
    return;
  }

  const transporter = getMailTransporter();
  if (!transporter) {
    console.warn('RESEND_API_KEY veya SMTP_PASS tanımlı değil; mesaj yalnızca veritabanına kaydedildi.');
    return;
  }
  const from = process.env.SMTP_USER || 'gorkemkocer07@gmail.com';
  await transporter.sendMail({
    from: `"Site İletişim Formu" <${from}>`,
    to,
    replyTo: email,
    subject: `[Site İletişim] ${subject}`,
    text: `Gönderen: ${name} (${email})\nKonu: ${subject}\n\nMesaj:\n${message}`
  });
}

async function handleApi(req, res, pathname) {
  const method = req.method.toUpperCase();

  if (method === 'POST' && pathname === '/api/register') {
    let body;
    try { body = await parseBody(req); } catch { return sendJson(res, 400, { error: 'Geçersiz istek verisi.' }); }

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

    if (await db.findUserByLogin(username)) {
      return sendJson(res, 409, { error: 'Bu kullanıcı adı zaten alınmış.' });
    }
    if (await db.findUserByLogin(email)) {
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

    await db.createUser(newUser);
    return sendJson(res, 201, {
      ok: true,
      message: 'Kayıt talebiniz alındı! Admin onayladıktan sonra giriş yapabilirsiniz.'
    });
  }

  if (method === 'POST' && pathname === '/api/login') {
    let body;
    try { body = await parseBody(req); } catch { return sendJson(res, 400, { error: 'Geçersiz istek verisi.' }); }

    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = await db.findUserByLogin(username);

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
    await db.updateUser(user);

    const token = crypto.randomBytes(32).toString('hex');
    await db.createSession(token, user.id, now);

    return sendJson(res, 200, {
      ok: true,
      token,
      user: sanitizeUserSelf(user)
    });
  }

  if (method === 'POST' && pathname === '/api/logout') {
    const auth = await getAuthSession(req);
    if (auth) {
      auth.user.isOnline = false;
      await db.updateUser(auth.user);
      await db.deleteSession(auth.token);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/me') {
    const auth = await getAuthSession(req);
    if (!auth) return sendJson(res, 401, { error: 'Oturum bulunamadı.' });
    const payload = { user: sanitizeUserSelf(auth.user) };
    if (auth.user.role === 'admin') {
      payload.pendingCount = await db.countPending();
    }
    return sendJson(res, 200, payload);
  }

  if (method === 'POST' && pathname === '/api/heartbeat') {
    const auth = await getAuthSession(req);
    if (!auth) return sendJson(res, 401, { error: 'Oturum geçersiz.' });
    let body = {};
    try { body = await parseBody(req); } catch { body = {}; }
    auth.user.lastSeen = Date.now();
    auth.user.isOnline = true;
    if (body.page) auth.user.lastPage = String(body.page).slice(0, 60);
    auth.user.lastIp = getClientIp(req);
    auth.user.userAgent = summarizeUserAgent(req.headers['user-agent']);
    await db.updateUser(auth.user);

    const payload = { ok: true };
    if (auth.user.role === 'admin') {
      payload.pendingCount = await db.countPending();
    }
    return sendJson(res, 200, payload);
  }

  if (method === 'POST' && pathname === '/api/contact') {
    let body;
    try { body = await parseBody(req); } catch { return sendJson(res, 400, { error: 'Geçersiz istek verisi.' }); }

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();

    if (name.length < 2 || name.length > 80) {
      return sendJson(res, 400, { error: 'Lütfen adınızı ve soyadınızı girin.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return sendJson(res, 400, { error: 'Geçerli bir e-posta adresi girin.' });
    }
    if (subject.length < 3 || subject.length > 120) {
      return sendJson(res, 400, { error: 'Lütfen en az 3 karakterlik bir konu belirtin.' });
    }
    if (message.length < 10 || message.length > 3000) {
      return sendJson(res, 400, { error: 'Mesajınız en az 10 karakter olmalıdır.' });
    }

    await db.createMessage({
      id: crypto.randomUUID(),
      name,
      email,
      subject,
      message,
      ip: getClientIp(req),
      createdAt: Date.now()
    });
    sendContactEmail({ name, email, subject, message }).catch(err => {
      console.error('E-posta gönderim hatası:', err.message || err);
    });
    return sendJson(res, 201, { ok: true, message: 'Mesajınız başarıyla gönderildi!' });
  }

  if (method === 'POST' && pathname === '/api/scores') {
    const auth = await getAuthSession(req);
    if (!auth) return sendJson(res, 401, { error: 'Skor kaydetmek için giriş yapmalısınız.' });

    let body;
    try { body = await parseBody(req); } catch { return sendJson(res, 400, { error: 'Geçersiz istek verisi.' }); }

    const game = String(body.game || '').trim();
    const score = Number(body.score);
    if (!GAME_RULES[game]) {
      return sendJson(res, 400, { error: 'Geçersiz oyun adı.' });
    }
    if (!Number.isFinite(score) || score < 0) {
      return sendJson(res, 400, { error: 'Geçersiz skor değeri.' });
    }

    const result = await db.upsertScore({ user: auth.user, game, score });
    return sendJson(res, 200, { ok: true, ...result });
  }

  if (method === 'GET' && pathname.startsWith('/api/leaderboard')) {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const game = urlObj.searchParams.get('game') || 'reflex';
    if (!GAME_RULES[game]) {
      return sendJson(res, 400, { error: 'Geçersiz oyun seçimi.' });
    }
    const entries = await db.getLeaderboard(game);
    return sendJson(res, 200, {
      game,
      rule: GAME_RULES[game],
      entries
    });
  }

  if (pathname.startsWith('/api/admin/')) {
    const auth = await getAuthSession(req);
    if (!auth) return sendJson(res, 401, { error: 'Giriş yapmalısınız.' });
    if (auth.user.role !== 'admin') return sendJson(res, 403, { error: 'Bu işlem için admin yetkisi gereklidir.' });

    if (method === 'GET' && pathname === '/api/admin/users') {
      const now = Date.now();
      const users = await db.listUsers();
      const list = users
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
      const target = await db.findUserById(targetId);
      if (!target) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
      if (target.role === 'admin') return sendJson(res, 400, { error: 'Admin hesabının durumu değiştirilemez.' });

      if (action === 'approve') {
        target.status = 'approved';
        target.approvedAt = Date.now();
      } else {
        target.status = 'rejected';
        target.isOnline = false;
        await db.deleteSessionsByUser(target.id);
      }

      await db.updateUser(target);
      return sendJson(res, 200, { ok: true, user: sanitizeUserForAdmin(target) });
    }

    const deleteMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (method === 'DELETE' && deleteMatch) {
      const targetId = deleteMatch[1];
      if (targetId === auth.user.id) return sendJson(res, 400, { error: 'Kendi hesabınızı silemezsiniz.' });
      const target = await db.findUserById(targetId);
      if (!target) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
      if (target.role === 'admin') return sendJson(res, 400, { error: 'Admin hesabı silinemez.' });

      await db.deleteUser(targetId);
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/admin/messages') {
      const messages = await db.listMessages();
      return sendJson(res, 200, { messages });
    }

    const msgDeleteMatch = pathname.match(/^\/api\/admin\/messages\/([^/]+)$/);
    if (method === 'DELETE' && msgDeleteMatch) {
      await db.deleteMessage(msgDeleteMatch[1]);
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: 'API uç noktası bulunamadı.' });
}

function serveStatic(req, res, pathname) {
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  try { reqPath = decodeURIComponent(reqPath); } catch { res.writeHead(400); return res.end('Bad Request'); }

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

db.init()
  .then(() => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/')) {
        handleApi(req, res, url.pathname).catch(err => {
          console.error('API Error:', err);
          sendJson(res, 500, { error: 'Sunucu hatası oluştu.' });
        });
        return;
      }
      serveStatic(req, res, url.pathname);
    });

    server.listen(PORT, () => {
      console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
      console.log(`Depolama modu: ${HAS_DB ? 'PostgreSQL (DATABASE_URL)' : 'Yerel JSON (data/)'}`);
    });
  })
  .catch(err => {
    console.error('Veritabanı başlatılamadı:', err);
    process.exit(1);
  });
