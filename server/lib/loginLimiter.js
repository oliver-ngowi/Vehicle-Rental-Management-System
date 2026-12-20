// Basic brute-force protection for sign-in forms: 10 failed attempts per
// key (e.g. 'staff:email' or 'customer:email') per 15 minutes.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const failures = new Map();

function tooManyAttempts(key) {
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) return false;
  return entry.count >= MAX_FAILURES;
}

function recordFailure(key) {
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) failures.set(key, { count: 1, first: Date.now() });
  else entry.count += 1;
}

function clearFailures(key) {
  failures.delete(key);
}

module.exports = { tooManyAttempts, recordFailure, clearFailures };
