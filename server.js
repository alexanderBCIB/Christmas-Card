const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const DATABASE_URL = process.env.DATABASE_URL || '';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];
const EMOJI_CHOICES = ['🎄', '🎅', '❄️', '⛄', '⭐', '🎁', '🥂', '❤️', '✨', '🕊️'];
const MAX_FILE_MB = 8;
const MAX_FILES = 12;
const MAX_NAME = 60;
const MAX_MESSAGE = 500;

app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// --- database ---
let pool = null;
let dbReady = false;

if (DATABASE_URL) {
  const needsSsl = /rlwy\.net|proxy\.rlwy\.net/.test(DATABASE_URL) || process.env.PGSSL === 'true';
  pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
  pool.on('error', (err) => console.error('Postgres error:', err.message));
}

async function initDb() {
  if (!pool) {
    console.log('DATABASE_URL is not set. Replies and photos are off.');
    return;
  }
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS replies (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          message TEXT NOT NULL,
          emoji TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS photos (
          id TEXT PRIMARY KEY,
          filename TEXT NOT NULL,
          mime TEXT NOT NULL,
          size BIGINT NOT NULL,
          data TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      dbReady = true;
      console.log('Postgres ready.');
      return;
    } catch (err) {
      console.error(`Postgres not ready (attempt ${attempt}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.error('Could not connect to Postgres.');
}

// --- auth (HTTP Basic for /admin and /api/admin) ---
function checkAuth(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Admin is off. Set ADMIN_PASSWORD.' });
  }
  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');
  if (scheme === 'Basic' && encoded) {
    const given = Buffer.from(encoded, 'base64').toString('utf8');
    const expected = `${ADMIN_USER}:${ADMIN_PASSWORD}`;
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return next();
    }
  }
  res.set('WWW-Authenticate', 'Basic realm="Christmas Card Admin", charset="UTF-8"');
  return res.status(401).json({ error: 'Login needed.' });
}

// Simple in-memory rate limit for replies: 10 per 10 minutes per IP.
const replyHits = new Map();
function allowReply(ip) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const hits = (replyHits.get(ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= 10) return false;
  hits.push(now);
  replyHits.set(ip, hits);
  return true;
}

// --- upload ---
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_FILES },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('Only JPEG, PNG, GIF, WebP and AVIF images are allowed.'));
  },
});

function handleUpload(req, res, next) {
  upload.array('photos', MAX_FILES)(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? `Each image must be ${MAX_FILE_MB} MB or smaller.`
        : err.message || 'Upload failed.';
      return res.status(400).json({ error: msg });
    }
    return next();
  });
}

// --- public API ---
app.get('/api/photos', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!dbReady) return res.json({ photos: [] });
  try {
    const { rows } = await pool.query(
      'SELECT id, filename FROM photos ORDER BY created_at ASC, id ASC'
    );
    return res.json({ photos: rows.map((r) => ({ id: r.id, filename: r.filename, url: '/uploads/' + r.id })) });
  } catch (err) {
    console.error('List photos error:', err.message);
    return res.status(500).json({ error: 'Could not load photos.' });
  }
});

app.get('/uploads/:id', async (req, res) => {
  if (!dbReady) return res.status(404).end();
  try {
    const { rows } = await pool.query('SELECT mime, data FROM photos WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).end();
    const photo = rows[0];
    res.set('Content-Type', photo.mime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(Buffer.from(photo.data, 'base64'));
  } catch (err) {
    console.error('Get photo error:', err.message);
    return res.status(500).end();
  }
});

app.post('/api/replies', async (req, res) => {
  if (!dbReady) {
    return res.status(503).json({ error: 'Replies are off until the database is connected.' });
  }
  if (!allowReply(req.ip)) {
    return res.status(429).json({ error: 'Too many replies. Please wait a few minutes and try again.' });
  }
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, MAX_NAME) : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const emoji = typeof body.emoji === 'string' && EMOJI_CHOICES.includes(body.emoji) ? body.emoji : '';

  if (!name) return res.status(400).json({ error: 'Please add your name.' });
  if (!message) return res.status(400).json({ error: 'Please write a short message.' });
  if (message.length > MAX_MESSAGE) {
    return res.status(400).json({ error: `Please keep the message to ${MAX_MESSAGE} characters or less.` });
  }

  try {
    const { rows } = await pool.query(
      'INSERT INTO replies (name, message, emoji) VALUES ($1, $2, $3) RETURNING id, created_at',
      [name, message, emoji]
    );
    return res.status(201).json({ ok: true, reply: { id: rows[0].id, name, message, emoji, created_at: rows[0].created_at } });
  } catch (err) {
    console.error('Save reply error:', err.message);
    return res.status(500).json({ error: 'Could not save your reply. Please try again.' });
  }
});

// --- admin API ---
app.get('/api/admin/photos', checkAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!dbReady) return res.status(503).json({ error: 'Database is not connected.' });
  try {
    const { rows } = await pool.query(
      'SELECT id, filename, size FROM photos ORDER BY created_at ASC, id ASC'
    );
    return res.json({ photos: rows.map((r) => ({ id: r.id, filename: r.filename, size: Number(r.size) })) });
  } catch (err) {
    console.error('Admin list photos error:', err.message);
    return res.status(500).json({ error: 'Could not load photos.' });
  }
});

app.post('/api/admin/photos', checkAuth, handleUpload, async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: 'Database is not connected.' });
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'Choose at least one image.' });
  try {
    for (const file of files) {
      const id = crypto.randomUUID();
      const filename = path.basename(file.originalname || 'photo').slice(0, 200);
      await pool.query(
        'INSERT INTO photos (id, filename, mime, size, data) VALUES ($1, $2, $3, $4, $5)',
        [id, filename, file.mimetype, file.size, file.buffer.toString('base64')]
      );
    }
    return res.status(201).json({ uploaded: files.length });
  } catch (err) {
    console.error('Save photo error:', err.message);
    return res.status(500).json({ error: 'Could not save the photos. Please try again.' });
  }
});

app.delete('/api/admin/photos/:id', checkAuth, async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: 'Database is not connected.' });
  try {
    const result = await pool.query('DELETE FROM photos WHERE id = $1', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Photo not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete photo error:', err.message);
    return res.status(500).json({ error: 'Could not delete the photo.' });
  }
});

app.get('/api/admin/replies', checkAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!dbReady) return res.status(503).json({ error: 'Database is not connected.' });
  try {
    const { rows } = await pool.query(
      'SELECT id, name, message, emoji, created_at FROM replies ORDER BY created_at DESC, id DESC LIMIT 200'
    );
    const countRes = await pool.query('SELECT COUNT(*)::int AS total FROM replies');
    return res.json({ replies: rows, total: countRes.rows[0].total });
  } catch (err) {
    console.error('Admin list replies error:', err.message);
    return res.status(500).json({ error: 'Could not load replies.' });
  }
});

// --- static files ---
app.use('/admin', checkAuth, express.static(path.join(__dirname, 'admin')));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => res.json({ ok: true, db: dbReady }));

app.listen(PORT, () => {
  console.log(`Christmas card running on port ${PORT}`);
  initDb();
});
