'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, TriangleAlert, Info, X } from 'lucide-react';
import { api, getToken, setToken, customerApi, getCustomerToken, setCustomerToken } from './api';
import { can as canDo, homeFor } from './roles';

/* ---------------- Theme ---------------- */
const ThemeContext = createContext({ theme: 'light', toggle: () => {} });

function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('light');
  useEffect(() => {
    const saved = window.localStorage.getItem('vrms_theme');
    const initial = saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    setTheme(initial);
  }, []);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);
  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem('vrms_theme', next);
      return next;
    });
  }, []);
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}
export const useTheme = () => useContext(ThemeContext);

/* ---------------- Toasts ---------------- */
const ToastContext = createContext(() => {});

function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);
  const dismiss = (id) => setToasts((t) => t.filter((x) => x.id !== id));
  const toast = useCallback((message, type = 'success', title) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, message, type, title }]);
    setTimeout(() => dismiss(id), type === 'error' ? 7000 : 4000);
  }, []);
  const icons = { success: CircleCheck, error: TriangleAlert, info: Info };
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = icons[t.type] || Info;
          return (
            <div key={t.id} className={`toast toast-${t.type}`}>
              <Icon />
              <div className="grow">
                {t.title && <div className="toast-title">{t.title}</div>}
                <div>{t.message}</div>
              </div>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => dismiss(t.id)} aria-label="Dismiss">
                <X />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

/* ---------------- Auth ---------------- */
const AuthContext = createContext(null);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setReady(true);
      return undefined;
    }
    api('/auth/me')
      .then((d) => !cancelled && setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => !cancelled && setReady(true));
    const onUnauthorized = () => setUser(null);
    window.addEventListener('vrms:unauthorized', onUnauthorized);
    return () => {
      cancelled = true;
      window.removeEventListener('vrms:unauthorized', onUnauthorized);
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // Used by the role-based sign-in, which gets the token from /auth/signin
  const acceptSession = useCallback((token, u) => {
    setToken(token);
    setUser(u);
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, logout, acceptSession, can: (perm) => canDo(user, perm) }),
    [user, ready, login, logout, acceptSession],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);

/* ---------------- Customer session (website) ---------------- */
const CustomerContext = createContext(null);

function CustomerProvider({ children }) {
  const [customer, setCustomer] = useState(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!getCustomerToken()) {
      setCustomer(null);
      return null;
    }
    try {
      const d = await customerApi('/customer/me');
      setCustomer(d.customer);
      return d;
    } catch {
      setCustomer(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setReady(true));
    const onUnauthorized = () => setCustomer(null);
    window.addEventListener('vrms:customer-unauthorized', onUnauthorized);
    return () => window.removeEventListener('vrms:customer-unauthorized', onUnauthorized);
  }, [refresh]);

  const signIn = useCallback(async (email, password) => {
    const d = await customerApi('/customer/login', { method: 'POST', body: { email, password } });
    setCustomerToken(d.token);
    setCustomer(d.customer);
    return d.customer;
  }, []);

  const register = useCallback(async (body) => {
    const d = await customerApi('/customer/register', { method: 'POST', body });
    setCustomerToken(d.token);
    setCustomer(d.customer);
    return d.customer;
  }, []);

  const signOut = useCallback(() => {
    setCustomerToken(null);
    setCustomer(null);
  }, []);

  const acceptSession = useCallback((token, c) => {
    setCustomerToken(token);
    setCustomer(c);
  }, []);

  const value = useMemo(
    () => ({ customer, ready, signIn, register, signOut, refresh, setCustomer, acceptSession }),
    [customer, ready, signIn, register, signOut, refresh, acceptSession],
  );
  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
}
export const useCustomer = () => useContext(CustomerContext);

/* ---------------- Role-based sign-in (one form for everyone) ---------------- */
/**
 * Signs in with any account. The API decides whether the email belongs to
 * staff (Administrator, Rental Officer, Cashier, Maintenance Officer) or a
 * customer, and this stores the right session. Returns the destination:
 * staff/admin -> /dashboard, customer -> /account (or a matching ?next=).
 */
export function useSignIn() {
  const auth = useAuth();
  const cust = useCustomer();
  return useCallback(
    async (email, password, next) => {
      const d = await api('/auth/signin', { method: 'POST', body: { email, password }, auth: false });
      if (d.kind === 'staff') auth.acceptSession(d.token, d.user);
      else cust.acceptSession(d.token, d.customer);
      return { kind: d.kind, role: d.role, isAdmin: d.isAdmin, destination: homeFor(d.kind, next) };
    },
    [auth, cust],
  );
}

/** Who is signed in right now, and where their dashboard is. */
export function useSession() {
  const { user, ready: staffReady } = useAuth();
  const { customer, ready: custReady } = useCustomer();
  return { user, customer, ready: staffReady && custReady };
}

export default function Providers({ children }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <CustomerProvider>{children}</CustomerProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
