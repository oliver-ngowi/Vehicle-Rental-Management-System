-- =====================================================================
--  VEHICLE RENTAL MANAGEMENT SYSTEM
--  03_seed.sql  -  Lookup data and realistic sample data
--
--  Follows the implementation steps in section 8 of the specification:
--    1. lookup data (STAFF_ROLE, VEHICLE_CATEGORY)
--    2. customers, licences, employees, vehicles
--    3. bookings and payments; a RENTAL row only on handover
--    4. maintenance records
--  All dates are relative to CURRENT_DATE so the dashboard always shows
--  current activity (vehicles out, due today, overdue, upcoming ...).
--  Every write goes through the same triggers the application uses.
--
--  Demo logins (password for all: Password123!)
--    admin@vrms.test       Administrator
--    officer@vrms.test     Rental Officer
--    cashier@vrms.test     Cashier
--    mechanic@vrms.test    Maintenance Officer
--  Customer portal logins (same password)
--    james.carter@example.com, aisha.bello@example.com
-- =====================================================================

BEGIN;

-- 1. Lookup data ------------------------------------------------------
INSERT INTO STAFF_ROLE (RoleName, Description) VALUES
 ('Administrator',       'Manages employees, roles, vehicle categories and system records; views reports'),
 ('Rental Officer',      'Registers customers, checks availability, creates bookings, handles handover and return'),
 ('Cashier',             'Records customer payments and checks payment history'),
 ('Maintenance Officer', 'Records inspections, repairs and servicing; updates vehicle status after work');

INSERT INTO VEHICLE_CATEGORY (CategoryName, Description) VALUES
 ('Sedan',     'Four-door saloon cars for city and business travel, 5 seats'),
 ('SUV',       'Sport utility vehicles with higher clearance, 5-7 seats'),
 ('Van',       'Passenger and cargo vans, 8-14 seats'),
 ('Pickup',    'Double and single cab pickups for cargo and rough roads'),
 ('Hatchback', 'Compact, fuel-efficient cars for short trips'),
 ('Luxury',    'Premium executive vehicles');

-- 2. Employees and their logins ---------------------------------------
INSERT INTO EMPLOYEE (RoleID, FirstName, LastName, PhoneNumber, Email) VALUES
 ((SELECT RoleID FROM STAFF_ROLE WHERE RoleName = 'Administrator'),       'Sarah',  'Johnson', '+1 555 010 1000', 'admin@vrms.test'),
 ((SELECT RoleID FROM STAFF_ROLE WHERE RoleName = 'Rental Officer'),      'David',  'Mensah',  '+1 555 010 1001', 'officer@vrms.test'),
 ((SELECT RoleID FROM STAFF_ROLE WHERE RoleName = 'Rental Officer'),      'Lina',   'Okafor',  '+1 555 010 1002', 'lina.okafor@vrms.test'),
 ((SELECT RoleID FROM STAFF_ROLE WHERE RoleName = 'Cashier'),             'Peter',  'Kamau',   '+1 555 010 1003', 'cashier@vrms.test'),
 ((SELECT RoleID FROM STAFF_ROLE WHERE RoleName = 'Maintenance Officer'), 'Joseph', 'Banda',   '+1 555 010 1004', 'mechanic@vrms.test'),
 ((SELECT RoleID FROM STAFF_ROLE WHERE RoleName = 'Cashier'),             'Mary',   'Wanjiru', '+1 555 010 1005', 'mary.wanjiru@vrms.test');

-- bcrypt hash of "Password123!" (cost 10). Change these passwords after first login.
INSERT INTO USER_ACCOUNT (EmployeeID, PasswordHash)
SELECT EmployeeID, '$2b$10$c/U2KS6mWnwCqxQuwZDhx.txtfohat400epSJT6pBY7mlrtLhUPNK' FROM EMPLOYEE;

