-- =====================================================================
--  VEHICLE RENTAL MANAGEMENT SYSTEM
--  02_rules_and_views.sql  -  Business rules (triggers), views, functions
--
--  Section 7 of the specification lists validation rules. Rules that a
--  single-row CHECK can express live in 01_schema.sql. Rules that need
--  to look at OTHER rows or tables are enforced here with triggers, so
--  they hold no matter which client writes to the database (the web
--  app, psql, pgAdmin, a script ...).
-- =====================================================================

-- ---------------------------------------------------------------------
-- R1. BOOKING
--   * AgreedDailyRate defaults to the vehicle's current DailyRate.
--   * "A vehicle marked Maintenance or Inactive must not be booked."
--   * "Before confirming a booking, check that the same vehicle has no
--      overlapping confirmed booking or active rental."
--     - overlapping CONFIRMED bookings: excl_booking_no_overlap (01)
--     - overlapping ACTIVE RENTALS: checked here. An overdue rental is
--       treated as occupying the vehicle until today, because the car
--       physically has not come back yet.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_booking_rules() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_status  VARCHAR(20);
    v_rate    NUMERIC(10,2);
    v_clash   INTEGER;
BEGIN
    SELECT VehicleStatus, DailyRate INTO v_status, v_rate
    FROM VEHICLE WHERE VehicleID = NEW.VehicleID;

    IF TG_OP = 'INSERT' AND NEW.AgreedDailyRate IS NULL THEN
        NEW.AgreedDailyRate := v_rate;
    END IF;

    -- Only re-check when the booking becomes (or stays) live with a new
    -- vehicle, new dates or a new status.
    IF NEW.BookingStatus IN ('Pending', 'Confirmed') AND (
         TG_OP = 'INSERT'
         OR NEW.VehicleID          IS DISTINCT FROM OLD.VehicleID
         OR NEW.PickupDate         IS DISTINCT FROM OLD.PickupDate
         OR NEW.ExpectedReturnDate IS DISTINCT FROM OLD.ExpectedReturnDate
         OR NEW.BookingStatus      IS DISTINCT FROM OLD.BookingStatus)
    THEN
        IF v_status IN ('Maintenance', 'Inactive') THEN
            RAISE EXCEPTION 'Vehicle % is marked % and cannot be booked', NEW.VehicleID, v_status
                USING ERRCODE = 'check_violation', HINT = 'vehicle_not_bookable';
        END IF;

        IF NEW.BookingStatus = 'Confirmed' THEN
            SELECT r.RentalID INTO v_clash
            FROM RENTAL r
            JOIN BOOKING b ON b.BookingID = r.BookingID
            WHERE b.VehicleID = NEW.VehicleID
              AND r.RentalStatus = 'Active'
              AND b.BookingID <> NEW.BookingID
              AND daterange(r.ActualPickupDate,
                            GREATEST(b.ExpectedReturnDate, CURRENT_DATE + 1), '[)')
                  && daterange(NEW.PickupDate, NEW.ExpectedReturnDate, '[)')
            LIMIT 1;

            IF v_clash IS NOT NULL THEN
                RAISE EXCEPTION 'Vehicle % is out on active rental % during the requested dates', NEW.VehicleID, v_clash
                    USING ERRCODE = 'exclusion_violation', HINT = 'active_rental_overlap';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_booking_rules ON BOOKING;
CREATE TRIGGER trg_booking_rules
BEFORE INSERT OR UPDATE ON BOOKING
FOR EACH ROW EXECUTE FUNCTION fn_booking_rules();

-- ---------------------------------------------------------------------
-- R1b. [ADDITION] BOOKING_EXTRA
--   * UnitPrice / PriceType default to the extra's current catalogue
--     price, frozen from then on (like AgreedDailyRate).
--   * Only active extras can be added, up to the extra's MaxQuantity.
--   * At most one protection plan per booking.
--   * Extras change only while the booking is Pending or Confirmed and
--     the vehicle has not been handed over.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_booking_extra_rules() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_extra    EXTRA%ROWTYPE;
    v_status   VARCHAR(20);
    v_rented   BOOLEAN;
    v_booking  INTEGER := CASE WHEN TG_OP = 'DELETE' THEN OLD.BookingID ELSE NEW.BookingID END;
