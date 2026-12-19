import test from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../apps/web/api.js";

function storage() {
  const values = new Map([["access", "expired"], ["refresh", "refresh-1"]]);
  return { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) };
}
const response = (status, data) => Response.json(status === 200 ? {success:true,data,meta:{total:1,page:1,limit:24}} : {success:false,error:{code:"AUTH_REQUIRED"}}, {status});

test("parallel unauthorized calls rotate refresh once, including a late old response", async () => {
  const saved = storage();
  let refreshes = 0, oldRequests = 0;
  const api = createApi({storage:saved, fetch: async (url, options) => {
    if (url.endsWith("auth/refresh")) {
      refreshes++;
      await new Promise(r => setTimeout(r,10));
      return response(200,{access_token:"new-access",refresh_token:"refresh-2"});
    }
    if (options.headers.authorization === "Bearer expired") {
      if (++oldRequests === 8) await new Promise(r => setTimeout(r,40));
      return response(401);
    }
    return response(200,{name:"ok"});
  }});
  const results = await Promise.all(Array.from({length:8},()=>api("profile")));
  assert.equal(refreshes,1);
  assert.equal(saved.getItem("refresh"),"refresh-2");
  assert.ok(results.every(row=>row.name==="ok"));
});

test("failed refresh clears session once and rejects all waiting requests", async () => {
  const saved=storage(); let lost=0, refreshes=0;
  const api=createApi({storage:saved,onAuthLost:()=>lost++,fetch:async url=>{
    if(url.endsWith("auth/refresh")){refreshes++;await new Promise(r=>setTimeout(r,10));}
    return response(401);
  }});
  const result=await Promise.allSettled(Array.from({length:4},()=>api("profile")));
  assert.ok(result.every(r=>r.status==="rejected"));
  assert.equal(refreshes,1);assert.equal(lost,1);assert.equal(saved.getItem("access"),null);
});

test("logout during an in-flight refresh cannot restore the old session", async () => {
  const saved=storage(); let started;
  const waiting=new Promise(r=>{started=r;}); let finish;
  const api=createApi({storage:saved,fetch:async url=>{
    if(url.endsWith("auth/refresh")){started();await new Promise(r=>{finish=r;});return response(200,{access_token:"new-access",refresh_token:"refresh-2"});}
    return response(401);
  }});
  const request=api("profile");await waiting;api.clear();finish();
  await assert.rejects(request);assert.equal(saved.getItem("access"),null);
});

test("pagination preserves the server envelope", async () => {
  const api=createApi({storage:storage(),fetch:async()=>response(200,[{id:1}])});
  const result=await api.page("catalog");
  assert.equal(result.meta.total,1);assert.equal(result.data[0].id,1);
});
