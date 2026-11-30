require('dotenv').config();

const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { PGlite } = require('@electric-sql/pglite');
const { nanoid } = require('nanoid');

const app = express();
app.use(express.json());
app.use(cookieParser()); // <-- Tambahan untuk membaca cookie

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const DB_PATH = process.env.DB_PATH || './pgdata';

if (!JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET belum diatur di file .env!');
  process.exit(1);
}

const db = new PGlite(DB_PATH);

async function initDB() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(20) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS urls (
      id SERIAL PRIMARY KEY,
      short_code VARCHAR(10) UNIQUE NOT NULL,
      original_url TEXT NOT NULL,
      clicks INT DEFAULT 0,
      is_active BOOLEAN DEFAULT TRUE,
      user_id INT REFERENCES users(id) ON DELETE SET NULL
    );
  `);
}


// ==========================================
// MIDDLEWARE PROTEKSI HALAMAN & API
// ==========================================

// 1. Proteksi Halaman HTML (Redirect ke /login.html jika belum login)
function requireAuthPage(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login.html');

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      res.clearCookie('token');
      return res.redirect('/login.html');
    }
    req.user = user;
    next();
  });
}

// 2. Proteksi Endpoint API (Kirim status 401 JSON jika belum login)
function requireAuthAPI(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Silakan login terlebih dahulu' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Sesi habis, silakan login ulang' });
    req.user = user;
    next();
  });
}

// Middleware tambahan: Paksa browser agar TIDAK men-cache halaman HTML
function noCache(req, res, next) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
}

// ==========================================
// RUTE HALAMAN (WAJIB DI ATAS express.static)
// ==========================================

// Halaman utama: Cek login dulu. Jika belum, redirect ke /login.html
app.get(['/', '/index.html'], noCache, requireAuthPage, (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Halaman login: Jika sudah login, langsung lempar ke halaman utama '/'
app.get('/login.html', noCache, (req, res) => {
  const token = req.cookies.token;
  if (token) {
    try {
      jwt.verify(token, JWT_SECRET);
      return res.redirect('/');
    } catch (e) {
      res.clearCookie('token', { path: '/' });
    }
  }
  res.sendFile(path.join(__dirname, '../public/login.html'));
});

// Sajikan file statis lainnya (CSS, JS, gambar)
app.use(express.static(path.join(__dirname, '../public')));

// ==========================================
// ENDPOINT AUTENTIKASI (REGISTER, LOGIN, LOGOUT)
// ==========================================

// Endpoint baru untuk mengecek status login dari frontend
app.get('/api/me', requireAuthAPI, (req, res) => {
  res.json({ authenticated: true, user: req.user });
});

app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username dan password wajib diisi' });
    if (username.length > 20) return res.status(400).json({ error: 'Username maksimal 20 karakter' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id, username',
      [username, hashedPassword]
    );

    res.status(201).json({ message: 'Registrasi berhasil', user: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Username sudah terdaftar' });
    console.error(err);
    res.status(500).json({ error: 'Gagal mendaftarkan user' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username dan password wajib diisi' });

    const result = await db.query('SELECT * FROM users WHERE username = $1', [username]);
    if (result.rows.length === 0) return res.status(401).json({ error: 'Username atau password salah' });

    const user = result.rows[0];
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) return res.status(401).json({ error: 'Username atau password salah' });

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });

    // Tambahkan path: '/' dan sameSite: 'lax' agar cookie selalu terbaca di semua halaman
    res.cookie('token', token, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    res.json({ message: 'Login berhasil' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan saat login' });
  }
});


// Endpoint Logout
app.post('/api/logout', (req, res) => {
  res.clearCookie('token', { path: '/' });
  res.json({ message: 'Logout berhasil' });
});

// ==========================================
// ENDPOINT SHORT URL
// ==========================================

app.post('/api/shorten', requireAuthAPI, async (req, res) => {
  try {
    let { originalUrl } = req.body;
    if (!originalUrl) return res.status(400).json({ error: 'URL wajib diisi' });

    if (!/^https?:\/\//i.test(originalUrl)) {
      originalUrl = 'https://' + originalUrl;
    }

    const shortCode = nanoid(6);
    await db.query(
      'INSERT INTO urls (short_code, original_url, user_id) VALUES ($1, $2, $3)',
      [shortCode, originalUrl, req.user.id]
    );

    const shortUrl = `http://${req.headers.host}/${shortCode}`;
    res.json({ shortUrl, shortCode });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menyimpan link' });
  }
});
// 1. Ambil Daftar URL Milik User
app.get('/api/my-urls', requireAuthAPI, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, short_code, original_url, clicks, is_active FROM urls WHERE user_id = $1 ORDER BY id DESC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal mengambil daftar link' });
  }
});

// 2. Toggle Aktif / Nonaktif Short URL
app.patch('/api/urls/:id/toggle', requireAuthAPI, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      'UPDATE urls SET is_active = NOT is_active WHERE id = $1 AND user_id = $2 RETURNING id, is_active',
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Link tidak ditemukan atau bukan milik Anda' });
    }

    res.json({ message: 'Status link diperbarui', is_active: result.rows[0].is_active });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal mengubah status link' });
  }
});

// 3. Edit URL Tujuan
app.put('/api/urls/:id', requireAuthAPI, async (req, res) => {
  try {
    const { id } = req.params;
    let { originalUrl } = req.body;

    if (!originalUrl) {
      return res.status(400).json({ error: 'URL tujuan baru wajib diisi' });
    }

    if (!/^https?:\/\//i.test(originalUrl)) {
      originalUrl = 'https://' + originalUrl;
    }

    const result = await db.query(
      'UPDATE urls SET original_url = $1 WHERE id = $2 AND user_id = $3 RETURNING id, original_url',
      [originalUrl, id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Link tidak ditemukan atau bukan milik Anda' });
    }

    // Gunakan result.rows[0]
    res.json({ message: 'URL tujuan berhasil diperbarui', url: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memperbarui URL' });
  }
});

// 4. Hapus Permanen Short URL
app.delete('/api/urls/:id', requireAuthAPI, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      'DELETE FROM urls WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Link tidak ditemukan atau bukan milik Anda' });
    }

    res.json({ message: 'Link berhasil dihapus' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menghapus link' });
  }
});

// 5. Redirect Short URL
app.get('/:code', async (req, res) => {
  try {
    const { code } = req.params;
    if (code === 'favicon.ico') return res.status(204).end();

    const check = await db.query(
      'SELECT original_url, is_active FROM urls WHERE short_code = $1',
      [code]
    );

    if (check.rows.length === 0) {
      return res.status(404).send('<h1>404 - Link tidak ditemukan</h1>');
    }

    const urlData = check.rows[0];

    if (!urlData.is_active) {
      return res.status(410).send('<h1>410 - Link ini telah dinonaktifkan oleh pemiliknya</h1>');
    }

    await db.query('UPDATE urls SET clicks = clicks + 1 WHERE short_code = $1', [code]);
    return res.redirect(302, urlData.original_url);
  } catch (err) {
    console.error(err);
    res.status(500).send('Terjadi kesalahan server');
  }
});



async function startServer() {
  await initDB();
  app.listen(PORT, () => {
    console.log(`Server lokal + PGlite berjalan di http://localhost:${PORT}`);
  });
}

startServer();
