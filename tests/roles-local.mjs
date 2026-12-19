// Run against npm run dev. Checks role layouts and persisted appearance preferences.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {demoAccounts} from "../scripts/demo-accounts.mjs";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
const base="http://localhost:4180/";
const dir="docs/stage-reports/evidence/roles/";
await mkdir(dir,{recursive:true});
try {
 for(const account of demoAccounts){
   const page=await browser.newPage({viewport:{width:1280,height:800}});
   page.setDefaultTimeout(8500);
   const errors=[];
   page.on("pageerror",error=>errors.push(error.message));
   const capture=async name=>{
     await page.evaluate(()=>document.fonts.ready);
     await page.evaluate(()=>Promise.all([...document.images].filter(img=>img.src && img.getBoundingClientRect().top < innerHeight && img.offsetWidth).map(img=>img.decode())));
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
     await page.screenshot({path:dir+name+".jpg",quality:86});
   };
   const lang=page.locator(".preferences select");
   const toggle=page.locator(".preferences .theme-switch");
   if(account.login==="admin"){
     await page.goto(base);
     await page.locator(".look").first().waitFor();
     await capture("winter");
     await lang.selectOption("ru");
     await toggle.click();
     await page.reload();
     await page.locator(".look").first().waitFor();
     assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
     assert.equal(await lang.inputValue(),"ru");
     await capture("winter-ru");
     await page.locator(".look").first().click();
     await page.locator(".detail-add").waitFor();
     await capture("product-ru");
     await toggle.click();await lang.selectOption("uz");
   }
   await page.goto(base+"#profile");
   await page.fill("[name=login]",account.login);
   await page.fill("[name=password]",account.password);
   await page.press("[name=password]","Enter");
   const cabinet=account.role!=="CUSTOMER";
   if(account.login==="moderator"){
     await page.locator(".cabinet-panel .record-list > article, .cabinet-panel .record-list > p").first().waitFor();
     assert.equal(await page.locator("[data-cabinet-tab]").count(),1);
   }
   else if(account.login==="courier")await page.locator(".delivery-tools").waitFor();
   else if(cabinet)await page.locator(".cabinet-panel article").first().waitFor();
   else await page.locator(".identity").waitFor();
   assert.equal(await page.locator("#search").isVisible(),account.login==="customer");
   assert.equal(await page.locator(".workspace-bar a[href='/']").count(),0);
   if(account.login!=="customer")assert.equal(await page.locator("html").getAttribute("data-winter"),"off");
   if(account.login==="seller"){
     await page.locator(".metric-link").first().click();
     await page.locator('.cabinet-panel[data-tab="Mahsulotlar"] .record-list').waitFor();
     for(const label of ["Mahsulot qo‘shish","Buyurtmalar","Dashboard"]){
       await page.locator('[data-cabinet-tab="'+label+'"]').press("Enter");
       await page.locator('.cabinet-panel[data-tab="'+label+'"]').waitFor();
     }
     await page.locator(".metric-link").first().waitFor();
   }
   await capture("after-"+account.login);
   await lang.selectOption("en");
   await toggle.click();
   assert.equal(await page.locator("html").getAttribute("lang"),"en");
   await capture(account.login+"-en-night");
   if(cabinet){
     const toggleMenu=page.locator(".workspace-toggle");
     await toggleMenu.click();
     assert.ok(await page.locator(".cabinet-shell.compact").count());
     await toggleMenu.click();
     if(account.login!=="moderator"){
       const key=account.login==="admin"?"Foydalanuvchilar":"Mahsulotlar";
       await page.locator('[data-cabinet-tab="'+key+'"]').click();
       await page.locator(".record-list article").first().waitFor();
       await lang.selectOption("uz");await toggle.click();
       await capture("after-"+account.login+"-list");
       await toggle.click();
     }
     await page.setViewportSize({width:390,height:844});
     await lang.selectOption("ru");
     await toggleMenu.click();
     await page.locator(".drawer-open").waitFor();
     await page.locator(".cabinet-sidebar").evaluate(n=>Promise.all(n.getAnimations().map(a=>a.finished)));
     await capture(account.login+"-drawer");
     await page.keyboard.press("Escape");
     await page.locator(".drawer-open").waitFor({state:"detached"});
   } else {
     await page.setViewportSize({width:390,height:844});await lang.selectOption("ru");
   }
   await capture(account.login+"-mobile-ru");
   await toggle.click();await lang.selectOption("uz");
   await capture("after-"+account.login+"-mobile");
   if(cabinet)await page.locator(".workspace-toggle").click();
   if(account.login==="courier")await page.locator(".delivery-tools button").first().click();
   const logout=page.waitForResponse(r=>r.url().endsWith("/auth/logout"));
   await page.locator(cabinet?".sign-out":".exit").click();
   assert.equal((await logout).status(),200);
   assert.deepEqual(errors,[]);
   console.log("PASS role UI",account.login);
   await page.close();
 }
}finally{await browser.close();}