BEGIN
    SELECT b.BookingStatus, EXISTS (SELECT 1 FROM RENTAL r WHERE r.BookingID = b.BookingID)
      INTO v_status, v_rented
      FROM BOOKING b WHERE b.BookingID = v_booking;

    IF v_status NOT IN ('Pending', 'Confirmed') OR v_rented THEN
        RAISE EXCEPTION 'Extras can only be changed before the vehicle is handed over (booking % is %)', v_booking, v_status
            USING ERRCODE = 'check_violation', HINT = 'booking_extras_locked';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    SELECT * INTO v_extra FROM EXTRA WHERE ExtraID = NEW.ExtraID;

    IF TG_OP = 'INSERT' THEN
        IF NOT v_extra.IsActive THEN
            RAISE EXCEPTION '% is no longer offered', v_extra.ExtraName
                USING ERRCODE = 'check_violation', HINT = 'extra_inactive';
        END IF;
        NEW.UnitPrice := COALESCE(NEW.UnitPrice, v_extra.Price);
        NEW.PriceType := COALESCE(NEW.PriceType, v_extra.PriceType);
    END IF;

    IF NEW.Quantity > v_extra.MaxQuantity THEN
        RAISE EXCEPTION 'At most % of % can be added to one booking', v_extra.MaxQuantity, v_extra.ExtraName
            USING ERRCODE = 'check_violation', HINT = 'extra_quantity';
    END IF;

    IF v_extra.ExtraType = 'Protection' AND EXISTS (
         SELECT 1 FROM BOOKING_EXTRA be JOIN EXTRA e ON e.ExtraID = be.ExtraID
          WHERE be.BookingID = NEW.BookingID AND e.ExtraType = 'Protection' AND be.ExtraID <> NEW.ExtraID)
    THEN
        RAISE EXCEPTION 'A booking can have only one protection plan'
            USING ERRCODE = 'check_violation', HINT = 'one_protection_plan';
    END IF;

    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_booking_extra_rules ON BOOKING_EXTRA;
CREATE TRIGGER trg_booking_extra_rules
BEFORE INSERT OR UPDATE OR DELETE ON BOOKING_EXTRA
FOR EACH ROW EXECUTE FUNCTION fn_booking_extra_rules();

-- ---------------------------------------------------------------------
-- R2. RENTAL (handover)
--   * "Only confirmed bookings should proceed to vehicle handover."
--   * The vehicle must physically be available (not rented / in the
--     workshop / retired).
--   * After insert the vehicle becomes 'Rented'.
--   * When the rental is completed (return), the booking becomes
--     'Completed' and the vehicle goes back to 'Available'.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_rental_before_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_booking_status VARCHAR(20);
    v_vehicle_status VARCHAR(20);
BEGIN
    SELECT b.BookingStatus, v.VehicleStatus INTO v_booking_status, v_vehicle_status
    FROM BOOKING b JOIN VEHICLE v ON v.VehicleID = b.VehicleID
    WHERE b.BookingID = NEW.BookingID;

    IF v_booking_status IS DISTINCT FROM 'Confirmed' THEN
        RAISE EXCEPTION 'Only confirmed bookings can proceed to handover (booking % is %)', NEW.BookingID, v_booking_status
            USING ERRCODE = 'check_violation', HINT = 'booking_not_confirmed';
    END IF;

    IF v_vehicle_status <> 'Available' THEN
        RAISE EXCEPTION 'Vehicle cannot be handed over while its status is %', v_vehicle_status
            USING ERRCODE = 'check_violation', HINT = 'vehicle_not_available';
    END IF;

    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_rental_before_insert ON RENTAL;
CREATE TRIGGER trg_rental_before_insert
BEFORE INSERT ON RENTAL
FOR EACH ROW EXECUTE FUNCTION fn_rental_before_insert();

CREATE OR REPLACE FUNCTION fn_rental_sync_status() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_vehicle INTEGER;
BEGIN
    SELECT VehicleID INTO v_vehicle FROM BOOKING WHERE BookingID = NEW.BookingID;

    IF TG_OP = 'INSERT' THEN
        UPDATE VEHICLE SET VehicleStatus = 'Rented' WHERE VehicleID = v_vehicle;
    ELSIF NEW.RentalStatus = 'Completed' AND OLD.RentalStatus = 'Active' THEN
        UPDATE BOOKING SET BookingStatus = 'Completed' WHERE BookingID = NEW.BookingID;
        UPDATE VEHICLE SET VehicleStatus = 'Available'
        WHERE VehicleID = v_vehicle AND VehicleStatus = 'Rented';
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_rental_sync_status ON RENTAL;
CREATE TRIGGER trg_rental_sync_status
AFTER INSERT OR UPDATE OF RentalStatus ON RENTAL
FOR EACH ROW EXECUTE FUNCTION fn_rental_sync_status();

