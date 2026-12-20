// CUSTOMER and DRIVER_LICENSE
const express = require('express');
const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound, badRequest } = require('../lib/errors');
const { z, parse, requiredText, optionalText, isoDate, idParam } = require('../lib/validate');

const router = express.Router();
const canView = authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.CASHIER);
const canEdit = authorize(ROLES.ADMIN, ROLES.OFFICER);

const customerSchema = z.object({
  firstName: requiredText(50),
  lastName: requiredText(50),
  phoneNumber: requiredText(20),
  email: z
    .union([z.email().max(100), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null)),
  address: optionalText(150),
});

const licenseSchema = z
  .object({
    licenseNumber: requiredText(40),
    issueDate: isoDate,
    expiryDate: isoDate,
    licenseClass: requiredText(30),
  })
  .refine((l) => l.expiryDate > l.issueDate, { message: 'Expiry date must be later than issue date', path: ['expiryDate'] });

// Licence status shown everywhere a customer appears
const LICENSE_STATUS = `
  CASE WHEN l.LicenseID IS NULL THEN 'Missing'
       WHEN l.ExpiryDate < CURRENT_DATE THEN 'Expired'
       WHEN l.ExpiryDate < CURRENT_DATE + 60 THEN 'Expiring'
       ELSE 'Valid' END`;

const SELECT_CUSTOMERS = `
  SELECT c.CustomerID, c.FirstName, c.LastName, c.PhoneNumber, c.Email, c.Address,
         l.LicenseID, l.LicenseNumber, l.IssueDate, l.ExpiryDate, l.LicenseClass,
         ${LICENSE_STATUS} AS LicenseStatus,
         (SELECT COUNT(*) FROM BOOKING b WHERE b.CustomerID = c.CustomerID) AS BookingCount,
         (SELECT COUNT(*) FROM BOOKING b JOIN RENTAL r ON r.BookingID = b.BookingID
           WHERE b.CustomerID = c.CustomerID AND r.RentalStatus = 'Active') AS ActiveRentals,
         (SELECT MAX(b.PickupDate) FROM BOOKING b WHERE b.CustomerID = c.CustomerID) AS LastBooking,
         ca.CustomerID IS NOT NULL AS HasOnlineAccount, ca.IsActive AS OnlineAccountActive, ca.LastLogin AS OnlineLastLogin
    FROM CUSTOMER c
    LEFT JOIN DRIVER_LICENSE l ON l.CustomerID = c.CustomerID
    LEFT JOIN CUSTOMER_ACCOUNT ca ON ca.CustomerID = c.CustomerID`;

router.get('/', canView, async (req, res) => {
  const search = (req.query.search || '').toString().trim();
  const params = [];
  let where = '';
  if (search) {
    params.push(`%${search}%`);
    where = `WHERE c.FirstName || ' ' || c.LastName ILIKE $1 OR c.PhoneNumber ILIKE $1
                OR c.Email ILIKE $1 OR l.LicenseNumber ILIKE $1`;
  }
  const { rows } = await query(`${SELECT_CUSTOMERS} ${where} ORDER BY c.LastName, c.FirstName`, params);
  res.json(rows);
});

router.get('/:id', canView, async (req, res) => {
  const custId = idParam(req);
  const { rows } = await query(`${SELECT_CUSTOMERS} WHERE c.CustomerID = $1`, [custId]);
  if (!rows[0]) throw notFound('Customer');
  const bookings = await query(
    'SELECT * FROM vw_booking_summary WHERE CustomerID = $1 ORDER BY PickupDate DESC',
    [custId],
  );
  const totals = await query(
    `SELECT COALESCE(SUM(TotalAmount), 0) AS TotalBilled, COALESCE(SUM(TotalPaid - TotalRefunded), 0) AS TotalPaid,
            COALESCE(SUM(BalanceDue) FILTER (WHERE BookingStatus <> 'Cancelled'), 0) AS BalanceDue,
            COALESCE(SUM(ChargeableDays) FILTER (WHERE RentalID IS NOT NULL), 0) AS DaysRented
       FROM vw_booking_summary WHERE CustomerID = $1`,
    [custId],
  );
  res.json({ ...rows[0], bookings: bookings.rows, totals: totals.rows[0] });
});

