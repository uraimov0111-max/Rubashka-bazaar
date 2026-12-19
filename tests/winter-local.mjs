import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
try {
 const dir="docs/stage-reports/evidence/roles/";
 await mkdir(dir,{recursive:true});
 const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:"no-preference"});
 const errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.setDefaultTimeout(8000);
 const capture=async name=>{
   await p.evaluate(()=>document.fonts.ready);
   await p.evaluate(()=>Promise.all([...document.images].filter(i=>i.src&&i.offsetWidth&&i.getBoundingClientRect().top<innerHeight).map(i=>i.decode())));
   await p.screenshot({path:dir+name+".jpg",quality:92});
 };
 await p.goto("http://localhost:4180/");
 await p.locator(".look").first().waitFor();
 const snow=p.locator(".snow-field"),button=p.locator(".winter-switch");
 const sample=()=>snow.evaluate(c=>c.toDataURL());
 assert.equal(await button.getAttribute("aria-pressed"),"true");
 const first=await sample();
 await p.waitForTimeout(180);
 assert.ok(first!==await sample(),"snow animates");
 await capture("snow-day");
 await p.locator(".theme-switch").click();
 await capture("snow-night");
 await button.click();
 await p.reload();
 assert.equal(await button.getAttribute("aria-pressed"),"false");
 assert.ok(await snow.isHidden());
 await button.click();
 await p.emulateMedia({reducedMotion:"reduce"});
 await p.waitForTimeout(150);
 const still=await sample();
 await p.waitForTimeout(230);
 assert.ok(still===await sample(),"reduced motion stops snowfall");
 for(const width of [320,390,820,900,1150]){
   await p.setViewportSize({width,height:844});
   for(const lang of ["ru","en","uz"]){
     await p.selectOption(".preferences select",lang);
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+" "+lang);
   }
   if(width===390)await capture("snow-mobile");
 }
 await p.locator(".look").first().click();
 await p.locator(".detail-add").waitFor();
 await p.goto("http://localhost:4180/#profile");
 await p.locator("[name=login]").waitFor();
 await capture("snow-login");
 assert.deepEqual(errors,[]);
 console.log("PASS snowfall, persisted toggle, reduced motion, responsive controls, product navigation");
} finally {await browser.close();}