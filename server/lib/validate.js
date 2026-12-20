const { z } = require('zod');
const { badRequest } = require('./errors');

/** Parse data with a zod schema or throw a 400 listing every problem. */
function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    const first = details[0];
    throw badRequest(first.field ? `${first.field}: ${first.message}` : first.message, details);
  }
  return result.data;
}

// Reusable field types
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const requiredText = (max) => z.string().trim().min(1, 'is required').max(max);
const isoDate = z.iso.date({ message: 'must be a date (YYYY-MM-DD)' });
const id = z.coerce.number().int().positive();
const money = z.coerce.number().finite();

/** Parse :id route params. */
function idParam(req) {
  return parse(id, req.params.id);
}

module.exports = { z, parse, optionalText, requiredText, isoDate, id, money, idParam };
