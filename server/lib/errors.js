class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const badRequest = (msg, details) => new HttpError(400, msg, details);
const notFound = (what = 'Record') => new HttpError(404, `${what} not found`);
const conflict = (msg) => new HttpError(409, msg);
const forbidden = (msg = 'You do not have permission to do this') => new HttpError(403, msg);

module.exports = { HttpError, badRequest, notFound, conflict, forbidden };
