// Usage: node scripts/run-sql.mjs db/schema.sql
import { readFileSync } from "node:fs";
import pg from "pg";

const file = process.argv[2];
if (!file) throw new Error("Pass a .sql file path");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env.example)");

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query(readFileSync(file, "utf8"));
  console.log(`Applied ${file}`);
} finally {
  await client.end();
}
