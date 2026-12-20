// VEHICLE, plus availability checking by date (section 11)
const express = require('express');
const { query } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound, badRequest } = require('../lib/errors');
const { z, parse, requiredText, optionalText, isoDate, id, money, idParam } = require('../lib/validate');

const router = express.Router();

const vehicleSchema = z.object({
  categoryId: id,
  registrationNumber: requiredText(20).transform((v) => v.toUpperCase()),
  make: requiredText(40),
  model: requiredText(40),
  manufacturingYear: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  colour: optionalText(30),
  dailyRate: money.positive('must be greater than zero'),
  // Showroom details (all optional)
  seats: z.coerce.number().int().min(1).max(60).optional().nullable(),
  doors: z.coerce.number().int().min(1).max(6).optional().nullable(),
  transmission: z.enum(['Automatic', 'Manual']).optional().nullable(),
  fuelType: z.enum(['Petrol', 'Diesel', 'Hybrid', 'Electric']).optional().nullable(),
  luggageCapacity: z.coerce.number().int().min(0).max(30).optional().nullable(),
  imageUrl: z
    .union([z.literal(''), z.null(), z.string().trim().max(500).regex(/^(https?:\/\/|\/)\S+$/, 'must start with https:// or /')])
    .optional()
    .transform((v) => v || null),
});
const specs = (b) => [b.seats ?? null, b.doors ?? null, b.transmission ?? null, b.fuelType ?? null, b.luggageCapacity ?? null, b.imageUrl ?? null];

// Current odometer = latest reading recorded at pickup or return (derived,
// so the VEHICLE table stays exactly as specified).
const SELECT_VEHICLES = `
  SELECT v.VehicleID, v.CategoryID, vc.CategoryName, v.RegistrationNumber, v.Make, v.Model,
         v.ManufacturingYear, v.Colour, v.DailyRate, v.VehicleStatus,
         v.Seats, v.Doors, v.Transmission, v.FuelType, v.LuggageCapacity, v.ImageURL,
         (SELECT MAX(GREATEST(r.PickupMileage, COALESCE(r.ReturnMileage, 0)))
            FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID WHERE b.VehicleID = v.VehicleID) AS CurrentMileage,
         (SELECT COUNT(*) FROM MAINTENANCE m WHERE m.VehicleID = v.VehicleID
             AND m.MaintenanceStatus IN ('Pending', 'In Progress')) AS OpenMaintenance,
         (SELECT COALESCE(SUM(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - GREATEST(r.ActualPickupDate, CURRENT_DATE - 30))), 0)
            FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
           WHERE b.VehicleID = v.VehicleID
             AND COALESCE(r.ActualReturnDate, CURRENT_DATE) > CURRENT_DATE - 30) AS DaysRented30,
         (SELECT b.ExpectedReturnDate FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
           WHERE b.VehicleID = v.VehicleID AND r.RentalStatus = 'Active' LIMIT 1) AS DueBack,
         (SELECT MIN(b.PickupDate) FROM BOOKING b WHERE b.VehicleID = v.VehicleID
             AND b.BookingStatus = 'Confirmed' AND b.PickupDate >= CURRENT_DATE
             AND NOT EXISTS (SELECT 1 FROM RENTAL r WHERE r.BookingID = b.BookingID)) AS NextBooking
    FROM VEHICLE v
    JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID`;

router.get('/', async (req, res) => {
  const params = [];
  const where = [];
  if (req.query.status) {
    params.push(req.query.status);
    where.push(`v.VehicleStatus = $${params.length}`);
  }
  if (req.query.categoryId) {
    params.push(Number(req.query.categoryId));
    where.push(`v.CategoryID = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${req.query.search}%`);
    where.push(`(v.RegistrationNumber ILIKE $${params.length} OR v.Make || ' ' || v.Model ILIKE $${params.length})`);
  }
  const { rows } = await query(
    `${SELECT_VEHICLES} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY vc.CategoryName, v.RegistrationNumber`,
    params,
  );
  res.json(rows);
});

