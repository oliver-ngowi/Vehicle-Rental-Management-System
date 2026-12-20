const { Pool, types } = require('pg');
const config = require('./config');

// Return DATE columns as 'YYYY-MM-DD' strings. Converting them to JS Date
// objects shifts them by the server's time zone offset.
types.setTypeParser(1082, (v) => v);
// NUMERIC (money) and BIGINT (COUNT) as JS numbers
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

// On Vercel every function instance has its own pool, so keep each pool small
// and close idle connections quickly; use the provider's *pooled* connection
// string there. Locally one long-lived pool is shared.
const serverless = !!process.env.VERCEL;

function createPool() {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: serverless ? 3 : 10,
    idleTimeoutMillis: serverless ? 5000 : 30000,
  });
  pool.on('error', (err) => console.error('Unexpected PostgreSQL pool error', err));
  return pool;
}

// `next dev` reloads modules when files change; reuse the pool instead of
// opening a new one each time.
const pool = globalThis.__vrmsPool || (globalThis.__vrmsPool = createPool());

async function query(text, params) {
  return pool.query(text, params);
}

/** Run fn(client) inside BEGIN/COMMIT; ROLLBACK on any error. */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
