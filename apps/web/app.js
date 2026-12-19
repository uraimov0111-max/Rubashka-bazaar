import { preferences } from "./preferences.js";
import { glyph } from "./symbols.js";
preferences();
import {message,date,money as price} from "./i18n.js";
import { storefront, icon } from "./storefront.js";
import { productDetail } from "./detail.js";
import { dashboard } from "./dashboard.js";
import { createApi } from "./api.js";
import { checkout, customerOrders } from "./orders.js";
import { fashionAssistant } from "./assistant.js";
import { fittingRoom } from "./fitting.js";

const el = (tag, text) =>
  Object.assign(document.createElement(tag), { textContent: text ?? "" });
const content = document.querySelector("#content"),
  status = document.querySelector("#status"),
  title = document.querySelector("#title");
const button = (name, fn, options={}) => {
  const b = el("button", name);
  if(options.className)b.className=options.className;
  b.onclick = async () => {
    if (b.disabled) return;
    b.disabled = true;
    try { await fn(); } catch (error) { report(error); }
    finally { b.disabled = false; }
  };
  return b;
};
const report = (e) => {
  status.textContent = message(e.message);
};
const api = createApi({ onAuthLost: () => { scheduleRender(); } });
function input(label) {
  const wrap = el("label", label),
    i = el("input");
  wrap.append(i);
  return [wrap, i];
}
const ui = {api, el, button, content, title, status, price, icon};
const { products, productCard, refreshCart, navigation, saveFavorite, addItem, syncHearts } = storefront(ui);
async function detail(id) {
  const p = await api("products/" + encodeURIComponent(id));
  productDetail({...ui, p, refreshCart, saveFavorite, addItem});
  syncHearts();
}
async function profile(u, shopping) {
  if (!sessionStorage.getItem("access")) {
    const config=await api("auth/config");
    if(config.mode==="demo") {
      const form=el("form"),[loginWrap,login]=input("Login"),[passwordWrap,password]=input("Parol"),submit=el("button","Kirish");
      login.name="login";login.autocomplete="username";login.required=true;login.maxLength=64;login.autocapitalize="none";
      password.name="password";password.type="password";password.autocomplete="current-password";password.required=true;password.maxLength=128;
      submit.type="submit";form.noValidate=true;
      form.append(loginWrap,passwordWrap,submit);
      form.onsubmit=async event=>{
        event.preventDefault();if(submit.disabled)return;
        if(!login.value.trim()||!password.value){status.textContent="Login va parolni kiriting.";(!login.value.trim()?login:password).focus();return;}
        submit.disabled=true;status.textContent="Kirilmoqda…";
        try {
          const session=await api("auth/login","POST",{login:login.value,password:password.value});
          api.session(session);
          if(location.pathname+location.hash===session.next_path)scheduleRender();
          else location.href=session.next_path;
        } catch(error){report(error);}finally{submit.disabled=false;}
      };
      content.append(el("p","Demo versiya · login va parol bilan kiring."),form);
      return;
    }
    const [phoneWrap, phone] = input("Telefon (+998…)"),
      [codeWrap, code] = input("SMS kodi");
    content.append(
      phoneWrap,
      button("Kod olish", async () => {
        const r = await api("auth/otp", "POST", { phone: phone.value });
        status.textContent = r.development_code
          ? "Sinov kodi " + r.development_code
          : "SMS yuborildi";
      }),
      codeWrap,
      button("Kirish", async () => {
        const r = await api("auth/verify", "POST", {
          phone: phone.value,
          code: code.value,
        });
        api.session(r);
        scheduleRender();
      }),
    );
    return;
  }
  content.classList.add("account-page");
  const person=el("div");person.className="identity";
  const avatar=el("span",(u.display_name||u.phone).slice(0,1).toUpperCase());
  avatar.className="avatar";person.append(avatar,el("strong",u.display_name||u.phone),el("p",u.phone));content.append(person);
  const roleNames={SUPER_ADMIN:"Administrator",MODERATOR:"Moderator",SELLER:"Sotuvchi",CUSTOMER:"Xaridor",COURIER:"Kuryer"};
  person.append(el("small",u.is_courier?"Kuryer":u.roles.map(role=>roleNames[role]||role).join(", ")));
  if(u.roles.some(role=>["SUPER_ADMIN","MODERATOR"].includes(role)))content.append(button("Boshqaruv kabineti",()=>{location.href="/admin";}));
  if(u.roles.includes("SELLER"))content.append(button("Sotuvchi kabineti",()=>{location.href="/seller";}));
  if(u.is_courier)content.append(button("Kuryer kabineti",()=>{location.href="/courier";}));
  if(shopping)content.append(button("Buyurtmalarim",()=>{location.hash="orders";}));
  const [nameWrap, name] = input("Ism");
  name.value = u.display_name || "";
  const personal=el("div");personal.className="personal";content.append(personal);personal.append(nameWrap, button("Profilni saqlash", async () => {
    await api("profile", "PATCH", { display_name: name.value });
    status.textContent = "Saqlandi";
  }));
  const [nw, n] = input("Do‘kon nomi"),
    [aw, a] = input("Manzil");
  const apply=el("details");apply.append(el("summary","Sotuvchi bo‘lish"),
    nw,
    aw,
    button("Sotuvchi arizasini yuborish", async () => {
      await api("applications", "POST", { name: n.value, address: a.value });
      status.textContent = "Ariza yuborildi";
    }),
  );
  const exit=button("Chiqish", async () => {
      await api("auth/logout", "POST", {});
      api.clear();
      scheduleRender();
    });exit.className="exit";
  if(shopping && !u.roles.includes("SELLER")){
    content.append(apply);
    for (const application of await api("applications"))
      apply.append(el("p", application.business_name + " · " + message(application.status) + (application.reason ? " · " + application.reason : "")));
  }
  const sessions = await api("sessions");
  const devices=el("details");devices.append(el("summary","Faol sessiyalar"));content.append(devices,exit);
  for (const session of sessions.filter(s => !s.revoked_at)) devices.append(
    el("p", date(session.created_at)),
    button("Sessiyani tugatish", async () => {
      await api("sessions/" + session.id, "DELETE");
      scheduleRender();
    }),
  );
}
async function courierCabinet({api,el,button,content,title,status}) {
  title.textContent="Kuryer kabineti";
  let page=1;
  const load=async()=>{
    const result=await api.page("courier/orders?page="+page+"&limit=12");content.replaceChildren();
    const bar=el("div");bar.className="delivery-tools";
    bar.append(button("Profilga qaytish",()=>location.href="/#profile"),button("Yangilash",load));content.append(bar);
    if(!result.data.length){
      const empty=el("div");empty.className="empty";empty.append(glyph("truck"),el("h2","Hozir sizga biriktirilgan faol yetkazmalar yo‘q."),el("p","Yangi topshiriqlar shu yerda ko‘rinadi."));content.append(empty);
    }
    for(const order of result.data){
      const card=el("article");card.append(el("h2","Buyurtma "+order.id.slice(0,8)),el("p",order.recipient_name+" · "+order.phone),el("p",order.address_snapshot.address),el("p","Qabul qilinadigan to‘lov: "+price(order.total)),el("p",date(order.created_at)));
      if(order.delivery_event){
        const event=el("p",message(order.delivery_event));
        event.dataset.orderStatus=order.delivery_event;card.append(event);
      }
      if(order.delivery_event!=="HANDED_OVER"){
        const controls=el("section"),reason=el("textarea"),reasonLabel=el("label","Yetkazib berilmaslik sababi (majburiy)"),failed=button("Yetkazib berilmadi",async()=>{const value=reason.value.trim();if(!value)return;await api("courier/orders/"+order.id+"/event","POST",{event:"FAILED",reason:value});await load();}),actions=["EN_ROUTE","HANDED_OVER"];
        reason.setAttribute("aria-label","Yetkazib berilmaslik sababi");reason.maxLength=500;reasonLabel.append(reason);failed.disabled=true;
        reason.addEventListener("input",()=>{failed.disabled=!reason.value.trim();});
        for(const event of actions)controls.append(button(message(event),async()=>{await api("courier/orders/"+order.id+"/event","POST",{event});await load();}));
        const issue=el("details");issue.append(el("summary","Yetkazib berilmadi"),reasonLabel,failed);controls.append(issue);card.append(controls);
      }
      content.append(card);
    }
    if(page>1)content.append(button("Oldingi sahifa",async()=>{page--;await load();}));
    if(page*result.meta.limit<result.meta.total)content.append(button("Keyingi sahifa",async()=>{page++;await load();}));
  };
  await load();
}
async function render() {
  if(location.pathname==="/" && location.hash.slice(1).split("?")[0]==="courier"){
    location.replace("/courier");
    return;
  }
  const shell=document.querySelector(".workspace-bar");
  if(shell){
    document.querySelector(".mast").append(shell.querySelector(".preferences"));
    status.before(title);
    shell.remove();
  }
  content.className="";
  window.scrollTo(0,0);
  status.textContent = "";
  content.replaceChildren();
  const viewer=sessionStorage.access ? await api("profile") : null;
  const roles=viewer?.roles ?? [];
  const admin=roles.includes("SUPER_ADMIN") || roles.includes("MODERATOR");
  const seller=roles.includes("SELLER");
  // Courier accounts also carry CUSTOMER in the database.
  const shopping=!viewer || (!admin && !viewer.is_courier && roles.includes("CUSTOMER"));
  const home=admin?"/admin":seller?"/seller":viewer?.is_courier?"/courier":shopping?"/":"/#profile";
  const path=location.pathname;
  const cabinet=path==="/admin" || path==="/seller" || path==="/courier";
  let section = location.hash.slice(1).split("?")[0] || "home";
  if(cabinet && viewer && !(path==="/admin"?admin:path==="/seller"?seller:viewer.is_courier)){
    location.replace(home);
    return;
  }
  if(!cabinet && section!=="profile" && !shopping){
    const target=viewer?home:"/#profile";
    if(!target.startsWith("/#")){
      location.replace(target);
      return;
    }
    history.replaceState(null,"",target);
    section=location.hash.slice(1);
  }
  document.querySelector(".mast .logo").href=home;
  const showShop=shopping && !cabinet;
  document.body.dataset.shop=String(showShop);
  navigation(section,showShop);
  if(cabinet){
    if(!viewer){
      title.textContent="Kirish";
      await profile();
    } else if(path==="/courier") await courierCabinet({api,el,button,content,title,status});
    else await dashboard({api,el,button,content,title,status,viewer});
    return;
  }
  if (["cart","favorites"].includes(section) && !sessionStorage.access) {
    title.textContent = section==="cart"?"Savat":"Sevimlilar";
    content.append(el("p",title.textContent+" bo‘limini ochish uchun profilingizga kiring."),button("Kirish",()=>location.hash="profile"),button("Katalogni ko‘rish",()=>location.hash="catalog"));
    return;
  }
  if (section === "fitting") {
    title.textContent="Virtual kiyib ko‘rish";
    const params=new URLSearchParams(location.hash.split("?")[1]);
    const productId=params.get("id");
    let garmentUrl,room;
    if(productId) {
      const product=await api("products/"+encodeURIComponent(productId));
      const select=el("select");
      select.setAttribute("aria-label","Rang va o‘lcham");
      for (const v of product.variants) {
        const option=new Option(v.color+" · "+v.size+" · "+price(v.sale_price??v.price),v.id);
        option.disabled=Number(v.available_qty)<1;
        select.append(option);
      }
      select.value=params.get("variant")||product.variants.find(v=>Number(v.available_qty)>0)?.id||"";
      const add=button("Savatga qo‘shish",()=>addItem(select.value));
      add.disabled=!select.value||select.selectedOptions[0].disabled;
      content.append(select,add);
      const selectedPhoto=()=>{
        const photos=product.images.filter(i=>!i.variant_ids.length||i.variant_ids.includes(select.value));
        const photo=photos.find(i=>i.tryon && i.variant_ids.length)??photos.find(i=>i.variant_ids.length)??photos.find(i=>i.tryon)??photos[0];
        return photo?"/api/v1/media/"+photo.object_key:null;
      };
      garmentUrl=selectedPhoto();
      select.onchange=()=>{
        history.replaceState(null,"","#fitting?"+new URLSearchParams({id:productId,variant:select.value}));
        add.disabled=!select.value||select.selectedOptions[0].disabled;
        room.setGarment(selectedPhoto());
      };
      content.append(button("Mahsulotga qaytish",()=>{location.hash="product?id="+product.id+"&variant="+select.value;}));
    }
    room=fittingRoom({el,content,garmentUrl});
    return;
  }
  if (section === "product") {
    await detail(new URLSearchParams(location.hash.split("?")[1]).get("id"));
    return;
  }
  if (["checkout","orders","order"].includes(section)) {
    const ui={api,el,button,content,title,status};
    if(section==="checkout")await checkout(ui);
    else await customerOrders(ui,section==="order"?new URLSearchParams(location.hash.split("?")[1]).get("id"):null);
    return;
  }
  if (section === "stores") {
    title.textContent = "Mahalliy do‘konlar";
    for (const s of await api("stores"))
      content.append(
        button(s.name, async () => {
          const d = await api("stores/" + s.id);
          content.replaceChildren(
            el("h2", d.name),
            el(
              "p",
              [d.region, d.description, ...d.addresses]
                .filter(Boolean)
                .join(" · "),
            ),
            button("Do‘kon mahsulotlari", () => {
              location.hash = "catalog?store=" + s.id;
            }),
          );
        }),
      );
    return;
  }
  if (section === "favorites") {
    title.textContent = "Sevimlilar";
    const favorites = await api("favorites");
    if (!favorites.length) content.append(el("p", "Sevimlilar ro‘yxati bo‘sh."));
    for (const p of favorites) {
      content.append(
        button(p.name, () => location.hash="product?id="+p.id),
        button("Olib tashlash", async () => {
          await api("favorites/" + p.id, "DELETE");
          await render();
        }),
      );
    }
    return;
  }
  if (section === "profile") {
    title.textContent = "Profil";
    await profile(viewer,shopping);
    return;
  }
  if (section === "ai") {
    title.textContent = "RUBASHKA AI";
    const fitting=el("div");
    fitting.className="studio-card studio-preview";
    fitting.append(el("h2","Virtual kiyim xonasi"),el("p","O‘z suratingizda kiyimning 2D ko‘rinishini sinang."),button("Virtual kiyib ko‘rish",()=>{location.hash="fitting";}));
    content.append(fitting);
    await fashionAssistant({api,content,el,status,productCard});
    return;
  }
  if (section === "cart") {
    title.textContent = "Savat";
    const cart = await api("cart");
    if (!Object.keys(cart.stores).length) content.append(el("p", "Savatingiz bo‘sh."));
    for (const lines of Object.values(cart.stores))
      for (const l of lines) {
        const card=el("article"),info=el("div"),controls=el("div");
        card.className="cart-line";controls.className="cart-controls";
        const link=el("a",l.name);
        link.href="/#product?id="+l.product_id+"&variant="+l.variant_id;
        if(l.image){
          const img=el("img");img.src="/api/v1/media/"+l.image;img.alt=l.name;
          card.append(img);
        }
        info.append(link,el("small",l.store),el("p",l.color+" · "+l.size+" · "+price(l.price)));
        if(!l.available || l.price_changed)info.append(el("p",!l.available?"Miqdor mavjud emas":"Narx o‘zgargan"));
        const change=async quantity=>{
          const buttons=content.querySelectorAll("button:not(:disabled)");
          buttons.forEach(b=>b.disabled=true);
          try{
            await api("cart/"+l.variant_id,quantity?"PUT":"DELETE",quantity?{quantity}:undefined);
            if(card.isConnected)await scheduleRender();
          }finally{buttons.forEach(b=>b.disabled=false);}
        };
        const step=(symbol,label,delta)=>{
          const b=button(symbol,()=>change(l.quantity+delta));
          b.setAttribute("aria-label",label);b.title=label;return b;
        };
        const minus=step("−","Miqdorni kamaytirish",-1);
        minus.disabled=l.quantity<=1;
        controls.append(minus,el("output",l.quantity),step("+","Miqdorni oshirish",1),
          el("strong",price(BigInt(l.price)*BigInt(l.quantity))),button("Olib tashlash",()=>change(0)));
        card.append(info,controls);
        content.append(card);
      }
    content.append(el("strong", "Jami " + price(cart.total)));
    if(Object.keys(cart.stores).length) {
      const next=button("Buyurtma berish",()=>{location.hash="checkout";});
      next.disabled=Object.values(cart.stores).flat().some(line=>!line.available);
      content.append(next);
    }
    content.append(button("Buyurtmalarim",()=>{location.hash="orders";}));
    return;
  }
  await products(section);
}
let rendering = false, pending = false;
async function scheduleRender() {
  pending = true;
  if (rendering) return;
  rendering = true;
  try {
    while (pending) {
      pending = false;
      content.setAttribute("aria-busy", "true");
      status.textContent = "Yuklanmoqda…";
      try { await render(); } catch (error) { report(error); content.append(button("Qayta urinish",scheduleRender)); }
    }
  } finally {
    content.removeAttribute("aria-busy");
    rendering = false;
  }
}
window.onhashchange = scheduleRender;
scheduleRender();
