import assert from "node:assert/strict";
import http from "node:http";
import {randomUUID} from "node:crypto";

export async function routingFixture() {
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,"http://localhost");
    assert.match(url.pathname,/^\/route\/v1\/driving\//);
    res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify({code:"Ok",routes:[{distance:4250}]}));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  process.env.DELIVERY_ROUTING_URL="http://127.0.0.1:"+server.address().port;
  return {close:()=>new Promise(resolve=>server.close(resolve))};
}
export async function commerceScenarios({base,db,admin,people,stores,variants}) {
  const request=async(path,method="GET",body,token=admin,status=200,key=randomUUID())=>{
    const response=await fetch(base+"/api/v1/"+path,{method,headers:{authorization:"Bearer "+token,"content-type":"application/json","idempotency-key":key},body:body===undefined?undefined:JSON.stringify(body)});
    const json=await response.json();assert.equal(response.status,status,path+" "+JSON.stringify(json.error));return json;
  };
  const login=async phone=>{
    const otp=await request("auth/otp","POST",{phone});
    return (await request("auth/verify","POST",{phone,code:otp.data.development_code})).data.access_token;
  };
  const one=await login("+998009991111"),two=await login("+998009992222");
  const savedEnvironment={...process.env};
  const originalFetch=globalThis.fetch;
  try {
    Object.assign(process.env,{LIBOS_AI_PROVIDER:"openai",LIBOS_AI_LIVE_ENABLED:"true",LIBOS_AI_MODEL:"fixture",OPENAI_API_KEY:"fixture"});
    let sent=0;
    globalThis.fetch=async(url,options)=>{
      if(String(url).startsWith(base+"/"))return originalFetch(url,options);
      assert.equal(url,"https://api.openai.com/v1/responses");
      assert.equal(JSON.parse(options.body).max_output_tokens,400);
      sent++;
      if(sent===2)return Response.json({error:{code:"insufficient_quota"}},{status:429});
      return Response.json({status:"completed",output:[{type:"message",content:[{type:"output_text",text:"Synthetic advice"}]}]});
    };
    const prompt={prompt:"Synthetic outfit",provider:"openai",transferConsent:true};
    await request("assistant","POST",{...prompt,transferConsent:false},one,400);
    await request("assistant","POST",{...prompt,provider:"anthropic"},one,503);
    assert.equal((await request("assistant","POST",prompt,one)).data.text,"Synthetic advice");
    const exhausted=await request("assistant","POST",prompt,one,503);
    assert.equal(exhausted.error.code,"AI_PROVIDER_QUOTA_EXHAUSTED");
    await db.query("UPDATE assistant_usage SET attempts=10 WHERE user_id=(SELECT id FROM users WHERE phone=$1)",["+998009991111"]);
    await request("assistant","POST",prompt,one,429);
    assert.equal(sent,2);
    console.log("PASS AI-T01 consent, provider binding, mocked advice and user quota");
  } finally {
    globalThis.fetch=originalFetch;
    for(const key of ["LIBOS_AI_PROVIDER","LIBOS_AI_LIVE_ENABLED","LIBOS_AI_MODEL","OPENAI_API_KEY"]) {
      if(savedEnvironment[key]===undefined)delete process.env[key];
      else process.env[key]=savedEnvironment[key];
    }
  }
  const otherSeller=await login(people[3].phone);
  const reference=(await db.query("SELECT i.visual_features,i.object_key FROM product_images i JOIN public_products p ON p.id=i.product_id WHERE i.visual_features IS NOT NULL LIMIT 1")).rows[0];
  await request("catalog/visual","POST",{features:[256]},one,400);
  const matches=(await request("catalog/visual","POST",{features:reference.visual_features},one)).data;
  assert.equal(matches[0].image,reference.object_key);
  assert.equal(new Set(matches.map(row=>row.id)).size,matches.length);
  assert.equal((await db.query("SELECT count(*)::int n FROM public_products WHERE id=ANY($1::uuid[])",[matches.map(row=>row.id)])).rows[0].n,matches.length);
  console.log("PASS AI-T02 visual search ranks matching colors and returns unique published products");
  const selected=variants[4],other=variants.find(v=>v.store!==selected.store&&v!==variants[0]);
  await db.query("UPDATE products SET status='PUBLISHED' WHERE id=ANY($1::uuid[])",[[selected.product,other.product]]);
  await db.query("UPDATE warehouse_stock SET on_hand_qty=20,reserved_qty=0 WHERE variant_id=ANY($1::uuid[])",[[selected.id,other.id]]);
  const contact={recipient_name:"Synthetic buyer",phone:"+998009991111",address:"Synthetic destination",latitude:40.8,longitude:72.4};
  await request("admin/delivery-config","GET",undefined,one,403);
  await request("checkout/quote","POST",contact,one,503);
  process.env.LIBOS_OFFLINE_DEMO="true";
  try {
    await request("cart/"+selected.id,"PUT",{quantity:1},one);
    const demo=(await request("checkout/quote","POST",contact,one)).data;
    assert.equal(demo.delivery.provider,"DEMO_ESTIMATE");
    assert.equal(demo.delivery.tariff.per_km_uzs,3500);
    assert.ok(Number(demo.delivery_total)>0);
    await request("cart/"+selected.id,"DELETE",undefined,one);
  } finally {delete process.env.LIBOS_OFFLINE_DEMO;}
  await request("admin/delivery-config","POST",{per_km_uzs:2500,minimum_uzs:10000,hub_address:"Synthetic RUBASHKA hub",latitude:40.78,longitude:72.34});
  const quote=async(token=one)=> (await request("checkout/quote","POST",contact,token)).data;
  const add=async(v=selected,quantity=1,token=one)=>request("cart/"+v.id,"PUT",{quantity},token);
  const clear=async token=>{const cart=(await request("cart","GET",undefined,token)).data;for(const line of Object.values(cart.stores).flat())await request("cart/"+line.variant_id,"DELETE",undefined,token);};
  await add();await add(other);
  const source=stores.find(store=>store.id===selected.store);
  const receipt={variant_id:selected.id,location_id:source.location,quantity:1,reason:"Synthetic received parcel"},receiptKey=randomUUID();
  const sourceBefore=(await db.query("SELECT on_hand_qty FROM inventory WHERE variant_id=$1 AND location_id=$2",[selected.id,source.location])).rows[0].on_hand_qty;
  await request("admin/warehouse/receive","POST",receipt,one,403);
  const receipts=await Promise.all([request("admin/warehouse/receive","POST",receipt,admin,200,receiptKey),request("admin/warehouse/receive","POST",receipt,admin,200,receiptKey)]);
  assert.deepEqual(receipts[0].data,receipts[1].data);
  assert.equal((await db.query("SELECT on_hand_qty FROM inventory WHERE variant_id=$1 AND location_id=$2",[selected.id,source.location])).rows[0].on_hand_qty,sourceBefore-1);
  await request("admin/warehouse/receive","POST",{...receipt,quantity:2},admin,409,receiptKey);
  const routingUrl=process.env.DELIVERY_ROUTING_URL;
  try {delete process.env.DELIVERY_ROUTING_URL;await request("checkout/quote","POST",contact,one,503);}
  finally {process.env.DELIVERY_ROUTING_URL=routingUrl;}
  console.log("PASS S2-T08 warehouse receipt replay transfers once; missing tariff/router cannot create a free quote");
  const priced=await quote();
  assert.equal(priced.delivery.distance_meters,4250);assert.equal(priced.delivery_total,"10625");
  assert.equal(BigInt(priced.total),BigInt(priced.products_total)+10625n);
  const key=randomUUID();
  const orders=await Promise.all([request("checkout","POST",{quote_id:priced.id},one,200,key),request("checkout","POST",{quote_id:priced.id},one,200,key)]);
  assert.deepEqual(orders[0].data,orders[1].data);const order=orders[0].data;
  assert.equal(order.groups.length,2);assert.equal(order.payment_status,"UNPAID");
  assert.equal((await request("cart","GET",undefined,one)).data.total,"0");
  await request("checkout","POST",{quote_id:randomUUID()},one,409,key);
  await request("orders/"+order.id,"GET",undefined,two,404);
  await request("orders/"+order.id+"/cancel","POST",{reason:"Foreign buyer"},two,404);
  await request("admin/orders/"+order.id+"/status","POST",{status:"COMPLETED",reason:"Skip"},one,403);
  await request("admin/orders/"+order.id+"/status","POST",{status:"COMPLETED",reason:"Skip"},admin,409);
  const ownStore=stores[1].id;
  const sellerOrders=(await request("seller/"+ownStore+"/orders","GET",undefined,otherSeller)).data;
  assert.ok(sellerOrders.every(group=>group.store_id===ownStore&&!Object.hasOwn(group,"phone")));
  await request("seller/"+stores[0].id+"/orders","GET",undefined,otherSeller,403);
  console.log("PASS S2-T01 one hub delivery fee for multiple stores, COD totals, concurrent idempotency, RBAC");

  await db.query("UPDATE product_variants SET price=price+1000 WHERE id=$1",[selected.id]);
  const snapshot=(await request("orders/"+order.id,"GET",undefined,one)).data;
  assert.equal(snapshot.groups.flatMap(group=>group.items).find(item=>item.variant_id===selected.id).unit_price,priced.lines.find(line=>line.variant_id===selected.id).unit_price);
  await request("orders/"+order.id+"/cancel","POST",{reason:"Buyer cancelled"},one);
  await request("orders/"+order.id+"/cancel","POST",{reason:"Buyer cancelled"},one);
  assert.equal((await db.query("SELECT count(*)::int n FROM order_status_history WHERE order_id=$1 AND status='CANCELLED'",[order.id])).rows[0].n,1);
  console.log("PASS S2-T02 immutable prices, cancellation releases reservation once");

  await add();const stale=await quote();
  await db.query("UPDATE product_variants SET price=price+1000 WHERE id=$1",[selected.id]);
  await request("checkout","POST",{quote_id:stale.id},one,409);
  const expired=await quote();await db.query("UPDATE delivery_quotes SET expires_at=now()-interval '1 second' WHERE id=$1",[expired.id]);
  await request("checkout","POST",{quote_id:expired.id},one,409);
  assert.equal((await db.query("SELECT count(*)::int n FROM orders WHERE quote_id=$1",[stale.id])).rows[0].n,0);
  const concurrentQuote=await quote();
  const pg=await import("pg"),editor=new pg.default.Client({connectionString:process.env.DATABASE_URL});
  await editor.connect();
  try {
    await editor.query("BEGIN");
    await editor.query("SELECT id FROM products WHERE id=$1 FOR UPDATE",[selected.product]);
    const checkout=request("checkout","POST",{quote_id:concurrentQuote.id},one,409);
    await new Promise(resolve=>setTimeout(resolve,50));
    await editor.query("UPDATE product_variants SET price=price+1000 WHERE id=$1",[selected.id]);
    await editor.query("COMMIT");await checkout;
  } finally {await editor.query("ROLLBACK");await editor.end();}
  await clear(one);
  console.log("PASS S2-T03 stale price and expired quote rejected without partial orders");

  await add();const rollbackQuote=await quote();const rollbackKey=randomUUID();
  const stockBefore=(await db.query("SELECT on_hand_qty,reserved_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0];
  await db.query("CREATE FUNCTION test_checkout_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic checkout failure'; END $$; CREATE TRIGGER test_checkout_failure BEFORE DELETE ON cart_items FOR EACH ROW EXECUTE FUNCTION test_checkout_failure()");
  try {await request("checkout","POST",{quote_id:rollbackQuote.id},one,500,rollbackKey);}
  finally {await db.query("DROP TRIGGER test_checkout_failure ON cart_items; DROP FUNCTION test_checkout_failure()");}
  assert.deepEqual((await db.query("SELECT on_hand_qty,reserved_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0],stockBefore);
  assert.equal((await db.query("SELECT count(*)::int n FROM orders WHERE quote_id=$1",[rollbackQuote.id])).rows[0].n,0);
  assert.equal((await db.query("SELECT count(*)::int n FROM idempotency_keys WHERE key=$1",[rollbackKey])).rows[0].n,0);
  const retried=(await request("checkout","POST",{quote_id:rollbackQuote.id},one,200,rollbackKey)).data;
  await request("orders/"+retried.id+"/cancel","POST",{reason:"Rollback test cleanup"},one);
  console.log("PASS S2-T07 failure after reservation rolls back order, stock, cart and key; same-key retry succeeds");

  await db.query("UPDATE warehouse_stock SET on_hand_qty=1 WHERE variant_id=$1",[selected.id]);
  await add(selected,1,one);await add(selected,1,two);
  const [q1,q2]=await Promise.all([quote(one),quote(two)]);
  const responses=await Promise.all([one,two].map((token,index)=>fetch(base+"/api/v1/checkout",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json","idempotency-key":randomUUID()},body:JSON.stringify({quote_id:[q1,q2][index].id})})));
  assert.deepEqual(responses.map(response=>response.status).sort(),[200,409]);
  const successful=responses.find(response=>response.status===200);const winner=(await successful.json()).data;
  assert.equal((await db.query("SELECT reserved_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0].reserved_qty,1);
  await db.query("UPDATE orders SET expires_at=now()-interval '1 second' WHERE id=$1",[winner.id]);
  await request("admin/orders/"+winner.id+"/status","POST",{status:"PACKING",reason:"Too late"},admin,409);
  const {expireReservation}=await import(process.env.TEST_BUILD==="1"?"../build/apps/api/commerce.js":"../apps/api/commerce.ts");
  for(let i=0;i<2;i++){await db.query("BEGIN");await expireReservation(db);await db.query("COMMIT");}
  assert.equal((await db.query("SELECT status FROM orders WHERE id=$1",[winner.id])).rows[0].status,"EXPIRED");
  assert.equal((await db.query("SELECT reserved_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0].reserved_qty,0);
  await clear(one);await clear(two);
  console.log("PASS S2-T04 last-item parallel checkout, expiration and repeated worker preserve stock");

  await add();const complete=(await request("checkout","POST",{quote_id:(await quote()).id},one)).data;
  for(const status of ["PACKING","DELIVERING","COMPLETED"])await request("admin/orders/"+complete.id+"/status","POST",{status,reason:"Synthetic fulfillment"});
  await request("admin/orders/"+complete.id+"/status","POST",{status:"COMPLETED",reason:"Retry"});
  const finished=(await request("orders/"+complete.id,"GET",undefined,one)).data;
  assert.equal(finished.payment_status,"COLLECTED");
  const balance=(await db.query("SELECT on_hand_qty,reserved_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0];
  assert.deepEqual(balance,{on_hand_qty:0,reserved_qty:0});
  await request("orders/"+complete.id+"/cancel","POST",{reason:"Late cancellation"},one,409);
  const returnedStatus={status:"RETURNED",reason:"  Parcel received back at the hub  "};
  await request("admin/orders/"+complete.id+"/status","POST",returnedStatus,admin,409);
  console.log("PASS S2-T05 central fulfillment and COD collection consume stock once; terminal orders immutable");

  await db.query("UPDATE warehouse_stock SET on_hand_qty=1 WHERE variant_id=$1",[selected.id]);
  await add();
  const pendingReturn=(await request("checkout","POST",{quote_id:(await quote()).id},one)).data;
  const adminStatus="admin/orders/"+pendingReturn.id+"/status";
  const assignment="admin/orders/"+pendingReturn.id+"/courier";
  const courier={name:"Synthetic First",phone:"+998001112233"};
  await request("admin/couriers","GET",undefined,one,403);
  await request("admin/couriers","POST",courier,one,403);
  await request("admin/couriers","POST",{...courier,phone:"+9980"},admin,400);
  const first=(await request("admin/couriers","POST",courier)).data;
  await request("admin/couriers","POST",courier,admin,409);
  const second=(await request("admin/couriers","POST",{name:"Synthetic Second",phone:"+998001112234"})).data;
  const link="admin/couriers/"+second.id+"/link";
  await request(link,"POST",{},admin,404);
  const driver=await login(second.phone);
  await request(link,"POST",{},driver,403);
  await request("courier/orders","GET",undefined,driver,403);
  await Promise.all([request(link,"POST",{}),request(link,"POST",{})]);
  assert.equal((await request("profile","GET",undefined,driver)).data.is_courier,true);
  const match=await request("admin/couriers?q=first&limit=1");
  assert.equal(match.meta.total,1);
  assert.equal(match.data[0].id,first.id);
  await request(assignment,"POST",{courier_id:first.id},admin,409);
  await request(adminStatus,"POST",returnedStatus,admin,409);
  await request(adminStatus,"POST",{status:"PACKING",reason:"Synthetic packing"});
  await request(assignment,"POST",{courier_id:first.id},one,403);
  await request(assignment,"POST",{courier_id:randomUUID()},admin,404);
  const assign=person=>request(assignment,"POST",{courier_id:person.id});
  await Promise.all([assign(first),assign(first)]);
  assert.equal((await assign(second)).data.courier.id,second.id);
  const history=await db.query("SELECT courier_id,actor_id FROM courier_assignment_history WHERE order_id=$1 ORDER BY created_at",[pendingReturn.id]);
  assert.deepEqual(history.rows.map(row=>row.courier_id),[first.id,second.id]);
  assert.ok(history.rows.every(row=>row.actor_id));
  const buyerOrder=(await request("orders/"+pendingReturn.id,"GET",undefined,one)).data;
  assert.equal(Object.hasOwn(buyerOrder,"courier"),false);
  await request(adminStatus,"POST",{status:"DELIVERING",reason:"Synthetic handoff"});
  await request(assignment,"POST",{courier_id:first.id},admin,409);
  assert.equal((await request("admin/orders/"+pendingReturn.id)).data.courier.id,second.id);
  console.log("PASS S2-T11 courier roster, permissions, replay, reassignment history, privacy and handoff lock");
  const eventPath="courier/orders/"+pendingReturn.id+"/event";
  const active=(await request("courier/orders","GET",undefined,driver)).data;
  assert.deepEqual(active.map(row=>row.id),[pendingReturn.id]);
  await request(eventPath,"POST",{event:"EN_ROUTE"},one,404);
  await Promise.all([1,2].map(()=>request(eventPath,"POST",{event:"EN_ROUTE"},driver)));
  await request(eventPath,"POST",{event:"FAILED"},driver,400);
  await request(eventPath,"POST",{event:"FAILED",reason:"Private note"},driver);
  const tracked=(await request("orders/"+pendingReturn.id,"GET",undefined,one)).data;
  assert.deepEqual(tracked.tracking.map(row=>row.event),["EN_ROUTE","FAILED"]);
  assert.ok(tracked.tracking.every(row=>!Object.hasOwn(row,"reason")));
  assert.equal((await request("admin/orders/"+pendingReturn.id)).data.tracking.at(-1).reason,"Private note");
  assert.equal(tracked.payment_status,"UNPAID");
  await request(adminStatus,"POST",returnedStatus,one,403);
  await request(adminStatus,"POST",{status:"RETURNED",reason:"   "},admin,400);
  await request("orders/"+pendingReturn.id+"/cancel","POST",{reason:"In transit"},one,409);
  const held=(await db.query("SELECT on_hand_qty,reserved_qty,available_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0];
  assert.deepEqual(held,{on_hand_qty:1,reserved_qty:1,available_qty:0});
  const returns=await Promise.all([request(adminStatus,"POST",returnedStatus),request(adminStatus,"POST",returnedStatus)]);
  assert.deepEqual(returns[0].data,returns[1].data);
  const returned=(await request("orders/"+pendingReturn.id,"GET",undefined,one)).data;
  assert.equal(returned.status,"RETURNED");
  assert.equal(returned.payment_status,"UNPAID");
  assert.deepEqual(returned.history.filter(event=>event.status==="RETURNED").map(event=>event.reason),[returnedStatus.reason.trim()]);
  const released=(await db.query("SELECT on_hand_qty,reserved_qty,available_qty FROM warehouse_stock WHERE variant_id=$1",[selected.id])).rows[0];
  assert.deepEqual(released,{on_hand_qty:1,reserved_qty:0,available_qty:1});
  assert.equal((await db.query("SELECT status FROM stock_reservations WHERE order_id=$1",[pendingReturn.id])).rows[0].status,"RELEASED");
  assert.equal((await db.query("SELECT count(*)::int n FROM outbox_events WHERE topic='order.status' AND payload->>'order_id'=$1 AND payload->>'status'='RETURNED'",[pendingReturn.id])).rows[0].n,1);
  await request(adminStatus,"POST",{status:"COMPLETED",reason:"Late COD"},admin,409);
  console.log("PASS S2-T09 physical return releases the held stock once, records receipt, and keeps COD unpaid");
  assert.equal((await request("courier/orders","GET",undefined,driver)).data.length,0);
  await request(eventPath,"POST",{event:"HANDED_OVER"},driver,409);
  console.log("PASS S2-T13 linked courier, active scope, event replay, private failure note and terminal access");
  const sales="seller/"+ownStore+"/settlements";
  await request("seller/"+stores[0].id+"/settlements/summary","GET",undefined,otherSeller,403);
  const report=(await request(sales+"/summary","GET",undefined,otherSeller)).data;
  assert.deepEqual(report,{orders:1,gross:finished.products_total});
  const totals=(await request("seller/"+ownStore+"/reports","GET",undefined,otherSeller)).data;
  assert.equal(totals.months[0].gross,report.gross);
  assert.equal(totals.products[0].gross,report.gross);
  assert.equal(totals.products[0].quantity,1);
  assert.deepEqual((await request(sales,"GET",undefined,otherSeller)).data.map(row=>row.order_id),[complete.id]);
  console.log("PASS S3-T01 store-scoped collected sales exclude delivery, cancelled and returned orders");
  await request("admin/settlements","GET",undefined,admin,404);
  process.env.LIBOS_OFFLINE_DEMO="true";
  try {
    await request("admin/settlements","GET",undefined,one,403);
    const groups=(await request("admin/settlements")).data;
    assert.equal(groups.length,1);
    assert.equal(groups[0].order_id,complete.id);
    const record="admin/settlements/"+groups[0].id+"/record";
    await Promise.all([request(record,"POST",{}),request(record,"POST",{})]);
    assert.equal((await request(sales,"GET",undefined,otherSeller)).data[0].recorded,true);
    assert.equal((await db.query("SELECT count(*)::int n FROM demo_settlements")).rows[0].n,1);
    console.log("PASS LOCAL-01 demo tariff and idempotent seller payout simulation");
  } finally {delete process.env.LIBOS_OFFLINE_DEMO;}

  // Restore a synthetic catalog stock for the existing browser suite.
  await db.query("UPDATE warehouse_stock SET on_hand_qty=10 WHERE variant_id=ANY($1::uuid[])",[[selected.id,other.id]]);
}
