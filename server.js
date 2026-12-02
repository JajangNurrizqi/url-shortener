require('dotenv').config();

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');

const { db, initDB } = require('./src/config/db');
const { noCache, requireAuthPage } = require('./src/middlewares/auth');
const authRoutes = require('./src/routes/authRoutes');
// Sesuaikan import dari urlRoutes
const { router: urlRoutes, flushClicks, flushInterval } = require('./src/routes/urlRoutes');

const app = express();
// Wajib ditambahkan agar express-rate-limit membaca IP asli user di balik reverse proxy (Nginx/Cloudflare/PaaS)
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET belum diatur di file .env!');
  process.exit(1);
}

// Middleware Global
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://cdn.jsdelivr.net"],
        styleSrc: ["'self'", "https://cdn.jsdelivr.net", "'unsafe-inline'"],
        connectSrc: ["'self'", "https://cdn.jsdelivr.net"],
      },
    },
  })
);
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// Rute Halaman HTML
app.get(['/', '/index.html'], noCache, requireAuthPage, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

app.get('/login.html', noCache, (req, res) => {
  const token = req.cookies.token;
  if (token) {
    try {
      jwt.verify(token, JWT_SECRET);
      return res.redirect('/');
    } catch {
      res.clearCookie('token', { path: '/' });
    }
  }
  res.sendFile(path.join(__dirname, 'public/login.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// Rute API & Redirect
app.use('/api', authRoutes);
app.use('/', urlRoutes);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://jsdelivr.net"],
        styleSrc: ["'self'", "https://jsdelivr.net", "'unsafe-inline'"],
        connectSrc: ["'self'", "https://jsdelivr.net"],
        imgSrc: ["'self'", "data:"], // Wajib untuk menampilkan gambar QR Code
      },
    },
  })
);

let server;

// Jalankan Server
async function startServer() {
  await initDB();
  server = app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

// Graceful Shutdown: Mencegah korupsi PGlite & kehilangan data klik di RAM
async function gracefulShutdown(signal) {
  console.log(`\nMenerima sinyal ${signal}. Menutup server dengan aman...`);
  clearInterval(flushInterval);

  if (server) {
    server.close(async () => {
      try {
        await flushClicks(); // Simpan sisa klik di memori ke DB
        await db.exec('CHECKPOINT;'); // Paksa tulis WAL ke disk
        await db.close(); // Tutup koneksi PGlite secara bersih
        console.log('Database PGlite ditutup dengan aman.');
        process.exit(0);
      } catch (err) {
        console.error('Error saat menutup database:', err);
        process.exit(1);
      }
    });
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

startServer();
