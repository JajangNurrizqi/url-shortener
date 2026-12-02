const { PGlite } = require('@electric-sql/pglite');

const DB_PATH = process.env.DB_PATH || './pgdata';

// Batasi penggunaan RAM internal PGlite agar stabil jika memakai VPS/Container kecil
// const db = new PGlite(DB_PATH, {
//   initialMemory: 64 * 1024 * 1024, // Mulai dari 64MB
// });
const db = new PGlite(DB_PATH);

async function initDB() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        max_links INT DEFAULT 10,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS urls (
        id SERIAL PRIMARY KEY,
        short_code VARCHAR(10) UNIQUE NOT NULL,
        original_url TEXT NOT NULL,
        clicks INT DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        expires_at TIMESTAMPTZ NULL,
        user_id INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- Migrasi aman jika tabel urls sudah ada sebelumnya
    ALTER TABLE urls ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP NULL;

    CREATE INDEX IF NOT EXISTS idx_urls_user_id ON urls(user_id);
  `);

  // Bersihkan sampah data (dead tuples) saat startup
  await db.exec('VACUUM ANALYZE;');
}

module.exports = { db, initDB };