-- 3. Customers and licences -------------------------------------------
INSERT INTO CUSTOMER (FirstName, LastName, PhoneNumber, Email, Address) VALUES
 ('James',    'Carter',   '+1 555 201 0001', 'james.carter@example.com',   '14 Oak Street, Springfield'),
 ('Aisha',    'Bello',    '+1 555 201 0002', 'aisha.bello@example.com',    '7 Lake View Road, Riverside'),
 ('Michael',  'Chen',     '+1 555 201 0003', 'michael.chen@example.com',   '220 Market Avenue, Downtown'),
 ('Fatuma',   'Ali',      '+1 555 201 0004', 'fatuma.ali@example.com',     '3 Hill Crescent, Northgate'),
 ('Robert',   'Smith',    '+1 555 201 0005', 'robert.smith@example.com',   '98 Elm Close, Westwood'),
 ('Grace',    'Njeri',    '+1 555 201 0006', 'grace.njeri@example.com',    '41 Palm Drive, Eastleigh'),
 ('Samuel',   'Owusu',    '+1 555 201 0007', 'samuel.owusu@example.com',   '5 Station Road, Central'),
 ('Emily',    'Davis',    '+1 555 201 0008', 'emily.davis@example.com',    '61 Maple Lane, Brookside'),
 ('Kevin',    'Mutua',    '+1 555 201 0009', 'kevin.mutua@example.com',    '12 Garden Estate, Southview'),
 ('Olivia',   'Brown',    '+1 555 201 0010', 'olivia.brown@example.com',   '9 Harbour Way, Bayside'),
 ('Ibrahim',  'Diallo',   '+1 555 201 0011', 'ibrahim.diallo@example.com', '77 Ridge Road, Highlands'),
 ('Sophia',   'Martinez', '+1 555 201 0012', 'sophia.martinez@example.com','30 Cedar Park, Lakeside'),
 ('Daniel',   'Kiprop',   '+1 555 201 0013', NULL,                         '2 Valley Road, Westlands'),
 ('Hannah',   'Wilson',   '+1 555 201 0014', 'hannah.wilson@example.com',  '18 Bridge Street, Old Town');

INSERT INTO DRIVER_LICENSE (CustomerID, LicenseNumber, IssueDate, ExpiryDate, LicenseClass)
SELECT c.CustomerID, l.num, CURRENT_DATE + l.iss, CURRENT_DATE + l.exp, l.cls
FROM (VALUES
  ('james.carter@example.com',   'DL-48213907', -2400, 1250, 'B'),
  ('aisha.bello@example.com',    'DL-55120348', -1300, 2350, 'B'),
  ('michael.chen@example.com',   'DL-60239184', -3100,  550, 'B, C1'),
  ('fatuma.ali@example.com',     'DL-71034529',  -900, 2750, 'B'),
  ('robert.smith@example.com',   'DL-38820471', -3600,   40, 'B, C'),     -- expires soon
  ('grace.njeri@example.com',    'DL-62210935', -1500, 2150, 'B'),
  ('samuel.owusu@example.com',   'DL-49912736', -2000, 1650, 'B, C1, D1'),
  ('emily.davis@example.com',    'DL-57731002', -700,  2950, 'B'),
  ('kevin.mutua@example.com',    'DL-61108843', -2500, 1150, 'B, C'),
  ('olivia.brown@example.com',   'DL-44509217', -1100, 2550, 'B'),
  ('ibrahim.diallo@example.com', 'DL-50392816', -3700,  -20, 'B'),        -- EXPIRED: booking is refused
  ('sophia.martinez@example.com','DL-68824105', -400,  3250, 'B'),
  ('hannah.wilson@example.com',  'DL-53317760', -1800, 1850, 'B')
) AS l(email, num, iss, exp, cls)
JOIN CUSTOMER c ON c.Email = l.email;
-- Daniel Kiprop has no licence on file yet (also refused at booking).

-- [ADDITION] Customer portal logins (password for both: Password123!)
INSERT INTO CUSTOMER_ACCOUNT (CustomerID, PasswordHash)
SELECT CustomerID, '$2b$10$c/U2KS6mWnwCqxQuwZDhx.txtfohat400epSJT6pBY7mlrtLhUPNK'
FROM CUSTOMER WHERE Email IN ('james.carter@example.com', 'aisha.bello@example.com');

-- 4. Vehicles ---------------------------------------------------------
-- Seats, doors, transmission, fuel and bags are shown in the customer showroom.
INSERT INTO VEHICLE (CategoryID, RegistrationNumber, Make, Model, ManufacturingYear, Colour, DailyRate,
                     Seats, Doors, Transmission, FuelType, LuggageCapacity)
