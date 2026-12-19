import pg from "pg";
import { designs } from "./rubashka-designs.mjs";
import { getImage } from "../build/apps/api/media.js";
import { imageFeatures } from "../build/apps/api/visual-search.js";

const storeId = "72620000-0000-4000-8000-000000000001";
const imageKey = (number, flat) =>
  "72620000-0000-4000-8001-" + String(number + (flat ? 8 : 0)).padStart(12, "0") + ".webp";

async function seedCatalog(db) {
  await db.query("BEGIN");
  try {
    await db.query("SELECT pg_advisory_xact_lock(3982783)");
    const existing = await db.query("SELECT 1 FROM stores WHERE id=$1", [storeId]);
    if (existing.rowCount || (await db.query("SELECT 1 FROM products LIMIT 1")).rowCount) {
      await db.query("COMMIT");
      return;
    }
    const { rows: [owner] } = await db.query(
      "INSERT INTO users(phone,display_name,blocked) VALUES('+998000000000','RUBASHKA namunalar',true) RETURNING id"
    );
    const { rows: [application] } = await db.query(
      "INSERT INTO seller_applications(user_id,business_name,address,status) VALUES($1,'RUBASHKA namuna kolleksiyasi','Andijon','APPROVED') RETURNING id",
      [owner.id]
    );
    await db.query("INSERT INTO stores(id,application_id,name,region,status) VALUES($1,$2,'RUBASHKA namuna kolleksiyasi','Andijon','ACTIVE')", [storeId, application.id]);
    const { rows: [location] } = await db.query("INSERT INTO store_locations(store_id,address) VALUES($1,'Andijon') RETURNING id", [storeId]);
    const features = new Map();
    for (let index = 0; index < 39; index++) {
      const design = designs[index % designs.length];
      const number = index % designs.length + 1;
      const kids = index >= 8 && index % 5 === 2;
      const categoryName = kids ? "Bolalar kiyimi" : design.category;
      const suffix = index < 8 ? "" : " — " + ["kundalik","yangi mavsum","shahar uslubi","asosiy kolleksiya"][(Math.floor(index / 8) - 1) % 4];
      const name = kids ? "Bolalar uchun " + design.color.toLowerCase() + " " + design.category.toLowerCase() + suffix : design.name + suffix;
      const { rows: [category] } = await db.query("INSERT INTO categories(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id", [categoryName]);
      const { rows: [product] } = await db.query(
        "INSERT INTO products(store_id,category_id,name,description,material,status,audience,demo_rating,demo_reviews,demo_rank) VALUES($1,$2,$3,$4,$5,'PUBLISHED',$6,$7,$8,$9) RETURNING id",
        [storeId,category.id,name,"RUBASHKA namuna kolleksiyasi. Kundalik kiyishga mos, puxta tikilgan va qulay bichim.",design.material,kids ? "kids" : design.audience,design.rating,design.reviews,index+1]
      );
      for (const flat of index < 8 ? [false,true] : [true]) {
        const key = imageKey(number, flat);
        if (!features.has(key)) features.set(key, await imageFeatures(await getImage(key)));
        await db.query("INSERT INTO product_images(product_id,object_key,is_primary,tryon,visual_features) VALUES($1,$2,$3,$4,$5)", [product.id,key,!flat || index >= 8,flat,features.get(key)]);
      }
      for (const [variantIndex,size] of ["S","M","L"].entries()) {
        const price = design.price + variantIndex * 5000;
        const { rows: [variant] } = await db.query(
          "INSERT INTO product_variants(store_id,product_id,sku,color,size,price,sale_price) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
          [storeId,product.id,"SAMPLE-"+index+"-"+size,design.color,size,price,index===0 || index===3 ? Math.floor(price*.9) : null]
        );
        await db.query("INSERT INTO inventory(store_id,variant_id,location_id,on_hand_qty) VALUES($1,$2,$3,0)",[storeId,variant.id,location.id]);
        await db.query("INSERT INTO warehouse_stock(store_id,variant_id,on_hand_qty) VALUES($1,$2,0)",[storeId,variant.id]);
      }
    }
    await db.query("COMMIT");
    console.log("Loaded 39 RUBASHKA sample products.");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
if (process.env.RENDER === "true" && process.env.SEED_SAMPLE_CATALOG !== "false") {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try { await seedCatalog(db); } finally { await db.end(); }
}
