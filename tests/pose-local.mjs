import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import sharp from "sharp";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(30000);
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const requests=[];
 page.on("request",r=>{if(r.method()!=="GET")requests.push(r.method())});
 await page.goto("http://127.0.0.1:4180/#fitting");
 const room=page.locator(".fitting-room");
 await room.waitFor();
 await page.evaluate(()=>document.fonts.ready);
 for(const width of [320,390,820,1366]){
   await page.setViewportSize({width,height:880});
   const name=page.locator(".mast .brand-name");
   await name.locator("small").waitFor();
   assert.equal(await name.locator("small").textContent(),"Libos Bazaar");
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"overflow "+width);
   if(width===390||width===1366)await page.locator(".mast").screenshot({path:".local/fit-logo"+width+".png"});
 }
 const files=room.locator("input[type=file]");
 await files.last().setInputFiles("apps/web/images/4-flat.webp");
 await room.locator(".fitting-feedback").filter({hasText:"yuklandi"}).waitFor();
 const input=files.first();
 const upload=async buffer=>input.setInputFiles({name:"sample.png",mimeType:"image/png",buffer});
 const portrait=await sharp("apps/web/images/3.webp").resize(360,480).png().toBuffer();
 const sample=left=>sharp({create:{width:840,height:520,channels:3,background:"#dfdfdf"}}).composite([{input:portrait,left,top:15}]).png().toBuffer();
 const canvas=room.locator("canvas");
 for(const left of [15,465]){
   await upload(await sample(left));
   await page.waitForFunction(()=>document.querySelector(".fitting-room").dataset.fit==="detected"&&document.querySelector(".fitting-room").dataset.mask==="ready");
   await page.locator(".fitting-room[data-mask=ready]").waitFor();
   const counts=await canvas.evaluate(n=>{
     const d=n.getContext("2d").getImageData(0,0,480,640).data;
     const counts=[0,0];
     for(let i=0;i<d.length;i+=4)if(d[i+1]-d[i+2]>18&&d[i]<150&&d[i+1]>=d[i]-16)counts[(i/4)%480>=240?1:0]++;
     return counts;
   });
   console.log("Jacket pixels by half",counts);
   assert.ok(counts[left===15?0:1]>2000 && counts[left===15?1:0]<100);
 }
 await upload(await sharp({create:{width:400,height:500,channels:3,background:"#fafafa"}}).png().toBuffer());
 await page.locator('.fitting-room[data-fit=unavailable]').waitFor();
 await room.getByText("Nuqtalarni qo‘lda belgilash",{exact:true}).click();
 for(const [x,y] of [[.36,.32],[.67,.35],[.51,.72]]){
   const box=await canvas.boundingBox();
   await canvas.click({position:{x:box.width*x,y:box.height*y}});
 }
 assert.equal(await room.getAttribute("data-fit"),"manual");
 assert.deepEqual(requests,[]);
 assert.deepEqual(errors,[]);
 console.log("PASS automatic placement, fallback alignment, brand and local inference");
}finally{await browser.close()}
