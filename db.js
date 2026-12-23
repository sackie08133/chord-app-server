import pg from "pg";
import { attachDatabasePool } from "@vercel/functions";
import "dotenv/config";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  idleTimeoutMillis: 5000,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

// Vercel pauses idle functions. This closes open connections before it does.
attachDatabasePool(pool);

export default pool;
