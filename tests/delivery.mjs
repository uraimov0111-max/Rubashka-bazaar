import test from "node:test";
import assert from "node:assert/strict";
process.env.AUTH_SECRET="test-only-delivery-secret-".repeat(3);
const {deliveryConfig,deliveryPrice,drivingDistance,point}=await import("../apps/api/delivery.ts");
const config={per_km_uzs:2500,minimum_uzs:10000,hub_address:"Synthetic hub",latitude:40.78,longitude:72.34};

test("delivery uses integer UZS, minimum fare, and fractional road kilometers",()=>{
  assert.deepEqual(deliveryPrice(0,config),{distance_meters:0,fee_uzs:"10000"});
  assert.deepEqual(deliveryPrice(4250,config),{distance_meters:4250,fee_uzs:"10625"});
  assert.deepEqual(deliveryPrice(4250.1,config),{distance_meters:4251,fee_uzs:"10628"});
});
test("delivery rejects missing tariffs, invalid money and coordinates",()=>{
  assert.throws(()=>deliveryConfig(null),{message:"DELIVERY_NOT_CONFIGURED"});
  for(const value of [0,-1,1.5,NaN,Infinity])assert.throws(()=>deliveryConfig({...config,per_km_uzs:value}));
  assert.throws(()=>deliveryConfig({...config,minimum_uzs:-1}));
  assert.throws(()=>point({latitude:91,longitude:20}));
  assert.throws(()=>point({latitude:40,longitude:Infinity}));
  for(const distance of [-1,NaN,Infinity,10000001])assert.throws(()=>deliveryPrice(distance,config));
});
test("OSRM sends longitude/latitude and uses route distance without a straight-line fallback",async()=>{
  process.env.NODE_ENV="test";process.env.DELIVERY_ROUTING_URL="https://routing.example.invalid/osrm";
  let sent;
  const meters=await drivingDistance(config,{latitude:40.8,longitude:72.4},async(url,options)=>{
    sent={url:new URL(url),options};return Response.json({code:"Ok",routes:[{distance:4250.1}]});
  });
  assert.equal(meters,4250.1);
  assert.equal(sent.url.pathname,"/osrm/route/v1/driving/72.340000,40.780000;72.400000,40.800000");
  assert.equal(sent.url.searchParams.get("overview"),"false");assert.equal(sent.options.redirect,"error");
});
test("routing failures fail closed and keep provider details private",async()=>{
  process.env.NODE_ENV="production";process.env.DELIVERY_ROUTING_URL="http://127.0.0.1:1234";
  await assert.rejects(drivingDistance(config,config),{message:"ROUTING_NOT_CONFIGURED"});
  process.env.DELIVERY_ROUTING_URL="https://routing.example.invalid";
  await assert.rejects(drivingDistance(config,config,async()=>{throw Error("secret upstream detail");}),{message:"ROUTING_UNAVAILABLE"});
  await assert.rejects(drivingDistance(config,config,async()=>Response.json({code:"NoRoute"})),{message:"DELIVERY_NO_ROUTE"});
  await assert.rejects(drivingDistance(config,config,async()=>Response.json({code:"Ok",routes:[{distance:-1}]})),{message:"ROUTING_UNAVAILABLE"});
});
