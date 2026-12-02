const express = require('express');
const { nanoid } = require('nanoid');
const { db } = require('../config/db');
const { requireAuthAPI } = require('../middlewares/auth');
const { urlLimiter, redirectLimiter } = require('../middlewares/limiter');
const { validateAndNormalizeUrl } = require('../utils/validator');

const router = express.Router();
const clickBuffer = new Map();

// Fungsi untuk menyimpan akumulasi klik ke PGlite sekaligus (1 query untuk semua link)
async function flushClicks() {
  if (clickBuffer.size === 0) return;

  const entries = Array.from(clickBuffer.entries());
  clickBuffer.clear();

  const codes = entries.map(([code]) => code);
  const counts = entries.map(([, count]) => count);

  try {
    await db.query(
      `UPDATE urls AS u
       SET clicks = u.clicks + v.inc
       FROM unnest($1::text[], $2::int[]) AS v(code, inc)
       WHERE u.short_code = v.code`,
      [codes, counts]
    );
  } catch (err) {
    console.error('Gagal flush clicks:', err);
    // Kembalikan ke buffer jika gagal agar data klik tidak hilang
    for (const [code, count] of entries) {
      clickBuffer.set(code, (clickBuffer.get(code) || 0) + count);
    }
  }
}

// Jalankan flush otomatis setiap 15 detik
const flushInterval = setInterval(flushClicks, 15000);

// Helper validasi tanggal kadaluwarsa
function parseExpirationDate(expiresAt) {
  if (!expiresAt) return null;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime()) || date <= new Date()) return 'INVALID';
  return date.toISOString();
}

// 1. Pendekkan URL (dengan opsi expiresAt)
router.post('/api/shorten', requireAuthAPI, urlLimiter, async (req, res) => {
  try {
    const validUrl = validateAndNormalizeUrl(req.body.originalUrl, req.get('host'));
    if (!validUrl) return res.status(400).json({ error: 'Format URL tidak valid atau tidak diizinkan' });

    const validExpiry = parseExpirationDate(req.body.expiresAt);
    if (validExpiry === 'INVALID') {
      return res.status(400).json({ error: 'Waktu kedaluwarsa harus di masa depan' });
    }

    const query = `
      WITH user_quota AS (
        SELECT max_links FROM users WHERE id = $3
      ),
      current_usage AS (
        SELECT COUNT(*)::int AS total FROM urls WHERE user_id = $3
      )
      INSERT INTO urls (short_code, original_url, user_id, expires_at)
      SELECT $1, $2, $3, $4
      FROM user_quota, current_usage
      WHERE user_quota.max_links IS NULL 
         OR user_quota.max_links < 0 
         OR current_usage.total < user_quota.max_links
      RETURNING short_code;
    `;

    let result;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const shortCode = nanoid(6);
        result = await db.query(query, [shortCode, validUrl, req.user.id, validExpiry]);
        break;
      } catch (err) {
        if (err.code === '23505' && attempt < 3) continue;
        throw err;
      }
    }

    if (result.rowCount === 0) {
      return res.status(403).json({ error: 'Kuota link penuh. Hapus link lama untuk membuat baru.' });
    }

    res.json({ 
      shortUrl: `${req.protocol}://${req.get('host')}/${result.rows[0].short_code}`, 
      shortCode: result.rows[0].short_code 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menyimpan link' });
  }
});


// 2. Ambil Daftar URL & Profil (sertakan expires_at)
router.get('/api/my-urls', requireAuthAPI, async (req, res) => {
  try {
    const [urlsResult, userResult] = await Promise.all([
      db.query(
        'SELECT id, short_code, original_url, clicks, is_active, expires_at FROM urls WHERE user_id = $1 ORDER BY id DESC',
        [req.user.id]
      ),
      db.query(
        'SELECT username, max_links, created_at FROM users WHERE id = $1',
        [req.user.id]
      )
    ]);

    const urls = urlsResult.rows;
    const user = userResult.rows[0] || {};
    const maxLinks = user.max_links ?? 10;
    const now = new Date();

    const totalLinks = urls.length;
    const activeLinks = urls.filter(u => u.is_active && (!u.expires_at || new Date(u.expires_at) > now)).length;
    const totalClicks = urls.reduce((sum, u) => sum + (u.clicks || 0), 0);

    res.json({
      profile: {
        username: user.username || req.user.username,
        createdAt: user.created_at,
        maxLinks
      },
      stats: { totalLinks, activeLinks, totalClicks },
      urls
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal mengambil data' });
  }
});

router.patch('/api/urls/:id/toggle', requireAuthAPI, async (req, res) => {
  try {
    const result = await db.query(
      'UPDATE urls SET is_active = NOT is_active WHERE id = $1 AND user_id = $2 RETURNING id, is_active',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Link tidak ditemukan' });
    res.json({ message: 'Status diperbarui', is_active: result.rows[0].is_active });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal mengubah status link' });
  }
});

// 4. Edit URL & Masa Berlaku
router.put('/api/urls/:id', requireAuthAPI, urlLimiter, async (req, res) => {
  try {
    const validUrl = validateAndNormalizeUrl(req.body.originalUrl, req.get('host'));
    if (!validUrl) return res.status(400).json({ error: 'Format URL baru tidak valid' });

    const validExpiry = parseExpirationDate(req.body.expiresAt);
    if (validExpiry === 'INVALID') {
      return res.status(400).json({ error: 'Waktu kedaluwarsa harus di masa depan' });
    }

    const result = await db.query(
      'UPDATE urls SET original_url = $1, expires_at = $2 WHERE id = $3 AND user_id = $4 RETURNING id',
      [validUrl, validExpiry, req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Link tidak ditemukan' });
    res.json({ message: 'URL diperbarui' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memperbarui URL' });
  }
});

router.delete('/api/urls/:id', requireAuthAPI, async (req, res) => {
  try {
    // Karena hard delete, kuota user otomatis berkurang tanpa perlu logic tambahan
    const result = await db.query(
      'DELETE FROM urls WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Link tidak ditemukan' });
    res.json({ message: 'Link berhasil dihapus' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menghapus link' });
  }
});

// 4. Redirect (Cek status aktif & kedaluwarsa)
router.get('/:code', redirectLimiter, async (req, res) => {
  try {
    const { code } = req.params;
    if (code === 'favicon.ico') return res.status(204).end();

    const check = await db.query(
      'SELECT original_url, is_active, expires_at FROM urls WHERE short_code = $1',
      [code]
    );
    if (check.rows.length === 0) return res.status(404).send('<h1>404 - Link tidak ditemukan</h1>');

    const urlData = check.rows[0];
    if (!urlData.is_active) return res.status(410).send('<h1>410 - Link telah dinonaktifkan</h1>');

    if (urlData.expires_at && new Date(urlData.expires_at) <= new Date()) {
      return res.status(410).send('<h1>410 - Link telah kedaluwarsa</h1>');
    }

    clickBuffer.set(code, (clickBuffer.get(code) || 0) + 1);
    return res.redirect(302, urlData.original_url);
  } catch (err) {
    console.error(err);
    res.status(500).send('Terjadi kesalahan server');
  }
});

// Export flushClicks & flushInterval agar bisa dipanggil saat server mati
module.exports = { router, flushClicks, flushInterval };