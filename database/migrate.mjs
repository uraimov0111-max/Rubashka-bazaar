import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import pg from "pg";
export async function migrate(client) {
  const directory = new URL("./migrations/", import.meta.url);
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(134977)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(name text primary key, digest text not null, applied_at timestamptz not null default now())",
    );
    for (const name of (await readdir(directory))
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      const sql = await readFile(new URL(name, directory), "utf8");
      const digest = createHash("sha256").update(sql).digest("hex");
      const existing = await client.query(
        "SELECT digest FROM schema_migrations WHERE name=$1",
        [name],
      );
      if (existing.rowCount) {
        if (existing.rows[0].digest !== digest)
          throw Error("Migration checksum mismatch: " + name);
        continue;
      }
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations(name,digest) VALUES($1,$2)",
        [name, digest],
      );
      console.log("Applied " + name);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
if (import.meta.main) {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await migrate(client);
  } finally {
    await client.end();
  }
}
