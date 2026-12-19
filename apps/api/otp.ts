import { randomInt } from "node:crypto";
export interface OtpProvider {
  deliver(phone: string, code: string): Promise<{ development_code?: string }>;
}
export function developmentOtp(): OtpProvider | undefined {
  if (
    !["development", "test"].includes(process.env.NODE_ENV || "") ||
    process.env.OTP_PROVIDER !== "development"
  )
    return;
  return {
    async deliver(_phone, code) {
      return { development_code: code };
    },
  };
}
// Contract for a privately operated SMS relay; no provider secrets reach the browser.
export function configuredOtp(): OtpProvider | undefined {
  const development = developmentOtp();
  if (development) return development;
  if (process.env.OTP_PROVIDER !== "webhook") return;
  const endpoint = process.env.SMS_WEBHOOK_URL;
  const token = process.env.SMS_WEBHOOK_TOKEN;
  if (!endpoint || !token || token.length < 24) return;
  let url: URL;
  try { url = new URL(endpoint); } catch { return; }
  if (url.username || url.password || (url.protocol !== "https:" && !(process.env.NODE_ENV === "test" && url.hostname === "127.0.0.1"))) return;
  return {
    async deliver(phone, code) {
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify({ phone, message: "RUBASHKA tasdiqlash kodi: " + code, expires_in: 300 }),
          signal: AbortSignal.timeout(5000),
          redirect: "error",
        });
        if (!r.ok) throw Error("OTP_DELIVERY_FAILED");
        return {};
      } catch { throw Error("OTP_DELIVERY_FAILED"); }
    },
  };
}
export function otpCode() {
  return randomInt(100000, 1000000).toString();
}
