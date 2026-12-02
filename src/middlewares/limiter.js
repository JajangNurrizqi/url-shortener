const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' }
});

const urlLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Batas pembuatan/perubahan link tercapai. Coba lagi nanti.' }
});

// Limiter baru khusus untuk rute redirect (GET /:code)
const redirectLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 menit
  max: 120, // Maksimal 120 klik per menit per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: '<h1>429 - Terlalu banyak permintaan</h1><p>Silakan coba beberapa saat lagi.</p>'
});

module.exports = { authLimiter, urlLimiter, redirectLimiter };
