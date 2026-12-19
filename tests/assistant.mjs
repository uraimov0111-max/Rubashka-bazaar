import test from "node:test";
import assert from "node:assert/strict";
import { createAssistantProvider } from "../apps/api/assistant-provider.ts";
const config = {
  provider: "openai",
  model: "configured-test-model",
  apiKey: "test-key",
  enabled: true,
};
test("disabled or unconsented requests make no provider call", async () => {
  let calls = 0;
  const transport = async () => {
    calls++;
    throw Error("must not call");
  };
  await assert.rejects(
    createAssistantProvider({ ...config, enabled: false }, transport).reply({
      prompt: "polo",
      transferConsent: true,
    }),
    /NOT_CONFIGURED/,
  );
  await assert.rejects(
    createAssistantProvider(config, transport).reply({
      prompt: "polo",
      transferConsent: false,
    }),
    /CONSENT_REQUIRED/,
  );
  assert.equal(calls, 0);
});
test("OpenAI transport contract extracts completed text and disables storage", async () => {
  const transport = async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 800);
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [{ type: "output_text", text: "Paxta polo." }],
        },
      ],
    });
  };
  const result = await createAssistantProvider(config, transport).reply({
    prompt: "Polo tavsiyasi",
    transferConsent: true,
  });
  assert.equal(result.text, "Paxta polo.");
});
test("Claude transport contract uses Messages API", async () => {
  const transport = async (url, options) => {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(options.headers["anthropic-version"], "2026-10-21");
    assert.equal(JSON.parse(options.body).max_tokens, 800);
    return Response.json({
      stop_reason: "end_turn",
      content: [{ type: "text", text: "Yengil ko‘ylak." }],
    });
  };
  assert.equal(
    (
      await createAssistantProvider(
        { ...config, provider: "anthropic" },
        transport,
      ).reply({ prompt: "Kiyim", transferConsent: true })
    ).text,
    "Yengil ko‘ylak.",
  );
});
test("upstream errors and incomplete generation stay errors", async () => {
  await assert.rejects(
    createAssistantProvider(
      config,
      async () => new Response("sensitive", { status: 429 }),
    ).reply({ prompt: "Kiyim", transferConsent: true }),
    /^Error: AI_PROVIDER_LIMIT$/,
  );
  await assert.rejects(
    createAssistantProvider(config, async () =>
      Response.json({ status: "incomplete", output: [] }),
    ).reply({ prompt: "Kiyim", transferConsent: true }),
    /INCOMPLETE/,
  );
});

test("live check output limit is applied before sending",async()=>{
 let sent=0;
 const transport=async(_url,options)=>{sent++;assert.equal(JSON.parse(options.body).max_output_tokens,128);return Response.json({status:"completed",output:[{type:"message",content:[{type:"output_text",text:"Paxta."}]}]})};
 await createAssistantProvider({...config,maxOutputTokens:128},transport).reply({prompt:"Polo",transferConsent:true});
 await assert.rejects(createAssistantProvider({...config,maxOutputTokens:10000},transport).reply({prompt:"Polo",transferConsent:true}),/OUTPUT_LIMIT_INVALID/);
 assert.equal(sent,1);
});

test("billing quota and invalid credentials return distinct safe errors",async()=>{
 await assert.rejects(createAssistantProvider(config,async()=>Response.json({error:{code:"credit_balance_exhausted",type:"insufficient_quota",message:"private upstream detail"}},{status:429})).reply({prompt:"Kiyim",transferConsent:true}),/^Error: AI_PROVIDER_QUOTA_EXHAUSTED$/);
 await assert.rejects(createAssistantProvider(config,async()=>Response.json({error:{message:"private upstream detail"}},{status:401})).reply({prompt:"Kiyim",transferConsent:true}),/^Error: AI_PROVIDER_AUTH_FAILED$/);
});
