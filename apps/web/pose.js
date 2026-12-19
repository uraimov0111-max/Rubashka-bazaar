// MediaPipe Pose Landmarker Lite, float16 v1. All inference runs on the device.
// https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
let loading;
async function init(){
  const {FilesetResolver,PoseLandmarker}=await import("/vision/vision_bundle.mjs");
  return PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks("/vision"),{
    baseOptions:{modelAssetPath:"/vision/pose_landmarker_lite.task",delegate:"CPU"},
    runningMode:"IMAGE",numPoses:4,minPoseDetectionConfidence:0.4,minPosePresenceConfidence:0.45
  });
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

export function frame(image){
  const scale=Math.min(480/image.width,640/image.height);
  const w=image.width*scale,h=image.height*scale;
  return {x:(480-w)/2,y:(640-h)/2,w,h};
}
// Build a detection sample three ways: plain downscale, a zoomed centre crop, and a square letterbox pad
// (MediaPipe pose detection struggles with extreme aspect ratios and small/off-centre subjects).
function sampleFor(image,opts){
  const canvas=document.createElement("canvas");
  if(opts.crop==="center"){
    const cw=image.width/opts.zoom,ch=image.height/opts.zoom,cx=(image.width-cw)/2,cy=(image.height-ch)/2;
    const scale=Math.min(1,1024/Math.max(cw,ch));
    canvas.width=Math.max(1,Math.round(cw*scale));canvas.height=Math.max(1,Math.round(ch*scale));
    canvas.getContext("2d").drawImage(image,cx,cy,cw,ch,0,0,canvas.width,canvas.height);
    return {canvas,toFraction:pt=>({x:(cx+pt.x*cw)/image.width,y:(cy+pt.y*ch)/image.height})};
  }
  if(opts.pad){
    const scale=Math.min(1,1024/Math.max(image.width,image.height));
    const iw=Math.max(1,Math.round(image.width*scale)),ih=Math.max(1,Math.round(image.height*scale)),size=Math.max(iw,ih);
    const ox=(size-iw)/2,oy=(size-ih)/2;
    canvas.width=canvas.height=size;
    canvas.getContext("2d").drawImage(image,ox,oy,iw,ih);
    return {canvas,toFraction:pt=>({x:(pt.x*size-ox)/iw,y:(pt.y*size-oy)/ih})};
  }
  const scale=Math.min(1,1024/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  return {canvas,toFraction:pt=>pt};
}
function tryDetect(model,image,bounds,opts){
  const {canvas,toFraction}=sampleFor(image,opts),people=[];
  for(const points of model.detect(canvas).landmarks){
    const p=points.map(pt=>{const f=toFraction(pt);return {x:bounds.x+f.x*bounds.w,y:bounds.y+f.y*bounds.h,visibility:pt.visibility};});
    const [left,right]=[p[11],p[12]].sort((a,b)=>a.x-b.x);
    const span=distance(left,right),center=midpoint(left,right);
    if(Math.min(left.visibility,right.visibility)<opts.minVis||span<12||span>bounds.w*1.25)continue;
    let hip=midpoint(p[23],p[24]);
    const estimated=Math.min(p[23].visibility,p[24].visibility)<opts.minVis||distance(center,hip)<span*.65||hip.y<center.y;
    if(estimated)hip={x:center.x-(right.y-left.y)*1.45,y:center.y+(right.x-left.x)*1.45};
    // A close-up crop (shoulders near the photo's bottom edge) makes the extrapolated hip unreliable, so flag it
    // for dress() to rein in the collar rise and the fabric length instead of trusting the full estimated depth.
    const shoulderY=Math.min(left.y,right.y),closeCrop=bounds.y+bounds.h-shoulderY<span*.3;
    people.push({left,right,hip,estimated,nose:p[0],mouth:midpoint(p[9],p[10]),visibleBottom:bounds.y+bounds.h,closeCrop,
      arms:left===p[11]?[[p[13],p[15]],[p[14],p[16]]]:[[p[14],p[16]],[p[13],p[15]]],hipWidth:estimated?span*.78:distance(p[23],p[24]),span});
  }
  return people.sort((a,b)=>b.span-a.span);
}
export async function detectPeople(image){
  loading??=init().catch(error=>{loading=null;throw error;});
  const model=await loading;
  const bounds=frame(image);
  // Retry on a zoomed centre crop, then a square letterbox pad, with a slightly looser visibility bar each time.
  let people=tryDetect(model,image,bounds,{minVis:.45});
  if(!people.length)people=tryDetect(model,image,bounds,{crop:"center",zoom:1.6,minVis:.35});
  if(!people.length)people=tryDetect(model,image,bounds,{pad:true,minVis:.35});
  return people;
}

// Estimate sleeve length from the transparent space on either side of a flat garment.
const shapes=new WeakMap();
export function garmentShape(source){
  if(shapes.has(source))return shapes.get(source);
  const sample=document.createElement("canvas");
  sample.width=sample.height=100;
  const paint=sample.getContext("2d");
  paint.drawImage(source,0,0,100,100);
  const alpha=paint.getImageData(0,0,100,100).data;
  function extent(y){
    let min=100,max=0;
    for(let x=0;x<100;x++)if(alpha[(y*100+x)*4+3]>120){
      min=Math.min(x,min);max=Math.max(x,max);
    }
    return max-min;
  }
  const edges=Array.from({length:100},(_,y)=>{
    const edge=direction=>{
      let i=direction===1?0:99;
      while(i>=0&&i<100&&alpha[(100*y+i)*4+3]<160)i+=direction;
      return direction===1?i/100:(99-i)/100;
    };
    return [edge(1),edge(-1)];
  });
  const shape={edges,long:extent(76)>78&&extent(60)>76&&extent(13)<85};
  shapes.set(source,shape);
  return shape;
}

// A ghost-mannequin flat-lay photographs the inside of the collar/back yoke through the open neckline, which would
// show as a sticker-ish "ring" once worn. Find (or guess) that opening and cut it out of the torso fabric so the
// neck/chest skin painted underneath in foreground() shows through instead, as it would on a real body.
const openings=new WeakMap();
export function neckOpening(source){
  if(openings.has(source))return openings.get(source);
  const {edges}=garmentShape(source);
  // Row where the garment first spans most of its width = shoulder line. A stand-up collar keeps the top rows narrow
  // for a while; a crew neck widens almost immediately. The inner back-collar reaches a little below that line.
  let shoulderRow=edges.findIndex(([l,r])=>1-l-r>.55);
  if(shoulderRow<0)shoulderRow=8;
  const n=100,sample=document.createElement("canvas");
  sample.width=sample.height=n;
  const paint=sample.getContext("2d",{willReadFrequently:true});
  paint.drawImage(source,0,0,n,n);
  const data=paint.getImageData(0,0,n,n).data;
  const at=(x,y)=>{const i=(y*n+x)*4;return {r:data[i],g:data[i+1],b:data[i+2],a:data[i+3]};};
  // Collared-shirt signature: two symmetric fabric "wings" near the top with a narrower gap between them.
  let wingRows=0,gapRows=0;
  for(let y=2;y<=8;y++){
    let lw=false,rw=false,gap=true;
    for(let x=38;x<=46;x++)if(at(x,y).a>120)lw=true;
    for(let x=54;x<=62;x++)if(at(x,y).a>120)rw=true;
    for(let x=48;x<=52;x++)if(at(x,y).a>120)gap=false;
    if(lw&&rw)wingRows++;
    if(lw&&rw&&gap)gapRows++;
  }
  const collared=(wingRows>=5&&gapRows>=3)||shoulderRow>=7;
  // Try to spot the ghost-mannequin interior directly: a patch near top-centre whose colour clearly differs from
  // the collar fabric (the inside lining/yoke is rarely the same shade as the outer collar) and stays enclosed
  // within the plausible collar window rather than spilling out across the whole garment.
  let fabric={r:0,g:0,b:0,n:0};
  for(let y=2;y<=8;y++)for(const x of [38,40,42,44,56,58,60,62]){
    const p=at(x,y);if(p.a>120){fabric.r+=p.r;fabric.g+=p.g;fabric.b+=p.b;fabric.n++;}
  }
  let hole=null;
  if(fabric.n>4){
    fabric.r/=fabric.n;fabric.g/=fabric.n;fabric.b/=fabric.n;
    const visited=new Uint8Array(n*n),stack=[];
    const differs=(x,y)=>{
      const p=at(x,y);
      if(p.a<120)return false;
      return Math.abs(p.r-fabric.r)+Math.abs(p.g-fabric.g)+Math.abs(p.b-fabric.b)>60;
    };
    for(let x=46;x<=54;x++)for(let y=1;y<=4;y++)if(differs(x,y)&&!visited[y*n+x]){visited[y*n+x]=1;stack.push([x,y]);}
    let minX=n,maxX=-1,minY=n,maxY=-1,count=0,escaped=false;
    while(stack.length){
      const [x,y]=stack.pop();
      count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      if(x<=30||x>=70||y>=22)escaped=true; // spilled past the plausible collar window: likely not an enclosed patch
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=x+dx,ny=y+dy;
        if(nx<0||nx>=n||ny<0||ny>=n||visited[ny*n+nx])continue;
        if(differs(nx,ny)){visited[ny*n+nx]=1;stack.push([nx,ny]);}
      }
    }
    if(!escaped&&count>=40&&count<=600&&maxY<=22&&minY<=6&&minX<48&&maxX>52&&maxX-minX>=8)hole={left:minX/n,right:(maxX+1)/n,top:Math.max(0,minY/n-.01),bottom:(maxY+1)/n,shape:"box"};
  }
  if(!hole){
    // A collared shirt's inner back-collar sits deeper and narrower than a plain neckline; a rounded U covers both.
    const depth=clamp(shoulderRow/100+(collared?.075:.06),.09,.2),width=collared?.15:.16;
    hole={left:.5-width/2,right:.5+width/2,top:0,bottom:depth,shape:"u"};
  }
  const out=document.createElement("canvas");out.width=source.width;out.height=source.height;
  const octx=out.getContext("2d");
  octx.drawImage(source,0,0);
  const w=source.width,h=source.height,cx=(hole.left+hole.right)/2*w,halfW=(hole.right-hole.left)/2*w;
  const topY=hole.top*h,botY=hole.bottom*h;
  const mask=document.createElement("canvas");mask.width=w;mask.height=h;
  const mctx=mask.getContext("2d");
  mctx.fillStyle="#fff";mctx.beginPath();
  if(hole.shape==="v"){mctx.moveTo(cx-halfW,topY);mctx.lineTo(cx,botY);mctx.lineTo(cx+halfW,topY);mctx.closePath();}
  else if(hole.shape==="box")mctx.rect(cx-halfW,topY,halfW*2,botY-topY);
  else mctx.ellipse(cx,topY,halfW,botY-topY,0,0,Math.PI*2);
  mctx.fill();
  const blurred=document.createElement("canvas");blurred.width=w;blurred.height=h;
  const bctx=blurred.getContext("2d");
  bctx.filter=`blur(${Math.max(1,w*.015)}px)`;bctx.drawImage(mask,0,0);bctx.filter="none";
  octx.globalCompositeOperation="destination-out";
  octx.drawImage(blurred,0,0);
  openings.set(source,out);
  return out;
}

