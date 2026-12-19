import {sellerCopy} from "./seller-copy.js";
import {serviceCopy} from "./service-copy.js";
import {statusCopy} from "./status-copy.js";
import {translations} from "./translations.js";
import {glyph} from "./symbols.js";
const extra={
 "Kategoriya":["Категория","Category"],"Rezerv":["В резерве","Reserved"],"Sotuvda":["В продаже","Available"],
 "Kunlik":["День","Day"],"Haftalik":["Неделя","Week"],"Oylik":["Месяц","Month"],"Yillik":["Год","Year"],
 "Davr":["Период","Period"],"Sana tanlash":["Выбрать дату","Choose date"],"Bugun":["Сегодня","Today"],
 "Joriy holat":["Текущее состояние","Current overview"],"Faollik":["Активность","Activity"],
 "Qabul qilingan qarorlar":["Решения модерации","Moderation decisions"],"Yangi buyurtmalar":["Новые заказы","New orders"],
 "Ombor kirimi (dona)":["Приход на склад (шт.)","Incoming stock (units)"],"Kuryer tayinlovlari":["Назначения курьеров","Courier assignments"],
 "Navbatda":["В очереди","Queued"],"Faol buyurtmalar":["Активные заказы","Open orders"],"Sotuvda (dona)":["В наличии (шт.)","Available units"],"Ro‘yxatdagi kuryerlar":["Зарегистрированные курьеры","Registered couriers"],
 "Boshqa holatlar":["Другие статусы","Other statuses"],"Toshkent vaqti":["Время Ташкента","Tashkent time"],
 "Tanlangan davrda harakat yo‘q":["Нет активности за период","No activity in this period"],
 "Statistikani yuklab bo‘lmadi.":["Не удалось загрузить статистику.","Could not load statistics."],
 "Jadval ko‘rinishi":["Таблица","View data table"],"Davr bo‘yicha jami":["Итого за период","Period total"],
 "Oldingi davr":["Предыдущий период","Previous period"],"Keyingi davr":["Следующий период","Next period"],
 "Sana":["Дата","Date"],"Jami mahsulotlar":["Всего товаров","All products"],"Tanlangan ko‘rsatkich":["Показатель","Selected metric"],

 "Qishki effektlar":["Зимние эффекты","Winter effects"],
 "Boshqarish":["Управление","Manage"],"Kuryer":["Курьер","Courier"],
 "Qishki kolleksiya":["Зимняя коллекция","Winter collection"],"Qishki mavsum":["Зимний сезон","Winter season"],
 "Kunduzgi rejim":["Светлая тема","Light mode"],"Tungi rejim":["Тёмная тема","Dark mode"],
 "Til":["Язык","Language"],"Boshqaruv":["Управление","Management"],"Savdo":["Торговля","Commerce"],"Yetkazish va ombor":["Склад и доставка","Logistics"],
 "Katalog va savdo":["Каталог и продажи","Catalog and sales"],"Tizim":["Система","System"],"Do‘kon boshqaruvi":["Управление магазином","Store management"],
 "Menyu":["Меню","Menu"],"Menyuni yopish":["Закрыть меню","Close menu"],"Menyuni yig‘ish":["Свернуть меню","Collapse menu"],"Menyuni kengaytirish":["Развернуть меню","Expand menu"],
 "Vitrinaga qaytish":["К витрине","Back to store"],"Vitrina":["Витрина","Storefront"],
 "Tezkor amallar":["Быстрые действия","Quick actions"],"Mahsulotlar holati":["Состояние товаров","Product status"],
 "Barcha mahsulotlar":["Все товары","All products"],"Faol do‘konlar":["Активные магазины","Active stores"],"Yangi arizalar":["Новые заявки","New applications"],
 "Kutilayotgan arizalar":["Ожидающие заявки","Pending applications"],"Ko‘rib chiqish":["Рассмотреть","Review"],
 "Shaxsiy ma’lumotlar":["Личные данные","Personal information"],"Xavfsizlik":["Безопасность","Security"],
 "Sotuvchi bo‘lish":["Стать продавцом","Become a seller"],"Kabinet":["Кабинет","Workspace"],"Hisob":["Аккаунт","Account"],
 "Yetkazmalar":["Доставки","Deliveries"],"Yangilash":["Обновить","Refresh"],"Hozir sizga biriktirilgan faol yetkazmalar yo‘q.":["Сейчас у вас нет активных доставок.","You have no active deliveries."],
 "Profilga qaytish":["К профилю","Back to profile"],"Yangi topshiriqlar shu yerda ko‘rinadi.":["Новые задания появятся здесь.","New assignments will appear here."],
 "Dashboard":["Обзор","Dashboard"],"Hisobdan chiqish":["Выйти","Sign out"],"Foydalanuvchilar":["Пользователи","Users"],"Arizalar":["Заявки","Applications"],
 "Sahifani yangilash":["Обновить страницу","Refresh page"],"ta yozuv":["записей","records"],"sahifa":["стр.","page"],"ta mahsulot":["товаров","products"],
 "so‘mdan":["сум и выше","UZS and up"],"so‘m":["сум","UZS"],"Yuklanmoqda…":["Загрузка…","Loading…"],
 "Yangi nom":["Новое название","New name"],"Yangi tavsif":["Новое описание","New description"],"O‘lchamlar":["Размеры","Sizes"],"Mahsulot surati":["Фото товара","Product photo"],
 "Ombor va qoldiq":["Склад и остатки","Inventory"],"Do‘kon":["Магазин","Shop"],"Asosiy":["Главная","Home"],"Xaridor":["Покупатель","Customer"]
};
const copy={...statusCopy,...serviceCopy,...sellerCopy,...translations,...extra};
const root=document.documentElement;
let language=localStorage.getItem("rubashka.lang")||"uz";
if(!["uz","ru","en"].includes(language))language="uz";
root.lang=language;
const originals=new WeakMap();
const rules=Object.keys(copy).filter(k=>k.trim().length>2).sort((a,b)=>b.length-a.length);
function translate(value){
 if(language==="uz"||!value.trim())return value;
 const i=language==="ru"?0:1,key=value.trim();
 if(Object.hasOwn(copy,key))return value.replace(key,()=>copy[key][i]);
 if(!/[0-9·:]/.test(value))return value;
 if(key.endsWith("so‘mdan"))return value.slice(0,value.lastIndexOf("so‘mdan"))+copy["so‘mdan"][i];
 return value.split(/(\s*·\s*|:\s*|\d+|\s+-\s+)/).map(part=>{
   const text=part.trim().replace(/^-/,"");
   if(Object.hasOwn(copy,text))return part.replace(text,()=>copy[text][i]);
   const prefix=rules.find(k=>text.startsWith(k+" "));
   return prefix?part.replace(prefix,()=>copy[prefix][i]):part;
 }).join("");
}
function localize(node){
 if(!node.isConnected)return;
 if(node.nodeType===3){
   if(node.parentElement?.closest("script,style,textarea,[translate=no],.leaflet-container"))return;
   const source=originals.get(node);
   const raw=source?.output===node.data?source.raw:node.data,output=translate(raw);
   originals.set(node,{raw,output});
   if(node.data!==output)node.data=output;
   return;
 }
 if(node.nodeType!==1||node.matches("script,style,svg,textarea,[translate=no]"))return;
 if(node.tagName==="OPTION"&&!node.hasAttribute("value"))node.value=node.textContent;
 const attrs=originals.get(node)||{};
 for(const key of ["placeholder","title","aria-label"]){
   const value=node.getAttribute(key);if(!value)continue;
   const raw=attrs[key]?.output===value?attrs[key].raw:value,output=translate(raw);
   attrs[key]={raw,output};if(value!==output)node.setAttribute(key,output);
 }
 originals.set(node,attrs);
 for(const child of node.childNodes)localize(child);
}
function winterEffects(){
 const control=document.createElement("button");
 control.type="button";
 control.className="winter-switch";
 control.title="Qishki effektlar";
 control.setAttribute("aria-label",control.title);
 control.append(glyph("snowflake"));
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const scene=document.createElement("canvas");
 scene.className="snow-field";
 scene.setAttribute("aria-hidden","true");
 document.body.prepend(scene);
 const ctx=scene.getContext("2d");
 let key,enabled;
 function selectScope(){
   const shop=document.body.dataset.shop==="true";
   key=shop?"rubashka.winter":"rubashka.winter.workspace";
   enabled=(localStorage.getItem(key)??(shop?"on":"off"))==="on";
   sync();
 }
 let width=0,height=0,flakes=[],frame=0,last=0;
 const random=Math.random;
 function size(){
   width=innerWidth;height=innerHeight;
   const scale=Math.min(devicePixelRatio||1,1.5);
   scene.width=Math.round(width*scale);scene.height=Math.round(height*scale);
   ctx.setTransform(scale,0,0,scale,0,0);
   flakes=Array.from({length:Math.min(185,Math.max(55,Math.round(width*height/6000)))},(_,i)=>{
     const depth=random(),crystal=i%9===0;
     return {x:random()*width,y:random()*height,phase:random()*Math.PI*2,
       speed:12+depth*35,r:crystal?5+random()*6:1+depth*2.5,crystal};
   });
   last=0;
 }
 // Six branches with paired tips, rotated around the particle's centre.
 function crystal(r,angle){
   ctx.rotate(angle);
   ctx.lineWidth=1.25;
   ctx.lineCap="round";
   ctx.beginPath();
   for(let i=0;i<6;i++){
     ctx.moveTo(0,0);ctx.lineTo(0,-r);
     ctx.moveTo(-r*.24,-r*.75);ctx.lineTo(0,-r*.51);ctx.lineTo(r*.24,-r*.75);
     ctx.rotate(Math.PI/3);
   }
   ctx.stroke();
 }
 function draw(time){
   const dt=last?Math.min((time-last)/1000,.08):0;
   last=time;
   const dark=root.dataset.theme==="dark";
   ctx.clearRect(0,0,width,height);
   for(const f of flakes){
     f.phase+=dt*.65;
     f.y+=dt*f.speed;
     f.x+=dt*(6+Math.sin(f.phase)*14);
     if(f.y>height+12){f.y=-12;f.x=random()*width;}
     if(f.x>width+12)f.x=-12;
     if(f.x< -12)f.x=width+12;
     ctx.save();
     ctx.translate(f.x,f.y);
     const edge=f.x<width*.13||f.x>width*.87;
     ctx.globalAlpha=(edge?.85:.53)*(.8+.2*Math.cos(f.phase));
     ctx.strokeStyle=dark?"#bdeaff":"#76abc3";
     ctx.fillStyle=dark||f.r>2.3?"#fff":"#86bcd4";
     if(f.crystal)crystal(f.r,f.phase*.6);
     else{ctx.beginPath();ctx.arc(0,0,f.r,0,Math.PI*2);ctx.fill();}
     ctx.restore();
   }
 }
 function animate(time){
   if(!last||time-last>=33)draw(time);
   frame=requestAnimationFrame(animate);
 }
 function sync(){
   cancelAnimationFrame(frame);
   root.dataset.winter=enabled?"on":"off";
   control.setAttribute("aria-pressed",String(enabled));
   scene.hidden=!enabled;
   if(!enabled||document.hidden)return;
   if(width!==innerWidth||height!==innerHeight)size();
   last=0;draw(0);
   if(!reduced.matches)frame=requestAnimationFrame(animate);
 }
 control.onclick=()=>{
   enabled=!enabled;
   localStorage.setItem(key,enabled?"on":"off");
   sync();
 };
 window.addEventListener("resize",sync);
 document.addEventListener("visibilitychange",sync);
 reduced.addEventListener("change",sync);
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:["data-theme"]});
 new MutationObserver(selectScope).observe(document.body,{attributes:true,attributeFilter:["data-shop"]});
 selectScope();
 return control;
}
export function preferences(){
 const tools=document.createElement("div");tools.className="preferences";
 const lang=document.createElement("select");lang.setAttribute("aria-label","Til");
 for(const [code,label] of [["uz","UZ"],["ru","RU"],["en","EN"]])lang.append(new Option(label,code));
 lang.value=language;
 lang.onchange=()=>{language=lang.value;root.lang=language;localStorage.setItem("rubashka.lang",language);localize(document.body);};
 const toggle=document.createElement("button");toggle.type="button";toggle.className="theme-switch";
 function paint(mode){
  root.dataset.theme=mode;
  const dark=mode==="dark";
  toggle.title=dark?"Kunduzgi rejim":"Tungi rejim";toggle.setAttribute("aria-label",toggle.title);
  toggle.replaceChildren(glyph(dark?"sun":"moon"));
 }
 paint(localStorage.getItem("rubashka.theme")||"light");
 toggle.onclick=()=>{paint(root.dataset.theme==="dark"?"light":"dark");localStorage.setItem("rubashka.theme",root.dataset.theme);};
 tools.append(lang,winterEffects(),toggle);document.querySelector(".mast").append(tools);
 localize(document.body);
 new MutationObserver(changes=>{
   for(const change of changes){
    if(change.type==="childList"){for(const node of change.addedNodes)localize(node);}
    else localize(change.target);
   }
 }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["title","placeholder","aria-label"]});
}