-- ---------------------------------------------------------------------
-- R3. MAINTENANCE
--   "If service or repair is needed, create a maintenance record and set
--    the vehicle status to Maintenance. Return it to Available when work
--    is complete."
--   * Open work (Pending / In Progress) -> vehicle 'Maintenance'.
--   * Completed, and no other open work on that vehicle -> 'Available'.
--   * Open work cannot start on a vehicle that is out on rent.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_maintenance_rules() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_status VARCHAR(20);
BEGIN
    SELECT VehicleStatus INTO v_status FROM VEHICLE WHERE VehicleID = NEW.VehicleID;

    IF NEW.MaintenanceStatus IN ('Pending', 'In Progress') THEN
        IF v_status = 'Rented' THEN
            RAISE EXCEPTION 'Vehicle % is out on rent; record the return before opening maintenance work', NEW.VehicleID
                USING ERRCODE = 'check_violation', HINT = 'vehicle_rented';
        END IF;
        IF v_status = 'Available' THEN
            UPDATE VEHICLE SET VehicleStatus = 'Maintenance' WHERE VehicleID = NEW.VehicleID;
        END IF;
    ELSIF NEW.MaintenanceStatus = 'Completed' AND v_status = 'Maintenance' THEN
        IF NOT EXISTS (SELECT 1 FROM MAINTENANCE
                       WHERE VehicleID = NEW.VehicleID
                         AND MaintenanceID <> NEW.MaintenanceID
                         AND MaintenanceStatus IN ('Pending', 'In Progress')) THEN
            UPDATE VEHICLE SET VehicleStatus = 'Available' WHERE VehicleID = NEW.VehicleID;
        END IF;
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_maintenance_rules ON MAINTENANCE;
CREATE TRIGGER trg_maintenance_rules
AFTER INSERT OR UPDATE OF MaintenanceStatus, VehicleID ON MAINTENANCE
FOR EACH ROW EXECUTE FUNCTION fn_maintenance_rules();

-- ---------------------------------------------------------------------
-- R4. "Keep historical bookings and payments; cancel or mark records
--      instead of deleting important transaction history."
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_block_history_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% rows are transaction history and cannot be deleted; change their status instead', TG_TABLE_NAME
        USING ERRCODE = 'restrict_violation', HINT = 'history_protected';
END $$;

DROP TRIGGER IF EXISTS trg_booking_no_delete ON BOOKING;
CREATE TRIGGER trg_booking_no_delete BEFORE DELETE ON BOOKING
FOR EACH ROW EXECUTE FUNCTION fn_block_history_delete();
DROP TRIGGER IF EXISTS trg_payment_no_delete ON PAYMENT;
CREATE TRIGGER trg_payment_no_delete BEFORE DELETE ON PAYMENT
FOR EACH ROW EXECUTE FUNCTION fn_block_history_delete();
DROP TRIGGER IF EXISTS trg_rental_no_delete ON RENTAL;
CREATE TRIGGER trg_rental_no_delete  BEFORE DELETE ON RENTAL
FOR EACH ROW EXECUTE FUNCTION fn_block_history_delete();

