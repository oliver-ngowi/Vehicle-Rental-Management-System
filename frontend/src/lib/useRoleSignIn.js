'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession, useSignIn } from './providers';
import { areaOf, homeFor } from './roles';

/**
 * Logic for the single sign-in page (/login) used by customers and staff.
 *
 * Anyone can sign in on either page. The API works out the account's role:
 *   Administrator (and other staff)  -> /dashboard
 *   Customer                         -> /account
 * A ?next= link is followed only when it belongs to that kind of account.
 *
 * Someone already signed in is sent straight to their dashboard, unless the
 * ?next= link needs the other kind of account (then the form is shown).
 */
export default function useRoleSignIn() {
  const signIn = useSignIn();
  const { user, customer, ready } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const wanted = areaOf(next) || (user ? 'staff' : customer ? 'customer' : null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Already signed in for the area being asked for: go there.
  useEffect(() => {
    if (!ready || busy) return;
    if (wanted === 'staff' && user) router.replace(homeFor('staff', next));
    else if (wanted === 'customer' && customer) router.replace(homeFor('customer', next));
  }, [ready, busy, wanted, user, customer, next, router]);

  async function submit(e, creds) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { destination } = await signIn(creds?.email ?? email, creds?.password ?? password, next);
      router.replace(destination);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  // Signed in, but with the other kind of account than this page expects
  const otherSession =
    ready && !busy
      ? wanted === 'staff' && !user && customer
        ? { kind: 'customer', name: customer.firstname, href: '/account', need: 'a staff account' }
        : wanted === 'customer' && !customer && user
          ? { kind: 'staff', name: user.firstName, href: '/dashboard', need: 'a customer account' }
          : null
      : null;

  return { email, setEmail, password, setPassword, error, busy, submit, otherSession, next };
}