// Create a customer, optionally with the licence in the same transaction
router.post('/', canEdit, async (req, res) => {
  const b = parse(customerSchema.extend({ license: licenseSchema.optional().nullable() }), req.body);
  const custId = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO CUSTOMER (FirstName, LastName, PhoneNumber, Email, Address)
       VALUES ($1, $2, $3, $4, $5) RETURNING CustomerID`,
      [b.firstName, b.lastName, b.phoneNumber, b.email, b.address],
    );
    if (b.license) {
      await c.query(
        `INSERT INTO DRIVER_LICENSE (CustomerID, LicenseNumber, IssueDate, ExpiryDate, LicenseClass)
         VALUES ($1, $2, $3, $4, $5)`,
        [rows[0].customerid, b.license.licenseNumber, b.license.issueDate, b.license.expiryDate, b.license.licenseClass],
      );
    }
    return rows[0].customerid;
  });
  const { rows } = await query(`${SELECT_CUSTOMERS} WHERE c.CustomerID = $1`, [custId]);
  res.status(201).json(rows[0]);
});

router.put('/:id', canEdit, async (req, res) => {
  const custId = idParam(req);
  const b = parse(customerSchema, req.body);
  const { rowCount } = await query(
    `UPDATE CUSTOMER SET FirstName = $1, LastName = $2, PhoneNumber = $3, Email = $4, Address = $5
      WHERE CustomerID = $6`,
    [b.firstName, b.lastName, b.phoneNumber, b.email, b.address, custId],
  );
  if (!rowCount) throw notFound('Customer');
  const { rows } = await query(`${SELECT_CUSTOMERS} WHERE c.CustomerID = $1`, [custId]);
  res.json(rows[0]);
});

// Add or replace the customer's single current licence (1 : 0..1)
router.put('/:id/license', canEdit, async (req, res) => {
  const custId = idParam(req);
  const l = parse(licenseSchema, req.body);
  const exists = await query('SELECT 1 FROM CUSTOMER WHERE CustomerID = $1', [custId]);
  if (!exists.rowCount) throw notFound('Customer');
  await query(
    `INSERT INTO DRIVER_LICENSE (CustomerID, LicenseNumber, IssueDate, ExpiryDate, LicenseClass)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (CustomerID) DO UPDATE
        SET LicenseNumber = EXCLUDED.LicenseNumber, IssueDate = EXCLUDED.IssueDate,
            ExpiryDate = EXCLUDED.ExpiryDate, LicenseClass = EXCLUDED.LicenseClass`,
    [custId, l.licenseNumber, l.issueDate, l.expiryDate, l.licenseClass],
  );
  const { rows } = await query(`${SELECT_CUSTOMERS} WHERE c.CustomerID = $1`, [custId]);
  res.json(rows[0]);
});

/**
 * Turn on online access for a customer registered at the desk, or reset
 * their password. Staff hand the temporary password over in person (after
 * checking ID), which is why customers cannot claim a desk record by email.
 *   PUT /customers/:id/online-access   { password }        create or reset
 *   PATCH /customers/:id/online-access { active: boolean } disable / enable
 */
router.put('/:id/online-access', canEdit, async (req, res) => {
  const custId = idParam(req);
  const { password } = parse(z.object({ password: z.string().min(8, 'must be at least 8 characters').max(72) }), req.body);
  const cur = await query('SELECT Email FROM CUSTOMER WHERE CustomerID = $1', [custId]);
  if (!cur.rows[0]) throw notFound('Customer');
  if (!cur.rows[0].email) throw badRequest('Add an email address for this customer first. They sign in with it.');
  const hash = await bcrypt.hash(password, 10);
  await query(
    `INSERT INTO CUSTOMER_ACCOUNT (CustomerID, PasswordHash) VALUES ($1, $2)
     ON CONFLICT (CustomerID) DO UPDATE SET PasswordHash = EXCLUDED.PasswordHash, IsActive = TRUE`,
    [custId, hash],
  );
  const { rows } = await query(`${SELECT_CUSTOMERS} WHERE c.CustomerID = $1`, [custId]);
  res.json(rows[0]);
});

router.patch('/:id/online-access', canEdit, async (req, res) => {
  const custId = idParam(req);
  const { active } = parse(z.object({ active: z.boolean() }), req.body);
  const { rowCount } = await query('UPDATE CUSTOMER_ACCOUNT SET IsActive = $1 WHERE CustomerID = $2', [active, custId]);
  if (!rowCount) throw notFound('Online account');
  const { rows } = await query(`${SELECT_CUSTOMERS} WHERE c.CustomerID = $1`, [custId]);
  res.json(rows[0]);
});

// Safe delete: only customers with no bookings (FK RESTRICT protects history)
router.delete('/:id', authorize(ROLES.ADMIN), async (req, res) => {
  const custId = idParam(req);
  const used = await query('SELECT COUNT(*) AS n FROM BOOKING WHERE CustomerID = $1', [custId]);
  if (used.rows[0].n > 0) throw badRequest('This customer has bookings on record and cannot be deleted.');
  const { rowCount } = await query('DELETE FROM CUSTOMER WHERE CustomerID = $1', [custId]);
  if (!rowCount) throw notFound('Customer');
  res.status(204).end();
});

module.exports = router;
module.exports.LICENSE_STATUS = LICENSE_STATUS;
