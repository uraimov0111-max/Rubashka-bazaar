import {mkdir} from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
export async function mobile(base, actors) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    const failures = [];
    page.on("pageerror", (e) => failures.push(e.message));
    await page.goto(base);
    await page.locator("article").first().waitFor();
    await mkdir("docs/stage-reports/evidence",{recursive:true});
    await page.screenshot({path:"docs/stage-reports/evidence/customer-mobile.png",fullPage:false});
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.locator("article button").first().click();
    await page
      .getByRole("button", { name: "Sevimlilarga", exact: true })
      .waitFor();
    await page.getByRole("link", { name: "RUBASHKA AI", exact: true }).click();
    await page
      .getByRole("link",{name:"Maslahat olish uchun profilga kiring"})
      .waitFor();
    await page.getByRole("link", { name: "Profil", exact: true }).click();
    await page.getByRole("button", { name: "Kod olish" }).waitFor();
    if(actors){
      await page.evaluate(t=>sessionStorage.setItem("access",t),actors.seller);await page.goto(base+"/seller");
      await page.locator(".workspace-toggle").click();await page.getByRole("button",{name:"Ombor",exact:true}).click();await page.getByRole("button",{name:"Qoldiqni yangilash"}).first().waitFor();
      await page.evaluate(t=>sessionStorage.setItem("access",t),actors.admin);await page.goto(base+"/admin");
      await page.locator(".workspace-toggle").click();await page.getByRole("button",{name:"Dashboard",exact:true}).click();await page.locator("article").first().waitFor();
    }
    assert.deepEqual(failures, []);
    if (actors) {
      const {stage1Browser}=await import("./stage1-browser.mjs");
      await stage1Browser(browser,base,actors.admin);
    }
  } finally {
    await browser.close();
  }
}
