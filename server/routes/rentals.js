// RENTAL - vehicle handover (check-out) and return (check-in)
const express = require('express');
const { query, withTransaction } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound, badRequest } = require('../lib/errors');
const { z, parse, isoDate, id, idParam, optionalText } = require('../lib/validate');
const { assertLicenceValid, getBookingDetail } = require('./bookings');

const router = express.Router();
const canView = authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.CASHIER);
const canEdit = authorize(ROLES.ADMIN, ROLES.OFFICER);

const FUEL = ['Empty', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'Full'];
const CONDITION = ['Good', 'Damaged', 'Needs Inspection'];

router.get('/', canView, async (req, res) => {
  const status = req.query.status === 'Completed' ? 'Completed' : req.query.status === 'all' ? null : 'Active';
  const params = [];
  let where = '';
  if (status) {
    params.push(status);
    where = 'WHERE r.RentalStatus = $1';
  }
  const { rows } = await query(
    `SELECT r.*, s.CustomerName, s.CustomerPhone, s.RegistrationNumber, s.Make, s.Model, s.CategoryName,
            s.PickupDate, s.ExpectedReturnDate, s.PlannedDays, s.ActualDays, s.ExtraDays, s.ChargeableDays,
            s.TotalAmount, s.TotalPaid, s.BalanceDue, s.IsOverdue,
            GREATEST(0, CURRENT_DATE - s.ExpectedReturnDate) AS DaysOverdue,
            (r.ReturnMileage - r.PickupMileage) AS DistanceDriven,
            e.FirstName || ' ' || e.LastName AS HandledBy
       FROM RENTAL r
       JOIN vw_booking_summary s ON s.BookingID = r.BookingID
       JOIN EMPLOYEE e ON e.EmployeeID = r.EmployeeID
       ${where}
      ORDER BY ${status === 'Active' ? 's.ExpectedReturnDate ASC' : 'r.RentalID DESC'}
      LIMIT 500`,
    params,
  );
  res.json(rows);
});

/**
 * POST /rentals  - vehicle handover.
 * Creates the RENTAL row with the actual pickup date, odometer and fuel.
 * The database trigger refuses it unless the booking is Confirmed and the
 * vehicle is Available, then marks the vehicle Rented.
 */
router.post('/', canEdit, async (req, res) => {
  const b = parse(
    z.object({
      bookingId: id,
      actualPickupDate: isoDate.optional(),
      pickupMileage: z.coerce.number().int().min(0),
      pickupFuelLevel: z.enum(FUEL),
    }),
    req.body,
  );
  const rentalId = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `SELECT b.*, CURRENT_DATE::text AS today FROM BOOKING b WHERE b.BookingID = $1 FOR UPDATE`,
      [b.bookingId],
    );
    const bk = rows[0];
    if (!bk) throw notFound('Booking');
    if (bk.bookingstatus !== 'Confirmed') {
      throw badRequest(`Only confirmed bookings can be handed over (this booking is ${bk.bookingstatus}).`);
    }
    const pickup = b.actualPickupDate || bk.today;
    if (pickup > bk.today) throw badRequest('Actual pickup date cannot be in the future.');
    // An early handover could clash with another booking on this vehicle
    // that was never checked; change the booking dates first instead.
    if (pickup < bk.pickupdate) {
      throw badRequest(`This booking starts on ${bk.pickupdate}. Edit the booking dates to hand the vehicle over earlier.`);
    }
    if (pickup >= bk.expectedreturndate) throw badRequest('Actual pickup date must be before the expected return date.');
    await assertLicenceValid(c, bk.customerid, bk.expectedreturndate);

    // Odometers only go forward: compare with the last reading on record.
    const last = await c.query(
      `SELECT MAX(GREATEST(r.PickupMileage, COALESCE(r.ReturnMileage, 0))) AS m
         FROM RENTAL r JOIN BOOKING x ON x.BookingID = r.BookingID WHERE x.VehicleID = $1`,
      [bk.vehicleid],
    );
    if (last.rows[0].m !== null && b.pickupMileage < last.rows[0].m) {
      throw badRequest(`Pickup mileage cannot be lower than the last recorded reading (${last.rows[0].m} km).`);
    }

    const ins = await c.query(
      `INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel, RentalStatus)
       VALUES ($1, $2, $3, $4, $5, 'Active') RETURNING RentalID`,
      [b.bookingId, req.user.id, pickup, b.pickupMileage, b.pickupFuelLevel],
    );
    return ins.rows[0].rentalid;
  });
  res.status(201).json({ rentalId, booking: await getBookingDetail(b.bookingId) });
});

/**
 * POST /rentals/:id/return  - vehicle check-in.
 * Records return date, mileage, fuel and condition. Triggers then mark the
 * booking Completed and the vehicle Available. If the vehicle came back
 * Damaged or Needing Inspection, a MAINTENANCE record is opened in the same
 * transaction, which moves the vehicle to Maintenance (workflow step 8).
 */
router.post('/:id/return', canEdit, async (req, res) => {
  const rentalId = idParam(req);
  const b = parse(
    z.object({
      actualReturnDate: isoDate.optional(),
      returnMileage: z.coerce.number().int().min(0),
      returnFuelLevel: z.enum(FUEL),
      returnCondition: z.enum(CONDITION),
      notes: optionalText(1000),
    }),
    req.body,
  );
  const bookingId = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `SELECT r.*, b.VehicleID, CURRENT_DATE::text AS today
         FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
        WHERE r.RentalID = $1 FOR UPDATE OF r`,
      [rentalId],
    );
    const r = rows[0];
    if (!r) throw notFound('Rental');
    if (r.rentalstatus !== 'Active') throw badRequest('This rental has already been returned.');
    const ret = b.actualReturnDate || r.today;
    if (ret > r.today) throw badRequest('Return date cannot be in the future.');
    if (ret < r.actualpickupdate) throw badRequest(`Return date cannot be before the pickup date (${r.actualpickupdate}).`);
    if (b.returnMileage < r.pickupmileage) {
      throw badRequest(`Return mileage must be at least the pickup mileage (${r.pickupmileage} km).`);
    }

    await c.query(
      `UPDATE RENTAL
          SET ActualReturnDate = $1, ReturnMileage = $2, ReturnFuelLevel = $3,
              ReturnCondition = $4, RentalStatus = 'Completed'
        WHERE RentalID = $5`,
      [ret, b.returnMileage, b.returnFuelLevel, b.returnCondition, rentalId],
    );

    if (b.returnCondition !== 'Good') {
      await c.query(
        `INSERT INTO MAINTENANCE (VehicleID, EmployeeID, MaintenanceDate, MaintenanceType, Description, Cost, MaintenanceStatus)
         VALUES ($1, $2, $3, $4, $5, 0, 'Pending')`,
        [
          r.vehicleid,
          req.user.id,
          ret,
          b.returnCondition === 'Damaged' ? 'Repair' : 'Inspection',
          `Reported at return of rental #${rentalId} (booking #${r.bookingid}): vehicle returned ${b.returnCondition.toLowerCase()}.` +
            (b.notes ? ` Notes: ${b.notes}` : ''),
        ],
      );
    }
    return r.bookingid;
  });
  res.json(await getBookingDetail(bookingId));
});

module.exports = router;
