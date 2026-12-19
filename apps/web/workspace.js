import {glyph} from "./symbols.js";
const menus=[
 ["Boshqaruv",{"Dashboard":"layout-dashboard","Buyurtmalar":"shopping-bag","Arizalar":"clipboard-list","Foydalanuvchilar":"users","Do‘konlar":"store"}],
 ["Katalog va savdo",{"Mahsulotlar":"shirt","Mahsulot qo‘shish":"circle-plus","Mahsulot moderatsiyasi":"shield-check","Kategoriyalar":"layers","Brendlar":"tags","Variantlarni tahrirlash":"sliders-horizontal"}],
 ["Yetkazish va ombor",{"RUBASHKA ombori":"warehouse","Ombor":"boxes","Qoldiq harakatlari":"list-checks","Kam qolgan variantlar":"package-open","Kuryerlar":"truck","Yetkazish tarifi":"map-pin"}],
 ["Savdo",{"Demo hisob-kitob":"wallet","Hisob-kitob":"wallet","Hisobotlar":"chart-column"}],
 ["Do‘kon boshqaruvi",{"Do‘kon sozlamalari":"settings","Manzillar":"map-pin","Logotip va banner":"image","Profil":"user"}],
 ["Tizim",{"Sozlamalar":"settings","Funksiyalar":"flag","Audit jurnali":"clipboard-list"}]
];
const icons=Object.assign({},...menus.map(m=>m[1]));
export function workspace({aside,panel,title,viewer,el,content,logout}){
 const create=(tag,cls,text)=>{const n=el(tag,text);n.className=cls;return n;};
 const mobile=matchMedia("(max-width: 850px)");
 const shell=create("div","workspace-bar"),toggle=create("button","workspace-toggle");
 const logo=document.querySelector(".mast .logo").cloneNode(true);
 logo.href=location.pathname;
 const back=create("a","shop-link","Profil");back.href="/#profile";back.append(glyph("user"));
 const name=create("span","account-name",viewer.display_name||viewer.phone);
 name.translate=false;
 const avatar=create("span","avatar",(viewer.display_name||viewer.phone).slice(0,1).toUpperCase());
 shell.append(toggle,title,back,document.querySelector(".preferences"),avatar,name);
 content.before(shell,document.querySelector("#status"));
 const close=create("button","close-drawer");close.append(glyph("x"));close.setAttribute("aria-label","Menyuni yopish");
 const head=create("div","side-head");head.append(logo,close);
 const groups=create("nav","side-links");groups.setAttribute("aria-label","Menyu");
 const overlay=create("div","drawer-shade");
 aside.id="workspace-nav";toggle.setAttribute("aria-controls",aside.id);
 logout.className="sign-out";logout.prepend(glyph("log-out"));
 aside.append(head,groups,logout);content.append(overlay);
 let compact=localStorage.getItem("rubashka.compact")==="yes";
 function sync(open=false){
   content.classList.toggle("compact",!mobile.matches&&compact);
   content.classList.toggle("drawer-open",mobile.matches&&open);
   aside.inert=mobile.matches&&!open;
   shell.inert=panel.inert=mobile.matches&&open;
   toggle.setAttribute("aria-expanded",String(mobile.matches?open:!compact));
   toggle.title=mobile.matches?"Menyu":compact?"Menyuni kengaytirish":"Menyuni yig‘ish";
   toggle.setAttribute("aria-label",toggle.title);
   toggle.replaceChildren(glyph(mobile.matches?"menu":compact?"panel-left-open":"panel-left-close"));
   if(mobile.matches&&open)close.focus();
 }
 toggle.onclick=()=>{if(!mobile.matches){compact=!compact;localStorage.setItem("rubashka.compact",compact?"yes":"no");}sync(true);};
 overlay.onclick=close.onclick=()=>{sync();toggle.focus();};
 aside.onkeydown=e=>{if(e.key==="Escape"&&mobile.matches)close.click();};
 mobile.onchange=()=>sync();sync();
 const links=new Map(),blocks=new Map();
 function add(label,btn){
   const group=menus.find(([k,items])=>Object.hasOwn(items,label))||menus[0];
   if(!blocks.has(group)){
     const box=create("div","nav-group");
     box.style.order=menus.indexOf(group);box.append(el("small",group[0]));groups.append(box);blocks.set(group,box);
   }
   btn.replaceChildren(glyph(icons[label]),el("span",label));btn.title=label;btn.setAttribute("aria-label",label);
   btn.style.order=Object.keys(group[1]).indexOf(label)+1;
   blocks.get(group).append(btn);links.set(label,btn);
 }
 function active(label){
   const drawer=content.classList.contains("drawer-open");
   if(panel.dataset.tab){sync();if(drawer)toggle.focus();}
   panel.dataset.tab=label;
   for(const [key,b] of links){b.classList.toggle("is-active",key===label);if(key===label)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
   window.scrollTo(0,0);
 }
 function stats(data,seller=false){
   const grid=create("div","metrics");
   const metrics=seller?[["products","Mahsulotlar","shirt","Mahsulotlar"],["pending","Moderatsiyada","shield-check","Mahsulotlar"]]:
    [["users","Foydalanuvchilar","users","Foydalanuvchilar"],["stores","Faol do‘konlar","store","Do‘konlar"],["products","Mahsulotlar","shirt"],["applications","Yangi arizalar","clipboard-list","Arizalar"]];
   for(const [key,label,icon,route] of metrics){
     const card=create("article","metric"),symbol=el("span");symbol.append(glyph(icon));
     card.append(symbol,el("p",label),el("strong",data[key]??0));
     if(route){const go=create("button","metric-link");go.append(glyph("arrow-up-right"));go.setAttribute("aria-label",label+" · Ko‘rib chiqish");go.onclick=()=>links.get(route)?.click();card.append(go);}
     grid.append(card);
   }
   const lower=create("div","dashboard-lower");
   const actions=create("div","dashboard-block");actions.append(el("h3","Tezkor amallar"));
   for(const label of seller?["Mahsulot qo‘shish","Buyurtmalar","Ombor","Hisobotlar"]:["Mahsulot moderatsiyasi","Buyurtmalar","RUBASHKA ombori","Kuryerlar"]){
     const b=el("button");b.append(glyph(icons[label]),el("span",label),glyph("chevron-right"));
     b.setAttribute("aria-label","Tezkor amallar · "+label);b.onclick=()=>links.get(label)?.click();actions.append(b);
   }
   if(!seller){
     const stock=create("div","dashboard-block");stock.append(el("h3","Mahsulotlar holati"));
     for(const [key,label] of [["products","Barcha mahsulotlar"],["published","Nashr etilgan"],["pending","Moderatsiyada"]]){
       const row=create("div","stat-row");const progress=el("progress");progress.max=Math.max(1,Number(data.products));progress.value=Number(data[key]);progress.setAttribute("aria-label",label);
       row.append(el("span",label),el("strong",data[key]),progress);stock.append(row);
     }
     const foot=create("p","stock-note","Tugagan variantlar");foot.append(el("strong",data.sold_out));stock.append(foot);lower.append(stock);
   }
   lower.append(actions);panel.append(grid,lower);
 }
 return {add,active,stats,head,open:label=>links.get(label)?.click()};
}
