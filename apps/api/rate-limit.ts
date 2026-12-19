import {createHmac} from "node:crypto";
import type {PoolClient} from "pg";
import {check} from "./core.ts";

export async function sharedRateLimit(db: PoolClient, ip: string, limit = 180) {
  const subject=createHmac("sha256",process.env.AUTH_SECRET!).update("rate:"+ip).digest("hex");
  const {rows:[row]}=await db.query("INSERT INTO rate_limit_buckets(subject,bucket,hits) VALUES($1,date_trunc('minute',now()),1) ON CONFLICT(subject,bucket) DO UPDATE SET hits=rate_limit_buckets.hits+1 RETURNING hits",[subject]);
  check(row.hits<=limit,429,"RATE_LIMIT");
}
