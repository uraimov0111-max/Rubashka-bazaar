import { check, ApiError, type Body } from "./core.ts";

export interface Point { latitude: number; longitude: number }
export interface DeliveryConfig {
  per_km_uzs: number;
  minimum_uzs: number;
  hub_address: string;
  latitude: number;
  longitude: number;
}
export const offlineDemoEnabled=()=>process.env.LIBOS_OFFLINE_DEMO==="true"&&["development","test"].includes(process.env.NODE_ENV||"");
export const demoHub:DeliveryConfig={per_km_uzs:3500,minimum_uzs:0,hub_address:"Andijon, sinov ombori",latitude:40.7821,longitude:72.3442};
export function point(body: Body): Point {
  check(typeof body.latitude === "number" && Number.isFinite(body.latitude) && Math.abs(body.latitude)<=90 &&
    typeof body.longitude === "number" && Number.isFinite(body.longitude) && Math.abs(body.longitude)<=180,400,"INVALID_COORDINATES");
  return {latitude:body.latitude,longitude:body.longitude};
}
export function deliveryConfig(value: unknown): DeliveryConfig {
  check(value && typeof value === "object" && !Array.isArray(value),503,"DELIVERY_NOT_CONFIGURED");
  const b=value as Body;
  check(typeof b.hub_address === "string" && b.hub_address.trim().length>0 &&
    typeof b.latitude === "number" && typeof b.longitude === "number",503,"DELIVERY_NOT_CONFIGURED");
  check(Number.isSafeInteger(b.per_km_uzs) && Number(b.per_km_uzs)>0 && Number(b.per_km_uzs)<=1000000 &&
    Number.isSafeInteger(b.minimum_uzs) && Number(b.minimum_uzs)>=0 && Number(b.minimum_uzs)<=10000000 &&
    typeof b.hub_address === "string" && b.hub_address.trim().length>0 && b.hub_address.length<=1000,400,"INVALID_DELIVERY_CONFIG");
  return {per_km_uzs:Number(b.per_km_uzs),minimum_uzs:Number(b.minimum_uzs),hub_address:b.hub_address.trim(),...point(b)};
}
export function deliveryPrice(meters: number, tariff: Pick<DeliveryConfig,"per_km_uzs"|"minimum_uzs">) {
  check(Number.isFinite(meters) && meters>=0 && meters<=10000000,422,"DELIVERY_NO_ROUTE");
  const distance_meters=Math.ceil(meters);
  const calculated=(BigInt(distance_meters)*BigInt(tariff.per_km_uzs)+999n)/1000n;
  return {distance_meters,fee_uzs:(calculated>BigInt(tariff.minimum_uzs)?calculated:BigInt(tariff.minimum_uzs)).toString()};
}
// OSRM returns driving-route distance in meters. No straight-line fallback is used.
export async function drivingDistance(origin: Point, destination: Point, send: typeof fetch = fetch) {
  const endpoint=process.env.DELIVERY_ROUTING_URL;
  check(endpoint,503,"ROUTING_NOT_CONFIGURED");
  let base: URL;
  try { base=new URL(endpoint); } catch { throw new ApiError(503,"ROUTING_NOT_CONFIGURED"); }
  check(!base.username && !base.password && !base.search && !base.hash && (base.protocol==="https:" ||
    (["development","test"].includes(process.env.NODE_ENV||"") && base.protocol==="http:" && base.hostname==="127.0.0.1")),503,"ROUTING_NOT_CONFIGURED");
  const coordinate=(p:Point)=>`${p.longitude.toFixed(6)},${p.latitude.toFixed(6)}`;
  base.pathname=base.pathname.replace(/\/$/,"")+`/route/v1/driving/${coordinate(origin)};${coordinate(destination)}`;
  base.search="overview=false&steps=false&alternatives=false&radiuses=1000;1000";
  let result;
  try {
    const response=await send(base,{signal:AbortSignal.timeout(5000),redirect:"error"});
    check(response.ok,503,"ROUTING_UNAVAILABLE");
    result=await response.json();
  } catch { throw new ApiError(503,"ROUTING_UNAVAILABLE"); }
  check(result.code==="Ok" && Array.isArray(result.routes) && result.routes.length>0,422,"DELIVERY_NO_ROUTE");
  const meters=result.routes[0].distance;
  check(typeof meters === "number" && Number.isFinite(meters) && meters>=0 && meters<=10000000,503,"ROUTING_UNAVAILABLE");
  return meters;
}
// This deterministic estimate is synthetic and is only available to local demo/test processes.
export function offlineDemoDistance(origin:Point,destination:Point) {
  const radians=(degrees:number)=>degrees*Math.PI/180;
  const dLat=radians(destination.latitude-origin.latitude),dLon=radians(destination.longitude-origin.longitude);
  const a=Math.sin(dLat/2)**2+Math.cos(radians(origin.latitude))*Math.cos(radians(destination.latitude))*Math.sin(dLon/2)**2;
  const straight=6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
  return Math.ceil(straight*1.35);
}
