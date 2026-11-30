// Usage: node scripts/run-sql.mjs db/schema.sql db/engine.sql ...
import { readFileSync } from "node:fs";
import pg from "pg";

const files = process.argv.slice(2);
if (!files.length) throw new Error("Pass one or more .sql file paths");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env.example)");

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
});
client.on("notice", (n) => {
  if (n.severity !== "NOTICE" || !/does not exist, skipping|drop cascades/.test(n.message)) {
    console.log(`  ${n.message}`);
  }
});
await client.connect();
try {
  for (const file of files) {
    await client.query(readFileSync(file, "utf8"));
    console.log(`Applied ${file}`);
  }
} finally {
  await client.end();
}
