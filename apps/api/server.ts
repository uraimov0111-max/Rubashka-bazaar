import {dirname,join} from "node:path";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import pg from "pg";
import {
  actor,
  authenticate,
  ApiError,
  check,
  uuid,
  type Body,
} from "./core.ts";
import { marketplace } from "./marketplace.ts";
import { assistantConfig, assistantReply, reserveAssistant, sellerSales } from "./shop-services.ts";
import { getImage, withMediaTracking, rollbackMedia } from "./media.ts";
import { catalog } from "./catalog.ts";
import { visualSearch } from "./visual-search.ts";
import { offlineDemoEnabled } from "./delivery.ts";
import { demoSettlements } from "./demo-settlements.ts";
import { Page } from "./pagination.ts";
import { idempotent } from "./idempotency.ts";
import { sharedRateLimit } from "./rate-limit.ts";
import { startOrderExpiry } from "./commerce.ts";
import { demoAuthEnabled } from "./demo-mode.ts";
import { demoLogin } from "./demo-login.ts";
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 12,
  connectionTimeoutMillis: 5000,
});
check(process.env.DATABASE_URL, 500, "DATABASE_URL_REQUIRED");
const limits = new Map<string, number>();
const require=createRequire(import.meta.url);
const visionModels:Record<string,URL>={
  "/vision/pose_landmarker_lite.task":new URL("../web/pose_landmarker_lite.task",import.meta.url),
  "/vision/selfie_multiclass.tflite":new URL("../web/selfie_multiclass.tflite",import.meta.url),
};
const visionRoot=dirname(require.resolve("@mediapipe/tasks-vision"));
const visionAssets:Record<string,string>={
  "/vision/vision_bundle.mjs":"vision_bundle.mjs",
  "/vision/vision_wasm_internal.js":"wasm/vision_wasm_internal.js",
  "/vision/vision_wasm_internal.wasm":"wasm/vision_wasm_internal.wasm",
  "/vision/vision_wasm_nosimd_internal.js":"wasm/vision_wasm_nosimd_internal.js",
  "/vision/vision_wasm_nosimd_internal.wasm":"wasm/vision_wasm_nosimd_internal.wasm",
};
const mapAssets:Record<string,[string,string]>={
  "/vendor/leaflet.js":["leaflet/dist/leaflet.js","text/javascript"],
  "/vendor/leaflet.css":["leaflet/dist/leaflet.css","text/css"],
  "/vendor/images/marker-icon.png":["leaflet/dist/images/marker-icon.png","image/png"],
  "/vendor/images/marker-icon-2x.png":["leaflet/dist/images/marker-icon-2x.png","image/png"],
  "/vendor/images/marker-shadow.png":["leaflet/dist/images/marker-shadow.png","image/png"],
  "/vendor/images/layers.png":["leaflet/dist/images/layers.png","image/png"],
  "/vendor/images/layers-2x.png":["leaflet/dist/images/layers-2x.png","image/png"],
};
setInterval(() => limits.clear(), 60000).unref();
const assets: Record<string, [string, string]> = {
  "/": ["index.html", "text/html"],
  "/seller": ["index.html", "text/html"],
  "/admin": ["index.html", "text/html"],
  "/courier": ["index.html", "text/html"],
  "/i18n.js": ["i18n.js", "text/javascript"],
  "/dashboard.js": ["dashboard.js", "text/javascript"],
  "/storefront.js": ["storefront.js", "text/javascript"],
  "/detail.js": ["detail.js", "text/javascript"],
  "/detail.css": ["detail.css", "text/css"],
  "/purchase.css": ["purchase.css", "text/css"],
  "/studio.css": ["studio.css", "text/css"],
  "/cabinets.css": ["cabinets.css", "text/css"],
  "/images/hero.webp": ["images/hero.webp", "image/webp"],
  "/manrope.woff2": ["manrope.woff2", "font/woff2"],
  "/night.css": ["night.css", "text/css"],
  "/admin-records.css": ["admin-records.css", "text/css"],
  "/seller-records.css": ["seller-records.css", "text/css"],
  "/preferences.js": ["preferences.js", "text/javascript"],
  "/seller-copy.js": ["seller-copy.js", "text/javascript"],
  "/status-copy.js": ["status-copy.js", "text/javascript"],
  "/service-copy.js": ["service-copy.js", "text/javascript"],
  "/translations.js": ["translations.js", "text/javascript"],
  "/workspace.js": ["workspace.js", "text/javascript"],
  "/symbols.js": ["symbols.js", "text/javascript"],
  "/images/mark.webp": ["images/mark.webp", "image/webp"],
  "/images/winter.webp": ["images/winter.webp", "image/webp"],
  "/analytics.css": ["analytics.css", "text/css"],
  "/analytics.js": ["analytics.js", "text/javascript"],
  "/app.js": ["app.js", "text/javascript"],
  "/api.js": ["api.js", "text/javascript"],
  "/orders.js": ["orders.js", "text/javascript"],
  "/assistant.js": ["assistant.js", "text/javascript"],
  "/pose.js":["pose.js","text/javascript"],
  "/fitting.js": ["fitting.js", "text/javascript"],
  "/fitting.css": ["fitting.css", "text/css"],
  "/map.js": ["map.js", "text/javascript"],
  "/docs": ["docs.html", "text/html"],
  "/docs.js": ["docs.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
};
export const server = http.createServer(async (req, res) => withMediaTracking(async () => {
  const rid = randomUUID(),
    method = req.method || "GET";
  res.setHeader("x-request-id", rid);
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("cache-control", "no-store");
  res.setHeader(
    "content-security-policy",
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob: https://tile.openstreetmap.org; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(body));
  };
  try {
    check(
      typeof req.url === "string" &&
        req.url.startsWith("/") &&
        !req.url.startsWith("//"),
      400,
      "INVALID_URL",
    );
    const url = new URL(req.url, "http://localhost");
    if(method==="GET" && (Object.hasOwn(visionAssets,url.pathname)||Object.hasOwn(visionModels,url.pathname))){
      const model=Object.hasOwn(visionModels,url.pathname);
      const file=model?visionModels[url.pathname]:join(visionRoot,visionAssets[url.pathname]);
      const bytes=await readFile(file);
      res.writeHead(200,{
        "content-type":model?"application/octet-stream":url.pathname.endsWith(".wasm")?"application/wasm":"text/javascript",
        "cache-control":"public,max-age=86400"
      });
      res.end(bytes);return;
    }
    if(method==="GET"&&Object.hasOwn(mapAssets,url.pathname)){
      const [file,type]=mapAssets[url.pathname];
      const bytes=await readFile(require.resolve(file));
      res.writeHead(200,{"content-type":type,"cache-control":"public,max-age=86400"});res.end(bytes);return;
    }
    if (method === "GET" && url.pathname === "/api/v1/openapi.json") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        await readFile(new URL("../../docs/api/openapi.json", import.meta.url)),
      );
      return;
    }
    if (method === "GET" && Object.hasOwn(assets, url.pathname)) {
      const [name, type] = assets[url.pathname];
      const file = await readFile(new URL("../web/" + name, import.meta.url));
      res.writeHead(200, { "content-type": type + "; charset=utf-8" });
      res.end(file);
      return;
    }
    check(url.pathname.startsWith("/api/v1/"), 404, "NOT_FOUND");
    const path = url.pathname.slice(8);
    const ip = req.socket.remoteAddress || "",
      count = (limits.get(ip) || 0) + 1;
    limits.set(ip, count);
    check(count <= (process.env.NODE_ENV === "test" ? 2000 : 600), 429, "RATE_LIMIT");
    if (req.headers.origin) {
      const origin = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || "http://127.0.0.1:4180";
      const localAlias = process.env.NODE_ENV === "development"
        && process.env.BIND_HOST === "127.0.0.1"
        && origin === "http://127.0.0.1:4180"
        && req.headers.host === "localhost:4180"
        && req.headers.origin === "http://localhost:4180";
      check(req.headers.origin === origin || localAlias, 403, "ORIGIN");
    }
    let body: Body = {};
    if (["POST", "PATCH", "PUT"].includes(method)) {
      check(
        req.headers["content-type"]?.split(";")[0] === "application/json",
        415,
        "JSON_REQUIRED",
      );
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        check(
          bytes <=
            (/^seller\/[0-9a-f-]+\/(images|artwork)$/.test(path)
              ? 7100000
              : 65536),
          413,
          "BODY_LIMIT",
        );
        chunks.push(Buffer.from(chunk));
      }
      try {
        body = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        throw new ApiError(400, "INVALID_JSON");
      }
      check(
        body && typeof body === "object" && !Array.isArray(body),
        400,
        "INVALID_JSON",
      );
    }
    let assistantPrompt: string | undefined;
    const db = await pool.connect();
    try {
      if (process.env.NODE_ENV === "production" && path !== "health") await sharedRateLimit(db, ip);
      await db.query("BEGIN");
      let data: unknown,
        meta: unknown = {};
      if (method === "GET" && path === "auth/config") {
        data={mode:demoAuthEnabled()?"demo":"otp",offline:offlineDemoEnabled()};
      } else if (method === "GET" && path === "health") {
        await db.query("SELECT 1");
        data = { ready: true };
      } else if (method === "GET" && path.startsWith("media/")) {
        const key = path.slice(6);
        const original = key.replace("-thumb.webp", ".webp");
        const publicImage = (
            await db.query(
              "SELECT 1 FROM product_images i JOIN public_products p ON p.id=i.product_id WHERE i.object_key=$1 UNION ALL SELECT 1 FROM stores WHERE status='ACTIVE' AND (logo_key=$1 OR banner_key=$1)",
              [original],
            )
          ).rowCount;
        if (!publicImage) {
          const a = await actor(db, req.headers.authorization);
          check((await db.query("SELECT 1 FROM product_images pi JOIN products p ON p.id=pi.product_id JOIN store_members m ON m.store_id=p.store_id JOIN stores s ON s.id=p.store_id WHERE pi.object_key=$1 AND m.user_id=$2 AND s.status='ACTIVE'", [original, a.id])).rowCount, 404, "MISSING_IMAGE");
        }
        const bytes = await getImage(key);
        await db.query("COMMIT");
        res.writeHead(200, { "content-type": "image/webp" });
        res.end(bytes);
        return;
      } else if (method === "GET" && path === "catalog") {
        ({ data, meta } = await catalog(db, url.searchParams));
      } else if (
        method === "GET" &&
        ["categories", "brands", "stores"].includes(path)
      ) {
        const table =
          path === "stores"
            ? "(SELECT id,name FROM stores WHERE status='ACTIVE') s"
            : path;
        data = (
          await db.query(
            "SELECT id,name FROM " + table + " ORDER BY name LIMIT 500",
          )
        ).rows;
      } else if (method === "GET" && path.startsWith("stores/")) {
        const result = await db.query(
          "SELECT s.id,s.name,s.region,s.phone,s.description,s.hours,s.logo_key,s.banner_key,coalesce((select json_agg(address) from store_locations where store_id=s.id),'[]') addresses FROM stores s WHERE s.status='ACTIVE' AND s.id=$1",
          [uuid(path.slice(7))],
        );
        check(result.rowCount, 404, "NOT_FOUND");
        data = result.rows[0];
      } else if (method === "GET" && path.startsWith("products/")) {
        const id = uuid(path.slice(9));
        const p = await db.query(
          "SELECT p.*,s.name store FROM public_products p JOIN stores s ON s.id=p.store_id WHERE p.id=$1",
          [id],
        );
        check(p.rowCount, 404, "NOT_FOUND");
        data = {
          ...p.rows[0],
          size_chart: (
            await db.query(
              "SELECT r.size,r.measurements_cm FROM size_chart_rows r JOIN size_charts c ON c.id=r.chart_id WHERE c.product_id=$1",
              [id],
            )
          ).rows,
          images: (
            await db.query(
              "SELECT pi.object_key,pi.tryon,coalesce((SELECT json_agg(vi.variant_id) FROM variant_images vi JOIN product_variants v ON v.id=vi.variant_id WHERE vi.object_key=pi.object_key AND v.product_id=pi.product_id),'[]') variant_ids FROM product_images pi WHERE product_id=$1 ORDER BY is_primary DESC,id",
              [id],
            )
          ).rows,
          variants: (
            await db.query(
              "SELECT v.*,coalesce(i.available_qty,0) available_qty FROM product_variants v LEFT JOIN warehouse_stock i ON i.variant_id=v.id WHERE product_id=$1 AND active ORDER BY color,size",
              [id],
            )
          ).rows,
        };
      } else if (
        method === "POST" &&
        ["auth/otp", "auth/verify", "auth/refresh", "auth/login"].includes(path)
      ) {
        const result = path==="auth/login"?await demoLogin(db,body):await authenticate(db, path, body);
        if ("invalidOtp" in result || "refreshReplay" in result || "invalidLogin" in result) {
          await db.query("COMMIT");
          throw new ApiError(
            401,
            "invalidLogin" in result ? "LOGIN_INVALID" : "invalidOtp" in result ? "OTP_INVALID" : "REFRESH_REPLAY",
          );
        }
        data = result;
      } else {
        const a = await actor(db, req.headers.authorization);
        const run = async () => {
          if(/^admin\/settlements(?:\/[0-9a-f-]+\/record)?$/.test(path))
            return demoSettlements(db,a,method,path,body,url.searchParams);
          if(path==="catalog/visual" && method==="POST")return visualSearch(db,body);
          const sales = path.match(/^seller\/([0-9a-f-]+)\/(settlements(?:\/summary)?|reports)$/);
          if (sales && method === "GET") return sellerSales(db,a,sales[1],sales[2],url.searchParams);
          if (path === "assistant" && method === "GET") return assistantConfig();
          if (path === "assistant" && method === "POST") {
            assistantPrompt = await reserveAssistant(db,a.id,body);
            return;
          }
          return marketplace(db, a, method, path, body, rid, url.searchParams);
        };
        data = method === "POST" && (/^seller\/[0-9a-f-]+\/inventory$/.test(path) || ["checkout","admin/warehouse/receive"].includes(path))
          ? await idempotent(db, a.id, req.headers["idempotency-key"], method + " " + path, body, run)
          : await run();
        if (data instanceof Page) { meta = data.meta; data = data.data; }
        if(["POST","PATCH","PUT","DELETE"].includes(method)){
          const action=method+" "+path.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi,":id");
          await db.query("INSERT INTO audit_logs(actor_id,action,request_id) VALUES($1,$2,$3)",[a.id,action,rid]);
        }
      }
      await db.query("COMMIT");
      if (!assistantPrompt) reply(200, { success: true, data, meta });
    } catch (e) {
      await db.query("ROLLBACK");
      await rollbackMedia();
      throw e;
    } finally {
      db.release();
    }
    if (assistantPrompt) reply(200, { success:true, data:await assistantReply(assistantPrompt), meta:{} });
  } catch (e) {
    const constraint =
      e instanceof pg.DatabaseError &&
      ["23505", "23503", "23514", "22003"].includes(e.code || "");
    const status = e instanceof ApiError ? e.status : constraint ? 409 : 500;
    reply(status, {
      success: false,
      error: {
        code:
          e instanceof ApiError
            ? e.message
            : constraint
              ? "CONSTRAINT"
              : "INTERNAL",
        message: http.STATUS_CODES[status],
        request_id: rid,
      },
    });
  }
  console.info(
    JSON.stringify({ request_id: rid, method, status: res.statusCode }),
  );
}));
server.requestTimeout = 15000;
let stopExpiry: (()=>void)|undefined;
server.on("listening",()=>{ stopExpiry=startOrderExpiry(pool); });
server.on("close",()=>{stopExpiry?.();});
if (import.meta.main)
  server.listen(
    Number(process.env.PORT || 4180),
    process.env.BIND_HOST || "127.0.0.1",
  );
