// Mirrors backend/src/lib/roles.js and section 3 of the specification.
export const ROLES = {
  ADMIN: 'Administrator',
  OFFICER: 'Rental Officer',
  CASHIER: 'Cashier',
  MECHANIC: 'Maintenance Officer',
};

const { ADMIN, OFFICER, CASHIER, MECHANIC } = ROLES;

// Who may do what in the interface (the API enforces the same rules).
export const PERMISSIONS = {
  viewBookings: [ADMIN, OFFICER, CASHIER],
  editBookings: [ADMIN, OFFICER],
  viewRentals: [ADMIN, OFFICER, CASHIER],
  handleRentals: [ADMIN, OFFICER],
  viewPayments: [ADMIN, OFFICER, CASHIER],
  recordPayments: [ADMIN, CASHIER],
  viewCustomers: [ADMIN, OFFICER, CASHIER],
  editCustomers: [ADMIN, OFFICER],
  deleteCustomers: [ADMIN],
  availability: [ADMIN, OFFICER, CASHIER],
  viewVehicles: [ADMIN, OFFICER, CASHIER, MECHANIC],
  editVehicles: [ADMIN],
  vehicleStatus: [ADMIN, MECHANIC],
  viewMaintenance: [ADMIN, OFFICER, MECHANIC],
  editMaintenance: [ADMIN, MECHANIC],
  editCategories: [ADMIN],
  manageEmployees: [ADMIN],
  viewReports: [ADMIN],
};

export const can = (user, permission) => !!user && (PERMISSIONS[permission] || []).includes(user.role);

/* ---------------- Role-based routing after sign-in ---------------- */
// Administrator and other staff -> staff/admin dashboard; customers -> their own dashboard.
export const STAFF_HOME = '/dashboard';
export const CUSTOMER_HOME = '/account';

const inArea = (path, prefixes) => prefixes.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));

/** Which signed-in area a path belongs to: 'staff', 'customer' or null (public pages). */
export function areaOf(path) {
  if (!path) return null;
  if (inArea(path, ['/dashboard'])) return 'staff';
  if (inArea(path, ['/account', '/checkout'])) return 'customer';
  return null;
}

/** Only same-site relative paths are accepted as ?next= targets. */
const safePath = (n) => (n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : null);

/**
 * Where to send someone after they sign in. `kind` is 'staff' or 'customer'.
 * A ?next= that belongs to the other kind of account is ignored, so a
 * customer never lands on the admin dashboard and staff never land in the
 * customer portal.
 */
export function homeFor(kind, next) {
  const home = kind === 'staff' ? STAFF_HOME : CUSTOMER_HOME;
  const target = safePath(next);
  if (!target || target.startsWith('/login') || target.startsWith('/account/login') || target.startsWith('/account/register')) return home;
  const area = areaOf(target);
  if (area && area !== kind) return home;
  return target;
}
