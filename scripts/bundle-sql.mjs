// Builds the single database creation script for the course submission:
// schema + engine + sample data, in that order, into dist/ticketwala_database.sql.
// Usage: npm run db:bundle
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const parts = [
  ["PART 1: TABLES, KEYS, CONSTRAINTS AND INDEXES", "db/schema.sql"],
  ["PART 2: TRIGGERS, STORED FUNCTIONS AND VIEWS", "db/engine.sql"],
  ["PART 3: SAMPLE DATA", "db/seeds/seed.sql"],
];

const header = `-- ====================================================================
-- TicketWala Event Ticketing and Automated Refund Management System
-- CS 341 Database Systems, Fall 2026, Group 27
-- Complete database creation script. Run on an empty PostgreSQL 13+ database:
--     psql -d ticketwala -f ticketwala_database.sql
-- WARNING: Part 1 drops and recreates all 19 tables.
-- ====================================================================
`;

const body = parts
  .map(([title, file]) => `\n-- ${"#".repeat(68)}\n-- ${title}\n-- ${"#".repeat(68)}\n${readFileSync(file, "utf8")}\n`)
  .join("");

mkdirSync("dist", { recursive: true });
writeFileSync("dist/ticketwala_database.sql", header + body);
console.log("Wrote dist/ticketwala_database.sql");
