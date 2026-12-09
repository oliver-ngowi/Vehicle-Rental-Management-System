// BOOKING - creation (one or several vehicles), confirmation, cancellation
const express = require('express');
const { query, withTransaction } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound, badRequest, conflict } = require('../lib/errors');
const { z, parse, isoDate, id, idParam } = require('../lib/validate');

const router = express.Router();
const canView = authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.CASHIER);
const canEdit = authorize(ROLES.ADMIN, ROLES.OFFICER);

const dateRange = { message: 'Expected return date must be after the pickup date', path: ['expectedReturnDate'] };

/**
 * The customer must hold a licence that is valid for the whole booking.
 * (Professional rental systems refuse a booking or handover otherwise.)
 */
async function assertLicenceValid(client, customerId, untilDate, { self = false } = {}) {
  const { rows } = await client.query(
    'SELECT LicenseNumber, ExpiryDate FROM DRIVER_LICENSE WHERE CustomerID = $1',
    [customerId],
  );
  if (!rows[0]) {
    throw badRequest(
      self
        ? 'Add your driving licence in My account before booking.'
        : 'This customer has no driving licence on file. Add the licence before booking.',
    );
  }
  if (rows[0].expirydate < untilDate) {
    throw badRequest(
      self
        ? `Your licence ${rows[0].licensenumber} expires on ${rows[0].expirydate}, before this rental ends (${untilDate}). Update it in My account.`
        : `The customer's licence ${rows[0].licensenumber} expires on ${rows[0].expirydate}, before the rental ends (${untilDate}).`,
    );
  }
}

/** The vehicle must be free for [from, to): no confirmed booking or active rental overlapping. */
async function assertVehicleAvailable(client, vehicleId, from, to, ignoreBookingId = null) {
  const { rows } = await client.query(
    `SELECT v.VehicleID, v.RegistrationNumber, v.VehicleStatus,
            EXISTS (SELECT 1 FROM fn_available_vehicles($2, $3) a WHERE a.VehicleID = v.VehicleID) AS Free,
            EXISTS (SELECT 1 FROM BOOKING b WHERE b.BookingID = $4 AND b.VehicleID = v.VehicleID
                       AND b.BookingStatus = 'Confirmed') AS SelfConfirmed
       FROM VEHICLE v WHERE v.VehicleID = $1`,
    [vehicleId, from, to, ignoreBookingId],
  );
  const v = rows[0];
  if (!v) throw notFound('Vehicle');
  if (['Maintenance', 'Inactive'].includes(v.vehiclestatus)) {
    throw badRequest(`${v.registrationnumber} is marked ${v.vehiclestatus} and cannot be booked.`);
  }
  // When re-dating an already-confirmed booking its own row would block itself;
  // the exclusion constraint still guards against real clashes in that case.
  if (!v.free && !v.selfconfirmed) {
    throw conflict(`${v.registrationnumber} is not available from ${from} to ${to}. It has an overlapping confirmed booking or active rental.`);
  }
}

async function getBookingDetail(bookingId) {
  const { rows } = await query('SELECT * FROM vw_booking_summary WHERE BookingID = $1', [bookingId]);
  if (!rows[0]) throw notFound('Booking');
  const b = rows[0];
  const [payments, rental, customer, mileage, extras] = await Promise.all([
    query('SELECT * FROM PAYMENT WHERE BookingID = $1 ORDER BY PaymentDate, PaymentID', [bookingId]),
    query(
      `SELECT r.*, e.FirstName || ' ' || e.LastName AS EmployeeName
         FROM RENTAL r JOIN EMPLOYEE e ON e.EmployeeID = r.EmployeeID WHERE r.BookingID = $1`,
      [bookingId],
    ),
    query(
      `SELECT c.*, l.LicenseNumber, l.IssueDate, l.ExpiryDate, l.LicenseClass
         FROM CUSTOMER c LEFT JOIN DRIVER_LICENSE l ON l.CustomerID = c.CustomerID WHERE c.CustomerID = $1`,
      [b.customerid],
    ),
    // Last odometer reading for this vehicle -> pre-fills the handover form
    query(
      `SELECT MAX(GREATEST(r.PickupMileage, COALESCE(r.ReturnMileage, 0))) AS LastMileage
         FROM RENTAL r JOIN BOOKING x ON x.BookingID = r.BookingID WHERE x.VehicleID = $1`,
      [b.vehicleid],
    ),
    // Extras chosen for this booking, with the amount for the chargeable days
    query(
      `SELECT be.ExtraID, e.ExtraName, e.ExtraType, be.PriceType, be.UnitPrice, be.Quantity,
              CASE WHEN be.PriceType = 'PerDay' THEN be.UnitPrice * be.Quantity * $2
                   ELSE be.UnitPrice * be.Quantity END AS Amount
         FROM BOOKING_EXTRA be JOIN EXTRA e ON e.ExtraID = be.ExtraID
        WHERE be.BookingID = $1 ORDER BY e.ExtraType, e.ExtraName`,
      [bookingId, b.chargeabledays],
    ),
  ]);
  const vehicle = await query('SELECT VehicleStatus, DailyRate FROM VEHICLE WHERE VehicleID = $1', [b.vehicleid]);
  return {
    ...b,
    vehiclestatus: vehicle.rows[0].vehiclestatus,
    currentdailyrate: vehicle.rows[0].dailyrate,
    lastmileage: mileage.rows[0].lastmileage,
    payments: payments.rows,
    extras: extras.rows,
    rental: rental.rows[0] || null,
    customer: customer.rows[0],
  };
}

