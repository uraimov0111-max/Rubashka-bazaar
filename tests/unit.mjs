import test from "node:test";
import assert from "node:assert/strict";
import { developmentOtp, otpCode } from "../apps/api/otp.ts";
import { defaultMode } from "../packages/shared-types/fashion-ai.ts";
test("development OTP forbidden in production and unknown environments", () => {
  process.env.OTP_PROVIDER = "development";
  for (const env of ["production", "staging", ""]) {
    process.env.NODE_ENV = env;
    assert.equal(developmentOtp(), undefined);
  }
});
test("development delivery returns only the generated code", async () => {
  process.env.NODE_ENV = "test";
  process.env.OTP_PROVIDER = "development";
  const code = otpCode();
  assert.match(code, /^\d{6}$/);
  assert.deepEqual(await developmentOtp().deliver("synthetic", code), {
    development_code: code,
  });
});
test("avatar mode defaults to user-parameterized face only", () =>
  assert.equal(defaultMode, "FACE_ONLY"));
