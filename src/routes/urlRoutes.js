const express = require('express');
const { nanoid } = require('nanoid');
const { db } = require('../config/db');
const { requireAuthAPI } = require('../middlewares/auth');
const { urlLimiter } = require('../middlewares/limiter');
const { validateAndNormalizeUrl } = require('../utils/validator');

const router = express.Router();

// API CRUD URL
router.post('/api/shorten', requireAuthAPI, urlLimiter, async (req, res) => {
  try {
    const validUrl = validateAndNormalizeUrl(req.body.originalUrl);
    if (!validUrl) return res.status(400).json({ error: 'Format URL tidak valid atau tidak diizinkan' });

    const shortCode = nanoid(6);
    await db.query(
      'INSERT INTO urls (short_code, original_url, user_id) VALUES ($1, $2, $3)',
      [shortCode, validUrl, req.user.id]
    );

    res.json({ shortUrl: `http://${req.headers.host}/${shortCode}`, shortCode });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menyimpan link' });
  }
});

router.get('/api/my-urls', requireAuthAPI, async (req, res) => {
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

router.put('/api/urls/:id', requireAuthAPI, urlLimiter, async (req, res) => {
  try {
    const validUrl = validateAndNormalizeUrl(req.body.originalUrl);
    if (!validUrl) return res.status(400).json({ error: 'Format URL baru tidak valid' });

    const result = await db.query(
      'UPDATE urls SET original_url = $1 WHERE id = $2 AND user_id = $3 RETURNING id, original_url',
      [validUrl, req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Link tidak ditemukan' });
    res.json({ message: 'URL diperbarui', url: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memperbarui URL' });
  }
});

router.delete('/api/urls/:id', requireAuthAPI, async (req, res) => {
  try {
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

router.get('/:code', async (req, res) => {
  try {
    const { code } = req.params;
    if (code === 'favicon.ico') return res.status(204).end();

    const check = await db.query('SELECT original_url, is_active FROM urls WHERE short_code = $1', [code]);
    if (check.rows.length === 0) return res.status(404).send('<h1>404 - Link tidak ditemukan</h1>');

    const urlData = check.rows[0];
    if (!urlData.is_active) return res.status(410).send('<h1>410 - Link telah dinonaktifkan</h1>');

    await db.query('UPDATE urls SET clicks = clicks + 1 WHERE short_code = $1', [code]);
    return res.redirect(302, urlData.original_url);
  } catch (err) {
    console.error(err);
    res.status(500).send('Terjadi kesalahan server');
  }
});

module.exports = router;
