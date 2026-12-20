const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const { query } = require('./db');
const { authenticate, authorize } = require('./middleware/auth');
const { errorHandler } = require('./middleware/error');
const { ROLES } = require('./lib/roles');

const app = express();

app.use(helmet());
// Same address as the website, so CORS is off unless CORS_ORIGIN is set
if (config.corsOrigin) app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '100kb' }));
if (process.env.NODE_ENV === 'development') app.use(morgan('dev'));

// A missing setting gets a clear answer instead of a crash
app.use('/api', (req, res, next) => {
  const problems = config.configProblems();
  if (problems.length === 0) return next();
  console.error('API not configured:', problems.join(' '));
  res.status(500).json({ error: `The server is not configured: ${problems.join(' ')} See .env.example.` });
});

app.get('/api/health', async (req, res) => {
  const { rows } = await query('SELECT now() AS time, current_database() AS database');
  res.json({ status: 'ok', ...rows[0] });
});

// Public
app.use('/api/auth', require('./routes/auth'));
// Customer website: public showroom, and the customer portal (its own sign-in)
app.use('/api/public', require('./routes/public'));
app.use('/api/customer', require('./routes/customer'));

// Everything below needs a signed-in employee. Role checks (section 3 of
// the specification) are applied inside each router.
app.use('/api', authenticate);
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api', require('./routes/lookups')); // /api/roles, /api/categories
app.use('/api/employees', require('./routes/employees'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/vehicles', require('./routes/vehicles'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/rentals', require('./routes/rentals'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/maintenance', require('./routes/maintenance'));
app.use('/api/reports', authorize(ROLES.ADMIN), require('./routes/reports'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

module.exports = app;
