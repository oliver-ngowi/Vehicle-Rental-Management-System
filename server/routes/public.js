// Public showroom for the customer website: no sign-in needed.
// Only what a customer should see: no registration plates, no other
// customers' details, no internal notes.
const express = require('express');
const { query } = require('../db');
const { notFound } = require('../lib/errors');
const { z, parse, isoDate, id, idParam } = require('../lib/validate');
const { buildQuote } = require('../lib/pricing');

const router = express.Router();

const dateRange = { message: 'The return date must be after the pickup date', path: ['to'] };

const PUBLIC_VEHICLE = `
  v.VehicleID, v.Make, v.Model, v.ManufacturingYear, v.Colour, v.DailyRate,
  v.Seats, v.Doors, v.Transmission, v.FuelType, v.LuggageCapacity, v.ImageURL,
  vc.CategoryID, vc.CategoryName, vc.Description AS CategoryDescription,
  (v.VehicleStatus = 'Maintenance') AS InWorkshop`;

// GET /public/categories - categories with how many cars and the price range
router.get('/categories', async (req, res) => {
  const { rows } = await query(
    `SELECT vc.CategoryID, vc.CategoryName, vc.Description,
            COUNT(v.VehicleID) AS VehicleCount, MIN(v.DailyRate) AS FromRate, MAX(v.Seats) AS MaxSeats
       FROM VEHICLE_CATEGORY vc
       JOIN VEHICLE v ON v.CategoryID = vc.CategoryID AND v.VehicleStatus <> 'Inactive'
      GROUP BY vc.CategoryID ORDER BY MIN(v.DailyRate)`,
  );
  res.json(rows);
});

// GET /public/extras - protection plans, equipment and services on offer
router.get('/extras', async (req, res) => {
  const { rows } = await query(
    `SELECT ExtraID, ExtraName, Description, ExtraType, PriceType, Price, MaxQuantity
       FROM EXTRA WHERE IsActive ORDER BY ExtraType, Price`,
  );
  res.json(rows);
});

/**
 * GET /public/vehicles?from&to&categoryId&transmission&fuel&minSeats&maxRate&colour&sort
 * Every vehicle in the fleet (except retired ones). With dates, each car
 * says whether it can be booked for that period (same rule as the desk:
 * fn_available_vehicles).
 */
router.get('/vehicles', async (req, res) => {
  const q = parse(
    z
      .object({
        from: isoDate.optional(),
        to: isoDate.optional(),
        categoryId: id.optional(),
        transmission: z.enum(['Automatic', 'Manual']).optional(),
        fuel: z.enum(['Petrol', 'Diesel', 'Hybrid', 'Electric']).optional(),
        minSeats: z.coerce.number().int().min(1).max(60).optional(),
        maxRate: z.coerce.number().positive().optional(),
        colour: z.string().trim().max(30).optional(),
        sort: z.enum(['price-asc', 'price-desc', 'newest', 'seats']).default('price-asc'),
      })
      .refine((v) => !v.from || !v.to || v.from < v.to, dateRange)
      .refine((v) => !v.from === !v.to, { message: 'Give both a pickup and a return date', path: ['to'] }),
    req.query,
  );
  const params = [];
  const where = [`v.VehicleStatus <> 'Inactive'`];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (q.categoryId) add('v.CategoryID = ?', q.categoryId);
  if (q.transmission) add('v.Transmission = ?', q.transmission);
  if (q.fuel) add('v.FuelType = ?', q.fuel);
  if (q.minSeats) add('v.Seats >= ?', q.minSeats);
  if (q.maxRate) add('v.DailyRate <= ?', q.maxRate);
  if (q.colour) add('lower(v.Colour) = lower(?)', q.colour);

  let availableSql = 'NULL::boolean';
  if (q.from) {
    params.push(q.from, q.to);
    availableSql = `EXISTS (SELECT 1 FROM fn_available_vehicles($${params.length - 1}, $${params.length}) a
                             WHERE a.VehicleID = v.VehicleID)`;
  }
  const order = {
    'price-asc': 'v.DailyRate, v.Make',
    'price-desc': 'v.DailyRate DESC, v.Make',
    newest: 'v.ManufacturingYear DESC NULLS LAST, v.DailyRate',
    seats: 'v.Seats DESC NULLS LAST, v.DailyRate',
  }[q.sort];

  const { rows } = await query(
    `SELECT ${PUBLIC_VEHICLE}, ${availableSql} AS Available
       FROM VEHICLE v JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
      WHERE ${where.join(' AND ')}
      ORDER BY ${q.from ? `(${availableSql}) DESC, ` : ''}${order}`,
    params,
  );
  const days = q.from ? Math.round((Date.parse(q.to) - Date.parse(q.from)) / 86400000) : null;

  // Facets for the filter panel (whole fleet, not just this result)
  const facets = await query(
    `SELECT ARRAY_AGG(DISTINCT Colour ORDER BY Colour) FILTER (WHERE Colour IS NOT NULL) AS Colours,
            MIN(DailyRate) AS MinRate, MAX(DailyRate) AS MaxRate
       FROM VEHICLE WHERE VehicleStatus <> 'Inactive'`,
  );
  res.json({ from: q.from ?? null, to: q.to ?? null, days, vehicles: rows, facets: facets.rows[0] });
});

