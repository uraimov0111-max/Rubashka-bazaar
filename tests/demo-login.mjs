import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {demoAccounts,provisionDemoAccounts} from "../scripts/demo-accounts.mjs";

export async function demoScenarios({base,db,browserEnabled}) {
  const previousFlag=process.env.DEMO_AUTH_ENABLED,previousEnv=process.env.NODE_ENV;
  const request=async(path,method="GET",body,token,status=200)=>{
    let response=await fetch(base+"/api/v1/"+path,{method,headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
    // Switching to production mid-suite lowers the shared IP quota from 2000 to 600.
    // Wait for a fresh window only for this read. Never retry login or rate-limit assertions.
    if(path==="auth/config" && process.env.NODE_ENV==="production" && response.status===429){
      assert.equal((await response.json()).error.code,"RATE_LIMIT");
      await new Promise(resolve=>setTimeout(resolve,61000));
      response=await fetch(base+"/api/v1/auth/config");
    }
    const json=await response.json();assert.equal(response.status,status,path+" "+JSON.stringify(json.error));return json;
  };
  const login=async(account,password=account.password,status=200)=>request("auth/login","POST",{login:account.login,password},undefined,status);
  try {
    process.env.DEMO_AUTH_ENABLED="false";
    assert.equal((await request("auth/config")).data.mode,"otp");
    await login(demoAccounts[0],undefined,404);
    process.env.DEMO_AUTH_ENABLED="true";
    await provisionDemoAccounts(db);
    const credentials=(await db.query("SELECT * FROM demo_credentials ORDER BY login")).rows;
    await provisionDemoAccounts(db);
    assert.deepEqual((await db.query("SELECT * FROM demo_credentials ORDER BY login")).rows,credentials);
    assert.equal(new Set(credentials.map(row=>row.password_salt)).size,demoAccounts.length);
    for(const account of demoAccounts)assert.notEqual(credentials.find(row=>row.login===account.login).password_hash,account.password);
    assert.equal((await request("auth/config")).data.mode,"demo");
    const bad=await login(demoAccounts[0],"incorrect-password",401);
    const unknown=await login({login:"no-such-account",password:"incorrect-password"},undefined,401);
    assert.equal(bad.error.code,"LOGIN_INVALID");assert.equal(unknown.error.code,"LOGIN_INVALID");
    const tokens={};
    const nextPaths={admin:"/admin",moderator:"/admin",seller:"/seller",customer:"/#profile",courier:"/courier"};
    for(const account of demoAccounts) {
      const result=await login(account);tokens[account.login]=result.data;
      assert.ok(result.data.roles.includes(account.role));
      assert.equal(result.data.next_path,nextPaths[account.login]);
      const profile=(await request("profile","GET",undefined,result.data.access_token)).data;
      assert.equal(profile.is_demo,true);assert.equal(profile.mfa_verified,true);
      assert.deepEqual(profile.roles,[account.role]);
      assert.equal(profile.is_courier,account.login==="courier");

    }
    const courierPage=await fetch(base+"/courier");
    assert.equal(courierPage.status,200);
    assert.ok((courierPage.headers.get("content-type")||"").includes("text/html"));
    await request("admin/dashboard","GET",undefined,tokens.admin.access_token);
    await request("admin/moderation","GET",undefined,tokens.moderator.access_token);
    await request("admin/dashboard","GET",undefined,tokens.moderator.access_token,403);
    await request("admin/warehouse/stock","GET",undefined,tokens.moderator.access_token,403);
    assert.ok((await request("seller/stores","GET",undefined,tokens.seller.access_token)).data.length>0);
    await request("admin/dashboard","GET",undefined,tokens.seller.access_token,403);
    await request("admin/dashboard","GET",undefined,tokens.customer.access_token,403);
    await request("seller/stores","GET",undefined,tokens.customer.access_token,403);
    const roleOverride=(await request("auth/login","POST",{login:"customer",password:"Customer123!",role:"SUPER_ADMIN"})).data;
    assert.deepEqual(roleOverride.roles,["CUSTOMER"]);
    console.log("PASS D1 five demo logins, salted hashes, restart-safe provisioning and role restrictions");

    const rotated=(await request("auth/refresh","POST",{refresh_token:tokens.admin.refresh_token})).data;
    await request("admin/dashboard","GET",undefined,rotated.access_token);
    const blocked=credentials.find(account=>account.login==="customer").user_id;
    await db.query("UPDATE users SET blocked=true WHERE id=$1",[blocked]);
    try {await login(demoAccounts[3],undefined,403);await request("profile","GET",undefined,tokens.customer.access_token,401);}
    finally {await db.query("UPDATE users SET blocked=false WHERE id=$1",[blocked]);}
    await request("auth/logout","POST",{},tokens.seller.access_token);
    await request("profile","GET",undefined,tokens.seller.access_token,401);
    // Keep all eleven attempts in the same PostgreSQL minute bucket.
    const {rows:[clock]}=await db.query("SELECT extract(second FROM clock_timestamp())::float8 AS seconds");
    if(clock.seconds>50)await new Promise(resolve=>setTimeout(resolve,(60-clock.seconds)*1000+100));
    for(let attempt=0;attempt<10;attempt++)await login({login:"rate-test-user",password:"incorrect-password"},undefined,401);
    assert.equal((await login({login:"rate-test-user",password:"incorrect-password"},undefined,429)).error.code,"RATE_LIMIT");
    console.log("PASS D2 password failures counted, refresh rotation, logout, blocked accounts and login rate limit");

    process.env.DEMO_AUTH_ENABLED="false";
    await request("profile","GET",undefined,rotated.access_token,401);
    await request("auth/refresh","POST",{refresh_token:rotated.refresh_token},undefined,401);
    process.env.DEMO_AUTH_ENABLED="true";process.env.NODE_ENV="production";
    assert.equal((await request("auth/config")).data.mode,"otp");
    await login(demoAccounts[0],undefined,404);
    await request("profile","GET",undefined,rotated.access_token,401);
    await request("auth/refresh","POST",{refresh_token:rotated.refresh_token},undefined,401);
    await assert.rejects(provisionDemoAccounts(db));
    process.env.NODE_ENV="test";
    console.log("PASS D3 production or disabled demo mode rejects login and existing demo access/refresh tokens");

    if(browserEnabled)await demoBrowser(base);
  } finally {
    if(previousFlag===undefined)delete process.env.DEMO_AUTH_ENABLED;else process.env.DEMO_AUTH_ENABLED=previousFlag;
    process.env.NODE_ENV=previousEnv;
  }
}
async function demoBrowser(base) {
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
  try {
    for(const account of demoAccounts) {
      const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true});
      const page=await context.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));
      try {
        await page.goto(base+"/#profile");
        await page.getByLabel("Login",{exact:true}).fill(account.login);
        await page.getByLabel("Parol",{exact:true}).fill("wrong-password");
        await page.getByRole("button",{name:"Kirish",exact:true}).click();
        await page.getByText("Login yoki parol noto‘g‘ri.",{exact:true}).waitFor();
        assert.equal(await page.getByRole("button",{name:"Kod olish",exact:true}).count(),0);
        await page.getByLabel("Parol",{exact:true}).fill(account.password);
        await page.getByLabel("Parol",{exact:true}).press("Enter");
        if(account.login==="seller"){
          await page.locator('.cabinet-panel[data-tab="Dashboard"]').waitFor();
          await page.locator(".workspace-toggle").click();
        }
        if(account.login==="admin") {
          await page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor();
          await page.locator(".workspace-toggle").click();
          await page.getByRole("button",{name:"Yetkazish tarifi",exact:true}).waitFor();
          assert.equal(await page.getByRole("button",{name:"MFA tasdiqlash",exact:true}).count(),0);
        } else if(account.login==="moderator") {
          await page.getByRole("heading",{name:"Moderator paneli",exact:true}).waitFor();
          await page.getByRole("heading",{name:"Mahsulot moderatsiyasi",exact:true}).waitFor();
          await page.locator(".workspace-toggle").click();
          assert.equal(await page.getByRole("button",{name:"Yetkazish tarifi",exact:true}).count(),0);
        } else if(account.login==="seller")await page.getByRole("button",{name:"Mahsulot qo‘shish",exact:true}).waitFor();
        else if(account.login==="courier")await page.locator(".delivery-tools").waitFor();
        else await page.getByRole("button",{name:"Profilni saqlash",exact:true}).waitFor();
        await page.screenshot({path:"docs/stage-reports/evidence/demo-"+account.login+"-mobile.png"});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        const shopper=account.login==="customer";
        const shopControls=page.locator("#search:visible, .mobile:visible, .departments:visible, .shop-link[href='/']:visible");
        assert.equal(await shopControls.count()>0,shopper,account.login);
        if(!shopper){
          await page.goto(base+"/#checkout");
          if(account.login==="courier"){
            await page.locator(".delivery-tools").waitFor();
            await page.locator(".delivery-tools button").first().click();
            await page.locator(".identity").waitFor();
          } else {
            await page.locator(".workspace-toggle").waitFor();
            assert.equal(new URL(page.url()).pathname,account.login==="seller"?"/seller":"/admin");
          }
          assert.equal(await shopControls.count(),0);
        }
        await page.reload();
        if(account.login==="courier")await page.getByRole("button",{name:"Kuryer kabineti",exact:true}).waitFor();
        if(account.role!=="CUSTOMER"){
          await page.locator(".cabinet-panel[data-tab]").waitFor();
          await page.locator(".workspace-toggle").click();
        }
        const logout=page.getByRole("button",{name:account.role==="CUSTOMER"?"Chiqish":"Hisobdan chiqish",exact:true});
        await logout.waitFor();
        const loggedOut=page.waitForURL(url=>url.pathname==="/"&&url.hash==="#profile");
        await logout.click();await loggedOut;
        await page.getByLabel("Parol",{exact:true}).waitFor();
        assert.deepEqual(errors,[]);
      } finally {await context.close();}
    }
    console.log("PASS D4 five mobile demo accounts, Enter login, redirects, moderator scope, reload and logout");
  } finally {await browser.close();}
}
