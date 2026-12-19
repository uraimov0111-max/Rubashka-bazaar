import {adminOverview} from "./analytics.js";
import { workspace } from "./workspace.js";
import {message,date,money,orderBadge} from "./i18n.js";
import { orderContents } from "./orders.js";
import { locationPicker } from "./map.js";



export async function dashboard({
  api,
  el,
  button,
  content,
  title,
  status,
  viewer,
}) {
  const isAdmin = location.pathname === "/admin";
  title.textContent = isAdmin ? "Administrator paneli" : "Sotuvchi kabineti";
  const aside = el("aside"),
    panel = el("section");
  content.classList.add("cabinet-shell",isAdmin?"cabinet-admin":"cabinet-seller");
  aside.className="cabinet-sidebar";panel.className="cabinet-panel";
  content.append(aside,panel);
  const nav=workspace({aside,panel,title,viewer,el,content,logout:button("Hisobdan chiqish",async()=>{
    await api("auth/logout","POST",{});api.clear();location.href="/#profile";
  })});
  let refreshList;
  function form(fields, label, submit, defaults = {}) {
    const f = el("form");
    for (const [key, text, type] of fields) {
      const l = el("label", text),
        i = el("input");
      i.name = key;
      i.type = type || "text";
      i.value = defaults[key] ?? "";
      if (type === "number") i.step = "any";
      i.required = ![
        "sale_price",
        "brand_id",
        "latitude",
        "longitude",
        "hours",
      ].includes(key);
      l.append(i);
      f.append(l);
    }
    const b = el("button", label);
    f.append(b);
    let key = crypto.randomUUID();
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (b.disabled) return;
      b.disabled = true;
      status.textContent = "Saqlanmoqda…";
      const reload = refreshList;
      try {
        await submit(Object.fromEntries(new FormData(f)), key);
        key = crypto.randomUUID();
        if (reload) await reload();
        status.textContent = "Saqlandi";
      } catch (err) {
        status.textContent = message(err.message);
      } finally {
        b.disabled = false;
      }
    };
    return f;
  }
  const show = async (label, render) => {
    refreshList = undefined;
    nav.active(label);status.textContent="";
    panel.replaceChildren(el("h2", label));
    await render();
  };
  function tab(label, render) {
    // A slow previous request must not leave a navigation button disabled.
    const link=el("button",label);
    link.type="button";
    link.onclick=()=>show(label,render).catch(error=>{
      if(panel.dataset.tab===label)status.textContent=message(error.message);
    });
    link.dataset.cabinetTab=label;
    link.classList.add("cabinet-nav-link");
    nav.add(label,link);
  }
  function rows(items, fn, target = panel) {
    for (const row of items) {
      const card = el("article");
      fn(card, row);
      target.append(card);
    }
    if (!items.length) target.append(el("p", "Hozircha yozuvlar yo‘q."));
  }
  async function paged(route, fn) {
    let current = 1, query = "", timer, generation=0;
    const search = el("input");
    search.type = "search";
    search.placeholder = "Ro‘yxatdan qidirish";
    search.setAttribute("aria-label", "Ro‘yxatdan qidirish");
    const list = el("section"), controls = el("section");
    list.className = "record-list";
    panel.append(search, list, controls);
    const load = async () => {
      const ticket=++generation;
      const separator = route.includes("?") ? "&" : "?";
      const result = await api.page(route + separator + new URLSearchParams({page:String(current),limit:"12",q:query}));
      if (!list.isConnected || generation!==ticket) return;
      if (current > 1 && result.data.length === 0) { current--; return load(); }
      list.replaceChildren();
      if(query && !result.data.length)list.append(el("p","Natija topilmadi."));
      else rows(result.data, fn, list);
      controls.replaceChildren(el("p", result.meta.total + " ta yozuv · " + current + "-sahifa"));
      if (current > 1) controls.append(button("Oldingi sahifa", async () => { current--; await load(); }));
      if (current * result.meta.limit < result.meta.total) controls.append(button("Keyingi sahifa", async () => { current++; await load(); }));
    };
    const submit=()=>{
      clearTimeout(timer);
      if(!search.isConnected)return;
      current=1;query=search.value.trim();
      load().catch(e=>{if(search.isConnected)status.textContent=message(e.message);});
    };
    if(route==="admin/orders"){
      search.maxLength=120;
      search.placeholder="Buyurtma raqami, ism yoki telefon";
      search.oninput=()=>{
        generation++;
        clearTimeout(timer);
        timer=setTimeout(submit,250);
      };
      search.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();submit();}};
    } else search.onchange=submit;
    refreshList = load;
    await load();
  }
  const labels = {
    users: "Foydalanuvchilar",
    stores: "Do‘konlar",
    applications: "Arizalar",
    products: "Mahsulotlar",
    pending: "Moderatsiyada",
    published: "Nashr etilgan",
    sold_out: "Tugagan variantlar",
  };
  if (isAdmin) {
    const moderatorOnly=viewer.roles.includes("MODERATOR")&&!viewer.roles.includes("SUPER_ADMIN");
    if(moderatorOnly) {
      title.textContent="Moderator paneli";
      const review=()=>paged("admin/moderation",(card,product)=>{
        card.classList.add("admin-record","admin-record-moderation");
        const meta=el("div");meta.className="admin-record-meta";meta.append(el("span",product.store||"Mahsulot moderatsiyasi"));const chip=el("span",message(product.status));chip.className="admin-status";meta.append(chip);
        card.append(meta,el("h3",product.name),el("p",product.description||"Taqdim qilingan mahsulot"));
        const decide=async body=>{await api("admin/moderation/"+product.id,"POST",body);await refreshList();status.textContent="Saqlandi";};
        const approve=button(product.status==="APPROVED"?"Nashr qilish":"Tasdiqlash",()=>decide({decision:product.status==="APPROVED"?"PUBLISHED":"APPROVED"}));approve.classList.add("admin-primary-action");card.append(approve);
        if(product.status==="PENDING_REVIEW"){const details=el("details");details.className="admin-secondary";details.append(el("summary","Rad etish"),form([["reason","Sabab"]],"Rad etish",body=>api("admin/moderation/"+product.id,"POST",{...body,decision:"REJECTED"})));card.append(details);}
      });
      tab("Mahsulot moderatsiyasi",review);
      if(viewer.mfa_verified)await show("Mahsulot moderatsiyasi",review);
      else panel.append(form([["code","Autentifikator kodi"]],"MFA tasdiqlash",async body=>{await api("auth/mfa","POST",body);await show("Mahsulot moderatsiyasi",review);}));
      return;
    }
    if(!viewer.roles.includes("SUPER_ADMIN")){panel.append(el("p",message("FORBIDDEN")));return;}
    const stats = () => adminOverview({panel,el,api,open:nav.open});
    tab("Dashboard", stats);
    tab("RUBASHKA ombori",async()=>{
      const sources=await api.all("admin/warehouse/sources");
      const select=el("select");select.setAttribute("aria-label","Omborga olinadigan mahsulot");
      for(const source of sources){const option=el("option",`${source.sku} · ${source.name} · ${source.address} · ${source.available_qty} dona`);option.value=source.id;select.append(option);}
      panel.append(el("p","Faqat jismonan qabul qilingan mahsulotni kirim qiling. Sotuvchi omboridagi qoldiq shu miqdorga kamayadi."),select,
        form([["quantity","Qabul miqdori","number"],["reason","Kirim izohi"]],"Omborga qabul qilish",(body,key)=>{
          const source=sources.find(source=>source.id===select.value);
          if(!source)throw Error("UNAVAILABLE");
          return api("admin/warehouse/receive","POST",{variant_id:source.variant_id,location_id:source.location_id,quantity:Number(body.quantity),reason:body.reason},{key});
        }));
            await paged("admin/warehouse/stock",(card,stock)=>{
        card.classList.add("warehouse-stock-card");
        const identity=el("div");identity.className="warehouse-stock-identity";
        const sku=el("span",stock.sku);sku.className="warehouse-sku";
        const name=el("h3",stock.name);name.className="warehouse-product-name";identity.append(sku,name);
        const quantities=el("div");quantities.className="warehouse-quantities";
        for(const [label,value,kind] of [["Jami",stock.on_hand_qty,"total"],["Rezerv",stock.reserved_qty,"reserved"],["Sotuvda",stock.available_qty,"available"]]){
          const item=el("div");item.className="warehouse-quantity warehouse-quantity-"+kind;
          const caption=el("span",label);caption.className="warehouse-quantity-label";
          const amount=el("strong",String(value));amount.className="warehouse-quantity-value";
          item.append(caption,amount);quantities.append(item);
        }
        card.append(identity,quantities);
      });
    });
    tab("Yetkazish tarifi",async()=>{
      const config=await api("admin/delivery-config")||{per_km_uzs:3500,minimum_uzs:0};
      const settings=form([["hub_address","RUBASHKA ombori manzili"],["latitude","Ombor kengligi","number"],["longitude","Ombor uzunligi","number"],["per_km_uzs","1 km narxi, UZS","number"],["minimum_uzs","Minimal yetkazish haqi, UZS","number"]],"Tarifni saqlash",body=>api("admin/delivery-config","POST",{hub_address:body.hub_address,latitude:Number(body.latitude),longitude:Number(body.longitude),per_km_uzs:Number(body.per_km_uzs),minimum_uzs:Number(body.minimum_uzs)}),config);
      for(const name of ["latitude","longitude"])settings.elements[name].required=true;
      panel.append(el("p","Yetkazuvchi: RUBASHKA. Bir buyurtma umumiy ombordan jo‘natiladi. Narx = max(minimal haq, yo‘l km × 1 km narxi), butun so‘mgacha yuqoriga yaxlitlanadi."),settings);
      const map=el("section");map.className="map-picker";settings.insertBefore(map,settings.lastElementChild);
      await locationPicker({container:map,latitude:settings.elements.latitude,longitude:settings.elements.longitude,label:"Ombor xaritasi"});
    });
    tab("Kuryerlar",async()=>{
      const createCourier=form([["name","Kuryer ismi"],["phone","Telefon (+998XXXXXXXXX)"]],"Kuryer qo‘shish",body=>{
        const name=body.name.trim(),phone=body.phone.trim();
        if(!name||name.length>100||!/^\+998\d{9}$/.test(phone))throw Error("INVALID_COURIER");
        return api("admin/couriers","POST",{name,phone});
      });
      createCourier.elements.name.maxLength=100;
      createCourier.elements.phone.maxLength=13;
      createCourier.elements.phone.type="tel";
      panel.append(createCourier);
      await paged("admin/couriers",(card,courier)=>{
        card.classList.add("admin-record","admin-record-courier");
        card.append(el("h3",courier.name),el("p",courier.phone));
        if(courier.linked)card.append(el("p","Hisob bog‘langan"));
        else card.append(button("Hisobni bog‘lash",async()=>{
          await api("admin/couriers/"+courier.id+"/link","POST",{});
          await refreshList();status.textContent="Saqlandi";
        }));
      });
    });
    const adminOrder=async id=>{
      const order=await api("admin/orders/"+id);panel.replaceChildren(orderContents(order,{el}));
      if(order.courier)panel.append(el("p",`Kuryer: ${order.courier.name} · ${order.courier.phone}`));
      const next={PENDING:["PACKING","Yig‘ishni boshlash"],PACKING:["DELIVERING","Kuryerga topshirish"],DELIVERING:["COMPLETED","To‘lov olindi — yakunlash"]}[order.status];
      const change=async status=>{await api("admin/orders/"+id+"/status","POST",{status,reason:"RUBASHKA: "+message(status)});await adminOrder(id);};
      if(next)panel.append(button(next[1],()=>change(next[0])));
      if(order.status==="PACKING") {
        const picker=el("select");picker.setAttribute("aria-label","Kuryer tanlang");
        const empty=el("option","Kuryer tanlang");empty.value="";picker.append(empty);
        const controls=el("section");
        const assignButton=button(order.courier?"Kuryerni qayta tayinlash":"Kuryer tayinlash",async()=>{
          if(!picker.value || picker.value===order.courier?.id)return;
          await api("admin/orders/"+id+"/courier","POST",{courier_id:picker.value});
          await adminOrder(id);
        });
        const updateSelection=()=>{assignButton.disabled=!picker.value || picker.value===order.courier?.id;};
        picker.addEventListener("change",updateSelection);
        updateSelection();
        let revision=0;
        const loadCouriers=async page=>{
          const request=++revision;
          const {data,meta}=await api.page("admin/couriers?page="+page+"&limit=12");
          if(request!==revision || !picker.isConnected)return;
          picker.replaceChildren(empty);
          for(const courier of data) {
            const option=el("option",`${courier.name} · ${courier.phone}`);
            option.value=courier.id;
            picker.append(option);
            if(courier.id===order.courier?.id)picker.value=courier.id;
          }
          updateSelection();
          controls.replaceChildren();
          if(!meta.total)controls.append(el("p","Avval Kuryerlar bo‘limida kuryer qo‘shing."));
          if(page>1)controls.append(button("Oldingi sahifa",()=>loadCouriers(page-1)));
          if(meta.total>meta.limit)controls.append(el("p",page+"-sahifa"));
          if(page*meta.limit<meta.total)controls.append(button("Keyingi sahifa",()=>loadCouriers(page+1)));
        };
        panel.append(picker,assignButton,controls);
        await loadCouriers(1);
      }
      if(order.status==="DELIVERING") {
        const receive=button("Omborga jismonan qaytib kelganini qayd etish",async()=>{
          const confirmation=el("form");
          confirmation.append(el("p","Faqat buyurtma mahsulotlari jismonan RUBASHKA omboriga qaytib kelgan bo‘lsa tasdiqlang."));
          const label=el("label","Qaytarish sababi (majburiy)"),reason=el("textarea");
          reason.name="reason";reason.required=true;reason.maxLength=500;label.append(reason);
          const receipt=el("input");receipt.type="checkbox";receipt.required=true;
          const receiptLabel=el("label","Buyurtma mahsulotlari omborga jismonan qaytib kelganini tasdiqlayman.");receiptLabel.append(receipt);
          const submit=el("button","Omborga qaytganini tasdiqlash");submit.type="submit";confirmation.append(label,receiptLabel,submit);
          submit.disabled=true;
          const updateSubmit=()=>{submit.disabled=!reason.value.trim()||!receipt.checked;};
          reason.addEventListener("input",updateSubmit);receipt.addEventListener("change",updateSubmit);
          confirmation.onsubmit=async event=>{
            event.preventDefault();const trimmedReason=reason.value.trim();
            if(submit.disabled || !trimmedReason || !receipt.checked)return;
            submit.disabled=true;status.textContent="Saqlanmoqda…";
            try {
              await api("admin/orders/"+id+"/status","POST",{status:"RETURNED",reason:trimmedReason});
              await adminOrder(id);status.textContent="Saqlandi";
            } catch(error) {
              status.textContent=message(error.message);updateSubmit();
            }
          };
          receive.replaceWith(confirmation);reason.focus();
        });
        panel.append(receive);
      }
      if(["PENDING","PACKING"].includes(order.status))panel.append(button("Buyurtmani bekor qilish",()=>change("CANCELLED")));
    };
    tab("Buyurtmalar",()=>paged("admin/orders",(card,order)=>{card.classList.add("admin-record","admin-record-order");const meta=el("div");meta.className="admin-record-meta";meta.append(el("time",date(order.created_at)));const chip=orderBadge(el,order.status);chip.className="admin-status";meta.append(chip);card.append(meta,el("h3","Buyurtma "+order.id.slice(0,8)),el("strong",money(order.total)),button("Buyurtma tafsiloti",()=>adminOrder(order.id)));}));
    if(viewer.offline)tab("Demo hisob-kitob",async()=>{
      panel.append(el("p","Faqat demo: bu amal haqiqiy pul o‘tkazmaydi. Komissiya 0%."));
      await paged("admin/settlements",(card,row)=>{
        card.append(el("h3",row.store_name),el("p","Buyurtma "+row.order_id.slice(0,8)),el("p",date(row.created_at)),el("p","Mahsulotlar jami: "+money(row.subtotal)),el("p",row.recorded?"Demo to‘lov qayd etilgan":"Demo to‘lov qayd etilmagan"));
        if(!row.recorded)card.append(button("Demo to‘lovni qayd etish",async()=>{
          await api("admin/settlements/"+row.id+"/record","POST",{});
          await refreshList();status.textContent="Demo to‘lov qayd etildi";
        }));
      });
    });
    if(!viewer.mfa_verified)panel.append(
      form([["code", "Autentifikator kodi"]], "MFA tasdiqlash", async (b) => {
        await api("auth/mfa", "POST", b);
        await show("Dashboard", stats);
      }),
    );
    for (const [key, name] of Object.entries({
      ...labels,
      moderation: "Mahsulot moderatsiyasi",
      audit: "Audit jurnali",
      categories: "Kategoriyalar",
      brands: "Brendlar",
      settings: "Sozlamalar",
      flags: "Funksiyalar",
    }).filter(
      ([k]) => !["products", "pending", "published", "sold_out"].includes(k),
    )) {
      tab(name, async () => {
        if (["categories", "brands"].includes(key))
          panel.append(
            form([["name", "Nomi"]], "Qo‘shish", (b) =>
              api("admin/" + key, "POST", b),
            ),
          );
        if(["categories","brands"].includes(key)){
          const recordType=key==="categories"?"admin-record-category":"admin-record-brand";
          await paged("admin/"+key,(card,record)=>{
            card.classList.add("admin-record",recordType);
            const heading=el("h3",record.name);heading.className="admin-record-title";
            const kind=el("span",key==="categories"?"Kategoriya":"Brend");kind.className="admin-record-kind";
            const actions=el("div");actions.className="admin-record-actions";
            const edit=el("details");edit.className="admin-secondary";
            edit.append(el("summary","Tahrirlash"),form([["name","Nomi"]],"Tahrirlash",body=>api("admin/"+key+"/"+record.id,"POST",body),record));
            actions.append(edit,button("O‘chirish",async()=>{
              await api("admin/"+key+"/"+record.id,"POST",{delete:true});
              status.textContent="Saqlandi";await refreshList();
            }));
            card.append(kind,heading,actions);
          });
          return;
        }
        if (key === "settings")
          panel.append(
            form(
              [
                ["name", "Nomi"],
                ["value", "Qiymat"],
              ],
              "Saqlash",
              (b) => api("admin/settings", "POST", {...b,value:JSON.parse(b.value)}),
            ),
          );
        if (key === "flags")
          panel.append(
            form([["name", "Funksiya nomi"]], "Funksiyani yoqish", (b) =>
              api("admin/flags", "POST", { ...b, enabled: true }),
            ),
          );
        await paged("admin/" + key, (card, r) => {
          card.classList.add("admin-record", "admin-record-" + key);
          const meta=el("div");meta.className="admin-record-meta";
          if(r.created_at)meta.append(el("time",date(r.created_at,false)));
          const statusText=r.status?message(r.status):key==="users"?(r.blocked?"Bloklangan":"Faol"):null;
          if(statusText){const chip=el("span",statusText);chip.className="admin-status";meta.append(chip);}
          if(meta.childNodes.length)card.append(meta);
          card.append(
            el(
              "h3",
              r.name || r.business_name || r.display_name || r.action || r.id,
            ),
            el("p", key==="users"?r.phone||"":key==="stores"?[r.region,r.phone].filter(Boolean).join(" · "):key==="applications"?[r.address,r.reason].filter(Boolean).join(" · "):key==="moderation"?[r.store_name,r.category_name].filter(Boolean).join(" · "):key==="audit"?[r.action,r.resource_id].filter(Boolean).join(" · "):key==="settings"?r.name||"":r.phone||""),
          );
          const command = (label, body) => {
              const action=button(label, async () => {
                await api("admin/" + key + "/" + r.id, "POST", body);
                status.textContent = "Saqlandi";
                await refreshList();
              });
              if(label==="Bloklash"||label==="O‘chirish")action.className="danger";
              card.append(action);
            };
          if (
            key === "applications" &&
            ["SUBMITTED", "UNDER_REVIEW"].includes(r.status)
          ) {
            command("Tasdiqlash", { decision: "APPROVED" });
            const details=el("details");details.className="admin-secondary";details.append(el("summary","Rad etish sababi"),
              form([["reason", "Rad etish sababi"]], "Rad etish", (b) =>
                api("admin/" + key + "/" + r.id, "POST", {
                  ...b,
                  decision: "REJECTED",
                }),
              ));card.append(details);
          }
          if (key === "moderation") {
            command(r.status === "APPROVED" ? "Nashr qilish" : "Tasdiqlash", {
              decision: r.status === "APPROVED" ? "PUBLISHED" : "APPROVED",
            });
            if (r.status === "PENDING_REVIEW") {
              const details=el("details");details.className="admin-secondary";details.append(el("summary","Rad etish"),
                form([["reason", "Sabab"]], "Rad etish", (b) =>
                  api("admin/moderation/" + r.id, "POST", {
                    ...b,
                    decision: "REJECTED",
                  }),
                ));card.append(details);
            }
          }
          if (key === "stores")
            command(r.status === "ACTIVE" ? "To‘xtatish" : "Faollashtirish", {
              status: r.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
            });
          if (key === "flags")
            card.append(
              button(r.enabled ? "O‘chirish" : "Yoqish", async () => {
                await api("admin/flags", "POST", {
                  name: r.name,
                  enabled: !r.enabled,
                });
                await refreshList();
              },
              ),
            );
          if (key === "users")
            command(r.blocked ? "Blokdan chiqarish" : "Bloklash", {
              blocked: !r.blocked,
            });
          if (["categories", "brands"].includes(key)) {
            card.append(form([["name", "Nomi"]], "Tahrirlash", b => api("admin/" + key + "/" + r.id, "POST", b), r));
            command("O‘chirish", { delete: true });
          }
          if (key === "settings") {const details=el("details");details.className="admin-secondary";details.append(el("summary","Qiymatni tahrirlash"),form([["value", "Qiymat (JSON)"]], "Qiymatni saqlash", b => api("admin/settings", "POST", {name:r.name,value:JSON.parse(b.value)}), {value:JSON.stringify(r.value)}));card.append(details);}
        });
      });
    }
    if(viewer.is_demo)await show("Dashboard",stats);
    return;
  }
  const stores = await api("seller/stores");
  if (!stores.length) {
    panel.append(el("p", "Avval sotuvchi arizasini yuboring."));
    return;
  }
  let store = stores[0];
  const picker = el("select");
  for (const s of stores) {
    const o = el("option", s.name);
    o.value = s.id;
    picker.append(o);
  }
  picker.setAttribute("aria-label","Do‘kon");nav.head.after(picker);
  const call = (action, method = "GET", body, options) =>
    api("seller/" + store.id + "/" + action, method, body, options);
  const route = action => "seller/" + store.id + "/" + action;
  const stats = async () => {
    const heading=panel.firstChild;
    const [d] = await call("dashboard");
    if(panel.firstChild===heading && panel.isConnected)nav.stats(d,true);
  };
  picker.onchange = () => {
    store = stores.find((s) => s.id === picker.value);
    show("Dashboard", stats).catch((e) => {
      status.textContent = e.message;
    });
  };
  tab("Dashboard", stats);
  tab("Mahsulotlar", async () =>
    paged(route("products"), (card, p) => {
      card.classList.add("seller-record","seller-product-record");
      const state=el("p",message(p.status));state.className="seller-status-chip status-"+String(p.status).toLowerCase();
      card.append(el("h3", p.name), state);
      const editDetails=el("details"),editSummary=el("summary","Mahsulot ma’lumotini tahrirlash");editDetails.append(editSummary,
        form(
          [
            ["name", "Yangi nom"],
            ["description", "Yangi tavsif"],
          ],
          "Tahrirlash",
          (b) =>
            call("edit", "POST", {
              ...b,
              product_id: p.id,
              category_id: p.category_id,
            }),
          p,
        ));
      card.append(editDetails);
      const sizeDetails=el("details"),sizeSummary=el("summary","O‘lcham jadvalini boshqarish");
      sizeDetails.append(sizeSummary,form(
          [
            ["size", "O‘lcham"],
            ["chest", "Ko‘krak aylanasi, sm", "number"],
          ],
          "O‘lcham jadvaliga qo‘shish",
          (b) =>
            call("size-chart", "POST", {
              product_id: p.id,
              size: b.size,
              measurements_cm: { chest: Number(b.chest) },
            }),
        ));
      card.append(sizeDetails);
      for (const [action, label] of [
        ["submit", "Moderatsiyaga yuborish"],
        ["archive", "Arxivlash"],
      ])
        {
          const allowed=action==="submit"?["DRAFT","REJECTED"].includes(p.status):p.status!=="ARCHIVED";
          if(!allowed)continue;
          const command = button(label, async () => {
            await call(action, "POST", { product_id: p.id });
            status.textContent = "Saqlandi";
            await refreshList();
          });
          card.append(command);
        }
      const variantDetails=el("details"),variantSummary=el("summary","Variant qo‘shish");
      variantDetails.append(variantSummary,form(
          [
            ["sku", "SKU"],
            ["color", "Rang"],
            ["size", "O‘lcham"],
            ["price", "Narx, UZS", "number"],
            ["sale_price", "Chegirmali narx (ixtiyoriy)", "number"],
          ],
          "Variant qo‘shish",
          (b) =>
            call("variants", "POST", {
              ...b,
              price: Number(b.price),
              sale_price: b.sale_price ? Number(b.sale_price) : null,
              product_id: p.id,
            }),
        ));
      card.append(variantDetails);
      const image = el("input");
      image.type = "file";
      image.setAttribute("aria-label", "Mahsulot surati");
      image.accept = "image/png,image/jpeg,image/webp";
      const tryonLabel = el("label", "Virtual kiyib ko‘rish uchun mos");
      const tryon = el("input");
      tryon.type = "checkbox";
      tryonLabel.append(tryon);
      const primaryLabel = el("label", "Asosiy surat");
      const primary = el("input");
      primary.type = "checkbox";
      primary.checked = true;
      primaryLabel.append(primary);
      const photoDetails=el("details"),photoSummary=el("summary","Mahsulot surati va kiyib ko‘rish sozlamalari");
      photoDetails.append(photoSummary,tryonLabel,primaryLabel,image,
        button("Suratni yuklash", async () => {
          const f = image.files[0];
          if (!f || f.size > 5242880) throw Error("5 MB gacha surat tanlang");
          const reader = new FileReader();
          const encoded = await new Promise((resolve, reject) => {
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
          await call("images", "POST", {
            product_id: p.id,
            image: encoded,
            mime: f.type,
            primary: primary.checked,
            tryon: tryon.checked,
          });
          status.textContent = "Surat saqlandi";
        }));
      card.append(photoDetails);
      const galleryDetails=el("details"),gallerySummary=el("summary","Qo‘shimcha surat va variant galereyasi");galleryDetails.append(gallerySummary);
      const galleryButton=button("Suratlar va variant galereyasi", async () => {
        const gallery = el("section");
        const variants = await api.all(route("variants?product_id=" + p.id));
        const selector = el("select");
        selector.setAttribute("aria-label", "Surat varianti");
        const all = el("option", "Barcha variantlar"); all.value = ""; selector.append(all);
        for (const v of variants) { const option = el("option", v.sku + " · " + v.color + " · " + v.size); option.value=v.id; selector.append(option); }
        const upload = el("input"); upload.type="file"; upload.accept="image/png,image/jpeg,image/webp"; upload.setAttribute("aria-label", "Variant surati");
        gallery.append(selector, upload, button("Variant suratini yuklash", async () => {
          const file=upload.files[0];
          if (!file || file.size>5242880) throw Error("IMAGE_SIZE");
          const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});
          await call("images","POST",{product_id:p.id,variant_id:selector.value||null,image:encoded,mime:file.type,primary:false,tryon:false});
          await loadImages();
        }));
        const images = el("section"); gallery.append(images); galleryDetails.querySelector("section")?.remove(); galleryDetails.append(gallery);
        async function loadImages() {
          images.replaceChildren();
          for (const item of await api.all(route("images?product_id="+p.id))) {
            const tile=el("article");
            const blob=await api.image(item.object_key);
            const reader=new FileReader();
            const src=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
            const preview=el("img");preview.src=src;preview.alt=p.name;
            tile.append(preview,el("p",item.variant_ids.map(id=>variants.find(v=>v.id===id)?.sku||id).join(", ")||"Barcha variantlar"),
              button("Asosiy surat qilish",async()=>{await call("image-edit","POST",{product_id:p.id,image_id:item.id,primary:true,tryon:item.tryon});await loadImages();}),
              button("Suratni o‘chirish",async()=>{await call("image-delete","POST",{product_id:p.id,image_id:item.id});await loadImages();}));
            images.append(tile);
          }
        }
        await loadImages();
      });galleryDetails.append(galleryButton);card.append(galleryDetails);
      const controls=el("details");controls.className="product-tools";
      controls.append(el("summary","Boshqarish"),editDetails,sizeDetails,variantDetails,photoDetails,galleryDetails);
      for(const cmd of card.querySelectorAll(":scope > button"))if(cmd.textContent==="Arxivlash"){cmd.className="danger";controls.append(cmd);}
      card.append(controls);
    }),
  );
  tab("Mahsulot qo‘shish", async () => {
    const heading=panel.firstChild;
    const [brands,cats]=await Promise.all([api("brands"),api("categories")]);
    if(!heading.isConnected)return;
    const brand=el("select");
    brand.setAttribute("aria-label", "Brend");
    const empty = el("option", "Brendsiz");
    empty.value = "";
    brand.append(empty);
    for (const b of brands) {
      const o = el("option", b.name);
      o.value = b.id;
      brand.append(o);
    }
    const select=el("select");
    select.setAttribute("aria-label", "Kategoriya");
    for (const c of cats) {
      const o = el("option", c.name);
      o.value = c.id;
      select.append(o);
    }
    panel.append(
      select,
      brand,
      form(
        [
          ["name", "Nomi"],
          ["description", "Tavsif"],
          ["material", "Material"],
        ],
        "Saqlash",
        (b) =>
          call("products", "POST", {
            ...b,
            category_id: select.value,
            brand_id: brand.value || null,
          }),
      ),
    );
  });
  tab("Kategoriyalar", async () =>
    rows(await api("categories"), (c, r) => c.append(el("h3", r.name))),
  );
  tab("Ombor", async () => {
    const locations = await api.all(route("locations"));
    await paged(route("variants"), (card, v) => {
      card.classList.add("seller-record");
      card.append(el("h3", v.sku + " · " + v.color + " · " + v.size));
      for (const loc of locations) {
        const balance = v.inventory.find(
          (i) => i.location_id === loc.id && i.variant_id === v.id,
        );
        card.append(
          el(
            "p",
            loc.address + " · " + (balance?.available_qty ?? 0) + " dona",
          ),
          form(
            [
              ["delta", "O‘zgarish (+/−)", "number"],
              ["reason", "Sabab"],
            ],
            "Qoldiqni yangilash",
            (b, key) =>
              call("inventory", "POST", {
                ...b,
                delta: Number(b.delta),
                variant_id: v.id,
                location_id: loc.id,
              }, {key}),
          ),
        );
      }
    });
  });
  tab("Qoldiq harakatlari", async () =>
    paged(route("movements"), (card, r) => {
      card.classList.add("seller-record");
      card.append(el("p", r.reason + " · " + r.on_hand_delta + " → " + r.resulting_qty),el("small", date(r.created_at)));
    }
    ),
  );
  tab("Kam qolgan variantlar", async () =>
    paged(
      route("inventory?low=true"),
      (card, i) => {
        card.classList.add("seller-record");
        const chip=el("p",i.available_qty===0?"Tugagan":"Kam qoldi");chip.className="seller-status-chip "+(i.available_qty===0?"status-empty":"status-low");
        card.append(
          chip,
          el("p", i.variant_id + " · " + i.available_qty + " dona"),
        );
      },
    ),
  );
  tab("RUBASHKA ombori",()=>paged(route("warehouse"),(card,stock)=>{
      card.classList.add("seller-record","warehouse-stock-card");
      const identity=el("div");identity.className="warehouse-stock-identity";
      const sku=el("span",stock.sku);sku.className="warehouse-sku";
      const name=el("h3",stock.name);name.className="warehouse-product-name";identity.append(sku,name);
      const quantities=el("div");quantities.className="warehouse-quantities";
      for(const [label,value,kind] of [["Jami",stock.on_hand_qty,"total"],["Rezerv",stock.reserved_qty,"reserved"],["Sotuvda",stock.available_qty,"available"]]){
        const item=el("div");item.className="warehouse-quantity warehouse-quantity-"+kind;
        const caption=el("span",label);caption.className="warehouse-quantity-label";
        const amount=el("strong",String(value));amount.className="warehouse-quantity-value";
        item.append(caption,amount);quantities.append(item);
      }
      card.append(identity,quantities);
    }));
  tab("Buyurtmalar",()=>paged(route("orders"),(card,group)=>{
    card.append(el("h3","Buyurtma "+group.order_id.slice(0,8)),orderBadge(el,group.status));
    for(const item of group.items)card.append(el("p",`${item.name} · ${item.sku} × ${item.quantity}`));
  }));
  tab("Hisob-kitob",async()=>{
    const summary=await api(route("settlements/summary"));
    panel.append(el("p",`Yakunlangan buyurtmalar: ${summary.orders}`),el("p","Mahsulotlar jami: "+money(summary.gross)));
    await paged(route("settlements"),(card,settlement)=>card.append(
      el("h3",settlement.store_name),el("p","Buyurtma "+settlement.order_id.slice(0,8)),
      el("p",date(settlement.created_at)),
      el("p","Mahsulotlar jami: "+money(settlement.subtotal)),
      ...(viewer.offline?[el("p",settlement.recorded?"Demo to‘lov qayd etilgan":"Demo to‘lov hali qayd etilmagan")]:[]),
    ));
  });
  tab("Hisobotlar",async()=>{
    const report=await api(route("reports"));
    panel.append(el("h3","Savdo bo‘lgan oxirgi 12 oy"));
    if(!report.months.length)panel.append(el("p","Hozircha to‘langan savdolar yo‘q."));
    else for(const month of report.months){
      const card=el("article");
      card.append(el("h4",month.month),el("p","Buyurtmalar: "+month.orders),el("p","Mahsulotlar savdosi: "+money(month.gross)));
      panel.append(card);
    }
    panel.append(el("h3","Eng ko‘p sotilgan mahsulotlar (barcha vaqt)"));
    if(!report.products.length)panel.append(el("p","Hozircha sotilgan mahsulotlar yo‘q."));
    else for(const product of report.products){
      const card=el("article");
      card.append(el("h4",product.name),el("p","SKU: "+product.sku),el("p","Sotilgan: "+product.quantity+" dona"),el("p","Mahsulotlar savdosi: "+money(product.gross)));
      panel.append(card);
    }
  });
  tab("Do‘kon sozlamalari", async () => {
    const [settings] = await call("settings");
    const f = form(
        [
          ["name", "Do‘kon nomi"],
          ["region", "Hudud"],
          ["phone", "Telefon"],
          ["description", "Tavsif"],
        ],
        "Saqlash",
        (b) => call("settings", "POST", {...b,hours:JSON.stringify(dayInputs.filter(day=>day.enabled.checked).map(day=>({day:day.day,open:day.open.value,close:day.close.value})))}),
        settings,
      );
    const dayInputs=[];
    for (const [index, name] of ["Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba","Yakshanba"].entries()) {
      const day=index+1, saved=settings.hours?.find(item=>item.day===day);
      const wrap=el("fieldset"),legend=el("legend",name),enabled=el("input"),open=el("input"),close=el("input");
      enabled.type="checkbox"; enabled.checked=Boolean(saved); enabled.setAttribute("aria-label",name+" ishlaydi");
      open.type=close.type="time";open.value=saved?.open||"09:00";close.value=saved?.close||"18:00";
      open.setAttribute("aria-label",name+" ochilish");close.setAttribute("aria-label",name+" yopilish");
      const update=()=>{open.disabled=close.disabled=!enabled.checked;open.required=close.required=enabled.checked;};enabled.onchange=update;update();
      wrap.append(legend,enabled,open,close);f.insertBefore(wrap,f.lastElementChild);dayInputs.push({day,enabled,open,close});
    }
    panel.append(f);
  });
  tab("Manzillar", async () => {
    const fields = [
      ["address", "Manzil"],
      ["latitude", "Kenglik (ixtiyoriy)", "number"],
      ["longitude", "Uzunlik (ixtiyoriy)", "number"],
    ];
    const save = (b, id) =>
      call("locations", "POST", {
        ...b,
        location_id: id,
        latitude: b.latitude ? Number(b.latitude) : null,
        longitude: b.longitude ? Number(b.longitude) : null,
      });
    panel.append(form(fields, "Manzil qo‘shish", (b) => save(b)));
    for (const loc of await api.all(route("locations"))) {
      const card = el("article");
      card.append(
        el("p", loc.address),
        form(fields, "Manzilni tahrirlash", (b) => save(b, loc.id), loc),
      );
      panel.append(card);
    }
  });
  tab("Logotip va banner", async () => {
    for (const [kind, label] of [
      ["logo", "Logotip"],
      ["banner", "Banner"],
    ]) {
      const file = el("input");
      file.type = "file";
      file.accept = "image/png,image/jpeg,image/webp";
      file.setAttribute("aria-label", label);
      panel.append(
        file,
        button(label + " yuklash", async () => {
          const f = file.files[0];
          if (!f || f.size > 5242880) throw Error("5 MB gacha surat tanlang");
          const bytes = new Uint8Array(await f.arrayBuffer());
          let binary = "";
          for (const byte of bytes) binary += String.fromCharCode(byte);
          await call("artwork", "POST", {
            kind,
            mime: f.type,
            image: btoa(binary),
          });
          status.textContent = "Saqlandi";
        }),
      );
    }
  });
  tab("Variantlarni tahrirlash", async () =>
    paged(route("variants"), (card, v) => {
      card.append(
        el("h3", v.sku),
        form(
          [
            ["sku", "SKU"],
            ["color", "Rang"],
            ["size", "O‘lcham"],
            ["price", "Narx", "number"],
            ["sale_price", "Chegirmali narx", "number"],
          ],
          "Variantni saqlash",
          (b) =>
            call("variant-edit", "POST", {
              ...b,
              product_id: v.product_id,
              variant_id: v.id,
              active: v.active,
              price: Number(b.price),
              sale_price: b.sale_price ? Number(b.sale_price) : null,
            }),
          v,
        ),
        button(v.active ? "Nofaol qilish" : "Faollashtirish", () =>
          call("variant-edit", "POST", {
            product_id: v.product_id,
            variant_id: v.id,
            sku: v.sku,
            color: v.color,
            size: v.size,
            price: Number(v.price),
            sale_price: v.sale_price === null ? null : Number(v.sale_price),
            active: !v.active,
          }),
        ),
      );
    }),
  );
  tab("Profil", async () => {
    const p = await api("profile");
    panel.append(
      el("p", p.phone),
      form([["display_name", "Ism"]], "Saqlash", (b) =>
        api("profile", "PATCH", b),
      ),
    );
  });
  await show("Dashboard", stats);
}
