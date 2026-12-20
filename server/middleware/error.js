const { HttpError } = require('../lib/errors');

// Friendly messages for named constraints from database/01_schema.sql
const CONSTRAINT_MESSAGES = {
  customer_email_key: 'Another customer already uses this email address.',
  employee_email_key: 'Another employee already uses this email address.',
  driver_license_licensenumber_key: 'This licence number is already registered to another customer.',
  driver_license_customerid_key: 'This customer already has a licence record.',
  staff_role_rolename_key: 'A role with this name already exists.',
  vehicle_category_categoryname_key: 'A category with this name already exists.',
  vehicle_registrationnumber_key: 'A vehicle with this registration number already exists.',
  payment_referencenumber_key: 'This payment reference number has already been used.',
  rental_bookingid_key: 'This booking already has a rental record (a booking can have at most one rental).',
  chk_license_dates: 'Licence expiry date must be later than the issue date.',
  chk_booking_dates: 'Pickup date must be earlier than the expected return date.',
  chk_vehicle_rate: 'Daily rate must be greater than zero.',
  chk_payment_amount: 'Payment amount cannot be negative.',
  chk_maintenance_cost: 'Maintenance cost cannot be negative.',
  chk_rental_return_mileage: 'Return mileage must be greater than or equal to the pickup mileage.',
  chk_rental_return_date: 'Return date cannot be before the pickup date.',
  chk_customer_email: 'Enter a valid email address.',
  chk_employee_email: 'Enter a valid email address.',
  chk_vehicle_year: 'Manufacturing year looks invalid.',
  extra_extraname_key: 'An extra with this name already exists.',
  booking_extra_pkey: 'This extra is already on the booking. Change its quantity instead.',
  chk_extra_max: 'Protection plans can only be added once per booking; other extras up to 10.',
  chk_vehicle_seats: 'Seats must be between 1 and 60.',
  chk_vehicle_doors: 'Doors must be between 1 and 6.',
  chk_vehicle_luggage: 'Luggage capacity must be between 0 and 30 bags.',
  chk_vehicle_image: 'The photo address must start with https:// or /.',
  chk_booking_channel: 'A desk booking must record the employee who made it.',
  excl_booking_no_overlap:
    'This vehicle already has a confirmed booking that overlaps these dates. Choose other dates or another vehicle.',
};

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON.' });
  }

  // PostgreSQL errors (https://www.postgresql.org/docs/current/errcodes-appendix.html)
  if (err && typeof err.code === 'string' && err.code.length === 5) {
    const known = err.constraint && CONSTRAINT_MESSAGES[err.constraint];
    switch (err.code) {
      case '23505': // unique_violation
        return res.status(409).json({ error: known || 'A record with this value already exists.' });
      case '23P01': // exclusion_violation (overlap)
        return res.status(409).json({ error: known || err.message });
      case '23001': // restrict_violation
        // From the history-protection trigger (no constraint): pass its message on.
        if (!err.constraint) return res.status(409).json({ error: err.message });
      // falls through - an ON DELETE RESTRICT foreign key
      case '23503': // foreign_key_violation
        return res.status(409).json({
          error: 'This record is linked to other records and cannot be removed. Mark it inactive or cancelled instead.',
        });
      case '23514': // check_violation (CHECK constraints and trigger rules)
        return res.status(400).json({ error: known || err.message });
      case '23502': // not_null_violation
        return res.status(400).json({ error: `${err.column} is required.` });
      case '22P02':
      case '22007':
      case '22008':
        return res.status(400).json({ error: 'One of the values has an invalid format.' });
      default:
        break;
    }
  }

  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server.' });
}

module.exports = { errorHandler };
