import assert from "node:assert/strict";

export async function stage1Browser(browser, base, adminToken) {
  const errors=[];
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true});
  const customer=await context.newPage();
  const admin=await browser.newPage({viewport:{width:1440,height:1000}});
  // Keep browser regressions deterministic and avoid consuming public tile service quota.
  for(const page of [customer,admin])await page.route("https://tile.openstreetmap.org/**",route=>route.fulfill({status:200,contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWWQAAAAASUVORK5CYII=","base64")}));
  for(const page of [customer,admin]) page.on("pageerror",e=>errors.push(e.message));
  const response=(page,path)=>page.waitForResponse(r=>r.url().includes("/api/v1/")&&r.url().includes(path)&&r.request().method()==="POST");
  async function submit(page,name,fill,within=page) {
    const button=within.getByRole("button",{name,exact:true});
    const form=button.locator("xpath=ancestor::form");
    for(const [label,value] of Object.entries(fill)) await form.getByLabel(label,{exact:true}).fill(value);
    const invalid=await form.evaluate(form=>Array.from(form.elements).filter(field=>field.willValidate&&!field.checkValidity()).map(field=>({name:field.name,message:field.validationMessage})));
    assert.deepEqual(invalid,[],name+" invalid fields");
    await button.click();
    await page.waitForFunction(() => document.querySelector("#status").textContent !== "Saqlanmoqda…");
    assert.equal(await page.locator("#status").textContent(), "Saqlandi", name + " save result");
  }
  async function tab(page,name) {
    if(page.viewportSize().width<=850)await page.locator(".workspace-toggle").click();
    await page.getByRole("button",{name,exact:true}).first().click();
    await page.getByRole("heading",{name,exact:true}).waitFor();
  }
  async function checkout(address) {
    await customer.getByRole("button",{name:"Buyurtma berish",exact:true}).click();
    await customer.getByLabel("Yetkazish manzili",{exact:true}).fill(address);
    const destinationMap=customer.getByRole("region",{name:"Yetkazish manzili xaritasi",exact:true});
    await destinationMap.locator(".leaflet-tile-pane").waitFor({state:"attached"});
    await destinationMap.click({position:{x:160,y:150}});
    assert.ok(await customer.getByLabel("Yetkazish nuqtasi kengligi",{exact:true}).inputValue());
    await customer.getByRole("button",{name:"Yetkazish haqini hisoblash",exact:true}).click();
    await customer.getByText("Qabul qilganda jami: 144 875 so‘m",{exact:true}).waitFor();
    const confirmation=response(customer,"/checkout");
    await customer.getByRole("button",{name:"Buyurtmani tasdiqlash",exact:true}).click();
    const result=await confirmation;
    assert.equal(result.status(),200);
    return (await result.json()).data;
  }
  async function openAdminOrder(id) {
    await admin.goto(base+"/admin");await tab(admin,"Buyurtmalar");
    const search=admin.locator(".cabinet-panel input[type=search]");
    await search.fill("QA_NO_RESULT_20261218");
    await admin.getByText("Natija topilmadi.",{exact:true}).waitFor();
    assert.equal(await admin.locator(".admin-record-order").count(),0);
    await search.fill(id.slice(0,8));
    await search.press("Enter");
    const entry=admin.locator("article").filter({has:admin.getByRole("heading",{name:"Buyurtma "+id.slice(0,8),exact:true})});
    await entry.getByRole("button",{name:"Buyurtma tafsiloti",exact:true}).click();
  }
  try {
    await customer.goto(base+"/#profile");
    await customer.getByLabel("Telefon (+998…)",{exact:true}).fill("+998000000002");
    let ready=response(customer,"auth/otp");
    await customer.getByRole("button",{name:"Kod olish",exact:true}).click();
    const otp=await (await ready).json();
    await customer.getByLabel("SMS kodi",{exact:true}).fill(otp.data.development_code);
    ready=response(customer,"auth/verify");
    await customer.getByRole("button",{name:"Kirish",exact:true}).click();await ready;
    await customer.getByRole("button",{name:"Profilni saqlash",exact:true}).waitFor();
    await customer.getByLabel("Ism",{exact:true}).fill("Brauzer sotuvchisi");
    await customer.getByRole("button",{name:"Profilni saqlash",exact:true}).click();
    await customer.getByText("Sotuvchi bo‘lish",{exact:true}).click();
    await customer.getByLabel("Do‘kon nomi",{exact:true}).fill("Brauzer do‘koni");
    await customer.getByLabel("Manzil",{exact:true}).fill("Andijon brauzer manzili");
    ready=response(customer,"applications");
    await customer.getByRole("button",{name:"Sotuvchi arizasini yuborish",exact:true}).click();await ready;

    await admin.goto(base);
    await admin.evaluate(token=>sessionStorage.setItem("access",token),adminToken);
    await admin.goto(base+"/admin");await tab(admin,"Arizalar");
    const application=admin.locator("article").filter({has:admin.getByRole("heading",{name:"Brauzer do‘koni",exact:true})});
    ready=response(admin,"admin/applications/");
    await application.getByRole("button",{name:"Tasdiqlash",exact:true}).click();await ready;

    await customer.goto(base+"/seller");await tab(customer,"Mahsulot qo‘shish");
    ready=response(customer,"/products");
    await submit(customer,"Saqlash",{"Nomi":"Brauzer polo","Tavsif":"Brauzerda yaratilgan paxta polo","Material":"Paxta"});
    const product=(await (await ready).json()).data;
    await tab(customer,"Mahsulotlar");
    let card=customer.locator("article").filter({has:customer.getByRole("heading",{name:"Brauzer polo",exact:true})});
    if(!await card.locator(".product-tools").evaluate(n=>n.open))await card.locator(".product-tools>summary").click();
    await card.locator("details:not(.product-tools)").filter({hasText:"Variant qo‘shish"}).locator("summary").click();
    ready=response(customer,"/variants");
    await submit(customer,"Variant qo‘shish",{"SKU":"BROWSER-M","Rang":"Oq","O‘lcham":"M","Narx, UZS":"125000"},card);await ready;
    // Saving must finish refreshing the list before the next file is selected.
    const productList = "**/api/v1/seller/*/products?*";
    const slowRefresh = async route => {
      await new Promise(resolve => setTimeout(resolve, 200));
      await route.continue();
    };
    await customer.route(productList, slowRefresh);
    if(!await card.locator(".product-tools").evaluate(n=>n.open))await card.locator(".product-tools>summary").click();
    await card.locator("details:not(.product-tools)").filter({hasText:"O‘lcham jadvalini boshqarish"}).locator("summary").click();
    ready=response(customer,"/size-chart");
    await submit(customer,"O‘lcham jadvaliga qo‘shish",{"O‘lcham":"M","Ko‘krak aylanasi, sm":"96"},card);await ready;
    await customer.unroute(productList, slowRefresh);
    if(!await card.locator(".product-tools").evaluate(n=>n.open))await card.locator(".product-tools>summary").click();
    await card.locator("details:not(.product-tools)").filter({hasText:"Mahsulot surati va kiyib ko‘rish sozlamalari"}).locator("summary").click();
    await card.getByLabel("Mahsulot surati",{exact:true}).setInputFiles("dist/images/tee.jpg");
    assert.equal(await card.getByLabel("Mahsulot surati",{exact:true}).evaluate(input => input.files.length),1);
    ready=response(customer,"/images");await card.getByRole("button",{name:"Suratni yuklash",exact:true}).click();await ready;
    if(!await card.locator(".product-tools").evaluate(n=>n.open))await card.locator(".product-tools>summary").click();
    await card.locator("details:not(.product-tools)").filter({hasText:"Qo‘shimcha surat va variant galereyasi"}).locator("summary").click();
    await card.getByRole("button",{name:"Suratlar va variant galereyasi",exact:true}).click();
    await card.getByLabel("Surat varianti",{exact:true}).selectOption({label:"BROWSER-M · Oq · M"});
    await card.getByLabel("Variant surati",{exact:true}).setInputFiles("dist/images/jacket.jpg");
    ready=response(customer,"/images");await card.getByRole("button",{name:"Variant suratini yuklash",exact:true}).click();await ready;
    await card.locator("section article img").nth(1).waitFor();

    await tab(customer,"Ombor");ready=response(customer,"/inventory");
    await submit(customer,"Qoldiqni yangilash",{"O‘zgarish (+/−)":"5","Sabab":"Brauzer kirimi"});await ready;
    await tab(customer,"Qoldiq harakatlari");await customer.getByText("Brauzer kirimi · 5 → 5",{exact:true}).waitFor();
    await tab(customer,"Do‘kon sozlamalari");
    await customer.getByLabel("Dushanba ishlaydi",{exact:true}).check();
    ready=response(customer,"/settings");
    await submit(customer,"Saqlash",{"Do‘kon nomi":"Brauzer do‘koni","Hudud":"Andijon","Telefon":"+998000000002","Tavsif":"Brauzer sinov do‘koni"});await ready;
    await tab(customer,"Logotip va banner");
    await customer.getByLabel("Logotip",{exact:true}).setInputFiles("dist/images/tee.jpg");
    ready=response(customer,"/artwork");await customer.getByRole("button",{name:"Logotip yuklash",exact:true}).click();await ready;
    await tab(customer,"Variantlarni tahrirlash");ready=response(customer,"/variant-edit");
    await submit(customer,"Variantni saqlash",{"Narx":"130000"});await ready;
    await tab(customer,"Mahsulotlar");
    card=customer.locator("article").filter({has:customer.getByRole("heading",{name:"Brauzer polo",exact:true})});
    ready=response(customer,"/submit");await card.getByRole("button",{name:"Moderatsiyaga yuborish",exact:true}).click();await ready;

    await tab(admin,"Mahsulot moderatsiyasi");
    const moderated=admin.locator("article").filter({has:admin.getByRole("heading",{name:"Brauzer polo",exact:true})});
    ready=response(admin,"admin/moderation/");await moderated.getByRole("button",{name:"Tasdiqlash",exact:true}).click();await ready;
    ready=response(admin,"admin/moderation/");await moderated.getByRole("button",{name:"Nashr qilish",exact:true}).click();await ready;
    await tab(admin,"RUBASHKA ombori");
    const source=admin.getByLabel("Omborga olinadigan mahsulot",{exact:true});
    const sourceId=await source.locator("option").filter({hasText:"BROWSER-M"}).getAttribute("value");
    await source.selectOption(sourceId);
    await submit(admin,"Omborga qabul qilish",{"Qabul miqdori":"5","Kirim izohi":"Brauzer: RUBASHKA omboriga keldi"});
    await tab(admin,"Yetkazish tarifi");
    const hubMap=admin.getByRole("region",{name:"Ombor xaritasi",exact:true});
    await hubMap.locator(".leaflet-tile-pane").waitFor({state:"attached"});
    await hubMap.click({position:{x:180,y:150}});
    const hubLatitude=await admin.getByLabel("Ombor kengligi",{exact:true}).inputValue();
    const hubLongitude=await admin.getByLabel("Ombor uzunligi",{exact:true}).inputValue();
    assert.ok(hubLatitude&&hubLongitude);
    await submit(admin,"Tarifni saqlash",{"RUBASHKA ombori manzili":"Synthetic browser hub","1 km narxi, UZS":"3500","Minimal yetkazish haqi, UZS":"0"});
    await tab(admin,"Dashboard");await tab(admin,"Yetkazish tarifi");
    assert.equal(Number(await admin.getByLabel("Ombor kengligi",{exact:true}).inputValue()),Number(hubLatitude));
    assert.equal(Number(await admin.getByLabel("Ombor uzunligi",{exact:true}).inputValue()),Number(hubLongitude));
    await admin.getByRole("region",{name:"Ombor xaritasi",exact:true}).locator(".leaflet-marker-icon").waitFor();
    await admin.screenshot({path:"docs/stage-reports/evidence/hub-map-admin.png",fullPage:true});

    await customer.goto(base+"/#product?id="+product.id);
    await customer.getByRole("button",{name:"Savatga qo‘shish",exact:true}).waitFor();
    assert.equal(await customer.locator(".product-gallery img").count(),1);
    ready=customer.waitForResponse(r=>r.url().includes("/api/v1/favorites/")&&r.request().method()==="PUT");
    await customer.getByRole("button",{name:"Sevimlilarga",exact:true}).click();await ready;
    ready=customer.waitForResponse(r=>r.url().includes("/api/v1/cart/")&&r.request().method()==="PUT");
    await customer.getByRole("button",{name:"Savatga qo‘shish",exact:true}).click();await ready;
    await customer.getByRole("link",{name:"Savat",exact:true}).click();await customer.getByText("Jami 130 000 so‘m",{exact:true}).waitFor();
    await customer.locator(".cart-line img").first().waitFor();
    await customer.getByRole("button",{name:"Miqdorni oshirish"}).click();
    await customer.getByText("Jami 260 000 so‘m",{exact:true}).waitFor();
    await customer.getByRole("button",{name:"Miqdorni kamaytirish"}).click();
    await customer.getByText("Jami 130 000 so‘m",{exact:true}).waitFor();
    await customer.screenshot({path:"docs/stage-reports/evidence/stage1-cart-mobile.png"});
    const ordered=await checkout("Synthetic browser destination");
    await customer.getByText("Manzil: Synthetic browser destination",{exact:true}).waitFor();
    const cancelBounds=await customer.getByRole("button",{name:"Buyurtmani bekor qilish",exact:true}).boundingBox();
    assert.ok(cancelBounds.height<100,"Order actions must not stretch to the detail height");
    assert.equal(await customer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await customer.screenshot({path:"docs/stage-reports/evidence/warehouse-order-mobile.png"});
    await tab(admin,"Kuryerlar");
    await submit(admin,"Kuryer qo‘shish",{"Kuryer ismi":"Browser Courier","Telefon (+998XXXXXXXXX)":"+998001112235"});
    await admin.getByRole("heading",{name:"Browser Courier",exact:true}).waitFor();
    const driver=await browser.newPage({viewport:{width:390,height:844},isMobile:true});
    driver.on("pageerror",error=>errors.push(error.message));
    await driver.goto(base+"/#profile");
    await driver.getByLabel("Telefon (+998…)",{exact:true}).fill("+998001112233");
    ready=response(driver,"auth/otp");
    await driver.getByRole("button",{name:"Kod olish",exact:true}).click();
    const driverOtp=(await (await ready).json()).data.development_code;
    await driver.getByLabel("SMS kodi",{exact:true}).fill(driverOtp);
    await driver.getByRole("button",{name:"Kirish",exact:true}).click();
    await driver.getByRole("button",{name:"Profilni saqlash",exact:true}).waitFor();
    const driverCard=admin.locator("article").filter({hasText:"Synthetic First"});
    await driverCard.getByRole("button",{name:"Hisobni bog‘lash"}).click();
    await driverCard.getByText("Hisob bog‘langan").waitFor();
    await openAdminOrder(ordered.id);
    await admin.getByRole("button",{name:"Yig‘ishni boshlash",exact:true}).click();
    const picker=admin.getByLabel("Kuryer tanlang",{exact:true});
    await picker.selectOption({label:"Browser Courier · +998001112235"});
    await admin.getByRole("button",{name:"Kuryer tayinlash",exact:true}).click();
    await admin.getByText("Kuryer: Browser Courier · +998001112235",{exact:true}).waitFor();
    await picker.selectOption({label:"Synthetic First · +998001112233"});
    await admin.getByRole("button",{name:"Kuryerni qayta tayinlash",exact:true}).click();
    await admin.getByText("Kuryer: Synthetic First · +998001112233",{exact:true}).waitFor();
    console.log("PASS S2-T12 browser courier registration, assignment and reassignment");
    await admin.getByRole("button",{name:"Kuryerga topshirish",exact:true}).click();
    await admin.getByRole("button",{name:"To‘lov olindi — yakunlash",exact:true}).waitFor();
    await driver.reload();
    await driver.getByRole("button",{name:"Kuryer kabineti",exact:true}).click();
    await driver.getByRole("button",{name:"Yo‘lda",exact:true}).click();
    await driver.locator("p").filter({hasText:"Yo‘lda"}).waitFor();
    await driver.getByRole("button",{name:"Xaridorga topshirildi",exact:true}).click();
    await driver.getByText("Xaridorga topshirildi",{exact:true}).and(driver.locator("p")).waitFor();
    await driver.close();
    await customer.reload();
    await customer.getByText(/· Xaridorga topshirildi/).waitFor();
    await admin.getByRole("button",{name:"To‘lov olindi — yakunlash",exact:true}).click();
    await admin.getByText("To‘lov qabul qilindi",{exact:true}).waitFor();
    await customer.reload();await customer.getByText("To‘lov qabul qilindi",{exact:true}).waitFor();
    console.log("PASS S2-T06 browser receipt, admin hub map persistence, customer map pin, 3500 UZS/km quote, checkout, central fulfillment and COD collection");

    await customer.goto(base+"/#product?id="+product.id);
    const added=customer.waitForResponse(r=>r.url().includes("/api/v1/cart/")&&r.request().method()==="PUT");
    await customer.getByRole("button",{name:"Savatga qo‘shish",exact:true}).click();await added;
    await customer.getByRole("link",{name:"Savat",exact:true}).click();
    const undelivered=await checkout("Synthetic browser return");
    await openAdminOrder(undelivered.id);
    for(const label of ["Yig‘ishni boshlash","Kuryerga topshirish"]) {
      ready=response(admin,"admin/orders/");await admin.getByRole("button",{name:label,exact:true}).click();await ready;
    }
    await admin.getByRole("button",{name:"Omborga jismonan qaytib kelganini qayd etish",exact:true}).click();
    const confirmReturn=admin.getByRole("button",{name:"Omborga qaytganini tasdiqlash",exact:true});
    const receipt=admin.getByRole("checkbox",{name:"Buyurtma mahsulotlari omborga jismonan qaytib kelganini tasdiqlayman.",exact:true});
    const reason=admin.getByLabel("Qaytarish sababi (majburiy)",{exact:true});
    await reason.fill("  ");await receipt.check();assert.equal(await confirmReturn.isDisabled(),true);
    await receipt.uncheck();await reason.fill("Synthetic parcel received");assert.equal(await confirmReturn.isDisabled(),true);
    await receipt.check();
    ready=response(admin,"admin/orders/"+undelivered.id+"/status");await confirmReturn.click();
    const returned=await ready;assert.equal(returned.status(),200);
    assert.deepEqual(returned.request().postDataJSON(),{status:"RETURNED",reason:"Synthetic parcel received"});
    await admin.getByText("Omborga qaytarildi",{exact:true}).waitFor();
    assert.equal(await admin.getByRole("button",{name:"To‘lov olindi — yakunlash",exact:true}).count(),0);
    await customer.reload();
    await customer.getByText("Omborga qaytarildi",{exact:true}).waitFor();
    await customer.getByText("To‘lov olinmadi",{exact:true}).waitFor();
    console.log("PASS S2-T10 browser confirms physical receipt and shows the unpaid return in both order views");
    await customer.goto(base+"/seller");
    await tab(customer,"Hisob-kitob");
    await customer.getByText("Yakunlangan buyurtmalar: 1",{exact:true}).waitFor();
    await tab(customer,"Hisobotlar");
    await customer.getByText("SKU: BROWSER-M",{exact:true}).waitFor();
    await customer.route("**/api/v1/assistant",route=>{
      const data=route.request().method()==="GET"?{enabled:true,provider:"openai"}:{text:"Synthetic style advice"};
      return route.fulfill({json:{success:true,data,meta:{}}});
    });
    await customer.goto(base+"/#ai");
    await customer.getByLabel("Kiyim surati",{exact:true}).setInputFiles("dist/images/tee.jpg");
    const matches=response(customer,"catalog/visual");
    await customer.getByRole("button",{name:"O‘xshash ranglarni topish"}).click();
    const searchResponse=await matches;
    assert.equal(searchResponse.status(),200);
    assert.equal(searchResponse.request().postDataJSON().features.length,48);
    await customer.getByText("Rangi yaqin mahsulotlar",{exact:true}).waitFor();
    await customer.locator("article img").first().waitFor();
    await customer.locator("textarea").fill("Synthetic question");
    await customer.getByRole("checkbox",{name:/OpenAI/}).check();
    await customer.getByRole("button",{name:"Maslahat olish"}).click();
    await customer.getByText("Synthetic style advice").waitFor();
    console.log("PASS S3-T02 mobile courier handoff, seller statements, sales reports and mocked AI form");
    await customer.unroute("**/api/v1/assistant");
    process.env.LIBOS_OFFLINE_DEMO="true";
    const external=[];
    const offlineGuard=route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(base).origin)return route.continue();
      // The demo uses the same map as live checkout. Serve only tiles from the local fixture above.
      if(url.origin==="https://tile.openstreetmap.org" && /^\/\d+\/\d+\/\d+\.png$/.test(url.pathname))return route.fallback();
      external.push(url.origin);
      return route.abort();
    };
    await customer.route("**/*",offlineGuard);
    try {
      await customer.reload();
      await customer.locator("textarea").fill("Issiq havoda sayr");
      await customer.getByRole("button",{name:"Maslahat olish"}).click();
      await customer.getByText(/Issiq havoda paxta/).waitFor();
      await customer.goto(base+"/#product?id="+product.id);
      await customer.getByRole("button",{name:"Virtual kiyib ko‘rish"}).click();
      await customer.locator(".fitting-room canvas").waitFor();
      await customer.getByLabel("Mahalliy kiyim suratini tanlang").setInputFiles("dist/images/tee.jpg");
      await customer.locator(".fitting-advanced summary").click();await customer.getByLabel("Oq fonni shaffof qilish").check();
      await customer.getByLabel("Bo‘y (sm)").fill("182");
      await customer.getByRole("button",{name:"Boshlang‘ich holatga qaytarish"}).click();
      assert.equal(await customer.getByLabel("Bo‘y (sm)").inputValue(),"170");
      assert.ok(await customer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await customer.getByRole("button",{name:"Mahsulotga qaytish"}).click();
      ready=customer.waitForResponse(r=>r.url().includes("/api/v1/cart/")&&r.request().method()==="PUT");
      await customer.getByRole("button",{name:"Savatga qo‘shish",exact:true}).click();
      await ready;
      await customer.getByRole("link",{name:"Savat",exact:true}).click();
      await customer.getByRole("button",{name:"Buyurtma berish",exact:true}).click();
      const demoMap=customer.getByRole("region",{name:"Yetkazish manzili xaritasi",exact:true});
      await demoMap.locator(".leaflet-tile-loaded").first().waitFor();
      await customer.getByRole("button",{name:"Demo manzilni tanlash (Andijon)"}).click();
      await demoMap.locator(".leaflet-marker-icon").waitFor();
      await customer.getByRole("button",{name:"Yetkazish haqini hisoblash"}).click();
      await customer.getByText(/Demo hisob\. Masofa/).waitFor();
      await customer.getByRole("button",{name:"Buyurtmani tasdiqlash"}).click();
      await customer.getByText("Demo yetkazish narxi taxminiy hisoblangan.").waitFor();
      await customer.getByRole("button",{name:"Buyurtmani bekor qilish"}).click();
      await customer.getByText("Bekor qilingan",{exact:true}).waitFor();
      assert.deepEqual(external,[]);
      console.log("PASS LOCAL-03 offline product preview, demo map with mocked tiles, quote, checkout and cancellation");
      await admin.reload();
      await tab(admin,"Demo hisob-kitob");
      const sale=admin.locator("article").filter({hasText:ordered.id.slice(0,8)});
      await sale.getByRole("button",{name:"Demo to‘lovni qayd etish"}).click();
      await sale.getByText("Demo to‘lov qayd etilgan",{exact:true}).waitFor();
      await customer.goto(base+"/seller");
      await tab(customer,"Hisob-kitob");
      await customer.getByText("Demo to‘lov qayd etilgan",{exact:true}).waitFor();
      console.log("PASS LOCAL-02 offline stylist, fitting and admin/seller demo payouts");
    } finally {
      await customer.unroute("**/*",offlineGuard);
      delete process.env.LIBOS_OFFLINE_DEMO;
    }

    await admin.goto(base+"/admin");
    await tab(admin,"Foydalanuvchilar");await admin.getByRole("button",{name:"Keyingi sahifa",exact:true}).click();
    await admin.getByRole("button",{name:"Oldingi sahifa",exact:true}).waitFor();
    await customer.goto(base+"/#catalog?sort=cheap&page=2");
    await customer.locator("article").first().waitFor();
    const sorted=customer.waitForResponse(r=>r.url().includes("/api/v1/catalog?")&&new URL(r.url()).searchParams.get("sort")==="expensive");
    await customer.locator("#sort").selectOption("expensive");await sorted;
    assert.equal(new URLSearchParams(new URL(customer.url()).hash.split("?")[1]).has("page"),false);
    await customer.goBack();await customer.locator("#sort").waitFor();
    await customer.waitForFunction(()=>document.querySelector("#sort").value==="cheap");
    assert.deepEqual(errors,[]);
    console.log("PASS S1-C05 full browser onboarding, seller forms, variant gallery, inventory, moderation, favorites/cart, admin pagination, sort/back navigation");
  } catch(error) {
    console.error("Browser errors: "+JSON.stringify(errors));
    await customer.screenshot({path:"docs/stage-reports/evidence/stage1-failure.png",fullPage:true}).catch(()=>{});
    throw error;
  } finally { await context.close(); await admin.close(); }
}

