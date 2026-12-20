// STAFF_ROLE and VEHICLE_CATEGORY - small lookup tables managed by the Administrator
const express = require('express');
const { query } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound } = require('../lib/errors');
const { z, parse, requiredText, optionalText, idParam } = require('../lib/validate');

const router = express.Router();
const adminOnly = authorize(ROLES.ADMIN);

// ---------------- Staff roles ----------------
const roleSchema = z.object({ roleName: requiredText(40), description: optionalText(150) });

router.get('/roles', async (req, res) => {
  const { rows } = await query(
    `SELECT r.RoleID, r.RoleName, r.Description, COUNT(e.EmployeeID) AS EmployeeCount
       FROM STAFF_ROLE r LEFT JOIN EMPLOYEE e ON e.RoleID = r.RoleID
      GROUP BY r.RoleID ORDER BY r.RoleID`,
  );
  res.json(rows);
});

router.post('/roles', adminOnly, async (req, res) => {
  const b = parse(roleSchema, req.body);
  const { rows } = await query(
    'INSERT INTO STAFF_ROLE (RoleName, Description) VALUES ($1, $2) RETURNING *',
    [b.roleName, b.description],
  );
  res.status(201).json(rows[0]);
});

router.put('/roles/:id', adminOnly, async (req, res) => {
  const b = parse(roleSchema, req.body);
  const { rows } = await query(
    'UPDATE STAFF_ROLE SET RoleName = $1, Description = $2 WHERE RoleID = $3 RETURNING *',
    [b.roleName, b.description, idParam(req)],
  );
  if (!rows[0]) throw notFound('Role');
  res.json(rows[0]);
});

router.delete('/roles/:id', adminOnly, async (req, res) => {
  const { rowCount } = await query('DELETE FROM STAFF_ROLE WHERE RoleID = $1', [idParam(req)]);
  if (!rowCount) throw notFound('Role');
  res.status(204).end();
});

// ---------------- Vehicle categories ----------------
const categorySchema = z.object({ categoryName: requiredText(40), description: optionalText(150) });

router.get('/categories', async (req, res) => {
  const { rows } = await query(
    `SELECT vc.CategoryID, vc.CategoryName, vc.Description,
            COUNT(v.VehicleID) AS VehicleCount,
            COUNT(v.VehicleID) FILTER (WHERE v.VehicleStatus = 'Available') AS AvailableCount,
            MIN(v.DailyRate) AS MinRate, MAX(v.DailyRate) AS MaxRate
       FROM VEHICLE_CATEGORY vc LEFT JOIN VEHICLE v ON v.CategoryID = vc.CategoryID
      GROUP BY vc.CategoryID ORDER BY vc.CategoryName`,
  );
  res.json(rows);
});

router.post('/categories', adminOnly, async (req, res) => {
  const b = parse(categorySchema, req.body);
  const { rows } = await query(
    'INSERT INTO VEHICLE_CATEGORY (CategoryName, Description) VALUES ($1, $2) RETURNING *',
    [b.categoryName, b.description],
  );
  res.status(201).json(rows[0]);
});

router.put('/categories/:id', adminOnly, async (req, res) => {
  const b = parse(categorySchema, req.body);
  const { rows } = await query(
    'UPDATE VEHICLE_CATEGORY SET CategoryName = $1, Description = $2 WHERE CategoryID = $3 RETURNING *',
    [b.categoryName, b.description, idParam(req)],
  );
  if (!rows[0]) throw notFound('Category');
  res.json(rows[0]);
});

router.delete('/categories/:id', adminOnly, async (req, res) => {
  const { rowCount } = await query('DELETE FROM VEHICLE_CATEGORY WHERE CategoryID = $1', [idParam(req)]);
  if (!rowCount) throw notFound('Category');
  res.status(204).end();
});

// ---------------- Extras and protection plans ----------------
// Retired extras are switched off (IsActive = false), never deleted, because
// past bookings refer to them.
const extraSchema = z.object({
  extraName: requiredText(60),
  description: optionalText(200),
  extraType: z.enum(['Protection', 'Equipment', 'Service']),
  priceType: z.enum(['PerDay', 'PerRental']),
  price: z.coerce.number().finite().min(0, 'cannot be negative'),
  maxQuantity: z.coerce.number().int().min(1).max(10).default(1),
  isActive: z.boolean().default(true),
});

router.get('/extras', async (req, res) => {
  const { rows } = await query(
    `SELECT x.*, (SELECT COUNT(*) FROM BOOKING_EXTRA be WHERE be.ExtraID = x.ExtraID) AS TimesBooked
       FROM EXTRA x ORDER BY x.IsActive DESC, x.ExtraType, x.Price`,
  );
  res.json(rows);
});

router.post('/extras', adminOnly, async (req, res) => {
  const b = parse(extraSchema, req.body);
  const { rows } = await query(
    `INSERT INTO EXTRA (ExtraName, Description, ExtraType, PriceType, Price, MaxQuantity, IsActive)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [b.extraName, b.description, b.extraType, b.priceType, b.price, b.extraType === 'Protection' ? 1 : b.maxQuantity, b.isActive],
  );
  res.status(201).json(rows[0]);
});

// A new price applies to new bookings only (bookings keep their UnitPrice).
router.put('/extras/:id', adminOnly, async (req, res) => {
  const b = parse(extraSchema, req.body);
  const { rows } = await query(
    `UPDATE EXTRA SET ExtraName = $1, Description = $2, ExtraType = $3, PriceType = $4, Price = $5,
            MaxQuantity = $6, IsActive = $7
      WHERE ExtraID = $8 RETURNING *`,
    [b.extraName, b.description, b.extraType, b.priceType, b.price, b.extraType === 'Protection' ? 1 : b.maxQuantity, b.isActive, idParam(req)],
  );
  if (!rows[0]) throw notFound('Extra');
  res.json(rows[0]);
});

module.exports = router;
