// Price quote for a booking: the same formula as vw_booking_summary
//   rental  = days x daily rate
//   extras  = per-day extras x quantity x days + per-rental extras x quantity
//   total   = rental + extras
const { badRequest, notFound } = require('./errors');

const cents = (n) => Math.round(Number(n) * 100) / 100;
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/**
 * @param db       pg pool or transaction client (anything with .query)
 * @param input    { vehicleId, pickupDate, returnDate, extras: [{ extraId, quantity }] }
 */
async function buildQuote(db, { vehicleId, pickupDate, returnDate, extras = [] }) {
  const { rows } = await db.query(
    `SELECT v.VehicleID, v.Make, v.Model, v.DailyRate, v.VehicleStatus, vc.CategoryName
       FROM VEHICLE v JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID WHERE v.VehicleID = $1`,
    [vehicleId],
  );
  const vehicle = rows[0];
  if (!vehicle || vehicle.vehiclestatus === 'Inactive') throw notFound('Vehicle');

  const days = daysBetween(pickupDate, returnDate);
  if (days < 1) throw badRequest('The return date must be at least one day after the pickup date.');

  // Merge duplicates, drop zero quantities
  const wanted = new Map();
  for (const e of extras) {
    if (e.quantity > 0) wanted.set(e.extraId, (wanted.get(e.extraId) || 0) + e.quantity);
  }

  const lines = [];
  if (wanted.size) {
    const found = await db.query(
      'SELECT ExtraID, ExtraName, ExtraType, PriceType, Price, MaxQuantity FROM EXTRA WHERE IsActive AND ExtraID = ANY($1)',
      [[...wanted.keys()]],
    );
    if (found.rows.length !== wanted.size) throw badRequest('One of the selected extras is no longer offered.');
    let protection = 0;
    for (const x of found.rows) {
      const quantity = wanted.get(x.extraid);
      if (quantity > x.maxquantity) throw badRequest(`You can add at most ${x.maxquantity} × ${x.extraname}.`);
      if (x.extratype === 'Protection') protection += 1;
      const amount = cents(x.pricetype === 'PerDay' ? x.price * quantity * days : x.price * quantity);
      lines.push({
        extraId: x.extraid,
        name: x.extraname,
        type: x.extratype,
        priceType: x.pricetype,
        unitPrice: x.price,
        quantity,
        amount,
      });
    }
    if (protection > 1) throw badRequest('Choose only one protection plan.');
  }

  const rentalAmount = cents(days * vehicle.dailyrate);
  const extrasAmount = cents(lines.reduce((s, l) => s + l.amount, 0));
  return {
    vehicle: {
      id: vehicle.vehicleid,
      name: `${vehicle.make} ${vehicle.model}`,
      category: vehicle.categoryname,
      dailyRate: vehicle.dailyrate,
    },
    pickupDate,
    returnDate,
    days,
    rentalAmount,
    extras: lines.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)),
    extrasAmount,
    total: cents(rentalAmount + extrasAmount),
  };
}

module.exports = { buildQuote, daysBetween };
