import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {configuredOtp} from "../apps/api/otp.ts";

test("SMS relay rejects insecure production configuration",()=>{
  process.env.NODE_ENV="production";process.env.OTP_PROVIDER="webhook";
  process.env.SMS_WEBHOOK_URL="http://127.0.0.1/send";process.env.SMS_WEBHOOK_TOKEN="x".repeat(32);
  assert.equal(configuredOtp(),undefined);
  process.env.SMS_WEBHOOK_URL="https://user:password@example.invalid/send";
  assert.equal(configuredOtp(),undefined);
});
test("SMS relay delivers a private payload, hides code from client, and reports failures safely",async()=>{
  let received, fail=false;
  const server=http.createServer(async(req,res)=>{
    let body="";for await(const chunk of req)body+=chunk;
    received={authorization:req.headers.authorization,body:JSON.parse(body)};
    res.writeHead(fail?503:204);res.end();
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  try {
    process.env.NODE_ENV="test";process.env.OTP_PROVIDER="webhook";process.env.SMS_WEBHOOK_URL="http://127.0.0.1:"+server.address().port;
    const provider=configuredOtp();assert.ok(provider);
    assert.deepEqual(await provider.deliver("+998000000000","123456"),{});
    assert.equal(received.authorization,"Bearer "+process.env.SMS_WEBHOOK_TOKEN);
    assert.equal(received.body.phone,"+998000000000");assert.ok(received.body.message.includes("123456"));
    fail=true;await assert.rejects(provider.deliver("+998000000000","123456"),{message:"OTP_DELIVERY_FAILED"});
  } finally {await new Promise(r=>server.close(r));}
});
