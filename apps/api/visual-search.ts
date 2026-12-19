import sharp from "sharp";
import type { PoolClient, Client } from "pg";
import { check, type Body } from "./core.ts";
import { getImage } from "./media.ts";

export async function imageFeatures(bytes: Uint8Array) {
  const pixels = await sharp(bytes).flatten({background:"white"}).toColourspace("srgb")
    .resize(4,4,{fit:"fill"}).raw().toBuffer();
  return Array.from(pixels);
}

export async function indexCatalogImages(db: Client | PoolClient) {
  const pending = await db.query("SELECT DISTINCT object_key FROM product_images WHERE visual_features IS NULL");
  for (const {object_key:key} of pending.rows) {
    try {
      const features = await imageFeatures(await getImage(key));
      await db.query("UPDATE product_images SET visual_features=$2 WHERE object_key=$1 AND visual_features IS NULL",[key,features]);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code!=="ENOENT") throw error;
      console.warn("Skipped missing catalog image",key);
    }
  }
}

export async function visualSearch(db:PoolClient, body:Body) {
  const values=body.features;
  check(Array.isArray(values) && values.length===48 &&
    values.every(value=>Number.isInteger(value) && value>=0 && value<=255),400,"INVALID_IMAGE");
  const {rows}=await db.query(`WITH ranked AS (
    SELECT DISTINCT ON (p.id) p.id,p.name,s.name AS store,i.object_key AS image,
      prices.price::text AS price,score.distance
    FROM public_products p JOIN stores s ON s.id=p.store_id
    JOIN product_images i ON i.product_id=p.id AND i.visual_features IS NOT NULL
    JOIN LATERAL (SELECT min(coalesce(sale_price,price)) price FROM product_variants
      WHERE product_id=p.id AND active) prices ON prices.price IS NOT NULL
    CROSS JOIN LATERAL (SELECT sum((v::integer-q)^2) AS distance
      FROM unnest(i.visual_features,$1::smallint[]) AS samples(v,q)) score
    ORDER BY p.id,score.distance,i.id
  ) SELECT id,name,store,image,price FROM ranked ORDER BY distance,id LIMIT 12`,[values]);
  return rows;
}
