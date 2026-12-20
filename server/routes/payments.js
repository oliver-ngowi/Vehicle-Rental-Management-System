// PAYMENT - several transactions per booking (section 11)
const express = require('express');
const { query } = require('../db');
const { authorize } = require('../middleware/auth');
const { ROLES } = require('../lib/roles');
const { notFound, badRequest } = require('../lib/errors');
const { z, parse, isoDate, id, money, idParam, optionalText } = require('../lib/validate');

const router = express.Router();
const canView = authorize(ROLES.ADMIN, ROLES.CASHIER, ROLES.OFFICER);
const canEdit = authorize(ROLES.ADMIN, ROLES.CASHIER);

const METHODS = ['Cash', 'Bank', 'Mobile Money', 'Card'];
const STATUSES = ['Pending', 'Paid', 'Failed', 'Refunded'];

const SELECT_PAYMENTS = `
  SELECT p.*, s.CustomerName, s.RegistrationNumber, s.BookingStatus, s.TotalAmount, s.BalanceDue
    FROM PAYMENT p JOIN vw_booking_summary s ON s.BookingID = p.BookingID`;

router.get('/', canView, async (req, res) => {
  const q = parse(
    z.object({
      status: z.enum(STATUSES).optional(),
      method: z.enum(METHODS).optional(),
      from: isoDate.optional(),
      to: isoDate.optional(),
      bookingId: id.optional(),
      search: z.string().trim().optional(),
    }),
    req.query,
  );
  const params = [];
  const where = [];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (q.status) add('p.PaymentStatus = ?', q.status);
  if (q.method) add('p.PaymentMethod = ?', q.method);
  if (q.from) add('p.PaymentDate >= ?', q.from);
  if (q.to) add('p.PaymentDate <= ?', q.to);
  if (q.bookingId) add('p.BookingID = ?', q.bookingId);
  if (q.search) add('(s.CustomerName ILIKE ? OR p.ReferenceNumber ILIKE ? OR s.RegistrationNumber ILIKE ?)', `%${q.search}%`);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [list, totals] = await Promise.all([
    query(`${SELECT_PAYMENTS} ${whereSql} ORDER BY p.PaymentDate DESC, p.PaymentID DESC LIMIT 500`, params),
    query(
      `SELECT COALESCE(SUM(p.AmountPaid) FILTER (WHERE p.PaymentStatus = 'Paid'), 0)     AS Received,
              COALESCE(SUM(p.AmountPaid) FILTER (WHERE p.PaymentStatus = 'Refunded'), 0) AS Refunded,
              COALESCE(SUM(p.AmountPaid) FILTER (WHERE p.PaymentStatus = 'Pending'), 0)  AS Pending,
              COUNT(*) AS Count
         FROM PAYMENT p JOIN vw_booking_summary s ON s.BookingID = p.BookingID ${whereSql}`,
      params,
    ),
  ]);
  res.json({ data: list.rows, totals: totals.rows[0] });
});

router.post('/', canEdit, async (req, res) => {
  const b = parse(
    z.object({
      bookingId: id,
      paymentDate: isoDate.optional(),
      amountPaid: money.positive('must be greater than zero'),
      paymentMethod: z.enum(METHODS),
      paymentStatus: z.enum(STATUSES).default('Paid'),
      referenceNumber: optionalText(60),
    }),
    req.body,
  );
  const bk = await query('SELECT BookingStatus FROM BOOKING WHERE BookingID = $1', [b.bookingId]);
  if (!bk.rows[0]) throw notFound('Booking');
  if (bk.rows[0].bookingstatus === 'Cancelled' && b.paymentStatus !== 'Refunded') {
    throw badRequest('This booking is cancelled. Only refunds can be recorded against it.');
  }
  if (b.paymentMethod !== 'Cash' && b.paymentStatus === 'Paid' && !b.referenceNumber) {
    throw badRequest(`Enter the ${b.paymentMethod} transaction reference so the payment can be traced.`);
  }
  const { rows } = await query(
    `INSERT INTO PAYMENT (BookingID, PaymentDate, AmountPaid, PaymentMethod, PaymentStatus, ReferenceNumber)
     VALUES ($1, COALESCE($2::date, CURRENT_DATE), $3, $4, $5, $6) RETURNING PaymentID`,
    [b.bookingId, b.paymentDate ?? null, b.amountPaid, b.paymentMethod, b.paymentStatus, b.referenceNumber],
  );
  const out = await query(`${SELECT_PAYMENTS} WHERE p.PaymentID = $1`, [rows[0].paymentid]);
  res.status(201).json(out.rows[0]);
});

// Status changes only - payments are never edited or deleted (audit trail).
const ALLOWED_TRANSITIONS = {
  Pending: ['Paid', 'Failed'],
  Paid: ['Refunded'],
  Failed: [],
  Refunded: [],
};

router.patch('/:id/status', canEdit, async (req, res) => {
  const pId = idParam(req);
  const { paymentStatus } = parse(z.object({ paymentStatus: z.enum(STATUSES) }), req.body);
  const cur = await query('SELECT PaymentStatus FROM PAYMENT WHERE PaymentID = $1', [pId]);
  if (!cur.rows[0]) throw notFound('Payment');
  const from = cur.rows[0].paymentstatus;
  if (!ALLOWED_TRANSITIONS[from].includes(paymentStatus)) {
    throw badRequest(`A ${from} payment cannot be changed to ${paymentStatus}.`);
  }
  await query('UPDATE PAYMENT SET PaymentStatus = $1 WHERE PaymentID = $2', [paymentStatus, pId]);
  const out = await query(`${SELECT_PAYMENTS} WHERE p.PaymentID = $1`, [pId]);
  res.json(out.rows[0]);
});

module.exports = router;
