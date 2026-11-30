# Ticketwala Extended

An extended version of Ticketwala (movie, event and sports ticketing) built for a database course project.

- **Frontend:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Backend:** PostgreSQL via `pg`, queried from Route Handlers and Server Components
- **Hosting:** Vercel

## Getting started

```bash
npm install
cp .env.example .env.local   # then set DATABASE_URL
npm run db:setup             # creates all tables, triggers and views (wipes existing data)
npm run db:seed              # sample users, events, orders
npm run db:test              # checks the business rules and refund engine (rolls back)
npm run dev                  # http://localhost:3000
```

Visit `/api/health` to confirm the app can reach the database.

## Project layout

```
db/
  schema.sql        # 19 tables from the Milestone 1 relational schema, with keys and CHECKs
  engine.sql        # integrity triggers, refund engine, payout/recommendation functions, views
  seeds/seed.sql    # sample data
  tests/            # SQL smoke test of the business rules
  migrations/       # incremental changes after the first deployed version
scripts/run-sql.mjs # applies .sql files to DATABASE_URL
src/
  app/              # pages and API routes (App Router)
  components/       # shared UI (header, footer, ...)
  lib/db.ts         # pooled PostgreSQL client + query() helper
```

## How the database enforces the business rules

| Rule | Where |
| --- | --- |
| Status changes only by the event's organizer or an Admin, always logged (BR-09, BR-11) | `change_event_status()`; direct `UPDATE event SET status` is rejected; the log is append-only |
| Cancelled event: notify on App/SMS/Email, full refund with no fee, void tickets (BR-28, BR-30, BR-35) | `refund_engine` trigger on `event_status_log` |
| Postponed event: pending keep/refund choice, 7-day default to Keep (BR-29) | same trigger + `apply_postponement_defaults()`, run daily by Vercel Cron |
| Never refund an order twice (BR-31) | `UNIQUE (order_id)` on `refund_request` |
| No overselling (BR-08) | `quantity_sold <= quantity_total` CHECK, reserved when an order item is added |
| Tickets issued only after payment, one QR per unit (BR-17, BR-18) | `payment_success` trigger |
| One successful payment per order (BR-21) | partial unique index |
| Scan result is Accepted once, then Duplicate; Invalid if voided or cancelled (BR-26) | `ticket_scan_result` trigger |
| Recommendations in the same city and type with a discount code (BR-37) | `generate_recommendations()` |
| Payout = sales minus commission minus refunds; held while refunds are open (BR-39 to BR-41) | `calculate_payout()` + `payout_guard` |

Assumptions not fixed by the report are marked `ASSUMPTION` in `db/engine.sql`: 10% platform commission and a 10%, 14-day apology discount code.

## Deploying to Vercel

1. Import this repo at https://vercel.com/new.
2. Add a Postgres database (Neon or Supabase from the Vercel Marketplace both work) or use your own.
3. Set `DATABASE_URL`, `DATABASE_SSL=true` and `CRON_SECRET` under Project Settings > Environment Variables.
4. Run `npm run db:setup` (and optionally `db:seed`) once against that database from your machine.
5. Deploy.
