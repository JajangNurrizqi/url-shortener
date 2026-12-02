const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../config/db');
const { authLimiter } = require('../middlewares/limiter');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET;
const IS_PROD = process.env.NODE_ENV === 'production';

// Dummy hash bcrypt untuk menyamakan waktu komputasi saat username tidak ditemukan (mencegah Timing Attack)
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

// ==========================================
// 1. CEK STATUS SESI LOGIN (Bebas log 401)
// ==========================================
router.get('/me', (req, res) => {
  const token = req.cookies.token;
  if (!token) {
    return res.json({ authenticated: false });
  }

  try {
    const user = jwt.verify(token, JWT_SECRET);
    return res.json({ authenticated: true, user });
  } catch {
    res.clearCookie('token', { path: '/' });
    return res.json({ authenticated: false });
  }
});

// ==========================================
// 2. REGISTER AKUN BARU (Anti-Enumeration)
// ==========================================
router.post('/register', authLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Format input tidak valid' });
    }

    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername.length < 3 || cleanUsername.length > 100) {
      return res.status(400).json({ error: 'Username atau email harus 3–100 karakter' });
    }
    if (!/^[a-zA-Z0-9._+@-]+$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Format username atau email tidak valid' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password minimal 8 karakter' });
    }

    // Hash password terlebih dahulu agar waktu komputasi tetap sama meskipun akun sudah ada
    const hashedPassword = await bcrypt.hash(password, 10);

    await db.query(
      'INSERT INTO users (username, password) VALUES ($1, $2)',
      [cleanUsername, hashedPassword]
    );

    return res.status(200).json({
      message: 'Permintaan pendaftaran diproses. Silakan lanjutkan login jika akun tersedia.'
    });
  } catch (err) {
    // Jika username/email sudah terdaftar (kode error PostgreSQL 23505),
    // kembalikan respons 200 & pesan yang IDENTIK untuk mencegah Username Enumeration
    if (err.code === '23505') {
      return res.status(200).json({
        message: 'Permintaan pendaftaran diproses. Silakan lanjutkan login jika akun tersedia.'
      });
    }
    console.error(err);
    return res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// ==========================================
// 3. LOGIN (Anti-Enumeration & Anti-Timing Attack)
// ==========================================
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username dan password wajib diisi' });
    }

    const result = await db.query(
      'SELECT * FROM users WHERE username = $1',
      [username.trim().toLowerCase()]
    );

    const user = result.rows[0] || null;

    // Selalu jalankan bcrypt.compare() meskipun user null agar waktu respons konstan
    const hashToCompare = user ? user.password : DUMMY_HASH;
    const isPasswordValid = await bcrypt.compare(password, hashToCompare);

    if (!user || !isPasswordValid) {
      return res.status(401).json({ error: 'Username atau password salah' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: 'strict',
      path: '/',
      maxAge: 2 * 60 * 60 * 1000 // 2 jam
    });

    return res.json({ message: 'Login berhasil' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Terjadi kesalahan saat login' });
  }
});

// ==========================================
// 4. LOGOUT
// ==========================================
router.post('/logout', (req, res) => {
  res.clearCookie('token', { path: '/' });
  return res.json({ message: 'Logout berhasil' });
});

module.exports = router;
