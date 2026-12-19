import {detectPeople,dress,frame,foreground,garmentShape,neckOpening} from "./pose.js";
﻿export function fittingRoom({el,content,garmentUrl}) {
  const root=el("section"); root.className="fitting-room";
  
  const note=el("p","Mahalliy 2D ko‘rinish. Suratlar shu sahifada qoladi, hech qayerga yuborilmaydi.");
  const controls=el("div"),stage=el("div"); controls.className="fitting-controls"; stage.className="fitting-stage";
  const canvas=el("canvas"); canvas.width=480; canvas.height=640; canvas.setAttribute("aria-label","Sxematik 2D kiyib ko‘rish oynasi"); stage.append(canvas);
  const ctx=canvas.getContext("2d"),primary=el("div"); primary.className="fitting-primary";
  const garmentLayer=el("canvas"); garmentLayer.width=480;garmentLayer.height=640; const glctx=garmentLayer.getContext("2d");
  function filePicker(caption,ariaLabel){
    const input=el("input"); input.type="file"; input.className="visually-hidden"; input.setAttribute("aria-label",ariaLabel);
    const button=el("span","Surat tanlash"); button.className="file-button";
    const name=el("span","Fayl tanlanmagan"); name.className="file-name";
    const picker=el("span"); picker.className="file-picker"; picker.append(input,button,name);
    const label=el("label",caption); label.append(picker);
    return {label,input,name};
  }
  const stepOne=el("p","1. Odam suratini yuklang (ixtiyoriy)"); stepOne.className="fitting-step";
  const {label:personLabel,input:personInput,name:personName}=filePicker("Odam surati","Mahalliy odam suratini tanlang");
  primary.append(stepOne,personLabel);
  const stepTwo=el("p","2. Kiyimni moslang"); stepTwo.className="fitting-step";
  const {label:garmentLabel,input:garmentInput,name:garmentName}=filePicker("Boshqa kiyim suratini tanlash","Mahalliy kiyim suratini tanlang");
  const autoFit=el("button","Avtomatik moslashtirish"); autoFit.type="button"; autoFit.className="fitting-auto";
  const tintLabel=el("label","Ustki kiyim rangi"),tint=el("select"); tint.setAttribute("aria-label","Kiyim ustiga rang tusini qo‘shish");
  for(const [value,text] of [["none","Asl rang"],["#234C3B","O‘rmon yashil"],["#a13e26","G‘isht"],["#263f68","To‘q ko‘k"],["#d6c7a5","Bej"]]) { const option=el("option",text); option.value=value; tint.append(option); }
  tintLabel.append(tint); primary.append(stepTwo,autoFit,tintLabel,garmentLabel);
  const advanced=el("details"); advanced.className="fitting-advanced"; advanced.append(el("summary","Qo‘shimcha sozlamalar"));
  const addField=(label,type,value,min,max,step="1")=>{ const wrap=el("label",label),input=el("input"); input.type=type; input.value=value; if(min!==undefined)input.min=min; if(max!==undefined)input.max=max; if(step)input.step=step; wrap.append(input); advanced.append(wrap); input.addEventListener("input",draw); return input; };
  const height=addField("Bo‘y (sm)","number",170,120,220),build=addField("Gavda tuzilishi","range",50,20,90);
  const width=addField("Kiyim eni (%)","range",100,30,180),x=addField("Kiyim joylashuvi chap/o‘ng","range",0,-480,480),y=addField("Kiyim joylashuvi yuqori/past","range",0,-640,640);
  const keyBg=el("input"); keyBg.type="checkbox";keyBg.checked=true; const keyLabel=el("label","Oq fonni shaffof qilish"); keyLabel.append(keyBg); advanced.append(keyLabel);
  const reset=el("button","Boshlang‘ich holatga qaytarish"); reset.type="button"; reset.className="fitting-reset"; advanced.append(reset);
  const feedback=el("p"); feedback.className="fitting-feedback"; feedback.setAttribute("role","status"); controls.append(primary,advanced,feedback);
  const length=addField("Kiyim uzunligi (%)","range",100,45,180);
  const angle=addField("Burilish (°)","range",0,-60,60);
  const choose=el("select");
  choose.setAttribute("aria-label","Suratdagi odam");
  const manual=el("button","Nuqtalarni qo‘lda belgilash");
  manual.type="button";manual.className="fitting-reset";
  const target=el("div");target.className="fit-target";target.hidden=true;
  target.append(choose,manual);
  primary.append(target);
  controls.prepend(feedback);
  let person=null,garment=null,cutout=null,pose=null,people=[],marks=null;
  let overlay=null;
  const version={person:0,garment:0};
  const prompts=["Rasmda chap tomondagi yelkani bosing.","Endi o‘ng tomondagi yelkani bosing.","Sonlar orasidagi markazni bosing."];
  const state=(mode,message)=>{
    root.dataset.fit=mode;
    feedback.textContent=message;
  };
  function adjust(){
    width.value=person?100:74;
    length.value=100;angle.value=x.value=y.value=0;
  }
  function finishMarks(){
    marks=null;manual.textContent="Nuqtalarni qo‘lda belgilash";
  }
  function applyPose(next,mode="detected"){
    pose=next;finishMarks();adjust();
    overlay=null;root.dataset.mask=next.arms?"loading":"off";
    if(next.arms){
      const current=person;
      foreground(person,next).then(layer=>{
        if(root.isConnected && pose===next && person===current){
          overlay=layer;root.dataset.mask="ready";draw();
        }
      }).catch(()=>{
        if(pose===next)root.dataset.mask="off";
      });
    }
    state(mode,mode==="manual"?"Kiyim belgilangan nuqtalarga moslandi.":next.estimated?
      "Yelkalar topildi. Sonlar ko‘rinmagani uchun kiyim uzunligi taxminiy.":
      next.arms?"Gavda aniqlandi. Kiyim tanaga moslandi, asl kiyim yashirildi.":
      "Gavda aniqlandi. Kiyim yelka va son holatiga moslanadi.");
    draw();
  }
  choose.onchange=()=>applyPose(people[Number(choose.value)]);
  manual.onclick=()=>{
    if(marks){
      finishMarks();
      state(pose?"adjusted":"unavailable",pose?"Avvalgi joylashuv saqlandi.":"Boshqa surat tanlang yoki nuqtalarni belgilang.");
    }else{
      marks=[];manual.textContent="Bekor qilish";
      state("marking",prompts[0]);
    }
    draw();
  };
  async function locate(image,revision){
    overlay=null;pose=null;people=[];finishMarks();
    choose.replaceChildren();choose.hidden=true;
    target.hidden=false;manual.disabled=true;autoFit.disabled=true;
    state("loading","Gavda aniqlanmoqda…");
    draw();
    try{
      const result=await detectPeople(image);
      if(revision!==version.person||!root.isConnected)return;
      people=result;
      if(!people.length){
        state("unavailable","Gavda aniq ko‘rinmadi. Ikki yelka va son markazini qo‘lda belgilang.");
        return;
      }
      people.sort((a,b)=>a.left.x-b.left.x);
      choose.hidden=people.length<2;
      people.forEach((_,i)=>choose.append(new Option("Chapdan "+(i+1)+"-odam",String(i))));
      const largest=people.reduce((a,b)=>a.span>b.span?a:b);
      choose.value=String(people.indexOf(largest));
      applyPose(largest);
    }catch{
      if(revision===version.person)state("unavailable","Avtomatik aniqlash ishlamadi. Nuqtalarni qo‘lda belgilang.");
    }finally{
      if(revision===version.person){manual.disabled=false;autoFit.disabled=false;}
    }
  }
  async function loadImage(which,file){
    if(file && (!["image/jpeg","image/webp","image/png","image/avif"].includes(file.type)||file.size>20*1024*1024)){
      feedback.textContent="20 MB gacha JPG, PNG, WebP yoki AVIF suratini tanlang.";return;
    }
    const src=file?URL.createObjectURL(file):garmentUrl;
    if(!src)return;
    const revision=++version[which];
    if(which==="person"){manual.disabled=false;autoFit.disabled=false;}
    try{
      const image=new Image();image.src=src;await image.decode();
      if(revision!==version[which]||!root.isConnected)return;
      if(which==="person"){
        person=image;adjust();
        height.parentElement.hidden=build.parentElement.hidden=true;
        await locate(image,revision);
      }else{
        garment=image;cutout=null;keyBg.checked=true;
        if(!person)adjust();
        if(!person||pose&&!marks)feedback.textContent=person?"Kiyim yuklandi va gavdaga moslandi.":"Kiyim yuklandi. Odam suratini tanlang.";
        draw();
      }
    }catch{
      if(revision===version[which])feedback.textContent="Suratni ochib bo‘lmadi. Boshqa surat tanlang.";
    }finally{if(file)URL.revokeObjectURL(src);}
  }
  for(const [input,which,name] of [[personInput,"person",personName],[garmentInput,"garment",garmentName]]){
    input.accept="image/jpeg,image/png,image/webp,image/avif";
    input.onchange=()=>{
      const file=input.files[0];name.textContent=file?file.name:"Fayl tanlanmagan";
      if(file)loadImage(which,file);
    };
  }
  function removeWhiteBackground(image) {
    const temp=el("canvas"),scale=Math.min(1,960/Math.max(image.width,image.height)); temp.width=Math.max(1,Math.round(image.width*scale));temp.height=Math.max(1,Math.round(image.height*scale));
    const buffer=temp.getContext("2d");buffer.drawImage(image,0,0,temp.width,temp.height);const pixels=buffer.getImageData(0,0,temp.width,temp.height),rgb=pixels.data;
    // Only remove the light background connected to an edge, preserving white garment details.
    const w=temp.width,h=temp.height,queue=new Uint32Array(w*h),visited=new Uint8Array(w*h);
    let head=0,tail=0;
    function visit(i){
      if(visited[i])return;
      visited[i]=1;
      const k=i*4;
      if(rgb[k+3] && Math.min(rgb[k],rgb[k+1],rgb[k+2])<239)return;
      rgb[k+3]=0;
      queue[tail++]=i;
    }
    for(let i=0;i<w;i++){visit(i);visit((h-1)*w+i);}
    for(let i=0;i<h;i++){visit(i*w);visit(i*w+w-1);}
    while(head<tail){
      const i=queue[head++];
      if(i%w)visit(i-1);
      if(i%w!==w-1)visit(i+1);
      if(i>=w)visit(i-w);
      if(i+w<w*h)visit(i+w);
    }
    let left=w,right=-1,top=h,bottom=-1;
    for(let i=0;i<w*h;i++)if(rgb[i*4+3]){
      const col=i%w,row=Math.floor(i/w);
      left=Math.min(left,col);right=Math.max(right,col);
      top=Math.min(top,row);bottom=Math.max(bottom,row);
    }
    if(right<=left||bottom<=top)return temp;
    // Feather only the pale fringe next to the removed backdrop.
    for(let i=0;i<w*h;i++){
      const k=i*4;
      if(rgb[k+3] && visited[i]){
        const light=Math.min(rgb[k],rgb[k+1],rgb[k+2]);
        if(light>145)rgb[k+3]*=(239-light)/94;
      }
    }
    temp.width=right-left+1;temp.height=bottom-top+1;
    buffer.putImageData(pixels,-left,-top);
    return temp;
  }
  function draw() {
    ctx.clearRect(0,0,480,640);ctx.fillStyle=getComputedStyle(canvas).backgroundColor;ctx.fillRect(0,0,480,640);
    if(person){const b=frame(person);ctx.drawImage(person,b.x,b.y,b.w,b.h);}
    else {const cx=240,scale=Math.min(220,Math.max(120,Number(height.value)||170))/170,body=Number(build.value)/50;
      ctx.fillStyle="#d8b79c";ctx.beginPath();ctx.ellipse(cx,74*scale,35*scale,42*scale,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#d7d1c7";ctx.beginPath();ctx.moveTo(cx-38*body*scale,120*scale);ctx.lineTo(cx+38*body*scale,120*scale);ctx.lineTo(cx+60*body*scale,330*scale);ctx.lineTo(cx+35*body*scale,340*scale);ctx.lineTo(cx+22*body*scale,270*scale);ctx.lineTo(cx+19*body*scale,470*scale);ctx.lineTo(cx+8*body*scale,470*scale);ctx.lineTo(cx,300*scale);ctx.lineTo(cx-8*body*scale,470*scale);ctx.lineTo(cx-19*body*scale,470*scale);ctx.lineTo(cx-22*body*scale,270*scale);ctx.lineTo(cx-35*body*scale,340*scale);ctx.lineTo(cx-60*body*scale,330*scale);ctx.closePath();ctx.fill();ctx.strokeStyle="#8b8379";ctx.lineWidth=2;ctx.stroke();}
    if(marks){
      ctx.fillStyle="#12251ee8";ctx.fillRect(0,592,480,48);
      ctx.font="bold 18px sans-serif";ctx.fillStyle="white";ctx.fillText(prompts[marks.length],14,622,450);
      for(const m of marks){
        ctx.beginPath();ctx.arc(m.x,m.y,7,0,Math.PI*2);ctx.fillStyle="#117952";ctx.fill();
        ctx.strokeStyle="white";ctx.lineWidth=2;ctx.stroke();
      }
      return;
    }
    if(!garment||person&&!pose)return;
    let source=keyBg.checked?(cutout??=removeWhiteBackground(garment)):garment;
    const {long}=garmentShape(source);
    if(tint.value!=="none"){
      const layer=el("canvas"),scale=Math.min(1,960/Math.max(source.width,source.height));
      layer.width=Math.max(1,source.width*scale);layer.height=Math.max(1,source.height*scale);
      const paint=layer.getContext("2d");paint.drawImage(source,0,0,layer.width,layer.height);
      paint.globalCompositeOperation="source-atop";paint.globalAlpha=.42;
      paint.fillStyle=tint.value;paint.fillRect(0,0,layer.width,layer.height);source=layer;
    }
    const rotation=Number(angle.value)*Math.PI/180;
    if(person){
      // Hide the original upper garment first (inpainted patch), then draw the new one clipped to the body silhouette.
      if(overlay?.conceal)ctx.drawImage(overlay.conceal,0,0);
      const dressOpts={long,width:width.value/100,length:length.value/100,angle:rotation,dx:Number(x.value),dy:Number(y.value),minWidth:overlay?.minWidth};
      if(overlay?.silhouette){
        glctx.clearRect(0,0,480,640);
        dress(glctx,source,pose,dressOpts);
        glctx.globalCompositeOperation="destination-in";
        glctx.drawImage(overlay.silhouette,0,0);
        glctx.globalCompositeOperation="source-over";
        ctx.drawImage(garmentLayer,0,0);
      }else dress(ctx,source,pose,dressOpts);
      if(overlay){
        const b=frame(person);
        ctx.drawImage(long?overlay.long:overlay.short,b.x,b.y,b.w,b.h);
      }
    }else{
      const scale=Math.min(220,Math.max(120,Number(height.value)||170))/170;
      const w=180*width.value/100*scale*build.value/50;
      const h=Math.min(640,w*source.height/source.width*length.value/100);
      ctx.save();ctx.translate(240+Number(x.value),116*scale+Number(y.value));
      ctx.rotate(rotation);ctx.drawImage(neckOpening(source),-w/2,0,w,h);ctx.restore();
    }
  }
  autoFit.onclick=()=>{
    if(!person){adjust();draw();feedback.textContent="Avtomatik moslash uchun odam suratini tanlang.";return;}
    if(people.length)applyPose(people[Number(choose.value)]);
    else locate(person,++version.person);
  };
  const theme=new MutationObserver(draw);
  theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  const cleanup=new MutationObserver(()=>{
    if(!root.isConnected){theme.disconnect();cleanup.disconnect();}
  });
  cleanup.observe(content,{childList:true});
  let drag;
  canvas.style.touchAction="none";
  canvas.style.cursor="grab";
  canvas.onpointerdown=e=>{
    if(marks){
      const rect=canvas.getBoundingClientRect();
      const ratio=Math.max(480/rect.width,640/rect.height);
      const point={x:240+(e.clientX-rect.left-rect.width/2)*ratio,y:320+(e.clientY-rect.top-rect.height/2)*ratio};
      const bounds=frame(person);
      if(point.x<bounds.x||point.x>bounds.x+bounds.w||point.y<bounds.y||point.y>bounds.y+bounds.h)return;
      if(marks.length===1&&Math.hypot(point.x-marks[0].x,point.y-marks[0].y)<12)return;
      marks.push(point);
      if(marks.length===3){
        const [hip]=marks.splice(2);
        const [left,right]=marks.sort((a,b)=>a.x-b.x);
        if(hip.y<=(left.y+right.y)/2){draw();return;}
        applyPose({left,right,hip,hipWidth:Math.hypot(left.x-right.x,left.y-right.y)*.8},"manual");
      }else{feedback.textContent=prompts[marks.length];draw();}
      return;
    }
    if(!garment||person&&!pose)return;
    canvas.setPointerCapture(e.pointerId);
    drag={left:e.clientX,top:e.clientY,x:Number(x.value),y:Number(y.value)};
  };
  canvas.onpointermove=e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
    const ratio=Math.max(480/canvas.clientWidth,640/canvas.clientHeight);
    x.value=drag.x+(e.clientX-drag.left)*ratio;
    y.value=drag.y+(e.clientY-drag.top)*ratio;
    draw();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  note.append(" Kiyimni sichqoncha yoki barmoq bilan surib joylashtiring.");
  tint.onchange=draw;keyBg.onchange=draw;
  reset.onclick=()=>{
    target.hidden=true;autoFit.disabled=false;
    height.parentElement.hidden=build.parentElement.hidden=false;
    overlay=null;pose=null;people=[];finishMarks();adjust();root.dataset.fit="default";
    height.value=170;build.value=50;width.value=100;x.value=0;y.value=0;keyBg.checked=true;tint.value="none";personInput.value=garmentInput.value="";personName.textContent=garmentName.textContent="Fayl tanlanmagan";person=garment=cutout=null;version.person++;version.garment++;feedback.textContent="Boshlang‘ich holat tiklandi.";loadImage("garment");draw();};
  function setGarment(url){
    garmentUrl=url;garment=cutout=null;version.garment++;garmentInput.value="";garmentName.textContent="Fayl tanlanmagan";
    draw();
    if(url)loadImage("garment");
    else feedback.textContent="Bu variantda surat yo‘q. Kiyim suratini tanlang.";
  }
  root.append(note,controls,stage);content.append(root);draw();if(garmentUrl)loadImage("garment");
  return {setGarment};
}
