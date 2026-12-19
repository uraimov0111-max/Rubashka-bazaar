import type { PoolClient } from "pg";
import { ApiError } from "./core.ts";

const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export async function adminAnalytics(db:PoolClient,params:URLSearchParams) {
  const period=params.get("period")??"month";
  if(!["day","week","month","year"].includes(period))throw new ApiError(400,"INVALID_PERIOD");
  const end=params.get("date")??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Tashkent"});
  if(!validDate(end)||end<"2000-01-01"||end>"9998-12-31")throw new ApiError(400,"INVALID_DATE");
  const date=new Date(end+"T00:00:00Z");
  if(period==="week"){const day=(date.getUTCDay()+6)%7;date.setUTCDate(date.getUTCDate()-day);}
  else if(period==="month")date.setUTCDate(1);
  else if(period==="year")date.setUTCMonth(0,1);
  const start=date.toISOString().slice(0,10);
  const rangeEnd=new Date(date);
  if(period==="day")rangeEnd.setUTCDate(rangeEnd.getUTCDate()+1);
  if(period==="week")rangeEnd.setUTCDate(rangeEnd.getUTCDate()+7);
  if(period==="month")rangeEnd.setUTCMonth(rangeEnd.getUTCMonth()+1);
  if(period==="year")rangeEnd.setUTCFullYear(rangeEnd.getUTCFullYear()+1);
  const endExclusive=rangeEnd.toISOString().slice(0,10);
  const unit=period==="day"?"hour":period==="year"?"month":"day";
  const bucketExpr=unit==="hour"?"date_trunc('hour',created_at AT TIME ZONE 'Asia/Tashkent')":unit==="month"?"date_trunc('month',created_at AT TIME ZONE 'Asia/Tashkent')":"date_trunc('day',created_at AT TIME ZONE 'Asia/Tashkent')";
  const {rows}=await db.query(`WITH events AS (
    SELECT ${bucketExpr} bucket,'moderation' metric,count(*)::int amount FROM moderation_logs WHERE created_at>=($1::timestamp AT TIME ZONE 'Asia/Tashkent') AND created_at<($2::timestamp AT TIME ZONE 'Asia/Tashkent') GROUP BY 1
    UNION ALL SELECT ${bucketExpr} bucket,'orders',count(*)::int FROM orders WHERE created_at>=($1::timestamp AT TIME ZONE 'Asia/Tashkent') AND created_at<($2::timestamp AT TIME ZONE 'Asia/Tashkent') GROUP BY 1
    UNION ALL SELECT ${bucketExpr} bucket,'warehouse',coalesce(sum(on_hand_delta),0) FROM warehouse_movements WHERE on_hand_delta>0 AND created_at>=($1::timestamp AT TIME ZONE 'Asia/Tashkent') AND created_at<($2::timestamp AT TIME ZONE 'Asia/Tashkent') GROUP BY 1
    UNION ALL SELECT ${bucketExpr} bucket,'couriers',count(*)::int FROM courier_assignment_history WHERE created_at>=($1::timestamp AT TIME ZONE 'Asia/Tashkent') AND created_at<($2::timestamp AT TIME ZONE 'Asia/Tashkent') GROUP BY 1
  ) SELECT to_char(bucket,'YYYY-MM-DD"T"HH24:MI:SS') AS bucket,metric,amount FROM events ORDER BY bucket`,[start,endExclusive]);
  const interval=period==="day"?3600000:period==="year"?null:86400000;
  const startDate=new Date(start+"T00:00:00Z"),stopDate=new Date(endExclusive+"T00:00:00Z");
  const buckets=[];
  if(interval){for(let ms=startDate.getTime();ms<stopDate.getTime();ms+=interval){const d=new Date(ms);buckets.push({key:d.toISOString(),label:period==="day"?String(d.getUTCHours()).padStart(2,"0"):d.toISOString().slice(0,10),moderation:0,orders:0,warehouse:0,couriers:0});}}
  else for(let m=0;m<12;m++){const d=new Date(startDate);d.setUTCMonth(m);buckets.push({key:d.toISOString(),label:d.toISOString().slice(0,7),moderation:0,orders:0,warehouse:0,couriers:0});}
  const totals={moderation:0,orders:0,warehouse:0,couriers:0};
  const props={moderation:"moderation",orders:"orders",warehouse:"warehouse",couriers:"couriers"} as const;
  for(const r of rows){const key=new Date(r.bucket+"Z").toISOString();const bucket=buckets.find(x=>x.key===key);if(bucket){bucket[r.metric as keyof typeof props]=Number(r.amount);totals[r.metric as keyof typeof props]+=Number(r.amount);}}
  const {rows:[snapshot]}=await db.query(`SELECT
    (SELECT count(*)::int FROM products WHERE status IN ('PENDING_REVIEW','APPROVED')) moderation,
    (SELECT count(*)::int FROM orders WHERE status IN ('PENDING','PACKING','DELIVERING')) orders,
    (SELECT coalesce(sum(available_qty),0) FROM warehouse_stock) warehouse,
    (SELECT count(*)::int FROM couriers) couriers`);
  return {period,start,end:new Date(Date.parse(endExclusive+"T00:00:00Z")-86400000).toISOString().slice(0,10),buckets:buckets.map(({label,moderation,orders,warehouse,couriers})=>({label,moderation,orders,warehouse,couriers})),totals,snapshot:Object.fromEntries(Object.entries(snapshot).map(([k,v])=>[k,Number(v)]))};
}
