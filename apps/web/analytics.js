import {glyph} from "./symbols.js";

const metrics=[
 ["moderation","Mahsulot moderatsiyasi","Qabul qilingan qarorlar","Navbatda","shield-check","#168368"],
 ["orders","Buyurtmalar","Yangi buyurtmalar","Faol buyurtmalar","shopping-bag","#4283cf"],
 ["warehouse","RUBASHKA ombori","Ombor kirimi (dona)","Sotuvda (dona)","warehouse","#8461c4"],
 ["couriers","Kuryerlar","Kuryer tayinlovlari","Ro‘yxatdagi kuryerlar","truck","#cd7824"]
];
const periods={day:"Kunlik",week:"Haftalik",month:"Oylik",year:"Yillik"};
const number=n=>Number(n).toLocaleString("uz-UZ");
const dateLabel=iso=>iso.split("-").reverse().join(".");
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tashkent"}).format(new Date());

export async function adminOverview({panel,el,api,open}){
 const make=(tag,cls,text)=>{const node=el(tag,text);node.className=cls;return node;};
 const action=(name,fn,symbol)=>{
   const b=el("button",symbol?"":name);
   if(symbol){b.append(glyph(symbol));b.setAttribute("aria-label",name);b.title=name;}
   b.onclick=fn;return b;
 };
 const host=make("div","overview"),filter=make("div","report-filter"),tabs=make("div","report-periods");
 const body=make("div","report-body"),range=make("div","report-range");
 const date=el("input");date.type="date";date.setAttribute("aria-label","Sana tanlash");date.max=today();date.min="2000-01-01";date.value=today();
 let period="month",selected,request=0;
 const back=action("Oldingi davr",()=>step(-1)),next=action("Keyingi davr",()=>step(1));
 back.replaceChildren(glyph("chevron-right"));next.replaceChildren(glyph("chevron-right"));
 for(const [btn,label] of [[back,"Oldingi davr"],[next,"Keyingi davr"]])btn.setAttribute("aria-label",label);
 const controls=make("div","report-date");
 const calendar=make("label","calendar-field"),display=el("span");
 calendar.append(display,date);
 controls.append(back,calendar,next,action("Bugun",()=>{date.value=today();load();}));
 function step(direction){
   const d=new Date(date.value+"T00:00:00Z");
   if(period==="month")d.setUTCMonth(d.getUTCMonth()+direction,1);
   else if(period==="year")d.setUTCFullYear(d.getUTCFullYear()+direction,0,1);
   else d.setUTCDate(d.getUTCDate()+direction*(period==="day"?1:7));
   const iso=d.toISOString().slice(0,10);
   date.value=iso>today()?today():iso;load();
 }
 date.onchange=()=>{if(!date.value||!date.checkValidity()){date.reportValidity();return;}load();};
 for(const [key,label] of Object.entries(periods)){
   const b=action(label,()=>{period=key;if(!date.value||!date.checkValidity())date.value=today();load();});
   b.dataset.period=key;tabs.append(b);
 }
 filter.append(tabs,controls);
 host.append(filter,range,body);panel.append(host);
 async function load(){
   display.textContent=dateLabel(date.value);
   const ticket=++request;
   for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.period===period));
   range.textContent="";back.disabled=next.disabled=true;
   body.replaceChildren(el("p","Yuklanmoqda…"));body.setAttribute("aria-busy","true");
   try{
     const [data]=await api("admin/dashboard?"+new URLSearchParams({period,date:date.value}));
     if(ticket!==request||!host.isConnected)return;
     const a=data.analytics;
     back.disabled=a.start<=date.min;next.disabled=a.end>=today();
     range.append(el("strong",dateLabel(a.start)+(a.start===a.end?"":" – "+dateLabel(a.end))),el("span","Toshkent vaqti"));
     if(!selected)selected=metrics.reduce((best,m)=>a.totals[m[0]]>a.totals[best[0]]?m:best)[0];
     const cards=make("div","report-cards"),graphs=make("div","report-graphs");
     const plot=make("div","report-box"),mix=make("div","report-box");
     const quick=make("div","report-quick");
     const select=key=>{
       selected=key;
       for(const b of cards.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.metric===key));
       renderTrend(plot,a,metrics.find(m=>m[0]===key));
     };
     for(const [key,route,label,current,symbol,color] of metrics){
       const card=make("article","report-card"),b=action(label,()=>select(key));
       b.dataset.metric=key;b.style.setProperty("--accent",color);
       b.replaceChildren(glyph(symbol),el("span",label),el("strong",number(a.totals[key])));
       card.append(b);cards.append(card);
       const jump=action(route,()=>open(route));jump.setAttribute("aria-label","Tezkor amallar · "+route);
       const text=el("span");text.append(el("b",route),el("small",current));
       jump.replaceChildren(glyph(symbol),text,el("strong",number(a.snapshot[key])),glyph("chevron-right"));quick.append(jump);
     }
     select(selected);renderMix(mix,data);
     graphs.append(plot,mix);
     const overview=make("div","report-summary");
     for(const [key,label,route] of [["users","Foydalanuvchilar","Foydalanuvchilar"],["stores","Faol do‘konlar","Do‘konlar"],["applications","Yangi arizalar","Arizalar"],["sold_out","Tugagan variantlar","RUBASHKA ombori"]]){
       const b=action(label,()=>open(route));b.replaceChildren(el("span",label),el("strong",number(data[key])),glyph("arrow-up-right"));overview.append(b);
     }
     body.replaceChildren(cards,graphs,el("h3","Joriy holat"),quick,overview);
   }catch{
     if(ticket===request&&host.isConnected)body.replaceChildren(el("p","Statistikani yuklab bo‘lmadi."),action("Qayta urinish",load));
   }finally{if(ticket===request)body.removeAttribute("aria-busy");}
 }
 function renderTrend(box,a,[key,,label,,,color]){
   const head=make("div","plot-head"),readout=el("output");
   head.append(el("h3",label),readout);
   const chart=make("div","trend"),columns=make("div","bars");
   const maximum=Math.max(...a.buckets.map(b=>b[key]),1);
   const peak=maximum<5?4:Math.ceil(maximum/4)*4;
   for(let i=0;i<=4;i++){
     const line=make("div","guide",number(peak*i/4));line.style.bottom=(25*i)+"%";chart.append(line);
   }
   const table=el("table"),tr=el("tr");tr.append(el("th","Davr"),el("th",label));table.append(tr);
   const stride=Math.ceil(a.buckets.length/6);
   for(const [i,bucket] of a.buckets.entries()){
     const slot=make("div","bar-slot"),bar=el("i");
     bar.style.height=(bucket[key]*100/peak)+"%";
     slot.title=bucket.label+" · "+number(bucket[key]);
     slot.onpointerenter=slot.onclick=()=>{readout.textContent=slot.title;};
     slot.append(bar);
     if(i%stride===0)slot.append(el("small",a.period==="day"?bucket.label+":00":a.period==="year"?bucket.label.slice(5):bucket.label.slice(8)));
     columns.append(slot);
     const row=el("tr");row.append(el("td",bucket.label),el("td",number(bucket[key])));table.append(row);
   }
   chart.style.setProperty("--accent",color);chart.append(columns);
   if(!a.totals[key])chart.append(make("p","no-activity","Tanlangan davrda harakat yo‘q"));
   const details=el("details");details.append(el("summary","Jadval ko‘rinishi"),table);
   box.replaceChildren(head,chart,details);
 }
 function renderMix(box,data){
   const total=+data.products,live=+data.published,pending=+data.pending;
   const donut=make("div","donut"),legend=make("div","report-legend");
   const a=total?live*100/total:0,b=total?(live+pending)*100/total:0;
   donut.style.background="conic-gradient(#168368 "+a+"%,#e4a54b "+a+"% "+b+"%,var(--rest) "+b+"%)";
   const hole=el("div");hole.append(el("strong",number(total)),el("small","Mahsulotlar"));donut.append(hole);
   for(const [name,n,color] of [["Nashr etilgan",live,"#168368"],["Moderatsiyada",pending,"#e4a54b"],["Boshqa holatlar",total-live-pending,"var(--rest)"]]){
     const line=el("div"),dot=el("i");dot.style.background=color;line.append(dot,el("span",name),el("b",number(n)));legend.append(line);
   }
   box.append(el("h3","Mahsulotlar holati"),donut,legend);
 }
 await load();
}