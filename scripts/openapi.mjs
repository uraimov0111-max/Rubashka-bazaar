import {readFile,writeFile} from "node:fs/promises";
const file=new URL("../docs/api/openapi.json",import.meta.url);
const doc=JSON.parse(await readFile(file,"utf8"));
const str={type:"string"}, uuid={type:"string",format:"uuid"}, integer={type:"integer",minimum:0,maximum:2147483647}, boolean={type:"boolean"};
const object=(properties,required=[])=>({type:"object",properties,required});
const ref=name=>({$ref:"#/components/schemas/"+name});
const array=items=>({type:"array",items});
const properties={id:uuid,created_at:{type:"string",format:"date-time"}};
const schemas={
  Error:object({success:{type:"boolean",enum:[false]},error:object({code:str,message:str,request_id:uuid},["code","message","request_id"])},["success","error"]),
  PageMeta:object({total:integer,page:{type:"integer",minimum:1},limit:{type:"integer",minimum:1,maximum:100}},["total","page","limit"]),
  User:object({...properties,phone:str,display_name:{type:"string",nullable:true},blocked:boolean,roles:array(str),mfa_verified:boolean,is_demo:boolean}),
  Named:object({...properties,name:str}),
  Store:object({...properties,name:str,region:{type:"string",nullable:true},phone:{type:"string",nullable:true},description:{type:"string",nullable:true},hours:{type:"array",nullable:true,items:object({day:{type:"integer",minimum:1,maximum:7},open:str,close:str})},status:str,addresses:array(str),logo_key:{type:"string",nullable:true},banner_key:{type:"string",nullable:true}}),
  Product:object({...properties,store_id:uuid,category_id:uuid,name:str,description:str,status:str,material:{type:"string",nullable:true},images:array(ref("Image")),variants:array(ref("Variant")),size_chart:array(object({size:str,measurements_cm:{type:"object",additionalProperties:{type:"number"}}}))}),
  CatalogProduct:object({...properties,name:str,store:str,price:{type:"string",pattern:"^[0-9]+$"},image:{type:"string",nullable:true}}),
  Variant:object({...properties,product_id:uuid,sku:str,color:str,size:str,price:{type:"string",pattern:"^[0-9]+$"},sale_price:{type:"string",nullable:true},active:boolean,available_qty:{type:"string"},inventory:array(ref("Inventory"))}),
  Inventory:object({...properties,variant_id:uuid,location_id:uuid,on_hand_qty:integer,reserved_qty:integer,available_qty:integer}),
  Movement:object({...properties,inventory_id:uuid,on_hand_delta:{type:"integer"},reserved_delta:{type:"integer"},resulting_qty:integer,reason:str}),
  Image:object({...properties,product_id:uuid,object_key:str,is_primary:boolean,tryon:boolean,variant_ids:array(uuid)}),
  Location:object({...properties,store_id:uuid,address:str,latitude:{type:"string",nullable:true},longitude:{type:"string",nullable:true}}),
  Application:object({...properties,business_name:str,address:str,status:str,reason:{type:"string",nullable:true}}),
  Tokens:object({access_token:str,refresh_token:str},["access_token","refresh_token"]),
  Session:object({...properties,expires_at:{type:"string",format:"date-time"},revoked_at:{type:"string",format:"date-time",nullable:true}}),
  Cart:object({stores:{type:"object",additionalProperties:array(object({variant_id:uuid,quantity:integer,name:str,store:str,color:str,size:str,price:str,available:boolean,price_changed:boolean}))},total:{type:"string",pattern:"^[0-9]+$"},currency:{type:"string",enum:["UZS"]}},["stores","total","currency"]),
  Audit:object({...properties,actor_id:uuid,action:str,resource_id:{...uuid,nullable:true},request_id:uuid}),
  Setting:object({...properties,name:str,value:{nullable:true}}),
  Flag:object({...properties,name:str,enabled:boolean}),
  DeliveryConfig:object({per_km_uzs:{type:"integer",minimum:1,maximum:1000000},minimum_uzs:{type:"integer",minimum:0,maximum:10000000},hub_address:str,latitude:{type:"number",minimum:-90,maximum:90},longitude:{type:"number",minimum:-180,maximum:180}},["per_km_uzs","minimum_uzs","hub_address","latitude","longitude"]),
  WarehouseStock:object({...properties,store_id:uuid,variant_id:uuid,on_hand_qty:integer,reserved_qty:integer,available_qty:integer,sku:str,name:str}),
  OrderItem:object({...properties,group_id:uuid,store_id:uuid,variant_id:uuid,name:str,sku:str,color:str,size:str,quantity:{type:"integer",minimum:1},unit_price:{type:"string",pattern:"^[0-9]+$"}}),
  OrderGroup:object({...properties,order_id:uuid,store_id:uuid,store_name:str,subtotal:{type:"string",pattern:"^[0-9]+$"},items:array({$ref:"#/components/schemas/OrderItem"})}),
  Order:object({...properties,user_id:uuid,status:{type:"string",enum:["PENDING","PACKING","DELIVERING","COMPLETED","CANCELLED","EXPIRED","RETURNED"]},payment_method:{type:"string",enum:["COD"]},payment_status:{type:"string",enum:["UNPAID","COLLECTED"]},recipient_name:str,phone:str,address_snapshot:object({address:str,latitude:{type:"number"},longitude:{type:"number"}}),delivery_snapshot:{type:"object"},products_total:{type:"string"},delivery_total:{type:"string"},total:{type:"string"},expires_at:{type:"string",format:"date-time"},groups:array({$ref:"#/components/schemas/OrderGroup"}),history:array(object({status:str,created_at:{type:"string",format:"date-time"},reason:str}))}),
  DeliveryQuote:object({id:uuid,expires_at:{type:"string",format:"date-time"},lines:array({type:"object"}),contact:{type:"object"},delivery:object({distance_meters:integer,fee_uzs:{type:"string"},tariff:{$ref:"#/components/schemas/DeliveryConfig"},provider:str,operator:str}),products_total:{type:"string"},delivery_total:{type:"string"},total:{type:"string"},payment_method:{type:"string",enum:["COD"]}}),
};
const product={product_id:uuid};
const variant={...product,sku:str,color:str,size:str,price:integer,sale_price:{...integer,nullable:true}};
const requests={
  "/auth/otp":object({phone:{type:"string",pattern:"^\\+[1-9][0-9]{7,14}$"}},["phone"]),
  "/auth/verify":object({phone:str,code:{type:"string",pattern:"^[0-9]{6}$"}},["phone","code"]),
  "/auth/refresh":object({refresh_token:str},["refresh_token"]),
  "/auth/login":object({login:{type:"string",minLength:3,maxLength:64},password:{type:"string",format:"password",writeOnly:true,maxLength:128}},["login","password"]),
  "/auth/mfa":object({code:{type:"string",pattern:"^[0-9]{6}$"}},["code"]),
  "/profile":object({display_name:str},["display_name"]),
  "/applications":object({name:str,address:str,draft:boolean},["name","address"]),
  "/applications/{id}":object({name:str,address:str,submit:boolean},["name","address"]),
  "/cart/{id}":object({quantity:{type:"integer",minimum:1,maximum:2147483647}},["quantity"]),
  "/seller/{id}/products":object({category_id:uuid,brand_id:{...uuid,nullable:true},name:str,description:str,material:str},["category_id","name","description"]),
  "/seller/{id}/variants":object(variant,["product_id","sku","color","size","price"]),
  "/seller/{id}/variant-edit":object({...variant,variant_id:uuid,active:boolean},["product_id","variant_id","sku","color","size","price","active"]),
  "/seller/{id}/inventory":object({variant_id:uuid,location_id:uuid,delta:{type:"integer",minimum:-2147483647,maximum:2147483647,description:"Nonzero change"},reason:str},["variant_id","location_id","delta","reason"]),
  "/seller/{id}/locations":object({location_id:uuid,address:str,latitude:{type:"number",minimum:-90,maximum:90,nullable:true},longitude:{type:"number",minimum:-180,maximum:180,nullable:true}},["address"]),
  "/seller/{id}/settings":object({name:str,region:str,phone:str,description:str,hours:{type:"string",description:'JSON encoded array: [{"day":1,"open":"09:00","close":"18:00"}]. Open must precede close.'}},["name","region","phone","description"]),
  "/seller/{id}/edit":object({...product,name:str,description:str,category_id:uuid},["product_id","name","description","category_id"]),
  "/seller/{id}/submit":object(product,["product_id"]),
  "/seller/{id}/archive":object(product,["product_id"]),
  "/seller/{id}/size-chart":object({...product,size:str,measurements_cm:{type:"object",minProperties:1,properties:Object.fromEntries(["chest","waist","hip","length","sleeve"].map(k=>[k,{type:"number",exclusiveMinimum:true,minimum:0,exclusiveMaximum:true,maximum:400}])),additionalProperties:false}},["product_id","size","measurements_cm"]),
  "/seller/{id}/images":object({...product,variant_id:{...uuid,nullable:true},mime:{type:"string",enum:["image/jpeg","image/png","image/webp"]},image:{type:"string",format:"byte",maxLength:7000000},primary:boolean,tryon:boolean},["product_id","mime","image"]),
  "/seller/{id}/image-edit":object({...product,image_id:uuid,primary:boolean,tryon:boolean},["product_id","image_id","primary","tryon"]),
  "/seller/{id}/image-delete":object({...product,image_id:uuid},["product_id","image_id"]),
  "/seller/{id}/artwork":object({kind:{type:"string",enum:["logo","banner"]},mime:{type:"string",enum:["image/jpeg","image/png","image/webp"]},image:{type:"string",format:"byte",maxLength:7000000}},["kind","mime","image"]),
  "/admin/users/{id}":object({blocked:boolean},["blocked"]),
  "/admin/stores/{id}":object({status:{type:"string",enum:["ACTIVE","SUSPENDED","ARCHIVED"]}},["status"]),
  "/admin/applications/{id}":object({decision:{type:"string",enum:["APPROVED","REJECTED","UNDER_REVIEW"]},reason:str},["decision"]),
  "/admin/moderation/{id}":object({decision:{type:"string",enum:["APPROVED","REJECTED","PUBLISHED"]},reason:str},["decision"]),
  "/admin/settings":object({name:str,value:{}},["name","value"]),
  "/admin/flags":object({name:str,enabled:boolean},["name","enabled"]),
  "/admin/delivery-config":ref("DeliveryConfig"),
  "/admin/warehouse/receive":object({variant_id:uuid,location_id:uuid,quantity:{type:"integer",minimum:1,maximum:2147483647},reason:str},["variant_id","location_id","quantity","reason"]),
  "/checkout/quote":object({recipient_name:{type:"string",maxLength:100},phone:{type:"string",pattern:"^\\+[1-9][0-9]{7,14}$"},address:{type:"string",maxLength:1000},latitude:{type:"number",minimum:-90,maximum:90},longitude:{type:"number",minimum:-180,maximum:180}},["recipient_name","phone","address","latitude","longitude"]),
  "/checkout":object({quote_id:uuid},["quote_id"]),
  "/orders/{id}/cancel":object({reason:{type:"string",maxLength:500}},["reason"]),
  "/admin/orders/{id}/status":object({status:{type:"string",enum:["PACKING","DELIVERING","COMPLETED","CANCELLED","RETURNED"],description:"Confirm RETURNED from DELIVERING only after the unpaid parcel is physically received at the warehouse."},reason:{type:"string",minLength:1,maxLength:500,pattern:"\\S",description:"For RETURNED, record the physical warehouse receipt."}},["status","reason"]),
};
const courierFields={name:{type:"string",minLength:1,maxLength:100,pattern:"\\S"},phone:{type:"string",pattern:"^\\+998[0-9]{9}$"}};
schemas.Courier=object({...properties,...courierFields},["id","name","phone"]);
schemas.AdminOrder={allOf:[ref("Order"),object({courier:{...schemas.Courier,nullable:true}},["courier"])]};
requests["/admin/couriers"]=object(courierFields,["name","phone"]);
requests["/admin/orders/{id}/courier"]=object({courier_id:uuid},["courier_id"]);
doc.paths["/admin/couriers"]={get:{summary:"Search couriers by name or phone (admin MFA)"},post:{summary:"Register a courier (admin MFA)"}};
doc.paths["/admin/orders/{id}/courier"]={post:{summary:"Assign or replace the courier during PACKING (admin MFA)"}};
doc.paths["/auth/config"]={get:{summary:"Active login mode: demo password or OTP"}};
doc.paths["/auth/login"]={post:{summary:"Password login for explicitly enabled development/test demo accounts"}};
for(const [path,methods] of Object.entries({"/checkout/quote":["post"],"/checkout":["post"],"/orders":["get"],"/orders/{id}":["get"],"/orders/{id}/cancel":["post"],"/admin/orders":["get"],"/admin/orders/{id}":["get"],"/admin/orders/{id}/status":["post"],"/admin/delivery-config":["get","post"],"/admin/warehouse/receive":["post"],"/admin/warehouse/stock":["get"],"/admin/warehouse/sources":["get"],"/seller/{id}/orders":["get"],"/seller/{id}/warehouse":["get"]}))doc.paths[path]=Object.fromEntries(methods.map(method=>[method,{summary:method.toUpperCase()+" "+path}]));
for(const table of ["categories","brands"]) {
  requests["/admin/"+table]=object({name:str},["name"]);
  requests["/admin/"+table+"/{id}"]={oneOf:[object({name:str},["name"]),object({delete:{type:"boolean",enum:[true]}},["delete"])]};
  doc.paths["/admin/"+table+"/{id}"]={post:{summary:"Rename or delete "+table}};
}
for(const action of ["image-edit","image-delete"]) doc.paths["/seller/{id}/"+action]={post:{summary:action}};
for(const action of ["images","settings"]) doc.paths["/seller/{id}/"+action].get={summary:"GET seller "+action};
const getData={
  "/assistant":object({enabled:boolean,local:boolean,provider:{type:"string",nullable:true}}),
  "/courier/orders":array(object({...properties,recipient_name:str,phone:str,address_snapshot:{type:"object"},total:str,delivery_event:{type:"string",nullable:true}})),
  "/seller/{id}/settlements":array(object({...properties,order_id:uuid,store_name:str,subtotal:str})),
  "/seller/{id}/settlements/summary":object({orders:integer,gross:str}),
  "/seller/{id}/reports":object({months:array(object({month:str,orders:integer,gross:str})),products:array(object({name:str,sku:str,quantity:integer,gross:str}))}),
  "/auth/config":object({mode:{type:"string",enum:["demo","otp"]},offline:boolean},["mode"]),
  "/orders":array(ref("Order")),"/orders/{id}":ref("Order"),"/admin/orders":array(ref("Order")),"/admin/orders/{id}":ref("Order"),"/seller/{id}/orders":array(ref("OrderGroup")),"/admin/delivery-config":{...ref("DeliveryConfig"),nullable:true},"/admin/warehouse/stock":array(ref("WarehouseStock")),"/admin/warehouse/sources":array(ref("Inventory")),"/seller/{id}/warehouse":array(ref("WarehouseStock")),
  "/health":object({ready:boolean},["ready"]),"/catalog":array(ref("CatalogProduct")),"/categories":array(ref("Named")),"/brands":array(ref("Named")),"/stores":array(ref("Named")),"/stores/{id}":ref("Store"),"/products/{id}":ref("Product"),"/profile":ref("User"),"/sessions":array(ref("Session")),"/favorites":array(ref("Product")),"/cart":ref("Cart"),"/applications":array(ref("Application")),"/seller/stores":array(ref("Store")),
};
for(const [name,schema] of Object.entries({products:"Product",variants:"Variant",inventory:"Inventory",locations:"Location",movements:"Movement",images:"Image",settings:"Store"})) getData["/seller/{id}/"+name]=array(ref(schema));
for(const [name,schema] of Object.entries({users:"User",stores:"Store",applications:"Application",moderation:"Product",categories:"Named",brands:"Named",audit:"Audit",settings:"Setting",flags:"Flag"})) getData["/admin/"+name]=array(ref(schema));
const pageParam={in:"query",name:"page",schema:{type:"integer",minimum:1,maximum:100000,default:1}};
doc.paths["/catalog/visual"]={post:{summary:"Match published product photos using a 4 by 4 RGB grid"}};
requests["/catalog/visual"]=object({features:{type:"array",minItems:48,maxItems:48,items:{type:"integer",minimum:0,maximum:255}}},["features"]);
schemas.User.properties.is_courier=boolean;
schemas.User.properties.offline=boolean;
doc.paths["/admin/settlements"]={get:{summary:"Local demo only. Completed store sales and simulated payout state"}};
doc.paths["/admin/settlements/{id}/record"]={post:{summary:"Local demo only. Record simulated payout once per store group"}};
getData["/seller/{id}/settlements"].items.properties.recorded=boolean;
getData["/admin/settlements"]=getData["/seller/{id}/settlements"];
schemas.Courier.properties.linked=boolean;
const trackingEvent={type:"string",enum:["EN_ROUTE","FAILED","HANDED_OVER"]};
schemas.Order.properties.tracking=array(object({event:trackingEvent,created_at:properties.created_at,reason:{type:"string",nullable:true,description:"Administrator only"}}));
doc.paths["/assistant"]={get:{summary:"Assistant availability and provider"},post:{summary:"Fashion advice with consent, ten attempts per Tashkent day"}};
requests["/assistant"]=object({prompt:{type:"string",maxLength:2000},provider:{type:"string",enum:["openai","anthropic"]},transferConsent:{type:"boolean",enum:[true]}},["prompt","provider","transferConsent"]);
doc.paths["/admin/couriers/{id}/link"]={post:{summary:"Link courier to active account by phone (admin MFA)"}};
doc.paths["/courier/orders"]={get:{summary:"Assigned deliveries in progress"}};
doc.paths["/courier/orders/{id}/event"]={post:{summary:"Record delivery progress, with a reason for FAILED"}};
requests["/courier/orders/{id}/event"]=object({event:trackingEvent,reason:{type:"string",maxLength:500}},["event"]);
for(const view of ["settlements","settlements/summary","reports"])doc.paths["/seller/{id}/"+view]={get:{summary:"Store collected product sales: "+view}};
getData["/admin/couriers"]=array(ref("Courier"));
getData["/admin/orders/{id}"]=ref("AdminOrder");
const limitParam={in:"query",name:"limit",schema:{type:"integer",minimum:1,maximum:100,default:24}};
for(const [path,item] of Object.entries(doc.paths)) {
  item.parameters=[...path.matchAll(/\{(\w+)\}/g)].map(([,name])=>({in:"path",name,required:true,schema:name==="key"?str:uuid}));
  for(const [method,operation] of Object.entries(item)) {
    if(!["get","post","put","patch","delete"].includes(method)) continue;
    operation.summary ||=method.toUpperCase()+" "+path;
    operation.parameters=[];
    const paged=method==="get"&&(path==="/catalog"||path==="/orders"||(/\/(admin|seller)\//.test(path)&&!path.endsWith("dashboard")&&!path.endsWith("settings")&&path!=="/seller/stores"&&path!=="/admin/delivery-config"&&!path.match(/^\/admin\/orders\/\{id\}$/))||path==="/admin/settings");
    const isPage=(paged&&!path.endsWith("/summary")&&!path.endsWith("/reports"))||path==="/courier/orders";
    if(isPage)operation.parameters.push(pageParam,limitParam);
    if(isPage&&path!=="/courier/orders")operation.parameters.push({in:"query",name:"q",schema:str});
    if(path==="/catalog")for(const name of ["category","brand","color","size","store","region","min","max","available","discount","sort"])operation.parameters.push({in:"query",name,schema:str});
    if(method==="get"&&["/seller/{id}/images","/seller/{id}/variants"].includes(path))operation.parameters.push({in:"query",name:"product_id",schema:uuid});
    if(method==="get"&&path==="/seller/{id}/inventory")operation.parameters.push({in:"query",name:"low",schema:boolean});
    if(["/seller/{id}/inventory","/checkout","/admin/warehouse/receive"].includes(path)&&method==="post")operation.parameters.push({in:"header",name:"Idempotency-Key",required:true,schema:{type:"string",minLength:16,maxLength:128,pattern:"^[A-Za-z0-9_-]+$"},description:"Reuse the same key for retries; different payload with the same key returns 409."});
    if(["post","put","patch"].includes(method))operation.requestBody={required:true,content:{"application/json":{schema:requests[path]||object({})}}};
    const publicRead=method==="get"&&["/auth/config","/health","/catalog","/categories","/brands","/stores","/stores/{id}","/products/{id}"].includes(path);
    operation.security=publicRead||["/auth/login","/auth/otp","/auth/verify","/auth/refresh"].includes(path)?[]:[{bearer:[]}];
    let data=method==="get"?(getData[path]||array({type:"object"})):object({});
    if(["/auth/verify","/auth/refresh"].includes(path))data=ref("Tokens");
    if(path==="/auth/login")data=object({access_token:str,refresh_token:str,roles:array(str),next_path:{type:"string",enum:["/admin","/seller","/#profile"]}},["access_token","refresh_token","roles","next_path"]);
    if(path==="/auth/otp")data=object({development_code:{type:"string",description:"Only development/test adapter"}});
    if(path==="/seller/{id}/inventory"&&method==="post")data=object({available_qty:integer},["available_qty"]);
    if(method==="post"&&path==="/seller/{id}/products")data=object({id:uuid,status:str},["id","status"]);
    if(method==="post"&&path==="/seller/{id}/variants")data=object({id:uuid},["id"]);
    if(method==="post"&&path==="/applications")data=object({id:uuid,status:str},["id","status"]);
    if(method==="post"&&["/seller/{id}/images","/seller/{id}/artwork"].includes(path))data=object({key:str},["key"]);
    if(method==="post"&&path==="/checkout/quote")data=ref("DeliveryQuote");
    if(method==="post"&&["/checkout","/orders/{id}/cancel","/admin/orders/{id}/status"].includes(path))data=ref("Order");
    if(method==="post"&&path==="/admin/delivery-config")data=ref("DeliveryConfig");
    if(method==="post"&&path==="/admin/warehouse/receive")data=ref("WarehouseStock");
    if(method==="post"&&path==="/admin/couriers")data=ref("Courier");
    if(method==="post"&&["/admin/orders/{id}/courier","/admin/orders/{id}/status"].includes(path))data=ref("AdminOrder");
    if(method==="post"&&path==="/assistant")data=object({text:str,provider:str,model:str});
    if(method==="post"&&path==="/admin/settlements/{id}/record")data=object({recorded:boolean});
    if(method==="post"&&path==="/catalog/visual")data=array(ref("CatalogProduct"));
    if(method==="post"&&path==="/courier/orders/{id}/event")data=object({event:trackingEvent});
    if(method==="post"&&path==="/admin/couriers/{id}/link")data=object({linked:boolean});
    const success=object({success:{type:"boolean",enum:[true]},data,meta:isPage?ref("PageMeta"):{type:"object"}},["success","data","meta"]);
    operation.responses={"200":{description:"Success",content:{"application/json":{schema:success}}}};
    for(const status of [400,401,403,404,409,413,415,422,429,500,503])operation.responses[status]={description:({400:"Validation failed",401:"Authentication required",403:"Role, ownership or MFA required",404:"Not found",409:"State, stock or duplicate conflict",413:"Body too large",415:"Unsupported input",422:"No delivery route",429:"Rate limit or OTP cooldown",500:"Internal error",503:"Provider unavailable"})[status],content:{"application/json":{schema:ref("Error")}}};
    if(path==="/media/{key}")operation.responses["200"]={description:"Public product/store image or authenticated owner preview",content:{"image/webp":{schema:{type:"string",format:"binary"}}}};
  }
}
doc.info.description="Marketplace and central warehouse COD checkout. All money is integer UZS (bigint values serialized as strings). Only physically received warehouse stock is sellable. RUBASHKA delivers from its single configured hub; one driving-route delivery fee per order, including multiple stores. Quotes last 5 minutes; pending reservations last 30 minutes. Cart does not reserve stock. Admin fulfillment actions require MFA. Sellers see their own order groups without buyer contact data.";
doc.components.schemas=schemas;
await writeFile(file,JSON.stringify(doc,null,2)+"\n");
console.log("Updated OpenAPI request, response, pagination and idempotency contracts.");
