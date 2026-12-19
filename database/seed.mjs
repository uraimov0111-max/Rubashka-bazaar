import pg from "pg";
import { randomInt } from "node:crypto";
export async function seed(db) {
  if (!["development", "test"].includes(process.env.NODE_ENV))
    throw Error("Development/test seed only");
  const name = (await db.query("select current_database() name")).rows[0].name;
  if (!/^libos_(test|dev)(_|$)/.test(name))
    throw Error("Requires dedicated libos_test or libos_dev database");
  await db.query("BEGIN");
  try {
    await db.query("SELECT pg_advisory_xact_lock(3982782)");
    if (
      (await db.query("select exists(select 1 from users) occupied")).rows[0]
        .occupied
    )
      throw Error("Seed requires empty users table");
    const { productImage } = await import("../apps/api/media.ts");
    const { readFile } = await import("node:fs/promises");
    const keys = [];
    for (const file of ["tee", "jacket", "denim"]) {
      const bytes = await readFile(
        new URL("../dist/images/" + file + ".jpg", import.meta.url),
      );
      keys.push(
        await productImage({
          image: bytes.toString("base64"),
          mime: "image/jpeg",
        }),
      );
    }
    const {imageFeatures}=await import("../apps/api/visual-search.ts");
    const {getImage}=await import("../apps/api/media.ts");
    const descriptors=await Promise.all(keys.map(async key=>imageFeatures(await getImage(key))));
    const categories = [];
    for (const n of [
      "Ko‘ylak",
      "Kurtka",
      "Shim",
      "Futbolka",
      "Polo",
      "Palto",
      "Jinsi",
      "Sport",
      "Trikotaj",
      "Aksessuar",
    ])
      categories.push(
        (
          await db.query(
            "insert into categories(name) values($1) returning id",
            [n],
          )
        ).rows[0].id,
      );
    const people = [],
      stores = [],
      variants = [];
    const prefix = "+99800" + String(randomInt(1000, 9999));
    for (let i = 0; i < 10; i++) {
      const phone = prefix + String(i).padStart(3, "0");
      const u = (
        await db.query(
          "insert into users(phone,display_name) values($1,$2) returning id,phone",
          [phone, "Sinov " + (i + 1)],
        )
      ).rows[0];
      people.push(u);
      const role =
        i === 0
          ? "SUPER_ADMIN"
          : i === 1
            ? "MODERATOR"
            : i < 5
              ? "SELLER"
              : "CUSTOMER";
      await db.query(
        "insert into user_roles(user_id,role_id) select $1,id from roles where name=$2",
        [u.id, role],
      );
      if (role === "SELLER") {
        const args = [
          u.id,
          "Andijon atelyesi " + (i - 1),
          "Andijon, sinov manzili " + i,
        ];
        const app = (
          await db.query(
            "insert into seller_applications(user_id,business_name,address,status) values($1,$2,$3,'APPROVED') returning id",
            args,
          )
        ).rows[0];
        const s = (
          await db.query(
            "insert into stores(application_id,name,region,status) values($1,$2,'Andijon','ACTIVE') returning id",
            [app.id, args[1]],
          )
        ).rows[0];
        await db.query(
          "insert into store_members(store_id,user_id) values($1,$2)",
          [s.id, u.id],
        );
        const loc = (
          await db.query(
            "insert into store_locations(store_id,address) values($1,$2) returning id",
            [s.id, args[2]],
          )
        ).rows[0];
        stores.push({ id: s.id, location: loc.id });
      }
    }
    for (let i = 0; i < 100; i++) {
      const s = stores[i % 3],
        status = [
          "PUBLISHED",
          "PUBLISHED",
          "PUBLISHED",
          "DRAFT",
          "PENDING_REVIEW",
          "REJECTED",
          "APPROVED",
          "ARCHIVED",
        ][i % 8];
      const p = (
        await db.query(
          "insert into products(store_id,category_id,name,description,material,status) values($1,$2,$3,$4,$5,$6) returning id",
          [
            s.id,
            categories[i % 10],
            "Andijon ko‘ylagi " + (i + 1),
            "Mahalliy paxta matosi",
            "Paxta",
            status,
          ],
        )
      ).rows[0];
      await db.query(
        "insert into product_images(product_id,object_key,is_primary,tryon,visual_features) values($1,$2,true,true,$3)",
        [p.id, keys[i % 3],descriptors[i % 3]],
      );
      for (let j = 0; j < 3; j++) {
        const price = 75000 + i * 1000 + j * 500;
        const v = (
          await db.query(
            "insert into product_variants(store_id,product_id,sku,color,size,price,sale_price) values($1,$2,$3,$4,$5,$6,$7) returning id",
            [
              s.id,
              p.id,
              "TEST-" + i + "-" + j,
              ["Oq", "Qora", "Ko‘k"][j],
              ["S", "M", "L"][j],
              price,
              i % 4 === 0 ? price - 5000 : null,
            ],
          )
        ).rows[0];
        await db.query(
          "insert into inventory(store_id,variant_id,location_id,on_hand_qty) values($1,$2,$3,$4)",
          [s.id, v.id, s.location, (i + j) % 12],
        );
        variants.push({ id: v.id, product: p.id, price, store: s.id });
        await db.query("INSERT INTO warehouse_stock(store_id,variant_id,on_hand_qty) VALUES($1,$2,$3)",[s.id,v.id,(i+j)%12]);
      }
    }
    await db.query("COMMIT");
    return { people, stores, variants, categories };
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}
if (import.meta.main) {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await seed(db);
  } finally {
    await db.end();
  }
}
