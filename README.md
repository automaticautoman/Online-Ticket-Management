# Ticketwala Extended

An extended version of Ticketwala (movie, event and sports ticketing) built for a database course project.

- **Frontend:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Backend:** PostgreSQL via `pg`, queried from Route Handlers and Server Components
- **Hosting:** Vercel

## Getting started

```bash
npm install
cp .env.example .env.local   # then set DATABASE_URL
npm run db:setup             # applies db/schema.sql
npm run db:seed              # optional sample data
npm run dev                  # http://localhost:3000
```

Visit `/api/health` to confirm the app can reach the database.

## Project layout

```
db/
  schema.sql        # full schema from the ERD (placeholder for now)
  migrations/       # incremental changes after the first version
  seeds/seed.sql    # sample data
scripts/run-sql.mjs # applies a .sql file to DATABASE_URL
src/
  app/              # pages and API routes (App Router)
  components/       # shared UI (header, footer, ...)
  lib/db.ts         # pooled PostgreSQL client + query() helper
```

## Deploying to Vercel

1. Import this repo at https://vercel.com/new.
2. Add a Postgres database (Neon or Supabase from the Vercel Marketplace both work) or use your own.
3. Set `DATABASE_URL` (and `DATABASE_SSL=true`) under Project Settings > Environment Variables.
4. Run `npm run db:setup` once against that database from your machine.
5. Deploy.
