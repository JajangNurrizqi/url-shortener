const { PGlite } = require('@electric-sql/pglite');

const DB_PATH = process.env.DB_PATH || './pgdata';
const db = new PGlite(DB_PATH);

async function initDB() {
    await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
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

module.exports = { db, initDB };