function sleeve(layer,source,arm,sign,body){
  const {origin,span,center,cos,sin,start,topWidth,height,factor}=body;
  const project=point=>({
    x:(point.x-center.x)*cos+(point.y-center.y)*sin,
    y:(point.y-center.y)*cos-(point.x-center.x)*sin
  });
  const elbow=project(arm[0]),wrist=project(arm[1]);
  if(arm[0].visibility<.4||arm[1].visibility<.32||elbow.y<span*.25||wrist.y<elbow.y+span*.05)return false;
  const joinY=height*.17;
  // A hand behind the back lands the wrist landmark near the hip; that is not a visible sleeve, so fall back to the
  // torso's own short sleeve instead of stretching fabric into the source image's hem/button area.
  if(wrist.y-start>span*1.9)return false;
  const end=clamp(wrist.y-start,joinY+span*.5,height);
  const middle=clamp(elbow.y-start,joinY+span*.15,end-span*.12);
  const startX=sign*topWidth*.27;
  const maxWidth=topWidth*.182;
  const {edges}=garmentShape(source);
  const paint=layer.getContext("2d");
  for(let row=Math.floor(joinY*factor);row<Math.ceil(end*factor);row++){
    const y=row/factor;
    const upper=y<middle;
    const t=clamp(upper?(y-joinY)/(middle-joinY):(y-middle)/(end-middle),0,1);
    const u=upper ? .17+t*.39 : .56+t*.42;
    const x=upper?startX+(elbow.x-startX)*t:elbow.x+(wrist.x-elbow.x)*t;
    const index=Math.floor(100*u),sideIndex=sign<0?0:1;
    const edge=Math.max(0,edges[index][sideIndex]*(1-(100*u-index))+edges[index+1][sideIndex]*(100*u-index)-.012);
    const side=.245-.048*(u-.17)/.81;
    if(edge>=side)continue;
    const sx=sign<0?edge:1-side;
    const w=maxWidth*(1-.14*u)*clamp((u-.17)*8+.22,.22,1);
    const sy=Math.min(source.height-1,u*source.height);
    paint.drawImage(source,sx*source.width,sy,source.width*(side-edge),Math.max(1,source.height/(end-joinY)/factor),
      origin+(x-w/2)*factor,row,w*factor,1);
  }
  return end; // hand back where the sleeve actually stops, so the torso trim can taper off there instead of all the way to the hem
}