SELECT vc.CategoryID, v.reg, v.make, v.model, v.yr, v.colour, v.rate, v.seats, v.doors, v.trans, v.fuel, v.bags
FROM (VALUES
  ('Sedan',     'ABC 1024', 'Toyota',        'Corolla',      2022, 'White',  45.00, 1,  5, 4, 'Automatic', 'Hybrid', 3),
  ('Sedan',     'ABC 2048', 'Honda',         'Accord',       2023, 'Silver', 55.00, 2,  5, 4, 'Automatic', 'Petrol', 3),
  ('Sedan',     'ABC 3072', 'Hyundai',       'Elantra',      2021, 'Blue',   42.00, 3,  5, 4, 'Manual',    'Petrol', 3),
  ('Sedan',     'ABC 4096', 'Mazda',         '6',            2022, 'Red',    50.00, 4,  5, 4, 'Automatic', 'Petrol', 3),
  ('SUV',       'SUV 1101', 'Toyota',        'RAV4',         2023, 'Black',  75.00, 5,  5, 5, 'Automatic', 'Hybrid', 4),
  ('SUV',       'SUV 1102', 'Nissan',        'X-Trail',      2022, 'Grey',   70.00, 6,  7, 5, 'Automatic', 'Petrol', 4),
  ('SUV',       'SUV 1103', 'Toyota',        'Land Cruiser Prado', 2021, 'White', 120.00, 7, 7, 5, 'Automatic', 'Diesel', 5),
  ('SUV',       'SUV 1104', 'Subaru',        'Forester',     2022, 'Green',  68.00, 8,  5, 5, 'Automatic', 'Petrol', 4),
  ('Van',       'VAN 2201', 'Toyota',        'HiAce',        2020, 'White',  90.00, 9, 14, 4, 'Manual',    'Diesel', 8),
  ('Van',       'VAN 2202', 'Nissan',        'NV350',        2021, 'Silver', 85.00, 10, 12, 4, 'Manual',   'Diesel', 8),
  ('Pickup',    'PKP 3301', 'Toyota',        'Hilux',        2022, 'White',  80.00, 11, 5, 4, 'Manual',    'Diesel', 6),
  ('Pickup',    'PKP 3302', 'Ford',          'Ranger',       2023, 'Blue',   82.00, 12, 5, 4, 'Automatic', 'Diesel', 6),
  ('Pickup',    'PKP 3303', 'Isuzu',         'D-Max',        2020, 'Grey',   72.00, 13, 5, 4, 'Manual',    'Diesel', 6),
  ('Hatchback', 'HTB 4401', 'Volkswagen',    'Polo',         2022, 'Red',    35.00, 14, 5, 5, 'Manual',    'Petrol', 2),
  ('Hatchback', 'HTB 4402', 'Suzuki',        'Swift',        2023, 'Yellow', 32.00, 15, 5, 5, 'Automatic', 'Petrol', 2),
  ('Hatchback', 'HTB 4403', 'Toyota',        'Yaris',        2021, 'White',  34.00, 16, 5, 5, 'Automatic', 'Hybrid', 2),
  ('Luxury',    'LUX 5501', 'Mercedes-Benz', 'E-Class',      2023, 'Black', 180.00, 17, 5, 4, 'Automatic', 'Petrol', 3),
  ('Luxury',    'LUX 5502', 'BMW',           '5 Series',     2022, 'Grey',  170.00, 18, 5, 4, 'Automatic', 'Hybrid', 3)
) AS v(cat, reg, make, model, yr, colour, rate, ord, seats, doors, trans, fuel, bags)
JOIN VEHICLE_CATEGORY vc ON vc.CategoryName = v.cat
ORDER BY v.ord;

-- [ADDITION] Extras and protection plans offered online and at the desk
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

-- 5. Seed helpers (dropped at the end) --------------------------------
CREATE FUNCTION pg_temp.seed_booking(p_reg TEXT, p_cust TEXT, p_emp TEXT,
                                     p_from INT, p_to INT, p_status TEXT, p_booked INT DEFAULT NULL)
RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE v_id INTEGER;
BEGIN
    -- p_emp NULL = the customer booked online through the customer portal
    INSERT INTO BOOKING (CustomerID, VehicleID, EmployeeID, BookingDate, PickupDate, ExpectedReturnDate, BookingStatus, BookingChannel)
    VALUES ((SELECT CustomerID FROM CUSTOMER WHERE Email = p_cust),
            (SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = p_reg),
            (SELECT EmployeeID FROM EMPLOYEE WHERE Email = p_emp),
            CURRENT_DATE + COALESCE(p_booked, LEAST(p_from - 3, 0)),
            CURRENT_DATE + p_from, CURRENT_DATE + p_to, p_status,
            CASE WHEN p_emp IS NULL THEN 'Online' ELSE 'Desk' END)
    RETURNING BookingID INTO v_id;
    RETURN v_id;
END $$;

