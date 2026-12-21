-- =====================================================================
--  VEHICLE RENTAL MANAGEMENT SYSTEM
--  01_schema.sql  -  Tables, keys and constraints (PostgreSQL 13+)
--
--  Implements the 10-table design from the specification document in the
--  exact recommended creation order (section 8). Identifiers are written
--  as in the document (CustomerID, BookingStatus ...). PostgreSQL folds
--  unquoted identifiers to lower case, so the example queries in
--  section 10 of the document run unchanged.
--
--  Additions beyond the document are marked  [ADDITION]  and explained
--  in README.md.
-- =====================================================================

-- [ADDITION] btree_gist lets an EXCLUDE constraint combine "=" on an
-- integer with "&&" (overlaps) on a date range. Used for the
-- double-booking guard the document suggests in section 12.
-- Hosted platforms such as Supabase keep extensions in an "extensions"
-- schema; elsewhere it goes in the default schema.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
        CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
    ELSE
        CREATE EXTENSION IF NOT EXISTS btree_gist;
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- 1. CUSTOMER - each renter's personal and contact information
-- ---------------------------------------------------------------------
CREATE TABLE CUSTOMER (
    CustomerID   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    FirstName    VARCHAR(50)  NOT NULL,
    LastName     VARCHAR(50)  NOT NULL,
    PhoneNumber  VARCHAR(20)  NOT NULL,
    Email        VARCHAR(100) UNIQUE,
    Address      VARCHAR(150),
    CONSTRAINT chk_customer_names CHECK (btrim(FirstName) <> '' AND btrim(LastName) <> ''),
    CONSTRAINT chk_customer_email CHECK (Email IS NULL OR Email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

-- ---------------------------------------------------------------------
-- 2. STAFF_ROLE - lookup of staff role names
-- ---------------------------------------------------------------------
CREATE TABLE STAFF_ROLE (
    RoleID       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    RoleName     VARCHAR(40)  NOT NULL UNIQUE,
    Description  VARCHAR(150)
);

-- ---------------------------------------------------------------------
-- 3. VEHICLE_CATEGORY - reusable vehicle category names
-- ---------------------------------------------------------------------
CREATE TABLE VEHICLE_CATEGORY (
    CategoryID    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    CategoryName  VARCHAR(40)  NOT NULL UNIQUE,
    Description   VARCHAR(150)
);

-- ---------------------------------------------------------------------
-- 4. DRIVER_LICENSE - licence details kept separate from CUSTOMER
--    UNIQUE(CustomerID) => one current licence per customer (1 : 0..1)
-- ---------------------------------------------------------------------
CREATE TABLE DRIVER_LICENSE (
    LicenseID      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    CustomerID     INTEGER     NOT NULL UNIQUE
                   REFERENCES CUSTOMER (CustomerID) ON UPDATE CASCADE ON DELETE CASCADE,
    LicenseNumber  VARCHAR(40) NOT NULL UNIQUE,
    IssueDate      DATE        NOT NULL,
    ExpiryDate     DATE        NOT NULL,
    LicenseClass   VARCHAR(30) NOT NULL,
    CONSTRAINT chk_license_dates CHECK (ExpiryDate > IssueDate)
);

-- ---------------------------------------------------------------------
-- 5. EMPLOYEE - staff members
-- ---------------------------------------------------------------------
CREATE TABLE EMPLOYEE (
    EmployeeID   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    RoleID       INTEGER      NOT NULL
                 REFERENCES STAFF_ROLE (RoleID) ON UPDATE CASCADE ON DELETE RESTRICT,
    FirstName    VARCHAR(50)  NOT NULL,
    LastName     VARCHAR(50)  NOT NULL,
    PhoneNumber  VARCHAR(20)  NOT NULL,
    Email        VARCHAR(100) NOT NULL UNIQUE,
    CONSTRAINT chk_employee_email CHECK (Email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

-- ---------------------------------------------------------------------
-- 6. VEHICLE - each vehicle available for rental
-- ---------------------------------------------------------------------
CREATE TABLE VEHICLE (
    VehicleID           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    CategoryID          INTEGER       NOT NULL
                        REFERENCES VEHICLE_CATEGORY (CategoryID) ON UPDATE CASCADE ON DELETE RESTRICT,
    RegistrationNumber  VARCHAR(20)   NOT NULL UNIQUE,
    Make                VARCHAR(40)   NOT NULL,
    Model               VARCHAR(40)   NOT NULL,
    ManufacturingYear   SMALLINT,
    Colour              VARCHAR(30),
    DailyRate           NUMERIC(10,2) NOT NULL,
    VehicleStatus       VARCHAR(20)   NOT NULL DEFAULT 'Available',
    -- [ADDITION] Specifications shown to customers in the online showroom.
    -- They describe this particular vehicle, so they belong here (3NF).
    Seats               SMALLINT,
    Doors               SMALLINT,
    Transmission        VARCHAR(10),
    FuelType            VARCHAR(10),
    LuggageCapacity     SMALLINT,
    ImageURL            VARCHAR(500),
    CONSTRAINT chk_vehicle_rate   CHECK (DailyRate > 0),
    CONSTRAINT chk_vehicle_status CHECK (VehicleStatus IN ('Available', 'Rented', 'Maintenance', 'Inactive')),
    CONSTRAINT chk_vehicle_year   CHECK (ManufacturingYear IS NULL OR ManufacturingYear BETWEEN 1950 AND 2100),
    CONSTRAINT chk_vehicle_seats  CHECK (Seats IS NULL OR Seats BETWEEN 1 AND 60),
    CONSTRAINT chk_vehicle_doors  CHECK (Doors IS NULL OR Doors BETWEEN 1 AND 6),
    CONSTRAINT chk_vehicle_luggage CHECK (LuggageCapacity IS NULL OR LuggageCapacity BETWEEN 0 AND 30),
    CONSTRAINT chk_vehicle_transmission CHECK (Transmission IS NULL OR Transmission IN ('Automatic', 'Manual')),
    CONSTRAINT chk_vehicle_fuel   CHECK (FuelType IS NULL OR FuelType IN ('Petrol', 'Diesel', 'Hybrid', 'Electric')),
    CONSTRAINT chk_vehicle_image  CHECK (ImageURL IS NULL OR ImageURL ~* '^(https?://|/)')
);

-- ---------------------------------------------------------------------
-- 7. BOOKING - reservation details and planned rental dates
--    Each booking is for ONE customer and ONE vehicle (section 12).
--    Number of days is derived (ExpectedReturnDate - PickupDate) and
--    is NOT stored, to stay in 3NF. See vw_booking_summary.
-- ---------------------------------------------------------------------
CREATE TABLE BOOKING (
    BookingID           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    CustomerID          INTEGER     NOT NULL
                        REFERENCES CUSTOMER (CustomerID) ON UPDATE CASCADE ON DELETE RESTRICT,
    VehicleID           INTEGER     NOT NULL
                        REFERENCES VEHICLE (VehicleID)   ON UPDATE CASCADE ON DELETE RESTRICT,
    -- [ADDITION] NULL for bookings customers make themselves online; a
    -- booking made at the desk must name the employee (chk_booking_channel).
    EmployeeID          INTEGER     NULL
                        REFERENCES EMPLOYEE (EmployeeID) ON UPDATE CASCADE ON DELETE RESTRICT,
    BookingDate         DATE        NOT NULL DEFAULT CURRENT_DATE,
    PickupDate          DATE        NOT NULL,
    ExpectedReturnDate  DATE        NOT NULL,
    BookingStatus       VARCHAR(20) NOT NULL DEFAULT 'Pending',
    -- [ADDITION] Rate agreed when the booking was made. VEHICLE.DailyRate
    -- can change later; without this the value of old bookings would
    -- silently change. It is a fact about the booking, so 3NF holds.
    AgreedDailyRate     NUMERIC(10,2) NOT NULL,
    -- [ADDITION] Where the booking was made: at the rental desk by staff,
    -- or online by the customer through the customer portal.
    BookingChannel      VARCHAR(10) NOT NULL DEFAULT 'Desk',
    CONSTRAINT chk_booking_channel CHECK (
        BookingChannel IN ('Desk', 'Online') AND (BookingChannel = 'Online' OR EmployeeID IS NOT NULL)),
    CONSTRAINT chk_booking_dates  CHECK (PickupDate < ExpectedReturnDate),
    CONSTRAINT chk_booking_status CHECK (BookingStatus IN ('Pending', 'Confirmed', 'Cancelled', 'Completed')),
    CONSTRAINT chk_booking_rate   CHECK (AgreedDailyRate > 0),
    -- [ADDITION] Section 12 "advanced version": the database itself
    -- refuses two CONFIRMED bookings for the same vehicle whose date
    -- ranges overlap, even if two users click "confirm" at the same time.
    -- '[)' = the return day is free for the next pickup (same-day turnaround).
    CONSTRAINT excl_booking_no_overlap EXCLUDE USING gist (
        VehicleID WITH =,
        daterange(PickupDate, ExpectedReturnDate, '[)') WITH &&
    ) WHERE (BookingStatus = 'Confirmed')
);

-- ---------------------------------------------------------------------
-- 8. PAYMENT - each payment transaction for a booking (1 : many)
-- ---------------------------------------------------------------------
CREATE TABLE PAYMENT (
    PaymentID        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    BookingID        INTEGER       NOT NULL
                     REFERENCES BOOKING (BookingID) ON UPDATE CASCADE ON DELETE RESTRICT,
    PaymentDate      DATE          NOT NULL DEFAULT CURRENT_DATE,
    AmountPaid       NUMERIC(10,2) NOT NULL,
    PaymentMethod    VARCHAR(20)   NOT NULL,
    PaymentStatus    VARCHAR(20)   NOT NULL DEFAULT 'Paid',
    ReferenceNumber  VARCHAR(60)   UNIQUE,
    CONSTRAINT chk_payment_amount CHECK (AmountPaid >= 0),
    CONSTRAINT chk_payment_method CHECK (PaymentMethod IN ('Cash', 'Bank', 'Mobile Money', 'Card')),
    CONSTRAINT chk_payment_status CHECK (PaymentStatus IN ('Pending', 'Paid', 'Failed', 'Refunded'))
);

-- ---------------------------------------------------------------------
-- 9. RENTAL - actual handover and return (booking 1 : 0..1 rental)
-- ---------------------------------------------------------------------
CREATE TABLE RENTAL (
    RentalID          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    BookingID         INTEGER     NOT NULL UNIQUE
                      REFERENCES BOOKING (BookingID)   ON UPDATE CASCADE ON DELETE RESTRICT,
    EmployeeID        INTEGER     NOT NULL
                      REFERENCES EMPLOYEE (EmployeeID) ON UPDATE CASCADE ON DELETE RESTRICT,
    ActualPickupDate  DATE        NOT NULL,
    ActualReturnDate  DATE        NULL,
    PickupMileage     INTEGER     NOT NULL,
    ReturnMileage     INTEGER     NULL,
    PickupFuelLevel   VARCHAR(20),
    ReturnFuelLevel   VARCHAR(20),
    ReturnCondition   VARCHAR(30),
    RentalStatus      VARCHAR(20) NOT NULL DEFAULT 'Active',
    CONSTRAINT chk_rental_pickup_mileage CHECK (PickupMileage >= 0),
    CONSTRAINT chk_rental_return_mileage CHECK (ReturnMileage IS NULL OR (ReturnMileage >= 0 AND ReturnMileage >= PickupMileage)),
    CONSTRAINT chk_rental_return_date    CHECK (ActualReturnDate IS NULL OR ActualReturnDate >= ActualPickupDate),
    CONSTRAINT chk_rental_status         CHECK (RentalStatus IN ('Active', 'Completed')),
    CONSTRAINT chk_rental_condition      CHECK (ReturnCondition IS NULL OR ReturnCondition IN ('Good', 'Damaged', 'Needs Inspection')),
    -- Fuel recorded in eighths, the convention used by rental software.
    CONSTRAINT chk_rental_fuel           CHECK (
        (PickupFuelLevel IS NULL OR PickupFuelLevel IN ('Empty','1/8','1/4','3/8','1/2','5/8','3/4','7/8','Full')) AND
        (ReturnFuelLevel IS NULL OR ReturnFuelLevel IN ('Empty','1/8','1/4','3/8','1/2','5/8','3/4','7/8','Full'))),
    -- A completed rental must carry its return data; an active one must not.
    CONSTRAINT chk_rental_completion CHECK (
        (RentalStatus = 'Active'    AND ActualReturnDate IS NULL     AND ReturnMileage IS NULL) OR
        (RentalStatus = 'Completed' AND ActualReturnDate IS NOT NULL AND ReturnMileage IS NOT NULL))
);

-- ---------------------------------------------------------------------
-- 10. MAINTENANCE - inspection, repair and service history
-- ---------------------------------------------------------------------
CREATE TABLE MAINTENANCE (
    MaintenanceID      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    VehicleID          INTEGER       NOT NULL
                       REFERENCES VEHICLE (VehicleID)   ON UPDATE CASCADE ON DELETE RESTRICT,
    EmployeeID         INTEGER       NOT NULL
                       REFERENCES EMPLOYEE (EmployeeID) ON UPDATE CASCADE ON DELETE RESTRICT,
    MaintenanceDate    DATE          NOT NULL DEFAULT CURRENT_DATE,
    MaintenanceType    VARCHAR(30)   NOT NULL,
    Description        TEXT          NOT NULL,
    Cost               NUMERIC(10,2) NOT NULL DEFAULT 0,
    MaintenanceStatus  VARCHAR(20)   NOT NULL DEFAULT 'Pending',
    CONSTRAINT chk_maintenance_cost   CHECK (Cost >= 0),
    CONSTRAINT chk_maintenance_type   CHECK (MaintenanceType IN ('Service', 'Repair', 'Inspection')),
    CONSTRAINT chk_maintenance_status CHECK (MaintenanceStatus IN ('Pending', 'In Progress', 'Completed'))
);

-- ---------------------------------------------------------------------
-- [ADDITION] USER_ACCOUNT - login credentials for employees.
-- The document lists roles and permissions but no way to sign in.
-- Kept in its own table (1 : 0..1 with EMPLOYEE) so the 10 core tables
-- stay exactly as designed and password hashes never travel with
-- ordinary employee queries.
-- ---------------------------------------------------------------------
CREATE TABLE USER_ACCOUNT (
    EmployeeID    INTEGER PRIMARY KEY
                  REFERENCES EMPLOYEE (EmployeeID) ON UPDATE CASCADE ON DELETE CASCADE,
    PasswordHash  VARCHAR(100) NOT NULL,
    IsActive      BOOLEAN      NOT NULL DEFAULT TRUE,
    LastLogin     TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- [ADDITION] CUSTOMER_ACCOUNT - online sign-in for customers (portal).
-- 1 : 0..1 with CUSTOMER, like USER_ACCOUNT is for EMPLOYEE. The
-- customer signs in with CUSTOMER.Email, which is UNIQUE already.
-- ---------------------------------------------------------------------
CREATE TABLE CUSTOMER_ACCOUNT (
    CustomerID    INTEGER PRIMARY KEY
                  REFERENCES CUSTOMER (CustomerID) ON UPDATE CASCADE ON DELETE CASCADE,
    PasswordHash  VARCHAR(100) NOT NULL,
    IsActive      BOOLEAN      NOT NULL DEFAULT TRUE,
    CreatedAt     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    LastLogin     TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- [ADDITION] EXTRA - catalogue of protection plans, equipment and
-- services a customer can add to a booking (GPS, child seat ...).
--   PriceType 'PerDay'    -> Price x Quantity x chargeable days
--   PriceType 'PerRental' -> Price x Quantity, once
-- ---------------------------------------------------------------------
CREATE TABLE EXTRA (
    ExtraID      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ExtraName    VARCHAR(60)   NOT NULL UNIQUE,
    Description  VARCHAR(200),
    ExtraType    VARCHAR(12)   NOT NULL,
    PriceType    VARCHAR(10)   NOT NULL,
    Price        NUMERIC(10,2) NOT NULL,
    MaxQuantity  SMALLINT      NOT NULL DEFAULT 1,
    IsActive     BOOLEAN       NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_extra_type  CHECK (ExtraType IN ('Protection', 'Equipment', 'Service')),
    CONSTRAINT chk_extra_price_type CHECK (PriceType IN ('PerDay', 'PerRental')),
    CONSTRAINT chk_extra_price CHECK (Price >= 0),
    CONSTRAINT chk_extra_max   CHECK (MaxQuantity BETWEEN 1 AND 10 AND (ExtraType <> 'Protection' OR MaxQuantity = 1))
);

-- ---------------------------------------------------------------------
-- [ADDITION] BOOKING_EXTRA - the extras chosen for one booking.
-- UnitPrice and PriceType are copied at booking time (like
-- AgreedDailyRate) so later price changes do not alter old bookings.
-- ---------------------------------------------------------------------
CREATE TABLE BOOKING_EXTRA (
    BookingID   INTEGER       NOT NULL
                REFERENCES BOOKING (BookingID) ON UPDATE CASCADE ON DELETE RESTRICT,
    ExtraID     INTEGER       NOT NULL
                REFERENCES EXTRA (ExtraID)     ON UPDATE CASCADE ON DELETE RESTRICT,
    Quantity    SMALLINT      NOT NULL DEFAULT 1,
    UnitPrice   NUMERIC(10,2) NOT NULL,
    PriceType   VARCHAR(10)   NOT NULL,
    PRIMARY KEY (BookingID, ExtraID),
    CONSTRAINT chk_booking_extra_qty   CHECK (Quantity BETWEEN 1 AND 10),
    CONSTRAINT chk_booking_extra_price CHECK (UnitPrice >= 0),
    CONSTRAINT chk_booking_extra_price_type CHECK (PriceType IN ('PerDay', 'PerRental'))
);

-- ---------------------------------------------------------------------
-- Indexes on foreign keys and frequent filters
-- (PostgreSQL does not index FK columns automatically.)
-- ---------------------------------------------------------------------
CREATE INDEX idx_employee_role        ON EMPLOYEE (RoleID);
CREATE INDEX idx_vehicle_category     ON VEHICLE (CategoryID);
CREATE INDEX idx_vehicle_status       ON VEHICLE (VehicleStatus);
CREATE INDEX idx_booking_customer     ON BOOKING (CustomerID);
CREATE INDEX idx_booking_vehicle      ON BOOKING (VehicleID);
CREATE INDEX idx_booking_employee     ON BOOKING (EmployeeID);
CREATE INDEX idx_booking_status_dates ON BOOKING (BookingStatus, PickupDate, ExpectedReturnDate);
CREATE INDEX idx_payment_booking      ON PAYMENT (BookingID);
CREATE INDEX idx_rental_employee      ON RENTAL (EmployeeID);
CREATE INDEX idx_rental_status        ON RENTAL (RentalStatus);
CREATE INDEX idx_maintenance_vehicle  ON MAINTENANCE (VehicleID);
CREATE INDEX idx_maintenance_employee ON MAINTENANCE (EmployeeID);
CREATE INDEX idx_maintenance_status   ON MAINTENANCE (MaintenanceStatus);
CREATE INDEX idx_booking_extra_extra  ON BOOKING_EXTRA (ExtraID);
CREATE INDEX idx_booking_channel      ON BOOKING (BookingChannel, BookingStatus);
