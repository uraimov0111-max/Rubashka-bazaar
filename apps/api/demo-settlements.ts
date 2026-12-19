import type { PoolClient } from "pg";
import { admin, check, uuid, type Actor, type Body } from "./core.ts";
import { paginate } from "./pagination.ts";

import { offlineDemoEnabled } from "./delivery.ts";

export async function demoSettlements(db:PoolClient,a:Actor,method:string,path:string,b:Body,params:URLSearchParams) {
  check(offlineDemoEnabled(),404,"NOT_FOUND");
  admin(a);
  if(path==="admin/settlements") {
    check(method==="GET",405,"METHOD");
    return paginate(db,`SELECT g.id,o.updated_at AS created_at,g.order_id,g.store_name,g.subtotal::text AS subtotal,
      EXISTS(SELECT 1 FROM demo_settlements d WHERE d.group_id=g.id) AS recorded
      FROM order_store_groups g JOIN orders o ON o.id=g.order_id
      WHERE o.status='COMPLETED' AND o.payment_status='COLLECTED'
      AND (strpos(lower(g.store_name),lower($1))>0 OR strpos(g.order_id::text,lower($1))>0)`,
      [(params.get("q")??"").trim()],params);
  }
  const match=path.match(/^admin\/settlements\/([0-9a-f-]+)\/record$/);
  check(match,404,"NOT_FOUND");
  check(method==="POST",405,"METHOD");
  check(Object.keys(b).length===0,400,"INVALID_BODY");
  const group=uuid(match[1]);
  const eligible=await db.query(`SELECT g.id FROM order_store_groups g JOIN orders o ON o.id=g.order_id
    WHERE g.id=$1 AND o.status='COMPLETED' AND o.payment_status='COLLECTED' FOR SHARE OF o`,[group]);
  check(eligible.rowCount,404,"NOT_FOUND");
  await db.query("INSERT INTO demo_settlements(group_id,actor_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[group,a.id]);
  return {recorded:true};
}
