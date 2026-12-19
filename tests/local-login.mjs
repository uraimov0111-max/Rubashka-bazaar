// Exercise the actual development launcher, including its two browser origins.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { demoAccounts } from "../scripts/demo-accounts.mjs";

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || "msedge"});
try {
  for (const host of ["localhost","127.0.0.1"]) {
    const base = "http://"+host+":4180";
    for (const account of demoAccounts) {
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      try {
        await page.goto(base+"/#profile");
        await page.fill("[name=login]",account.login);
        await page.fill("[name=password]",account.password);
        const loggedIn=page.waitForResponse(r=>r.url()===base+"/api/v1/auth/login");
        await page.press("[name=password]","Enter");
        assert.equal((await loggedIn).status(),200);
        const target={admin:"Dashboard",moderator:"Moderator paneli",seller:"Mahsulot qo‘shish",customer:"Profilni saqlash",courier:"Kuryer kabineti"};
        await page.getByText(target[account.login],{exact:true}).first().waitFor();
        const loggedOut=page.waitForResponse(r=>r.url()===base+"/api/v1/auth/logout");
        await page.getByRole("button",{name:account.role==="CUSTOMER"?"Chiqish":"Hisobdan chiqish",exact:true}).click();
        assert.equal((await loggedOut).status(),200);
        console.log("PASS",host,account.login);
      } finally { await page.close(); }
    }
  }
  const context=await browser.newContext();
  for(const origin of ["http://localhost:4181","https://example.invalid"]) {
    const response=await context.request.post("http://localhost:4180/api/v1/auth/login",{headers:{origin},data:{}});
    assert.equal(response.status(),403);
    assert.equal((await response.json()).error.code,"ORIGIN");
  }
  console.log("PASS unrelated origins rejected");
} finally { await browser.close(); }