// GET /public/vehicles/:id - one car, the dates it is taken, and similar cars
router.get('/vehicles/:id', async (req, res) => {
  const vId = idParam(req);
  const { rows } = await query(
    `SELECT ${PUBLIC_VEHICLE}
       FROM VEHICLE v JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
      WHERE v.VehicleID = $1 AND v.VehicleStatus <> 'Inactive'`,
    [vId],
  );
  const vehicle = rows[0];
  if (!vehicle) throw notFound('Vehicle');

  // Periods in the next 120 days when the car is taken: confirmed bookings
  // and active rentals (an overdue rental blocks until it comes back).
  // Only the dates are shared, never who booked.
  const [busy, similar] = await Promise.all([
    query(
      `SELECT b.PickupDate AS StartDate, b.ExpectedReturnDate AS EndDate
         FROM BOOKING b
        WHERE b.VehicleID = $1 AND b.BookingStatus = 'Confirmed'
          AND NOT EXISTS (SELECT 1 FROM RENTAL r WHERE r.BookingID = b.BookingID)
          AND b.ExpectedReturnDate > CURRENT_DATE AND b.PickupDate < CURRENT_DATE + 120
       UNION ALL
       SELECT r.ActualPickupDate, GREATEST(b.ExpectedReturnDate, CURRENT_DATE + 1)
         FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
        WHERE b.VehicleID = $1 AND r.RentalStatus = 'Active'
       ORDER BY 1`,
      [vId],
    ),
    query(
      `SELECT ${PUBLIC_VEHICLE}
         FROM VEHICLE v JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
        WHERE v.VehicleStatus <> 'Inactive' AND v.VehicleID <> $1
        ORDER BY (v.CategoryID = $2) DESC, abs(v.DailyRate - $3) LIMIT 3`,
      [vId, vehicle.categoryid, vehicle.dailyrate],
    ),
  ]);
  res.json({ ...vehicle, busy: busy.rows, similar: similar.rows });
});

// POST /public/quote - price for a car, dates and extras (used by checkout)
router.post('/quote', async (req, res) => {
  const b = parse(
    z
      .object({
        vehicleId: id,
        pickupDate: isoDate,
        returnDate: isoDate,
        extras: z.array(z.object({ extraId: id, quantity: z.coerce.number().int().min(0).max(10) })).max(20).default([]),
      })
      .refine((v) => v.pickupDate < v.returnDate, { ...dateRange, path: ['returnDate'] }),
    req.body,
  );
  const quote = await buildQuote({ query }, b);
  const avail = await query(
    `SELECT EXISTS (SELECT 1 FROM fn_available_vehicles($1, $2) a WHERE a.VehicleID = $3) AS ok,
            (SELECT VehicleStatus = 'Maintenance' FROM VEHICLE WHERE VehicleID = $3) AS in_workshop`,
    [b.pickupDate, b.returnDate, b.vehicleId],
  );
  // inWorkshop lets the checkout say why a car cannot be booked
  res.json({ ...quote, available: avail.rows[0].ok, inWorkshop: !!avail.rows[0].in_workshop });
});

module.exports = router;
