-- =====================================================================
--  VEHICLE RENTAL MANAGEMENT SYSTEM
--  04_example_queries.sql
--  Part 1: the six example queries from section 10 of the specification,
--          copied exactly. They run unchanged against this schema.
--  Part 2: extra reports used by the application.
--  Part 3: tests of the validation rules (each one must FAIL).
-- =====================================================================

-- ---------------- Part 1: specification queries (section 10) ---------

-- A. List vehicles marked available
SELECT VehicleID, RegistrationNumber, Make, Model, DailyRate
FROM VEHICLE
WHERE VehicleStatus = 'Available';

-- B. Show bookings with customer and vehicle details
SELECT b.BookingID, c.FirstName, c.LastName,
       v.RegistrationNumber, v.Make, v.Model,
       b.PickupDate, b.ExpectedReturnDate, b.BookingStatus
FROM BOOKING b
JOIN CUSTOMER c ON c.CustomerID = b.CustomerID
JOIN VEHICLE v ON v.VehicleID = b.VehicleID;

-- C. Total successful payments for each booking
SELECT BookingID, SUM(AmountPaid) AS TotalPaid
FROM PAYMENT
WHERE PaymentStatus = 'Paid'
GROUP BY BookingID;

-- D. Show active rentals
SELECT r.RentalID, b.BookingID, v.RegistrationNumber,
       r.ActualPickupDate, r.PickupMileage
FROM RENTAL r
JOIN BOOKING b ON b.BookingID = r.BookingID
JOIN VEHICLE v ON v.VehicleID = b.VehicleID
WHERE r.RentalStatus = 'Active';

-- E. Count vehicles in each category
SELECT vc.CategoryName, COUNT(v.VehicleID) AS VehicleCount
FROM VEHICLE_CATEGORY vc
LEFT JOIN VEHICLE v ON v.CategoryID = vc.CategoryID
GROUP BY vc.CategoryName;

-- F. Maintenance cost per vehicle
SELECT v.RegistrationNumber, SUM(m.Cost) AS TotalMaintenanceCost
FROM VEHICLE v
JOIN MAINTENANCE m ON m.VehicleID = v.VehicleID
GROUP BY v.RegistrationNumber;

-- ---------------- Part 2: application reports ------------------------

-- Vehicles free for a date range (availability check)
SELECT * FROM fn_available_vehicles(CURRENT_DATE + 1, CURRENT_DATE + 4);

-- Number of days and number of vehicles rented per month
SELECT to_char(date_trunc('month', r.ActualPickupDate), 'YYYY-MM') AS Month,
       COUNT(*)                                   AS Rentals,
       COUNT(DISTINCT b.VehicleID)                AS VehiclesRented,
       SUM(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)) AS DaysRented
FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
GROUP BY 1 ORDER BY 1;

-- Days rented and revenue per vehicle (utilisation, last 90 days)
SELECT v.RegistrationNumber, v.Make, v.Model,
       COUNT(r.RentalID) AS Rentals,
       COALESCE(SUM(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)), 0) AS DaysRented,
       ROUND(100.0 * COALESCE(SUM(GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)), 0) / 90, 1) AS UtilisationPct
FROM VEHICLE v
LEFT JOIN BOOKING b ON b.VehicleID = v.VehicleID
LEFT JOIN RENTAL r  ON r.BookingID = b.BookingID AND r.ActualPickupDate >= CURRENT_DATE - 90
GROUP BY v.VehicleID ORDER BY DaysRented DESC;

-- Bookings by status (COUNT)
SELECT BookingStatus, COUNT(*) FROM BOOKING GROUP BY BookingStatus ORDER BY 2 DESC;

-- Payments by method (GROUP BY + SUM)
SELECT PaymentMethod, COUNT(*) AS Transactions, SUM(AmountPaid) AS Total
FROM PAYMENT WHERE PaymentStatus = 'Paid'
GROUP BY PaymentMethod ORDER BY Total DESC;

-- Outstanding balances (money owed)
SELECT BookingID, CustomerName, RegistrationNumber, TotalAmount, TotalPaid, BalanceDue
FROM vw_booking_summary
WHERE BookingStatus IN ('Confirmed', 'Completed') AND BalanceDue > 0
ORDER BY BalanceDue DESC;

-- Highest maintenance costs (ORDER BY)
SELECT m.MaintenanceDate, v.RegistrationNumber, m.MaintenanceType, m.Cost
FROM MAINTENANCE m JOIN VEHICLE v ON v.VehicleID = m.VehicleID
ORDER BY m.Cost DESC LIMIT 10;

-- ---------------- Part 3: rule tests (each must raise an error) ------
-- Run inside a transaction you roll back, e.g.
--   BEGIN;  <statement>;  ROLLBACK;
--
-- Licence expiry before issue          -> chk_license_dates
--   UPDATE DRIVER_LICENSE SET ExpiryDate = IssueDate - 1 WHERE LicenseID = 1;
-- Pickup not before return             -> chk_booking_dates
--   INSERT INTO BOOKING (CustomerID, VehicleID, EmployeeID, PickupDate, ExpectedReturnDate)
--   VALUES (1, 1, 2, CURRENT_DATE + 5, CURRENT_DATE + 5);
-- Zero daily rate                      -> chk_vehicle_rate
--   UPDATE VEHICLE SET DailyRate = 0 WHERE VehicleID = 1;
-- Return mileage below pickup mileage  -> chk_rental_return_mileage
--   UPDATE RENTAL SET ReturnMileage = PickupMileage - 1, ActualReturnDate = CURRENT_DATE,
--          RentalStatus = 'Completed' WHERE RentalStatus = 'Active';
-- Booking a vehicle in Maintenance     -> trg_booking_rules
--   INSERT INTO BOOKING (CustomerID, VehicleID, EmployeeID, PickupDate, ExpectedReturnDate)
--   SELECT 1, VehicleID, 2, CURRENT_DATE + 30, CURRENT_DATE + 32 FROM VEHICLE WHERE VehicleStatus = 'Maintenance' LIMIT 1;
-- Handover of a pending booking        -> trg_rental_before_insert
--   INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage)
--   SELECT BookingID, 2, CURRENT_DATE, 1000 FROM BOOKING WHERE BookingStatus = 'Pending' LIMIT 1;
-- Second rental for the same booking   -> RENTAL.BookingID UNIQUE
-- Overlapping confirmed bookings       -> excl_booking_no_overlap
-- Deleting a payment                   -> trg_payment_no_delete
--   DELETE FROM PAYMENT WHERE PaymentID = 1;
