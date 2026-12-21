// Works out the PostgreSQL connection string for the app and for
// scripts/setup-db.js.
//
// - DATABASE_URL is used if set. Vercel's Supabase and Neon integrations fill
//   in POSTGRES_URL instead (their pooled connection), so that is accepted too.
// - Hosted databases (Supabase, Neon ...) ask for `sslmode=require`. The pg
//   driver currently treats that as "verify the certificate against public
//   authorities", which fails on Supabase with "self-signed certificate in
//   certificate chain". `uselibpqcompat=true` gives the standard PostgreSQL
//   meaning instead: the connection is encrypted. Use sslmode=verify-full
//   (with the provider's CA certificate) if you need the certificate checked.

function rawDatabaseUrl(env = process.env) {
  return env.DATABASE_URL || env.POSTGRES_URL || '';
}

function withSslCompat(url) {
  if (!url) return url;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return url; // not a URL (e.g. key=value form): leave it to pg
  }
  const mode = parsed.searchParams.get('sslmode');
  if ((mode === 'require' || mode === 'prefer') && !parsed.searchParams.has('uselibpqcompat')) {
    parsed.searchParams.set('uselibpqcompat', 'true');
  }
  return parsed.toString();
}

const databaseUrl = (env) => withSslCompat(rawDatabaseUrl(env));

module.exports = { databaseUrl, rawDatabaseUrl, withSslCompat };
