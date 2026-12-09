// CUSTOMER PORTAL - customers sign up, manage their profile and licence,
// book cars online, add extras, cancel and submit payments.
//
// Online bookings start as 'Pending' with BookingChannel 'Online' and no
// employee. Staff confirm them at the desk, exactly like desk bookings, so
// every business rule (licence, availability, overlap) is checked again.
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query, withTransaction } = require('../db');
const { authenticateCustomer } = require('../middleware/auth');
const { HttpError, badRequest, notFound, conflict } = require('../lib/errors');
const { z, parse, requiredText, optionalText, isoDate, id, money, idParam } = require('../lib/validate');
const limiter = require('../lib/loginLimiter');
const { buildQuote } = require('../lib/pricing');
const { assertLicenceValid, assertVehicleAvailable } = require('./bookings');
const { LICENSE_STATUS } = require('./customers');

const router = express.Router();

const password = z.string().min(8, 'must be at least 8 characters').max(72, 'must be at most 72 characters');
const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(100));
const phone = requiredText(20).regex(/^[+0-9 ()-]{6,20}$/, 'Enter a valid phone number');

const licenseSchema = z
  .object({
    licenseNumber: requiredText(40).transform((v) => v.toUpperCase()),
    issueDate: isoDate,
    expiryDate: isoDate,
    licenseClass: requiredText(30),
  })
  .refine((l) => l.expiryDate > l.issueDate, { message: 'Expiry date must be later than issue date', path: ['expiryDate'] });

function signToken(customerId) {
  return jwt.sign({ sub: customerId, kind: 'customer' }, config.jwtSecret, { expiresIn: config.customerJwtExpiresIn });
}

async function loadProfile(customerId) {
  const { rows } = await query(
    `SELECT c.CustomerID, c.FirstName, c.LastName, c.PhoneNumber, c.Email, c.Address,
            l.LicenseNumber, l.IssueDate, l.ExpiryDate, l.LicenseClass, ${LICENSE_STATUS} AS LicenseStatus,
            ca.CreatedAt AS MemberSince
       FROM CUSTOMER c
       JOIN CUSTOMER_ACCOUNT ca ON ca.CustomerID = c.CustomerID
       LEFT JOIN DRIVER_LICENSE l ON l.CustomerID = c.CustomerID
      WHERE c.CustomerID = $1`,
    [customerId],
  );
  return rows[0];
}

/* ------------------------------------------------------------------ */
/* Sign up / sign in (public)                                          */
/* ------------------------------------------------------------------ */

