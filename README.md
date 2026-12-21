# Vehicle Rental Management System

A full-stack system for a vehicle rental business. It covers customers and driving licences, the fleet and its categories, staff and roles, bookings, vehicle handover and return, payments, maintenance and reports. It is built from the specification *Vehicle_Rental_Management_System_Detailed.docx*.

It is **one project with one address**. Locally that is http://localhost:3000; once deployed it is your Vercel link. It has three parts:
- **Customer website** at `/`. Customers create an account, browse cars in their real colours, choose protection and extras, book online, pay and cancel. See [section 7](#7-customer-website).
- **Staff dashboard** at `/login`, for the rental desk.
- **REST API** at `/api`, used by both.

| Layer | Technology |
|---|---|
| Database | **PostgreSQL** (tested on 18; needs 13 or newer). Locally, or hosted on Neon or Supabase |
| Backend | **Node.js + JavaScript**: Express 5, `pg`, zod validation, JWT auth, bcrypt. The Express app is served by Next.js at `/api` |
| Frontend | **Next.js 16 (App Router) + React 19 + plain CSS**. No UI framework: a custom design system in the shadcn/ui style, with light and dark themes |

```
vehicle-rental-management-system/
├── package.json                 one install, one `npm run dev`, one deployment
├── .env.example                 copy to .env.local (DATABASE_URL, JWT_SECRET …)
├── database/
│   ├── 01_schema.sql            tables, keys, CHECK/UNIQUE/EXCLUDE constraints, indexes
│   ├── 02_rules_and_views.sql   triggers for cross-table rules, views, availability function
│   ├── 03_seed.sql              demo data: about 5 months of history plus today's operations
│   ├── 04_example_queries.sql   the spec's queries A–F, report queries, rule tests
│   ├── 05_upgrade_customer_portal.sql   adds the customer website to an older database
│   ├── 06_vehicle_photos.sql    links the fleet to the photos in public/cars
│   └── 07_lock_api_access.sql   keeps the data away from Supabase's automatic public REST API
├── scripts/setup-db.js          creates, resets or upgrades the database
├── server/                      the REST API (Express): app.js, config, db, middleware/, routes/, lib/
├── public/                      static files (car photos)
└── src/
    ├── pages/api/[[...path]].js hands every /api/... request to server/app.js
    ├── app/(site)/              customer website: home, cars, checkout, account
    ├── app/dashboard/           staff dashboard
    ├── components/              shared and website components
    └── lib/                     API client, sessions, formatting, paint colours
```

---

## 1. Running it

### Requirements
- Node.js 20.9 or newer
- PostgreSQL: either running locally (you need the password of the `postgres` user), or a hosted database (see [Deploying to Vercel](#deploying-to-vercel))

### Setup
All commands run in the project folder (the one with `package.json`).
```powershell
copy .env.example .env.local
```
Edit `.env.local`:
- In `DATABASE_URL`, replace **YOUR_PASSWORD** with your PostgreSQL password.
- Set `JWT_SECRET` to a long random string. You can generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

Then run:
```powershell
npm install
npm run db:setup      # creates the database if needed and loads schema, rules, views and demo data
npm run dev           # website, dashboard and API on http://localhost:3000  (health check: /api/health)
```
- **Already had the database before the customer website was added?** Run `npm run db:upgrade` once. It adds the new tables and columns and **keeps all your data**. It runs in one transaction, so if anything fails nothing changes.
- `npm run db:reset` deletes this app's tables, views and functions (and all their data) and loads them again. The demo data is generated relative to **today**, so a reset always gives current-looking data.
- `npm run db:setup -- --no-seed` loads the schema only, with no demo data.
- `npm run db:photos` gives the demo cars their photos and sets each car's colour to the colour in its photo. It keeps all other data and is safe to run more than once. Run it once on a database created before the colours were corrected.
- Instead of the script, you can load the SQL files by hand in psql or pgAdmin, in order 01 → 02 → 07 → 03 → 06.

Settings in `.env.local` (on Vercel: Project → Settings → Environment Variables):

| Setting | Meaning |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. **Required** (or `POSTGRES_URL`, which Vercel's Supabase and Neon integrations set for you). `sslmode=require` connections are encrypted; the app adds `uselibpqcompat=true` so Supabase's certificate is accepted. |
| `JWT_SECRET` | Random string of at least 16 characters used to sign sign-in tokens. **Required.** |
| `JWT_EXPIRES_IN` / `CUSTOMER_JWT_EXPIRES_IN` | How long staff and customers stay signed in. Default `8h` / `7d`. |
| `NEXT_PUBLIC_CURRENCY` | ISO currency code for amounts, e.g. `USD`, `KES`, `EUR`. Default `USD`. |
| `NEXT_PUBLIC_LOCALE` | How money and dates are written, e.g. `en-US` (`$1,250.00`, `Jan 10, 2027`) or `en-GB` (`10 Jan 2027`). Default `en-US`. One fixed value is used everywhere, so the server and every visitor's browser show the same text. |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | Shows one-click demo logins on the sign-in page. **Set it to `false` for a real business.** |
| `NEXT_PUBLIC_API_URL`, `CORS_ORIGIN` | Not needed: the website calls the API on its own address. Only for hosting the API somewhere else. |

To run the production build on your own machine: `npm run build`, then `npm start`.

### Deploying to Vercel
The whole system deploys as **one Vercel project with one link**. The pages are served by Next.js, and the API runs as a single Vercel Function at `/api`.

**1. Create a hosted PostgreSQL database.** Vercel cannot reach the PostgreSQL on your computer.
- **Neon** is the easiest: in Vercel, open *Storage → Create Database → Neon* (free plan), or sign up at neon.tech.
- **Supabase** works as well: see [Using Supabase](#using-supabase) below.
- Copy two connection strings:
  - the **pooled** one; on Neon its host contains `-pooler`
  - the **direct** one (without `-pooler`)

**2. Load the tables and demo data into it, once, from your computer.** In `.env.local`, temporarily set `DATABASE_URL` to the **direct** connection string, then run:
```powershell
npm run db:setup
```
Afterwards, put your local `DATABASE_URL` back if you still want to work against your local database.

**3. Push the code to GitHub.** Then in Vercel choose *Add New → Project* and import the repository.
- Keep **Root Directory** at the top of the repository (`./`). There is no frontend or backend folder any more.
- Vercel detects **Next.js** by itself; leave the build settings as they are.

**4. Add the environment variables** before the first deploy, in *Environment Variables*:
- `DATABASE_URL` = the **pooled** connection string. If you connected the database through Vercel Storage / Integrations, `POSTGRES_URL` is already set and is used automatically.
- `JWT_SECRET` = a new long random string (do not reuse your local one).
- `NEXT_PUBLIC_CURRENCY` = e.g. `USD`.
- `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` = `true` for a demo you share with others, `false` for real use.

#### Using Supabase
The tables, rules, views and demo data can be loaded in either of two ways:
- with the **Supabase SQL editor** or Supabase MCP: run the files in `database/` in the order 01 → 02 → 07 → 03 → 06, or
- from your computer with `npm run db:setup`, with `DATABASE_URL` set to the **Session pooler** connection string (*Project → Connect*). The direct `db.<ref>.supabase.co` address only works over IPv6, which many home networks and Vercel do not have.

For Vercel, use the **Transaction pooler** connection string (port `6543`) as `DATABASE_URL`, with your database password filled in. If you linked Supabase through Vercel's integration, `POSTGRES_URL` already holds it. In both cases also set `JWT_SECRET` yourself.

**Why `07_lock_api_access.sql` matters on Supabase.** Supabase publishes everything in the `public` schema through an automatic REST API that browsers can call with the project's public (anon) key. The app does not use that API: it connects to PostgreSQL directly as the owner of the tables. File 07 therefore turns on Row Level Security with no policies on every table, makes the views respect it, and removes the API roles' rights on tables, views and functions. Without it, anyone with the public key could read customers, licences and password hashes. Supabase's security advisor afterwards shows only the informational note *RLS enabled, no policy*, which is intended.

**5. Deploy.** Then check `https://<your-project>.vercel.app/api/health`. It should show `"status":"ok"`.
- If it says *The server is not configured …*, a variable from step 4 is missing. Add it, then redeploy (*Deployments → ⋯ → Redeploy*). Variables only apply to new deployments.

**6. Let other people open the link.** By default Vercel protects deployments: anyone who is not signed in to your Vercel team sees a Vercel login page instead of your site. To share the site, open *Settings → Deployment Protection* and turn **Vercel Authentication** off (or set it to protect only preview deployments). Then share the **production domain** shown on the project's *Overview* page, which looks like `https://<project-name>.vercel.app`.

Every later `git push` to the main branch redeploys automatically. If an older Vercel project still points at the removed `frontend/` or `backend/` folder, its builds fail; delete that project under its *Settings → Advanced*.

On Vercel, the sign-in attempt limiter counts attempts in each function instance's memory, so it is weaker than on a single server. Moving it into the database is listed under next steps.

### Demo accounts (password `Password123!`)
| Role | Email |
|---|---|
| Customer (website) | james.carter@example.com, aisha.bello@example.com |
| Administrator | admin@vrms.test |
| Rental Officer | officer@vrms.test, lina.okafor@vrms.test |
| Cashier | cashier@vrms.test |
| Maintenance Officer | mechanic@vrms.test, mary.wanjiru@vrms.test |

Change or deactivate these accounts before real use (**Employees** page, or **My account → Change password**).

### What the demo data contains
- 18 vehicles in 6 categories, 14 customers and 6 staff.
- About 350 bookings over 5 months, with cancellations, late returns, deposits plus balance payments, and refunds.
- Today's state:
  - 6 vehicles on rent, 2 of them overdue and 1 due back today
  - 2 pickups today and upcoming confirmed and pending bookings
  - 2 vehicles in maintenance and 1 inactive vehicle
- Customers set up to show the licence rules: one with an **expired** licence, one with **no** licence, and one whose licence **expires soon**.

---

## 2. How the specification was implemented

### Tables (spec section 4)
All 10 tables are created in the order given in the specification, with every column, data type, primary key, foreign key, `UNIQUE` and `CHECK` it lists. Every foreign key is indexed, and so are the status columns used for filtering.

Identifiers are written exactly as in the document (`CUSTOMER`, `CustomerID`, `BookingStatus` …) and are deliberately left **unquoted**. PostgreSQL therefore stores them in lower case. This lets the document's example queries (section 9) run **unchanged**. It also means the API returns lower-case JSON keys (`registrationnumber`, `bookingstatus` …).

Primary keys use `GENERATED ALWAYS AS IDENTITY`, the modern standard replacement for `SERIAL`.

### Roles (spec section 3)
The API enforces each role's access on every endpoint. The interface hides what a role cannot do.

| | Administrator | Rental Officer | Cashier | Maintenance Officer |
|---|:-:|:-:|:-:|:-:|
| Dashboard, availability | ✓ | ✓ | ✓ | dashboard |
| Customers and licences | full + delete | create/edit | view | – |
| Bookings, handover, return | ✓ | ✓ | view | – |
| Payments | ✓ | view | ✓ | – |
| Vehicles | full | view | view | view + set status |
| Maintenance | ✓ | view | – | ✓ |
| Categories, roles, employees, reports | ✓ | – | – | – |

### Workflow (spec section 5)
Each step of the workflow has its own screen:

1. **Register customer + licence** (one transaction).
2. **Check availability.** The availability page has a search and a two-week fleet planner.
3. **New booking** wizard: customer → dates → vehicles → review.
4. **Confirm booking.**
5. **Hand over vehicle**, recording pickup date, odometer and fuel.
6. **Record payment**, as a deposit, in full or as a balance.
7. **Record return.** The system works out actual days, extra days and the balance.
8. **Maintenance** jobs, with the vehicle status updated automatically.

### Validation rules (spec section 7)
Every rule is enforced **in the database**, so no application or manual SQL can break it. The API turns database errors into clear messages.

| Rule | Where it is enforced |
|---|---|
| Unique registration number, licence number, role name | `UNIQUE` constraints |
| Licence expiry later than issue date | `CHECK (ExpiryDate > IssueDate)` |
| Pickup date earlier than expected return date | `CHECK (PickupDate < ExpectedReturnDate)` |
| Daily rate > 0; amount and cost ≥ 0 | `CHECK` constraints |
| Return mileage ≥ pickup mileage | `CHECK` on RENTAL |
| Vehicles in Maintenance or Inactive cannot be booked | trigger `fn_booking_rules` |
| Only confirmed bookings can be handed over | trigger `fn_rental_before_insert` |
| At most one rental per booking | `UNIQUE (BookingID)` on RENTAL |
| No overlapping confirmed booking or active rental | `EXCLUDE USING gist` constraint plus trigger (see additions) |
| Cancel or mark records instead of deleting history | `BEFORE DELETE` triggers on BOOKING, PAYMENT and RENTAL; the interface offers Cancel or Deactivate instead of Delete |

### Example queries (spec section 9)
Queries A–F are in `database/04_example_queries.sql` exactly as written in the document. They also appear as the first six reports on the **Reports** page, where each can be exported to CSV.

---

## 3. Number of vehicles and days rented

The request asked for a place that shows the number of vehicles or days rented. It appears in all of these places:

| Where | What it shows |
|---|---|
| **New booking** wizard | A **Number of days** control (− / +, quick picks 1 day / 3 days / 1 week / 2 weeks / 30 days) kept in sync with the return date. One or more vehicles can be selected. The summary shows **Number of days**, **Number of vehicles**, **Vehicle-days** and a per-vehicle subtotal, e.g. *2 vehicles × 7 days = 14 vehicle-days*. |
| **Availability** | Search by pickup date plus a number of days. Each free vehicle shows the price for that many days. |
| **Bookings** list | A **Days** column and totals for the filtered list: bookings, vehicles, days booked, amount and paid. |
| **Booking** detail | Days booked, days rented (actual), extra days, daily rate, total and balance. |
| **Dashboard** | Vehicles on rent now (of the fleet), days rented this month, and a *vehicles on rent per day* chart for the last 30 days. |
| **Vehicle** and **Customer** detail | Total rentals and days rented. |
| **Reports** | *Vehicles and days rented per month*, *Days rented and utilisation per vehicle*, *Days rented and revenue by category*. |

How days are counted, as at most rental companies: the **return day is not charged**, so 6 → 9 December is **3 days**.
- **Days booked** = expected return date − pickup date.
- **Days rented** = actual return date − actual pickup date, with a minimum of 1.
- **Chargeable days** = the greater of the two. Returning late adds extra days at the same daily rate. Returning early still pays for the days booked.

---

## 4. Additions beyond the specification

As requested, every addition and every point the document left open is listed here.

### Database
1. **`USER_ACCOUNT` table** (EmployeeID PK/FK, PasswordHash, IsActive, LastLogin). The spec has employees but no way for them to sign in. Passwords are stored as bcrypt hashes, kept apart from the EMPLOYEE table.
2. **`BOOKING.AgreedDailyRate`.** This fixes the price at booking time, so changing a vehicle's daily rate later does not change the totals of existing or past bookings. It defaults to the vehicle's current rate.
3. **Exclusion constraint against double bookings.** The spec mentions this as an advanced option; it is implemented.
   - Definition: `EXCLUDE USING gist (VehicleID WITH =, daterange(PickupDate, ExpectedReturnDate, '[)') WITH &&) WHERE (BookingStatus = 'Confirmed')`, using the `btree_gist` extension.
   - The range includes the pickup day and excludes the return day, so a vehicle can be returned and rented again on the same day.
   - A trigger also blocks confirming a booking that overlaps an **active rental**, including one that is overdue.
4. **Triggers for rules that span tables**:
   - A booking cannot be confirmed for a vehicle that is in maintenance or inactive.
   - A handover requires a confirmed booking and an available vehicle.
   - Vehicle status updates automatically: **Rented** on handover; **Available** on return; **Maintenance** while a job is open; **Available** again when the last job is completed.
   - Recording the return sets the booking's status to Completed.
5. **Views and a function**: `vw_booking_summary` (all derived figures), `vw_active_rentals` (days out, overdue), `vw_available_vehicles`, and `fn_available_vehicles(from, to, category)`.
6. **No stored totals (3NF).** Days, extra days, total amount and balance are always calculated from the dates, rate and payments, so they can never disagree with the underlying data.
7. **Fixed value lists the spec left open**:
   - Fuel level in eighths: Empty, 1/8 … 7/8, Full.
   - Return condition: Good, Damaged, Needs Inspection.
   - A rental cannot be *Completed* without its return data, and an *Active* rental cannot have return data.
8. **Email format checks** on customers and employees.

### Business rules
9. **Licence check.** A booking or handover is refused when the customer has no licence, or when the licence expires before the return date. The interface shows Valid, Expiring soon, Expired or Missing.
10. **No early handover.** A vehicle cannot be handed over before the booked pickup date, because that could clash with another confirmed booking.
11. **Odometer check.** The pickup odometer reading cannot be lower than the vehicle's last recorded reading.
12. **Automatic maintenance job on a bad return.** When a vehicle comes back *Damaged* or *Needs Inspection*, a pending Repair or Inspection job is opened and the vehicle is taken out of service.
13. **Late returns** are charged as extra days at the agreed rate.
14. **Payment rules**:
    - Paid card, mobile-money and bank-transfer payments need a reference number, and each reference must be unique.
    - A cancelled booking accepts only refunds.
    - Status can only change Pending → Paid or Failed, and Paid → Refunded.
15. **Multi-vehicle booking.** One customer can rent several vehicles at once. The spec says one booking is for one vehicle, so the system creates **one BOOKING row per vehicle** in a single transaction: either all are created or none are.
16. **Safe deletes.** Customers, vehicles, categories and roles can be deleted only when nothing refers to them. Employees are deactivated, not deleted.

### Application
17. Sign-in with JWT. Accounts are re-checked on every request, so a deactivated user is locked out immediately.
18. Login attempt limiter: 10 attempts per 15 minutes.
19. Change password; admin password reset.
20. Dashboard with:
    - KPIs: vehicles on rent, utilisation, leaving and returning today, overdue, payments this month vs last month, outstanding balance, open maintenance
    - a 30-day chart and fleet status
21. **Fleet planner**: a two-week Gantt view of every vehicle's bookings and rentals.
22. **17 reports** (A–F plus operational, finance and maintenance reports), each with date presets, a chart, totals, CSV export and print.
23. Search, filters, status tabs (including virtual *On rent*, *Overdue* and *Awaiting pickup* tabs) and CSV export on lists.
24. Light and dark themes, responsive layout and a print stylesheet.
25. Configurable currency.

---

## 5. API overview
Everything except `POST /api/auth/login` and `GET /api/health` requires `Authorization: Bearer <token>`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` |
| Lookups | `GET/POST /roles`, `PUT/DELETE /roles/:id`, `GET/POST /categories`, `PUT/DELETE /categories/:id` |
| Employees | `GET/POST /employees`, `PUT /employees/:id`, `PATCH /employees/:id/account` |
| Customers | `GET/POST /customers`, `GET/PUT/DELETE /customers/:id`, `PUT /customers/:id/license` |
| Vehicles | `GET/POST /vehicles`, `GET /vehicles/availability?from&to&categoryId`, `GET /vehicles/timeline?from&days`, `GET/PUT/DELETE /vehicles/:id`, `PATCH /vehicles/:id/status` |
| Bookings | `GET /bookings?status&search&page`, `POST /bookings` (body: `customerId, vehicleIds[], pickupDate, expectedReturnDate, status`), `GET/PUT /bookings/:id`, `POST /bookings/:id/confirm`, `POST /bookings/:id/cancel` |
| Rentals | `GET /rentals`, `POST /rentals` (handover), `POST /rentals/:id/return` |
| Payments | `GET/POST /payments`, `PATCH /payments/:id` (status) |
| Maintenance | `GET/POST /maintenance`, `PUT /maintenance/:id` |
| Dashboard / reports | `GET /dashboard`, `GET /reports`, `GET /reports/:key?from&to` (Administrator) |

---

## 6. Recommended next steps
These are common in commercial rental systems but are beyond the specification:
- **Driver date of birth and minimum age**, plus additional drivers per booking.
- **Security deposits** held and released separately from rental payments.
- **Mileage limits and extra-km charges, fuel top-up charges, damage charges** and extras such as GPS, child seats and insurance, as booking line items.
- **Hourly or weekly rates** and seasonal pricing.
- **Multiple branches** for pickup and return locations.
- **Audit log** recording who changed what and when.
- Sessions in **httpOnly cookies** instead of `localStorage`. This is now simple, because the website and API share one address.
- Sign-in attempt limiter stored in the database, so it holds across all Vercel function instances.
- Email or SMS reminders for pickups and overdue returns, and email verification / password reset for customer accounts.
- A real card or mobile-money payment gateway (today customers report payments and the cashier confirms them).
- Automated tests (API integration tests against a throw-away database) and database migrations (e.g. node-pg-migrate) for future schema changes.

---

## 7. Customer website

Customers use the website at http://localhost:3000. Staff keep using the dashboard at http://localhost:3000/login. The two have **separate sign-ins**: a customer can never open the staff API, and a staff token is refused by the customer API.

### What customers can do
The features are the ones common to professional rental sites:
- **Live availability.** Search by pickup and return date. Every car shows whether it is free and what the trip costs.
- **Filters:** car type, gearbox, fuel, seats, maximum price and **colour**, plus sorting.
- **Cars in their real colours.** Each car is drawn as an illustration painted in its `VEHICLE.Colour`, with a shape for its body type (sedan, SUV, hatchback, van, pickup, luxury). The home page has a colour picker that shows the fleet in every colour it has. If you add a photo address to a vehicle, customers can switch to the photo.
- **Car page** with specifications, an availability calendar (booked days crossed out) and similar cars.
- **Checkout in 4 steps:** protection plan → extras (GPS, child seats, extra driver …) → driver details and licence → review. The total is calculated by the server with the same formula as the database view, so the price shown is the price billed.
- **My account:** bookings with their status, a price breakdown, cancellation before pickup, payments, profile, driving licence and password.
- **Online payments.** The customer reports a card, mobile money or bank payment with its reference. It is saved as **Pending** and the cashier marks it **Paid** on the Payments page. There is no card gateway; cash is paid at the desk.

### How an online booking flows
1. The customer books on the website. The booking is saved as **Pending**, channel **Online**, with no employee.
2. It appears in the staff dashboard under **Bookings → Online requests**, with the extras chosen.
3. A Rental Officer clicks **Confirm booking**. The licence and availability are checked again, exactly as for desk bookings.
4. From here it is a normal booking: handover, payments, return.

### Customers registered at the desk
If a customer already exists from the desk, they cannot claim that record by signing up with its email, because otherwise anyone who knew the email could see that customer's rental history. Instead, open the customer in the dashboard and use **Online access → Turn on online access** to set a temporary password, then give it to the customer after checking their ID.

### Database changes for the website
All changes are in `01_schema.sql`, `02_rules_and_views.sql` and `03_seed.sql`. `05_upgrade_customer_portal.sql` applies the same changes to an existing database (`npm run db:upgrade`).

| Change | Why |
|---|---|
| `CUSTOMER_ACCOUNT` table (CustomerID PK/FK, PasswordHash, IsActive, CreatedAt, LastLogin) | Customer sign-in, kept apart from `CUSTOMER` like `USER_ACCOUNT` is for staff. Passwords are bcrypt hashes. |
| `VEHICLE`: Seats, Doors, Transmission, FuelType, LuggageCapacity, ImageURL, each with a `CHECK` | Specifications and an optional photo for the showroom. The photo must start with `https://` or `/`. |
| `BOOKING.EmployeeID` may be `NULL`; new `BookingChannel` ('Desk' / 'Online') | Online bookings have no employee. `chk_booking_channel` still requires an employee for desk bookings. |
| `EXTRA` table (name, type Protection/Equipment/Service, price per day or per rental, max quantity, active) | Catalogue of extras. Retired extras are switched off, never deleted. |
| `BOOKING_EXTRA` table (BookingID + ExtraID PK, Quantity, UnitPrice, PriceType) | The extras on each booking. The price is copied at booking time, like `AgreedDailyRate`. |
| Trigger `fn_booking_extra_rules` | Only active extras; no more than the maximum quantity; **one protection plan per booking**; extras locked once the car is handed over. |
| `vw_booking_summary`: new `RentalAmount`, `ExtrasAmount`, `BookingChannel`; `TotalAmount` now includes extras | Totals still are never stored (3NF). Per-day extras follow the chargeable days, so a late return charges them for the extra days too. |
| `02_rules_and_views.sql` can be re-run | It drops and recreates its triggers, views and function, which the upgrade relies on. |

### New API endpoints
| Area | Endpoints |
|---|---|
| Public (no sign-in) | `GET /public/categories`, `GET /public/extras`, `GET /public/vehicles?from&to&categoryId&transmission&fuel&minSeats&maxRate&colour&sort`, `GET /public/vehicles/:id`, `POST /public/quote` |
| Customer sign-in | `POST /customer/register`, `POST /customer/login` |
| Customer (customer token) | `GET /customer/me`, `PUT /customer/profile`, `PUT /customer/license`, `POST /customer/change-password`, `GET/POST /customer/bookings`, `GET /customer/bookings/:id`, `POST /customer/bookings/:id/cancel`, `POST /customer/bookings/:id/payments` |
| Staff additions | `GET/POST /extras`, `PUT /extras/:id` (Administrator edits), `PUT/PATCH /customers/:id/online-access`, `GET /bookings?channel=Online` |

### Adding real photos
Edit a vehicle on the **Vehicles** page and fill in **Photo address**: either a full `https://…` link, or put an image in `public/images/` and enter `/images/your-file.jpg`. On Vercel, a new file in `public/` appears after the next deploy. Without a photo, customers see the illustration in the car's colour.
