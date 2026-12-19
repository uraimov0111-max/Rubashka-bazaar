import type { PoolClient } from "pg";
import { pageOptions } from "./pagination.ts";
import { ApiError } from "./core.ts";
// Both callers pass fixed SQL identifiers, never request parameters.
export function variantPhoto(variant: "chosen.variant_id"|"ci.variant_id"){
  return `(SELECT pi.object_key FROM product_images pi
    WHERE pi.product_id=p.id AND (EXISTS(SELECT 1 FROM variant_images vi WHERE vi.object_key=pi.object_key AND vi.variant_id=${variant})
      OR NOT EXISTS(SELECT 1 FROM variant_images vi JOIN product_variants pv ON pv.id=vi.variant_id WHERE pv.product_id=p.id AND vi.object_key=pi.object_key))
    ORDER BY EXISTS(SELECT 1 FROM variant_images vi WHERE vi.object_key=pi.object_key AND vi.variant_id=${variant}) DESC,pi.is_primary DESC,pi.id LIMIT 1)`;
}
export async function catalog(db: PoolClient, params: URLSearchParams) {
  const values: (string | number)[] = [];
  const bind = (v: string | number) => { values.push(v); return "$" + values.length; };
  const productFilters = ["true"];
  const variantFilters: string[] = ["v.active"];
  for (const [key, column] of Object.entries({category:"c.name",brand:"b.name",store:"s.id::text",region:"s.region"})) {
    const value=params.get(key); if(value) productFilters.push(column+"="+bind(value));
  }
  for (const [key,column] of Object.entries({color:"v.color",size:"v.size"})) {
    const value=params.get(key); if(value) variantFilters.push(column+"="+bind(value));
  }
  const min=params.get("min"),max=params.get("max");
  if((min!==null&&!/^\d{1,15}$/.test(min))||(max!==null&&!/^\d{1,15}$/.test(max))||(min!==null&&max!==null&&BigInt(min)>BigInt(max)))
    throw new ApiError(400,"INVALID_PRICE_RANGE");
  if(min!==null)variantFilters.push("coalesce(v.sale_price,v.price)>="+bind(min));
  if(max!==null)variantFilters.push("coalesce(v.sale_price,v.price)<="+bind(max));
  if(params.get("available")==="true")variantFilters.push("coalesce(i.available_qty,0)>0");
  if(params.get("discount")==="true")variantFilters.push("v.sale_price is not null");
  const audience=params.get("audience");
  if(audience!==null){if(!["women","men","kids"].includes(audience))throw new ApiError(400,"INVALID_AUDIENCE");productFilters.push("p.audience="+bind(audience));}
  const vector="to_tsvector('simple',search_key(p.name||' '||p.description))";
  let rank="0::real";
  const term=params.get("q")?.trim();
  if(term){const query="plainto_tsquery('simple',search_key("+bind(term)+"))";productFilters.push(vector+" @@ "+query);rank="ts_rank("+vector+","+query+")";}
  const {page,limit}=pageOptions(params);
  const sort=new Map([["cheap","price asc"],["expensive","price desc"],["relevance","rank desc"],["new","created_at desc"]]).get(params.get("sort")??"")??"demo_rank asc nulls last,created_at desc";
  const sql=`WITH matched AS (
    SELECT p.id,p.name,p.created_at,p.audience,p.demo_rating,p.demo_reviews,p.demo_rank,s.name store,
      chosen.price,coalesce(all_variants.max_price,chosen.price)::text max_price,
      chosen.original_price,chosen.variant_id,chosen.available,chosen.colors,${rank} rank,
      ${variantPhoto("chosen.variant_id")} image
    FROM public_products p JOIN stores s ON s.id=p.store_id JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id
    JOIN LATERAL (
      SELECT v.id variant_id,coalesce(v.sale_price,v.price) price,v.price original_price,
        (coalesce(i.available_qty,0)>0) available,
        array(SELECT DISTINCT v2.color FROM product_variants v2 WHERE v2.product_id=p.id AND v2.active ORDER BY v2.color) colors
      FROM product_variants v LEFT JOIN warehouse_stock i ON i.variant_id=v.id
      WHERE v.product_id=p.id AND ${variantFilters.join(" AND ")}
      ORDER BY (coalesce(i.available_qty,0)>0) DESC,coalesce(v.sale_price,v.price) ASC,v.id
      LIMIT 1
    ) chosen ON true
    JOIN LATERAL (SELECT max(coalesce(vx.sale_price,vx.price)) max_price FROM product_variants vx WHERE vx.product_id=p.id AND vx.active) all_variants ON true
    WHERE ${productFilters.join(" AND ")}
  ) SELECT (SELECT count(*)::int FROM matched) total,coalesce(json_agg(to_jsonb(items)||jsonb_build_object('price',items.price::text,'original_price',items.original_price::text,'max_price',items.max_price::text,'variant_id',items.variant_id,'available',items.available,'colors',items.colors)),'[]') items FROM
    (SELECT * FROM matched ORDER BY ${sort},id LIMIT ${bind(limit)} OFFSET ${bind((page-1)*limit)}) items`;
  const {rows:[row]}=await db.query(sql,values);
  return {data:row.items,meta:{total:row.total,page,limit}};
}

