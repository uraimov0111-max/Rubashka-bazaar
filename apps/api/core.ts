import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { configuredOtp, otpCode } from "./otp.ts";
import type { PoolClient } from "pg";
import { demoAuthEnabled } from "./demo-mode.ts";
export class ApiError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}
export function check(
  value: unknown,
  status: number,
  code: string,
): asserts value {
  if (!value) throw new ApiError(status, code);
}
export type Body = Record<string, unknown>;
export function field(b: Body, key: string, max = 255) {
  const v = b[key];
  check(
    typeof v === "string" && v.trim().length && v.length <= max,
    400,
    "INVALID_" + key.toUpperCase(),
  );
  return v.trim();
}
export function integer(b: Body, key: string, min = 0) {
  const v = b[key];
  check(
    typeof v === "number" &&
      Number.isSafeInteger(v) &&
      v >= min &&
      v <= 2147483647,
    400,
    "INVALID_NUMBER",
  );
  return v;
}
export function uuid(v: unknown) {
  check(
    typeof v === "string" &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v),
    400,
    "INVALID_ID",
  );
  return v;
}
export interface Actor {
  id: string;
  session: string;
  roles: string[];
  mfa: boolean;
  demo?: boolean;
}
const secret = process.env.AUTH_SECRET || "";
check(Buffer.byteLength(secret) >= 32, 500, "AUTH_SECRET_REQUIRED");
const mac = (s: string) =>
  createHmac("sha256", secret).update(s).digest("base64url");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const encode = (v: unknown) =>
  Buffer.from(JSON.stringify(v)).toString("base64url");
