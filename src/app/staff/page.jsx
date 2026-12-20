import Link from 'next/link';
import {
  ArrowRight, CalendarRange, CarFront, CircleCheck, ClipboardList, CreditCard, Database, Gauge, KeyRound,
  LayoutDashboard, ShieldCheck, Sparkles, Tags, TriangleAlert, Users, Wallet, Wrench, ChartColumn, IdCard,
  CalendarClock, Activity,
} from 'lucide-react';
import Brand from '@/components/Brand';
import ThemeToggle from '@/components/ThemeToggle';

const FEATURES = [
  { icon: IdCard, title: 'Customers & licences', text: 'Register renters with their driving licence, and get a warning before a licence expires during a rental.' },
  { icon: CarFront, title: 'Fleet & categories', text: 'Every vehicle with its plate, category, daily rate and live status: Available, Rented, Maintenance or Inactive.' },
  { icon: CalendarRange, title: 'Availability by date', text: 'Pick dates and see which vehicles are free, with a fleet planner that shows every booking on a timeline.' },
  { icon: ClipboardList, title: 'Multi-vehicle bookings', text: 'Book one or several vehicles for a customer and see the number of vehicles, number of days and total as you go.' },
  { icon: Wallet, title: 'Payments & balances', text: 'Record deposits and balances in Cash, Bank, Mobile Money or Card, and always see what is still owed.' },
  { icon: KeyRound, title: 'Handover & return', text: 'Check vehicles out and in with odometer, fuel in eighths and condition. Late returns add extra days automatically.' },
  { icon: Wrench, title: 'Maintenance history', text: 'Log services, repairs and inspections. Vehicles move to Maintenance and back to Available on their own.' },
  { icon: ChartColumn, title: 'Reports', text: 'Days and vehicles rented per month, utilisation, revenue, outstanding balances and maintenance cost, with CSV export.' },
];

const WORKFLOW = [
  { title: 'Register the customer', text: 'Contact details, plus the driving licence stored separately.' },
  { title: 'Add the vehicle', text: 'Category, registration number, daily rate and status.' },
  { title: 'Check availability', text: 'No confirmed booking or active rental may overlap the dates.' },
  { title: 'Create the booking', text: 'One customer, one or more vehicles, pickup and return dates.' },
  { title: 'Record payments', text: 'One or more transactions against each booking.' },
  { title: 'Hand the vehicle over', text: 'Actual pickup date, mileage and fuel are captured.' },
  { title: 'Record the return', text: 'Return date, mileage, fuel level and condition.' },
  { title: 'Maintain the fleet', text: 'Repairs set the vehicle to Maintenance until the work is done.' },
];

const ROLES = [
  { icon: ShieldCheck, name: 'Administrator', items: ['Employees and roles', 'Vehicles and categories', 'All records and reports'] },
  { icon: ClipboardList, name: 'Rental Officer', items: ['Customers and licences', 'Availability and bookings', 'Vehicle handover and return'] },
  { icon: CreditCard, name: 'Cashier', items: ['Record payments', 'Refunds and status changes', 'Payment history and balances'] },
  { icon: Wrench, name: 'Maintenance Officer', items: ['Inspections, repairs, services', 'Maintenance cost tracking', 'Vehicle status after work'] },
];

