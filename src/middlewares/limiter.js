const rateLimit = require('express-rate-limit');

const createRateLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message,
  });

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' },
});

const urlLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Batas pembuatan/perubahan link tercapai. Coba lagi nanti.' },
});

// Limiter khusus untuk rute redirect agar mencegah spam atau serangan DDoS, dengan batas lebih tinggi karena redirect biasanya lebih sering diakses
const redirectLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: '<h1>429 - Terlalu banyak permintaan</h1><p>Silakan coba beberapa saat lagi.</p>',
});

module.exports = { authLimiter, urlLimiter, redirectLimiter };
