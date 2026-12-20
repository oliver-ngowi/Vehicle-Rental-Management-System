-- =====================================================================
--  06_vehicle_photos.sql - real photos for the demo fleet
--
--  Sets VEHICLE.ImageURL to the photos shipped in public/cars/
--  (Wikimedia Commons, credits on the website's /photo-credits page).
--  Only fills vehicles that have no photo yet, so photos set by staff are
--  kept. Safe to run more than once:  npm run db:photos   (in the project folder)
-- =====================================================================
UPDATE VEHICLE v
   SET ImageURL = p.url
  FROM (VALUES
    ('Suzuki', 'Swift', '/cars/suzuki-swift.jpg'),
    ('Volkswagen', 'Polo', '/cars/volkswagen-polo.jpg'),
    ('Hyundai', 'Elantra', '/cars/hyundai-elantra.jpg'),
    ('Toyota', 'Corolla', '/cars/toyota-corolla.jpg'),
    ('Mazda', '6', '/cars/mazda-6.jpg'),
    ('Honda', 'Accord', '/cars/honda-accord.jpg'),
    ('Subaru', 'Forester', '/cars/subaru-forester.jpg'),
    ('Nissan', 'X-Trail', '/cars/nissan-x-trail.jpg'),
    ('Isuzu', 'D-Max', '/cars/isuzu-d-max.jpg'),
    ('Toyota', 'RAV4', '/cars/toyota-rav4.jpg'),
    ('Toyota', 'Hilux', '/cars/toyota-hilux.jpg'),
    ('Ford', 'Ranger', '/cars/ford-ranger.jpg'),
    ('Nissan', 'NV350', '/cars/nissan-nv350.jpg'),
    ('Toyota', 'HiAce', '/cars/toyota-hiace.jpg'),
    ('Toyota', 'Land Cruiser Prado', '/cars/toyota-land-cruiser-prado.jpg'),
    ('BMW', '5 Series', '/cars/bmw-5-series.jpg'),
    ('Mercedes-Benz', 'E-Class', '/cars/mercedes-benz-e-class.jpg')
  ) AS p(make, model, url)
 WHERE lower(v.Make) = lower(p.make)
   AND lower(v.Model) = lower(p.model)
   AND (v.ImageURL IS NULL OR btrim(v.ImageURL) = '');
