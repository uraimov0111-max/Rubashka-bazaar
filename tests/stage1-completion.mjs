import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {readdir} from "node:fs/promises";
export async function completion({base,db,seller,admin,store,product,variant,location,fixture}) {
  async function request(path, method="GET", body, token=seller, key, status=200) {
    const r=await fetch(base+"/api/v1/"+path,{method,headers:{authorization:"Bearer "+token,"content-type":"application/json",...(key?{"idempotency-key":key}:{})},body:body===undefined?undefined:JSON.stringify(body)});
    const result=await r.json();assert.equal(r.status,status,path+" "+JSON.stringify(result.error));return result;
  }
  const route="seller/"+store+"/";
  const body={variant_id:variant,location_id:location,delta:2,reason:"Idempotent kirim"},key=randomUUID();
  const before=Number((await db.query("SELECT on_hand_qty FROM inventory WHERE variant_id=$1 AND location_id=$2",[variant,location])).rows[0].on_hand_qty);
  const [a,b]=await Promise.all([request(route+"inventory","POST",body,seller,key),request(route+"inventory","POST",body,seller,key)]);
  assert.deepEqual(a.data,b.data);
  assert.equal(Number((await db.query("SELECT on_hand_qty FROM inventory WHERE variant_id=$1 AND location_id=$2",[variant,location])).rows[0].on_hand_qty),before+2);
  await request(route+"inventory","POST",{...body,delta:3},seller,key,409);
  await request(route+"inventory","POST",body,seller,undefined,400);
  const reordered={reason:body.reason,delta:body.delta,location_id:location,variant_id:variant};
  await request(route+"inventory","POST",reordered,seller,key);
  console.log("PASS S1-C01 inventory concurrent replay, payload conflict, required key");

  const existing=await db.query("SELECT count(*)::int AS total FROM users WHERE phone LIKE '+998001%'");
  await db.query("INSERT INTO users(phone) SELECT '+998001'||lpad(n::text,6,'0') FROM generate_series(1,125) n");
  const first=await request("admin/users?limit=100&page=1","GET",undefined,admin);
  const second=await request("admin/users?limit=100&page=2","GET",undefined,admin);
  assert.ok(first.meta.total>100);assert.equal(first.data.length,100);assert.ok(second.data.length>0);
  assert.equal(new Set([...first.data,...second.data].map(u=>u.id)).size,first.data.length+second.data.length);
  const empty=await request("admin/users?page=999&limit=100","GET",undefined,admin);
  assert.equal(empty.data.length,0);assert.equal(empty.meta.total,first.meta.total);
  await request("admin/users?limit=101","GET",undefined,admin,undefined,400);
  const filtered=await request("admin/users?q=%2B998001&limit=100","GET",undefined,admin);
  assert.equal(filtered.meta.total,existing.rows[0].total+125);
  await request("catalog?page=zero","GET",undefined,seller,undefined,400);
  const list=await request(route+"products?limit=1");assert.equal(list.meta.total,1);
  console.log("PASS S1-C02 admin and seller pagination, filtering, empty page metadata, input validation");

  await db.query("UPDATE products SET status='DRAFT' WHERE id=$1",[product]);
  const image=await request(route+"images","POST",{product_id:product,variant_id:variant,mime:"image/jpeg",image:fixture.toString("base64"),primary:false});
  const gallery=await request(route+"images?product_id="+product);
  const item=gallery.data.find(i=>i.object_key===image.data.key);
  assert.deepEqual(item.variant_ids,[variant]);
  await request("media/"+image.data.key,"GET",undefined,"",undefined,401);
  const preview=await fetch(base+"/api/v1/media/"+image.data.key,{headers:{authorization:"Bearer "+seller}});assert.equal(preview.status,200);
  await request(route+"image-edit","POST",{product_id:product,image_id:item.id,primary:true,tryon:true});
  assert.equal((await request(route+"images?product_id="+product)).data.filter(i=>i.is_primary).length,1);
  await request(route+"image-delete","POST",{product_id:product,image_id:item.id});
  assert.equal((await request(route+"images?product_id="+product)).data.some(i=>i.id===item.id),false);
  assert.equal((await db.query("SELECT count(*)::int n FROM variant_images WHERE object_key=$1",[image.data.key])).rows[0].n,0);
  console.log("PASS S1-C03 private seller previews, variant gallery, primary selection, deletion");

  const category=await request("admin/categories","POST",{name:"CRUD category"},admin);
  await request("admin/categories/"+category.data.id,"POST",{name:"Renamed category"},admin);
  await request("admin/categories/"+category.data.id,"POST",{delete:true},admin);
  console.log("PASS S1-C04 category CRUD");
  const media=await import(process.env.TEST_BUILD==="1"?"../build/apps/api/media.js":"../apps/api/media.ts");
  const mediaDir=process.env.MEDIA_ROOT+"/public";
  const files=(await readdir(mediaDir)).length;
  await media.withMediaTracking(async()=>{
    await media.productImage({mime:"image/jpeg",image:fixture.toString("base64")});
    await media.rollbackMedia();
  });
  assert.equal((await readdir(mediaDir)).length,files);
  const planned=await media.cleanupMedia(db,false,0);assert.ok(planned.candidates>=2);assert.equal(planned.removed,0);
  const cleaned=await media.cleanupMedia(db,true,0);assert.equal(cleaned.removed,planned.candidates);
  assert.equal((await request(route+"images?product_id="+product)).data.length,1);
  console.log("PASS S1-C06 rollback media cleanup and dry-run/apply orphan sweep preserve referenced objects");
  const {sharedRateLimit}=await import(process.env.TEST_BUILD==="1"?"../build/apps/api/rate-limit.js":"../apps/api/rate-limit.ts");
  const pg=await import("pg");const other=new pg.default.Client({connectionString:process.env.DATABASE_URL});
  await other.connect();
  try {
    await sharedRateLimit(db,"synthetic-worker-1",2);
    await sharedRateLimit(other,"synthetic-worker-1",2);
    await assert.rejects(sharedRateLimit(db,"synthetic-worker-1",2),error=>error.status===429);
    const bucket=(await db.query("SELECT subject,hits FROM rate_limit_buckets LIMIT 1")).rows[0];
    assert.match(bucket.subject,/^[a-f0-9]{64}$/);assert.equal(bucket.hits,3);
  } finally {await other.end();}
  console.log("PASS S1-C07 shared rate limiting persists across independent DB clients");
}
