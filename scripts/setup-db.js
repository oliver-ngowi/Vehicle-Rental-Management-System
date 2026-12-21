/**
 * Prepares the PostgreSQL database named in DATABASE_URL (from .env.local or
 * .env) by running the SQL files in /database:
 *   01_schema.sql, 02_rules_and_views.sql, 07_lock_api_access.sql, 03_seed.sql, 06_vehicle_photos.sql
 *
 * Works with a local PostgreSQL and with hosted ones (Neon, Supabase ...):
 * the database is created only if it does not exist yet and the user may
 * create databases; otherwise the existing (empty) database is used.
 *
 *   npm run db:setup                 load schema + demo data (refuses if tables already exist)
 *   npm run db:reset                 drop this app's tables, views and functions, then reload
 *   npm run db:setup -- --no-seed    schema only, no demo data
 *   npm run db:upgrade               add the customer portal to an older database (keeps data)
 *   npm run db:photos                add the real vehicle photos to an existing database (keeps data)
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
// Same files Next.js reads; the first one that sets a variable wins
require('dotenv').config({ quiet: true, path: [path.join(root, '.env.local'), path.join(root, '.env')] });
const { Client } = require('pg');
const { databaseUrl } = require('../server/dbUrl');

const reset = process.argv.includes('--reset');
const seed = !process.argv.includes('--no-seed');
const url = databaseUrl();
if (!url) {
  console.error('DATABASE_URL (or POSTGRES_URL) is not set. Copy .env.example to .env.local and fill it in.');
  process.exit(1);
}

const target = new URL(url);
const dbName = decodeURIComponent(target.pathname.replace(/^\//, ''));
if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
  console.error(`Database name "${dbName}" should contain only letters, digits and underscores.`);
  process.exit(1);
}

const sqlFile = (f) => fs.readFileSync(path.join(root, 'database', f), 'utf8');

// Everything the SQL files create (PostgreSQL folds the names to lower case).
// A reset drops only these, so it is safe on a shared or hosted database.
const APP_VIEWS = ['vw_active_rentals', 'vw_available_vehicles', 'vw_booking_summary'];
const APP_TABLES = [
  'booking_extra', 'payment', 'rental', 'maintenance', 'booking', 'extra', 'customer_account',
  'driver_license', 'customer', 'user_account', 'employee', 'staff_role', 'vehicle', 'vehicle_category',
];
const APP_FUNCTIONS = [
  'fn_available_vehicles', 'fn_block_history_delete', 'fn_booking_extra_rules', 'fn_booking_rules',
  'fn_maintenance_rules', 'fn_rental_before_insert', 'fn_rental_sync_status',
];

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
      await db.query(sqlFile('07_lock_api_access.sql'));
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

/** Gives vehicles without a photo the real photos in public/cars. */
async function photos() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    // The file holds two statements: photos, then colours that match the photos
    const [photosSet, coloursFixed] = [].concat(await db.query(sqlFile('06_vehicle_photos.sql')));
    console.log(`Vehicle photos added: ${photosSet.rowCount} vehicle(s).`);
    if (coloursFixed) console.log(`Colours corrected to match the photos: ${coloursFixed.rowCount} vehicle(s).`);
  } finally {
    await db.end();
  }
}

/** Connects to the target database, creating it first if it does not exist. */
async function connectOrCreate() {
  const db = new Client({ connectionString: url });
  try {
    await db.connect();
    return db;
  } catch (err) {
    if (err.code !== '3D000') throw err; // 3D000 = database does not exist
  }
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const server = new Client({ connectionString: admin.toString() });
  await server.connect();
  try {
    console.log(`Creating database ${dbName} ...`);
    await server.query(`CREATE DATABASE ${dbName}`);
  } finally {
    await server.end();
  }
  const created = new Client({ connectionString: url });
  await created.connect();
  return created;
}

async function dropAppObjects(db) {
  console.log(`Removing this app's tables, views and functions from ${dbName} ...`);
  await db.query('BEGIN');
  try {
    await db.query(`DROP VIEW IF EXISTS ${APP_VIEWS.join(', ')} CASCADE`);
    await db.query(`DROP TABLE IF EXISTS ${APP_TABLES.join(', ')} CASCADE`);
    for (const fn of APP_FUNCTIONS) await db.query(`DROP FUNCTION IF EXISTS ${fn} CASCADE`);
    await db.query('COMMIT');
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  }
}

async function main() {
  if (process.argv.includes('--upgrade')) return upgrade();
  if (process.argv.includes('--photos')) return photos();

  const db = await connectOrCreate();
  try {
    if (reset) await dropAppObjects(db);
    const hasTables = (await db.query(`SELECT to_regclass('public.booking') AS t`)).rows[0].t;
    if (hasTables) {
      console.log('Tables already exist. Run "npm run db:reset" to rebuild them (this deletes all data).');
      return;
    }
    // 07 keeps the data away from hosted platforms' automatic REST APIs (Supabase)
    const files = ['01_schema.sql', '02_rules_and_views.sql', '07_lock_api_access.sql', ...(seed ? ['03_seed.sql', '06_vehicle_photos.sql'] : [])];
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
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error('\nDatabase setup failed:', err.message);
  if (err.code === '28P01') console.error('Check the username/password in DATABASE_URL (.env.local).');
  if (err.code === 'ECONNREFUSED') console.error('Is PostgreSQL running on the host/port in DATABASE_URL?');
  if (err.code === '42501') console.error('The database user lacks a permission. Create the database in your provider\'s dashboard, then run this again.');
  process.exit(1);
});
