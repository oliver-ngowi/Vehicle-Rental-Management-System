// MAINTENANCE - inspections, repairs and servicing
const express = require('express');
const { query } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound } = require('../lib/errors');
const { z, parse, isoDate, id, money, idParam } = require('../lib/validate');

const router = express.Router();
const canView = authorize(ROLES.ADMIN, ROLES.MECHANIC, ROLES.OFFICER);
const canEdit = authorize(ROLES.ADMIN, ROLES.MECHANIC);

const TYPES = ['Service', 'Repair', 'Inspection'];
const STATUSES = ['Pending', 'In Progress', 'Completed'];

const schema = z.object({
  vehicleId: id,
  maintenanceDate: isoDate.optional(),
  maintenanceType: z.enum(TYPES),
  description: z.string().trim().min(3, 'describe the work or problem').max(4000),
  cost: money.min(0, 'cannot be negative').default(0),
  maintenanceStatus: z.enum(STATUSES).default('Pending'),
});

const SELECT_MAINTENANCE = `
  SELECT m.*, v.RegistrationNumber, v.Make, v.Model, v.VehicleStatus, vc.CategoryName,
         e.FirstName || ' ' || e.LastName AS EmployeeName
    FROM MAINTENANCE m
    JOIN VEHICLE v ON v.VehicleID = m.VehicleID
    JOIN VEHICLE_CATEGORY vc ON vc.CategoryID = v.CategoryID
    JOIN EMPLOYEE e ON e.EmployeeID = m.EmployeeID`;

router.get('/', canView, async (req, res) => {
  const q = parse(
    z.object({
      status: z.enum([...STATUSES, 'Open']).optional(),
      type: z.enum(TYPES).optional(),
      vehicleId: id.optional(),
      search: z.string().trim().optional(),
    }),
    req.query,
  );
  const params = [];
  const where = [];
  if (q.status === 'Open') where.push(`m.MaintenanceStatus IN ('Pending', 'In Progress')`);
  else if (q.status) {
    params.push(q.status);
    where.push(`m.MaintenanceStatus = $${params.length}`);
  }
  if (q.type) {
    params.push(q.type);
    where.push(`m.MaintenanceType = $${params.length}`);
  }
  if (q.vehicleId) {
    params.push(q.vehicleId);
    where.push(`m.VehicleID = $${params.length}`);
  }
  if (q.search) {
    params.push(`%${q.search}%`);
    where.push(`(v.RegistrationNumber ILIKE $${params.length} OR m.Description ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [list, totals] = await Promise.all([
    query(
      `${SELECT_MAINTENANCE} ${whereSql}
        ORDER BY CASE m.MaintenanceStatus WHEN 'In Progress' THEN 0 WHEN 'Pending' THEN 1 ELSE 2 END,
                 m.MaintenanceDate DESC, m.MaintenanceID DESC`,
      params,
    ),
    query(
      `SELECT COUNT(*) FILTER (WHERE m.MaintenanceStatus <> 'Completed') AS OpenCount,
              COALESCE(SUM(m.Cost), 0) AS TotalCost,
              COALESCE(SUM(m.Cost) FILTER (WHERE m.MaintenanceDate >= date_trunc('month', CURRENT_DATE)), 0) AS CostThisMonth
         FROM MAINTENANCE m JOIN VEHICLE v ON v.VehicleID = m.VehicleID ${whereSql}`,
      params,
    ),
  ]);
  res.json({ data: list.rows, totals: totals.rows[0] });
});

router.post('/', canEdit, async (req, res) => {
  const b = parse(schema, req.body);
  const { rows } = await query(
    `INSERT INTO MAINTENANCE (VehicleID, EmployeeID, MaintenanceDate, MaintenanceType, Description, Cost, MaintenanceStatus)
     VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4, $5, $6, $7) RETURNING MaintenanceID`,
    [b.vehicleId, req.user.id, b.maintenanceDate ?? null, b.maintenanceType, b.description, b.cost, b.maintenanceStatus],
  );
  const out = await query(`${SELECT_MAINTENANCE} WHERE m.MaintenanceID = $1`, [rows[0].maintenanceid]);
  res.status(201).json(out.rows[0]);
});

// Update the work record. Setting status to Completed returns the vehicle
// to Available (database trigger) once no other open work remains.
router.put('/:id', canEdit, async (req, res) => {
  const mId = idParam(req);
  const b = parse(schema.omit({ vehicleId: true }), req.body);
  const { rowCount } = await query(
    `UPDATE MAINTENANCE
        SET MaintenanceDate = COALESCE($1::date, MaintenanceDate), MaintenanceType = $2, Description = $3,
            Cost = $4, MaintenanceStatus = $5
      WHERE MaintenanceID = $6`,
    [b.maintenanceDate ?? null, b.maintenanceType, b.description, b.cost, b.maintenanceStatus, mId],
  );
  if (!rowCount) throw notFound('Maintenance record');
  const out = await query(`${SELECT_MAINTENANCE} WHERE m.MaintenanceID = $1`, [mId]);
  res.json(out.rows[0]);
});

module.exports = router;
