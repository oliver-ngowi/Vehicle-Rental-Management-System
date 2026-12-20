import { redirect } from 'next/navigation';

// Customers and staff share one sign-in page: /login. Old links still work.
export default async function OldCustomerSignIn({ searchParams }) {
  const next = (await searchParams)?.next;
  redirect(typeof next === 'string' && next ? `/login?next=${encodeURIComponent(next)}` : '/login');
}