-- Odometer reading a vehicle came back with last time (or a base value).
CREATE FUNCTION pg_temp.last_mileage(p_vehicle INT) RETURNS INTEGER LANGUAGE sql AS $$
    SELECT COALESCE(MAX(r.ReturnMileage), 12000 + p_vehicle * 3150)
    FROM RENTAL r JOIN BOOKING b ON b.BookingID = r.BookingID
    WHERE b.VehicleID = p_vehicle;
$$;

-- 6. Booking, payment and rental history (about five months) ----------
DO $$
DECLARE
    v        RECORD;
    d        DATE;
    len      INT;
    late     INT;
    gap      INT;
    bid      INT;
    km       INT;
    m        INT;
    total    NUMERIC;
    methods  TEXT[] := ARRAY['Cash', 'Card', 'Mobile Money', 'Bank'];
    fuels    TEXT[] := ARRAY['1/2', '5/8', '3/4', '7/8', 'Full'];
    cust_ids INT[];
    officers INT[];
    cashiers INT[];
    cust     INT;
    pm       TEXT;
    ref_no   INT := 100000;
BEGIN
    PERFORM setseed(0.42);
    SELECT array_agg(c.CustomerID) INTO cust_ids
    FROM CUSTOMER c JOIN DRIVER_LICENSE l ON l.CustomerID = c.CustomerID
    WHERE l.ExpiryDate > CURRENT_DATE;
    SELECT array_agg(e.EmployeeID) INTO officers
    FROM EMPLOYEE e JOIN STAFF_ROLE r ON r.RoleID = e.RoleID WHERE r.RoleName = 'Rental Officer';

    -- Vehicles that are out on rent, in the workshop or retired in section 7/8
    -- stop their history 12 days ago; the rest run right up to yesterday.
    FOR v IN SELECT VehicleID, DailyRate,
                    CASE WHEN RegistrationNumber IN ('SUV 1101','PKP 3301','ABC 2048','VAN 2201','HTB 4402',
                                                     'LUX 5501','SUV 1103','PKP 3303','HTB 4403')
                         THEN CURRENT_DATE - 12 ELSE CURRENT_DATE - 1 END AS HistoryEnd
               FROM VEHICLE ORDER BY VehicleID LOOP
        d := CURRENT_DATE - 155 + floor(random() * 12)::INT;
        LOOP
            len  := 1 + floor(random() * 7)::INT;
            EXIT WHEN d + len + 2 > v.HistoryEnd;
            cust := cust_ids[1 + floor(random() * array_length(cust_ids, 1))::INT];

            INSERT INTO BOOKING (CustomerID, VehicleID, EmployeeID, BookingDate, PickupDate, ExpectedReturnDate, BookingStatus)
            VALUES (cust, v.VehicleID, officers[1 + floor(random() * 2)::INT],
                    d - floor(random() * 10)::INT, d, d + len, 'Confirmed')
            RETURNING BookingID INTO bid;

            IF random() < 0.08 THEN
                -- Customer cancelled before pickup
                UPDATE BOOKING SET BookingStatus = 'Cancelled' WHERE BookingID = bid;
                gap := 1 + floor(random() * 6)::INT;
                d := d + gap;
                CONTINUE;
            END IF;

            late := CASE WHEN random() < 0.12 THEN 1 + floor(random() * 2)::INT ELSE 0 END;
            km   := (len + late) * (60 + floor(random() * 140)::INT);
            m    := pg_temp.last_mileage(v.VehicleID);

            INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
            VALUES (bid, officers[1 + floor(random() * 2)::INT], d, m, 'Full');

            UPDATE RENTAL
               SET ActualReturnDate = d + len + late,
                   ReturnMileage    = m + km,
                   ReturnFuelLevel  = fuels[1 + floor(random() * 5)::INT],
                   ReturnCondition  = 'Good',
                   RentalStatus     = 'Completed'
             WHERE BookingID = bid;

            -- Payments: either one full payment, or a deposit plus the balance
            total := (len + late) * v.DailyRate;
            pm    := methods[1 + floor(random() * 4)::INT];
            ref_no := ref_no + 1;
            IF random() < 0.5 THEN
                INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
                VALUES (bid, d, total, pm, 'Paid', CASE WHEN pm = 'Cash' THEN NULL ELSE 'TXN' || ref_no END);
            ELSE
                INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
                VALUES (bid, d, round(total * 0.3, 2), pm, 'Paid', CASE WHEN pm = 'Cash' THEN NULL ELSE 'TXN' || ref_no END);
                ref_no := ref_no + 1;
                pm := methods[1 + floor(random() * 4)::INT];
                INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
                VALUES (bid, d + len + late, total - round(total * 0.3, 2), pm, 'Paid', CASE WHEN pm = 'Cash' THEN NULL ELSE 'TXN' || ref_no END);
            END IF;

            gap := floor(random() * 9)::INT;
            d := d + len + late + gap;
        END LOOP;
    END LOOP;
