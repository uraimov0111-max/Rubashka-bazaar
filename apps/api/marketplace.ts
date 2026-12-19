import {variantPhoto} from "./catalog.ts";
import { updateStore, storeLocation, storeArtwork } from "./store-profile.ts";
import { getImage, productImage } from "./media.ts";
import { imageFeatures } from "./visual-search.ts";
import { offlineDemoEnabled } from "./delivery.ts";
import type { PoolClient } from "pg";
import { paginate } from "./pagination.ts";
import { commerce } from "./commerce.ts";
import { adminAnalytics } from "./analytics.ts";
import {
  admin,
  check,
  field,
  integer,
  uuid,
  verifyMfa,
  ApiError,
  type Actor,
  type Body,
} from "./core.ts";
export async function marketplace(
  db: PoolClient,
  a: Actor,
  method: string,
  path: string,
  b: Body,
  requestId: string,
  params = new URLSearchParams(),
) {
  if (/^(checkout(?:\/quote)?|orders(?:\/[^/]+(?:\/cancel)?)?|courier\/orders(?:\/[^/]+\/event)?|admin\/couriers(?:\/[^/]+\/link)?|admin\/(delivery-config|warehouse\/(receive|stock|sources)|orders(?:\/[^/]+(?:\/(status|cancel|courier))?)?)|seller\/[^/]+\/(orders|warehouse))$/.test(path))
    return commerce(db,a,method,path,b,params);
  const [area, id, action] = path.split("/");
  const run = (sql: string, params: unknown[] = []) => db.query(sql, params);
  const log = (event: string, target: string) =>
    run(
      "INSERT INTO audit_logs(actor_id,action,resource_id,request_id) VALUES($1,$2,$3,$4)",
      [a.id, event, target, requestId],
    );
  if (path === "auth/mfa" && method === "POST") return verifyMfa(db, a, b);
  if (path === "auth/logout" && method === "POST") {
    await run("UPDATE user_sessions SET revoked_at=now() WHERE id=$1", [
      a.session,
    ]);
    return {};
  }
  if (path === "sessions" && method === "GET")
    return (
      await run(
        "SELECT id,created_at,expires_at,revoked_at FROM user_sessions WHERE user_id=$1 ORDER BY created_at DESC",
        [a.id],
      )
    ).rows;
  if (area === "sessions" && method === "DELETE") {
    check(
      (
        await run(
          "UPDATE user_sessions SET revoked_at=now() WHERE id=$1 AND user_id=$2",
          [uuid(id), a.id],
        )
      ).rowCount,
      404,
      "NOT_FOUND",
    );
    return {};
  }
  if (path === "profile" && method === "GET")
    return { ...(
      await run("SELECT id,phone,display_name FROM users WHERE id=$1", [a.id])
    ).rows[0],roles:a.roles,mfa_verified:a.mfa,is_demo:a.demo===true,offline:offlineDemoEnabled(),
      is_courier:!!(await run("SELECT 1 FROM courier_accounts WHERE user_id=$1",[a.id])).rowCount};
  if (path === "profile" && method === "PATCH")
    return (
      await run(
        "UPDATE users SET display_name=$1 WHERE id=$2 RETURNING display_name",
        [field(b, "display_name"), a.id],
      )
    ).rows[0];
  if (path === "applications" && method === "GET")
    return (
      await run(
        "SELECT * FROM seller_applications WHERE user_id=$1 ORDER BY created_at DESC",
        [a.id],
      )
    ).rows;
  if (area === "applications" && id && method === "PATCH") {
    const draft = b.submit === true ? "SUBMITTED" : "DRAFT";
    const r = await run(
      "UPDATE seller_applications SET business_name=$3,address=$4,status=$5 WHERE id=$1 AND user_id=$2 AND status='DRAFT' RETURNING id,status",
      [uuid(id), a.id, field(b, "name"), field(b, "address"), draft],
    );
    check(r.rowCount, 404, "DRAFT_REQUIRED");
    return r.rows[0];
  }
  if (path === "applications" && method === "POST")
    return (
      await run(
        "INSERT INTO seller_applications(user_id,business_name,address,status) VALUES($1,$2,$3,$4) RETURNING id,status",
        [
          a.id,
          field(b, "name"),
          field(b, "address"),
          b.draft === true ? "DRAFT" : "SUBMITTED",
        ],
      )
    ).rows[0];
  if (area === "admin") {
    admin(a, id === "moderation");
    if (method === "GET") {
      const lists: Record<string, string> = {
        users: "SELECT id,created_at,phone,display_name,blocked FROM users",
        applications: "SELECT * FROM seller_applications",
        stores: "SELECT * FROM stores",
        moderation:
          "SELECT * FROM products WHERE status IN ('PENDING_REVIEW','APPROVED')",
        categories: "SELECT * FROM categories",
        brands: "SELECT * FROM brands",
        audit: "SELECT * FROM audit_logs",
        settings: "SELECT * FROM system_settings",
        flags: "SELECT * FROM feature_flags",
        dashboard: `SELECT (select count(*) from users) users,(select count(*) from stores where status='ACTIVE') stores,(select count(*) from seller_applications where status='SUBMITTED') applications,(select count(*) from products) products,(select count(*) from products where status='PENDING_REVIEW') pending,(select count(*) from public_products) published,(select count(*) from product_variants v where not exists(select 1 from warehouse_stock i where i.variant_id=v.id and available_qty>0)) sold_out`,
      };
      check(Object.hasOwn(lists, id), 404, "NOT_FOUND");
      if (id === "dashboard") {
        const [snapshot]= (await run(lists[id])).rows;
        return [{...snapshot,analytics:await adminAnalytics(db,params)}];
      }
      let sql = lists[id];
      const values: unknown[] = [];
      const filter = params.get("q")?.trim();
      if (filter) {
        check(filter.length <= 255, 400, "INVALID_QUERY");
        const columns: Record<string, string> = { users: "coalesce(display_name,'')||' '||phone", applications: "business_name", stores: "name", moderation: "name", categories: "name", brands: "name", audit: "action", settings: "name", flags: "name" };
        sql += (sql.includes(" WHERE ") ? " AND " : " WHERE ") + "(" + columns[id] + ") ILIKE $1";
        values.push("%" + filter + "%");
      }
      return paginate(db, sql, values, params);
    }
    check(method === "POST", 405, "METHOD");
    if ((id === "categories" || id === "brands") && !action) {
      const r = await run(
        "INSERT INTO " + id + "(name) VALUES($1) RETURNING id",
        [field(b, "name")],
      );
      await log(id + ".create", r.rows[0].id);
      return r.rows[0];
    }
    if (id === "flags") {
      check(typeof b.enabled === "boolean", 400, "INVALID_FLAG");
      const r = await run(
        "INSERT INTO feature_flags(name,enabled) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET enabled=excluded.enabled RETURNING id",
        [field(b, "name"), b.enabled],
      );
      await log("flag.update", r.rows[0].id);
      return r.rows[0];
    }
    if (id === "settings") {
      const r = await run(
        "INSERT INTO system_settings(name,value) VALUES($1,$2::jsonb) ON CONFLICT(name) DO UPDATE SET value=excluded.value RETURNING id",
        [field(b, "name"), JSON.stringify(b.value ?? null)],
      );
      await log("setting.update", r.rows[0].id);
      return r.rows[0];
    }
    const target = uuid(action);
    if (id === "categories" || id === "brands") {
      if (b.delete === true) {
        check((await run("DELETE FROM " + id + " WHERE id=$1", [target])).rowCount, 404, "NOT_FOUND");
      } else {
        check((await run("UPDATE " + id + " SET name=$2 WHERE id=$1", [target, field(b, "name")])).rowCount, 404, "NOT_FOUND");
      }
      await log(id + (b.delete === true ? ".delete" : ".update"), target);
      return {};
    }
    if (id === "applications") {
      const {
        rows: [app],
      } = await run(
        "SELECT * FROM seller_applications WHERE id=$1 AND status IN ('SUBMITTED','UNDER_REVIEW') FOR UPDATE",
        [target],
      );
      check(app, 409, "APPLICATION_STATE");
      const decision = field(b, "decision");
      check(
        ["APPROVED", "REJECTED", "UNDER_REVIEW"].includes(decision),
        400,
        "DECISION",
      );
      await run(
        "UPDATE seller_applications SET status=$2,reason=$3 WHERE id=$1",
        [target, decision, decision === "REJECTED" ? field(b, "reason") : null],
      );
      if (decision === "APPROVED") {
        const {
          rows: [s],
        } = await run(
          "INSERT INTO stores(application_id,name,status) VALUES($1,$2,'ACTIVE') RETURNING id",
          [target, app.business_name],
        );
        await run("INSERT INTO store_members(store_id,user_id) VALUES($1,$2)", [
          s.id,
          app.user_id,
        ]);
        await run(
          "INSERT INTO store_locations(store_id,address) VALUES($1,$2)",
          [s.id, app.address],
        );
        await run(
          "INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE name='SELLER' ON CONFLICT DO NOTHING",
          [app.user_id],
        );
      }
      await log(decision, target);
      return { status: decision };
    }
    if (id === "moderation") {
      const decision = field(b, "decision");
      check(
        ["APPROVED", "REJECTED", "PUBLISHED"].includes(decision),
        400,
        "DECISION",
      );
      const prev = decision === "PUBLISHED" ? "APPROVED" : "PENDING_REVIEW";
      const result = await run(
        "UPDATE products SET status=$2 WHERE id=$1 AND status=$3",
        [target, decision, prev],
      );
      check(result.rowCount, 409, "PRODUCT_STATE");
      await run(
        "INSERT INTO moderation_logs(product_id,actor_id,decision,reason) VALUES($1,$2,$3,$4)",
        [
          target,
          a.id,
          decision,
          decision === "REJECTED" ? field(b, "reason") : null,
        ],
      );
      await log(decision, target);
      return { status: decision };
    }
    if (id === "stores") {
      check(
        ["ACTIVE", "SUSPENDED", "ARCHIVED"].includes(String(b.status)),
        400,
        "STATUS",
      );
      check(
        (
          await run("UPDATE stores SET status=$2 WHERE id=$1", [
            target,
            b.status,
          ])
        ).rowCount,
        404,
        "NOT_FOUND",
      );
      await log("store.status", target);
      return {};
    }
    if (id === "users") {
      check(
        typeof b.blocked === "boolean" && target !== a.id,
        400,
        "INVALID_BLOCK",
      );
      check(
        (
          await run("UPDATE users SET blocked=$2 WHERE id=$1", [
            target,
            b.blocked,
          ])
        ).rowCount,
        404,
        "NOT_FOUND",
      );
      if (b.blocked)
        await run(
          "UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1",
          [target],
        );
      await log("user.block", target);
      return {};
    }
  }
  if (area === "seller") {
    check(a.roles.includes("SELLER"), 403, "SELLER_REQUIRED");
    if (path === "seller/stores" && method === "GET")
      return (
        await run(
          "SELECT s.* FROM stores s JOIN store_members m ON m.store_id=s.id WHERE m.user_id=$1",
          [a.id],
        )
      ).rows;
    const store = uuid(id);
    check(
      (
        await run(
          "SELECT s.id FROM stores s JOIN store_members m ON m.store_id=s.id WHERE s.id=$1 AND m.user_id=$2 AND s.status='ACTIVE' FOR SHARE OF s,m",
          [store, a.id],
        )
      ).rowCount,
      403,
      "STORE_FORBIDDEN",
    );
    if (method === "GET") {
      const lists: Record<string, string> = {
        products: "SELECT * FROM products WHERE store_id=$1",
        variants: "SELECT v.*,coalesce((SELECT json_agg(i) FROM inventory i WHERE i.variant_id=v.id),'[]') inventory FROM product_variants v WHERE store_id=$1",
        locations: "SELECT * FROM store_locations WHERE store_id=$1",
        inventory: "SELECT * FROM inventory WHERE store_id=$1",
        movements:
          "SELECT m.* FROM inventory_movements m JOIN inventory i ON i.id=m.inventory_id WHERE i.store_id=$1",
        settings: "SELECT * FROM stores WHERE id=$1",
        images: "SELECT pi.*,coalesce((SELECT json_agg(vi.variant_id) FROM variant_images vi JOIN product_variants v ON v.id=vi.variant_id WHERE vi.object_key=pi.object_key AND v.product_id=pi.product_id),'[]') variant_ids FROM product_images pi JOIN products p ON p.id=pi.product_id WHERE p.store_id=$1",
        dashboard:
          "SELECT count(*) products,count(*) filter(where status='PENDING_REVIEW') pending FROM products WHERE store_id=$1",
      };
      check(Object.hasOwn(lists, action), 404, "NOT_FOUND");
      if (["dashboard", "settings"].includes(action)) return (await run(lists[action], [store])).rows;
      const values: unknown[] = [store];
      let sql = lists[action];
      if (params.get("product_id") && ["variants", "images"].includes(action)) {
        values.push(uuid(params.get("product_id")));
        sql += (action === "images" ? " AND pi.product_id=$2" : " AND v.product_id=$2");
      }
      if (action === "inventory" && params.get("low") === "true") sql += " AND available_qty<=3";
      if (params.get("q")?.trim() && ["products", "variants", "movements"].includes(action)) {
        const column = action === "products" ? "name" : action === "variants" ? "v.sku||' '||v.color||' '||v.size" : "m.reason";
        values.push("%" + params.get("q")!.trim().slice(0,255) + "%");
        sql += " AND (" + column + ") ILIKE $" + values.length;
      }
      return paginate(db, sql, values, params);
    }
    check(method === "POST", 405, "METHOD");
    if (action === "settings") return updateStore(db, store, b);
    if (action === "locations") return storeLocation(db, store, b);
    if (action === "artwork") return storeArtwork(db, store, b);
    if (action === "products")
      return (
        await run(
          "INSERT INTO products(store_id,category_id,brand_id,name,description,material) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status",
          [
            store,
            uuid(b.category_id),
            b.brand_id ? uuid(b.brand_id) : null,
            field(b, "name"),
            field(b, "description", 5000),
            b.material ? field(b, "material") : null,
          ],
        )
      ).rows[0];
    if (action === "inventory") {
      const v = uuid(b.variant_id),
        loc = uuid(b.location_id),
        delta = integer(b, "delta", -2147483647);
      check(delta !== 0, 400, "ZERO_DELTA");
      check(
        (
          await run(
            "SELECT 1 FROM product_variants v JOIN store_locations l ON l.store_id=v.store_id WHERE v.id=$1 AND l.id=$2 AND v.store_id=$3",
            [v, loc, store],
          )
        ).rowCount,
        403,
        "STORE_FORBIDDEN",
      );
      await run("SELECT set_config('libos.movement_reason',$1,true)", [
        field(b, "reason"),
      ]);
      await run(
        "INSERT INTO inventory(store_id,variant_id,location_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [store, v, loc],
      );
      return (
        await run(
          "UPDATE inventory SET on_hand_qty=on_hand_qty+$3 WHERE variant_id=$1 AND location_id=$2 RETURNING available_qty",
          [v, loc, delta],
        )
      ).rows[0];
    }
    const product = uuid(b.product_id);
    const {
      rows: [p],
    } = await run(
      "SELECT status FROM products WHERE id=$1 AND store_id=$2 FOR UPDATE",
      [product, store],
    );
    check(p, 403, "STORE_FORBIDDEN");
    if (action === "archive" || action === "submit") {
      if (action === "submit")
        check(
          ["DRAFT", "REJECTED"].includes(p.status) &&
            (
              await run(
                "SELECT 1 FROM product_variants WHERE product_id=$1 AND active LIMIT 1",
                [product],
              )
            ).rowCount,
          409,
          "PRODUCT_STATE",
        );
      await run("UPDATE products SET status=$2 WHERE id=$1", [
        product,
        action === "submit" ? "PENDING_REVIEW" : "ARCHIVED",
      ]);
      return {};
    }
    check(p.status !== "ARCHIVED", 409, "ARCHIVED");
    await run("UPDATE products SET status='DRAFT' WHERE id=$1", [product]);
    if (action === "image-edit" || action === "image-delete") {
      const image = uuid(b.image_id);
      const { rows: [record] } = await run("SELECT object_key FROM product_images WHERE id=$1 AND product_id=$2", [image, product]);
      check(record, 404, "NOT_FOUND");
      if (action === "image-delete") {
        await run("DELETE FROM variant_images vi USING product_variants v WHERE vi.variant_id=v.id AND v.product_id=$1 AND vi.object_key=$2", [product, record.object_key]);
        await run("DELETE FROM product_images WHERE id=$1", [image]);
        await run("UPDATE product_images SET is_primary=true WHERE id=(SELECT id FROM product_images WHERE product_id=$1 ORDER BY is_primary DESC,id LIMIT 1)", [product]);
      } else {
        check(typeof b.primary === "boolean" && typeof b.tryon === "boolean", 400, "INVALID_IMAGE_FLAGS");
        if (b.primary) await run("UPDATE product_images SET is_primary=false WHERE product_id=$1", [product]);
        await run("UPDATE product_images SET is_primary=$2,tryon=$3 WHERE id=$1", [image, b.primary, b.tryon]);
      }
      return {};
    }
    if (action === "size-chart") {
      const size = field(b, "size"),
        cm = b.measurements_cm;
      check(
        cm &&
          typeof cm === "object" &&
          !Array.isArray(cm) &&
          Object.entries(cm).length > 0 &&
          Object.entries(cm).every(
            ([k, v]) =>
              ["chest", "waist", "hip", "length", "sleeve"].includes(k) &&
              typeof v === "number" &&
              v > 0 &&
              v < 400,
          ),
        400,
        "INVALID_MEASUREMENTS",
      );
      const {
        rows: [chart],
      } = await run(
        "INSERT INTO size_charts(product_id,title) VALUES($1,'cm') ON CONFLICT(product_id) DO UPDATE SET title=excluded.title RETURNING id",
        [product],
      );
      await run(
        "INSERT INTO size_chart_rows(chart_id,size,measurements_cm) VALUES($1,$2,$3) ON CONFLICT(chart_id,size) DO UPDATE SET measurements_cm=excluded.measurements_cm",
        [chart.id, size, cm],
      );
      return {};
    }
    if (action === "variant-edit") {
      check(typeof b.active === "boolean", 400, "INVALID_ACTIVE");
      check(
        (
          await run(
            "UPDATE product_variants SET active=$3,sku=$4,color=$5,size=$6,price=$7,sale_price=$8 WHERE id=$1 AND product_id=$2",
            [
              uuid(b.variant_id),
              product,
              b.active,
              field(b, "sku"),
              field(b, "color"),
              field(b, "size"),
              integer(b, "price"),
              b.sale_price == null ? null : integer(b, "sale_price"),
            ],
          )
        ).rowCount,
        404,
        "NOT_FOUND",
      );
      return {};
    }
    if (action === "images") {
      const variant = b.variant_id ? uuid(b.variant_id) : null;
      if (variant)
        check(
          (
            await run(
              "SELECT 1 FROM product_variants WHERE id=$1 AND product_id=$2",
              [variant, product],
            )
          ).rowCount,
          403,
          "STORE_FORBIDDEN",
        );
      const key = await productImage(b);
      if (variant)
        await run(
          "INSERT INTO variant_images(variant_id,object_key) VALUES($1,$2)",
          [variant, key],
        );
      if (b.primary === true)
        await run(
          "UPDATE product_images SET is_primary=false WHERE product_id=$1",
          [product],
        );
      await run(
        "INSERT INTO product_images(product_id,object_key,is_primary,tryon,visual_features) VALUES($1,$2,$3,$4,$5)",
        [product, key, b.primary === true, b.tryon === true,await imageFeatures(await getImage(key))],
      );
      return { key };
    }
    if (action === "edit")
      return (
        await run(
          "UPDATE products SET name=$2,description=$3,category_id=$4 WHERE id=$1 RETURNING id",
          [
            product,
            field(b, "name"),
            field(b, "description", 5000),
            uuid(b.category_id),
          ],
        )
      ).rows[0];
    if (action === "variants")
      return (
        await run(
          "INSERT INTO product_variants(store_id,product_id,sku,color,size,price,sale_price) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
          [
            store,
            product,
            field(b, "sku"),
            field(b, "color"),
            field(b, "size"),
            integer(b, "price"),
            b.sale_price == null ? null : integer(b, "sale_price"),
          ],
        )
      ).rows[0];
  }
  if (area === "favorites") {
    if (method === "GET")
      return (
        await run(
          "SELECT p.* FROM favorites f JOIN public_products p ON p.id=f.product_id WHERE f.user_id=$1",
          [a.id],
        )
      ).rows;
    const product = uuid(id);
    if (method === "PUT") {
      check(
        (await run("SELECT 1 FROM public_products WHERE id=$1", [product]))
          .rowCount,
        404,
        "NOT_FOUND",
      );
      await run(
        "INSERT INTO favorites(user_id,product_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [a.id, product],
      );
      return {};
    }
    if (method === "DELETE") {
      await run("DELETE FROM favorites WHERE user_id=$1 AND product_id=$2", [
        a.id,
        product,
      ]);
      return {};
    }
  }
  if (area === "cart") {
    const {
      rows: [cart],
    } = await run(
      "INSERT INTO carts(user_id) VALUES($1) ON CONFLICT(user_id) DO UPDATE SET user_id=excluded.user_id RETURNING id",
      [a.id],
    );
    if (method === "GET") {
      const lines = (
        await run(
          `SELECT ci.variant_id,ci.quantity,p.id product_id,${variantPhoto("ci.variant_id")} image,p.name,p.store_id,s.name store,v.color,v.size,coalesce(v.sale_price,v.price) price,ci.seen_price<>coalesce(v.sale_price,v.price) price_changed, v.active AND pub.id IS NOT NULL AND ci.quantity<=coalesce((select available_qty from warehouse_stock where variant_id=v.id),0) available FROM cart_items ci JOIN product_variants v ON v.id=ci.variant_id JOIN products p ON p.id=v.product_id JOIN stores s ON s.id=p.store_id LEFT JOIN public_products pub ON pub.id=p.id WHERE ci.cart_id=$1 ORDER BY p.store_id,ci.id`,
          [cart.id],
        )
      ).rows;
      return {
        stores: Object.groupBy(lines, (line) => line.store_id),
        total: lines
          .reduce((n, l) => n + BigInt(l.price) * BigInt(l.quantity), 0n)
          .toString(),
        currency: "UZS",
      };
    }
    const v = uuid(id);
    if (method === "DELETE") {
      await run("DELETE FROM cart_items WHERE cart_id=$1 AND variant_id=$2", [
        cart.id,
        v,
      ]);
      return {};
    }
    if (method === "PUT") {
      const qty = integer(b, "quantity", 1);
      const r = await run(
        `INSERT INTO cart_items(cart_id,variant_id,quantity,seen_price) SELECT $1,v.id,$3::integer,coalesce(v.sale_price,v.price) FROM product_variants v JOIN public_products p ON p.id=v.product_id WHERE v.id=$2 AND v.active AND $3::integer<=coalesce((select available_qty from warehouse_stock where variant_id=v.id),0) ON CONFLICT(cart_id,variant_id) DO UPDATE SET quantity=excluded.quantity,seen_price=excluded.seen_price`,
        [cart.id, v, qty],
      );
      check(r.rowCount, 409, "UNAVAILABLE");
      return {};
    }
  }
  throw new ApiError(404, "NOT_FOUND");
}