function Mockup() {
  const bars = [38, 52, 46, 61, 58, 72, 66, 80, 74, 88, 70, 92];
  return (
    <div className="mockup-wrap">
      <div className="mockup" aria-hidden="true">
        <div className="mockup-side">
          {[
            [LayoutDashboard, 'Dashboard', true],
            [CalendarRange, 'Availability'],
            [ClipboardList, 'Bookings'],
            [KeyRound, 'Rentals'],
            [Wallet, 'Payments'],
            [CarFront, 'Vehicles'],
            [Wrench, 'Maintenance'],
            [Users, 'Customers'],
            [ChartColumn, 'Reports'],
          ].map(([Icon, label, on]) => (
            <div key={label} className={`m-link ${on ? 'on' : ''}`}>
              <Icon /> {label}
            </div>
          ))}
        </div>
        <div className="mockup-main">
          <div className="m-kpis">
            {[
              ['Vehicles out', '6 / 17'],
              ['Fleet utilisation', '35.3%'],
              ['Returning today', '1'],
              ['Revenue this month', '$12,480'],
            ].map(([l, v]) => (
              <div className="m-kpi" key={l}>
                <div className="l">{l}</div>
                <div className="v">{v}</div>
              </div>
            ))}
          </div>
          <div className="m-panels">
            <div className="m-panel">
              <div className="t">Vehicles on rent per day</div>
              <div className="m-bars">
                {bars.map((h, i) => (
                  <div key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>
            <div className="m-panel">
              <div className="t">Due back today</div>
              {[
                ['SUV 1101', 'Overdue 2d', 'badge-red'],
                ['PKP 3301', 'Overdue 1d', 'badge-red'],
                ['ABC 2048', 'Today', 'badge-amber'],
                ['VAN 2201', 'In 3 days', 'badge-blue'],
                ['LUX 5501', 'In 2 days', 'badge-blue'],
              ].map(([p, s, c]) => (
                <div className="m-row" key={p}>
                  <span className="plate">{p}</span>
                  <span className={`badge ${c}`}>{s}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="float-card float-left">
        <span className="fc-icon" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
          <CircleCheck />
        </span>
        <div>
          <b>3 vehicles × 5 days</b>
          <span className="muted">Booking confirmed · 15 vehicle-days</span>
        </div>
      </div>
      <div className="float-card float-right">
        <span className="fc-icon" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
          <TriangleAlert />
        </span>
        <div>
          <b>Overlap blocked</b>
          <span className="muted">SUV 1101 is already booked</span>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="site">
      <header className="site-nav">
        <div className="container">
          <Brand />
          <nav className="site-links">
            <a href="#features">Features</a>
            <a href="#workflow">Workflow</a>
            <a href="#roles">Roles</a>
          </nav>
          <div className="row">
            <ThemeToggle />
            <Link href="/login" className="btn btn-outline hide-mobile">
              Sign in
            </Link>
            <Link href="/dashboard" className="btn">
              Open dashboard <ArrowRight />
            </Link>
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="hero-bg" />
        <div className="container">
          <span className="pill">
            <span className="pill-tag">New</span>
            Overlap-proof bookings backed by PostgreSQL
            <Sparkles />
          </span>
          <h1>
            Run your rental fleet <br />
            <span className="gradient-text">from one dashboard</span>
          </h1>
          <p className="hero-sub">
            Customers, vehicles, bookings, payments, handovers, returns and maintenance in one system. Your team sees
            which cars are out, which are due back, and what each customer owes.
          </p>
          <div className="hero-cta">
            <Link href="/dashboard" className="btn btn-lg">
              Open the dashboard <ArrowRight />
            </Link>
            <a href="#workflow" className="btn btn-lg btn-outline">
              See how it works
            </a>
          </div>
          <div className="hero-meta">
            <span><CircleCheck /> Role-based access for 4 staff roles</span>
            <span><CircleCheck /> Double bookings blocked by the database</span>
            <span><CircleCheck /> Full payment and rental history</span>
          </div>
          <Mockup />
        </div>
      </section>

      <div className="logos container">
        Built on proven, open technology
        <div className="logo-row">
          <span><Database /> PostgreSQL</span>
          <span><Activity /> Node.js</span>
          <span><Gauge /> Express</span>
          <span><LayoutDashboard /> Next.js</span>
          <span><Sparkles /> React</span>
        </div>
      </div>

      <section className="section" id="features">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Features</span>
            <h2>Everything a rental desk does in a day</h2>
            <p>From the first phone call to the vehicle coming back, every step is recorded once and linked to the rest.</p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <div className="feature" key={f.title}>
                <span className="feature-icon"><f.icon /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt" id="workflow">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Workflow</span>
            <h2>Eight steps, from registration to maintenance</h2>
            <p>The system follows the rental business process step by step and checks the rules at each one.</p>
          </div>
          <div className="workflow">
            {WORKFLOW.map((w) => (
              <div className="wf-step" key={w.title}>
                <h3>{w.title}</h3>
                <p>{w.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="roles">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Roles</span>
            <h2>Each person sees the tools for their job</h2>
            <p>Menus and actions follow the staff member&apos;s role, and the API checks the same permissions.</p>
          </div>
          <div className="roles-grid">
            {ROLES.map((r) => (
              <div className="role-card" key={r.name}>
                <span className="feature-icon"><r.icon /></span>
                <h3>{r.name}</h3>
                <ul>
                  {r.items.map((i) => (
                    <li key={i}><CircleCheck /> {i}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container" style={{ paddingBottom: 96 }}>
        <div className="cta-band">
          <h2>Ready to open the rental desk?</h2>
          <p>Sign in with your staff account to see today&apos;s pickups, returns and late vehicles.</p>
          <div className="hero-cta">
            <Link href="/login" className="btn btn-lg btn-white">
              Sign in <ArrowRight />
            </Link>
            <Link href="/dashboard/availability" className="btn btn-lg btn-ghost-dark">
              <CalendarClock /> Check availability
            </Link>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container between">
          <span suppressHydrationWarning>© {new Date().getFullYear()} Vehicle Rental Management System</span>
          <span className="row"><Tags size={14} /> Next.js · Node.js · PostgreSQL</span>
        </div>
      </footer>
    </div>
  );
}
