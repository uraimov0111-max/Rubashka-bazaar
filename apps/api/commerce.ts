import type { PoolClient, Pool } from "pg";
import { isDeepStrictEqual } from "node:util";
import { admin, check, field, integer, uuid, type Actor, type Body } from "./core.ts";
import { paginate } from "./pagination.ts";
import { deliveryConfig, deliveryPrice, drivingDistance, point, offlineDemoEnabled, demoHub, offlineDemoDistance } from "./delivery.ts";

interface Line {
  variant_id: string; store_id: string; store_name: string; name: string;
  sku: string; color: string; size: string; quantity: number; unit_price: string;
  available: boolean;
}
async function cartLines(db: PoolClient, user: string, lock=false) {
  const cart=await db.query("SELECT id FROM carts WHERE user_id=$1"+(lock?" FOR UPDATE":""),[user]);
  check(cart.rowCount,409,"CART_EMPTY");
  const {rows}=await db.query<Line>(`SELECT ci.variant_id,ci.quantity,v.store_id,s.name store_name,p.name,v.sku,v.color,v.size,
    coalesce(v.sale_price,v.price)::text unit_price,
    (v.active AND pub.id IS NOT NULL) available
    FROM cart_items ci JOIN product_variants v ON v.id=ci.variant_id JOIN products p ON p.id=v.product_id
    JOIN stores s ON s.id=v.store_id LEFT JOIN public_products pub ON pub.id=p.id
    WHERE ci.cart_id=$1 ORDER BY v.id`,[cart.rows[0].id]);
  check(rows.length>0,409,"CART_EMPTY");
  check(rows.length<=100,400,"CART_TOO_LARGE");
  check(rows.every(row=>row.available),409,"UNAVAILABLE");
  if(lock) {
    // Match seller edit lock order: stores, products, variants, then warehouse stock.
    const ids=rows.map(row=>row.variant_id);
    await db.query("SELECT id FROM stores WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE",[rows.map(row=>row.store_id)]);
    await db.query("SELECT id FROM products WHERE id IN (SELECT product_id FROM product_variants WHERE id=ANY($1::uuid[])) ORDER BY id FOR SHARE",[ids]);
    await db.query("SELECT id FROM product_variants WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE",[ids]);
    // Prices may have changed while waiting for the locks.
    return cartLines(db,user);
  }
  return rows;
}
const productsTotal=(lines:Line[])=>lines.reduce((sum,line)=>sum+BigInt(line.unit_price)*BigInt(line.quantity),0n);
async function stockFor(db: PoolClient, lines: Line[], lock=false) {
  const {rows}=await db.query("SELECT * FROM warehouse_stock WHERE variant_id=ANY($1::uuid[]) ORDER BY id"+(lock?" FOR UPDATE":""),[lines.map(line=>line.variant_id)]);
  for(const line of lines) check(rows.some(stock=>stock.variant_id===line.variant_id && stock.available_qty>=line.quantity),409,"WAREHOUSE_UNAVAILABLE");
  return rows;
}
async function event(db:PoolClient,order:string,status:string,actor:string|null,reason:string) {
  await db.query("INSERT INTO order_status_history(order_id,status,actor_id,reason) VALUES($1,$2,$3,$4)",[order,status,actor,reason]);
  await db.query("INSERT INTO outbox_events(topic,payload) VALUES('order.status',$1)",[JSON.stringify({order_id:order,status})]);
}
async function orderDetail(db:PoolClient,id:string,user?:string) {
  const {rows:[order]}=await db.query("SELECT * FROM orders WHERE id=$1"+(user?" AND user_id=$2":""),user?[id,user]:[id]);
  check(order,404,"NOT_FOUND");
  const {rows:groups}=await db.query(`SELECT g.*,coalesce((SELECT json_agg(to_jsonb(i)||jsonb_build_object('unit_price',i.unit_price::text) ORDER BY i.id) FROM order_items i WHERE i.group_id=g.id),'[]') items
    FROM order_store_groups g WHERE g.order_id=$1 ORDER BY g.store_id`,[id]);
  const {rows:history}=await db.query("SELECT status,created_at,reason FROM order_status_history WHERE order_id=$1 ORDER BY created_at,id",[id]);
  const {rows:trackingRows}=await db.query(`SELECT event,created_at${user?"":" ,reason"} FROM courier_tracking_events WHERE order_id=$1 ORDER BY created_at,id`,[id]);
  const tracking=trackingRows.map(({event,created_at,reason}: {event:string;created_at:unknown;reason?:string|null})=>user?{event,created_at}:{event,created_at,reason:reason??null});
  if(user)return {...order,groups,history,tracking};
  const {rows:[courier]}=await db.query(`SELECT c.id,c.name,c.phone FROM order_couriers oc JOIN couriers c ON c.id=oc.courier_id WHERE oc.order_id=$1`,[id]);
  return {...order,groups,history,courier:courier??null,tracking};
}
async function settle(db:PoolClient,id:string,status:string,actor:string|null,reason:string) {
  const {rows:reservations}=await db.query(`SELECT r.*,s.id stock FROM stock_reservations r JOIN warehouse_stock s ON s.id=r.stock_id
    WHERE r.order_id=$1 AND r.status='HELD' ORDER BY s.id FOR UPDATE OF s,r`,[id]);
  await db.query("SELECT set_config('libos.movement_reason',$1,true)",[reason]);
  for(const r of reservations) {
    const result=await db.query(`UPDATE warehouse_stock SET reserved_qty=reserved_qty-$2,
      on_hand_qty=on_hand_qty-$3 WHERE id=$1 AND reserved_qty>=$2`,[r.stock_id,r.quantity,status==="COMPLETED"?r.quantity:0]);
    check(result.rowCount,500,"RESERVATION_INVARIANT");
  }
  await db.query("UPDATE stock_reservations SET status=$2 WHERE order_id=$1 AND status='HELD'",[id,status==="COMPLETED"?"CONSUMED":"RELEASED"]);
  await db.query("UPDATE orders SET status=$2,payment_status=$3 WHERE id=$1",[id,status,status==="COMPLETED"?"COLLECTED":"UNPAID"]);
  await event(db,id,status,actor,reason);
}
export async function expireReservation(db:PoolClient) {
  const {rows:[order]}=await db.query("SELECT id FROM orders WHERE status='PENDING' AND expires_at<=clock_timestamp() ORDER BY expires_at,id LIMIT 1 FOR UPDATE SKIP LOCKED");
  if(!order)return false;
  await settle(db,order.id,"EXPIRED",null,"Rezerv muddati tugadi");
  return true;
}
export function startOrderExpiry(pool:Pool) {
  let running=false,stopped=false;
  const sweep=async()=>{
    if(running||stopped)return;
    running=true;
    try {
      for(let i=0;i<20&&!stopped;i++) {
        const db=await pool.connect();
        try {
          await db.query("BEGIN");
          const expired=await expireReservation(db);
          await db.query("COMMIT");
          if(!expired)break;
        } catch(error) {await db.query("ROLLBACK");throw error;} finally {db.release();}
      }
    } catch {console.error(JSON.stringify({event:"order_expiry_failed"}));}
    finally {running=false;}
  };
  const timer=setInterval(sweep,5000);timer.unref();void sweep();
  return ()=>{stopped=true;clearInterval(timer);};
}
export async function commerce(db:PoolClient,a:Actor,method:string,path:string,b:Body,params:URLSearchParams) {
  if(path==="admin/couriers") {
    admin(a);
    if(method==="GET") {
      const query=(params.get("q")??"").trim();
      return paginate(db,`SELECT c.id,c.name,c.phone,c.created_at,(cc.user_id IS NOT NULL) linked FROM couriers c LEFT JOIN courier_accounts cc ON cc.courier_id=c.id
        WHERE strpos(lower(c.name),lower($1))>0 OR strpos(c.phone,$1)>0`,[query],params);
    }
    check(method==="POST",405,"METHOD");
    const name=field(b,"name",100),phone=field(b,"phone",13);
    check(/^\+998\d{9}$/.test(phone),400,"INVALID_PHONE");
    const {rows:[courier]}=await db.query("INSERT INTO couriers(name,phone) VALUES($1,$2) ON CONFLICT(phone) DO NOTHING RETURNING id,name,phone,created_at",[name,phone]);
    check(courier,409,"PHONE_EXISTS");
    return courier;
  }
  const link=path.match(/^admin\/couriers\/([0-9a-f-]+)\/link$/);
  if(link) {
    admin(a);check(method==="POST",405,"METHOD");
    const courierId=uuid(link[1]);
    const {rows:[courier]}=await db.query("SELECT phone FROM couriers WHERE id=$1 FOR UPDATE",[courierId]);
    check(courier,404,"NOT_FOUND");
    const {rows:[user]}=await db.query("SELECT id FROM users WHERE phone=$1 AND NOT blocked AND deleted_at IS NULL",[courier.phone]);
    check(user,404,"NOT_FOUND");
    const {rows:[existing]}=await db.query("SELECT courier_id,user_id FROM courier_accounts WHERE courier_id=$1 OR user_id=$2",[courierId,user.id]);
    if(existing) {
      check(existing.user_id===user.id && existing.courier_id===courierId,409,"COURIER_LINK_CONFLICT");
      return {linked:true};
    }
    await db.query("INSERT INTO courier_accounts(courier_id,user_id,linked_by) VALUES($1,$2,$3)",[courierId,user.id,a.id]);
    return {linked:true};
  }
  if(path==="courier/orders") {
    check(method==="GET",405,"METHOD");
    check((await db.query("SELECT 1 FROM courier_accounts WHERE user_id=$1",[a.id])).rowCount,403,"FORBIDDEN");
    return paginate(db,`SELECT o.id,o.created_at,o.recipient_name,o.phone,o.address_snapshot,o.total::text total,
      (SELECT e.event FROM courier_tracking_events e WHERE e.order_id=o.id ORDER BY e.created_at DESC,e.id DESC LIMIT 1) delivery_event
      FROM orders o JOIN order_couriers oc ON oc.order_id=o.id JOIN courier_accounts ca ON ca.courier_id=oc.courier_id
      WHERE ca.user_id=$1 AND o.status='DELIVERING'`,[a.id],params);
  }
  const courierEvent=path.match(/^courier\/orders\/([0-9a-f-]+)\/event$/);
  if(courierEvent) {
    check(method==="POST",405,"METHOD");
    const id=uuid(courierEvent[1]);
    const type=field(b,"event",20);
    check(["EN_ROUTE","FAILED","HANDED_OVER"].includes(type),400,"INVALID_EVENT");
    const reason=type==="FAILED"?field(b,"reason",500):null;
    const {rows:[order]}=await db.query(`SELECT o.status,o.id FROM orders o JOIN order_couriers oc ON oc.order_id=o.id JOIN courier_accounts ca ON ca.courier_id=oc.courier_id WHERE o.id=$1 AND ca.user_id=$2 FOR UPDATE OF o`,[id,a.id]);
    check(order,404,"NOT_FOUND");
    check(order.status==="DELIVERING",409,"ORDER_STATE");
    const {rows:[latest]}=await db.query("SELECT event FROM courier_tracking_events WHERE order_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1",[id]);
    check(latest?.event!=="HANDED_OVER" || type==="HANDED_OVER",409,"ORDER_STATE");
    if(latest?.event!==type)
      await db.query("INSERT INTO courier_tracking_events(order_id,event,reason,actor_id) VALUES($1,$2,$3,$4)",[id,type,reason,a.id]);
    return {event:type};
  }
  const assignment=path.match(/^admin\/orders\/([0-9a-f-]+)\/courier$/);
  if(assignment) {
    admin(a);check(method==="POST",405,"METHOD");
    const id=uuid(assignment[1]),courierId=uuid(b.courier_id);
    const {rows:[order]}=await db.query("SELECT status FROM orders WHERE id=$1 FOR UPDATE",[id]);
    check(order,404,"NOT_FOUND");
    check(order.status==="PACKING",409,"ORDER_STATE");
    const {rows:[courier]}=await db.query("SELECT id FROM couriers WHERE id=$1",[courierId]);
    check(courier,404,"NOT_FOUND");
    const {rows:[current]}=await db.query("SELECT courier_id FROM order_couriers WHERE order_id=$1 FOR UPDATE",[id]);
    if(current?.courier_id!==courierId) {
      await db.query(`INSERT INTO order_couriers(order_id,courier_id,assigned_by) VALUES($1,$2,$3)
        ON CONFLICT(order_id) DO UPDATE SET courier_id=excluded.courier_id,assigned_by=excluded.assigned_by,assigned_at=clock_timestamp()`,[id,courierId,a.id]);
      await db.query("INSERT INTO courier_assignment_history(order_id,courier_id,actor_id) VALUES($1,$2,$3)",[id,courierId,a.id]);
    }
    return orderDetail(db,id);
  }
  if(path==="admin/delivery-config") {
    admin(a);
    if(method==="GET") {
      const saved=(await db.query("SELECT value FROM system_settings WHERE name='delivery_config'")).rows[0]?.value;
      return saved?(offlineDemoEnabled()?{...demoHub,...saved}:saved):offlineDemoEnabled()?demoHub:null;
    }
    check(method==="POST",405,"METHOD");
    const config=deliveryConfig(b);
    await db.query("INSERT INTO system_settings(name,value) VALUES('delivery_config',$1) ON CONFLICT(name) DO UPDATE SET value=excluded.value",[JSON.stringify(config)]);
    return config;
  }
  if(path==="admin/warehouse/receive") {
    admin(a);check(method==="POST",405,"METHOD");
    const variant=uuid(b.variant_id),source=uuid(b.location_id),quantity=integer(b,"quantity",1),reason=field(b,"reason");
    await db.query("SELECT set_config('libos.movement_reason',$1,true)",[reason]);
    const received=await db.query("UPDATE inventory SET on_hand_qty=on_hand_qty-$3 WHERE variant_id=$1 AND location_id=$2 AND available_qty>=$3 RETURNING store_id",[variant,source,quantity]);
    check(received.rowCount,409,"UNAVAILABLE");
    const {rows:[stock]}=await db.query(`INSERT INTO warehouse_stock(store_id,variant_id,on_hand_qty) VALUES($1,$2,$3)
      ON CONFLICT(variant_id) DO UPDATE SET on_hand_qty=warehouse_stock.on_hand_qty+excluded.on_hand_qty RETURNING *`,[received.rows[0].store_id,variant,quantity]);
    return stock;
  }
  if(path==="admin/warehouse/stock" || path==="admin/warehouse/sources") {
    admin(a);check(method==="GET",405,"METHOD");
    if(path.endsWith("sources"))return paginate(db,"SELECT i.*,v.sku,v.color,v.size,p.name,l.address FROM inventory i JOIN product_variants v ON v.id=i.variant_id JOIN products p ON p.id=v.product_id JOIN store_locations l ON l.id=i.location_id WHERE i.available_qty>0",[],params);
    return paginate(db,"SELECT w.*,v.sku,v.color,v.size,p.name FROM warehouse_stock w JOIN product_variants v ON v.id=w.variant_id JOIN products p ON p.id=v.product_id",[],params);
  }
  if(path==="checkout/quote") {
    check(method==="POST",405,"METHOD");
    const contact={recipient_name:field(b,"recipient_name",100),phone:field(b,"phone",16),address:field(b,"address",1000),...point(b)};
    check(/^\+[1-9]\d{7,14}$/.test(contact.phone),400,"INVALID_PHONE");
    const savedConfig=(await db.query("SELECT value FROM system_settings WHERE name='delivery_config'")).rows[0]?.value;
    const offline=offlineDemoEnabled();
    const config=deliveryConfig(offline?{...demoHub,...savedConfig}:savedConfig);
    const lines=await cartLines(db,a.id);
    await stockFor(db,lines);
    const meters=offline?offlineDemoDistance(config,contact):await drivingDistance(config,contact);
    const shipping=deliveryPrice(meters,config);
    const products_total=productsTotal(lines);
    const delivery={...shipping,tariff:config,provider:offline?"DEMO_ESTIMATE":"OSRM",operator:"RUBASHKA",demo_estimate:offline};
    const snapshot={lines,contact,delivery,products_total:products_total.toString(),delivery_total:shipping.fee_uzs,total:(products_total+BigInt(shipping.fee_uzs)).toString()};
    const {rows:[quote]}=await db.query("INSERT INTO delivery_quotes(user_id,snapshot) VALUES($1,$2) RETURNING id,expires_at",[a.id,JSON.stringify(snapshot)]);
    return {...quote,...snapshot,payment_method:"COD"};
  }
  if(path==="checkout") {
    check(method==="POST",405,"METHOD");
    const {rows:[quote]}=await db.query("SELECT * FROM delivery_quotes WHERE id=$1 AND user_id=$2 AND expires_at>clock_timestamp() FOR UPDATE",[uuid(b.quote_id),a.id]);
    check(quote,409,"QUOTE_EXPIRED");
    check(Boolean(quote.snapshot.delivery.demo_estimate)===offlineDemoEnabled(),409,"QUOTE_CHANGED");
    const lines=await cartLines(db,a.id,true);
    check(isDeepStrictEqual(lines,quote.snapshot.lines),409,"QUOTE_CHANGED");
    const stocks=await stockFor(db,lines,true);
    const snap=quote.snapshot;
    const {rows:[order]}=await db.query(`INSERT INTO orders(user_id,quote_id,recipient_name,phone,address_snapshot,delivery_snapshot,products_total,delivery_total,total)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[a.id,quote.id,snap.contact.recipient_name,snap.contact.phone,JSON.stringify({address:snap.contact.address,latitude:snap.contact.latitude,longitude:snap.contact.longitude}),JSON.stringify(snap.delivery),snap.products_total,snap.delivery_total,snap.total]);
    const groups=Map.groupBy(lines,line=>line.store_id);
    for(const [store,items] of groups) {
      const {rows:[group]}=await db.query("INSERT INTO order_store_groups(order_id,store_id,store_name,subtotal) VALUES($1,$2,$3,$4) RETURNING id",[order.id,store,items[0].store_name,productsTotal(items).toString()]);
      for(const line of items) await db.query(`INSERT INTO order_items(group_id,store_id,variant_id,name,sku,color,size,quantity,unit_price)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[group.id,store,line.variant_id,line.name,line.sku,line.color,line.size,line.quantity,line.unit_price]);
    }
    await db.query("SELECT set_config('libos.movement_reason',$1,true)",["Buyurtma rezervi "+order.id]);
    for(const stock of stocks) {
      const line=lines.find(line=>line.variant_id===stock.variant_id)!;
      const held=await db.query("UPDATE warehouse_stock SET reserved_qty=reserved_qty+$2 WHERE id=$1 AND available_qty>=$2",[stock.id,line.quantity]);
      check(held.rowCount,409,"WAREHOUSE_UNAVAILABLE");
      await db.query("INSERT INTO stock_reservations(order_id,stock_id,quantity) VALUES($1,$2,$3)",[order.id,stock.id,line.quantity]);
    }
    await db.query("DELETE FROM cart_items WHERE cart_id=(SELECT id FROM carts WHERE user_id=$1)",[a.id]);
    await event(db,order.id,"PENDING",a.id,"Buyurtma yaratildi");
    return orderDetail(db,order.id,a.id);
  }
  const sellerMatch=path.match(/^seller\/([0-9a-f-]+)\/(orders|warehouse)$/);
  if(sellerMatch) {
    check(method==="GET",405,"METHOD");check(a.roles.includes("SELLER"),403,"SELLER_REQUIRED");
    const store=uuid(sellerMatch[1]);
    check((await db.query("SELECT 1 FROM store_members WHERE store_id=$1 AND user_id=$2",[store,a.id])).rowCount,403,"STORE_FORBIDDEN");
    if(sellerMatch[2]==="warehouse")return paginate(db,"SELECT w.*,v.sku,v.color,v.size,p.name FROM warehouse_stock w JOIN product_variants v ON v.id=w.variant_id JOIN products p ON p.id=v.product_id WHERE w.store_id=$1",[store],params);
    return paginate(db,`SELECT g.id,g.created_at,g.order_id,g.store_id,g.store_name,g.subtotal::text,o.status,coalesce((SELECT json_agg(to_jsonb(i)||jsonb_build_object('unit_price',i.unit_price::text) ORDER BY i.id) FROM order_items i WHERE i.group_id=g.id),'[]') items
      FROM order_store_groups g JOIN orders o ON o.id=g.order_id WHERE g.store_id=$1`,[store],params);
  }
  const isAdmin=path.startsWith("admin/orders");
  if(isAdmin)admin(a);
  const match=path.match(/^(?:admin\/)?orders(?:\/([0-9a-f-]+)(?:\/(cancel|status))?)?$/);
  check(match,404,"NOT_FOUND");
  const id=match[1]?uuid(match[1]):null;
  if(method==="GET") {
    if(id)return orderDetail(db,id,isAdmin?undefined:a.id);
    const query = params.get("q")?.trim() ?? "";
    const fields = "SELECT id,created_at,status,payment_status,products_total::text,delivery_total::text,total::text,expires_at FROM orders";
    if (!isAdmin) return paginate(db,fields+" WHERE user_id=$1",[a.id],params);
    if (!query) return paginate(db,fields,[],params);
    check(query.length <= 120,400,"INVALID_SEARCH");
    return paginate(db,fields+" WHERE strpos(lower(concat_ws(' ',id::text,recipient_name,phone,status::text)),lower($1))>0",[query],params);
  }
  check(method==="POST" && id && (match[2]==="cancel" || (isAdmin&&match[2]==="status")),405,"METHOD");
  const {rows:[order]}=await db.query("SELECT *,expires_at<=clock_timestamp() expired FROM orders WHERE id=$1"+(isAdmin?"":" AND user_id=$2")+" FOR UPDATE",isAdmin?[id]:[id,a.id]);
  check(order,404,"NOT_FOUND");
  const next=match[2]==="cancel"?"CANCELLED":field(b,"status");
  const reason=field(b,"reason",500);
  if(order.status===next)return orderDetail(db,id,isAdmin?undefined:a.id);
  const allowed:Record<string,string[]>={PENDING:["PACKING","CANCELLED"],PACKING:["DELIVERING","CANCELLED"],DELIVERING:["COMPLETED","RETURNED"]};
  check(isAdmin?(allowed[order.status]||[]).includes(next):(order.status==="PENDING"&&next==="CANCELLED"),409,"ORDER_STATE");
  check(order.status!=="PENDING"||!order.expired,409,"ORDER_EXPIRED");
  if(next==="CANCELLED"||next==="COMPLETED"||next==="RETURNED")await settle(db,id,next,a.id,reason);
  else {await db.query("UPDATE orders SET status=$2 WHERE id=$1",[id,next]);await event(db,id,next,a.id,reason);}
  return orderDetail(db,id,isAdmin?undefined:a.id);
}