-- =====================================================================
--  VIEWS  (section 9: "Create reusable lists of available vehicles and
--  active rentals")
-- =====================================================================

-- Dropped first so the file can be re-run to upgrade an existing database
-- (CREATE OR REPLACE VIEW cannot remove or reorder columns).
DROP VIEW IF EXISTS vw_available_vehicles;
DROP VIEW IF EXISTS vw_booking_summary;
DROP VIEW IF EXISTS vw_active_rentals;
DROP FUNCTION IF EXISTS fn_available_vehicles(DATE, DATE, INTEGER);

-- Vehicles currently marked Available (query A of the document, plus category)
CREATE VIEW vw_available_vehicles AS
SELECT v.VehicleID, v.RegistrationNumber, v.Make, v.Model, v.ManufacturingYear,
       v.Colour, v.DailyRate, vc.CategoryID, vc.CategoryName,
       v.Seats, v.Doors, v.Transmission, v.FuelType, v.LuggageCapacity, v.ImageURL
FROM VEHICLE v
JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
WHERE v.VehicleStatus = 'Available';

-- Every booking with the derived figures staff need on screen:
--   PlannedDays     = ExpectedReturnDate - PickupDate     (number of days booked)
--   ActualDays      = days the vehicle was / has been out (number of days rented)
--   ChargeableDays  = GREATEST(PlannedDays, ActualDays)   late return => extra days
--   RentalAmount    = ChargeableDays x AgreedDailyRate
--   ExtrasAmount    = per-day extras x ChargeableDays + per-rental extras
--   TotalAmount     = RentalAmount + ExtrasAmount          (0 for cancelled)
--   TotalPaid       = SUM of 'Paid' payments; TotalRefunded = SUM of 'Refunded'
--   BalanceDue      = TotalAmount - TotalPaid + TotalRefunded
-- None of these are stored, so they can never drift out of date (3NF).
CREATE VIEW vw_booking_summary AS
WITH pay AS (
    SELECT BookingID,
           COALESCE(SUM(AmountPaid) FILTER (WHERE PaymentStatus = 'Paid'), 0)     AS TotalPaid,
           COALESCE(SUM(AmountPaid) FILTER (WHERE PaymentStatus = 'Refunded'), 0) AS TotalRefunded,
           COUNT(*) AS PaymentCount
    FROM PAYMENT GROUP BY BookingID
), ext AS (
    SELECT BookingID,
           COALESCE(SUM(UnitPrice * Quantity) FILTER (WHERE PriceType = 'PerDay'), 0)    AS ExtrasPerDay,
           COALESCE(SUM(UnitPrice * Quantity) FILTER (WHERE PriceType = 'PerRental'), 0) AS ExtrasFixed,
           COUNT(*) AS ExtraCount
    FROM BOOKING_EXTRA GROUP BY BookingID
), base AS (
    SELECT b.BookingID, b.CustomerID, b.VehicleID, b.EmployeeID, b.BookingDate,
           b.PickupDate, b.ExpectedReturnDate, b.BookingStatus, b.AgreedDailyRate,
           c.FirstName || ' ' || c.LastName AS CustomerName, c.PhoneNumber AS CustomerPhone,
           v.RegistrationNumber, v.Make, v.Model, vc.CategoryName,
           COALESCE(e.FirstName || ' ' || e.LastName, 'Customer (online)') AS EmployeeName,
           r.RentalID, r.RentalStatus, r.ActualPickupDate, r.ActualReturnDate,
           (b.ExpectedReturnDate - b.PickupDate) AS PlannedDays,
           CASE
               WHEN r.RentalID IS NULL THEN NULL
               ELSE GREATEST(1, COALESCE(r.ActualReturnDate, CURRENT_DATE) - r.ActualPickupDate)
           END AS ActualDays,
           COALESCE(p.TotalPaid, 0) AS TotalPaid,
           COALESCE(p.TotalRefunded, 0) AS TotalRefunded,
           COALESCE(p.PaymentCount, 0) AS PaymentCount,
           b.BookingChannel,
           COALESCE(x.ExtrasPerDay, 0) AS ExtrasPerDay,
           COALESCE(x.ExtrasFixed, 0)  AS ExtrasFixed,
           COALESCE(x.ExtraCount, 0)   AS ExtraCount
    FROM BOOKING b
    JOIN CUSTOMER c          ON c.CustomerID = b.CustomerID
    JOIN VEHICLE v           ON v.VehicleID = b.VehicleID
    JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
    LEFT JOIN EMPLOYEE e     ON e.EmployeeID = b.EmployeeID
    LEFT JOIN RENTAL r       ON r.BookingID = b.BookingID
    LEFT JOIN pay p          ON p.BookingID = b.BookingID
    LEFT JOIN ext x          ON x.BookingID = b.BookingID
), calc AS (
    SELECT base.*,
           GREATEST(PlannedDays, COALESCE(ActualDays, 0)) AS ChargeableDays
    FROM base
)
SELECT calc.*,
       GREATEST(0, COALESCE(ActualDays, 0) - PlannedDays)                AS ExtraDays,
       CASE WHEN BookingStatus = 'Cancelled' THEN 0
            ELSE ChargeableDays * AgreedDailyRate END                    AS RentalAmount,
       CASE WHEN BookingStatus = 'Cancelled' THEN 0
            ELSE ChargeableDays * ExtrasPerDay + ExtrasFixed END         AS ExtrasAmount,
       CASE WHEN BookingStatus = 'Cancelled' THEN 0
            ELSE ChargeableDays * (AgreedDailyRate + ExtrasPerDay) + ExtrasFixed
       END                                                               AS TotalAmount,
       CASE WHEN BookingStatus = 'Cancelled' THEN 0
            ELSE ChargeableDays * (AgreedDailyRate + ExtrasPerDay) + ExtrasFixed
       END - TotalPaid + TotalRefunded                                   AS BalanceDue,
       (RentalStatus = 'Active' AND ExpectedReturnDate < CURRENT_DATE)   AS IsOverdue
FROM calc;

-- Active rentals (query D of the document, extended)
CREATE VIEW vw_active_rentals AS
SELECT r.RentalID, b.BookingID, v.VehicleID, v.RegistrationNumber, v.Make, v.Model,
       c.CustomerID, c.FirstName || ' ' || c.LastName AS CustomerName, c.PhoneNumber AS CustomerPhone,
       r.ActualPickupDate, b.ExpectedReturnDate, r.PickupMileage, r.PickupFuelLevel,
       e.FirstName || ' ' || e.LastName AS HandledBy,
       GREATEST(1, CURRENT_DATE - r.ActualPickupDate)      AS DaysOut,
       GREATEST(0, CURRENT_DATE - b.ExpectedReturnDate)    AS DaysOverdue,
       (b.ExpectedReturnDate < CURRENT_DATE)               AS IsOverdue
FROM RENTAL r
JOIN BOOKING b  ON b.BookingID = r.BookingID
JOIN VEHICLE v  ON v.VehicleID = b.VehicleID
JOIN CUSTOMER c ON c.CustomerID = b.CustomerID
JOIN EMPLOYEE e ON e.EmployeeID = r.EmployeeID
WHERE r.RentalStatus = 'Active';

-- =====================================================================
--  FUNCTION  fn_available_vehicles(from, to)
--  Section 11: "Vehicle availability checking by date".
--  A vehicle is available for [p_from, p_to) when
--    * it is not in Maintenance or Inactive, and
--    * no CONFIRMED booking for it overlaps the period, and
--    * no ACTIVE rental of it overlaps (overdue rentals count until today).
--  A car that is out today but due back before p_from IS returned, so
--  future bookings can be taken on it.
-- =====================================================================
CREATE OR REPLACE FUNCTION fn_available_vehicles(p_from DATE, p_to DATE, p_category INTEGER DEFAULT NULL)
RETURNS TABLE (
    VehicleID INTEGER, RegistrationNumber VARCHAR, Make VARCHAR, Model VARCHAR,
    ManufacturingYear SMALLINT, Colour VARCHAR, DailyRate NUMERIC, VehicleStatus VARCHAR,
    CategoryID INTEGER, CategoryName VARCHAR,
    Seats SMALLINT, Doors SMALLINT, Transmission VARCHAR, FuelType VARCHAR,
    LuggageCapacity SMALLINT, ImageURL VARCHAR
)
LANGUAGE sql STABLE AS $$
    SELECT v.VehicleID, v.RegistrationNumber, v.Make, v.Model, v.ManufacturingYear,
           v.Colour, v.DailyRate, v.VehicleStatus, vc.CategoryID, vc.CategoryName,
           v.Seats, v.Doors, v.Transmission, v.FuelType, v.LuggageCapacity, v.ImageURL
    FROM VEHICLE v
    JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
    WHERE v.VehicleStatus NOT IN ('Maintenance', 'Inactive')
      AND (p_category IS NULL OR v.CategoryID = p_category)
      AND NOT EXISTS (
            SELECT 1 FROM BOOKING b
            WHERE b.VehicleID = v.VehicleID
              AND b.BookingStatus = 'Confirmed'
              AND daterange(b.PickupDate, b.ExpectedReturnDate, '[)') && daterange(p_from, p_to, '[)'))
      AND NOT EXISTS (
            SELECT 1 FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
            WHERE b.VehicleID = v.VehicleID
              AND r.RentalStatus = 'Active'
              AND daterange(r.ActualPickupDate, GREATEST(b.ExpectedReturnDate, CURRENT_DATE + 1), '[)')
                  && daterange(p_from, p_to, '[)'))
    ORDER BY vc.CategoryName, v.DailyRate, v.RegistrationNumber;
$$;