END $$;

-- 7. Current operations -----------------------------------------------
DO $$
DECLARE bid INT;
BEGIN
    -- Vehicles out on rent right now (handover already done)
    -- (vehicle, customer, officer, pickup offset, expected return offset, pickup fuel)
    -- Two overdue, one due back today, three still within their period.
    PERFORM 1;
    bid := pg_temp.seed_booking('SUV 1101', 'james.carter@example.com',  'officer@vrms.test',     -6, -2, 'Confirmed');
    INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
    VALUES (bid, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'officer@vrms.test'), CURRENT_DATE - 6,
            pg_temp.last_mileage((SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = 'SUV 1101')), 'Full');
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 6, 150.00, 'Card', 'Paid', 'TXN900101');

    bid := pg_temp.seed_booking('PKP 3301', 'kevin.mutua@example.com',   'lina.okafor@vrms.test', -9, -1, 'Confirmed');
    INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
    VALUES (bid, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'lina.okafor@vrms.test'), CURRENT_DATE - 9,
            pg_temp.last_mileage((SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = 'PKP 3301')), '3/4');
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 9, 640.00, 'Mobile Money', 'Paid', 'MM900102');

    bid := pg_temp.seed_booking('ABC 2048', 'aisha.bello@example.com',   'officer@vrms.test',     -3,  0, 'Confirmed');
    INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
    VALUES (bid, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'officer@vrms.test'), CURRENT_DATE - 3,
            pg_temp.last_mileage((SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = 'ABC 2048')), 'Full');
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 3, 165.00, 'Cash', 'Paid', NULL);

    bid := pg_temp.seed_booking('VAN 2201', 'samuel.owusu@example.com',  'lina.okafor@vrms.test', -2,  3, 'Confirmed');
    INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
    VALUES (bid, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'lina.okafor@vrms.test'), CURRENT_DATE - 2,
            pg_temp.last_mileage((SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = 'VAN 2201')), 'Full');
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 2, 135.00, 'Bank', 'Paid', 'BNK900104');

    bid := pg_temp.seed_booking('HTB 4402', 'emily.davis@example.com',   'officer@vrms.test',     -1,  5, 'Confirmed');
    INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
    VALUES (bid, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'officer@vrms.test'), CURRENT_DATE - 1,
            pg_temp.last_mileage((SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = 'HTB 4402')), '7/8');

    bid := pg_temp.seed_booking('LUX 5501', 'olivia.brown@example.com',  'lina.okafor@vrms.test', -4,  2, 'Confirmed');
    INSERT INTO RENTAL (BookingID, EmployeeID, ActualPickupDate, PickupMileage, PickupFuelLevel)
    VALUES (bid, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'lina.okafor@vrms.test'), CURRENT_DATE - 4,
            pg_temp.last_mileage((SELECT VehicleID FROM VEHICLE WHERE RegistrationNumber = 'LUX 5501')), 'Full');
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 4, 1080.00, 'Card', 'Paid', 'TXN900106');

    -- Confirmed bookings leaving today (handover not done yet)
    bid := pg_temp.seed_booking('ABC 1024', 'grace.njeri@example.com',   'officer@vrms.test',      0,  4, 'Confirmed', -5);
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 5, 50.00, 'Mobile Money', 'Paid', 'MM900107');
    bid := pg_temp.seed_booking('SUV 1102', 'sophia.martinez@example.com','lina.okafor@vrms.test', 0,  3, 'Confirmed', -2);

    -- Upcoming confirmed bookings
    bid := pg_temp.seed_booking('ABC 3072', 'fatuma.ali@example.com',    'officer@vrms.test',      2,  6, 'Confirmed', -1);
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 1, 60.00, 'Card', 'Paid', 'TXN900109');
    bid := pg_temp.seed_booking('PKP 3302', 'michael.chen@example.com',  'lina.okafor@vrms.test',  4,  9, 'Confirmed', -2);
    bid := pg_temp.seed_booking('SUV 1101', 'hannah.wilson@example.com', 'officer@vrms.test',      7, 10, 'Confirmed', 0);
    bid := pg_temp.seed_booking('LUX 5502', 'robert.smith@example.com',  'officer@vrms.test',      5,  8, 'Confirmed', 0);
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE, 200.00, 'Bank', 'Pending', 'BNK900112');

    -- Pending bookings awaiting confirmation: made online by customers
    -- through the customer portal, with extras they chose at checkout.
    bid := pg_temp.seed_booking('HTB 4401', 'james.carter@example.com',  NULL,  3,  5, 'Pending', 0);
    INSERT INTO BOOKING_EXTRA (BookingID, ExtraID, Quantity)
    SELECT bid, ExtraID, 1 FROM EXTRA WHERE ExtraName IN ('Basic Protection', 'GPS Navigation');
    bid := pg_temp.seed_booking('VAN 2202', 'aisha.bello@example.com',   NULL, 10, 14, 'Pending', 0);
    INSERT INTO BOOKING_EXTRA (BookingID, ExtraID, Quantity)
    SELECT bid, ExtraID, CASE WHEN ExtraName = 'Child Seat' THEN 2 ELSE 1 END
      FROM EXTRA WHERE ExtraName IN ('Full Protection', 'Child Seat', 'Additional Driver');

    -- A recent cancellation with a refund
    bid := pg_temp.seed_booking('ABC 4096', 'kevin.mutua@example.com',   'officer@vrms.test',      1,  4, 'Confirmed', -6);
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 6, 50.00, 'Mobile Money', 'Paid', 'MM900115');
    UPDATE BOOKING SET BookingStatus = 'Cancelled' WHERE BookingID = bid;
    INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
    VALUES (bid, CURRENT_DATE - 2, 50.00, 'Mobile Money', 'Refunded', 'MM900116');
