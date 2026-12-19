let loading;
function leaflet() {
  if(globalThis.L)return Promise.resolve(globalThis.L);
  if(!loading)loading=new Promise((resolve,reject)=>{
    const css=document.createElement("link");css.rel="stylesheet";css.href="/vendor/leaflet.css";document.head.append(css);
    const script=document.createElement("script");script.src="/vendor/leaflet.js";
    script.onload=()=>resolve(globalThis.L);script.onerror=()=>{loading=undefined;reject(Error("MAP_UNAVAILABLE"));};document.head.append(script);
  });
  return loading;
}
export async function locationPicker({container,latitude,longitude,label,onChange=()=>{}}) {
  const hint=document.createElement("p");hint.textContent="Xaritani bosib nuqtani tanlang. Belgini surish yoki koordinatalarni kiritish ham mumkin.";
  const host=document.createElement("div");host.className="location-map";host.setAttribute("role","region");host.setAttribute("aria-label",label);
  container.append(hint,host);
  try {
    const L=await leaflet();if(!host.isConnected)return;
    const map=L.map(host,{scrollWheelZoom:false}).setView([40.7821,72.3442],13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map)
      .on("tileerror",()=>{hint.textContent="Xarita tasviri yuklanmadi. Internetni tekshiring yoki koordinatalarni kiriting.";});
    let marker;
    const show=(lat,lng,pan=false)=>{
      if(!marker){marker=L.marker([lat,lng],{draggable:true,autoPan:true}).addTo(map);marker.on("dragend",()=>{const p=marker.getLatLng();select(p.lat,p.lng);});}
      else marker.setLatLng([lat,lng]);
      if(pan)map.setView([lat,lng],map.getZoom());
    };
    const select=(lat,lng)=>{
      latitude.value=lat.toFixed(6);longitude.value=lng.toFixed(6);show(lat,lng);
      latitude.dispatchEvent(new Event("input",{bubbles:true}));onChange();
      hint.textContent="Nuqta tanlandi: "+latitude.value+", "+longitude.value;
    };
    const sync=()=>{
      const lat=Number(latitude.value),lng=Number(longitude.value);
      if(latitude.value.trim()&&longitude.value.trim()&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180)show(lat,lng,true);
    };
    latitude.addEventListener("change",sync);longitude.addEventListener("change",sync);sync();
    map.on("click",event=>select(event.latlng.lat,event.latlng.lng));
    const resize=new ResizeObserver(()=>map.invalidateSize());resize.observe(host);
    const removed=new MutationObserver(()=>{if(!host.isConnected){removed.disconnect();resize.disconnect();map.remove();}});
    removed.observe(document.body,{childList:true,subtree:true});
    requestAnimationFrame(()=>map.invalidateSize());
  } catch {host.hidden=true;hint.textContent="Xarita yuklanmadi. Sahifani yangilang yoki koordinatalarni kiriting.";}
}
