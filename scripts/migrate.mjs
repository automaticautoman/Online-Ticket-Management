// Applies db/migrations/*.sql that haven't been applied yet, in file-name order,
// each in its own transaction, and records them in schema_migrations.
//
//   npm run db:migrate              # against DATABASE_URL in .env.local
//   node scripts/migrate.mjs --vercel   # used by `npm run build`: only acts on Vercel production builds
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const DIR = "db/migrations";

if (process.argv.includes("--vercel") && process.env.VERCEL_ENV !== "production") {
  console.log("migrate: not a Vercel production build, skipping");
  process.exit(0);
}
if (!process.env.DATABASE_URL) {
  // On a production build this means the live database would silently miss migrations.
  throw new Error("migrate: DATABASE_URL is not set");
}

const files = readdirSync(DIR).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
});
await client.connect();
try {
  // Two builds at once (e.g. a redeploy) must not apply the same file twice.
  await client.query("select pg_advisory_lock(341027)");
  await client.query(`create table if not exists schema_migrations (
    filename   varchar(200) primary key,
    applied_at timestamptz not null default now())`);
  const done = new Set((await client.query("select filename from schema_migrations")).rows.map((r) => r.filename));
  for (const file of files) {
    if (done.has(file)) continue;
    await client.query("begin");
    try {
      await client.query(readFileSync(join(DIR, file), "utf8"));
      await client.query("insert into schema_migrations (filename) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (err) {
      await client.query("rollback");
      throw new Error(`migrate: ${file} failed: ${err.message}`);
    }
  }
  console.log(`migrate: up to date (${files.length} migration file(s))`);
} finally {
  await client.end();
}