// GET /vehicles/availability?from=YYYY-MM-DD&to=YYYY-MM-DD[&categoryId=]
router.get('/availability', async (req, res) => {
  const q = parse(
    z
      .object({ from: isoDate, to: isoDate, categoryId: id.optional() })
      .refine((v) => v.from < v.to, { message: 'Return date must be after pickup date', path: ['to'] }),
    req.query,
  );
  const { rows } = await query('SELECT * FROM fn_available_vehicles($1, $2, $3)', [q.from, q.to, q.categoryId ?? null]);
  const days = Math.round((Date.parse(q.to) - Date.parse(q.from)) / 86400000);
  res.json({ from: q.from, to: q.to, days, vehicles: rows });
});

// GET /vehicles/timeline?from=YYYY-MM-DD&days=14  - data for the fleet planner
router.get('/timeline', async (req, res) => {
  const q = parse(
    z.object({ from: isoDate, days: z.coerce.number().int().min(1).max(62).default(14) }),
    req.query,
  );
  const vehicles = await query(
    `SELECT v.VehicleID, v.RegistrationNumber, v.Make, v.Model, v.VehicleStatus, vc.CategoryName
       FROM VEHICLE v JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
      WHERE v.VehicleStatus <> 'Inactive'
      ORDER BY vc.CategoryName, v.RegistrationNumber`,
  );
  const events = await query(
    `SELECT b.BookingID, b.VehicleID, b.BookingStatus, s.CustomerName, s.RentalStatus,
            COALESCE(s.ActualPickupDate, b.PickupDate) AS StartDate,
            CASE WHEN s.RentalStatus = 'Completed' THEN s.ActualReturnDate
                 WHEN s.RentalStatus = 'Active' THEN GREATEST(b.ExpectedReturnDate, CURRENT_DATE + 1)
                 ELSE b.ExpectedReturnDate END AS EndDate,
            s.IsOverdue
       FROM BOOKING b JOIN vw_booking_summary s ON s.BookingID = b.BookingID
      WHERE b.BookingStatus IN ('Pending', 'Confirmed', 'Completed')
        AND COALESCE(s.ActualPickupDate, b.PickupDate) < $1::date + $2::int
        AND CASE WHEN s.RentalStatus = 'Completed' THEN s.ActualReturnDate
                 WHEN s.RentalStatus = 'Active' THEN GREATEST(b.ExpectedReturnDate, CURRENT_DATE + 1)
                 ELSE b.ExpectedReturnDate END > $1::date`,
    [q.from, q.days],
  );
  const maintenance = await query(
    `SELECT m.MaintenanceID, m.VehicleID, m.MaintenanceType, m.MaintenanceDate AS StartDate
       FROM MAINTENANCE m WHERE m.MaintenanceStatus IN ('Pending', 'In Progress')`,
  );
  res.json({ from: q.from, days: q.days, vehicles: vehicles.rows, events: events.rows, maintenance: maintenance.rows });
});

router.get('/:id', async (req, res) => {
  const vId = idParam(req);
  const { rows } = await query(`${SELECT_VEHICLES} WHERE v.VehicleID = $1`, [vId]);
  if (!rows[0]) throw notFound('Vehicle');
  const [bookings, maintenance, stats] = await Promise.all([
    query('SELECT * FROM vw_booking_summary WHERE VehicleID = $1 ORDER BY PickupDate DESC LIMIT 100', [vId]),
    query(
      `SELECT m.*, e.FirstName || ' ' || e.LastName AS EmployeeName
         FROM MAINTENANCE m JOIN EMPLOYEE e ON e.EmployeeID = m.EmployeeID
        WHERE m.VehicleID = $1 ORDER BY m.MaintenanceDate DESC, m.MaintenanceID DESC`,
      [vId],
    ),
    query(
      `SELECT (SELECT COUNT(*) FROM vw_booking_summary WHERE VehicleID = $1 AND RentalID IS NOT NULL) AS TotalRentals,
              (SELECT COALESCE(SUM(ActualDays), 0) FROM vw_booking_summary WHERE VehicleID = $1) AS TotalDaysRented,
              (SELECT COALESCE(SUM(TotalAmount), 0) FROM vw_booking_summary WHERE VehicleID = $1 AND RentalID IS NOT NULL) AS TotalRevenue,
              (SELECT COALESCE(SUM(Cost), 0) FROM MAINTENANCE WHERE VehicleID = $1) AS TotalMaintenanceCost`,
      [vId],
    ),
  ]);
  res.json({ ...rows[0], bookings: bookings.rows, maintenance: maintenance.rows, stats: stats.rows[0] });
});

