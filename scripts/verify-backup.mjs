import { cp, mkdtemp, mkdir, rm, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import Cluster from "./cluster.mjs";
import { migrate } from "../database/migrate.mjs";

const root = await mkdtemp(path.join(os.tmpdir(), "libos-cold-backup-"));
const originalDir = path.join(root, "original");
const backupDir = path.join(root, "backup");
const port = 15471;
const password = "LocalColdBackupOnly_" + crypto.randomUUID();
const cluster = (databaseDir) => new Cluster({
  databaseDir, port, user: "postgres", password, persistent:true, initdbFlags: ["--no-locale", "--encoding=UTF8"],
});
let source;
let restored;
const client = (database) => new pg.Client({host:"127.0.0.1",port,user:"postgres",password,database,connectionTimeoutMillis:1000});
const seed = async () => {
  const db=client("libos_test"); await db.connect();
  try {
    await migrate(db);
    await db.query("INSERT INTO users(id,phone) VALUES('00000000-0000-4000-8000-000000000001','+998901234567')");
    await db.query(`INSERT INTO delivery_quotes(id,user_id,snapshot) VALUES('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','{}')`);
    await db.query(`INSERT INTO orders(id,user_id,quote_id,recipient_name,phone,address_snapshot,delivery_snapshot,products_total,delivery_total,total)
      VALUES('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','Synthetic Backup','+998901234567','{}','{}',700,300,1000)`);
  } finally { await db.end(); }
};
const verify = async () => {
  const db=client("libos_test"); await db.connect();
  try {
    const {rows:[row]}=await db.query(`SELECT o.id,o.total::text total,o.recipient_name,
      (SELECT count(*)::int FROM schema_migrations) migration_count,
      to_regclass('public.courier_tracking_events') IS NOT NULL tracking_ready
      FROM orders o WHERE o.id='00000000-0000-4000-8000-000000000003'`);
    const migrations=await readdir(new URL("../database/migrations/",import.meta.url));
    if(!row || row.total!=="1000" || row.recipient_name!=="Synthetic Backup" || row.migration_count!==migrations.filter(name=>name.endsWith(".sql")).length || !row.tracking_ready)
      throw Error("Cold backup verification failed: migrated schema or synthetic order missing");
  } finally { await db.end(); }
};
try {
  await mkdir(originalDir); source=cluster(originalDir); await source.initialise(); await source.start();
  await source.createDatabase("libos_test"); await seed();
  await source.stop(); source=null;
  await cp(originalDir,backupDir,{recursive:true,errorOnExist:true,force:false});
  restored=cluster(backupDir); await restored.start(); await verify();
  console.log("PASS cold physical backup: isolated cluster restored migrations and synthetic order on port 15471");
} catch(error) {
  console.error("FAIL cold physical backup:",error?.stack??error); process.exitCode=1;
} finally {
  if(source) await source.stop().catch(()=>{});
  if(restored) await restored.stop().catch(()=>{});
  const resolved=path.resolve(root), expected=path.resolve(os.tmpdir());
  if(resolved.startsWith(expected+path.sep)) await rm(resolved,{recursive:true,force:true});
}
