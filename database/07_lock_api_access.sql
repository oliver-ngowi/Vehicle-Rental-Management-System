-- =====================================================================
--  07_lock_api_access.sql - keep the data private on hosted platforms
--
--  The app reads and writes the database only through its own API
--  (server/), connected as the owner of the tables. Hosted platforms such
--  as Supabase ALSO publish the public schema through an automatic REST
--  API for the roles "anon" and "authenticated", using a key that is meant
--  to be shipped to browsers. Without this file, anyone holding that key
--  could read customers, licences and password hashes, or change bookings.
--
--  This file closes that door. The app is not affected: the table owner it
--  connects as is exempt from Row Level Security and keeps all privileges.
--
--  Safe on any PostgreSQL (steps for roles that do not exist are skipped)
--  and safe to run more than once. Run it AFTER 02_rules_and_views.sql,
--  because re-running 02 recreates the views and functions.
-- =====================================================================

-- 1. Row Level Security on every table, with no policies: the API roles
--    see no rows and can change none.
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'staff_role', 'employee', 'user_account', 'customer', 'driver_license',
        'customer_account', 'vehicle_category', 'vehicle', 'extra', 'booking',
        'booking_extra', 'payment', 'rental', 'maintenance'
    ] LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        END IF;
    END LOOP;
END $$;

-- 2. Views run with the permissions of whoever queries them (PostgreSQL 15+),
--    so they cannot be used to get around step 1.
DO $$
DECLARE
    v TEXT;
BEGIN
    IF current_setting('server_version_num')::INT >= 150000 THEN
        FOREACH v IN ARRAY ARRAY['vw_available_vehicles', 'vw_booking_summary', 'vw_active_rentals'] LOOP
            IF to_regclass('public.' || v) IS NOT NULL THEN
                EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v);
            END IF;
        END LOOP;
    END IF;
END $$;

-- 3. The app's functions: a fixed search_path (so a look-alike table in
--    another schema can never be picked up), and nobody but the owner may
--    call them directly.
DO $$
DECLARE
    f REGPROCEDURE;
BEGIN
    FOR f IN
        SELECT p.oid::REGPROCEDURE
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('fn_available_vehicles', 'fn_block_history_delete', 'fn_booking_extra_rules',
                             'fn_booking_rules', 'fn_maintenance_rules', 'fn_rental_before_insert',
                             'fn_rental_sync_status')
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', f);
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', f);
    END LOOP;
END $$;

-- 4. Take every privilege in the public schema away from the API roles,
--    now and for objects created later.
DO $$
DECLARE
    r TEXT;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
        END IF;
    END LOOP;
END $$;