const header = encode({ alg: "HS256", typ: "JWT" });
const equal = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
function access(sub: string, sid: string) {
  const body =
    header +
    "." +
    encode({
      sub,
      sid,
      iss: "libos",
      aud: "marketplace",
      exp: Math.floor(Date.now() / 1000) + 600,
    });
  return body + "." + mac(body);
}
export async function actor(db: PoolClient, auth?: string): Promise<Actor> {
  const token = auth?.match(/^Bearer ([A-Za-z0-9_.-]{1,2048})$/)?.[1] || "";
  const [h, p, s, ...rest] = token.split(".");
  check(
    !rest.length && h === header && s && equal(s, mac(h + "." + p)),
    401,
    "AUTH_REQUIRED",
  );
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  check(
    claims.iss === "libos" &&
      claims.aud === "marketplace" &&
      claims.exp > Date.now() / 1000,
    401,
    "TOKEN_EXPIRED",
  );
  const {
    rows: [user],
  } = await db.query(
    `SELECT u.id,s.id session,s.mfa_verified mfa,s.is_demo demo,array(select r.name from roles r join user_roles ur on ur.role_id=r.id where ur.user_id=u.id) roles FROM users u JOIN user_sessions s ON s.user_id=u.id WHERE u.id=$1 AND s.id=$2 AND s.revoked_at IS NULL AND s.expires_at>now() AND NOT u.blocked AND u.deleted_at IS NULL AND (NOT s.is_demo OR $3) FOR SHARE OF u,s`,
    [claims.sub, claims.sid, demoAuthEnabled()],
  );
  check(user, 401, "SESSION_EXPIRED");
  return user;
}
export function admin(a: Actor, moderator = false) {
  check(
    a.roles.includes("SUPER_ADMIN") ||
      (moderator && a.roles.includes("MODERATOR")),
    403,
    "FORBIDDEN",
  );
  check(a.mfa, 403, "MFA_REQUIRED");
}
export async function authenticate(db: PoolClient, path: string, b: Body) {
  if (path === "auth/refresh") {
    const token = field(b, "refresh_token", 256),
      hash = digest(token);
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [hash]);
    const previous = await db.query(
      "SELECT session_id FROM refresh_token_history WHERE digest=$1",
      [hash],
    );
    if (previous.rowCount) {
      await db.query(
        "UPDATE user_sessions SET revoked_at=coalesce(revoked_at,now()) WHERE id=$1",
        [previous.rows[0].session_id],
      );
      return { refreshReplay: true };
    }
    const next = randomBytes(48).toString("base64url");
    const {
      rows: [session],
    } = await db.query(
      "UPDATE user_sessions s SET refresh_digest=$2 FROM users u WHERE s.refresh_digest=$1 AND u.id=s.user_id AND NOT u.blocked AND u.deleted_at IS NULL AND s.revoked_at IS NULL AND s.expires_at>now() AND (NOT s.is_demo OR $3) RETURNING s.id,s.user_id",
      [hash, digest(next), demoAuthEnabled()],
    );
    check(session, 401, "INVALID_REFRESH");
    await db.query(
      "INSERT INTO refresh_token_history(session_id,digest) VALUES($1,$2)",
      [session.id, hash],
    );
    return {
      access_token: access(session.user_id, session.id),
      refresh_token: next,
    };
  }
  const phone = field(b, "phone", 16);
  check(/^\+[1-9]\d{7,14}$/.test(phone), 400, "INVALID_PHONE");
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [phone]);
  if (path === "auth/otp") {
    const provider = configuredOtp();
    check(provider, 503, "SMS_PROVIDER_UNAVAILABLE");
    const recent = await db.query(
      "SELECT id FROM otp_challenges WHERE phone=$1 AND created_at>now()-interval '1 minute'",
      [phone],
    );
    check(!recent.rowCount, 429, "OTP_COOLDOWN");
    const code = otpCode();
    await db.query(
      "INSERT INTO otp_challenges(phone,code_digest,expires_at) VALUES($1,$2,now()+interval '5 minutes')",
      [phone, mac(phone + ":" + code)],
    );
    try { return await provider.deliver(phone, code); }
    catch { throw new ApiError(503, "OTP_DELIVERY_FAILED"); }
  }
  const code = field(b, "code", 6);
  const {
    rows: [otp],
  } = await db.query(
    "SELECT * FROM otp_challenges WHERE phone=$1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
    [phone],
  );
  check(
    otp && !otp.used_at && otp.expires_at > Date.now() && otp.attempts < 5,
    401,
    "OTP_INVALID",
  );
  await db.query("UPDATE otp_challenges SET attempts=attempts+1 WHERE id=$1", [
    otp.id,
  ]);
  if (!equal(mac(phone + ":" + code), otp.code_digest))
    return { invalidOtp: true };
  await db.query("UPDATE otp_challenges SET used_at=now() WHERE id=$1", [
    otp.id,
  ]);
  const {
    rows: [u],
  } = await db.query(
    "INSERT INTO users(phone) VALUES($1) ON CONFLICT(phone) DO UPDATE SET phone=excluded.phone RETURNING id,blocked,deleted_at",
    [phone],
  );
  check(!u.blocked && !u.deleted_at, 403, "ACCOUNT_BLOCKED");
  await db.query(
    "INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE name='CUSTOMER' ON CONFLICT DO NOTHING",
    [u.id],
  );
  return issueSession(db,u.id);
}
export async function issueSession(db: PoolClient, user: string, demo=false) {
  check(!demo||demoAuthEnabled(),404,"NOT_FOUND");
  const refresh = randomBytes(48).toString("base64url");
  const {
    rows: [session],
  } = await db.query(
    "INSERT INTO user_sessions(user_id,refresh_digest,expires_at,mfa_verified,is_demo) VALUES($1,$2,now()+interval '14 days',$3,$3) RETURNING id",
    [user, digest(refresh), demo],
  );
  return { access_token: access(user, session.id), refresh_token: refresh };
}
export async function verifyMfa(db: PoolClient, a: Actor, b: Body) {
  const secrets: Record<string, string> = JSON.parse(
    process.env.ADMIN_TOTP_KEYS || "{}",
  );
  const key = secrets[a.id];
  check(key && /^(?:[a-f0-9]{2}){20,}$/i.test(key), 403, "MFA_UNCONFIGURED");
  const step = Math.floor(Date.now() / 30000),
    counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", Buffer.from(key, "hex"))
    .update(counter)
    .digest();
  const expected = String(
    (hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000,
  ).padStart(6, "0");
  const candidate = field(b, "code", 6);
  check(
    /^\d{6}$/.test(candidate) && equal(expected, candidate),
    403,
    "MFA_INVALID",
  );
  const saved = await db.query(
    "UPDATE users SET last_totp_step=$2 WHERE id=$1 AND coalesce(last_totp_step,-1)<$2",
    [a.id, step],
  );
  check(saved.rowCount, 403, "MFA_REUSED");
  await db.query("UPDATE user_sessions SET mfa_verified=true WHERE id=$1", [
    a.session,
  ]);
  return { verified: true };
}
