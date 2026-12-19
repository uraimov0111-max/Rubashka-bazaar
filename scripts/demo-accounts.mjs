import {randomBytes,scrypt} from "node:crypto";
import {promisify} from "node:util";
const derive=promisify(scrypt);
// Fixed credentials for the explicitly enabled demo environments.
export const demoAccounts=[
  {login:"admin",password:"Admin123!",role:"SUPER_ADMIN",name:"Demo administrator"},
  {login:"moderator",password:"Moderator123!",role:"MODERATOR",name:"Demo moderator"},
  {login:"seller",password:"Seller123!",role:"SELLER",name:"Demo sotuvchi"},
  {login:"customer",password:"Customer123!",role:"CUSTOMER",name:"Demo xaridor"},
  {login:"courier",password:"Courier123!",role:"CUSTOMER",name:"Demo kuryer"},
];
export async function provisionDemoAccounts(db, { render = false } = {}) {
  const renderAllowed = render && process.env.NODE_ENV === "production" && process.env.RENDER === "true" && process.env.RENDER_EXTERNAL_HOSTNAME === "rubashka-bazaar.onrender.com" && process.env.RENDER_PASSWORD_AUTH === "true";
  if(!renderAllowed && (!["development","test"].includes(process.env.NODE_ENV)||process.env.DEMO_AUTH_ENABLED!=="true"))throw Error("Demo login requires an enabled development/test environment");
  const {rows:[database]}=await db.query("SELECT current_database() name");
  if(!renderAllowed && !/^libos_(dev|test)(_|$)/.test(database.name))throw Error("Demo accounts require a dedicated libos_dev/libos_test database");
  await db.query("BEGIN");
  try {
    await db.query("SELECT pg_advisory_xact_lock(417307)");
    for(const [index,account] of demoAccounts.entries()) {
      if((await db.query("SELECT 1 FROM demo_credentials WHERE login=$1",[account.login])).rowCount)continue;
      const {rows:[existing]}=await db.query(`SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
        WHERE r.name=$1 AND NOT u.blocked AND u.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM demo_credentials WHERE user_id=u.id)
        AND NOT EXISTS(SELECT 1 FROM courier_accounts ca WHERE ca.user_id=u.id)
        AND NOT EXISTS(SELECT 1 FROM user_roles other WHERE other.user_id=u.id AND other.role_id<>ur.role_id)
        AND ($1<>'SELLER' OR EXISTS(SELECT 1 FROM store_members m JOIN stores s ON s.id=m.store_id WHERE m.user_id=u.id AND s.status='ACTIVE'))
        ORDER BY u.created_at,u.id LIMIT 1`,[account.role]);
      let user=renderAllowed || account.login==="courier"?null:existing;
      if(!user) {
        const phone="+99800000090"+index;
        const {rows:[created]}=await db.query("INSERT INTO users(phone,display_name) VALUES($1,$2) ON CONFLICT(phone) DO NOTHING RETURNING id",[phone,account.name]);
        if(!created)throw Error("Reserved demo phone already belongs to another account");
        user=created;
        await db.query("INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE name=$2",[user.id,account.role]);
        if(account.role==="SELLER") {
          const {rows:[application]}=await db.query("INSERT INTO seller_applications(user_id,business_name,address,status) VALUES($1,'RUBASHKA Demo do‘koni','Demo manzil','APPROVED') RETURNING id",[user.id]);
          const {rows:[store]}=await db.query("INSERT INTO stores(application_id,name,status) VALUES($1,'RUBASHKA Demo do‘koni','ACTIVE') RETURNING id",[application.id]);
          await db.query("INSERT INTO store_members(store_id,user_id) VALUES($1,$2)",[store.id,user.id]);
          await db.query("INSERT INTO store_locations(store_id,address) VALUES($1,'Demo manzil')",[store.id]);
        }
      }
      if(account.login==="courier") {
        const {rows:[courier]}=await db.query("INSERT INTO couriers(name,phone) SELECT display_name,phone FROM users WHERE id=$1 ON CONFLICT(phone) DO NOTHING RETURNING id",[user.id]);
        if(courier)await db.query("INSERT INTO courier_accounts(courier_id,user_id,linked_by) SELECT $1,$2,user_id FROM demo_credentials WHERE login='admin'",[courier.id,user.id]);
      }
      const salt=randomBytes(16).toString("hex"),hash=await derive(account.password,salt,64);
      await db.query("INSERT INTO demo_credentials(login,user_id,password_salt,password_hash) VALUES($1,$2,$3,$4)",[account.login,user.id,salt,hash.toString("hex")]);
    }
    await db.query("COMMIT");
  } catch(error) {await db.query("ROLLBACK");throw error;}
}