// Project the fabric onto a sloped shoulder line, then follow the torso toward the hips.
// Rasterize on integer rows before rotating to avoid semi-transparent seams.
export function dress(ctx,source,pose,{width,length,angle,dx,dy,long,minWidth}){
  const {left,right,hip}=pose,center=midpoint(left,right);
  const span=distance(left,right);
  const tilt=Math.atan2(right.y-left.y,right.x-left.x);
  const cos=Math.cos(tilt),sin=Math.sin(tilt);
  const shift=(hip.x-center.x)*cos+(hip.y-center.y)*sin;
  let depth=clamp((hip.y-center.y)*cos-(hip.x-center.x)*sin,span*.7,span*2.25);
  if(pose.estimated&&pose.visibleBottom!==undefined){
    // An extrapolated hip can fall far past a close-up crop's real bottom edge; cap it there (plus a small margin)
    // so the hem still reaches the frame edge without ballooning the offscreen layer size for no visible benefit.
    const maxDepth=(pose.visibleBottom-center.y)*cos+span*.15;
    depth=Math.min(depth,Math.max(maxDepth,span*.7));
  }
  let start=-span*(long ? .345 : .26);
  if(pose.mouth&&pose.closeCrop){
    // In a tight head-and-shoulders crop the shoulder span is often overestimated; never let the collar rise above
    // the chin (~.26 shoulder-span below the mouth). Full-body photos keep the garment's own proportions.
    const chin={x:pose.mouth.x,y:pose.mouth.y+span*.26};
    start=Math.max(start,(chin.y-center.y)*cos-(chin.x-center.x)*sin);
  }
  // Never render narrower than the original garment visible in the torso, so it stays fully hidden underneath.
  const topWidth=Math.max(span*(long?2.17:1.8)*width,minWidth||0);
  const hemRatio=clamp(pose.hipWidth/span*1.38,.99,1.24);
  const drop=clamp(source.height/source.width,0.78,1.85);
  const height=(depth-start+span*.10)*length*(long?1:clamp(drop/1.15,.9,1.45));
  const layer=document.createElement("canvas");
  // Cap the temporary surface even when a user picks widely spaced points.
  const factor=Math.min(1,1400/(topWidth*1.55+Math.abs(shift)),1600/height);
  layer.width=Math.ceil((topWidth*1.55+Math.abs(shift))*factor)+2;
  layer.height=Math.ceil(height*factor);
  const paint=layer.getContext("2d"),origin=layer.width/2-shift*factor/2;
  ctx.save();
  ctx.translate(center.x+dx,center.y+dy);
  ctx.rotate(tilt+angle);
  const body={origin,span,center,cos,sin,start,topWidth,height,factor};
  const moveLeft=long&&pose.arms&&sleeve(layer,source,pose.arms[0],-1,body);
  const moveRight=long&&pose.arms&&sleeve(layer,source,pose.arms[1],1,body);
  const rows=layer.height;
  // Sleeves above sampled the original source (the cut-out neckline sits above the arms, out of their way);
  // the torso body is drawn from a copy with the collar's ghost-mannequin interior punched out.
  const necked=neckOpening(source);
  for(let row=0;row<rows;row++){
    const t=row/rows,progress=clamp((t*height+start)/depth,0,1);
    const w=topWidth*(1+(hemRatio-1)*progress);
    const offset=progress*shift;
    const sy=t*source.height;
    const side=t<.245?0:.225-.034*(t-.245)/.755;
    // Fade the torso trim back out over the last ~10% of shoulder span once a sleeve has actually stopped drawing,
    // instead of carving space for it all the way to the hem and leaving an unpainted sliver below the cuff.
    const fade=span*.1,y=t*height;
    const trimLeft=moveLeft?side*clamp((moveLeft+fade-y)/fade,0,1):0;
    const trimRight=moveRight?side*clamp((moveRight+fade-y)/fade,0,1):0;
    const fraction=1-trimLeft-trimRight;
    paint.drawImage(necked,trimLeft*source.width,sy,source.width*fraction,source.height/rows,
      origin+(offset-w/2+w*trimLeft)*factor,row,w*factor*fraction,1);
  }
  ctx.shadowColor="rgba(20,12,8,0.24)";
  ctx.shadowBlur=clamp(span*.025,1,9);
  ctx.shadowOffsetY=clamp(span*.018,1,5);
  ctx.drawImage(layer,-origin/factor,start,layer.width/factor,height);
  ctx.restore();
}

