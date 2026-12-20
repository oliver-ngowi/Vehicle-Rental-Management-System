// Reports (sections 9-11 of the specification). Each report is one SQL
// statement; $1 / $2 are the optional from / to dates.
const express = require('express');
const { query } = require('../db');
const { notFound } = require('../lib/errors');
const { z, parse, isoDate } = require('../lib/validate');

const router = express.Router();

const REPORTS = {
  // ---- The six example queries from section 10, as written there ----
  'available-vehicles': {
    group: 'Specification queries',
    title: 'A. Vehicles marked available',
    description: 'SELECT + WHERE: every vehicle whose status is Available.',
    usesDates: false,
    sql: `SELECT VehicleID, RegistrationNumber, Make, Model, DailyRate
            FROM VEHICLE WHERE VehicleStatus = 'Available' ORDER BY RegistrationNumber`,
  },
  'bookings-detail': {
    group: 'Specification queries',
    title: 'B. Bookings with customer and vehicle details',
    description: 'JOIN of BOOKING, CUSTOMER and VEHICLE (pickup date in the period).',
    sql: `SELECT b.BookingID, c.FirstName, c.LastName, v.RegistrationNumber, v.Make, v.Model,
                 b.PickupDate, b.ExpectedReturnDate, (b.ExpectedReturnDate - b.PickupDate) AS Days, b.BookingStatus
            FROM BOOKING b
            JOIN CUSTOMER c ON c.CustomerID = b.CustomerID
            JOIN VEHICLE v  ON v.VehicleID = b.VehicleID
           WHERE b.PickupDate BETWEEN $1 AND $2
           ORDER BY b.PickupDate DESC, b.BookingID DESC`,
  },
  'payments-per-booking': {
    group: 'Specification queries',
    title: 'C. Total successful payments per booking',
    description: 'GROUP BY + SUM over payments with status Paid.',
    sql: `SELECT BookingID, COUNT(*) AS Payments, SUM(AmountPaid) AS TotalPaid
            FROM PAYMENT
           WHERE PaymentStatus = 'Paid' AND PaymentDate BETWEEN $1 AND $2
           GROUP BY BookingID ORDER BY BookingID DESC`,
  },
  'active-rentals': {
    group: 'Specification queries',
    title: 'D. Active rentals',
    description: 'Vehicles currently out, with days out and days overdue.',
    usesDates: false,
    sql: `SELECT RentalID, BookingID, RegistrationNumber, CustomerName, ActualPickupDate, ExpectedReturnDate,
                 PickupMileage, DaysOut, DaysOverdue
            FROM vw_active_rentals ORDER BY ExpectedReturnDate`,
  },
  'vehicles-per-category': {
    group: 'Specification queries',
    title: 'E. Number of vehicles in each category',
    description: 'COUNT with LEFT JOIN so empty categories show 0.',
    usesDates: false,
    sql: `SELECT vc.CategoryName, COUNT(v.VehicleID) AS VehicleCount,
                 COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus = 'Available') AS Available,
                 COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus = 'Rented') AS Rented
            FROM VEHICLE_CATEGORY vc LEFT JOIN VEHICLE v ON v.CategoryID = vc.CategoryID
           GROUP BY vc.CategoryName ORDER BY VehicleCount DESC`,
  },
  'maintenance-cost-per-vehicle': {
    group: 'Specification queries',
    title: 'F. Maintenance cost per vehicle',
    description: 'GROUP BY + SUM of maintenance cost, highest first.',
    sql: `SELECT v.RegistrationNumber, v.Make, v.Model, COUNT(m.MaintenanceID) AS Jobs, SUM(m.Cost) AS TotalMaintenanceCost
            FROM VEHICLE v JOIN MAINTENANCE m ON m.VehicleID = v.VehicleID
           WHERE m.MaintenanceDate BETWEEN $1 AND $2
           GROUP BY v.RegistrationNumber, v.Make, v.Model ORDER BY TotalMaintenanceCost DESC`,
  },

  // ---- Operational reports ----
  'rental-volume-by-month': {
    group: 'Rental volume',
    title: 'Vehicles and days rented per month',
    description: 'How many rentals, how many different vehicles and how many vehicle-days were rented each month.',
    chart: { x: 'month', y: 'daysrented' },
    sql: `SELECT to_char(date_trunc('month', r.ActualPickupDate), 'YYYY-MM') AS Month,
                 COUNT(*) AS Rentals,
                 COUNT(DISTINCT b.VehicleID) AS VehiclesRented,
                 SUM(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)) AS DaysRented,
                 ROUND(AVG(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)), 1) AS AvgDaysPerRental
            FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
           WHERE r.ActualPickupDate BETWEEN $1 AND $2
           GROUP BY 1 ORDER BY 1`,
  },
  'utilisation-by-vehicle': {
    group: 'Rental volume',
    title: 'Days rented and utilisation per vehicle',
    description: 'Days each vehicle spent on rent in the period, as a share of the days in the period.',
    chart: { x: 'registrationnumber', y: 'utilisationpct' },
    sql: `WITH p AS (SELECT $1::date AS f, LEAST($2::date, CURRENT_DATE) + 1 AS t)
          SELECT v.RegistrationNumber, v.Make || ' ' || v.Model AS Vehicle, vc.CategoryName,
                 COUNT(r.RentalID) AS Rentals,
                 COALESCE(SUM(GREATEST(0, LEAST(COALESCE(r.ActualReturnDate, CURRENT_DATE + 1), p.t)
                                          - GREATEST(r.ActualPickupDate, p.f))), 0) AS DaysRented,
                 (SELECT GREATEST(1, t - f) FROM p) AS DaysInPeriod,
                 ROUND(100.0 * COALESCE(SUM(GREATEST(0, LEAST(COALESCE(r.ActualReturnDate, CURRENT_DATE + 1), p.t)
                                          - GREATEST(r.ActualPickupDate, p.f))), 0) / (SELECT GREATEST(1, t - f) FROM p), 1) AS UtilisationPct
            FROM VEHICLE v
            JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
            CROSS JOIN p
            LEFT JOIN BOOKING b ON b.VehicleID = v.VehicleID
            LEFT JOIN RENTAL r  ON r.BookingID = b.BookingID
                               AND r.ActualPickupDate < p.t
                               AND COALESCE(r.ActualReturnDate, CURRENT_DATE + 1) > p.f
           GROUP BY v.VehicleID, v.RegistrationNumber, v.Make, v.Model, vc.CategoryName
           ORDER BY UtilisationPct DESC, v.RegistrationNumber`,
  },
  'days-rented-by-category': {
    group: 'Rental volume',
    title: 'Days rented and revenue by category',
    description: 'Rental days, vehicles used and amount billed per vehicle category.',
    chart: { x: 'categoryname', y: 'daysrented' },
    sql: `SELECT s.CategoryName, COUNT(*) AS Rentals, COUNT(DISTINCT s.VehicleID) AS VehiclesUsed,
                 SUM(s.ChargeableDays) AS DaysRented, SUM(s.TotalAmount) AS AmountBilled
            FROM vw_booking_summary s
           WHERE s.RentalID IS NOT NULL AND s.ActualPickupDate BETWEEN $1 AND $2
           GROUP BY s.CategoryName ORDER BY DaysRented DESC`,
  },
  'bookings-by-status': {
    group: 'Bookings',
    title: 'Bookings by status',
    description: 'COUNT of bookings made in the period, by status.',
    chart: { x: 'bookingstatus', y: 'bookings' },
    sql: `SELECT BookingStatus, COUNT(*) AS Bookings, SUM(ExpectedReturnDate - PickupDate) AS DaysBooked
            FROM BOOKING WHERE BookingDate BETWEEN $1 AND $2
           GROUP BY BookingStatus ORDER BY Bookings DESC`,
  },
  'late-returns': {
    group: 'Bookings',
    title: 'Late returns',
    description: 'Rentals returned after the expected return date, and the extra days charged.',
    sql: `SELECT BookingID, CustomerName, RegistrationNumber, ExpectedReturnDate, ActualReturnDate,
                 ExtraDays, AgreedDailyRate, ExtraDays * AgreedDailyRate AS ExtraCharge
            FROM vw_booking_summary
           WHERE ExtraDays > 0 AND COALESCE(ActualReturnDate, CURRENT_DATE) BETWEEN $1 AND $2
           ORDER BY ExtraDays DESC, BookingID DESC`,
  },
  'top-customers': {
    group: 'Bookings',
    title: 'Top customers',
    description: 'Customers ranked by rental days in the period.',
    sql: `SELECT CustomerName, COUNT(*) AS Rentals, SUM(ChargeableDays) AS DaysRented, SUM(TotalAmount) AS AmountBilled
            FROM vw_booking_summary
           WHERE RentalID IS NOT NULL AND ActualPickupDate BETWEEN $1 AND $2
           GROUP BY CustomerID, CustomerName ORDER BY DaysRented DESC LIMIT 20`,
  },
  'revenue-by-month': {
    group: 'Finance',
    title: 'Payments received per month',
    description: 'Paid minus refunded, by month.',
    chart: { x: 'month', y: 'netreceived' },
    sql: `SELECT to_char(date_trunc('month', PaymentDate), 'YYYY-MM') AS Month,
                 COUNT(*) FILTER (WHERE PaymentStatus = 'Paid') AS Transactions,
                 COALESCE(SUM(AmountPaid) FILTER (WHERE PaymentStatus = 'Paid'), 0) AS Received,
                 COALESCE(SUM(AmountPaid) FILTER (WHERE PaymentStatus = 'Refunded'), 0) AS Refunded,
                 COALESCE(SUM(AmountPaid) FILTER (WHERE PaymentStatus = 'Paid'), 0)
                   - COALESCE(SUM(AmountPaid) FILTER (WHERE PaymentStatus = 'Refunded'), 0) AS NetReceived
            FROM PAYMENT WHERE PaymentDate BETWEEN $1 AND $2
           GROUP BY 1 ORDER BY 1`,
  },
  'payments-by-method': {
    group: 'Finance',
    title: 'Payments by method',
    description: 'Cash, Bank, Mobile Money and Card totals.',
    chart: { x: 'paymentmethod', y: 'total' },
    sql: `SELECT PaymentMethod, COUNT(*) AS Transactions, SUM(AmountPaid) AS Total
            FROM PAYMENT WHERE PaymentStatus = 'Paid' AND PaymentDate BETWEEN $1 AND $2
           GROUP BY PaymentMethod ORDER BY Total DESC`,
  },
  'outstanding-balances': {
    group: 'Finance',
    title: 'Outstanding balances',
    description: 'Confirmed or completed bookings where the customer still owes money.',
    usesDates: false,
    sql: `SELECT BookingID, CustomerName, CustomerPhone, RegistrationNumber, BookingStatus,
                 ChargeableDays AS Days, TotalAmount, TotalPaid, BalanceDue
            FROM vw_booking_summary
           WHERE BookingStatus IN ('Confirmed', 'Completed') AND BalanceDue > 0
           ORDER BY BalanceDue DESC`,
  },
  'maintenance-history': {
    group: 'Maintenance',
    title: 'Highest maintenance costs',
    description: 'Maintenance jobs in the period, most expensive first (ORDER BY).',
    sql: `SELECT m.MaintenanceID, m.MaintenanceDate, v.RegistrationNumber, m.MaintenanceType,
                 m.MaintenanceStatus, m.Cost, m.Description
            FROM MAINTENANCE m JOIN VEHICLE v ON v.VehicleID = m.VehicleID
           WHERE m.MaintenanceDate BETWEEN $1 AND $2
           ORDER BY m.Cost DESC, m.MaintenanceDate DESC`,
  },
  'vehicle-profitability': {
    group: 'Maintenance',
    title: 'Revenue vs maintenance cost per vehicle',
    description: 'Amount billed for rentals minus maintenance spend, per vehicle.',
    sql: `SELECT v.RegistrationNumber, v.Make || ' ' || v.Model AS Vehicle,
                 COALESCE(rv.Billed, 0) AS AmountBilled, COALESCE(mc.Cost, 0) AS MaintenanceCost,
                 COALESCE(rv.Billed, 0) - COALESCE(mc.Cost, 0) AS Net
            FROM VEHICLE v
            LEFT JOIN (SELECT VehicleID, SUM(TotalAmount) AS Billed FROM vw_booking_summary
                        WHERE RentalID IS NOT NULL AND ActualPickupDate BETWEEN $1 AND $2 GROUP BY VehicleID) rv
                   ON rv.VehicleID = v.VehicleID
            LEFT JOIN (SELECT VehicleID, SUM(Cost) AS Cost FROM MAINTENANCE
                        WHERE MaintenanceDate BETWEEN $1 AND $2 GROUP BY VehicleID) mc
                   ON mc.VehicleID = v.VehicleID
           ORDER BY Net DESC`,
  },
};

router.get('/', (req, res) => {
  res.json(
    Object.entries(REPORTS).map(([key, r]) => ({
      key,
      group: r.group,
      title: r.title,
      description: r.description,
      usesDates: r.usesDates !== false,
      chart: r.chart || null,
    })),
  );
});

router.get('/:key', async (req, res) => {
  const report = REPORTS[req.params.key];
  if (!report) throw notFound('Report');
  const q = parse(z.object({ from: isoDate.optional(), to: isoDate.optional() }), req.query);
  const params = report.usesDates === false ? [] : [q.from || '1900-01-01', q.to || '2999-12-31'];
  const { rows, fields } = await query(report.sql, params);
  res.json({
    key: req.params.key,
    title: report.title,
    description: report.description,
    chart: report.chart || null,
    columns: fields.map((f) => f.name),
    rows,
  });
});

module.exports = router;
