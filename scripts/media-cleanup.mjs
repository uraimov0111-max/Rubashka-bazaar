import pg from "pg";
import {cleanupMedia} from "../apps/api/media.ts";
if(!process.env.DATABASE_URL)throw Error("DATABASE_URL required");
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
const db=await pool.connect();
try { console.log(JSON.stringify(await cleanupMedia(db,process.argv.includes("--apply")))); }
finally { db.release();await pool.end(); }
