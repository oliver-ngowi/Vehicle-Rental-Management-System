const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');
const { HttpError, badRequest } = require('../lib/errors');
const { z, parse } = require('../lib/validate');
const limiter = require('../lib/loginLimiter');
const { ROLES } = require('../lib/roles');
const { signCustomerToken, loadCustomerProfile } = require('./customer');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { email, password } = parse(
    z.object({ email: z.string().trim().toLowerCase().min(1), password: z.string().min(1) }),
    req.body,
  );
  const key = `staff:${email}`;
  if (limiter.tooManyAttempts(key)) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');

  const { rows } = await query(
    `SELECT e.EmployeeID, e.FirstName, e.LastName, e.Email, r.RoleName, ua.PasswordHash, ua.IsActive
       FROM EMPLOYEE e
       JOIN STAFF_ROLE r    ON r.RoleID = e.RoleID
       JOIN USER_ACCOUNT ua ON ua.EmployeeID = e.EmployeeID
      WHERE lower(e.Email) = $1`,
    [email],
  );
  const user = rows[0];
  const ok = user && (await bcrypt.compare(password, user.passwordhash));
  if (!ok) {
    limiter.recordFailure(key);
    throw new HttpError(401, 'Incorrect email or password.');
  }
  if (!user.isactive) throw new HttpError(403, 'This account has been deactivated. Contact the administrator.');

  limiter.clearFailures(key);
  await query('UPDATE USER_ACCOUNT SET LastLogin = now() WHERE EmployeeID = $1', [user.employeeid]);

  const token = jwt.sign({ sub: user.employeeid, role: user.rolename, kind: 'staff' }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
  res.json({
    token,
    user: {
      id: user.employeeid,
      firstName: user.firstname,
      lastName: user.lastname,
      email: user.email,
      role: user.rolename,
    },
  });
});

/**
 * ROLE-BASED SIGN-IN - one form for everybody.
 *
 * Checks the email and password against staff accounts first, then customer
 * accounts, and answers with the kind of account, a token for it and where
 * the frontend should go next:
 *   Administrator                         -> /dashboard (full admin dashboard)
 *   Rental Officer / Cashier / Mechanic   -> /dashboard (menus limited by role)
 *   Customer                              -> /account   (customer dashboard)
 *
 * If one email has both a staff and a customer account, the password decides
 * which one is opened (staff is checked first).
 */
router.post('/signin', async (req, res) => {
  const { email, password } = parse(
    z.object({ email: z.string().trim().toLowerCase().min(1), password: z.string().min(1) }),
    req.body,
  );
  const key = `signin:${email}`;
  if (limiter.tooManyAttempts(key)) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');

  // 1. Staff account?
  const staffRows = await query(
    `SELECT e.EmployeeID, e.FirstName, e.LastName, e.Email, r.RoleName, ua.PasswordHash, ua.IsActive
       FROM EMPLOYEE e
       JOIN STAFF_ROLE r    ON r.RoleID = e.RoleID
       JOIN USER_ACCOUNT ua ON ua.EmployeeID = e.EmployeeID
      WHERE lower(e.Email) = $1`,
    [email],
  );
  const staff = staffRows.rows[0];
  if (staff && (await bcrypt.compare(password, staff.passwordhash))) {
    if (!staff.isactive) throw new HttpError(403, 'This account has been deactivated. Contact the administrator.');
    limiter.clearFailures(key);
    await query('UPDATE USER_ACCOUNT SET LastLogin = now() WHERE EmployeeID = $1', [staff.employeeid]);
    const token = jwt.sign({ sub: staff.employeeid, role: staff.rolename, kind: 'staff' }, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn,
    });
    return res.json({
      kind: 'staff',
      role: staff.rolename,
      isAdmin: staff.rolename === ROLES.ADMIN,
      redirect: '/dashboard',
      token,
      user: {
        id: staff.employeeid,
        firstName: staff.firstname,
        lastName: staff.lastname,
        email: staff.email,
        role: staff.rolename,
      },
    });
  }

  // 2. Customer account?
  const custRows = await query(
    `SELECT c.CustomerID, ca.PasswordHash, ca.IsActive
       FROM CUSTOMER c JOIN CUSTOMER_ACCOUNT ca ON ca.CustomerID = c.CustomerID
      WHERE lower(c.Email) = $1`,
    [email],
  );
  const cust = custRows.rows[0];
  if (cust && (await bcrypt.compare(password, cust.passwordhash))) {
    if (!cust.isactive) throw new HttpError(403, 'This account has been disabled. Please contact the rental desk.');
    limiter.clearFailures(key);
    await query('UPDATE CUSTOMER_ACCOUNT SET LastLogin = now() WHERE CustomerID = $1', [cust.customerid]);
    return res.json({
      kind: 'customer',
      role: 'Customer',
      isAdmin: false,
      redirect: '/account',
      token: signCustomerToken(cust.customerid),
      customer: await loadCustomerProfile(cust.customerid),
    });
  }

  limiter.recordFailure(key);
  throw new HttpError(401, 'Incorrect email or password.');
});

router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));

router.post('/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = parse(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8, 'must be at least 8 characters').max(72),
    }),
    req.body,
  );
  const { rows } = await query('SELECT PasswordHash FROM USER_ACCOUNT WHERE EmployeeID = $1', [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, rows[0].passwordhash))) {
    throw badRequest('Current password is incorrect.');
  }
  const hash = await bcrypt.hash(newPassword, 10);
  await query('UPDATE USER_ACCOUNT SET PasswordHash = $1 WHERE EmployeeID = $2', [hash, req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
