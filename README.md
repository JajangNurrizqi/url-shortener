# URL Shortener

Aplikasi pemendek tautan (URL Shortener) berbasis Node.js, Express, dan PGlite (PostgreSQL lokal) yang dilengkapi dengan sistem autentikasi pengguna.

## Prasyarat

- [Node.js](https://nodejs.org) (disarankan versi 18 atau terbaru)
- npm (otomatis terinstal bersama Node.js)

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
   Buat file `.env` di folder utama proyek (sejajar dengan `package.json`), lalu isi dengan konfigurasi berikut:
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
