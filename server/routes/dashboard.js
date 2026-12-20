// Dashboard: the day's operational picture, laid out the way rental
// back-office systems do it (fleet status, leaving / returning today,
// late returns, utilisation, revenue).
const express = require('express');
const { query } = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  const [kpi, outByDay, revenueByMonth, byCategory, leaving, returning, overdue, recent] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*) FROM VEHICLE)                                        AS TotalVehicles,
        (SELECT COUNT(*) FROM VEHICLE WHERE VehicleStatus <> 'Inactive')      AS ActiveFleet,
        (SELECT COUNT(*) FROM VEHICLE WHERE VehicleStatus = 'Available')      AS Available,
        (SELECT COUNT(*) FROM VEHICLE WHERE VehicleStatus = 'Rented')         AS Rented,
        (SELECT COUNT(*) FROM VEHICLE WHERE VehicleStatus = 'Maintenance')    AS InMaintenance,
        (SELECT COUNT(*) FROM VEHICLE WHERE VehicleStatus = 'Inactive')       AS Inactive,
        (SELECT COUNT(*) FROM RENTAL WHERE RentalStatus = 'Active')           AS ActiveRentals,
        (SELECT COUNT(*) FROM vw_active_rentals WHERE IsOverdue)              AS Overdue,
        (SELECT COUNT(*) FROM vw_active_rentals WHERE ExpectedReturnDate = CURRENT_DATE) AS DueToday,
        (SELECT COUNT(*) FROM BOOKING b WHERE b.BookingStatus = 'Confirmed' AND b.PickupDate <= CURRENT_DATE
            AND NOT EXISTS (SELECT 1 FROM RENTAL r WHERE r.BookingID = b.BookingID)) AS LeavingToday,
        (SELECT COUNT(*) FROM BOOKING WHERE BookingStatus = 'Pending')        AS PendingBookings,
        (SELECT COUNT(*) FROM BOOKING b WHERE b.BookingStatus = 'Confirmed'
            AND b.PickupDate BETWEEN CURRENT_DATE + 1 AND CURRENT_DATE + 7
            AND NOT EXISTS (SELECT 1 FROM RENTAL r WHERE r.BookingID = b.BookingID)) AS UpcomingWeek,
        (SELECT COUNT(*) FROM MAINTENANCE WHERE MaintenanceStatus <> 'Completed') AS OpenMaintenance,
        (SELECT COALESCE(SUM(CASE PaymentStatus WHEN 'Paid' THEN AmountPaid WHEN 'Refunded' THEN -AmountPaid ELSE 0 END), 0)
           FROM PAYMENT WHERE PaymentDate >= date_trunc('month', CURRENT_DATE))  AS RevenueThisMonth,
        (SELECT COALESCE(SUM(CASE PaymentStatus WHEN 'Paid' THEN AmountPaid WHEN 'Refunded' THEN -AmountPaid ELSE 0 END), 0)
           FROM PAYMENT WHERE PaymentDate >= date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'
                          AND PaymentDate <  date_trunc('month', CURRENT_DATE)
                          AND EXTRACT(DAY FROM PaymentDate) <= EXTRACT(DAY FROM CURRENT_DATE)) AS RevenueLastMonthToDate,
        (SELECT COALESCE(SUM(BalanceDue), 0) FROM vw_booking_summary
          WHERE BookingStatus IN ('Confirmed', 'Completed') AND BalanceDue > 0)   AS OutstandingBalance,
        (SELECT COALESCE(SUM(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)), 0)
           FROM RENTAL r WHERE r.ActualPickupDate >= date_trunc('month', CURRENT_DATE)) AS DaysRentedThisMonth,
        (SELECT COUNT(*) FROM RENTAL r WHERE r.ActualPickupDate >= date_trunc('month', CURRENT_DATE)) AS RentalsThisMonth
    `),
    // Number of vehicles out on rent on each of the last 30 days
    query(`
      SELECT d::date AS Day,
             (SELECT COUNT(*) FROM RENTAL r
               WHERE r.ActualPickupDate <= d
                 AND COALESCE(r.ActualReturnDate, CURRENT_DATE + 1) > d) AS VehiclesOut
        FROM generate_series(CURRENT_DATE - 29, CURRENT_DATE, INTERVAL '1 day') d
       ORDER BY d`),
    query(`
      SELECT to_char(m, 'YYYY-MM') AS Month, to_char(m, 'Mon') AS Label,
             COALESCE((SELECT SUM(CASE PaymentStatus WHEN 'Paid' THEN AmountPaid WHEN 'Refunded' THEN -AmountPaid ELSE 0 END)
                         FROM PAYMENT p WHERE date_trunc('month', p.PaymentDate) = m), 0) AS Revenue,
             (SELECT COUNT(*) FROM RENTAL r WHERE date_trunc('month', r.ActualPickupDate) = m) AS Rentals
        FROM generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
                             date_trunc('month', CURRENT_DATE), INTERVAL '1 month') m
       ORDER BY m`),
    query(`
      SELECT vc.CategoryName,
             COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus <> 'Inactive')   AS Total,
             COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus = 'Available')   AS Available,
             COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus = 'Rented')      AS Rented,
             COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus = 'Maintenance') AS Maintenance
        FROM VEHICLE_CATEGORY vc LEFT JOIN VEHICLE v ON v.CategoryID = vc.CategoryID
       GROUP BY vc.CategoryName ORDER BY Total DESC, vc.CategoryName`),
    query(`
      SELECT * FROM vw_booking_summary
       WHERE BookingStatus = 'Confirmed' AND RentalID IS NULL AND PickupDate <= CURRENT_DATE
       ORDER BY PickupDate, BookingID`),
    query(`SELECT * FROM vw_active_rentals WHERE ExpectedReturnDate = CURRENT_DATE ORDER BY RentalID`),
    query(`SELECT * FROM vw_active_rentals WHERE IsOverdue ORDER BY DaysOverdue DESC`),
    query(`SELECT * FROM vw_booking_summary ORDER BY BookingID DESC LIMIT 6`),
  ]);

  const k = kpi.rows[0];
  const utilisation = k.activefleet ? Math.round((1000 * k.rented) / k.activefleet) / 10 : 0;
  const avg30 = outByDay.rows.reduce((s, r) => s + r.vehiclesout, 0) / Math.max(outByDay.rows.length, 1);

  res.json({
    kpi: {
      ...k,
      utilisation,
      utilisation30: k.activefleet ? Math.round((1000 * avg30) / k.activefleet) / 10 : 0,
    },
    vehiclesOutByDay: outByDay.rows,
    revenueByMonth: revenueByMonth.rows,
    fleetByCategory: byCategory.rows,
    leavingToday: leaving.rows,
    returningToday: returning.rows,
    overdue: overdue.rows,
    recentBookings: recent.rows,
  });
});

module.exports = router;
