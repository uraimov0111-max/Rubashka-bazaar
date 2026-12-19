'use strict';
const products=[
{id:'jacket',n:'Charm kurtka',type:'ustki',category:'tops',price:349000,size:'Namuna',photo:'/images/jacket.jpg'},
{id:'tee',n:'Oq V-yoqali futbolka',type:'kokrak',category:'tops',price:79000,size:'Namuna',photo:'/images/tee.jpg'},
{id:'denim',n:'Ko‘k jinsi shim',type:'shim',category:'bottoms',price:175000,size:'Namuna',photo:'/images/denim.jpg'}
];
const by=id=>document.getElementById(id), fmt=new Intl.NumberFormat('uz-UZ'), money=n=>fmt.format(n)+' so‘m';
const norm=s=>s.toLowerCase().replace(/[‘’ʻʼ']/g,'').trim();
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
let cart=read('libos-real-cart-v1',{}),ready=false,busy=false,runID=0,person='',custom='',output='',personRead=0,garmentRead=0;
if(!cart||typeof cart!=='object'||Array.isArray(cart))cart={};
for(const id of Object.keys(cart))if(!products.some(p=>p.id===id)||!Number.isInteger(cart[id])||cart[id]<1||cart[id]>20)delete cart[id];
const selected=()=>products.find(p=>p.id===by('garment').value)||products[0];
function catalog(){
 const q=norm(by('query').value),c=by('category').value,s=by('sort').value;
 const list=products.filter(p=>(!c||p.type===c)&&norm(p.n).includes(q));
 if(s==='low')list.sort((a,b)=>a.price-b.price);if(s==='high')list.sort((a,b)=>b.price-a.price);
 by('resultCount').textContent=list.length+' mahsulot';
 by('products').innerHTML=list.map(p=>'<article class="card"><div class="productart"><img loading="lazy" src="'+p.photo+'" alt="'+p.n+'"><span>'+p.size+'</span></div><div class="cardbody"><h3>'+p.n+'</h3><p>Haqiqiy surat · sinov mahsuloti</p><strong class="price">'+money(p.price)+'</strong><div class="actions"><button type="button" class="btn pale" data-fit="'+p.id+'">Avtomatik kiyib ko‘rish</button><button type="button" class="btn dark" data-add="'+p.id+'">Savatga</button></div></div></article>').join('')||'<p class="empty">Mos mahsulot topilmadi.</p>';
}
function clearOutput(){output='';by('after').removeAttribute('src');by('after').hidden=true;by('afterBlank').hidden=false;by('download').hidden=true;by('download').removeAttribute('href');}
function controls(){
 by('engineState').textContent=ready?'AI ulangan · sinov rejimi':'AI hozir ulanmagan';
 by('accessLabel').hidden=!ready;
 by('generate').disabled=!ready||busy||!person||!by('consent').checked||!by('accessCode').value.trim();
 by('photo').disabled=busy;by('customGarment').disabled=busy;by('garment').disabled=busy;by('type').disabled=busy;by('accessCode').disabled=busy;by('consent').disabled=busy;
 by('generate').textContent=busy?'Surat tayyorlanmoqda…':'Avtomatik moslash';
}
function showGarment(){by('selectedGarment').src=custom||selected().photo;by('customType').hidden=!custom;}
const errorText={TRYON_NOT_CONFIGURED:'AI xizmati hali ulanmagan.',ACCESS_CODE_REQUIRED:'Sinov kirish kodi noto‘g‘ri.',PROVIDER_LIMIT:'AI xizmatida vaqtinchalik limit. Keyinroq qayta urinib ko‘ring.',PROVIDER_ERROR:'AI xizmati tasvirni yaratmadi. Suratlarni tekshiring yoki keyinroq urinib ko‘ring.',INVALID_INPUT:'Gavda va kiyim suratlarini tekshiring.',INVALID_TICKET:'Natijani kutish muddati o‘tdi. Qayta urinib ko‘ring.'};
async function api(path,body){
 const resp=await fetch('/api/tryon/'+path,{method:'POST',headers:{'content-type':'application/json','x-libos-access':by('accessCode').value.trim()},body:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
 const data=await resp.json().catch(()=>({}));if(!resp.ok)throw Error(errorText[data.code]||'Server javob bermadi.');return data;
}
async function jpeg(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10_000_000)throw Error('10 MB gacha JPG, PNG yoki WebP surat tanlang.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>42_000_000)throw Error('Surat juda katta.');
  const factor=Math.min(1,1350/Math.max(img.naturalWidth,img.naturalHeight));
  const tmp=document.createElement('canvas');tmp.width=Math.round(img.naturalWidth*factor);tmp.height=Math.round(img.naturalHeight*factor);
  const ctx=tmp.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,tmp.width,tmp.height);ctx.drawImage(img,0,0,tmp.width,tmp.height);
  return tmp.toDataURL('image/jpeg',.88);
 }finally{URL.revokeObjectURL(url);}
}
async function useFile(kind){
 const input=by(kind==='person'?'photo':'customGarment'),file=input.files[0];if(!file)return;
 const ctr=kind==='person'?++personRead:++garmentRead;try{
  const str=await jpeg(file);if((kind==='person'?personRead:garmentRead)!==ctr)return;
  clearOutput();
  if(kind==='person'){person=str;by('before').src=str;by('before').hidden=false;by('beforeBlank').hidden=true;}
  else{custom=str;showGarment();}
  by('feedback').textContent=ready?'Surat tayyor. Tugma bosilmaguncha tashqariga yuborilmaydi.':'Surat brauzerda ochildi. AI xizmati hali ulanmagan.';
 }catch(e){by('feedback').textContent=e.message;}finally{input.value='';controls();}
}
by('photo').addEventListener('change',()=>useFile('person'));
by('customGarment').addEventListener('change',()=>useFile('garment'));
by('garment').innerHTML=products.map(p=>'<option value="'+p.id+'">'+p.n+'</option>').join('');
by('garment').addEventListener('change',()=>{garmentRead++;custom='';clearOutput();showGarment();});
by('consent').addEventListener('change',controls);by('accessCode').addEventListener('input',controls);
by('reset').addEventListener('click',()=>{runID++;busy=false;personRead++;garmentRead++;person='';custom='';by('photo').value='';by('customGarment').value='';by('before').removeAttribute('src');by('before').hidden=true;by('beforeBlank').hidden=false;by('consent').checked=false;by('feedback').textContent='';clearOutput();showGarment();controls();});
by('generate').addEventListener('click',async()=>{
 if(by('generate').disabled)return;
 const mine=++runID;busy=true;clearOutput();controls();by('feedback').textContent='Suratlar AI xizmatiga yuborilmoqda…';
 try{
  const p=selected(),garment=custom||await jpeg(await (await fetch(p.photo,{credentials:'same-origin'})).blob());
  if(mine!==runID)return;
  const {ticket}=await api('run',{person,garment,consent:by('consent').checked,category:custom?by('type').value:p.category});
  if(!ticket)throw Error('Natija identifikatori olinmadi.');
  by('feedback').textContent='Kiyim gavdaga moslanmoqda…';
  for(let i=0;i<60;i++){
   await new Promise(r=>setTimeout(r,2000));if(mine!==runID)return;
   const res=await api('status',{ticket});if(mine!==runID)return;
   if(res.state==='failed')throw Error('AI mos tasvir yaratmadi. Old tomondan olingan aniqroq suratni sinang.');
   if(res.state==='completed'&&/^data:image\/jpeg;base64,/.test(res.image)){
    output=res.image;by('after').src=output;by('after').hidden=false;by('afterBlank').hidden=true;
    by('download').href=output;by('download').hidden=false;by('feedback').textContent='AI ko‘rinishi tayyor. Bu o‘lcham kafolati emas.';return;
   }
  }
  throw Error('Kutish vaqti tugadi. Keyinroq qayta urinib ko‘ring.');
 }catch(e){if(mine===runID)by('feedback').textContent=e.message;}finally{if(mine===runID){busy=false;controls();}}
});
function count(){return Object.values(cart).reduce((a,b)=>a+b,0)}
function paintCart(){
 by('cartCount').textContent=count();by('total').textContent=money(products.reduce((n,p)=>n+p.price*(cart[p.id]||0),0));
 by('cartLines').innerHTML=products.filter(p=>cart[p.id]).map(p=>'<div class="cartrow"><div><strong>'+p.n+'</strong><span class="muted">'+money(p.price)+'</span></div><div><button type="button" aria-label="'+p.n+' sonini kamaytirish" data-minus="'+p.id+'">−</button> '+cart[p.id]+' <button type="button" aria-label="'+p.n+' sonini oshirish" data-plus="'+p.id+'">+</button></div></div>').join('')||'<p>Savat bo‘sh.</p>';by('order').disabled=count()===0;
}
function modify(id,step){if(!products.some(p=>p.id===id))return;const n=Math.min(20,(cart[id]||0)+step);if(n<=0)delete cart[id];else cart[id]=n;write('libos-real-cart-v1',cart);paintCart();}
for(const id of ['query','category','sort'])by(id).addEventListener(id==='query'?'input':'change',catalog);
by('products').addEventListener('click',e=>{const b=e.target.closest('button');if(b?.dataset.add){modify(b.dataset.add,1);b.textContent='Qo‘shildi';setTimeout(()=>b.textContent='Savatga',650);}if(b?.dataset.fit&&!busy){by('garment').value=b.dataset.fit;garmentRead++;custom='';clearOutput();showGarment();by('fitting').scrollIntoView();}});
by('cartLines').addEventListener('click',e=>{const b=e.target.closest('button');if(b?.dataset.plus)modify(b.dataset.plus,1);if(b?.dataset.minus)modify(b.dataset.minus,-1);});
by('basket').addEventListener('click',()=>{by('orderNote').textContent='';paintCart();by('cart').showModal();});
by('closeCart').addEventListener('click',()=>by('cart').close());
by('order').addEventListener('click',()=>{if(!count())return;const id='LB-'+Date.now().toString(36).toUpperCase();write('libos-real-last-demo',{id,cart});cart={};write('libos-real-cart-v1',cart);paintCart();by('orderNote').textContent=id+' demo buyurtmasi yaratildi. Do‘konga yuborilmadi.';});
by('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.origin+location.pathname);by('copy').textContent='Havola nusxalandi';}catch{by('copy').textContent='Havolani manzil qatoridan oling';}});
const paymentNotice='AI xizmatiga ulanish sozlangach avtomatik moslash ishlaydi. Hozir suratlar jo‘natilmaydi.';
fetch('/api/tryon/health',{cache:'no-store',credentials:'same-origin'}).then(r=>r.json()).then(d=>{ready=d.ready===true;if(!ready)by('feedback').textContent=paymentNotice;controls();}).catch(()=>{by('feedback').textContent=paymentNotice;controls();});
catalog();showGarment();paintCart();controls();
