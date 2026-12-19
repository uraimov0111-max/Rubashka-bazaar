import type { PoolClient } from "pg";
import { ApiError, check, field, uuid, type Actor, type Body } from "./core.ts";
import { paginate } from "./pagination.ts";
import { configuredAssistant } from "./assistant-provider.ts";
import { offlineDemoEnabled } from "./delivery.ts";

export async function sellerSales(db: PoolClient, actor: Actor, storeId: string, view: string, params: URLSearchParams) {
  const store = uuid(storeId);
  check(actor.roles.includes("SELLER"), 403, "SELLER_REQUIRED");
  const member = await db.query("SELECT 1 FROM store_members WHERE store_id=$1 AND user_id=$2", [store, actor.id]);
  check(member.rowCount, 403, "STORE_FORBIDDEN");
  const sales = `SELECT g.id,g.order_id,g.store_name,g.subtotal,o.updated_at AS created_at
    FROM order_store_groups g JOIN orders o ON o.id=g.order_id
    WHERE g.store_id=$1 AND o.status='COMPLETED' AND o.payment_status='COLLECTED'`;
  if (view === "reports") {
    const report = await db.query(`WITH sales AS (${sales}), months AS (
      SELECT to_char(created_at AT TIME ZONE 'Asia/Tashkent','YYYY-MM') AS month,
        count(*)::int AS orders,sum(subtotal)::text AS gross
      FROM sales GROUP BY 1 ORDER BY 1 DESC LIMIT 12
    ), products AS (
      SELECT i.sku,(array_agg(i.name ORDER BY s.created_at DESC,s.id))[1] AS name,
        sum(i.quantity)::int AS quantity,sum(i.quantity*i.unit_price)::text AS gross
      FROM sales s JOIN order_items i ON i.group_id=s.id
      GROUP BY i.sku ORDER BY sum(i.quantity) DESC,i.sku LIMIT 10
    ) SELECT coalesce((SELECT json_agg(months ORDER BY month DESC) FROM months),'[]') AS months,
      coalesce((SELECT json_agg(products ORDER BY quantity DESC,sku) FROM products),'[]') AS products`, [store]);
    return report.rows[0];
  }
  if (view === "settlements/summary") {
    const result = await db.query(`SELECT count(*)::int AS orders,coalesce(sum(subtotal),0)::text AS gross FROM (${sales}) sales`, [store]);
    return result.rows[0];
  }
  const recorded=offlineDemoEnabled()?",EXISTS(SELECT 1 FROM demo_settlements d WHERE d.group_id=sales.id) AS recorded":"";
  return paginate(db, `SELECT id,order_id,store_name,created_at,subtotal::text${recorded} FROM (${sales}) sales
    WHERE strpos(order_id::text,lower($2))>0 OR strpos(lower(store_name),lower($2))>0`, [store,(params.get("q")??"").trim()], params);
}

export function assistantConfig() {
  if (offlineDemoEnabled())
    return {enabled:false,local:true,provider:null};
  const provider = process.env.LIBOS_AI_PROVIDER;
  const key = provider === "openai" ? process.env.OPENAI_API_KEY :
    provider === "anthropic" ? process.env.ANTHROPIC_API_KEY : undefined;
  const enabled = Boolean(key && process.env.LIBOS_AI_MODEL && process.env.LIBOS_AI_LIVE_ENABLED === "true");
  return {enabled, provider: enabled ? provider : null};
}

export async function reserveAssistant(db: PoolClient, user: string, body: Body) {
  const prompt = field(body, "prompt", 2000);
  check(body.transferConsent === true, 400, "AI_CONSENT_REQUIRED");
  const config = assistantConfig();
  check(config.enabled && body.provider === config.provider, 503, "AI_NOT_CONFIGURED");
  const usage = await db.query(`INSERT INTO assistant_usage(user_id,usage_day,attempts)
    VALUES($1,(now() AT TIME ZONE 'Asia/Tashkent')::date,1)
    ON CONFLICT(user_id,usage_day) DO UPDATE SET attempts=assistant_usage.attempts+1
    WHERE assistant_usage.attempts<10 RETURNING attempts`, [user]);
  check(usage.rowCount, 429, "AI_DAILY_LIMIT");
  return prompt;
}

export async function assistantReply(prompt: string) {
  try {
    return await configuredAssistant(400).reply({prompt,transferConsent:true});
  } catch (error) {
    if (error instanceof Error && error.message==="AI_PROVIDER_QUOTA_EXHAUSTED")
      throw new ApiError(503, "AI_PROVIDER_QUOTA_EXHAUSTED");
    throw new ApiError(503, "AI_PROVIDER_UNAVAILABLE");
  }
}
