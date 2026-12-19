import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { migrate } from "../database/migrate.mjs";
import { seed } from "../database/seed.mjs";
import { provisionDemoAccounts } from "./demo-accounts.mjs";

try { process.loadEnvFile(".local/ai.env"); } catch(error) { if(error.code!=="ENOENT")throw error; }
try { process.loadEnvFile(".local/dev.env"); } catch(error) { if(error.code!=="ENOENT")throw error; }
if (process.env.NODE_ENV === "production")
  throw Error("Development launcher only");
await mkdir(".local", { recursive: true });
const localUrl="http://127.0.0.1:4180";
const running=await fetch(localUrl+"/api/v1/health",{signal:AbortSignal.timeout(2000)})
  .then(response=>response.json()).catch(()=>null);
if(running?.data?.ready) {
  console.log("RUBASHKA allaqachon ishlayapti: "+localUrl);
  process.exit(0);
}
let settings;
try {
  settings = JSON.parse(await readFile(".local/dev.json", "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  settings = {
    password: randomBytes(32).toString("hex"),
    secret: randomBytes(32).toString("hex"),
    mfaKey: randomBytes(20).toString("hex"),
  };
  await writeFile(".local/dev.json", JSON.stringify(settings), {
    flag: "wx",
    mode: 0o600,
  });
}
const {default:Embedded}=await import("./cluster.mjs");
const port = 15468,
  cluster = new Embedded({
    databaseDir: ".local/postgres",
    user: "libos",
    password: settings.password,
    port,
    initdbFlags: ["--locale=C", "--encoding=UTF8"],
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
  });
let initialized = true;
try {
  await access(".local/postgres/PG_VERSION");
} catch {
  initialized = false;
}
if (!initialized) await cluster.initialise();
await cluster.start();
let api;
try {
  const master = cluster.getPgClient();
  await master.connect();
  const exists = await master.query(
    "SELECT 1 FROM pg_database WHERE datname='libos_dev'",
  );
  await master.end();
  if (!exists.rowCount) await cluster.createDatabase("libos_dev");
  Object.assign(process.env, {
    NODE_ENV: "development", MEDIA_DRIVER:"local",
    BIND_HOST: "127.0.0.1",
    PORT: "4180",
    PUBLIC_ORIGIN: "http://127.0.0.1:4180",
    OTP_PROVIDER: "development",
    DEMO_AUTH_ENABLED: "true",
    LIBOS_OFFLINE_DEMO: process.env.LIBOS_OFFLINE_DEMO ?? "true",
    AUTH_SECRET: settings.secret,
    DATABASE_URL:
      "postgresql://libos:" +
      settings.password +
      "@127.0.0.1:" +
      port +
      "/libos_dev",
  });
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await migrate(db);
    if (!(await db.query("SELECT 1 FROM users LIMIT 1")).rowCount)
      await seed(db);
    await provisionDemoAccounts(db);
    if(process.env.LIBOS_OFFLINE_DEMO==="true") {
      // Early demo seeds predate warehouse_stock. Fill only missing fixtures once.
      await db.query(`INSERT INTO warehouse_stock(store_id,variant_id,on_hand_qty)
        SELECT v.store_id,v.id,(product_number+variant_number)%12
        FROM generate_series(0,99) AS product_number
        CROSS JOIN generate_series(0,2) AS variant_number
        JOIN product_variants v ON v.sku='TEST-'||product_number||'-'||variant_number
        JOIN products p ON p.id=v.product_id
        JOIN stores s ON s.id=v.store_id
        WHERE p.name='Andijon ko‘ylagi '||(product_number+1)
          AND p.description='Mahalliy paxta matosi'
          AND s.name='Andijon atelyesi '||(product_number%3+1)
        ON CONFLICT(variant_id) DO NOTHING`);
      const { curateRubashkaDemo } = await import("./rubashka-demo.mjs");
      await curateRubashkaDemo(db);
    }
    const {indexCatalogImages}=await import("../apps/api/visual-search.ts");
    await indexCatalogImages(db);
    const admins = await db.query(
      "SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE r.name='SUPER_ADMIN'",
    );
    if (admins.rowCount === 1)
      process.env.ADMIN_TOTP_KEYS = JSON.stringify({
        [admins.rows[0].id]: settings.mfaKey,
      });
  } finally {
    await db.end();
  }
  api = await import("../apps/api/server.ts");
  await new Promise((resolve, reject) =>
    api.server.once("error", reject).listen(4180, "127.0.0.1", resolve),
  );
  console.log("RUBASHKA http://127.0.0.1:4180");
  const stop = async () => {
    await new Promise((r) => api.server.close(r));
    await api.pool.end();
    await cluster.stop();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
} catch (e) {
  await cluster.stop();
  throw e;
}

