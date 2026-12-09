const { Pool, types } = require('pg');
const config = require('./config');

// Return DATE columns as 'YYYY-MM-DD' strings. Converting them to JS Date
// objects shifts them by the server's time zone offset.
types.setTypeParser(1082, (v) => v);
// NUMERIC (money) and BIGINT (COUNT) as JS numbers
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });

pool.on('error', (err) => console.error('Unexpected PostgreSQL pool error', err));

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
