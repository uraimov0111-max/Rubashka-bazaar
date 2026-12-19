import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { check, type Body } from "./core.ts";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object")
    return "{" + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ":" + canonical(v)).join(",") + "}";
  return JSON.stringify(value);
}

export async function idempotent(db: PoolClient, user: string, key: unknown, path: string, body: Body, run: () => Promise<unknown>) {
  check(typeof key === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(key), 400, "IDEMPOTENCY_KEY_REQUIRED");
  const digest = createHash("sha256").update(path + "\n" + canonical(body)).digest("hex");
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [user + ":" + key]);
  const { rows: [saved] } = await db.query("SELECT request_digest,response FROM idempotency_keys WHERE user_id=$1 AND key=$2", [user, key]);
  if (saved) {
    check(saved.request_digest === digest, 409, "IDEMPOTENCY_CONFLICT");
    return saved.response;
  }
  const response = await run();
  await db.query("INSERT INTO idempotency_keys(user_id,key,request_digest,response) VALUES($1,$2,$3,$4)", [user, key, digest, JSON.stringify(response)]);
  return response;
}
