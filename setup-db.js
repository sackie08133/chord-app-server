// Creates the tables. Safe to run again: it skips tables that exist.
import fs from "fs";
import db from "./db.js";

await db.query(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
await db.end();
console.log("Database tables are ready");
