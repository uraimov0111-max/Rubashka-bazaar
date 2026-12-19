import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {demoAccounts} from "../scripts/demo-accounts.mjs";
import {date,money} from "../apps/web/i18n.js";

assert.equal(date("2026-12-18T13:53:00Z"),"18.12.2026, 18:53");
assert.equal(money("1036374"),"1 036 374 so‘m");
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
const base="http://127.0.0.1:4180/";
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"#profile");
  const customer=demoAccounts.find(a=>a.login==="customer");
  await page.fill("[name=login]",customer.login);
  await page.fill("[name=password]",customer.password);
  await page.press("[name=password]","Enter");
  await page.locator(".identity").waitFor();
  for(const width of [390,1366]){
    await page.setViewportSize({width,height:844});
    for(const section of ["ai","fitting"]){
      await page.goto(base+"#"+section);
      const text=page.locator(section==="ai"?".studio-card h2":".fitting-step");
      await text.first().waitFor();
      for(const theme of ["dark","light"]){
        if(await page.locator("html").getAttribute("data-theme")!==theme)await page.locator(".theme-switch").click();
        const contrast=await text.evaluateAll(nodes=>nodes.map(n=>{
          const luminance=color=>color.match(/\d+/g).slice(0,3).map(Number).reduce((a,v,i)=>{
            const c=v/255;
            return a+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
          },0);
          let parent=n;
          while(parent.parentElement && getComputedStyle(parent).backgroundColor==="rgba(0, 0, 0, 0)")parent=parent.parentElement;
          const a=luminance(getComputedStyle(n).color),b=luminance(getComputedStyle(parent).backgroundColor);
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        }));
        console.log(width,section,theme,contrast);
        assert.ok(contrast.every(v=>v>=4.5));
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        if(width===390)assert.ok(await page.evaluate(()=>document.querySelector("#content").getBoundingClientRect().bottom<=document.querySelector(".mobile").getBoundingClientRect().top));
      }
    }
  }
  await page.locator(".fitting-advanced summary").click();
  await page.getByLabel("Mahalliy kiyim suratini tanlang").setInputFiles("apps/web/images/1-flat.webp");
  await page.locator(".fitting-feedback").filter({hasText:"yuklandi"}).waitFor();
  const canvas=page.locator(".fitting-stage canvas"),box=await canvas.boundingBox();
  await page.mouse.move(box.x+80,box.y+80);
  await page.mouse.down();await page.mouse.move(box.x+110,box.y+100);await page.mouse.up();
  assert.ok(Number(await page.getByLabel("Kiyim joylashuvi chap/o‘ng").inputValue())>0);
  assert.deepEqual(errors,[]);
  console.log("PASS theme contrast, mobile clearance, 2D fitting drag and local formats");
}finally{await browser.close();}

