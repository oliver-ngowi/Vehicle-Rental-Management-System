// Settings come from environment variables. Next.js loads .env.local (and
// .env) automatically; on Vercel they are set under Project → Settings →
// Environment Variables.
const { databaseUrl } = require('./dbUrl');

const config = {
  // DATABASE_URL, or POSTGRES_URL from Vercel's Supabase/Neon integration
  databaseUrl: databaseUrl(),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  // Customers stay signed in on the website longer than staff at the desk
  customerJwtExpiresIn: process.env.CUSTOMER_JWT_EXPIRES_IN || '7d',
  // The website and the API share one address, so CORS is only needed when
  // the API is called from another site. Comma-separated list of origins.
  corsOrigin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : null,
};

/** Returns a list of what is missing, so the API can explain it instead of crashing. */
function configProblems() {
  const problems = [];
  if (!config.databaseUrl) problems.push('DATABASE_URL (or POSTGRES_URL) is not set.');
  if (!config.jwtSecret || config.jwtSecret.length < 16) {
    problems.push('JWT_SECRET must be a random string of at least 16 characters.');
  }
  return problems;
}

module.exports = config;
module.exports.configProblems = configProblems;