// Selfie Multiclass 256x256 v1. The model includes its labels in labels.txt.
// https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite
let segmenter;
async function initMasks(){
  const {ImageSegmenter,FilesetResolver}=await import("/vision/vision_bundle.mjs");
  return ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks("/vision"),{
    baseOptions:{modelAssetPath:"/vision/selfie_multiclass.tflite",delegate:"CPU"},
    runningMode:"IMAGE",outputCategoryMask:false,outputConfidenceMasks:true
  });
}
function segmentDistance(point,a,b){
  const x=b.x-a.x,y=b.y-a.y;
  const t=clamp(((point.x-a.x)*x+(point.y-a.y)*y)/(x*x+y*y||1),0,1);
  return Math.hypot(point.x-a.x-x*t,point.y-a.y-y*t);
}
// Approximate morphological dilation: blurring an alpha mask spreads it outward, re-binarizing regrows a wider
// shape at roughly `growPx` radius, and a final light blur softens the new edge. growPx=0 just feathers in place.
function growMask(mask,growPx,featherPx){
  const w=mask.width,h=mask.height,grown=document.createElement("canvas");
  grown.width=w;grown.height=h;
  const gctx=grown.getContext("2d",{willReadFrequently:true});
  gctx.filter=`blur(${Math.max(growPx,1)}px)`;gctx.drawImage(mask,0,0);gctx.filter="none";
  if(growPx>0){
    const data=gctx.getImageData(0,0,w,h);
    for(let i=3;i<data.data.length;i+=4)data.data[i]=data.data[i]>16?255:0;
    gctx.putImageData(data,0,0);
  }
  const soft=document.createElement("canvas");soft.width=w;soft.height=h;
  const sctx=soft.getContext("2d");
  sctx.filter=`blur(${featherPx}px)`;sctx.drawImage(grown,0,0);sctx.filter="none";
  return soft;
}
// Diffuse the surrounding photo colour into a masked hole on a small downscaled copy (so background colour
// reaches the far side of a wide sleeve/collar hole in a bounded number of passes), then upscale and feather.
// Plain weighted averaging (not canvas compositing) avoids premultiplied-alpha colour loss on fully-transparent pixels.
function inpaint(photo,hole,sourceMask){
  const w=photo.width,h=photo.height,dw=Math.max(16,Math.min(96,w)),dh=Math.max(16,Math.round(dw*h/w));
  const small=document.createElement("canvas");small.width=dw;small.height=dh;
  const sctx=small.getContext("2d",{willReadFrequently:true});
  sctx.drawImage(photo,0,0,dw,dh);
  const img=sctx.getImageData(0,0,dw,dh).data;
  const holeCanvas=document.createElement("canvas");holeCanvas.width=dw;holeCanvas.height=dh;
  const hctx=holeCanvas.getContext("2d",{willReadFrequently:true});
  hctx.drawImage(hole,0,0,dw,dh);
  const holeData=hctx.getImageData(0,0,dw,dh).data;
  let sourceData=null;
  if(sourceMask){
    const scanvas=document.createElement("canvas");scanvas.width=dw;scanvas.height=dh;
    const sourceCtx=scanvas.getContext("2d",{willReadFrequently:true});
    sourceCtx.drawImage(sourceMask,0,0,dw,dh);
    sourceData=sourceCtx.getImageData(0,0,dw,dh).data;
  }
  const n=dw*dh;
  let r=new Float32Array(n),g=new Float32Array(n),bch=new Float32Array(n),wgt=new Float32Array(n);
  let avgR=0,avgG=0,avgB=0,avgN=0;
  for(let i=0;i<n;i++){
    const isHole=holeData[i*4+3]>60,isSource=!sourceData||sourceData[i*4+3]>60;
    wgt[i]=(!isHole&&isSource)?1:0;
    if(wgt[i]){avgR+=img[i*4];avgG+=img[i*4+1];avgB+=img[i*4+2];avgN++;}
  }
  // Seed holes with the average source colour so any pixel the diffusion never reaches still falls back sanely.
  const fallback={r:avgN?avgR/avgN:180,g:avgN?avgG/avgN:180,b:avgN?avgB/avgN:180};
  for(let i=0;i<n;i++){
    if(wgt[i]){r[i]=img[i*4];g[i]=img[i*4+1];bch[i]=img[i*4+2];}
    else{r[i]=fallback.r;g[i]=fallback.g;bch[i]=fallback.b;}
  }
  let r2=new Float32Array(n),g2=new Float32Array(n),b2=new Float32Array(n),w2=new Float32Array(n);
  const passes=Math.ceil(Math.max(dw,dh)/2)+4;
  const sample=(x,y,acc)=>{
    if(x<0||x>=dw||y<0||y>=dh)return;
    const j=y*dw+x,ww=wgt[j];
    if(ww<=0)return;
    acc.r+=r[j]*ww;acc.g+=g[j]*ww;acc.b+=bch[j]*ww;acc.w+=ww;
  };
  for(let pass=0;pass<passes;pass++){
    for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
      const i=y*dw+x;
      if(wgt[i]>=1){r2[i]=r[i];g2[i]=g[i];b2[i]=bch[i];w2[i]=1;continue;}
      const acc={r:0,g:0,b:0,w:0};
      sample(x-1,y,acc);sample(x+1,y,acc);sample(x,y-1,acc);sample(x,y+1,acc);
      if(acc.w>0){r2[i]=acc.r/acc.w;g2[i]=acc.g/acc.w;b2[i]=acc.b/acc.w;w2[i]=Math.min(1,acc.w/4);}
      else{r2[i]=r[i];g2[i]=g[i];b2[i]=bch[i];w2[i]=0;}
    }
    [r,r2]=[r2,r];[g,g2]=[g2,g];[bch,b2]=[b2,bch];[wgt,w2]=[w2,wgt];
  }
  const out=sctx.createImageData(dw,dh);
  for(let i=0;i<n;i++){out.data[i*4]=r[i];out.data[i*4+1]=g[i];out.data[i*4+2]=bch[i];out.data[i*4+3]=255;}
  sctx.putImageData(out,0,0);
  const filled=document.createElement("canvas");filled.width=w;filled.height=h;
  const fctx=filled.getContext("2d",{willReadFrequently:true});
  fctx.drawImage(small,0,0,w,h);
  const edge=growMask(hole,0,Math.max(5,w*.015)).getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data;
  const filledData=fctx.getImageData(0,0,w,h);
  for(let i=0;i<w*h;i++)filledData.data[i*4+3]=edge[i*4+3];
  fctx.putImageData(filledData,0,0);
  return filled;
}
export async function foreground(image,pose){
  segmenter??=initMasks().catch(error=>{segmenter=null;throw error;});
  const model=await segmenter;
  const b=frame(image),layer=document.createElement("canvas");
  layer.width=Math.max(1,Math.round(b.w));layer.height=Math.max(1,Math.round(b.h));
  const paint=layer.getContext("2d",{willReadFrequently:true});
  paint.drawImage(image,0,0,layer.width,layer.height);
  const shortLayer=document.createElement("canvas");
  shortLayer.width=layer.width;shortLayer.height=layer.height;
  const shortPhoto=paint.getImageData(0,0,layer.width,layer.height);
  const photo=paint.getImageData(0,0,layer.width,layer.height);
  const photoCopy=document.createElement("canvas"); // keep the untouched photo: paint gets overwritten below with the hair/skin cutout
  photoCopy.width=layer.width;photoCopy.height=layer.height;photoCopy.getContext("2d").drawImage(layer,0,0);
  const center=midpoint(pose.left,pose.right);
  const arms=pose.arms.filter(([a,z])=>a.visibility>.3&&z.visibility>.35);
  // Geometry box for the original upper garment: torso+arms above the hip line, around the shoulder line.
  const shoulderY=Math.min(pose.left.y,pose.right.y),torsoTop=shoulderY-pose.span*.6,torsoBottom=pose.hip.y+pose.span*.12;
  const torsoLeft=center.x-pose.span*1.4,torsoRight=center.x+pose.span*1.4,bandBottom=shoulderY+pose.span*.85;
  // Narrow neck/collar column where an exposed original neckline (turtleneck, T-shirt collar) must read as bare skin.
  // Sized a little past the widest/deepest the garment's own cut-out neck hole (neckOpening) can land on the body,
  // so the forced skin fill always reaches at least as far as that hole and nothing shows through underneath it.
  const neckTop=pose.mouth?Math.max(pose.mouth.y+pose.span*.1,shoulderY-pose.span*.6):shoulderY-pose.span*.35,neckBottom=shoulderY+pose.span*.5;
  const bodyMask=document.createElement("canvas"),clothesMask=document.createElement("canvas"),sourceMask=document.createElement("canvas"),neckMask=document.createElement("canvas");
  bodyMask.width=clothesMask.width=sourceMask.width=neckMask.width=layer.width;
  bodyMask.height=clothesMask.height=sourceMask.height=neckMask.height=layer.height;
  const bodyCtx=bodyMask.getContext("2d",{willReadFrequently:true}),clothesCtx=clothesMask.getContext("2d",{willReadFrequently:true});
  const sourceCtx=sourceMask.getContext("2d",{willReadFrequently:true}),neckCtx=neckMask.getContext("2d",{willReadFrequently:true});
  const bodyData=bodyCtx.createImageData(layer.width,layer.height),clothesData=clothesCtx.createImageData(layer.width,layer.height);
  const sourceData=sourceCtx.createImageData(layer.width,layer.height),neckData=neckCtx.createImageData(layer.width,layer.height);
  let bandMin=Infinity,bandMax=-Infinity,skinR=[],skinG=[],skinB=[];
  // Neck-wide above the shoulder line (still wider than the garment's cut-out hole), opening toward the chest below.
  const throatWidth=y=>pose.span*(.17+.13*clamp((y-shoulderY+pose.span*.1)/(pose.span*.4),0,1));
  const throatCandidate=new Uint8Array(layer.width*layer.height);
  const faceX=pose.nose?pose.nose.x:center.x;
  model.segment(layer,result=>{
    const [bg,hair,skin,face,clothes,others]=result.confidenceMasks.map(mask=>mask.getAsFloat32Array());
    const {width,height}=result.confidenceMasks[0];
    for(let y=0;y<layer.height;y++)for(let x=0;x<layer.width;x++){
      const i=Math.floor(y*height/layer.height)*width+Math.floor(x*width/layer.width),k=4*(y*layer.width+x);
      const point={x:b.x+x,y:b.y+y};
      // A head covering (scarf, hood, hair accessory) can score as clothes/others, but sitting above the shoulders
      // and near the face it's clearly not the worn garment: treat it like hair, drawn on top at full strength.
      const headCovering=(clothes[i]>.35||others[i]>.35)&&point.y<shoulderY-pose.span*.3&&Math.abs(point.x-faceX)<pose.span*.45;
      let confidence=hair[i]+face[i];
      let armSkin=0;
      if(skin[i]>.15){
        const neck=point.y<center.y-.095*pose.span&&Math.abs(point.x-center.x)<.19*pose.span;
        if(neck||arms.some(([,z])=>distance(point,z)<pose.span*.13&&point.y>=z.y))confidence+=skin[i];
        else if(arms.some(([a,z])=>segmentDistance(point,a,z)<pose.span*.21))armSkin=skin[i];
      }
      if(!headCovering&&hair[i]<.3&&face[i]<.3&&Math.abs(point.y-shoulderY)<pose.span*.3&&Math.abs(point.x-center.x)<throatWidth(point.y))throatCandidate[k>>2]=1;
      if(headCovering){shortPhoto.data[k+3]=255;photo.data[k+3]=255;}
      else{shortPhoto.data[k+3]*=clamp((confidence+armSkin-.24)*1.9,0,1);photo.data[k+3]*=clamp((confidence-.24)*1.9,0,1);}
      bodyData.data[k+3]=clamp(1-bg[i],0,1)*255;
      // Keep any clothing-or-accessory-class pixel (buttons/snaps score as "others", not "clothes"), and hair right
      // over the shoulders, out of the diffusion source set so the original garment can never bleed its colour in.
      const garmentHere=(clothes[i]>.35||others[i]>.35)&&!headCovering;
      const hairOverShoulder=hair[i]>.3&&Math.abs(point.y-shoulderY)<pose.span*.35&&point.x>=torsoLeft&&point.x<=torsoRight;
      if(!(clothes[i]>.3||others[i]>.3||hairOverShoulder))sourceData.data[k+3]=255;
      if(point.y>=torsoTop&&point.y<=torsoBottom&&point.x>=torsoLeft&&point.x<=torsoRight&&garmentHere){
        clothesData.data[k+3]=255;
        if(point.y>=shoulderY&&point.y<=bandBottom){bandMin=Math.min(bandMin,point.x);bandMax=Math.max(bandMax,point.x);}
      }
      // Tapered like a neck: narrow at the throat, widening toward the upper chest, so shoulder fabric never turns to skin.
      // Lower class threshold here so a thin neckline seam (T-shirt rib, turtleneck edge) is caught too.
      const neckGarment=(clothes[i]>.15||others[i]>.15)&&!headCovering;
      if(neckGarment&&point.y>=neckTop&&point.y<=neckBottom&&Math.abs(point.x-center.x)<throatWidth(point.y))neckData.data[k+3]=255;
      // Sample the fill tone from the face rather than the (usually shadowed) neck; the fill is shaded darker below.
      if(face[i]>.5&&point.y<shoulderY&&Math.abs(point.x-faceX)<pose.span*.3){
        skinR.push(photo.data[k]);skinG.push(photo.data[k+1]);skinB.push(photo.data[k+2]);
      }
    }
  });
  const median=values=>{if(!values.length)return 201;const sorted=[...values].sort((a,b)=>a-b);return sorted[sorted.length>>1];};
  const skinTone={r:median(skinR),g:median(skinG),b:median(skinB)};
  const skinLum=skinTone.r*.3+skinTone.g*.59+skinTone.b*.11;
  // The 256px segmenter calls a thin dark neckline seam "skin" and would redraw it on top of the new garment;
  // drop such pixels from the overlay and mark them for the skin fill instead.
  for(let p=0;p<throatCandidate.length;p++){
    if(!throatCandidate[p])continue;
    const k=p*4,lum=photo.data[k]*.3+photo.data[k+1]*.59+photo.data[k+2]*.11;
    if(lum<skinLum*.6){photo.data[k+3]=0;shortPhoto.data[k+3]=0;neckData.data[k+3]=255;}
  }
  paint.putImageData(photo,0,0);
  shortLayer.getContext('2d').putImageData(shortPhoto,0,0);
  bodyCtx.putImageData(bodyData,0,0);
  clothesCtx.putImageData(clothesData,0,0);
  sourceCtx.putImageData(sourceData,0,0);
  neckCtx.putImageData(neckData,0,0);
  // Dilate the body silhouette ~6-8% of shoulder span (loose-fit margin) and place it at the photo's stage position.
  const grow=clamp(pose.span*.07,4,40),feather=clamp(pose.span*.02,2,9);
  const silhouette=document.createElement("canvas");silhouette.width=480;silhouette.height=640;
  silhouette.getContext("2d").drawImage(growMask(bodyMask,grow,feather),b.x,b.y);
  // Dilate the hole before inpainting so the original garment's border pixels end up fully inside it (excluded
  // from the diffusion source set) rather than surviving as a rim, and at least as far as the silhouette's own
  // loose-fit margin so a concave body curve (waist, side seam) can't leave a sliver outside the concealed hole.
  const holeGrow=Math.max(clamp(pose.span*.03,2,12),grow*.6);
  const dilatedHole=growMask(clothesMask,holeGrow,0);
  // Whatever the dilated hole swallows inside the throat column must read as skin too, not diffused background.
  const holeData=dilatedHole.getContext("2d").getImageData(0,0,layer.width,layer.height).data;
  for(let y=0;y<layer.height;y++){
    const py=b.y+y;if(py<neckTop||py>neckBottom)continue;
    const half=throatWidth(py);
    for(let x=0;x<layer.width;x++){const k=4*(y*layer.width+x);if(holeData[k+3]>128&&Math.abs(b.x+x-center.x)<half)neckData.data[k+3]=255;}
  }
  const concealed=document.createElement("canvas");concealed.width=layer.width;concealed.height=layer.height;
  const concealCtx=concealed.getContext("2d",{willReadFrequently:true});
  concealCtx.drawImage(inpaint(photoCopy,dilatedHole,sourceMask),0,0);
  // Force the neck/collar column to read as bare skin (the only place a flat skin fill is used), with a soft
  // vertical gradient so it shades slightly darker toward the chest rather than looking like a flat sticker.
  const neckFill=concealCtx.createImageData(layer.width,layer.height);
  for(let y=0;y<layer.height;y++)for(let x=0;x<layer.width;x++){
    const k=4*(y*layer.width+x);
    if(!neckData.data[k+3])continue;
    const point={x:b.x+x,y:b.y+y};
    const t=clamp((point.y-neckTop)/(neckBottom-neckTop),0,1),shade=.93-.1*t;
    neckFill.data[k]=skinTone.r*shade;neckFill.data[k+1]=skinTone.g*shade;neckFill.data[k+2]=skinTone.b*shade;neckFill.data[k+3]=255;
  }
  const neckLayer=document.createElement("canvas");neckLayer.width=layer.width;neckLayer.height=layer.height;
  const neckLayerCtx=neckLayer.getContext("2d",{willReadFrequently:true});
  neckLayerCtx.putImageData(neckFill,0,0);
  const softNeck=growMask(neckLayer,0,3); // feather the forced-skin edge so it blends into the diffused fill around it
  concealCtx.drawImage(softNeck,0,0);
  const conceal=document.createElement("canvas");conceal.width=480;conceal.height=640;
  conceal.getContext("2d").drawImage(concealed,b.x,b.y);
  const minWidth=bandMax>bandMin?(bandMax-bandMin)*1.2:0;
  return {long:layer,short:shortLayer,silhouette,conceal,minWidth};
}
