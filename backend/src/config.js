require('dotenv').config({ quiet: true });

const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  // Customers stay signed in on the website longer than staff at the desk
  customerJwtExpiresIn: process.env.CUSTOMER_JWT_EXPIRES_IN || '7d',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000').split(',').map((s) => s.trim()),
};

if (!config.databaseUrl) {
  throw new Error('DATABASE_URL is not set. Copy backend/.env.example to backend/.env and fill it in.');
}
if (!config.jwtSecret || config.jwtSecret.length < 16) {
  throw new Error('JWT_SECRET must be set to a random string of at least 16 characters (see backend/.env.example).');
}

module.exports = config;
