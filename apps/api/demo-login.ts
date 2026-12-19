import {scrypt,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import type {PoolClient} from "pg";
import {check,field,issueSession,type Body} from "./core.ts";
import {demoAuthEnabled} from "./demo-mode.ts";
import {sharedRateLimit} from "./rate-limit.ts";
const derive=promisify(scrypt);
export async function demoLogin(db:PoolClient,body:Body) {
  check(demoAuthEnabled(),404,"NOT_FOUND");
  const login=field(body,"login",64).toLowerCase();
  check(/^[a-z0-9._-]{3,64}$/.test(login),400,"INVALID_LOGIN");
  check(typeof body.password==="string"&&body.password.length>0&&body.password.length<=128,400,"INVALID_PASSWORD");
  await sharedRateLimit(db,"demo-login:"+login,10);
  const {rows:[account]}=await db.query(`SELECT c.*,u.blocked,u.deleted_at,
    ARRAY(SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=u.id ORDER BY r.name) roles,
    EXISTS(SELECT 1 FROM courier_accounts ca WHERE ca.user_id=u.id) is_courier
    FROM demo_credentials c JOIN users u ON u.id=c.user_id WHERE c.login=$1 FOR SHARE OF c,u`,[login]);
  const expected=Buffer.from(account?.password_hash||"0".repeat(128),"hex");
  const candidate=await derive(body.password,account?.password_salt||"0".repeat(32),64) as Buffer;
  if(!account||!timingSafeEqual(candidate,expected))return {invalidLogin:true as const};
  check(!account.blocked&&!account.deleted_at,403,"ACCOUNT_BLOCKED");
  const tokens=await issueSession(db,account.user_id,true);
  const roles:string[]=account.roles;
  const next_path=roles.some(role=>["SUPER_ADMIN","MODERATOR"].includes(role))?"/admin":roles.includes("SELLER")?"/seller":account.is_courier?"/courier":"/#profile";
  await db.query("INSERT INTO audit_logs(actor_id,action,request_id) VALUES($1,'demo.login',gen_random_uuid())",[account.user_id]);
  return {...tokens,roles,next_path};
}
