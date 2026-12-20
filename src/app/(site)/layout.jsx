import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import '../site.css';

export const metadata = {
  title: { default: 'Rent a car online', template: '%s · Vehicle Rental' },
  description: 'Browse cars, SUVs, vans and pickups, see the real price with extras, and book online in minutes.',
};

export default function SiteLayout({ children }) {
  return (
    <div className="s-site">
      <SiteHeader />
      <main className="s-main">{children}</main>
      <SiteFooter />
    </div>
  );
}
