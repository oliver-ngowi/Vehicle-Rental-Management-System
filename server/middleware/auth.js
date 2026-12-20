const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const { HttpError, forbidden } = require('../lib/errors');

/** Verifies the Bearer token and loads the employee + role into req.user. */
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Please sign in.'));

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new HttpError(401, 'Your session has expired. Please sign in again.'));
  }
  // A customer's token never opens the staff API (their ids are different tables).
  if (payload.kind === 'customer') return next(new HttpError(401, 'Please sign in with a staff account.'));

  // Re-read from the database so a deactivated account or changed role
  // takes effect immediately, not when the token expires.
  const { rows } = await query(
    `SELECT e.EmployeeID, e.FirstName, e.LastName, e.Email, r.RoleName, ua.IsActive
       FROM EMPLOYEE e
       JOIN STAFF_ROLE r    ON r.RoleID = e.RoleID
       JOIN USER_ACCOUNT ua ON ua.EmployeeID = e.EmployeeID
      WHERE e.EmployeeID = $1`,
    [payload.sub],
  );
  const user = rows[0];
  if (!user || !user.isactive) return next(new HttpError(401, 'This account is not active.'));

  req.user = {
    id: user.employeeid,
    firstName: user.firstname,
    lastName: user.lastname,
    email: user.email,
    role: user.rolename,
  };
  return next();
}

/** Verifies a customer-portal token and loads the customer into req.customer. */
async function authenticateCustomer(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Please sign in to your account.'));

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new HttpError(401, 'Your session has expired. Please sign in again.'));
  }
  if (payload.kind !== 'customer') return next(new HttpError(401, 'Please sign in with your customer account.'));

  const { rows } = await query(
    `SELECT c.CustomerID, c.FirstName, c.LastName, c.Email, c.PhoneNumber, ca.IsActive
       FROM CUSTOMER c JOIN CUSTOMER_ACCOUNT ca ON ca.CustomerID = c.CustomerID
      WHERE c.CustomerID = $1`,
    [payload.sub],
  );
  const c = rows[0];
  if (!c || !c.isactive) return next(new HttpError(401, 'This account is not active.'));
  req.customer = { id: c.customerid, firstName: c.firstname, lastName: c.lastname, email: c.email, phone: c.phonenumber };
  return next();
}

/** Allows the request only for the listed role names. */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, 'Please sign in.'));
    if (roles.length && !roles.includes(req.user.role)) return next(forbidden());
    return next();
  };
}

module.exports = { authenticate, authenticateCustomer, authorize };