router.post('/register', async (req, res) => {
  const b = parse(
    z.object({
      firstName: requiredText(50),
      lastName: requiredText(50),
      email,
      phoneNumber: phone,
      address: optionalText(150),
      password,
    }),
    req.body,
  );

  const existing = await query(
    `SELECT c.CustomerID, ca.CustomerID AS HasAccount
       FROM CUSTOMER c LEFT JOIN CUSTOMER_ACCOUNT ca ON ca.CustomerID = c.CustomerID
      WHERE lower(c.Email) = $1`,
    [b.email],
  );
  if (existing.rows[0]?.hasaccount) throw conflict('An account with this email already exists. Sign in instead.');
  if (existing.rows[0]) {
    // The customer is already on file from the desk. Linking an account to
    // that record by email alone would let anyone who knows the email see
    // their rental history, so the desk turns on online access instead.
    throw conflict(
      'This email is already on file with our rental desk. Ask the desk to turn on online access for you, or use another email.',
    );
  }

  const hash = await bcrypt.hash(b.password, 10);
  const customerId = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO CUSTOMER (FirstName, LastName, PhoneNumber, Email, Address)
       VALUES ($1, $2, $3, $4, $5) RETURNING CustomerID`,
      [b.firstName, b.lastName, b.phoneNumber, b.email, b.address],
    );
    await c.query('INSERT INTO CUSTOMER_ACCOUNT (CustomerID, PasswordHash, LastLogin) VALUES ($1, $2, now())', [
      rows[0].customerid,
      hash,
    ]);
    return rows[0].customerid;
  });
  res.status(201).json({ token: signToken(customerId), customer: await loadProfile(customerId) });
});

router.post('/login', async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().toLowerCase().min(1), password: z.string().min(1) }), req.body);
  const key = `customer:${b.email}`;
  if (limiter.tooManyAttempts(key)) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');

  const { rows } = await query(
    `SELECT c.CustomerID, ca.PasswordHash, ca.IsActive
       FROM CUSTOMER c JOIN CUSTOMER_ACCOUNT ca ON ca.CustomerID = c.CustomerID
      WHERE lower(c.Email) = $1`,
    [b.email],
  );
  const acc = rows[0];
  if (!acc || !(await bcrypt.compare(b.password, acc.passwordhash))) {
    limiter.recordFailure(key);
    throw new HttpError(401, 'Incorrect email or password.');
  }
  if (!acc.isactive) throw new HttpError(403, 'This account has been disabled. Please contact the rental desk.');
  limiter.clearFailures(key);
  await query('UPDATE CUSTOMER_ACCOUNT SET LastLogin = now() WHERE CustomerID = $1', [acc.customerid]);
  res.json({ token: signToken(acc.customerid), customer: await loadProfile(acc.customerid) });
});

/* ------------------------------------------------------------------ */
/* Everything below needs a signed-in customer                         */
/* ------------------------------------------------------------------ */
router.use(authenticateCustomer);

router.get('/me', async (req, res) => {
  const profile = await loadProfile(req.customer.id);
  const stats = await query(
    `SELECT COUNT(*) FILTER (WHERE BookingStatus IN ('Pending', 'Confirmed') AND RentalID IS NULL) AS Upcoming,
            COUNT(*) FILTER (WHERE RentalStatus = 'Active') AS OnRent,
            COUNT(*) FILTER (WHERE BookingStatus = 'Completed') AS Completed,
            COALESCE(SUM(ChargeableDays) FILTER (WHERE RentalID IS NOT NULL), 0) AS DaysRented,
            COALESCE(SUM(BalanceDue) FILTER (WHERE BookingStatus <> 'Cancelled' AND BalanceDue > 0), 0) AS BalanceDue
       FROM vw_booking_summary WHERE CustomerID = $1`,
    [req.customer.id],
  );
  res.json({ customer: profile, stats: stats.rows[0] });
});

router.put('/profile', async (req, res) => {
  const b = parse(
    z.object({
      firstName: requiredText(50),
      lastName: requiredText(50),
      email,
      phoneNumber: phone,
      address: optionalText(150),
    }),
    req.body,
  );
  await query(
    `UPDATE CUSTOMER SET FirstName = $1, LastName = $2, Email = $3, PhoneNumber = $4, Address = $5 WHERE CustomerID = $6`,
    [b.firstName, b.lastName, b.email, b.phoneNumber, b.address, req.customer.id],
  );
  res.json(await loadProfile(req.customer.id));
});

// Add or update the driving licence. Staff check the physical licence at pickup.
router.put('/license', async (req, res) => {
  const l = parse(licenseSchema, req.body);
  const active = await query(
    `SELECT 1 FROM BOOKING b JOIN RENTAL r ON r.BookingID = b.BookingID
      WHERE b.CustomerID = $1 AND r.RentalStatus = 'Active'`,
    [req.customer.id],
  );
  if (active.rowCount) throw badRequest('Your licence cannot be changed while you have a vehicle on rent. Please ask the desk.');
  await query(
    `INSERT INTO DRIVER_LICENSE (CustomerID, LicenseNumber, IssueDate, ExpiryDate, LicenseClass)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (CustomerID) DO UPDATE
        SET LicenseNumber = EXCLUDED.LicenseNumber, IssueDate = EXCLUDED.IssueDate,
            ExpiryDate = EXCLUDED.ExpiryDate, LicenseClass = EXCLUDED.LicenseClass`,
    [req.customer.id, l.licenseNumber, l.issueDate, l.expiryDate, l.licenseClass],
  );
  res.json(await loadProfile(req.customer.id));
});

router.post('/change-password', async (req, res) => {
  const b = parse(z.object({ currentPassword: z.string().min(1), newPassword: password }), req.body);
  const { rows } = await query('SELECT PasswordHash FROM CUSTOMER_ACCOUNT WHERE CustomerID = $1', [req.customer.id]);
  if (!(await bcrypt.compare(b.currentPassword, rows[0].passwordhash))) throw badRequest('Current password is incorrect.');
  await query('UPDATE CUSTOMER_ACCOUNT SET PasswordHash = $1 WHERE CustomerID = $2', [
    await bcrypt.hash(b.newPassword, 10),
    req.customer.id,
  ]);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

// Columns a customer may see about their own booking
const MY_BOOKING = `
  s.BookingID, s.BookingDate, s.PickupDate, s.ExpectedReturnDate, s.BookingStatus, s.BookingChannel,
  s.AgreedDailyRate, s.PlannedDays, s.ActualDays, s.ChargeableDays, s.ExtraDays,
  s.RentalAmount, s.ExtrasAmount, s.TotalAmount, s.TotalPaid, s.TotalRefunded, s.BalanceDue,
  s.RentalStatus, s.ActualPickupDate, s.ActualReturnDate, s.IsOverdue,
  v.VehicleID, v.Make, v.Model, v.ManufacturingYear, v.Colour, v.Seats, v.Transmission, v.FuelType,
  v.ImageURL, s.CategoryName`;

async function getMyBooking(customerId, bookingId) {
  const { rows } = await query(
    `SELECT ${MY_BOOKING}, s.RegistrationNumber
       FROM vw_booking_summary s JOIN VEHICLE v ON v.VehicleID = s.VehicleID
      WHERE s.BookingID = $1 AND s.CustomerID = $2`,
    [bookingId, customerId],
  );
  const b = rows[0];
  if (!b) throw notFound('Booking'); // also when it belongs to someone else
  // The plate is only useful once the car is handed over or confirmed
  if (!['Confirmed', 'Completed'].includes(b.bookingstatus)) delete b.registrationnumber;
  const [extras, payments, rental] = await Promise.all([
    query(
      `SELECT be.ExtraID, e.ExtraName, e.ExtraType, be.PriceType, be.UnitPrice, be.Quantity
         FROM BOOKING_EXTRA be JOIN EXTRA e ON e.ExtraID = be.ExtraID
        WHERE be.BookingID = $1 ORDER BY e.ExtraType, e.ExtraName`,
      [bookingId],
    ),
    query(
      `SELECT PaymentID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber
         FROM PAYMENT WHERE BookingID = $1 ORDER BY PaymentDate, PaymentID`,
      [bookingId],
    ),
    query(
      `SELECT ActualPickupDate, ActualReturnDate, PickupMileage, ReturnMileage, PickupFuelLevel, ReturnFuelLevel,
              ReturnCondition, RentalStatus
         FROM RENTAL WHERE BookingID = $1`,
      [bookingId],
    ),
  ]);
  const days = b.chargeabledays;
  return {
    ...b,
    extras: extras.rows.map((x) => ({
      ...x,
      amount: x.pricetype === 'PerDay' ? x.unitprice * x.quantity * days : x.unitprice * x.quantity,
    })),
    payments: payments.rows,
    pendingpayments: payments.rows.filter((p) => p.paymentstatus === 'Pending').reduce((s, p) => s + p.amountpaid, 0),
    rental: rental.rows[0] || null,
    cancancel: ['Pending', 'Confirmed'].includes(b.bookingstatus) && !b.rentalstatus,
  };
}

router.get('/bookings', async (req, res) => {
  const { rows } = await query(
    `SELECT ${MY_BOOKING}
       FROM vw_booking_summary s JOIN VEHICLE v ON v.VehicleID = s.VehicleID
      WHERE s.CustomerID = $1
      ORDER BY (s.BookingStatus IN ('Pending', 'Confirmed') OR s.RentalStatus = 'Active') DESC,
               CASE WHEN s.BookingStatus IN ('Pending', 'Confirmed') THEN s.PickupDate END ASC,
               s.PickupDate DESC`,
    [req.customer.id],
  );
  res.json(rows);
});

router.get('/bookings/:id', async (req, res) => {
  res.json(await getMyBooking(req.customer.id, idParam(req)));
});

router.post('/bookings', async (req, res) => {
  const b = parse(
    z
      .object({
        vehicleId: id,
        pickupDate: isoDate,
        returnDate: isoDate,
        extras: z.array(z.object({ extraId: id, quantity: z.coerce.number().int().min(0).max(10) })).max(20).default([]),
      })
      .refine((v) => v.pickupDate < v.returnDate, { message: 'The return date must be after the pickup date', path: ['returnDate'] }),
    req.body,
  );
  const { rows: t } = await query(`SELECT CURRENT_DATE::text AS today, (CURRENT_DATE + 365)::text AS maxdate`);
  if (b.pickupDate < t[0].today) throw badRequest('The pickup date cannot be in the past.');
  if (b.pickupDate > t[0].maxdate) throw badRequest('Bookings can be made up to one year ahead.');

  const bookingId = await withTransaction(async (c) => {
    // One request at a time per customer, so the limits below hold
    await c.query('SELECT 1 FROM CUSTOMER WHERE CustomerID = $1 FOR UPDATE', [req.customer.id]);

    const quote = await buildQuote(c, b);
    if (quote.days > 90) throw badRequest('Online bookings can be at most 90 days. Please contact the desk for longer rentals.');
    await assertLicenceValid(c, req.customer.id, b.returnDate, { self: true });
    await assertVehicleAvailable(c, b.vehicleId, b.pickupDate, b.returnDate);

    const open = await c.query(
      `SELECT COUNT(*) AS n,
              COUNT(*) FILTER (WHERE VehicleID = $2
                AND daterange(PickupDate, ExpectedReturnDate, '[)') && daterange($3::date, $4::date, '[)')) AS same
         FROM BOOKING WHERE CustomerID = $1 AND BookingStatus = 'Pending'`,
      [req.customer.id, b.vehicleId, b.pickupDate, b.returnDate],
    );
    if (open.rows[0].same > 0) throw conflict('You already have a request for this car on these dates.');
    if (open.rows[0].n >= 5) throw badRequest('You have 5 requests waiting for confirmation. Please wait for them to be confirmed first.');

    const { rows } = await c.query(
      `INSERT INTO BOOKING (CustomerID, VehicleID, EmployeeID, BookingDate, PickupDate, ExpectedReturnDate,
                            BookingStatus, BookingChannel)
       VALUES ($1, $2, NULL, CURRENT_DATE, $3, $4, 'Pending', 'Online') RETURNING BookingID`,
      [req.customer.id, b.vehicleId, b.pickupDate, b.returnDate],
    );
    for (const x of quote.extras) {
      await c.query(
        'INSERT INTO BOOKING_EXTRA (BookingID, ExtraID, Quantity, UnitPrice, PriceType) VALUES ($1, $2, $3, $4, $5)',
        [rows[0].bookingid, x.extraId, x.quantity, x.unitPrice, x.priceType],
      );
    }
    return rows[0].bookingid;
  });
  res.status(201).json(await getMyBooking(req.customer.id, bookingId));
});

router.post('/bookings/:id/cancel', async (req, res) => {
  const bookingId = idParam(req);
  await withTransaction(async (c) => {
    const { rows } = await c.query(
      `SELECT b.BookingStatus, r.RentalID FROM BOOKING b LEFT JOIN RENTAL r ON r.BookingID = b.BookingID
        WHERE b.BookingID = $1 AND b.CustomerID = $2 FOR UPDATE OF b`,
      [bookingId, req.customer.id],
    );
    if (!rows[0]) throw notFound('Booking');
    if (rows[0].rentalid) throw badRequest('This car has already been picked up, so the booking can no longer be cancelled.');
    if (!['Pending', 'Confirmed'].includes(rows[0].bookingstatus)) {
      throw badRequest(`A ${rows[0].bookingstatus.toLowerCase()} booking cannot be cancelled.`);
    }
    await c.query(`UPDATE BOOKING SET BookingStatus = 'Cancelled' WHERE BookingID = $1`, [bookingId]);
  });
  res.json(await getMyBooking(req.customer.id, bookingId));
});

/**
 * The customer reports a payment they made by card, mobile money or bank
 * transfer. It is saved as 'Pending' with its reference; the cashier
 * checks it and marks it Paid (or Failed). Cash is paid at the desk.
 */
router.post('/bookings/:id/payments', async (req, res) => {
  const bookingId = idParam(req);
  const b = parse(
    z.object({
      paymentMethod: z.enum(['Card', 'Mobile Money', 'Bank']),
      amountPaid: money.positive('must be greater than zero'),
      referenceNumber: requiredText(60),
    }),
    req.body,
  );
  await withTransaction(async (c) => {
    // Lock the booking first so two payments cannot both pass the balance check
    await c.query('SELECT 1 FROM BOOKING WHERE BookingID = $1 AND CustomerID = $2 FOR UPDATE', [bookingId, req.customer.id]);
    const { rows } = await c.query(
      `SELECT s.BookingStatus, s.BalanceDue,
              (SELECT COALESCE(SUM(AmountPaid), 0) FROM PAYMENT p
                WHERE p.BookingID = s.BookingID AND p.PaymentStatus = 'Pending') AS PendingAmount
         FROM vw_booking_summary s WHERE s.BookingID = $1 AND s.CustomerID = $2`,
      [bookingId, req.customer.id],
    );
    const bk = rows[0];
    if (!bk) throw notFound('Booking');
    if (bk.bookingstatus === 'Cancelled') throw badRequest('This booking is cancelled, so no payment is needed.');
    const open = Math.round((bk.balancedue - bk.pendingamount) * 100) / 100;
    if (open <= 0) throw badRequest('There is nothing left to pay on this booking.');
    if (b.amountPaid > open + 0.001) throw badRequest(`The amount is more than what is left to pay (${open.toFixed(2)}).`);
    await c.query(
      `INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
       VALUES ($1, CURRENT_DATE, $2, $3, 'Pending', $4)`,
      [bookingId, b.amountPaid, b.paymentMethod, b.referenceNumber],
    );
  });
  res.status(201).json(await getMyBooking(req.customer.id, bookingId));
});

module.exports = router;
// Used by the role-based sign-in in routes/auth.js
module.exports.signCustomerToken = signToken;
module.exports.loadCustomerProfile = loadProfile;
