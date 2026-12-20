// Thin fetch wrapper around the Express API.
// Staff (dashboard) and customers (website) have separate sessions, so a
// staff member can test the customer site in the same browser.
// The API is served by this same Next.js app (src/pages/api), so by default
// it is called on the site's own address.
const BASE = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function createClient(tokenKey, unauthorizedEvent, loginPaths) {
  const getToken = () => (typeof window === 'undefined' ? null : window.localStorage.getItem(tokenKey));
  const setToken = (token) => {
    if (token) window.localStorage.setItem(tokenKey, token);
    else window.localStorage.removeItem(tokenKey);
  };

  async function request(path, { method = 'GET', body, query, auth = true } = {}) {
    let url = `${BASE}${path}`;
    if (query) {
      const qs = new URLSearchParams(
        Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ''),
      ).toString();
      if (qs) url += `?${qs}`;
    }
    const headers = { Accept: 'application/json' };
    const token = auth ? getToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res;
    try {
      res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError(0, "Cannot reach the server. Check your internet connection and try again.");
    }
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && token && typeof window !== 'undefined' && !loginPaths.some((p) => path.startsWith(p))) {
        setToken(null);
        window.dispatchEvent(new Event(unauthorizedEvent));
      }
      throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data.details);
    }
    return data;
  }

  return { request, getToken, setToken };
}

// Staff dashboard
const staff = createClient('vrms_token', 'vrms:unauthorized', ['/auth/login', '/auth/signin']);
export const api = staff.request;
export const getToken = staff.getToken;
export const setToken = staff.setToken;

// Customer website (public showroom + customer portal)
const customer = createClient('vrms_customer_token', 'vrms:customer-unauthorized', ['/customer/login', '/customer/register']);
export const customerApi = customer.request;
export const getCustomerToken = customer.getToken;
export const setCustomerToken = customer.setToken;
