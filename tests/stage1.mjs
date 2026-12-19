import assert from "node:assert/strict";
import { randomBytes, createHmac, randomUUID } from "node:crypto";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Embedded from "../scripts/cluster.mjs";
import pg from "pg";
import { migrate } from "../database/migrate.mjs";
import { seed } from "../database/seed.mjs";
const pass = randomBytes(24).toString("hex"),
  port = Number(process.env.TEST_PG_PORT || 15469);
const root = await mkdtemp(join(tmpdir(), "libos-test-"));
const testServer = process.env.TEST_POSTGRES_URL;
const cluster = testServer ? null : new Embedded({
  databaseDir: root,
  user: "libos",
  password: pass,
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-h", "127.0.0.1"],
  onLog: () => {},
  onError: () => {},
});
const databaseName = `libos_test_${randomUUID().replaceAll("-", "")}`;
let db, server, base, pool, deliveryFixture, maintenance;
let createdDatabase = false;
const checked = [];
let token = "";
async function request(path, method = "GET", body, expected = 200) {
  const r = await fetch(base + "/api/v1/" + path, {
    method,
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await r.json();
  assert.equal(r.status, expected, path + " " + JSON.stringify(json.error));
  return json.data;
}
async function login(phone) {
  const otp = await request("auth/otp", "POST", { phone });
  return request("auth/verify", "POST", { phone, code: otp.development_code });
}
const ok = (id) => {
  checked.push(id);
  console.log("PASS " + id);
};
try {
  if (testServer) {
    const databaseUrl = new URL(testServer);
    if (databaseUrl.pathname !== "/postgres" || databaseUrl.search || databaseUrl.hash)
      throw new Error("TEST_POSTGRES_URL must point to the postgres maintenance database without URL options");
    maintenance = new pg.Client({ connectionString: testServer });
    await maintenance.connect();
    await maintenance.query(`CREATE DATABASE ${databaseName}`);
    createdDatabase = true;
    databaseUrl.pathname = `/${databaseName}`;
    process.env.DATABASE_URL = databaseUrl.href;
  } else {
    await cluster.initialise();
    await cluster.start();
    await cluster.createDatabase(databaseName);
    process.env.DATABASE_URL =
      `postgresql://libos:${pass}@127.0.0.1:${port}/${databaseName}`;
  }
  Object.assign(process.env, {
    MEDIA_ROOT: join(root, "test-media"),
    NODE_ENV: "test",
    MEDIA_DRIVER: "local",
    OTP_PROVIDER: "development",
    AUTH_SECRET: randomBytes(48).toString("hex"),
  });
  const { routingFixture } = await import("./commerce.mjs");
  deliveryFixture=await routingFixture();
  db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const { rows: [version] } = await db.query("SHOW server_version");
  console.log(`PostgreSQL ${version.server_version}`);
  await migrate(db);
  await migrate(db);
  ok("S1-T24");
  const { people, stores, variants, categories } = await seed(db);
  const key = randomBytes(20);
  process.env.ADMIN_TOTP_KEYS = JSON.stringify({
    [people[0].id]: key.toString("hex"),
  });
  ({ server, pool } = await import(
    process.env.TEST_BUILD === "1"
      ? "../build/apps/api/server.js"
      : "../apps/api/server.ts"
  ));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  process.env.PUBLIC_ORIGIN = base;
  await request("profile", "GET", undefined, 401);
  ok("S1-T21");
  const customer = await login("+998000000000");
  token = customer.access_token;
  ok("S1-T01");
  assert.equal((await request("profile")).phone, "+998000000000");
  ok("S1-T02");
  token = (
    await request("auth/refresh", "POST", {
      refresh_token: customer.refresh_token,
    })
  ).access_token;
  const active = token,
    replayUser = await login("+998000000001");
  const rotated = await request("auth/refresh", "POST", {
    refresh_token: replayUser.refresh_token,
  });
  await request(
    "auth/refresh",
    "POST",
    { refresh_token: replayUser.refresh_token },
    401,
  );
  token = rotated.access_token;
  await request("profile", "GET", undefined, 401);
  await request(
    "auth/refresh",
    "POST",
    { refresh_token: rotated.refresh_token },
    401,
  );
  token = active;
  ok("S1-T03");
  await request("admin/dashboard", "GET", undefined, 403);
  ok("S1-T04");
  const app = await request("applications", "POST", {
    name: "Sinov atelyesi",
    address: "Andijon",
  });
  assert.equal(app.status, "SUBMITTED");
  ok("S1-T06");
  const buyer = token;
  token = (await login(people[0].phone)).access_token;
  await request("admin/dashboard", "GET", undefined, 403);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(buf).digest();
  const code = String(
    (h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000,
  ).padStart(6, "0");
  await request("auth/mfa", "POST", { code });
  await request("admin/dashboard");
  ok("S1-T26");
  const adm = token;
  await request("admin/applications/" + app.id, "POST", {
    decision: "APPROVED",
  });
  ok("S1-T07");
  token = buyer;
  const [s] = await request("seller/stores");
  assert.equal(s.name, "Sinov atelyesi");
  ok("S1-T08");
  const settings = {
    name: "Sinov atelyesi",
    region: "Andijon",
    phone: "+998000123456",
    description: "Paxta kiyimlari",
    hours: JSON.stringify([{ day: 1, open: "09:00", close: "18:00" }]),
  };
  await request("seller/" + s.id + "/settings", "POST", settings);
  const locations = await request("seller/" + s.id + "/locations");
  await request("seller/" + s.id + "/locations", "POST", {
    location_id: locations[0].id,
    address: "Andijon markazi",
    latitude: 40.78,
    longitude: 72.34,
  });
  await request(
    "seller/" + s.id + "/locations",
    "POST",
    {
      location_id: (
        await db.query("SELECT id FROM store_locations WHERE store_id=$1", [
          stores[0].id,
        ])
      ).rows[0].id,
      address: "Begona",
    },
    403,
  );
  await request(
    "seller/" + s.id + "/settings",
    "POST",
    { ...settings, hours: "invalid" },
    400,
  );

  const route = "seller/" + s.id + "/";
  const p = await request(route + "products", "POST", {
    category_id: categories[0],
    name: "O‘rik polo",
    description: "Paxta mato",
  });
  ok("S1-T09");
  await request(
    route + "images",
    "POST",
    {
      product_id: p.id,
      mime: "image/jpeg",
      image: Buffer.from("invalid").toString("base64"),
    },
    415,
  );
  const fixture = await readFile(
    new URL("../dist/images/tee.jpg", import.meta.url),
  );
  await request(route + "images", "POST", {
    product_id: p.id,
    mime: "image/jpeg",
    image: fixture.toString("base64"),
    primary: true,
  });
  const artwork = await request(route + "artwork", "POST", {
    kind: "logo",
    mime: "image/jpeg",
    image: fixture.toString("base64"),
  });
  const publicStore = await request("stores/" + s.id);
  assert.equal(publicStore.logo_key, artwork.key);
  assert.equal(publicStore.hours[0].open, "09:00");
  assert.equal(publicStore.addresses[0], "Andijon markazi");
  assert.equal(
    (await fetch(base + "/api/v1/media/" + artwork.key)).status,
    200,
  );
  ok("S1-T22");
  const variant = {
    product_id: p.id,
    sku: "P-M",
    size: "M",
    color: "Oq",
    price: 120000,
  };
  const v = await request(route + "variants", "POST", variant);
  ok("S1-T10");
  await request(route + "variants", "POST", { ...variant, size: "L" }, 409);
  ok("S1-T11");
  const [loc] = await request(route + "locations");
  const adj = {
    variant_id: v.id,
    location_id: loc.id,
    delta: 5,
    reason: "Kirim",
  };
  assert.equal(
    (await request(route + "inventory", "POST", adj)).available_qty,
    5,
  );
  assert.ok(
    (await request(route + "movements")).some((x) => x.on_hand_delta === 5),
  );
  ok("S1-T12");
  await request(route + "inventory", "POST", { ...adj, delta: -6 }, 409);
  await assert.rejects(
    db.query(
      "UPDATE inventory SET reserved_qty=on_hand_qty+1 WHERE variant_id=$1",
      [v.id],
    ),
    (e) => e.code === "23514",
  );
  const competing = await Promise.all(
    Array.from({ length: 2 }, () =>
      fetch(base + "/api/v1/" + route + "inventory", {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
          "idempotency-key": randomUUID(),
        },
        body: JSON.stringify({ ...adj, delta: -4 }),
      }),
    ),
  );
  assert.deepEqual(competing.map((r) => r.status).sort(), [200, 409]);
  await request(route + "inventory", "POST", { ...adj, delta: 4 });
  token=adm;
  await request("admin/warehouse/receive","POST",{variant_id:v.id,location_id:loc.id,quantity:3,reason:"Sinov: markaziy omborga qabul"});
  token=buyer;
  ok("S1-T13");
  await request("seller/" + stores[0].id + "/products", "GET", undefined, 403);
  for (const action of [
    "archive",
    "edit",
    "submit",
    "variants",
    "size-chart",
    "images",
    "variant-edit",
  ])
    await request(
      route + action,
      "POST",
      { product_id: variants[0].product },
      403,
    );
  for (const action of [
    "inventory",
    "products",
    "locations",
    "movements",
    "dashboard",
    "orders",
    "warehouse",
    "variants",
  ])
    await request(
      "seller/" + stores[0].id + "/" + action,
      "GET",
      undefined,
      403,
    );
  for (const action of [
    "products",
    "settings",
    "artwork",
    "locations",
    "inventory",
    "images",
    "submit",
    "edit",
    "archive",
    "variant-edit",
    "variants",
    "size-chart",
  ])
    await request("seller/" + stores[0].id + "/" + action, "POST", {}, 403);
  await request(
    route + "inventory",
    "POST",
    { ...adj, variant_id: variants[0].id },
    403,
  );
  ok("S1-T05");
  await request("products/" + p.id, "GET", undefined, 404);
  await request(route + "submit", "POST", { product_id: p.id });
  token = adm;
  for (const decision of ["APPROVED", "PUBLISHED"])
    await request("admin/moderation/" + p.id, "POST", { decision });
  ok("S1-T14");
  token = buyer;
  assert.equal(
    (await request("catalog?q=orik&size=M&min=120000&available=true")).length,
    1,
  );
  ok("S1-T16");
  assert.equal((await request("catalog?q=orik&size=L")).length, 0);
  ok("S1-T15");
  await request("favorites/" + p.id, "PUT", {});
  assert.equal((await request("favorites"))[0].id, p.id);
  ok("S1-T17");
  await request("cart/" + v.id, "PUT", { quantity: 2 });
  ok("S1-T18");
  const other = variants[4];
  await request("cart/" + other.id, "PUT", { quantity: 1 });
  const cart = await request("cart");
  assert.equal(Object.keys(cart.stores).length, 2);
  ok("S1-T19");
  assert.equal(Number(cart.total), 240000 + other.price);
  await db.query("UPDATE product_variants SET price=130000 WHERE id=$1", [
    v.id,
  ]);
  const repriced = await request("cart");
  assert.equal(Number(repriced.total), 260000 + other.price);
  assert.equal(repriced.stores[s.id][0].price_changed, true);
  const balance = await db.query(
    "SELECT reserved_qty FROM inventory WHERE variant_id=$1",
    [v.id],
  );
  assert.equal(balance.rows[0].reserved_qty, 0);
  ok("S1-T20");
  token = adm;
  await request("admin/stores/" + s.id, "POST", { status: "SUSPENDED" });
  await request("products/" + p.id, "GET", undefined, 404);
  ok("S1-T27");
  await request("admin/stores/" + s.id, "POST", { status: "ACTIVE" });
  token = buyer;
  await request(route + "archive", "POST", { product_id: p.id });
  await request("products/" + p.id, "GET", undefined, 404);
  ok("S1-T28");
  const { completion } = await import("./stage1-completion.mjs");
  await completion({base, db, seller:buyer, admin:adm, store:s.id, product:p.id, variant:v.id, location:loc.id, fixture});
  const { commerceScenarios }=await import("./commerce.mjs");
  await commerceScenarios({base,db,admin:adm,people,stores,variants});
  for (const endpoint of ["health", "catalog?q=andijon"]) {
    const samples = [];
    for (let n = 0; n < 8; n++)
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          const t = performance.now();
          await request(endpoint);
          samples.push(performance.now() - t);
        }),
      );
    samples.sort((a, b) => a - b);
    console.log(
      "P95 " +
        endpoint +
        " " +
        samples[Math.ceil(samples.length * 0.95) - 1].toFixed(2) +
        "ms; 32 requests, concurrency 4; 101 products, 301 variants",
    );
  }
  if (process.env.TEST_BROWSER === "1") {
    const { mobile } = await import("./mobile.mjs");
    await mobile(base, { seller: buyer, admin: adm });
    ok("S1-T23");
  }
  const {demoScenarios}=await import("./demo-login.mjs");
  await demoScenarios({base,db,browserEnabled:process.env.TEST_BROWSER==="1"});
  console.log("Passed " + checked.length + " scenarios.");
} finally {
  if (server) await new Promise((r) => server.close(r));
  if (pool) await pool.end();
  if (db) await db.end();
  if (deliveryFixture) await deliveryFixture.close();
  try {
    if (createdDatabase) await maintenance.query(`DROP DATABASE ${databaseName}`);
  } finally {
    if (maintenance) await maintenance.end();
    if (cluster) await cluster.stop();
  }
}
