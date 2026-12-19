const paths={
  heart:"M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1C0 9 4 14 12 21c8-7 12-12 8-16Z",
  pin:"M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  bag:"M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 0 1 8 0v3",
  user:"M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  camera:"M3 6h4l2-3h6l2 3h4q1 0 1 2v11q0 1-1 1H3q-1 0-1-1V8q0-2 1-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  home:"M3 10 12 2l9 8v11h-6v-7H9v7H3z",
  sparkles:"M10 4Q9 12 2 13q7 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6",
  shirt:"M8 3q4 5 8 0l6 4-3 5-2-1v10H7V11l-2 1-3-5z",
  zoom:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6M7 10h6m-3-3v6",
  arrow:"M3 12h18m-7-7 7 7-7 7",left:"m15 5-7 7 7 7",right:"m9 5 7 7-7 7"
};
export function icon(name){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.classList.add("symbol");
  path.setAttribute("d",paths[name]);svg.append(path);return svg;
}
export function storefront({api,el,button,content,title,status,price}){
  const $=q=>document.querySelector(q);
  const make=(tag,cls,text)=>{const n=el(tag,text);n.className=cls;return n;};
  const link=(text,route,cls="")=>{const n=make("a",cls,text);n.href="/#"+route;return n;};
  const action=(label,name,fn)=>{
    const b=button("",fn);b.title=label;b.setAttribute("aria-label",label);b.append(icon(name));return b;
  };
  const params=()=>new URLSearchParams(location.hash.split("?")[1]);
  document.querySelectorAll("[data-icon]").forEach(a=>a.prepend(icon(a.dataset.icon)));
  const go=q=>{location.href="/#catalog"+(q.size?"?"+q:"");};
  $("#search").onsubmit=e=>{
    e.preventDefault();
    const q=location.hash.startsWith("#catalog")?params():new URLSearchParams();
    q.delete("page");q.delete("q");
    if($("#query").value.trim())q.set("q",$("#query").value.trim());
    go(q);
  };
  $("#visual-search").onclick=()=>location.href="/#ai";
  $("#sort").onchange=e=>{
    const q=params();q.delete("page");q.delete("sort");if(e.target.value)q.set("sort",e.target.value);go(q);
  };
  const filters=$("#catalogFilters"),error=$("#rangeError");
  filters.oninput=()=>error.textContent="";
  filters.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(filters),min=data.get("min"),max=data.get("max");
    if(min&&max&&Number(min)>Number(max)){
      error.textContent="Minimal narx maksimal narxdan katta bo‘lishi mumkin emas.";filters.elements.min.focus();return;
    }
    const q=params();q.delete("page");
    for(const field of filters.elements)if(field.name)q.delete(field.name);
    for(const [k,v] of data)if(v.trim())q.set(k,v.trim());
    filters.parentElement.open=false;go(q);
  };
  let revision=0;
  async function refreshCart(){
    const ticket=++revision;
    const lines=sessionStorage.access?Object.values((await api("cart")).stores).flat():[];
    if(ticket!==revision)return;
    const total=lines.reduce((n,l)=>n+Number(l.quantity),0);
    for(const a of document.querySelectorAll('a[data-icon="bag"]')){
      a.querySelector("b")?.remove();if(total)a.append(el("b",total));
    }
  }
  async function addItem(id){
    if(!sessionStorage.access){location.hash="profile";return;}
    const lines=Object.values((await api("cart")).stores).flat();
    const old=lines.find(l=>l.variant_id===id);
    await api("cart/"+id,"PUT",{quantity:Number(old?.quantity||0)+1});
    status.textContent="Savatga qo‘shildi";await refreshCart();
  }
  let saved=new Set();
  async function saveFavorite(p,b){
    if(!sessionStorage.access){location.hash="profile";return;}
    const remove=saved.has(p.id);
    await api("favorites/"+p.id,remove?"DELETE":"PUT",remove?undefined:{});
    if(remove)saved.delete(p.id);else saved.add(p.id);
    b.dataset.favorite=p.id;syncHearts();
    status.textContent=remove?"Sevimlilardan olib tashlandi":"Sevimlilarga qo‘shildi";
  }
  function syncHearts(){
    document.querySelectorAll("[data-favorite]").forEach(b=>b.setAttribute("aria-pressed",String(saved.has(b.dataset.favorite))));
  }
  function navigation(section,showShop){
    const page=location.pathname.slice(1)||section;
    document.body.dataset.page=page;title.hidden=page==="home";title.textContent="";
    $("#filters").hidden=page!=="catalog";
    filters.parentElement.open=false;error.textContent="";
    $("#query").value=params().get("q")||"";
    const department=[...document.querySelectorAll(".departments a")].find(a=>a.hash===location.hash);
    for(const a of document.querySelectorAll("header a,.mobile a")){
      const target=a.closest(".mobile")&&page==="fitting"?"ai":page;
      const active=a.closest(".departments")&&department?a===department:a.hash==="#"+target;
      if(active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
    }
    if(!showShop)return;
    refreshCart().catch(()=>{});
    saved=new Set();
    if(sessionStorage.access&&["home","catalog","product","ai"].includes(page))
      api("favorites").then(rows=>{saved=new Set(rows.map(p=>p.id));syncHearts();}).catch(()=>{});
  }
  function productCard(p){
    const card=make("article","tile"),photo=make("div","photo");
    const path="product?id="+p.id+(p.variant_id?"&variant="+p.variant_id:"");
    const open=button("",()=>location.hash=path);
    open.setAttribute("aria-label",p.name);open.className="look";
    if(p.image){
      const img=el("img");img.src="/api/v1/media/"+p.image.replace(".webp","-thumb.webp");img.alt=p.name;img.loading="lazy";open.append(img);
    }else open.append(icon("shirt"));
    const fav=action("Sevimlilarga · "+p.name,"heart",()=>saveFavorite(p,fav));
    fav.className="heart";fav.dataset.favorite=p.id;fav.setAttribute("aria-pressed",String(saved.has(p.id)));
    photo.append(open,fav);
    if(+p.original_price>+p.price)photo.append(make("span","discount","−"+Math.round(100-100*p.price/p.original_price)+"%"));
    const fit=link("","fitting?id="+p.id+(p.variant_id?"&variant="+p.variant_id:""),"try");
    fit.setAttribute("aria-label","Virtual kiyib ko‘rish · "+p.name);fit.title="Virtual kiyib ko‘rish";fit.append(icon("sparkles"));photo.append(fit);
    card.append(photo);
    const meta=make("div","tile-meta",p.store);
    if(p.demo_reviews){const rating=el("span","★ "+p.demo_rating+" ("+p.demo_reviews+")");rating.title="Demo baholar";meta.append(rating);}
    card.append(meta,link(p.name,path,"name"));
    const cost=make("div","cost");
    cost.append(el("strong",price(p.price)+(+p.max_price>+p.price?"dan":"")));
    if(p.variant_id){
      const quick=action("Savatga qo‘shish · "+p.name,"bag",async()=>{
        if(!sessionStorage.access){location.hash="profile";return;}
        const item=await api("products/"+p.id),dialog=el("dialog"),select=el("select");
        dialog.className="quick";select.setAttribute("aria-label","Rang va o‘lcham");
        for(const v of item.variants.filter(v=>Number(v.available_qty)>0))select.append(new Option(v.color+" · "+v.size+" · "+price(v.sale_price??v.price),v.id));
        select.value=p.variant_id;
        const add=button("Savatga qo‘shish",async()=>{dialog.close();await addItem(select.value);});
        add.disabled=!select.value;
        select.onchange=()=>add.disabled=!select.value;
        dialog.append(el("h2",p.name),select,add,button("Yopish",()=>dialog.close()));
        content.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
      });
      quick.disabled=!p.available;cost.append(quick);
    }
    card.append(cost);
    const colors=make("div","colors");
    for(const c of p.colors||[]){
      const dot=el("i");dot.title=c;dot.style.background=swatch(c);colors.append(dot);
    }
    card.append(colors);return card;
  }
  function banner(){
    const hero=make("div","hero"),copy=make("div","copy"),controls=make("div","slides");
    const slides=[
      ["RUBASHKA  /  2026","Qishki kolleksiya","Kolleksiyani ko‘rish","catalog?category=Kurtka"],
      ["MAXSUS TAKLIF","Chegirmalar","Takliflarni ko‘rish","catalog?discount=true"],
      ["RUBASHKA AI","Virtual kiyib ko‘ring","Surat yuklash","fitting"]
    ];
    let index=0;
    const dots=make("div","dots");
    function show(i){
      index=(i+slides.length)%slides.length;const [tag,h,cta,path]=slides[index];
      const a=link(cta,path);a.append(icon("arrow"));
      hero.dataset.slide=index;copy.replaceChildren(el("small",tag),el("h1",h),a);
      dots.replaceChildren(...slides.map((_,n)=>{const b=button("",()=>show(n));b.setAttribute("aria-label",(n+1)+"-slayd");b.setAttribute("aria-pressed",String(n===index));return b;}));
    }
    controls.append(action("Oldingi slayd","left",()=>show(index-1)),action("Keyingi slayd","right",()=>show(index+1)));
    hero.append(copy,controls,dots);show(0);return hero;
  }
  function shelf(label,path,items){
    if(!items.length)return;
    const head=make("div","shelf"),all=link("Barchasi",path);all.append(icon("arrow"));head.append(el("h2",label),all);
    const grid=make("div","tiles");grid.append(...items.map(productCard));content.append(head,grid);
  }
  async function products(section){
    const home=section==="home",q=params();
    title.textContent=q.get("q")?"“"+q.get("q")+"”":q.get("category")||({men:"Erkaklar",women:"Ayollar",kids:"Bolalar"})[q.get("audience")]||(q.has("discount")?"Chegirmalar":"Katalog");
    $("#sort").value=q.get("sort")||"";$("#reset").hidden=!q.size;
    for(const field of filters.elements){
      if(field.type==="checkbox")field.checked=q.get(field.name)===field.value;
      else if(field.name)field.value=q.get(field.name)||"";
    }
    content.replaceChildren();if(home)content.append(banner());
    const wait=make("div","tiles loading");wait.append(...Array.from({length:5},()=>el("div")));
    const notice=el("p","Mahsulotlar yuklanmoqda…");notice.setAttribute("role","status");content.append(notice,wait);
    let result;
    try{
      result=await api.page("catalog?"+(home?"limit=15":q));
    }catch{
      notice.textContent="Mahsulotlarni yuklab bo‘lmadi. Ulanishni tekshiring.";wait.remove();
      content.append(button("Qayta urinish",()=>products(section)));return;
    }
    const {data,meta}=result;
    wait.remove();notice.remove();
    if(!data.length){
      const empty=make("div","empty");
      empty.append(icon("search"),el("p",q.has("q")?"So‘rovingiz bo‘yicha mahsulot topilmadi. Boshqa nom bilan qidirib ko‘ring.":q.size?"Bu filtrlar bo‘yicha mahsulot yo‘q.":"Katalogda hozircha mahsulot yo‘q."),button(q.has("q")?"Qidiruvni tozalash":q.size?"Filtrlarni tozalash":"Qayta urinish",()=>q.size?go(new URLSearchParams()):products(section)));
      content.append(empty);return;
    }
    if(home){
      const featured=data.filter((p,index)=>p.demo_rank==null||data.findIndex(other=>other.demo_rank===p.demo_rank)===index);
      shelf("Siz uchun tavsiyalar","catalog",featured.slice(0,5));
      const [categories,sale,stores,recent]=await Promise.all(["categories","catalog?discount=true&limit=5","stores","catalog?sort=new&limit=5"].map(path=>api(path).catch(()=>[])));
      const row=make("div","category-row");
      for(const c of categories){const a=link(c.name,"catalog?category="+encodeURIComponent(c.name));a.prepend(icon("shirt"));row.append(a);}
      if(categories.length)content.append(el("h2","Ommabop kategoriyalar"),row);
      shelf("Chegirmadagi mahsulotlar","catalog?discount=true",sale);
      const shops=make("div","category-row");
      for(const s of stores)shops.append(link(s.name,"catalog?store="+s.id));
      if(stores.length)content.append(el("h2","Mahalliy do‘konlar"),shops);
      shelf("Yangi mahsulotlar","catalog?sort=new",recent);
    }else{
      const grid=make("div","tiles");grid.append(...data.map(productCard));content.append(grid);
      const pager=make("div","pager"),move=delta=>{q.set("page",String(meta.page+delta));go(q);};
      if(meta.page>1)pager.append(button("Oldingi sahifa",()=>move(-1)));
      pager.append(el("span",meta.total+" ta mahsulot · "+meta.page+"-sahifa"));
      if(meta.page*meta.limit<meta.total)pager.append(button("Keyingi sahifa",()=>move(1)));
      content.append(pager);
    }
  }
  return {products,productCard,refreshCart,navigation,saveFavorite,addItem,syncHearts};
}
export function swatch(color){
  return ({"sutrang":"#efe5d4","qora":"#252525","oq":"#faf8ef","ko‘k":"#3d5d85","moviy":"#98b8e3","yashil":"#526541","zaytun":"#585d34","bej":"#d4b994","kulrang":"#999","qizil":"#bc4848"})[color.toLowerCase()]||"#ccc";
}