END $$;

-- 8. Maintenance ------------------------------------------------------
-- Completed history (does not change vehicle status)
INSERT INTO MAINTENANCE (VehicleID, EmployeeID, MaintenanceDate, MaintenanceType, Description, Cost, MaintenanceStatus)
SELECT v.VehicleID, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'mechanic@vrms.test'),
       CURRENT_DATE + m.d, m.t, m.descr, m.cost, 'Completed'
FROM (VALUES
  ('ABC 1024', -140, 'Service',    '10,000 km service: oil, oil filter, air filter',              85.00),
  ('SUV 1101', -120, 'Service',    'Scheduled service and tyre rotation',                        140.00),
  ('PKP 3301', -110, 'Repair',     'Replaced front brake pads and discs',                        260.00),
  ('VAN 2201', -95,  'Inspection', 'Annual roadworthiness inspection',                            60.00),
  ('LUX 5501', -80,  'Service',    'Major service, coolant flush, spark plugs',                  420.00),
  ('HTB 4401', -70,  'Repair',     'Replaced battery and alternator belt',                       175.00),
  ('SUV 1103', -60,  'Repair',     'Suspension bushings replaced after rough-road trip',         380.00),
  ('ABC 2048', -45,  'Service',    'Oil change and cabin filter',                                 70.00),
  ('PKP 3303', -35,  'Inspection', 'Pre-rental inspection after customer reported a noise',       40.00),
  ('VAN 2202', -25,  'Repair',     'Sliding door mechanism repaired',                            150.00),
  ('SUV 1104', -20,  'Service',    'Scheduled service',                                          120.00)
) AS m(reg, d, t, descr, cost)
JOIN VEHICLE v ON v.RegistrationNumber = m.reg;

-- Open work: the trigger moves these vehicles to 'Maintenance'
INSERT INTO MAINTENANCE (VehicleID, EmployeeID, MaintenanceDate, MaintenanceType, Description, Cost, MaintenanceStatus)
SELECT v.VehicleID, (SELECT EmployeeID FROM EMPLOYEE WHERE Email = 'mechanic@vrms.test'),
       CURRENT_DATE + m.d, m.t, m.descr, m.cost, m.st
FROM (VALUES
  ('SUV 1103', -2, 'Repair',  'Gearbox making grinding noise in 3rd gear; parts ordered', 650.00, 'In Progress'),
  ('PKP 3303', -1, 'Service', '60,000 km service due',                                     0.00, 'Pending')
) AS m(reg, d, t, descr, cost, st)
JOIN VEHICLE v ON v.RegistrationNumber = m.reg;

-- An older vehicle retired from the fleet
UPDATE VEHICLE SET VehicleStatus = 'Inactive' WHERE RegistrationNumber = 'HTB 4403';

COMMIT;