// GET /bookings?status=&search=&from=&to=&page=&pageSize=
router.get('/', canView, async (req, res) => {
  const q = parse(
    z.object({
      status: z.enum(['Pending', 'Confirmed', 'Cancelled', 'Completed', 'Active', 'Overdue', 'Upcoming']).optional(),
      search: z.string().trim().optional(),
      from: isoDate.optional(),
      to: isoDate.optional(),
      customerId: id.optional(),
      vehicleId: id.optional(),
      channel: z.enum(['Desk', 'Online']).optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(200).default(25),
    }),
    req.query,
  );
  const params = [];
  const where = [];
  const add = (sql, val) => {
    params.push(val);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (q.status === 'Active') where.push(`RentalStatus = 'Active'`);
  else if (q.status === 'Overdue') where.push('IsOverdue');
  else if (q.status === 'Upcoming') where.push(`BookingStatus = 'Confirmed' AND RentalID IS NULL`);
  else if (q.status) add('BookingStatus = ?', q.status);
  if (q.search) {
    params.push(`%${q.search}%`, q.search.replace(/^#/, ''));
    const like = `$${params.length - 1}`;
    const exact = `$${params.length}`;
    where.push(
      `(CustomerName ILIKE ${like} OR RegistrationNumber ILIKE ${like} OR (Make || ' ' || Model) ILIKE ${like}
        OR BookingID::text = ${exact})`,
    );
  }
  if (q.from) add('ExpectedReturnDate >= ?', q.from);
  if (q.to) add('PickupDate <= ?', q.to);
  if (q.customerId) add('CustomerID = ?', q.customerId);
  if (q.vehicleId) add('VehicleID = ?', q.vehicleId);
  if (q.channel) add('BookingChannel = ?', q.channel);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const totals = await query(
    `SELECT COUNT(*) AS Total, COALESCE(SUM(TotalAmount), 0) AS TotalAmount,
            COALESCE(SUM(TotalPaid - TotalRefunded), 0) AS TotalPaid,
            COALESCE(SUM(PlannedDays), 0) AS TotalDays, COUNT(DISTINCT VehicleID) AS Vehicles
       FROM vw_booking_summary ${whereSql}`,
    params,
  );
  params.push(q.pageSize, (q.page - 1) * q.pageSize);
  const { rows } = await query(
    `SELECT * FROM vw_booking_summary ${whereSql}
      ORDER BY BookingID DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ data: rows, page: q.page, pageSize: q.pageSize, ...totals.rows[0] });
});

router.get('/:id', canView, async (req, res) => {
  res.json(await getBookingDetail(idParam(req)));
});

/**
 * POST /bookings
 * One customer, one date range, ONE OR MORE vehicles. Each vehicle becomes
 * its own BOOKING row (the specification: "each booking is for one vehicle
 * and one customer"), all created in one transaction - if any vehicle is
 * unavailable nothing is saved.
 */
router.post('/', canEdit, async (req, res) => {
  const b = parse(
    z
      .object({
        customerId: id,
        vehicleIds: z.array(id).min(1, 'Select at least one vehicle').max(20),
        pickupDate: isoDate,
        expectedReturnDate: isoDate,
        status: z.enum(['Pending', 'Confirmed']).default('Pending'),
      })
      .refine((v) => v.pickupDate < v.expectedReturnDate, dateRange),
    req.body,
  );
  const vehicleIds = [...new Set(b.vehicleIds)];
  const today = (await query('SELECT CURRENT_DATE::text AS d')).rows[0].d;
  if (b.pickupDate < today) throw badRequest('Pickup date cannot be in the past.');

  const ids = await withTransaction(async (c) => {
    await assertLicenceValid(c, b.customerId, b.expectedReturnDate);
    const created = [];
    for (const vehicleId of vehicleIds) {
      await assertVehicleAvailable(c, vehicleId, b.pickupDate, b.expectedReturnDate);
      const { rows } = await c.query(
        `INSERT INTO BOOKING (CustomerID, VehicleID, EmployeeID, BookingDate, PickupDate, ExpectedReturnDate, BookingStatus)
         VALUES ($1, $2, $3, CURRENT_DATE, $4, $5, $6) RETURNING BookingID`,
        [b.customerId, vehicleId, req.user.id, b.pickupDate, b.expectedReturnDate, b.status],
      );
      created.push(rows[0].bookingid);
    }
    return created;
  });

  const { rows } = await query('SELECT * FROM vw_booking_summary WHERE BookingID = ANY($1) ORDER BY BookingID', [ids]);
  res.status(201).json({
    bookings: rows,
    numberOfVehicles: rows.length,
    numberOfDays: rows[0].planneddays,
    vehicleDays: rows.reduce((s, r) => s + r.planneddays, 0),
    totalAmount: rows.reduce((s, r) => s + r.totalamount, 0),
  });
});

// Change dates or vehicle while the booking has not been handed over
router.put('/:id', canEdit, async (req, res) => {
  const bookingId = idParam(req);
  const b = parse(
    z
      .object({ vehicleId: id, pickupDate: isoDate, expectedReturnDate: isoDate })
      .refine((v) => v.pickupDate < v.expectedReturnDate, dateRange),
    req.body,
  );
  await withTransaction(async (c) => {
    // Lock the booking row so two users cannot edit it at the same time
    await c.query('SELECT 1 FROM BOOKING WHERE BookingID = $1 FOR UPDATE', [bookingId]);
    const cur = (await c.query('SELECT * FROM vw_booking_summary WHERE BookingID = $1', [bookingId])).rows[0];
    if (!cur) throw notFound('Booking');
    if (!['Pending', 'Confirmed'].includes(cur.bookingstatus) || cur.rentalid) {
      throw badRequest('Only pending or confirmed bookings that have not been handed over can be changed.');
    }
    await assertLicenceValid(c, cur.customerid, b.expectedReturnDate);
    await assertVehicleAvailable(c, b.vehicleId, b.pickupDate, b.expectedReturnDate, bookingId);
    // If the vehicle changes, the agreed rate follows the new vehicle's current rate
    await c.query(
      `UPDATE BOOKING
          SET PickupDate = $1, ExpectedReturnDate = $2,
              AgreedDailyRate = CASE WHEN VehicleID = $3 THEN AgreedDailyRate
                                     ELSE (SELECT DailyRate FROM VEHICLE WHERE VehicleID = $3) END,
              VehicleID = $3
        WHERE BookingID = $4`,
      [b.pickupDate, b.expectedReturnDate, b.vehicleId, bookingId],
    );
  });
  res.json(await getBookingDetail(bookingId));
});

// Pending -> Confirmed, after re-checking licence and availability
router.post('/:id/confirm', canEdit, async (req, res) => {
  const bookingId = idParam(req);
  await withTransaction(async (c) => {
    const { rows } = await c.query('SELECT * FROM BOOKING WHERE BookingID = $1 FOR UPDATE', [bookingId]);
    const bk = rows[0];
    if (!bk) throw notFound('Booking');
    if (bk.bookingstatus !== 'Pending') throw badRequest(`Only pending bookings can be confirmed (this one is ${bk.bookingstatus}).`);
    await assertLicenceValid(c, bk.customerid, bk.expectedreturndate);
    await assertVehicleAvailable(c, bk.vehicleid, bk.pickupdate, bk.expectedreturndate);
    // The trigger and the exclusion constraint re-check this atomically.
    await c.query(`UPDATE BOOKING SET BookingStatus = 'Confirmed' WHERE BookingID = $1`, [bookingId]);
  });
  res.json(await getBookingDetail(bookingId));
});

// Cancel instead of delete (history is kept)
router.post('/:id/cancel', canEdit, async (req, res) => {
  const bookingId = idParam(req);
  const { rows } = await query('SELECT b.BookingStatus, r.RentalID FROM BOOKING b LEFT JOIN RENTAL r ON r.BookingID = b.BookingID WHERE b.BookingID = $1', [bookingId]);
  if (!rows[0]) throw notFound('Booking');
  if (rows[0].rentalid) throw badRequest('This booking has already been handed over and cannot be cancelled. Record the return instead.');
  if (!['Pending', 'Confirmed'].includes(rows[0].bookingstatus)) {
    throw badRequest(`A ${rows[0].bookingstatus.toLowerCase()} booking cannot be cancelled.`);
  }
  await query(`UPDATE BOOKING SET BookingStatus = 'Cancelled' WHERE BookingID = $1`, [bookingId]);
  res.json(await getBookingDetail(bookingId));
});

module.exports = router;
module.exports.assertLicenceValid = assertLicenceValid;
module.exports.assertVehicleAvailable = assertVehicleAvailable;
module.exports.getBookingDetail = getBookingDetail;
