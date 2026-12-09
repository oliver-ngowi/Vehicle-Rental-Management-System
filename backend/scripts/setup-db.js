/**
 * Creates the database (if needed) and runs the SQL files in /database:
 *   01_schema.sql, 02_rules_and_views.sql, 03_seed.sql
 *
 *   npm run db:setup          create + load (refuses if tables already exist)
 *   npm run db:reset          DROP the database and rebuild it from scratch
 *   npm run db:setup -- --no-seed   schema only, no sample data
 *   npm run db:upgrade        add the customer portal to an older database (keeps data)
 *   npm run db:photos         add the real vehicle photos to an existing database (keeps data)
 */
require('dotenv').config({ quiet: true, path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const reset = process.argv.includes('--reset');
const seed = !process.argv.includes('--no-seed');
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Copy backend/.env.example to backend/.env first.');
  process.exit(1);
}

const target = new URL(url);
const dbName = decodeURIComponent(target.pathname.replace(/^\//, ''));
if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
  console.error(`Database name "${dbName}" should contain only letters, digits and underscores.`);
  process.exit(1);
}
const admin = new URL(url);
admin.pathname = '/postgres';

const sqlFile = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'database', f), 'utf8');

/** Adds the customer portal to a database created before it existed. Keeps all data. */
async function upgrade() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const { rows } = await db.query(
      `SELECT to_regclass('public.booking') AS booking, to_regclass('public.customer_account') AS portal`,
    );
    if (!rows[0].booking) {
      console.log('The database has no tables yet. Run "npm run db:setup" instead.');
      return;
    }
    if (rows[0].portal) {
      console.log('This database already has the customer portal. Nothing to do.');
      return;
    }
    console.log(`Upgrading ${dbName} (all existing data is kept) ...`);
    await db.query('BEGIN');
    try {
      await db.query(sqlFile('05_upgrade_customer_portal.sql'));
      await db.query(sqlFile('02_rules_and_views.sql'));
      await db.query(sqlFile('06_vehicle_photos.sql'));
      await db.query('COMMIT');
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    }
    console.log('Upgrade complete: customer accounts, extras and online bookings are ready.');
    console.log('Customer sign-in: james.carter@example.com / Password123! (if the demo customers exist)');
  } finally {
    await db.end();
  }
}

/** Gives vehicles without a photo the real photos in frontend/public/cars. */
async function photos() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const r = await db.query(sqlFile('06_vehicle_photos.sql'));
    console.log(`Vehicle photos added: ${r.rowCount} vehicle(s) updated.`);
  } finally {
    await db.end();
  }
}

async function main() {
  if (process.argv.includes('--upgrade')) return upgrade();
  if (process.argv.includes('--photos')) return photos();
  const server = new Client({ connectionString: admin.toString() });
  await server.connect();
  const exists = (await server.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])).rowCount > 0;
  if (exists && reset) {
    console.log(`Dropping database ${dbName} ...`);
    await server.query(`DROP DATABASE ${dbName} WITH (FORCE)`);
  }
  if (!exists || reset) {
    console.log(`Creating database ${dbName} ...`);
    await server.query(`CREATE DATABASE ${dbName}`);
  }
  await server.end();

  const db = new Client({ connectionString: url });
  await db.connect();
  const hasTables = (await db.query(`SELECT to_regclass('public.booking') AS t`)).rows[0].t;
  if (hasTables) {
    console.log('Tables already exist. Run "npm run db:reset" to rebuild the database (this deletes all data).');
    await db.end();
    return;
  }
  const files = ['01_schema.sql', '02_rules_and_views.sql', ...(seed ? ['03_seed.sql', '06_vehicle_photos.sql'] : [])];
  for (const f of files) {
    process.stdout.write(`Running ${f} ... `);
    await db.query(sqlFile(f));
    console.log('done');
  }
  const counts = await db.query(`
    SELECT (SELECT COUNT(*) FROM VEHICLE) AS vehicles, (SELECT COUNT(*) FROM CUSTOMER) AS customers,
           (SELECT COUNT(*) FROM BOOKING) AS bookings, (SELECT COUNT(*) FROM EMPLOYEE) AS employees`);
  console.log('Database ready:', counts.rows[0]);
  if (seed) console.log('Sign in with admin@vrms.test / Password123!');
  await db.end();
}

main().catch((err) => {
  console.error('\nDatabase setup failed:', err.message);
  if (err.code === '28P01') console.error('Check the username/password in DATABASE_URL (backend/.env).');
  if (err.code === 'ECONNREFUSED') console.error('Is PostgreSQL running on the host/port in DATABASE_URL?');
  process.exit(1);
});
