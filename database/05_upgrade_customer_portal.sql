-- =====================================================================
--  VEHICLE RENTAL MANAGEMENT SYSTEM
--  05_upgrade_customer_portal.sql
--
--  Upgrades a database built BEFORE the customer portal was added,
--  without losing any data. A new database does not need this file:
--  01_schema.sql and 03_seed.sql already contain everything below.
--
--  Run with:  npm run db:upgrade   (in the project folder)
--  The script runs this file and then 02_rules_and_views.sql (new
--  trigger, views whose totals include extras) in ONE transaction:
--  if anything fails, nothing is changed.
-- =====================================================================

-- 1. Vehicle specifications for the online showroom -------------------
ALTER TABLE VEHICLE
    ADD COLUMN Seats           SMALLINT,
    ADD COLUMN Doors           SMALLINT,
    ADD COLUMN Transmission    VARCHAR(10),
    ADD COLUMN FuelType        VARCHAR(10),
    ADD COLUMN LuggageCapacity SMALLINT,
    ADD COLUMN ImageURL        VARCHAR(500),
    ADD CONSTRAINT chk_vehicle_seats  CHECK (Seats IS NULL OR Seats BETWEEN 1 AND 60),
    ADD CONSTRAINT chk_vehicle_doors  CHECK (Doors IS NULL OR Doors BETWEEN 1 AND 6),
    ADD CONSTRAINT chk_vehicle_luggage CHECK (LuggageCapacity IS NULL OR LuggageCapacity BETWEEN 0 AND 30),
    ADD CONSTRAINT chk_vehicle_transmission CHECK (Transmission IS NULL OR Transmission IN ('Automatic', 'Manual')),
    ADD CONSTRAINT chk_vehicle_fuel   CHECK (FuelType IS NULL OR FuelType IN ('Petrol', 'Diesel', 'Hybrid', 'Electric')),
    ADD CONSTRAINT chk_vehicle_image  CHECK (ImageURL IS NULL OR ImageURL ~* '^(https?://|/)');

-- Fill in the demo fleet's specifications (vehicles you added yourself
-- keep NULL until you edit them on the Vehicles page).
UPDATE VEHICLE v
   SET Seats = s.seats, Doors = s.doors, Transmission = s.trans, FuelType = s.fuel, LuggageCapacity = s.bags
  FROM (VALUES
    ('ABC 1024', 5, 4, 'Automatic', 'Hybrid', 3),
    ('ABC 2048', 5, 4, 'Automatic', 'Petrol', 3),
    ('ABC 3072', 5, 4, 'Manual',    'Petrol', 3),
    ('ABC 4096', 5, 4, 'Automatic', 'Petrol', 3),
    ('SUV 1101', 5, 5, 'Automatic', 'Hybrid', 4),
    ('SUV 1102', 7, 5, 'Automatic', 'Petrol', 4),
    ('SUV 1103', 7, 5, 'Automatic', 'Diesel', 5),
    ('SUV 1104', 5, 5, 'Automatic', 'Petrol', 4),
    ('VAN 2201', 14, 4, 'Manual',   'Diesel', 8),
    ('VAN 2202', 12, 4, 'Manual',   'Diesel', 8),
    ('PKP 3301', 5, 4, 'Manual',    'Diesel', 6),
    ('PKP 3302', 5, 4, 'Automatic', 'Diesel', 6),
    ('PKP 3303', 5, 4, 'Manual',    'Diesel', 6),
    ('HTB 4401', 5, 5, 'Manual',    'Petrol', 2),
    ('HTB 4402', 5, 5, 'Automatic', 'Petrol', 2),
    ('HTB 4403', 5, 5, 'Automatic', 'Hybrid', 2),
    ('LUX 5501', 5, 4, 'Automatic', 'Petrol', 3),
    ('LUX 5502', 5, 4, 'Automatic', 'Hybrid', 3)
  ) AS s(reg, seats, doors, trans, fuel, bags)
 WHERE v.RegistrationNumber = s.reg;

-- 2. Online bookings: no employee, and a channel ----------------------
ALTER TABLE BOOKING
    ALTER COLUMN EmployeeID DROP NOT NULL,
    ADD COLUMN BookingChannel VARCHAR(10) NOT NULL DEFAULT 'Desk',
    ADD CONSTRAINT chk_booking_channel CHECK (
        BookingChannel IN ('Desk', 'Online') AND (BookingChannel = 'Online' OR EmployeeID IS NOT NULL));

-- 3. New tables (same definitions as 01_schema.sql) -------------------
CREATE TABLE CUSTOMER_ACCOUNT (
    CustomerID    INTEGER PRIMARY KEY
                  REFERENCES CUSTOMER (CustomerID) ON UPDATE CASCADE ON DELETE CASCADE,
    PasswordHash  VARCHAR(100) NOT NULL,
    IsActive      BOOLEAN      NOT NULL DEFAULT TRUE,
    CreatedAt     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    LastLogin     TIMESTAMPTZ
);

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

CREATE INDEX idx_booking_extra_extra ON BOOKING_EXTRA (ExtraID);
CREATE INDEX idx_booking_channel     ON BOOKING (BookingChannel, BookingStatus);

-- 4. Extras catalogue -------------------------------------------------
INSERT INTO EXTRA (ExtraName, Description, ExtraType, PriceType, Price, MaxQuantity) VALUES
 ('Basic Protection',    'Collision damage waiver with a reduced excess of 500',                    'Protection', 'PerDay',    12.00, 1),
 ('Full Protection',     'Zero excess: covers damage, theft, glass, tyres and windscreen',          'Protection', 'PerDay',    25.00, 1),
 ('GPS Navigation',      'Portable satellite navigation with up-to-date maps',                      'Equipment',  'PerDay',     5.00, 1),
 ('Child Seat',          'Forward-facing seat for children aged 1 to 4',                            'Equipment',  'PerDay',     6.00, 3),
 ('Booster Seat',        'Booster seat for children aged 4 to 12',                                  'Equipment',  'PerDay',     4.00, 3),
 ('Wi-Fi Hotspot',       'Unlimited 4G data for up to 5 devices',                                   'Equipment',  'PerDay',     7.00, 1),
 ('Additional Driver',   'Register one more licensed driver on the rental agreement',               'Service',    'PerRental', 20.00, 2),
 ('Full Tank Prepaid',   'Return the vehicle at any fuel level with no refuelling charge',          'Service',    'PerRental', 45.00, 1),
 ('Roadside Assistance', '24/7 breakdown help, towing, lockout and flat-tyre service',              'Service',    'PerDay',     4.50, 1);

-- 5. Demo customer logins (password Password123!), only if those demo
--    customers exist in this database.
INSERT INTO CUSTOMER_ACCOUNT (CustomerID, PasswordHash)
SELECT CustomerID, '$2b$10$c/U2KS6mWnwCqxQuwZDhx.txtfohat400epSJT6pBY7mlrtLhUPNK'
FROM CUSTOMER WHERE Email IN ('james.carter@example.com', 'aisha.bello@example.com');
