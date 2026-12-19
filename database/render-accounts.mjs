import pg from "pg";
import { renderPasswordAuthEnabled } from "../build/apps/api/demo-mode.js";
import { provisionDemoAccounts } from "../scripts/demo-accounts.mjs";

if (renderPasswordAuthEnabled()) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await provisionDemoAccounts(db, { render: true });
    console.log("Render password accounts ready.");
  } finally {
    await db.end();
  }
}
