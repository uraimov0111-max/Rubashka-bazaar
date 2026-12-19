import { swatch as colorSwatch } from "./storefront.js";
if(!document.querySelector('link[data-product-detail-style]')){const link=document.createElement("link");link.rel="stylesheet";link.href="/detail.css";link.dataset.productDetailStyle="true";document.head.append(link);}

export function productDetail({p,content,title,el,button,api,status,price,refreshCart,icon,addItem,saveFavorite}){
  title.textContent=p.name;title.hidden=true;
  content.replaceChildren();content.classList.add("product-detail-page");
  const wrap=el("div");wrap.className="product-detail";
  const gallery=el("section");gallery.className="product-gallery detail-gallery";
  const imageArea=el("div");imageArea.className="detail-image-area";
  const image=el("img");image.alt=p.name;image.loading="eager";
  const imageList=p.images||[];
  const imageSrc=item=>"/api/v1/media/"+item.object_key;
  if(imageList.length)image.src=imageSrc(imageList[0]);
  else if(p.image)image.src="/api/v1/media/"+p.image;
  imageArea.append(image);
  const zoom=el("dialog");zoom.className="product-zoom";const zoomImage=el("img");zoomImage.alt=p.name;const close=el("button","Yopish");close.type="button";close.onclick=()=>zoom.close();zoom.append(zoomImage,close);
  const zoomButton=button("Kattalashtirish",()=>{zoomImage.src=image.src;zoom.showModal();});zoomButton.prepend(icon("zoom"));imageArea.append(zoomButton);gallery.append(imageArea);
  const thumbs=el("div");thumbs.className="detail-thumbnails";
  imageList.forEach((item,index)=>{const thumb=el("button");thumb.type="button";thumb.setAttribute("aria-label","Surat "+(index+1));thumb.style.backgroundSize="cover";thumb.style.backgroundImage=`url("${imageSrc(item)}")`;thumb.onclick=()=>{image.src=imageSrc(item);};thumbs.append(thumb);});
  if(imageList.length>1)gallery.append(thumbs);
  const info=el("section");info.className="detail-info";
  info.append(el("p",p.store),el("h2",p.name));
  const rating=el("p");rating.className="detail-rating";
  if(Number(p.demo_reviews)>0)rating.append(icon("sparkles"),el("span",`${Number(p.demo_rating||0).toFixed(1)} · ${p.demo_reviews} ta baho`));else rating.textContent="Hali baho berilmagan";
  if(p.demo_reviews)rating.title="Demo baholar";info.append(rating);
  const available=(p.variants||[]).filter(v=>Number(v.available_qty)>0).sort((a,b)=>Number(a.sale_price??a.price)-Number(b.sale_price??b.price));
  const requested=new URLSearchParams(location.hash.split("?")[1]).get("variant");
  let selected=available.find(v=>v.id===requested)||available[0]||p.variants?.[0];
  const priceBox=el("div");priceBox.className="detail-price";
  const currentPrice=el("strong"),oldPrice=el("del"),discount=el("span");
  priceBox.append(currentPrice,oldPrice,discount);info.append(priceBox);
  const colorTitle=el("h3","Rang"),colors=el("div");colors.className="detail-colors";
  const sizesTitle=el("h3","O‘lcham"),sizes=el("div");sizes.className="detail-sizes";
  const colorNames=[...new Set((p.variants||[]).map(v=>v.color))];let selectedColor=selected?.color;
  function update(){
    if(!selected)return;
    selectedColor=selected.color;
    const match=imageList.find(item=>item.variant_ids.includes(selected.id))||imageList.find(item=>!item.variant_ids.length);
    image.hidden=zoomButton.hidden=!match && imageList.length>0;
    if(match)image.src=imageSrc(match);
    else if(imageList.length)image.removeAttribute("src");
    for(const [i,thumb] of [...thumbs.children].entries())thumb.hidden=!!imageList[i].variant_ids.length&&!imageList[i].variant_ids.includes(selected.id);
    colorTitle.textContent="Rang · "+selectedColor;
    const order=["XXS","XS","S","M","L","XL","XXL","XXXL"];
    const bySize=(a,b)=>order.indexOf(a.size)-order.indexOf(b.size)||a.size.localeCompare(b.size,undefined,{numeric:true});
    const value=Number(selected.sale_price??selected.price),regular=Number(selected.price);
    currentPrice.textContent=price(value);oldPrice.textContent=regular>value?price(regular):"";discount.textContent=regular>value?`−${Math.round((1-value/regular)*100)}%`:"";
    colors.replaceChildren();for(const color of colorNames){const swatch=el("button");swatch.type="button";swatch.className="detail-swatch";swatch.style.setProperty("--swatch",colorSwatch(color));swatch.setAttribute("aria-label",color);swatch.setAttribute("aria-pressed",String(color===selectedColor));swatch.onclick=()=>{const candidate=available.find(v=>v.color===color)||p.variants.find(v=>v.color===color);if(candidate){selected=candidate;update();}};colors.append(swatch);}
    sizes.replaceChildren();for(const variant of p.variants.filter(v=>v.color===selectedColor).sort(bySize)){const b=el("button",variant.size);b.type="button";b.disabled=Number(variant.available_qty)<1;b.setAttribute("aria-pressed",String(variant.id===selected.id));b.title=b.disabled?"Mavjud emas":variant.size;b.onclick=()=>{selected=variant;update();};sizes.append(b);}
    add.disabled=Number(selected.available_qty)<1;
  }
  info.append(colorTitle,colors,sizesTitle,sizes);
  const description=el("p",p.description||"");description.className="detail-description";
  
  const actions=el("div");actions.className="detail-actions";
  const add=button("Savatga qo‘shish",async()=>{if(!selected)return;await addItem(selected.id);});add.classList.add("detail-add");actions.append(add);
  const wish=button("Sevimlilarga",()=>saveFavorite(p,wish));wish.dataset.favorite=p.id;wish.prepend(icon("heart"));actions.append(wish);
  const fitting=button("Virtual kiyib ko‘rish",()=>{if(!selected)return;location.hash="fitting?"+new URLSearchParams({id:p.id,variant:selected.id});});fitting.prepend(icon("sparkles"));actions.append(fitting);info.append(actions,description);if(p.material)info.append(el("p","Mato: "+p.material));
  if(p.size_chart?.length){const details=el("details"),summary=el("summary","O‘lcham jadvali");details.append(summary);for(const row of p.size_chart)details.append(el("p",row.size+" · "+Object.entries(row.measurements_cm||{}).map(([key,value])=>key+": "+value+" sm").join(" · ")));info.append(details);}
  const search=button("Surat bilan qidirish va maslahat",()=>location.hash="ai");search.className="detail-search";info.append(search);
  if(!available.length)add.disabled=true;
  update();wrap.append(gallery,info);content.append(wrap,zoom);
}
