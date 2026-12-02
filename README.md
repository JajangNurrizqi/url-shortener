# URL Shortener

Aplikasi pemendek tautan (URL Shortener) berbasis Node.js, Express, dan PGlite (PostgreSQL lokal) yang dilengkapi dengan sistem autentikasi pengguna, manajemen kuota tautan, QR Code generator, waktu kedaluwarsa tautan, serta antarmuka modern berbasis Bootstrap 6.

## Fitur Utama

- **Autentikasi Pengguna:** Registrasi, login, logout berbasis cookie HTTP-only JWT, dan ganti password.
- **Pemendek Tautan & Manajemen:** Pembuatan short link, pengaturan waktu kedaluwarsa otomatis, edit URL tujuan, toggle aktif/nonaktif, dan penghapusan permanen.
- **QR Code Generator:** Pembuatan QR Code instan untuk setiap tautan pendek dan dapat diunduh dalam format PNG.
- **Dashboard & Statistik:** Ringkasan total tautan, tautan aktif, total klik, sisa kuota, serta pencarian dan filter status secara real-time.

## Prasyarat

- [Node.js](https://nodejs.org) (disarankan **v20+** atau **v26 LTS** terbaru)
- npm (otomatis terinstal bersama Node.js)

## Struktur Proyek

```text
url-shortener/
├── src/
│   ├── config/
│   │   └── db.js               # Konfigurasi & skema database PGlite
│   ├── middlewares/
│   │   ├── auth.js             # Verifikasi sesi & token JWT
│   │   └── limiter.js          # Pembatasan laju request (rate limiting)
│   ├── routes/
│   │   ├── authRoutes.js       # Endpoint autentikasi & profil pengguna
│   │   └── urlRoutes.js        # Endpoint pemendek & manajemen URL
│   └── utils/
│       └── validator.js        # Validasi input & keamanan host URL
├── public/
│   ├── index.html              # Halaman dashboard utama
│   ├── login.html              # Halaman login & registrasi
│   └── js/
│       ├── dashboard.js        # Logika interaktif dashboard & Toast notifikasi
│       ├── login.js            # Logika autentikasi frontend
│       └── messages.js         # Konstanta terpusat untuk pesan & notifikasi UI
├── .env.example                # Contoh template environment variables
├── server.js                   # Entry point aplikasi Express
└── package.json
```

## Instalasi

1. **Clone atau masuk ke direktori proyek:**
   ```bash
   cd url-shortener
   ```

2. **Instal semua dependency:**
   ```bash
   npm install
   ```

3. **Konfigurasi Environment Variables:**
   Salin file `.env.example` menjadi `.env`, lalu sesuaikan nilainya:
   ```bash
   cp .env.example .env
   ```
   Contoh isi `.env`:
   ```env
   PORT=3000
   JWT_SECRET=ganti_dengan_kunci_rahasia_yang_panjang_dan_acak
   DB_PATH=./pgdata
   NODE_ENV=development
   ```

## Menjalankan Aplikasi

- **Mode Standar:**
  ```bash
  npm start
  ```

- **Mode Development (Auto-restart saat ada perubahan kode):**
  ```bash
  npm run dev
  ```

Setelah server berjalan, buka browser dan akses:
```text
http://localhost:3000
```
