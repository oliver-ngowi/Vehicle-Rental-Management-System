const express = require('express');
const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound, badRequest } = require('../lib/errors');
const { z, parse, requiredText, id, idParam } = require('../lib/validate');

const router = express.Router();
router.use(authorize(ROLES.ADMIN));

const employeeSchema = z.object({
  roleId: id,
  firstName: requiredText(50),
  lastName: requiredText(50),
  phoneNumber: requiredText(20),
  email: z.email().max(100).transform((v) => v.toLowerCase()),
});

const SELECT_EMPLOYEES = `
  SELECT e.EmployeeID, e.RoleID, r.RoleName, e.FirstName, e.LastName, e.PhoneNumber, e.Email,
         COALESCE(ua.IsActive, FALSE) AS IsActive, ua.LastLogin,
         (SELECT COUNT(*) FROM BOOKING b WHERE b.EmployeeID = e.EmployeeID)     AS BookingsProcessed,
         (SELECT COUNT(*) FROM RENTAL rt WHERE rt.EmployeeID = e.EmployeeID)    AS RentalsHandled,
         (SELECT COUNT(*) FROM MAINTENANCE m WHERE m.EmployeeID = e.EmployeeID) AS MaintenanceRecorded
    FROM EMPLOYEE e
    JOIN STAFF_ROLE r ON r.RoleID = e.RoleID
    LEFT JOIN USER_ACCOUNT ua ON ua.EmployeeID = e.EmployeeID`;

router.get('/', async (req, res) => {
  const { rows } = await query(`${SELECT_EMPLOYEES} ORDER BY e.EmployeeID`);
  res.json(rows);
});

router.post('/', async (req, res) => {
  const b = parse(employeeSchema.extend({ password: z.string().min(8, 'must be at least 8 characters').max(72) }), req.body);
  const hash = await bcrypt.hash(b.password, 10);
  const created = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO EMPLOYEE (RoleID, FirstName, LastName, PhoneNumber, Email)
       VALUES ($1, $2, $3, $4, $5) RETURNING EmployeeID`,
      [b.roleId, b.firstName, b.lastName, b.phoneNumber, b.email],
    );
    await c.query('INSERT INTO USER_ACCOUNT (EmployeeID, PasswordHash) VALUES ($1, $2)', [rows[0].employeeid, hash]);
    return rows[0].employeeid;
  });
  const { rows } = await query(`${SELECT_EMPLOYEES} WHERE e.EmployeeID = $1`, [created]);
  res.status(201).json(rows[0]);
});

router.put('/:id', async (req, res) => {
  const empId = idParam(req);
  const b = parse(employeeSchema, req.body);
  if (empId === req.user.id) {
    const { rows } = await query('SELECT RoleName FROM STAFF_ROLE WHERE RoleID = $1', [b.roleId]);
    if (rows[0]?.rolename !== ROLES.ADMIN) throw badRequest('You cannot remove your own Administrator role.');
  }
  const { rowCount } = await query(
    `UPDATE EMPLOYEE SET RoleID = $1, FirstName = $2, LastName = $3, PhoneNumber = $4, Email = $5
      WHERE EmployeeID = $6`,
    [b.roleId, b.firstName, b.lastName, b.phoneNumber, b.email, empId],
  );
  if (!rowCount) throw notFound('Employee');
  const { rows } = await query(`${SELECT_EMPLOYEES} WHERE e.EmployeeID = $1`, [empId]);
  res.json(rows[0]);
});

// Activate / deactivate login, or reset the password. Employees are never
// deleted because bookings, rentals and maintenance records refer to them.
router.patch('/:id/account', async (req, res) => {
  const empId = idParam(req);
  const b = parse(
    z.object({
      isActive: z.boolean().optional(),
      password: z.string().min(8, 'must be at least 8 characters').max(72).optional(),
    }),
    req.body,
  );
  if (b.isActive === false && empId === req.user.id) throw badRequest('You cannot deactivate your own account.');
  const hash = b.password ? await bcrypt.hash(b.password, 10) : null;
  const { rows } = await query(
    `INSERT INTO USER_ACCOUNT (EmployeeID, PasswordHash, IsActive)
     SELECT EmployeeID, COALESCE($2, ''), COALESCE($3, TRUE) FROM EMPLOYEE WHERE EmployeeID = $1
     ON CONFLICT (EmployeeID) DO UPDATE
        SET PasswordHash = COALESCE($2, USER_ACCOUNT.PasswordHash),
            IsActive     = COALESCE($3, USER_ACCOUNT.IsActive)
     RETURNING EmployeeID`,
    [empId, hash, b.isActive ?? null],
  );
  if (!rows[0]) throw notFound('Employee');
  const out = await query(`${SELECT_EMPLOYEES} WHERE e.EmployeeID = $1`, [empId]);
  res.json(out.rows[0]);
});

module.exports = router;
