'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, customerApi } from './api';

/**
 * Load data from the API. Re-fetches when `path` or `query` change.
 * Returns { data, error, loading, reload }.
 */
export function useApi(path, query) {
  return useFetch(api, path, query);
}

/** Same, for the customer website (public showroom and customer portal). */
export function useCustomerApi(path, query) {
  return useFetch(customerApi, path, query);
}

function useFetch(request, path, query) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const key = path ? `${path}?${JSON.stringify(query || {})}` : null;
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const ticket = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await request(path, { query });
      if (ticket === latest.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (ticket === latest.current) setState((s) => ({ ...s, error, loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}

/** Debounce a value (for search boxes). */
export function useDebounced(value, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