router.post('/', authorize(ROLES.ADMIN), async (req, res) => {
  const b = parse(vehicleSchema, req.body);
  const { rows } = await query(
    `INSERT INTO VEHICLE (CategoryID, RegistrationNumber, Make, Model, ManufacturingYear, Colour, DailyRate, VehicleStatus,
                          Seats, Doors, Transmission, FuelType, LuggageCapacity, ImageURL)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'Available', $8, $9, $10, $11, $12, $13) RETURNING VehicleID`,
    [b.categoryId, b.registrationNumber, b.make, b.model, b.manufacturingYear ?? null, b.colour, b.dailyRate, ...specs(b)],
  );
  const out = await query(`${SELECT_VEHICLES} WHERE v.VehicleID = $1`, [rows[0].vehicleid]);
  res.status(201).json(out.rows[0]);
});

router.put('/:id', authorize(ROLES.ADMIN), async (req, res) => {
  const vId = idParam(req);
  const b = parse(vehicleSchema, req.body);
  const { rowCount } = await query(
    `UPDATE VEHICLE SET CategoryID = $1, RegistrationNumber = $2, Make = $3, Model = $4,
            ManufacturingYear = $5, Colour = $6, DailyRate = $7, Seats = $8, Doors = $9, Transmission = $10,
            FuelType = $11, LuggageCapacity = $12, ImageURL = $13
      WHERE VehicleID = $14`,
    [b.categoryId, b.registrationNumber, b.make, b.model, b.manufacturingYear ?? null, b.colour, b.dailyRate, ...specs(b), vId],
  );
  if (!rowCount) throw notFound('Vehicle');
  const out = await query(`${SELECT_VEHICLES} WHERE v.VehicleID = $1`, [vId]);
  res.json(out.rows[0]);
});

// Manual status change. 'Rented' is only ever set by a handover, and a
// vehicle with open maintenance work goes back to Available by completing it.
router.patch('/:id/status', authorize(ROLES.ADMIN, ROLES.MECHANIC), async (req, res) => {
  const vId = idParam(req);
  const { status } = parse(z.object({ status: z.enum(['Available', 'Maintenance', 'Inactive']) }), req.body);
  const cur = await query(`${SELECT_VEHICLES} WHERE v.VehicleID = $1`, [vId]);
  const v = cur.rows[0];
  if (!v) throw notFound('Vehicle');
  if (v.vehiclestatus === 'Rented') throw badRequest('This vehicle is out on rent. Record its return first.');
  if (status === 'Available' && v.openmaintenance > 0) {
    throw badRequest('This vehicle has open maintenance work. Mark the work as Completed to make it available.');
  }
  await query('UPDATE VEHICLE SET VehicleStatus = $1 WHERE VehicleID = $2', [status, vId]);
  const out = await query(`${SELECT_VEHICLES} WHERE v.VehicleID = $1`, [vId]);
  res.json(out.rows[0]);
});

// Safe delete: only a vehicle that was never booked or serviced.
router.delete('/:id', authorize(ROLES.ADMIN), async (req, res) => {
  const vId = idParam(req);
  const used = await query(
    `SELECT (SELECT COUNT(*) FROM BOOKING WHERE VehicleID = $1) + (SELECT COUNT(*) FROM MAINTENANCE WHERE VehicleID = $1) AS n`,
    [vId],
  );
  if (used.rows[0].n > 0) throw badRequest('This vehicle has booking or maintenance history. Set it to Inactive instead.');
  const { rowCount } = await query('DELETE FROM VEHICLE WHERE VehicleID = $1', [vId]);
  if (!rowCount) throw notFound('Vehicle');
  res.status(204).end();
});

module.exports = router;
