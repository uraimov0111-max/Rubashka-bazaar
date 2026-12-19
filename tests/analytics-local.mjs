import {chromium} from "playwright-core";
import {demoAccounts} from "../scripts/demo-accounts.mjs";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
try{
 const page=await browser.newPage({viewport:{width:1512,height:800}});
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const dir="docs/stage-reports/evidence/roles/";
 await mkdir(dir,{recursive:true});
 const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:dir+"stats-"+name+".jpg",quality:90});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
 };
 await page.goto("http://localhost:4180/#profile");
 const user=demoAccounts.find(a=>a.login==="admin");
 await page.fill("[name=login]",user.login);
 await page.fill("[name=password]",user.password);
 const ready=page.waitForResponse(r=>r.url().includes("admin/dashboard?"));
 await page.press("[name=password]","Enter");
 const response=await ready;
 console.log("Dashboard",response.status(),(await response.json()).error?.code);
 await page.locator(".donut").waitFor();
 await shot("overview");
 for(const [period,n] of Object.entries({day:24,week:7,month:31,year:12})){
   const request=page.waitForResponse(r=>r.url().includes("admin/dashboard?period="+period));
   await page.locator('[data-period="'+period+'"]').click();
   const result=(await (await request).json()).data[0].analytics;
   assert.equal(result.period,period);
   assert.equal(result.buckets.length,period==="month"?+result.end.slice(-2):n);
   for(const key of ["moderation","orders","warehouse","couriers"]){
     assert.equal(result.totals[key],result.buckets.reduce((sum,b)=>sum+b[key],0));
     await page.locator('[data-metric="'+key+'"]').click();
     assert.equal(await page.locator(".bar-slot").count(),result.buckets.length);
   }
   console.log(period,result.start,result.end,result.totals);
 }
 await page.locator(".report-box summary").click();
 assert.equal(await page.locator(".report-box tr").count(),13);
 await page.locator(".report-box summary").click();
 await page.locator(".theme-switch").click();
 await page.locator('[data-metric="warehouse"]').click();
 await page.setViewportSize({width:390,height:844});
 await shot("mobile");
 await page.setViewportSize({width:1512,height:800});
 await page.locator(".theme-switch").click();
 for(const [label,key] of [["Kategoriyalar","categories"],["Brendlar","brands"],["Mahsulot moderatsiyasi","moderation"],["RUBASHKA ombori","stock"]]){
   await page.locator('[data-cabinet-tab="'+label+'"]').click();
   await page.locator(".record-list").waitFor();
   await page.waitForLoadState("networkidle");
   await shot(key);
   if(["stock","categories","moderation"].includes(key)){
     const widths=await page.locator(".record-list h3").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));
     if(key==="moderation"&&!widths.length){
       assert.equal(await page.locator(".record-list > p").textContent(),"Hozircha yozuvlar yo‘q.");
       assert.equal(await page.locator(".record-list article").count(),0);
     }else assert.ok(widths.length&&Math.min(...widths)>110,key+" names squeezed");
   }
   if(key==="categories"){
     await page.locator(".record-list summary").first().click();
     await page.locator(".record-list details[open] input").first().waitFor();
     await shot("edit");
     await page.setViewportSize({width:390,height:844});
     await shot("edit-mobile");
     assert.ok(await page.locator(".record-list details[open] form").evaluate(n=>n.getBoundingClientRect().bottom<=n.closest("article").getBoundingClientRect().bottom));
     await page.locator(".record-list summary").first().click();
   }
   await page.setViewportSize({width:390,height:844});await shot(key+"-mobile");
   await page.setViewportSize({width:1512,height:800});
 }
 assert.deepEqual(errors,[]);
 await page.locator(".sign-out").click();await page.waitForURL("**/#profile");
 console.log("PASS analytics and admin layouts");
} finally{await browser.close();}